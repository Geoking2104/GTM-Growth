/** Competitor Research Studio (CR-01): explicit competitor panels, authorized
 * bounded imports and the deterministic keyword gap (versioned `gap-v1`).
 *
 * Every rule mirrors the studio's honesty contract: a competitor is only ever
 * declared, never inferred from traffic; nothing is fetched before the
 * operator triggers an authorized import; a comparison only exists inside one
 * matched cohort (engine, market, locale, device, depth, window) and a
 * mismatch is a refusal listing the incompatibilities, never a merged chart;
 * a domain without an observation in the cohort is "no observation", never a
 * zero position and never a proof of absence; the opportunity score is a
 * labelled hypothesis built from transparent weights — it never uses volume,
 * and no volume, CPC or difficulty is ever invented. */
import { createHash } from "node:crypto";
import type { ConsoleRoute, HandlerContext } from "./util.js";
import { str, num } from "./util.js";
import { tenantOwnsUrl } from "../tenants/store.js";
import { getKeywordSet } from "./keyword-sets-store.js";
import {
  COMPETITORS_MAX,
  GAP_METRIC_VERSION,
  GAP_RETAINED_MAX,
  GAP_SAMPLE_MINIMUM_DEFAULT,
  OBSERVATION_IMPORT_MAX,
  addCompetitorToPanel,
  archiveCompetitorPanel,
  cohortKey,
  createCompetitorPanel,
  getCompetitorPanel,
  getGapComputation,
  importRankObservations,
  listGapComputations,
  listCompetitorPanels,
  listPanelCohorts,
  listPanelObservations,
  normalizeDomain,
  removeCompetitorFromPanel,
  retainGapComputation,
  validateCohort,
  type CohortDescriptor,
  type CompetitorPanelRow,
  type FeasibilityKind,
  type GapType,
  type IntentKind,
  type ObservationInput,
  type ObservationMethod,
  type RankObservationRow,
} from "./competitor-research-store.js";

/* ---------------- gap-v1 engine (deterministic, versioned) ---------------- */

export const GAP_WEIGHTS: Record<GapType, number> = { missing: 1.0, weak: 0.8, untapped: 0.7, shared: 0.3, strong: 0.0 };
export const INTENT_WEIGHTS: Record<IntentKind, number> = { transactional: 1.0, comparison: 0.9, discovery: 0.6, navigational: 0.3 };
export const FEASIBILITY_WEIGHTS: Record<FeasibilityKind, number> = { asset: 1.0, memory: 0.6, none: 0.3 };
export const INTENTS: readonly IntentKind[] = ["discovery", "comparison", "transactional", "navigational"];
export const FEASIBILITY_KINDS: readonly FeasibilityKind[] = ["asset", "memory", "none"];
const GAP_TYPE_ORDER: Record<GapType, string> = { missing: "1", shared: "2", strong: "3", untapped: "4", weak: "5" };

/** Deterministic gap typology (`gap-v1`). Positions are observations, never
 * zeros: null means "no observation in the cohort" and is never treated as a
 * ranking. Precedence, applied to the keyword's latest observation per domain:
 * 1. own unobserved while a competitor is observed → missing
 * 2. own observed ≥ 11 and a competitor observed ≤ 3 → weak
 * 3. own observed ≤ 3 and no competitor observed ≤ 10 → strong
 * 4. own observed ≤ 10 and a competitor observed ≤ 10 → shared
 * 5. no competitor observed in the top 10 → untapped (declared keyword) */
export function classifyGap(own: number | null, competitors: Array<number | null>): GapType {
  const observedCompetitors = competitors.filter((p): p is number => p !== null);
  if (own === null && observedCompetitors.length > 0) return "missing";
  if (own !== null && own >= 11 && observedCompetitors.some((p) => p <= 3)) return "weak";
  if (own !== null && own <= 3 && !observedCompetitors.some((p) => p <= 10)) return "strong";
  if (own !== null && own <= 10 && observedCompetitors.some((p) => p <= 10)) return "shared";
  return "untapped";
}

export interface OpportunityResult {
  score: number | null; // 0–100, hypothesis — never a measurement
  unknownReason: string | null;
  gapWeight: number;
  intentWeight: number | null;
  feasibilityWeight: number;
  feasibilityBasis: FeasibilityKind;
}

/** Transparent opportunity: GapWeight × IntentWeight × Feasibility, versioned
 * `gap-v1`. An unknown intent keeps the score Unknown — it is never guessed. */
export function opportunity(input: { gapType: GapType; intent?: IntentKind | null; feasibility?: FeasibilityKind }): OpportunityResult {
  const gapWeight = GAP_WEIGHTS[input.gapType];
  const feasibilityBasis = input.feasibility && FEASIBILITY_KINDS.includes(input.feasibility) ? input.feasibility : "none";
  const feasibilityWeight = FEASIBILITY_WEIGHTS[feasibilityBasis];
  const intentWeight = input.intent && INTENTS.includes(input.intent) ? INTENT_WEIGHTS[input.intent] : null;
  if (intentWeight === null) {
    return { score: null, unknownReason: "Intention non renseignée : l’opportunité reste inconnue, elle n’est jamais devinée.", gapWeight, intentWeight: null, feasibilityWeight, feasibilityBasis };
  }
  return { score: Math.round(gapWeight * intentWeight * feasibilityWeight * 1000) / 10, unknownReason: null, gapWeight, intentWeight, feasibilityWeight, feasibilityBasis };
}

/** Cohort mismatches that make a comparison refused, listed explicitly. */
export function cohortIncompatibilities(requested: CohortDescriptor, observed: CohortDescriptor): string[] {
  const out: string[] = [];
  if (requested.engine !== observed.engine) out.push(`moteur : ${requested.engine} ≠ ${observed.engine}`);
  if (requested.market !== observed.market) out.push(`marché : ${requested.market} ≠ ${observed.market}`);
  if (requested.locale !== observed.locale) out.push(`langue : ${requested.locale} ≠ ${observed.locale}`);
  if (requested.device !== observed.device) out.push(`appareil : ${requested.device} ≠ ${observed.device}`);
  if (requested.depth !== observed.depth) out.push(`profondeur : top ${requested.depth} ≠ top ${observed.depth}`);
  if (requested.windowStart !== observed.windowStart || requested.windowEnd !== observed.windowEnd) {
    out.push(`fenêtre : ${requested.windowStart} → ${requested.windowEnd} ≠ ${observed.windowStart} → ${observed.windowEnd}`);
  }
  return out;
}

export interface GapKeywordInput { keyword: string; norm: string; intent?: IntentKind | null }
export interface GapRow {
  gapId: string;
  keyword: string;
  /** Normalized keyword identity used for deterministic sorting. */
  norm: string;
  intent: IntentKind | null;
  ownDomain: string;
  ownPosition: number | null;
  ownUrl: string | null;
  competitorPositions: Record<string, number | null>;
  /** Domains with no observation in the cohort, explicit: absence of
   * observation is never a proof of absence. */
  noObservation: string[];
  gapType: GapType;
  opportunity: OpportunityResult;
  /** True whenever the score could not be computed (unknown intent). */
  withoutVolume: true;
  evidenceIds: string[];
}
export interface GapSummary {
  keywords: number;
  countsByGapType: Record<GapType, number>;
  countsByIntent: Partial<Record<IntentKind, number>>;
  samples: Array<{ domain: string; observed: number }>;
  sampleMinimum: number;
  insufficientSample: boolean;
  confidence: "low" | "medium";
  top10: Array<{ keyword: string; gapType: GapType; score: number | null }>;
}
export interface GapComputation {
  computationId: string;
  panelId: string;
  panelVersion: number;
  metricVersion: string;
  cohort: CohortDescriptor;
  rows: GapRow[];
  summary: GapSummary;
}

const hash = (value: string): string => createHash("sha256").update(value).digest("hex");

/** Latest observation per (keyword, domain) inside one cohort; deterministic
 * tie-break on observationId. Same inputs always produce the same winner. */
export function latestObservations(observations: RankObservationRow[]): Map<string, RankObservationRow> {
  const best = new Map<string, RankObservationRow>();
  for (const obs of observations) {
    const key = `${obs.norm}|${obs.domain}`;
    const current = best.get(key);
    if (!current || obs.observedAt > current.observedAt || (obs.observedAt === current.observedAt && obs.observationId > current.observationId)) {
      best.set(key, obs);
    }
  }
  return best;
}

/** Compute the keyword gap from retained observations of one exact cohort.
 * Pure and deterministic: same panel version, same cohort, same keyword set,
 * same observations → byte-identical rows and evidence identifiers. */
export function computeKeywordGap(input: {
  panel: CompetitorPanelRow;
  cohort: CohortDescriptor;
  keywords: GapKeywordInput[];
  observations: RankObservationRow[];
  feasibility?: Record<string, FeasibilityKind>;
  sampleMinimum?: number;
}): GapComputation {
  const panel = input.panel;
  const cohort = input.cohort;
  const sampleMinimum = input.sampleMinimum ?? GAP_SAMPLE_MINIMUM_DEFAULT;
  const domains = [panel.ownDomain, ...panel.competitors.map((c) => c.domain)];
  const latest = latestObservations(input.observations.filter((o) => domains.includes(o.domain)));
  const key = cohortKey(cohort);
  const rows: GapRow[] = input.keywords
    .slice()
    .sort((a, b) => a.norm.localeCompare(b.norm))
    .map((kw): GapRow => {
      const own = latest.get(`${kw.norm}|${panel.ownDomain}`) ?? null;
      const perDomain: Record<string, number | null> = {};
      const evidenceIds: string[] = [];
      if (own) evidenceIds.push(own.observationId);
      const noObservation: string[] = [];
      if (!own) noObservation.push(panel.ownDomain);
      for (const domain of panel.competitors.map((c) => c.domain)) {
        const obs = latest.get(`${kw.norm}|${domain}`) ?? null;
        if (!obs) noObservation.push(domain);
        else evidenceIds.push(obs.observationId);
        perDomain[domain] = obs ? obs.position : null;
      }
      const gapType = classifyGap(own ? own.position : null, panel.competitors.map((c) => perDomain[c.domain] ?? null));
      return {
        gapId: hash(`${panel.version}|${key}|${kw.norm}`).slice(0, 32),
        keyword: kw.keyword,
        norm: kw.norm,
        intent: kw.intent && INTENTS.includes(kw.intent) ? kw.intent : null,
        ownDomain: panel.ownDomain,
        ownPosition: own ? own.position : null,
        ownUrl: own ? own.url : null,
        competitorPositions: perDomain,
        noObservation,
        gapType,
        opportunity: opportunity({ gapType, intent: kw.intent ?? null, feasibility: input.feasibility?.[kw.norm] ?? "none" }),
        withoutVolume: true,
        evidenceIds: evidenceIds.sort(),
      };
    });
  const countsByGapType: Record<GapType, number> = { missing: 0, weak: 0, strong: 0, shared: 0, untapped: 0 };
  const countsByIntent: Partial<Record<IntentKind, number>> = {};
  for (const row of rows) {
    countsByGapType[row.gapType] += 1;
    if (row.intent) countsByIntent[row.intent] = (countsByIntent[row.intent] ?? 0) + 1;
  }
  const observedPerDomain = new Map<string, number>();
  for (const obs of latest.values()) observedPerDomain.set(obs.domain, (observedPerDomain.get(obs.domain) ?? 0) + 1);
  const samples = domains.map((domain) => ({ domain, observed: observedPerDomain.get(domain) ?? 0 }));
  const insufficientSample = samples.some((s) => s.observed < sampleMinimum);
  const top10 = rows
    .slice()
    .sort((a, b) => (b.opportunity.score ?? -1) - (a.opportunity.score ?? -1) || GAP_TYPE_ORDER[a.gapType].localeCompare(GAP_TYPE_ORDER[b.gapType]) || a.norm.localeCompare(b.norm))
    .slice(0, 10)
    .map((row) => ({ keyword: row.keyword, gapType: row.gapType, score: row.opportunity.score }));
  return {
    computationId: hash(`${panel.id}|${panel.version}|${key}|${input.keywords.length}`).slice(0, 32),
    panelId: panel.id,
    panelVersion: panel.version,
    metricVersion: GAP_METRIC_VERSION,
    cohort,
    rows,
    summary: {
      keywords: rows.length,
      countsByGapType,
      countsByIntent,
      samples,
      sampleMinimum,
      insufficientSample,
      confidence: insufficientSample ? "low" : "medium",
      top10,
    },
  };
}

/* ---------------- console routes ---------------- */

const tenantOf = (ctx: HandlerContext) => {
  const tenant = ctx.tenancy?.tenant;
  if (!tenant) throw new Error("Sélectionnez un tenant.");
  return tenant;
};

const PANEL_NOTE = "Un concurrent n’est jamais deviné : il est déclaré par un administrateur. Aucune donnée n’est récupérée avant un import que vous déclenchez.";
const IMPORT_NOTE = "Import autorisé, borné et déclenché par vous (aucun scraping, aucune collecte autonome). Les doublons sont signalés avec la preuve conservée, jamais fusionnés.";
const GAP_NOTE = "Écart calculé en local à partir des observations importées, dans une seule cohorte appariée (moteur, marché, langue, appareil, profondeur, fenêtres égales). Une position absente est une absence d’observation, jamais une preuve d’absence. L’opportunité est une hypothèse pondérée transparente, jamais une mesure de volume.";

/** Cohort from the request body, falling back to the panel's declared
 * engine/market/locale/device/depth when the request is less specific. */
const cohortFromBody = (body: Record<string, unknown>, fallback?: CompetitorPanelRow): CohortDescriptor =>
  validateCohort({
    engine: str(body.engine) ?? fallback?.engine,
    market: str(body.market) ?? fallback?.market,
    locale: str(body.locale) ?? fallback?.locale,
    device: str(body.device) ?? fallback?.device,
    depth: body.depth !== undefined ? body.depth : 10,
    windowStart: str(body.windowStart) ?? "",
    windowEnd: str(body.windowEnd) ?? "",
  });

export function competitorResearchRoutes(): ConsoleRoute[] {
  return [
    { path: "/competitor-research/panel/list", needsUrl: false, handler: async (ctx) => ({
      panels: listCompetitorPanels(tenantOf(ctx).id),
      note: PANEL_NOTE,
    }) },

    { path: "/competitor-research/panel/create", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const name = str(ctx.body.name);
      const rawOwn = str(ctx.body.ownDomain);
      if (!name) throw new Error("Nom de panneau requis.");
      if (!rawOwn) throw new Error("Domaine propre requis.");
      const ownDomain = normalizeDomain(rawOwn);
      if (!tenantOwnsUrl(tenant, `https://${ownDomain}`)) throw new Error("Domaine hors périmètre client : le domaine propre doit être l’un des domaines du tenant.");
      const panel = createCompetitorPanel(tenant.id, {
        name,
        ownDomain,
        market: str(ctx.body.market) ?? "FR",
        locale: str(ctx.body.locale) ?? "fr-FR",
        engine: str(ctx.body.engine) === "bing" ? "bing" : "google",
        device: str(ctx.body.device) === "desktop" ? "desktop" : str(ctx.body.device) === "mobile" ? "mobile" : "all",
        createdBy: ctx.user?.sub ?? null,
      });
      return { panel, note: PANEL_NOTE };
    } },

    { path: "/competitor-research/panel/get", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      if (!id) throw new Error("id requis.");
      const panel = getCompetitorPanel(tenant.id, id);
      return {
        panel,
        cohorts: listPanelCohorts(tenant.id, id),
        computations: listGapComputations(tenant.id, id),
        note: panel.status === "archived"
          ? "Panneau archivé (suppression douce) : les preuves et calculs conservés restent consultables, aucune nouvelle comparaison."
          : PANEL_NOTE,
      };
    } },

    { path: "/competitor-research/panel/add-competitor", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      const domain = str(ctx.body.domain);
      if (!id || !domain) throw new Error("id et domaine requis.");
      const panel = addCompetitorToPanel(tenant.id, id, {
        domain,
        label: str(ctx.body.label) ?? null,
        colour: str(ctx.body.colour) ?? null,
        addedBy: ctx.user?.sub ?? null,
      });
      return { panel, note: `Panneau version ${panel.version} : tout changement de panneau crée une nouvelle version, les résultats conservés gardent la leur. ${COMPETITORS_MAX} concurrents maximum, jamais inférés.` };
    } },

    { path: "/competitor-research/panel/remove-competitor", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      const domain = str(ctx.body.domain);
      if (!id || !domain) throw new Error("id et domaine requis.");
      const panel = removeCompetitorFromPanel(tenant.id, id, domain);
      return { panel, note: `Panneau version ${panel.version} : les calculs déjà conservés restent rattachés à la version du panneau utilisée.` };
    } },

    { path: "/competitor-research/panel/archive", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id);
      if (!id) throw new Error("id requis.");
      const panel = archiveCompetitorPanel(tenant.id, id, str(ctx.body.reason) ?? null);
      return { panel, note: "Suppression douce avec traçabilité : les preuves et calculs conservés restent consultables, aucune donnée n’est effacée en silence." };
    } },

    { path: "/competitor-research/observations/import", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const cohort = cohortFromBody(ctx.body);
      const rawRows = Array.isArray(ctx.body.rows) ? (ctx.body.rows as unknown[]) : [];
      if (!rawRows.length) throw new Error("Au moins une observation est requise.");
      if (rawRows.length > OBSERVATION_IMPORT_MAX) throw new Error(`${OBSERVATION_IMPORT_MAX} observations maximum par import.`);
      const rows: ObservationInput[] = rawRows.map((raw) => {
        const row = (typeof raw === "string" ? { keyword: raw } : raw) as Record<string, unknown>;
        const keyword = typeof row.keyword === "string" ? row.keyword : "";
        if (!keyword.trim()) throw new Error("Mot-clé requis pour chaque observation.");
        const method = typeof row.method === "string" ? row.method : "serp-import";
        if (!["serp-import", "partner-api", "manual"].includes(method)) throw new Error("Méthode d’observation non autorisée.");
        return {
          keyword,
          domain: typeof row.domain === "string" ? row.domain : "",
          position: row.position === undefined || row.position === null ? null : Number(row.position),
          url: typeof row.url === "string" ? row.url : null,
          observedAt: typeof row.observedAt === "string" ? row.observedAt : "",
          method: method as ObservationMethod,
          provider: typeof row.provider === "string" ? row.provider : null,
        };
      });
      const result = importRankObservations(tenant.id, panelId, cohort, rows);
      return {
        ...result,
        cohort,
        note: IMPORT_NOTE,
      };
    } },

    /** Deterministic keyword gap (`gap-v1`) from retained observations of one
     * matched cohort. A mismatch is a refusal listing the incompatibilities;
     * a cohort without import answers Unknown; a side under the disclosed
     * sample minimum is flagged, never dropped. */
    { path: "/competitor-research/keyword-gap", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      const keywordSetId = str(ctx.body.keywordSetId);
      if (!panelId) throw new Error("panelId requis.");
      const panel = getCompetitorPanel(tenant.id, panelId);
      if (panel.status !== "active") throw new Error("Panneau archivé : les calculs conservés restent consultables, aucune nouvelle comparaison.");
      if (!keywordSetId) throw new Error("Un ensemble de mots-clés déclaré est requis (keywordSetId) : l’écart compare une demande déclarée, jamais une base inventée.");
      const set = getKeywordSet(tenant.id, keywordSetId);
      if (!set.items.length) throw new Error("L’ensemble de mots-clés déclaré est vide.");
      const sampleMinimum = num(ctx.body.sampleMinimum, GAP_SAMPLE_MINIMUM_DEFAULT, 5, 500);
      const cohorts = listPanelCohorts(tenant.id, panelId);
      // Without an explicit window, the latest retained cohort of the panel is
      // the only honest default: a comparison never crosses cohorts.
      const requested = str(ctx.body.windowStart) && str(ctx.body.windowEnd)
        ? cohortFromBody(ctx.body, panel)
        : cohorts.length ? cohorts[cohorts.length - 1].cohort : cohortFromBody(ctx.body, panel);
      const observations = listPanelObservations(tenant.id, panelId, requested);
      if (!observations.length) {
        if (cohorts.length) {
          const last = cohorts[cohorts.length - 1];
          return {
            refused: true,
            incompatibilities: cohortIncompatibilities(requested, last.cohort),
            observedCohort: last.cohort,
            note: "Cohortes non appariées : la comparaison est refusée avec les incompatibilités listées, jamais fusionnée en un graphique.",
          };
        }
        return { data: [], rows: [], unknownReason: "Aucun import pour cette cohorte sur cette fenêtre : rien n’est inventé.", panel: { id: panel.id, version: panel.version }, cohort: requested, note: GAP_NOTE };
      }
      const intentsRaw = (ctx.body.intents ?? {}) as Record<string, unknown>;
      const intents: Record<string, IntentKind> = {};
      for (const [norm, value] of Object.entries(intentsRaw)) {
        if (typeof value === "string" && INTENTS.includes(value as IntentKind)) intents[norm] = value as IntentKind;
      }
      const feasibilityRaw = (ctx.body.feasibility ?? {}) as Record<string, unknown>;
      const feasibility: Record<string, FeasibilityKind> = {};
      for (const [norm, value] of Object.entries(feasibilityRaw)) {
        if (typeof value === "string" && FEASIBILITY_KINDS.includes(value as FeasibilityKind)) feasibility[norm] = value as FeasibilityKind;
      }
      const computation = computeKeywordGap({
        panel,
        cohort: requested,
        keywords: set.items.map((item) => ({ keyword: item.keyword, norm: item.norm, intent: intents[item.norm] ?? null })),
        observations,
        feasibility,
        sampleMinimum,
      });
      retainGapComputation(tenant.id, {
        computationId: computation.computationId,
        panelId: computation.panelId,
        panelVersion: computation.panelVersion,
        cohort: computation.cohort,
        keywordSetId: set.id,
        keywordCount: set.items.length,
        metricVersion: computation.metricVersion,
        computedAt: new Date().toISOString(),
        payload: { rows: computation.rows, summary: computation.summary },
      });
      return {
        panel: { id: panel.id, version: panel.version, ownDomain: panel.ownDomain, competitors: panel.competitors.map((c) => c.domain) },
        cohort: requested,
        keywordSet: { id: set.id, name: set.name, keywords: set.items.length },
        metricVersion: GAP_METRIC_VERSION,
        rows: computation.rows,
        summary: computation.summary,
        computations: listGapComputations(tenant.id, panelId),
        note: GAP_NOTE,
      };
    } },

    { path: "/competitor-research/gap/history", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      const computations = listGapComputations(tenant.id, panelId || undefined);
      return { computations, retainedMax: GAP_RETAINED_MAX, note: "Calculs conservés, versionnés et reproductibles : un même panneau, une même cohorte et une même version de définition redonnent toujours les mêmes lignes." };
    } },

    { path: "/competitor-research/gap/get", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const computationId = str(ctx.body.computationId);
      if (!computationId) throw new Error("computationId requis.");
      const record = getGapComputation(tenant.id, computationId);
      return { computation: record, metricVersion: record.metricVersion, note: GAP_NOTE };
    } },
  ];
}
