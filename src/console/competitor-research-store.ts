/** Competitor Research Studio storage (CR-01): explicit competitor panels,
 * authorized rank-observation imports and retained keyword-gap computations,
 * tenant-scoped, in the shared operations sqlite store.
 *
 * Honesty rules enforced structurally: competitors are only ever declared by
 * a tenant administrator (never inferred from traffic); every panel change
 * creates a new panel version so retained results keep the panel they were
 * computed with; observations only enter through a bounded, user-triggered
 * import (duplicates are reported, never merged); a missing observation is
 * stored as null — the absence of an observation is never a position, never a
 * zero and never a proof of absence. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";

export type Engine = "google" | "bing";
export type Device = "desktop" | "mobile" | "all";
export type Depth = 10 | 20 | 50 | 100;
export type ObservationMethod = "serp-import" | "partner-api" | "manual";
export type GapType = "missing" | "weak" | "strong" | "shared" | "untapped";
export type IntentKind = "discovery" | "comparison" | "transactional" | "navigational";
export type FeasibilityKind = "asset" | "memory" | "none";

export const COMPETITOR_PANELS_MAX = 20;
export const COMPETITORS_MAX = 4;
export const OBSERVATION_IMPORT_MAX = 1000;
export const OBSERVATIONS_MAX = 20000;
export const GAP_RETAINED_MAX = 100;
export const GAP_SAMPLE_MINIMUM_DEFAULT = 30;
export const GAP_METRIC_VERSION = "gap-v1";
export const OBSERVATION_METHODS: readonly ObservationMethod[] = ["serp-import", "partner-api", "manual"];
export const DEPTHS: readonly Depth[] = [10, 20, 50, 100];
export const COMPETITOR_COLOURS = ["#7c3aed", "#ec4899", "#08734c", "#b45309"] as const;

export interface CohortDescriptor {
  engine: Engine;
  market: string;
  locale: string;
  device: Device;
  depth: Depth;
  windowStart: string; // ISO date (YYYY-MM-DD)
  windowEnd: string;
}

export interface CompetitorDomainRow {
  domain: string;
  label: string;
  colour: string;
  addedBy: string | null;
  addedAt: string;
}

export interface CompetitorPanelRow {
  id: string;
  name: string;
  ownDomain: string;
  competitors: CompetitorDomainRow[];
  market: string;
  locale: string;
  engine: Engine;
  device: Device;
  status: "active" | "archived";
  version: number;
  archiveReason: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RankObservationRow {
  observationId: string;
  panelId: string;
  cohort: CohortDescriptor;
  keyword: string;
  norm: string;
  domain: string;
  position: number | null;
  url: string | null;
  observedAt: string;
  method: ObservationMethod;
  provider: string | null;
}

export interface GapComputationRecord {
  computationId: string;
  panelId: string;
  panelVersion: number;
  cohort: CohortDescriptor;
  keywordSetId: string;
  keywordCount: number;
  metricVersion: string;
  computedAt: string;
  payload: unknown;
}

type PayloadRow = { payload: string; created_at: string };

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

function ensureSchema(): void {
  database().exec(`CREATE TABLE IF NOT EXISTS competitor_panels (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));
                   CREATE TABLE IF NOT EXISTS competitor_observations (tenant_id TEXT NOT NULL, observation_id TEXT NOT NULL, panel_id TEXT NOT NULL, cohort_key TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, observation_id));
                   CREATE INDEX IF NOT EXISTS competitor_observations_cohort ON competitor_observations (tenant_id, panel_id, cohort_key);
                   CREATE TABLE IF NOT EXISTS competitor_gap_computations (tenant_id TEXT NOT NULL, computation_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, computation_id));`);
}

/* ---------------- validation (French errors, fail-closed) ---------------- */

/** Normalize a declared public domain: lowercase host, scheme and path
 * stripped. Throws on anything that is not a plain public host. */
export function normalizeDomain(raw: string): string {
  let host = raw.trim().toLowerCase();
  if (host.includes("://")) host = host.slice(host.indexOf("://") + 3);
  host = host.split("/")[0].split("?")[0].split("#")[0].trim().replace(/\.$/, "");
  if (!host) throw new Error("Domaine requis.");
  if (/[^a-z0-9.-]/.test(host)) throw new Error(`Domaine invalide : ${raw}`);
  if (!/^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+\.[a-z]{2,}$/.test(host)) throw new Error(`Domaine invalide : ${raw}`);
  return host;
}

export function normalizeKeyword(raw: string): string {
  return raw.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isoDate = (raw: string): string => {
  if (!DATE_RE.test(raw) || Number.isNaN(Date.parse(raw))) throw new Error(`Date invalide (AAAA-MM-JJ attendu) : ${raw}`);
  return raw;
};

/** Validate and canonicalize one matched cohort. All comparisons live inside
 * a single cohort; anything else is a refusal, never a merge. */
export function validateCohort(input: {
  engine?: unknown; market?: unknown; locale?: unknown; device?: unknown; depth?: unknown; windowStart?: unknown; windowEnd?: unknown;
}): CohortDescriptor {
  const engine = input.engine === "bing" ? "bing" : input.engine === "google" ? "google" : undefined;
  if (!engine) throw new Error("Moteur invalide (google ou bing).");
  const device = input.device === "desktop" ? "desktop" : input.device === "mobile" ? "mobile" : input.device === "all" ? "all" : undefined;
  if (!device) throw new Error("Appareil invalide (desktop, mobile ou all).");
  const depthRaw = typeof input.depth === "number" ? input.depth : Number(input.depth);
  const depth = DEPTHS.find((d) => d === depthRaw);
  if (!depth) throw new Error("Profondeur invalide (10, 20, 50 ou 100).");
  const market = typeof input.market === "string" ? input.market.trim().slice(0, 20) : "";
  const locale = typeof input.locale === "string" ? input.locale.trim().slice(0, 20) : "";
  if (!market || !locale) throw new Error("Marché et langue de la cohorte requis.");
  const windowStart = isoDate(typeof input.windowStart === "string" ? input.windowStart : "");
  const windowEnd = isoDate(typeof input.windowEnd === "string" ? input.windowEnd : "");
  if (windowStart > windowEnd) throw new Error("Fenêtre invalide : la date de début est après la date de fin.");
  return { engine, market, locale, device, depth, windowStart, windowEnd };
}

/** Canonical identity of one matched cohort. */
export function cohortKey(cohort: CohortDescriptor): string {
  return JSON.stringify([cohort.engine, cohort.market, cohort.locale, cohort.device, cohort.depth, cohort.windowStart, cohort.windowEnd]);
}

const cleanName = (name: string): string => {
  const clean = name.trim().replace(/\s+/g, " ");
  if (!clean) throw new Error("Nom de panneau requis.");
  if (clean.length > 120) throw new Error("Nom de panneau trop long (120 caractères maximum).");
  return clean;
};

/* ---------------- competitor panels ---------------- */

function readPanel(tenantId: string, id: string): CompetitorPanelRow {
  ensureSchema();
  const row = database().prepare("SELECT payload FROM competitor_panels WHERE tenant_id = ? AND id = ?").get(tenantId, id) as PayloadRow | undefined;
  if (!row) throw new Error("Panneau de concurrents introuvable.");
  return JSON.parse(row.payload) as CompetitorPanelRow;
}

function writePanel(tenantId: string, panel: CompetitorPanelRow): void {
  database().prepare("INSERT INTO competitor_panels (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, panel.id, panel.createdAt, JSON.stringify(panel));
}

export function createCompetitorPanel(
  tenantId: string,
  input: { name: string; ownDomain: string; market: string; locale: string; engine: Engine; device: Device; createdBy?: string | null },
): CompetitorPanelRow {
  validateTenant(tenantId);
  const name = cleanName(input.name);
  const ownDomain = normalizeDomain(input.ownDomain);
  ensureSchema();
  if (listCompetitorPanels(tenantId, { includeArchived: true }).some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`Un panneau nommé « ${name} » existe déjà.`);
  }
  if (listCompetitorPanels(tenantId, { includeArchived: true }).length >= COMPETITOR_PANELS_MAX) {
    throw new Error(`Limite de ${COMPETITOR_PANELS_MAX} panneaux atteinte.`);
  }
  const at = now();
  const panel: CompetitorPanelRow = {
    id: crypto.randomUUID(), name, ownDomain, competitors: [],
    market: input.market, locale: input.locale, engine: input.engine, device: input.device,
    status: "active", version: 1, archiveReason: null,
    createdBy: input.createdBy ?? null, createdAt: at, updatedAt: at,
  };
  writePanel(tenantId, panel);
  return panel;
}

export function listCompetitorPanels(tenantId: string, options: { includeArchived?: boolean } = {}): CompetitorPanelRow[] {
  validateTenant(tenantId);
  ensureSchema();
  const panels = (database().prepare("SELECT payload FROM competitor_panels WHERE tenant_id = ? ORDER BY created_at, id").all(tenantId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as CompetitorPanelRow);
  return options.includeArchived ? panels : panels.filter((p) => p.status === "active");
}

export function getCompetitorPanel(tenantId: string, id: string): CompetitorPanelRow {
  validateTenant(tenantId);
  return readPanel(tenantId, id);
}

function bumpVersion(panel: CompetitorPanelRow): CompetitorPanelRow {
  // A panel change is a new panel version; retained results keep the version they were computed with.
  return { ...panel, version: panel.version + 1, updatedAt: now() };
}

export function addCompetitorToPanel(
  tenantId: string, panelId: string, input: { domain: string; label?: string | null; colour?: string | null; addedBy?: string | null },
): CompetitorPanelRow {
  validateTenant(tenantId);
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : les concurrents ne peuvent plus être modifiés.");
  const domain = normalizeDomain(input.domain);
  if (domain === panel.ownDomain) throw new Error("Votre propre domaine ne peut pas être un concurrent.");
  if (panel.competitors.some((c) => c.domain === domain)) throw new Error("Ce concurrent est déjà dans le panneau (jamais fusionné).");
  if (panel.competitors.length >= COMPETITORS_MAX) throw new Error(`Limite de ${COMPETITORS_MAX} concurrents par panneau atteinte.`);
  const label = (input.label ?? domain).trim().slice(0, 60) || domain;
  const colour = typeof input.colour === "string" && /^#[0-9a-f]{6}$/.test(input.colour) ? input.colour : COMPETITOR_COLOURS[panel.competitors.length % COMPETITOR_COLOURS.length];
  const updated = bumpVersion(panel);
  updated.competitors = [...panel.competitors, { domain, label, colour, addedBy: input.addedBy ?? null, addedAt: now() }];
  writePanel(tenantId, updated);
  return updated;
}

export function removeCompetitorFromPanel(tenantId: string, panelId: string, domain: string): CompetitorPanelRow {
  validateTenant(tenantId);
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : les concurrents ne peuvent plus être modifiés.");
  const normalized = normalizeDomain(domain);
  if (!panel.competitors.some((c) => c.domain === normalized)) throw new Error("Concurrent introuvable dans le panneau.");
  const updated = bumpVersion(panel);
  updated.competitors = panel.competitors.filter((c) => c.domain !== normalized);
  writePanel(tenantId, updated);
  return updated;
}

/** Soft-delete only: evidence and retained results are kept, the audit trail
 * survives, and the panel can never be silently recomputed. */
export function archiveCompetitorPanel(tenantId: string, panelId: string, reason?: string | null): CompetitorPanelRow {
  validateTenant(tenantId);
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau déjà archivé.");
  const updated = bumpVersion(panel);
  updated.status = "archived";
  updated.archiveReason = typeof reason === "string" && reason.trim() ? reason.trim().slice(0, 300) : null;
  writePanel(tenantId, updated);
  return updated;
}

/* ---------------- authorized observation imports ---------------- */

export interface ObservationInput {
  keyword: string;
  domain: string;
  position?: number | null;
  url?: string | null;
  observedAt: string;
  method: ObservationMethod;
  provider?: string | null;
}

export interface ObservationImportResult {
  added: number;
  /** Same (cohort, keyword, domain, observed date) already retained: reported with the kept evidence, never merged. */
  duplicates: Array<{ keyword: string; domain: string; observedAt: string; keptObservationId: string }>;
  cohort: CohortDescriptor;
  total: number;
}

export function importRankObservations(
  tenantId: string, panelId: string, cohort: CohortDescriptor, rows: ObservationInput[],
): ObservationImportResult {
  validateTenant(tenantId);
  if (!rows.length) throw new Error("Au moins une observation est requise.");
  if (rows.length > OBSERVATION_IMPORT_MAX) throw new Error(`${OBSERVATION_IMPORT_MAX} observations maximum par import.`);
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : aucun nouvel import autorisé.");
  const allowed = new Set([panel.ownDomain, ...panel.competitors.map((c) => c.domain)]);
  ensureSchema();
  const db = database();
  const key = cohortKey(cohort);
  const existing = new Map<string, string>();
  for (const row of db.prepare("SELECT observation_id, payload FROM competitor_observations WHERE tenant_id = ? AND panel_id = ? AND cohort_key = ?").all(tenantId, panelId, key) as Array<{ observation_id: string; payload: string }>) {
    const stored = JSON.parse(row.payload) as RankObservationRow;
    existing.set(`${stored.norm}|${stored.domain}|${stored.observedAt}`, row.observation_id);
  }
  const counted = (db.prepare("SELECT COUNT(*) AS n FROM competitor_observations WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  const insert = db.prepare("INSERT INTO competitor_observations (tenant_id, observation_id, panel_id, cohort_key, created_at, payload) VALUES (?, ?, ?, ?, ?, ?)");
  const result: ObservationImportResult = { added: 0, duplicates: [], cohort, total: existing.size };
  const seen = new Map<string, string>(); // batch-local: dupKey -> kept observationId
  for (const row of rows) {
    const keyword = row.keyword.trim().replace(/\s+/g, " ");
    if (!keyword) throw new Error("Mot-clé requis pour chaque observation.");
    if (keyword.length > 200) throw new Error("Mot-clé trop long (200 caractères maximum).");
    const domain = normalizeDomain(row.domain);
    if (!allowed.has(domain)) throw new Error(`Domaine hors panneau : ${domain}. Seuls le domaine propre et les concurrents déclarés sont comparés.`);
    if (!OBSERVATION_METHODS.includes(row.method)) throw new Error("Méthode d’observation non autorisée (serp-import, partner-api ou manual).");
    const position = row.position === undefined || row.position === null ? null : Number(row.position);
    if (position !== null && (!Number.isFinite(position) || position < 1 || position > 1000 || !Number.isInteger(position))) {
      throw new Error("Position invalide (entier 1 à 1000, ou null : aucune observation).");
    }
    const url = typeof row.url === "string" && row.url.trim() ? row.url.trim().slice(0, 2000) : null;
    if (url) { try { const parsed = new URL(url); if (!["http:", "https:"].includes(parsed.protocol)) throw new Error(); } catch { throw new Error(`URL d’observation invalide : ${url}`); } }
    const observedAt = isoDate(row.observedAt);
    const norm = normalizeKeyword(keyword);
    const provider = typeof row.provider === "string" && row.provider.trim() ? row.provider.trim().slice(0, 100) : null;
    const dupKey = `${norm}|${domain}|${observedAt}`;
    const keptId = existing.get(dupKey) ?? seen.get(dupKey);
    if (keptId) {
      // Same (cohort, keyword, domain, date) retained already or asked twice in
      // this batch: the first row wins, the retry is reported, never merged.
      result.duplicates.push({ keyword, domain, observedAt, keptObservationId: keptId });
      continue;
    }
    if (counted + result.added >= OBSERVATIONS_MAX) throw new Error(`Limite de ${OBSERVATIONS_MAX} observations conservées atteinte.`);
    const observation: RankObservationRow = {
      observationId: crypto.randomUUID(), panelId, cohort,
      keyword, norm, domain, position, url, observedAt, method: row.method, provider,
    };
    insert.run(tenantId, observation.observationId, panelId, key, now(), JSON.stringify(observation));
    existing.set(dupKey, observation.observationId);
    seen.set(dupKey, observation.observationId);
    result.added += 1;
  }
  result.total = existing.size;
  return result;
}

/** Retained observations of one panel for one exact cohort. */
export function listPanelObservations(tenantId: string, panelId: string, cohort: CohortDescriptor): RankObservationRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_observations WHERE tenant_id = ? AND panel_id = ? AND cohort_key = ? ORDER BY created_at, observation_id").all(tenantId, panelId, cohortKey(cohort)) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as RankObservationRow);
}

export interface PanelCohortSummary { cohort: CohortDescriptor; observations: number; lastObservedAt: string }

/** Cohorts with retained observations for one panel, most recent window last. */
export function listPanelCohorts(tenantId: string, panelId: string): PanelCohortSummary[] {
  validateTenant(tenantId);
  ensureSchema();
  const rows = database().prepare("SELECT payload FROM competitor_observations WHERE tenant_id = ? AND panel_id = ?").all(tenantId, panelId) as PayloadRow[];
  const byKey = new Map<string, PanelCohortSummary>();
  for (const row of rows) {
    const stored = JSON.parse(row.payload) as RankObservationRow;
    const key = cohortKey(stored.cohort);
    const entry = byKey.get(key) ?? { cohort: stored.cohort, observations: 0, lastObservedAt: stored.observedAt };
    entry.observations += 1;
    if (stored.observedAt > entry.lastObservedAt) entry.lastObservedAt = stored.observedAt;
    byKey.set(key, entry);
  }
  return [...byKey.values()].sort((a, b) => (a.cohort.windowEnd === b.cohort.windowEnd ? cohortKey(a.cohort).localeCompare(cohortKey(b.cohort)) : a.cohort.windowEnd.localeCompare(b.cohort.windowEnd)));
}

/* ---------------- retained gap computations ---------------- */

export function retainGapComputation(tenantId: string, record: GapComputationRecord): void {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO competitor_gap_computations (tenant_id, computation_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tenant_id, computation_id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, record.computationId, record.panelId, record.computedAt, JSON.stringify(record));
  // Retention is bounded: only the most recent computations are kept.
  const kept = (db.prepare("SELECT computation_id FROM competitor_gap_computations WHERE tenant_id = ? ORDER BY created_at DESC, computation_id").all(tenantId) as Array<{ computation_id: string }>)
    .slice(0, GAP_RETAINED_MAX).map((r) => r.computation_id);
  if (kept.length === GAP_RETAINED_MAX) {
    db.prepare(`DELETE FROM competitor_gap_computations WHERE tenant_id = ? AND computation_id NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
}

export function listGapComputations(tenantId: string, panelId?: string): Array<Omit<GapComputationRecord, "payload">> {
  validateTenant(tenantId);
  ensureSchema();
  const rows = (panelId
    ? database().prepare("SELECT payload FROM competitor_gap_computations WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, computation_id").all(tenantId, panelId) as PayloadRow[]
    : database().prepare("SELECT payload FROM competitor_gap_computations WHERE tenant_id = ? ORDER BY created_at DESC, computation_id").all(tenantId) as PayloadRow[]);
  return rows.map((row) => {
    const stored = JSON.parse(row.payload) as GapComputationRecord;
    return {
      computationId: stored.computationId,
      panelId: stored.panelId,
      panelVersion: stored.panelVersion,
      cohort: stored.cohort,
      keywordSetId: stored.keywordSetId,
      keywordCount: stored.keywordCount,
      metricVersion: stored.metricVersion,
      computedAt: stored.computedAt,
    };
  });
}

export function getGapComputation(tenantId: string, computationId: string): GapComputationRecord {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM competitor_gap_computations WHERE tenant_id = ? AND computation_id = ?").get(tenantId, computationId) as PayloadRow | undefined;
  if (!row) throw new Error("Calcul d’écart introuvable.");
  return JSON.parse(row.payload) as GapComputationRecord;
}
