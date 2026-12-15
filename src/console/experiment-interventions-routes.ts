/** Experiment intervention console routes (G06.02): the reviewed change that
 * links an approved growth experiment to one existing unified action of the
 * Action Center. The experiment must be stored and approved, the action
 * must exist among the tenant's own campaign actions and carry no conflict
 * flag — one durable action state, no parallel state, no bypass. Each save
 * of one (experiment, action) pair is a new version; the plan comes from the
 * action itself, never from the client; and the action's execution receipt
 * is reported as declared, never invented, and never replaced once set. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import {
  EXPERIMENT_INTERVENTIONS_NOTE,
  attachExperimentInterventionReceipt,
  experimentInterventionSummary,
  nextExperimentInterventionVersion,
  validateExperimentIntervention,
} from "./experiment-interventions.js";
import {
  deleteExperimentIntervention,
  getExperimentIntervention,
  listExperimentInterventions,
  upsertExperimentIntervention,
} from "./experiment-interventions-store.js";
import { getExperiment } from "./experiments-store.js";
import { listPlans } from "../scenarios/service.js";
import { campaignActionsOf, campaignConflicts, conflictIndexOf } from "../actions/campaign-integration.js";

export function experimentInterventionsRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/experiment-interventions/save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const experimentId = str(ctx.body.experimentId as string);
      if (!experimentId) throw new Error("Identifiant d'expérience requis.");
      const experiment = getExperiment(tenant.id, experimentId);
      if (!experiment) throw new Error("Expérience introuvable pour ce tenant.");
      if (experiment.status !== "approved") throw new Error("Expérience non approuvée : seules les expériences approuvées peuvent recevoir une intervention.");
      const actionId = str(ctx.body.actionId as string);
      if (!actionId) throw new Error("Identifiant d'action unifiée requis.");
      /** The action must be one of the tenant's own unified campaign
       * actions: an intervention never creates a parallel action state. */
      const actions = campaignActionsOf(listPlans(tenant.id));
      const action = actions.find((item) => item.id === actionId);
      if (!action) throw new Error("Action unifiée introuvable pour ce tenant.");
      const conflict = conflictIndexOf(campaignConflicts(actions)).get(actionId);
      if (conflict) throw new Error("Action unifiée conflictuelle : résolvez le doublon dans les plans avant de lier une intervention.");
      /** The version comes from the stored pair history, never the client. */
      const version = nextExperimentInterventionVersion(listExperimentInterventions(tenant.id), experimentId, actionId);
      const intervention = validateExperimentIntervention(ctx.body, experiment, action, ctx.body.reviewedBy, actor, at(), version);
      upsertExperimentIntervention(tenant.id, intervention);
      return { intervention, note: EXPERIMENT_INTERVENTIONS_NOTE };
    } },

    { path: "/experiment-interventions/list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const interventions = listExperimentInterventions(tenant.id);
      return { interventions, summary: experimentInterventionSummary(interventions), note: EXPERIMENT_INTERVENTIONS_NOTE };
    } },

    { path: "/experiment-interventions/delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant d'intervention requis.");
      if (!getExperimentIntervention(tenant.id, id)) throw new Error("Intervention introuvable pour ce tenant.");
      deleteExperimentIntervention(tenant.id, id);
      return { deleted: id, note: EXPERIMENT_INTERVENTIONS_NOTE };
    } },

    { path: "/experiment-interventions/receipt", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant d'intervention requis.");
      const stored = getExperimentIntervention(tenant.id, id);
      if (!stored) throw new Error("Intervention introuvable pour ce tenant.");
      /** The receipt is declared once per version: durable, never replaced. */
      const intervention = attachExperimentInterventionReceipt(stored, ctx.body.receipt, at());
      upsertExperimentIntervention(tenant.id, intervention);
      return { intervention, note: EXPERIMENT_INTERVENTIONS_NOTE };
    } },
  ];
}
