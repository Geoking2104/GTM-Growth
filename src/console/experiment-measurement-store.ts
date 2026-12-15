/** Durable experiment measurement storage (G06.03), in the shared
 * operations sqlite store, mirroring the G05.01–G06.02 stores.
 *
 * Two bounded tables per tenant: declared measurement plans and their
 * reported results — idempotent per id, so a record can be corrected in
 * place, deletable, and retention is bounded per tenant. Nothing is ever
 * fetched, executed or measured from this store. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { EXPERIMENT_MEASUREMENTS_KEPT, type MeasurementPlan, type MeasurementResult } from "./experiment-measurement.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS measurement_plans (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS measurement_results (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(tenantId: string, table: string, id: string, payload: unknown): void {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare(`INSERT INTO ${table} (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload`)
    .run(tenantId, id, now(), JSON.stringify(payload));
  const keep = (db.prepare(`SELECT id FROM ${table} WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?`).all(tenantId, EXPERIMENT_MEASUREMENTS_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (keep.length === EXPERIMENT_MEASUREMENTS_KEPT) {
    db.prepare(`DELETE FROM ${table} WHERE tenant_id = ? AND id NOT IN (${keep.map(() => "?").join(",")})`).run(tenantId, ...keep);
  }
}

export function upsertMeasurementPlan(tenantId: string, plan: MeasurementPlan): MeasurementPlan {
  upsert(tenantId, "measurement_plans", plan.id, plan);
  return plan;
}
export function getMeasurementPlan(tenantId: string, id: string): MeasurementPlan | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM measurement_plans WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as MeasurementPlan : undefined;
}
export function listMeasurementPlans(tenantId: string): MeasurementPlan[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM measurement_plans WHERE tenant_id = ? ORDER BY created_at DESC, id DESC").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as MeasurementPlan);
}
export function countMeasurementPlans(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM measurement_plans WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
export function deleteMeasurementPlan(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM measurement_plans WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}
export function upsertMeasurementResult(tenantId: string, result: MeasurementResult): MeasurementResult {
  upsert(tenantId, "measurement_results", result.id, result);
  return result;
}
export function getMeasurementResult(tenantId: string, id: string): MeasurementResult | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM measurement_results WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as MeasurementResult : undefined;
}
export function listMeasurementResults(tenantId: string, planId: string): MeasurementResult[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM measurement_results WHERE tenant_id = ? AND json_extract(payload, '$.planId') = ? ORDER BY created_at DESC, id DESC").all(tenantId, planId) as Row[])
    .map((row) => JSON.parse(row.payload) as MeasurementResult);
}
export function countMeasurementResults(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM measurement_results WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
