import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  OUTCOME_MODEL_VERSION, comparableObservations, compareOutcome,
  type OutcomeObservation,
} from "../src/actions/outcome.js";
import { campaignActionId } from "../src/actions/model.js";
import { unifiedActionRoutes } from "../src/console/actions-unified.js";
import { closeDecisionStores, readDecision } from "../src/console/decision-store.js";
import * as plans from "../src/scenarios/service.js";
import { closeScenarioStores } from "../src/scenarios/store.js";
import { ActionLedger } from "../src/actions/ledger.js";
import type { HandlerContext } from "../src/console/util.js";

const observation = (over: Partial<OutcomeObservation> = {}): OutcomeObservation => ({
  at: "2026-12-10T08:00:00.000Z", by: "owner",
  metric: "pages indexées", scope: "exemple.fr", value: 10, unit: "pages", note: null,
  ...over,
});

describe("U03.05 — outcome model", () => {
  it("compares only comparable observations, in the recorded direction", () => {
    const before = observation();
    expect(comparableObservations(before, observation({ value: 14 }))).toBe(true);
    expect(compareOutcome("higher", before, observation({ value: 14 }))).toBe("improved");
    expect(compareOutcome("lower", before, observation({ value: 14 }))).toBe("regressed");
    expect(compareOutcome("higher", before, observation({ value: 7 }))).toBe("regressed");
    expect(compareOutcome("lower", before, observation({ value: 7 }))).toBe("improved");
    expect(compareOutcome("higher", before, observation({ value: 10 }))).toBe("unchanged");
    // A different metric, scope or unit is honestly inconclusive, never forced.
    expect(compareOutcome("higher", before, observation({ metric: "sessions" }))).toBe("inconclusive");
    expect(comparableObservations(before, observation({ scope: "exemple.fr/blog" }))).toBe(false);
    expect(comparableObservations(before, observation({ unit: "URL" }))).toBe(false);
    expect(comparableObservations(before, observation({ scope: null, unit: null }))).toBe(false);
    expect(compareOutcome("higher", before, observation({ unit: "URL" }))).toBe("inconclusive");
  });
});

describe("U03.05 — outcome route", () => {
  let directory: string;
  let ledger: ActionLedger;
  const CHANGE = "User-agent: *\nDisallow: /admin";
  const context = (body: Record<string, unknown> = {}, role = "tenant-admin"): HandlerContext => ({
    url: "", body,
    user: { sub: "owner" },
    tenancy: { tenant: { id: "acme", name: "Acme", status: "active", domains: ["example.com"] } as never, role, platformAdmin: false, memberships: [{ id: "acme", role }] },
  }) as never;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "actions-outcomes-"));
    vi.stubEnv("SCENARIOS_PATH", join(directory, "scenarios.sqlite3"));
    vi.stubEnv("DECISION_PATH", join(directory, "decisions.sqlite3"));
    ledger = new ActionLedger(join(directory, "actions.sqlite3"));
  });
  afterEach(() => {
    ledger.close(); closeScenarioStores(); closeDecisionStores();
    rmSync(directory, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });

  const planFixture = () => plans.createPlan("acme", "owner", {
    name: "Plan hiver", startDate: "2026-12-01", endDate: "2027-01-31",
    nodes: [
      { id: "n1", type: "action", title: "Corriger robots.txt", channel: "seo", startDate: "2026-12-02", endDate: "2026-12-05", owner: "Équipe SEO", effortHours: 4, status: "todo" },
    ],
    edges: [], evidence: [],
  } as never);

  const outcomeRoute = () => {
    const routes = unifiedActionRoutes({ ledger });
    const route = routes.find((entry) => entry.path === "/actions/unified/outcome")!;
    expect(route.adminOnly).toBe(true);
    return route;
  };
  const registryRoute = () => unifiedActionRoutes({ ledger })[0];
  const lifecycleStep = (body: Record<string, unknown>) =>
    unifiedActionRoutes({ ledger }).find((entry) => entry.path === "/actions/unified/lifecycle")!.handler(context(body));

  /** Incremental lifecycle walk: each level runs only its own next step, so a
   * test can interleave outcome observations between the honest steps. */
  const walker = (id: string) => {
    let level = 0;
    const steps: Array<Record<string, unknown>> = [
      { step: "review", id, change: CHANGE, target: "robots.txt", precondition: "disallow vide" },
      { step: "approve", id },
      { step: "start", id, change: CHANGE, precondition: "disallow vide" },
      { step: "complete", id, outcome: "succeeded" },
    ];
    return async (target: "reviewed" | "approved" | "executing" | "completed") => {
      const want = { reviewed: 1, approved: 2, executing: 3, completed: 4 }[target];
      for (; level < want; level++) await lifecycleStep(steps[level]);
    };
  };

  it("closes the loop: before snapshot, completed receipt, after observation, honest result", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const route = outcomeRoute();
    const observe = async (body: Record<string, unknown>) => (await route.handler(context(body))) as Record<string, any>;
    const walk = walker(n1);

    // A before without any cycle is refused: the loop closes a supervised change.
    await expect(observe({ step: "before", id: n1, metric: "pages indexées", direction: "higher", value: 10 }))
      .rejects.toThrow(/Aucun cycle supervisé/);
    await walk("approved");
    const before = await observe({ step: "before", id: n1, metric: "pages indexées", scope: "exemple.fr", direction: "higher", value: 10, unit: "pages", note: "relevé crawl du 10" });
    expect(before.outcomeModelVersion).toBe(OUTCOME_MODEL_VERSION);
    expect(before.record).toMatchObject({ id: n1, cycle: 1, status: "before", direction: "higher", result: null, uncertainty: null, nextAction: null });
    expect(before.record.before).toMatchObject({ metric: "pages indexées", scope: "exemple.fr", value: 10, unit: "pages", by: "owner" });
    expect(before.record.receiptId).toBeNull();

    // The after waits for the completed receipt: nothing is observed early.
    await expect(observe({ step: "after", id: n1, metric: "pages indexées", value: 14 }))
      .rejects.toThrow(/une fois l'exécution conclue/);
    await walk("completed");
    const after = await observe({ step: "after", id: n1, metric: "pages indexées", scope: "exemple.fr", value: 14, unit: "pages", nextAction: "surveiller l'indexation 14 jours" });
    expect(after.record).toMatchObject({ id: n1, cycle: 1, status: "closed", result: "improved", uncertainty: null });
    expect(after.record.after).toMatchObject({ value: 14, by: "owner" });
    expect(after.record.receiptId).toMatch(/^receipt-/);
    expect(after.record.nextAction).toBe("surveiller l'indexation 14 jours");
    // Completion and success stay distinct: the note reports the observed
    // effect, never a "success".
    expect(after.note).toContain("improved");
    expect(after.note).not.toContain("succès");

    // The registry carries the observed outcome of every mapped action.
    const registry = (await registryRoute().handler(context())) as Record<string, any>;
    expect(registry.outcomes).toMatchObject({ modelVersion: OUTCOME_MODEL_VERSION });
    expect(registry.outcomes.active[n1]).toMatchObject({ cycle: 1, status: "closed", result: "improved" });
    expect(Object.keys(registry.outcomes.active)).toEqual([n1]);

    // Every step is journaled in the decision audit log.
    const state = readDecision("acme");
    expect(state.actionOutcomes).toHaveLength(1);
    expect(state.auditLog.filter((entry) => entry.action === "action.outcome" && entry.target === n1).length).toBe(2);
  });

  it("keeps the before on the safe side of the execution, once per open loop", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const route = outcomeRoute();
    const observe = async (body: Record<string, unknown>) => (await route.handler(context(body))) as Record<string, any>;
    const walk = walker(n1);
    await walk("approved");
    // A value that is not a finite observed number is refused, never coerced;
    // the metric and the improvement direction are explicit inputs.
    await expect(observe({ step: "before", id: n1, metric: "pages indexées", direction: "higher", value: "beaucoup" })).rejects.toThrow(/Valeur observée/);
    await expect(observe({ step: "before", id: n1, direction: "higher", value: 10 })).rejects.toThrow(/Métrique requise/);
    await expect(observe({ step: "before", id: n1, metric: "pages indexées", value: 10 })).rejects.toThrow(/Direction requise/);
    const recorded = await observe({ step: "before", id: n1, metric: "TTFB médian", direction: "lower", value: 4.2, unit: "secondes", scope: "exemple.fr" });
    expect(recorded.record.before).toMatchObject({ value: 4.2, unit: "secondes", scope: "exemple.fr" });
    expect(recorded.record.direction).toBe("lower");
    // Once the execution started, a "before" is too late: the honest window closed.
    await walk("executing");
    await expect(observe({ step: "before", id: n1, metric: "TTFB médian", direction: "lower", value: 4.0, unit: "secondes" }))
      .rejects.toThrow(/Trop tard pour l'avant/);
    // A lower-is-better metric that indeed decreased is an improvement, honestly.
    await walk("completed");
    const after = await observe({ step: "after", id: n1, metric: "TTFB médian", scope: "exemple.fr", value: 3.1, unit: "secondes" });
    expect(after.record.result).toBe("improved");
  });

  it("preserves uncertainty when the observations are not comparable", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const route = outcomeRoute();
    const observe = async (body: Record<string, unknown>) => (await route.handler(context(body))) as Record<string, any>;
    const walk = walker(n1);
    await walk("approved");
    await observe({ step: "before", id: n1, metric: "pages indexées", scope: "exemple.fr", direction: "higher", value: 10, unit: "pages" });
    await walk("completed");
    // A different metric cannot be compared: without an explanation the
    // observation is refused — the uncertainty is kept, never dropped.
    await expect(observe({ step: "after", id: n1, metric: "sessions", scope: "exemple.fr", value: 1200, unit: "sessions" }))
      .rejects.toThrow(/Comparaison non concluante.*motif de l'incertitude/);
    const inconclusive = await observe({ step: "after", id: n1, metric: "sessions", scope: "exemple.fr", value: 1200, unit: "sessions", uncertainty: "l'après mesure les sessions, pas les pages : périmètres non comparables" });
    expect(inconclusive.record).toMatchObject({ status: "closed", result: "inconclusive" });
    expect(inconclusive.record.uncertainty).toBe("l'après mesure les sessions, pas les pages : périmètres non comparables");
    expect(inconclusive.note).toContain("inconclusive");
    // The closed loop never accepts a second after.
    await expect(observe({ step: "after", id: n1, metric: "pages indexées", value: 15 })).rejects.toThrow(/déjà son observation après/);
  });

  it("refuses an after without its before, and on a cycle that never executed", async () => {
    const first = planFixture();
    const n1 = campaignActionId(first.id, { id: "n1" })!;
    const route = outcomeRoute();
    const observe = async (body: Record<string, unknown>) => (await route.handler(context(body))) as Record<string, any>;
    await walker(n1)("completed");
    await expect(observe({ step: "after", id: n1, metric: "pages indexées", value: 14 }))
      .rejects.toThrow(/Aucun relevé avant/);
    // A cancelled cycle never executed: there is nothing to observe after it.
    const second = planFixture();
    const n2 = campaignActionId(second.id, { id: "n1" })!;
    await lifecycleStep({ step: "review", id: n2, change: CHANGE, target: "robots.txt" });
    await lifecycleStep({ step: "cancel", id: n2, reason: "cible en migration" });
    await expect(observe({ step: "after", id: n2, metric: "pages indexées", value: 14 }))
      .rejects.toThrow(/une fois l'exécution conclue/);
  });

  it("records the follow-up next action on the observed loop", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const route = outcomeRoute();
    const observe = async (body: Record<string, unknown>) => (await route.handler(context(body))) as Record<string, any>;
    const walk = walker(n1);
    await expect(observe({ step: "followup", id: n1 })).rejects.toThrow(/Aucune observation/);
    await walk("approved");
    await observe({ step: "before", id: n1, metric: "pages indexées", direction: "higher", value: 10 });
    await expect(observe({ step: "followup", id: n1 })).rejects.toThrow(/Prochaine action requise/);
    const followup = await observe({ step: "followup", id: n1, nextAction: "relancer un crawl complet dans 14 jours" });
    expect(followup.record).toMatchObject({ status: "before", nextAction: "relancer un crawl complet dans 14 jours" });
    // The follow-up survives the closing observation, and an equal observed
    // value is honestly unchanged.
    await walk("completed");
    const closed = await observe({ step: "after", id: n1, metric: "pages indexées", value: 10 });
    expect(closed.record).toMatchObject({ status: "closed", result: "unchanged", nextAction: "relancer un crawl complet dans 14 jours" });
    const registry = (await registryRoute().handler(context())) as Record<string, any>;
    expect(registry.outcomes.active[n1]).toMatchObject({ result: "unchanged", nextAction: "relancer un crawl complet dans 14 jours" });
  });

  it("opens one loop per cycle and refuses unknown steps, IDs and members", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const route = outcomeRoute();
    const observe = async (body: Record<string, unknown>) => (await route.handler(context(body))) as Record<string, any>;
    await expect(route.handler(context({ step: "during", id: n1 }))).rejects.toThrow(/Étape d'observation inconnue/);
    await expect(route.handler(context({ step: "before", id: "pas-un-id" }))).rejects.toThrow(/Identifiant/);
    await expect(route.handler(context({ step: "before", id: "act-1111111111111111" }))).rejects.toThrow(/Action inconnue du registre/);
    // Members read the outcomes, they never record one.
    await expect(route.handler(context({ step: "before", id: n1 }, "member"))).rejects.toThrow();
    // One loop per cycle: the verified cycle closes, the next review opens
    // loop 2 with its own before — loop 1 is never reopened.
    const walk = walker(n1);
    await walk("approved");
    await observe({ step: "before", id: n1, metric: "pages indexées", direction: "higher", value: 10 });
    await walk("completed");
    await observe({ step: "after", id: n1, metric: "pages indexées", value: 12 });
    await lifecycleStep({ step: "verify", id: n1, matches: true, note: "robots.txt servi avec la nouvelle règle" });
    await lifecycleStep({ step: "review", id: n1, change: `${CHANGE}\n# cycle 2`, target: "robots.txt" });
    const second = await observe({ step: "before", id: n1, metric: "pages indexées", direction: "higher", value: 12 });
    expect(second.record).toMatchObject({ cycle: 2, status: "before", result: null });
    const state = readDecision("acme");
    expect(state.actionOutcomes.map((entry) => entry.cycle)).toEqual([1, 2]);
    // The registry carries the loop of the current cycle, as recorded.
    const registry = (await registryRoute().handler(context())) as Record<string, any>;
    expect(registry.outcomes.active[n1]).toMatchObject({ cycle: 2, status: "before" });
  });
});
