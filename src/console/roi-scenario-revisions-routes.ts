/** Saved ROI scenario revision console routes (G07.04): a member's
 * declared scenario is saved as an immutable revision — never updated
 * in place — listed, compared revision against revision and exported
 * as a reproducible report carrying its disclaimer. Saving is a
 * tenant administrator's write; reading, comparing and exporting
 * require a current membership; a service account is always refused.
 * The public calculator stays anonymous and saves nothing, nothing is
 * ever fetched, executed or measured here, and no projected result
 * is ever represented as measured performance. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import { ROI_REVISIONS_NOTE, buildScenarioReport, compareScenarioRevisions, validateScenarioRevision } from "./roi-scenario-revisions.js";
import { getScenarioRevision, listScenarioRevisions, saveScenarioRevision } from "./roi-scenario-revisions-store.js";

export function roiScenarioRevisionsRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/roi-scenario-revisions/save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const draft = validateScenarioRevision(ctx.body, actor, at());
      const revision = saveScenarioRevision(tenant.id, draft);
      return { revision, note: ROI_REVISIONS_NOTE };
    } },

    /** The tenant's recorded revisions, optionally scoped to one
     * declared scenario: a track with no revision yet says zero,
     * never unknown. */
    { path: "/roi-scenario-revisions/list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const scenarioId = str(ctx.body.scenarioId as string);
      const revisions = listScenarioRevisions(tenant.id, scenarioId);
      return { revisions, count: revisions.length, note: ROI_REVISIONS_NOTE };
    } },

    /** The comparison of the declared assumptions of two revisions of
     * the same scenario: the facts of the declaration, never a
     * winner, never a silent reconciliation. */
    { path: "/roi-scenario-revisions/compare", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const fromId = str(ctx.body.fromId as string);
      const toId = str(ctx.body.toId as string);
      if (!fromId || !toId) throw new Error("Deux identifiants de révision requis.");
      const from = getScenarioRevision(tenant.id, fromId);
      const to = getScenarioRevision(tenant.id, toId);
      if (!from || !to) throw new Error("Révision introuvable pour ce tenant.");
      return { comparison: compareScenarioRevisions(from, to), note: ROI_REVISIONS_NOTE };
    } },

    /** The reproducible report of one immutable revision, with its
     * disclaimer: reproducible numbers, declared assumptions, never a
     * measured performance. */
    { path: "/roi-scenario-revisions/export", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de révision requis.");
      const revision = getScenarioRevision(tenant.id, id);
      if (!revision) throw new Error("Révision introuvable pour ce tenant.");
      return { report: buildScenarioReport(revision), note: ROI_REVISIONS_NOTE };
    } },
  ];
}
