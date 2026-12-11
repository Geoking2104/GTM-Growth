/** G01.04 — Competitor rank and positioning history over the dated SERP samples
 * the tenant already saved (freeRankHistory). Read-only: no second research
 * store, no new data vendor, no invented volume or live ranking. Comparisons
 * happen only within a matched cohort (engine, market, locale, device,
 * depth); an omitted row is never proof of absence, and every point keeps the
 * observation date and the import method. */
import { decisionPrincipal } from "./decision-context.js";
import { readDecision } from "./decision-store.js";
import { scopeOfTenant } from "./free-rank-history.js";
import type { ConsoleRoute, HandlerContext } from "./util.js";

export const COMPETITOR_HISTORY_METHOD = "competitor-rank-history-v1";

/** Structural view of one saved sample (compareImportedRanks output). */
export interface RankSampleCompetitor { domain: string; page: string; position: number }
export interface RankSampleRow {
  query: string;
  own: { domain: string; page: string; position: number } | null;
  competitors: RankSampleCompetitor[];
}
export interface RankSample {
  engine: string; market: string; language: string; device: string; depth: number;
  observedOn: string; provenance: string; coverage: string;
  rows: RankSampleRow[];
}
export interface HistorySnapshot { id: string; cohort: string; scope: string; storedAt: string; sample: RankSample }

export interface CompetitorHistoryFilters {
  engine?: string; market?: string; locale?: string; device?: string; depth?: number;
}

const FILTER_KEYS: readonly string[] = ["engine", "market", "locale", "device", "depth"];
type CompetitorTextFilter = "engine" | "market" | "locale" | "device";
const TEXT_KEYS: readonly CompetitorTextFilter[] = ["engine", "market", "locale", "device"];

/** Strict, bounded filter parsing; the locale filter addresses the sample's
 * language dimension. Unknown fields are refused instead of ignored. */
export function parseCompetitorHistoryFilters(body: unknown): CompetitorHistoryFilters {
  if (body === undefined || body === null) return {};
  if (typeof body !== "object" || Array.isArray(body)) throw new Error("INVALID_COMPETITOR_HISTORY_FILTER");
  const input = body as Record<string, unknown>;
  const out: CompetitorHistoryFilters = {};
  for (const key of TEXT_KEYS) {
    const value = input[key];
    if (value === undefined || value === null) continue;
    if (typeof value !== "string" || value.length > 200) throw new Error("INVALID_COMPETITOR_HISTORY_FILTER");
    const trimmed = value.trim();
    if (trimmed) out[key] = trimmed;
  }
  const depth = input.depth;
  if (depth !== undefined && depth !== null && depth !== "") {
    const parsed = typeof depth === "number" ? depth : Number(depth);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) throw new Error("INVALID_COMPETITOR_HISTORY_FILTER");
    out.depth = parsed;
  }
  for (const key of Object.keys(input)) if (!FILTER_KEYS.includes(key)) throw new Error("UNKNOWN_COMPETITOR_HISTORY_FIELD");
  return out;
}

export interface CompetitorPoint { date: string; present: boolean; position: number | null; page: string | null }
export interface CompetitorSeries {
  domain: string;
  points: CompetitorPoint[];
  /** Points where the competitor has a row in the sample. */
  observed: number;
  /** Dates where the query was observed but this competitor has no row: an omitted row, never proof of absence. */
  omitted: number;
  /** Positions gained between the first and last present points; null with fewer than two present points. */
  delta: number | null;
}
export interface CompetitorQueryHistory {
  query: string;
  own: Array<{ date: string; position: number | null; page: string | null }>;
  competitors: CompetitorSeries[];
}
export interface CompetitorCohortHistory {
  cohort: string;
  dimensions: { engine: string; market: string; locale: string; device: string; depth: number };
  snapshots: number;
  /** Observation dates with the sample size of each date, so a reviewer sees the sample boundary. */
  dates: Array<{ date: string; rows: number }>;
  queries: CompetitorQueryHistory[];
}
export interface CompetitorHistoryReport {
  method: string;
  provenance: string;
  coverage: string;
  thirdPartyCostUsd: number;
  matchedCohorts: number;
  cohorts: CompetitorCohortHistory[];
  note: string;
}

const dimensionsOf = (sample: RankSample) =>
  ({ engine: sample.engine, market: sample.market, locale: sample.language, device: sample.device, depth: sample.depth });

const matchesFilters = (dims: { engine: string; market: string; locale: string; device: string; depth: number }, filters: CompetitorHistoryFilters): boolean =>
  (filters.engine === undefined || dims.engine === filters.engine)
  && (filters.market === undefined || dims.market === filters.market)
  && (filters.locale === undefined || dims.locale === filters.locale)
  && (filters.device === undefined || dims.device === filters.device)
  && (filters.depth === undefined || dims.depth === filters.depth);

/** Deterministic competitor history: same snapshots and filters give a
 * byte-identical report, regardless of input order. */
export function buildCompetitorHistory(snapshots: HistorySnapshot[], filters: CompetitorHistoryFilters = {}): CompetitorHistoryReport {
  const byCohort = new Map<string, HistorySnapshot[]>();
  for (const snapshot of snapshots) {
    if (!byCohort.has(snapshot.cohort)) byCohort.set(snapshot.cohort, []);
    const group = byCohort.get(snapshot.cohort)!;
    if (!group.some((s) => s.id === snapshot.id)) group.push(snapshot);
  }
  const cohorts: CompetitorCohortHistory[] = [];
  for (const [cohort, group] of [...byCohort.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))) {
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
    const queries = [...new Set(ordered.flatMap((s) => s.sample.rows.map((r) => r.query)))].sort()
      .map((query): CompetitorQueryHistory => {
        const rows = ordered.map((snapshot) => {
          const row = snapshot.sample.rows.find((r) => r.query === query) ?? null;
          return { snapshot, row };
        });
        const own = rows.map(({ snapshot, row }) =>
          ({ date: snapshot.sample.observedOn, position: row?.own?.position ?? null, page: row?.own?.page ?? null }));
        const domains = [...new Set(rows.flatMap(({ row }) => (row?.competitors ?? []).map((c) => c.domain)))].sort();
        const competitors: CompetitorSeries[] = domains.map((domain) => {
          const points = rows.map(({ snapshot, row }) => {
            const entry = row?.competitors.find((c) => c.domain === domain) ?? null;
            return { date: snapshot.sample.observedOn, present: entry !== null, position: entry?.position ?? null, page: entry?.page ?? null };
          });
          const present = points.filter((p) => p.present);
          const omitted = points.filter((p) => !p.present).length;
          const first = present[0] ?? null;
          const last = present[present.length - 1] ?? null;
          const delta = first !== null && last !== null && present.length >= 2 && first.position !== null && last.position !== null
            ? first.position - last.position
            : null;
          return { domain, points, observed: present.length, omitted, delta };
        });
        return { query, own, competitors };
      });
    cohorts.push({ cohort, dimensions: dims, snapshots: ordered.length, dates, queries });
  }
  return {
    method: COMPETITOR_HISTORY_METHOD,
    provenance: "tenant-import",
    coverage: "submitted-rows-only",
    thirdPartyCostUsd: 0,
    matchedCohorts: cohorts.length,
    cohorts,
    note: "Comparaison uniquement entre relevés de même cohorte (moteur, marché, langue, appareil, profondeur). Une ligne omise n'est pas une preuve d'absence : une absence reste inconnue. Chaque point conserve la date du relevé et la méthode d'import ; aucun volume de marché n'est inventé.",
  };
}

/** State view injected for tests; production reads the durable decision store. */
export interface CompetitorHistoryDeps {
  readState?: (tenantId: string) => { freeRankHistory?: HistorySnapshot[]; growthMemory?: { memory: { competitors?: string[] } } };
}

export function competitorRankHistory(ctx: HandlerContext, deps: CompetitorHistoryDeps = {}) {
  const { tenant } = decisionPrincipal(ctx);
  const read = deps.readState ?? ((tenantId: string) => readDecision(tenantId));
  const state = read(tenant.id);
  const scope = scopeOfTenant(tenant, state.growthMemory?.memory.competitors ?? []);
  const snapshots = (state.freeRankHistory ?? []).filter((s) => s.scope === scope);
  return buildCompetitorHistory(snapshots, parseCompetitorHistoryFilters(ctx.body));
}

export const competitorRankHistoryRoutes: ConsoleRoute[] = [
  { path: "/decision/free-rank-history/competitors", needsUrl: false, handler: async (ctx) => competitorRankHistory(ctx) },
];
