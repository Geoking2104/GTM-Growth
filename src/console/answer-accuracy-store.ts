/** Durable brand-accuracy storage (G03.06), in the shared operations
 * sqlite store, mirroring the G03.01–G03.05 stores.
 *
 * Three bounded tables per tenant: confirmed product facts (idempotent per
 * fact id — a fact can always be corrected), claim reviews (idempotent per
 * claim key — a false positive can always be corrected) and editorial
 * briefs (idempotent per brief id while still a draft; a decided brief can
 * never be overwritten). Deleting a fact referenced by a review or a brief
 * is refused: the evidence chain stays intact. Retention is bounded per
 * tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { BRIEFS_KEPT, CLAIM_REVIEWS_KEPT, FACTS_KEPT, type ClaimReview, type EditorialBrief, type ProductFact } from "./answer-accuracy.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(`CREATE TABLE IF NOT EXISTS accuracy_facts (tenant_id TEXT NOT NULL, id TEXT NOT NULL, brand TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));
    CREATE TABLE IF NOT EXISTS accuracy_claim_reviews (tenant_id TEXT NOT NULL, claim_key TEXT NOT NULL, brand TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, claim_key));
    CREATE TABLE IF NOT EXISTS accuracy_briefs (tenant_id TEXT NOT NULL, id TEXT NOT NULL, brand TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));`);
}

/** Facts: idempotent per id — the same fact id updates in place (a declared
 * fact can be corrected), never duplicates. */
export function upsertFact(tenantId: string, fact: ProductFact): ProductFact {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO accuracy_facts (tenant_id, id, brand, created_at, payload) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload, brand = excluded.brand")
    .run(tenantId, fact.id, fact.brand, now(), JSON.stringify(fact));
  const kept = (db.prepare("SELECT id FROM accuracy_facts WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, FACTS_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (kept.length === FACTS_KEPT) {
    db.prepare(`DELETE FROM accuracy_facts WHERE tenant_id = ? AND id NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
  return fact;
}

export function listFacts(tenantId: string, filters: { brand?: string | null } = {}): ProductFact[] {
  validateTenant(tenantId);
  ensureSchema();
  const clauses = ["tenant_id = ?"];
  const args: unknown[] = [tenantId];
  if (filters.brand !== undefined && filters.brand !== null) { clauses.push("brand = ?"); args.push(filters.brand); }
  return (database().prepare(`SELECT payload FROM accuracy_facts WHERE ${clauses.join(" AND ")} ORDER BY id`).all(...args) as Row[])
    .map((row) => JSON.parse(row.payload) as ProductFact);
}

/** Deleting a fact referenced by a review or a brief is refused: the
 * evidence chain stays intact, explicitly. */
export function deleteFact(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  const referenced =
    listClaimReviews(tenantId).some((review) => review.factIds.includes(id)) ||
    listBriefs(tenantId).some((brief) => brief.factIds.includes(id));
  if (referenced) throw new Error("Fait référencé par une revue ou un brief : corrigez ou supprimez d'abord la revue concernée.");
  return db.prepare("DELETE FROM accuracy_facts WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}

export function countFacts(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM accuracy_facts WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}

/** Claim reviews: idempotent per claim key — re-reviewing corrects a false
 * positive, never duplicates the review. */
export function upsertClaimReview(tenantId: string, review: ClaimReview): ClaimReview {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO accuracy_claim_reviews (tenant_id, claim_key, brand, created_at, payload) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tenant_id, claim_key) DO UPDATE SET payload = excluded.payload, brand = excluded.brand")
    .run(tenantId, review.claimKey, review.brand, now(), JSON.stringify(review));
  const kept = (db.prepare("SELECT claim_key FROM accuracy_claim_reviews WHERE tenant_id = ? ORDER BY created_at DESC, claim_key DESC LIMIT ?").all(tenantId, CLAIM_REVIEWS_KEPT) as Array<{ claim_key: string }>).map((row) => row.claim_key);
  if (kept.length === CLAIM_REVIEWS_KEPT) {
    db.prepare(`DELETE FROM accuracy_claim_reviews WHERE tenant_id = ? AND claim_key NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
  return review;
}

export function listClaimReviews(tenantId: string, filters: { brand?: string | null } = {}): ClaimReview[] {
  validateTenant(tenantId);
  ensureSchema();
  const clauses = ["tenant_id = ?"];
  const args: unknown[] = [tenantId];
  if (filters.brand !== undefined && filters.brand !== null) { clauses.push("brand = ?"); args.push(filters.brand); }
  return (database().prepare(`SELECT payload FROM accuracy_claim_reviews WHERE ${clauses.join(" AND ")} ORDER BY claim_key`).all(...args) as Row[])
    .map((row) => JSON.parse(row.payload) as ClaimReview);
}

export function countClaimReviews(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM accuracy_claim_reviews WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}

/** Briefs: a draft can be re-drafted in place, but a decided brief
 * (approved or rejected) can never be overwritten — create a new one. */
export function saveBrief(tenantId: string, brief: EditorialBrief): EditorialBrief {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO accuracy_briefs (tenant_id, id, brand, created_at, payload) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload, brand = excluded.brand")
    .run(tenantId, brief.id, brief.brand, now(), JSON.stringify(brief));
  const kept = (db.prepare("SELECT id FROM accuracy_briefs WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, BRIEFS_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (kept.length === BRIEFS_KEPT) {
    db.prepare(`DELETE FROM accuracy_briefs WHERE tenant_id = ? AND id NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
  return brief;
}

export function upsertBriefDraft(tenantId: string, brief: EditorialBrief): EditorialBrief {
  validateTenant(tenantId);
  ensureSchema();
  const existing = getBrief(tenantId, brief.id);
  if (existing && existing.status !== "draft") throw new Error("Un brief déjà approuvé ou rejeté ne peut pas être modifié : créez-en un nouveau.");
  return saveBrief(tenantId, brief);
}

export function getBrief(tenantId: string, id: string): EditorialBrief | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM accuracy_briefs WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as EditorialBrief : undefined;
}

export function listBriefs(tenantId: string, filters: { brand?: string | null; status?: string | null } = {}): EditorialBrief[] {
  validateTenant(tenantId);
  ensureSchema();
  const clauses = ["tenant_id = ?"];
  const args: unknown[] = [tenantId];
  if (filters.brand !== undefined && filters.brand !== null) { clauses.push("brand = ?"); args.push(filters.brand); }
  if (filters.status !== undefined && filters.status !== null) { clauses.push("payload LIKE ?"); args.push(`%"status":"${filters.status}"%`); }
  return (database().prepare(`SELECT payload FROM accuracy_briefs WHERE ${clauses.join(" AND ")} ORDER BY created_at DESC, id DESC`).all(...args) as Row[])
    .map((row) => JSON.parse(row.payload) as EditorialBrief);
}

export function countBriefs(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM accuracy_briefs WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
