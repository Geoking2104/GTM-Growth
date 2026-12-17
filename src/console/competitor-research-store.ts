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
export type BacklinkVerification = "host-graph" | "confirmed-editorial";
export type BacklinkMethod = "common-crawl" | "import" | "manual";
export type ProspectStatus = "draft" | "approved" | "revoked" | "ignored";
export type GapKind = "keyword" | "backlink";
export type TrafficKind = "measured" | "estimated";
export type TrafficConfidence = "high" | "medium" | "low" | "unknown";
export type TrafficSource = "ga4" | "gsc" | "import" | "manual";
export type AdsMethod = "serp-ad-import" | "google-ads-import" | "manual";
export type PlaMethod = "serp-shopping-import" | "pla-import" | "product-feed-import" | "manual";
export type PlaMode = "product" | "offer";

export const COMPETITOR_PANELS_MAX = 20;
export const COMPETITORS_MAX = 4;
export const OBSERVATION_IMPORT_MAX = 1000;
export const OBSERVATIONS_MAX = 20000;
export const GAP_RETAINED_MAX = 100;
export const GAP_SAMPLE_MINIMUM_DEFAULT = 30;
export const GAP_METRIC_VERSION = "gap-v1";
export const POSITION_TRACKING_METRIC_VERSION = "position-tracking-v2";
export const ATLAS_METRIC_VERSION = "atlas-v1";
export const OBSERVATION_METHODS: readonly ObservationMethod[] = ["serp-import", "partner-api", "manual"];
export const DEPTHS: readonly Depth[] = [10, 20, 50, 100];
export const COMPETITOR_COLOURS = ["#7c3aed", "#ec4899", "#08734c", "#b45309"] as const;
export const BACKLINK_IMPORT_MAX = 2000;
export const BACKLINKS_MAX = 50000;
export const BACKLINK_GAP_METRIC_VERSION = "backlink-gap-v1";
export const BACKLINK_SAMPLE_MINIMUM_DEFAULT = 30;
export const BACKLINK_METHODS: readonly BacklinkMethod[] = ["common-crawl", "import", "manual"];
export const BACKLINK_VERIFICATIONS: readonly BacklinkVerification[] = ["host-graph", "confirmed-editorial"];
export const TRAFFIC_IMPORT_MAX = 200;
export const TRAFFIC_RECORDS_MAX = 5000;
export const TRAFFIC_MARKET_METRIC_VERSION = "traffic-market-v1";
export const TRAFFIC_SOURCES: readonly TrafficSource[] = ["ga4", "gsc", "import", "manual"];
export const TRAFFIC_CONFIDENCES: readonly TrafficConfidence[] = ["high", "medium", "low", "unknown"];
export const MARKET_SIZES_MAX = 100;
export const ADS_IMPORT_MAX = 200;
export const ADS_OBSERVATIONS_MAX = 5000;
export const AD_COPIES_MAX = 5000;
export const AD_SPENDS_MAX = 100;
export const ADS_METRIC_VERSION = "ads-v1";
export const ADS_METHODS: readonly AdsMethod[] = ["serp-ad-import", "google-ads-import", "manual"];
export const PLA_IMPORT_MAX = 200;
export const PLA_OBSERVATIONS_MAX = 5000;
export const PLA_COPIES_MAX = 5000;
export const PLA_METRIC_VERSION = "pla-v1";
export const PLA_METHODS: readonly PlaMethod[] = ["serp-shopping-import", "pla-import", "product-feed-import", "manual"];
export const PLA_MODES: readonly PlaMode[] = ["product", "offer"];
export const TOP_PAGES_METRIC_VERSION = "toppages-v1";
export type CreativeMethod = "manual-file" | "manual-url" | "operator-api";
export type CreativeFormat = "display" | "video" | "social";
export const DISPLAY_METRIC_VERSION = "display-v1";
export const DISPLAY_IMPORT_MAX = 200;
export const DISPLAY_CREATIVES_MAX = 2000;
export const DISPLAY_CLAIMS_MAX = 5000;
export const DISPLAY_FACTS_IMPORT_MAX = 200;
export const DISPLAY_FACTS_MAX = 500;
export type AiEngine = "openai" | "claude" | "mistral" | "grok" | "imported";
export type AiPromptSource = "template-bank" | "local-generator" | "manual";
export type AiPromptStatus = "hypothesis" | "tracked";
export type AiCohortStatus = "hypothesis" | "approved" | "archived";
export type AiHumanReview = "pending" | "confirmed" | "rejected";
export const AI_METRIC_VERSION = "aivisibility-v1";
export const AI_COHORTS_MAX = 20;
export const AI_COHORT_PROMPTS_MAX = 200;
export const AI_PROMPTS_BATCH_MAX = 100;
export const AI_ANSWERS_IMPORT_MAX = 200;
export const AI_ANSWERS_MAX = 5000;
export const AI_MENTIONS_MAX = 10000;
export const AI_BUDGET_DEFAULT = 0;
export const AI_ENGINES: readonly AiEngine[] = ["openai", "claude", "mistral", "grok", "imported"];
export const CREATIVE_METHODS: readonly CreativeMethod[] = ["manual-file", "manual-url", "operator-api"];
export const CREATIVE_FORMATS: readonly CreativeFormat[] = ["display", "video", "social"];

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

export interface BacklinkEdgeRow {
  edgeId: string;
  panelId: string;
  /** Same-method sample identity (e.g. "cc-2026-11"): a backlink comparison
   * only ever lives inside one method cohort. */
  methodCohort: string;
  sourceUrl: string;
  sourceDomain: string;
  targetUrl: string;
  targetDomain: string;
  anchor: string | null;
  follow: boolean | null;
  firstSeen: string;
  lastSeen: string;
  verification: BacklinkVerification;
  method: BacklinkMethod;
  /** The edge is its own evidence: host-graph edge vs confirmed editorial link stays distinguishable. */
  evidenceId: string;
}

export interface BacklinkProspectRow {
  prospectId: string;
  panelId: string;
  methodCohort: string;
  referringDomain: string;
  /** Public page proving the competitor link, always an imported edge's source URL. */
  proofPage: string;
  relevanceText: string;
  rationale: string;
  /** Explicit operator-provided contact, never scraped, never invented. */
  crmContact: string | null;
  status: ProspectStatus;
  reason: string | null;
  /** Durable audit trail: every status change is appended, never rewritten. */
  history: Array<{ at: string; by: string | null; action: "draft" | "approve" | "revoke" | "ignore"; reason: string | null }>;
  draftedBy: string | null;
  approvedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GapComputationRecord {
  computationId: string;
  panelId: string;
  panelVersion: number;
  /** Keyword computations keep their matched cohort; backlink computations
   * carry a method cohort instead and no matched cohort. */
  kind?: GapKind;
  cohort?: CohortDescriptor | null;
  methodCohort?: string | null;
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
                   CREATE TABLE IF NOT EXISTS competitor_gap_computations (tenant_id TEXT NOT NULL, computation_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, computation_id));
                   CREATE TABLE IF NOT EXISTS competitor_backlinks (tenant_id TEXT NOT NULL, edge_id TEXT NOT NULL, panel_id TEXT NOT NULL, method_cohort TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, edge_id));
                   CREATE INDEX IF NOT EXISTS competitor_backlinks_cohort ON competitor_backlinks (tenant_id, panel_id, method_cohort);
                   CREATE TABLE IF NOT EXISTS competitor_backlink_prospects (tenant_id TEXT NOT NULL, prospect_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, prospect_id));
                   CREATE TABLE IF NOT EXISTS competitor_traffic_records (tenant_id TEXT NOT NULL, record_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, record_id));
                   CREATE INDEX IF NOT EXISTS competitor_traffic_records_panel ON competitor_traffic_records (tenant_id, panel_id);
                   CREATE TABLE IF NOT EXISTS competitor_market_sizes (tenant_id TEXT NOT NULL, market_size_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, market_size_id));
                   CREATE TABLE IF NOT EXISTS competitor_ad_observations (tenant_id TEXT NOT NULL, observation_id TEXT NOT NULL, panel_id TEXT NOT NULL, cohort_key TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, observation_id));
                   CREATE INDEX IF NOT EXISTS competitor_ad_observations_panel ON competitor_ad_observations (tenant_id, panel_id);
                   CREATE TABLE IF NOT EXISTS competitor_ad_copies (tenant_id TEXT NOT NULL, copy_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, copy_id));
                   CREATE INDEX IF NOT EXISTS competitor_ad_copies_panel ON competitor_ad_copies (tenant_id, panel_id);
                   CREATE TABLE IF NOT EXISTS competitor_ad_spends (tenant_id TEXT NOT NULL, spend_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, spend_id));
                   CREATE TABLE IF NOT EXISTS competitor_pla_observations (tenant_id TEXT NOT NULL, observation_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, observation_id));
                   CREATE INDEX IF NOT EXISTS competitor_pla_observations_panel ON competitor_pla_observations (tenant_id, panel_id);
                   CREATE TABLE IF NOT EXISTS competitor_pla_copies (tenant_id TEXT NOT NULL, copy_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, copy_id));
                   CREATE INDEX IF NOT EXISTS competitor_pla_copies_panel ON competitor_pla_copies (tenant_id, panel_id);
                   CREATE TABLE IF NOT EXISTS competitor_creatives (tenant_id TEXT NOT NULL, creative_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, creative_id));
                   CREATE INDEX IF NOT EXISTS competitor_creatives_panel ON competitor_creatives (tenant_id, panel_id);
                   CREATE TABLE IF NOT EXISTS competitor_creative_claims (tenant_id TEXT NOT NULL, claim_id TEXT NOT NULL, panel_id TEXT NOT NULL, creative_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, claim_id));
                   CREATE INDEX IF NOT EXISTS competitor_creative_claims_panel ON competitor_creative_claims (tenant_id, panel_id);
                   CREATE TABLE IF NOT EXISTS competitor_confirmed_facts (tenant_id TEXT NOT NULL, fact_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, fact_id));
                   CREATE INDEX IF NOT EXISTS competitor_confirmed_facts_panel ON competitor_confirmed_facts (tenant_id, panel_id);CREATE TABLE IF NOT EXISTS competitor_ai_cohorts (tenant_id TEXT NOT NULL, cohort_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, cohort_id));
                   CREATE INDEX IF NOT EXISTS competitor_ai_cohorts_panel ON competitor_ai_cohorts (tenant_id, panel_id);
                   CREATE TABLE IF NOT EXISTS competitor_ai_answers (tenant_id TEXT NOT NULL, answer_id TEXT NOT NULL, panel_id TEXT NOT NULL, cohort_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, answer_id));
                   CREATE INDEX IF NOT EXISTS competitor_ai_answers_panel ON competitor_ai_answers (tenant_id, panel_id);
                   CREATE TABLE IF NOT EXISTS competitor_ai_mentions (tenant_id TEXT NOT NULL, mention_id TEXT NOT NULL, panel_id TEXT NOT NULL, answer_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, mention_id));
                   CREATE INDEX IF NOT EXISTS competitor_ai_mentions_panel ON competitor_ai_mentions (tenant_id, panel_id);
                   CREATE TABLE IF NOT EXISTS competitor_assistant_answers (tenant_id TEXT NOT NULL, answer_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, answer_id));
                   CREATE INDEX IF NOT EXISTS competitor_assistant_answers_panel ON competitor_assistant_answers (tenant_id, panel_id);
                   CREATE TABLE IF NOT EXISTS competitor_assistant_corrections (tenant_id TEXT NOT NULL, correction_id TEXT NOT NULL, panel_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, correction_id));
                   CREATE INDEX IF NOT EXISTS competitor_assistant_corrections_panel ON competitor_assistant_corrections (tenant_id, panel_id);`);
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
  if (!/^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(host)) throw new Error(`Domaine invalide : ${raw}`);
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

/* ---------------- authorized backlink imports (CR-03) ---------------- */

export interface BacklinkEdgeInput {
  sourceUrl: string;
  targetUrl: string;
  anchor?: string | null;
  follow?: boolean | null;
  firstSeen: string;
  lastSeen?: string;
  verification?: BacklinkVerification;
  method?: BacklinkMethod;
}

export interface BacklinkImportResult {
  added: number;
  /** Same (method cohort, source URL, target URL, anchor) already retained:
   * the first import wins, the retry is reported with the kept edge, never merged. */
  duplicates: Array<{ sourceUrl: string; targetUrl: string; anchor: string | null; keptEdgeId: string }>;
  methodCohort: string;
  total: number;
}

const cleanMethodCohort = (raw: unknown): string => {
  const clean = typeof raw === "string" ? raw.trim().slice(0, 60) : "";
  if (!clean) throw new Error("Cohorte de méthode requise (ex. cc-2026-11) : une comparaison de backlinks vit dans une seule cohorte de méthode.");
  if (/["\\]/.test(clean)) throw new Error("Cohorte de méthode invalide.");
  return clean;
};

const httpUrl = (raw: string, label: string): string => {
  const url = raw.trim().slice(0, 2000);
  if (!url) throw new Error(`${label} requise.`);
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
    return parsed.toString();
  } catch {
    throw new Error(`${label} invalide : ${raw}`);
  }
};

export function importBacklinkEdges(tenantId: string, panelId: string, rawMethodCohort: unknown, rows: BacklinkEdgeInput[]): BacklinkImportResult {
  validateTenant(tenantId);
  if (!rows.length) throw new Error("Au moins une arête de backlink est requise.");
  if (rows.length > BACKLINK_IMPORT_MAX) throw new Error(`${BACKLINK_IMPORT_MAX} arêtes maximum par import.`);
  const methodCohort = cleanMethodCohort(rawMethodCohort);
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : aucun nouvel import autorisé.");
  const allowed = new Set([panel.ownDomain, ...panel.competitors.map((c) => c.domain)]);
  ensureSchema();
  const db = database();
  const existing = new Map<string, string>();
  for (const row of db.prepare("SELECT edge_id, payload FROM competitor_backlinks WHERE tenant_id = ? AND panel_id = ? AND method_cohort = ?").all(tenantId, panelId, methodCohort) as Array<{ edge_id: string; payload: string }>) {
    const stored = JSON.parse(row.payload) as BacklinkEdgeRow;
    existing.set(`${stored.sourceUrl}|${stored.targetUrl}|${stored.anchor ?? ""}`, row.edge_id);
  }
  const counted = (db.prepare("SELECT COUNT(*) AS n FROM competitor_backlinks WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  const insert = db.prepare("INSERT INTO competitor_backlinks (tenant_id, edge_id, panel_id, method_cohort, created_at, payload) VALUES (?, ?, ?, ?, ?, ?)");
  const result: BacklinkImportResult = { added: 0, duplicates: [], methodCohort, total: existing.size };
  const seen = new Map<string, string>(); // batch-local: dupKey -> kept edgeId
  for (const row of rows) {
    const sourceUrl = httpUrl(row.sourceUrl, "URL source");
    const targetUrl = httpUrl(row.targetUrl, "URL cible");
    const sourceDomain = normalizeDomain(sourceUrl);
    const targetDomain = normalizeDomain(targetUrl);
    if (!allowed.has(targetDomain)) throw new Error(`Domaine cible hors panneau : ${targetDomain}. Seuls le domaine propre et les concurrents déclarés sont comparés.`);
    const anchor = typeof row.anchor === "string" && row.anchor.trim() ? row.anchor.trim().slice(0, 200) : null;
    const follow = row.follow === undefined || row.follow === null ? null : Boolean(row.follow);
    const firstSeen = isoDate(row.firstSeen);
    const lastSeen = row.lastSeen === undefined || row.lastSeen === null ? firstSeen : isoDate(row.lastSeen);
    if (lastSeen < firstSeen) throw new Error("Fenêtre invalide : lastSeen est avant firstSeen.");
    const verification = row.verification === undefined || row.verification === null ? "host-graph" : row.verification;
    if (!BACKLINK_VERIFICATIONS.includes(verification)) throw new Error("Vérification invalide (host-graph ou confirmed-editorial) : une arête de graphe d’hôtes n’est pas un lien éditorial confirmé.");
    const method = row.method === undefined || row.method === null ? "import" : row.method;
    if (!BACKLINK_METHODS.includes(method)) throw new Error("Méthode d’import invalide (common-crawl, import ou manual).");
    const dupKey = `${sourceUrl}|${targetUrl}|${anchor ?? ""}`;
    const keptId = existing.get(dupKey) ?? seen.get(dupKey);
    if (keptId) {
      // Same (cohort, source, target, anchor) retained already or asked twice in
      // this batch: the first row wins with its firstSeen, the retry is reported, never merged.
      result.duplicates.push({ sourceUrl, targetUrl, anchor, keptEdgeId: keptId });
      continue;
    }
    if (counted + result.added >= BACKLINKS_MAX) throw new Error(`Limite de ${BACKLINKS_MAX} arêtes conservées atteinte.`);
    const edge: BacklinkEdgeRow = {
      edgeId: crypto.randomUUID(), panelId, methodCohort,
      sourceUrl, sourceDomain, targetUrl, targetDomain,
      anchor, follow, firstSeen, lastSeen, verification, method,
      evidenceId: "",
    };
    edge.evidenceId = edge.edgeId; // the edge is its own evidence
    insert.run(tenantId, edge.edgeId, panelId, methodCohort, now(), JSON.stringify(edge));
    existing.set(dupKey, edge.edgeId);
    seen.set(dupKey, edge.edgeId);
    result.added += 1;
  }
  result.total = existing.size;
  return result;
}

/** Retained backlink edges of one panel for one method cohort. */
export function listPanelBacklinks(tenantId: string, panelId: string, methodCohort: string): BacklinkEdgeRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_backlinks WHERE tenant_id = ? AND panel_id = ? AND method_cohort = ? ORDER BY created_at, edge_id").all(tenantId, panelId, methodCohort) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as BacklinkEdgeRow);
}

export interface PanelMethodCohortSummary { methodCohort: string; edges: number; lastSeen: string }

/** Method cohorts with retained backlink edges for one panel, sorted by label
 * (chronological for dated labels like cc-2026-11). */
export function listPanelMethodCohorts(tenantId: string, panelId: string): PanelMethodCohortSummary[] {
  validateTenant(tenantId);
  ensureSchema();
  const rows = database().prepare("SELECT payload FROM competitor_backlinks WHERE tenant_id = ? AND panel_id = ?").all(tenantId, panelId) as PayloadRow[];
  const byCohort = new Map<string, PanelMethodCohortSummary>();
  for (const row of rows) {
    const stored = JSON.parse(row.payload) as BacklinkEdgeRow;
    const entry = byCohort.get(stored.methodCohort) ?? { methodCohort: stored.methodCohort, edges: 0, lastSeen: stored.lastSeen };
    entry.edges += 1;
    if (stored.lastSeen > entry.lastSeen) entry.lastSeen = stored.lastSeen;
    byCohort.set(stored.methodCohort, entry);
  }
  return [...byCohort.values()].sort((a, b) => a.methodCohort.localeCompare(b.methodCohort));
}

/* ---------------- CRM prospect drafts (CR-03) ---------------- */

const readProspects = (tenantId: string, panelId?: string): BacklinkProspectRow[] => {
  ensureSchema();
  const rows = (panelId
    ? database().prepare("SELECT payload FROM competitor_backlink_prospects WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at, prospect_id").all(tenantId, panelId) as PayloadRow[]
    : database().prepare("SELECT payload FROM competitor_backlink_prospects WHERE tenant_id = ? ORDER BY created_at, prospect_id").all(tenantId) as PayloadRow[]);
  return rows.map((row) => JSON.parse(row.payload) as BacklinkProspectRow);
};

export function listBacklinkProspects(tenantId: string, panelId?: string): BacklinkProspectRow[] {
  validateTenant(tenantId);
  return readProspects(tenantId, panelId);
}

export function getBacklinkProspect(tenantId: string, prospectId: string): BacklinkProspectRow {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM competitor_backlink_prospects WHERE tenant_id = ? AND prospect_id = ?").get(tenantId, prospectId) as PayloadRow | undefined;
  if (!row) throw new Error("Prospect introuvable.");
  return JSON.parse(row.payload) as BacklinkProspectRow;
}

function writeProspect(tenantId: string, prospect: BacklinkProspectRow): void {
  database().prepare("INSERT INTO competitor_backlink_prospects (tenant_id, prospect_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tenant_id, prospect_id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, prospect.prospectId, prospect.panelId, prospect.createdAt, JSON.stringify(prospect));
}

/** Draft a CRM prospect for one referring domain. Fail-closed on evidence: the
 * proof page must be the source URL of a retained edge of the same method
 * cohort proving that a declared competitor earns a link there — no prospect
 * without evidence, at most one active draft per prospect. */
export function createBacklinkProspect(
  tenantId: string,
  input: { panelId: string; methodCohort: string; referringDomain: string; proofPage: string; relevanceText: string; rationale: string; crmContact?: string | null; draftedBy?: string | null },
): BacklinkProspectRow {
  validateTenant(tenantId);
  const panel = readPanel(tenantId, input.panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : aucun nouveau prospect.");
  const methodCohort = cleanMethodCohort(input.methodCohort);
  const referringDomain = normalizeDomain(input.referringDomain);
  const competitors = new Set(panel.competitors.map((c) => c.domain));
  const proof = input.proofPage.trim();
  const evidence = listPanelBacklinks(tenantId, input.panelId, methodCohort)
    .find((edge) => edge.sourceDomain === referringDomain && edge.sourceUrl === proof && competitors.has(edge.targetDomain));
  if (!evidence) throw new Error("Page de preuve introuvable dans l’échantillon importé : aucun prospect sans preuve publique d’un lien concurrent.");
  const relevanceText = input.relevanceText.trim().slice(0, 500);
  if (!relevanceText) throw new Error("Texte de pertinence requis : la pertinence est manuelle, jamais devinée.");
  const rationale = input.rationale.trim().slice(0, 1000);
  if (!rationale) throw new Error("Justification requise.");
  const crmContact = typeof input.crmContact === "string" && input.crmContact.trim() ? input.crmContact.trim().slice(0, 200) : null;
  // At most one pitch draft per prospect: an active draft, approval or ignore
  // blocks the key; only a durable revocation frees it for a new draft.
  if (readProspects(tenantId, input.panelId).some((p) => p.methodCohort === methodCohort && p.referringDomain === referringDomain && p.status !== "revoked")) {
    throw new Error("Un prospect actif existe déjà pour ce domaine référent (au plus un brouillon, jamais doublé).");
  }
  const at = now();
  const prospect: BacklinkProspectRow = {
    prospectId: crypto.randomUUID(), panelId: input.panelId, methodCohort, referringDomain,
    proofPage: evidence.sourceUrl, relevanceText, rationale, crmContact,
    status: "draft", reason: null,
    history: [{ at, by: input.draftedBy ?? null, action: "draft", reason: null }],
    draftedBy: input.draftedBy ?? null, approvedBy: null, createdAt: at, updatedAt: at,
  };
  writeProspect(tenantId, prospect);
  return prospect;
}

/** Approve, revoke or ignore a prospect: every transition is appended to the
 * durable history and nothing is ever sent from GTM Growth. */
export function setBacklinkProspectStatus(
  tenantId: string,
  prospectId: string,
  action: "approve" | "revoke" | "ignore",
  input: { by?: string | null; reason?: string | null },
): BacklinkProspectRow {
  validateTenant(tenantId);
  const prospect = getBacklinkProspect(tenantId, prospectId);
  if (action === "approve") {
    if (prospect.status !== "draft") throw new Error("Seul un brouillon peut être approuvé.");
    prospect.status = "approved";
    prospect.approvedBy = input.by ?? null;
  } else {
    if (prospect.status === "revoked" || prospect.status === "ignored") throw new Error(`Prospect déjà ${prospect.status === "revoked" ? "révoqué" : "ignoré"}.`);
    const reason = typeof input.reason === "string" && input.reason.trim() ? input.reason.trim().slice(0, 300) : null;
    if (!reason) throw new Error(action === "revoke" ? "Motif de révocation requis : la révocation est durable avec trace complète." : "Motif d’ignorance requis.");
    prospect.status = action === "revoke" ? "revoked" : "ignored";
    prospect.reason = reason;
  }
  const at = now();
  prospect.history.push({ at, by: input.by ?? null, action, reason: prospect.reason });
  prospect.updatedAt = at;
  writeProspect(tenantId, prospect);
  return prospect;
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

/** Retained computation metadata. `kind` defaults to "keyword": legacy rows
 * and the keyword-gap screens only ever see keyword computations, backlink
 * computations are listed by their own route. */
export function listGapComputations(tenantId: string, panelId?: string, kind: GapKind = "keyword"): Array<Omit<GapComputationRecord, "payload">> {
  validateTenant(tenantId);
  ensureSchema();
  const rows = (panelId
    ? database().prepare("SELECT payload FROM competitor_gap_computations WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, computation_id").all(tenantId, panelId) as PayloadRow[]
    : database().prepare("SELECT payload FROM competitor_gap_computations WHERE tenant_id = ? ORDER BY created_at DESC, computation_id").all(tenantId) as PayloadRow[]);
  return rows
    .map((row) => JSON.parse(row.payload) as GapComputationRecord)
    .filter((stored) => (stored.kind ?? "keyword") === kind)
    .map((stored) => ({
      computationId: stored.computationId,
      panelId: stored.panelId,
      panelVersion: stored.panelVersion,
      kind: stored.kind ?? "keyword",
      cohort: stored.cohort ?? null,
      methodCohort: stored.methodCohort ?? null,
      keywordSetId: stored.keywordSetId,
      keywordCount: stored.keywordCount,
      metricVersion: stored.metricVersion,
      computedAt: stored.computedAt,
    }));
}

export function getGapComputation(tenantId: string, computationId: string): GapComputationRecord {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM competitor_gap_computations WHERE tenant_id = ? AND computation_id = ?").get(tenantId, computationId) as PayloadRow | undefined;
  if (!row) throw new Error("Calcul d’écart introuvable.");
  return JSON.parse(row.payload) as GapComputationRecord;
}

/* ---------------- traffic and market (CR-09) ---------------- */

/** One retained traffic record. A competitor's traffic is only ever an
 * estimate imported by the operator with its method and source: it is never
 * Measured, never scraped, never invented. The record is its own evidence. */
export interface TrafficRecordRow {
  recordId: string;
  panelId: string;
  domain: string;
  kind: TrafficKind;
  periodStart: string;
  periodEnd: string;
  /** Estimate range (low, high): an estimate is never a point value. */
  visitsLow: number | null;
  visitsHigh: number | null;
  /** Point value, only for Measured: never a competitor's traffic. */
  visitsPoint: number | null;
  channels: Record<string, number | null>;
  confidence: TrafficConfidence;
  method: string;
  sampleSize: number | null;
  source: TrafficSource;
  evidenceId: string;
  importedBy: string | null;
  importedAt: string;
}

export interface TrafficRecordInput {
  domain: string;
  kind: TrafficKind;
  periodStart: string;
  periodEnd: string;
  visitsLow?: number | null;
  visitsHigh?: number | null;
  visitsPoint?: number | null;
  channels?: Record<string, number | null>;
  confidence?: TrafficConfidence;
  method?: string;
  sampleSize?: number | null;
  source?: TrafficSource;
}

export interface TrafficImportResult {
  added: number;
  /** Same (domain, period, kind) already retained: the first import wins, the
   * retry is reported with the kept record, never merged. */
  duplicates: Array<{ domain: string; periodStart: string; periodEnd: string; kind: TrafficKind; keptRecordId: string }>;
  total: number;
}

const cleanTrafficNumber = (raw: unknown): number | null => {
  if (raw === undefined || raw === null || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) throw new Error(`Valeur de trafic invalide : ${String(raw)}.`);
  return Math.round(n);
};

/** Authorized, bounded traffic import. Own-domain traffic may be Measured
 * (source GA4, GSC or a manual reading); a competitor's traffic is only ever
 * an Estimate with its method and source — a measured competitor record is
 * refused, never stored. Duplicates are reported, never merged. */
export function importTrafficRecords(tenantId: string, panelId: string, rows: TrafficRecordInput[], importedBy: string | null = null): TrafficImportResult {
  validateTenant(tenantId);
  if (!rows.length) throw new Error("Au moins un relevé de trafic est requis.");
  if (rows.length > TRAFFIC_IMPORT_MAX) throw new Error(`${TRAFFIC_IMPORT_MAX} relevés maximum par import.`);
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : aucun nouvel import autorisé.");
  ensureSchema();
  const db = database();
  const existing = new Map<string, string>();
  for (const row of db.prepare("SELECT record_id, payload FROM competitor_traffic_records WHERE tenant_id = ? AND panel_id = ?").all(tenantId, panelId) as Array<{ record_id: string; payload: string }>) {
    const stored = JSON.parse(row.payload) as TrafficRecordRow;
    existing.set(`${stored.domain}|${stored.periodStart}|${stored.periodEnd}|${stored.kind}`, row.record_id);
  }
  const counted = (db.prepare("SELECT COUNT(*) AS n FROM competitor_traffic_records WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  const insert = db.prepare("INSERT INTO competitor_traffic_records (tenant_id, record_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?)");
  const result: TrafficImportResult = { added: 0, duplicates: [], total: existing.size };
  const seen = new Map<string, string>(); // batch-local: dupKey -> kept recordId
  for (const row of rows) {
    const domain = normalizeDomain(typeof row.domain === "string" ? row.domain : "");
    if (domain !== panel.ownDomain && !panel.competitors.some((c) => c.domain === domain)) {
      throw new Error(`Domaine hors panneau : ${domain}. Seuls le domaine propre et les concurrents déclarés sont comparés.`);
    }
    const kind = row.kind === "measured" ? "measured" : row.kind === "estimated" ? "estimated" : null;
    if (!kind) throw new Error("Nature du relevé invalide (measured ou estimated).");
    if (domain !== panel.ownDomain && kind === "measured") {
      throw new Error("Le trafic d’un concurrent n’est jamais mesuré : seul le domaine propre peut être importé comme mesuré (GA4, GSC ou relevé manuel).");
    }
    const periodStart = isoDate(row.periodStart);
    const periodEnd = isoDate(row.periodEnd);
    if (periodEnd < periodStart) throw new Error("Période invalide : la fin est avant le début.");
    const visitsLow = cleanTrafficNumber(row.visitsLow);
    const visitsHigh = cleanTrafficNumber(row.visitsHigh);
    const visitsPoint = cleanTrafficNumber(row.visitsPoint);
    if (kind === "estimated" && (visitsLow === null || visitsHigh === null)) {
      throw new Error("Une estimation exige une fourchette (visitsLow, visitsHigh) : un concurrent n’a jamais de point de trafic.");
    }
    if (kind === "measured" && visitsPoint === null && (visitsLow === null || visitsHigh === null)) {
      throw new Error("Un relevé mesuré exige une valeur (visitsPoint) ou une fourchette (visitsLow, visitsHigh).");
    }
    if (visitsPoint !== null && kind === "estimated") {
      throw new Error("Un point de trafic n’existe que pour un relevé mesuré du domaine propre.");
    }
    if (visitsLow !== null && visitsHigh !== null && visitsHigh < visitsLow) throw new Error("Fourchette invalide : visitsHigh est avant visitsLow.");
    const channels: Record<string, number | null> = {};
    if (row.channels && typeof row.channels === "object") {
      for (const [rawKey, rawValue] of Object.entries(row.channels)) {
        const key = rawKey.trim().slice(0, 60);
        if (!key) continue;
        channels[key] = rawValue === null || rawValue === undefined ? null : cleanTrafficNumber(rawValue);
      }
    }
    const confidence = TRAFFIC_CONFIDENCES.includes(row.confidence as TrafficConfidence) ? (row.confidence as TrafficConfidence) : kind === "measured" ? "medium" : "low";
    const method = typeof row.method === "string" && row.method.trim() ? row.method.trim().slice(0, 200) : "import";
    const sampleSize = row.sampleSize === undefined || row.sampleSize === null ? null : cleanTrafficNumber(row.sampleSize);
    const source = TRAFFIC_SOURCES.includes(row.source as TrafficSource) ? (row.source as TrafficSource) : "import";
    const dupKey = `${domain}|${periodStart}|${periodEnd}|${kind}`;
    const keptId = existing.get(dupKey) ?? seen.get(dupKey);
    if (keptId) {
      // Same (domain, period, kind) retained already or asked twice in this
      // batch: the first row wins, the retry is reported, never merged.
      result.duplicates.push({ domain, periodStart, periodEnd, kind, keptRecordId: keptId });
      continue;
    }
    if (counted + result.added >= TRAFFIC_RECORDS_MAX) throw new Error(`Limite de ${TRAFFIC_RECORDS_MAX} relevés de trafic conservés atteinte.`);
    const record: TrafficRecordRow = {
      recordId: crypto.randomUUID(), panelId, domain, kind,
      periodStart, periodEnd, visitsLow, visitsHigh, visitsPoint,
      channels, confidence, method, sampleSize, source,
      evidenceId: "", importedBy, importedAt: now(),
    };
    record.evidenceId = record.recordId; // the record is its own evidence
    insert.run(tenantId, record.recordId, panelId, now(), JSON.stringify(record));
    existing.set(dupKey, record.recordId);
    seen.set(dupKey, record.recordId);
    result.added += 1;
  }
  result.total = existing.size;
  return result;
}

/** Retained traffic records of one panel, oldest first (deterministic order). */
export function listTrafficRecords(tenantId: string, panelId: string): TrafficRecordRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_traffic_records WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at, record_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as TrafficRecordRow);
}

/** One operator-imported market size. It never exists computed: only an
 * import with its source and observation date is retained, and the UI shows it
 * as Imported, never as a GTM Growth measurement. */
export interface MarketSizeRow {
  marketSizeId: string;
  panelId: string;
  marketName: string;
  sizeLow: number;
  sizeHigh: number;
  unit: string;
  source: string;
  observedAt: string;
  note: string | null;
  importedBy: string | null;
  importedAt: string;
}

export function importMarketSize(
  tenantId: string,
  input: { panelId: string; marketName?: string; sizeLow: unknown; sizeHigh: unknown; unit?: string; source: string; observedAt?: string; note?: string },
  importedBy: string | null = null,
): MarketSizeRow {
  validateTenant(tenantId);
  const panelId = typeof input.panelId === "string" ? input.panelId.trim() : "";
  if (!panelId) throw new Error("panelId requis.");
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : aucun nouvel import autorisé.");
  const sizeLow = cleanTrafficNumber(input.sizeLow);
  const sizeHigh = cleanTrafficNumber(input.sizeHigh);
  if (sizeLow === null || sizeHigh === null) throw new Error("Taille de marché importée requise en fourchette (sizeLow, sizeHigh).");
  if (sizeHigh < sizeLow) throw new Error("Fourchette de marché invalide : sizeHigh est avant sizeLow.");
  const source = typeof input.source === "string" ? input.source.trim().slice(0, 200) : "";
  if (!source) throw new Error("Source de la taille de marché requise : une taille importée affiche toujours sa source, jamais une invention.");
  ensureSchema();
  const db = database();
  const counted = (db.prepare("SELECT COUNT(*) AS n FROM competitor_market_sizes WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  if (counted >= MARKET_SIZES_MAX) throw new Error(`Limite de ${MARKET_SIZES_MAX} tailles de marché conservées atteinte.`);
  const record: MarketSizeRow = {
    marketSizeId: crypto.randomUUID(), panelId,
    marketName: (typeof input.marketName === "string" && input.marketName.trim() ? input.marketName.trim() : panel.market).slice(0, 100),
    sizeLow, sizeHigh,
    unit: (typeof input.unit === "string" && input.unit.trim() ? input.unit.trim() : "visits").slice(0, 40),
    source,
    observedAt: input.observedAt ? isoDate(input.observedAt) : now().slice(0, 10),
    note: typeof input.note === "string" && input.note.trim() ? input.note.trim().slice(0, 500) : null,
    importedBy, importedAt: now(),
  };
  db.prepare("INSERT INTO competitor_market_sizes (tenant_id, market_size_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?)")
    .run(tenantId, record.marketSizeId, panelId, now(), JSON.stringify(record));
  return record;
}

/** Retained market sizes of one panel, latest import first. */
export function listMarketSizes(tenantId: string, panelId: string): MarketSizeRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_market_sizes WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, market_size_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as MarketSizeRow);
}

/* ---------------- advertising research (CR-11) ---------------- */

/** One retained paid (ad) observation: a competitor's or the own domain's paid
 * keyword, as imported by the operator from a SERP ad sighting, a Google Ads
 * read-only export or a manual ad library reading. Never scraped, never
 * invented: the observation is its own evidence. */
export interface AdObservationRow {
  observationId: string;
  panelId: string;
  domain: string;
  cohort: CohortDescriptor;
  keyword: string;
  norm: string;
  /** Paid position in the ad block (1 to 10): an observed auction slot, never
   * a quality or spend judgement. */
  position: number;
  landingPage: string | null;
  /** The retained ad copy this sighting exposed, when one was imported. */
  adCopyId: string | null;
  observedAt: string;
  method: AdsMethod;
  evidenceId: string;
  importedBy: string | null;
  importedAt: string;
}

/** One retained ad copy, stored verbatim from the import with its source and
 * dates: never rewritten, never paraphrased, no AI rewriting without approval.
 * Sightings are dated evidence, the text never changes. */
export interface AdCopyRow {
  copyId: string;
  panelId: string;
  domain: string;
  headline: string;
  description: string | null;
  displayUrl: string | null;
  landingPage: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  sightings: number;
  method: AdsMethod;
  evidenceId: string;
  importedBy: string | null;
  importedAt: string;
}

/** One operator-imported spend range. Spend is never estimated by GTM Growth:
 * it only ever exists imported, with its source, period and confidence. */
export interface AdSpendRow {
  spendId: string;
  panelId: string;
  domain: string;
  spendLow: number;
  spendHigh: number;
  currency: string;
  periodStart: string;
  periodEnd: string;
  source: string;
  confidence: TrafficConfidence;
  note: string | null;
  importedBy: string | null;
  importedAt: string;
}

export interface AdObservationInput {
  domain: string;
  keyword: string;
  position: unknown;
  landingPage?: string;
  headline?: string;
  description?: string;
  displayUrl?: string;
  observedAt: string;
  method: AdsMethod;
}

export interface AdImportResult {
  added: number;
  /** Same (cohort, keyword, domain, date) retained already or asked twice in
   * this batch: the first row wins, the retry is reported, never merged. */
  duplicates: Array<{ keyword: string; domain: string; observedAt: string; keptObservationId: string }>;
  /** Existing copies seen again: only the sighting dates move, the verbatim
   * text never does. */
  copySightings: Array<{ copyId: string; domain: string; headline: string; firstSeenAt: string; lastSeenAt: string; sightings: number }>;
  copiesAdded: number;
  cohort: CohortDescriptor;
  total: number;
}

/** Authorized, bounded paid observation import. Only declared panel domains are
 * compared; copies are stored verbatim with their source and dates; a re-seen
 * copy gains a sighting, its text is never touched. */
export function importAdObservations(
  tenantId: string, panelId: string, cohort: CohortDescriptor, rows: AdObservationInput[], importedBy: string | null = null,
): AdImportResult {
  validateTenant(tenantId);
  if (!rows.length) throw new Error("Au moins une observation publicitaire est requise.");
  if (rows.length > ADS_IMPORT_MAX) throw new Error(`${ADS_IMPORT_MAX} observations publicitaires maximum par import.`);
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : aucun nouvel import autorisé.");
  const validated = validateCohort(cohort);
  const allowed = new Set([panel.ownDomain, ...panel.competitors.map((c) => c.domain)]);
  ensureSchema();
  const db = database();
  const key = cohortKey(validated);
  const existing = new Map<string, string>();
  for (const row of db.prepare("SELECT observation_id, payload FROM competitor_ad_observations WHERE tenant_id = ? AND panel_id = ? AND cohort_key = ?").all(tenantId, panelId, key) as Array<{ observation_id: string; payload: string }>) {
    const stored = JSON.parse(row.payload) as AdObservationRow;
    existing.set(`${stored.norm}|${stored.domain}|${stored.observedAt}`, row.observation_id);
  }
  const existingCopies = new Map<string, AdCopyRow>();
  for (const row of db.prepare("SELECT payload FROM competitor_ad_copies WHERE tenant_id = ? AND panel_id = ?").all(tenantId, panelId) as PayloadRow[]) {
    const stored = JSON.parse(row.payload) as AdCopyRow;
    existingCopies.set(`${stored.domain}|${stored.headline}|${stored.description ?? ""}|${stored.displayUrl ?? ""}|${stored.landingPage ?? ""}`, stored);
  }
  const observedCount = (db.prepare("SELECT COUNT(*) AS n FROM competitor_ad_observations WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  const copiesCount = (db.prepare("SELECT COUNT(*) AS n FROM competitor_ad_copies WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  const insertObservation = db.prepare("INSERT INTO competitor_ad_observations (tenant_id, observation_id, panel_id, cohort_key, created_at, payload) VALUES (?, ?, ?, ?, ?, ?)");
  const insertCopy = db.prepare("INSERT INTO competitor_ad_copies (tenant_id, copy_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?)");
  const updateCopy = db.prepare("UPDATE competitor_ad_copies SET payload = ? WHERE tenant_id = ? AND copy_id = ?");
  const result: AdImportResult = { added: 0, duplicates: [], copySightings: [], copiesAdded: 0, cohort: validated, total: existing.size };
  const seen = new Map<string, string>(); // batch-local: dupKey -> kept observationId
  const batchCopies = new Map<string, AdCopyRow>();
  for (const row of rows) {
    const keyword = row.keyword.trim().replace(/\s+/g, " ");
    if (!keyword) throw new Error("Mot-clé requis pour chaque observation publicitaire.");
    if (keyword.length > 200) throw new Error("Mot-clé trop long (200 caractères maximum).");
    const domain = normalizeDomain(row.domain);
    if (!allowed.has(domain)) throw new Error(`Domaine hors panneau : ${domain}. Seuls le domaine propre et les concurrents déclarés sont comparés.`);
    if (!ADS_METHODS.includes(row.method)) throw new Error("Méthode publicitaire non autorisée (serp-ad-import, google-ads-import ou manual).");
    const position = Number(row.position);
    if (!Number.isFinite(position) || position < 1 || position > 10 || !Number.isInteger(position)) {
      throw new Error("Position payante invalide (entier 1 à 10 : un emplacement d’enchère observé).");
    }
    const landingPage = typeof row.landingPage === "string" && row.landingPage.trim() ? row.landingPage.trim().slice(0, 2000) : null;
    if (landingPage) { try { const parsed = new URL(landingPage); if (!["http:", "https:"].includes(parsed.protocol)) throw new Error(); } catch { throw new Error(`Page de destination invalide : ${landingPage}`); } }
    const observedAt = isoDate(row.observedAt);
    const norm = normalizeKeyword(keyword);
    // The copy is stored verbatim: any headline present is kept as imported,
    // with its source and dates. No rewriting, ever.
    let adCopyId: string | null = null;
    if (typeof row.headline === "string" && row.headline.trim()) {
      const headline = row.headline.trim().slice(0, 300);
      const description = typeof row.description === "string" && row.description.trim() ? row.description.trim().slice(0, 1000) : null;
      const displayUrl = typeof row.displayUrl === "string" && row.displayUrl.trim() ? row.displayUrl.trim().slice(0, 500) : null;
      const copyKey = `${domain}|${headline}|${description ?? ""}|${displayUrl ?? ""}|${landingPage ?? ""}`;
      const stored = existingCopies.get(copyKey) ?? batchCopies.get(copyKey) ?? null;
      if (stored) {
        stored.firstSeenAt = observedAt < stored.firstSeenAt ? observedAt : stored.firstSeenAt;
        stored.lastSeenAt = observedAt > stored.lastSeenAt ? observedAt : stored.lastSeenAt;
        stored.sightings += 1; // a dated sighting: the verbatim text never moves
        updateCopy.run(JSON.stringify(stored), tenantId, stored.copyId);
        result.copySightings.push({ copyId: stored.copyId, domain, headline, firstSeenAt: stored.firstSeenAt, lastSeenAt: stored.lastSeenAt, sightings: stored.sightings });
        adCopyId = stored.copyId;
      } else {
        if (copiesCount + result.copiesAdded >= AD_COPIES_MAX) throw new Error(`Limite de ${AD_COPIES_MAX} copies publicitaires conservées atteinte.`);
        const copy: AdCopyRow = {
          copyId: crypto.randomUUID(), panelId, domain, headline, description, displayUrl, landingPage,
          firstSeenAt: observedAt, lastSeenAt: observedAt, sightings: 1, method: row.method,
          evidenceId: "", importedBy, importedAt: now(),
        };
        copy.evidenceId = copy.copyId; // the copy is its own evidence
        insertCopy.run(tenantId, copy.copyId, panelId, now(), JSON.stringify(copy));
        batchCopies.set(copyKey, copy);
        result.copiesAdded += 1;
        adCopyId = copy.copyId;
      }
    }
    const dupKey = `${norm}|${domain}|${observedAt}`;
    const keptId = existing.get(dupKey) ?? seen.get(dupKey);
    if (keptId) {
      result.duplicates.push({ keyword, domain, observedAt, keptObservationId: keptId });
      continue;
    }
    if (observedCount + result.added >= ADS_OBSERVATIONS_MAX) throw new Error(`Limite de ${ADS_OBSERVATIONS_MAX} observations publicitaires conservées atteinte.`);
    const observation: AdObservationRow = {
      observationId: crypto.randomUUID(), panelId, cohort: validated,
      keyword, norm, domain, position, landingPage, adCopyId, observedAt, method: row.method,
      evidenceId: "", importedBy, importedAt: now(),
    };
    observation.evidenceId = observation.observationId;
    insertObservation.run(tenantId, observation.observationId, panelId, key, now(), JSON.stringify(observation));
    existing.set(dupKey, observation.observationId);
    seen.set(dupKey, observation.observationId);
    result.added += 1;
  }
  result.total = existing.size;
  return result;
}

/** Retained paid observations of one panel, newest sighting first. */
export function listAdObservations(tenantId: string, panelId: string): AdObservationRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_ad_observations WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, observation_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as AdObservationRow);
}

/** Retained verbatim ad copies of one panel, latest sighting first. */
export function listAdCopies(tenantId: string, panelId: string): AdCopyRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_ad_copies WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, copy_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as AdCopyRow);
}

/** Retained imported spend ranges of one panel, latest import first. */
export function listAdSpends(tenantId: string, panelId: string): AdSpendRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_ad_spends WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, spend_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as AdSpendRow);
}

/** One operator-imported spend range for a panel domain. The spend is never
 * estimated by GTM Growth: an imported range always carries its source, its
 * period and its confidence, or the import is refused. */
export function importAdSpend(
  tenantId: string,
  input: { panelId: string; domain: string; spendLow: unknown; spendHigh: unknown; currency?: string; periodStart: string; periodEnd: string; source: string; confidence?: string; note?: string },
  importedBy: string | null = null,
): AdSpendRow {
  validateTenant(tenantId);
  const panelId = typeof input.panelId === "string" ? input.panelId.trim() : "";
  if (!panelId) throw new Error("panelId requis.");
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : aucun nouvel import autorisé.");
  const allowed = new Set([panel.ownDomain, ...panel.competitors.map((c) => c.domain)]);
  const domain = normalizeDomain(typeof input.domain === "string" ? input.domain : "");
  if (!allowed.has(domain)) throw new Error(`Domaine hors panneau : ${domain}. Seuls le domaine propre et les concurrents déclarés sont comparés.`);
  const spendLow = cleanTrafficNumber(input.spendLow);
  const spendHigh = cleanTrafficNumber(input.spendHigh);
  if (spendLow === null || spendHigh === null) throw new Error("Dépense publicitaire importée requise en fourchette (spendLow, spendHigh) : jamais un point.");
  if (spendHigh < spendLow) throw new Error("Fourchette de dépense invalide : spendHigh est inférieur à spendLow.");
  const source = typeof input.source === "string" ? input.source.trim().slice(0, 200) : "";
  if (!source) throw new Error("Source de la dépense requise : une dépense importée affiche toujours sa source, jamais une estimation.");
  const confidence: TrafficConfidence = TRAFFIC_CONFIDENCES.includes((input.confidence ?? "") as TrafficConfidence) ? ((input.confidence ?? "") as TrafficConfidence) : "low";
  const periodStart = isoDate(input.periodStart);
  const periodEnd = isoDate(input.periodEnd);
  if (periodEnd < periodStart) throw new Error("Période de dépense invalide : periodEnd est avant periodStart.");
  ensureSchema();
  const db = database();
  const counted = (db.prepare("SELECT COUNT(*) AS n FROM competitor_ad_spends WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  if (counted >= AD_SPENDS_MAX) throw new Error(`Limite de ${AD_SPENDS_MAX} dépenses publicitaires conservées atteinte.`);
  const record: AdSpendRow = {
    spendId: crypto.randomUUID(), panelId, domain,
    spendLow, spendHigh,
    currency: (typeof input.currency === "string" && input.currency.trim() ? input.currency.trim() : "EUR").slice(0, 10),
    periodStart, periodEnd, source, confidence,
    note: typeof input.note === "string" && input.note.trim() ? input.note.trim().slice(0, 500) : null,
    importedBy, importedAt: now(),
  };
  db.prepare("INSERT INTO competitor_ad_spends (tenant_id, spend_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?)")
    .run(tenantId, record.spendId, panelId, now(), JSON.stringify(record));
  return record;
}

/** Distinct ad cohorts (fenêtres d'observation) of one panel with their
 * retained observation counts, most recent first. */
export function listAdCohorts(tenantId: string, panelId: string): Array<{ cohort: CohortDescriptor; observations: number }> {
  validateTenant(tenantId);
  ensureSchema();
  const counts = new Map<string, { cohort: CohortDescriptor; observations: number }>();
  for (const row of database().prepare("SELECT payload FROM competitor_ad_observations WHERE tenant_id = ? AND panel_id = ?").all(tenantId, panelId) as PayloadRow[]) {
    const stored = JSON.parse(row.payload) as AdObservationRow;
    const key = cohortKey(stored.cohort);
    const entry = counts.get(key);
    if (entry) entry.observations += 1;
    else counts.set(key, { cohort: stored.cohort, observations: 1 });
  }
  return [...counts.values()].sort((a, b) => b.cohort.windowEnd.localeCompare(a.cohort.windowEnd) || b.cohort.windowStart.localeCompare(a.cohort.windowStart) || a.cohort.windowStart.localeCompare(""));
}

/* ---------------- PLA / shopping research (CR-13) ---------------- */

/** One retained PLA / shopping observation: a product (or an offer, for a
 * service business) sighted at an observed price, for one panel domain. The
 * price is always "Observed on [date] via [source]", never a current price:
 * the observation is its own evidence, nothing is refreshed silently. */
export interface PlaObservationRow {
  observationId: string;
  panelId: string;
  domain: string;
  /** Product or offer name, as observed: never rewritten, never normalised in display. */
  product: string;
  norm: string;
  priceLow: number;
  priceHigh: number;
  currency: string;
  /** The observation date: every displayed price carries it with its source. */
  observedAt: string;
  method: PlaMethod;
  source: string;
  landingPage: string | null;
  category: string | null;
  /** "product" = Shopping PLA, "offer" = Offer Card mapping for a service business: the mapping is explicit, never guessed. */
  mode: PlaMode;
  copyId: string | null;
  evidenceId: string;
  importedBy: string | null;
  importedAt: string;
}

/** One retained PLA copy, stored verbatim from the import with its method and
 * dates: never rewritten, never paraphrased. Sightings are dated evidence, the
 * text never changes. */
export interface PlaCopyRow {
  copyId: string;
  panelId: string;
  domain: string;
  copyText: string;
  landingPage: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  sightings: number;
  method: PlaMethod;
  evidenceId: string;
  importedBy: string | null;
  importedAt: string;
}

export interface PlaObservationInput {
  domain: string;
  product: string;
  priceLow: unknown;
  priceHigh: unknown;
  currency?: string;
  observedAt: string;
  method: PlaMethod;
  source: string;
  landingPage?: string;
  copyText?: string;
  category?: string;
  mode?: string;
}

export interface PlaImportResult {
  added: number;
  duplicates: Array<{ product: string; domain: string; observedAt: string; keptObservationId: string }>;
  copiesAdded: number;
  copySightings: Array<{ domain: string; copyText: string; firstSeenAt: string; lastSeenAt: string; sightings: number }>;
  total: number;
}

/** Bounded operator-triggered PLA import: SERP shopping observations, PLA
 * exports or manual product feed readings. Every row requires its observation
 * date and its source (the price is always "Observed on [date] via [source]"),
 * the price is a range as observed (a point is a range with equal bounds),
 * copies are kept verbatim and only ever gain dated sightings, duplicates
 * (product, domain, date, price) are reported with the kept observation,
 * never merged. */
export function importPlaObservations(
  tenantId: string, panelId: string, rows: PlaObservationInput[], importedBy: string | null = null,
): PlaImportResult {
  validateTenant(tenantId);
  if (!rows.length) throw new Error("Au moins une observation PLA est requise.");
  if (rows.length > PLA_IMPORT_MAX) throw new Error(`${PLA_IMPORT_MAX} observations PLA maximum par import.`);
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : aucun nouvel import autorisé.");
  const allowed = new Set([panel.ownDomain, ...panel.competitors.map((c) => c.domain)]);
  ensureSchema();
  const db = database();
  const existing = new Map<string, string>();
  for (const row of db.prepare("SELECT observation_id, payload FROM competitor_pla_observations WHERE tenant_id = ? AND panel_id = ?").all(tenantId, panelId) as Array<{ observation_id: string; payload: string }>) {
    const stored = JSON.parse(row.payload) as PlaObservationRow;
    existing.set(`${stored.norm}|${stored.domain}|${stored.observedAt}|${stored.priceLow}|${stored.priceHigh}`, row.observation_id);
  }
  const existingCopies = new Map<string, PlaCopyRow>();
  for (const row of db.prepare("SELECT payload FROM competitor_pla_copies WHERE tenant_id = ? AND panel_id = ?").all(tenantId, panelId) as PayloadRow[]) {
    const stored = JSON.parse(row.payload) as PlaCopyRow;
    existingCopies.set(`${stored.domain}|${stored.copyText}|${stored.landingPage ?? ""}`, stored);
  }
  const observedCount = (db.prepare("SELECT COUNT(*) AS n FROM competitor_pla_observations WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  const copiesCount = (db.prepare("SELECT COUNT(*) AS n FROM competitor_pla_copies WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  const insertObservation = db.prepare("INSERT INTO competitor_pla_observations (tenant_id, observation_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?)");
  const insertCopy = db.prepare("INSERT INTO competitor_pla_copies (tenant_id, copy_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?)");
  const updateCopy = db.prepare("UPDATE competitor_pla_copies SET payload = ? WHERE tenant_id = ? AND copy_id = ?");
  const result: PlaImportResult = { added: 0, duplicates: [], copySightings: [], copiesAdded: 0, total: existing.size };
  const seen = new Map<string, string>(); // batch-local: dupKey -> kept observationId
  const batchCopies = new Map<string, PlaCopyRow>();
  for (const row of rows) {
    const product = row.product.trim().replace(/\s+/g, " ");
    if (!product) throw new Error("Produit ou offre requis pour chaque observation PLA.");
    if (product.length > 200) throw new Error("Nom de produit ou d’offre trop long (200 caractères maximum).");
    const domain = normalizeDomain(row.domain);
    if (!allowed.has(domain)) throw new Error(`Domaine hors panneau : ${domain}. Seuls le domaine propre et les concurrents déclarés sont comparés.`);
    if (!PLA_METHODS.includes(row.method)) throw new Error("Méthode PLA non autorisée (serp-shopping-import, pla-import, product-feed-import ou manual).");
    const mode: PlaMode = PLA_MODES.includes((row.mode ?? "") as PlaMode) ? ((row.mode ?? "") as PlaMode) : "product";
    const priceLow = cleanTrafficNumber(row.priceLow);
    const priceHigh = cleanTrafficNumber(row.priceHigh);
    if (priceLow === null || priceHigh === null) throw new Error("Prix observé requis en fourchette (priceLow, priceHigh) : un point est une fourchette à bornes égales.");
    if (priceHigh < priceLow) throw new Error("Fourchette de prix invalide : priceHigh est inférieur à priceLow.");
    const currency = (typeof row.currency === "string" && row.currency.trim() ? row.currency.trim() : "EUR").slice(0, 10);
    const source = typeof row.source === "string" ? row.source.trim().slice(0, 200) : "";
    if (!source) throw new Error("Source requise : un prix PLA est toujours « observé le [date] via [source] », jamais un prix actuel.");
    const observedAt = isoDate(row.observedAt);
    const landingPage = typeof row.landingPage === "string" && row.landingPage.trim() ? row.landingPage.trim().slice(0, 2000) : null;
    if (landingPage) { try { const parsed = new URL(landingPage); if (!["http:", "https:"].includes(parsed.protocol)) throw new Error(); } catch { throw new Error(`Page de destination invalide : ${landingPage}`); } }
    const category = typeof row.category === "string" && row.category.trim() ? row.category.trim().slice(0, 100) : null;
    const norm = normalizeKeyword(product);
    // The copy is stored verbatim: any copy text present is kept as imported,
    // with its method and dates. No rewriting, ever.
    let copyId: string | null = null;
    if (typeof row.copyText === "string" && row.copyText.trim()) {
      const copyText = row.copyText.trim().slice(0, 500);
      const copyKey = `${domain}|${copyText}|${landingPage ?? ""}`;
      const stored = existingCopies.get(copyKey) ?? batchCopies.get(copyKey) ?? null;
      if (stored) {
        stored.firstSeenAt = observedAt < stored.firstSeenAt ? observedAt : stored.firstSeenAt;
        stored.lastSeenAt = observedAt > stored.lastSeenAt ? observedAt : stored.lastSeenAt;
        stored.sightings += 1; // a dated sighting: the verbatim text never moves
        updateCopy.run(JSON.stringify(stored), tenantId, stored.copyId);
        result.copySightings.push({ domain, copyText, firstSeenAt: stored.firstSeenAt, lastSeenAt: stored.lastSeenAt, sightings: stored.sightings });
        copyId = stored.copyId;
      } else {
        if (copiesCount + result.copiesAdded >= PLA_COPIES_MAX) throw new Error(`Limite de ${PLA_COPIES_MAX} copies PLA conservées atteinte.`);
        const copy: PlaCopyRow = {
          copyId: crypto.randomUUID(), panelId, domain, copyText, landingPage,
          firstSeenAt: observedAt, lastSeenAt: observedAt, sightings: 1, method: row.method,
          evidenceId: "", importedBy, importedAt: now(),
        };
        copy.evidenceId = copy.copyId; // the copy is its own evidence
        insertCopy.run(tenantId, copy.copyId, panelId, now(), JSON.stringify(copy));
        batchCopies.set(copyKey, copy);
        result.copiesAdded += 1;
        copyId = copy.copyId;
      }
    }
    const dupKey = `${norm}|${domain}|${observedAt}|${priceLow}|${priceHigh}`;
    const keptId = existing.get(dupKey) ?? seen.get(dupKey);
    if (keptId) {
      result.duplicates.push({ product, domain, observedAt, keptObservationId: keptId });
      continue;
    }
    if (observedCount + result.added >= PLA_OBSERVATIONS_MAX) throw new Error(`Limite de ${PLA_OBSERVATIONS_MAX} observations PLA conservées atteinte.`);
    const observation: PlaObservationRow = {
      observationId: crypto.randomUUID(), panelId,
      product, norm, domain, priceLow, priceHigh, currency,
      observedAt, method: row.method, source, landingPage, category, mode, copyId,
      evidenceId: "", importedBy, importedAt: now(),
    };
    observation.evidenceId = observation.observationId;
    insertObservation.run(tenantId, observation.observationId, panelId, now(), JSON.stringify(observation));
    existing.set(dupKey, observation.observationId);
    seen.set(dupKey, observation.observationId);
    result.added += 1;
  }
  result.total = existing.size;
  return result;
}

/** Retained PLA observations of one panel, newest sighting first. */
export function listPlaObservations(tenantId: string, panelId: string): PlaObservationRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_pla_observations WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, observation_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as PlaObservationRow);
}

/** Retained verbatim PLA copies of one panel, latest sighting first. */
export function listPlaCopies(tenantId: string, panelId: string): PlaCopyRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_pla_copies WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, copy_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as PlaCopyRow);
}

/* ---------------- display & creative intelligence (CR-17) ---------------- */

/** One retained imported creative (display, video or social): a manual import
 * only — a file or an explicit URL provided by the operator, or an operator
 * API call. Nothing is ever auto-downloaded from an ad network. The creative
 * text is kept verbatim, never rewritten; a dated sighting only ever extends
 * firstSeen/lastSeen. The thumbnail URL is only ever the operator's explicit
 * import: the module never fetches the asset itself. */
export interface CreativeRow {
  creativeId: string;
  panelId: string;
  domain: string;
  /** Headline as imported: verbatim, never rewritten. */
  headline: string;
  body: string | null;
  cta: string | null;
  format: CreativeFormat;
  platform: string | null;
  /** Explicit operator import only; null = no imported file. Never fetched. */
  thumbnailUrl: string | null;
  landingPage: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  sightings: number;
  method: CreativeMethod;
  source: string;
  evidenceId: string;
  importedBy: string | null;
  importedAt: string;
}

/** One claim imported verbatim from a creative, linked to its creative. A
 * claim is always labelled "Claim in creative, not verified fact": the engine
 * never verifies it, and an uncovered claim is flagged for review, never
 * auto-accused. */
export interface CreativeClaimRow {
  claimId: string;
  panelId: string;
  creativeId: string;
  claimText: string;
  norm: string;
  evidenceId: string;
  importedBy: string | null;
  importedAt: string;
}

/** One confirmed fact of the own domain, declared by the operator with its
 * source: never guessed, never scraped. Facts are only ever the comparison
 * reference of the imported claims. */
export interface ConfirmedFactRow {
  factId: string;
  panelId: string;
  factText: string;
  norm: string;
  source: string;
  evidenceId: string;
  importedBy: string | null;
  importedAt: string;
}

export interface CreativeInput {
  domain: string;
  headline: string;
  body?: string;
  cta?: string;
  format: string;
  platform?: string;
  thumbnailUrl?: string;
  landingPage?: string;
  firstSeen: string;
  lastSeen?: string;
  method: CreativeMethod;
  source: string;
  claims?: string[];
}

export interface CreativeImportResult {
  added: number;
  duplicates: Array<{ headline: string; domain: string; keptCreativeId: string }>;
  claimsAdded: number;
  claimsDuplicates: number;
  sightings: Array<{ headline: string; domain: string; firstSeenAt: string; lastSeenAt: string; sightings: number }>;
  total: number;
}

export interface ConfirmedFactImportResult {
  added: number;
  duplicates: Array<{ factText: string; keptFactId: string }>;
  total: number;
}

const creativeUrl = (raw: unknown, field: string): string | null => {
  if (raw === undefined || raw === null || typeof raw !== "string" || !raw.trim()) return null;
  const value = raw.trim().slice(0, 2000);
  try { const parsed = new URL(value); if (!["http:", "https:"].includes(parsed.protocol)) throw new Error(); } catch { throw new Error(`${field} invalide : ${value}`); }
  return value;
};

/** Bounded operator-triggered creative import: manual file, explicit URL or
 * operator API only — no auto-download from ad networks, no scraping. The
 * creative text is verbatim; a re-imported creative gains a dated sighting,
 * its text never moves; the same row twice is a reported duplicate with the
 * kept creative, never merged. Claims are imported verbatim and linked to
 * their creative, labelled "claim in a creative, not a verified fact". */
export function importCreatives(
  tenantId: string, panelId: string, rows: CreativeInput[], importedBy: string | null = null,
): CreativeImportResult {
  validateTenant(tenantId);
  if (!rows.length) throw new Error("Au moins un créatif est requis.");
  if (rows.length > DISPLAY_IMPORT_MAX) throw new Error(`${DISPLAY_IMPORT_MAX} créatifs maximum par import.`);
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : aucun nouvel import autorisé.");
  const allowed = new Set([panel.ownDomain, ...panel.competitors.map((c) => c.domain)]);
  ensureSchema();
  const db = database();
  const existing = new Map<string, CreativeRow>();
  for (const row of db.prepare("SELECT payload FROM competitor_creatives WHERE tenant_id = ? AND panel_id = ?").all(tenantId, panelId) as PayloadRow[]) {
    const stored = JSON.parse(row.payload) as CreativeRow;
    existing.set(`${stored.domain}|${stored.headline}|${stored.body ?? ""}|${stored.cta ?? ""}|${stored.format}|${stored.platform ?? ""}|${stored.thumbnailUrl ?? ""}|${stored.landingPage ?? ""}`, stored);
  }
  const existingClaims = new Map<string, CreativeClaimRow>();
  for (const row of db.prepare("SELECT payload FROM competitor_creative_claims WHERE tenant_id = ? AND panel_id = ?").all(tenantId, panelId) as PayloadRow[]) {
    const stored = JSON.parse(row.payload) as CreativeClaimRow;
    existingClaims.set(`${stored.creativeId}|${stored.norm}`, stored);
  }
  const creativesCount = (db.prepare("SELECT COUNT(*) AS n FROM competitor_creatives WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  const claimsCount = (db.prepare("SELECT COUNT(*) AS n FROM competitor_creative_claims WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  const insertCreative = db.prepare("INSERT INTO competitor_creatives (tenant_id, creative_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?)");
  const updateCreative = db.prepare("UPDATE competitor_creatives SET payload = ? WHERE tenant_id = ? AND creative_id = ?");
  const insertClaim = db.prepare("INSERT INTO competitor_creative_claims (tenant_id, claim_id, panel_id, creative_id, created_at, payload) VALUES (?, ?, ?, ?, ?, ?)");
  const result: CreativeImportResult = { added: 0, duplicates: [], claimsAdded: 0, claimsDuplicates: 0, sightings: [], total: existing.size };
  const batchCreatives = new Map<string, CreativeRow>();
  for (const row of rows) {
    const headline = row.headline.trim().replace(/\s+/g, " ").slice(0, 200);
    if (!headline) throw new Error("Titre (headline) requis pour chaque créatif : le texte importé reste verbatim, jamais réécrit.");
    const domain = normalizeDomain(row.domain);
    if (!allowed.has(domain)) throw new Error(`Domaine hors panneau : ${domain}. Seuls le domaine propre et les concurrents déclarés sont comparés.`);
    if (!CREATIVE_METHODS.includes(row.method)) throw new Error("Méthode de créatif non autorisée (manual-file, manual-url ou operator-api) : aucun téléchargement automatique.");
    if (!CREATIVE_FORMATS.includes(row.format as CreativeFormat)) throw new Error("Format de créatif non autorisé (display, video ou social).");
    const body = typeof row.body === "string" && row.body.trim() ? row.body.trim().slice(0, 1000) : null;
    const cta = typeof row.cta === "string" && row.cta.trim() ? row.cta.trim().slice(0, 100) : null;
    const platform = typeof row.platform === "string" && row.platform.trim() ? row.platform.trim().slice(0, 60) : null;
    const thumbnailUrl = creativeUrl(row.thumbnailUrl, "Vignette (fichier importé explicitement)");
    const landingPage = creativeUrl(row.landingPage, "Page de destination");
    const firstSeen = isoDate(row.firstSeen);
    const lastSeen = row.lastSeen === undefined || row.lastSeen === null || row.lastSeen === "" ? firstSeen : isoDate(row.lastSeen);
    if (lastSeen < firstSeen) throw new Error("Dates de sighting invalides : lastSeen est avant firstSeen.");
    const source = typeof row.source === "string" ? row.source.trim().slice(0, 200) : "";
    if (!source) throw new Error("Source requise : un créatif importé affiche toujours sa source, jamais une estimation.");
    const claims = (row.claims ?? []).filter((c): c is string => typeof c === "string" && c.trim().length > 0).map((c) => c.trim().slice(0, 500));
    const dupKey = `${domain}|${headline}|${body ?? ""}|${cta ?? ""}|${row.format}|${platform ?? ""}|${thumbnailUrl ?? ""}|${landingPage ?? ""}`;
    const stored = existing.get(dupKey) ?? batchCreatives.get(dupKey) ?? null;
    let creativeId: string;
    if (stored) {
      if (stored.firstSeenAt === firstSeen && stored.lastSeenAt === lastSeen) {
        // The exact same row twice: a reported duplicate with the kept creative, never merged.
        result.duplicates.push({ headline, domain, keptCreativeId: stored.creativeId });
        creativeId = stored.creativeId;
      } else {
        // A dated sighting of the same creative: the verbatim text never moves.
        stored.firstSeenAt = firstSeen < stored.firstSeenAt ? firstSeen : stored.firstSeenAt;
        stored.lastSeenAt = lastSeen > stored.lastSeenAt ? lastSeen : stored.lastSeenAt;
        stored.sightings += 1;
        updateCreative.run(JSON.stringify(stored), tenantId, stored.creativeId);
        result.sightings.push({ headline, domain, firstSeenAt: stored.firstSeenAt, lastSeenAt: stored.lastSeenAt, sightings: stored.sightings });
        creativeId = stored.creativeId;
      }
    } else {
      if (creativesCount + result.added >= DISPLAY_CREATIVES_MAX) throw new Error(`Limite de ${DISPLAY_CREATIVES_MAX} créatifs conservés atteinte.`);
      const creative: CreativeRow = {
        creativeId: crypto.randomUUID(), panelId, domain,
        headline, body, cta, format: row.format as CreativeFormat, platform,
        thumbnailUrl, landingPage, firstSeenAt: firstSeen, lastSeenAt: lastSeen,
        sightings: 1, method: row.method, source,
        evidenceId: "", importedBy, importedAt: now(),
      };
      creative.evidenceId = creative.creativeId; // the creative is its own evidence
      insertCreative.run(tenantId, creative.creativeId, panelId, now(), JSON.stringify(creative));
      batchCreatives.set(dupKey, creative);
      result.added += 1;
      creativeId = creative.creativeId;
    }
    // Claims: imported verbatim, linked to their creative, never verified here.
    for (const claimText of claims) {
      const norm = normalizeKeyword(claimText);
      const claimKey = `${creativeId}|${norm}`;
      if (existingClaims.has(claimKey)) { result.claimsDuplicates += 1; continue; }
      if (claimsCount + result.claimsAdded >= DISPLAY_CLAIMS_MAX) throw new Error(`Limite de ${DISPLAY_CLAIMS_MAX} affirmations conservées atteinte.`);
      const claim: CreativeClaimRow = {
        claimId: crypto.randomUUID(), panelId, creativeId, claimText, norm,
        evidenceId: "", importedBy, importedAt: now(),
      };
      claim.evidenceId = claim.claimId; // the verbatim claim is its own evidence
      insertClaim.run(tenantId, claim.claimId, panelId, creativeId, now(), JSON.stringify(claim));
      existingClaims.set(claimKey, claim);
      result.claimsAdded += 1;
    }
  }
  result.total = existing.size + result.added;
  return result;
}

/** Retained creatives of one panel, latest sighting first. */
export function listCreatives(tenantId: string, panelId: string): CreativeRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_creatives WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, creative_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as CreativeRow);
}

/** Retained claims of one panel, linked to their creative. */
export function listCreativeClaims(tenantId: string, panelId: string): CreativeClaimRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_creative_claims WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, claim_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as CreativeClaimRow);
}

/** Bounded operator-declared confirmed facts of the own domain: verbatim with
 * their source, never guessed. Duplicates (normalized fact) are reported with
 * the kept fact, never merged. */
export function importConfirmedFacts(
  tenantId: string, panelId: string, rows: Array<{ factText: string; source: string }>, importedBy: string | null = null,
): ConfirmedFactImportResult {
  validateTenant(tenantId);
  if (!rows.length) throw new Error("Au moins un fait confirmé est requis.");
  if (rows.length > DISPLAY_FACTS_IMPORT_MAX) throw new Error(`${DISPLAY_FACTS_IMPORT_MAX} faits confirmés maximum par import.`);
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : aucun nouvel import autorisé.");
  ensureSchema();
  const db = database();
  const existing = new Map<string, ConfirmedFactRow>();
  for (const row of db.prepare("SELECT payload FROM competitor_confirmed_facts WHERE tenant_id = ? AND panel_id = ?").all(tenantId, panelId) as PayloadRow[]) {
    const stored = JSON.parse(row.payload) as ConfirmedFactRow;
    existing.set(stored.norm, stored);
  }
  const factsCount = (db.prepare("SELECT COUNT(*) AS n FROM competitor_confirmed_facts WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  const insert = db.prepare("INSERT INTO competitor_confirmed_facts (tenant_id, fact_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?)");
  const result: ConfirmedFactImportResult = { added: 0, duplicates: [], total: existing.size };
  for (const row of rows) {
    const factText = row.factText.trim().replace(/\s+/g, " ").slice(0, 500);
    if (!factText) throw new Error("Texte de fait confirmé requis : un fait est conservé verbatim, jamais réécrit.");
    const source = row.source.trim().slice(0, 200);
    if (!source) throw new Error("Source requise : un fait confirmé affiche toujours sa source, jamais une affirmation sans preuve.");
    const norm = normalizeKeyword(factText);
    const kept = existing.get(norm);
    if (kept) { result.duplicates.push({ factText, keptFactId: kept.factId }); continue; }
    if (factsCount + result.added >= DISPLAY_FACTS_MAX) throw new Error(`Limite de ${DISPLAY_FACTS_MAX} faits confirmés conservés atteinte.`);
    const fact: ConfirmedFactRow = {
      factId: crypto.randomUUID(), panelId, factText, norm, source,
      evidenceId: "", importedBy, importedAt: now(),
    };
    fact.evidenceId = fact.factId; // the declared fact is its own evidence
    insert.run(tenantId, fact.factId, panelId, now(), JSON.stringify(fact));
    existing.set(norm, fact);
    result.added += 1;
  }
  result.total = existing.size;
  return result;
}

/** Retained confirmed facts of one panel, most recently imported first. */
export function listConfirmedFacts(tenantId: string, panelId: string): ConfirmedFactRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_confirmed_facts WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, fact_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as ConfirmedFactRow);
}

/* ---------------- AI visibility competitor (CR-19) ---------------- */

/** A prompt of an AI visibility cohort. Template-bank and local-generator
 * prompts are labelled hypotheses by their origin alone; manual prompts are
 * the operator's own words and are never labelled hypotheses. A prompt only
 * becomes "tracked" when a retained answer references it — a caller can never
 * flip the label. */
export interface AiPromptItemRow {
  promptId: string;
  text: string;
  norm: string;
  intent: string;
  source: AiPromptSource;
  status: AiPromptStatus;
  addedAt: string;
}

/** A tenant-scoped AI visibility prompt cohort bound to a competitor panel:
 * declared offer, locale, intent and measurement objective, with its declared
 * per-day API call budget (default 0). The cohort stays a hypothesis until an
 * administrator approves it and declares the budget; nothing is ever collected
 * by this module. */
export interface AiCohortRow {
  cohortId: string;
  panelId: string;
  offer: string;
  locale: string;
  intent: string;
  measurementObjective: string;
  budgetPerDay: number;
  status: AiCohortStatus;
  prompts: AiPromptItemRow[];
  createdBy: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** One imported AI answer: verbatim text, the engine that produced it (a label
 * carried by the import, never a call made here), the retained verbatim cited
 * URLs and its collection mode (Meteoria, Peec AI, Qwairy, Profound export or
 * manual record). The origin is always "imported": no API collection exists in
 * this module, no engine is called, nothing is scraped. */
export interface AiAnswerRow {
  answerId: string;
  panelId: string;
  cohortId: string;
  promptId: string;
  engine: AiEngine;
  origin: "imported";
  answerText: string;
  citations: string[];
  observedAt: string;
  collectionMode: string;
  evidenceId: string;
  importedBy: string | null;
  importedAt: string;
}

/** One verbatim brand mention inside an imported answer: the operator's own
 * extraction, never auto-detected. citationUrl null = a reported citation gap,
 * never an invented citation. Every mention starts pending: only a human
 * review ever confirms or rejects it, and a review is correctable per claim. */
export interface AiMentionRow {
  mentionId: string;
  panelId: string;
  answerId: string;
  brand: string;
  /** Operator-declared spellings of the brand in the answers, used by the local judge; never invented. */
  brandAliases: string[];
  claimVerbatim: string;
  citationUrl: string | null;
  humanReview: AiHumanReview;
  reviewedBy: string | null;
  reviewedAt: string | null;
  /** Confirmed facts the reviewer named for this review, correctable per claim. */
  reviewFacts: string[];
  evidenceId: string;
  importedBy: string | null;
  importedAt: string;
}

export interface AiPromptDraft {
  text: string;
  intent?: string;
  source?: unknown;
}

export interface AiPromptAddResult {
  added: AiPromptItemRow[];
  duplicates: Array<{ text: string }>;
  cohort: AiCohortRow;
}

export interface AiAnswerInput {
  cohortId: string;
  promptId: string;
  engine: AiEngine;
  origin?: string;
  answerText: string;
  citations?: string[];
  observedAt: string;
  collectionMode: string;
  mentions: Array<{ brand: string; claimVerbatim: string; citationUrl?: string | null; brandAliases?: string[] }>;
}

export interface AiAnswerImportResult {
  answersAdded: number;
  answersDuplicates: Array<{ promptId: string; engine: string; observedAt: string }>;
  mentionsAdded: number;
  mentionsDuplicates: number;
  /** Hypothesis prompts that became tracked because a retained answer references them. */
  promptsTracked: number;
  total: number;
}

const aiUrl = (raw: string, field: string): string => {
  const value = raw.trim().slice(0, 2000);
  try { const parsed = new URL(value); if (!["http:", "https:"].includes(parsed.protocol)) throw new Error(); } catch { throw new Error(`${field} invalide : ${value}`); }
  return value;
};

const AI_OBSERVED_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const aiObservedAt = (raw: string): string => {
  const value = raw.trim();
  if (!AI_OBSERVED_RE.test(value) || Number.isNaN(Date.parse(value))) throw new Error(`Horodatage d’observation invalide (AAAA-MM-JJ ou ISO) : ${raw}`);
  return value;
};

/** The hypothesis label is decided by the origin alone, never by the caller. */
const aiPromptSourceOf = (raw: unknown): AiPromptSource => {
  if (raw === undefined || raw === null || raw === "") return "manual";
  if (raw === "template-bank" || raw === "local-generator" || raw === "manual") return raw;
  throw new Error("Source de prompt non autorisée (template-bank, local-generator ou manual).");
};

const aiPromptRow = (draft: AiPromptDraft, fallbackIntent: string, addedAt: string): AiPromptItemRow => {
  const text = draft.text.trim().replace(/\s+/g, " ").slice(0, 500);
  if (!text) throw new Error("Texte de prompt requis.");
  const source = aiPromptSourceOf(draft.source);
  const intent = (typeof draft.intent === "string" && draft.intent.trim() ? draft.intent : fallbackIntent).trim().replace(/\s+/g, " ").slice(0, 60);
  return {
    promptId: crypto.randomUUID(),
    text,
    norm: normalizeKeyword(text),
    intent,
    source,
    status: source === "manual" ? "tracked" : "hypothesis",
    addedAt,
  };
};

function readAiCohort(tenantId: string, panelId: string, cohortId: string): AiCohortRow {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM competitor_ai_cohorts WHERE tenant_id = ? AND cohort_id = ?").get(tenantId, cohortId) as PayloadRow | undefined;
  if (!row) throw new Error("Cohorte IA introuvable.");
  const cohort = JSON.parse(row.payload) as AiCohortRow;
  if (cohort.panelId !== panelId) throw new Error("Cohorte IA introuvable.");
  return cohort;
}

function writeAiCohort(tenantId: string, cohort: AiCohortRow): void {
  database().prepare("UPDATE competitor_ai_cohorts SET payload = ? WHERE tenant_id = ? AND cohort_id = ?").run(JSON.stringify(cohort), tenantId, cohort.cohortId);
}

/** Create one prompt cohort bound to a panel: declared offer, locale, intent
 * and measurement objective, status hypothesis, budget 0. Template-bank and
 * local-generator prompts are labelled hypotheses, manual prompts are the
 * operator's own words; duplicate prompt texts inside the cohort are reported,
 * never merged. */
export function createAiCohort(
  tenantId: string, panelId: string,
  fields: { offer: string; locale: string; intent: string; measurementObjective: string; prompts?: AiPromptDraft[] },
  createdBy: string | null = null,
): { cohort: AiCohortRow; duplicates: Array<{ text: string }> } {
  validateTenant(tenantId);
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : aucun nouvel import autorisé.");
  const offer = fields.offer.trim().replace(/\s+/g, " ").slice(0, 200);
  if (!offer) throw new Error("Offre déclarée requise : une cohorte est toujours liée à une offre déclarée.");
  const locale = fields.locale.trim().slice(0, 20);
  if (!locale) throw new Error("Langue (locale) requise.");
  const intent = fields.intent.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!intent) throw new Error("Intention requise.");
  const measurementObjective = fields.measurementObjective.trim().replace(/\s+/g, " ").slice(0, 200);
  if (!measurementObjective) throw new Error("Objectif de mesure requis.");
  const drafts = fields.prompts ?? [];
  if (drafts.length > AI_PROMPTS_BATCH_MAX) throw new Error(`${AI_PROMPTS_BATCH_MAX} prompts maximum par ajout.`);
  const addedAt = now();
  const prompts = drafts.map((draft) => aiPromptRow(draft, intent, addedAt));
  ensureSchema();
  const db = database();
  const cohortsCount = (db.prepare("SELECT COUNT(*) AS n FROM competitor_ai_cohorts WHERE tenant_id = ? AND panel_id = ?").get(tenantId, panelId) as { n: number }).n;
  if (cohortsCount >= AI_COHORTS_MAX) throw new Error(`Limite de ${AI_COHORTS_MAX} cohortes IA par panneau atteinte.`);
  const cohort: AiCohortRow = {
    cohortId: crypto.randomUUID(), panelId, offer, locale, intent, measurementObjective,
    budgetPerDay: AI_BUDGET_DEFAULT, status: "hypothesis", prompts: [],
    createdBy, approvedBy: null, approvedAt: null, archivedAt: null,
    createdAt: addedAt, updatedAt: addedAt,
  };
  const duplicates: Array<{ text: string }> = [];
  const seen = new Set<string>();
  for (const prompt of prompts) {
    if (seen.has(prompt.norm)) { duplicates.push({ text: prompt.text }); continue; }
    if (cohort.prompts.length >= AI_COHORT_PROMPTS_MAX) throw new Error(`Limite de ${AI_COHORT_PROMPTS_MAX} prompts par cohorte atteinte.`);
    cohort.prompts.push(prompt);
    seen.add(prompt.norm);
  }
  db.prepare("INSERT INTO competitor_ai_cohorts (tenant_id, cohort_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?)").run(tenantId, cohort.cohortId, panelId, cohort.createdAt, JSON.stringify(cohort));
  return { cohort, duplicates };
}

/** Add prompts to one cohort; duplicates (normalized text) are reported with
 * the kept prompt, never merged. */
export function addAiCohortPrompts(tenantId: string, panelId: string, cohortId: string, drafts: AiPromptDraft[]): AiPromptAddResult {
  validateTenant(tenantId);
  if (!drafts.length) throw new Error("Au moins un prompt est requis.");
  if (drafts.length > AI_PROMPTS_BATCH_MAX) throw new Error(`${AI_PROMPTS_BATCH_MAX} prompts maximum par ajout.`);
  const cohort = readAiCohort(tenantId, panelId, cohortId);
  if (cohort.status === "archived") throw new Error("Cohorte archivée : aucun nouvel import autorisé.");
  const addedAt = now();
  const prompts = drafts.map((draft) => aiPromptRow(draft, cohort.intent, addedAt));
  const existing = new Set(cohort.prompts.map((prompt) => prompt.norm));
  const result: AiPromptAddResult = { added: [], duplicates: [], cohort };
  const seen = new Set<string>();
  for (const prompt of prompts) {
    if (existing.has(prompt.norm) || seen.has(prompt.norm)) { result.duplicates.push({ text: prompt.text }); continue; }
    if (cohort.prompts.length >= AI_COHORT_PROMPTS_MAX) throw new Error(`Limite de ${AI_COHORT_PROMPTS_MAX} prompts par cohorte atteinte.`);
    cohort.prompts.push(prompt);
    seen.add(prompt.norm);
    result.added.push(prompt);
  }
  if (result.added.length) {
    cohort.updatedAt = now();
    writeAiCohort(tenantId, cohort);
  }
  result.cohort = cohort;
  return result;
}

/** Administrator approval declares the per-day API call budget and moves the
 * cohort to approved. A budget of 0 means no collection — and no collection
 * exists in this module anyway: no engine is ever called here. */
export function approveAiCohort(tenantId: string, panelId: string, cohortId: string, budgetPerDay: number, approvedBy: string | null = null): AiCohortRow {
  validateTenant(tenantId);
  const cohort = readAiCohort(tenantId, panelId, cohortId);
  if (cohort.status === "archived") throw new Error("Cohorte archivée : aucune approbation possible.");
  const budget = typeof budgetPerDay === "number" ? budgetPerDay : Number(budgetPerDay);
  if (!Number.isInteger(budget) || budget < 0 || budget > 1000000) throw new Error("Budget journalier invalide : entier positif requis (0 par défaut).");
  cohort.budgetPerDay = budget;
  cohort.status = "approved";
  cohort.approvedBy = approvedBy ?? cohort.approvedBy;
  cohort.approvedAt = now();
  cohort.updatedAt = now();
  writeAiCohort(tenantId, cohort);
  return cohort;
}

/** Administrator archive: a soft delete that keeps the retained evidence. */
export function archiveAiCohort(tenantId: string, panelId: string, cohortId: string): AiCohortRow {
  validateTenant(tenantId);
  const cohort = readAiCohort(tenantId, panelId, cohortId);
  if (cohort.status === "archived") throw new Error("Cohorte déjà archivée.");
  cohort.status = "archived";
  cohort.archivedAt = now();
  cohort.updatedAt = now();
  writeAiCohort(tenantId, cohort);
  return cohort;
}

/** Retained AI visibility cohorts of one panel, oldest first. */
export function listAiCohorts(tenantId: string, panelId: string): AiCohortRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_ai_cohorts WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at, cohort_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as AiCohortRow);
}

/** Retained AI answers of one panel, most recently imported first. */
export function listAiAnswers(tenantId: string, panelId: string): AiAnswerRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_ai_answers WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, answer_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as AiAnswerRow);
}

/** Retained AI mentions of one panel, most recently imported first. */
export function listAiMentions(tenantId: string, panelId: string): AiMentionRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT payload FROM competitor_ai_mentions WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, mention_id").all(tenantId, panelId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as AiMentionRow);
}

/** Bounded operator-triggered AI answer import (Meteoria, Peec AI, Qwairy,
 * Profound export or manual record): origin always "imported" — an "api"
 * origin is refused fail-closed, no engine is called, nothing is scraped. The
 * answer text is verbatim, never rewritten; mentions are the operator's own
 * verbatim extraction and start pending human review; a citation-less mention
 * keeps a null citation (a reported gap, never an invented citation). The
 * same answer row twice is a reported duplicate, never merged. */
export function importAiAnswers(tenantId: string, panelId: string, rows: AiAnswerInput[], importedBy: string | null = null): AiAnswerImportResult {
  validateTenant(tenantId);
  if (!rows.length) throw new Error("Au moins une réponse est requise.");
  if (rows.length > AI_ANSWERS_IMPORT_MAX) throw new Error(`${AI_ANSWERS_IMPORT_MAX} réponses maximum par import.`);
  const panel = readPanel(tenantId, panelId);
  if (panel.status !== "active") throw new Error("Panneau archivé : aucun nouvel import autorisé.");
  const allowed = new Set([panel.ownDomain, ...panel.competitors.map((c) => c.domain)]);
  ensureSchema();
  const db = database();
  const cohorts = new Map(listAiCohorts(tenantId, panelId).map((cohort) => [cohort.cohortId, cohort]));
  const answers = listAiAnswers(tenantId, panelId);
  const mentions = listAiMentions(tenantId, panelId);
  const answersByNorm = new Map(answers.map((answer) => [`${answer.cohortId}|${answer.promptId}|${answer.engine}|${answer.observedAt}|${normalizeKeyword(answer.answerText)}`, answer]));
  const mentionsByNorm = new Map(mentions.map((mention) => [`${mention.answerId}|${mention.brand}|${normalizeKeyword(mention.claimVerbatim)}`, mention]));
  const answersCount = (db.prepare("SELECT COUNT(*) AS n FROM competitor_ai_answers WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  const mentionsCount = (db.prepare("SELECT COUNT(*) AS n FROM competitor_ai_mentions WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
  const insertAnswer = db.prepare("INSERT INTO competitor_ai_answers (tenant_id, answer_id, panel_id, cohort_id, created_at, payload) VALUES (?, ?, ?, ?, ?, ?)");
  const insertMention = db.prepare("INSERT INTO competitor_ai_mentions (tenant_id, mention_id, panel_id, answer_id, created_at, payload) VALUES (?, ?, ?, ?, ?, ?)");
  const result: AiAnswerImportResult = { answersAdded: 0, answersDuplicates: [], mentionsAdded: 0, mentionsDuplicates: 0, promptsTracked: 0, total: answers.length };
  for (const row of rows) {
    const origin = typeof row.origin === "string" && row.origin ? row.origin : "imported";
    if (origin === "api") throw new Error("Origine « api » refusée : aucune collecte API n’existe dans ce module (aucun moteur n’est appelé, aucun scraping) ; importez un export (Meteoria, Peec AI, Qwairy, Profound) ou un relevé manuel, origine « imported ».");
    if (origin !== "imported") throw new Error("Origine non autorisée : les réponses importées sont toujours d’origine « imported », les origines ne sont jamais mises en commun.");
    if (!AI_ENGINES.includes(row.engine)) throw new Error("Moteur non autorisé (openai, claude, mistral, grok ou imported) : le moteur est l’étiquette de la réponse, jamais un moteur appelé.");
    const cohort = cohorts.get(row.cohortId);
    if (!cohort) throw new Error("Cohorte IA introuvable.");
    if (cohort.status === "archived") throw new Error("Cohorte archivée : aucun nouvel import autorisé.");
    const prompt = cohort.prompts.find((item) => item.promptId === row.promptId);
    if (!prompt) throw new Error("Prompt introuvable dans la cohorte : chaque réponse est liée à un prompt déclaré.");
    const answerText = row.answerText.trim();
    if (!answerText) throw new Error("Texte de réponse requis : une réponse importée reste verbatim, jamais réécrite.");
    const observedAt = aiObservedAt(row.observedAt);
    const collectionMode = typeof row.collectionMode === "string" ? row.collectionMode.trim().slice(0, 120) : "";
    if (!collectionMode) throw new Error("Mode de collecte requis : un export (Meteoria, Peec AI, Qwairy, Profound) ou un relevé manuel, jamais une collecte automatique.");
    const citations = (Array.isArray(row.citations) ? row.citations : []).filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => aiUrl(item, "Citation"));
    const rawMentions = Array.isArray(row.mentions) ? row.mentions : [];
    if (!rawMentions.length) throw new Error("Au moins une mention est requise : une mention est votre relevé verbatim, jamais une détection automatique.");
    const validatedMentions = rawMentions.map((mention) => {
      const brand = normalizeDomain(mention.brand);
      if (!allowed.has(brand)) throw new Error(`Marque hors panneau : ${brand}. Seuls le domaine propre et les concurrents déclarés sont comparés.`);
      const claimVerbatim = typeof mention.claimVerbatim === "string" ? mention.claimVerbatim.trim() : "";
      if (!claimVerbatim) throw new Error("Affirmation verbatim requise : une mention est conservée verbatim, jamais réécrite.");
      const citationUrl = typeof mention.citationUrl === "string" && mention.citationUrl.trim() ? aiUrl(mention.citationUrl, "Citation de la mention") : null; // null = gap, never invented
      const brandAliases = (Array.isArray(mention.brandAliases) ? mention.brandAliases : []).filter((alias): alias is string => typeof alias === "string" && alias.trim().length >= 3).map((alias) => alias.trim().slice(0, 100)).slice(0, 10);
      return { brand, claimVerbatim: claimVerbatim.slice(0, 1000), citationUrl, brandAliases };
    });
    const key = `${row.cohortId}|${row.promptId}|${row.engine}|${observedAt}|${normalizeKeyword(answerText)}`;
    const storedAnswer = answersByNorm.get(key);
    let answerId: string;
    if (storedAnswer) {
      // The same answer row twice: a reported duplicate, never merged.
      result.answersDuplicates.push({ promptId: row.promptId, engine: row.engine, observedAt });
      answerId = storedAnswer.answerId;
    } else {
      if (answersCount + result.answersAdded >= AI_ANSWERS_MAX) throw new Error(`Limite de ${AI_ANSWERS_MAX} réponses conservées atteinte.`);
      const answer: AiAnswerRow = {
        answerId: crypto.randomUUID(), panelId, cohortId: row.cohortId, promptId: row.promptId,
        engine: row.engine, origin: "imported", answerText, citations, observedAt, collectionMode,
        evidenceId: "", importedBy, importedAt: now(),
      };
      answer.evidenceId = answer.answerId; // the verbatim answer is its own evidence
      insertAnswer.run(tenantId, answer.answerId, panelId, row.cohortId, now(), JSON.stringify(answer));
      answersByNorm.set(key, answer);
      result.answersAdded += 1;
      answerId = answer.answerId;
      if (prompt.status === "hypothesis") {
        // A retained answer references the prompt: it is tracked, by structure.
        prompt.status = "tracked";
        result.promptsTracked += 1;
        cohort.updatedAt = now();
        writeAiCohort(tenantId, cohort);
      }
    }
    for (const mention of validatedMentions) {
      const mentionKey = `${answerId}|${mention.brand}|${normalizeKeyword(mention.claimVerbatim)}`;
      if (mentionsByNorm.has(mentionKey)) { result.mentionsDuplicates += 1; continue; }
      if (mentionsCount + result.mentionsAdded >= AI_MENTIONS_MAX) throw new Error(`Limite de ${AI_MENTIONS_MAX} mentions conservées atteinte.`);
      const stored: AiMentionRow = {
        mentionId: crypto.randomUUID(), panelId, answerId,
        brand: mention.brand, brandAliases: mention.brandAliases, claimVerbatim: mention.claimVerbatim,
        citationUrl: mention.citationUrl, humanReview: "pending", reviewedBy: null, reviewedAt: null, reviewFacts: [],
        evidenceId: "", importedBy, importedAt: now(),
      };
      stored.evidenceId = stored.mentionId; // the verbatim mention is its own evidence
      insertMention.run(tenantId, stored.mentionId, panelId, answerId, now(), JSON.stringify(stored));
      mentionsByNorm.set(mentionKey, stored);
      result.mentionsAdded += 1;
    }
  }
  result.total = answers.length + result.answersAdded;
  return result;
}

/** Human review of one mention: confirm or reject, correctable per claim.
 * Each review names its confirmed facts (sourced, operator-declared facts of
 * the panel); a false positive never stays — a rejected mention counts
 * nowhere. */
export function reviewAiMention(
  tenantId: string, panelId: string, mentionId: string, decision: "confirm" | "reject",
  reviewedBy: string | null = null, reviewFacts: string[] = [],
): AiMentionRow {
  validateTenant(tenantId);
  if (decision !== "confirm" && decision !== "reject") throw new Error("Décision de relecture invalide (confirm ou reject).");
  const mention = listAiMentions(tenantId, panelId).find((item) => item.mentionId === mentionId);
  if (!mention) throw new Error("Mention introuvable.");
  const facts = (Array.isArray(reviewFacts) ? reviewFacts : []).filter((factId): factId is string => typeof factId === "string" && factId.trim().length > 0).map((factId) => factId.trim()).slice(0, 20);
  const retainedFacts = new Set(listConfirmedFacts(tenantId, panelId).map((fact) => fact.factId));
  for (const factId of facts) {
    if (!retainedFacts.has(factId)) throw new Error(`Fait confirmé introuvable : ${factId}. Chaque relecture nomme ses faits confirmés sourcés.`);
  }
  mention.humanReview = decision === "confirm" ? "confirmed" : "rejected";
  mention.reviewedBy = reviewedBy;
  mention.reviewedAt = now();
  mention.reviewFacts = facts; // correctable per claim: a new review replaces the named facts
  database().prepare("UPDATE competitor_ai_mentions SET payload = ? WHERE tenant_id = ? AND mention_id = ?").run(JSON.stringify(mention), tenantId, mentionId);
  return mention;
}


/* ---------------- evidence-grounded assistant (CR-28, spec §6) ---------------- */

/** The deterministic, local copilot of the studio (spec §6): no model call
 * exists in this module — an answer is computed from the retained evidence of
 * the panel, every claim carries its evidence identifier, and an absent
 * observation keeps its reason in the Unknowns, never a zero, never silence.
 * The copilot is behind the fail-closed COMPETITOR_ASSISTANT_V1 flag
 * (default off). */
export const ASSISTANT_METRIC_VERSION = "assistant-answer-v1";
export const ASSISTANT_ANSWERS_MAX = 200;
export const ASSISTANT_CORRECTIONS_MAX = 500;
export const ASSISTANT_QUESTION_KINDS: readonly AssistantQuestionKind[] = ["explain-gap", "prioritise", "compare-ai-sov", "draft-brief", "audit-tracking"];

/** The five structured questions of the copilot. The free-text question is
 * kept verbatim for the audit trail and never parsed: only the structured
 * kind selects the deterministic computation. */
export type AssistantQuestionKind = "explain-gap" | "prioritise" | "compare-ai-sov" | "draft-brief" | "audit-tracking";

/** One retained copilot answer. Same structured question, same retained
 * evidence: same identifiers. The answer is its own audit trail — summary,
 * evidence, labelled hypotheses, proposed actions (never executed), unknowns
 * with their reasons, and the helpful/corrected review state. */
export interface AssistantAnswerRow {
  answerId: string;
  panelId: string;
  panelVersion: number;
  questionKind: AssistantQuestionKind;
  target: string;
  questionVerbatim: string | null;
  summary: string;
  evidence: Array<{ evidenceId: string; date: string | null; method: string | null }>;
  hypotheses: Array<{ label: string; text: string }>;
  actions: Array<{ text: string; evidenceIds: string[]; owner: string; priority: "high" | "medium" | "low"; status: "proposed" }>;
  unknowns: Array<{ reason: string }>;
  confidence: "high" | "medium" | "low";
  helpful: null | "confirmed" | "corrected";
  metricVersion: string;
  computedAt: string;
}

/** One operator correction of a copilot answer (spec §6.6): the correction is
 * stored with its mandatory reason, the original answer is retained for the
 * audit, and the correction is surfaced with the panel's next answers — the
 * retained evidence is never silently rewritten. */
export interface AssistantCorrectionRow {
  correctionId: string;
  panelId: string;
  answerId: string;
  claim: string;
  correction: string;
  reason: string;
  correctedBy: string | null;
  correctedAt: string;
}

/** Retain one copilot answer. Asking the same structured question again
 * replaces the retained answer of that question (the latest retained evidence
 * wins); retention is bounded to the most recent answers. */
export function retainAssistantAnswer(tenantId: string, answer: AssistantAnswerRow): void {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO competitor_assistant_answers (tenant_id, answer_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tenant_id, answer_id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, answer.answerId, answer.panelId, answer.computedAt, JSON.stringify(answer));
  // Retention is bounded: only the most recent answers are kept.
  const kept = (db.prepare("SELECT answer_id FROM competitor_assistant_answers WHERE tenant_id = ? ORDER BY created_at DESC, answer_id").all(tenantId) as Array<{ answer_id: string }>)
    .slice(0, ASSISTANT_ANSWERS_MAX).map((r) => r.answer_id);
  if (kept.length === ASSISTANT_ANSWERS_MAX) {
    db.prepare(`DELETE FROM competitor_assistant_answers WHERE tenant_id = ? AND answer_id NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
}

/** Retained copilot answers of one panel (or tenant), most recent first. */
export function listAssistantAnswers(tenantId: string, panelId?: string): AssistantAnswerRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (panelId
    ? database().prepare("SELECT payload FROM competitor_assistant_answers WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, answer_id").all(tenantId, panelId) as PayloadRow[]
    : database().prepare("SELECT payload FROM competitor_assistant_answers WHERE tenant_id = ? ORDER BY created_at DESC, answer_id").all(tenantId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as AssistantAnswerRow);
}

export function getAssistantAnswer(tenantId: string, answerId: string): AssistantAnswerRow {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM competitor_assistant_answers WHERE tenant_id = ? AND answer_id = ?").get(tenantId, answerId) as PayloadRow | undefined;
  if (!row) throw new Error("Réponse de l’assistant introuvable.");
  return JSON.parse(row.payload) as AssistantAnswerRow;
}

/** Review state of one answer (spec §6.6): "was this helpful?" — confirmed, or
 * corrected through the correction flow. */
export function setAssistantAnswerHelpful(tenantId: string, answerId: string, helpful: "confirmed" | "corrected"): AssistantAnswerRow {
  const answer = getAssistantAnswer(tenantId, answerId);
  answer.helpful = helpful;
  database().prepare("UPDATE competitor_assistant_answers SET payload = ? WHERE tenant_id = ? AND answer_id = ?").run(JSON.stringify(answer), tenantId, answerId);
  return answer;
}

/** Record one operator correction with its mandatory reason; retention is
 * bounded. The corrected answer must exist in the tenant scope. */
export function createAssistantCorrection(
  tenantId: string, panelId: string, answerId: string,
  input: { claim: string; correction: string; reason: string; correctedBy: string | null },
): AssistantCorrectionRow {
  validateTenant(tenantId);
  const claim = input.claim.trim().slice(0, 500);
  const correction = input.correction.trim().slice(0, 500);
  const reason = input.reason.trim().slice(0, 500);
  if (!claim || !correction) throw new Error("Affirmation et correction requises : une correction nomme ce qu’elle corrige, jamais une réécriture en silence.");
  if (!reason) throw new Error("Motif requis : toute correction garde son motif, la réponse d’origine reste conservée pour l’audit.");
  getAssistantAnswer(tenantId, answerId); // fail-closed: the corrected answer must exist in the tenant scope
  const correctionRow: AssistantCorrectionRow = {
    correctionId: crypto.randomUUID(), panelId, answerId, claim, correction, reason,
    correctedBy: input.correctedBy, correctedAt: now(),
  };
  ensureSchema();
  const db = database();
  db.prepare("INSERT INTO competitor_assistant_corrections (tenant_id, correction_id, panel_id, created_at, payload) VALUES (?, ?, ?, ?, ?)")
    .run(tenantId, correctionRow.correctionId, panelId, correctionRow.correctedAt, JSON.stringify(correctionRow));
  // Retention is bounded: only the most recent corrections are kept.
  const kept = (db.prepare("SELECT correction_id FROM competitor_assistant_corrections WHERE tenant_id = ? ORDER BY created_at DESC, correction_id").all(tenantId) as Array<{ correction_id: string }>)
    .slice(0, ASSISTANT_CORRECTIONS_MAX).map((r) => r.correction_id);
  if (kept.length === ASSISTANT_CORRECTIONS_MAX) {
    db.prepare(`DELETE FROM competitor_assistant_corrections WHERE tenant_id = ? AND correction_id NOT IN (${kept.map(() => "?").join(",")})`).run(tenantId, ...kept);
  }
  return correctionRow;
}

/** Recorded corrections of one panel, most recent first: they travel with the
 * next answers of the panel, the retained evidence is never rewritten. */
export function listAssistantCorrections(tenantId: string, panelId?: string): AssistantCorrectionRow[] {
  validateTenant(tenantId);
  ensureSchema();
  return (panelId
    ? database().prepare("SELECT payload FROM competitor_assistant_corrections WHERE tenant_id = ? AND panel_id = ? ORDER BY created_at DESC, correction_id").all(tenantId, panelId) as PayloadRow[]
    : database().prepare("SELECT payload FROM competitor_assistant_corrections WHERE tenant_id = ? ORDER BY created_at DESC, correction_id").all(tenantId) as PayloadRow[])
    .map((row) => JSON.parse(row.payload) as AssistantCorrectionRow);
}

