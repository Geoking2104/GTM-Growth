/** Campaign actions console routes (G04.03): the shared backlog of every
 * Campaign Studio action, mapped onto the unified action model (U03.01) and
 * carried by one durable state per action — its approval record and its
 * conflict flag. The same logical work duplicated in two plans is flagged as
 * a conflict and blocks approval; nothing is ever merged silently. Approval
 * requires a declared owner in the plan and a tenant administrator. */
import type { ConsoleRoute, HandlerContext } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import { listPlans } from "../scenarios/service.js";
import {
  CAMPAIGN_INTEGRATION_NOTE,
  campaignActionsOf,
  campaignConflicts,
  campaignSummary,
  campaignActionState,
  conflictIndexOf,
  validateCampaignApproval,
  type CampaignActionState,
  type CampaignConflict,
} from "../actions/campaign-integration.js";
import { deleteApproval, getApproval, upsertApproval } from "./campaign-approvals-store.js";

export function campaignActionsRoutes(): ConsoleRoute[] {
  /** The durable shared backlog of one tenant: every campaign action, its
   * approval record and its conflict flag, in one state per action. */
  const statesOf = (tenantId: string): CampaignActionState[] => {
    const actions = campaignActionsOf(listPlans(tenantId));
    const index = conflictIndexOf(campaignConflicts(actions));
    return actions.map(action => campaignActionState(action, getApproval(tenantId, action.id) ?? null, index.get(action.id) ?? null));
  };
  const conflictsOf = (tenantId: string): CampaignConflict[] => campaignConflicts(campaignActionsOf(listPlans(tenantId)));
  return [
    { path: "/campaign-actions/list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { actions: statesOf(tenant.id), note: CAMPAIGN_INTEGRATION_NOTE };
    } },

    { path: "/campaign-actions/conflicts", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { conflicts: conflictsOf(tenant.id), note: CAMPAIGN_INTEGRATION_NOTE };
    } },

    { path: "/campaign-actions/approve", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const actionId = str(ctx.body.actionId as string);
      if (!actionId) throw new Error("Identifiant d'action unifiée requis.");
      const actions = campaignActionsOf(listPlans(tenant.id));
      const action = actions.find(item => item.id === actionId);
      if (!action) throw new Error("Action de campagne introuvable pour ce tenant.");
      const conflict = conflictIndexOf(campaignConflicts(actions)).get(actionId);
      if (conflict) throw new Error(`Doublon conflictuel : « ${conflict.title} » apparaît dans plusieurs plans — résolvez le doublon dans le plan avant d'approuver.`);
      if (!action.owner) throw new Error("Aucun propriétaire ni rôle responsable : affectez d'abord un propriétaire dans le plan avant d'approuver.");
      const approval = validateCampaignApproval({ actionId: action.id, title: action.title, channel: action.channel, planId: action.target, owner: action.owner, note: ctx.body.note }, actor, new Date().toISOString());
      upsertApproval(tenant.id, approval);
      return { approval, note: CAMPAIGN_INTEGRATION_NOTE };
    } },

    { path: "/campaign-actions/summary", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { summary: campaignSummary(statesOf(tenant.id)), note: CAMPAIGN_INTEGRATION_NOTE };
    } },

    { path: "/campaign-actions/approval-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const actionId = str(ctx.body.actionId as string);
      if (!actionId) throw new Error("Identifiant d'action unifiée requis.");
      return { deleted: deleteApproval(tenant.id, actionId), note: CAMPAIGN_INTEGRATION_NOTE };
    } },
  ];
}
