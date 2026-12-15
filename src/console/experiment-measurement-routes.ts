/** Experiment measurement console routes (G06.03): measurement plans with
 * before/after, holdout or A/B designs declared explicitly, their required
 * sample size computed and reported next to the declared one, their declared
 * confounders, and observed results reported with explicit uncertainty
 * bounds inside the experiment's declared measurement window. A plan only
 * ever measures an approved experiment; a result is an observation, never a
 * conclusion — no simple time comparison is ever presented as proof of
 * causality here. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import {
  EXPERIMENT_MEASUREMENT_NOTE,
  measurementSummary,
  validateMeasurementPlan,
  validateMeasurementResult,
} from "./experiment-measurement.js";
import {
  deleteMeasurementPlan,
  getMeasurementPlan,
  listMeasurementPlans,
  listMeasurementResults,
  upsertMeasurementPlan,
  upsertMeasurementResult,
} from "./experiment-measurement-store.js";
import { getExperiment } from "./experiments-store.js";

export function experimentMeasurementRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/experiment-measurements/plan-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const experimentId = str(ctx.body.experimentId as string);
      if (!experimentId) throw new Error("Identifiant d'expérience requis.");
      const experiment = getExperiment(tenant.id, experimentId);
      if (!experiment) throw new Error("Expérience introuvable pour ce tenant.");
      if (experiment.status !== "approved") throw new Error("Expérience non approuvée : seules les expériences approuvées peuvent être mesurées.");
      const plan = validateMeasurementPlan(ctx.body, experiment, actor, at());
      upsertMeasurementPlan(tenant.id, plan);
      return { plan, note: EXPERIMENT_MEASUREMENT_NOTE };
    } },

    { path: "/experiment-measurements/plan-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const plans = listMeasurementPlans(tenant.id);
      return { plans, summary: measurementSummary(plans, []), note: EXPERIMENT_MEASUREMENT_NOTE };
    } },

    { path: "/experiment-measurements/plan-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de plan de mesure requis.");
      if (!getMeasurementPlan(tenant.id, id)) throw new Error("Plan de mesure introuvable pour ce tenant.");
      deleteMeasurementPlan(tenant.id, id);
      return { deleted: id, note: EXPERIMENT_MEASUREMENT_NOTE };
    } },

    { path: "/experiment-measurements/result-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const planId = str(ctx.body.planId as string);
      if (!planId) throw new Error("Identifiant de plan requis.");
      const plan = getMeasurementPlan(tenant.id, planId);
      if (!plan) throw new Error("Plan de mesure introuvable pour ce tenant.");
      /** The experiment is resolved through the stored plan, never the client. */
      const experiment = getExperiment(tenant.id, plan.experimentId);
      if (!experiment) throw new Error("Expérience introuvable pour ce tenant.");
      const result = validateMeasurementResult(ctx.body, plan, experiment, actor, at());
      upsertMeasurementResult(tenant.id, result);
      return { result, note: EXPERIMENT_MEASUREMENT_NOTE };
    } },

    { path: "/experiment-measurements/result-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const planId = str(ctx.body.planId as string);
      if (!planId) throw new Error("Identifiant de plan requis.");
      if (!getMeasurementPlan(tenant.id, planId)) throw new Error("Plan de mesure introuvable pour ce tenant.");
      return { results: listMeasurementResults(tenant.id, planId), note: EXPERIMENT_MEASUREMENT_NOTE };
    } },
  ];
}
