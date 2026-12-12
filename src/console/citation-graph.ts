/** Versioned citation-source and gap graph (G03.04).
 *
 * Pure, deterministic helpers for the citation graph: which sources engines
 * actually cite, classified as own (the tenant's declared domains),
 * competitor (user-declared review, never guessed) or third-party. Only
 * actual cited URLs and their observation timestamps are retained — nothing
 * is invented: a mention without a covering citation span is a reported
 * gap, never a fabricated citation, and a source without a user review
 * carries no quality label. Origins stay distinct (G03.03 discipline): one
 * inventory per measurement origin, and the gain/loss comparison refuses to
 * pool different engines, different modes, different brand panels or
 * reversed chronology, stating each incompatibility. The mention judge is
 * the versioned G03.03 judge (answer-judge-v1), so a gap here is exactly a
 * citation-less mention there. */
import { judgeResponse } from "./answer-metrics.js";

export const CITATION_GRAPH_VERSION = "citation-graph-v1";
export const GRAPH_HOSTS_MAX = 100;
export const NODE_URLS_MAX = 20;
export const GRAPH_GAPS_MAX = 50;
export const REVIEW_NOTES_MAX = 500;
export const SOURCE_REVIEWS_KEPT = 500;

export type SourceClassification = "own" | "competitor" | "third-party";
export type SourceQuality = "authoritative" | "mixed" | "low-quality";

/** A user review of one cited source. The own classification is structural
 * (tenant domains) and can never be declared here; a competitor domain is
 * the user's own declaration, never an inference. */
export interface SourceReview {
  host: string;
  classification: "competitor" | null;
  quality: SourceQuality | null;
  notes: string | null;
  reviewedAt: string;
}

/** Structural subset of a stored dataset, for the graph. */
export interface CitationDataset {
  id: string;
  createdAt: string;
  brands: Array<{ name: string; aliases: string[]; website?: string | null }>;
  observations: Array<{
    id: string;
    prompt: string;
    answer: string;
    citations?: string[];
    citationSpans?: Array<{ start: number; end: number; url: string }>;
    observedAt: string;
    measurement?: { engine?: string; mode?: string } | null;
  }>;
}

/** Normalized host: lowercase, leading www. stripped; accepts a bare host or
 * a full URL. Null when nothing parseable — never a guess. */
export function hostOf(value: string): string | null {
  const raw = value.trim();
  if (!raw || raw.length > 2048) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    return host && /^[a-z0-9._-]+$/.test(host) && host.length <= 253 ? host : null;
  } catch {
    return null;
  }
}

const hostMatches = (host: string, declared: string): boolean => host === declared || host.endsWith(`.${declared}`);

export function classifyHost(host: string, ownHosts: string[], competitorHosts: string[]): SourceClassification {
  if (ownHosts.some((own) => hostMatches(host, own))) return "own";
  if (competitorHosts.some((competitor) => hostMatches(host, competitor))) return "competitor";
  return "third-party";
}

/** Fail-closed review validation: a review declares a competitor domain, a
 * quality label or a note — at least one, never an empty gesture, and the
 * own classification is refused (it comes from the tenant's domains). */
export function reviewSource(input: { host: unknown; classification?: unknown; quality?: unknown; notes?: unknown }, reviewedAt: string): SourceReview {
  const rawHost = typeof input.host === "string" ? input.host.trim() : "";
  const host = hostOf(rawHost);
  if (!host || host.length < 4) throw new Error("Hôte de source requis (nom de domaine valide).");
  if (input.classification !== undefined && input.classification !== null && input.classification !== "competitor") {
    throw new Error("Classification déclarable : concurrent uniquement (le statut propre vient des domaines du tenant, jamais déclaré).");
  }
  const classification: "competitor" | null = input.classification === "competitor" ? "competitor" : null;
  const qualityRaw = input.quality ?? null;
  if (qualityRaw !== null && !["authoritative", "mixed", "low-quality"].includes(qualityRaw as string)) {
    throw new Error("Qualité inconnue : authoritative, mixed ou low-quality.");
  }
  const quality = qualityRaw as SourceQuality | null;
  const notesRaw = typeof input.notes === "string" ? input.notes.trim().replace(/\s+/g, " ") : "";
  if (notesRaw.length > REVIEW_NOTES_MAX) throw new Error(`Notes trop longues (${REVIEW_NOTES_MAX} caractères maximum).`);
  const notes = notesRaw || null;
  if (!classification && !quality && !notes) throw new Error("Revue vide : déclarez au moins une classification concurrente, une qualité ou une note.");
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(reviewedAt) || !Number.isFinite(Date.parse(reviewedAt))) {
    throw new Error("Horodatage de revue ISO requis.");
  }
  return { host, classification, quality, notes, reviewedAt };
}

export interface GraphNode {
  host: string;
  classification: SourceClassification;
  quality: SourceQuality | null;
  /** Actual cited URLs, bounded distinct sample; urlsTotal keeps the real count. */
  urls: string[];
  urlsTotal: number;
  citations: number;
  firstObservedAt: string;
  lastObservedAt: string;
}

export interface MentionGap {
  observationId: string;
  prompt: string;
  observedAt: string;
}

export interface CitationInventory {
  graphVersion: string;
  datasetId: string;
  day: string;
  origin: { engine: string | null; mode: string | null };
  brand: string | null;
  /** Brand-panel signature of the dataset (comparisons require equality). */
  panel: string;
  observations: number;
  citationsCount: number;
  nodes: GraphNode[];
  hostsTotal: number;
  truncated: boolean;
  /** Brand mentions without a covering citation span: reported, never backed by an invented citation. */
  gaps: MentionGap[];
  gapsTotal: number;
  ownCoverage: { ownHosts: string[]; ownCited: boolean; ownHostsCited: string[]; ownHostsMissing: string[] };
}

const dayOf = (iso: string): string => {
  if (!/^\d{4}-\d\d-\d\dT/.test(iso) || !Number.isFinite(Date.parse(iso))) throw new Error("Horodatage ISO requis.");
  return new Date(iso).toISOString().slice(0, 10);
};

const originOf = (observation: CitationDataset["observations"][number]): { engine: string | null; mode: string | null } => {
  const measurement = observation.measurement ?? null;
  return { engine: typeof measurement?.engine === "string" && measurement.engine ? measurement.engine : null, mode: typeof measurement?.mode === "string" && measurement.mode ? measurement.mode : null };
};

const originKey = (origin: { engine: string | null; mode: string | null }): string => `${origin.engine ?? "-"}::${origin.mode ?? "-"}`;

/** The brand-panel signature, identical in semantics to the platform's
 * visibility panelSignature, versioned here with the graph. */
export const brandPanelSignature = (brands: CitationDataset["brands"]): string =>
  JSON.stringify(brands.map((brand) => JSON.stringify([brand.name, [...(brand.aliases ?? [])].sort(), brand.website ?? null])).sort());

export interface InventoryOptions {
  brand?: string | null;
  engine?: string | null;
  mode?: string | null;
  /** The tenant's declared domains, normalized: the structural own classification. */
  ownHosts?: string[];
  reviews?: SourceReview[];
}

/** One inventory per measurement origin, never pooled. Each node keeps the
 * actual cited URLs and the first/last observation timestamps; gaps are the
 * brand mentions the G03.03 judge finds without a covering citation span. */
export function citationInventories(dataset: CitationDataset, options: InventoryOptions = {}): CitationInventory[] {
  if (!Array.isArray(dataset.brands) || !dataset.brands.length) throw new Error("Jeu de données sans marques.");
  const day = dayOf(dataset.createdAt);
  const panel = brandPanelSignature(dataset.brands);
  const ownHosts = (options.ownHosts ?? []).map((host) => hostOf(host)).filter((host): host is string => host !== null);
  const reviewsByHost = new Map((options.reviews ?? []).map((review) => [review.host, review]));
  const competitorHosts = [...reviewsByHost.values()].filter((review) => review.classification === "competitor").map((review) => review.host);
  const brand = options.brand ?? null;
  if (brand !== null && !dataset.brands.some((item) => item.name === brand)) throw new Error(`Marque absente du jeu de données : ${brand}.`);

  const groups = new Map<string, { origin: { engine: string | null; mode: string | null }; observations: CitationDataset["observations"] }>();
  for (const observation of dataset.observations) {
    const origin = originOf(observation);
    if (options.engine !== undefined && options.engine !== null && origin.engine !== options.engine) continue;
    if (options.mode !== undefined && options.mode !== null && origin.mode !== options.mode) continue;
    const key = originKey(origin);
    const group = groups.get(key) ?? { origin, observations: [] };
    group.observations.push(observation);
    groups.set(key, group);
  }

  const inventories: CitationInventory[] = [];
  for (const { origin, observations } of groups.values()) {
    const nodes = new Map<string, { urls: Set<string>; citations: number; first: number; last: number }>();
    let citationsCount = 0;
    for (const observation of observations) {
      const observedMs = Date.parse(observation.observedAt);
      for (const url of Array.isArray(observation.citations) ? observation.citations : []) {
        if (typeof url !== "string" || url.length > 2048) continue;
        const host = hostOf(url);
        if (!host) continue;
        citationsCount += 1;
        const node = nodes.get(host) ?? { urls: new Set<string>(), citations: 0, first: observedMs, last: observedMs };
        node.urls.add(url);
        node.citations += 1;
        node.first = Math.min(node.first, observedMs);
        node.last = Math.max(node.last, observedMs);
        nodes.set(host, node);
      }
    }
    const ordered = [...nodes.entries()].map(([host, node]) => ({
      host,
      classification: classifyHost(host, ownHosts, competitorHosts),
      quality: reviewsByHost.get(host)?.quality ?? null,
      urls: [...node.urls].sort().slice(0, NODE_URLS_MAX),
      urlsTotal: node.urls.size,
      citations: node.citations,
      firstObservedAt: new Date(node.first).toISOString(),
      lastObservedAt: new Date(node.last).toISOString(),
    })).sort((a, b) => b.citations - a.citations || a.host.localeCompare(b.host));
    const hostsTotal = ordered.length;
    const truncated = hostsTotal > GRAPH_HOSTS_MAX;

    const gaps: MentionGap[] = [];
    let gapsTotal = 0;
    if (brand !== null) {
      const gapObservations = observations
        .filter((observation) => {
          const verdict = judgeResponse(observation, { name: brand }, dataset.brands);
          return verdict.mentioned && !verdict.citationBacked;
        })
        .sort((a, b) => a.observedAt.localeCompare(b.observedAt) || a.id.localeCompare(b.id));
      gapsTotal = gapObservations.length;
      for (const observation of gapObservations.slice(0, GRAPH_GAPS_MAX)) {
        gaps.push({ observationId: observation.id, prompt: observation.prompt, observedAt: observation.observedAt });
      }
    }

    const ownHostsCited = ownHosts.filter((own) => ordered.some((node) => node.classification === "own" && hostMatches(node.host, own)));
    inventories.push({
      graphVersion: CITATION_GRAPH_VERSION,
      datasetId: dataset.id,
      day,
      origin,
      brand,
      panel,
      observations: observations.length,
      citationsCount,
      nodes: ordered.slice(0, GRAPH_HOSTS_MAX),
      hostsTotal,
      truncated,
      gaps,
      gapsTotal,
      ownCoverage: {
        ownHosts,
        ownCited: ownHostsCited.length > 0,
        ownHostsCited,
        ownHostsMissing: ownHosts.filter((own) => !ownHostsCited.some((cited) => hostMatches(cited, own))),
      },
    });
  }
  return inventories;
}

export interface GainLossOptions {
  engine?: string | null;
  mode?: string | null;
  ownHosts?: string[];
  reviews?: SourceReview[];
}

export interface CitationChange {
  url: string;
  host: string;
  classification: SourceClassification;
}

export interface CitationGainLoss {
  comparable: boolean;
  incompatibilities: string[];
  origin: { engine: string | null; mode: string | null } | null;
  fromDay: string;
  toDay: string;
  gained: CitationChange[];
  lost: CitationChange[];
}

/** Citation gain/loss between two datasets, matched-comparison discipline:
 * same origin (one origin each, explicit when the datasets carry several),
 * same brand panel, forward chronology — every refusal is stated, never
 * pooled anyway. */
export function citationGainLoss(from: CitationDataset, to: CitationDataset, options: GainLossOptions = {}): CitationGainLoss {
  const fromDay = dayOf(from.createdAt);
  const toDay = dayOf(to.createdAt);
  const base = { origin: null as { engine: string | null; mode: string | null } | null, fromDay, toDay, gained: [] as CitationChange[], lost: [] as CitationChange[] };
  const incompatibilities: string[] = [];
  if (brandPanelSignature(from.brands) !== brandPanelSignature(to.brands)) incompatibilities.push("Panneaux de marques différents : comparaison impossible.");
  if (toDay < fromDay) incompatibilities.push("Ordre chronologique inversé : le second jeu de données précède le premier.");

  const fromInventories = citationInventories(from, options);
  const toInventories = citationInventories(to, options);
  if (!fromInventories.length || !toInventories.length) incompatibilities.push("Aucune observation pour cette origine : rien à comparer.");
  else if (fromInventories.length > 1 || toInventories.length > 1) incompatibilities.push("Plusieurs origines : précisez le moteur et le mode pour comparer une seule origine.");
  if (incompatibilities.length || !fromInventories.length || !toInventories.length) return { comparable: false, incompatibilities, ...base };
  const fromInventory = fromInventories[0];
  const toInventory = toInventories[0];
  if (originKey(fromInventory.origin) !== originKey(toInventory.origin)) incompatibilities.push("Origines différentes (moteur ou mode) : jamais de mise en commun.");
  if (incompatibilities.length) return { comparable: false, incompatibilities, origin: fromInventory.origin, ...base };

  const ownHosts = (options.ownHosts ?? []).map((host) => hostOf(host)).filter((host): host is string => host !== null);
  const reviewsByHost = new Map((options.reviews ?? []).map((review) => [review.host, review]));
  const competitorHosts = [...reviewsByHost.values()].filter((review) => review.classification === "competitor").map((review) => review.host);
  // Node url samples are bounded: the exact sets come from the datasets' own matching origin.
  const exactSet = (dataset: CitationDataset, inventory: CitationInventory): Map<string, string> => {
    const set = new Map<string, string>();
    for (const observation of dataset.observations) {
      if (originKey(originOf(observation)) !== originKey(inventory.origin)) continue;
      for (const url of Array.isArray(observation.citations) ? observation.citations : []) {
        if (typeof url !== "string" || url.length > 2048) continue;
        const host = hostOf(url);
        if (host) set.set(url, host);
      }
    }
    return set;
  };
  const fromSet = exactSet(from, fromInventory);
  const toSet = exactSet(to, toInventory);
  const change = (url: string, host: string): CitationChange => ({ url, host, classification: classifyHost(host, ownHosts, competitorHosts) });
  const gained = [...toSet.entries()].filter(([url]) => !fromSet.has(url)).map(([url, host]) => change(url, host)).sort((a, b) => a.url.localeCompare(b.url));
  const lost = [...fromSet.entries()].filter(([url]) => !toSet.has(url)).map(([url, host]) => change(url, host)).sort((a, b) => a.url.localeCompare(b.url));
  return { comparable: true, incompatibilities: [], origin: fromInventory.origin, fromDay, toDay, gained, lost };
}
