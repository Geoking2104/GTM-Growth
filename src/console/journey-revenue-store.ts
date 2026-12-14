/** Durable revenue policy and adjustment storage (G05.05), in the
 * shared operations sqlite store, mirroring the G05.01–G05.04 stores.
 *
 * Two bounded tables per tenant: declared attribution policies and
 * explicit purchase adjustments — each idempotent per id, so a record
 * can be corrected in place, deletable, and retention is bounded per
 * tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import {
  JOURNEY_REVENUE_ADJUSTMENTS_KEPT,
  JOURNEY_REVENUE_POLICIES_KEPT,
  type RevenueAdjustment,
  type RevenuePolicy,
} from "./journey-revenue.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS journey_revenue_policies (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS journey_revenue_adjustments (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(table: "journey_revenue_policies" | "journey_revenue_adjustments", kept: number, tenantId: string, id: string, payload: unknown): void {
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

function list<T>(table: "journey_revenue_policies" | "journey_revenue_adjustments", tenantId: string): T[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare(`SELECT payload FROM ${table} WHERE tenant_id = ? ORDER BY created_at DESC, id DESC`).all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as T);
}

export function upsertPolicy(tenantId: string, policy: RevenuePolicy): RevenuePolicy {
  upsert("journey_revenue_policies", JOURNEY_REVENUE_POLICIES_KEPT, tenantId, policy.id, policy);
  return policy;
}
export function getPolicy(tenantId: string, id: string): RevenuePolicy | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM journey_revenue_policies WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as RevenuePolicy : undefined;
}
export function listPolicies(tenantId: string): RevenuePolicy[] {
  return list<RevenuePolicy>("journey_revenue_policies", tenantId);
}
export function countPolicies(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_revenue_policies WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}

export function upsertAdjustment(tenantId: string, adjustment: RevenueAdjustment): RevenueAdjustment {
  upsert("journey_revenue_adjustments", JOURNEY_REVENUE_ADJUSTMENTS_KEPT, tenantId, adjustment.id, adjustment);
  return adjustment;
}
export function getAdjustment(tenantId: string, id: string): RevenueAdjustment | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM journey_revenue_adjustments WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as RevenueAdjustment : undefined;
}
export function listAdjustments(tenantId: string): RevenueAdjustment[] {
  return list<RevenueAdjustment>("journey_revenue_adjustments", tenantId);
}
export function countAdjustments(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_revenue_adjustments WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
/** Deleting an adjustment is real: a deleted refund or cancellation
 * no longer subtracts anywhere. */
export function deleteAdjustment(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  const result = database().prepare("DELETE FROM journey_revenue_adjustments WHERE tenant_id = ? AND id = ?").run(tenantId, id);
  return result.changes > 0;
}
