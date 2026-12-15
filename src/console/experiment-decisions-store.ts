/** Durable experiment decision storage (G06.04), in the shared operations
 * sqlite store, mirroring the G05.01–G06.03 stores.
 *
 * One bounded table per tenant: declared experiment decisions and their
 * recorded learnings — idempotent per id, so a record can be corrected in
 * place, deletable, and retention is bounded per tenant. Nothing is ever
 * fetched, executed or measured from this store. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { EXPERIMENT_DECISIONS_KEPT, type ExperimentDecision } from "./experiment-decisions.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS experiment_decisions (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(tenantId: string, id: string, payload: unknown): void {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO experiment_decisions (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, id, now(), JSON.stringify(payload));
  const keep = (db.prepare("SELECT id FROM experiment_decisions WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, EXPERIMENT_DECISIONS_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (keep.length === EXPERIMENT_DECISIONS_KEPT) {
    db.prepare(`DELETE FROM experiment_decisions WHERE tenant_id = ? AND id NOT IN (${keep.map(() => "?").join(",")})`).run(tenantId, ...keep);
  }
}

export function upsertExperimentDecision(tenantId: string, decision: ExperimentDecision): ExperimentDecision {
  upsert(tenantId, decision.id, decision);
  return decision;
}
export function getExperimentDecision(tenantId: string, id: string): ExperimentDecision | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM experiment_decisions WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as ExperimentDecision : undefined;
}
export function listExperimentDecisions(tenantId: string): ExperimentDecision[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM experiment_decisions WHERE tenant_id = ? ORDER BY created_at DESC, id DESC").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as ExperimentDecision);
}
export function countExperimentDecisions(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM experiment_decisions WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
export function deleteExperimentDecision(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM experiment_decisions WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}
