/** Durable crawler-log and publication storage (G03.07), in the shared
 * operations sqlite store, mirroring the G03.01–G03.06 stores.
 *
 * Two bounded tables per tenant: imported crawler-log entries (idempotent
 * per exact evidence tuple — re-importing the same authorized log line
 * never duplicates the access) and declared publication events (idempotent
 * per publication id). Retention is bounded per tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { LOG_ENTRIES_KEPT, PUBLICATIONS_KEPT, entryKeyOf, type CrawlerLogEntry, type PublicationEvent } from "./crawler-impact.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(`CREATE TABLE IF NOT EXISTS crawler_log_entries (tenant_id TEXT NOT NULL, entry_key TEXT NOT NULL, bot TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, entry_key));
    CREATE TABLE IF NOT EXISTS publications (tenant_id TEXT NOT NULL, id TEXT NOT NULL, brand TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));`);
}

/** Log entries: idempotent per exact evidence tuple — the same authorized
 * log line imported twice is stored once, never a duplicate access. */
export function insertLogEntries(tenantId: string, entries: CrawlerLogEntry[]): { imported: number; deduplicated: number } {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  const statement = db.prepare("INSERT OR IGNORE INTO crawler_log_entries (tenant_id, entry_key, bot, created_at, payload) VALUES (?, ?, ?, ?, ?)");
  const keys = new Set<string>();
  let imported = 0;
  for (const entry of entries) {
    const key = entryKeyOf(entry);
    const duplicate = keys.has(key);
    keys.add(key);
    if (duplicate) continue;
    imported += statement.run(tenantId, key, entry.bot, now(), JSON.stringify(entry)).changes;
  }
  const kept = (db.prepare("SELECT entry_key FROM crawler_log_entries WHERE tenant_id = ? ORDER BY created_at DESC, entry_key DESC LIMIT ?").all(tenantId, LOG_ENTRIES_KEPT) as Array<{ entry_key: string }>).map((row) => row.entry_key);
  if (kept.length === LOG_ENTRIES_KEPT) {
    db.prepare(`DELETE FROM crawler_log_entries WHERE tenant_id = ? AND entry_key NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
  return { imported, deduplicated: entries.length - keys.size };
}

export function listLogEntries(tenantId: string): CrawlerLogEntry[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM crawler_log_entries WHERE tenant_id = ? ORDER BY entry_key").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as CrawlerLogEntry);
}

export function countLogEntries(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM crawler_log_entries WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}

/** Publications: idempotent per id — the same publication id updates in
 * place (a declaration can be corrected), never duplicates. */
export function upsertPublication(tenantId: string, publication: PublicationEvent): PublicationEvent {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO publications (tenant_id, id, brand, created_at, payload) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload, brand = excluded.brand")
    .run(tenantId, publication.id, publication.brand, now(), JSON.stringify(publication));
  const kept = (db.prepare("SELECT id FROM publications WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, PUBLICATIONS_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (kept.length === PUBLICATIONS_KEPT) {
    db.prepare(`DELETE FROM publications WHERE tenant_id = ? AND id NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
  return publication;
}

export function getPublication(tenantId: string, id: string): PublicationEvent | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM publications WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as PublicationEvent : undefined;
}

export function listPublications(tenantId: string, filters: { brand?: string | null } = {}): PublicationEvent[] {
  validateTenant(tenantId);
  ensureSchema();
  const clauses = ["tenant_id = ?"];
  const args: unknown[] = [tenantId];
  if (filters.brand !== undefined && filters.brand !== null) { clauses.push("brand = ?"); args.push(filters.brand); }
  return (database().prepare(`SELECT payload FROM publications WHERE ${clauses.join(" AND ")} ORDER BY created_at DESC, id DESC`).all(...args) as Row[])
    .map((row) => JSON.parse(row.payload) as PublicationEvent);
}

export function deletePublication(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM publications WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}

export function countPublications(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM publications WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
