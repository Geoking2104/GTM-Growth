/** Saved keyword sets and authorized seed expansion (G01.01).
 *
 * One durable, tenant-scoped set per research topic, with per-keyword lineage:
 * every keyword remembers the authorized source that produced it — the
 * tenant's own site content (public fetch of tenant-owned pages), first-party
 * Search Console queries for an authorized property, a labelled import or
 * manual entry. Seeds are never invented: the two extraction helpers only
 * rephrase what the page text or the query rows already contain, and the
 * platform never guesses volume, CPC or difficulty. Nothing here calls a
 * partner API; keyword sets are a research store, not a measurement. */
import type { Fetcher } from "../geo/http.js";
import type { ConsoleRoute, HandlerContext } from "./util.js";
import { str, num } from "./util.js";
import { searchQueryPages } from "./analytics.js";
import { clusterKeywordSet } from "./keyword-clusters.js";
import { buildTopicGraph, type ObservedQueryPage } from "./topic-graph.js";
import { HtmlDoc } from "../geo/html.js";
import { fetchPublicPage } from "../http/public-fetch.js";
import { normalizeHost, tenantOwnsProperty, tenantOwnsUrl } from "../tenants/store.js";
import {
  KEYWORD_ADD_BATCH_MAX,
  KEYWORD_SOURCES,
  addKeywordsToSet,
  clearMappingCorrections,
  createKeywordSet,
  deleteKeywordSet,
  getKeywordSet,
  listKeywordSets,
  listMappingCorrections,
  normalizeKeyword,
  removeKeywordFromSet,
  renameKeywordSet,
  setMappingCorrection,
  type KeywordSource,
} from "./keyword-sets-store.js";

/* ---------------- seed extraction (deterministic, in-house) ---------------- */

/** Split one text block into candidate phrase segments. */
function segments(text: string): string[] {
  return text
    .split(/[|•·]|—|–|(?:\.\.\.)+|[.!?;:,]\s*/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

const isCandidate = (phrase: string): boolean =>
  phrase.length >= 3 && phrase.length <= 120 && /[a-zA-ZÀ-ÿ]/.test(phrase) && !/^[\d\s%€$£+/()-]+$/.test(phrase);

/** Deterministic seed candidates from one page's own text: title, headings,
 * meta description — in that order, deduped, capped. No invention: a seed is
 * always a verbatim phrase the page itself contains. */
export function siteSeedsFromHtml(html: string, limit = 30): string[] {
  const doc = HtmlDoc.parse(html);
  const blocks: string[] = [];
  const title = doc.title();
  if (title) blocks.push(title);
  for (const tag of ["h1", "h2", "h3"]) for (const node of doc.all(tag)) blocks.push(doc.textOf(node));
  const description = doc.metaByName("description");
  if (description?.attrs.content) blocks.push(description.attrs.content);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const block of blocks) {
    for (const phrase of segments(block)) {
      const cleaned = phrase.replace(/^[\s'"«»(-]+|[\s'"«»).,!?:;-]+$/g, "");
      if (!isCandidate(cleaned)) continue;
      const norm = normalizeKeyword(cleaned);
      if (seen.has(norm)) continue;
      seen.add(norm);
      out.push(cleaned);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

export interface SiteSeed { keyword: string; ref: string }

/** Merge the seed candidates of several pages; the first page that produced a
 * phrase keeps the reference. */
export function extractSiteSeeds(pages: Array<{ url: string; html: string }>, limit = 60): SiteSeed[] {
  const out: SiteSeed[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    for (const keyword of siteSeedsFromHtml(page.html)) {
      const norm = normalizeKeyword(keyword);
      if (seen.has(norm)) continue;
      seen.add(norm);
      out.push({ keyword, ref: page.url });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

export interface QuerySeedRow { query?: string | null; page?: string | null; clicks?: number | null; impressions?: number | null; position?: number | null }
export interface QuerySeed { keyword: string; impressions: number; clicks: number; position: number | null }

/** First-party seeds: the tenant's own Search Console queries, ordered by
 * observed impressions. These are hypotheses from measured demand, not a
 * volume estimate — the impressions shown are the platform's own counts for
 * the requested window. */
export function extractQuerySeeds(rows: QuerySeedRow[], options: { minImpressions?: number; limit?: number } = {}): QuerySeed[] {
  const min = options.minImpressions ?? 10;
  const limit = options.limit ?? 100;
  const out: QuerySeed[] = [];
  const seen = new Set<string>();
  const sorted = [...rows].sort((a, b) => (b.impressions ?? 0) - (a.impressions ?? 0) || (b.clicks ?? 0) - (a.clicks ?? 0));
  for (const row of sorted) {
    const query = (row.query ?? "").trim().replace(/\s+/g, " ");
    if (!query || query.length > 200) continue;
    const impressions = row.impressions ?? 0;
    if (impressions < min) continue;
    const norm = normalizeKeyword(query);
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push({ keyword: query, impressions, clicks: row.clicks ?? 0, position: typeof row.position === "number" && Number.isFinite(row.position) ? row.position : null });
    if (out.length >= limit) break;
  }
  return out;
}

/* ---------------- routes ---------------- */

export interface KeywordSetRouteDeps {
  /** Injectable for tests: the Search Console reader (first-party queries). */
  searchQueryPages?: typeof searchQueryPages;
  /** Injectable for tests: the public page fetcher (tenant-owned URLs only). */
  fetchPage?: Fetcher;
}

const tenantOf = (ctx: HandlerContext) => {
  const tenant = ctx.tenancy?.tenant;
  if (!tenant) throw new Error("Sélectionnez un tenant.");
  return tenant;
};

/** Parse 1–5 absolute URLs the tenant owns. */
const ownedUrls = (ctx: HandlerContext, raw: unknown): string[] => {
  const tenant = tenantOf(ctx);
  const items = (Array.isArray(raw) ? raw : []).filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim()).slice(0, 5);
  if (!items.length) throw new Error("Au moins une URL de page du site est requise.");
  const urls: string[] = [];
  for (const item of items) {
    let url: URL;
    try { url = new URL(item); } catch { throw new Error(`URL invalide : ${item}`); }
    if (!["http:", "https:"].includes(url.protocol)) throw new Error(`URL invalide : ${item}`);
    if (!tenantOwnsUrl(tenant, url.href)) throw new Error(`Page hors périmètre client : ${item}`);
    urls.push(url.href);
  }
  return urls;
};

export function keywordSetRoutes(deps: KeywordSetRouteDeps = {}): ConsoleRoute[] {
  const gscQuery = deps.searchQueryPages ?? searchQueryPages;
  const fetchPage = deps.fetchPage ?? fetchPublicPage;

  return [
    { path: "/keyword-sets/list", needsUrl: false, handler: async (ctx) => ({ sets: listKeywordSets(tenantOf(ctx).id) }) },

    { path: "/keyword-sets/create", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const name = str(ctx.body.name);
      if (!name) throw new Error("Nom d'ensemble requis.");
      const rawSite = str(ctx.body.site);
      let site: string | null = null;
      if (rawSite) {
        site = normalizeHost(rawSite);
        if (!site) throw new Error("Site invalide.");
        if (!tenantOwnsUrl(tenant, rawSite.includes("://") ? rawSite : `https://${rawSite}`)) throw new Error("Site hors périmètre client.");
      }
      return { set: createKeywordSet(tenant.id, name, site) };
    } },

    { path: "/keyword-sets/rename", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      const name = str(ctx.body.name);
      if (!id || !name) throw new Error("id et nom requis.");
      return { set: renameKeywordSet(tenant.id, id, name) };
    } },

    { path: "/keyword-sets/delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      if (!id) throw new Error("id requis.");
      if (!deleteKeywordSet(tenant.id, id)) throw new Error("Ensemble introuvable.");
      return { deleted: true };
    } },

    { path: "/keyword-sets/items", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      if (!id) throw new Error("id requis.");
      return { set: getKeywordSet(tenant.id, id) };
    } },

    /** Read-only analysis (G01.02): deterministic versioned clustering and
     * intent segmentation of one saved set. Same set, same answer; the method
     * and rule version travel with the result. Hypotheses, not measurements. */
    { path: "/keyword-sets/clusters", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      if (!id) throw new Error("id requis.");
      const set = getKeywordSet(tenant.id, id);
      const report = clusterKeywordSet(set, { threshold: num(ctx.body.threshold, 0.5, 0.1, 0.9) });
      return {
        set: { id: set.id, name: set.name, keywords: set.items.length },
        ...report,
        note: "Clusters et intentions calculés en local à partir de l'ensemble sauvegardé (aucun volume, CPC ou difficulté inventé). Ce sont des hypothèses à valider, pas une mesure de la demande.",
      };
    } },

    /** Read-only analysis (G01.03): deterministic versioned topic graph,
     * query-to-page mappings, content gaps and cannibalisation candidates of
     * one saved set. Every edge and mapping states its basis (observed,
     * labeled inference or reviewer correction); observations come only from
     * the tenant's own Search Console property. Candidates, never verdicts. */
    { path: "/keyword-sets/graph", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      if (!id) throw new Error("id requis.");
      const set = getKeywordSet(tenant.id, id);
      const corrections = listMappingCorrections(tenant.id, id).map((row) => ({ norm: row.norm, page: row.page, kind: row.kind }));
      let observed: ObservedQueryPage[] = [];
      let observedMeta: { property?: string; period?: { start: string; end: string } } = {};
      const property = str(ctx.body.property);
      if (property) {
        if (!tenantOwnsProperty(tenant, property)) throw new Error("Propriété hors périmètre client.");
        const answer = await gscQuery({ property, days: num(ctx.body.days, 28, 7, 90) });
        if (answer && typeof answer === "object" && "problem" in answer) return answer;
        const rows = (answer as { rows?: QuerySeedRow[] }).rows ?? [];
        observed = rows
          .filter((row): row is QuerySeedRow & { query: string; page: string } => typeof row?.query === "string" && typeof row?.page === "string")
          .map((row) => ({
            query: row.query,
            page: row.page,
            clicks: row.clicks ?? 0,
            impressions: row.impressions ?? 0,
            position: typeof row.position === "number" && Number.isFinite(row.position) ? row.position : null,
          }));
        observedMeta = { property, period: (answer as { period: { start: string; end: string } }).period };
      }
      const report = buildTopicGraph(set, { observed, corrections, threshold: num(ctx.body.threshold, 0.5, 0.1, 0.9) });
      return {
        set: { id: set.id, name: set.name, keywords: set.items.length },
        ...report,
        observed: { ...report.observed, ...observedMeta },
        note: "Graphe et correspondances calculés en local à partir de l'ensemble sauvegardé et, si une propriété est fournie, des observations propriétaires requête → page. Chaque arête et chaque correspondance indique sa base (observée, inférence libellée ou correction d'un réviseur) ; carence et cannibalisation sont des candidats à instruire : des hypothèses à valider, jamais des verdicts ni une mesure de la demande.",
      };
    } },

    /** Reviewer corrections (G01.03): pin one tenant page as the mapping to
     * keep for one keyword. Administrator-only write; the graph re-runs
     * deterministically with the correction applied. */
    { path: "/keyword-sets/map/pin", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      const keyword = str(ctx.body.keyword);
      const page = str(ctx.body.page);
      if (!id || !keyword || !page) throw new Error("id, mot-clé et page requis.");
      if (!tenantOwnsUrl(tenant, page)) throw new Error("Page hors périmètre client.");
      setMappingCorrection(tenant.id, id, keyword, page, "pin");
      return { pinned: true, corrections: listMappingCorrections(tenant.id, id) };
    } },

    /** Reviewer corrections (G01.03): dismiss one page from the mapping
     * candidates of one keyword (dismissing a pinned page unpins it). */
    { path: "/keyword-sets/map/dismiss", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      const keyword = str(ctx.body.keyword);
      const page = str(ctx.body.page);
      if (!id || !keyword || !page) throw new Error("id, mot-clé et page requis.");
      let url: URL;
      try { url = new URL(page); } catch { throw new Error("URL de page invalide."); }
      if (!["http:", "https:"].includes(url.protocol)) throw new Error("URL de page invalide.");
      setMappingCorrection(tenant.id, id, keyword, page, "dismiss");
      return { dismissed: true, corrections: listMappingCorrections(tenant.id, id) };
    } },

    /** Reviewer corrections (G01.03): drop every correction of one keyword. */
    { path: "/keyword-sets/map/reset", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      const keyword = str(ctx.body.keyword);
      if (!id || !keyword) throw new Error("id et mot-clé requis.");
      const cleared = clearMappingCorrections(tenant.id, id, keyword);
      return { cleared, corrections: listMappingCorrections(tenant.id, id) };
    } },

    { path: "/keyword-sets/add", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      if (!id) throw new Error("id requis.");
      const source = ctx.body.source;
      if (typeof source !== "string" || !KEYWORD_SOURCES.includes(source as KeywordSource)) throw new Error("Source non autorisée.");
      const fallbackRef = str(ctx.body.sourceRef) ?? null;
      if (source === "import" && !fallbackRef) throw new Error("Un libellé d’import est requis (source de chaque mot-clé importé).");
      const rawEntries = Array.isArray(ctx.body.entries)
        ? (ctx.body.entries as unknown[])
        : Array.isArray(ctx.body.keywords)
          ? (ctx.body.keywords as unknown[]).map((keyword) => ({ keyword }))
          : [];
      const entries = rawEntries
        .map((entry) => typeof entry === "string" ? { keyword: entry } : entry as Record<string, unknown>)
        .filter((entry) => typeof entry.keyword === "string" && (entry.keyword as string).trim().length > 0)
        .map((entry) => ({
          keyword: entry.keyword as string,
          sourceRef: typeof entry.sourceRef === "string" && entry.sourceRef.trim() ? entry.sourceRef : fallbackRef ?? undefined,
        }))
        .slice(0, KEYWORD_ADD_BATCH_MAX);
      const result = addKeywordsToSet(tenant.id, id, source as KeywordSource, entries);
      return { ...result, set: getKeywordSet(tenant.id, id) };
    } },

    { path: "/keyword-sets/remove-keyword", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      const keyword = str(ctx.body.keyword);
      if (!id || !keyword) throw new Error("id et mot-clé requis.");
      if (!removeKeywordFromSet(tenant.id, id, keyword)) throw new Error("Mot-clé introuvable dans l'ensemble.");
      return { removed: true };
    } },

    { path: "/keyword-sets/seeds/site", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const urls = ownedUrls(ctx, ctx.body.urls);
      const pages: Array<{ url: string; html: string }> = [];
      for (const url of urls) {
        const page = await fetchPage(url, { timeoutMs: 12000 });
        if (!page.ok) throw new Error(`Page illisible (HTTP ${page.status}) : ${url}`);
        pages.push({ url: page.url, html: page.body });
      }
      return {
        seeds: extractSiteSeeds(pages),
        pages: pages.map((page) => page.url),
        note: "Graines candidates reprises du texte des pages (titre, titres, meta description). Ce sont des hypothèses à valider, pas une mesure de la demande.",
      };
    } },

    { path: "/keyword-sets/seeds/search-console", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const property = str(ctx.body.property);
      if (!property) throw new Error("Propriété Search Console requise.");
      if (!tenantOwnsProperty(tenant, property)) throw new Error("Propriété hors périmètre client.");
      const answer = await gscQuery({ property, days: num(ctx.body.days, 28, 7, 90) });
      if (answer && typeof answer === "object" && "problem" in answer) return answer;
      const { rows } = answer as { rows: QuerySeedRow[] };
      const period = (answer as { period: { start: string; end: string } }).period;
      const sourceRef = `${property} · ${period.start} → ${period.end}`;
      const seeds = extractQuerySeeds(rows).map((seed) => ({ ...seed, ref: sourceRef }));
      return {
        property, period, sourceRef, seeds,
        note: "Requêtes observées par Search Console sur la période (impressions réelles, aucun volume estimé). Aucune ligne omise n'est une preuve d'absence.",
      };
    } },
  ];
}
