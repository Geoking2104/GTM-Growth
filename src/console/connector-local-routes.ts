/** Connector local console routes (G09.03): the local import path of
 * every adapter-declared functionality — the operator's own records,
 * mapped into the journey event schema by the adapter's own contract,
 * without any provider. A local import needs no connection, no
 * qualification, no credential and no G09.01 declaration: the page is
 * validated fail-closed, the tenant scope of every declared page is
 * checked, duplicates are reported never merged, and the cost is a
 * declared zero. Nothing is ever fetched, sent or published from these
 * routes. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import { tenantOwnsUrl } from "../tenants/store.js";
import { journeyAdapterOf } from "./journey-adapters.js";
import {
  CONNECTOR_LOCAL_NOTE,
  CONNECTOR_LOCAL_VERSION,
  buildConnectorLocalAudits,
  connectorLocalCoverage,
  connectorLocalPaths,
  mapConnectorLocalPage,
} from "./connector-local.js";
import { deleteRun, getRun, listRuns, upsertRun, type ConnectorLocalRunRecord } from "./connector-local-store.js";
import { listDeclarations } from "./connector-sdk-store.js";
import { getSource, listEvents, upsertEvent } from "./journey-events-store.js";

export function connectorLocalRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/connector-local/paths", needsUrl: false, handler: async (ctx) => {
      decisionPrincipal(ctx);
      return { version: CONNECTOR_LOCAL_VERSION, paths: connectorLocalPaths(), note: CONNECTOR_LOCAL_NOTE };
    } },

    { path: "/connector-local/audit", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const audits = buildConnectorLocalAudits(listDeclarations(tenant.id));
      return { version: CONNECTOR_LOCAL_VERSION, audits, coverage: connectorLocalCoverage(audits), note: CONNECTOR_LOCAL_NOTE };
    } },

    { path: "/connector-local/import-run", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant d'import local requis.");
      /** The local path never presumes a provider: the adapter's own
       * record mapping is the contract, everything else stays local. */
      const adapter = journeyAdapterOf(ctx.body.adapterId);
      const sourceId = str(ctx.body.sourceId as string);
      if (!sourceId) throw new Error("Source d'événement requise.");
      const source = getSource(tenant.id, sourceId);
      if (!source) throw new Error("Source d'événement introuvable pour ce tenant.");
      if (source.channel !== adapter.sourceChannel) throw new Error("Canal de source incohérent avec l'adaptateur.");
      /** The whole page is validated fail-closed before anything is
       * stored — including the tenant scope of every declared page. */
      const events = mapConnectorLocalPage(adapter, ctx.body.records, source, actor, at());
      for (const event of events) {
        if (event.pageUrl && !tenantOwnsUrl(tenant, event.pageUrl)) throw new Error(`Page hors périmètre client : ${event.pageUrl}`);
      }
      const stored = listEvents(tenant.id);
      const mapped: string[] = [];
      const duplicates: Array<{ id: string; dedupKey: string }> = [];
      for (const event of events) {
        const clash = stored.find((other) => other.id !== event.id && other.sourceId === event.sourceId && other.dedupKey !== null && other.dedupKey === event.dedupKey);
        if (clash) { duplicates.push({ id: event.id, dedupKey: event.dedupKey as string }); continue; }
        upsertEvent(tenant.id, event);
        mapped.push(event.id);
      }
      const run: ConnectorLocalRunRecord = {
        id,
        adapterId: adapter.id,
        sourceId: source.id,
        requested: events.length,
        mapped,
        duplicates,
        costUnits: 0,
        importedBy: actor,
        importedAt: at(),
      };
      upsertRun(tenant.id, run);
      return { run, note: CONNECTOR_LOCAL_NOTE };
    } },

    { path: "/connector-local/run-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { runs: listRuns(tenant.id), note: CONNECTOR_LOCAL_NOTE };
    } },

    { path: "/connector-local/run-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant d'import local requis.");
      if (!getRun(tenant.id, id)) throw new Error("Import local introuvable pour ce tenant.");
      deleteRun(tenant.id, id);
      return { deleted: id, note: CONNECTOR_LOCAL_NOTE };
    } },
  ];
}
