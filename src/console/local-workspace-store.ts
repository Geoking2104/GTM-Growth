/** Durable local workspace storage (G04.04), in the shared operations
 * sqlite store, mirroring the G03.01–G04.03 stores.
 *
 * Three bounded tables per tenant: location profiles, dated performance
 * imports and supervised update proposals — each idempotent per id, so a
 * record can be corrected in place while it is still open, and retention is
 * bounded per tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import {
  WORKSPACE_LOCATIONS_KEPT,
  WORKSPACE_PERFORMANCE_KEPT,
  WORKSPACE_UPDATES_KEPT,
  type LocationProfile,
  type PerformanceImport,
  type UpdateProposal,
} from "./local-workspace.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS workspace_locations (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS workspace_performance (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS workspace_updates (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

/** Idempotent upsert with bounded per-tenant retention; the newest records
 * are kept and the oldest are dropped, never silently merged. */
function upsert(table: "workspace_locations" | "workspace_performance" | "workspace_updates", kept: number, tenantId: string, id: string, payload: unknown): void {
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

function list<T>(table: "workspace_locations" | "workspace_performance" | "workspace_updates", tenantId: string): T[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare(`SELECT payload FROM ${table} WHERE tenant_id = ? ORDER BY created_at DESC, id DESC`).all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as T);
}

function get<T>(table: "workspace_locations" | "workspace_performance" | "workspace_updates", tenantId: string, id: string): T | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare(`SELECT payload FROM ${table} WHERE tenant_id = ? AND id = ?`).get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as T : undefined;
}

export function upsertLocation(tenantId: string, profile: LocationProfile): LocationProfile {
  upsert("workspace_locations", WORKSPACE_LOCATIONS_KEPT, tenantId, profile.id, profile);
  return profile;
}
export function getLocation(tenantId: string, id: string): LocationProfile | undefined {
  return get<LocationProfile>("workspace_locations", tenantId, id);
}
export function listLocations(tenantId: string): LocationProfile[] {
  return list<LocationProfile>("workspace_locations", tenantId);
}
export function countLocations(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM workspace_locations WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}

export function upsertPerformance(tenantId: string, performance: PerformanceImport): PerformanceImport {
  upsert("workspace_performance", WORKSPACE_PERFORMANCE_KEPT, tenantId, performance.id, performance);
  return performance;
}
export function getPerformance(tenantId: string, id: string): PerformanceImport | undefined {
  return get<PerformanceImport>("workspace_performance", tenantId, id);
}
export function listPerformance(tenantId: string): PerformanceImport[] {
  return list<PerformanceImport>("workspace_performance", tenantId);
}
export function countPerformance(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM workspace_performance WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}

export function upsertUpdate(tenantId: string, update: UpdateProposal): UpdateProposal {
  upsert("workspace_updates", WORKSPACE_UPDATES_KEPT, tenantId, update.id, update);
  return update;
}
export function getUpdate(tenantId: string, id: string): UpdateProposal | undefined {
  return get<UpdateProposal>("workspace_updates", tenantId, id);
}
export function listUpdates(tenantId: string): UpdateProposal[] {
  return list<UpdateProposal>("workspace_updates", tenantId);
}
export function countUpdates(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM workspace_updates WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
