/** Durable journey adapter storage (G05.03), in the shared operations
 * sqlite store, mirroring the G05.01–G05.02 journey stores.
 *
 * Three bounded tables per tenant: adapter qualifications, authorized
 * connections and import runs — each idempotent per id, so a record can be
 * corrected in place, and retention is bounded per tenant. No credential
 * material ever lives here, only the opaque operator-side reference. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import {
  JOURNEY_ADAPTERS_KEPT_CONNECTIONS,
  JOURNEY_ADAPTERS_KEPT_QUALIFICATIONS,
  JOURNEY_ADAPTERS_KEPT_RUNS,
  type JourneyAdapterConnection,
  type JourneyAdapterQualification,
} from "./journey-adapters.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS journey_adapter_qualifications (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS journey_adapter_connections (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS journey_adapter_runs (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(table: "journey_adapter_qualifications" | "journey_adapter_connections" | "journey_adapter_runs", kept: number, tenantId: string, id: string, payload: unknown): void {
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

function list<T>(table: "journey_adapter_qualifications" | "journey_adapter_connections" | "journey_adapter_runs", tenantId: string): T[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare(`SELECT payload FROM ${table} WHERE tenant_id = ? ORDER BY created_at DESC, id DESC`).all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as T);
}

export function upsertQualification(tenantId: string, qualification: JourneyAdapterQualification): JourneyAdapterQualification {
  upsert("journey_adapter_qualifications", JOURNEY_ADAPTERS_KEPT_QUALIFICATIONS, tenantId, qualification.id, qualification);
  return qualification;
}
export function listQualifications(tenantId: string): JourneyAdapterQualification[] {
  return list<JourneyAdapterQualification>("journey_adapter_qualifications", tenantId);
}
export function countQualifications(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_adapter_qualifications WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}

export function upsertConnection(tenantId: string, connection: JourneyAdapterConnection): JourneyAdapterConnection {
  upsert("journey_adapter_connections", JOURNEY_ADAPTERS_KEPT_CONNECTIONS, tenantId, connection.id, connection);
  return connection;
}
export function getConnection(tenantId: string, id: string): JourneyAdapterConnection | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM journey_adapter_connections WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as JourneyAdapterConnection : undefined;
}
export function listConnections(tenantId: string): JourneyAdapterConnection[] {
  return list<JourneyAdapterConnection>("journey_adapter_connections", tenantId);
}
export function countConnections(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_adapter_connections WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
/** Deleting a connection is a real deletion: the row and its credential
 * reference go, together with every import run of that connection. */
export function deleteConnection(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  const runs = list<JourneyAdapterRunRecord>("journey_adapter_runs", tenantId)
    .filter((run) => run.connectionId === id)
    .map((run) => run.id);
  for (const runId of runs) {
    db.prepare("DELETE FROM journey_adapter_runs WHERE tenant_id = ? AND id = ?").run(tenantId, runId);
  }
  return db.prepare("DELETE FROM journey_adapter_connections WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}

export interface JourneyAdapterRunRecord {
  id: string;
  connectionId: string;
  adapterId: string;
  pages: number;
  calls: number;
  pageCursor: string | null;
  retryCount: number;
  requested: number;
  mapped: string[];
  duplicates: Array<{ id: string; dedupKey: string }>;
  ranBy: string;
  ranAt: string;
}

export function upsertRun(tenantId: string, run: JourneyAdapterRunRecord): JourneyAdapterRunRecord {
  upsert("journey_adapter_runs", JOURNEY_ADAPTERS_KEPT_RUNS, tenantId, run.id, run);
  return run;
}
export function getRun(tenantId: string, id: string): JourneyAdapterRunRecord | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM journey_adapter_runs WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as JourneyAdapterRunRecord : undefined;
}
export function listRuns(tenantId: string, connectionId?: string): JourneyAdapterRunRecord[] {
  const runs = list<JourneyAdapterRunRecord>("journey_adapter_runs", tenantId);
  return connectionId ? runs.filter((run) => run.connectionId === connectionId) : runs;
}
export function countRuns(tenantId: string, connectionId?: string): number {
  return listRuns(tenantId, connectionId).length;
}
