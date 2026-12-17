import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { addKeywordsToSet, createKeywordSet } from "../src/console/keyword-sets-store.js";
import { competitionMcpDefinitions } from "../src/console/competition-mcp.js";
import {
  COMPETITORS_MAX,
  ATLAS_METRIC_VERSION,
  ASSISTANT_METRIC_VERSION,
  addCompetitorToPanel,
  archiveCompetitorPanel,
  createCompetitorPanel,
  getCompetitorPanel,
  importConfirmedFacts,
  importRankObservations,
  listCompetitorPanels,
  listPanelCohorts,
  removeCompetitorFromPanel,
  validateCohort,
  cohortKey,
  type AdCopyRow,
  type AdObservationRow,
  type AdSpendRow,
  type AiAnswerRow,
  type AiCohortRow,
  type AiMentionRow,
  type AssistantAnswerRow,
  type ConfirmedFactRow,
  type GapComputationRecord,
  type CreativeClaimRow,
  type CreativeRow,
  type PlaCopyRow,
  type PlaObservationRow,
  type BacklinkEdgeRow,
  type BacklinkProspectRow,
  type CompetitorPanelRow,
  type MarketSizeRow,
  type ObservationInput,
  type RankObservationRow,
  type TrafficRecordRow,
} from "../src/console/competitor-research-store.js";
import {
  EDITORIAL_QUALITY,
  GAP_WEIGHTS,
  INTENT_WEIGHTS,
  classifyGap,
  cohortIncompatibilities,
  competitorResearchRoutes,
  computeAssistantAnswer,
  computeAtlas,
  computeBacklinkGap,
  computeKeywordGap,
  computePositionTracking,
  computeTrafficMarket,
  computeAds,
  computePla,
  computeTopPages,
  computeAiVisibility,
  computeDisplay,
  cohortWindowDays,
  type AiVisibilityComputation,
  type PositionTrackingComputation,
  latestObservations,
  opportunity,
  trackingIncompatibilities,
} from "../src/console/competitor-research.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "competitor-research-"));
afterEach(() => { closeOpsStores(); });

const COHORT = { engine: "google" as const, market: "FR", locale: "fr-FR", device: "all" as const, depth: 10 as const, windowStart: "2026-11-01", windowEnd: "2026-11-30" };
const OTHER_COHORT = { ...COHORT, windowStart: "2026-12-01", windowEnd: "2026-12-31" };

function panelFixture(overrides: Partial<CompetitorPanelRow> = {}): CompetitorPanelRow {
  return {
    id: "panel-1", name: "FR — CRM", ownDomain: "acme.fr",
    competitors: [{ domain: "rival.fr", label: "Rival", colour: "#7c3aed", addedBy: "admin", addedAt: "2026-12-01T09:00:00.000Z" }],
    market: "FR", locale: "fr-FR", engine: "google", device: "all",
    status: "active", version: 2, archiveReason: null, createdBy: "admin",
    createdAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-01T09:00:00.000Z",
    ...overrides,
  };
}

function observationFixture(overrides: Partial<RankObservationRow> = {}): RankObservationRow {
  return {
    observationId: "obs-1", panelId: "panel-1", cohort: COHORT,
    keyword: "crm pme", norm: "crm pme", domain: "acme.fr",
    position: 4, url: "https://acme.fr/crm", observedAt: "2026-11-05",
    method: "serp-import", provider: null,
    ...overrides,
  };
}

function edgeFixture(overrides: Partial<BacklinkEdgeRow> = {}): BacklinkEdgeRow {
  return {
    edgeId: "e1", panelId: "panel-1", methodCohort: "cc-2026-11",
    sourceUrl: "https://press.example.com/guide-crm", sourceDomain: "press.example.com",
    targetUrl: "https://rival.fr/crm", targetDomain: "rival.fr",
    anchor: "meilleur CRM", follow: true, firstSeen: "2026-11-05", lastSeen: "2026-11-20",
    verification: "host-graph", method: "common-crawl", evidenceId: "e1",
    ...overrides,
  };
}

const twoCompetitorPanel = (overrides: Partial<CompetitorPanelRow> = {}): CompetitorPanelRow => panelFixture({
  competitors: [
    { domain: "rival.fr", label: "Rival", colour: "#7c3aed", addedBy: "admin", addedAt: "2026-12-01T09:00:00.000Z" },
    { domain: "autre.fr", label: "Autre", colour: "#ec4899", addedBy: "admin", addedAt: "2026-12-01T09:00:00.000Z" },
  ],
  ...overrides,
});

/* ---------------- gap-v1 engine (pure, deterministic) ---------------- */

describe("gap-v1 typology (CR-01)", () => {
  it("classifies the five gap types from observations only, never from invented data", () => {
    expect(classifyGap(null, [5])).toBe("missing"); // own unobserved, competitor observed
    expect(classifyGap(null, [null])).toBe("untapped"); // nothing observed anywhere
    expect(classifyGap(12, [2])).toBe("weak"); // own ≥ 11, competitor ≤ 3
    expect(classifyGap(2, [null, 15])).toBe("strong"); // own ≤ 3, no competitor ≤ 10
    expect(classifyGap(5, [null])).toBe("untapped"); // no competitor in the top 10
    expect(classifyGap(4, [7])).toBe("shared"); // both observed in the top 10
  });

  it("applies the documented precedence: missing beats untapped", () => {
    expect(classifyGap(null, [9])).toBe("missing");
    expect(classifyGap(2, [4])).toBe("shared"); // own ≤ 3 but a competitor ≤ 10: shared, not strong
    expect(classifyGap(2, [11, null])).toBe("strong");
  });
});

describe("opportunity score (gap-v1)", () => {
  it("multiplies transparent, versioned weights and keeps unknown intent unknown", () => {
    expect(opportunity({ gapType: "missing", intent: "transactional", feasibility: "asset" }).score).toBe(100);
    expect(opportunity({ gapType: "weak", intent: "comparison", feasibility: "memory" }).score).toBe(43.2);
    expect(opportunity({ gapType: "missing", intent: "discovery" }).score).toBe(GAP_WEIGHTS.missing * INTENT_WEIGHTS.discovery * 0.3 * 100);
    expect(opportunity({ gapType: "strong", intent: "transactional", feasibility: "asset" }).score).toBe(0);
    const unknown = opportunity({ gapType: "missing" });
    expect(unknown.score).toBeNull();
    expect(unknown.unknownReason).toMatch(/Intention non renseignée/);
    expect(opportunity({ gapType: "missing", intent: "guess" as never })).toEqual(unknown); // invalid intent never becomes a guess
  });
});

describe("matched cohort (CR-01)", () => {
  it("lists cohort incompatibilities explicitly instead of merging", () => {
    const mismatches = cohortIncompatibilities(COHORT, { ...OTHER_COHORT, engine: "bing" });
    expect(mismatches).toContain("moteur : google ≠ bing");
    expect(mismatches.some((m) => m.startsWith("fenêtre :"))).toBe(true);
    expect(cohortIncompatibilities(COHORT, OTHER_COHORT)).toEqual([`fenêtre : ${COHORT.windowStart} → ${COHORT.windowEnd} ≠ ${OTHER_COHORT.windowStart} → ${OTHER_COHORT.windowEnd}`]);
    expect(cohortIncompatibilities(COHORT, COHORT)).toEqual([]);
  });

  it("validates cohort fields and refuses an inverted window", () => {
    expect(cohortKey(validateCohort(COHORT))).toBe(cohortKey(COHORT));
    expect(() => validateCohort({ ...COHORT, depth: 25 })).toThrow(/Profondeur invalide/);
    expect(() => validateCohort({ ...COHORT, windowStart: "2026-11-30", windowEnd: "2026-11-01" })).toThrow(/après la date de fin/);
    expect(() => validateCohort({ ...COHORT, windowStart: "garbage" })).toThrow(/Date invalide/);
  });
});

describe("deterministic computation (CR-01)", () => {
  const keywords = [
    { keyword: "CRM pour PME", norm: "crm pour pme", intent: "transactional" as const },
    { keyword: "comparatif crm", norm: "comparatif crm", intent: "comparison" as const },
    { keyword: "logiciel crm", norm: "logiciel crm" },
  ];
  const observations = [
    observationFixture({ observationId: "o1", keyword: "CRM pour PME", norm: "crm pour pme", domain: "rival.fr", position: 5, observedAt: "2026-11-05" }),
    observationFixture({ observationId: "o2", keyword: "CRM pour PME", norm: "crm pour pme", domain: "rival.fr", position: 3, observedAt: "2026-11-20" }), // latest wins
    observationFixture({ observationId: "o3", keyword: "comparatif crm", norm: "comparatif crm", domain: "acme.fr", position: 12, observedAt: "2026-11-06" }),
    observationFixture({ observationId: "o4", keyword: "comparatif crm", norm: "comparatif crm", domain: "rival.fr", position: 2, observedAt: "2026-11-06" }),
    observationFixture({ observationId: "o5", keyword: "logiciel crm", norm: "logiciel crm", domain: "acme.fr", position: 2, observedAt: "2026-11-07" }),
  ];

  it("keeps the latest observation per (keyword, domain) with a deterministic tie-break", () => {
    const latest = latestObservations(observations);
    expect(latest.get("crm pour pme|rival.fr")?.observationId).toBe("o2");
    expect(latest.size).toBe(4); // 4 distinct (keyword, domain) observed pairs
  });

  it("computes the same byte-identical gap from the same retained evidence", () => {
    const panel = panelFixture();
    const first = computeKeywordGap({ panel, cohort: COHORT, keywords, observations, sampleMinimum: 1 });
    const second = computeKeywordGap({ panel, cohort: COHORT, keywords, observations, sampleMinimum: 1 });
    expect(second).toEqual(first);
    expect(first.metricVersion).toBe("gap-v1");
  });

  it("classifies rows, keeps absence of observation explicit and never a zero", () => {
    const computation = computeKeywordGap({ panel: panelFixture(), cohort: COHORT, keywords, observations, sampleMinimum: 1 });
    const byNorm = new Map(computation.rows.map((row) => [row.keyword, row]));
    expect(byNorm.get("CRM pour PME")).toMatchObject({ gapType: "missing", ownPosition: null });
    expect(byNorm.get("CRM pour PME")!.noObservation).toEqual(["acme.fr"]); // never a 0, never a proof of absence
    expect(byNorm.get("CRM pour PME")!.competitorPositions).toEqual({ "rival.fr": 3 });
    expect(byNorm.get("comparatif crm")).toMatchObject({ gapType: "weak", ownPosition: 12 });
    expect(byNorm.get("logiciel crm")).toMatchObject({ gapType: "strong" });
    expect(byNorm.get("logiciel crm")!.competitorPositions).toEqual({ "rival.fr": null });
    expect(byNorm.get("logiciel crm")!.noObservation).toEqual(["rival.fr"]);
    expect(computation.summary.countsByGapType).toEqual({ missing: 1, weak: 1, strong: 1, shared: 0, untapped: 0 });
  });

  it("keeps an unknown intent as an unknown opportunity and never guesses a score", () => {
    const computation = computeKeywordGap({ panel: panelFixture(), cohort: COHORT, keywords, observations, sampleMinimum: 1 });
    const row = computation.rows.find((r) => r.keyword === "logiciel crm")!;
    expect(row.intent).toBeNull();
    expect(row.opportunity.score).toBeNull();
    expect(row.opportunity.unknownReason).toMatch(/n’est jamais devinée/);
    expect(computation.rows.every((r) => r.withoutVolume === true)).toBe(true); // volume is never in the formula
  });

  it("flags sides under the disclosed sample minimum instead of dropping or inflating them", () => {
    const computation = computeKeywordGap({ panel: panelFixture(), cohort: COHORT, keywords, observations, sampleMinimum: 30 });
    expect(computation.summary.insufficientSample).toBe(true);
    expect(computation.summary.confidence).toBe("low");
    expect(computation.summary.sampleMinimum).toBe(30);
    expect(computation.summary.samples.find((s) => s.domain === "acme.fr")?.observed).toBe(2);
    expect(computation.rows).toHaveLength(3); // data still returned, flagged
  });
});

/* ---------------- store ---------------- */

describe("competitor panel store (CR-01)", () => {
  it("creates panels with an explicit own domain and never infers competitors", () => {
    process.env.OPS_STORE_PATH = dir();
    const panel = createCompetitorPanel("acme", { name: "FR — CRM", ownDomain: "https://ACME.fr/chemin", market: "FR", locale: "fr-FR", engine: "google", device: "all" });
    expect(panel.ownDomain).toBe("acme.fr");
    expect(panel.competitors).toEqual([]);
    expect(panel.version).toBe(1);
    expect(listCompetitorPanels("acme")).toHaveLength(1);
    expect(() => createCompetitorPanel("acme", { name: "fr — crm", ownDomain: "acme.fr", market: "FR", locale: "fr-FR", engine: "google", device: "all" })).toThrow(/existe déjà/);
    expect(() => createCompetitorPanel("acme", { name: "Mauvais", ownDomain: "pas un domaine", market: "FR", locale: "fr-FR", engine: "google", device: "all" })).toThrow(/Domaine invalide/);
    expect(() => createCompetitorPanel("ACME", { name: "X", ownDomain: "acme.fr", market: "FR", locale: "fr-FR", engine: "google", device: "all" })).toThrow(/Invalid tenant/);
  });

  it("validates competitors: never self, never duplicated, bounded, every change is a new version", () => {
    process.env.OPS_STORE_PATH = dir();
    const panel = createCompetitorPanel("acme", { name: "FR — CRM", ownDomain: "acme.fr", market: "FR", locale: "fr-FR", engine: "google", device: "all" });
    expect(addCompetitorToPanel("acme", panel.id, { domain: "rival.fr" }).version).toBe(2);
    expect(() => addCompetitorToPanel("acme", panel.id, { domain: "acme.fr" })).toThrow(/propre domaine/);
    expect(() => addCompetitorToPanel("acme", panel.id, { domain: "RIVAL.FR" })).toThrow(/déjà dans le panneau/);
    expect(removeCompetitorFromPanel("acme", panel.id, "rival.fr").version).toBe(3);
    for (const domain of ["a.fr", "b.fr", "c.fr", "d.fr"]) addCompetitorToPanel("acme", panel.id, { domain });
    expect(() => addCompetitorToPanel("acme", panel.id, { domain: "e.fr" })).toThrow(new RegExp(`Limite de ${COMPETITORS_MAX} concurrents`));
    expect(getCompetitorPanel("acme", panel.id).competitors).toHaveLength(4);
  });

  it("archives softly: hidden from the list, evidence kept, writes refused", () => {
    process.env.OPS_STORE_PATH = dir();
    const panel = createCompetitorPanel("acme", { name: "FR — CRM", ownDomain: "acme.fr", market: "FR", locale: "fr-FR", engine: "google", device: "all" });
    archiveCompetitorPanel("acme", panel.id, "Plus suivie");
    expect(listCompetitorPanels("acme")).toHaveLength(0);
    expect(getCompetitorPanel("acme", panel.id)).toMatchObject({ status: "archived", archiveReason: "Plus suivie" });
    expect(() => addCompetitorToPanel("acme", panel.id, { domain: "rival.fr" })).toThrow(/archivé/);
    expect(() => archiveCompetitorPanel("acme", panel.id)).toThrow(/déjà archivé/);
    expect(() => getCompetitorPanel("blogilvista", panel.id)).toThrow(/introuvable/); // tenant isolation
  });
});

describe("authorized observation imports (CR-01)", () => {
  const seedPanel = () => {
    const panel = createCompetitorPanel("acme", { name: "FR — CRM", ownDomain: "acme.fr", market: "FR", locale: "fr-FR", engine: "google", device: "all" });
    addCompetitorToPanel("acme", panel.id, { domain: "rival.fr" });
    return getCompetitorPanel("acme", panel.id);
  };
  const row = (overrides: Partial<ObservationInput> = {}): ObservationInput => ({
    keyword: "crm pme", domain: "rival.fr", position: 5, observedAt: "2026-11-05", method: "serp-import", ...overrides,
  });

  it("imports bounded, single-cohort observations and reports duplicates, never merging them", () => {
    process.env.OPS_STORE_PATH = dir();
    const panel = seedPanel();
    const first = importRankObservations("acme", panel.id, COHORT, [row(), row({ position: 9, domain: "acme.fr" })]);
    expect(first.added).toBe(2);
    expect(first.duplicates).toHaveLength(0);
    const second = importRankObservations("acme", panel.id, COHORT, [row()]);
    expect(second.added).toBe(0);
    expect(second.duplicates).toHaveLength(1);
    expect(second.duplicates[0]).toMatchObject({ keyword: "crm pme", domain: "rival.fr", observedAt: "2026-11-05" });
    expect(second.duplicates[0].keptObservationId).toBeTruthy(); // the kept evidence is named, never merged
    const sameBatch = importRankObservations("acme", panel.id, COHORT, [row({ position: 8, observedAt: "2026-11-10" }), row({ position: 8, observedAt: "2026-11-10" })]);
    expect(sameBatch.added).toBe(1);
    expect(sameBatch.duplicates).toHaveLength(1);
    expect(importRankObservations("acme", panel.id, OTHER_COHORT, [row()]).cohort).toEqual(OTHER_COHORT);
    expect(listPanelCohorts("acme", panel.id)).toHaveLength(2); // two distinct cohorts, never pooled
  });

  it("keeps the import fail-closed: panel domains only, allowed methods, honest positions", () => {
    process.env.OPS_STORE_PATH = dir();
    const panel = seedPanel();
    expect(() => importRankObservations("acme", panel.id, COHORT, [row({ domain: "elsewhere.fr" })])).toThrow(/hors panneau/);
    expect(() => importRankObservations("acme", panel.id, COHORT, [row({ method: "scraping" as ObservationInput["method"] })])).toThrow(/Méthode d’observation non autorisée/);
    expect(() => importRankObservations("acme", panel.id, COHORT, [row({ position: 0 })])).toThrow(/Position invalide/);
    expect(importRankObservations("acme", panel.id, COHORT, [row({ domain: "acme.fr", position: null })]).added).toBe(1); // null = no observation, accepted
    expect(() => importRankObservations("acme", panel.id, COHORT, Array.from({ length: 1001 }, (_, i) => row({ keyword: `mot ${i}` })))).toThrow(/1000 observations maximum/);
    expect(() => importRankObservations("blogilvista", panel.id, COHORT, [row()])).toThrow(/introuvable/); // tenant isolation
  });
});

/* ---------------- routes ---------------- */

describe("competitor research routes (CR-01)", () => {
  const routes = competitorResearchRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: [] } },
    ...extra,
  }) as unknown as HandlerContext;
  const setWith = async (keywords: string[]) => {
    const set = createKeywordSet("acme", "Offre CRM");
    addKeywordsToSet("acme", set.id, "manual", keywords.map((keyword) => ({ keyword })));
    return set;
  };

  it("guards panel writes with adminOnly and the tenant scope", () => {
    expect(routes.get("/competitor-research/panel/create")?.adminOnly).toBe(true);
    expect(routes.get("/competitor-research/panel/add-competitor")?.adminOnly).toBe(true);
    expect(routes.get("/competitor-research/panel/remove-competitor")?.adminOnly).toBe(true);
    expect(routes.get("/competitor-research/panel/archive")?.adminOnly).toBe(true);
    expect(routes.get("/competitor-research/panel/list")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/keyword-gap")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/observations/import")?.adminOnly).toBeFalsy();
  });

  it("creates a panel only on a tenant-owned own domain, with the no-fetch note", async () => {
    process.env.OPS_STORE_PATH = dir();
    await expect(routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "rival.fr" } })))
      .rejects.toThrow(/hors périmètre/);
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string }; note: string };
    expect(created.panel).toMatchObject({ ownDomain: "acme.fr", version: 1 });
    expect(created.note).toMatch(/Aucune donnée n’est récupérée/);
  });

  it("runs the honest flow: declare, import, compute, retain — with evidence and notes", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
    const set = await setWith(["crm pour pme", "comparatif crm", "logiciel crm"]);

    const imported = await routes.get("/competitor-research/observations/import")!.handler(ctx({ body: {
      panelId,
      engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10,
      windowStart: COHORT.windowStart, windowEnd: COHORT.windowEnd,
      rows: [
        { keyword: "crm pour pme", domain: "rival.fr", position: 5, observedAt: "2026-11-05", method: "serp-import" },
        { keyword: "comparatif crm", domain: "acme.fr", position: 12, observedAt: "2026-11-06", method: "serp-import" },
        { keyword: "comparatif crm", domain: "rival.fr", position: 2, observedAt: "2026-11-06", method: "serp-import" },
        { keyword: "logiciel crm", domain: "acme.fr", position: 2, observedAt: "2026-11-07", method: "serp-import" },
      ],
    } })) as { added: number; note: string };
    expect(imported.added).toBe(4);
    expect(imported.note).toMatch(/jamais fusionnés/);

    const gap = await routes.get("/competitor-research/keyword-gap")!.handler(ctx({ body: {
      panelId, keywordSetId: set.id,
      engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10,
      windowStart: COHORT.windowStart, windowEnd: COHORT.windowEnd,
      intents: { "crm pour pme": "transactional", "comparatif crm": "comparison" },
      feasibility: { "crm pour pme": "asset" },
    } })) as {
      panel: { version: number }; rows: Array<{ keyword: string; gapType: string; ownPosition: number | null; competitorPositions: Record<string, number | null>; opportunity: { score: number | null }; evidenceIds: string[]; noObservation: string[] }>;
      summary: { countsByGapType: Record<string, number>; insufficientSample: boolean; confidence: string }; metricVersion: string; note: string; computations: Array<{ metricVersion: string }>;
    };
    expect(gap.metricVersion).toBe("gap-v1");
    expect(gap.panel.version).toBe(2);
    const byKeyword = new Map(gap.rows.map((r) => [r.keyword, r]));
    expect(byKeyword.get("crm pour pme")).toMatchObject({ gapType: "missing", ownPosition: null });
    expect(byKeyword.get("crm pour pme")!.opportunity.score).toBe(100);
    expect(byKeyword.get("comparatif crm")).toMatchObject({ gapType: "weak" });
    expect(byKeyword.get("logiciel crm")).toMatchObject({ gapType: "strong" });
    expect(byKeyword.get("logiciel crm")!.noObservation).toEqual(["rival.fr"]);
    expect(byKeyword.get("crm pour pme")!.evidenceIds).toHaveLength(1); // evidence travels with the row
    expect(gap.summary.countsByGapType).toEqual({ missing: 1, weak: 1, strong: 1, shared: 0, untapped: 0 });
    expect(gap.summary.insufficientSample).toBe(true); // disclosed minimum, data still returned
    expect(gap.summary.confidence).toBe("low");
    expect(gap.note).toMatch(/hypothèse pondérée/);
    expect(gap.computations[0]).toMatchObject({ metricVersion: "gap-v1" }); // retained, reproducible

    const history = await routes.get("/competitor-research/gap/history")!.handler(ctx({ body: { panelId } })) as { computations: Array<{ panelId: string }> };
    expect(history.computations).toHaveLength(1);
    expect(history.computations[0].panelId).toBe(panelId);
  });

  it("refuses a mismatched cohort with the incompatibilities listed, never a merged chart", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
    const set = await setWith(["crm pme"]);
    await routes.get("/competitor-research/observations/import")!.handler(ctx({ body: {
      panelId, engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10,
      windowStart: COHORT.windowStart, windowEnd: COHORT.windowEnd,
      rows: [{ keyword: "crm pme", domain: "rival.fr", position: 5, observedAt: "2026-11-05", method: "serp-import" }],
    } }));
    const refused = await routes.get("/competitor-research/keyword-gap")!.handler(ctx({ body: {
      panelId, keywordSetId: set.id,
      engine: "bing", market: "FR", locale: "fr-FR", device: "all", depth: 10,
      windowStart: OTHER_COHORT.windowStart, windowEnd: OTHER_COHORT.windowEnd,
    } })) as { refused: boolean; incompatibilities: string[]; note: string };
    expect(refused.refused).toBe(true);
    expect(refused.incompatibilities).toContain("moteur : bing ≠ google"); // requested ≠ observed, explicit
    expect(refused.note).toMatch(/jamais fusionnée/);
  });

  it("answers Unknown without data and refuses an archived panel or a missing keyword set", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    const set = await setWith(["crm pme"]);
    const unknown = await routes.get("/competitor-research/keyword-gap")!.handler(ctx({ body: {
      panelId, keywordSetId: set.id,
      windowStart: COHORT.windowStart, windowEnd: COHORT.windowEnd,
      engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10,
    } })) as { rows: unknown[]; unknownReason: string };
    expect(unknown.rows).toEqual([]);
    expect(unknown.unknownReason).toMatch(/Aucun import/); // Unknown stays Unknown, never zero
    await expect(routes.get("/competitor-research/keyword-gap")!.handler(ctx({ body: { panelId, keywordSetId: "missing" } }))).rejects.toThrow();
    await expect(routes.get("/competitor-research/keyword-gap")!.handler(ctx({ body: { panelId } }))).rejects.toThrow(/ensemble de mots-clés déclaré/);
    await routes.get("/competitor-research/panel/archive")!.handler(ctx({ body: { id: panelId } }));
    await expect(routes.get("/competitor-research/keyword-gap")!.handler(ctx({ body: { panelId, keywordSetId: set.id } }))).rejects.toThrow(/archivé/);
  });

  it("keeps every route tenant-scoped", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const blogilvista = { tenant: { id: "blogilvista", domains: ["blogilvista.fr"], gscProperties: [] } };
    await expect(routes.get("/competitor-research/panel/get")!.handler(ctx({ tenancy: blogilvista, body: { id: created.panel.id } }))).rejects.toThrow(/introuvable/);
    const otherList = await routes.get("/competitor-research/panel/list")!.handler(ctx({ tenancy: blogilvista })) as { panels: unknown[] };
    expect(otherList.panels).toHaveLength(0);
  });
});

/* ---------------- backlink-gap-v1 (CR-03) ---------------- */

describe("backlink-gap-v1 engine (CR-03)", () => {
  const edges = [
    edgeFixture({ edgeId: "e1", sourceUrl: "https://press.example.com/guide-crm", sourceDomain: "press.example.com", targetUrl: "https://rival.fr/crm", targetDomain: "rival.fr", anchor: "meilleur CRM" }),
    edgeFixture({ edgeId: "e2", sourceUrl: "https://press.example.com/guide-crm", sourceDomain: "press.example.com", targetUrl: "https://autre.fr", targetDomain: "autre.fr", anchor: "CRM pour PME" }),
    edgeFixture({ edgeId: "e3", sourceUrl: "https://annuaire.example.org/crm", sourceDomain: "annuaire.example.org", targetUrl: "https://rival.fr", targetDomain: "rival.fr", verification: "confirmed-editorial", anchor: null }),
    edgeFixture({ edgeId: "e4", sourceUrl: "https://annuaire.example.org/crm", sourceDomain: "annuaire.example.org", targetUrl: "https://acme.fr", targetDomain: "acme.fr", anchor: null }),
  ];

  it("applies the transparent formula: competitors linking (0-4) x relevance x editorial quality", () => {
    const panel = twoCompetitorPanel();
    const gap = computeBacklinkGap({ panel, methodCohort: "cc-2026-11", edges, relevance: { "press.example.com": 0.8, "annuaire.example.org": 1 }, sampleMinimum: 1 });
    const byReferring = new Map(gap.rows.map((r) => [r.referringDomain, r]));
    const press = byReferring.get("press.example.com")!;
    expect(press.competitorsLinking).toBe(2);
    expect(press.editorialQuality).toBe(EDITORIAL_QUALITY["host-graph"]); // host-graph edge only
    expect(press.gapScore).toBe(0.8); // 2 x 0.8 x 0.5
    const annuaire = byReferring.get("annuaire.example.org")!;
    expect(annuaire.editorialQuality).toBe(EDITORIAL_QUALITY["confirmed-editorial"]); // one confirmed editorial edge
    expect(annuaire.gapScore).toBe(1); // 1 x 1 x 1.0
    expect(annuaire.linksToOwn).toBe(1); // the own edge is counted as observed, never guessed
    expect(gap.metricVersion).toBe("backlink-gap-v1");
  });

  it("keeps the score Unknown without a declared relevance, never guessed", () => {
    const gap = computeBacklinkGap({ panel: twoCompetitorPanel(), methodCohort: "cc-2026-11", edges, sampleMinimum: 1 });
    expect(gap.rows.every((r) => r.relevance === null && r.gapScore === null)).toBe(true);
    expect(gap.rows[0].gapScore).toBeNull(); // Unknown, never a zero
  });

  it("derives the proof page from the retained edges only and stays deterministic", () => {
    const panel = twoCompetitorPanel();
    const first = computeBacklinkGap({ panel, methodCohort: "cc-2026-11", edges, relevance: { "annuaire.example.org": 0.5 }, sampleMinimum: 1 });
    const second = computeBacklinkGap({ panel, methodCohort: "cc-2026-11", edges, relevance: { "annuaire.example.org": 0.5 }, sampleMinimum: 1 });
    expect(second).toEqual(first); // same inputs, byte-identical rows and identifiers
    const byReferring = new Map(first.rows.map((r) => [r.referringDomain, r]));
    expect(byReferring.get("annuaire.example.org")!.proofPage).toBe("https://annuaire.example.org/crm"); // first competitor edge by edgeId
    expect(byReferring.get("press.example.com")!.anchors).toEqual(["CRM pour PME", "meilleur CRM"]); // sorted anchor examples
    expect(first.rows.map((r) => r.referringDomain)).toEqual(["annuaire.example.org", "press.example.com"]); // score desc, then name
    expect(first.summary.edges).toEqual([{ domain: "acme.fr", edges: 1 }, { domain: "rival.fr", edges: 2 }, { domain: "autre.fr", edges: 1 }]); // sample disclosed per side
  });

  it("carries the prospect status into the row and flags an insufficient sample instead of dropping it", () => {
    const prospect: BacklinkProspectRow = {
      prospectId: "pr-1", panelId: "panel-1", methodCohort: "cc-2026-11", referringDomain: "press.example.com",
      proofPage: "https://press.example.com/guide-crm", relevanceText: "même cible PME", rationale: "guide comparatif",
      crmContact: null, status: "draft", reason: null,
      history: [{ at: "2026-12-02T10:00:00.000Z", by: "member", action: "draft", reason: null }],
      draftedBy: "member", approvedBy: null, createdAt: "2026-12-02T10:00:00.000Z", updatedAt: "2026-12-02T10:00:00.000Z",
    };
    const gap = computeBacklinkGap({ panel: twoCompetitorPanel(), methodCohort: "cc-2026-11", edges: [edges[0]], prospects: [prospect], sampleMinimum: 30 });
    expect(gap.rows[0].prospectStatus).toBe("draft");
    expect(gap.summary.insufficientSample).toBe(true); // below the disclosed minimum
    expect(gap.summary.confidence).toBe("low"); // flagged, never dropped, never inflated
  });
});

describe("backlink imports and gap routes (CR-03)", () => {
  const routes = competitorResearchRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: [] } },
    ...extra,
  }) as unknown as HandlerContext;

  it("guards prospect approval and revocation with adminOnly, imports and drafts stay member-level", () => {
    expect(routes.get("/competitor-research/backlink-gap/prospect-approve")?.adminOnly).toBe(true);
    expect(routes.get("/competitor-research/backlink-gap/prospect-revoke")?.adminOnly).toBe(true);
    expect(routes.get("/competitor-research/backlinks/import")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/backlink-gap")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/backlink-gap/prospect-draft")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/backlink-gap/prospect-ignore")?.adminOnly).toBeFalsy();
  });

  it("runs the honest backlink flow: import with duplicates kept, gap with declared relevance, retained computation", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));

    await expect(routes.get("/competitor-research/backlinks/import")!.handler(ctx({ body: {
      panelId, methodCohort: "cc-2026-11",
      rows: [{ sourceUrl: "https://inconnu.example.com/a", targetUrl: "https://hors-panneau.fr/", firstSeen: "2026-11-05" }],
    } }))).rejects.toThrow(/hors panneau/); // only declared domains, fail-closed

    const imported = await routes.get("/competitor-research/backlinks/import")!.handler(ctx({ body: {
      panelId, methodCohort: "cc-2026-11",
      rows: [
        { sourceUrl: "https://press.example.com/guide-crm", targetUrl: "https://rival.fr/crm", anchor: "meilleur CRM", follow: true, firstSeen: "2026-11-05", method: "common-crawl" },
        { sourceUrl: "https://annuaire.example.org/crm", targetUrl: "https://rival.fr/", firstSeen: "2026-11-06", verification: "confirmed-editorial", method: "manual" },
        { sourceUrl: "https://annuaire.example.org/crm", targetUrl: "https://rival.fr/", firstSeen: "2026-11-07" }, // same (source, target, anchor): duplicate
      ],
    } })) as { added: number; duplicates: Array<{ keptEdgeId: string }>; methodCohorts: Array<{ methodCohort: string; edges: number }>; note: string };
    expect(imported.added).toBe(2);
    expect(imported.duplicates).toHaveLength(1); // reported with the kept edge, never merged
    expect(imported.methodCohorts[0]).toMatchObject({ methodCohort: "cc-2026-11", edges: 2 });
    expect(imported.note).toMatch(/jamais fusionnés/);

    const unknownScore = await routes.get("/competitor-research/backlink-gap")!.handler(ctx({ body: { panelId } })) as {
      rows: Array<{ gapScore: number | null; relevance: number | null }>; metricVersion: string; note: string;
    };
    expect(unknownScore.metricVersion).toBe("backlink-gap-v1");
    expect(unknownScore.rows.every((r) => r.gapScore === null)).toBe(true); // no relevance: Unknown, never guessed
    expect(unknownScore.note).toMatch(/jamais un score d’autorité/);

    const gap = await routes.get("/competitor-research/backlink-gap")!.handler(ctx({ body: {
      panelId, relevance: { "annuaire.example.org": 1, "press.example.com": "0.8" }, sampleMinimum: 1,
    } })) as {
      rows: Array<{ referringDomain: string; gapScore: number | null; editorialQuality: number; proofPage: string | null; evidenceIds: string[] }>;
      summary: { insufficientSample: boolean; confidence: string; edges: Array<{ domain: string; edges: number }> };
      computations: Array<{ kind: string; methodCohort: string | null }>;
    };
    const byReferring = new Map(gap.rows.map((r) => [r.referringDomain, r]));
    expect(byReferring.get("annuaire.example.org")!.gapScore).toBe(1); // 1 competitor x 1 x 1.0 confirmed editorial
    expect(byReferring.get("annuaire.example.org")!.editorialQuality).toBe(1);
    expect(byReferring.get("press.example.com")!.gapScore).toBe(0.4); // 1 x 0.8 x 0.5 host-graph
    expect(byReferring.get("press.example.com")!.proofPage).toBe("https://press.example.com/guide-crm");
    expect(byReferring.get("annuaire.example.org")!.evidenceIds).toHaveLength(1); // evidence travels with the row
    expect(gap.summary.edges).toEqual([{ domain: "acme.fr", edges: 0 }, { domain: "rival.fr", edges: 2 }]); // sample disclosed per side
    expect(gap.summary.insufficientSample).toBe(true); // own side under the disclosed minimum: flagged, never dropped
    expect(gap.summary.confidence).toBe("low");
    expect(gap.computations[0]).toMatchObject({ kind: "backlink", methodCohort: "cc-2026-11" }); // retained, reproducible

    const keywordHistory = await routes.get("/competitor-research/gap/history")!.handler(ctx({ body: { panelId } })) as { computations: Array<{ kind: string }> };
    expect(keywordHistory.computations).toHaveLength(0); // keyword history never lists backlink computations
  });

  it("refuses an unmatched method cohort and answers Unknown without any import", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
    const unknown = await routes.get("/competitor-research/backlink-gap")!.handler(ctx({ body: { panelId } })) as { rows: unknown[]; unknownReason: string };
    expect(unknown.rows).toEqual([]);
    expect(unknown.unknownReason).toMatch(/Aucun échantillon de backlinks/); // Unknown stays Unknown, no authority invented

    await routes.get("/competitor-research/backlinks/import")!.handler(ctx({ body: {
      panelId, methodCohort: "cc-2026-11",
      rows: [{ sourceUrl: "https://press.example.com/guide-crm", targetUrl: "https://rival.fr/crm", firstSeen: "2026-11-05" }],
    } }));
    const refused = await routes.get("/competitor-research/backlink-gap")!.handler(ctx({ body: { panelId, methodCohort: "cc-2026-12" } })) as { refused: boolean; observedMethodCohorts: string[]; note: string };
    expect(refused.refused).toBe(true);
    expect(refused.observedMethodCohorts).toContain("cc-2026-11"); // observed cohorts listed, never merged
    expect(refused.note).toMatch(/jamais fusionnée/);
  });

  it("drafts a CRM prospect only from a retained proof page, at most one active draft, with a durable trace", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
    await routes.get("/competitor-research/backlinks/import")!.handler(ctx({ body: {
      panelId, methodCohort: "cc-2026-11",
      rows: [{ sourceUrl: "https://press.example.com/guide-crm", targetUrl: "https://rival.fr/crm", anchor: "meilleur CRM", firstSeen: "2026-11-05" }],
    } }));

    await expect(routes.get("/competitor-research/backlink-gap/prospect-draft")!.handler(ctx({ body: {
      panelId, methodCohort: "cc-2026-11", referringDomain: "press.example.com",
      proofPage: "https://invente.example.com/lien", relevanceText: "même cible", rationale: "guide comparatif",
    } }))).rejects.toThrow(/preuve/); // no prospect without an imported proof page

    const draft = await routes.get("/competitor-research/backlink-gap/prospect-draft")!.handler(ctx({ body: {
      panelId, methodCohort: "cc-2026-11", referringDomain: "press.example.com",
      proofPage: "https://press.example.com/guide-crm", relevanceText: "même cible PME", rationale: "guide comparatif observable",
      crmContact: "contact@press.example.com",
    } })) as { prospect: BacklinkProspectRow; note: string };
    expect(draft.prospect.status).toBe("draft");
    expect(draft.prospect.proofPage).toBe("https://press.example.com/guide-crm");
    expect(draft.note).toMatch(/rien n’est envoyé/);

    await expect(routes.get("/competitor-research/backlink-gap/prospect-draft")!.handler(ctx({ body: {
      panelId, methodCohort: "cc-2026-11", referringDomain: "press.example.com",
      proofPage: "https://press.example.com/guide-crm", relevanceText: "doublon", rationale: "doublon",
    } }))).rejects.toThrow(/au plus un brouillon/); // never duplicated

    const gap = await routes.get("/competitor-research/backlink-gap")!.handler(ctx({ body: { panelId } })) as { rows: Array<{ referringDomain: string; prospectStatus: string }> };
    expect(gap.rows[0]).toMatchObject({ referringDomain: "press.example.com", prospectStatus: "draft" }); // status travels with the row

    await expect(routes.get("/competitor-research/backlink-gap/prospect-revoke")!.handler(ctx({ body: { prospectId: draft.prospect.prospectId } }))).rejects.toThrow(/Motif de révocation requis/); // durable revocation needs a reason
    const revoked = await routes.get("/competitor-research/backlink-gap/prospect-revoke")!.handler(ctx({ body: { prospectId: draft.prospect.prospectId, reason: "hors sujet" } })) as { prospect: BacklinkProspectRow };
    expect(revoked.prospect.status).toBe("revoked");
    expect(revoked.prospect.history.map((h) => h.action)).toEqual(["draft", "revoke"]); // full trace, never rewritten

    const redraft = await routes.get("/competitor-research/backlink-gap/prospect-draft")!.handler(ctx({ body: {
      panelId, methodCohort: "cc-2026-11", referringDomain: "press.example.com",
      proofPage: "https://press.example.com/guide-crm", relevanceText: "nouveau passage", rationale: "relance après révocation",
    } })) as { prospect: BacklinkProspectRow };
    expect(redraft.prospect.status).toBe("draft"); // a durable revocation frees the key, the trace stays

    const ignored = await routes.get("/competitor-research/backlink-gap/prospect-ignore")!.handler(ctx({ body: { prospectId: redraft.prospect.prospectId, reason: "pas pertinent" } })) as { prospect: BacklinkProspectRow };
    expect(ignored.prospect.status).toBe("ignored");
    await expect(routes.get("/competitor-research/backlink-gap/prospect-approve")!.handler(ctx({ body: { prospectId: redraft.prospect.prospectId } }))).rejects.toThrow(/Seul un brouillon/);
  });

  it("approves a draft with nothing ever sent from GTM Growth", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
    await routes.get("/competitor-research/backlinks/import")!.handler(ctx({ body: {
      panelId, methodCohort: "cc-2026-11",
      rows: [{ sourceUrl: "https://press.example.com/guide-crm", targetUrl: "https://rival.fr/crm", firstSeen: "2026-11-05" }],
    } }));
    const draft = await routes.get("/competitor-research/backlink-gap/prospect-draft")!.handler(ctx({ body: {
      panelId, methodCohort: "cc-2026-11", referringDomain: "press.example.com",
      proofPage: "https://press.example.com/guide-crm", relevanceText: "cible PME", rationale: "guide comparatif",
    } })) as { prospect: BacklinkProspectRow };
    const approved = await routes.get("/competitor-research/backlink-gap/prospect-approve")!.handler(ctx({ body: { prospectId: draft.prospect.prospectId } })) as { prospect: BacklinkProspectRow; note: string };
    expect(approved.prospect.status).toBe("approved");
    expect(approved.note).toMatch(/aucun envoi/); // approval creates no contact, sends nothing
    const prospects = await routes.get("/competitor-research/backlink-gap/prospects")!.handler(ctx({ body: { panelId } })) as { prospects: BacklinkProspectRow[] };
    expect(prospects.prospects[0].status).toBe("approved");
  });

  it("keeps every backlink route tenant-scoped", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const blogilvista = { tenant: { id: "blogilvista", domains: ["blogilvista.fr"], gscProperties: [] } };
    await expect(routes.get("/competitor-research/backlinks/import")!.handler(ctx({ tenancy: blogilvista, body: {
      panelId: created.panel.id, methodCohort: "cc-2026-11",
      rows: [{ sourceUrl: "https://x.example.com/a", targetUrl: "https://blogilvista.fr/", firstSeen: "2026-11-05" }],
    } }))).rejects.toThrow(/introuvable/);
    await expect(routes.get("/competitor-research/backlink-gap")!.handler(ctx({ tenancy: blogilvista, body: { panelId: created.panel.id } }))).rejects.toThrow(/introuvable/);
    const otherProspects = await routes.get("/competitor-research/backlink-gap/prospects")!.handler(ctx({ tenancy: blogilvista })) as { prospects: unknown[] };
    expect(otherProspects.prospects).toHaveLength(0); // no cross-tenant leakage
  });
});

describe("position-tracking-v2 engine (CR-05, CR-24)", () => {
  const PREV = { ...COHORT, windowStart: "2026-10-02", windowEnd: "2026-10-31" }; // same 30-day length, strictly before COHORT

  it("compares only strictly comparable pairs and lists why a change stays Unknown", () => {
    const computation = computePositionTracking({
      panel: panelFixture(),
      cohort: COHORT,
      previousCohort: PREV,
      keywords: [
        { keyword: "crm pme", norm: "crm pme" },
        { keyword: "audit dpe", norm: "audit dpe" },
        { keyword: "logiciel", norm: "logiciel" },
        { keyword: "comparatif", norm: "comparatif" },
      ],
      observations: [
        observationFixture({ domain: "acme.fr", position: 14, observedAt: "2026-11-20" }), // dropped 4 -> 14: critical
        observationFixture({ domain: "rival.fr", position: 2, keyword: "crm pme", norm: "crm pme", observedAt: "2026-11-20" }), // entered the top 3 from 5
        observationFixture({ domain: "acme.fr", position: 8, keyword: "audit dpe", norm: "audit dpe", observedAt: "2026-11-20" }), // no previous pair
        observationFixture({ domain: "acme.fr", position: 9, keyword: "comparatif", norm: "comparatif", method: "manual", observedAt: "2026-11-20" }), // method mismatch
      ],
      previousObservations: [
        observationFixture({ domain: "acme.fr", position: 4, observedAt: "2026-10-10" }),
        observationFixture({ domain: "rival.fr", position: 5, keyword: "crm pme", norm: "crm pme", observedAt: "2026-10-10" }),
        observationFixture({ domain: "acme.fr", position: 3, keyword: "comparatif", norm: "comparatif", method: "serp-import", observedAt: "2026-10-10" }),
      ],
      sampleMinimum: 1,
    });
    expect(computation.metricVersion).toBe("position-tracking-v2");
    const byKeyword = new Map(computation.rows.map((row) => [row.keyword, row]));
    const tracked = byKeyword.get("crm pme")!;
    expect(tracked.ownChange).toBe(10); // positions lost, a measured difference
    expect(tracked.alert).toBe("critical");
    expect(tracked.competitorChanges["rival.fr"]).toBe(-3);
    expect(tracked.pairNotes).toEqual([]); // strictly comparable pair
    expect(byKeyword.get("audit dpe")!.ownChange).toBeNull(); // no previous observation: Unknown, never a zero
    expect(byKeyword.get("audit dpe")!.pairNotes.map((note) => note.reason)).toContain("aucune observation dans la fenêtre précédente");
    expect(byKeyword.get("logiciel")!.ownChange).toBeNull();
    expect(byKeyword.get("logiciel")!.pairNotes.map((note) => note.reason)).toContain("aucune observation dans aucune des deux fenêtres");
    expect(byKeyword.get("comparatif")!.ownChange).toBeNull(); // method mismatch: not strictly comparable
    expect(byKeyword.get("comparatif")!.pairNotes.map((note) => note.reason).join(" ")).toMatch(/méthodes différentes/);
    expect(computation.alerts.map((alert) => alert.kind).sort()).toEqual(["critical", "new-competitor-top-3"]);
    const critical = computation.alerts.find((alert) => alert.kind === "critical")!;
    expect(critical).toMatchObject({ keyword: "crm pme", domain: "acme.fr", fromPosition: 4, toPosition: 14 });
    expect(critical.evidenceIds).toHaveLength(2); // before/after evidence travels with the alert
    expect(computation.summary.alertCounts).toEqual({ warning: 0, critical: 1, "new-competitor-top-3": 1, "competitor-content-change": 0, "ai-sov-drop": 0 });
    expect(computation.summary.matchedPairs).toEqual([{ domain: "acme.fr", matched: 1 }, { domain: "rival.fr", matched: 1 }]); // the denominator is disclosed
  });

  it("flags a warning from 3 lost positions and stays deterministic: same inputs, same identifiers", () => {
    const input = {
      panel: panelFixture(),
      cohort: COHORT,
      previousCohort: PREV,
      keywords: [{ keyword: "crm pme", norm: "crm pme" }] as Array<{ keyword: string; norm: string }>,
      observations: [observationFixture({ domain: "acme.fr", position: 9, observedAt: "2026-11-20" })],
      previousObservations: [observationFixture({ domain: "acme.fr", position: 5, observedAt: "2026-10-10" })],
      sampleMinimum: 1,
    };
    const first = computePositionTracking(input);
    const second = computePositionTracking(input);
    expect(first.rows[0].alert).toBe("warning");
    expect(first.alerts[0].kind).toBe("warning");
    expect(second.computationId).toBe(first.computationId);
    expect(second.rows.map((row) => row.trackingId)).toEqual(first.rows.map((row) => row.trackingId));
    expect(second.alerts.map((alert) => alert.alertId)).toEqual(first.alerts.map((alert) => alert.alertId));
    expect(cohortWindowDays(COHORT)).toBe(cohortWindowDays(PREV)); // equal windows only
  });

  it("lists the window incompatibilities explicitly instead of merging", () => {
    expect(trackingIncompatibilities(COHORT, { ...COHORT, depth: 20, windowStart: "2026-10-02", windowEnd: "2026-10-31" }).join(" ")).toMatch(/profondeur : top 10 ≠ top 20/);
    expect(trackingIncompatibilities(COHORT, { ...COHORT, windowStart: "2026-10-01", windowEnd: "2026-10-31" }).join(" ")).toMatch(/longueurs différentes : 30 j ≠ 31 j/);
    expect(trackingIncompatibilities(COHORT, { ...COHORT, windowStart: "2026-11-15", windowEnd: "2026-12-14" }).join(" ")).toMatch(/chevauchantes/);
    expect(trackingIncompatibilities(COHORT, PREV)).toEqual([]); // strictly comparable: no refusal
  });

  it("raises a competitor content change alert only on a declared URL change, never for the own domain or an unchanged page", () => {
    const input = {
      panel: twoCompetitorPanel(),
      cohort: COHORT,
      previousCohort: PREV,
      keywords: [
        { keyword: "crm pme", norm: "crm pme" },
        { keyword: "audit dpe", norm: "audit dpe" },
        { keyword: "logiciel", norm: "logiciel" },
        { keyword: "comparatif", norm: "comparatif" },
      ] as Array<{ keyword: string; norm: string }>,
      observations: [
        observationFixture({ observationId: "now-rival", domain: "rival.fr", position: 4, url: "https://rival.fr/crm-v2", observedAt: "2026-11-20" }), // declared page changed
        observationFixture({ observationId: "now-autre", domain: "autre.fr", keyword: "audit dpe", norm: "audit dpe", position: 7, url: "https://autre.fr/dpe", observedAt: "2026-11-20" }), // unchanged declared page
        observationFixture({ observationId: "now-own", domain: "acme.fr", keyword: "logiciel", norm: "logiciel", position: 6, url: "https://acme.fr/logiciel-b", observedAt: "2026-11-20" }), // own domain: never a competitor content change
        observationFixture({ observationId: "now-null", domain: "rival.fr", keyword: "comparatif", norm: "comparatif", position: 5, url: null, observedAt: "2026-11-20" }), // no declared page now: never guessed
      ],
      previousObservations: [
        observationFixture({ observationId: "prev-rival", domain: "rival.fr", position: 4, url: "https://rival.fr/crm", observedAt: "2026-10-10" }),
        observationFixture({ observationId: "prev-autre", domain: "autre.fr", keyword: "audit dpe", norm: "audit dpe", position: 7, url: "https://autre.fr/dpe", observedAt: "2026-10-10" }),
        observationFixture({ observationId: "prev-own", domain: "acme.fr", keyword: "logiciel", norm: "logiciel", position: 6, url: "https://acme.fr/logiciel-a", observedAt: "2026-10-10" }),
        observationFixture({ observationId: "prev-null", domain: "rival.fr", keyword: "comparatif", norm: "comparatif", position: 5, url: "https://rival.fr/comparatif", observedAt: "2026-10-10" }),
      ],
      sampleMinimum: 1,
    };
    const computation = computePositionTracking(input);
    expect(computation.alerts).toHaveLength(1); // one declared page change, nothing else: no position moved
    const change = computation.alerts[0];
    expect(change.kind).toBe("competitor-content-change");
    expect(change).toMatchObject({ keyword: "crm pme", domain: "rival.fr", fromUrl: "https://rival.fr/crm", toUrl: "https://rival.fr/crm-v2", fromPosition: 4, toPosition: 4 });
    expect(change.evidenceIds).toEqual(["prev-rival", "now-rival"]); // before/after evidence travels with the alert
    expect(computation.summary.alertCounts).toEqual({ warning: 0, critical: 0, "new-competitor-top-3": 0, "competitor-content-change": 1, "ai-sov-drop": 0 });
    // A null declared page is not an incompatibility: the rival.fr pair is measured (no note), only the page is unknown.
    // The other panel domains honestly disclose that they have no observation for this keyword in either window.
    expect(computation.rows.find((row) => row.keyword === "comparatif")!.pairNotes).toEqual([
      { domain: "acme.fr", reason: "aucune observation dans aucune des deux fenêtres" },
      { domain: "autre.fr", reason: "aucune observation dans aucune des deux fenêtres" },
    ]);
    const again = computePositionTracking(input);
    expect(again.alerts.map((alert) => alert.alertId)).toEqual(computation.alerts.map((alert) => alert.alertId)); // deterministic identifiers
  });

  it("raises one panel-level AI SoV drop alert from validated mentions only, with explicit numerators and denominators", () => {
    const base = {
      panel: panelFixture(),
      cohort: COHORT,
      previousCohort: PREV,
      keywords: [{ keyword: "crm pme", norm: "crm pme" }] as Array<{ keyword: string; norm: string }>,
      observations: [observationFixture({ position: 4, observedAt: "2026-11-20" })],
      previousObservations: [observationFixture({ position: 4, observedAt: "2026-10-10" })],
      sampleMinimum: 1,
    };
    const dropped = computePositionTracking({ ...base, aiSov: { before: { value: 0.75, numerator: 3, denominator: 4 }, now: { value: 0.4, numerator: 2, denominator: 5 }, evidenceIds: ["ev-1", "ev-2", "ev-3", "ev-4", "ev-5"] } });
    expect(dropped.alerts.map((alert) => alert.kind)).toEqual(["ai-sov-drop"]); // sorted last, panel-level
    const sov = dropped.alerts[0];
    expect(sov).toMatchObject({ domain: "acme.fr" });
    expect(sov.keyword).toBeUndefined(); // not a keyword pair
    expect(sov.fromPosition).toBeUndefined(); // positions do not apply
    expect(sov.sov).toEqual({ before: { value: 0.75, numerator: 3, denominator: 4 }, now: { value: 0.4, numerator: 2, denominator: 5 } }); // explicit numerators and denominators
    expect(sov.evidenceIds).toHaveLength(5); // the validated mention evidence travels with the alert
    expect(dropped.summary.alertCounts).toEqual({ warning: 0, critical: 0, "new-competitor-top-3": 0, "competitor-content-change": 0, "ai-sov-drop": 1 });
    const increased = computePositionTracking({ ...base, aiSov: { before: { value: 0.4, numerator: 2, denominator: 5 }, now: { value: 0.75, numerator: 3, denominator: 4 }, evidenceIds: ["ev-1"] } });
    expect(increased.alerts).toHaveLength(0); // an increase is never a drop alert
    const equal = computePositionTracking({ ...base, aiSov: { before: { value: 0.5, numerator: 2, denominator: 4 }, now: { value: 0.5, numerator: 2, denominator: 4 }, evidenceIds: ["ev-1"] } });
    expect(equal.alerts).toHaveLength(0); // an equal SoV is never a drop alert
    const missingWindow = computePositionTracking({ ...base, aiSov: { before: { value: 0.75, numerator: 3, denominator: 4 }, now: { value: null, numerator: 0, denominator: 0 }, evidenceIds: ["ev-1"] } });
    expect(missingWindow.alerts).toHaveLength(0); // no validated mention in a window: no alert, never a proof the SoV did not drop
    expect(missingWindow.summary.alertCounts["ai-sov-drop"]).toBe(0);
    const noAiSov = computePositionTracking(base);
    expect(noAiSov.alerts).toHaveLength(0); // without the AI input the tracking stays exactly as before
  });
});

describe("position tracking routes (CR-05, CR-24)", () => {
  const routes = competitorResearchRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: [] } },
    ...extra,
  }) as unknown as HandlerContext;
  const seed = async () => {
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
    const set = createKeywordSet("acme", "Suivi CRM");
    addKeywordsToSet("acme", set.id, "manual", [{ keyword: "crm pme" }, { keyword: "audit dpe" }].map((item) => ({ keyword: item.keyword })));
    const importWindow = async (windowStart: string, windowEnd: string, rows: Array<Record<string, unknown>>) =>
      routes.get("/competitor-research/observations/import")!.handler(ctx({ body: { panelId, engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10, windowStart, windowEnd, rows } }));
    await importWindow("2026-11-01", "2026-11-30", [
      { keyword: "crm pme", domain: "acme.fr", position: 14, observedAt: "2026-11-20", method: "serp-import" },
      { keyword: "crm pme", domain: "rival.fr", position: 2, observedAt: "2026-11-20", method: "serp-import" },
      { keyword: "audit dpe", domain: "acme.fr", position: 8, observedAt: "2026-11-20", method: "serp-import" },
    ]);
    await importWindow("2026-10-02", "2026-10-31", [
      { keyword: "crm pme", domain: "acme.fr", position: 4, observedAt: "2026-10-10", method: "serp-import" },
      { keyword: "crm pme", domain: "rival.fr", position: 5, observedAt: "2026-10-10", method: "serp-import" },
    ]);
    return { panelId, keywordSetId: set.id };
  };

  it("runs the honest tracking flow: auto-selected equal previous window, measured drops, alerts with before/after evidence", async () => {
    process.env.OPS_STORE_PATH = dir();
    const { panelId, keywordSetId } = await seed();
    const tracked = await routes.get("/competitor-research/position-tracking")!.handler(ctx({ body: { panelId, keywordSetId, sampleMinimum: 1 } })) as {
      cohort: typeof COHORT; previousCohort: typeof COHORT | null; metricVersion: string;
      rows: Array<{ keyword: string; ownChange: number | null; alert: string; pairNotes: Array<{ reason: string }> }>;
      alerts: Array<{ kind: string; fromPosition: number; toPosition: number; evidenceIds: string[] }>;
      summary: { matchedPairs: Array<{ domain: string; matched: number }>; alertCounts: Record<string, number>; insufficientSample: boolean };
      history: Array<{ cohort: typeof COHORT; perKeyword: Array<{ norm: string; positions: Record<string, number | null> }> }>;
      note: string;
    };
    expect(tracked.metricVersion).toBe("position-tracking-v2");
    expect(tracked.previousCohort).toMatchObject({ windowStart: "2026-10-02", windowEnd: "2026-10-31" }); // deterministic comparable default
    const byKeyword = new Map(tracked.rows.map((row) => [row.keyword, row]));
    expect(byKeyword.get("crm pme")!.ownChange).toBe(10); // a measured difference, never a causal claim
    expect(byKeyword.get("crm pme")!.alert).toBe("critical");
    expect(byKeyword.get("audit dpe")!.ownChange).toBeNull(); // unmatched pair stays Unknown with its reason
    expect(byKeyword.get("audit dpe")!.pairNotes.map((note) => note.reason)).toContain("aucune observation dans la fenêtre précédente");
    expect(tracked.alerts.map((alert) => alert.kind).sort()).toEqual(["critical", "new-competitor-top-3"]);
    expect(tracked.alerts.every((alert) => alert.evidenceIds.length === 2)).toBe(true); // before/after evidence
    expect(tracked.summary.matchedPairs).toEqual([{ domain: "acme.fr", matched: 1 }, { domain: "rival.fr", matched: 1 }]);
    expect(tracked.history).toHaveLength(2); // equal observed windows only, chronological, current last
    expect(tracked.history.map((window) => window.cohort.windowStart)).toEqual(["2026-10-02", "2026-11-01"]);
    expect(tracked.history[0].perKeyword.find((entry) => entry.norm === "crm pme")!.positions).toMatchObject({ "acme.fr": 4, "rival.fr": 5 });
    expect(tracked.note).toMatch(/jamais une affirmation de causalité/);
    expect(tracked.note).toMatch(/Aucune planification n’est active par défaut/);
  });

  it("refuses a previous window of a different length, an overlapping window, or a window without import", async () => {
    process.env.OPS_STORE_PATH = dir();
    const { panelId, keywordSetId } = await seed();
    const call = (body: Record<string, unknown>) => routes.get("/competitor-research/position-tracking")!.handler(ctx({ body: { panelId, keywordSetId, ...body } }));
    const tooLong = await call({ windowStart: "2026-11-01", windowEnd: "2026-11-30", previousWindowStart: "2026-10-01", previousWindowEnd: "2026-10-31" }) as { refused: boolean; incompatibilities: string[]; note: string };
    expect(tooLong.refused).toBe(true);
    expect(tooLong.incompatibilities.join(" ")).toMatch(/longueurs différentes/); // 30 j vs 31 j: refused, never merged
    expect(tooLong.note).toMatch(/jamais fusionné/);
    const overlapping = await call({ windowStart: "2026-11-01", windowEnd: "2026-11-30", previousWindowStart: "2026-11-15", previousWindowEnd: "2026-12-14" }) as { refused: boolean; incompatibilities: string[] };
    expect(overlapping.refused).toBe(true);
    expect(overlapping.incompatibilities.join(" ")).toMatch(/chevauchantes/);
    const emptyPrevious = await call({ windowStart: "2026-11-01", windowEnd: "2026-11-30", previousWindowStart: "2026-09-02", previousWindowEnd: "2026-10-01" }) as { refused: boolean; incompatibilities: string[]; observedCohorts: unknown[] };
    expect(emptyPrevious.refused).toBe(true);
    expect(emptyPrevious.incompatibilities.join(" ")).toMatch(/aucun import pour la fenêtre précédente/);
    expect(emptyPrevious.observedCohorts).toHaveLength(2); // observed cohorts listed for an honest retry
  });

  it("answers Unknown without any import and keeps every change Unknown without a comparable previous window", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    const set = createKeywordSet("acme", "Suivi CRM");
    addKeywordsToSet("acme", set.id, "manual", [{ keyword: "crm pme" }]);
    const unknown = await routes.get("/competitor-research/position-tracking")!.handler(ctx({ body: {
      panelId, keywordSetId: set.id,
      windowStart: COHORT.windowStart, windowEnd: COHORT.windowEnd,
      engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10,
    } })) as { rows: unknown[]; unknownReason: string };
    expect(unknown.rows).toEqual([]);
    expect(unknown.unknownReason).toMatch(/Aucun import pour cette cohorte/);
    await routes.get("/competitor-research/observations/import")!.handler(ctx({ body: {
      panelId, engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10,
      windowStart: "2026-11-01", windowEnd: "2026-11-30",
      rows: [{ keyword: "crm pme", domain: "acme.fr", position: 4, observedAt: "2026-11-20", method: "serp-import" }],
    } }));
    const noPrevious = await routes.get("/competitor-research/position-tracking")!.handler(ctx({ body: { panelId, keywordSetId: set.id, sampleMinimum: 1 } })) as {
      previousCohort: unknown; rows: Array<{ ownChange: number | null; pairNotes: Array<{ reason: string }> }>;
    };
    expect(noPrevious.previousCohort).toBeNull(); // no comparable window: never guessed
    expect(noPrevious.rows.every((row) => row.ownChange === null)).toBe(true);
    expect(noPrevious.rows[0].pairNotes.map((note) => note.reason)).toContain("aucune observation dans la fenêtre précédente");
    await expect(routes.get("/competitor-research/position-tracking")!.handler(ctx({ body: { panelId } }))).rejects.toThrow(/ensemble de mots-clés déclaré/); // a declared demand, never an invented base
    const blogilvista = { tenant: { id: "blogilvista", domains: ["blogilvista.fr"], gscProperties: [] } };
    await expect(routes.get("/competitor-research/position-tracking")!.handler(ctx({ tenancy: blogilvista, body: { panelId, keywordSetId: set.id } }))).rejects.toThrow(/introuvable/); // tenant isolation
  });

  it("computes the AI SoV drop alert behind the flag, from validated mentions observed in both windows only, and stays silent fail-closed while the flag is off", async () => {
    process.env.COMPETITOR_AI_V1 = "true";
    process.env.OPS_STORE_PATH = dir();
    try {
      const { panelId, keywordSetId } = await seed();
      // A declared AI prompt cohort, approved with a 0 budget (declarative, never consumed).
      const cohortCreate = await routes.get("/competitor-research/ai-visibility/cohort/create")!.handler(ctx({ body: { panelId, offer: "CRM pour PME", locale: "fr-FR", intent: "comparison", measurementObjective: "Qui est cité ?", prompts: [{ text: "Quel est le meilleur CRM pour PME ?", source: "manual" }] } })) as { cohort: AiCohortRow };
      const cohortId = cohortCreate.cohort.cohortId;
      await routes.get("/competitor-research/ai-visibility/cohort/approve")!.handler(ctx({ body: { panelId, cohortId, budgetPerDay: 0 } }));
      const promptId = cohortCreate.cohort.prompts[0].promptId;
      const answerImport = (rows: Record<string, unknown>[]) => routes.get("/competitor-research/ai-visibility/answers/import")!.handler(ctx({ body: { panelId, rows } }));
      // Previous window (2026-10-02 → 2026-10-31): two answers, four validated mentions, own SoV 2/4.
      const previous = await answerImport([
        { cohortId, promptId, engine: "openai", observedAt: "2026-10-15T09:00:00.000Z", collectionMode: "Relevé manuel", answerText: "Acme CRM est un CRM fiable pour les PME. Rival existe aussi.", mentions: [{ brand: "acme.fr", claimVerbatim: "Acme CRM est un CRM fiable pour les PME" }, { brand: "rival.fr", claimVerbatim: "Rival existe aussi" }] },
        { cohortId, promptId, engine: "mistral", observedAt: "2026-10-20T09:00:00.000Z", collectionMode: "Relevé manuel", answerText: "Acme CRM revient souvent. Rival aussi.", mentions: [{ brand: "acme.fr", claimVerbatim: "Acme CRM revient souvent" }, { brand: "rival.fr", claimVerbatim: "Rival aussi" }] },
      ]) as { answersAdded: number; mentionsAdded: number };
      expect(previous.answersAdded).toBe(2);
      // Current window (2026-11-01 → 2026-11-30): one answer, two validated rival mentions and one pending own mention: own SoV 0/2.
      const current = await answerImport([
        { cohortId, promptId, engine: "openai", observedAt: "2026-11-15T09:00:00.000Z", collectionMode: "Relevé manuel", answerText: "Rival domine les réponses cette fois.", mentions: [{ brand: "rival.fr", claimVerbatim: "Rival domine les réponses" }, { brand: "rival.fr", claimVerbatim: "Rival est cité en premier" }, { brand: "acme.fr", claimVerbatim: "Acme est absent de cette réponse" }] },
      ]) as { answersAdded: number; mentionsAdded: number };
      expect(current.answersAdded).toBe(1);
      // Human review: only confirmed mentions ever count in the SoV.
      const view = await routes.get("/competitor-research/ai-visibility")!.handler(ctx({ body: { panelId } })) as { mentions: Array<{ mentionId: string; brand: string; humanReview: string; observedAt: string }> };
      const review = (mentionId: string, decision: string) => routes.get("/competitor-research/ai-visibility/mention/review")!.handler(ctx({ body: { panelId, mentionId, decision } }));
      for (const mention of view.mentions) {
        if (mention.brand === "acme.fr" && mention.observedAt.startsWith("2026-11")) continue; // the current own mention stays pending: never counted
        await review(mention.mentionId, "confirm");
      }
      const tracked = await routes.get("/competitor-research/position-tracking")!.handler(ctx({ body: { panelId, keywordSetId, sampleMinimum: 1 } })) as {
        metricVersion: string;
        alerts: Array<{ kind: string; domain: string; sov?: { before: { value: number | null; numerator: number; denominator: number }; now: { value: number | null; numerator: number; denominator: number } }; evidenceIds: string[] }>;
        aiSov: { enabled: boolean; reason: string | null; before: { value: number | null; numerator: number; denominator: number }; now: { value: number | null; numerator: number; denominator: number } };
        note: string;
      };
      expect(tracked.metricVersion).toBe("position-tracking-v2");
      expect(tracked.aiSov.enabled).toBe(true);
      expect(tracked.aiSov.reason).toBeNull(); // both windows carry validated mentions: no refusal reason
      expect(tracked.aiSov.before).toMatchObject({ numerator: 2, denominator: 4 }); // own validated mentions over all validated mentions of the window
      expect(tracked.aiSov.now).toMatchObject({ numerator: 0, denominator: 2 }); // the pending own mention counts nowhere
      const sovAlert = tracked.alerts.find((alert) => alert.kind === "ai-sov-drop")!;
      expect(sovAlert.domain).toBe("acme.fr");
      expect(sovAlert.sov).toEqual({ before: { value: 0.5, numerator: 2, denominator: 4 }, now: { value: 0, numerator: 0, denominator: 2 } });
      expect(sovAlert.evidenceIds).toHaveLength(2); // the own validated mentions of the previous window carry the evidence
      expect(tracked.note).toMatch(/baisse de SoV IA/); // the honest note travels with the response
      // The mention review flow is honest: a rejected mention counts nowhere. Reject one previous own mention: the before window becomes 1/3.
      const previousOwnMentions = view.mentions.filter((mention) => mention.brand === "acme.fr" && mention.observedAt.startsWith("2026-10"));
      await review(previousOwnMentions[0].mentionId, "reject");
      const afterReject = await routes.get("/competitor-research/position-tracking")!.handler(ctx({ body: { panelId, keywordSetId, sampleMinimum: 1 } })) as {
        aiSov: { before: { value: number | null; numerator: number; denominator: number } };
      };
      expect(afterReject.aiSov.before).toMatchObject({ numerator: 1, denominator: 3 }); // a rejected mention counts nowhere, immediately
    } finally {
      delete process.env.COMPETITOR_AI_V1;
    }
    // Fail-closed: while the flag is off, no AI data is read and no SoV alert is computed — never a claim the SoV did not drop.
    process.env.OPS_STORE_PATH = dir();
    const { panelId, keywordSetId } = await seed();
    const silent = await routes.get("/competitor-research/position-tracking")!.handler(ctx({ body: { panelId, keywordSetId, sampleMinimum: 1 } })) as {
      alerts: Array<{ kind: string }>;
      aiSov: { enabled: boolean; reason: string | null };
    };
    expect(silent.aiSov.enabled).toBe(false);
    expect(silent.aiSov.reason).toMatch(/COMPETITOR_AI_V1/);
    expect(silent.alerts.map((alert) => alert.kind)).not.toContain("ai-sov-drop");
  });
});

describe("atlas-v1 engine (CR-07)", () => {
  const keywordObservations = () => [
    observationFixture({}),
    observationFixture({ observationId: "obs-2", keyword: "audit dpe", norm: "audit dpe" }), // own only
    observationFixture({ observationId: "obs-3", keyword: "logiciel", norm: "logiciel", domain: "rival.fr" }), // rival only
    observationFixture({ observationId: "obs-4", keyword: "comparatif", norm: "comparatif", domain: "autre.fr" }), // autre only
    observationFixture({ observationId: "obs-5", keyword: "crm pme", norm: "crm pme", domain: "rival.fr", position: 2 }), // shared with own
  ];

  it("counts observed, shared and missing keywords per domain from the retained cohort, deterministically", () => {
    const input = {
      panel: twoCompetitorPanel(),
      cohort: COHORT,
      observations: keywordObservations(),
      trendWindows: [] as Array<{ cohort: typeof COHORT; observations: ReturnType<typeof keywordObservations> }>,
      methodCohort: null,
      edges: [] as BacklinkEdgeRow[],
      opportunity: null,
      sampleMinimum: 1,
    };
    const atlas = computeAtlas(input);
    expect(atlas.metricVersion).toBe(ATLAS_METRIC_VERSION);
    const byDomain = new Map(atlas.domains.map((row) => [row.domain, row]));
    expect(byDomain.get("acme.fr")).toMatchObject({ observedKeywords: 2, sharedKeywords: 2, missingKeywords: 0, isOwn: true, sample: 2 });
    expect(byDomain.get("rival.fr")).toMatchObject({ observedKeywords: 2, sharedKeywords: 1, missingKeywords: 1, sample: 2 });
    expect(byDomain.get("autre.fr")).toMatchObject({ observedKeywords: 1, sharedKeywords: 0, missingKeywords: 1, sample: 1 });
    expect(byDomain.get("rival.fr")!.referringDomains).toBeNull(); // no backlink sample: Unknown, never zero
    expect(byDomain.get("rival.fr")!.unknownReasons.join(" ")).toMatch(/domaines référents restent Unknown/); // with its reason
    expect(atlas.summary.confidence).toBe("medium");
    expect(computeAtlas(input).computationId).toBe(atlas.computationId); // same inputs, same identifiers
  });

  it("discloses referring domains from the retained sample with its coverage, keeps traffic and AI share of voice Unknown", () => {
    const atlas = computeAtlas({
      panel: twoCompetitorPanel(),
      cohort: COHORT,
      observations: keywordObservations(),
      trendWindows: [],
      methodCohort: "cc-2026-11",
      edges: [
        edgeFixture({}),
        edgeFixture({ edgeId: "e2", evidenceId: "e2", sourceDomain: "annuaire.example.org", sourceUrl: "https://annuaire.example.org/crm" }),
        edgeFixture({ edgeId: "e3", evidenceId: "e3", sourceDomain: "press.example.com", targetDomain: "acme.fr", targetUrl: "https://acme.fr/" }),
      ],
      opportunity: null,
      sampleMinimum: 1,
    });
    const byDomain = new Map(atlas.domains.map((row) => [row.domain, row]));
    expect(byDomain.get("rival.fr")).toMatchObject({ referringDomains: 2, backlinkEdges: 2 }); // observed sample with coverage
    expect(byDomain.get("acme.fr")).toMatchObject({ referringDomains: 1, backlinkEdges: 1 });
    expect(byDomain.get("autre.fr")).toMatchObject({ referringDomains: 0, backlinkEdges: 0 }); // observed absence inside the sample only
    expect(atlas.traffic).toMatchObject({ status: "unknown" }); // never presented as Measured, never estimated
    expect(atlas.aiShareOfVoice).toMatchObject({ status: "unknown" }); // phase 3, never invented here
  });

  it("sums the top 5 opportunities of the retained keyword-gap computation or stays Unknown with its reason", () => {
    const retained = computeAtlas({
      panel: twoCompetitorPanel(),
      cohort: COHORT,
      observations: keywordObservations(),
      trendWindows: [],
      methodCohort: null,
      edges: [],
      opportunity: { computationId: "c1", metricVersion: "gap-v1", top: [
        { keyword: "crm pme", gapType: "missing", score: 100 },
        { keyword: "audit dpe", gapType: "weak", score: 43.2 },
        { keyword: "sans intention", gapType: "untapped", score: null }, // unknown intent never becomes a guess
        { keyword: "comparatif", gapType: "shared", score: 30 },
        { keyword: "logiciel", gapType: "missing", score: 20 },
        { keyword: "hors top", gapType: "weak", score: 10 }, // 6th: never summed, top 5 only
      ] },
      sampleMinimum: 1,
    });
    expect(retained.opportunity.status).toBe("retained");
    expect(retained.opportunity.computationId).toBe("c1"); // the retained, reproducible result, never recomputed
    expect(retained.opportunity.top).toHaveLength(5);
    expect(retained.opportunity.sum).toBe(203.2); // 100 + 43.2 + 30 + 20 + 10
    expect(retained.opportunity.formula).toMatch(/Faisabilité/); // the formula is visible, never a black box
    const unknown = computeAtlas({ panel: twoCompetitorPanel(), cohort: COHORT, observations: keywordObservations(), trendWindows: [], methodCohort: null, edges: [], opportunity: null, sampleMinimum: 1 });
    expect(unknown.opportunity.status).toBe("unknown");
    expect(unknown.opportunity.sum).toBeNull();
    expect(unknown.opportunity.unknownReason).toMatch(/Aucun calcul d’écart de mots-clés conservé/);
  });

  it("builds the trend from equal comparable windows only, chronological, never merged across cohorts", () => {
    const october = { ...COHORT, windowStart: "2026-10-02", windowEnd: "2026-10-31" };
    const november = COHORT;
    const atlas = computeAtlas({
      panel: twoCompetitorPanel(),
      cohort: november,
      observations: keywordObservations(),
      trendWindows: [
        { cohort: november, observations: keywordObservations() },
        { cohort: october, observations: [
          observationFixture({ observationId: "p1", keyword: "crm pme", norm: "crm pme", domain: "acme.fr", observedAt: "2026-10-10" }),
          observationFixture({ observationId: "p2", keyword: "crm pme", norm: "crm pme", domain: "rival.fr", observedAt: "2026-10-10" }),
        ] },
      ],
      methodCohort: null,
      edges: [],
      opportunity: null,
      sampleMinimum: 1,
    });
    expect(atlas.trend.map((point) => point.windowStart)).toEqual(["2026-10-02", "2026-11-01"]); // chronological, current window last
    expect(atlas.trend[0].perDomain).toEqual({ "acme.fr": 1, "rival.fr": 1, "autre.fr": 0 }); // observed counts per equal window
    expect(atlas.trend[1].perDomain).toEqual({ "acme.fr": 2, "rival.fr": 2, "autre.fr": 1 });
  });

  it("keeps every keyword KPI Unknown without a retained observation cohort", () => {
    const atlas = computeAtlas({ panel: twoCompetitorPanel(), cohort: null, observations: [], trendWindows: [], methodCohort: null, edges: [], opportunity: null, sampleMinimum: 1 });
    expect(atlas.cohort).toBeNull();
    for (const row of atlas.domains) {
      expect(row.observedKeywords).toBeNull(); // Unknown, never zero, never a proof of absence
      expect(row.missingKeywords).toBeNull();
      expect(row.unknownReasons.join(" ")).toMatch(/aucune cohorte d’observations retenue/);
    }
    expect(atlas.trend).toEqual([]); // no comparable window: no chart, never a merged one
  });
});

describe("atlas routes (CR-07)", () => {
  const routes = competitorResearchRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: [] } },
    ...extra,
  }) as unknown as HandlerContext;

  const seed = async () => {
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
    const importWindow = (windowStart: string, windowEnd: string, rows: Array<Record<string, unknown>>) =>
      routes.get("/competitor-research/observations/import")!.handler(ctx({ body: { panelId, engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10, windowStart, windowEnd, rows } }));
    await importWindow("2026-11-01", "2026-11-30", [
      { keyword: "crm pme", domain: "acme.fr", position: 14, observedAt: "2026-11-20", method: "serp-import" },
      { keyword: "crm pme", domain: "rival.fr", position: 2, observedAt: "2026-11-20", method: "serp-import" },
      { keyword: "audit dpe", domain: "rival.fr", position: 5, observedAt: "2026-11-20", method: "serp-import" },
    ]);
    await importWindow("2026-10-02", "2026-10-31", [
      { keyword: "crm pme", domain: "acme.fr", position: 4, observedAt: "2026-10-10", method: "serp-import" },
      { keyword: "crm pme", domain: "rival.fr", position: 5, observedAt: "2026-10-10", method: "serp-import" },
    ]);
    await routes.get("/competitor-research/backlinks/import")!.handler(ctx({ body: {
      panelId, methodCohort: "cc-2026-11",
      rows: [
        { sourceUrl: "https://press.example.com/guide-crm", targetUrl: "https://rival.fr/crm", firstSeen: "2026-11-05" },
        { sourceUrl: "https://annuaire.example.org/crm", targetUrl: "https://rival.fr/", firstSeen: "2026-11-06" },
      ],
    } }));
    const set = createKeywordSet("acme", "Atlas CRM");
    addKeywordsToSet("acme", set.id, "manual", [{ keyword: "crm pme" }, { keyword: "audit dpe" }]);
    await routes.get("/competitor-research/keyword-gap")!.handler(ctx({ body: { panelId, keywordSetId: set.id, sampleMinimum: 1, intents: { "crm pme": "transactional", "audit dpe": "comparison" }, feasibility: { "crm pme": "asset", "audit dpe": "asset" } } })); // retains the opportunity computation
    return { panelId };
  };

  it("answers the atlas with denominators, window, retained opportunity and the equal-window trend", async () => {
    process.env.OPS_STORE_PATH = dir();
    const { panelId } = await seed();
    const atlas = await routes.get("/competitor-research/atlas")!.handler(ctx({ body: { panelId, sampleMinimum: 1 } })) as {
      cohort: typeof COHORT; methodCohort: string; metricVersion: string;
      domains: Array<{ domain: string; observedKeywords: number | null; sharedKeywords: number | null; missingKeywords: number | null; referringDomains: number | null; backlinkEdges: number | null; sample: number }>;
      trend: Array<{ windowStart: string; perDomain: Record<string, number> }>;
      opportunity: { status: string; sum: number | null; computationId: string | null };
      aiShareOfVoice: { status: string }; traffic: { status: string };
      note: string;
    };
    expect(atlas.metricVersion).toBe(ATLAS_METRIC_VERSION);
    expect(atlas.cohort).toMatchObject({ windowStart: "2026-11-01", windowEnd: "2026-11-30" }); // the latest observed cohort, window disclosed
    expect(atlas.methodCohort).toBe("cc-2026-11"); // the latest method cohort, never merged
    const byDomain = new Map(atlas.domains.map((row) => [row.domain, row]));
    expect(byDomain.get("acme.fr")).toMatchObject({ observedKeywords: 1, sharedKeywords: 1, missingKeywords: 0, sample: 1 }); // denominators disclosed
    expect(byDomain.get("rival.fr")).toMatchObject({ observedKeywords: 2, sharedKeywords: 1, missingKeywords: 1, referringDomains: 2, backlinkEdges: 2 });
    expect(atlas.trend.map((point) => point.windowStart)).toEqual(["2026-10-02", "2026-11-01"]); // equal windows only, chronological
    expect(atlas.opportunity.status).toBe("retained"); // the top 5 of the latest retained keyword gap, never recomputed
    expect(atlas.opportunity.sum).not.toBeNull();
    expect(atlas.opportunity.computationId).toBeTruthy();
    expect(atlas.aiShareOfVoice.status).toBe("unknown"); // phase 3, never invented
    expect(atlas.traffic.status).toBe("unknown"); // never presented as Measured
    expect(atlas.note).toMatch(/Authority Score/); // none computed, ever
    expect(atlas.note).toMatch(/jamais présenté comme mesuré/);
    expect(routes.get("/competitor-research/atlas")?.adminOnly).toBeFalsy(); // member-level read
  });

  it("keeps every KPI Unknown without any import and invites to declare a competitor on an empty panel", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const empty = await routes.get("/competitor-research/atlas")!.handler(ctx({ body: { panelId: created.panel.id } })) as {
      domains: Array<{ observedKeywords: number | null; unknownReasons: string[] }>; note: string;
    };
    expect(empty.domains).toHaveLength(1); // own domain only: no competitor declared
    expect(empty.domains[0].observedKeywords).toBeNull(); // Unknown, never zero
    expect(empty.domains[0].unknownReasons.join(" ")).toMatch(/aucune cohorte d’observations retenue/);
    expect(empty.note).toMatch(/[Aa]joutez un concurrent pour comparer/); // the empty state, and no auto-fetch
    expect(empty.note).toMatch(/aucune donnée ne sera récupérée avant un import/);
  });

  it("refuses an explicit window without import with the incompatibilities listed, never merged", async () => {
    process.env.OPS_STORE_PATH = dir();
    const { panelId } = await seed();
    const refused = await routes.get("/competitor-research/atlas")!.handler(ctx({ body: { panelId, windowStart: "2026-12-01", windowEnd: "2026-12-31" } })) as { refused: boolean; incompatibilities: string[]; observedCohort: { windowStart: string }; note: string };
    expect(refused.refused).toBe(true);
    expect(refused.incompatibilities.join(" ")).toMatch(/fenêtre :/); // the mismatch is listed explicitly
    expect(refused.observedCohort.windowStart).toBe("2026-11-01"); // the observed cohort is offered, never merged
    expect(refused.note).toMatch(/jamais fusionné/);
  });
});

/* ---------------- traffic and market (CR-09) ---------------- */

describe("traffic-market-v1 engine (CR-09)", () => {
  const trafficFixture = (overrides: Partial<TrafficRecordRow> = {}): TrafficRecordRow => ({
    recordId: "tr-1", panelId: "panel-1", domain: "acme.fr", kind: "measured",
    periodStart: "2026-11-01", periodEnd: "2026-11-30",
    visitsLow: null, visitsHigh: null, visitsPoint: 12000,
    channels: {}, confidence: "medium", method: "ga4", sampleSize: null,
    source: "ga4", evidenceId: "tr-1", importedBy: "admin", importedAt: "2026-12-01T09:00:00.000Z",
    ...overrides,
  });
  const records: TrafficRecordRow[] = [
    trafficFixture({ recordId: "own-1", evidenceId: "own-1" }),
    trafficFixture({ recordId: "rival-1", evidenceId: "rival-1", domain: "rival.fr", kind: "estimated", visitsLow: 8000, visitsHigh: 20000, visitsPoint: null, confidence: "low", method: "panel-tiers", sampleSize: 120, source: "import" }),
  ];
  const observations: RankObservationRow[] = [
    observationFixture({ observationId: "o1" }),
    observationFixture({ observationId: "o2", domain: "rival.fr", position: 5 }),
    observationFixture({ observationId: "o3", domain: "rival.fr", keyword: "logiciel crm", norm: "logiciel crm", position: 2, url: "https://rival.fr/logiciel" }),
  ];
  const edges: BacklinkEdgeRow[] = [
    edgeFixture({ edgeId: "e1", targetDomain: "rival.fr" }),
    edgeFixture({ edgeId: "e2", targetDomain: "acme.fr", targetUrl: "https://acme.fr/crm" }),
  ];

  it("keeps the own domain Measured with a point and a competitor Estimated with a range only", () => {
    const tm = computeTrafficMarket({ panel: twoCompetitorPanel(), records, cohort: COHORT, observations, methodCohort: "cc-2026-11", edges, marketSize: null });
    expect(tm.metricVersion).toBe("traffic-market-v1");
    const byDomain = new Map(tm.rows.map((r) => [r.domain, r]));
    expect(byDomain.get("acme.fr")).toMatchObject({ isOwn: true, kind: "measured", visitsPoint: 12000, visitsLow: null, visitsHigh: null, source: "ga4", evidenceId: "own-1" });
    expect(byDomain.get("rival.fr")).toMatchObject({ isOwn: false, kind: "estimated", visitsLow: 8000, visitsHigh: 20000, visitsPoint: null, method: "panel-tiers" }); // an estimate always carries its method, never a point
  });

  it("stays Unknown without a record, never zero, and never merges different windows", () => {
    const tm = computeTrafficMarket({ panel: twoCompetitorPanel(), records: [records[0]], cohort: COHORT, observations, methodCohort: "cc-2026-11", edges, marketSize: null });
    const rival = tm.rows.find((r) => r.domain === "rival.fr")!;
    expect(rival.kind).toBeNull();
    expect(rival.visitsPoint).toBeNull(); // Unknown, never zero
    expect(rival.unknownReason).toMatch(/Unknown/);
    expect(tm.comparableWindows).toBe(true); // one window: comparable
    expect(tm.summary.confidence).toBe("low"); // a side without a record: never medium
    const shifted = computeTrafficMarket({ panel: twoCompetitorPanel(), records: [...records, trafficFixture({ recordId: "autre-1", domain: "autre.fr", kind: "estimated", visitsLow: 500, visitsHigh: 900, visitsPoint: null, periodStart: "2026-10-01", periodEnd: "2026-10-31" })], cohort: COHORT, observations, methodCohort: "cc-2026-11", edges, marketSize: null });
    expect(shifted.comparableWindows).toBe(false); // signalled, never merged into one chart
    expect(shifted.summary.confidence).toBe("low");
    expect(shifted.rows.find((r) => r.domain === "autre.fr")).toMatchObject({ periodStart: "2026-10-01", periodEnd: "2026-10-31" }); // each traffic keeps its window
    const comparable = computeTrafficMarket({ panel: twoCompetitorPanel(), records: [...records, trafficFixture({ recordId: "autre-1", domain: "autre.fr", kind: "estimated", visitsLow: 500, visitsHigh: 900, visitsPoint: null })], cohort: COHORT, observations, methodCohort: "cc-2026-11", edges, marketSize: null });
    expect(comparable.comparableWindows).toBe(true);
    expect(comparable.summary.confidence).toBe("medium"); // every side has a record in one identical window
  });

  it("computes observed shares with their denominators and the observed overlap only", () => {
    const tm = computeTrafficMarket({ panel: twoCompetitorPanel(), records, cohort: COHORT, observations, methodCohort: "cc-2026-11", edges, marketSize: null });
    expect(tm.summary.observedKeywordsTotal).toBe(2); // the denominator travels with every share
    const kw = new Map(tm.market.keywordShares.map((s) => [s.domain, s]));
    expect(kw.get("acme.fr")).toMatchObject({ observedKeywords: 1, share: 50 });
    expect(kw.get("rival.fr")).toMatchObject({ observedKeywords: 2, share: 100 });
    expect(kw.get("autre.fr")).toMatchObject({ observedKeywords: 0, share: 0 }); // observed zero, not Unknown
    expect(tm.summary.edgesTotal).toBe(2);
    const bl = new Map(tm.market.backlinkShares.map((s) => [s.domain, s]));
    expect(bl.get("acme.fr")).toMatchObject({ edges: 1, share: 50 });
    expect(bl.get("rival.fr")).toMatchObject({ edges: 1, share: 50 });
    expect(new Map(tm.overlap.keywords.map((o) => [o.domain, o.sharedWithOwn])).get("rival.fr")).toBe(1); // an observed recoupement, never an audience overlap
    expect(new Map(tm.overlap.referringDomains.map((o) => [o.domain, o.sharedWithOwn])).get("rival.fr")).toBe(1);
    expect(tm.market.players).toEqual([{ domain: "acme.fr", isOwn: true }, { domain: "rival.fr", isOwn: false }, { domain: "autre.fr", isOwn: false }]); // declared panel only, never inferred
  });

  it("keeps every share Unknown without a cohort or a sample, and a market size exists only imported", () => {
    const tm = computeTrafficMarket({ panel: twoCompetitorPanel(), records, cohort: null, observations: [], methodCohort: null, edges: [], marketSize: null });
    expect(tm.summary.observedKeywordsTotal).toBeNull();
    expect(tm.summary.edgesTotal).toBeNull();
    expect(tm.market.keywordShares.every((s) => s.observedKeywords === null && s.share === null)).toBe(true);
    expect(tm.market.backlinkShares.every((s) => s.edges === null && s.share === null)).toBe(true);
    expect(tm.overlap.keywords.every((o) => o.sharedWithOwn === null)).toBe(true);
    expect(tm.market.marketSize).toBeNull(); // never computed, never invented
    const marketSize: MarketSizeRow = { marketSizeId: "ms-1", panelId: "panel-1", marketName: "FR", sizeLow: 900000, sizeHigh: 1200000, unit: "visits", source: "Xerfi 2026", observedAt: "2026-11-15", note: null, importedBy: "admin", importedAt: "2026-12-01T09:00:00.000Z" };
    const withSize = computeTrafficMarket({ panel: twoCompetitorPanel(), records, cohort: null, observations: [], methodCohort: null, edges: [], marketSize });
    expect(withSize.market.marketSize).toMatchObject({ sizeLow: 900000, sizeHigh: 1200000, source: "Xerfi 2026", observedAt: "2026-11-15" }); // imported with its source and observation date
  });

  it("is deterministic: same evidence, byte-identical computation", () => {
    const run = () => computeTrafficMarket({ panel: twoCompetitorPanel(), records, cohort: COHORT, observations, methodCohort: "cc-2026-11", edges, marketSize: null });
    expect(run()).toEqual(run());
  });
});

describe("traffic and market routes (CR-09)", () => {
  const routes = competitorResearchRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: [] } },
    ...extra,
  }) as unknown as HandlerContext;

  it("keeps the traffic import, the market-size import and the computation member-level", () => {
    expect(routes.get("/competitor-research/traffic/import")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/market-size/import")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/traffic-market")?.adminOnly).toBeFalsy();
  });

  it("refuses a measured competitor, a point on an estimate, an estimate without a range and an off-panel domain", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
    const importTraffic = (rows: Record<string, unknown>[]) => routes.get("/competitor-research/traffic/import")!.handler(ctx({ body: { panelId, rows } }));
    await expect(importTraffic([{ domain: "rival.fr", kind: "measured", periodStart: "2026-11-01", periodEnd: "2026-11-30", visitsPoint: 5000 }])).rejects.toThrow(/jamais mesuré/);
    await expect(importTraffic([{ domain: "rival.fr", kind: "estimated", periodStart: "2026-11-01", periodEnd: "2026-11-30", visitsLow: 1000, visitsHigh: 2000, visitsPoint: 1500 }])).rejects.toThrow(/point de trafic/);
    await expect(importTraffic([{ domain: "rival.fr", kind: "estimated", periodStart: "2026-11-01", periodEnd: "2026-11-30" }])).rejects.toThrow(/fourchette/);
    await expect(importTraffic([{ domain: "inconnu.fr", kind: "estimated", periodStart: "2026-11-01", periodEnd: "2026-11-30", visitsLow: 1000, visitsHigh: 2000 }])).rejects.toThrow(/Domaine hors panneau/);
    const blogilvista = { tenant: { id: "blogilvista", domains: ["blogilvista.fr"], gscProperties: [] } };
    await expect(routes.get("/competitor-research/traffic/import")!.handler(ctx({ tenancy: blogilvista, body: { panelId, rows: [{ domain: "acme.fr", kind: "measured", periodStart: "2026-11-01", periodEnd: "2026-11-30", visitsPoint: 1 }] } }))).rejects.toThrow(/introuvable/); // tenant isolation
  });

  it("runs the honest flow: measured own, estimated competitor, duplicate reported, market size imported, retained computation", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
    await routes.get("/competitor-research/observations/import")!.handler(ctx({ body: {
      panelId, engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10,
      windowStart: "2026-11-01", windowEnd: "2026-11-30",
      rows: [
        { keyword: "crm pme", domain: "acme.fr", position: 4, observedAt: "2026-11-20", method: "serp-import" },
        { keyword: "crm pme", domain: "rival.fr", position: 5, observedAt: "2026-11-20", method: "serp-import" },
        { keyword: "logiciel crm", domain: "rival.fr", position: 2, observedAt: "2026-11-20", method: "serp-import" },
      ],
    } }));
    const imported = await routes.get("/competitor-research/traffic/import")!.handler(ctx({ body: { panelId, rows: [
      { domain: "acme.fr", kind: "measured", periodStart: "2026-11-01", periodEnd: "2026-11-30", visitsPoint: 12000, source: "ga4" },
      { domain: "rival.fr", kind: "estimated", periodStart: "2026-11-01", periodEnd: "2026-11-30", visitsLow: 8000, visitsHigh: 20000, method: "panel-tiers", sampleSize: 120 },
      { domain: "acme.fr", kind: "measured", periodStart: "2026-11-01", periodEnd: "2026-11-30", visitsPoint: 99999, source: "ga4" }, // duplicate: the first import wins
    ] } })) as { added: number; duplicates: Array<{ domain: string; kind: string; keptRecordId: string }>; total: number; note: string };
    expect(imported.added).toBe(2);
    expect(imported.duplicates).toHaveLength(1); // reported with the kept record, never merged
    expect(imported.duplicates[0]).toMatchObject({ domain: "acme.fr", kind: "measured" });
    expect(imported.note).toMatch(/jamais comme mesuré/);

    await expect(routes.get("/competitor-research/market-size/import")!.handler(ctx({ body: { panelId, sizeLow: 900000 } }))).rejects.toThrow(/fourchette/i);
    await expect(routes.get("/competitor-research/market-size/import")!.handler(ctx({ body: { panelId, sizeLow: 900000, sizeHigh: 1200000 } }))).rejects.toThrow(/Source/);
    const size = await routes.get("/competitor-research/market-size/import")!.handler(ctx({ body: { panelId, sizeLow: 900000, sizeHigh: 1200000, unit: "visits", source: "Xerfi 2026", observedAt: "2026-11-15" } })) as { marketSize: { source: string; observedAt: string }; note: string };
    expect(size.marketSize).toMatchObject({ source: "Xerfi 2026", observedAt: "2026-11-15" }); // imported with its source and observation date
    expect(size.note).toMatch(/jamais calculée/);

    const tm = await routes.get("/competitor-research/traffic-market")!.handler(ctx({ body: { panelId } })) as {
      metricVersion: string; cohort: { windowStart: string } | null; methodCohort: string | null;
      rows: Array<{ domain: string; kind: string | null; visitsPoint: number | null; visitsLow: number | null; visitsHigh: number | null }>;
      market: { marketSize: { source: string } | null; keywordShares: Array<{ domain: string; observedKeywords: number | null; share: number | null }> };
      summary: { observedKeywordsTotal: number | null; confidence: string };
      note: string;
    };
    expect(tm.metricVersion).toBe("traffic-market-v1");
    expect(tm.cohort).toMatchObject({ windowStart: "2026-11-01" }); // the latest retained cohort, never pooled
    expect(tm.methodCohort).toBeNull(); // no backlink sample: the backlink side stays Unknown
    const byDomain = new Map(tm.rows.map((r) => [r.domain, r]));
    expect(byDomain.get("acme.fr")).toMatchObject({ kind: "measured", visitsPoint: 12000 });
    expect(byDomain.get("rival.fr")).toMatchObject({ kind: "estimated", visitsLow: 8000, visitsHigh: 20000, visitsPoint: null });
    expect(tm.market.marketSize).toMatchObject({ source: "Xerfi 2026" });
    expect(tm.summary.observedKeywordsTotal).toBe(2); // shares with their denominator
    expect(new Map(tm.market.keywordShares.map((s) => [s.domain, s])).get("rival.fr")).toMatchObject({ observedKeywords: 2, share: 100 });
    expect(tm.summary.confidence).toBe("medium"); // every declared side has one record in one identical window
    expect(tm.note).toMatch(/jamais une audience réelle/);

    const refused = await routes.get("/competitor-research/traffic-market")!.handler(ctx({ body: { panelId, windowStart: "2026-12-01", windowEnd: "2026-12-31" } })) as { refused: boolean; incompatibilities: string[]; observedCohort: { windowStart: string }; note: string };
    expect(refused.refused).toBe(true); // unmatched window: refused, never merged
    expect(refused.incompatibilities.join(" ")).toMatch(/fenêtre :/);
    expect(refused.observedCohort.windowStart).toBe("2026-11-01");
    expect(refused.note).toMatch(/jamais fusionnée/);

    const blogilvista = { tenant: { id: "blogilvista", domains: ["blogilvista.fr"], gscProperties: [] } };
    await expect(routes.get("/competitor-research/traffic-market")!.handler(ctx({ tenancy: blogilvista, body: { panelId } }))).rejects.toThrow(/introuvable/); // tenant isolation
  });
});

describe("ads-v1 engine (CR-11)", () => {
  const PREVIOUS_COHORT = { ...COHORT, windowStart: "2026-10-02", windowEnd: "2026-10-31" };
  const adObsFixture = (overrides: Partial<AdObservationRow> = {}): AdObservationRow => ({
    observationId: "a1", panelId: "panel-1", domain: "acme.fr", cohort: COHORT,
    keyword: "crm pme", norm: "crm pme", position: 3,
    landingPage: "https://acme.fr/crm", adCopyId: null, observedAt: "2026-11-20",
    method: "serp-ad-import", evidenceId: "a1", importedBy: "admin", importedAt: "2026-12-01T09:00:00.000Z",
    ...overrides,
  });
  const adCopyFixture = (overrides: Partial<AdCopyRow> = {}): AdCopyRow => ({
    copyId: "c1", panelId: "panel-1", domain: "rival.fr", headline: "Essai gratuit CRM",
    description: "Installez en 5 minutes", displayUrl: "rival.fr", landingPage: "https://rival.fr/essai",
    firstSeenAt: "2026-11-01", lastSeenAt: "2026-11-21", sightings: 3, method: "serp-ad-import",
    evidenceId: "c1", importedBy: "admin", importedAt: "2026-12-01T09:00:00.000Z",
    ...overrides,
  });
  const adSpendFixture = (overrides: Partial<AdSpendRow> = {}): AdSpendRow => ({
    spendId: "s1", panelId: "panel-1", domain: "acme.fr", spendLow: 1000, spendHigh: 2000,
    currency: "EUR", periodStart: "2026-11-01", periodEnd: "2026-11-30",
    source: "Google Ads export", confidence: "low", note: null,
    importedBy: "admin", importedAt: "2026-12-01T09:00:00.000Z",
    ...overrides,
  });
  const observations: AdObservationRow[] = [
    adObsFixture({ observationId: "a1", domain: "acme.fr", position: 3, observedAt: "2026-11-20" }),
    adObsFixture({ observationId: "a2", domain: "rival.fr", position: 1, observedAt: "2026-11-21", landingPage: "https://rival.fr/essai", adCopyId: "c1" }),
    adObsFixture({ observationId: "a3", domain: "rival.fr", keyword: "logiciel crm", norm: "logiciel crm", position: 2, observedAt: "2026-11-19", landingPage: null }),
  ];
  const previousObservations: AdObservationRow[] = [
    adObsFixture({ observationId: "p1", domain: "acme.fr", position: 8, observedAt: "2026-10-15", cohort: PREVIOUS_COHORT }),
    adObsFixture({ observationId: "p2", domain: "rival.fr", position: 1, observedAt: "2026-10-15", cohort: PREVIOUS_COHORT }),
  ];

  it("keeps copies verbatim, takes the latest paid position per pair and changes positions on matched windows only", () => {
    const ads = computeAds({ panel: twoCompetitorPanel(), cohort: COHORT, previousCohort: PREVIOUS_COHORT, observations, previousObservations, copies: [adCopyFixture()], spends: [adSpendFixture()] });
    expect(ads.metricVersion).toBe("ads-v1");
    const byPair = new Map(ads.paidKeywords.map((r) => [`${r.domain}|${r.norm}`, r]));
    expect(byPair.get("acme.fr|crm pme")).toMatchObject({ position: 3, previousPosition: 8, positionChange: 5, firstSeenAt: "2026-11-20", lastSeenAt: "2026-11-20" }); // moved up on the matched equal window
    expect(byPair.get("rival.fr|crm pme")).toMatchObject({ position: 1, previousPosition: 1, positionChange: 0 }); // a matched pair can hold still
    expect(byPair.get("rival.fr|logiciel crm")).toMatchObject({ previousPosition: null, positionChange: null }); // unmatched pair: never zero, never a proof
    expect(ads.summary.matchedPairs).toBe(2);
    expect(ads.adCopies[0]).toMatchObject({ headline: "Essai gratuit CRM", description: "Installez en 5 minutes", sightings: 3, firstSeenAt: "2026-11-01", lastSeenAt: "2026-11-21" }); // verbatim, sighting history kept
  });

  it("computes the paid keyword overlap with its denominator, never as an audience", () => {
    const ads = computeAds({ panel: twoCompetitorPanel(), cohort: COHORT, previousCohort: null, observations, previousObservations: [], copies: [adCopyFixture()], spends: [adSpendFixture()] });
    const byDomain = new Map(ads.competitors.map((r) => [r.domain, r]));
    expect(byDomain.get("acme.fr")).toMatchObject({ paidKeywords: 1, sharedWithOwn: 1 });
    expect(byDomain.get("rival.fr")).toMatchObject({ paidKeywords: 2, sharedWithOwn: 1, uniqueKeywords: 1 }); // observed overlap, not an audience share
    expect(byDomain.get("autre.fr")).toMatchObject({ paidKeywords: 0, sharedWithOwn: 0, uniqueKeywords: 0 }); // observed zero, not Unknown
    const lp = new Map(ads.landingPages.map((r) => [r.landingPage, r]));
    expect(lp.get("https://acme.fr/crm")).toMatchObject({ domains: ["acme.fr"], paidKeywords: 1, adCopies: 0 });
    expect(lp.get("https://rival.fr/essai")).toMatchObject({ domains: ["rival.fr"], paidKeywords: 1, adCopies: 1, lastSeenAt: "2026-11-21" });
    // Without any own paid observation the overlap stays Unknown, never a zero overlap.
    const noOwn = computeAds({ panel: twoCompetitorPanel(), cohort: COHORT, previousCohort: null, observations: observations.filter((o) => o.domain !== "acme.fr"), previousObservations: [], copies: [adCopyFixture()], spends: [] });
    expect(new Map(noOwn.competitors.map((r) => [r.domain, r])).get("rival.fr")).toMatchObject({ sharedWithOwn: null, uniqueKeywords: null });
  });

  it("keeps the spend imported or null (never estimated) and the view Unknown without any observation", () => {
    const ads = computeAds({ panel: twoCompetitorPanel(), cohort: COHORT, previousCohort: null, observations, previousObservations: [], copies: [adCopyFixture()], spends: [adSpendFixture()] });
    const byDomain = new Map(ads.competitors.map((r) => [r.domain, r]));
    expect(byDomain.get("acme.fr")!.spend).toMatchObject({ spendLow: 1000, spendHigh: 2000, source: "Google Ads export" }); // imported with its source and range
    expect(byDomain.get("rival.fr")!.spend).toBeNull(); // never estimated, never invented
    expect(ads.unknownReason).toBeNull();
    expect(ads.confidence).toBe("low"); // autre.fr has no paid observation in the window
    const full = computeAds({ panel: twoCompetitorPanel(), cohort: COHORT, previousCohort: null, observations: [...observations, adObsFixture({ observationId: "a4", domain: "autre.fr", position: 5, observedAt: "2026-11-18" })], previousObservations: [], copies: [adCopyFixture()], spends: [adSpendFixture()] });
    expect(full.confidence).toBe("medium"); // every declared domain observed in the window
    const empty = computeAds({ panel: twoCompetitorPanel(), cohort: null, previousCohort: null, observations: [], previousObservations: [], copies: [], spends: [] });
    expect(empty.unknownReason).toMatch(/Unknown/); // no observation: Unknown, never zero
    expect(empty.paidKeywords).toEqual([]);
    expect(empty.adCopies).toEqual([]);
    expect(empty.landingPages).toEqual([]);
  });

  it("is deterministic: same evidence, byte-identical computation", () => {
    const run = () => computeAds({ panel: twoCompetitorPanel(), cohort: COHORT, previousCohort: PREVIOUS_COHORT, observations, previousObservations, copies: [adCopyFixture()], spends: [adSpendFixture()] });
    expect(run()).toEqual(run());
  });
});

describe("ads routes (CR-11)", () => {
  const routes = competitorResearchRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: [] } },
    ...extra,
  }) as unknown as HandlerContext;

  it("keeps the ads import, the spend import and the ads view member-level", () => {
    expect(routes.get("/competitor-research/ads/import")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/ads/spend/import")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/ads")?.adminOnly).toBeFalsy();
  });

  it("refuses every ads route while the flag is off (fail-closed)", async () => {
    delete process.env.COMPETITOR_ADS_V1;
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await expect(routes.get("/competitor-research/ads/import")!.handler(ctx({ body: { panelId, rows: [] } }))).rejects.toThrow(/non activé/);
    await expect(routes.get("/competitor-research/ads/spend/import")!.handler(ctx({ body: { panelId, domain: "acme.fr", spendLow: 1, spendHigh: 2, periodStart: "2026-11-01", periodEnd: "2026-11-30", source: "x" } }))).rejects.toThrow(/non activé/);
    await expect(routes.get("/competitor-research/ads")!.handler(ctx({ body: { panelId } }))).rejects.toThrow(/non activé/);
  });

  it("runs the honest flow behind the flag: verbatim copies, duplicate reported, spend imported, matched windows only", async () => {
    process.env.COMPETITOR_ADS_V1 = "true";
    process.env.OPS_STORE_PATH = dir();
    try {
      const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
      const panelId = created.panel.id;
      await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
      const adsImport = (rows: Record<string, unknown>[], window: { windowStart: string; windowEnd: string }) =>
        routes.get("/competitor-research/ads/import")!.handler(ctx({ body: { panelId, engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10, ...window, rows } }));
      await expect(adsImport([{ keyword: "crm pme", domain: "acme.fr", position: 3, observedAt: "2026-11-20", method: "invalide" }], { windowStart: "2026-11-01", windowEnd: "2026-11-30" })).rejects.toThrow(/Méthode publicitaire/);
      await expect(adsImport([{ keyword: "crm pme", domain: "inconnu.fr", position: 3, observedAt: "2026-11-20" }], { windowStart: "2026-11-01", windowEnd: "2026-11-30" })).rejects.toThrow(/Domaine hors panneau/);
      const imported = await adsImport([
        { keyword: "crm pme", domain: "acme.fr", position: 8, observedAt: "2026-11-05", method: "google-ads-import", landingPage: "https://acme.fr/crm" },
        { keyword: "crm pme", domain: "acme.fr", position: 3, observedAt: "2026-11-20", method: "google-ads-import", landingPage: "https://acme.fr/crm" },
        { keyword: "essai crm", domain: "rival.fr", position: 1, observedAt: "2026-11-20", method: "serp-ad-import", headline: "Essai gratuit CRM", description: "Installez en 5 minutes", displayUrl: "rival.fr", landingPage: "https://rival.fr/essai" },
        { keyword: "essai crm", domain: "rival.fr", position: 1, observedAt: "2026-11-20", method: "serp-ad-import" }, // duplicate (keyword, domain, date): reported, never merged
      ], { windowStart: "2026-11-01", windowEnd: "2026-11-30" }) as { added: number; duplicates: Array<{ keyword: string; domain: string }>; copiesAdded: number; note: string };
      expect(imported.added).toBe(3);
      expect(imported.duplicates).toHaveLength(1); // reported with the kept observation, never merged
      expect(imported.duplicates[0]).toMatchObject({ keyword: "essai crm", domain: "rival.fr" });
      expect(imported.copiesAdded).toBe(1);
      expect(imported.note).toMatch(/verbatim/);
      const again = await adsImport([
        { keyword: "essai crm", domain: "rival.fr", position: 2, observedAt: "2026-11-25", method: "serp-ad-import", headline: "Essai gratuit CRM", description: "Installez en 5 minutes", displayUrl: "rival.fr", landingPage: "https://rival.fr/essai" },
      ], { windowStart: "2026-11-01", windowEnd: "2026-11-30" }) as { copiesAdded: number; copySightings: Array<{ headline: string; sightings: number; lastSeenAt: string }> };
      expect(again.copiesAdded).toBe(0);
      expect(again.copySightings).toHaveLength(1); // a dated sighting: the verbatim text never moves
      expect(again.copySightings[0]).toMatchObject({ headline: "Essai gratuit CRM", sightings: 2, lastSeenAt: "2026-11-25" });
      // October window (same 30-day length) for the matched position change.
      await adsImport([
        { keyword: "crm pme", domain: "acme.fr", position: 5, observedAt: "2026-10-10", method: "google-ads-import" },
        { keyword: "essai crm", domain: "rival.fr", position: 4, observedAt: "2026-10-10", method: "serp-ad-import" },
      ], { windowStart: "2026-10-02", windowEnd: "2026-10-31" });
      // Spend: a range and a source, or a refusal. Never estimated.
      const spendImport = (body: Record<string, unknown>) => routes.get("/competitor-research/ads/spend/import")!.handler(ctx({ body: { panelId, ...body } }));
      await expect(spendImport({ domain: "acme.fr", spendLow: 1000, spendHigh: 2000, periodStart: "2026-11-01", periodEnd: "2026-11-30" })).rejects.toThrow(/Source/);
      await expect(spendImport({ domain: "acme.fr", spendLow: 1000, periodStart: "2026-11-01", periodEnd: "2026-11-30", source: "Google Ads export" })).rejects.toThrow(/fourchette/i);
      const spend = await spendImport({ domain: "acme.fr", spendLow: 1000, spendHigh: 2000, periodStart: "2026-11-01", periodEnd: "2026-11-30", source: "Google Ads export" }) as { spend: { source: string }; note: string };
      expect(spend.spend).toMatchObject({ source: "Google Ads export" });
      expect(spend.note).toMatch(/jamais estimée/);
      // View: latest observed window by default, October auto-matched for changes.
      const ads = await routes.get("/competitor-research/ads")!.handler(ctx({ body: { panelId } })) as {
        metricVersion: string; cohort: { windowStart: string } | null; previousCohort: { windowStart: string } | null; unknownReason: string | null; confidence: string;
        paidKeywords: Array<{ domain: string; norm: string; position: number | null; previousPosition: number | null; positionChange: number | null; firstSeenAt: string | null; lastSeenAt: string | null }>;
        adCopies: Array<{ headline: string; sightings: number }>;
        competitors: Array<{ domain: string; paidKeywords: number; sharedWithOwn: number | null; uniqueKeywords: number | null; spend: { source: string } | null }>;
        landingPages: Array<{ landingPage: string; paidKeywords: number; adCopies: number }>;
        note: string;
      };
      expect(ads.metricVersion).toBe("ads-v1");
      expect(ads.cohort).toMatchObject({ windowStart: "2026-11-01" }); // latest observed ad window, never pooled
      expect(ads.previousCohort).toMatchObject({ windowStart: "2026-10-02" }); // auto-matched equal window
      const byPair = new Map(ads.paidKeywords.map((r) => [`${r.domain}|${r.norm}`, r]));
      expect(byPair.get("acme.fr|crm pme")).toMatchObject({ position: 3, previousPosition: 5, positionChange: 2, firstSeenAt: "2026-11-05", lastSeenAt: "2026-11-20" }); // change only on the matched pair
      expect(byPair.get("rival.fr|essai crm")).toMatchObject({ position: 2, previousPosition: 4, positionChange: 2, firstSeenAt: "2026-11-20", lastSeenAt: "2026-11-25" });
      expect(ads.adCopies[0]).toMatchObject({ headline: "Essai gratuit CRM", sightings: 2 }); // verbatim, never rewritten
      const byDomain = new Map(ads.competitors.map((r) => [r.domain, r]));
      expect(byDomain.get("acme.fr")).toMatchObject({ paidKeywords: 1, sharedWithOwn: 1 });
      expect(byDomain.get("rival.fr")).toMatchObject({ paidKeywords: 1, sharedWithOwn: 0, uniqueKeywords: 1 }); // observed overlap with its denominator
      expect(byDomain.get("acme.fr")!.spend).toMatchObject({ source: "Google Ads export" }); // imported only
      expect(byDomain.get("rival.fr")!.spend).toBeNull(); // never estimated
      const lp = new Map(ads.landingPages.map((r) => [r.landingPage, r]));
      expect(lp.get("https://acme.fr/crm")).toMatchObject({ paidKeywords: 1, adCopies: 0 });
      expect(lp.get("https://rival.fr/essai")).toMatchObject({ paidKeywords: 1, adCopies: 1 });
      expect(ads.unknownReason).toBeNull();
      expect(ads.confidence).toBe("medium"); // every declared domain observed in the window
      expect(ads.note).toMatch(/COMPETITOR_ADS_V1/);
      // An unmatched requested window is refused with its incompatibilities, never merged.
      const refused = await routes.get("/competitor-research/ads")!.handler(ctx({ body: { panelId, windowStart: "2026-12-01", windowEnd: "2026-12-31" } })) as { refused: boolean; incompatibilities: string[]; note: string };
      expect(refused.refused).toBe(true);
      expect(refused.incompatibilities.join(" ")).toMatch(/fenêtre :/);
      // An explicit previous window without any retained import is a refusal, never a zero-filled comparison.
      const refusedPrevious = await routes.get("/competitor-research/ads")!.handler(ctx({ body: { panelId, windowStart: "2026-11-01", windowEnd: "2026-11-30", previousWindowStart: "2026-09-01", previousWindowEnd: "2026-09-30" } })) as { refused: boolean; note: string };
      expect(refusedPrevious.refused).toBe(true);
      expect(refusedPrevious.note).toMatch(/jamais remplie de zéros/);
      // Tenant isolation: another tenant never sees the panel.
      const blogilvista = { tenant: { id: "blogilvista", domains: ["blogilvista.fr"], gscProperties: [] } };
      await expect(routes.get("/competitor-research/ads")!.handler(ctx({ tenancy: blogilvista, body: { panelId } }))).rejects.toThrow(/introuvable/);
    } finally {
      delete process.env.COMPETITOR_ADS_V1;
    }
  });
});

describe("pla-v1 engine (CR-13)", () => {
  const plaObsFixture = (overrides: Partial<PlaObservationRow> = {}): PlaObservationRow => ({
    observationId: "po1", panelId: "panel-1", domain: "acme.fr",
    product: "Audit DPE", norm: "audit dpe", priceLow: 149, priceHigh: 149, currency: "EUR",
    observedAt: "2026-11-20", method: "serp-shopping-import", source: "SERP Shopping",
    landingPage: "https://acme.fr/audit-dpe", category: null, mode: "product",
    copyId: null, evidenceId: "po1", importedBy: "admin", importedAt: "2026-12-01T09:00:00.000Z",
    ...overrides,
  });
  const plaCopyFixture = (overrides: Partial<PlaCopyRow> = {}): PlaCopyRow => ({
    copyId: "pc1", panelId: "panel-1", domain: "rival.fr", copyText: "Audit DPE dès 149 €",
    landingPage: "https://rival.fr/dpe", firstSeenAt: "2026-11-01", lastSeenAt: "2026-11-21",
    sightings: 3, method: "serp-shopping-import", evidenceId: "pc1", importedBy: "admin", importedAt: "2026-12-01T09:00:00.000Z",
    ...overrides,
  });
  const observations: PlaObservationRow[] = [
    plaObsFixture({ observationId: "po1", domain: "acme.fr", priceLow: 149, priceHigh: 199, observedAt: "2026-11-20" }),
    plaObsFixture({ observationId: "po2", domain: "rival.fr", priceLow: 99, priceHigh: 99, observedAt: "2026-11-21", copyId: "pc1" }),
    plaObsFixture({ observationId: "po3", domain: "rival.fr", product: "Audit énergie", norm: "audit énergie", priceLow: 129, priceHigh: 159, observedAt: "2026-11-19", mode: "offer", landingPage: null }),
  ];
  const copies: PlaCopyRow[] = [plaCopyFixture()];

  it("takes the latest observed price per product, with its date and source, never a current price", () => {
    const more = [...observations, plaObsFixture({ observationId: "po4", domain: "acme.fr", priceLow: 129, priceHigh: 129, observedAt: "2026-11-25", source: "Export PLA" })];
    const pla = computePla({ panel: twoCompetitorPanel(), observations: more, copies });
    expect(pla.metricVersion).toBe("pla-v1");
    const byPair = new Map(pla.positions.map((r) => [`${r.domain}|${r.norm}`, r]));
    expect(byPair.get("acme.fr|audit dpe")).toMatchObject({ priceLow: 129, priceHigh: 129, observedAt: "2026-11-25", source: "Export PLA" }); // the latest sighting wins, always dated and sourced
    expect(byPair.get("acme.fr|audit dpe")).toMatchObject({ firstSeenAt: "2026-11-20", lastSeenAt: "2026-11-25" }); // the sighting history travels
    expect(byPair.get("rival.fr|audit énergie")).toMatchObject({ mode: "offer", priceLow: 129, priceHigh: 159 }); // the offer mapping is explicit, never guessed
  });

  it("computes the observed product overlap and price ranges, never an audience", () => {
    const pla = computePla({ panel: twoCompetitorPanel(), observations, copies });
    const byDomain = new Map(pla.competitors.map((r) => [r.domain, r]));
    expect(byDomain.get("acme.fr")).toMatchObject({ products: 1, sharedWithOwn: 1, uniqueProducts: 0, priceLow: 149, priceHigh: 199 });
    expect(byDomain.get("rival.fr")).toMatchObject({ products: 2, sharedWithOwn: 1, uniqueProducts: 1, priceLow: 99, priceHigh: 159 }); // an observed price range, never invented
    expect(byDomain.get("autre.fr")).toMatchObject({ products: 0, sharedWithOwn: 0, uniqueProducts: 0, priceLow: null, priceHigh: null }); // observed zero, not Unknown
    // Without any own PLA observation the overlap stays Unknown, never a zero overlap.
    const noOwn = computePla({ panel: twoCompetitorPanel(), observations: observations.filter((o) => o.domain !== "acme.fr"), copies });
    expect(new Map(noOwn.competitors.map((r) => [r.domain, r])).get("rival.fr")).toMatchObject({ sharedWithOwn: null, uniqueProducts: null });
  });

  it("keeps copies verbatim and the view Unknown without any observation", () => {
    const pla = computePla({ panel: twoCompetitorPanel(), observations, copies });
    expect(pla.copies[0]).toMatchObject({ copyText: "Audit DPE dès 149 €", sightings: 3, firstSeenAt: "2026-11-01", lastSeenAt: "2026-11-21" }); // verbatim, sighting history kept
    expect(pla.unknownReason).toBeNull();
    expect(pla.confidence).toBe("low"); // autre.fr has no PLA observation
    const full = computePla({ panel: twoCompetitorPanel(), observations: [...observations, plaObsFixture({ observationId: "po5", domain: "autre.fr", priceLow: 119, priceHigh: 119, observedAt: "2026-11-18" })], copies });
    expect(full.confidence).toBe("medium"); // every declared domain observed
    const empty = computePla({ panel: twoCompetitorPanel(), observations: [], copies: [] });
    expect(empty.unknownReason).toMatch(/Unknown/); // no observation: Unknown, never zero
    expect(empty.positions).toEqual([]);
    expect(empty.copies).toEqual([]);
  });

  it("is deterministic: same evidence, byte-identical computation", () => {
    const run = () => computePla({ panel: twoCompetitorPanel(), observations, copies });
    expect(run()).toEqual(run());
  });
});

describe("pla routes (CR-13)", () => {
  const routes = competitorResearchRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: [] } },
    ...extra,
  }) as unknown as HandlerContext;

  it("keeps the PLA import and the PLA view member-level", () => {
    expect(routes.get("/competitor-research/pla/import")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/pla")?.adminOnly).toBeFalsy();
  });

  it("refuses both PLA routes while the flag is off (fail-closed)", async () => {
    delete process.env.COMPETITOR_ADS_V1;
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await expect(routes.get("/competitor-research/pla/import")!.handler(ctx({ body: { panelId, rows: [] } }))).rejects.toThrow(/non activé/);
    await expect(routes.get("/competitor-research/pla")!.handler(ctx({ body: { panelId } }))).rejects.toThrow(/non activé/);
  });

  it("runs the honest flow behind the flag: observed prices with date and source, duplicates reported, offer mode explicit", async () => {
    process.env.COMPETITOR_ADS_V1 = "true";
    process.env.OPS_STORE_PATH = dir();
    try {
      const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
      const panelId = created.panel.id;
      await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
      const plaImport = (rows: Record<string, unknown>[]) => routes.get("/competitor-research/pla/import")!.handler(ctx({ body: { panelId, rows } }));
      await expect(plaImport([{ product: "Audit DPE", domain: "acme.fr", priceLow: 149, priceHigh: 199, observedAt: "2026-11-20", method: "invalide", source: "SERP Shopping" }])).rejects.toThrow(/Méthode PLA/);
      await expect(plaImport([{ product: "Audit DPE", domain: "inconnu.fr", priceLow: 149, priceHigh: 199, observedAt: "2026-11-20", source: "SERP Shopping" }])).rejects.toThrow(/Domaine hors panneau/);
      await expect(plaImport([{ product: "Audit DPE", domain: "acme.fr", observedAt: "2026-11-20", source: "SERP Shopping" }])).rejects.toThrow(/fourchette/i);
      await expect(plaImport([{ product: "Audit DPE", domain: "acme.fr", priceLow: 149, priceHigh: 199, observedAt: "2026-11-20" }])).rejects.toThrow(/Source/);
      const imported = await plaImport([
        { product: "Audit DPE", domain: "acme.fr", priceLow: 149, priceHigh: 199, observedAt: "2026-11-05", method: "pla-import", source: "Export PLA", landingPage: "https://acme.fr/audit-dpe" },
        { product: "Audit DPE", domain: "acme.fr", priceLow: 129, priceHigh: 129, observedAt: "2026-11-20", method: "pla-import", source: "Export PLA", landingPage: "https://acme.fr/audit-dpe" },
        { product: "Audit DPE", domain: "rival.fr", priceLow: 99, priceHigh: 99, observedAt: "2026-11-20", method: "serp-shopping-import", source: "SERP Shopping", copyText: "Audit DPE dès 99 €", landingPage: "https://rival.fr/dpe" },
        { product: "Audit DPE", domain: "rival.fr", priceLow: 99, priceHigh: 99, observedAt: "2026-11-20", method: "serp-shopping-import", source: "SERP Shopping" }, // duplicate: reported, never merged
        { product: "Diagnostic performance", domain: "rival.fr", priceLow: 490, priceHigh: 690, observedAt: "2026-11-21", method: "manual", source: "Grille tarifaire publiée", mode: "offer" },
      ]) as { added: number; duplicates: Array<{ product: string; domain: string }>; copiesAdded: number; note: string };
      expect(imported.added).toBe(4);
      expect(imported.duplicates).toHaveLength(1); // reported with the kept observation, never merged
      expect(imported.duplicates[0]).toMatchObject({ product: "Audit DPE", domain: "rival.fr" });
      expect(imported.copiesAdded).toBe(1);
      expect(imported.note).toMatch(/jamais un prix actuel/);
      const again = await plaImport([
        { product: "Audit DPE", domain: "rival.fr", priceLow: 99, priceHigh: 99, observedAt: "2026-11-25", method: "serp-shopping-import", source: "SERP Shopping", copyText: "Audit DPE dès 99 €", landingPage: "https://rival.fr/dpe" },
      ]) as { copiesAdded: number; copySightings: Array<{ copyText: string; sightings: number; lastSeenAt: string }> };
      expect(again.copiesAdded).toBe(0);
      expect(again.copySightings).toHaveLength(1); // a dated sighting: the verbatim text never moves
      expect(again.copySightings[0]).toMatchObject({ copyText: "Audit DPE dès 99 €", sightings: 2, lastSeenAt: "2026-11-25" });
      const pla = await routes.get("/competitor-research/pla")!.handler(ctx({ body: { panelId } })) as {
        metricVersion: string; unknownReason: string | null; confidence: string;
        positions: Array<{ domain: string; norm: string; priceLow: number; priceHigh: number; observedAt: string; source: string; mode: string; firstSeenAt: string; lastSeenAt: string }>;
        competitors: Array<{ domain: string; products: number; sharedWithOwn: number | null; uniqueProducts: number | null; priceLow: number | null; priceHigh: number | null }>;
        copies: Array<{ copyText: string; sightings: number }>;
        note: string;
      };
      expect(pla.metricVersion).toBe("pla-v1");
      const byPair = new Map(pla.positions.map((r) => [`${r.domain}|${r.norm}`, r]));
      expect(byPair.get("acme.fr|audit dpe")).toMatchObject({ priceLow: 129, priceHigh: 129, observedAt: "2026-11-20", source: "Export PLA", firstSeenAt: "2026-11-05", lastSeenAt: "2026-11-20" }); // always "Observed on [date] via [source]"
      expect(byPair.get("rival.fr|diagnostic performance")).toMatchObject({ mode: "offer", priceLow: 490, priceHigh: 690, source: "Grille tarifaire publiée" }); // the offer mapping is explicit
      const byDomain = new Map(pla.competitors.map((r) => [r.domain, r]));
      expect(byDomain.get("acme.fr")).toMatchObject({ products: 1, sharedWithOwn: 1, uniqueProducts: 0 });
      expect(byDomain.get("rival.fr")).toMatchObject({ products: 2, sharedWithOwn: 1, uniqueProducts: 1, priceLow: 99, priceHigh: 690 });
      expect(pla.copies[0]).toMatchObject({ copyText: "Audit DPE dès 99 €", sightings: 2 }); // verbatim, never rewritten
      expect(pla.unknownReason).toBeNull();
      expect(pla.confidence).toBe("medium"); // every declared domain observed
      expect(pla.note).toMatch(/COMPETITOR_ADS_V1/);
      const blogilvista = { tenant: { id: "blogilvista", domains: ["blogilvista.fr"], gscProperties: [] } };
      await expect(routes.get("/competitor-research/pla")!.handler(ctx({ tenancy: blogilvista, body: { panelId } }))).rejects.toThrow(/introuvable/); // tenant isolation
    } finally {
      delete process.env.COMPETITOR_ADS_V1;
    }
  });
});

describe("toppages-v1 engine (CR-15)", () => {
  const obs = (overrides: Partial<RankObservationRow> = {}): RankObservationRow => observationFixture({
    observationId: "o", ...overrides,
  });
  const observations: RankObservationRow[] = [
    // own: two URLs observed for one topic → a cannibalisation candidate
    obs({ observationId: "o1", domain: "acme.fr", url: "https://acme.fr/crm", position: 4, observedAt: "2026-11-05" }),
    obs({ observationId: "o2", domain: "acme.fr", url: "https://acme.fr/guide-crm", position: 8, observedAt: "2026-11-10" }),
    // own: a second observed keyword on the same URL
    obs({ observationId: "o3", domain: "acme.fr", keyword: "logiciel crm", norm: "logiciel crm", url: "https://acme.fr/crm", position: 3, observedAt: "2026-11-12" }),
    // rival: a topic the own domain is not observed for at all → topic-missing gap
    obs({ observationId: "o4", domain: "rival.fr", keyword: "audit dpe", norm: "audit dpe", url: "https://rival.fr/dpe", position: 1, observedAt: "2026-11-15" }),
    // second competitor: same topic observed without a URL → coverage keeps null, never invented
    obs({ observationId: "o5", domain: "autre.fr", keyword: "audit dpe", norm: "audit dpe", url: null, position: 7, observedAt: "2026-11-17" }),
    // own observed without a URL on a topic a competitor is observed for → page-unconfirmed gap
    obs({ observationId: "o6", domain: "acme.fr", keyword: "essai gratuit crm", norm: "essai gratuit crm", url: null, position: 9, observedAt: "2026-11-16" }),
    obs({ observationId: "o7", domain: "rival.fr", keyword: "essai gratuit crm", norm: "essai gratuit crm", url: "https://rival.fr/essai", position: 2, observedAt: "2026-11-16" }),
  ];

  it("takes the observed pages with their keywords, top keyword and freshness", () => {
    const top = computeTopPages({ panel: twoCompetitorPanel(), cohort: COHORT, observations });
    expect(top.metricVersion).toBe("toppages-v1");
    const byUrl = new Map(top.pages.map((p) => [`${p.domain}|${p.url}`, p]));
    expect(byUrl.get("acme.fr|https://acme.fr/crm")).toMatchObject({
      domain: "acme.fr", isOwn: true, observedKeywords: 2, topKeyword: "logiciel crm", topPosition: 3,
      firstObservedAt: "2026-11-05", lastObservedAt: "2026-11-12", // freshness: the last observation retained
    });
    expect(byUrl.get("acme.fr|https://acme.fr/guide-crm")).toMatchObject({ observedKeywords: 1, topKeyword: "crm pme", topPosition: 8, lastObservedAt: "2026-11-10" });
    expect(byUrl.get("rival.fr|https://rival.fr/dpe")).toMatchObject({ observedKeywords: 1, topKeyword: "audit dpe", topPosition: 1, lastObservedAt: "2026-11-15" });
    // a URL-less observation is an observed keyword, never an invented page
    expect(top.pages.every((page) => page.url)).toBe(true);
    expect(top.summary).toMatchObject({ observations: observations.length, pages: 4 });
  });

  it("computes the content gap only on observed competitor topics, never guessed", () => {
    const top = computeTopPages({ panel: twoCompetitorPanel(), cohort: COHORT, observations });
    const byNorm = new Map(top.contentGap.map((gap) => [gap.norm, gap]));
    // "audit dpe": no own observation at all → topic-missing, coverage observed only
    const missing = byNorm.get("audit dpe")!;
    expect(missing).toMatchObject({ gapType: "topic-missing", topic: "audit dpe", intent: null, briefStatus: "none", ownCoverage: null });
    expect(missing.competitorCoverage).toEqual([
      { domain: "autre.fr", url: null, position: 7, lastObservedAt: "2026-11-17" }, // null stays null, never invented
      { domain: "rival.fr", url: "https://rival.fr/dpe", position: 1, lastObservedAt: "2026-11-15" },
    ]);
    // "essai gratuit crm": own observed without a retained URL → page-unconfirmed
    const unconfirmed = byNorm.get("essai gratuit crm")!;
    expect(unconfirmed).toMatchObject({ gapType: "page-unconfirmed" });
    expect(unconfirmed.ownCoverage).toMatchObject({ url: null, position: 9, lastObservedAt: "2026-11-16" });
    expect(unconfirmed.competitorCoverage).toEqual([{ domain: "rival.fr", url: "https://rival.fr/essai", position: 2, lastObservedAt: "2026-11-16" }]);
    // topics the own domain covers with a retained URL never invent a gap
    expect(byNorm.has("crm pme")).toBe(false);
    expect(byNorm.has("logiciel crm")).toBe(false);
    expect(top.contentGap.map((gap) => gap.gapType)).toEqual(["topic-missing", "page-unconfirmed"]); // missing first, deterministic
  });

  it("lists cannibalisation candidates only on multiple own URLs for one topic", () => {
    const top = computeTopPages({ panel: twoCompetitorPanel(), cohort: COHORT, observations });
    expect(top.cannibalisation).toHaveLength(1);
    const candidate = top.cannibalisation[0];
    expect(candidate).toMatchObject({ norm: "crm pme", topic: "crm pme", status: "candidate" }); // a candidate, never a verdict
    expect(candidate.urls.map((u) => u.url)).toEqual(["https://acme.fr/crm", "https://acme.fr/guide-crm"]);
    expect(candidate.urls[0]).toMatchObject({ position: 4, lastObservedAt: "2026-11-05", evidenceIds: ["o1"] });
    expect(candidate.urls[1]).toMatchObject({ position: 8, lastObservedAt: "2026-11-10" });
    // a single own URL for one topic is never a candidate
    const single = computeTopPages({ panel: twoCompetitorPanel(), cohort: COHORT, observations: observations.filter((o) => o.observationId !== "o2") });
    expect(single.cannibalisation).toEqual([]);
  });

  it("keeps the view Unknown without observations and is deterministic", () => {
    const empty = computeTopPages({ panel: twoCompetitorPanel(), cohort: null, observations: [] });
    expect(empty.unknownReason).toMatch(/Unknown/); // no observation: Unknown, never zero
    expect(empty.pages).toEqual([]);
    expect(empty.contentGap).toEqual([]);
    expect(empty.cannibalisation).toEqual([]);
    expect(empty.confidence).toBe("low");
    // observations without URLs: the keywords exist, the pages stay Unknown
    const noUrls = computeTopPages({ panel: twoCompetitorPanel(), cohort: COHORT, observations: [obs({ observationId: "o8", url: null, position: 5 })] });
    expect(noUrls.unknownReason).toMatch(/Unknown/);
    expect(noUrls.pages).toEqual([]);
    // medium only when every declared domain has a retained observed page
    expect(computeTopPages({ panel: twoCompetitorPanel(), cohort: COHORT, observations }).confidence).toBe("low"); // autre.fr has no page
    const full = computeTopPages({
      panel: twoCompetitorPanel(), cohort: COHORT,
      observations: [...observations, obs({ observationId: "o9", domain: "autre.fr", keyword: "k", norm: "k", url: "https://autre.fr/k", position: 2, observedAt: "2026-11-18" })],
    });
    expect(full.confidence).toBe("medium");
    const run = () => computeTopPages({ panel: twoCompetitorPanel(), cohort: COHORT, observations });
    expect(run()).toEqual(run()); // same evidence, byte-identical computation
  });
});

describe("top pages routes (CR-15)", () => {
  const routes = competitorResearchRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: [] } },
    ...extra,
  }) as unknown as HandlerContext;

  it("keeps the top pages view member-level", () => {
    expect(routes.get("/competitor-research/top-pages")?.adminOnly).toBeFalsy();
  });

  it("runs the honest flow: observed pages, gaps only on observed topics, candidates never verdicts", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
    const importObservations = (rows: Record<string, unknown>[]) => routes.get("/competitor-research/observations/import")!.handler(ctx({
      body: { panelId, engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10, windowStart: "2026-11-01", windowEnd: "2026-11-30", rows },
    }));
    await importObservations([
      { keyword: "crm pme", domain: "acme.fr", position: 4, url: "https://acme.fr/crm", observedAt: "2026-11-05" },
      { keyword: "crm pme", domain: "acme.fr", position: 8, url: "https://acme.fr/guide-crm", observedAt: "2026-11-10" },
      { keyword: "logiciel crm", domain: "acme.fr", position: 3, url: "https://acme.fr/crm", observedAt: "2026-11-12" },
      { keyword: "audit dpe", domain: "rival.fr", position: 1, url: "https://rival.fr/dpe", observedAt: "2026-11-15" },
      { keyword: "essai gratuit crm", domain: "acme.fr", position: 9, observedAt: "2026-11-16" }, // own observed without a retained URL
      { keyword: "essai gratuit crm", domain: "rival.fr", position: 2, url: "https://rival.fr/essai", observedAt: "2026-11-16" },
    ]);
    const top = await routes.get("/competitor-research/top-pages")!.handler(ctx({ body: { panelId } })) as {
      metricVersion: string;
      cohort: { windowStart: string; windowEnd: string } | null;
      pages: Array<{ domain: string; url: string; observedKeywords: number; topKeyword: string | null; topPosition: number | null; lastObservedAt: string }>;
      contentGap: Array<{ norm: string; gapType: string; ownCoverage: { url: string | null } | null; briefStatus: string }>;
      cannibalisation: Array<{ norm: string; status: string; urls: Array<{ url: string }> }>;
      unknownReason: string | null;
      confidence: string;
      note: string;
    };
    expect(top.metricVersion).toBe("toppages-v1");
    expect(top.cohort).toMatchObject({ windowStart: "2026-11-01", windowEnd: "2026-11-30" }); // the latest retained cohort, the only honest default
    const byUrl = new Map(top.pages.map((page) => [`${page.domain}|${page.url}`, page]));
    expect(byUrl.get("acme.fr|https://acme.fr/crm")).toMatchObject({ observedKeywords: 2, topKeyword: "logiciel crm", topPosition: 3, lastObservedAt: "2026-11-12" });
    const gap = new Map(top.contentGap.map((row) => [row.norm, row]));
    expect(gap.get("audit dpe")).toMatchObject({ gapType: "topic-missing", ownCoverage: null, briefStatus: "none" }); // only an observed competitor topic, never guessed
    expect(gap.get("essai gratuit crm")).toMatchObject({ gapType: "page-unconfirmed" }); // own observed without a retained URL
    expect(gap.has("crm pme")).toBe(false); // own covers it with a URL: no invented gap
    expect(top.cannibalisation).toHaveLength(1);
    expect(top.cannibalisation[0]).toMatchObject({ norm: "crm pme", status: "candidate" }); // a candidate, never a verdict
    expect(top.cannibalisation[0].urls.map((u) => u.url)).toEqual(["https://acme.fr/crm", "https://acme.fr/guide-crm"]);
    expect(top.unknownReason).toBeNull();
    expect(top.confidence).toBe("medium"); // every declared domain has a retained observed page
    expect(top.note).toMatch(/jamais jugée/); // a page is observed, never judged
    // a requested window without any import is a refusal with the observed cohort, never zeros
    const refused = await routes.get("/competitor-research/top-pages")!.handler(ctx({ body: { panelId, windowStart: "2026-12-01", windowEnd: "2026-12-31" } })) as { refused: boolean; incompatibilities: string[]; observedCohort: { windowStart: string } };
    expect(refused.refused).toBe(true);
    expect(refused.incompatibilities).toContain("fenêtre : 2026-12-01 → 2026-12-31 ≠ 2026-11-01 → 2026-11-30");
    expect(refused.observedCohort.windowStart).toBe("2026-11-01");
    const blogilvista = { tenant: { id: "blogilvista", domains: ["blogilvista.fr"], gscProperties: [] } };
    await expect(routes.get("/competitor-research/top-pages")!.handler(ctx({ tenancy: blogilvista, body: { panelId } }))).rejects.toThrow(/introuvable/); // tenant isolation
  });
});

describe("competition MCP exposure (CR-01)", () => {
  it("exposes the panels and the gaps as read-only tools backed by non-admin routes", () => {
    const panelList = competitionMcpDefinitions.find((d) => d.name === "competitor_panel_list");
    const keywordGap = competitionMcpDefinitions.find((d) => d.name === "competitor_keyword_gap");
    expect(panelList?.path).toBe("/competitor-research/panel/list");
    expect(keywordGap?.path).toBe("/competitor-research/keyword-gap");
    const backlinkGap = competitionMcpDefinitions.find((d) => d.name === "competitor_backlink_gap");
    expect(backlinkGap?.path).toBe("/competitor-research/backlink-gap");
    const positionTracking = competitionMcpDefinitions.find((d) => d.name === "competitor_position_tracking");
    expect(positionTracking?.path).toBe("/competitor-research/position-tracking");
    const atlas = competitionMcpDefinitions.find((d) => d.name === "competitor_atlas");
    expect(atlas?.path).toBe("/competitor-research/atlas");
    const trafficGet = competitionMcpDefinitions.find((d) => d.name === "competitor_traffic_get");
    expect(trafficGet?.path).toBe("/competitor-research/traffic-market");
    const adsGet = competitionMcpDefinitions.find((d) => d.name === "competitor_ads_get");
    expect(adsGet?.path).toBe("/competitor-research/ads");
    const plaGet = competitionMcpDefinitions.find((d) => d.name === "competitor_pla_get");
    expect(plaGet?.path).toBe("/competitor-research/pla");
    const topPagesGet = competitionMcpDefinitions.find((d) => d.name === "competitor_top_pages_get");
    expect(topPagesGet?.path).toBe("/competitor-research/top-pages");
    const aiVisibilityGet = competitionMcpDefinitions.find((d) => d.name === "competitor_ai_visibility_get");
    expect(aiVisibilityGet?.path).toBe("/competitor-research/ai-visibility");
    const paths = new Set(competitorResearchRoutes().map((route) => route.path));
    for (const tool of [panelList, keywordGap, backlinkGap, positionTracking, atlas, trafficGet, adsGet, plaGet, topPagesGet, aiVisibilityGet]) {
      expect(paths.has(tool!.path)).toBe(true);
      expect(competitorResearchRoutes().find((r) => r.path === tool!.path)?.adminOnly).toBeFalsy();
    }
  });
});


/* ---------------- display & creative intelligence (CR-17) ---------------- */

describe("display-v1 engine (CR-17)", () => {
  const creativeFixture = (overrides: Partial<CreativeRow> = {}): CreativeRow => ({
    creativeId: "cv1", panelId: "panel-1", domain: "rival.fr",
    headline: "Audit DPE en 48 h", body: "Intervention partout en France", cta: "Demander un devis",
    format: "display", platform: "Meta", thumbnailUrl: null, landingPage: "https://rival.fr/dpe",
    firstSeenAt: "2026-11-05", lastSeenAt: "2026-11-20", sightings: 2,
    method: "manual-url", source: "Bibliothèque d’annonces Meta", evidenceId: "cv1",
    importedBy: "admin", importedAt: "2026-12-01T09:00:00.000Z",
    ...overrides,
  });
  const claimFixture = (overrides: Partial<CreativeClaimRow> = {}): CreativeClaimRow => ({
    claimId: "cm1", panelId: "panel-1", creativeId: "cv1",
    claimText: "48 heures ouvrées", norm: "48 heures ouvrées",
    evidenceId: "cm1", importedBy: "admin", importedAt: "2026-12-01T09:00:00.000Z",
    ...overrides,
  });
  const factFixture = (overrides: Partial<ConfirmedFactRow> = {}): ConfirmedFactRow => ({
    factId: "fc1", panelId: "panel-1",
    factText: "Nos rapports sont remis sous 48 heures ouvrées", norm: "nos rapports sont remis sous 48 heures ouvrées",
    source: "Page tarifs, 2026-10-01", evidenceId: "fc1", importedBy: "admin", importedAt: "2026-12-01T09:00:00.000Z",
    ...overrides,
  });

  it("compares the imported claims to the confirmed facts deterministically, flagged for review, never auto-accused", () => {
    const display = computeDisplay({
      panel: twoCompetitorPanel(),
      creatives: [creativeFixture({ creativeId: "cv1", domain: "rival.fr" }), creativeFixture({ creativeId: "cv2", domain: "acme.fr", headline: "CRM pour PME" })],
      claims: [
        claimFixture({ claimId: "cm1", creativeId: "cv1", claimText: "48 heures ouvrées", norm: "48 heures ouvrées" }),
        claimFixture({ claimId: "cm2", creativeId: "cv1", claimText: "Résultat garanti en 48 heures", norm: "résultat garanti en 48 heures" }),
      ],
      facts: [factFixture()],
    });
    expect(display.metricVersion).toBe("display-v1");
    const rival = display.creatives.find((c) => c.domain === "rival.fr")!;
    expect(rival.claims).toHaveLength(2);
    const byClaim = new Map(rival.claims.map((c) => [c.claimId, c]));
    // A covered claim: the confirmed fact contains the verbatim claim, with its source.
    expect(byClaim.get("cm1")).toMatchObject({ label: "claim", review: "covered", coveringFact: { factId: "fc1", source: "Page tarifs, 2026-10-01" } });
    // An uncovered claim: flagged for review with a null covering fact, never "false", never an accusation.
    expect(byClaim.get("cm2")).toMatchObject({ label: "claim", review: "for-review", coveringFact: null });
    expect(display.claimsCovered).toBe(1);
    expect(display.claimsForReview).toBe(1);
    expect(display.confirmedFacts[0]).toMatchObject({ factText: "Nos rapports sont remis sous 48 heures ouvrées", source: "Page tarifs, 2026-10-01" }); // a fact always carries its source
  });

  it("keeps the cards verbatim with their sighting history and never estimates anything", () => {
    const display = computeDisplay({
      panel: twoCompetitorPanel(),
      creatives: [creativeFixture({ creativeId: "cv1", domain: "rival.fr", thumbnailUrl: "https://cdn.rival.fr/dpe.png" })],
      claims: [],
      facts: [],
    });
    expect(display.creatives[0]).toMatchObject({
      headline: "Audit DPE en 48 h", body: "Intervention partout en France", cta: "Demander un devis",
      format: "display", platform: "Meta", thumbnailUrl: "https://cdn.rival.fr/dpe.png",
      firstSeenAt: "2026-11-05", lastSeenAt: "2026-11-20", sightings: 2, source: "Bibliothèque d’annonces Meta",
    }); // verbatim, dated, sourced — no spend, no impressions, no reach anywhere
    expect(display.unknownReason).toBeNull();
    expect(display.confidence).toBe("low"); // autre.fr has no imported creative
    // Every declared domain observed → medium, never before.
    const full = computeDisplay({
      panel: twoCompetitorPanel(),
      creatives: [
        creativeFixture({ creativeId: "cv1", domain: "rival.fr" }),
        creativeFixture({ creativeId: "cv2", domain: "acme.fr", headline: "CRM pour PME" }),
        creativeFixture({ creativeId: "cv3", domain: "autre.fr", headline: "Autre offre" }),
      ],
      claims: [], facts: [],
    });
    expect(full.confidence).toBe("medium");
    const empty = computeDisplay({ panel: twoCompetitorPanel(), creatives: [], claims: [], facts: [] });
    expect(empty.unknownReason).toMatch(/Unknown/); // no import: Unknown, never zero
    expect(empty.creatives).toEqual([]);
    expect(empty.confidence).toBe("low");
  });

  it("is deterministic: same evidence, byte-identical computation", () => {
    const run = () => computeDisplay({
      panel: twoCompetitorPanel(),
      creatives: [creativeFixture({ creativeId: "cv1", domain: "rival.fr" })],
      claims: [claimFixture()],
      facts: [factFixture()],
    });
    expect(run()).toEqual(run());
  });
});

describe("display routes (CR-17)", () => {
  const routes = competitorResearchRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: [] } },
    ...extra,
  }) as unknown as HandlerContext;

  it("keeps the creative import, the facts import and the display view member-level", () => {
    expect(routes.get("/competitor-research/display/creatives/import")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/display/facts/import")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/display")?.adminOnly).toBeFalsy();
  });

  it("refuses all display routes while the flag is off (fail-closed)", async () => {
    delete process.env.COMPETITOR_ADS_V1;
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    await expect(routes.get("/competitor-research/display/creatives/import")!.handler(ctx({ body: { panelId, rows: [] } }))).rejects.toThrow(/non activé/);
    await expect(routes.get("/competitor-research/display/facts/import")!.handler(ctx({ body: { panelId, rows: [] } }))).rejects.toThrow(/non activé/);
    await expect(routes.get("/competitor-research/display")!.handler(ctx({ body: { panelId } }))).rejects.toThrow(/non activé/);
  });

  it("runs the honest flow behind the flag: verbatim creatives, dated sightings, claims labelled and compared to declared facts", async () => {
    process.env.COMPETITOR_ADS_V1 = "true";
    process.env.OPS_STORE_PATH = dir();
    try {
      const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
      const panelId = created.panel.id;
      await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
      const creativeImport = (rows: Record<string, unknown>[]) => routes.get("/competitor-research/display/creatives/import")!.handler(ctx({ body: { panelId, rows } }));
      await expect(creativeImport([{ headline: "Audit DPE en 48 h", domain: "rival.fr", format: "display", firstSeen: "2026-11-05", method: "invalide", source: "Bibliothèque d’annonces Meta" }])).rejects.toThrow(/Méthode de créatif/);
      await expect(creativeImport([{ headline: "Audit DPE en 48 h", domain: "inconnu.fr", format: "display", firstSeen: "2026-11-05", source: "Bibliothèque d’annonces Meta" }])).rejects.toThrow(/Domaine hors panneau/);
      await expect(creativeImport([{ headline: "Audit DPE en 48 h", domain: "rival.fr", format: "affiche", firstSeen: "2026-11-05", source: "Bibliothèque d’annonces Meta" }])).rejects.toThrow(/Format de créatif/);
      await expect(creativeImport([{ headline: "Audit DPE en 48 h", domain: "rival.fr", format: "display", firstSeen: "2026-11-05" }])).rejects.toThrow(/Source/);
      await expect(creativeImport([{ headline: "Audit DPE en 48 h", domain: "rival.fr", format: "display", firstSeen: "2026-11-05", source: "Bibliothèque d’annonces Meta", thumbnailUrl: "file://local/interdit.png" }])).rejects.toThrow(/Vignette/); // a non-http thumbnail is refused: nothing is fetched
      const imported = await creativeImport([
        { headline: "Audit DPE en 48 h", domain: "rival.fr", body: "Intervention partout en France", cta: "Demander un devis", format: "display", platform: "Meta", thumbnailUrl: "https://cdn.rival.fr/dpe.png", landingPage: "https://rival.fr/dpe", firstSeen: "2026-11-05", lastSeen: "2026-11-20", method: "manual-url", source: "Bibliothèque d’annonces Meta", claims: ["48 heures ouvrées", "Résultat garanti en 48 heures"] },
        { headline: "Audit DPE en 48 h", domain: "rival.fr", body: "Intervention partout en France", cta: "Demander un devis", format: "display", platform: "Meta", thumbnailUrl: "https://cdn.rival.fr/dpe.png", landingPage: "https://rival.fr/dpe", firstSeen: "2026-11-05", lastSeen: "2026-11-20", method: "manual-url", source: "Bibliothèque d’annonces Meta" }, // the exact same row twice: a reported duplicate, never merged
        { headline: "CRM pour PME", domain: "acme.fr", format: "social", platform: "LinkedIn", firstSeen: "2026-11-10", method: "manual-file", source: "Capture exportée manuellement" },
      ]) as { added: number; duplicates: Array<{ headline: string; domain: string }>; claimsAdded: number; note: string };
      expect(imported.added).toBe(2);
      expect(imported.duplicates).toHaveLength(1); // reported with the kept creative, never merged
      expect(imported.duplicates[0]).toMatchObject({ headline: "Audit DPE en 48 h", domain: "rival.fr" });
      expect(imported.claimsAdded).toBe(2);
      expect(imported.note).toMatch(/jamais accusée automatiquement/);
      const sighted = await creativeImport([
        { headline: "Audit DPE en 48 h", domain: "rival.fr", body: "Intervention partout en France", cta: "Demander un devis", format: "display", platform: "Meta", thumbnailUrl: "https://cdn.rival.fr/dpe.png", landingPage: "https://rival.fr/dpe", firstSeen: "2026-11-10", lastSeen: "2026-11-25", method: "manual-url", source: "Bibliothèque d’annonces Meta", claims: ["48 heures ouvrées"] },
      ]) as { added: number; sightings: Array<{ headline: string; firstSeenAt: string; lastSeenAt: string; sightings: number }>; claimsAdded: number; claimsDuplicates: number };
      expect(sighted.added).toBe(0);
      expect(sighted.sightings).toHaveLength(1); // a dated sighting: the verbatim text never moves
      expect(sighted.sightings[0]).toMatchObject({ headline: "Audit DPE en 48 h", firstSeenAt: "2026-11-05", lastSeenAt: "2026-11-25", sightings: 2 });
      expect(sighted.claimsAdded).toBe(0);
      expect(sighted.claimsDuplicates).toBe(1); // the same verbatim claim is never stored twice
      const factsImport = (rows: Record<string, unknown>[]) => routes.get("/competitor-research/display/facts/import")!.handler(ctx({ body: { panelId, rows } }));
      await expect(factsImport([{ factText: "Nos rapports sont remis sous 48 heures ouvrées" }])).rejects.toThrow(/Source/); // a fact without a source is never accepted
      const facts = await factsImport([
        { factText: "Nos rapports sont remis sous 48 heures ouvrées", source: "Page tarifs, 2026-10-01" },
        { factText: "Nos rapports sont remis sous 48 heures ouvrées", source: "Page tarifs, 2026-10-01" }, // the same normalized fact: a reported duplicate, never merged
      ]) as { added: number; duplicates: Array<{ factText: string }>; note: string };
      expect(facts.added).toBe(1);
      expect(facts.duplicates).toHaveLength(1);
      expect(facts.note).toMatch(/jamais devinés/);
      const display = await routes.get("/competitor-research/display")!.handler(ctx({ body: { panelId } })) as {
        metricVersion: string;
        creatives: Array<{ domain: string; headline: string; body: string | null; cta: string | null; format: string; platform: string | null; thumbnailUrl: string | null; firstSeenAt: string; lastSeenAt: string; sightings: number; source: string; claims: Array<{ claimText: string; label: string; review: string; coveringFact: { factText: string } | null }> }>;
        claimsCovered: number;
        claimsForReview: number;
        unknownReason: string | null;
        confidence: string;
        note: string;
      };
      expect(display.metricVersion).toBe("display-v1");
      const byHeadline = new Map(display.creatives.map((c) => [`${c.domain}|${c.headline}`, c]));
      const rival = byHeadline.get("rival.fr|Audit DPE en 48 h")!;
      expect(rival).toMatchObject({ body: "Intervention partout en France", cta: "Demander un devis", format: "display", platform: "Meta", firstSeenAt: "2026-11-05", lastSeenAt: "2026-11-25", sightings: 2, source: "Bibliothèque d’annonces Meta" }); // verbatim with its sighting history
      expect(byHeadline.get("acme.fr|CRM pour PME")).toMatchObject({ format: "social", platform: "LinkedIn", source: "Capture exportée manuellement", thumbnailUrl: null }); // no thumbnail without an explicit import: never fetched
      const byClaim = new Map(rival.claims.map((c) => [c.claimText, c]));
      expect(byClaim.get("48 heures ouvrées")).toMatchObject({ label: "claim", review: "covered", coveringFact: { factText: "Nos rapports sont remis sous 48 heures ouvrées" } }); // covered by the declared fact
      expect(byClaim.get("Résultat garanti en 48 heures")).toMatchObject({ label: "claim", review: "for-review", coveringFact: null }); // flagged for review, never auto-accused
      expect(display.claimsCovered).toBe(1);
      expect(display.claimsForReview).toBe(1);
      expect(display.unknownReason).toBeNull();
      expect(display.confidence).toBe("medium"); // every declared domain has an imported creative
      expect(display.note).toMatch(/COMPETITOR_ADS_V1/);
      const blogilvista = { tenant: { id: "blogilvista", domains: ["blogilvista.fr"], gscProperties: [] } };
      await expect(routes.get("/competitor-research/display")!.handler(ctx({ tenancy: blogilvista, body: { panelId } }))).rejects.toThrow(/introuvable/); // tenant isolation
    } finally {
      delete process.env.COMPETITOR_ADS_V1;
    }
  });
});


/* ---------------- AI visibility competitor (CR-19) ---------------- */

const AI_ANSWER_1 = "Acme CRM est un CRM fiable pour les PME. Rival est un choix coûteux pour les PME.";
const AI_ANSWER_2 = "Acme CRM revient souvent dans les comparatifs. Rival propose une offre complémentaire.";

function aiCohortFixture(overrides: Partial<AiCohortRow> = {}): AiCohortRow {
  return {
    cohortId: "ac-1", panelId: "panel-1", offer: "CRM pour PME", locale: "fr-FR",
    intent: "comparison", measurementObjective: "Qui est cité quand les acheteurs demandent un CRM ?",
    budgetPerDay: 0, status: "approved",
    prompts: [
      { promptId: "p1", text: "Quel est le meilleur CRM pour PME ?", norm: "quel est le meilleur crm pour pme ?", intent: "comparison", source: "template-bank", status: "hypothesis", addedAt: "2026-12-01T09:00:00.000Z" },
      { promptId: "p2", text: "CRM pas cher pour une petite entreprise", norm: "crm pas cher pour une petite entreprise", intent: "transactional", source: "manual", status: "tracked", addedAt: "2026-12-01T09:00:00.000Z" },
    ],
    createdBy: "admin", approvedBy: "admin", approvedAt: "2026-12-01T10:00:00.000Z", archivedAt: null,
    createdAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

function aiAnswerFixture(overrides: Partial<AiAnswerRow> = {}): AiAnswerRow {
  return {
    answerId: "an-1", panelId: "panel-1", cohortId: "ac-1", promptId: "p1",
    engine: "openai", origin: "imported",
    answerText: AI_ANSWER_1,
    citations: ["https://acme.fr/crm"], observedAt: "2026-12-10T09:00:00.000Z", collectionMode: "Relevé manuel",
    evidenceId: "an-1", importedBy: "member", importedAt: "2026-12-10T10:00:00.000Z",
    ...overrides,
  };
}

function aiMentionFixture(overrides: Partial<AiMentionRow> = {}): AiMentionRow {
  return {
    mentionId: "m-1", panelId: "panel-1", answerId: "an-1", brand: "acme.fr", brandAliases: ["Acme", "Acme CRM"],
    claimVerbatim: "Acme CRM est un CRM fiable pour les PME",
    citationUrl: "https://acme.fr/crm", humanReview: "confirmed", reviewedBy: "reviewer", reviewedAt: "2026-12-11T09:00:00.000Z", reviewFacts: [],
    evidenceId: "m-1", importedBy: "member", importedAt: "2026-12-10T10:00:00.000Z",
    ...overrides,
  };
}

describe("aivisibility-v1 engine (CR-19)", () => {
  it("counts only human-validated mentions in the Share of Voice, with the formula and the denominator always shown", () => {
    const visibility = computeAiVisibility({
      panel: twoCompetitorPanel(),
      cohorts: [aiCohortFixture()],
      answers: [
        aiAnswerFixture({ answerId: "an-1", engine: "openai" }),
        aiAnswerFixture({ answerId: "an-2", engine: "mistral", answerText: AI_ANSWER_2 }),
        aiAnswerFixture({ answerId: "an-3", engine: "openai" }),
      ],
      mentions: [
        aiMentionFixture({ mentionId: "m-1", answerId: "an-1", brand: "acme.fr", humanReview: "confirmed" }),
        aiMentionFixture({ mentionId: "m-2", answerId: "an-3", brand: "acme.fr", humanReview: "confirmed" }),
        aiMentionFixture({ mentionId: "m-3", answerId: "an-2", brand: "rival.fr", brandAliases: ["Rival"], humanReview: "confirmed" }),
        aiMentionFixture({ mentionId: "m-4", answerId: "an-2", brand: "rival.fr", brandAliases: ["Rival"], humanReview: "pending" }), // never counted while pending
        aiMentionFixture({ mentionId: "m-5", answerId: "an-1", brand: "acme.fr", humanReview: "rejected" }), // a rejected mention counts nowhere
      ],
    });
    expect(visibility.metricVersion).toBe("aivisibility-v1");
    expect(visibility.judgeVersion).toBe("answer-judge-v1");
    expect(visibility.sov.formula).toBe("SoV = mentions validées de la marque / mentions validées totales du panneau");
    expect(visibility.sov.totalValidated).toBe(3);
    const sovByBrand = new Map(visibility.sov.brands.map((brand) => [brand.brand, brand.sov]));
    expect(sovByBrand.get("acme.fr")).toMatchObject({ numerator: 2, denominator: 3 });
    expect(sovByBrand.get("rival.fr")).toMatchObject({ numerator: 1, denominator: 3 });
    expect(sovByBrand.get("autre.fr")).toMatchObject({ numerator: 0, denominator: 3 }); // an honest observed zero, never a proof of absence
    // Per engine, never pooled: each engine keeps its own denominator.
    const openai = visibility.sovByEngine.find((engine) => engine.engine === "openai")!;
    const mistral = visibility.sovByEngine.find((engine) => engine.engine === "mistral")!;
    expect(openai.validated).toBe(2);
    expect(mistral.validated).toBe(1);
    expect(new Map(openai.brands.map((brand) => [brand.brand, brand.sov])).get("acme.fr")).toMatchObject({ numerator: 2, denominator: 2 });
    expect(new Map(mistral.brands.map((brand) => [brand.brand, brand.sov])).get("rival.fr")).toMatchObject({ numerator: 1, denominator: 1 });
    expect(openai.sampleConfidence.level).toBe("low"); // a small sample stays low-confidence
    expect(visibility.summary).toMatchObject({ validated: 3, pending: 1, rejected: 1 });
  });

  it("classifies the cited hosts, reports the citation gaps without ever inventing a citation, and judges locally", () => {
    const visibility = computeAiVisibility({
      panel: twoCompetitorPanel(),
      cohorts: [aiCohortFixture()],
      answers: [aiAnswerFixture({ answerId: "an-1", engine: "openai" })],
      mentions: [
        aiMentionFixture({ mentionId: "m-1", brand: "acme.fr", citationUrl: "https://www.acme.fr/crm-prix", humanReview: "confirmed" }), // own host (subdomain)
        aiMentionFixture({ mentionId: "m-2", brand: "rival.fr", brandAliases: ["Rival"], claimVerbatim: "Rival est un choix coûteux pour les PME", citationUrl: null, humanReview: "confirmed" }), // no citation: a reported gap
        aiMentionFixture({ mentionId: "m-3", brand: "rival.fr", brandAliases: ["Rival"], claimVerbatim: "Rival est mentionné", citationUrl: "https://rival.fr/offre", humanReview: "confirmed" }), // competitor host
        aiMentionFixture({ mentionId: "m-4", brand: "rival.fr", brandAliases: ["Rival"], claimVerbatim: "Rival, mention en attente", citationUrl: "https://presse.example.com/avis-crm", humanReview: "pending" }), // pending: never counted anywhere
      ],
    });
    // Host classification of the validated mentions only.
    expect(visibility.citationGap.ownHosts).toEqual(["www.acme.fr"]);
    expect(visibility.citationGap.competitorHosts).toEqual(["rival.fr"]);
    expect(visibility.citationGap.thirdPartyHosts).toEqual([]); // the pending third-party citation never counts
    expect(visibility.citationGap.hosts.find((host) => host.host === "rival.fr")).toMatchObject({ class: "competitor", validatedMentions: 1 });
    // A validated mention without a covering citation is a reported gap, never an invented citation.
    expect(visibility.citationGap.mentionsWithoutCitation).toEqual([{ mentionId: "m-2", brand: "rival.fr", claimVerbatim: "Rival est un choix coûteux pour les PME" }]);
    const byId = new Map(visibility.mentions.map((mention) => [mention.mentionId, mention]));
    expect(byId.get("m-2")).toMatchObject({ citationUrl: null, hostClass: null, confidence: "low" }); // validated but citation-less: low
    expect(byId.get("m-1")).toMatchObject({ citationHost: "www.acme.fr", hostClass: "own", confidence: "medium" }); // never high: an observation, not a measurement
    expect(byId.get("m-4")).toMatchObject({ humanReview: "pending", confidence: "low" });
    // The deterministic local judge (answer-judge-v1) on the verbatim answer text: labelled heuristic, never a verdict.
    expect(byId.get("m-1")?.sentiment).toBe("positive"); // "fiable"
    expect(byId.get("m-2")?.sentiment).toBe("negative"); // "coûteux"
    // Comparison rows with explicit numerators and denominators.
    const acme = visibility.comparison.find((row) => row.brand === "acme.fr")!;
    const rival = visibility.comparison.find((row) => row.brand === "rival.fr")!;
    expect(acme).toMatchObject({ sov: { numerator: 1, denominator: 3 }, citationRate: { numerator: 1, denominator: 1 }, sentiment: { positive: 1, negative: 0, net: 1 } });
    expect(acme.recommendationProminence).toMatchObject({ numerator: 1, denominator: 1 }); // the brand opens the answer: 1 - 0 / length
    expect(rival).toMatchObject({ sov: { numerator: 2, denominator: 3 }, citationRate: { numerator: 1, denominator: 2 }, sentiment: { negative: 2, net: -1 } });
    expect(rival.recommendationProminence).toMatchObject({ denominator: 2 });
    expect(rival.recommendationProminence.value).toBeCloseTo(1 - AI_ANSWER_1.indexOf("Rival") / AI_ANSWER_1.length, 5);
    expect(visibility.comparison.find((row) => row.brand === "autre.fr")).toMatchObject({ sov: { numerator: 0, denominator: 3 }, citationRate: { value: null } }); // null, never a guessed zero
    expect(visibility.confidence).toBe("low"); // autre.fr has no mention: the panel comparison stays low-confidence
  });

  it("labels the prompt pool by origin and answers Unknown without an import, never zero", () => {
    const visibility = computeAiVisibility({ panel: twoCompetitorPanel(), cohorts: [aiCohortFixture()], answers: [], mentions: [] });
    expect(visibility.unknownReason).toMatch(/Unknown/);
    expect(visibility.sov.totalValidated).toBe(0);
    expect(visibility.sov.brands.every((brand) => brand.sov.value === null)).toBe(true); // null, never a guessed zero
    expect(visibility.promptPool).toHaveLength(2);
    expect(visibility.promptPool.find((prompt) => prompt.source === "template-bank")).toMatchObject({ status: "hypothesis", cohortStatus: "approved" }); // labelled by origin
    expect(visibility.promptPool.find((prompt) => prompt.source === "manual")).toMatchObject({ status: "tracked" }); // the operator's own words
    expect(visibility.budget[0]).toMatchObject({ status: "approved", budgetPerDay: 0, used: 0 }); // declared budget, never consumed: no collection exists
    expect(visibility.confidence).toBe("low");
  });

  it("is deterministic: same evidence, byte-identical computation", () => {
    const run = () => computeAiVisibility({
      panel: twoCompetitorPanel(),
      cohorts: [aiCohortFixture()],
      answers: [aiAnswerFixture()],
      mentions: [aiMentionFixture()],
    });
    expect(run()).toEqual(run());
  });
});

describe("AI visibility routes (CR-19)", () => {
  const routes = competitorResearchRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: [] } },
    ...extra,
  }) as unknown as HandlerContext;

  it("keeps the cohort creation, prompt additions, answer import, mention review and view member-level, the approval and the archive admin-only", () => {
    expect(routes.get("/competitor-research/ai-visibility/cohort/create")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/ai-visibility/cohort/prompts/add")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/ai-visibility/answers/import")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/ai-visibility/mention/review")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/ai-visibility")?.adminOnly).toBeFalsy();
    expect(routes.get("/competitor-research/ai-visibility/cohort/approve")?.adminOnly).toBeTruthy();
    expect(routes.get("/competitor-research/ai-visibility/cohort/archive")?.adminOnly).toBeTruthy();
  });

  it("refuses all AI visibility routes while the flag is off (fail-closed)", async () => {
    delete process.env.COMPETITOR_AI_V1;
    process.env.OPS_STORE_PATH = dir();
    const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
    const panelId = created.panel.id;
    for (const path of [
      "/competitor-research/ai-visibility/cohort/create",
      "/competitor-research/ai-visibility/cohort/prompts/add",
      "/competitor-research/ai-visibility/cohort/approve",
      "/competitor-research/ai-visibility/cohort/archive",
      "/competitor-research/ai-visibility/answers/import",
      "/competitor-research/ai-visibility/mention/review",
      "/competitor-research/ai-visibility",
    ]) {
      await expect(routes.get(path)!.handler(ctx({ body: { panelId } }))).rejects.toThrow(/non activé/);
    }
  });

  it("runs the honest flow behind the flag: hypothesis labels, admin budget, imported answers only, human review, validated-only SoV", async () => {
    process.env.COMPETITOR_AI_V1 = "true";
    process.env.OPS_STORE_PATH = dir();
    try {
      const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
      const panelId = created.panel.id;
      await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
      const cohortCreate = (body: Record<string, unknown>) => routes.get("/competitor-research/ai-visibility/cohort/create")!.handler(ctx({ body: { panelId, ...body } }));
      await expect(cohortCreate({ offer: "CRM pour PME", locale: "fr-FR", intent: "comparison", measurementObjective: "", prompts: [] })).rejects.toThrow(/Objectif de mesure/);
      await expect(cohortCreate({ offer: "CRM pour PME", locale: "fr-FR", intent: "comparison", measurementObjective: "Qui est cité ?", prompts: [{ text: "Prompt invalide", source: "généré" }] })).rejects.toThrow(/Source de prompt/);
      const created1 = await cohortCreate({
        offer: "CRM pour PME", locale: "fr-FR", intent: "comparison",
        measurementObjective: "Qui est cité quand les acheteurs demandent un CRM ?",
        prompts: [
          { text: "Quel est le meilleur CRM pour PME ?", source: "template-bank" },
          { text: "Quel est le meilleur CRM pour PME ?", source: "template-bank" }, // the same text twice: a reported duplicate, never merged
          { text: "CRM pas cher pour une petite entreprise", source: "manual" },
        ],
      }) as { cohort: AiCohortRow; duplicates: Array<{ text: string }>; note: string };
      expect(created1.cohort.status).toBe("hypothesis"); // nothing is collected before the admin approval
      expect(created1.cohort.budgetPerDay).toBe(0); // budget default 0
      expect(created1.cohort.prompts).toHaveLength(2);
      expect(created1.duplicates).toHaveLength(1);
      expect(created1.cohort.prompts.find((prompt) => prompt.source === "template-bank")).toMatchObject({ status: "hypothesis" }); // labelled by origin
      expect(created1.cohort.prompts.find((prompt) => prompt.source === "manual")).toMatchObject({ status: "tracked" }); // the operator's own words
      expect(created1.note).toMatch(/Hypothèse/);
      const cohortId = created1.cohort.cohortId;
      const promptId = created1.cohort.prompts.find((prompt) => prompt.source === "template-bank")!.promptId;
      const manualPromptId = created1.cohort.prompts.find((prompt) => prompt.source === "manual")!.promptId;
      // Prompt additions: the same normalized text is a reported duplicate, never merged.
      const promptsAdd = await routes.get("/competitor-research/ai-visibility/cohort/prompts/add")!.handler(ctx({ body: { panelId, cohortId, prompts: [{ text: "CRM pas cher pour une petite entreprise" }] } })) as { added: unknown[]; duplicates: Array<{ text: string }> };
      expect(promptsAdd.added).toHaveLength(0);
      expect(promptsAdd.duplicates).toHaveLength(1);
      // Administrator approval declares the budget.
      await expect(routes.get("/competitor-research/ai-visibility/cohort/approve")!.handler(ctx({ body: { panelId, cohortId, budgetPerDay: 2.5 } }))).rejects.toThrow(/Budget/); // a non-integer budget is refused
      const approved = await routes.get("/competitor-research/ai-visibility/cohort/approve")!.handler(ctx({ body: { panelId, cohortId, budgetPerDay: 5 } })) as { cohort: AiCohortRow };
      expect(approved.cohort).toMatchObject({ status: "approved", budgetPerDay: 5 });

      const answerImport = (rows: Record<string, unknown>[]) => routes.get("/competitor-research/ai-visibility/answers/import")!.handler(ctx({ body: { panelId, rows } }));
      const baseRow = { cohortId, promptId, engine: "openai", observedAt: "2026-12-10T09:00:00.000Z", collectionMode: "Relevé manuel", answerText: AI_ANSWER_1, mentions: [{ brand: "acme.fr", claimVerbatim: "Acme CRM est un CRM fiable pour les PME" }] };
      await expect(answerImport([{ ...baseRow, origin: "api" }])).rejects.toThrow(/collecte API/); // fail-closed: no API collection exists in this module
      await expect(answerImport([{ ...baseRow, engine: "chatgpt" }])).rejects.toThrow(/Moteur non autorisé/);
      await expect(answerImport([{ ...baseRow, promptId: "p-inconnu" }])).rejects.toThrow(/Prompt introuvable/);
      await expect(answerImport([{ ...baseRow, cohortId: "ac-inconnu" }])).rejects.toThrow(/Cohorte IA introuvable/);
      await expect(answerImport([{ ...baseRow, collectionMode: "" }])).rejects.toThrow(/Mode de collecte/);
      await expect(answerImport([{ ...baseRow, mentions: [{ brand: "inconnu.fr", claimVerbatim: "x" }] }])).rejects.toThrow(/hors panneau/);
      await expect(answerImport([{ ...baseRow, mentions: [{ brand: "acme.fr", claimVerbatim: "x", citationUrl: "ftp://acme.fr/x" }] }])).rejects.toThrow(/Citation de la mention/);
      await expect(answerImport([{ ...baseRow, mentions: [] }])).rejects.toThrow(/Au moins une mention/);
      const imported = await answerImport([
        { cohortId, promptId, engine: "openai", observedAt: "2026-12-10T09:00:00.000Z", collectionMode: "Relevé manuel", citations: ["https://acme.fr/crm"], answerText: AI_ANSWER_1,
          mentions: [
            { brand: "acme.fr", claimVerbatim: "Acme CRM est un CRM fiable pour les PME", citationUrl: "https://acme.fr/crm", brandAliases: ["Acme", "Acme CRM"] },
            { brand: "rival.fr", claimVerbatim: "Rival est un choix coûteux pour les PME", brandAliases: ["Rival"] }, // no citation: a gap, never invented
          ] },
        { cohortId, promptId: manualPromptId, engine: "mistral", observedAt: "2026-12-10T10:00:00.000Z", collectionMode: "Export Peec AI", answerText: AI_ANSWER_2,
          mentions: [{ brand: "rival.fr", claimVerbatim: "Rival propose une offre complémentaire", citationUrl: "https://rival.fr/offre", brandAliases: ["Rival"] }] },
      ]) as { answersAdded: number; mentionsAdded: number; promptsTracked: number; note: string };
      expect(imported.answersAdded).toBe(2);
      expect(imported.mentionsAdded).toBe(3);
      expect(imported.promptsTracked).toBe(1); // the hypothesis prompt became tracked: a retained answer references it
      expect(imported.note).toMatch(/origine toujours/);
      const duplicated = await answerImport([{ cohortId, promptId, engine: "openai", observedAt: "2026-12-10T09:00:00.000Z", collectionMode: "Relevé manuel", answerText: AI_ANSWER_1,
        mentions: [{ brand: "acme.fr", claimVerbatim: "Acme CRM est un CRM fiable pour les PME", citationUrl: "https://acme.fr/crm" }, { brand: "rival.fr", claimVerbatim: "Rival est un choix coûteux pour les PME" }] }]) as { answersAdded: number; answersDuplicates: unknown[]; mentionsDuplicates: number };
      expect(duplicated.answersAdded).toBe(0); // the same answer row twice: a reported duplicate, never merged
      expect(duplicated.answersDuplicates).toHaveLength(1);
      expect(duplicated.mentionsDuplicates).toBe(2);

      const view1 = await routes.get("/competitor-research/ai-visibility")!.handler(ctx({ body: { panelId } })) as {
        metricVersion: string; judgeVersion: string; unknownReason: string | null;
        summary: { validated: number; pending: number; rejected: number };
        promptPool: Array<{ source: string; status: string }>;
        budget: Array<{ budgetPerDay: number; used: number }>;
        mentions: Array<{ mentionId: string; brand: string; citationUrl: string | null; humanReview: string; claimVerbatim: string }>;
      };
      expect(view1.metricVersion).toBe("aivisibility-v1");
      expect(view1.judgeVersion).toBe("answer-judge-v1");
      expect(view1.unknownReason).toBeNull();
      expect(view1.summary).toMatchObject({ validated: 0, pending: 3, rejected: 0 }); // every mention starts pending: only a human review validates
      expect(view1.promptPool.find((prompt) => prompt.source === "template-bank")).toMatchObject({ status: "tracked" }); // tracked by structure: an answer references it
      expect(view1.budget[0]).toMatchObject({ budgetPerDay: 5, used: 0 }); // the budget is declared, never consumed: no collection exists
      const acmeMention = view1.mentions.find((mention) => mention.brand === "acme.fr")!;
      const rivalCited = view1.mentions.find((mention) => mention.brand === "rival.fr" && mention.citationUrl !== null)!;
      expect(view1.mentions.find((mention) => mention.citationUrl === null)).toMatchObject({ claimVerbatim: "Rival est un choix coûteux pour les PME" }); // the gap stays a gap

      const review = (mentionId: string, decision: string) => routes.get("/competitor-research/ai-visibility/mention/review")!.handler(ctx({ body: { panelId, mentionId, decision } }));
      await expect(review("m-inconnu", "confirm")).rejects.toThrow(/Mention introuvable/);
      await expect(review(acmeMention.mentionId, "peut-être")).rejects.toThrow(/Décision de relecture/);
      const rejectedMention = await review(acmeMention.mentionId, "reject") as { mention: AiMentionRow; note: string };
      expect(rejectedMention.mention.humanReview).toBe("rejected");
      expect(rejectedMention.note).toMatch(/faux positif/);
      const corrected = await review(acmeMention.mentionId, "confirm") as { mention: AiMentionRow }; // correctable per claim: a false positive never stays
      expect(corrected.mention.humanReview).toBe("confirmed");
      const rivalConfirmed = await review(rivalCited.mentionId, "confirm") as { mention: AiMentionRow };
      expect(rivalConfirmed.mention.humanReview).toBe("confirmed");

      const view2 = await routes.get("/competitor-research/ai-visibility")!.handler(ctx({ body: { panelId } })) as {
        sov: { formula: string; totalValidated: number; brands: Array<{ brand: string; sov: { numerator: number; denominator: number } }> };
        sovByEngine: Array<{ engine: string; validated: number; sampleConfidence: { level: string } }>;
        citationGap: { ownHosts: string[]; competitorHosts: string[]; mentionsWithoutCitation: unknown[] };
        comparison: Array<{ brand: string; citationRate: { numerator: number; denominator: number }; recommendationProminence: { numerator: number; denominator: number }; sentiment: { positive: number; negative: number } }>;
        confidence: string; note: string;
      };
      expect(view2.sov.totalValidated).toBe(2);
      expect(view2.sov.formula).toContain("SoV = mentions validées de la marque / mentions validées totales du panneau");
      const sovByBrand = new Map(view2.sov.brands.map((brand) => [brand.brand, brand.sov]));
      expect(sovByBrand.get("acme.fr")).toMatchObject({ numerator: 1, denominator: 2 });
      expect(sovByBrand.get("rival.fr")).toMatchObject({ numerator: 1, denominator: 2 });
      const openai = view2.sovByEngine.find((engine) => engine.engine === "openai")!;
      const mistral = view2.sovByEngine.find((engine) => engine.engine === "mistral")!;
      expect(openai.validated).toBe(1);
      expect(mistral.validated).toBe(1); // separate per-engine denominators, never pooled
      expect(openai.sampleConfidence.level).toBe("low"); // a small sample stays low-confidence
      expect(view2.citationGap.ownHosts).toEqual(["acme.fr"]);
      expect(view2.citationGap.competitorHosts).toEqual(["rival.fr"]);
      expect(view2.citationGap.mentionsWithoutCitation).toEqual([]); // the citation-less mention is still pending: never counted
      const acmeComparison = view2.comparison.find((row) => row.brand === "acme.fr")!;
      expect(acmeComparison.citationRate).toMatchObject({ numerator: 1, denominator: 1 });
      expect(acmeComparison.recommendationProminence).toMatchObject({ numerator: 1, denominator: 1 }); // the brand opens the answer
      expect(acmeComparison.sentiment).toMatchObject({ positive: 1, negative: 0 });
      expect(view2.confidence).toBe("low");
      expect(view2.note).toMatch(/COMPETITOR_AI_V1/);
      const blogilvista = { tenant: { id: "blogilvista", domains: ["blogilvista.fr"], gscProperties: [] } };
      await expect(routes.get("/competitor-research/ai-visibility")!.handler(ctx({ tenancy: blogilvista, body: { panelId } }))).rejects.toThrow(/introuvable/); // tenant isolation
    } finally {
      delete process.env.COMPETITOR_AI_V1;
    }
  });
});


describe("assistant-answer-v1 engine and routes (CR-28, spec §6)", () => {
  const routes = competitorResearchRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: [] } },
    ...extra,
  }) as unknown as HandlerContext;

  it("computes a deterministic explain-gap answer from one retained computation: same evidence, same identifiers", () => {
    const meta = new Map([
      ["obs-1", { date: "2026-11-05", method: "serp-import" }],
      ["obs-2", { date: "2026-11-06", method: "serp-import" }],
      ["obs-3", { date: "2026-11-07", method: "serp-import" }],
    ]);
    const record = {
      computationId: "comp-1", panelId: "panel-1", panelVersion: 2, kind: "keyword", cohort: COHORT,
      keywordSetId: "set-1", keywordCount: 3, metricVersion: "gap-v1", computedAt: "2026-12-17T09:00:00.000Z",
      payload: {
        rows: [
          { gapId: "g1", keyword: "crm pour pme", norm: "crm pour pme", intent: "transactional", ownDomain: "acme.fr", ownPosition: null, ownUrl: null, competitorPositions: { "rival.fr": 5 }, noObservation: ["acme.fr"], gapType: "missing", opportunity: { score: 90, unknownReason: null, gapWeight: 3, intentWeight: 2, feasibilityWeight: 1, feasibilityBasis: "none" }, withoutVolume: true, evidenceIds: ["obs-1"] },
          { gapId: "g2", keyword: "comparatif crm", norm: "comparatif crm", intent: "comparison", ownDomain: "acme.fr", ownPosition: 12, ownUrl: null, competitorPositions: { "rival.fr": 2 }, noObservation: [], gapType: "weak", opportunity: { score: 60, unknownReason: null, gapWeight: 2, intentWeight: 2, feasibilityWeight: 1, feasibilityBasis: "none" }, withoutVolume: true, evidenceIds: ["obs-3"] },
          { gapId: "g3", keyword: "logiciel crm", norm: "logiciel crm", intent: null, ownDomain: "acme.fr", ownPosition: 2, ownUrl: null, competitorPositions: { "rival.fr": null }, noObservation: ["rival.fr"], gapType: "strong", opportunity: { score: null, unknownReason: "intention inconnue", gapWeight: 3, intentWeight: null, feasibilityWeight: 1, feasibilityBasis: "none" }, withoutVolume: true, evidenceIds: ["obs-2"] },
        ],
        summary: { keywords: 3, countsByGapType: { missing: 1, weak: 1, strong: 1, shared: 0, untapped: 0 }, countsByIntent: { transactional: 1, comparison: 1 }, samples: [{ domain: "acme.fr", observed: 2 }, { domain: "rival.fr", observed: 2 }], sampleMinimum: 30, insufficientSample: true, confidence: "low", top10: [] },
      },
    } as unknown as GapComputationRecord;
    const input = { panel: panelFixture(), kind: "explain-gap" as const, questionVerbatim: "Explique ce tableau", gapComputation: record, evidenceMeta: meta };
    const first = computeAssistantAnswer(input);
    const second = computeAssistantAnswer({ ...input }); // same structured question, same retained evidence
    expect(second.answerId).toBe(first.answerId); // deterministic identifiers
    expect(first.questionKind).toBe("explain-gap");
    expect(first.target).toBe("gap:comp-1");
    expect(first.questionVerbatim).toBe("Explique ce tableau"); // kept verbatim for the audit trail, never parsed
    expect(first.helpful).toBeNull();
    expect(first.metricVersion).toBe(ASSISTANT_METRIC_VERSION);
    expect(first.metricVersion).toBe("assistant-answer-v1");
    expect(first.summary.length).toBeLessThan(900); // a short, deterministic reading (domain names carry dots)
    expect(first.summary).toMatch(/manquants/);
    expect(first.evidence.length).toBeGreaterThan(0); // every claim carries its evidence
    expect(first.evidence.map((item) => item.evidenceId)).toEqual(["obs-1", "obs-2", "obs-3"]);
    expect(first.evidence[0]).toMatchObject({ date: "2026-11-05", method: "serp-import" });
    expect(first.actions[0]).toMatchObject({ status: "proposed", evidenceIds: ["obs-1"], priority: "high" }); // 90/100 → high
    expect(first.unknowns.some((unknown) => /jamais gonflée/.test(unknown.reason))).toBe(true); // insufficient sample keeps its reason
    expect(first.unknowns.some((unknown) => /Unknown/.test(unknown.reason))).toBe(true); // an unscored row is never guessed, never ranked
    expect(first.confidence).toBe("low");
    // Without a retained computation the question is answered Unknown with its reason, never invented.
    const unknown = computeAssistantAnswer({ panel: panelFixture(), kind: "explain-gap", questionVerbatim: null, gapComputation: null, evidenceMeta: new Map() });
    expect(unknown.summary).toMatch(/n’invente rien/);
    expect(unknown.evidence).toEqual([]);
    expect(unknown.actions).toEqual([]);
    expect(unknown.unknowns).toHaveLength(1);
    expect(unknown.confidence).toBe("low");
  });

  it("prioritises from the retained computation only: declared intent filter, bounded limit, unscored rows never ranked", () => {
    const meta = new Map([["obs-1", { date: "2026-11-05", method: "serp-import" }], ["obs-3", { date: "2026-11-07", method: "serp-import" }]]);
    const record = {
      computationId: "comp-1", panelId: "panel-1", panelVersion: 2, kind: "keyword", cohort: COHORT,
      keywordSetId: "set-1", keywordCount: 3, metricVersion: "gap-v1", computedAt: "2026-12-17T09:00:00.000Z",
      payload: {
        rows: [
          { gapId: "g1", keyword: "crm pour pme", norm: "crm pour pme", intent: "transactional", ownDomain: "acme.fr", ownPosition: null, ownUrl: null, competitorPositions: { "rival.fr": 5 }, noObservation: ["acme.fr"], gapType: "missing", opportunity: { score: 90, unknownReason: null, gapWeight: 3, intentWeight: 2, feasibilityWeight: 1, feasibilityBasis: "none" }, withoutVolume: true, evidenceIds: ["obs-1"] },
          { gapId: "g2", keyword: "comparatif crm", norm: "comparatif crm", intent: "comparison", ownDomain: "acme.fr", ownPosition: 12, ownUrl: null, competitorPositions: { "rival.fr": 2 }, noObservation: [], gapType: "weak", opportunity: { score: 60, unknownReason: null, gapWeight: 2, intentWeight: 2, feasibilityWeight: 1, feasibilityBasis: "none" }, withoutVolume: true, evidenceIds: ["obs-3"] },
          { gapId: "g3", keyword: "logiciel crm", norm: "logiciel crm", intent: "transactional", ownDomain: "acme.fr", ownPosition: 2, ownUrl: null, competitorPositions: {}, noObservation: [], gapType: "strong", opportunity: { score: null, unknownReason: "intention inconnue", gapWeight: 3, intentWeight: null, feasibilityWeight: 1, feasibilityBasis: "none" }, withoutVolume: true, evidenceIds: ["obs-2"] },
        ],
        summary: { keywords: 3, countsByGapType: { missing: 1, weak: 1, strong: 1, shared: 0, untapped: 0 }, countsByIntent: { transactional: 2 }, samples: [{ domain: "acme.fr", observed: 2 }, { domain: "rival.fr", observed: 2 }], sampleMinimum: 30, insufficientSample: true, confidence: "low", top10: [] },
      },
    } as unknown as GapComputationRecord;
    const ranked = computeAssistantAnswer({ panel: panelFixture(), kind: "prioritise", questionVerbatim: null, gapComputation: record, evidenceMeta: meta, intent: "transactional", limit: 5 });
    expect(ranked.actions.map((action) => action.text)).toHaveLength(1); // the unscored transactional row is excluded, never guessed
    expect(ranked.actions[0].text).toMatch(/crm pour pme/);
    expect(ranked.actions[0]).toMatchObject({ status: "proposed", priority: "high" });
    expect(ranked.unknowns.some((unknown) => /Unknown/.test(unknown.reason))).toBe(true);
    const all = computeAssistantAnswer({ panel: panelFixture(), kind: "prioritise", questionVerbatim: null, gapComputation: record, evidenceMeta: meta, intent: null, limit: 1 });
    expect(all.actions).toHaveLength(1); // bounded to the declared limit
    expect(all.actions[0].text).toMatch(/crm pour pme/); // highest score first
    const none = computeAssistantAnswer({ panel: panelFixture(), kind: "prioritise", questionVerbatim: null, gapComputation: record, evidenceMeta: meta, intent: "navigational", limit: 5 });
    expect(none.actions).toEqual([]);
    expect(none.unknowns[0].reason).toMatch(/jamais inventé/);
  });

  it("compares AI SoV per engine over validated mentions only — and answers Unknown with the reason while the AI flag is off", () => {
    const disabled = computeAssistantAnswer({
      panel: panelFixture(), kind: "compare-ai-sov", questionVerbatim: null, aiComputation: null,
      aiDisabledReason: "Module IA derrière le drapeau COMPETITOR_AI_V1 (désactivé par défaut) : aucune donnée IA n’est lue, jamais une preuve d’absence.",
      competitorDomain: "rival.fr",
    });
    expect(disabled.summary).toMatch(/COMPETITOR_AI_V1/);
    expect(disabled.evidence).toEqual([]); // no AI data is read at all
    expect(disabled.unknowns[0].reason).toMatch(/COMPETITOR_AI_V1/);
    expect(disabled.confidence).toBe("low");
    const aiComputation = {
      computationId: "ai-1", panelId: "panel-1", panelVersion: 2, metricVersion: "aivisibility-v1", judgeVersion: "answer-judge-v1",
      promptPool: [],
      mentions: [
        { mentionId: "m-1", answerId: "a-1", promptId: "p-1", promptText: "q", engine: "openai", observedAt: "2026-12-10", brand: "acme.fr", isOwn: true, claimVerbatim: "Acme CRM est fiable", citationUrl: "https://acme.fr/crm", citationHost: "acme.fr", hostClass: "own", humanReview: "confirmed", reviewedBy: "u", reviewedAt: null, reviewFacts: [], sentiment: "positive", confidence: "medium", evidenceId: "m-1" },
        { mentionId: "m-2", answerId: "a-1", promptId: "p-1", promptText: "q", engine: "openai", observedAt: "2026-12-10", brand: "rival.fr", isOwn: false, claimVerbatim: "Rival est coûteux", citationUrl: "https://rival.fr/o", citationHost: "rival.fr", hostClass: "competitor", humanReview: "confirmed", reviewedBy: "u", reviewedAt: null, reviewFacts: [], sentiment: "neutral", confidence: "medium", evidenceId: "m-2" },
        { mentionId: "m-3", answerId: "a-2", promptId: "p-1", promptText: "q", engine: "mistral", observedAt: "2026-12-10", brand: "rival.fr", isOwn: false, claimVerbatim: "Rival propose une offre", citationUrl: null, citationHost: null, hostClass: null, humanReview: "pending", reviewedBy: null, reviewedAt: null, reviewFacts: [], sentiment: null, confidence: null, evidenceId: "m-3" },
      ],
      sov: { formula: "SoV = mentions validées de la marque / mentions validées totales du panneau", totalValidated: 2, brands: [{ brand: "acme.fr", sov: { value: 0.5, numerator: 1, denominator: 2 } }] },
      sovByEngine: [
        { engine: "openai", validated: 2, sampleConfidence: { level: "low", responses: 2, minimumMedium: 10, minimumHigh: 30 }, brands: [
          { brand: "acme.fr", sov: { value: 0.5, numerator: 1, denominator: 2 } },
          { brand: "rival.fr", sov: { value: 0.5, numerator: 1, denominator: 2 } },
        ] },
        { engine: "mistral", validated: 0, sampleConfidence: { level: "low", responses: 1, minimumMedium: 10, minimumHigh: 30 }, brands: [] },
      ],
      citationGap: { hosts: [], ownHosts: [], competitorHosts: [], thirdPartyHosts: [], mentionsWithoutCitation: [] },
      comparison: [], budget: [], unknownReason: null, confidence: "low",
      summary: { cohorts: 1, prompts: 1, answers: 2, mentions: 3, validated: 2, pending: 1, rejected: 0 },
    } as unknown as AiVisibilityComputation;
    const compared = computeAssistantAnswer({ panel: panelFixture(), kind: "compare-ai-sov", questionVerbatim: null, aiComputation, aiDisabledReason: null, competitorDomain: "rival.fr" });
    expect(compared.summary).toMatch(/par moteur et jamais fusionné/); // engines are never pooled
    expect(compared.summary).toMatch(/openai : acme.fr 1\/2 \/ rival.fr 1\/2/); // explicit numerators and denominators
    expect(compared.summary).toMatch(/mentions validées/);
    expect(compared.evidence.map((item) => item.evidenceId)).toEqual(["m-1", "m-2"]); // the pending mention counts nowhere
    expect(compared.unknowns.some((unknown) => /mistral/.test(unknown.reason) && /jamais une preuve d’absence/.test(unknown.reason))).toBe(true);
    expect(compared.confidence).toBe("low"); // validated below the medium minimum, never inflated
    const withoutComputation = computeAssistantAnswer({ panel: panelFixture(), kind: "compare-ai-sov", questionVerbatim: null, aiComputation: null, aiDisabledReason: null, competitorDomain: "rival.fr" });
    expect(withoutComputation.evidence).toEqual([]);
    expect(withoutComputation.unknowns[0].reason).toMatch(/jamais une preuve d’absence/);
  });

  it("drafts a brief from confirmed facts only: an unsupported topic stays Unsupported, never invented", () => {
    const facts: ConfirmedFactRow[] = [{
      factId: "f-1", panelId: "panel-1", factText: "Acme CRM intègre la facturation", norm: "acme crm intègre la facturation",
      source: "Page tarifs acme.fr", evidenceId: "f-1", importedBy: null, importedAt: "2026-12-01T09:00:00.000Z",
    }];
    const brief = computeAssistantAnswer({ panel: panelFixture(), kind: "draft-brief", questionVerbatim: null, topic: "Facturation CRM", facts, gapComputation: null, evidenceMeta: new Map() });
    expect(brief.evidence).toHaveLength(1);
    expect(brief.evidence[0]).toMatchObject({ evidenceId: "f-1", method: "confirmed-fact", date: "2026-12-01T09:00:00.000Z" }); // verbatim, sourced
    expect(brief.actions).toHaveLength(1);
    expect(brief.actions[0]).toMatchObject({ status: "proposed", evidenceIds: ["f-1"] });
    expect(brief.actions[0].text).toMatch(/jamais publié/);
    const unsupported = computeAssistantAnswer({ panel: panelFixture(), kind: "draft-brief", questionVerbatim: null, topic: "Sujet sans fait", facts, gapComputation: null, evidenceMeta: new Map() });
    expect(unsupported.summary).toMatch(/Unsupported/);
    expect(unsupported.summary).toMatch(/jamais inventé/);
    expect(unsupported.evidence).toEqual([]); // no supporting fact: the brief stays null, never invented
    expect(unsupported.unknowns).toHaveLength(1);
  });

  it("audits the tracking with its confounders and sample sizes, never a causal claim", () => {
    const tracking = {
      computationId: "tracking-1", panelId: "panel-1", panelVersion: 2, metricVersion: "position-tracking-v2", cohort: COHORT,
      previousCohort: { ...COHORT, windowStart: "2026-10-02", windowEnd: "2026-10-31" },
      rows: [
        { keyword: "crm pme", norm: "crm pme", ownDomain: "acme.fr", ownPosition: 9, ownPreviousPosition: 4, ownChange: 5, competitorPositions: { "rival.fr": 3 }, competitorPreviousPositions: { "rival.fr": 8 }, competitorChanges: { "rival.fr": -5 }, alert: "warning", noObservation: [], pairNotes: [], evidenceIds: ["obs-a", "obs-b"] },
        { keyword: "sans observation", norm: "sans observation", ownDomain: "acme.fr", ownPosition: null, ownPreviousPosition: null, ownChange: null, competitorPositions: {}, competitorPreviousPositions: {}, competitorChanges: {}, alert: "none", noObservation: ["acme.fr", "rival.fr"], pairNotes: [{ reason: "aucune observation dans aucune des deux fenêtres" }], evidenceIds: [] },
      ],
      alerts: [
        { alertId: "al-1", kind: "warning", keyword: "crm pme", norm: "crm pme", domain: "acme.fr", fromPosition: 4, toPosition: 9, evidenceIds: ["obs-a", "obs-b"] },
      ],
      summary: { keywords: 2, matchedPairs: [{ domain: "acme.fr", matched: 1 }, { domain: "rival.fr", matched: 1 }], alertCounts: { warning: 1, critical: 0, "new-competitor-top-3": 0, "competitor-content-change": 0, "ai-sov-drop": 0 }, samples: [{ domain: "acme.fr", observed: 1 }, { domain: "rival.fr", observed: 1 }], sampleMinimum: 30, insufficientSample: true, confidence: "low" },
    } as unknown as PositionTrackingComputation;
    const audited = computeAssistantAnswer({ panel: panelFixture(), kind: "audit-tracking", questionVerbatim: null, tracking, evidenceMeta: new Map([["obs-a", { date: "2026-10-05", method: "serp-import" }], ["obs-b", { date: "2026-11-05", method: "serp-import" }]]) });
    expect(audited.target).toBe("tracking:tracking-1");
    expect(audited.summary).toMatch(/1 alerte\(s\)/);
    expect(audited.summary).toMatch(/Conflitants possibles/); // the confounders checklist is always shown
    expect(audited.summary).toMatch(/jamais une affirmation de causalité/);
    expect(audited.hypotheses).toHaveLength(1);
    expect(audited.hypotheses[0].text).toMatch(/plusieurs causes concurrentes/);
    expect(audited.actions).toHaveLength(1);
    expect(audited.actions[0]).toMatchObject({ status: "proposed", priority: "medium", evidenceIds: ["obs-a", "obs-b"] }); // a warning is never critical
    expect(audited.evidence.map((item) => item.evidenceId)).toEqual(["obs-a", "obs-b"]); // before/after evidence
    expect(audited.unknowns.some((unknown) => /aucune observation dans aucune des deux fenêtres/.test(unknown.reason))).toBe(true); // pair notes are kept as Unknowns
    expect(audited.unknowns.some((unknown) => /jamais gonflée/.test(unknown.reason))).toBe(true);
    expect(audited.confidence).toBe("low");
    const noTracking = computeAssistantAnswer({ panel: panelFixture(), kind: "audit-tracking", questionVerbatim: null, tracking: null, evidenceMeta: new Map() });
    expect(noTracking.summary).toMatch(/Aucune réponse calculée/);
    expect(noTracking.evidence).toEqual([]);
  });

  it("refuses every assistant route while the flag is off (fail-closed)", async () => {
    delete process.env.COMPETITOR_ASSISTANT_V1;
    process.env.OPS_STORE_PATH = dir();
    for (const path of [
      "/competitor-research/assistant/ask",
      "/competitor-research/assistant/feedback",
      "/competitor-research/assistant/correct",
      "/competitor-research/assistant/queue",
    ]) {
      await expect(routes.get(path)!.handler(ctx({ body: {} }))).rejects.toThrow(/COMPETITOR_ASSISTANT_V1/);
    }
  });

  it("answers from the retained evidence behind the flag: verbatim question, corrections with their reason, tenant isolation", async () => {
    process.env.COMPETITOR_ASSISTANT_V1 = "true";
    process.env.OPS_STORE_PATH = dir();
    try {
      const created = await routes.get("/competitor-research/panel/create")!.handler(ctx({ body: { name: "FR — CRM", ownDomain: "acme.fr" } })) as { panel: { id: string } };
      const panelId = created.panel.id;
      await routes.get("/competitor-research/panel/add-competitor")!.handler(ctx({ body: { id: panelId, domain: "rival.fr" } }));
      const set = createKeywordSet("acme", "Offre CRM");
      addKeywordsToSet("acme", set.id, "manual", [{ keyword: "crm pour pme" }, { keyword: "logiciel crm" }, { keyword: "comparatif crm" }]);
      await routes.get("/competitor-research/observations/import")!.handler(ctx({ body: {
        panelId,
        engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10,
        windowStart: "2026-10-02", windowEnd: "2026-10-31",
        rows: [{ keyword: "crm pour pme", domain: "acme.fr", position: 4, observedAt: "2026-10-05", method: "serp-import" }],
      } }));
      await routes.get("/competitor-research/observations/import")!.handler(ctx({ body: {
        panelId,
        engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10,
        windowStart: COHORT.windowStart, windowEnd: COHORT.windowEnd,
        rows: [
          { keyword: "crm pour pme", domain: "rival.fr", position: 5, observedAt: "2026-11-05", method: "serp-import" },
          { keyword: "logiciel crm", domain: "acme.fr", position: 2, observedAt: "2026-11-06", method: "serp-import" },
          { keyword: "comparatif crm", domain: "acme.fr", position: 12, observedAt: "2026-11-07", method: "serp-import" },
          { keyword: "comparatif crm", domain: "rival.fr", position: 2, observedAt: "2026-11-07", method: "serp-import" },
        ],
      } }));
      await routes.get("/competitor-research/keyword-gap")!.handler(ctx({ body: {
        panelId, keywordSetId: set.id, sampleMinimum: 1,
        intents: { "crm pour pme": "transactional", "comparatif crm": "comparison" },
      } })); // retains the computation the question is about

      const ask = (body: Record<string, unknown>) => routes.get("/competitor-research/assistant/ask")!.handler(ctx({ body: { panelId, ...body } }));
      await expect(ask({ questionKind: "invente-moi" })).rejects.toThrow(/Type de question inconnu/);
      const explain = await ask({ questionKind: "explain-gap", questionVerbatim: "Explique-moi ce tableau d’écart" }) as { answer: AssistantAnswerRow; corrections: unknown[]; metricVersion: string; note: string };
      expect(explain.metricVersion).toBe("assistant-answer-v1");
      expect(explain.answer.questionKind).toBe("explain-gap");
      expect(explain.answer.questionVerbatim).toBe("Explique-moi ce tableau d’écart"); // verbatim, never parsed
      expect(explain.answer.helpful).toBeNull();
      expect(explain.answer.evidence.length).toBeGreaterThan(0); // every claim carries its retained evidence
      expect(explain.answer.summary.length).toBeLessThan(900); // a short, deterministic reading (domain names and decimal scores carry dots)
      expect(explain.answer.actions.every((action) => action.status === "proposed" && action.evidenceIds.length > 0)).toBe(true);
      expect(explain.note).toMatch(/COMPETITOR_ASSISTANT_V1/);
      expect(explain.corrections).toEqual([]);
      const explainAgain = await ask({ questionKind: "explain-gap" }) as { answer: AssistantAnswerRow };
      expect(explainAgain.answer.answerId).toBe(explain.answer.answerId); // same structured question, same identifiers
      const top = await ask({ questionKind: "prioritise", intent: "transactional", limit: 2 }) as { answer: AssistantAnswerRow };
      expect(top.answer.actions.length).toBeGreaterThan(0);
      expect(top.answer.actions.length).toBeLessThanOrEqual(2);
      await expect(ask({ questionKind: "prioritise", intent: "blabla" })).rejects.toThrow(/Intention inconnue/);

      delete process.env.COMPETITOR_AI_V1; // the AI module stays off: no AI data is read, never a proof of absence
      const sov = await ask({ questionKind: "compare-ai-sov", competitorDomain: "rival.fr" }) as { answer: AssistantAnswerRow };
      expect(sov.answer.evidence).toEqual([]);
      expect(sov.answer.unknowns[0].reason).toMatch(/COMPETITOR_AI_V1/);
      await expect(ask({ questionKind: "compare-ai-sov" })).rejects.toThrow(/Domaine concurrent requis/);
      await expect(ask({ questionKind: "compare-ai-sov", competitorDomain: "inconnu.fr" })).rejects.toThrow(/non déclaré/);

      importConfirmedFacts("acme", panelId, [{ factText: "Acme CRM intègre la facturation", source: "Page tarifs acme.fr" }]);
      const brief = await ask({ questionKind: "draft-brief", topic: "Facturation CRM" }) as { answer: AssistantAnswerRow };
      expect(brief.answer.evidence[0]).toMatchObject({ method: "confirmed-fact" });
      const unsupported = await ask({ questionKind: "draft-brief", topic: "Sujet sans fait" }) as { answer: AssistantAnswerRow };
      expect(unsupported.answer.summary).toMatch(/Unsupported/);
      await expect(ask({ questionKind: "draft-brief" })).rejects.toThrow(/Sujet requis/);

      const audit = await ask({ questionKind: "audit-tracking", keywordSetId: set.id }) as { answer: AssistantAnswerRow };
      expect(audit.answer.summary).toMatch(/Conflitants possibles/); // the confounders checklist, never a causal claim
      expect(audit.answer.summary).toMatch(/jamais une affirmation de causalité/);
      expect(audit.answer.target).toMatch(/^tracking:/);
      await expect(ask({ questionKind: "audit-tracking" })).rejects.toThrow(/ensemble de mots-clés déclaré/);

      const feedback = () => routes.get("/competitor-research/assistant/feedback")!.handler(ctx({ body: { answerId: explain.answer.answerId, helpful: "confirmed" } }));
      const confirmedAnswer = await feedback() as { answer: AssistantAnswerRow };
      expect(confirmedAnswer.answer.helpful).toBe("confirmed");
      await expect(routes.get("/competitor-research/assistant/feedback")!.handler(ctx({ body: { answerId: explain.answer.answerId, helpful: "corrected" } }))).rejects.toThrow(/correction passe par/);
      await expect(routes.get("/competitor-research/assistant/correct")!.handler(ctx({ body: { answerId: explain.answer.answerId, claim: "Le mot-clé est fort", correction: "Il est partagé", reason: "" } }))).rejects.toThrow(/Motif requis/);
      const corrected = await routes.get("/competitor-research/assistant/correct")!.handler(ctx({ body: { answerId: explain.answer.answerId, claim: "Le mot-clé est fort", correction: "Il est partagé", reason: "Relecture du panneau" } })) as { correction: { correctionId: string; reason: string }; answer: AssistantAnswerRow; corrections: unknown[] };
      expect(corrected.answer.helpful).toBe("corrected");
      expect(corrected.correction.reason).toBe("Relecture du panneau"); // the mandatory reason is retained
      expect(corrected.corrections).toHaveLength(1);
      const after = await ask({ questionKind: "explain-gap" }) as { corrections: unknown[] };
      expect(after.corrections).toHaveLength(1); // the correction travels with the panel's next answers

      const queue = await routes.get("/competitor-research/assistant/queue")!.handler(ctx({ body: { panelId } })) as { answers: AssistantAnswerRow[]; corrections: unknown[]; metricVersion: string };
      expect(queue.metricVersion).toBe("assistant-answer-v1");
      expect(queue.answers.length).toBeGreaterThan(0);
      expect(queue.corrections).toHaveLength(1);

      const blogilvista = { tenant: { id: "blogilvista", domains: ["blogilvista.fr"], gscProperties: [] } };
      await expect(routes.get("/competitor-research/assistant/ask")!.handler(ctx({ tenancy: blogilvista, body: { panelId, questionKind: "explain-gap" } }))).rejects.toThrow(/introuvable/); // tenant isolation
      await expect(routes.get("/competitor-research/assistant/correct")!.handler(ctx({ tenancy: blogilvista, body: { answerId: explain.answer.answerId, claim: "x", correction: "y", reason: "z" } }))).rejects.toThrow(/introuvable/);
    } finally {
      delete process.env.COMPETITOR_ASSISTANT_V1;
    }
  });
});

