/** Connector admin console routes (G09.02): the reusable admin view over
 * the tenant's declared connector contracts. The panels are built only
 * from the tenant's own stores — G09.01 declarations and settings, G05.03
 * connections, qualifications and import runs — and every absent state
 * stays explicitly unknown: a connector without a connection, a
 * qualification, a run or a declared freshness threshold is shown as
 * such, never guessed. Nothing is ever fetched, sent or executed from
 * these routes. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import {
  CONNECTOR_ADMIN_NOTE,
  buildConnectorAdminPanels,
  validateConnectorAdminSettings,
} from "./connector-admin.js";
import {
  deleteSettings,
  getSettings,
  listSettings,
  upsertSettings,
} from "./connector-admin-store.js";
import { getDeclaration, listDeclarations } from "./connector-sdk-store.js";
import { listConnections, listQualifications, listRuns } from "./journey-adapters-store.js";

export function connectorAdminRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/connector-admin/settings-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const declarationId = str(ctx.body.declarationId as string);
      if (!declarationId) throw new Error("Connecteur déclaré requis.");
      if (!getDeclaration(tenant.id, declarationId)) throw new Error("Connecteur déclaré introuvable pour ce tenant.");
      const settings = validateConnectorAdminSettings(ctx.body, actor, at());
      upsertSettings(tenant.id, settings);
      return { settings, note: CONNECTOR_ADMIN_NOTE };
    } },

    { path: "/connector-admin/settings-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { settings: listSettings(tenant.id), note: CONNECTOR_ADMIN_NOTE };
    } },

    { path: "/connector-admin/settings-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de réglage requis.");
      if (!getSettings(tenant.id, id)) throw new Error("Réglage introuvable pour ce tenant.");
      deleteSettings(tenant.id, id);
      return { deleted: id, note: CONNECTOR_ADMIN_NOTE };
    } },

    { path: "/connector-admin/panels", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const panels = buildConnectorAdminPanels(listDeclarations(tenant.id), listSettings(tenant.id), listConnections(tenant.id), listQualifications(tenant.id), listRuns(tenant.id), at());
      return { panels, note: CONNECTOR_ADMIN_NOTE };
    } },
  ];
}
