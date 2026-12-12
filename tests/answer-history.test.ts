import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { closeVisibilityStores, insertDataset } from "../src/console/ai-visibility-store.js";
import { normalizeImport } from "../src/console/ai-visibility.js";
import { addCohortPrompts, addCohortQuestions, createPromptCohort } from "../src/console/prompt-portfolio-store.js";
import { upsertQualification } from "../src/console/cohort-schedule-store.js";
import { qualifyEngine } from "../src/console/cohort-collection.js";
import { runCohortCollection, type CohortScheduleDeps } from "../src/console/cohort-schedule.js";
import { HISTORY_KEPT, countHistoryEntries, listHistoryEntries, upsertHistoryEntry, type StoredHistoryEntry } from "../src/console/answer-history-store.js";
import { answerHistoryRoutes, recordAnswerHistory } from "../src/console/answer-history.js";
import type { HistoryEntry } from "../src/console/answer-metrics.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "answer-history-"));
/** Fresh stores per test: the ops store and the dataset store are separate files. */
const useStores = () => {
  const root = dir();
  process.env.OPS_STORE_PATH = root;
  process.env.AI_VISIBILITY_PATH = path.join(root, "ai-visibility");
};
afterEach(() => {
  closeOpsStores();
  closeVisibilityStores();
  delete process.env.OPS_STORE_PATH;
  delete process.env.AI_VISIBILITY_PATH;
  delete process.env.AI_VISIBILITY_MISTRAL_KEY_ACME;
  vi.unstubAllEnvs();
});

const ctx = (extra: Record<string, unknown> = {}) => ({
  url: "",
  body: {},
  tenancy: { tenant: { id: "acme", domains: ["acme.fr"] } },
  ...extra,
}) as unknown as HandlerContext;

const routeMap = () => answerHistoryRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

/** An imported dataset whose responses carry a measurement context. */
const makeDataset = (tenant: string, answers: string[], measurement: { engine: string; mode: "api" | "consumer" } | null) => {
  const dataset = normalizeImport({
    brands: [{ name: "Acme CRM", aliases: [] }],
    responses: answers.map((answer, i) => ({
      prompt: `Question ${i + 1} ?`,
      answer,
      source: "Import de test",
      observedAt: "2026-12-12T09:00:00Z",
      ...(measurement ? { measurement } : {}),
    })),
  }, "imported");
  insertDataset(tenant, dataset);
  return dataset;
};

describe("answer history store (G03.03)", () => {
  it("upserts entries idempotently and filters exactly by brand, engine, mode and dataset", () => {
    useStores();
    const dataset = makeDataset("acme", ["Acme CRM est excellent.", "Acme CRM est fiable aussi."], { engine: "mistral", mode: "api" });
    const recorded = recordAnswerHistory("acme", dataset.id);
    expect(recorded.recorded).toBe(1);
    expect(recorded.entries[0]).toMatchObject({
      brand: "Acme CRM",
      origin: { engine: "mistral", mode: "api" },
      datasetId: dataset.id,
      confidence: { level: "low", responses: 2 },
    });
    expect(recorded.entries[0].metrics.mentionRate).toEqual({ value: 1, numerator: 2, denominator: 2 });

    recordAnswerHistory("acme", dataset.id); // idempotent: same id, update, never a duplicate
    expect(countHistoryEntries("acme")).toBe(1);

    expect(listHistoryEntries("acme", { brand: "Acme CRM" })).toHaveLength(1);
    expect(listHistoryEntries("acme", { brand: "Autre CRM" })).toHaveLength(0);
    expect(listHistoryEntries("acme", { engine: "mistral" })).toHaveLength(1);
    expect(listHistoryEntries("acme", { engine: "grok" })).toHaveLength(0);
    expect(listHistoryEntries("acme", { mode: "api" })).toHaveLength(1);
    expect(listHistoryEntries("acme", { mode: "consumer" })).toHaveLength(0);
    expect(listHistoryEntries("acme", { datasetId: dataset.id })).toHaveLength(1);
    expect(listHistoryEntries("blogilvista", {})).toHaveLength(0); // tenant isolation

    expect(() => recordAnswerHistory("acme", "missing-dataset")).toThrow(/introuvable/);
  });

  it("bounds retention per tenant, keeping the most recent entries", () => {
    useStores();
    const base = { brand: "Acme CRM", cohort: null, sample: { responses: 1 }, metrics: null, confidence: { level: "low" as const, responses: 1, minimumMedium: 10, minimumHigh: 30 }, metricsVersion: "answer-metrics-v1", judgeVersion: "answer-judge-v1" };
    for (let i = 0; i < HISTORY_KEPT + 5; i++) {
      const createdAt = new Date(Date.parse("2026-12-01T10:00:00Z") + i * 60_000).toISOString();
      const entry: StoredHistoryEntry = { ...base, id: `d-${i}::mistral::api::Acme CRM`, datasetId: `d-${i}`, day: createdAt.slice(0, 10), origin: { engine: "mistral", mode: "api" }, createdAt };
      upsertHistoryEntry("acme", entry);
    }
    expect(countHistoryEntries("acme")).toBe(HISTORY_KEPT);
    expect(listHistoryEntries("acme", { datasetId: "d-0" })).toHaveLength(0); // the oldest five are gone
    expect(listHistoryEntries("acme", { datasetId: `d-${HISTORY_KEPT + 4}` })).toHaveLength(1); // the newest kept
  });
});

describe("answer history routes (G03.03)", () => {
  it("guards writes with adminOnly and the tenant scope", async () => {
    useStores();
    const map = routeMap();
    expect(map.get("/answer-history/record")?.adminOnly).toBe(true);
    for (const route of ["/answer-history/list", "/answer-history/get", "/answer-history/trend"]) {
      expect(map.get(route)?.adminOnly).toBeFalsy();
    }
    await expect(map.get("/answer-history/record")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/answer-history/record")!.handler(ctx({ body: {} }))).rejects.toThrow(/id de jeu de données/);
    await expect(map.get("/answer-history/record")!.handler(ctx({ body: { datasetId: "missing" } }))).rejects.toThrow(/introuvable/);
  });

  it("records, lists, gets and trends one brand's history without pooling origins", async () => {
    useStores();
    const map = routeMap();
    const first = makeDataset("acme", ["Acme CRM est excellent.", "Acme CRM est fiable aussi."], { engine: "mistral", mode: "api" });
    const second = makeDataset("acme", ["Acme CRM est fiable.", "Essayez un autre outil."], { engine: "mistral", mode: "api" });
    const otherOrigin = makeDataset("acme", ["Acme CRM est excellent."], { engine: "grok", mode: "api" });

    const recorded = await map.get("/answer-history/record")!.handler(ctx({ body: { datasetId: first.id } })) as { recorded: number; note: string; entries: HistoryEntry[] };
    expect(recorded.recorded).toBe(1);
    expect(recorded.note).toContain("answer-metrics-v1");
    await map.get("/answer-history/record")!.handler(ctx({ body: { datasetId: otherOrigin.id } }));
    await map.get("/answer-history/record")!.handler(ctx({ body: { datasetId: second.id } })); // recorded last: the trend defaults to its origin

    const listed = await map.get("/answer-history/list")!.handler(ctx({ body: { brand: "Acme CRM" } })) as { entries: HistoryEntry[] };
    expect(listed.entries).toHaveLength(3); // two mistral datasets + one grok, never merged
    const byOrigin = new Set(listed.entries.map((entry) => `${entry.origin.engine}/${entry.origin.mode}`));
    expect(byOrigin).toEqual(new Set(["mistral/api", "grok/api"]));

    const got = await map.get("/answer-history/get")!.handler(ctx({ body: { datasetId: first.id } })) as { entries: HistoryEntry[] };
    expect(got.entries).toHaveLength(1);
    expect(got.entries[0].metrics.mentionRate).toEqual({ value: 1, numerator: 2, denominator: 2 });
    await expect(map.get("/answer-history/get")!.handler(ctx({ body: { datasetId: "missing" } }))).rejects.toThrow(/Aucun historique/);

    const trend = await map.get("/answer-history/trend")!.handler(ctx({ body: { brand: "Acme CRM" } })) as { comparable: boolean; origin: { engine: string | null }; points: unknown[]; deltas: Array<{ metric: string; change: number | null }> };
    expect(trend.comparable).toBe(true);
    expect(trend.origin).toEqual({ engine: "mistral", mode: "api" }); // most recent entry's origin, never pooled
    expect(trend.points).toHaveLength(2);
    expect(trend.deltas).toHaveLength(4); // one pair × four rate metrics
    expect(Math.abs(trend.deltas.find((delta) => delta.metric === "mentionRate")?.change ?? 0)).toBeCloseTo(0.5, 10); // 1 → 0.5, order-independent

    const refused = await map.get("/answer-history/trend")!.handler(ctx({ body: { brand: "Acme CRM", engine: "grok" } })) as { comparable: boolean; reason: string | null };
    expect(refused.comparable).toBe(false); // one grok point only: explicit refusal, never an implied trend
    expect(refused.reason).toMatch(/Moins de deux/);
    await expect(map.get("/answer-history/trend")!.handler(ctx({ body: {} }))).rejects.toThrow(/Marque requise/);

    const other = ctx({ tenancy: { tenant: { id: "blogilvista", domains: ["blogilvista.fr"] } } });
    const isolated = await map.get("/answer-history/list")!.handler(other) as { entries: unknown[] };
    expect(isolated.entries).toHaveLength(0);
  });
});

describe("cohort run hook (G03.03)", () => {
  it("records versioned history when a scheduled collection publishes its dataset", async () => {
    useStores();
    process.env.AI_VISIBILITY_MISTRAL_KEY_ACME = "test-key-acme";
    const cohort = createPromptCohort("acme", { name: "CRM PME", offer: "un CRM pour PME", locale: "fr-FR", intent: "comparison", objective: "visibility" });
    addCohortQuestions("acme", cohort.id, ["Quel CRM choisir ?"]);
    addCohortPrompts("acme", cohort.id, [
      { text: "Comparatif CRM ?", origin: "manual" },
      { text: "CRM pas cher ?", origin: "manual" },
      { text: "Meilleur CRM PME ?", origin: "manual" },
    ]);
    upsertQualification("acme", qualifyEngine("mistral", { maxCallsPerRun: 3, maxCallsPerDay: 10, estimateUsdMicros: 500_000, maxDailyUsdMicros: 5_000_000 }, { maxAttempts: 2, backoffMs: 1000 }, "2026-12-12T12:00:00Z"));

    const collect = (async (_engine: unknown, input: unknown) => {
      const body = input as { prompts: string[]; brands: unknown };
      return {
        successes: body.prompts.map((text) => ({
          prompt: text,
          answer: `Acme CRM est excellent pour : ${text}`,
          citations: ["https://example.com/source"],
          citationSpans: [{ start: 0, end: 8, url: "https://example.com/source" }],
          source: "Mistral API (test)",
          observedAt: new Date().toISOString(),
          measurement: { engine: "mistral", mode: "api" as const, model: "test-model" },
        })),
        failures: [],
        brands: body.brands,
      };
    }) as unknown as CohortScheduleDeps["collect"];

    const run = await runCohortCollection("acme", { cohortId: cohort.id, engine: "mistral", brands: ["Acme CRM"] }, null, { collect, sleep: async () => {} });
    expect(run.state).toBe("completed");
    expect(run.datasetId).toBeTruthy();

    const entries = listHistoryEntries("acme", { brand: "Acme CRM" });
    expect(entries).toHaveLength(1); // recorded by the publication pipeline, idempotent per dataset
    const entry = entries[0];
    expect(entry.datasetId).toBe(run.datasetId);
    expect(entry.origin).toEqual({ engine: "mistral", mode: "api" });
    expect(entry.cohort).toMatchObject({ cohortId: run.cohort.cohortId, cohortName: "CRM PME", offer: "un CRM pour PME", locale: "fr-FR", intent: "comparison", objective: "visibility" });
    expect(entry.metrics.mentionRate).toEqual({ value: 1, numerator: 3, denominator: 3 });
    expect(entry.metrics.citationRate).toEqual({ value: 1, numerator: 3, denominator: 3 }); // every first occurrence is span-covered
    expect(entry.metrics.recommendationProminence).toEqual({ value: 1, numerator: 3, denominator: 3 }); // the brand opens every answer
    expect(entry.metrics.sentiment).toEqual({ positive: 2, negative: 0, mixed: 0, unknown: 1, net: 2 / 3 }); // "CRM pas cher ?" carries "pas": ambiguous sentence, skipped by the judge
    expect(entry.confidence).toMatchObject({ level: "low", responses: 3 }); // three answers stay a low-confidence sample
    expect(entry.metricsVersion).toBe("answer-metrics-v1");
    expect(entry.judgeVersion).toBe("answer-judge-v1");

    // re-recording through the route updates the same entry, never duplicates
    await routeMap().get("/answer-history/record")!.handler(ctx({ body: { datasetId: run.datasetId! } }));
    expect(listHistoryEntries("acme", { brand: "Acme CRM" })).toHaveLength(1);
  });
});
