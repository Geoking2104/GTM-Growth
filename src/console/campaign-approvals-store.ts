/** Durable campaign action approvals (G04.03), in the shared operations
 * sqlite store, mirroring the G03.01–G04.02 stores.
 *
 * One bounded table per tenant: campaign approvals, idempotent per unified
 * action ID — approving the same action again corrects the record in place
 * (a new note or approver), never duplicates it. Retention is bounded per
 * tenant. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { CAMPAIGN_APPROVALS_KEPT, type CampaignApproval } from "../actions/campaign-integration.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec("CREATE TABLE IF NOT EXISTS campaign_approvals (tenant_id TEXT NOT NULL, action_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, action_id));");
}

/** Approvals: idempotent per unified action ID — the same action keeps one
 * durable approval record, corrected in place, never duplicated. */
export function upsertApproval(tenantId: string, approval: CampaignApproval): CampaignApproval {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO campaign_approvals (tenant_id, action_id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, action_id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, approval.actionId, now(), JSON.stringify(approval));
  const kept = (db.prepare("SELECT action_id FROM campaign_approvals WHERE tenant_id = ? ORDER BY created_at DESC, action_id DESC LIMIT ?").all(tenantId, CAMPAIGN_APPROVALS_KEPT) as Array<{ action_id: string }>).map((row) => row.action_id);
  if (kept.length === CAMPAIGN_APPROVALS_KEPT) {
    db.prepare(`DELETE FROM campaign_approvals WHERE tenant_id = ? AND action_id NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
  return approval;
}

export function getApproval(tenantId: string, actionId: string): CampaignApproval | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM campaign_approvals WHERE tenant_id = ? AND action_id = ?").get(tenantId, actionId) as Row | undefined;
  return row ? JSON.parse(row.payload) as CampaignApproval : undefined;
}

export function listApprovals(tenantId: string): CampaignApproval[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM campaign_approvals WHERE tenant_id = ? ORDER BY created_at DESC, action_id DESC").all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as CampaignApproval);
}

export function deleteApproval(tenantId: string, actionId: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM campaign_approvals WHERE tenant_id = ? AND action_id = ?").run(tenantId, actionId).changes > 0;
}

export function countApprovals(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM campaign_approvals WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
