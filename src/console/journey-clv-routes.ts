/** Journey CLV console routes (G05.06): customer lifetime value, repeat
 * purchase and retention analytics over the observed journey events.
 * The cohort and the horizon are declared explicitly, the value
 * actually observed and the value modeled to the horizon stay
 * separated, and missing data remains unknown — never zero by default.
 * Nothing is fetched, sent or published from these routes. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import { JOURNEY_CLV_NOTE, buildClvReport, validateClvCohort } from "./journey-clv.js";
import { deleteCohort, getCohort, listCohorts, upsertCohort } from "./journey-clv-store.js";
import { listEvents, listSources } from "./journey-events-store.js";

export function journeyClvRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/journey-clv/cohort-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const cohort = validateClvCohort(ctx.body, actor, at());
      upsertCohort(tenant.id, cohort);
      return { cohort, note: JOURNEY_CLV_NOTE };
    } },

    { path: "/journey-clv/cohort-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { cohorts: listCohorts(tenant.id), note: JOURNEY_CLV_NOTE };
    } },

    { path: "/journey-clv/cohort-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de cohorte requis.");
      if (!getCohort(tenant.id, id)) throw new Error("Cohorte introuvable pour ce tenant.");
      deleteCohort(tenant.id, id);
      return { deleted: id, note: JOURNEY_CLV_NOTE };
    } },

    { path: "/journey-clv/report", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      /** The cohort is named explicitly — never a silent default — and
       * the report is computed live from the tenant's own stored
       * events, so a deleted cohort or a revoked event is reflected
       * immediately. */
      const cohortId = str(ctx.body.cohortId as string);
      if (!cohortId) throw new Error("Identifiant de cohorte requis.");
      const cohort = getCohort(tenant.id, cohortId);
      if (!cohort) throw new Error("Cohorte introuvable pour ce tenant.");
      const report = buildClvReport(cohort, listSources(tenant.id), listEvents(tenant.id), at());
      return { report, note: JOURNEY_CLV_NOTE };
    } },
  ];
}
