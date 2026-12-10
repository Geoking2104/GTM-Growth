import { describe, expect, it } from "vitest";
import {
  buildCompetitorHistory,
  competitorRankHistory,
  parseCompetitorHistoryFilters,
  COMPETITOR_HISTORY_METHOD,
  type HistorySnapshot,
} from "../src/console/competitor-rank-history.js";
import { cohortOf, scopeOfTenant } from "../src/console/free-rank-history.js";
import type { HandlerContext } from "../src/console/util.js";

const sampleOf = (over: Partial<HistorySnapshot["sample"]> = {}): HistorySnapshot["sample"] => ({
  engine: "google", market: "fr", language: "fr", device: "desktop", depth: 10,
  observedOn: "2026-12-01", provenance: "tenant-import", coverage: "submitted-rows-only",
  rows: [],
  ...over,
});

const snapshotOf = (sample: HistorySnapshot["sample"], scope: string): HistorySnapshot =>
  ({ id: `${sample.observedOn}-${sample.engine}-${sample.device}`, cohort: cohortOf(sample), scope, storedAt: `${sample.observedOn}T10:00:00.000Z`, sample });

const scope = scopeOfTenant({ domains: ["Acme.fr"] }, ["rival.fr", "other.fr"]);

const rowOf = (query: string, own: number | null, rivals: Array<[string, number]>) => ({
  query,
  own: own === null ? null : { domain: "acme.fr", page: `https://acme.fr/${query.split(" ")[0]}`, position: own },
  competitors: rivals.map(([domain, position]) => ({ domain, page: `https://${domain}/${query.split(" ")[0]}`, position })),
});

describe("competitor rank history — filters", () => {
  it("parses bounded filters and maps locale to the language dimension", () => {
    expect(parseCompetitorHistoryFilters({})).toEqual({});
    expect(parseCompetitorHistoryFilters({ engine: " google ", locale: "fr", depth: "10" })).toEqual({ engine: "google", locale: "fr", depth: 10 });
    expect(parseCompetitorHistoryFilters({ engine: "  " })).toEqual({});
  });
  it("refuses unknown fields and invalid values instead of ignoring them", () => {
    expect(() => parseCompetitorHistoryFilters({ cohort: "x" })).toThrow("UNKNOWN_COMPETITOR_HISTORY_FIELD");
    expect(() => parseCompetitorHistoryFilters({ depth: 0 })).toThrow("INVALID_COMPETITOR_HISTORY_FILTER");
    expect(() => parseCompetitorHistoryFilters({ depth: 1.5 })).toThrow("INVALID_COMPETITOR_HISTORY_FILTER");
    expect(() => parseCompetitorHistoryFilters({ engine: 5 })).toThrow("INVALID_COMPETITOR_HISTORY_FILTER");
    expect(() => parseCompetitorHistoryFilters([1])).toThrow("INVALID_COMPETITOR_HISTORY_FILTER");
  });
});

describe("competitor rank history — matched cohorts", () => {
  const googleA = snapshotOf(sampleOf({ observedOn: "2026-12-01", rows: [rowOf("crm pour pme", 3, [["rival.fr", 1]])] }), scope);
  const googleB = snapshotOf(sampleOf({ observedOn: "2026-12-08", rows: [rowOf("crm pour pme", 2, [["rival.fr", 4]])] }), scope);
  const bingA = snapshotOf(sampleOf({ engine: "bing", observedOn: "2026-12-01", rows: [rowOf("crm pour pme", 9, [["rival.fr", 5]])] }), scope);

  it("compares only within a matched cohort, never across cohorts", () => {
    const report = buildCompetitorHistory([googleA, bingA, googleB], { engine: "google" });
    expect(report.matchedCohorts).toBe(1);
    expect(report.cohorts).toHaveLength(1);
    const cohort = report.cohorts[0];
    expect(cohort.dimensions).toEqual({ engine: "google", market: "fr", locale: "fr", device: "desktop", depth: 10 });
    expect(cohort.dates.map((d) => d.date)).toEqual(["2026-12-01", "2026-12-08"]);
    const rival = cohort.queries[0].competitors[0];
    expect(rival.points.map((p) => p.position)).toEqual([1, 4]);
    expect(rival.delta).toBe(-3);
  });
  it("keeps every cohort when no filter is given, each compared internally", () => {
    const report = buildCompetitorHistory([googleA, bingA, googleB]);
    expect(report.matchedCohorts).toBe(2);
    const google = report.cohorts.find((c) => c.dimensions.engine === "google")!;
    const bing = report.cohorts.find((c) => c.dimensions.engine === "bing")!;
    expect(google.queries[0].competitors[0].points.map((p) => p.position)).toEqual([1, 4]);
    expect(bing.queries[0].competitors[0].points.map((p) => p.position)).toEqual([5]);
  });
  it("filters on market, locale, device and depth", () => {
    const mobile = snapshotOf(sampleOf({ device: "mobile", observedOn: "2026-12-01", rows: [rowOf("crm", 5, [["rival.fr", 2]])] }), scope);
    expect(buildCompetitorHistory([googleA, mobile], { device: "mobile" }).matchedCohorts).toBe(1);
    expect(buildCompetitorHistory([googleA, mobile], { device: "mobile" }).cohorts[0].dimensions.device).toBe("mobile");
    expect(buildCompetitorHistory([googleA], { locale: "fr" }).matchedCohorts).toBe(1);
    expect(buildCompetitorHistory([googleA], { locale: "en" }).matchedCohorts).toBe(0);
    expect(buildCompetitorHistory([googleA], { depth: 10 }).matchedCohorts).toBe(1);
    expect(buildCompetitorHistory([googleA], { market: "fr" }).matchedCohorts).toBe(1);
  });
});

describe("competitor rank history — omitted rows are not proof of absence", () => {
  const day1 = snapshotOf(sampleOf({ observedOn: "2026-12-01", rows: [rowOf("crm pour pme", 3, [["rival.fr", 1], ["other.fr", 7]])] }), scope);
  const day2 = snapshotOf(sampleOf({ observedOn: "2026-12-08", rows: [rowOf("crm pour pme", 2, [["rival.fr", 4]])] }), scope);
  const day3 = snapshotOf(sampleOf({ observedOn: "2026-12-15", rows: [rowOf("crm pour pme", 1, [["rival.fr", 6], ["other.fr", 9]])] }), scope);

  it("marks an omitted competitor row as unknown, never as a position", () => {
    const report = buildCompetitorHistory([day1, day2, day3]);
    const other = report.cohorts[0].queries[0].competitors.find((c) => c.domain === "other.fr")!;
    expect(other.points.map((p) => [p.date, p.present, p.position])).toEqual([
      ["2026-12-01", true, 7],
      ["2026-12-08", false, null],
      ["2026-12-15", true, 9],
    ]);
    expect(other.observed).toBe(2);
    expect(other.omitted).toBe(1);
    expect(other.delta).toBe(-2);
  });
  it("reports the sample size of every date so the boundary stays visible", () => {
    const report = buildCompetitorHistory([day1, day2, day3]);
    expect(report.cohorts[0].dates).toEqual([{ date: "2026-12-01", rows: 1 }, { date: "2026-12-08", rows: 1 }, { date: "2026-12-15", rows: 1 }]);
  });
  it("keeps the own-domain series explicit, null when the query is not in the sample", () => {
    const day4 = snapshotOf(sampleOf({ observedOn: "2026-12-22", rows: [rowOf("autre requete", null, [["rival.fr", 3]])] }), scope);
    const report = buildCompetitorHistory([day1, day4]);
    const crm = report.cohorts[0].queries.find((q) => q.query === "crm pour pme")!;
    expect(crm.own.map((p) => p.position)).toEqual([3, null]);
  });
  it("never invents a delta with fewer than two present points", () => {
    const report = buildCompetitorHistory([day2]);
    expect(report.cohorts[0].queries[0].competitors[0].delta).toBeNull();
    const once = buildCompetitorHistory([day1, day2]);
    expect(once.cohorts[0].queries[0].competitors.find((c) => c.domain === "other.fr")!.delta).toBeNull();
  });
  it("retains the time, the method and the provenance with every answer", () => {
    const report = buildCompetitorHistory([day1, day2, day3]);
    expect(report.method).toBe(COMPETITOR_HISTORY_METHOD);
    expect(report.method).toBe("competitor-rank-history-v1");
    expect(report.provenance).toBe("tenant-import");
    expect(report.coverage).toBe("submitted-rows-only");
    expect(report.thirdPartyCostUsd).toBe(0);
    expect(report.note).toContain("preuve d'absence");
    expect(report.cohorts[0].queries[0].competitors[0].points[0].date).toBe("2026-12-01");
  });
  it("is deterministic whatever the input order, with duplicate ids collapsed", () => {
    const first = buildCompetitorHistory([day3, day1, day2]);
    const second = buildCompetitorHistory([day2, day2, day1, day3]);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first.cohorts[0].snapshots).toBe(3);
  });
});

describe("competitor rank history — route", () => {
  const tenant = { id: "acme", status: "active", domains: ["Acme.fr"], gscProperties: [], ga4Properties: [] };
  const ctxOf = (role: string, body: Record<string, unknown> = {}): HandlerContext =>
    ({ url: "", body, user: { sub: "user-1", preferred_username: "user-1", realm_access: { roles: [] } }, tenancy: { tenant, memberships: [{ id: "acme", role }] } }) as unknown as HandlerContext;

  const inScope = snapshotOf(sampleOf({ observedOn: "2026-12-01", rows: [rowOf("crm pour pme", 3, [["rival.fr", 1]])] }), scope);
  const otherScope = snapshotOf(sampleOf({ observedOn: "2026-12-01", rows: [rowOf("crm pour pme", 8, [["rival.fr", 1]])] }), "not-my-scope");

  const state = {
    freeRankHistory: [inScope, otherScope],
    growthMemory: { memory: { competitors: ["rival.fr", "other.fr"] } },
  };

  it("serves the matched cohorts to a member and scopes to the tenant's own snapshots", async () => {
    const report = await competitorRankHistory(ctxOf("member"), { readState: () => state });
    expect(report.matchedCohorts).toBe(1);
    expect(report.cohorts[0].snapshots).toBe(1);
    expect(report.cohorts[0].queries[0].own[0].position).toBe(3);
  });
  it("applies the requested filters to the stored snapshots", async () => {
    const report = await competitorRankHistory(ctxOf("member", { engine: "bing" }), { readState: () => state });
    expect(report.matchedCohorts).toBe(0);
    expect(report.cohorts).toEqual([]);
  });
  it("refuses unknown filter fields on the route as well", async () => {
    await expect(Promise.resolve().then(() => competitorRankHistory(ctxOf("tenant-admin", { competitor: "rival.fr" }), { readState: () => state }))).rejects.toThrow("UNKNOWN_COMPETITOR_HISTORY_FIELD");
  });
  it("refuses a request without tenant membership", async () => {
    const ctx = { url: "", body: {}, user: { sub: "user-1", preferred_username: "user-1", realm_access: { roles: [] } }, tenancy: { tenant, memberships: [] } } as unknown as HandlerContext;
    await expect(Promise.resolve().then(() => competitorRankHistory(ctx, { readState: () => state }))).rejects.toThrow();
  });
});
