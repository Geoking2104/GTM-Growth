import { describe, expect, it } from "vitest";
import {
  buildTrendHeatmap,
  parseTrendFilters,
  trendHeatmap,
  TREND_HEATMAP_METHOD,
  HEATMAP_RULES_VERSION,
  MIN_COMPARED_SAMPLE,
  PAGE_ONE_RESULTS,
  type TrendSample,
  type TrendSnapshot,
} from "../src/console/free-trend-heatmap.js";
import { scopeOfTenant } from "../src/console/free-rank-history.js";
import type { HandlerContext } from "../src/console/util.js";

/** Local cohort fingerprint: opaque to the report, stable for grouping. */
const cohortOfSample = (sample: TrendSample): string =>
  ["coh", sample.engine, sample.market, sample.language, sample.device, sample.depth].join("|");

const sampleOf = (over: Partial<TrendSample> = {}): TrendSample => ({
  engine: "google", market: "fr", language: "fr", device: "desktop", depth: 20,
  observedOn: "2026-12-01", provenance: "tenant-import", coverage: "submitted-rows-only",
  rows: [],
  ...over,
});

const snapshotOf = (sample: TrendSample, scope: string): TrendSnapshot =>
  ({ id: `${sample.engine}-${sample.device}-${sample.observedOn}`, cohort: cohortOfSample(sample), scope, storedAt: `${sample.observedOn}T10:00:00.000Z`, sample });

const scope = scopeOfTenant({ domains: ["Acme.fr"] }, ["rival.fr"]);

const rowsOf = (entries: Array<[query: string, own: number | null]>): TrendSample["rows"] =>
  entries.map(([query, own]) => ({
    query,
    own: own === null ? null : { domain: "acme.fr", page: `https://acme.fr/${query.split(" ")[0]}`, position: own },
  }));

const day = (observedOn: string, entries: Array<[string, number | null]>, over: Partial<TrendSample> = {}): TrendSnapshot =>
  snapshotOf(sampleOf({ observedOn, rows: rowsOf(entries), ...over }), scope);

describe("trend heatmap — filters", () => {
  it("parses bounded filters and sizes both windows with `window`", () => {
    expect(parseTrendFilters({})).toEqual({});
    expect(parseTrendFilters({ engine: " google ", locale: "fr", depth: "20", window: "3" })).toEqual({ engine: "google", locale: "fr", depth: 20, window: 3 });
    expect(parseTrendFilters({ engine: "  " })).toEqual({});
    expect(parseTrendFilters({ window: 6 })).toEqual({ window: 6 });
  });
  it("refuses unknown fields and invalid values instead of ignoring them", () => {
    expect(() => parseTrendFilters({ cohort: "x" })).toThrow("UNKNOWN_TREND_FIELD");
    expect(() => parseTrendFilters({ volume: true })).toThrow("UNKNOWN_TREND_FIELD");
    expect(() => parseTrendFilters({ window: 0 })).toThrow("INVALID_TREND_FILTER");
    expect(() => parseTrendFilters({ window: 7 })).toThrow("INVALID_TREND_FILTER");
    expect(() => parseTrendFilters({ window: 1.5 })).toThrow("INVALID_TREND_FILTER");
    expect(() => parseTrendFilters({ depth: 0 })).toThrow("INVALID_TREND_FILTER");
    expect(() => parseTrendFilters({ engine: 5 })).toThrow("INVALID_TREND_FILTER");
    expect(() => parseTrendFilters([1])).toThrow("INVALID_TREND_FILTER");
  });
});

describe("trend heatmap — comparable windows", () => {
  const first = day("2026-12-01", [["crm pour pme", 5], ["meilleur crm", 12]]);
  const second = day("2026-12-08", [["crm pour pme", 3], ["meilleur crm", 15]]);

  it("compares the latest snapshot with the previous one inside one matched cohort", () => {
    const report = buildTrendHeatmap([first, second]);
    expect(report.matchedCohorts).toBe(1);
    const cohort = report.cohorts[0];
    expect(cohort.windowsComparable).toBe(true);
    expect(cohort.windowA).toEqual({ from: "2026-12-01", to: "2026-12-01" });
    expect(cohort.windowB).toEqual({ from: "2026-12-08", to: "2026-12-08" });
    const crm = cohort.trends.find((t) => t.query === "crm pour pme")!;
    expect(crm).toMatchObject({ compared: true, positionA: 5, positionB: 3, delta: 2, status: "improving" });
    const meilleur = cohort.trends.find((t) => t.query === "meilleur crm")!;
    expect(meilleur).toMatchObject({ delta: -3, status: "declining" });
    expect(cohort.tally).toEqual({ improving: 1, declining: 1, stable: 0 });
  });
  it("keeps a query observed only once per window comparable, using its latest present point", () => {
    const d1 = day("2026-12-01", [["crm pour pme", 8]]);
    const d2 = day("2026-12-08", [["autre requete", 4]]);
    const d3 = day("2026-12-15", [["crm pour pme", 6]]);
    const d4 = day("2026-12-22", [["autre requete", 2]]);
    const report = buildTrendHeatmap([d1, d2, d3, d4], { window: 2 });
    const cohort = report.cohorts[0];
    expect(cohort.windowA).toEqual({ from: "2026-12-01", to: "2026-12-08" });
    expect(cohort.windowB).toEqual({ from: "2026-12-15", to: "2026-12-22" });
    const crm = cohort.trends.find((t) => t.query === "crm pour pme")!;
    expect(crm).toMatchObject({ compared: true, positionA: 8, positionB: 6, delta: 2 });
    const autre = cohort.trends.find((t) => t.query === "autre requete")!;
    expect(autre).toMatchObject({ compared: true, positionA: 4, positionB: 2 });
  });
  it("requires two windows of the requested size and discloses the need", () => {
    const report = buildTrendHeatmap([first, second, day("2026-12-15", [["crm pour pme", 1]])], { window: 2 });
    const cohort = report.cohorts[0];
    expect(cohort.windowsComparable).toBe(false);
    expect(cohort.sampleStatus).toBe("insufficient-snapshots");
    expect(cohort.needsSnapshots).toBe(4);
    expect(cohort.snapshots).toBe(3);
    expect(cohort.trends).toEqual([]);
    expect(report.heatmap).toEqual([]);
    expect(report.offerSegments).toEqual([]);
  });
  it("never compares across cohorts, even on the same date", () => {
    const google = day("2026-12-01", [["crm pour pme", 5]]);
    const bing = day("2026-12-01", [["crm pour pme", 9]], { engine: "bing" });
    const report = buildTrendHeatmap([google, bing]);
    expect(report.matchedCohorts).toBe(2);
    for (const cohort of report.cohorts) {
      expect(cohort.windowsComparable).toBe(false);
      expect(cohort.sampleStatus).toBe("insufficient-snapshots");
    }
    const segment = report.geographicSegments[0];
    expect(segment.excluded).toHaveLength(2);
    expect(segment.cohorts).toEqual([]);
    expect(segment.sampleStatus).toBe("insufficient-snapshots");
  });
});

describe("trend heatmap — omitted queries and minimum sample", () => {
  it("keeps a query missing from a window non-compared, never a position", () => {
    const report = buildTrendHeatmap([
      day("2026-12-01", [["prix crm", 12], ["crm login", 8]]),
      day("2026-12-08", [["prix crm", 3]]),
    ]);
    const cohort = report.cohorts[0];
    const login = cohort.trends.find((t) => t.query === "crm login")!;
    expect(login).toMatchObject({ compared: false, positionA: 8, positionB: null, delta: null, status: "not-compared" });
    expect(cohort.keywordsTotal).toBe(2);
    expect(cohort.keywordsCompared).toBe(1);
    expect(cohort.sampleStatus).toBe("insufficient-sample");
    expect(report.heatmap.every((cell) => cell.level === "insufficient-sample")).toBe(true);
  });
  it("claims a cohort trend only at the disclosed minimum sample", () => {
    const stable = (n: number, position: number) => day(`2026-12-${String(n).padStart(2, "0")}`, [["a", position], ["b", position], ["c", position]]);
    const thin = buildTrendHeatmap([stable(1, 5), stable(8, 4)]);
    expect(thin.cohorts[0].keywordsCompared).toBe(3);
    expect(thin.cohorts[0].sampleStatus).toBe("ok");
    const thin2 = buildTrendHeatmap([day("2026-12-01", [["a", 5], ["b", 5]]), day("2026-12-08", [["a", 4], ["b", 4]])]);
    expect(thin2.cohorts[0].sampleStatus).toBe("insufficient-sample");
    expect(thin2.cohorts[0].keywordsCompared).toBe(2);
  });
  it("segments queries with the versioned intent table as the offer dimension", () => {
    const report = buildTrendHeatmap([
      day("2026-12-01", [["prix crm", 12], ["comment installer crm", 18], ["crm login", 8]]),
      day("2026-12-08", [["prix crm", 3], ["comment installer crm", 9], ["crm login", 2]]),
    ]);
    const byIntent = new Map(report.cohorts[0].trends.map((t) => [t.intent, t]));
    expect(byIntent.get("transactional")!.query).toBe("prix crm");
    expect(byIntent.get("discovery")!.query).toBe("comment installer crm");
    expect(byIntent.get("navigational")!.query).toBe("crm login");
    expect(report.intentRulesVersion).toBe("intent-rules-fr-en-v1");
  });
});

describe("trend heatmap — segments and heatmap levels", () => {
  /** One comparable cohort, twelve queries in two windows (three per intent),
   * built to cover every disclosed heatmap level without any invented metric. */
  const entries = (positions: Array<number | null>): Array<[string, number | null]> =>
    positions.map((position, i) => [`q${i} ${["prix", "vs", "comment", "login"][i % 4]} ${i}`, position] as [string, number | null]);
  // transactional: three improving, all back only to page two (beyond page one).
  const a = day("2026-12-01", entries([20, 8, 8, 20, 30, 9, 3, 15, 25, 3, 4, 20]));
  // comparison: two improving but already on page one; discovery: two declining;
  // navigational: one query omitted from the recent window stays non-compared.
  const b = day("2026-12-08", entries([12, 3, 3, 12, 15, 2, 9, 9, 18, 9, 11, null]));

  it("grades every heatmap level only from observed positions and tallies", () => {
    const report = buildTrendHeatmap([a, b]);
    const levels = new Map(report.heatmap.map((cell) => [cell.intent, cell.level]));
    // transactional: improving (20→12, 30→15, 25→18) all beyond page one in the recent window.
    expect(levels.get("transactional")).toBe("priority");
    // comparison: improving but back on page one, so the momentum is not an off-page-one opportunity.
    expect(levels.get("comparison")).toBe("promising");
    // discovery: more declining than improving.
    expect(levels.get("discovery")).toBe("watch");
    // navigational: only two compared queries, below the disclosed minimum.
    expect(levels.get("navigational")).toBe("insufficient-sample");
    const transactional = report.heatmap.find((cell) => cell.intent === "transactional")!;
    expect(transactional).toMatchObject({ market: "fr", locale: "fr", keywordsCompared: 3, improving: 3, declining: 0, beyondPageOne: 3 });
    expect(transactional.beyondPageOne).toBeLessThanOrEqual(transactional.keywordsCompared);
  });
  it("discloses the minimum sample and the rule version with the answer", () => {
    const report = buildTrendHeatmap([a, b]);
    expect(report.minComparedSample).toBe(MIN_COMPARED_SAMPLE);
    expect(report.minComparedSample).toBe(3);
    expect(report.pageOneResults).toBe(PAGE_ONE_RESULTS);
    expect(report.heatmapRules).toBe(HEATMAP_RULES_VERSION);
    expect(report.heatmapRules).toBe("heatmap-rules-v1");
    expect(report.notes.join(" ")).toContain("Échantillon minimal divulgué");
    expect(report.notes.join(" ")).toContain("Aucun volume de recherche, CPC ou difficulté");
  });
  it("groups geographic segments by market and locale with per-cohort contributions", () => {
    const mobileB = day("2026-12-08", [["prix crm", 9]], { device: "mobile" });
    const mobileA = day("2026-12-01", [["prix crm", 14]], { device: "mobile" });
    const belgium = day("2026-12-08", [["prix crm", 4]], { market: "be" });
    const report = buildTrendHeatmap([a, b, mobileA, mobileB, belgium]);
    expect(report.geographicSegments).toHaveLength(2);
    const france = report.geographicSegments.find((s) => s.market === "fr")!;
    expect(france.locale).toBe("fr");
    expect(france.cohorts).toHaveLength(2);
    expect(france.cohorts.map((c) => c.dimensions.device).sort()).toEqual(["desktop", "mobile"]);
    expect(france.keywordsCompared).toBe(12);
    expect(france.excluded).toHaveLength(0);
    const belgian = report.geographicSegments.find((s) => s.market === "be")!;
    expect(belgian.cohorts).toEqual([]);
    expect(belgian.excluded).toHaveLength(1);
    expect(belgian.excluded[0]).toMatchObject({ snapshots: 1, needsSnapshots: 2 });
    expect(belgian.sampleStatus).toBe("insufficient-snapshots");
  });
  it("tallies offer segments by intent with their own sample status", () => {
    const report = buildTrendHeatmap([a, b]);
    const offer = new Map(report.offerSegments.map((s) => [s.intent, s]));
    expect(offer.get("transactional")).toMatchObject({ keywordsTotal: 3, keywordsCompared: 3, improving: 3, sampleStatus: "ok" });
    expect(offer.get("navigational")).toMatchObject({ keywordsTotal: 3, keywordsCompared: 2, sampleStatus: "insufficient-sample" });
    expect(report.offerSegments.map((s) => s.intent)).toEqual(["navigational", "transactional", "comparison", "discovery"]);
  });
  it("retains the method, provenance and zero cost, deterministic and duplicate-safe", () => {
    const first = buildTrendHeatmap([b, a, a]);
    const second = buildTrendHeatmap([a, b]);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first.cohorts[0].snapshots).toBe(2);
    expect(first.method).toBe(TREND_HEATMAP_METHOD);
    expect(first.method).toBe("trend-heatmap-v1");
    expect(first.provenance).toBe("tenant-import");
    expect(first.coverage).toBe("submitted-rows-only");
    expect(first.thirdPartyCostUsd).toBe(0);
    expect(first.cohorts[0].dates).toEqual([
      { date: "2026-12-01", rows: 12 },
      { date: "2026-12-08", rows: 12 },
    ]);
  });
});

describe("trend heatmap — route", () => {
  const tenant = { id: "acme", status: "active", domains: ["Acme.fr"], gscProperties: [], ga4Properties: [] };
  const ctxOf = (role: string, body: Record<string, unknown> = {}): HandlerContext =>
    ({ url: "", body, user: { sub: "user-1", preferred_username: "user-1", realm_access: { roles: [] } }, tenancy: { tenant, memberships: [{ id: "acme", role }] } }) as unknown as HandlerContext;

  const inScope = day("2026-12-01", [["prix crm", 12]]);
  const otherScope = snapshotOf(sampleOf({ observedOn: "2026-12-01", rows: rowsOf([["prix crm", 8]]) }), "not-my-scope");
  const state = {
    freeRankHistory: [inScope, otherScope, day("2026-12-08", [["prix crm", 3]])],
    growthMemory: { memory: { competitors: ["rival.fr"] } },
  };

  it("serves the trends to a member and scopes to the tenant's own snapshots", async () => {
    const report = await trendHeatmap(ctxOf("member"), { readState: () => state });
    expect(report.matchedCohorts).toBe(1);
    expect(report.cohorts[0].snapshots).toBe(2);
    expect(report.cohorts[0].trends[0]).toMatchObject({ query: "prix crm", compared: true, delta: 9 });
  });
  it("applies the requested filters to the stored snapshots", async () => {
    const report = await trendHeatmap(ctxOf("member", { engine: "bing" }), { readState: () => state });
    expect(report.matchedCohorts).toBe(0);
    expect(report.cohorts).toEqual([]);
  });
  it("refuses unknown filter fields on the route as well", async () => {
    await expect(Promise.resolve().then(() => trendHeatmap(ctxOf("tenant-admin", { market: "fr", windowSize: 2 }), { readState: () => state }))).rejects.toThrow("UNKNOWN_TREND_FIELD");
  });
  it("refuses a request without tenant membership", async () => {
    const ctx = { url: "", body: {}, user: { sub: "user-1", preferred_username: "user-1", realm_access: { roles: [] } }, tenancy: { tenant, memberships: [] } } as unknown as HandlerContext;
    await expect(Promise.resolve().then(() => trendHeatmap(ctx, { readState: () => state }))).rejects.toThrow();
  });
});
