/** Durable social listening storage (G04.05), in the shared operations
 * sqlite store, mirroring the G03.01–G04.04 stores.
 *
 * Two bounded tables per tenant: listening sources and dated mentions —
 * each idempotent per id, so a record can be corrected in place, and
 * retention is bounded per tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import {
  LISTENING_MENTIONS_KEPT,
  LISTENING_SOURCES_KEPT,
  type ListeningMention,
  type ListeningSource,
} from "./social-listening.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS listening_sources (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS listening_mentions (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(table: "listening_sources" | "listening_mentions", kept: number, tenantId: string, id: string, payload: unknown): void {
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

function list<T>(table: "listening_sources" | "listening_mentions", tenantId: string): T[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare(`SELECT payload FROM ${table} WHERE tenant_id = ? ORDER BY created_at DESC, id DESC`).all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as T);
}

export function upsertSource(tenantId: string, source: ListeningSource): ListeningSource {
  upsert("listening_sources", LISTENING_SOURCES_KEPT, tenantId, source.id, source);
  return source;
}
export function getSource(tenantId: string, id: string): ListeningSource | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM listening_sources WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as ListeningSource : undefined;
}
export function listSources(tenantId: string): ListeningSource[] {
  return list<ListeningSource>("listening_sources", tenantId);
}
export function countSources(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM listening_sources WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}

export function upsertMention(tenantId: string, mention: ListeningMention): ListeningMention {
  upsert("listening_mentions", LISTENING_MENTIONS_KEPT, tenantId, mention.id, mention);
  return mention;
}
export function getMention(tenantId: string, id: string): ListeningMention | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM listening_mentions WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as ListeningMention : undefined;
}
export function listMentions(tenantId: string): ListeningMention[] {
  return list<ListeningMention>("listening_mentions", tenantId);
}
export function countMentions(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM listening_mentions WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
