/** Journey adapter console routes (G05.03): Shopify, PrestaShop,
 * WooCommerce, HubSpot and Pipedrive, qualified sequentially. An adapter is
 * a declared read contract over the G05.01 journey event schema — a real
 * import requires a connection to an adapter qualified by a real
 * authorized sandbox or a consenting pilot. Pages, call budgets and retries
 * are bounded fail-closed, runs are idempotent per id, revocation is
 * durable and connection deletion is real and tested. External writes are
 * off by default, credentials are never stored here (only an opaque
 * operator-side reference) and nothing is ever fetched, sent or published
 * from these routes. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import { tenantOwnsUrl } from "../tenants/store.js";
import {
  JOURNEY_ADAPTERS,
  JOURNEY_ADAPTERS_NOTE,
  JOURNEY_ADAPTER_VERSION,
  latestJourneyAdapterQualification,
  mapJourneyAdapterPage,
  nextJourneyAdapterCursor,
  planJourneyAdapterRun,
  validateJourneyAdapterConnection,
  validateJourneyAdapterQualification,
} from "./journey-adapters.js";
import {
  deleteConnection,
  getConnection,
  listConnections,
  listQualifications,
  upsertConnection,
  upsertQualification,
  upsertRun,
  type JourneyAdapterRunRecord,
} from "./journey-adapters-store.js";
import { getSource, listEvents, upsertEvent } from "./journey-events-store.js";

export function journeyAdaptersRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/journey-adapters/list", needsUrl: false, handler: async (ctx) => {
      decisionPrincipal(ctx);
      return { version: JOURNEY_ADAPTER_VERSION, adapters: Object.values(JOURNEY_ADAPTERS), note: JOURNEY_ADAPTERS_NOTE };
    } },

    { path: "/journey-adapters/qualification-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const qualification = validateJourneyAdapterQualification(ctx.body, actor, at());
      upsertQualification(tenant.id, qualification);
      return { qualification, note: JOURNEY_ADAPTERS_NOTE };
    } },

    { path: "/journey-adapters/qualification-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { qualifications: listQualifications(tenant.id), note: JOURNEY_ADAPTERS_NOTE };
    } },

    { path: "/journey-adapters/connection-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const connection = validateJourneyAdapterConnection(ctx.body, actor, at());
      if (!getSource(tenant.id, connection.sourceId)) throw new Error("Source d'événement introuvable pour ce tenant.");
      upsertConnection(tenant.id, connection);
      return { connection, note: JOURNEY_ADAPTERS_NOTE };
    } },

    { path: "/journey-adapters/connection-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { connections: listConnections(tenant.id), note: JOURNEY_ADAPTERS_NOTE };
    } },

    { path: "/journey-adapters/connection-revoke", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const connectionId = str(ctx.body.id as string);
      if (!connectionId) throw new Error("Connexion requise.");
      const connection = getConnection(tenant.id, connectionId);
      if (!connection) throw new Error("Connexion introuvable pour ce tenant.");
      // Idempotent revocation: an already revoked connection keeps its
      // original revocation date, and no further import is ever possible.
      if (connection.revokedAt === null) {
        connection.revokedAt = at();
        upsertConnection(tenant.id, connection);
      }
      return { connection, note: JOURNEY_ADAPTERS_NOTE };
    } },

    { path: "/journey-adapters/connection-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const connectionId = str(ctx.body.id as string);
      if (!connectionId) throw new Error("Connexion requise.");
      const connection = getConnection(tenant.id, connectionId);
      if (!connection) throw new Error("Connexion introuvable pour ce tenant.");
      /** A real deletion: the connection row, its credential reference and
       * every import run of that connection are removed. */
      deleteConnection(tenant.id, connection.id);
      return { deleted: { connection: connection.id }, note: JOURNEY_ADAPTERS_NOTE };
    } },

    { path: "/journey-adapters/import-run", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const connectionId = str(ctx.body.connectionId as string);
      if (!connectionId) throw new Error("Connexion d'import requise.");
      const connection = getConnection(tenant.id, connectionId);
      if (!connection) throw new Error("Connexion d'import introuvable pour ce tenant.");
      if (connection.revokedAt !== null) throw new Error("Connexion révoquée : aucun import n'est possible.");
      const adapter = JOURNEY_ADAPTERS[connection.adapterId];
      /** A real import requires a qualified adapter: a real authorized
       * sandbox or a consenting pilot, evidenced in writing. */
      const qualification = latestJourneyAdapterQualification(listQualifications(tenant.id), adapter.id);
      if (!qualification || qualification.status !== "qualified") throw new Error("Adaptateur non qualifié : un import réel exige un bac à sable autorisé ou un pilote consentant.");
      const plan = planJourneyAdapterRun(adapter, ctx.body);
      const source = getSource(tenant.id, connection.sourceId);
      if (!source) throw new Error("Source d'événement introuvable pour ce tenant.");
      if (source.channel !== adapter.sourceChannel) throw new Error("Canal de source incohérent avec l'adaptateur.");
      /** The whole page is validated fail-closed before anything is
       * stored — including the tenant scope of every declared page. */
      const events = mapJourneyAdapterPage(adapter, ctx.body.records, source, actor, at());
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
      const run: JourneyAdapterRunRecord = {
        id: plan.id,
        connectionId: connection.id,
        adapterId: adapter.id,
        pages: plan.pages,
        calls: plan.calls,
        pageCursor: plan.pageCursor,
        retryCount: plan.retryCount,
        requested: plan.requested,
        mapped,
        duplicates,
        ranBy: actor,
        ranAt: at(),
      };
      upsertRun(tenant.id, run);
      return { run, nextCursor: nextJourneyAdapterCursor(adapter, events), note: JOURNEY_ADAPTERS_NOTE };
    } },
  ];
}
