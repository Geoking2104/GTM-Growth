/** Durable editorial inventory storage (G04.01), in the shared operations
 * sqlite store, mirroring the G03.01–G03.07 stores.
 *
 * One bounded table per tenant: editorial items, idempotent per item id —
 * an item can always be corrected in place at its current stage, and its
 * stageHistory audit trail is the source of truth for how far it travelled.
 * Retention is bounded per tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { EDITORIAL_ITEMS_KEPT, type EditorialItem } from "./editorial-lifecycle.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec("CREATE TABLE IF NOT EXISTS editorial_items (tenant_id TEXT NOT NULL, id TEXT NOT NULL, brand TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));");
}

/** Items: idempotent per id — the same item id updates in place (the current
 * stage, action, owner or links can be corrected), never duplicates. */
export function upsertItem(tenantId: string, item: EditorialItem): EditorialItem {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO editorial_items (tenant_id, id, brand, created_at, payload) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload, brand = excluded.brand")
    .run(tenantId, item.id, item.brand, now(), JSON.stringify(item));
  const kept = (db.prepare("SELECT id FROM editorial_items WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, EDITORIAL_ITEMS_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (kept.length === EDITORIAL_ITEMS_KEPT) {
    db.prepare(`DELETE FROM editorial_items WHERE tenant_id = ? AND id NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
  return item;
}

export function getItem(tenantId: string, id: string): EditorialItem | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM editorial_items WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as EditorialItem : undefined;
}

export function listItems(tenantId: string, filters: { brand?: string | null; stage?: string | null } = {}): EditorialItem[] {
  validateTenant(tenantId);
  ensureSchema();
  const clauses = ["tenant_id = ?"];
  const args: unknown[] = [tenantId];
  if (filters.brand !== undefined && filters.brand !== null) { clauses.push("brand = ?"); args.push(filters.brand); }
  if (filters.stage !== undefined && filters.stage !== null) { clauses.push("payload LIKE ?"); args.push(`%"stage":"${filters.stage}"%`); }
  return (database().prepare(`SELECT payload FROM editorial_items WHERE ${clauses.join(" AND ")} ORDER BY created_at DESC, id DESC`).all(...args) as Row[])
    .map((row) => JSON.parse(row.payload) as EditorialItem);
}

export function deleteItem(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM editorial_items WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}

export function countItems(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM editorial_items WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
