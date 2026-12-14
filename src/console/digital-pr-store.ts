/** Durable digital PR storage (G04.06), in the shared operations sqlite
 * store, mirroring the G03.01–G04.05 stores.
 *
 * Two bounded tables per tenant: evidence-backed prospects and confirmed
 * pitches — each idempotent per id, so a record can be corrected in place,
 * and retention is bounded per tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import {
  PR_PITCHES_KEPT,
  PR_PROSPECTS_KEPT,
  type PrPitch,
  type PrProspect,
} from "./digital-pr.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS pr_prospects (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS pr_pitches (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(table: "pr_prospects" | "pr_pitches", kept: number, tenantId: string, id: string, payload: unknown): void {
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

function list<T>(table: "pr_prospects" | "pr_pitches", tenantId: string): T[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare(`SELECT payload FROM ${table} WHERE tenant_id = ? ORDER BY created_at DESC, id DESC`).all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as T);
}

export function upsertProspect(tenantId: string, prospect: PrProspect): PrProspect {
  upsert("pr_prospects", PR_PROSPECTS_KEPT, tenantId, prospect.id, prospect);
  return prospect;
}
export function getProspect(tenantId: string, id: string): PrProspect | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM pr_prospects WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as PrProspect : undefined;
}
export function listProspects(tenantId: string): PrProspect[] {
  return list<PrProspect>("pr_prospects", tenantId);
}
export function countProspects(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM pr_prospects WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}

export function upsertPitch(tenantId: string, pitch: PrPitch): PrPitch {
  upsert("pr_pitches", PR_PITCHES_KEPT, tenantId, pitch.id, pitch);
  return pitch;
}
export function getPitch(tenantId: string, id: string): PrPitch | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM pr_pitches WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as PrPitch : undefined;
}
export function listPitches(tenantId: string): PrPitch[] {
  return list<PrPitch>("pr_pitches", tenantId);
}
export function countPitches(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM pr_pitches WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
