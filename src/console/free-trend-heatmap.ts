/** G01.06 — Trend detection, geographic/offer segmentation and opportunity
 * heatmaps over the dated SERP samples the tenant already saved
 * (freeRankHistory, G01.04). Read-only: no second research store, no new
 * data vendor, no invented volume, CPC or difficulty. Trends compare two
 * equal-size windows inside one matched cohort (engine, market, locale,
 * device, depth) — never across cohorts — and every cohort, segment and
 * heatmap cell discloses the number of compared queries behind it. Below
 * MIN_COMPARED_SAMPLE no direction or level is claimed, and a query
 * missing from a window stays non-compared: absence is never proof. */
import { decisionPrincipal } from "./decision-context.js";
import { readDecision } from "./decision-store.js";
import { scopeOfTenant } from "./free-rank-history.js";
import { classifyIntent, INTENT_RULES_VERSION, type Intent } from "./keyword-clusters.js";
import type { ConsoleRoute, HandlerContext } from "./util.js";

export const TREND_HEATMAP_METHOD = "trend-heatmap-v1";
export const HEATMAP_RULES_VERSION = "heatmap-rules-v1";
/** Minimum number of compared queries before a trend direction or a heatmap
 * level may be claimed for a cohort, a segment or a cell. */
export const MIN_COMPARED_SAMPLE = 3;
export const TREND_WINDOW_DEFAULT = 1;
export const TREND_WINDOW_MAX = 6;
/** A compared query is beyond page one when its latest observed position in
 * the recent window is past the first ten results. */
export const PAGE_ONE_RESULTS = 10;

/** Structural view of one saved sample (compareImportedRanks output). */
export interface TrendSampleRow {
  query: string;
  own: { domain: string; page: string; position: number } | null;
}
export interface TrendSample {
  engine: string; market: string; language: string; device: string; depth: number;
  observedOn: string; provenance: string; coverage: string;
  rows: TrendSampleRow[];
}
export interface TrendSnapshot { id: string; cohort: string; scope: string; storedAt: string; sample: TrendSample }

export interface TrendFilters {
  engine?: string; market?: string; locale?: string; device?: string; depth?: number;
  /** Snapshots per comparison window; both windows always have this size. */
  window?: number;
}

const TREND_FILTER_KEYS: readonly string[] = ["engine", "market", "locale", "device", "depth", "window"];
type TrendTextFilter = "engine" | "market" | "locale" | "device";
const TEXT_KEYS: readonly TrendTextFilter[] = ["engine", "market", "locale", "device"];
/** Fixed display and tie-break order of the offer segments. */
const INTENT_ORDER: readonly Intent[] = ["navigational", "transactional", "comparison", "discovery", "uncertain"];

/** Strict, bounded filter parsing; unknown fields are refused instead of
 * ignored. `window` sizes both comparison windows so they stay comparable. */
export function parseTrendFilters(body: unknown): TrendFilters {
  if (body === undefined || body === null) return {};
  if (typeof body !== "object" || Array.isArray(body)) throw new Error("INVALID_TREND_FILTER");
  const input = body as Record<string, unknown>;
  const out: TrendFilters = {};
  for (const key of TEXT_KEYS) {
    const value = input[key];
    if (value === undefined || value === null) continue;
    if (typeof value !== "string" || value.length > 200) throw new Error("INVALID_TREND_FILTER");
    const trimmed = value.trim();
    if (trimmed) out[key] = trimmed;
  }
  const depth = input.depth;
  if (depth !== undefined && depth !== null && depth !== "") {
    const parsed = typeof depth === "number" ? depth : Number(depth);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) throw new Error("INVALID_TREND_FILTER");
    out.depth = parsed;
  }
  const window = input.window;
  if (window !== undefined && window !== null && window !== "") {
    const parsed = typeof window === "number" ? window : Number(window);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > TREND_WINDOW_MAX) throw new Error("INVALID_TREND_FILTER");
    out.window = parsed;
  }
  for (const key of Object.keys(input)) if (!TREND_FILTER_KEYS.includes(key)) throw new Error("UNKNOWN_TREND_FIELD");
  return out;
}

export type TrendStatus = "improving" | "declining" | "stable" | "not-compared";
export type SampleStatus = "ok" | "insufficient-sample" | "insufficient-snapshots";

export interface QueryTrend {
  query: string;
  /** Offer/intent segment from the versioned G01.02 signal table. */
  intent: Intent;
  compared: boolean;
  positionA: number | null;
  positionB: number | null;
  /** Positions gained between the latest present points of the two windows; null when not compared. */
  delta: number | null;
  status: TrendStatus;
}

export interface CohortDimensions { engine: string; market: string; locale: string; device: string; depth: number }

export interface CohortTrend {
  cohort: string;
  dimensions: CohortDimensions;
  snapshots: number;
  /** Observation dates with the sample size of each date, so a reviewer sees the sample boundary. */
  dates: Array<{ date: string; rows: number }>;
  windowSize: number;
  /** Snapshots needed for two windows of windowSize; disclosed when the windows are not comparable. */
  needsSnapshots: number;
  windowsComparable: boolean;
  windowA: { from: string; to: string } | null;
  windowB: { from: string; to: string } | null;
  keywordsTotal: number;
  keywordsCompared: number;
  trends: QueryTrend[];
  tally: { improving: number; declining: number; stable: number };
  /** Compared queries whose latest recent-window position is beyond page one. */
  beyondPageOne: number;
  sampleStatus: SampleStatus;
}

export interface SegmentContribution {
  cohort: string;
  dimensions: CohortDimensions;
  keywordsCompared: number;
  improving: number;
  declining: number;
  stable: number;
  beyondPageOne: number;
}

export interface ExcludedCohort {
  cohort: string;
  dimensions: CohortDimensions;
  snapshots: number;
  needsSnapshots: number;
}

export interface GeographicSegment {
  market: string;
  locale: string;
  /** One disclosed contribution per matched cohort: incompatible cohorts are
   * never blended into one trend, each keeps its own dimensions, and only
   * the tallies are counted. */
  cohorts: SegmentContribution[];
  /** Matched cohorts without two comparable windows; the reason travels with them. */
  excluded: ExcludedCohort[];
  keywordsCompared: number;
  improving: number;
  declining: number;
  stable: number;
  beyondPageOne: number;
  sampleStatus: SampleStatus;
}

export interface OfferSegment {
  intent: Intent;
  /** Queries of the comparable windows carrying this intent, compared or not. */
  keywordsTotal: number;
  keywordsCompared: number;
  improving: number;
  declining: number;
  stable: number;
  beyondPageOne: number;
  sampleStatus: SampleStatus;
}

export type HeatmapLevel = "insufficient-sample" | "watch" | "promising" | "priority";

export interface HeatmapCell {
  market: string;
  locale: string;
  intent: Intent;
  keywordsCompared: number;
  improving: number;
  declining: number;
  stable: number;
  beyondPageOne: number;
  level: HeatmapLevel;
}

export interface TrendHeatmapReport {
  method: string;
  heatmapRules: string;
  intentRulesVersion: string;
  provenance: string;
  coverage: string;
  thirdPartyCostUsd: number;
  windowSize: number;
  minComparedSample: number;
  pageOneResults: number;
  matchedCohorts: number;
  cohorts: CohortTrend[];
  geographicSegments: GeographicSegment[];
  offerSegments: OfferSegment[];
  heatmap: HeatmapCell[];
  notes: string[];
}

const dimensionsOf = (sample: TrendSample): CohortDimensions =>
  ({ engine: sample.engine, market: sample.market, locale: sample.language, device: sample.device, depth: sample.depth });

const matchesFilters = (dims: CohortDimensions, filters: TrendFilters): boolean =>
  (filters.engine === undefined || dims.engine === filters.engine)
  && (filters.market === undefined || dims.market === filters.market)
  && (filters.locale === undefined || dims.locale === filters.locale)
  && (filters.device === undefined || dims.device === filters.device)
  && (filters.depth === undefined || dims.depth === filters.depth);

/** Latest own-domain row of the query inside one window, or null when the
 * query has no observed own position there. */
const lastPresentOwn = (query: string, window: TrendSnapshot[]): { position: number; date: string } | null => {
  for (let i = window.length - 1; i >= 0; i--) {
    const row = window[i].sample.rows.find((r) => r.query === query);
    if (row?.own) return { position: row.own.position, date: window[i].sample.observedOn };
  }
  return null;
};

/** Versioned, disclosed heatmap rules: only observed positions and trend
 * tallies decide a level; nothing about demand is invented or estimated. */
function levelOf(keywordsCompared: number, improving: number, declining: number, beyondPageOne: number): HeatmapLevel {
  if (keywordsCompared < MIN_COMPARED_SAMPLE) return "insufficient-sample";
  if (improving >= MIN_COMPARED_SAMPLE && improving > declining && beyondPageOne * 2 >= keywordsCompared) return "priority";
  if (improving > declining) return "promising";
  return "watch";
}

/** Deterministic trend and heatmap report: the same snapshots and filters give
 * a byte-identical answer, whatever the input order. */
export function buildTrendHeatmap(snapshots: TrendSnapshot[], filters: TrendFilters = {}): TrendHeatmapReport {
  const windowSize = filters.window ?? TREND_WINDOW_DEFAULT;
  const byCohort = new Map<string, TrendSnapshot[]>();
  for (const snapshot of snapshots) {
    const group = byCohort.get(snapshot.cohort) ?? [];
    if (!group.some((s) => s.id === snapshot.id)) group.push(snapshot);
    byCohort.set(snapshot.cohort, group);
  }
  const cohorts: CohortTrend[] = [];
  for (const [cohort, group] of [...byCohort.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const ordered = [...group].sort((a, b) => a.sample.observedOn.localeCompare(b.sample.observedOn) || a.id.localeCompare(b.id));
    const dims = dimensionsOf(ordered[0].sample);
    if (!matchesFilters(dims, filters)) continue;
    const dates: Array<{ date: string; rows: number }> = [];
    for (const snapshot of ordered) {
      const date = snapshot.sample.observedOn;
      const existing = dates.find((d) => d.date === date);
      if (existing) existing.rows += snapshot.sample.rows.length;
      else dates.push({ date, rows: snapshot.sample.rows.length });
    }
    const keywordsTotal = new Set(ordered.flatMap((s) => s.sample.rows.map((r) => r.query))).size;
    const needsSnapshots = 2 * windowSize;
    if (ordered.length < needsSnapshots) {
      cohorts.push({
        cohort, dimensions: dims, snapshots: ordered.length, dates, windowSize, needsSnapshots,
        windowsComparable: false, windowA: null, windowB: null,
        keywordsTotal, keywordsCompared: 0, trends: [],
        tally: { improving: 0, declining: 0, stable: 0 }, beyondPageOne: 0,
        sampleStatus: "insufficient-snapshots",
      });
      continue;
    }
    const windowB = ordered.slice(-windowSize);
    const windowA = ordered.slice(-needsSnapshots, -windowSize);
    const queries = [...new Set([...windowA, ...windowB].flatMap((s) => s.sample.rows.map((r) => r.query)))].sort();
    const trends: QueryTrend[] = queries.map((query) => {
      const a = lastPresentOwn(query, windowA);
      const b = lastPresentOwn(query, windowB);
      const compared = a !== null && b !== null;
      const delta = compared ? a!.position - b!.position : null;
      const status: TrendStatus = !compared ? "not-compared" : delta! > 0 ? "improving" : delta! < 0 ? "declining" : "stable";
      return { query, intent: classifyIntent(query).intent, compared, positionA: a?.position ?? null, positionB: b?.position ?? null, delta, status };
    });
    const comparedTrends = trends.filter((t) => t.compared);
    const tally = {
      improving: comparedTrends.filter((t) => t.status === "improving").length,
      declining: comparedTrends.filter((t) => t.status === "declining").length,
      stable: comparedTrends.filter((t) => t.status === "stable").length,
    };
    const keywordsCompared = comparedTrends.length;
    const beyondPageOne = comparedTrends.filter((t) => t.positionB !== null && t.positionB > PAGE_ONE_RESULTS).length;
    cohorts.push({
      cohort, dimensions: dims, snapshots: ordered.length, dates, windowSize, needsSnapshots,
      windowsComparable: true,
      windowA: { from: windowA[0].sample.observedOn, to: windowA[windowA.length - 1].sample.observedOn },
      windowB: { from: windowB[0].sample.observedOn, to: windowB[windowB.length - 1].sample.observedOn },
      keywordsTotal, keywordsCompared, trends, tally, beyondPageOne,
      sampleStatus: keywordsCompared >= MIN_COMPARED_SAMPLE ? "ok" : "insufficient-sample",
    });
  }

  const geoMap = new Map<string, { market: string; locale: string; cohorts: SegmentContribution[]; excluded: ExcludedCohort[] }>();
  for (const cohort of cohorts) {
    const key = JSON.stringify([cohort.dimensions.market, cohort.dimensions.locale]);
    const segment = geoMap.get(key) ?? { market: cohort.dimensions.market, locale: cohort.dimensions.locale, cohorts: [], excluded: [] };
    if (cohort.windowsComparable) {
      segment.cohorts.push({
        cohort: cohort.cohort, dimensions: cohort.dimensions,
        keywordsCompared: cohort.keywordsCompared,
        improving: cohort.tally.improving, declining: cohort.tally.declining, stable: cohort.tally.stable,
        beyondPageOne: cohort.beyondPageOne,
      });
    } else {
      segment.excluded.push({ cohort: cohort.cohort, dimensions: cohort.dimensions, snapshots: cohort.snapshots, needsSnapshots: cohort.needsSnapshots });
    }
    geoMap.set(key, segment);
  }
  const geographicSegments: GeographicSegment[] = [...geoMap.values()]
    .sort((a, b) => a.market.localeCompare(b.market) || a.locale.localeCompare(b.locale))
    .map((segment) => {
      const keywordsCompared = segment.cohorts.reduce((sum, c) => sum + c.keywordsCompared, 0);
      const improving = segment.cohorts.reduce((sum, c) => sum + c.improving, 0);
      const declining = segment.cohorts.reduce((sum, c) => sum + c.declining, 0);
      const stable = segment.cohorts.reduce((sum, c) => sum + c.stable, 0);
      const beyondPageOne = segment.cohorts.reduce((sum, c) => sum + c.beyondPageOne, 0);
      const sampleStatus: SampleStatus = segment.cohorts.length === 0 ? "insufficient-snapshots" : keywordsCompared >= MIN_COMPARED_SAMPLE ? "ok" : "insufficient-sample";
      return { ...segment, keywordsCompared, improving, declining, stable, beyondPageOne, sampleStatus };
    });

  const comparableCohorts = cohorts.filter((c) => c.windowsComparable);
  const offerMap = new Map<Intent, { keywordsTotal: number; compared: QueryTrend[] }>();
  for (const cohort of comparableCohorts) {
    for (const trend of cohort.trends) {
      const segment = offerMap.get(trend.intent) ?? { keywordsTotal: 0, compared: [] };
      segment.keywordsTotal += 1;
      if (trend.compared) segment.compared.push(trend);
      offerMap.set(trend.intent, segment);
    }
  }
  const offerSegments: OfferSegment[] = INTENT_ORDER.filter((intent) => offerMap.has(intent)).map((intent) => {
    const segment = offerMap.get(intent)!;
    const improving = segment.compared.filter((t) => t.status === "improving").length;
    const declining = segment.compared.filter((t) => t.status === "declining").length;
    const stable = segment.compared.filter((t) => t.status === "stable").length;
    const beyondPageOne = segment.compared.filter((t) => t.positionB !== null && t.positionB > PAGE_ONE_RESULTS).length;
    return {
      intent,
      keywordsTotal: segment.keywordsTotal,
      keywordsCompared: segment.compared.length,
      improving, declining, stable, beyondPageOne,
      sampleStatus: segment.compared.length >= MIN_COMPARED_SAMPLE ? "ok" : "insufficient-sample",
    };
  });

  const cellMap = new Map<string, { market: string; locale: string; intent: Intent; compared: QueryTrend[] }>();
  for (const cohort of comparableCohorts) {
    for (const trend of cohort.trends) {
      if (!trend.compared) continue;
      const key = JSON.stringify([cohort.dimensions.market, cohort.dimensions.locale, trend.intent]);
      const cell = cellMap.get(key) ?? { market: cohort.dimensions.market, locale: cohort.dimensions.locale, intent: trend.intent, compared: [] };
      cell.compared.push(trend);
      cellMap.set(key, cell);
    }
  }
  const heatmap: HeatmapCell[] = [...cellMap.values()]
    .sort((a, b) => a.market.localeCompare(b.market) || a.locale.localeCompare(b.locale) || INTENT_ORDER.indexOf(a.intent) - INTENT_ORDER.indexOf(b.intent))
    .map((cell) => {
      const improving = cell.compared.filter((t) => t.status === "improving").length;
      const declining = cell.compared.filter((t) => t.status === "declining").length;
      const stable = cell.compared.filter((t) => t.status === "stable").length;
      const beyondPageOne = cell.compared.filter((t) => t.positionB !== null && t.positionB > PAGE_ONE_RESULTS).length;
      return {
        market: cell.market, locale: cell.locale, intent: cell.intent,
        keywordsCompared: cell.compared.length, improving, declining, stable, beyondPageOne,
        level: levelOf(cell.compared.length, improving, declining, beyondPageOne),
      };
    });

  return {
    method: TREND_HEATMAP_METHOD,
    heatmapRules: HEATMAP_RULES_VERSION,
    intentRulesVersion: INTENT_RULES_VERSION,
    provenance: "tenant-import",
    coverage: "submitted-rows-only",
    thirdPartyCostUsd: 0,
    windowSize,
    minComparedSample: MIN_COMPARED_SAMPLE,
    pageOneResults: PAGE_ONE_RESULTS,
    matchedCohorts: cohorts.length,
    cohorts,
    geographicSegments,
    offerSegments,
    heatmap,
    notes: [
      `Tendances uniquement entre deux fenêtres de même taille (${windowSize} relevé(s)) au sein d’une même cohorte (moteur, marché, langue, appareil, profondeur) ; aucune fenêtre n’est comparée entre cohortes différentes.`,
      `Échantillon minimal divulgué : ${MIN_COMPARED_SAMPLE} requêtes comparées avant de revendiquer une direction ou un niveau ; chaque cohorte, segment et case de heatmap affiche le nombre de requêtes comparées qui le fondent.`,
      `Aucun volume de recherche, CPC ou difficulté n’est inventé ou estimé : seules les positions observées, leurs dates et la méthode d’import sont utilisées.`,
      `Une requête absente d’une fenêtre reste non comparée : l’absence n’est pas une preuve d’absence.`,
      `Niveaux (${HEATMAP_RULES_VERSION}) : insufficient-sample si moins de ${MIN_COMPARED_SAMPLE} requêtes comparées ; priority si au moins ${MIN_COMPARED_SAMPLE} requêtes en hausse, plus de hausses que de baisses, et au moins la moitié des requêtes comparées au-delà de la position ${PAGE_ONE_RESULTS} dans la fenêtre récente ; promising si plus de hausses que de baisses ; watch sinon.`,
    ],
  };
}

/** State view injected for tests; production reads the durable decision store. */
export interface TrendHeatmapDeps {
  readState?: (tenantId: string) => { freeRankHistory?: TrendSnapshot[]; growthMemory?: { memory: { competitors?: string[] } } };
}

export function trendHeatmap(ctx: HandlerContext, deps: TrendHeatmapDeps = {}) {
  const { tenant } = decisionPrincipal(ctx);
  const read = deps.readState ?? ((tenantId: string) => readDecision(tenantId));
  const state = read(tenant.id);
  const scope = scopeOfTenant(tenant, state.growthMemory?.memory.competitors ?? []);
  const snapshots = (state.freeRankHistory ?? []).filter((s) => s.scope === scope);
  return buildTrendHeatmap(snapshots, parseTrendFilters(ctx.body));
}

export const freeTrendHeatmapRoutes: ConsoleRoute[] = [
  { path: "/decision/free-rank-trends", needsUrl: false, handler: async (ctx) => trendHeatmap(ctx) },
];
