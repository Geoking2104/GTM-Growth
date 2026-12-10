import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  VIEWS_MODEL_VERSION, backlogView, dependenciesView, ganttView, kanbanView, progressOf,
  type PrioritizedAction,
} from "../src/actions/views.js";
import { ACTION_MODEL_VERSION, dedupeActions, fromApplyDiff, fromCampaignAction, campaignActionId } from "../src/actions/model.js";
import { UNKNOWN_ESTIMATES } from "../src/actions/priority.js";
import { unifiedActionRoutes } from "../src/console/actions-unified.js";
import { changeDecision, closeDecisionStores } from "../src/console/decision-store.js";
import * as plans from "../src/scenarios/service.js";
import { closeScenarioStores } from "../src/scenarios/store.js";
import { ActionLedger } from "../src/actions/ledger.js";
import type { HandlerContext } from "../src/console/util.js";

/** Minimal prioritized action fixture: every field the model version 1
 * carries, with an unknown-by-default priority (explicit, never guessed). */
const action = (id: string, over: Partial<Omit<PrioritizedAction, "priority">> & { blockedBy?: string[]; rank?: number } = {}): PrioritizedAction => {
  const blockedBy = over.blockedBy ?? [];
  return {
    id, modelVersion: ACTION_MODEL_VERSION, origin: "campaign", kind: "campaign-action",
    title: over.title ?? `Action ${id}`, target: null,
    channel: over.channel ?? null, owner: over.owner ?? null,
    status: over.status ?? "planned", createdAt: null,
    startDate: over.startDate ?? null, endDate: over.endDate ?? null, version: over.version ?? 1,
    sources: [{ origin: "campaign", id: null, route: "#studio/campaigns" }],
    priority: { ...UNKNOWN_ESTIMATES, deadline: null, overridden: [], unknown: [], blockedBy, ready: blockedBy.length === 0, score: null, rank: over.rank ?? 1 },
  };
};

describe("U03.03 — action views projected from one registry", () => {
  it("counts progress from native finished states only, never a fabricated completion", () => {
    const list = [
      action("a", { status: "done" }),
      action("b", { status: "succeeded" }),
      action("c", { status: "failed" }),   // a failure is never a completion
      action("d", { status: "in_progress" }),
    ];
    expect(progressOf(list)).toEqual({ total: 4, finished: 2 });
    expect(progressOf([])).toEqual({ total: 0, finished: 0 });
  });

  it("partitions the backlog in rank order: ready first, still-blocked explicit", () => {
    const view = backlogView([
      action("a", { rank: 2 }),
      action("b", { rank: 3, blockedBy: ["a"] }),
      action("c", { rank: 1 }),
    ]);
    expect(view.queue.map((entry) => entry.id)).toEqual(["c", "a"]);
    expect(view.blocked.map((entry) => entry.id)).toEqual(["b"]);
    expect(view.blocked[0].priority.blockedBy).toEqual(["a"]);
  });

  it("builds kanban columns from the native statuses, in the documented order", () => {
    const view = kanbanView([
      action("a", { status: "done", rank: 2 }),
      action("b", { status: "todo", rank: 5 }),
      action("c", { status: "todo", rank: 1 }),
      action("d", { status: "custom_state" }),
    ]);
    // Known workflow states in their documented order, then unseen native statuses.
    expect(view.columns.map((column) => column.status)).toEqual(["todo", "done", "custom_state"]);
    expect(view.columns[0]).toMatchObject({ status: "todo", count: 2 });
    expect(view.columns[0].actions.map((entry) => entry.id)).toEqual(["c", "b"]); // rank order inside a column
  });

  it("places Gantt bars from the planned window only; undated actions are never placed", () => {
    const view = ganttView([
      action("a", { channel: "seo", startDate: "2026-12-02", endDate: "2026-12-05" }),
      action("b", { channel: "content", startDate: "2026-12-01", endDate: "2026-12-01" }),
      action("c", { channel: "seo" }),                                              // no planned window
      action("d", { startDate: "2026-12-06", endDate: "2026-12-02" }),              // inverted window
    ]);
    expect(view).toMatchObject({ start: "2026-12-01", end: "2026-12-05", days: 5 });
    expect(view.channels.map((channel) => channel.channel)).toEqual(["content", "seo", null]); // channels sorted, no-channel last
    const seo = view.channels.find((channel) => channel.channel === "seo")!;
    expect(seo.bars).toHaveLength(1);
    expect(seo.bars[0]).toMatchObject({ id: "a", startDate: "2026-12-02", endDate: "2026-12-05", startDay: 1, endDay: 4 });
    expect(seo.undated.map((entry) => entry.id)).toEqual(["c"]);
    expect(view.undated.map((entry) => entry.id)).toEqual(["c", "d"]); // explicit, never dropped nor placed
    expect(ganttView([])).toMatchObject({ start: null, end: null, days: 0, channels: [], undated: [] });
  });

  it("resolves dependency edges inside the view and lists outside blockers as-is", () => {
    const a = action("a", { title: "Robots", status: "todo", rank: 1 });
    const b = action("b", { title: "Article", status: "todo", rank: 2, blockedBy: ["a", "act-zzzzzzzzzzzzzzzz"] });
    const view = dependenciesView([b, a]);
    expect(view.edges).toEqual([{ from: "a", fromTitle: "Robots", fromStatus: "todo", to: "b", toTitle: "Article", toStatus: "todo" }]);
    expect(view.unresolved).toEqual([{ id: "b", title: "Article", missing: ["act-zzzzzzzzzzzzzzzz"] }]);
  });

  it("carries the campaign planned window, keeps it null elsewhere, and keeps it on dedupe", () => {
    const fromNode = fromCampaignAction({ id: "plan-1" }, { id: "n1", title: "Corriger robots.txt", channel: "seo", status: "todo", startDate: "2026-12-02", endDate: "2026-12-05" });
    expect(fromNode).toMatchObject({ startDate: "2026-12-02", endDate: "2026-12-05" });
    // Anything that is not a real calendar date stays an explicit unknown.
    expect(fromCampaignAction({ id: "plan-1" }, { id: "n2", title: "T", startDate: "2026-13-40", endDate: "dimanche" })!.startDate).toBeNull();
    const review = fromApplyDiff({ kind: "diff", id: "rev-1", title: "Meta à corriger", status: "proposed" })!;
    expect(review.startDate).toBeNull();
    expect(review.endDate).toBeNull();
    // The same logical action seen twice keeps its window when a newer source version carries it.
    const [merged] = dedupeActions([
      action("act-aaaaaaaaaaaaaaaa", { version: 1 }),
      action("act-aaaaaaaaaaaaaaaa", { version: 2, startDate: "2026-12-02", endDate: "2026-12-05" }),
    ]);
    expect(merged).toMatchObject({ startDate: "2026-12-02", endDate: "2026-12-05" });
  });
});

describe("U03.03 — registry route with includeViews", () => {
  let directory: string;
  let ledger: ActionLedger;
  const context = (body: Record<string, unknown> = {}, role = "tenant-admin"): HandlerContext => ({
    url: "", body,
    user: { sub: "owner" },
    tenancy: { tenant: { id: "acme", name: "Acme", status: "active", domains: ["example.com"] } as never, role, platformAdmin: false, memberships: [{ id: "acme", role }] },
  }) as never;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "actions-views-"));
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
      { id: "n3", type: "action", title: "Sitemap envoyé", channel: "seo", startDate: "2026-12-01", endDate: "2026-12-01", owner: "Équipe SEO", effortHours: 1, status: "done" },
    ],
    edges: [{ id: "e1", source: "n1", target: "n2", type: "finish_to_start" }],
    evidence: [],
  } as never);

  it("derives every view from the same ranked registry the table shows", async () => {
    const plan = planFixture();
    const n1 = campaignActionId(plan.id, { id: "n1" })!;
    const n2 = campaignActionId(plan.id, { id: "n2" })!;
    const n3 = campaignActionId(plan.id, { id: "n3" })!;
    // One override so n1 carries a score, and one apply-mode review without
    // any planned window: the undated case must stay explicit, never placed.
    changeDecision("acme", (state) => {
      state.actionEstimates = [{ id: n1, impact: 8, confidence: 0.5, actor: "owner", at: "2026-12-01T10:00:00.000Z", reason: "Correctif à fort impact" }];
      state.reviews = [{ kind: "diff", id: "rev-1", title: "Meta description à corriger", target: "exemple.fr/page", author: "owner", createdAt: "2026-12-01T09:00:00.000Z", status: "proposed", digest: "d1" }];
    });

    const [registry] = unifiedActionRoutes({ ledger });
    const result = await registry.handler(context({ includeViews: true })) as Record<string, any>;
    expect(result.views.modelVersion).toBe(VIEWS_MODEL_VERSION);

    const actions = result.actions as Array<Record<string, any>>;
    const tableN1 = actions.find((entry) => entry.id === n1)!;
    const review = actions.find((entry) => entry.origin === "apply")!;
    expect(tableN1).toMatchObject({ startDate: "2026-12-02", endDate: "2026-12-05", status: "todo", owner: "Équipe SEO" });
    expect(review).toMatchObject({ startDate: null, endDate: null, status: "proposed" });

    // Backlog: the scored fix first, the done item and the review ready, the article still blocked by the fix.
    expect(result.views.backlog.queue.map((entry: any) => entry.id)).toEqual([n1, n3, review.id]);
    expect(result.views.backlog.blocked.map((entry: any) => entry.id)).toEqual([n2]);
    expect(result.views.backlog.blocked[0].priority.blockedBy).toEqual([n1]);

    // Kanban: native columns only, in the documented workflow order.
    expect(result.views.kanban.columns.map((column: any) => column.status)).toEqual(["todo", "proposed", "done"]);
    expect(result.views.kanban.columns.map((column: any) => column.count)).toEqual([2, 1, 1]);

    // Gantt: observed window over the dated actions, day-indexed bars, the review undated.
    const gantt = result.views.gantt;
    expect(gantt).toMatchObject({ start: "2026-12-01", end: "2026-12-05", days: 5 });
    const seo = gantt.channels.find((channel: any) => channel.channel === "seo")!;
    expect(seo.bars.find((bar: any) => bar.id === n1)).toMatchObject({ startDay: 1, endDay: 4, owner: "Équipe SEO", status: "todo" });
    expect(seo.bars.find((bar: any) => bar.id === n3)).toMatchObject({ startDay: 0, endDay: 0 });
    const withoutChannel = gantt.channels.find((channel: any) => channel.channel === null)!;
    expect(withoutChannel.bars).toEqual([]);
    expect(withoutChannel.undated.map((entry: any) => entry.id)).toEqual([review.id]);
    expect(gantt.undated.map((entry: any) => entry.id)).toEqual([review.id]);

    // Dependencies: the open campaign edge, with both native statuses; nothing unresolved.
    expect(result.views.dependencies.edges).toEqual([
      { from: n1, fromTitle: "Corriger robots.txt", fromStatus: "todo", to: n2, toTitle: "Réviser l'article", toStatus: "todo" },
    ]);
    expect(result.views.dependencies.unresolved).toEqual([]);

    // Progress comes from the native states only: one done of four.
    expect(result.views.progress).toEqual({ total: 4, finished: 1 });

    // Consistency by construction: the same identity, owner, status and window everywhere.
    for (const view of [result.views.backlog.queue, result.views.kanban.columns.flatMap((column: any) => column.actions), gantt.undated]) {
      const found = (view as Array<Record<string, any>>).find((entry) => entry.id === n1);
      if (found) expect(found).toMatchObject({ title: tableN1.title, owner: tableN1.owner, status: tableN1.status, startDate: "2026-12-02", endDate: "2026-12-05" });
    }
  });

  it("computes the views on the filtered registry only", async () => {
    planFixture();
    const [registry] = unifiedActionRoutes({ ledger });
    const result = await registry.handler(context({ includeViews: true, filter: { channel: "seo" } })) as Record<string, any>;
    expect((result.actions as Array<Record<string, any>>).every((entry) => entry.channel === "seo")).toBe(true);
    expect(result.views.kanban.columns.map((column: any) => column.status)).toEqual(["todo", "done"]);
    expect(result.views.gantt.channels.map((channel: any) => channel.channel)).toEqual(["seo"]);
    // The filtered-out blocked action leaves no edge, no unresolved entry and no blocked row.
    expect(result.views.dependencies.edges).toEqual([]);
    expect(result.views.dependencies.unresolved).toEqual([]);
    expect(result.views.backlog.blocked).toEqual([]);
  });

  it("keeps the default registry response unchanged without includeViews", async () => {
    planFixture();
    const [registry] = unifiedActionRoutes({ ledger });
    const result = await registry.handler(context()) as Record<string, unknown>;
    expect("views" in result).toBe(false);
    expect(Array.isArray(result.actions)).toBe(true);
  });
});
