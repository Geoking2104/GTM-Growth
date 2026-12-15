/** Durable saved ROI scenario revision storage (G07.04), in the shared
 * operations sqlite store, mirroring the G05.01–G06.04 stores — with
 * one declared exception: a revision is immutable. Nothing is ever
 * updated in place and an id is never reused: saving again appends the
 * next revision of the same declared scenario, and retention is
 * bounded per tenant. Nothing is ever fetched, executed or measured
 * from this store. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import { ROI_REVISIONS_KEPT, type RoiScenarioRevision, type RoiScenarioRevisionDraft } from "./roi-scenario-revisions.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS roi_scenario_revisions (tenant_id TEXT NOT NULL, id TEXT NOT NULL, scenario_id TEXT NOT NULL, revision INTEGER NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

/** Append the next immutable revision of its declared scenario: the
 * revision number is the next one of the track (never reused after
 * retention), the record is inserted and never updated, and an id
 * already recorded is refused — a change is a new revision, never a
 * rewrite of the recorded one. */
export function saveScenarioRevision(tenantId: string, draft: RoiScenarioRevisionDraft): RoiScenarioRevision {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  if (db.prepare("SELECT payload FROM roi_scenario_revisions WHERE tenant_id = ? AND id = ?").get(tenantId, draft.id)) {
    throw new Error("Révision immuable : cet identifiant est déjà enregistré, une modification est une nouvelle révision.");
  }
  const max = db.prepare("SELECT MAX(revision) AS max FROM roi_scenario_revisions WHERE tenant_id = ? AND scenario_id = ?").get(tenantId, draft.scenarioId) as { max: number | null };
  const revision: RoiScenarioRevision = { ...draft, revision: (max?.max ?? 0) + 1 };
  db.prepare("INSERT INTO roi_scenario_revisions (tenant_id, id, scenario_id, revision, created_at, payload) VALUES (?, ?, ?, ?, ?, ?)")
    .run(tenantId, revision.id, revision.scenarioId, revision.revision, now(), JSON.stringify(revision));
  const keep = (db.prepare("SELECT id FROM roi_scenario_revisions WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(tenantId, ROI_REVISIONS_KEPT) as Array<{ id: string }>).map((row) => row.id);
  if (keep.length === ROI_REVISIONS_KEPT) {
    db.prepare(`DELETE FROM roi_scenario_revisions WHERE tenant_id = ? AND id NOT IN (${keep.map(() => "?").join(",")})`).run(tenantId, ...keep);
  }
  return revision;
}

export function getScenarioRevision(tenantId: string, id: string): RoiScenarioRevision | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM roi_scenario_revisions WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as RoiScenarioRevision : undefined;
}

/** The revisions of one tenant, optionally scoped to one declared
 * scenario, oldest revision first — the recorded order of the
 * declared assumptions, never a ranking. */
export function listScenarioRevisions(tenantId: string, scenarioId?: string): RoiScenarioRevision[] {
  validateTenant(tenantId);
  ensureSchema();
  const rows = scenarioId
    ? database().prepare("SELECT payload FROM roi_scenario_revisions WHERE tenant_id = ? AND scenario_id = ? ORDER BY revision, id").all(tenantId, scenarioId) as Row[]
    : database().prepare("SELECT payload FROM roi_scenario_revisions WHERE tenant_id = ? ORDER BY scenario_id, revision, id").all(tenantId) as Row[];
  return rows.map((row) => JSON.parse(row.payload) as RoiScenarioRevision);
}

export function countScenarioRevisions(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM roi_scenario_revisions WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
