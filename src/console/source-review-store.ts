/** Durable source-review storage (G03.04), in the shared operations
 * sqlite store, mirroring the G03.01–G03.03 stores.
 *
 * One review per (tenant, host), user-declared: a competitor domain, a
 * quality label or a note — at least one, never an empty gesture. The own
 * classification never lives here: it comes from the tenant's declared
 * domains at graph time, structurally. Retention is bounded per tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { SOURCE_REVIEWS_KEPT, type SourceReview } from "./citation-graph.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec("CREATE TABLE IF NOT EXISTS source_reviews (tenant_id TEXT NOT NULL, host TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, host));");
}

/** Idempotent: the same host updates its review in place. */
export function upsertSourceReview(tenantId: string, review: SourceReview): SourceReview {
  validateTenant(tenantId);
  ensureSchema();
  database().prepare("INSERT INTO source_reviews (tenant_id, host, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, host) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, review.host, now(), JSON.stringify(review));
  const db = database();
  const kept = (db.prepare("SELECT host FROM source_reviews WHERE tenant_id = ? ORDER BY created_at DESC, host DESC LIMIT ?").all(tenantId, SOURCE_REVIEWS_KEPT) as Array<{ host: string }>).map((row) => row.host);
  if (kept.length === SOURCE_REVIEWS_KEPT) {
    db.prepare(`DELETE FROM source_reviews WHERE tenant_id = ? AND host NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
  return review;
}

export function listSourceReviews(tenantId: string): SourceReview[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM source_reviews WHERE tenant_id = ? ORDER BY host").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as SourceReview);
}

export function deleteSourceReview(tenantId: string, host: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM source_reviews WHERE tenant_id = ? AND host = ?").run(tenantId, host).changes > 0;
}

export function countSourceReviews(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM source_reviews WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
