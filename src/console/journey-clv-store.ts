/** Durable CLV cohort storage (G05.06), in the shared operations sqlite
 * store, mirroring the G05.01–G05.05 stores.
 *
 * One bounded table per tenant: declared cohorts — idempotent per id, so
 * a cohort is corrected in place, deletable, and retention is bounded
 * per tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { JOURNEY_CLV_COHORTS_KEPT, type ClvCohort } from "./journey-clv.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS journey_clv_cohorts (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(tenantId: string, cohort: ClvCohort): ClvCohort {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO journey_clv_cohorts (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, cohort.id, now(), JSON.stringify(cohort));
  const keep = (db.prepare("SELECT id FROM journey_clv_cohorts WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, JOURNEY_CLV_COHORTS_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (keep.length === JOURNEY_CLV_COHORTS_KEPT) {
    db.prepare(`DELETE FROM journey_clv_cohorts WHERE tenant_id = ? AND id NOT IN (${keep.map(() => "?").join(",")})`).run(tenantId, ...keep);
  }
  return cohort;
}

function list(tenantId: string): ClvCohort[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM journey_clv_cohorts WHERE tenant_id = ? ORDER BY created_at DESC, id DESC").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as ClvCohort);
}

export function upsertCohort(tenantId: string, cohort: ClvCohort): ClvCohort {
  return upsert(tenantId, cohort);
}
export function getCohort(tenantId: string, id: string): ClvCohort | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM journey_clv_cohorts WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as ClvCohort : undefined;
}
export function listCohorts(tenantId: string): ClvCohort[] {
  return list(tenantId);
}
export function countCohorts(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_clv_cohorts WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
/** Deleting a cohort is real: a deleted cohort is evaluated nowhere. */
export function deleteCohort(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  const result = database().prepare("DELETE FROM journey_clv_cohorts WHERE tenant_id = ? AND id = ?").run(tenantId, id);
  return result.changes > 0;
}
