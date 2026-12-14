/** Connector SDK console routes (G09.01): each adapter's connector
 * contract — read and write operations, scopes, mapping, pagination and
 * cursor, quotas and costs, retry and idempotency, credentials, retention
 * and disconnect behavior — declared explicitly and narrowed from the
 * adapter's own bounds, never broadened. A declaration is a contract, not
 * a connection: nothing is ever fetched, sent or executed from these
 * routes, credentials are never stored here, and every quota verdict is
 * an explicit refusal, never a silent clamp. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import { journeyAdapterOf } from "./journey-adapters.js";
import {
  CONNECTOR_SDK_NOTE,
  checkConnectorQuota,
  connectorContractOf,
  connectorDisconnectPlan,
  validateConnectorDeclaration,
  type ConnectorQuotaUsage,
} from "./connector-sdk.js";
import {
  deleteDeclaration,
  getDeclaration,
  listDeclarations,
  upsertDeclaration,
} from "./connector-sdk-store.js";

export function connectorSdkRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  /** One declared connector contract, fail-closed from the tenant's own
   * declarations. */
  const declarationOf = (tenantId: string, id: string) => {
    const declaration = getDeclaration(tenantId, id);
    if (!declaration) throw new Error("Connecteur introuvable pour ce tenant.");
    return declaration;
  };
  return [
    { path: "/connector-sdk/declaration-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const adapterId = str(ctx.body.adapterId as string);
      if (!adapterId) throw new Error("Adaptateur requis (shopify, prestashop, woocommerce, hubspot ou pipedrive).");
      const adapter = journeyAdapterOf(adapterId);
      const declaration = validateConnectorDeclaration(ctx.body, adapter, actor, at());
      upsertDeclaration(tenant.id, declaration);
      return { declaration, note: CONNECTOR_SDK_NOTE };
    } },

    { path: "/connector-sdk/declaration-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { declarations: listDeclarations(tenant.id), note: CONNECTOR_SDK_NOTE };
    } },

    { path: "/connector-sdk/declaration-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de connecteur requis.");
      if (!getDeclaration(tenant.id, id)) throw new Error("Connecteur introuvable pour ce tenant.");
      deleteDeclaration(tenant.id, id);
      return { deleted: id, note: CONNECTOR_SDK_NOTE };
    } },

    { path: "/connector-sdk/contract", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de connecteur requis.");
      const declaration = declarationOf(tenant.id, id);
      return { contract: connectorContractOf(declaration), disconnectPlan: connectorDisconnectPlan(declaration), note: CONNECTOR_SDK_NOTE };
    } },

    { path: "/connector-sdk/quota-check", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de connecteur requis.");
      const declaration = declarationOf(tenant.id, id);
      const requestedCalls = ctx.body.requestedCalls;
      if (typeof requestedCalls !== "number" || !Number.isSafeInteger(requestedCalls) || requestedCalls < 1) throw new Error("Appels demandés requis (entier 1 au minimum).");
      const usage: ConnectorQuotaUsage = {
        callsToday: ctx.body.callsToday as number,
        costUnitsThisMonth: ctx.body.costUnitsThisMonth as number,
      };
      const verdict = checkConnectorQuota(declaration, usage, requestedCalls);
      return { verdict, note: CONNECTOR_SDK_NOTE };
    } },
  ];
}
