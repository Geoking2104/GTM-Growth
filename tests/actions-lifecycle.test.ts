import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  LIFECYCLE_MODEL_VERSION, REASONED_STATUSES, TERMINAL_STATUSES, GESTURE_SOURCES,
  approvalExpired, changeDigestOf, gestureAllowed, lifecycleSummary, newReceipt,
  type ActionLifecycle,
} from "../src/actions/lifecycle.js";
import { campaignActionId } from "../src/actions/model.js";
import { unifiedActionRoutes } from "../src/console/actions-unified.js";
import { changeDecision, closeDecisionStores, readDecision } from "../src/console/decision-store.js";
import * as plans from "../src/scenarios/service.js";
import { closeScenarioStores } from "../src/scenarios/store.js";
import { ActionLedger } from "../src/actions/ledger.js";
import type { HandlerContext } from "../src/console/util.js";

describe("U03.04 — supervised lifecycle model", () => {
  it("digests the reviewed change deterministically; a receipt is never guessable", () => {
    const change = "User-agent: *\nDisallow: /admin";
    expect(changeDigestOf(change)).toBe(changeDigestOf(change));
    expect(changeDigestOf(change)).not.toBe(changeDigestOf("User-agent: *\nDisallow: /private"));
    expect(changeDigestOf(change)).toMatch(/^[0-9a-f]{64}$/);
    expect(newReceipt()).toMatch(/^receipt-[0-9a-f-]{36}$/);
    expect(newReceipt()).not.toBe(newReceipt());
  });

  it("allows each gesture only from its spec §4.3 source states", () => {
    expect(gestureAllowed("review", null)).toBe(true);
    expect(gestureAllowed("review", "approved")).toBe(false);   // a cycle is active
    expect(gestureAllowed("review", "verified")).toBe(true);     // terminal: a new cycle may open
    expect(gestureAllowed("review", "rolled_back")).toBe(true);
    expect(gestureAllowed("approve", "reviewed")).toBe(true);
    expect(gestureAllowed("approve", "approved")).toBe(false);
    expect(gestureAllowed("start", "approved")).toBe(true);
    expect(gestureAllowed("start", "reviewed")).toBe(false);
    expect(gestureAllowed("complete", "executing")).toBe(true);
    expect(gestureAllowed("complete", "verification_pending")).toBe(false);
    expect(gestureAllowed("verify", "verification_pending")).toBe(true);
    expect(gestureAllowed("verify", "verified")).toBe(false);
    expect(gestureAllowed("reject", "approved")).toBe(true);
    expect(gestureAllowed("reject", "executing")).toBe(false);
    expect(gestureAllowed("cancel", "executing")).toBe(true);
    expect(gestureAllowed("rollback", "verified")).toBe(true);
    expect(gestureAllowed("rollback", "cancelled")).toBe(false);
    expect(GESTURE_SOURCES.rollback).toEqual(["verification_pending", "verified", "failed", "uncertain"]);
  });

  it("expires an unconsumed approval only, never a consumed one", () => {
    const expiresAt = "2026-12-11T00:00:00.000Z";
    const open = { consumedAt: null, expiresAt };
    expect(approvalExpired(open, new Date("2026-12-12T00:00:00Z"))).toBe(true);
    expect(approvalExpired(open, new Date("2026-12-10T00:00:00Z"))).toBe(false);
    // A consumed approval is not on the clock anymore: reuse is refused by
    // the single-use rule, not by the expiry.
    expect(approvalExpired({ consumedAt: "2026-12-10T10:00:00.000Z", expiresAt }, new Date("2026-12-12T00:00:00Z"))).toBe(false);
    expect(approvalExpired({ consumedAt: null, expiresAt: null }, new Date("2026-12-12T00:00:00Z"))).toBe(false);
  });

  it("keeps the terminal statuses explicit-reasoned and the summary history-free", () => {
    expect([...REASONED_STATUSES].sort()).toEqual(["cancelled", "failed", "rejected", "rolled_back", "uncertain"]);
    expect([...TERMINAL_STATUSES].sort()).toEqual(["cancelled", "failed", "rejected", "rolled_back", "uncertain", "verified"]);
    const record: ActionLifecycle = {
      modelVersion: LIFECYCLE_MODEL_VERSION, id: "act-aaaaaaaaaaaaaaaa", cycle: 1, status: "executing", reason: null,
      changeDigest: changeDigestOf("change"), target: "robots.txt", precondition: "disallow vide",
      reviewer: "owner", reviewedAt: "2026-12-10T09:00:00.000Z",
      approver: "owner", approvedAt: "2026-12-10T10:00:00.000Z", expiresAt: "2026-12-11T10:00:00.000Z", consumedAt: "2026-12-10T11:00:00.000Z",
      executor: "owner", startedAt: "2026-12-10T11:00:00.000Z", completedAt: null, receiptId: newReceipt(), outcome: null,
      readback: null, rollback: null, history: [{ at: "2026-12-10T09:00:00.000Z", actor: "owner", event: "review" }],
    };
    const summary = lifecycleSummary(record);
    expect(summary).not.toHaveProperty("history");
    expect(summary).toMatchObject({ cycle: 1, status: "executing", receiptId: record.receiptId, consumedAt: record.consumedAt });
  });
});

describe("U03.04 — supervised lifecycle route", () => {
  let directory: string;
  let ledger: ActionLedger;
  const CHANGE = "User-agent: *\nDisallow: /admin";
  const context = (body: Record<string, unknown> = {}, role = "tenant-admin"): HandlerContext => ({
    url: "", body,
    user: { sub: "owner" },
    tenancy: { tenant: { id: "acme", name: "Acme", status: "active", domains: ["example.com"] } as never, role, platformAdmin: false, memberships: [{ id: "acme", role }] },
  }) as never;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "actions-lifecycle-"));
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

  const lifecycleRoute = () => {
    const routes = unifiedActionRoutes({ ledger });
    const route = routes.find((entry) => entry.path === "/actions/unified/lifecycle")!;
    expect(route.adminOnly).toBe(true);
    return route;
  };

  it("walks review → approve → start → complete → verify with receipts and readback", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const step = async (body: Record<string, unknown>) => (await lifecycleRoute().handler(context(body))) as Record<string, any>;

    const reviewed = await step({ step: "review", id: n1, change: CHANGE, target: "https://exemple.fr/robots.txt", precondition: "disallow vide" });
    expect(reviewed.lifecycleModelVersion).toBe(LIFECYCLE_MODEL_VERSION);
    expect(reviewed.record).toMatchObject({ id: n1, cycle: 1, status: "reviewed", reason: null, target: "https://exemple.fr/robots.txt", precondition: "disallow vide", reviewer: "owner" });
    expect(reviewed.record.changeDigest).toBe(changeDigestOf(CHANGE));
    expect(reviewed.record.consumedAt).toBeNull();

    const approved = await step({ step: "approve", id: n1, ttlHours: 2 });
    expect(approved.record).toMatchObject({ status: "approved", approver: "owner" });
    expect(Date.parse(approved.record.expiresAt) - Date.parse(approved.record.approvedAt)).toBe(2 * 3_600_000);

    // The start re-reads the exact change and the observed precondition: any
    // drift refuses the execution, and the approval is consumed only on success.
    await expect(step({ step: "start", id: n1, change: "User-agent: *\nDisallow: /private", precondition: "disallow vide" })).rejects.toThrow(/Dérive détectée.*digest/);
    await expect(step({ step: "start", id: n1, change: CHANGE, precondition: "le disallow existe déjà" })).rejects.toThrow(/précondition/);
    const executing = await step({ step: "start", id: n1, change: CHANGE, precondition: "disallow vide" });
    expect(executing.record).toMatchObject({ status: "executing", executor: "owner" });
    expect(executing.record.receiptId).toMatch(/^receipt-[0-9a-f-]{36}$/);
    expect(executing.record.consumedAt).not.toBeNull();

    // Completion is never verification: a succeeded receipt moves to
    // verification_pending, waiting for the readback.
    const completed = await step({ step: "complete", id: n1, outcome: "succeeded" });
    expect(completed.record).toMatchObject({ status: "verification_pending", outcome: "succeeded" });
    expect(completed.record.completedAt).not.toBeNull();

    const verified = await step({ step: "verify", id: n1, matches: true, note: "robots.txt servi avec la nouvelle règle" });
    expect(verified.record).toMatchObject({ status: "verified" });
    expect(verified.record.readback).toMatchObject({ by: "owner", matches: true, note: "robots.txt servi avec la nouvelle règle" });

    // Every step is journaled in the decision audit log and the record history.
    const state = readDecision("acme");
    expect(state.actionLifecycle).toHaveLength(1);
    expect(state.auditLog.filter((entry) => entry.action === "action.lifecycle" && entry.target === n1).length).toBe(5);
    expect(verified.record.history.map((event: any) => event.event)).toEqual(["review", "approve", "start", "complete", "verify"]);
  });

  it("keeps the approval single-use: a consumed approval never restarts", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const step = async (body: Record<string, unknown>) => (await lifecycleRoute().handler(context(body))) as Record<string, any>;
    await step({ step: "review", id: n1, change: CHANGE, target: "robots.txt" });
    await step({ step: "approve", id: n1 });
    const executing = await step({ step: "start", id: n1, change: CHANGE });
    expect(executing.record.consumedAt).not.toBeNull();
    // The cycle is executing now: a replay of the start is refused (the
    // single-use consumption moved the state on), and a new approval can never
    // be granted on a consumed cycle — only a new reviewed cycle can.
    await expect(step({ step: "start", id: n1, change: CHANGE })).rejects.toThrow(/Transition refusée/);
    await expect(step({ step: "approve", id: n1 })).rejects.toThrow(/Transition refusée/);
  });

  it("keeps a non-matching readback uncertain, never verified, with an explicit reason", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const step = async (body: Record<string, unknown>) => (await lifecycleRoute().handler(context(body))) as Record<string, any>;
    await step({ step: "review", id: n1, change: CHANGE, target: "robots.txt" });
    await step({ step: "approve", id: n1 });
    await step({ step: "start", id: n1, change: CHANGE });
    await step({ step: "complete", id: n1, outcome: "succeeded" });
    // A differing readback without any explanation is refused: uncertainty is
    // recorded with its reason, never dropped nor silently verified.
    await expect(step({ step: "verify", id: n1, matches: false })).rejects.toThrow(/Motif requis/);
    const uncertain = await step({ step: "verify", id: n1, matches: false, note: "la règle n'est pas servie en production" });
    expect(uncertain.record).toMatchObject({ status: "uncertain", reason: "la règle n'est pas servie en production" });
    expect(uncertain.record.readback).toMatchObject({ matches: false });
  });

  it("requires an explicit reason for failures, rejections and cancellations", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const step = async (body: Record<string, unknown>) => (await lifecycleRoute().handler(context(body))) as Record<string, any>;
    await step({ step: "review", id: n1, change: CHANGE, target: "robots.txt" });
    await step({ step: "approve", id: n1 });
    await step({ step: "start", id: n1, change: CHANGE });
    await expect(step({ step: "complete", id: n1, outcome: "failed" })).rejects.toThrow(/Motif requis/);
    const failed = await step({ step: "complete", id: n1, outcome: "failed", reason: "erreur 500 à l'écriture" });
    expect(failed.record).toMatchObject({ status: "failed", outcome: "failed", reason: "erreur 500 à l'écriture" });

    // A terminal cycle opens a new numbered cycle on the next review; a
    // review while a cycle is active is refused.
    const reopened = await step({ step: "review", id: n1, change: `${CHANGE}\n# relu`, target: "robots.txt" });
    expect(reopened.record).toMatchObject({ cycle: 2, status: "reviewed" });
    await expect(step({ step: "review", id: n1, change: CHANGE, target: "robots.txt" })).rejects.toThrow(/Transition refusée/);

    await step({ step: "approve", id: n1 });
    await expect(step({ step: "reject", id: n1 })).rejects.toThrow(/Motif requis/);
    const rejected = await step({ step: "reject", id: n1, reason: "cible en cours de migration" });
    expect(rejected.record).toMatchObject({ status: "rejected", reason: "cible en cours de migration" });
  });

  it("records the rollback where the target supports one", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const step = async (body: Record<string, unknown>) => (await lifecycleRoute().handler(context(body))) as Record<string, any>;
    await step({ step: "review", id: n1, change: CHANGE, target: "robots.txt" });
    await step({ step: "approve", id: n1 });
    await step({ step: "start", id: n1, change: CHANGE });
    await step({ step: "complete", id: n1, outcome: "succeeded" });
    await step({ step: "verify", id: n1, matches: true, note: "conforme" });
    // Declared not supported: the verified status is kept, the declaration recorded.
    const unsupported = await step({ step: "rollback", id: n1, performed: false, reason: "publication sans historique de version" });
    expect(unsupported.record).toMatchObject({ status: "verified" });
    expect(unsupported.record.rollback).toMatchObject({ status: "not_supported", by: "owner", note: "publication sans historique de version" });
    const rolledBack = await step({ step: "rollback", id: n1, performed: true, reason: "restauration de la version précédente" });
    expect(rolledBack.record).toMatchObject({ status: "rolled_back", reason: "restauration de la version précédente" });
    expect(rolledBack.record.rollback).toMatchObject({ status: "done" });
    await expect(step({ step: "rollback", id: n1, performed: true, reason: "encore" })).rejects.toThrow(/Transition refusée/);
  });

  it("refuses unknown steps, unknown actions and non-admin callers", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const route = lifecycleRoute();
    await expect(route.handler(context({ step: "deploy", id: n1 }))).rejects.toThrow(/Étape de cycle inconnue/);
    await expect(route.handler(context({ step: "review", id: "pas-un-id", change: CHANGE, target: "t" }))).rejects.toThrow(/Identifiant/);
    // The lifecycle supervises mapped actions only: an unmapped ID is refused.
    await expect(route.handler(context({ step: "review", id: "act-1111111111111111", change: CHANGE, target: "t" }))).rejects.toThrow(/Action inconnue du registre/);
    // Members read the registry and its lifecycle summaries, they never walk a cycle.
    await expect(route.handler(context({ step: "review", id: n1, change: CHANGE, target: "t" }, "member"))).rejects.toThrow();
  });

  it("surfaces the current cycle summary in the unified registry response", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const routes = unifiedActionRoutes({ ledger });
    const registry = routes[0];
    const step = async (body: Record<string, unknown>) => (await lifecycleRoute().handler(context(body))) as Record<string, any>;
    const before = await registry.handler(context()) as Record<string, any>;
    expect(before.lifecycle).toMatchObject({ modelVersion: LIFECYCLE_MODEL_VERSION, active: {} });

    await step({ step: "review", id: n1, change: CHANGE, target: "robots.txt" });
    await step({ step: "approve", id: n1 });
    const after = await registry.handler(context()) as Record<string, any>;
    expect(after.lifecycle.active[n1]).toMatchObject({ cycle: 1, status: "approved", target: "robots.txt", changeDigest: changeDigestOf(CHANGE) });
    expect(after.lifecycle.active[n1]).not.toHaveProperty("history");
    expect(Object.keys(after.lifecycle.active)).toEqual([n1]);
  });
});
