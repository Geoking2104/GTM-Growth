/** Durable journey campaign storage (G05.07), in the shared operations
 * sqlite store, mirroring the G05.01–G05.06 stores.
 *
 * Three bounded tables per tenant: campaign drafts, unsubscribe and
 * suppression controls, and supervised executions — each idempotent per
 * id, so a record can be corrected in place, deletable, and retention is
 * bounded per tenant. Nothing is ever sent from this store. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import {
  JOURNEY_CAMPAIGNS_KEPT,
  JOURNEY_CAMPAIGN_CONTROLS_KEPT,
  JOURNEY_CAMPAIGN_EXECUTIONS_KEPT,
  type JourneyCampaign,
  type JourneyCampaignControl,
  type JourneyCampaignExecution,
} from "./journey-campaigns.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS journey_campaigns (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS journey_campaign_controls (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS journey_campaign_executions (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(table: "journey_campaigns" | "journey_campaign_controls" | "journey_campaign_executions", kept: number, tenantId: string, id: string, payload: unknown): void {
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

function list<T>(table: "journey_campaigns" | "journey_campaign_controls" | "journey_campaign_executions", tenantId: string): T[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare(`SELECT payload FROM ${table} WHERE tenant_id = ? ORDER BY created_at DESC, id DESC`).all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as T);
}

function get<T>(table: "journey_campaigns" | "journey_campaign_controls" | "journey_campaign_executions", tenantId: string, id: string): T | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare(`SELECT payload FROM ${table} WHERE tenant_id = ? AND id = ?`).get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as T : undefined;
}

function remove(table: "journey_campaigns" | "journey_campaign_controls" | "journey_campaign_executions", tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare(`DELETE FROM ${table} WHERE tenant_id = ? AND id = ?`).run(tenantId, id).changes > 0;
}

export function upsertCampaign(tenantId: string, campaign: JourneyCampaign): JourneyCampaign {
  upsert("journey_campaigns", JOURNEY_CAMPAIGNS_KEPT, tenantId, campaign.id, campaign);
  return campaign;
}
export function getCampaign(tenantId: string, id: string): JourneyCampaign | undefined {
  return get<JourneyCampaign>("journey_campaigns", tenantId, id);
}
export function listCampaigns(tenantId: string): JourneyCampaign[] {
  return list<JourneyCampaign>("journey_campaigns", tenantId);
}
export function countCampaigns(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_campaigns WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
/** Deleting a campaign is real: the draft and its execution go together. */
export function deleteCampaign(tenantId: string, id: string): boolean {
  const deleted = remove("journey_campaigns", tenantId, id);
  remove("journey_campaign_executions", tenantId, id);
  return deleted;
}

export function upsertControl(tenantId: string, control: JourneyCampaignControl): JourneyCampaignControl {
  upsert("journey_campaign_controls", JOURNEY_CAMPAIGN_CONTROLS_KEPT, tenantId, control.id, control);
  return control;
}
export function getControl(tenantId: string, id: string): JourneyCampaignControl | undefined {
  return get<JourneyCampaignControl>("journey_campaign_controls", tenantId, id);
}
export function listControls(tenantId: string): JourneyCampaignControl[] {
  return list<JourneyCampaignControl>("journey_campaign_controls", tenantId);
}
export function countControls(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_campaign_controls WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
export function deleteControl(tenantId: string, id: string): boolean {
  return remove("journey_campaign_controls", tenantId, id);
}

export function upsertExecution(tenantId: string, execution: JourneyCampaignExecution): JourneyCampaignExecution {
  upsert("journey_campaign_executions", JOURNEY_CAMPAIGN_EXECUTIONS_KEPT, tenantId, execution.campaignId, execution);
  return execution;
}
export function getExecution(tenantId: string, id: string): JourneyCampaignExecution | undefined {
  return get<JourneyCampaignExecution>("journey_campaign_executions", tenantId, id);
}
export function listExecutions(tenantId: string): JourneyCampaignExecution[] {
  return list<JourneyCampaignExecution>("journey_campaign_executions", tenantId);
}
export function countExecutions(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_campaign_executions WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
export function deleteExecution(tenantId: string, id: string): boolean {
  return remove("journey_campaign_executions", tenantId, id);
}
