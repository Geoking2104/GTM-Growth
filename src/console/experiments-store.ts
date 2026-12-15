/** Durable experiment storage (G06.01), in the shared operations sqlite
 * store, mirroring the G05.01–G05.07 stores.
 *
 * One bounded table per tenant: experiment drafts and their approvals —
 * idempotent per id, so a record can be corrected in place, deletable, and
 * retention is bounded per tenant. Nothing is ever measured or executed
 * from this store. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { EXPERIMENTS_KEPT, type Experiment } from "./experiments.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS experiments (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(tenantId: string, id: string, payload: unknown): void {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO experiments (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, id, now(), JSON.stringify(payload));
  const keep = (db.prepare("SELECT id FROM experiments WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, EXPERIMENTS_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (keep.length === EXPERIMENTS_KEPT) {
    db.prepare(`DELETE FROM experiments WHERE tenant_id = ? AND id NOT IN (${keep.map(() => "?").join(",")})`).run(tenantId, ...keep);
  }
}

export function upsertExperiment(tenantId: string, experiment: Experiment): Experiment {
  upsert(tenantId, experiment.id, experiment);
  return experiment;
}
export function getExperiment(tenantId: string, id: string): Experiment | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM experiments WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as Experiment : undefined;
}
export function listExperiments(tenantId: string): Experiment[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM experiments WHERE tenant_id = ? ORDER BY created_at DESC, id DESC").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as Experiment);
}
export function countExperiments(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM experiments WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
export function deleteExperiment(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM experiments WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}
