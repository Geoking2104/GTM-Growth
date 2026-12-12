/** Durable answer-history storage (G03.03), in the shared operations
 * sqlite store, mirroring the G03.01/G03.02 stores.
 *
 * One entry per (tenant, dataset, origin, brand) — the deterministic id is
 * the dataset, origin and brand key, so re-recording a dataset updates its
 * entry instead of duplicating it. Entries keep the versioned metric
 * definitions, the judge version, the explicit denominators, the sample
 * confidence and the stable cohort metadata when the dataset came from a
 * cohort run. Retention is bounded per tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";

export const HISTORY_KEPT = 200;

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

export interface StoredHistoryEntry {
  id: string;
  datasetId: string;
  day: string;
  brand: string;
  origin: { engine: string | null; mode: string | null };
  cohort: unknown;
  sample: { responses: number };
  metrics: unknown;
  confidence: unknown;
  metricsVersion: string;
  judgeVersion: string;
  createdAt: string;
}

function ensureSchema(): void {
  database().exec(`CREATE TABLE IF NOT EXISTS answer_history (tenant_id TEXT NOT NULL, id TEXT NOT NULL, day TEXT NOT NULL, created_at TEXT NOT NULL, brand TEXT NOT NULL, engine TEXT, mode TEXT, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));`);
}

/** Idempotent: the same (dataset, origin, brand) updates in place. */
export function upsertHistoryEntry(tenantId: string, entry: StoredHistoryEntry): StoredHistoryEntry {
  validateTenant(tenantId);
  ensureSchema();
  database().prepare("INSERT INTO answer_history (tenant_id, id, day, created_at, brand, engine, mode, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, entry.id, entry.day, entry.createdAt, entry.brand, entry.origin.engine, entry.origin.mode, JSON.stringify(entry));
  const db = database();
  const kept = (db.prepare("SELECT id FROM answer_history WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, HISTORY_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (kept.length === HISTORY_KEPT) {
    db.prepare(`DELETE FROM answer_history WHERE tenant_id = ? AND id NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
  return entry;
}

export interface HistoryFilters {
  brand?: string | null;
  engine?: string | null;
  mode?: string | null;
  datasetId?: string | null;
  limit?: number;
}

/** Most recent first; brand, engine and mode filter exactly — an engine's
 * API entries are never mixed into another origin's listing. */
export function listHistoryEntries<T extends StoredHistoryEntry>(tenantId: string, filters: HistoryFilters = {}): T[] {
  validateTenant(tenantId);
  ensureSchema();
  const clauses = ["tenant_id = ?"];
  const args: unknown[] = [tenantId];
  if (filters.brand !== undefined && filters.brand !== null) { clauses.push("brand = ?"); args.push(filters.brand); }
  if (filters.engine !== undefined && filters.engine !== null) { clauses.push("engine = ?"); args.push(filters.engine); }
  if (filters.mode !== undefined && filters.mode !== null) { clauses.push("mode = ?"); args.push(filters.mode); }
  if (filters.datasetId !== undefined && filters.datasetId !== null) { clauses.push("id LIKE ?"); args.push(`${filters.datasetId}::%`); }
  const limit = Math.min(Math.max(Number(filters.limit) || 50, 1), HISTORY_KEPT);
  return (database().prepare(`SELECT payload FROM answer_history WHERE ${clauses.join(" AND ")} ORDER BY created_at DESC, id DESC LIMIT ?`).all(...args, limit) as Row[])
    .map((row) => JSON.parse(row.payload) as T);
}

export function countHistoryEntries(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM answer_history WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
