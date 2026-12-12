import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { closeVisibilityStores } from "../src/console/ai-visibility-store.js";
import { addCohortPrompts, addCohortQuestions, createPromptCohort, getPromptCohort } from "../src/console/prompt-portfolio-store.js";
import { getQualification, listQualifications, listRuns, listSchedules, recordLedger, revokeQualification, saveSchedule, upsertQualification } from "../src/console/cohort-schedule-store.js";
import { qualifyEngine } from "../src/console/cohort-collection.js";
import { cohortScheduleRoutes, runCohortCollection, runDueCohortCollections, type CohortScheduleDeps } from "../src/console/cohort-schedule.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "cohort-schedule-"));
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

/** Fixed clocks keep the budget ledger on explicit days. */
const at = (iso: string) => () => new Date(iso);
const DAY_A = "2026-12-10T10:00:00.000Z";
const DAY_B = "2026-12-11T10:00:00.000Z";

const qualify = () =>
  qualifyEngine("mistral", { maxCallsPerRun: 3, maxCallsPerDay: 10, estimateUsdMicros: 500_000, maxDailyUsdMicros: 5_000_000 }, { maxAttempts: 2, backoffMs: 1000 }, "2026-12-12T12:00:00Z");

const qualificationWith = (budgets: { maxCallsPerRun: number; maxCallsPerDay: number }, retries: { maxAttempts: number; backoffMs: number }) =>
  qualifyEngine("mistral", { ...budgets, estimateUsdMicros: 500_000, maxDailyUsdMicros: 5_000_000 }, retries, "2026-12-12T12:00:00Z");

/** Four prompts added in one batch: the plan order is the norm order. */
const makeCohort = (tenantId = "acme") => {
  const cohort = createPromptCohort(tenantId, { name: "CRM PME", offer: "un CRM pour PME", locale: "fr-FR", intent: "comparison", objective: "visibility" });
  addCohortQuestions(tenantId, cohort.id, ["Quel CRM choisir ?"]);
  addCohortPrompts(tenantId, cohort.id, [
    { text: "Comparatif CRM ?", origin: "manual" },
    { text: "CRM pas cher ?", origin: "manual" },
    { text: "Meilleur CRM PME ?", origin: "manual" },
    { text: "Quel CRM choisir ?", origin: "template", originVersion: "prompt-templates-v1" },
  ]);
  return getPromptCohort(tenantId, cohort.id);
};

/** Fake collector with the collectProvider contract; tests never reach the network. */
function fakeCollect(plan: (prompts: string[], attempt: number) => { successes: string[]; failures: Array<{ prompt: string; reason: string }> }): { collect: CohortScheduleDeps["collect"]; attempt: () => number } {
  let attempt = 0;
  const collect = (async (_engine: unknown, input: unknown) => {
    attempt += 1;
    const body = input as { prompts: string[]; brands: unknown };
    const { successes, failures } = plan(body.prompts, attempt);
    return {
      successes: successes.map((text) => ({ prompt: text, answer: `Réponse pour ${text}`, citations: [], citationSpans: [], source: "Mistral API (test)", observedAt: new Date().toISOString() })),
      failures,
      brands: body.brands,
    };
  }) as unknown as CohortScheduleDeps["collect"];
  return { collect, attempt: () => attempt };
}

const noSleep: CohortScheduleDeps["sleep"] = async () => {};
const allSucceed = fakeCollect((prompts) => ({ successes: prompts, failures: [] })).collect;

const ctx = (extra: Record<string, unknown> = {}) => ({
  url: "",
  body: {},
  tenancy: { tenant: { id: "acme", domains: ["acme.fr"] } },
  ...extra,
}) as unknown as HandlerContext;

const routeMap = (deps: CohortScheduleDeps = {}) => cohortScheduleRoutes(deps).reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

const QUALIFY_BODY = { engine: "mistral", budgets: { maxCallsPerRun: 3, maxCallsPerDay: 10, estimateUsdMicros: 500_000, maxDailyUsdMicros: 5_000_000 }, retries: { maxAttempts: 2, backoffMs: 1000 } };

describe("engine qualification store and routes (G03.02)", () => {
  it("stores one qualification per engine and tenant, and revokes it", () => {
    useStores();
    upsertQualification("acme", qualify());
    upsertQualification("acme", qualify()); // upsert: still one row
    expect(listQualifications("acme")).toHaveLength(1);
    expect(getQualification("acme", "mistral")?.terms).toMatchObject({ basis: "official-api", consumerUiScraping: false });
    expect(getQualification("acme", "grok")).toBeNull();
    expect(getQualification("blogilvista", "mistral")).toBeNull(); // tenant-scoped
    upsertQualification("blogilvista", qualify());
    expect(listQualifications("acme")).toHaveLength(1);
    expect(listQualifications("blogilvista")).toHaveLength(1);
    expect(revokeQualification("acme", "mistral")).toBe(true);
    expect(revokeQualification("acme", "mistral")).toBe(false);
    expect(listQualifications("acme")).toHaveLength(0);
  });

  it("guards the console routes with adminOnly and exposes the registry", async () => {
    useStores();
    const map = routeMap();
    for (const path of ["/engine-connectors/qualify", "/engine-connectors/revoke", "/engine-connectors/schedule", "/engine-connectors/schedule/pause", "/engine-connectors/schedule/delete", "/engine-connectors/run"]) {
      expect(map.get(path)?.adminOnly).toBe(true);
    }
    expect(map.get("/engine-connectors/registry")?.adminOnly).toBeFalsy();
    expect(map.get("/engine-connectors/schedules")?.adminOnly).toBeFalsy();
    expect(map.get("/engine-connectors/runs")?.adminOnly).toBeFalsy();
    await expect(map.get("/engine-connectors/registry")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/engine-connectors/qualify")!.handler(ctx({ body: { engine: "chatgpt" } }))).rejects.toThrow(/Moteur non supporté/);

    const qualified = await map.get("/engine-connectors/qualify")!.handler(ctx({ body: QUALIFY_BODY })) as { qualification: { engine: string } };
    expect(qualified.qualification.engine).toBe("mistral");
    const registry = await map.get("/engine-connectors/registry")!.handler(ctx()) as { engines: Array<{ engine: string; qualified: boolean; endpoint: string }>; note: string };
    expect(registry.engines.find((e) => e.engine === "mistral")?.qualified).toBe(true);
    expect(registry.engines.find((e) => e.engine === "grok")?.qualified).toBe(false);
    expect(registry.note).toContain("API officielle");
    const revoked = await map.get("/engine-connectors/revoke")!.handler(ctx({ body: { engine: "mistral" } })) as { revoked: boolean };
    expect(revoked.revoked).toBe(true);
  });

  it("schedules a cohort only when the cohort and a qualification exist", async () => {
    useStores();
    const map = routeMap();
    const cohort = makeCohort();
    await expect(map.get("/engine-connectors/schedule")!.handler(ctx({ body: { cohortId: cohort.id, engine: "mistral", intervalHours: 24, brands: ["Acme CRM"] } })))
      .rejects.toThrow(/Qualifiez d'abord/);
    await map.get("/engine-connectors/qualify")!.handler(ctx({ body: QUALIFY_BODY }));
    await expect(map.get("/engine-connectors/schedule")!.handler(ctx({ body: { cohortId: "missing", engine: "mistral", intervalHours: 24, brands: ["Acme CRM"] } })))
      .rejects.toThrow(/introuvable/);
    await expect(map.get("/engine-connectors/schedule")!.handler(ctx({ body: { cohortId: cohort.id, engine: "mistral", intervalHours: 24, brands: ["ab"] } })))
      .rejects.toThrow(/marque/);
    const saved = await map.get("/engine-connectors/schedule")!.handler(ctx({ body: { cohortId: cohort.id, engine: "mistral", intervalHours: 24, brands: ["Acme CRM"] } })) as { schedule: { enabled: boolean; intervalHours: number; brands: string[] } };
    expect(saved.schedule).toMatchObject({ enabled: true, intervalHours: 24, brands: ["Acme CRM"] });
    const listed = await map.get("/engine-connectors/schedules")!.handler(ctx()) as { schedules: Array<{ cohortId: string; dueAtMs: number | null }> };
    expect(listed.schedules).toHaveLength(1);
    expect(listed.schedules[0].dueAtMs).not.toBeNull(); // never ran: due now
    const paused = await map.get("/engine-connectors/schedule/pause")!.handler(ctx({ body: { cohortId: cohort.id, engine: "mistral", enabled: false } })) as { schedule: { enabled: boolean } };
    expect(paused.schedule.enabled).toBe(false);
    const pausedList = await map.get("/engine-connectors/schedules")!.handler(ctx()) as { schedules: Array<{ dueAtMs: number | null }> };
    expect(pausedList.schedules[0].dueAtMs).toBeNull(); // paused: never due
    const deleted = await map.get("/engine-connectors/schedule/delete")!.handler(ctx({ body: { cohortId: cohort.id, engine: "mistral" } })) as { deleted: boolean };
    expect(deleted.deleted).toBe(true);
  });
});

describe("cohort collection runner (G03.02)", () => {
  it("blocks runs fail-closed before any engine call: qualification, credential, brands, budgets", async () => {
    useStores();
    const cohort = makeCohort();
    const { collect, attempt } = fakeCollect(() => ({ successes: [], failures: [] }));

    const notQualified = await runCohortCollection("acme", { cohortId: cohort.id, engine: "mistral", brands: ["Acme CRM"] }, null, { collect, sleep: noSleep });
    expect(notQualified).toMatchObject({ state: "blocked", blockReason: "engine-not-qualified", attempts: 0 });

    upsertQualification("acme", qualify());
    const noKey = await runCohortCollection("acme", { cohortId: cohort.id, engine: "mistral", brands: ["Acme CRM"] }, null, { collect, sleep: noSleep });
    expect(noKey).toMatchObject({ state: "blocked", blockReason: "engine-not-authorized" });

    process.env.AI_VISIBILITY_MISTRAL_KEY_ACME = "test-key-acme";
    const noBrands = await runCohortCollection("acme", { cohortId: cohort.id, engine: "mistral" }, null, { collect, sleep: noSleep });
    expect(noBrands).toMatchObject({ state: "blocked", blockReason: "brands-required" });

    // budgets are per UTC day: two explicit days, one store, no resets
    recordLedger("acme", "mistral", "2026-12-10", 9, 0); // 9 + 3 > 10 calls
    const callBudget = await runCohortCollection("acme", { cohortId: cohort.id, engine: "mistral", brands: ["Acme CRM"] }, null, { collect, sleep: noSleep, now: at(DAY_A) });
    expect(callBudget).toMatchObject({ state: "blocked", blockReason: "daily-call-budget", attempts: 0 });

    recordLedger("acme", "mistral", "2026-12-11", 0, 4_000_000); // 4.0M + 3×0.5M > 5.0M
    const costBudget = await runCohortCollection("acme", { cohortId: cohort.id, engine: "mistral", brands: ["Acme CRM"] }, null, { collect, sleep: noSleep, now: at(DAY_B) });
    expect(costBudget).toMatchObject({ state: "blocked", blockReason: "daily-cost-budget", attempts: 0 });

    await expect(runCohortCollection("acme", { cohortId: "missing", engine: "mistral", brands: ["Acme CRM"] }, null, { collect, sleep: noSleep })).rejects.toThrow(/introuvable/);
    expect(attempt()).toBe(0); // no engine call ever happened
  });

  it("collects a bounded window, records stable cohort metadata, and publishes the dataset", async () => {
    useStores();
    process.env.AI_VISIBILITY_MISTRAL_KEY_ACME = "test-key-acme";
    const cohort = makeCohort();
    upsertQualification("acme", qualify());
    const { collect } = fakeCollect((prompts) => ({ successes: prompts, failures: [] }));

    const run = await runCohortCollection("acme", { cohortId: cohort.id, engine: "mistral", brands: ["Acme CRM"] }, null, { collect, sleep: noSleep, now: at(DAY_A) });
    expect(run).toMatchObject({ state: "completed", succeeded: 3, attempts: 1, plannedCalls: 3 });
    expect(run.cohort).toEqual({ cohortId: cohort.id, cohortName: "CRM PME", offer: "un CRM pour PME", locale: "fr-FR", intent: "comparison", objective: "visibility" });
    expect(run.prompts.map((p) => p.text).sort()).toEqual(["CRM pas cher ?", "Comparatif CRM ?", "Meilleur CRM PME ?"].sort()); // norm-order window
    expect(run.prompts.find((p) => p.text === "Comparatif CRM ?")).toMatchObject({ origin: "manual", hypothesis: false }); // labels preserved
    expect(run.datasetId).toBeTruthy();
    expect(listRuns("acme")).toHaveLength(1);
    expect(recordLedger("acme", "mistral", "2026-12-10", 0, 0)).toEqual({ calls: 3, usdMicros: 1_500_000 }); // attempts counted, idempotent read-back

    const { listDatasets } = await import("../src/console/ai-visibility-store.js");
    const datasets = listDatasets<{ id: string; createdAt: string; brands: Array<{ name: string }>; observations: Array<{ prompt: string; provenance: string }> }>("acme");
    const published = datasets.find((d) => d.id === run.datasetId);
    expect(published?.brands[0]).toMatchObject({ name: "Acme CRM" });
    expect(published?.observations).toHaveLength(3);
    expect(published?.observations.every((o) => o.provenance === "collected")).toBe(true);
  });

  it("retries failed prompts within the policy, counting every attempt against the budget", async () => {
    useStores();
    process.env.AI_VISIBILITY_MISTRAL_KEY_ACME = "test-key-acme";
    const cohort = makeCohort();
    upsertQualification("acme", qualificationWith({ maxCallsPerRun: 2, maxCallsPerDay: 10 }, { maxAttempts: 3, backoffMs: 1000 }));
    const { collect, attempt } = fakeCollect((prompts, attemptNo) => ({
      successes: attemptNo >= 2 ? prompts : [],
      failures: attemptNo === 1 ? prompts.map((prompt) => ({ prompt, reason: "HTTP 500" })) : [],
    }));
    const sleeps: number[] = [];
    const run = await runCohortCollection("acme", { cohortId: cohort.id, engine: "mistral", brands: ["Acme CRM"] }, null, { collect, sleep: async (ms) => { sleeps.push(ms); }, now: at(DAY_A) });
    expect(attempt()).toBe(2); // first attempt failed, second succeeded
    expect(run).toMatchObject({ state: "completed", succeeded: 2, attempts: 2 });
    expect(sleeps).toEqual([1000]); // backoff = backoffMs × attempt
    expect(recordLedger("acme", "mistral", "2026-12-10", 0, 0)).toEqual({ calls: 4, usdMicros: 2_000_000 }); // both attempts counted

    // a budget exhausted mid-run stops the retry loop and the run states why
    upsertQualification("acme", qualificationWith({ maxCallsPerRun: 2, maxCallsPerDay: 3 }, { maxAttempts: 3, backoffMs: 1000 }));
    const failing = fakeCollect((prompts) => ({ successes: [], failures: prompts.map((prompt) => ({ prompt, reason: "HTTP 429" })) }));
    const midRun = await runCohortCollection("acme", { cohortId: cohort.id, engine: "mistral", brands: ["Acme CRM"] }, null, { collect: failing.collect, sleep: noSleep, now: at(DAY_B) });
    expect(midRun).toMatchObject({ state: "failed", attempts: 1, succeeded: 0, blockReason: "daily-call-budget" });
    expect(midRun.failed).toHaveLength(2); // both prompts carry their failure reason
  });

  it("rotates the cohort window across scheduled runs and skips not-due schedules", async () => {
    useStores();
    process.env.AI_VISIBILITY_MISTRAL_KEY_ACME = "test-key-acme";
    const cohort = makeCohort();
    upsertQualification("acme", qualify());
    saveSchedule("acme", { cohortId: cohort.id, engine: "mistral", intervalHours: 24, brands: ["Acme CRM"] });

    const firstPass = await runDueCohortCollections("acme", { collect: allSucceed, sleep: noSleep });
    expect(firstPass).toHaveLength(1);
    expect(firstPass[0]).toMatchObject({ cohortId: cohort.id, engine: "mistral", state: "completed", succeeded: 3 });
    const afterFirst = listSchedules("acme")[0];
    expect(afterFirst.lastRunAt).toBeTruthy();
    expect(afterFirst.cursor).toBe(3); // window rotated

    const later = (hours: number) => () => new Date(Date.parse(afterFirst.lastRunAt!) + hours * 3_600_000);
    expect(await runDueCohortCollections("acme", { collect: allSucceed, sleep: noSleep, now: later(12) })).toHaveLength(0); // not due yet
    const thirdPass = await runDueCohortCollections("acme", { collect: allSucceed, sleep: noSleep, now: later(25) });
    expect(thirdPass).toHaveLength(1);
    const runs = listRuns("acme");
    expect(runs).toHaveLength(2);
    expect(runs[0].prompts.map((p) => p.text)).toEqual(["Quel CRM choisir ?", "Comparatif CRM ?", "CRM pas cher ?"]); // cursor 3 wrapped
    expect(runs[0].prompts.find((p) => p.text === "Quel CRM choisir ?")).toMatchObject({ origin: "template", hypothesis: true });
    expect(runs[0].state).toBe("completed");

    // a schedule on a deleted cohort never throws the scheduler pass
    saveSchedule("acme", { cohortId: "deleted-cohort", engine: "mistral", intervalHours: 1, brands: ["Acme CRM"] });
    const brokenPass = await runDueCohortCollections("acme", { collect: allSucceed, sleep: noSleep });
    expect(brokenPass).toHaveLength(1); // the deleted-cohort schedule only: the first is not due again
    expect(brokenPass[0].state).toMatch(/^error:/);
  });

  it("runs through the console route and records history, tenant-scoped", async () => {
    useStores();
    process.env.AI_VISIBILITY_MISTRAL_KEY_ACME = "test-key-acme";
    const cohort = makeCohort();
    upsertQualification("acme", qualify());
    const map = routeMap({ collect: allSucceed, sleep: noSleep });

    const run = await map.get("/engine-connectors/run")!.handler(ctx({ body: { cohortId: cohort.id, engine: "mistral", brands: ["Acme CRM"] } })) as { run: { state: string; succeeded: number; cohort: { cohortName: string } }; note: string };
    expect(run.run).toMatchObject({ state: "completed", succeeded: 3 });
    expect(run.run.cohort.cohortName).toBe("CRM PME");
    expect(run.note).toContain("API officielle");

    const history = await map.get("/engine-connectors/runs")!.handler(ctx({ body: { limit: 10 } })) as { runs: Array<{ cohortName: string; engine: string }> };
    expect(history.runs).toHaveLength(1);
    expect(history.runs[0]).toMatchObject({ engine: "mistral", cohort: { cohortName: "CRM PME" } });

    const other = ctx({ tenancy: { tenant: { id: "blogilvista", domains: ["blogilvista.fr"] } } });
    const otherHistory = await map.get("/engine-connectors/runs")!.handler(other) as { runs: unknown[] };
    expect(otherHistory.runs).toHaveLength(0); // tenant isolation
  });
});
