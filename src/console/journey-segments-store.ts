/** Durable segment rule storage (G05.04), in the shared operations
 * sqlite store, mirroring the G05.01–G05.03 stores.
 *
 * One bounded table per tenant: explicit user-editable segment rules —
 * idempotent per id, so a rule is corrected in place, deletable, and
 * retention is bounded per tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { JOURNEY_SEGMENT_RULES_KEPT, type SegmentRule } from "./journey-segments.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS journey_segment_rules (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

export function upsertRule(tenantId: string, rule: SegmentRule): SegmentRule {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO journey_segment_rules (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, rule.id, now(), JSON.stringify(rule));
  const keep = (db.prepare("SELECT id FROM journey_segment_rules WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, JOURNEY_SEGMENT_RULES_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (keep.length === JOURNEY_SEGMENT_RULES_KEPT) {
    db.prepare(`DELETE FROM journey_segment_rules WHERE tenant_id = ? AND id NOT IN (${keep.map(() => "?").join(",")})`).run(tenantId, ...keep);
  }
  return rule;
}

export function getRule(tenantId: string, id: string): SegmentRule | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM journey_segment_rules WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as SegmentRule : undefined;
}

export function listRules(tenantId: string): SegmentRule[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM journey_segment_rules WHERE tenant_id = ? ORDER BY created_at DESC, id DESC").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as SegmentRule);
}

export function countRules(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_segment_rules WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}

/** Deleting a rule is real: a deleted rule evaluates nowhere. */
export function deleteRule(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  const result = database().prepare("DELETE FROM journey_segment_rules WHERE tenant_id = ? AND id = ?").run(tenantId, id);
  return result.changes > 0;
}
