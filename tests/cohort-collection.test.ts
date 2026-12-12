import { describe, expect, it } from "vitest";
import {
  CALLS_PER_RUN_MAX,
  COHORT_ENGINES,
  ENGINE_CONNECTORS,
  ENGINE_CONNECTORS_VERSION,
  authorizeCohortRun,
  isCohortEngine,
  ledgerDay,
  nextDueAtMs,
  nextRetry,
  planCohortRun,
  qualifyEngine,
  scheduleDue,
  type CohortForCollection,
  type EngineQualification,
} from "../src/console/cohort-collection.js";

const budgets = { maxCallsPerRun: 3, maxCallsPerDay: 10, estimateUsdMicros: 500_000, maxDailyUsdMicros: 5_000_000 };
const retries = { maxAttempts: 2, backoffMs: 5000 };
const qualification: EngineQualification = qualifyEngine("mistral", budgets, retries, "2026-12-12T12:00:00Z");

const cohort = (count = 4): CohortForCollection => ({
  id: "c1",
  name: "CRM PME",
  offer: "un CRM pour PME",
  locale: "fr-FR",
  intent: "comparison",
  objective: "visibility",
  prompts: Array.from({ length: count }, (_, i) => ({
    id: `p${i}`,
    text: `Prompt ${i} ?`,
    norm: `prompt ${i} ?`,
    origin: i % 2 ? "manual" : "template",
    hypothesis: i % 2 === 0,
    addedAt: `2026-12-12T10:0${i}:00.000Z`,
  })),
});

describe("engine connector qualification (G03.02)", () => {
  it("declares the versioned registry with official API endpoints only", () => {
    expect(COHORT_ENGINES).toEqual(["claude", "mistral", "grok"]);
    expect(isCohortEngine("mistral")).toBe(true);
    expect(isCohortEngine("openai")).toBe(false); // openai/gemini stay outside the qualified native connectors
    for (const engine of COHORT_ENGINES) {
      expect(ENGINE_CONNECTORS[engine].endpoint.startsWith("https://api.")).toBe(true);
    }
    expect(ENGINE_CONNECTORS_VERSION).toBe("engine-connectors-v1");
  });

  it("qualifies an engine with explicit budgets, retries and terms basis", () => {
    expect(qualification).toMatchObject({
      engine: "mistral",
      budgets,
      retries,
      terms: { basis: "official-api", endpoint: "https://api.mistral.ai/v1/conversations", consumerUiScraping: false },
      connectorsVersion: ENGINE_CONNECTORS_VERSION,
    });
  });

  it("refuses out-of-bounds budgets, retries and engines, fail-closed", () => {
    expect(() => qualifyEngine("mistral", { ...budgets, maxCallsPerRun: CALLS_PER_RUN_MAX + 1 }, retries, "2026-12-12T12:00:00Z")).toThrow(/Appels par exécution/);
    expect(() => qualifyEngine("mistral", { ...budgets, maxCallsPerDay: 0 }, retries, "2026-12-12T12:00:00Z")).toThrow(/Appels par jour/);
    expect(() => qualifyEngine("mistral", { ...budgets, estimateUsdMicros: 6_000_000 }, retries, "2026-12-12T12:00:00Z")).toThrow(/budget quotidien/);
    expect(() => qualifyEngine("mistral", budgets, { maxAttempts: 4, backoffMs: 5000 }, "2026-12-12T12:00:00Z")).toThrow(/Tentatives/);
    expect(() => qualifyEngine("mistral", budgets, { maxAttempts: 2, backoffMs: 100 }, "2026-12-12T12:00:00Z")).toThrow(/Délai entre tentatives/);
    expect(() => qualifyEngine("chatgpt" as never, budgets, retries, "2026-12-12T12:00:00Z")).toThrow(/Moteur non supporté/);
    expect(() => qualifyEngine("mistral", budgets, retries, "hier")).toThrow(/Horodatage/);
  });
});

describe("cohort run planning (G03.02)", () => {
  it("plans a bounded deterministic window with stable cohort metadata", () => {
    const plan = planCohortRun(cohort(4), qualification, { cursor: 0 });
    expect(plan.cohort).toEqual({ cohortId: "c1", cohortName: "CRM PME", offer: "un CRM pour PME", locale: "fr-FR", intent: "comparison", objective: "visibility" });
    expect(plan.plannedCalls).toBe(3); // window = min(maxCallsPerRun, prompts)
    expect(plan.prompts.map((p) => p.promptId)).toEqual(["p0", "p1", "p2"]); // addedAt order
    expect(plan.prompts.map((p) => p.hypothesis)).toEqual([true, false, true]); // origins preserved
    expect(plan.nextCursor).toBe(3);
    expect(planCohortRun(cohort(4), qualification, { cursor: 0 })).toEqual(plan); // deterministic
  });

  it("rotates the window with the cursor and never repeats a prompt inside one run", () => {
    const second = planCohortRun(cohort(4), qualification, { cursor: 3 });
    expect(second.prompts.map((p) => p.promptId)).toEqual(["p3", "p0", "p1"]); // wraps around
    expect(new Set(second.prompts.map((p) => p.promptId)).size).toBe(3);
    expect(second.nextCursor).toBe(2);
    const full = planCohortRun(cohort(2), qualification, { cursor: 99 }); // cursor wraps into range
    expect(full.prompts.map((p) => p.promptId)).toEqual(["p1", "p0"]); // 99 % 2 = 1
    expect(full.plannedCalls).toBe(2);
  });

  it("refuses to plan an empty cohort, and truncates nothing silently", () => {
    expect(() => planCohortRun(cohort(0), qualification)).toThrow(/Aucun prompt/);
  });
});

describe("run authorization and retries (G03.02)", () => {
  it("denies by default in a fixed order, with explicit reasons", () => {
    expect(authorizeCohortRun({ qualification: null, credentialConfigured: true, dailyCalls: 0, dailyUsdMicros: 0, plannedCalls: 3 }).reason).toBe("engine-not-qualified");
    expect(authorizeCohortRun({ qualification, credentialConfigured: false, dailyCalls: 0, dailyUsdMicros: 0, plannedCalls: 3 }).reason).toBe("engine-not-authorized");
    expect(authorizeCohortRun({ qualification, credentialConfigured: true, dailyCalls: 8, dailyUsdMicros: 0, plannedCalls: 3 }).reason).toBe("daily-call-budget");
    expect(authorizeCohortRun({ qualification, credentialConfigured: true, dailyCalls: 0, dailyUsdMicros: 4_000_000, plannedCalls: 3 }).reason).toBe("daily-cost-budget"); // 4.0M + 3×0.5M > 5.0M
    const ok = authorizeCohortRun({ qualification, credentialConfigured: true, dailyCalls: 0, dailyUsdMicros: 4_000_000, plannedCalls: 2 });
    expect(ok).toEqual({ allowed: true, reason: null }); // 4.0M + 2×0.5M ≤ 5.0M
  });

  it("retries only failed prompts, bounded by the policy, backoff growing per attempt", () => {
    expect(nextRetry({ failedCount: 0, attempts: 1, policy: retries })).toEqual({ retry: false, backoffMs: 0 });
    expect(nextRetry({ failedCount: 2, attempts: 2, policy: retries })).toEqual({ retry: false, backoffMs: 0 }); // attempts reached
    expect(nextRetry({ failedCount: 2, attempts: 1, policy: retries })).toEqual({ retry: true, backoffMs: 5000 });
    const triple = { maxAttempts: 3, backoffMs: 2000 };
    expect(nextRetry({ failedCount: 1, attempts: 2, policy: triple }).backoffMs).toBe(4000);
  });

  it("computes schedule due times and ledger days explicitly", () => {
    const base = Date.parse("2026-12-12T12:00:00Z");
    expect(nextDueAtMs({ enabled: false, intervalHours: 24, lastRunAt: null }, base)).toBeNull();
    expect(nextDueAtMs({ enabled: true, intervalHours: 24, lastRunAt: null }, base)).toBe(base); // never run: due now
    expect(nextDueAtMs({ enabled: true, intervalHours: 24, lastRunAt: "2026-12-11T12:00:00Z" }, base)).toBe(base); // 24h elapsed
    expect(nextDueAtMs({ enabled: true, intervalHours: 48, lastRunAt: "2026-12-11T12:00:00Z" }, base)).toBe(base + 24 * 3_600_000);
    expect(scheduleDue({ enabled: true, intervalHours: 48, lastRunAt: "2026-12-11T12:00:00Z" }, base)).toBe(false);
    expect(scheduleDue({ enabled: true, intervalHours: 24, lastRunAt: "2026-12-11T12:00:00Z" }, base)).toBe(true);
    expect(scheduleDue({ enabled: false, intervalHours: 1, lastRunAt: null }, base)).toBe(false);
    expect(ledgerDay(Date.parse("2026-12-12T23:59:59Z"))).toBe("2026-12-12");
    expect(ledgerDay(Date.parse("2026-12-13T00:00:01Z"))).toBe("2026-12-13");
  });
});
