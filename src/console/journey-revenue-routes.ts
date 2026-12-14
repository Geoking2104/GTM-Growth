/** Journey revenue console routes (G05.05): currency-aware revenue
 * analytics and the declared attribution policy. Every total is summed
 * per currency and never across currencies, refunds and cancellations
 * are explicit adjustments bounded by the purchase they reference, the
 * evaluation window is declared per report, traffic that cannot be
 * attributed is reported as unassigned, truncation is shown, and no
 * GA4 join is performed here — a join happens only when implemented
 * and proven. Nothing is fetched, sent or published from these
 * routes. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import {
  JOURNEY_REVENUE_NOTE,
  buildRevenueReport,
  validateRevenueAdjustment,
  validateRevenuePolicy,
  validateRevenueWindow,
} from "./journey-revenue.js";
import { deleteAdjustment, getAdjustment, listAdjustments, upsertAdjustment } from "./journey-revenue-store.js";
import { listPolicies, upsertPolicy } from "./journey-revenue-store.js";
import { getEvent, listEvents, listSources } from "./journey-events-store.js";

export function journeyRevenueRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/journey-revenue/policy-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const policy = validateRevenuePolicy(ctx.body, actor, at());
      upsertPolicy(tenant.id, policy);
      return { policy, note: JOURNEY_REVENUE_NOTE };
    } },

    { path: "/journey-revenue/policy-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { policies: listPolicies(tenant.id), note: JOURNEY_REVENUE_NOTE };
    } },

    { path: "/journey-revenue/adjustment-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const purchaseEventId = str(ctx.body.purchaseEventId as string);
      if (!purchaseEventId) throw new Error("Événement d'achat requis.");
      const purchase = getEvent(tenant.id, purchaseEventId);
      if (!purchase) throw new Error("Événement d'achat introuvable pour ce tenant.");
      /** The whole adjustment is validated fail-closed against the
       * stored purchase and the already declared adjustments before
       * anything is stored. */
      const adjustment = validateRevenueAdjustment(ctx.body, purchase, listAdjustments(tenant.id), actor, at());
      upsertAdjustment(tenant.id, adjustment);
      return { adjustment, note: JOURNEY_REVENUE_NOTE };
    } },

    { path: "/journey-revenue/adjustment-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { adjustments: listAdjustments(tenant.id), note: JOURNEY_REVENUE_NOTE };
    } },

    { path: "/journey-revenue/adjustment-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant d'ajustement requis.");
      if (!getAdjustment(tenant.id, id)) throw new Error("Ajustement introuvable pour ce tenant.");
      deleteAdjustment(tenant.id, id);
      return { deleted: id, note: JOURNEY_REVENUE_NOTE };
    } },

    { path: "/journey-revenue/report", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const window = validateRevenueWindow(ctx.body.window, at());
      /** The active policy is the latest declared one, or the exact id
       * the caller names — never an invented default. */
      const policyId = str(ctx.body.policyId as string);
      const policies = listPolicies(tenant.id);
      const policy = policyId
        ? policies.find((candidate) => candidate.id === policyId)
        : policies.slice().sort((a, b) => a.declaredAt.localeCompare(b.declaredAt) || a.id.localeCompare(b.id)).pop();
      if (!policy) throw new Error(policyId ? "Politique d'attribution introuvable pour ce tenant." : "Aucune politique d'attribution déclarée : déclarez-en une avant d'évaluer.");
      const report = buildRevenueReport(policy, listSources(tenant.id), listEvents(tenant.id), listAdjustments(tenant.id), window, at());
      return { report, note: JOURNEY_REVENUE_NOTE };
    } },
  ];
}
