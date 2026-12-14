/** Durable connector SDK storage (G09.01), in the shared operations
 * sqlite store, mirroring the G05.01–G05.07 stores.
 *
 * One bounded table per tenant: connector declarations — idempotent per
 * id, so a declaration can be corrected in place, really deletable, and
 * retention is bounded per tenant. Nothing is ever fetched or sent from
 * this store, and no credential is ever stored here. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { CONNECTOR_SDK_KEPT, type ConnectorDeclaration } from "./connector-sdk.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS connector_declarations (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(tenantId: string, id: string, payload: unknown): void {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO connector_declarations (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, id, now(), JSON.stringify(payload));
  const keep = (db.prepare("SELECT id FROM connector_declarations WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, CONNECTOR_SDK_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (keep.length === CONNECTOR_SDK_KEPT) {
    db.prepare(`DELETE FROM connector_declarations WHERE tenant_id = ? AND id NOT IN (${keep.map(() => "?").join(",")})`).run(tenantId, ...keep);
  }
}

function list(tenantId: string): ConnectorDeclaration[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM connector_declarations WHERE tenant_id = ? ORDER BY created_at DESC, id DESC").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as ConnectorDeclaration);
}

function get(tenantId: string, id: string): ConnectorDeclaration | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM connector_declarations WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as ConnectorDeclaration : undefined;
}

function remove(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM connector_declarations WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}

export function upsertDeclaration(tenantId: string, declaration: ConnectorDeclaration): ConnectorDeclaration {
  upsert(tenantId, declaration.id, declaration);
  return declaration;
}
export function getDeclaration(tenantId: string, id: string): ConnectorDeclaration | undefined {
  return get(tenantId, id);
}
export function listDeclarations(tenantId: string): ConnectorDeclaration[] {
  return list(tenantId);
}
export function countDeclarations(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM connector_declarations WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
/** Deleting a declaration is real: the contract goes, the connector's
 * imported events stay with their provenance, as declared. */
export function deleteDeclaration(tenantId: string, id: string): boolean {
  return remove(tenantId, id);
}
