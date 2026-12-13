/** Durable AEO-content draft storage (G04.02), in the shared operations
 * sqlite store, mirroring the G03.01–G04.01 stores.
 *
 * One bounded table per tenant: content drafts, idempotent per draft id —
 * a draft can always be corrected in place while it stays a draft, and a
 * decided (approved) draft can never be overwritten — create a new one. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { AEO_CONTENT_DRAFTS_KEPT, type AeoContentDraft } from "./aeo-content.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec("CREATE TABLE IF NOT EXISTS aeo_content_drafts (tenant_id TEXT NOT NULL, id TEXT NOT NULL, brand TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));");
}

/** Drafts: an approved draft can always be stored again as decided (the
 * approval save), but a draft can never overwrite an approved one. */
export function saveDraft(tenantId: string, draft: AeoContentDraft): AeoContentDraft {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO aeo_content_drafts (tenant_id, id, brand, created_at, payload) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload, brand = excluded.brand")
    .run(tenantId, draft.id, draft.brand, now(), JSON.stringify(draft));
  const kept = (db.prepare("SELECT id FROM aeo_content_drafts WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, AEO_CONTENT_DRAFTS_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (kept.length === AEO_CONTENT_DRAFTS_KEPT) {
    db.prepare(`DELETE FROM aeo_content_drafts WHERE tenant_id = ? AND id NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
  return draft;
}

export function upsertDraftWhileDraft(tenantId: string, draft: AeoContentDraft): AeoContentDraft {
  validateTenant(tenantId);
  const existing = getDraft(tenantId, draft.id);
  if (existing && existing.status !== "draft") throw new Error("Un brouillon de contenu déjà approuvé ne peut pas être modifié : créez-en un nouveau.");
  return saveDraft(tenantId, draft);
}

export function getDraft(tenantId: string, id: string): AeoContentDraft | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM aeo_content_drafts WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as AeoContentDraft : undefined;
}

export function listDrafts(tenantId: string, filters: { brand?: string | null; type?: string | null; status?: string | null } = {}): AeoContentDraft[] {
  validateTenant(tenantId);
  ensureSchema();
  const clauses = ["tenant_id = ?"];
  const args: unknown[] = [tenantId];
  if (filters.brand !== undefined && filters.brand !== null) { clauses.push("brand = ?"); args.push(filters.brand); }
  if (filters.type !== undefined && filters.type !== null) { clauses.push("payload LIKE ?"); args.push(`%"type":"${filters.type}"%`); }
  if (filters.status !== undefined && filters.status !== null) { clauses.push("payload LIKE ?"); args.push(`%"status":"${filters.status}"%`); }
  return (database().prepare(`SELECT payload FROM aeo_content_drafts WHERE ${clauses.join(" AND ")} ORDER BY created_at DESC, id DESC`).all(...args) as Row[])
    .map((row) => JSON.parse(row.payload) as AeoContentDraft);
}

export function deleteDraft(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM aeo_content_drafts WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}

export function countDrafts(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM aeo_content_drafts WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
