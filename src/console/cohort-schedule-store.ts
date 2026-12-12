/** Durable engine-qualification and cohort-schedule storage (G03.02), in the
 * shared operations sqlite store, mirroring the G01.01/G03.01 stores.
 *
 * One qualification per (tenant, engine), one schedule per (tenant, cohort,
 * engine). The budget ledger counts every attempted call and its estimated
 * cost per UTC day — attempts included, never bypassed. Run records keep the
 * last 50 per tenant, each carrying the stable cohort metadata snapshot. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import {
  BRAND_NAME_MAX,
  INTERVAL_HOURS_MAX,
  INTERVAL_HOURS_MIN,
  RUN_HISTORY_KEPT,
  SCHEDULE_BRANDS_MAX,
  type CohortEngine,
  type EngineQualification,
} from "./cohort-collection.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string; created_at: string };

function ensureSchema(): void {
  database().exec(`CREATE TABLE IF NOT EXISTS engine_qualifications (tenant_id TEXT NOT NULL, engine TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, engine));
                   CREATE TABLE IF NOT EXISTS cohort_schedules (tenant_id TEXT NOT NULL, cohort_id TEXT NOT NULL, engine TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, cohort_id, engine));
                   CREATE TABLE IF NOT EXISTS engine_budget_ledger (tenant_id TEXT NOT NULL, engine TEXT NOT NULL, day TEXT NOT NULL, calls INTEGER NOT NULL, usd_micros INTEGER NOT NULL, PRIMARY KEY (tenant_id, engine, day));
                   CREATE TABLE IF NOT EXISTS cohort_collection_runs (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));`);
}

/* ---------------- qualifications ---------------- */

export function upsertQualification(tenantId: string, qualification: EngineQualification): EngineQualification {
  validateTenant(tenantId);
  ensureSchema();
  database().prepare("INSERT INTO engine_qualifications (tenant_id, engine, payload) VALUES (?, ?, ?) ON CONFLICT (tenant_id, engine) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, qualification.engine, JSON.stringify(qualification));
  return qualification;
}

export function getQualification(tenantId: string, engine: CohortEngine): EngineQualification | null {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM engine_qualifications WHERE tenant_id = ? AND engine = ?").get(tenantId, engine) as Row | undefined;
  return row ? (JSON.parse(row.payload) as EngineQualification) : null;
}

export function listQualifications(tenantId: string): EngineQualification[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM engine_qualifications WHERE tenant_id = ? ORDER BY engine").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as EngineQualification);
}

export function revokeQualification(tenantId: string, engine: CohortEngine): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM engine_qualifications WHERE tenant_id = ? AND engine = ?").run(tenantId, engine).changes > 0;
}

/* ---------------- schedules ---------------- */

export interface CohortSchedule {
  cohortId: string;
  engine: CohortEngine;
  intervalHours: number;
  /** Brands the collection is measured against (1–5, user-declared). */
  brands: string[];
  /** Saved AI account id, or null for the tenant's server key. */
  accountId: string | null;
  enabled: boolean;
  /** Rotation offset of the cohort prompt window. */
  cursor: number;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const cleanBrands = (raw: unknown): string[] => {
  const items = (Array.isArray(raw) ? raw : []).filter((item): item is string => typeof item === "string");
  if (!items.length || items.length > SCHEDULE_BRANDS_MAX) throw new Error(`Entre 1 et ${SCHEDULE_BRANDS_MAX} marques sont requises.`);
  const brands = items.map((item) => item.trim().replace(/\s+/g, " ")).filter(Boolean);
  if (brands.length !== items.length) throw new Error("Chaque marque doit être un nom non vide.");
  if (brands.some((brand) => brand.length < 3 || brand.length > BRAND_NAME_MAX)) throw new Error(`Chaque marque fait entre 3 et ${BRAND_NAME_MAX} caractères.`);
  if (new Set(brands.map((brand) => brand.toLocaleLowerCase())).size !== brands.length) throw new Error("Les marques doivent être distinctes.");
  return brands;
};

export function saveSchedule(tenantId: string, input: { cohortId: string; engine: CohortEngine; intervalHours: number; brands: unknown; accountId?: string | null }): CohortSchedule {
  validateTenant(tenantId);
  const cohortId = input.cohortId.trim();
  if (!cohortId || cohortId.length > 100) throw new Error("id de cohorte requis.");
  const interval = Math.min(Math.max(Math.round(Number(input.intervalHours) || 0), INTERVAL_HOURS_MIN), INTERVAL_HOURS_MAX);
  if (String(input.intervalHours) === "" || Number.isNaN(Number(input.intervalHours))) throw new Error(`Intervalle requis (${INTERVAL_HOURS_MIN} à ${INTERVAL_HOURS_MAX} heures).`);
  const brands = cleanBrands(input.brands);
  const accountId = typeof input.accountId === "string" && input.accountId.trim() ? input.accountId.trim().slice(0, 100) : null;
  ensureSchema();
  const existing = getSchedule(tenantId, cohortId, input.engine);
  const schedule: CohortSchedule = {
    cohortId,
    engine: input.engine,
    intervalHours: interval,
    brands,
    accountId,
    enabled: true,
    cursor: existing?.cursor ?? 0,
    lastRunAt: existing?.lastRunAt ?? null,
    createdAt: existing?.createdAt ?? now(),
    updatedAt: now(),
  };
  database().prepare("INSERT INTO cohort_schedules (tenant_id, cohort_id, engine, created_at, payload) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tenant_id, cohort_id, engine) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, cohortId, input.engine, schedule.createdAt, JSON.stringify(schedule));
  return schedule;
}

export function getSchedule(tenantId: string, cohortId: string, engine: CohortEngine): CohortSchedule | null {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM cohort_schedules WHERE tenant_id = ? AND cohort_id = ? AND engine = ?").get(tenantId, cohortId, engine) as Row | undefined;
  return row ? (JSON.parse(row.payload) as CohortSchedule) : null;
}

export function listSchedules(tenantId: string): CohortSchedule[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM cohort_schedules WHERE tenant_id = ? ORDER BY created_at, cohort_id, engine").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as CohortSchedule);
}

export function setScheduleEnabled(tenantId: string, cohortId: string, engine: CohortEngine, enabled: boolean): CohortSchedule {
  validateTenant(tenantId);
  const schedule = getSchedule(tenantId, cohortId, engine);
  if (!schedule) throw new Error("Planification introuvable.");
  const updated: CohortSchedule = { ...schedule, enabled, updatedAt: now() };
  database().prepare("UPDATE cohort_schedules SET payload = ? WHERE tenant_id = ? AND cohort_id = ? AND engine = ?")
    .run(JSON.stringify(updated), tenantId, cohortId, engine);
  return updated;
}

export function touchScheduleRun(tenantId: string, cohortId: string, engine: CohortEngine, changes: { lastRunAt: string; cursor: number }): void {
  validateTenant(tenantId);
  const schedule = getSchedule(tenantId, cohortId, engine);
  if (!schedule) return;
  const updated: CohortSchedule = { ...schedule, lastRunAt: changes.lastRunAt, cursor: changes.cursor, updatedAt: now() };
  database().prepare("UPDATE cohort_schedules SET payload = ? WHERE tenant_id = ? AND cohort_id = ? AND engine = ?")
    .run(JSON.stringify(updated), tenantId, cohortId, engine);
}

export function deleteSchedule(tenantId: string, cohortId: string, engine: CohortEngine): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM cohort_schedules WHERE tenant_id = ? AND cohort_id = ? AND engine = ?").run(tenantId, cohortId, engine).changes > 0;
}

/* ---------------- budget ledger ---------------- */

export interface LedgerEntry { calls: number; usdMicros: number }

export function ledgerFor(tenantId: string, engine: CohortEngine, day: string): LedgerEntry {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT calls, usd_micros FROM engine_budget_ledger WHERE tenant_id = ? AND engine = ? AND day = ?").get(tenantId, engine, day) as { calls: number; usd_micros: number } | undefined;
  return { calls: row?.calls ?? 0, usdMicros: row?.usd_micros ?? 0 };
}

/** Every attempted call is counted, successes and failures alike. */
export function recordLedger(tenantId: string, engine: CohortEngine, day: string, calls: number, usdMicros: number): LedgerEntry {
  validateTenant(tenantId);
  ensureSchema();
  database().prepare("INSERT INTO engine_budget_ledger (tenant_id, engine, day, calls, usd_micros) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tenant_id, engine, day) DO UPDATE SET calls = calls + excluded.calls, usd_micros = usd_micros + excluded.usd_micros")
    .run(tenantId, engine, day, calls, usdMicros);
  return ledgerFor(tenantId, engine, day);
}

/* ---------------- run records ---------------- */

export type RunState = "completed" | "partial" | "failed" | "blocked" | "publication-error";

export interface CohortRunRecord {
  id: string;
  engine: CohortEngine;
  /** Stable cohort metadata snapshot (G03.02 acceptance). */
  cohort: {
    cohortId: string;
    cohortName: string;
    offer: string;
    locale: string;
    intent: string;
    objective: string;
  };
  prompts: Array<{ promptId: string; text: string; origin: string; hypothesis: boolean }>;
  plannedCalls: number;
  attempts: number;
  succeeded: number;
  failed: Array<{ promptId: string; text: string; reason: string }>;
  state: RunState;
  blockReason: string | null;
  datasetId: string | null;
  ledgerDay: string;
  startedAt: string;
  finishedAt: string;
}

export function insertRun(tenantId: string, record: CohortRunRecord): CohortRunRecord {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO cohort_collection_runs (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?)").run(tenantId, record.id, record.startedAt, JSON.stringify(record));
  const kept = (db.prepare("SELECT id FROM cohort_collection_runs WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, RUN_HISTORY_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (kept.length === RUN_HISTORY_KEPT) {
    db.prepare(`DELETE FROM cohort_collection_runs WHERE tenant_id = ? AND id NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
  return record;
}

export function listRuns(tenantId: string, limit = RUN_HISTORY_KEPT): CohortRunRecord[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM cohort_collection_runs WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, Math.min(Math.max(limit, 1), RUN_HISTORY_KEPT)) as Row[])
    .map((row) => JSON.parse(row.payload) as CohortRunRecord);
}
