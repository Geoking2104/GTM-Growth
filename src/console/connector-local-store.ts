/** Durable local import storage (G09.03), in the shared operations
 * sqlite store, mirroring the G05.01–G09.02 stores.
 *
 * One bounded table per tenant: the local import runs — idempotent per
 * id, so a run can be corrected in place, really deletable, retention
 * bounded per tenant. Deleting a run removes its traceability record
 * only: the imported journey events stay, with their local provenance
 * carried by their dedup key. Nothing is ever fetched or sent from
 * this store. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { CONNECTOR_LOCAL_KEPT_RUNS } from "./connector-local.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS connector_local_runs (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(tenantId: string, id: string, payload: unknown): void {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO connector_local_runs (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, id, now(), JSON.stringify(payload));
  const keep = (db.prepare("SELECT id FROM connector_local_runs WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, CONNECTOR_LOCAL_KEPT_RUNS) as Array<{ id: string }>).map((row) => row.id);
  if (keep.length === CONNECTOR_LOCAL_KEPT_RUNS) {
    db.prepare(`DELETE FROM connector_local_runs WHERE tenant_id = ? AND id NOT IN (${keep.map(() => "?").join(",")})`).run(tenantId, ...keep);
  }
}

function list(tenantId: string): ConnectorLocalRunRecord[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM connector_local_runs WHERE tenant_id = ? ORDER BY created_at DESC, id DESC").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as ConnectorLocalRunRecord);
}

function get(tenantId: string, id: string): ConnectorLocalRunRecord | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM connector_local_runs WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as ConnectorLocalRunRecord : undefined;
}

/** One local import run: the operator's own records page, mapped into
 * the shared journey event store, at a declared cost of zero. */
export interface ConnectorLocalRunRecord {
  id: string;
  adapterId: string;
  sourceId: string;
  requested: number;
  mapped: string[];
  duplicates: Array<{ id: string; dedupKey: string }>;
  costUnits: number;
  importedBy: string;
  importedAt: string;
}

export function upsertRun(tenantId: string, run: ConnectorLocalRunRecord): ConnectorLocalRunRecord {
  upsert(tenantId, run.id, run);
  return run;
}
export function getRun(tenantId: string, id: string): ConnectorLocalRunRecord | undefined {
  return get(tenantId, id);
}
export function listRuns(tenantId: string): ConnectorLocalRunRecord[] {
  return list(tenantId);
}
export function countRuns(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM connector_local_runs WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
/** Deleting a local import run is real: its traceability record goes,
 * the imported events stay with their local provenance. */
export function deleteRun(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM connector_local_runs WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}
