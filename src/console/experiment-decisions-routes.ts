/** Experiment decision console routes (G06.04): retain, revise, stop or
 * roll back, declared explicitly with a written rationale, and the
 * learning recorded in the project memory so that subsequent
 * recommendations refer to a recorded result. A decision is only ever
 * taken by an administrator, on an approved experiment, against one of its
 * declared measurement plans — never silently, never invented. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import {
  EXPERIMENT_DECISIONS_NOTE,
  experimentDecisionSummary,
  projectMemory,
  validateExperimentDecision,
} from "./experiment-decisions.js";
import {
  deleteExperimentDecision,
  getExperimentDecision,
  listExperimentDecisions,
  upsertExperimentDecision,
} from "./experiment-decisions-store.js";
import { getExperiment } from "./experiments-store.js";
import { getMeasurementPlan } from "./experiment-measurement-store.js";

export function experimentDecisionsRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/experiment-decisions/save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const experimentId = str(ctx.body.experimentId as string);
      if (!experimentId) throw new Error("Identifiant d'expérience requis.");
      const experiment = getExperiment(tenant.id, experimentId);
      if (!experiment) throw new Error("Expérience introuvable pour ce tenant.");
      if (experiment.status !== "approved") throw new Error("Expérience non approuvée : seules les expériences approuvées peuvent faire l'objet d'une décision.");
      const planId = str(ctx.body.planId as string);
      if (!planId) throw new Error("Identifiant de plan requis.");
      const plan = getMeasurementPlan(tenant.id, planId);
      if (!plan) throw new Error("Plan de mesure introuvable pour ce tenant.");
      const decision = validateExperimentDecision(ctx.body, experiment, plan, actor, at());
      upsertExperimentDecision(tenant.id, decision);
      return { decision, note: EXPERIMENT_DECISIONS_NOTE };
    } },

    { path: "/experiment-decisions/list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const decisions = listExperimentDecisions(tenant.id);
      return { decisions, summary: experimentDecisionSummary(decisions), note: EXPERIMENT_DECISIONS_NOTE };
    } },

    { path: "/experiment-decisions/delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de décision requis.");
      if (!getExperimentDecision(tenant.id, id)) throw new Error("Décision introuvable pour ce tenant.");
      deleteExperimentDecision(tenant.id, id);
      return { deleted: id, note: EXPERIMENT_DECISIONS_NOTE };
    } },

    /** The tenant's project memory: every recorded decision with its
     * learning, so that subsequent recommendations refer to a recorded
     * result. Optionally scoped to one experiment; an experiment with no
     * recorded decision says zero, never unknown. */
    { path: "/experiment-decisions/memory", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const experimentId = str(ctx.body.experimentId as string);
      const decisions = listExperimentDecisions(tenant.id)
        .filter((decision) => !experimentId || decision.experimentId === experimentId);
      return { memory: projectMemory(decisions), note: EXPERIMENT_DECISIONS_NOTE };
    } },
  ];
}
