/** Experiment console routes (G06.01): growth experiment drafts with
 * objective, hypothesis, intervention, baseline, KPI, owner, budget and
 * measurement window. Required fields are validated fail-closed, baseline
 * data availability is recomputed from the tenant's own dated journey
 * events and reported (never presumed), and activation is an explicit
 * administrator approval with a rationale — an unapproved experiment never
 * measures anything, and no causal claim is ever made from a simple time
 * comparison. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import {
  EXPERIMENTS_NOTE,
  approveExperiment,
  checkExperimentAvailability,
  validateExperiment,
} from "./experiments.js";
import {
  deleteExperiment,
  getExperiment,
  listExperiments,
  upsertExperiment,
} from "./experiments-store.js";
import { listEvents } from "./journey-events-store.js";

export function experimentsRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/experiments/draft-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      /** A corrected experiment always lands back as a draft: the previous
       * approval is dropped and a fresh availability check and approval are
       * required before it can measure anything again. */
      const experiment = validateExperiment(ctx.body, actor, at());
      upsertExperiment(tenant.id, experiment);
      return { experiment, note: EXPERIMENTS_NOTE };
    } },

    { path: "/experiments/draft-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { experiments: listExperiments(tenant.id), note: EXPERIMENTS_NOTE };
    } },

    { path: "/experiments/draft-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant d’expérience requis.");
      if (!getExperiment(tenant.id, id)) throw new Error("Expérience introuvable pour ce tenant.");
      deleteExperiment(tenant.id, id);
      return { deleted: id, note: EXPERIMENTS_NOTE };
    } },

    { path: "/experiments/availability-check", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant d’expérience requis.");
      const experiment = getExperiment(tenant.id, id);
      if (!experiment) throw new Error("Expérience introuvable pour ce tenant.");
      const availability = checkExperimentAvailability(experiment, listEvents(tenant.id));
      return { availability, note: EXPERIMENTS_NOTE };
    } },

    { path: "/experiments/approve", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant d’expérience requis.");
      const experiment = getExperiment(tenant.id, id);
      if (!experiment) throw new Error("Expérience introuvable pour ce tenant.");
      /** The availability is always recomputed at approval time from the
       * tenant's own dated events — a stale or foreign window is refused. */
      const availability = checkExperimentAvailability(experiment, listEvents(tenant.id));
      const approved = approveExperiment(experiment, availability, actor, ctx.body.approvalRationale, at());
      upsertExperiment(tenant.id, approved);
      return { experiment: approved, note: EXPERIMENTS_NOTE };
    } },
  ];
}
