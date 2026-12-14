/** Durable connector admin storage (G09.02), in the shared operations
 * sqlite store, mirroring the G05.01–G09.01 stores.
 *
 * One bounded table per tenant: the admin settings of the declared
 * connectors (the freshness threshold of each connector's imports) —
 * idempotent per id, so a setting can be corrected in place, really
 * deletable, and retention is bounded per tenant. Nothing is ever
 * fetched or sent from this store. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { CONNECTOR_ADMIN_KEPT, type ConnectorAdminSettings } from "./connector-admin.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS connector_admin_settings (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(tenantId: string, id: string, payload: unknown): void {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO connector_admin_settings (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, id, now(), JSON.stringify(payload));
  const keep = (db.prepare("SELECT id FROM connector_admin_settings WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, CONNECTOR_ADMIN_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (keep.length === CONNECTOR_ADMIN_KEPT) {
    db.prepare(`DELETE FROM connector_admin_settings WHERE tenant_id = ? AND id NOT IN (${keep.map(() => "?").join(",")})`).run(tenantId, ...keep);
  }
}

function list(tenantId: string): ConnectorAdminSettings[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM connector_admin_settings WHERE tenant_id = ? ORDER BY created_at DESC, id DESC").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as ConnectorAdminSettings);
}

function get(tenantId: string, id: string): ConnectorAdminSettings | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM connector_admin_settings WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as ConnectorAdminSettings : undefined;
}

function remove(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM connector_admin_settings WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}

export function upsertSettings(tenantId: string, settings: ConnectorAdminSettings): ConnectorAdminSettings {
  upsert(tenantId, settings.id, settings);
  return settings;
}
export function getSettings(tenantId: string, id: string): ConnectorAdminSettings | undefined {
  return get(tenantId, id);
}
export function listSettings(tenantId: string): ConnectorAdminSettings[] {
  return list(tenantId);
}
export function countSettings(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM connector_admin_settings WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
/** Deleting a settings record is real: the connector's freshness verdict
 * returns to unknown, never a guessed default. */
export function deleteSettings(tenantId: string, id: string): boolean {
  return remove(tenantId, id);
}
