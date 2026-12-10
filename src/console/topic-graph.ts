/** Topic/entity graph and query-to-page mapping over one saved keyword set
 * (G01.03).
 *
 * Everything is computed in-house from the tenant's own research corpus and,
 * when provided, the tenant's first-party Search Console query-page rows: no
 * external provider, no embedding model, no invented demand. Three rules:
 *
 * - every graph edge states its basis: "corpus" (the two tokens co-occur in
 *   saved keywords of the set) or "observed-query" (they also co-occur in
 *   observed queries that match a saved keyword);
 * - every query-to-page mapping states its basis: observed (first-party
 *   query-page rows), inferred-cluster (a hypothesis: the page was observed
 *   for another keyword of the same cluster) or pinned (a reviewer's
 *   correction); a reviewer can pin or dismiss any mapping, and a dismissed
 *   page disappears from the candidates while a pinned page stays;
 * - gaps and cannibalisation are candidates to review, never verdicts: a gap
 *   says which evidence is missing ("none-provided" when no first-party
 *   observation was supplied, "observed-absent" when observations were
 *   supplied and nothing matched), and cannibalisation only reports clusters
 *   with two or more pages actually observed for their keywords.
 *
 * The report is deterministic: same set + same inputs => byte-identical
 * answer, and the method version travels with every answer. */
import { tokens } from "./keywords.js";
import { normalizeKeyword, type KeywordSet } from "./keyword-sets-store.js";
import { clusterKeywordSet, type Intent } from "./keyword-clusters.js";

/** Version of the graph and mapping method. */
export const TOPIC_GRAPH_VERSION = "topic-graph-cooccurrence-v1";
/** Deterministic caps so one answer stays reviewable. */
export const TOPIC_NODES_MAX = 100;
export const TOPIC_EDGES_MAX = 200;

/** One first-party Search Console query-page row (as returned by searchQueryPages). */
export interface ObservedQueryPage { query: string; page: string; clicks: number; impressions: number; position: number | null }

/** A reviewer's correction for one (keyword, page) pair of one set. */
export interface MappingCorrectionInput { norm: string; page: string; kind: "pin" | "dismiss" }

export interface TopicNode { token: string; keywords: number }
export interface TopicEdge { a: string; b: string; weight: number; basis: "corpus" | "observed-query" }

/** How a keyword came to be mapped to one tenant page. */
export type MappingBasis = "observed" | "inferred-cluster" | "pinned";
export interface PageMapping {
  page: string;
  basis: MappingBasis;
  /** Observed totals for this page (0 for inferred or pinned mappings). */
  impressions: number;
  clicks: number;
  /** Best (lowest) observed position on this page, when observed. */
  position: number | null;
  /** Keywords that support the mapping (empty for pinned). */
  via: string[];
}

export interface KeywordMapping { keyword: string; intent: Intent; mappings: PageMapping[] }

export interface ClusterMapping {
  label: string;
  intent: Intent;
  keywords: KeywordMapping[];
}

export interface GapCandidate {
  label: string;
  intent: Intent;
  keywords: string[];
  /** Why the cluster is a gap: no first-party observations were provided, or
   * they were provided and none matched a page. */
  evidence: "none-provided" | "observed-absent";
}

export interface CannibalPage { page: string; keywords: number; impressions: number; clicks: number }
export interface CannibalCandidate { label: string; intent: Intent; pages: CannibalPage[] }

export interface GraphReport {
  method: typeof TOPIC_GRAPH_VERSION;
  clusterMethod: string;
  intentRulesVersion: string;
  threshold: number;
  /** What first-party evidence fed the report. */
  observed: { provided: boolean; rows: number; property?: string; period?: { start: string; end: string } };
  /** Uncapped counts, so truncation is visible. */
  totals: { nodes: number; edges: number };
  nodes: TopicNode[];
  edges: TopicEdge[];
  clusters: ClusterMapping[];
  gaps: GapCandidate[];
  cannibalisation: CannibalCandidate[];
  /** The reviewer corrections currently stored for this set. */
  corrections: Array<{ norm: string; page: string; kind: "pin" | "dismiss" }>;
}

const norm = (raw: string): string => normalizeKeyword(raw);

/** Deterministic co-occurrence edge key. */
const edgeKey = (a: string, b: string): string => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);

/** Sorted distinct token pairs of one keyword (self-pairs excluded). */
function pairsOf(ts: string[]): Array<[string, string]> {
  const sorted = [...new Set(ts)].sort((a, b) => a.localeCompare(b));
  const out: Array<[string, string]> = [];
  for (let i = 0; i < sorted.length; i++) for (let j = i + 1; j < sorted.length; j++) out.push([sorted[i], sorted[j]]);
  return out;
}

/** Build the deterministic, versioned topic graph and mapping report of one
 * saved set. Same inputs => byte-identical report; every keyword of the set
 * appears in exactly one cluster (G01.02 clustering is reused as-is). */
export function buildTopicGraph(
  set: KeywordSet,
  options: { observed?: ObservedQueryPage[]; corrections?: MappingCorrectionInput[]; threshold?: number } = {},
): GraphReport {
  const observed = options.observed ?? [];
  const corrections = options.corrections ?? [];
  const clusterReport = clusterKeywordSet(set, { threshold: options.threshold });

  // ---- keyword index: norm -> keyword (original spelling, deterministic) ----
  const keywordByNorm = new Map<string, string>();
  for (const item of set.items) if (!keywordByNorm.has(item.norm)) keywordByNorm.set(item.norm, item.keyword);

  // ---- observed index: matching rows grouped by keyword norm, then page ----
  const observedByNorm = new Map<string, ObservedQueryPage[]>();
  const matchedRows: ObservedQueryPage[] = [];
  for (const row of observed) {
    if (!row?.query || !row?.page) continue;
    const qNorm = norm(row.query);
    if (!keywordByNorm.has(qNorm)) continue;
    matchedRows.push(row);
    const list = observedByNorm.get(qNorm);
    if (list) list.push(row);
    else observedByNorm.set(qNorm, [row]);
  }

  // ---- nodes and edges ----
  const tokenKeywords = new Map<string, number>();
  const corpusPairs = new Map<string, number>();
  for (const item of set.items) {
    for (const token of new Set(tokens(item.keyword))) tokenKeywords.set(token, (tokenKeywords.get(token) ?? 0) + 1);
    for (const [a, b] of pairsOf(tokens(item.keyword))) corpusPairs.set(edgeKey(a, b), (corpusPairs.get(edgeKey(a, b)) ?? 0) + 1);
  }
  const observedPairs = new Map<string, number>();
  for (const qNorm of observedByNorm.keys()) {
    // one count per distinct observed query (rows of the same query share a norm)
    const keyword = keywordByNorm.get(qNorm) ?? "";
    for (const [a, b] of pairsOf(tokens(keyword))) observedPairs.set(edgeKey(a, b), (observedPairs.get(edgeKey(a, b)) ?? 0) + 1);
  }

  const allNodes: TopicNode[] = [...tokenKeywords.entries()]
    .map(([token, keywords]) => ({ token, keywords }))
    .sort((a, b) => b.keywords - a.keywords || a.token.localeCompare(b.token));
  const nodes = allNodes.slice(0, TOPIC_NODES_MAX);

  const pairKeys = new Set<string>([...corpusPairs.keys(), ...observedPairs.keys()]);
  const allEdges: TopicEdge[] = [...pairKeys]
    .map((key) => {
      const [a, b] = key.split("\u0000");
      const corpus = corpusPairs.get(key) ?? 0;
      const seen = observedPairs.get(key) ?? 0;
      return { a, b, weight: corpus + seen, basis: seen > 0 ? "observed-query" : "corpus" } as TopicEdge;
    })
    .filter((edge) => edge.weight > 0)
    .sort((x, y) => y.weight - x.weight || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
  const edges = allEdges.slice(0, TOPIC_EDGES_MAX);

  // ---- corrections: latest kind per (norm, page) ----
  const correctionOf = new Map<string, "pin" | "dismiss">();
  for (const correction of corrections) {
    if (!correction?.norm || !correction?.page) continue;
    if (!keywordByNorm.has(correction.norm)) continue;
    correctionOf.set(`${correction.norm}\u0000${correction.page}`, correction.kind === "pin" ? "pin" : "dismiss");
  }
  const correctionList: Array<{ norm: string; page: string; kind: "pin" | "dismiss" }> = [...correctionOf.entries()]
    .map(([key, kind]) => { const [n, page] = key.split("\u0000"); return { norm: n, page, kind }; })
    .sort((x, y) => x.norm.localeCompare(y.norm) || x.page.localeCompare(y.page));

  /** Observed rows of one keyword grouped by page, deterministic order. */
  const observedPagesOf = (qNorm: string): Array<{ page: string; impressions: number; clicks: number; position: number | null }> => {
    const byPage = new Map<string, { impressions: number; clicks: number; position: number | null }>();
    for (const row of observedByNorm.get(qNorm) ?? []) {
      const agg = byPage.get(row.page) ?? { impressions: 0, clicks: 0, position: null };
      agg.impressions += row.impressions ?? 0;
      agg.clicks += row.clicks ?? 0;
      if (typeof row.position === "number" && (agg.position === null || row.position < agg.position)) agg.position = row.position;
      byPage.set(row.page, agg);
    }
    return [...byPage.entries()]
      .map(([page, agg]) => ({ page, ...agg }))
      .sort((x, y) => x.page.localeCompare(y.page));
  };

  const basisOrder: Record<MappingBasis, number> = { pinned: 0, observed: 1, "inferred-cluster": 2 };

  // ---- per-cluster mappings, gaps and cannibalisation ----
  const clusters: ClusterMapping[] = [];
  const gaps: GapCandidate[] = [];
  const cannibalisation: CannibalCandidate[] = [];

  for (const cluster of clusterReport.clusters) {
    const keywordMappings: KeywordMapping[] = [];
    const clusterObservedPages = new Map<string, { keywords: number; impressions: number; clicks: number }>();
    let clusterHasObservedOrPinned = false;

    for (const member of cluster.keywords) {
      const qNorm = norm(member.keyword);
      const mappings: PageMapping[] = [];

      for (const [key, kind] of correctionOf) {
        const [n, page] = key.split("\u0000");
        if (n !== qNorm || kind !== "pin") continue;
        mappings.push({ page, basis: "pinned", impressions: 0, clicks: 0, position: null, via: [] });
      }

      for (const agg of observedPagesOf(qNorm)) {
        if (correctionOf.get(`${qNorm}\u0000${agg.page}`) === "dismiss") continue;
        mappings.push({ page: agg.page, basis: "observed", impressions: agg.impressions, clicks: agg.clicks, position: agg.position, via: [] });
      }

      if (!mappings.some((mapping) => mapping.basis === "observed" || mapping.basis === "pinned")) {
        // Labeled inference only: pages observed for other keywords of the same cluster.
        const viaByPage = new Map<string, Set<string>>();
        for (const other of cluster.keywords) {
          if (other.keyword === member.keyword) continue;
          for (const agg of observedPagesOf(norm(other.keyword))) {
            const via = viaByPage.get(agg.page) ?? new Set<string>();
            via.add(other.keyword);
            viaByPage.set(agg.page, via);
          }
        }
        for (const [page, via] of [...viaByPage.entries()].sort((x, y) => x[0].localeCompare(y[0]))) {
          if (correctionOf.get(`${qNorm}\u0000${page}`) === "dismiss") continue;
          mappings.push({ page, basis: "inferred-cluster", impressions: 0, clicks: 0, position: null, via: [...via].sort((a, b) => a.localeCompare(b)) });
        }
      }

      mappings.sort((x, y) => basisOrder[x.basis] - basisOrder[y.basis] || x.page.localeCompare(y.page));
      if (mappings.some((mapping) => mapping.basis === "observed" || mapping.basis === "pinned")) clusterHasObservedOrPinned = true;

      for (const mapping of mappings) {
        if (mapping.basis !== "observed") continue;
        const agg = clusterObservedPages.get(mapping.page) ?? { keywords: 0, impressions: 0, clicks: 0 };
        agg.keywords += 1;
        agg.impressions += mapping.impressions;
        agg.clicks += mapping.clicks;
        clusterObservedPages.set(mapping.page, agg);
      }

      keywordMappings.push({ keyword: member.keyword, intent: member.intent, mappings });
    }

    clusters.push({ label: cluster.label, intent: cluster.dominantIntent, keywords: keywordMappings });

    if (!clusterHasObservedOrPinned) {
      gaps.push({
        label: cluster.label,
        intent: cluster.dominantIntent,
        keywords: cluster.keywords.map((member) => member.keyword).sort((a, b) => a.localeCompare(b)),
        evidence: observed.length ? "observed-absent" : "none-provided",
      });
    }

    const pages = [...clusterObservedPages.entries()]
      .map(([page, agg]) => ({ page, ...agg }))
      .sort((x, y) => y.impressions - x.impressions || x.page.localeCompare(y.page));
    if (pages.length >= 2) {
      cannibalisation.push({ label: cluster.label, intent: cluster.dominantIntent, pages });
    }
  }

  cannibalisation.sort((x, y) => {
    const xImpressions = x.pages.reduce((total, page) => total + page.impressions, 0);
    const yImpressions = y.pages.reduce((total, page) => total + page.impressions, 0);
    return yImpressions - xImpressions || x.label.localeCompare(y.label);
  });

  return {
    method: TOPIC_GRAPH_VERSION,
    clusterMethod: clusterReport.method,
    intentRulesVersion: clusterReport.intentRulesVersion,
    threshold: clusterReport.threshold,
    observed: {
      provided: observed.length > 0,
      rows: matchedRows.length,
    },
    totals: { nodes: allNodes.length, edges: allEdges.length },
    nodes,
    edges,
    clusters,
    gaps,
    cannibalisation,
    corrections: correctionList,
  };
}
