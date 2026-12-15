/** Durable connector acceptance storage (G09.04), in the shared
 * operations sqlite store, mirroring the G05.01–G09.03 stores.
 *
 * One bounded table per tenant: the recorded acceptances per adapter —
 * idempotent per id, so an acceptance can be corrected in place, really
 * deletable, retention bounded per tenant. Nothing is ever fetched or
 * sent from this store. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { CONNECTOR_ACCEPTANCE_KEPT, type ConnectorAcceptance } from "./connector-acceptance.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS connector_acceptances (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(tenantId: string, id: string, payload: unknown): void {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO connector_acceptances (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, id, now(), JSON.stringify(payload));
  const keep = (db.prepare("SELECT id FROM connector_acceptances WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, CONNECTOR_ACCEPTANCE_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (keep.length === CONNECTOR_ACCEPTANCE_KEPT) {
    db.prepare(`DELETE FROM connector_acceptances WHERE tenant_id = ? AND id NOT IN (${keep.map(() => "?").join(",")})`).run(tenantId, ...keep);
  }
}

function list(tenantId: string): ConnectorAcceptance[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM connector_acceptances WHERE tenant_id = ? ORDER BY created_at DESC, id DESC").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as ConnectorAcceptance);
}

function get(tenantId: string, id: string): ConnectorAcceptance | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM connector_acceptances WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as ConnectorAcceptance : undefined;
}

export function upsertAcceptance(tenantId: string, acceptance: ConnectorAcceptance): ConnectorAcceptance {
  upsert(tenantId, acceptance.id, acceptance);
  return acceptance;
}
export function getAcceptance(tenantId: string, id: string): ConnectorAcceptance | undefined {
  return get(tenantId, id);
}
export function listAcceptances(tenantId: string): ConnectorAcceptance[] {
  return list(tenantId);
}
export function countAcceptances(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM connector_acceptances WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
/** Deleting an acceptance is real: the adapter's panel verdict returns to
 * pending (or unqualified), never a guessed default. */
export function deleteAcceptance(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM connector_acceptances WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}
