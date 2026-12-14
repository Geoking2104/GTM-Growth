/** Durable journey event storage (G05.01), in the shared operations
 * sqlite store, mirroring the G03.01–G04.06 stores.
 *
 * Two bounded tables per tenant: declared authorized event sources and
 * dated journey events — each idempotent per id, so a record can be
 * corrected in place, and retention is bounded per tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import {
  JOURNEY_EVENTS_KEPT,
  JOURNEY_EVENT_SOURCES_KEPT,
  type JourneyEvent,
  type JourneyEventSource,
} from "./journey-events.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS journey_event_sources (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS journey_events (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(table: "journey_event_sources" | "journey_events", kept: number, tenantId: string, id: string, payload: unknown): void {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare(`INSERT INTO ${table} (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload`)
    .run(tenantId, id, now(), JSON.stringify(payload));
  const keep = (db.prepare(`SELECT id FROM ${table} WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?`).all(tenantId, kept) as Array<{ id: string }>).map((row) => row.id);
  if (keep.length === kept) {
    db.prepare(`DELETE FROM ${table} WHERE tenant_id = ? AND id NOT IN (${keep.map(() => "?").join(",")})`).run(tenantId, ...keep);
  }
}

function list<T>(table: "journey_event_sources" | "journey_events", tenantId: string): T[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare(`SELECT payload FROM ${table} WHERE tenant_id = ? ORDER BY created_at DESC, id DESC`).all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as T);
}

export function upsertSource(tenantId: string, source: JourneyEventSource): JourneyEventSource {
  upsert("journey_event_sources", JOURNEY_EVENT_SOURCES_KEPT, tenantId, source.id, source);
  return source;
}
export function getSource(tenantId: string, id: string): JourneyEventSource | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM journey_event_sources WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as JourneyEventSource : undefined;
}
export function listSources(tenantId: string): JourneyEventSource[] {
  return list<JourneyEventSource>("journey_event_sources", tenantId);
}
export function countSources(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_event_sources WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}

export function upsertEvent(tenantId: string, event: JourneyEvent): JourneyEvent {
  upsert("journey_events", JOURNEY_EVENTS_KEPT, tenantId, event.id, event);
  return event;
}
export function getEvent(tenantId: string, id: string): JourneyEvent | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM journey_events WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as JourneyEvent : undefined;
}
export function listEvents(tenantId: string): JourneyEvent[] {
  return list<JourneyEvent>("journey_events", tenantId);
}
export function countEvents(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_events WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
