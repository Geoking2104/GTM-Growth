/** Journey event console routes (G05.01): the shared event schema for
 * acquisition, landing, content, form, call, purchase and retention
 * events. Every event comes from a declared authorized source, carries
 * an explicit consent reference and is dated by its source — a future
 * timestamp is a refusal. Duplicates are reported, never merged, and
 * there is no unrelated cross-site tracking: an event page belongs to
 * the tenant's own site, an absent identity stays absent, and nothing
 * is ever fetched, sent or published from these routes. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import { tenantOwnsUrl } from "../tenants/store.js";
import {
  JOURNEY_EVENTS_NOTE,
  JOURNEY_EVENT_KINDS,
  type JourneyEventKind,
  journeyEventSummary,
  validateJourneyEventBatch,
  validateJourneyEventSource,
} from "./journey-events.js";
import { getSource, listEvents, listSources, upsertEvent, upsertSource } from "./journey-events-store.js";

export function journeyEventsRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/journey-events/source-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const source = validateJourneyEventSource(ctx.body, actor, at());
      upsertSource(tenant.id, source);
      return { source, note: JOURNEY_EVENTS_NOTE };
    } },

    { path: "/journey-events/source-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const events = listEvents(tenant.id);
      return {
        sources: listSources(tenant.id).map((source) => ({
          ...source,
          eventCount: events.filter((event) => event.sourceId === source.id).length,
        })),
        note: JOURNEY_EVENTS_NOTE,
      };
    } },

    { path: "/journey-events/event-import", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const sourceId = str(ctx.body.sourceId as string);
      if (!sourceId) throw new Error("Source d'événement requise.");
      const source = getSource(tenant.id, sourceId);
      if (!source) throw new Error("Source d'événement introuvable pour ce tenant.");
      /** The whole batch is validated fail-closed before anything is
       * stored — including the tenant scope of every declared page. */
      const events = validateJourneyEventBatch(ctx.body.events, source, actor, at());
      for (const event of events) {
        if (event.pageUrl && !tenantOwnsUrl(tenant, event.pageUrl)) throw new Error(`Page hors périmètre client : ${event.pageUrl}`);
      }
      const stored = listEvents(tenant.id);
      const added: string[] = [];
      const duplicates: Array<{ id: string; dedupKey: string }> = [];
      for (const event of events) {
        const clash = stored.find((other) => other.id !== event.id && other.sourceId === event.sourceId && other.dedupKey !== null && other.dedupKey === event.dedupKey);
        if (clash) { duplicates.push({ id: event.id, dedupKey: event.dedupKey as string }); continue; }
        upsertEvent(tenant.id, event);
        added.push(event.id);
      }
      return { added, duplicates, note: JOURNEY_EVENTS_NOTE };
    } },

    { path: "/journey-events/list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const kind = str(ctx.body.kind as string);
      if (kind && !JOURNEY_EVENT_KINDS.includes(kind as JourneyEventKind)) throw new Error("Type d'événement requis (acquisition, landing, content, form, call, purchase ou retention).");
      const events = listEvents(tenant.id);
      return { events: kind ? events.filter((event) => event.kind === kind) : events, note: JOURNEY_EVENTS_NOTE };
    } },

    { path: "/journey-events/summary", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { summary: journeyEventSummary(listSources(tenant.id), listEvents(tenant.id)), note: JOURNEY_EVENTS_NOTE };
    } },
  ];
}
