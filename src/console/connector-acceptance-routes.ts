/** Connector acceptance console routes (G09.04): the acceptance
 * evidence per adapter — a real authorized sandbox or a consenting
 * pilot, a mapped fixture, the six negative permission checks each
 * recorded as a refusal, and external writes off by default. Recording
 * an acceptance requires the adapter to be qualified by a real
 * authorized sandbox or a consenting pilot, evidenced in writing
 * through the G05.03 qualification routes; the panels and the coverage
 * verdict are computed from the tenant's own stores, never presumed.
 * Nothing is ever fetched, sent or executed from these routes. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import {
  CONNECTOR_ACCEPTANCE_NOTE,
  CONNECTOR_ACCEPTANCE_VERSION,
  buildConnectorAcceptancePanels,
  connectorAcceptanceCoverage,
  validateConnectorAcceptance,
} from "./connector-acceptance.js";
import { journeyAdapterOf, latestJourneyAdapterQualification } from "./journey-adapters.js";
import { deleteAcceptance, getAcceptance, listAcceptances, upsertAcceptance } from "./connector-acceptance-store.js";
import { listQualifications } from "./journey-adapters-store.js";

export function connectorAcceptanceRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/connector-acceptance/save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const adapterId = str(ctx.body.adapterId as string);
      if (!adapterId) throw new Error("Adaptateur requis (shopify, prestashop, woocommerce, hubspot ou pipedrive).");
      const adapter = journeyAdapterOf(adapterId);
      /** An acceptance records evidence of a real authorized sandbox or
       * consenting pilot: the adapter must already be qualified as such. */
      const qualification = latestJourneyAdapterQualification(listQualifications(tenant.id), adapter.id);
      if (!qualification || qualification.status !== "qualified") throw new Error("Adaptateur non qualifié : une acceptation exige un bac à sable autorisé réel ou un pilote consentant, consigné par la qualification G05.03.");
      const acceptance = validateConnectorAcceptance(ctx.body, actor, at());
      upsertAcceptance(tenant.id, acceptance);
      return { acceptance, note: CONNECTOR_ACCEPTANCE_NOTE };
    } },

    { path: "/connector-acceptance/list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { acceptances: listAcceptances(tenant.id), note: CONNECTOR_ACCEPTANCE_NOTE };
    } },

    { path: "/connector-acceptance/delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant d'acceptation requis.");
      if (!getAcceptance(tenant.id, id)) throw new Error("Acceptation introuvable pour ce tenant.");
      deleteAcceptance(tenant.id, id);
      return { deleted: id, note: CONNECTOR_ACCEPTANCE_NOTE };
    } },

    { path: "/connector-acceptance/panels", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const panels = buildConnectorAcceptancePanels(listAcceptances(tenant.id), listQualifications(tenant.id));
      return { version: CONNECTOR_ACCEPTANCE_VERSION, panels, coverage: connectorAcceptanceCoverage(panels), note: CONNECTOR_ACCEPTANCE_NOTE };
    } },
  ];
}
