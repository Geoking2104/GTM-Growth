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
  addCompetitorToPanel,
  archiveCompetitorPanel,
  createCompetitorPanel,
  getCompetitorPanel,
  importRankObservations,
  listCompetitorPanels,
  listPanelCohorts,
  removeCompetitorFromPanel,
  validateCohort,
  cohortKey,
  type CompetitorPanelRow,
  type ObservationInput,
  type RankObservationRow,
} from "../src/console/competitor-research-store.js";
import {
  GAP_WEIGHTS,
  INTENT_WEIGHTS,
  classifyGap,
  cohortIncompatibilities,
  competitorResearchRoutes,
  computeKeywordGap,
  latestObservations,
  opportunity,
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

describe("competition MCP exposure (CR-01)", () => {
  it("exposes the panels and the gap as read-only tools backed by non-admin routes", () => {
    const panelList = competitionMcpDefinitions.find((d) => d.name === "competitor_panel_list");
    const keywordGap = competitionMcpDefinitions.find((d) => d.name === "competitor_keyword_gap");
    expect(panelList?.path).toBe("/competitor-research/panel/list");
    expect(keywordGap?.path).toBe("/competitor-research/keyword-gap");
    const paths = new Set(competitorResearchRoutes().map((route) => route.path));
    for (const tool of [panelList, keywordGap]) {
      expect(paths.has(tool!.path)).toBe(true);
      expect(competitorResearchRoutes().find((r) => r.path === tool!.path)?.adminOnly).toBeFalsy();
    }
  });
});
