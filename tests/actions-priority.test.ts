import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ESTIMATE_FIELDS, PRIORITY_MODEL_VERSION, UNKNOWN_ESTIMATES,
  actionMatches, campaignEstimates, mergeEstimates, openDependencies, priorityScore, rankActions,
} from "../src/actions/priority.js";
import { campaignActionId } from "../src/actions/model.js";
import { unifiedActionRoutes } from "../src/console/actions-unified.js";
import { changeDecision, closeDecisionStores, readDecision } from "../src/console/decision-store.js";
import * as plans from "../src/scenarios/service.js";
import { closeScenarioStores } from "../src/scenarios/store.js";
import { ActionLedger } from "../src/actions/ledger.js";
import type { HandlerContext } from "../src/console/util.js";

describe("U03.02 — action estimates, dependencies and ranking", () => {
  it("derives campaign effort and deadline only, keeping unknowns explicit", () => {
    const estimated = campaignEstimates({ effortHours: 4, endDate: "2026-12-05" });
    expect(estimated).toEqual({ impact: null, effortHours: 4, confidence: null, deadline: "2026-12-05" });
    // A zero effort is the schema default, not a real estimate: it stays unknown.
    expect(campaignEstimates({ effortHours: 0, endDate: "2026-12-03" })).toEqual({ impact: null, effortHours: null, confidence: null, deadline: "2026-12-03" });
    expect(campaignEstimates({})).toEqual(UNKNOWN_ESTIMATES);
    expect(ESTIMATE_FIELDS).toEqual(["impact", "effortHours", "confidence", "deadline"]);
  });

  it("merges a recorded override field by field; a null clears back to unknown", () => {
    const derived = campaignEstimates({ effortHours: 4, endDate: "2026-12-05" });
    const merged = mergeEstimates(derived, { impact: 8, confidence: 0.5, actor: "a", at: "t", reason: "r" });
    expect(merged.estimates).toEqual({ impact: 8, effortHours: 4, confidence: 0.5, deadline: "2026-12-05" });
    expect(merged.overridden).toEqual(["impact", "confidence"]);
    expect(merged.unknown).toEqual([]);
    // An override can also correct a derived value; a null clears the field instead of clamping it.
    const corrected = mergeEstimates(derived, { effortHours: 2, deadline: null, actor: "a", at: "t", reason: "r" });
    expect(corrected.estimates).toEqual({ impact: null, effortHours: 2, confidence: null, deadline: null });
    expect(corrected.overridden).toEqual(["effortHours"]);
    expect(corrected.unknown).toEqual(["impact", "confidence", "deadline"]);
    expect(mergeEstimates(UNKNOWN_ESTIMATES, undefined).unknown).toEqual(ESTIMATE_FIELDS);
  });

  it("scores only fully estimated actions and ranks unknowns last", () => {
    expect(priorityScore({ impact: 8, effortHours: 4, confidence: 0.5, deadline: null })).toBeCloseTo((8 * 0.5) / 5);
    expect(priorityScore({ impact: 8, effortHours: null, confidence: 0.5, deadline: null })).toBeNull();
    // Score descending, then ready before blocked, then the earliest deadline; unknown scores rank last.
    const ranks = rankActions([
      { score: 0.8, deadline: "2026-12-05", ready: true },
      { score: 1.6, deadline: null, ready: true },
      { score: 0.8, deadline: "2026-12-03", ready: false },
      { score: null, deadline: "2026-12-01", ready: true },
    ]);
    expect(ranks).toEqual([2, 1, 3, 4]);
    // The deadline sort flips the first key: earliest deadline first, unknown deadlines last.
    expect(rankActions([
      { score: 1.6, deadline: "2026-12-05", ready: true },
      { score: 0.8, deadline: "2026-12-01", ready: true },
      { score: 0.8, deadline: null, ready: true },
    ], "deadline")).toEqual([2, 1, 3]);
  });

  it("derives open dependencies from the scheduling edges only", () => {
    const plan = {
      nodes: [
        { id: "n1", title: "Corriger robots", status: "todo" },
        { id: "n2", title: "Publier", status: "todo" },
        { id: "n3", title: "Mesurer", status: "done" },
        { id: "n4", title: "Observer", status: "todo" },
      ],
      edges: [
        { source: "n1", target: "n2", type: "finish_to_start" },
        { source: "n3", target: "n4", type: "approval_gate" },
        { source: "n4", target: "n2", type: "measurement_feedback" },
      ],
    };
    const blocked = openDependencies("plan-1", plan);
    expect(blocked.get(campaignActionId("plan-1", { id: "n2" })!)).toEqual([campaignActionId("plan-1", { id: "n1" })!]);
    // A done dependency does not block; measurement feedback is never a dependency.
    expect(blocked.has(campaignActionId("plan-1", { id: "n4" })!)).toBe(false);
    expect(blocked.size).toBe(1);
  });

  it("filters by channel, role and state without inventing rows", () => {
    const action = { channel: "seo", owner: "Équipe SEO", status: "in_progress" };
    expect(actionMatches(action, {})).toBe(true);
    expect(actionMatches(action, { channel: "seo", owner: "Équipe SEO", status: "in_progress" })).toBe(true);
    expect(actionMatches(action, { channel: "content" })).toBe(false);
    expect(actionMatches(action, { owner: "Autre" })).toBe(false);
    expect(actionMatches(action, { status: "done" })).toBe(false);
    expect(actionMatches({ channel: null, owner: null, status: "planned" }, { channel: "seo" })).toBe(false);
  });
});

describe("U03.02 — prioritized registry and recorded overrides", () => {
  let directory: string;
  let ledger: ActionLedger;
  const T0 = Date.parse("2026-12-01T12:00:00Z");
  const context = (body: Record<string, unknown> = {}, role = "tenant-admin"): HandlerContext => ({
    url: "", body,
    user: { sub: "owner" },
    tenancy: { tenant: { id: "acme", name: "Acme", status: "active", domains: ["example.com"] } as never, role, platformAdmin: false, memberships: [{ id: "acme", role }] },
  }) as never;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "actions-priority-"));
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
      { id: "n2", type: "content", title: "Réviser l'article", channel: "content", startDate: "2026-12-02", endDate: "2026-12-03", owner: "Rédaction", effortHours: 0, status: "todo" },
    ],
    edges: [{ id: "e1", source: "n1", target: "n2", type: "finish_to_start" }],
    evidence: [],
  } as never);

  it("prioritizes the registry with explicit unknowns and open dependencies", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const n2 = campaignActionId(plan.id, { id: "n2" })!;
    // One recorded override: impact and confidence for the robots fix.
    changeDecision("acme", (s) => {
      s.actionEstimates = [{ id: n1, impact: 8, confidence: 0.5, actor: "owner", at: "2026-12-01T10:00:00.000Z", reason: "Correctif à fort impact" }];
    });

    const [registry] = unifiedActionRoutes({ ledger });
    const result = await registry.handler(context()) as { modelVersion: number; priorityModelVersion: number; actions: Array<Record<string, any>> };
    expect(registry.path).toBe("/actions/unified");
    expect(result.modelVersion).toBe(1);
    expect(result.priorityModelVersion).toBe(PRIORITY_MODEL_VERSION);

    const first = result.actions.find((a) => a.id === n1)!;
    expect(first.priority).toMatchObject({ impact: 8, effortHours: 4, confidence: 0.5, deadline: "2026-12-05", overridden: ["impact", "confidence"], unknown: [], blockedBy: [], ready: true, rank: 1 });
    expect(first.priority.score).toBeCloseTo((8 * 0.5) / 5);
    // The unscored action ranks last, its zero-effort default stays unknown and its open dependency blocks it.
    const second = result.actions.find((a) => a.id === n2)!;
    expect(second.priority).toMatchObject({ impact: null, effortHours: null, confidence: null, deadline: "2026-12-03", unknown: ["impact", "effortHours", "confidence"], blockedBy: [n1], ready: false, rank: 2, score: null });
    expect(result.actions.map((a) => a.priority.rank)).toEqual(result.actions.map((_, index) => index + 1).sort((a, b) => a - b));
  });

  it("filters the view by channel, role and state, and ranks within the view", async () => {
    const plan = planFixture();
    const n2 = campaignActionId(plan.id, { id: "n2" })!;
    const [registry] = unifiedActionRoutes({ ledger });
    const result = await registry.handler(context({ filter: { channel: "content" } })) as { actions: Array<Record<string, any>> };
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0].id).toBe(n2);
    expect(result.actions[0].priority.rank).toBe(1); // ranked within the filtered view
    const owner = await registry.handler(context({ filter: { owner: "Équipe SEO" } })) as { actions: Array<Record<string, any>> };
    expect(owner.actions.every((a) => a.owner === "Équipe SEO")).toBe(true);
    const none = await registry.handler(context({ filter: { status: "done" } })) as { actions: Array<Record<string, any>> };
    expect(none.actions).toEqual([]); // a value no action carries matches nothing
  });

  it("records a manual override with actor, time, reason and audit log, then clears it", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const [registry, estimates] = unifiedActionRoutes({ ledger });
    expect(estimates.path).toBe("/actions/unified/estimates");
    expect(estimates.adminOnly).toBe(true);

    const recorded = await estimates.handler(context({ id: n1, impact: 9, confidence: 0.8, reason: "Correctif bloquant avant la saison" })) as { override: Record<string, any>; note: string };
    expect(recorded.override).toMatchObject({ id: n1, impact: 9, confidence: 0.8, actor: "owner", reason: "Correctif bloquant avant la saison" });
    expect(typeof recorded.override.at).toBe("string");
    // The override is stored in the decision state and journaled.
    const state = readDecision("acme");
    expect(state.actionEstimates).toHaveLength(1);
    expect(state.actionEstimates![0]).toMatchObject({ id: n1, impact: 9, confidence: 0.8, actor: "owner" });
    expect(state.auditLog.some((entry) => entry.action === "action.estimate" && entry.target === n1)).toBe(true);

    // The registry reflects the recorded estimate; an earlier override merges field by field.
    const merged = await estimates.handler(context({ id: n1, effortHours: 2, reason: "Effort recalibré" })) as { override: Record<string, any> };
    expect(merged.override).toMatchObject({ impact: 9, confidence: 0.8, effortHours: 2 });
    expect(readDecision("acme").actionEstimates).toHaveLength(1);
    const result = await registry.handler(context()) as { actions: Array<Record<string, any>> };
    const first = result.actions.find((a) => a.id === n1)!;
    expect(first.priority).toMatchObject({ impact: 9, effortHours: 2, confidence: 0.8, overridden: ["impact", "effortHours", "confidence"] });
    expect(first.priority.score).toBeCloseTo((9 * 0.8) / 3);

    // A null clears the field back to its derived value; clearing the last field removes the record.
    const cleared = await estimates.handler(context({ id: n1, impact: null, effortHours: null, confidence: null, deadline: null, reason: "Retour aux valeurs dérivées" })) as { override: unknown };
    expect(cleared.override).toBeNull();
    expect(readDecision("acme").actionEstimates).toEqual([]);
    const after = await registry.handler(context()) as { actions: Array<Record<string, any>> };
    expect(after.actions.find((a) => a.id === n1)!.priority).toMatchObject({ impact: null, confidence: null, effortHours: 4, unknown: ["impact", "confidence"] });
  });

  it("refuses invalid estimates, unknown reasons and non-admin callers", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const [, estimates] = unifiedActionRoutes({ ledger });
    await expect(estimates.handler(context({ id: n1, impact: 11, reason: "Hors bornes" }))).rejects.toThrow(/entier de 1 à 10/);
    await expect(estimates.handler(context({ id: n1, impact: 2.5, reason: "Non entier" }))).rejects.toThrow(/entier de 1 à 10/);
    await expect(estimates.handler(context({ id: n1, effortHours: -1, reason: "Négatif" }))).rejects.toThrow(/nombre d'heures/);
    await expect(estimates.handler(context({ id: n1, confidence: 1.5, reason: "Hors bornes" }))).rejects.toThrow(/probabilité entre 0 et 1/);
    await expect(estimates.handler(context({ id: n1, deadline: "2026-13-40", reason: "Date irréelle" }))).rejects.toThrow(/date calendaire réelle/);
    await expect(estimates.handler(context({ id: n1, reason: "Aucun champ" }))).rejects.toThrow(/Au moins une estimation/);
    await expect(estimates.handler(context({ id: n1, impact: 5 }))).rejects.toThrow(/Motif requis/);
    await expect(estimates.handler(context({ id: "pas-un-id", impact: 5, reason: "Format" }))).rejects.toThrow(/Identifiant/);
    // Members read the prioritized registry but never record an override; a never-written state has no actionEstimates key yet.
    await expect(estimates.handler(context({ id: n1, impact: 5, reason: "r" }, "member"))).rejects.toThrow();
    expect(readDecision("acme").actionEstimates ?? []).toEqual([]);
  });
});
