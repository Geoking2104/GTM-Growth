/** Journey segments console routes (G05.04): lead qualification,
 * lifecycle segments, pipeline stages and customer cohorts. Every rule
 * is explicit and user-editable — declared by an administrator,
 * corrected in place, deletable — and evaluation reads only the
 * tenant's own authorized journey events (G05.01) and explicit identity
 * links (G05.02). The condition whitelist is closed over observed
 * facts, so no sensitive trait is ever inferred, an anonymous contact
 * stays anonymous, an identity conflict is never merged into a
 * resolution-required segment, and the sources and coverage (events
 * without a contact key included) are always shown. Nothing is fetched,
 * sent or published from these routes. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import { JOURNEY_SEGMENTS_NOTE, buildSegmentReport, validateSegmentRule } from "./journey-segments.js";
import { deleteRule, getRule, listRules, upsertRule } from "./journey-segments-store.js";
import { listEvents, listSources } from "./journey-events-store.js";
import { listLinks } from "./journey-identity-store.js";

export function journeySegmentsRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/journey-segments/rule-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const rule = validateSegmentRule(ctx.body, actor, at());
      upsertRule(tenant.id, rule);
      return { rule, note: JOURNEY_SEGMENTS_NOTE };
    } },

    { path: "/journey-segments/rule-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { rules: listRules(tenant.id), note: JOURNEY_SEGMENTS_NOTE };
    } },

    { path: "/journey-segments/rule-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de règle requis.");
      if (!getRule(tenant.id, id)) throw new Error("Règle introuvable pour ce tenant.");
      deleteRule(tenant.id, id);
      return { deleted: id, note: JOURNEY_SEGMENTS_NOTE };
    } },

    { path: "/journey-segments/evaluate", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      /** The report is computed live from the tenant's own stored
       * events, sources, identity links and rules — never cached, so a
       * deleted rule or a revoked link is reflected immediately. */
      const report = buildSegmentReport(listRules(tenant.id), listSources(tenant.id), listEvents(tenant.id), listLinks(tenant.id), at());
      return { report, note: JOURNEY_SEGMENTS_NOTE };
    } },
  ];
}
