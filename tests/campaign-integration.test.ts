import { describe, expect, it } from "vitest";
import { campaignActionId } from "../src/actions/model.js";
import {
  CAMPAIGN_INTEGRATION_NOTE,
  CAMPAIGN_INTEGRATION_VERSION,
  campaignActionsOf,
  campaignActionState,
  campaignConflicts,
  campaignSummary,
  conflictIndexOf,
  validateCampaignApproval,
  type CampaignPlanSnapshot,
} from "../src/actions/campaign-integration.js";

const plan = (id: string, nodes: Array<Record<string, unknown>>, version = 1): CampaignPlanSnapshot =>
  ({ id, version, nodes, evidence: [] }) as unknown as CampaignPlanSnapshot;
const node = (id: string, title: string, owner: string, extra: Record<string, unknown> = {}) =>
  ({ id, title, channel: "seo", status: "todo", owner, startDate: "2026-12-05", endDate: "2026-12-10", ...extra });

const idOf = (planId: string, nodeId: string) => campaignActionId(planId, { id: nodeId, title: "x" })!;

describe("campaign integration (G04.03)", () => {
  it("maps every plan node onto one durable unified action, deduped by ID", () => {
    const actions = campaignActionsOf([plan("plan-a", [node("n1", "Publier la page tarifs", "Camille"), node("n2", "Corriger la FAQ", "Nour")])]);
    expect(actions).toHaveLength(2);
    expect(actions[0]).toMatchObject({ id: idOf("plan-a", "n1"), kind: "campaign-action", title: "Publier la page tarifs", channel: "seo", owner: "Camille", status: "todo", target: "plan-a", startDate: "2026-12-05", endDate: "2026-12-10" });
    expect(actions.map((action) => action.id).sort()).toEqual([idOf("plan-a", "n1"), idOf("plan-a", "n2")].sort());
    const assignee = campaignActionsOf([plan("plan-b", [node("n1", "Publier", "", { assigneeId: "user-9" })])]);
    expect(assignee[0].owner).toBe("user-9"); // the assignee is the retained owner
  });

  it("flags the same logical work duplicated across plans as a conflict, never a merge", () => {
    const actions = campaignActionsOf([
      plan("plan-a", [node("n1", "Publier la page tarifs", "Camille")]),
      plan("plan-b", [node("n9", "Publier la page tarifs", "Nour", { status: "in_progress" })]),
    ]);
    expect(actions).toHaveLength(2);
    expect(new Set(actions.map((action) => action.id)).size).toBe(2); // two distinct durable IDs, no silent merge
    const conflicts = campaignConflicts(actions);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].id).toMatch(/^conflict-[0-9a-f]{16}$/);
    expect(conflicts[0]).toMatchObject({ title: "Publier la page tarifs", channel: "seo" });
    expect(conflicts[0].records.map((record) => record.actionId).sort()).toEqual(actions.map((action) => action.id).sort());
    expect(conflicts[0].records.map((record) => record.planId).sort()).toEqual(["plan-a", "plan-b"]);
    expect(conflicts[0].divergent).toEqual(["owner", "status"]); // owners and statuses disagree between the duplicates
  });

  it("keeps distinct titles or channels out of the conflict set", () => {
    const actions = campaignActionsOf([
      plan("plan-a", [node("n1", "Publier la page tarifs", "Camille")]),
      plan("plan-b", [node("n2", "Publier la page tarifs", "Camille", { channel: "content" })]),
      plan("plan-c", [node("n3", "Corriger la page tarifs", "Camille")]),
    ]);
    expect(campaignConflicts(actions)).toHaveLength(0); // a different channel or a different title is not a duplicate
  });

  it("still flags an identical duplicate, with an empty divergence list", () => {
    const actions = campaignActionsOf([
      plan("plan-a", [node("n1", "Publier la page tarifs", "Camille")]),
      plan("plan-b", [node("n2", "Publier la page tarifs", "Camille")]),
    ]);
    const conflicts = campaignConflicts(actions);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].divergent).toEqual([]); // identical records: the duplicate is flagged, nothing diverges
  });

  it("indexes every conflicting action by its unified ID", () => {
    const actions = campaignActionsOf([
      plan("plan-a", [node("n1", "Publier la page tarifs", "Camille")]),
      plan("plan-b", [node("n2", "Publier la page tarifs", "Nour")]),
      plan("plan-c", [node("n3", "Corriger la FAQ", "Nour")]),
    ]);
    const index = conflictIndexOf(campaignConflicts(actions));
    expect(index.size).toBe(2); // only the two conflicting records, not the third action
    expect(index.get(idOf("plan-c", "n3"))).toBeUndefined();
    expect(index.get(idOf("plan-a", "n1"))?.records).toHaveLength(2);
  });

  it("carries one durable state per action: approved only with a record, ready only without a conflict", () => {
    const [action] = campaignActionsOf([plan("plan-a", [node("n1", "Publier la page tarifs", "Camille")])]);
    const bare = campaignActionState(action);
    expect(bare).toMatchObject({ id: action.id, approved: false, approval: null, conflictId: null, ready: false });
    const approval = validateCampaignApproval({ actionId: action.id, title: action.title, channel: action.channel, planId: action.target, owner: action.owner, note: "Go." }, "owner-1", "2026-12-14T09:00:00.000Z");
    const approved = campaignActionState(action, approval);
    expect(approved).toMatchObject({ approved: true, ready: true, conflictId: null });
    const conflicting = campaignActionState(action, approval, { id: "conflict-abc", title: action.title, channel: "seo", records: [], divergent: [] });
    expect(conflicting).toMatchObject({ approved: true, conflictId: "conflict-abc", ready: false }); // an approval never overrides a conflict
  });

  it("validates an approval fail-closed on every field", () => {
    const valid = { actionId: "act-0123456789abcdef", title: "Publier la page tarifs", channel: "seo", planId: "plan-a", owner: "Camille", note: "Go." };
    expect(validateCampaignApproval(valid, "owner-1", "2026-12-14T09:00:00.000Z")).toMatchObject({ actionId: "act-0123456789abcdef", approvedBy: "owner-1", note: "Go." });
    expect(() => validateCampaignApproval({ ...valid, actionId: "action-1" }, "owner-1", "2026-12-14T09:00:00.000Z")).toThrow(/Identifiant d'action unifiée requis/);
    expect(() => validateCampaignApproval({ ...valid, actionId: 42 }, "owner-1", "2026-12-14T09:00:00.000Z")).toThrow(/Identifiant d'action unifiée requis/);
    expect(() => validateCampaignApproval({ ...valid, title: "  " }, "owner-1", "2026-12-14T09:00:00.000Z")).toThrow(/Titre de l'action requis/);
    expect(() => validateCampaignApproval({ ...valid, title: "x".repeat(241) }, "owner-1", "2026-12-14T09:00:00.000Z")).toThrow(/Titre de l'action requis/);
    expect(() => validateCampaignApproval(valid, "", "2026-12-14T09:00:00.000Z")).toThrow(/Approbateur requis/);
    expect(() => validateCampaignApproval(valid, "owner-1", "2026-12-14")).toThrow(/Horodatage ISO/);
    expect(() => validateCampaignApproval(valid, "owner-1", "not-a-date")).toThrow(/Horodatage ISO/);
    expect(validateCampaignApproval({ ...valid, note: "x".repeat(600) }, "owner-1", "2026-12-14T09:00:00.000Z").note).toHaveLength(500); // the note is bounded, not rejected silently
  });

  it("summarizes the backlog with versioned counters, never a completion rate", () => {
    const actions = campaignActionsOf([
      plan("plan-a", [node("n1", "Publier la page tarifs", "Camille"), node("n2", "Corriger la FAQ", "Nour")]),
      plan("plan-b", [node("n3", "Publier la page tarifs", "Camille")]),
    ]);
    const conflicts = campaignConflicts(actions);
    const index = conflictIndexOf(conflicts);
    const approval = validateCampaignApproval({ actionId: idOf("plan-a", "n2"), title: "Corriger la FAQ", owner: "Nour" }, "owner-1", "2026-12-14T09:00:00.000Z");
    const states = actions.map(action => campaignActionState(action, action.id === approval.actionId ? approval : null, index.get(action.id) ?? null));
    expect(campaignSummary(states)).toEqual({ version: CAMPAIGN_INTEGRATION_VERSION, actions: 3, approved: 1, conflicting: 2, ready: 1 });
  });

  it("is deterministic: the same plans always produce the same conflicts and IDs", () => {
    const plans = [plan("plan-a", [node("n1", "Publier la page tarifs", "Camille")]), plan("plan-b", [node("n2", "Publier la page tarifs", "Nour")])];
    const first = campaignConflicts(campaignActionsOf(plans.map(item => ({ ...item, nodes: [...item.nodes!] }))));
    const second = campaignConflicts(campaignActionsOf(plans.map(item => ({ ...item, nodes: [...item.nodes!] }))));
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(first.map((conflict) => conflict.id)).toEqual(second.map((conflict) => conflict.id));
    expect(CAMPAIGN_INTEGRATION_NOTE).toContain("jamais fusionné silencieusement");
  });
});
