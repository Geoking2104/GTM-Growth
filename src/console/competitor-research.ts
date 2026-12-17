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
import { ANSWER_JUDGE_VERSION, CONFIDENCE_MIN_MEDIUM, judgeResponse, sampleConfidence, type ConfidenceLevel, type JudgeBrand, type Sentiment } from "./answer-metrics.js";
import {
  ATLAS_METRIC_VERSION,
  BACKLINK_GAP_METRIC_VERSION,
  BACKLINK_IMPORT_MAX,
  BACKLINK_SAMPLE_MINIMUM_DEFAULT,
  COMPETITORS_MAX,
  GAP_METRIC_VERSION,
  GAP_RETAINED_MAX,
  GAP_SAMPLE_MINIMUM_DEFAULT,
  OBSERVATION_IMPORT_MAX,
  ADS_IMPORT_MAX,
  ADS_METRIC_VERSION,
  PLA_IMPORT_MAX,
  PLA_METRIC_VERSION,
  POSITION_TRACKING_METRIC_VERSION,
  TOP_PAGES_METRIC_VERSION,
  TRAFFIC_IMPORT_MAX,
  TRAFFIC_MARKET_METRIC_VERSION,
  AI_METRIC_VERSION,
  ASSISTANT_METRIC_VERSION,
  DISPLAY_METRIC_VERSION,
  createBacklinkProspect,
  importAdObservations,
  importAdSpend,
  importBacklinkEdges,
  importConfirmedFacts,
  importCreatives,
  importMarketSize,
  importPlaObservations,
  importTrafficRecords,
  listBacklinkProspects,
  listAdCohorts,
  listAdCopies,
  listAdObservations,
  listAdSpends,
  addAiCohortPrompts,
  approveAiCohort,
  archiveAiCohort,
  createAiCohort,
  importAiAnswers,
  listAiAnswers,
  listAiCohorts,
  listAiMentions,
  reviewAiMention,
  listConfirmedFacts,
  createAssistantCorrection,
  getAssistantAnswer,
  listAssistantAnswers,
  listAssistantCorrections,
  retainAssistantAnswer,
  setAssistantAnswerHelpful,
  ASSISTANT_QUESTION_KINDS,
  listCreatives,
  listCreativeClaims,
  listPlaCopies,
  listPlaObservations,
  listMarketSizes,
  listPanelBacklinks,
  listPanelMethodCohorts,
  listTrafficRecords,
  setBacklinkProspectStatus,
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
  normalizeKeyword,
  removeCompetitorFromPanel,
  retainGapComputation,
  validateCohort,
  type BacklinkEdgeInput,
  type BacklinkEdgeRow,
  type BacklinkProspectRow,
  type BacklinkVerification,
  type CohortDescriptor,
  type CompetitorPanelRow,
  type AdCopyRow,
  type AdObservationInput,
  type AdObservationRow,
  type AdSpendRow,
  type AdsMethod,
  type AiAnswerInput,
  type AiAnswerRow,
  type AiCohortRow,
  type AiCohortStatus,
  type AiEngine,
  type AiHumanReview,
  type AiMentionRow,
  type AiPromptDraft,
  type AiPromptSource,
  type AiPromptStatus,
  type AssistantAnswerRow,
  type AssistantQuestionKind,
  type GapComputationRecord,
  type ConfirmedFactRow,
  type CreativeClaimRow,
  type CreativeInput,
  type CreativeMethod,
  type CreativeRow,
  type PlaCopyRow,
  type PlaObservationInput,
  type PlaObservationRow,
  type PlaMethod,
  type FeasibilityKind,
  type GapType,
  type IntentKind,
  type MarketSizeRow,
  type ObservationInput,
  type ObservationMethod,
  type RankObservationRow,
  type TrafficConfidence,
  type TrafficKind,
  type TrafficRecordInput,
  type TrafficRecordRow,
  type TrafficSource,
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

/* ---------------- backlink-gap-v1 engine (CR-03) ---------------- */

/** Editorial quality is never a score of authority: a confirmed editorial link
 * counts 1.0, a host-graph edge counts 0.5, and the distinction stays visible. */
export const EDITORIAL_QUALITY: Record<BacklinkVerification, number> = { "confirmed-editorial": 1.0, "host-graph": 0.5 };

export interface BacklinkGapRow {
  gapId: string;
  referringDomain: string;
  linksToOwn: number;
  linksToCompetitors: Record<string, number>;
  /** Number of declared competitors earning at least one link from this referring domain (0-4). */
  competitorsLinking: number;
  editorialQuality: number;
  /** Manual relevance (0-1) declared by the operator: null keeps the score Unknown, it is never guessed. */
  relevance: number | null;
  /** Gap = competitors linking (0-4) x relevance (0-1) x editorial quality (1.0 confirmed, 0.5 host-graph). */
  gapScore: number | null;
  anchors: string[];
  /** Source URL of the first competitor edge: the public proof page, never invented. */
  proofPage: string | null;
  prospectStatus: "none" | "draft" | "approved" | "revoked" | "ignored";
  evidenceIds: string[];
}

export interface BacklinkGapSummary {
  referringDomains: number;
  /** Observed edges per target domain: the sample is disclosed, never inflated. */
  edges: Array<{ domain: string; edges: number }>;
  sampleMinimum: number;
  insufficientSample: boolean;
  confidence: "low" | "medium";
}

export interface BacklinkGapComputation {
  computationId: string;
  panelId: string;
  panelVersion: number;
  metricVersion: string;
  methodCohort: string;
  rows: BacklinkGapRow[];
  summary: BacklinkGapSummary;
}

/** Compute the backlink gap from retained edges of one method cohort. Pure and
 * deterministic: same panel version, same method cohort, same edges →
 * byte-identical rows and identifiers. An unobserved side is an absence inside
 * the disclosed sample, never a proof of absence. */
export function computeBacklinkGap(input: {
  panel: CompetitorPanelRow;
  methodCohort: string;
  edges: BacklinkEdgeRow[];
  relevance?: Record<string, number>;
  prospects?: BacklinkProspectRow[];
  sampleMinimum?: number;
}): BacklinkGapComputation {
  const panel = input.panel;
  const sampleMinimum = input.sampleMinimum ?? BACKLINK_SAMPLE_MINIMUM_DEFAULT;
  const competitors = panel.competitors.map((c) => c.domain);
  const byReferring = new Map<string, BacklinkEdgeRow[]>();
  for (const edge of input.edges) {
    const list = byReferring.get(edge.sourceDomain) ?? [];
    list.push(edge);
    byReferring.set(edge.sourceDomain, list);
  }
  const prospectsFor = (referringDomain: string): BacklinkProspectRow | null => {
    const matches = (input.prospects ?? []).filter((p) => p.methodCohort === input.methodCohort && p.referringDomain === referringDomain);
    return matches.sort((a, b) => (a.updatedAt === b.updatedAt ? a.prospectId.localeCompare(b.prospectId) : a.updatedAt.localeCompare(b.updatedAt)))[0] ?? null;
  };
  const rows: BacklinkGapRow[] = [...byReferring.entries()]
    .map(([referringDomain, edges]): BacklinkGapRow => {
      const toCompetitor = edges.filter((e) => competitors.includes(e.targetDomain));
      const linksToCompetitors: Record<string, number> = {};
      for (const domain of competitors) linksToCompetitors[domain] = edges.filter((e) => e.targetDomain === domain).length;
      const competitorsLinking = competitors.filter((domain) => linksToCompetitors[domain] > 0).length;
      const editorialQuality = toCompetitor.some((e) => e.verification === "confirmed-editorial") ? EDITORIAL_QUALITY["confirmed-editorial"] : EDITORIAL_QUALITY["host-graph"];
      const relevance = input.relevance?.[referringDomain] ?? null;
      const proofEdge = toCompetitor.slice().sort((a, b) => a.edgeId.localeCompare(b.edgeId))[0] ?? null;
      return {
        gapId: hash(`${panel.version}|${input.methodCohort}|${referringDomain}`).slice(0, 32),
        referringDomain,
        linksToOwn: edges.filter((e) => e.targetDomain === panel.ownDomain).length,
        linksToCompetitors,
        competitorsLinking,
        editorialQuality,
        relevance,
        gapScore: relevance === null ? null : Math.round(competitorsLinking * relevance * editorialQuality * 100) / 100,
        anchors: [...new Set(edges.map((e) => e.anchor).filter((a): a is string => !!a))].sort().slice(0, 3),
        proofPage: proofEdge ? proofEdge.sourceUrl : null,
        prospectStatus: prospectsFor(referringDomain)?.status ?? "none",
        evidenceIds: edges.map((e) => e.evidenceId).sort(),
      };
    })
    .sort((a, b) => (b.gapScore ?? -1) - (a.gapScore ?? -1) || b.competitorsLinking - a.competitorsLinking || a.referringDomain.localeCompare(b.referringDomain));
  const edgesPerDomain = [panel.ownDomain, ...competitors].map((domain) => ({ domain, edges: input.edges.filter((e) => e.targetDomain === domain).length }));
  const insufficientSample = edgesPerDomain.some((s) => s.edges < sampleMinimum);
  return {
    computationId: hash(`${panel.id}|${panel.version}|backlink|${input.methodCohort}|${input.edges.length}`).slice(0, 32),
    panelId: panel.id,
    panelVersion: panel.version,
    metricVersion: BACKLINK_GAP_METRIC_VERSION,
    methodCohort: input.methodCohort,
    rows,
    summary: {
      referringDomains: rows.length,
      edges: edgesPerDomain,
      sampleMinimum,
      insufficientSample,
      confidence: insufficientSample ? "low" : "medium",
    },
  };
}

/* ---------------- position-tracking-v1 engine (CR-05) ---------------- */

/** Length of one cohort window in days: two windows are only comparable when
 * they are equal, never when one is a month and the other a quarter. */
export function cohortWindowDays(cohort: CohortDescriptor): number {
  return Math.round((Date.parse(cohort.windowEnd) - Date.parse(cohort.windowStart)) / 86_400_000) + 1;
}

/** Why two windows cannot be compared for tracking, listed explicitly: a
 * mismatched pair is a refusal, never a merged chart. */
export function trackingIncompatibilities(current: CohortDescriptor, previous: CohortDescriptor): string[] {
  const out: string[] = [];
  if (current.engine !== previous.engine) out.push(`moteur : ${current.engine} ≠ ${previous.engine}`);
  if (current.market !== previous.market) out.push(`marché : ${current.market} ≠ ${previous.market}`);
  if (current.locale !== previous.locale) out.push(`langue : ${current.locale} ≠ ${previous.locale}`);
  if (current.device !== previous.device) out.push(`appareil : ${current.device} ≠ ${previous.device}`);
  if (current.depth !== previous.depth) out.push(`profondeur : top ${current.depth} ≠ top ${previous.depth}`);
  if (cohortWindowDays(current) !== cohortWindowDays(previous)) {
    out.push(`fenêtres de longueurs différentes : ${cohortWindowDays(current)} j ≠ ${cohortWindowDays(previous)} j`);
  }
  if (previous.windowEnd >= current.windowStart) {
    out.push(`fenêtres chevauchantes ou inversées : ${previous.windowStart} → ${previous.windowEnd} n’est pas avant ${current.windowStart} → ${current.windowEnd}`);
  }
  return out;
}

export interface TrackingPairNote { domain: string; reason: string }

export interface PositionTrackingRow {
  trackingId: string;
  keyword: string;
  norm: string;
  ownDomain: string;
  ownPosition: number | null;
  ownPreviousPosition: number | null;
  /** Positions lost vs the previous equal window (positive = dropped). Null = no strictly comparable pair: never a zero, never a proof of absence. */
  ownChange: number | null;
  competitorPositions: Record<string, number | null>;
  competitorPreviousPositions: Record<string, number | null>;
  competitorChanges: Record<string, number | null>;
  /** Own alert level: a drop of 3+ positions is a warning, 10+ is critical, never a causal claim. */
  alert: "none" | "warning" | "critical";
  /** Domains without an observation in the current cohort: absence of observation is never a proof of absence. */
  noObservation: string[];
  /** Why a change is Unknown: an unmatched or method-mismatched pair stays Unknown, never guessed. */
  pairNotes: TrackingPairNote[];
  evidenceIds: string[];
}

export interface PositionTrackingAlert {
  alertId: string;
  kind: "warning" | "critical" | "new-competitor-top-3" | "competitor-content-change" | "ai-sov-drop";
  /** Absent for the panel-level AI SoV drop alert: it is not a keyword pair. */
  keyword?: string;
  norm?: string;
  domain: string;
  /** Positions before/after when they apply: null = unobserved even when the declared pages are compared. */
  fromPosition?: number | null;
  toPosition?: number | null;
  /** Declared pages behind a competitor content change: operator-imported URLs, never scraped. */
  fromUrl?: string | null;
  toUrl?: string | null;
  /** Own Share of Voice before/after the drop: validated mentions only, panel-level formula. */
  sov?: { before: AiRational; now: AiRational } | null;
  /** Before/after evidence: the pair's previous then current observation identifiers, or the validated mention evidence. */
  evidenceIds: string[];
}

export interface PositionTrackingComputation {
  computationId: string;
  panelId: string;
  panelVersion: number;
  metricVersion: string;
  cohort: CohortDescriptor;
  previousCohort: CohortDescriptor | null;
  rows: PositionTrackingRow[];
  alerts: PositionTrackingAlert[];
  summary: {
    keywords: number;
    /** Strictly comparable pairs per domain: the denominator of every change. */
    matchedPairs: Array<{ domain: string; matched: number }>;
    alertCounts: Record<PositionTrackingAlert["kind"], number>;
    samples: Array<{ domain: string; observed: number }>;
    sampleMinimum: number;
    insufficientSample: boolean;
    confidence: "low" | "medium";
  };
}

/** Compute the position tracking vs competitors from the retained observations
 * of two strictly comparable windows. Pure and deterministic: same panel
 * version, same windows, same observations → byte-identical rows and alert
 * identifiers. A pair only compares when both windows hold an observation of
 * the same keyword, domain and method — anything else stays Unknown with its
 * reason, never a zero and never a proof of absence. */
export function computePositionTracking(input: {
  panel: CompetitorPanelRow;
  cohort: CohortDescriptor;
  previousCohort: CohortDescriptor | null;
  keywords: GapKeywordInput[];
  observations: RankObservationRow[];
  previousObservations: RankObservationRow[];
  sampleMinimum?: number;
  /** Panel-level own Share of Voice before/after (validated mentions only), for the
   * AI SoV drop alert. Null values (no validated mention in a window) mean no
   * alert — never a claim that the Share of Voice did not drop. */
  aiSov?: { before: AiRational | null; now: AiRational | null; evidenceIds: string[] } | null;
}): PositionTrackingComputation {
  const panel = input.panel;
  const sampleMinimum = input.sampleMinimum ?? GAP_SAMPLE_MINIMUM_DEFAULT;
  const domains = [panel.ownDomain, ...panel.competitors.map((c) => c.domain)];
  const current = latestObservations(input.observations.filter((o) => domains.includes(o.domain)));
  const previous = input.previousCohort
    ? latestObservations(input.previousObservations.filter((o) => domains.includes(o.domain)))
    : new Map<string, RankObservationRow>();
  const key = cohortKey(input.cohort);
  const prevKey = input.previousCohort ? cohortKey(input.previousCohort) : "";
  const alertCounts: Record<PositionTrackingAlert["kind"], number> = { warning: 0, critical: 0, "new-competitor-top-3": 0, "competitor-content-change": 0, "ai-sov-drop": 0 };
  const matched = new Map<string, number>(domains.map((domain): [string, number] => [domain, 0]));
  const alerts: PositionTrackingAlert[] = [];
  const rows: PositionTrackingRow[] = input.keywords
    .slice()
    .sort((a, b) => a.norm.localeCompare(b.norm))
    .map((kw): PositionTrackingRow => {
      const positions: Record<string, number | null> = {};
      const previousPositions: Record<string, number | null> = {};
      const changes: Record<string, number | null> = {};
      const pairNotes: TrackingPairNote[] = [];
      const evidenceIds: string[] = [];
      const noObservation: string[] = [];
      for (const domain of domains) {
        const now = current.get(`${kw.norm}|${domain}`) ?? null;
        const before = previous.get(`${kw.norm}|${domain}`) ?? null;
        if (now) evidenceIds.push(now.observationId); else noObservation.push(domain);
        if (before) evidenceIds.push(before.observationId);
        positions[domain] = now ? now.position : null;
        previousPositions[domain] = before ? before.position : null;
        if (!now && !before) {
          changes[domain] = null;
          pairNotes.push({ domain, reason: "aucune observation dans aucune des deux fenêtres" });
          continue;
        }
        if (!now || !before) {
          changes[domain] = null;
          pairNotes.push({ domain, reason: now ? "aucune observation dans la fenêtre précédente" : "aucune observation dans la fenêtre courante" });
          continue;
        }
        if (now.method !== before.method) {
          // Same keyword, same domain, different method: the pair is not strictly comparable and stays Unknown.
          changes[domain] = null;
          pairNotes.push({ domain, reason: `méthodes différentes (${before.method} puis ${now.method}) : la paire n’est pas strictement comparable` });
          continue;
        }
        // Competitor content change: both declared pages are operator-imported
        // URLs; a change under the same URL is unobservable from imports and
        // never guessed. The alert names the two declared pages (before →
        // after) with the pair's before/after evidence, positions or not.
        if (domain !== panel.ownDomain && before.url !== null && now.url !== null && before.url !== now.url) {
          alertCounts["competitor-content-change"] += 1;
          alerts.push({ alertId: hash(`competitor-content-change|${key}|${prevKey}|${kw.norm}|${domain}`).slice(0, 32), kind: "competitor-content-change", keyword: kw.keyword, norm: kw.norm, domain, fromPosition: before.position, toPosition: now.position, fromUrl: before.url, toUrl: now.url, evidenceIds: [before.observationId, now.observationId] });
        }
        if (before.position === null || now.position === null) {
          changes[domain] = null;
          pairNotes.push({
            domain,
            reason: before.position === null && now.position === null
              ? "position non observée dans les deux fenêtres"
              : before.position === null ? "position non observée dans la fenêtre précédente" : "position non observée dans la fenêtre courante",
          });
          continue;
        }
        matched.set(domain, (matched.get(domain) ?? 0) + 1);
        const change = now.position - before.position; // positive = positions lost
        changes[domain] = change;
        if (domain === panel.ownDomain && change >= 10) {
          alertCounts.critical += 1;
          alerts.push({ alertId: hash(`critical|${key}|${prevKey}|${kw.norm}|${domain}`).slice(0, 32), kind: "critical", keyword: kw.keyword, norm: kw.norm, domain, fromPosition: before.position, toPosition: now.position, evidenceIds: [before.observationId, now.observationId] });
        } else if (domain === panel.ownDomain && change >= 3) {
          alertCounts.warning += 1;
          alerts.push({ alertId: hash(`warning|${key}|${prevKey}|${kw.norm}|${domain}`).slice(0, 32), kind: "warning", keyword: kw.keyword, norm: kw.norm, domain, fromPosition: before.position, toPosition: now.position, evidenceIds: [before.observationId, now.observationId] });
        }
        if (domain !== panel.ownDomain && now.position <= 3 && before.position > 3) {
          alertCounts["new-competitor-top-3"] += 1;
          alerts.push({ alertId: hash(`new-competitor-top-3|${key}|${prevKey}|${kw.norm}|${domain}`).slice(0, 32), kind: "new-competitor-top-3", keyword: kw.keyword, norm: kw.norm, domain, fromPosition: before.position, toPosition: now.position, evidenceIds: [before.observationId, now.observationId] });
        }
      }
      const ownChange = changes[panel.ownDomain];
      return {
        trackingId: hash(`${panel.version}|${key}|${prevKey}|${kw.norm}`).slice(0, 32),
        keyword: kw.keyword,
        norm: kw.norm,
        ownDomain: panel.ownDomain,
        ownPosition: positions[panel.ownDomain],
        ownPreviousPosition: previousPositions[panel.ownDomain],
        ownChange,
        competitorPositions: Object.fromEntries(panel.competitors.map((c) => [c.domain, positions[c.domain]])),
        competitorPreviousPositions: Object.fromEntries(panel.competitors.map((c) => [c.domain, previousPositions[c.domain]])),
        competitorChanges: Object.fromEntries(panel.competitors.map((c) => [c.domain, changes[c.domain]])),
        alert: ownChange !== null && ownChange >= 10 ? "critical" : ownChange !== null && ownChange >= 3 ? "warning" : "none",
        noObservation,
        pairNotes,
        evidenceIds: evidenceIds.sort(),
      };
    });
  const observedPerDomain = new Map<string, number>();
  for (const obs of current.values()) observedPerDomain.set(obs.domain, (observedPerDomain.get(obs.domain) ?? 0) + 1);
  const samples = domains.map((domain) => ({ domain, observed: observedPerDomain.get(domain) ?? 0 }));
  const insufficientSample = samples.some((s) => s.observed < sampleMinimum);
  // Panel-level AI SoV drop: both windows carry validated mentions (values are
  // non-null) and the own Share of Voice decreased. A measured difference with
  // explicit numerators and denominators — never a causal claim, and no AI data
  // in a window means no alert, never a proof that the SoV did not drop.
  const aiSovInput = input.aiSov;
  if (aiSovInput && aiSovInput.before !== null && aiSovInput.now !== null
    && aiSovInput.before.value !== null && aiSovInput.now.value !== null
    && aiSovInput.now.value < aiSovInput.before.value) {
    alertCounts["ai-sov-drop"] += 1;
    alerts.push({ alertId: hash(`ai-sov-drop|${key}|${prevKey}|${panel.ownDomain}`).slice(0, 32), kind: "ai-sov-drop", domain: panel.ownDomain, sov: { before: aiSovInput.before, now: aiSovInput.now }, evidenceIds: aiSovInput.evidenceIds });
  }
  const kindOrder: Record<PositionTrackingAlert["kind"], string> = { critical: "1", warning: "2", "new-competitor-top-3": "3", "competitor-content-change": "4", "ai-sov-drop": "5" };
  alerts.sort((a, b) => kindOrder[a.kind].localeCompare(kindOrder[b.kind]) || (a.norm ?? "").localeCompare(b.norm ?? "") || a.domain.localeCompare(b.domain));
  return {
    computationId: hash(`${panel.id}|${panel.version}|tracking|${key}|${prevKey}|${input.keywords.length}`).slice(0, 32),
    panelId: panel.id,
    panelVersion: panel.version,
    metricVersion: POSITION_TRACKING_METRIC_VERSION,
    cohort: input.cohort,
    previousCohort: input.previousCohort,
    rows,
    alerts,
    summary: {
      keywords: rows.length,
      matchedPairs: domains.map((domain) => ({ domain, matched: matched.get(domain) ?? 0 })),
      alertCounts,
      samples,
      sampleMinimum,
      insufficientSample,
      confidence: insufficientSample ? "low" : "medium",
    },
  };
}

/* ---------------- atlas-v1 engine (CR-07) ---------------- */

export interface AtlasDomainRow {
  domain: string;
  isOwn: boolean;
  /** Distinct keywords with a retained observation for this domain in the matched cohort. Null = no retained observation cohort: Unknown, never zero. */
  observedKeywords: number | null;
  /** Keywords observed for both this domain and the own domain in the cohort. */
  sharedKeywords: number | null;
  /** Keywords observed for this domain and not for the own domain: a count inside the observed sample, never a proof of absence. */
  missingKeywords: number | null;
  /** Distinct referring domains in the retained backlink sample. Null = no sample for the method cohort: Unknown, never zero. */
  referringDomains: number | null;
  /** Edges targeting the domain in the sample: the disclosed coverage, never the whole web. */
  backlinkEdges: number | null;
  lastObservedAt: string | null;
  /** Distinct observation methods retained for this domain in the cohort: the method is part of the evidence. */
  methods: string[];
  /** Observations retained for this domain in the cohort: the denominator of every keyword KPI. */
  sample: number;
  insufficientSample: boolean;
  evidenceIds: string[];
  evidenceCount: number;
  unknownReasons: string[];
}

export interface AtlasTrendPoint {
  windowStart: string;
  windowEnd: string;
  /** Distinct observed keywords per domain in that equal window, never merged across cohorts. */
  perDomain: Record<string, number>;
}

export interface AtlasComputation {
  computationId: string;
  panelId: string;
  panelVersion: number;
  metricVersion: string;
  cohort: CohortDescriptor | null;
  methodCohort: string | null;
  domains: AtlasDomainRow[];
  trend: AtlasTrendPoint[];
  /** Sum of the top 5 opportunities of the latest retained keyword-gap computation: a transparent hypothesis, never a measurement. */
  opportunity: {
    status: "retained" | "unknown";
    computationId: string | null;
    metricVersion: string | null;
    formula: string;
    top: Array<{ keyword: string; gapType: GapType; score: number | null }>;
    sum: number | null;
    unknownReason: string | null;
  };
  /** AI share of voice only exists from validated mentions (phase 3): it stays Unknown here, never estimated. */
  aiShareOfVoice: { status: "unknown"; reason: string };
  /** Competitor traffic is never presented as Measured: without a declared import it stays Unknown, never estimated. */
  traffic: { status: "unknown"; reason: string };
  summary: { sampleMinimum: number; insufficientSample: boolean; confidence: "low" | "medium"; competitors: number };
}

/** Compute the competitor atlas from the retained observations of one matched
 * cohort and the retained backlink edges of one method cohort. Pure and
 * deterministic: same panel version, same cohorts, same retained evidence →
 * byte-identical rows. There is no Authority Score and no traffic estimate:
 * an unobserved side stays Unknown with its reason, never a zero and never a
 * proof of absence. */
export function computeAtlas(input: {
  panel: CompetitorPanelRow;
  cohort: CohortDescriptor | null;
  observations: RankObservationRow[];
  trendWindows: Array<{ cohort: CohortDescriptor; observations: RankObservationRow[] }>;
  methodCohort: string | null;
  edges: BacklinkEdgeRow[];
  opportunity?: { computationId: string; metricVersion: string; top: Array<{ keyword: string; gapType: GapType; score: number | null }> } | null;
  sampleMinimum?: number;
}): AtlasComputation {
  const panel = input.panel;
  const sampleMinimum = input.sampleMinimum ?? GAP_SAMPLE_MINIMUM_DEFAULT;
  const domains = [panel.ownDomain, ...panel.competitors.map((c) => c.domain)];
  const latest = latestObservations(input.observations.filter((o) => domains.includes(o.domain)));
  const normsByDomain = new Map<string, Set<string>>(domains.map((d): [string, Set<string>] => [d, new Set()]));
  const lastObservedAt = new Map<string, string>(domains.map((d): [string, string] => [d, ""]));
  const methodsByDomain = new Map<string, Set<string>>(domains.map((d): [string, Set<string>] => [d, new Set()]));
  const evidenceByDomain = new Map<string, string[]>(domains.map((d): [string, string[]] => [d, []]));
  for (const obs of latest.values()) {
    normsByDomain.get(obs.domain)!.add(obs.norm);
    if (obs.observedAt > (lastObservedAt.get(obs.domain) ?? "")) lastObservedAt.set(obs.domain, obs.observedAt);
    methodsByDomain.get(obs.domain)!.add(obs.method);
    evidenceByDomain.get(obs.domain)!.push(obs.observationId);
  }
  const referringByDomain = new Map<string, { domains: Set<string>; edges: number }>(domains.map((d): [string, { domains: Set<string>; edges: number }] => [d, { domains: new Set(), edges: 0 }]));
  for (const edge of input.edges) {
    const entry = referringByDomain.get(edge.targetDomain);
    if (!entry) continue;
    entry.domains.add(edge.sourceDomain);
    entry.edges += 1;
  }
  const hasCohort = input.cohort !== null;
  const hasSample = input.methodCohort !== null;
  const rows: AtlasDomainRow[] = domains.map((domain): AtlasDomainRow => {
    const unknownReasons: string[] = [];
    if (!hasCohort) unknownReasons.push("aucune cohorte d’observations retenue : les KPI mots-clés restent Unknown, rien n’est inventé");
    if (!hasSample) unknownReasons.push("aucun échantillon de backlinks importé : les domaines référents restent Unknown, jamais zéro");
    const mine = normsByDomain.get(domain)!;
    const ownNorms = normsByDomain.get(panel.ownDomain)!;
    const evidence = (evidenceByDomain.get(domain) ?? []).sort();
    const backlinks = referringByDomain.get(domain)!;
    return {
      domain,
      isOwn: domain === panel.ownDomain,
      observedKeywords: hasCohort ? mine.size : null,
      sharedKeywords: hasCohort ? [...mine].filter((n) => ownNorms.has(n)).length : null,
      missingKeywords: hasCohort ? (domain === panel.ownDomain ? 0 : [...mine].filter((n) => !ownNorms.has(n)).length) : null,
      referringDomains: hasSample ? backlinks.domains.size : null,
      backlinkEdges: hasSample ? backlinks.edges : null,
      lastObservedAt: lastObservedAt.get(domain) || null,
      methods: [...(methodsByDomain.get(domain) ?? [])].sort(),
      sample: (evidenceByDomain.get(domain) ?? []).length,
      insufficientSample: hasCohort && mine.size < sampleMinimum,
      evidenceIds: evidence.slice(0, 5),
      evidenceCount: evidence.length,
      unknownReasons,
    };
  });
  // Trend: observed keywords per domain across the comparable equal windows
  // only (the route already filters them), chronological, never merged.
  const trend: AtlasTrendPoint[] = input.trendWindows
    .slice()
    .sort((a, b) => a.cohort.windowEnd.localeCompare(b.cohort.windowEnd) || a.cohort.windowStart.localeCompare(b.cohort.windowStart))
    .map((window) => {
      const seen = new Map<string, Set<string>>(domains.map((d): [string, Set<string>] => [d, new Set()]));
      for (const obs of latestObservations(window.observations.filter((o) => domains.includes(o.domain))).values()) {
        seen.get(obs.domain)!.add(obs.norm);
      }
      return {
        windowStart: window.cohort.windowStart,
        windowEnd: window.cohort.windowEnd,
        perDomain: Object.fromEntries(domains.map((d): [string, number] => [d, seen.get(d)!.size])),
      };
    });
  const opportunityInput = input.opportunity ?? null;
  const opportunity = opportunityInput
    ? (() => {
      const top = opportunityInput.top.filter((t) => t.score !== null).slice(0, 5);
      return {
        status: "retained" as const,
        computationId: opportunityInput.computationId,
        metricVersion: opportunityInput.metricVersion,
        formula: "Opportunité = Pondération d’écart × Pondération d’intention × Faisabilité (gap-v1, hypothèse pondérée transparente)",
        top,
        sum: top.length ? Math.round(top.reduce((acc, t) => acc + (t.score ?? 0), 0) * 10) / 10 : null,
        unknownReason: null,
      };
    })()
    : {
      status: "unknown" as const,
      computationId: null,
      metricVersion: null,
      formula: "Opportunité = Pondération d’écart × Pondération d’intention × Faisabilité (gap-v1, hypothèse pondérée transparente)",
      top: [],
      sum: null,
      unknownReason: "Aucun calcul d’écart de mots-clés conservé pour ce panneau : l’opportunité reste Unknown avec sa raison, jamais inventée.",
    };
  const insufficientSample = rows.some((row) => row.insufficientSample);
  return {
    computationId: hash(`${panel.id}|${panel.version}|atlas|${input.cohort ? cohortKey(input.cohort) : "none"}|${input.methodCohort ?? "none"}|${input.observations.length}|${input.edges.length}`).slice(0, 32),
    panelId: panel.id,
    panelVersion: panel.version,
    metricVersion: ATLAS_METRIC_VERSION,
    cohort: input.cohort,
    methodCohort: input.methodCohort,
    domains: rows,
    trend,
    opportunity,
    aiShareOfVoice: { status: "unknown", reason: "La part de voix IA n’est mesurée qu’à partir de mentions validées (phase 3) : elle reste Unknown ici, jamais estimée." },
    traffic: { status: "unknown", reason: "Le trafic d’un concurrent n’est jamais présenté comme mesuré : sans import déclaré, il reste Unknown, jamais estimé." },
    summary: { sampleMinimum, insufficientSample, confidence: insufficientSample ? "low" : "medium", competitors: panel.competitors.length },
  };
}

/* ---------------- traffic-market-v1 engine (CR-09) ---------------- */

export interface TrafficMarketDomainRow {
  domain: string;
  isOwn: boolean;
  /** Measured is only ever the own domain (the store refuses a measured
   * competitor record); null = no retained record: Unknown, never zero. */
  kind: TrafficKind | null;
  periodStart: string | null;
  periodEnd: string | null;
  visitsLow: number | null;
  visitsHigh: number | null;
  /** Point value exists only for a Measured own record: an estimate is always a range. */
  visitsPoint: number | null;
  channels: Record<string, number | null> | null;
  confidence: TrafficConfidence | null;
  method: string | null;
  sampleSize: number | null;
  source: TrafficSource | null;
  evidenceId: string | null;
  unknownReason: string | null;
}

export interface TrafficMarketComputation {
  computationId: string;
  panelId: string;
  panelVersion: number;
  metricVersion: string;
  /** True only when every retained latest record shares one identical window:
   * a comparison across different windows is refused, never merged. */
  comparableWindows: boolean;
  rows: TrafficMarketDomainRow[];
  market: {
    /** Category players from the declared panel only, never inferred. */
    players: Array<{ domain: string; isOwn: boolean }>;
    /** Share of the distinct observed keywords of the matched cohort: an
     * observed share with its denominator, never a market share. */
    keywordShares: Array<{ domain: string; observedKeywords: number | null; share: number | null }>;
    /** Share of the observed backlink sample edges, with the sample disclosed. */
    backlinkShares: Array<{ domain: string; edges: number | null; share: number | null }>;
    /** Imported market size with its source and date, or null: never computed. */
    marketSize: MarketSizeRow | null;
  };
  /** Observed overlap of keyword sets and referring domains: never an audience overlap. */
  overlap: {
    keywords: Array<{ domain: string; sharedWithOwn: number | null }>;
    referringDomains: Array<{ domain: string; sharedWithOwn: number | null }>;
  };
  summary: {
    cohort: CohortDescriptor | null;
    methodCohort: string | null;
    observedKeywordsTotal: number | null;
    edgesTotal: number | null;
    confidence: "low" | "medium";
  };
}

/** Compute the traffic and market overview from the retained traffic records,
 * the retained observations of one matched cohort and the retained backlink
 * sample of one method cohort. Pure and deterministic: same panel version,
 * same retained evidence → byte-identical rows. Own traffic alone can be
 * Measured; a competitor is only ever Estimated with its method and source;
 * nothing without an import is a zero — it stays Unknown with its reason. */
export function computeTrafficMarket(input: {
  panel: CompetitorPanelRow;
  records: TrafficRecordRow[];
  cohort: CohortDescriptor | null;
  observations: RankObservationRow[];
  methodCohort: string | null;
  edges: BacklinkEdgeRow[];
  marketSize: MarketSizeRow | null;
}): TrafficMarketComputation {
  const panel = input.panel;
  const domains = [panel.ownDomain, ...panel.competitors.map((c) => c.domain)];
  const latestRecord = new Map<string, TrafficRecordRow>();
  for (const domain of domains) {
    const kept = input.records
      .filter((record) => record.domain === domain)
      .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || b.periodStart.localeCompare(a.periodStart) || a.recordId.localeCompare(b.recordId))[0] ?? null;
    if (kept) latestRecord.set(domain, kept);
  }
  const rows: TrafficMarketDomainRow[] = domains.map((domain): TrafficMarketDomainRow => {
    const record = latestRecord.get(domain) ?? null;
    if (!record) {
      return {
        domain, isOwn: domain === panel.ownDomain, kind: null,
        periodStart: null, periodEnd: null, visitsLow: null, visitsHigh: null, visitsPoint: null,
        channels: null, confidence: null, method: null, sampleSize: null, source: null, evidenceId: null,
        unknownReason: "aucun relevé de trafic importé pour ce domaine : le trafic reste Unknown, jamais zéro, jamais estimé",
      };
    }
    return {
      domain, isOwn: domain === panel.ownDomain, kind: record.kind,
      periodStart: record.periodStart, periodEnd: record.periodEnd,
      visitsLow: record.visitsLow, visitsHigh: record.visitsHigh, visitsPoint: record.visitsPoint,
      channels: record.channels, confidence: record.confidence, method: record.method,
      sampleSize: record.sampleSize, source: record.source, evidenceId: record.evidenceId,
      unknownReason: null,
    };
  });
  const windows = new Set(rows.filter((row) => row.periodStart && row.periodEnd).map((row) => `${row.periodStart}|${row.periodEnd}`));
  const comparableWindows = windows.size <= 1;
  // Observed keyword sets per domain, from the latest observation of each
  // keyword in the matched cohort: the denominator of every keyword share.
  const hasCohort = input.cohort !== null;
  const normsByDomain = new Map<string, Set<string>>(domains.map((d): [string, Set<string>] => [d, new Set()]));
  for (const obs of latestObservations(input.observations.filter((o) => domains.includes(o.domain))).values()) {
    normsByDomain.get(obs.domain)!.add(obs.norm);
  }
  const observedKeywordsTotal = hasCohort ? new Set(domains.flatMap((d) => [...normsByDomain.get(d)!])).size : null;
  const keywordShares = domains.map((domain) => {
    const observed = hasCohort ? normsByDomain.get(domain)!.size : null;
    return {
      domain,
      observedKeywords: observed,
      share: observed !== null && observedKeywordsTotal ? Math.round((observed / observedKeywordsTotal) * 10000) / 100 : observed === 0 ? 0 : null,
    };
  });
  // Observed backlink sample shares: edges targeting each panel domain.
  const hasSample = input.methodCohort !== null;
  const edgesByDomain = new Map<string, { edges: number; sources: Set<string> }>(domains.map((d): [string, { edges: number; sources: Set<string> }] => [d, { edges: 0, sources: new Set() }]));
  for (const edge of input.edges) {
    const entry = edgesByDomain.get(edge.targetDomain);
    if (!entry) continue;
    entry.edges += 1;
    entry.sources.add(edge.sourceDomain);
  }
  const edgesTotal = hasSample ? [...edgesByDomain.values()].reduce((acc, entry) => acc + entry.edges, 0) : null;
  const backlinkShares = domains.map((domain) => {
    const edges = hasSample ? edgesByDomain.get(domain)!.edges : null;
    return { domain, edges, share: edges !== null && edgesTotal ? Math.round((edges / edgesTotal) * 10000) / 100 : edges === 0 ? 0 : null };
  });
  const ownNorms = normsByDomain.get(panel.ownDomain)!;
  const ownSources = edgesByDomain.get(panel.ownDomain)!.sources;
  const overlap = {
    // Observed overlap of keyword sets, never an audience overlap.
    keywords: panel.competitors.map((c) => ({
      domain: c.domain,
      sharedWithOwn: hasCohort ? [...normsByDomain.get(c.domain)!].filter((norm) => ownNorms.has(norm)).length : null,
    })),
    referringDomains: panel.competitors.map((c) => ({
      domain: c.domain,
      sharedWithOwn: hasSample ? [...edgesByDomain.get(c.domain)!.sources].filter((source) => ownSources.has(source)).length : null,
    })),
  };
  const confidence: "low" | "medium" = comparableWindows && rows.every((row) => row.kind !== null) ? "medium" : "low";
  return {
    computationId: hash(`${panel.id}|${panel.version}|traffic-market|${input.cohort ? cohortKey(input.cohort) : "none"}|${input.methodCohort ?? "none"}|${input.records.length}|${input.observations.length}|${input.edges.length}`).slice(0, 32),
    panelId: panel.id,
    panelVersion: panel.version,
    metricVersion: TRAFFIC_MARKET_METRIC_VERSION,
    comparableWindows,
    rows,
    market: {
      players: domains.map((domain) => ({ domain, isOwn: domain === panel.ownDomain })),
      keywordShares,
      backlinkShares,
      marketSize: input.marketSize,
    },
    overlap,
    summary: { cohort: input.cohort, methodCohort: input.methodCohort, observedKeywordsTotal, edgesTotal, confidence },
  };
}

/* ---------------- ads-v1 engine (CR-11) ---------------- */

/** The advertising research module is behind an explicit, fail-closed flag:
 * off unless the operator sets COMPETITOR_ADS_V1=true. A missing or mistyped
 * value never enables the module. */
export function adsFlagEnabled(): boolean {
  return String(process.env.COMPETITOR_ADS_V1 ?? "").trim().toLowerCase() === "true";
}

/** One paid keyword row: the latest retained paid sighting of one (domain,
 * keyword) pair inside the window. firstSeen/lastSeen are the retained
 * sighting dates of the pair in the window; the position change is only ever
 * computed on a matched equal window, never across a gap. */
export interface AdsPaidKeywordRow {
  domain: string;
  keyword: string;
  norm: string;
  position: number | null;
  observedAt: string | null;
  firstSeenAt: string | null;
  lastSeenAt: string | null;
  landingPage: string | null;
  adCopyId: string | null;
  previousPosition: number | null;
  /** previous - current, matched equal windows only: positive = moved up,
   * negative = moved down. Null = no matched pair: never zero, never a proof
   * of absence. */
  positionChange: number | null;
}

/** Competitors tab: observed paid keyword overlap. sharedWithOwn is null when
 * the own domain has no paid observation in the window: an absent own side is
 * never a zero overlap. spend is the latest imported range or null: never
 * estimated by GTM Growth. */
export interface AdsCompetitorRow {
  domain: string;
  isOwn: boolean;
  paidKeywords: number;
  sharedWithOwn: number | null;
  uniqueKeywords: number | null;
  spend: AdSpendRow | null;
}

/** Landing pages tab: observed paid landing pages, with their observed
 * keyword and copy counts and their latest retained sighting. */
export interface AdsLandingPageRow {
  landingPage: string;
  domains: string[];
  paidKeywords: number;
  adCopies: number;
  lastSeenAt: string;
}

export interface AdsComputation {
  computationId: string;
  panelId: string;
  panelVersion: number;
  metricVersion: string;
  cohort: CohortDescriptor | null;
  previousCohort: CohortDescriptor | null;
  paidKeywords: AdsPaidKeywordRow[];
  adCopies: AdCopyRow[];
  competitors: AdsCompetitorRow[];
  landingPages: AdsLandingPageRow[];
  unknownReason: string | null;
  confidence: "low" | "medium";
  summary: { observations: number; copies: number; spends: number; matchedPairs: number };
}

/** Deterministic advertising research (`ads-v1`): paid keywords observed in
 * the window, verbatim ad copies with their sighting history, observed
 * keyword overlap between the panel domains, observed landing pages and the
 * imported spend ranges. Spend is never estimated; an unobserved side stays
 * Unknown with its reason, never zero; a position change only exists on a
 * matched equal window. */
export function computeAds(input: {
  panel: CompetitorPanelRow;
  cohort: CohortDescriptor | null;
  previousCohort: CohortDescriptor | null;
  observations: AdObservationRow[];
  previousObservations: AdObservationRow[];
  copies: AdCopyRow[];
  spends: AdSpendRow[];
}): AdsComputation {
  const panel = input.panel;
  const domains = [panel.ownDomain, ...panel.competitors.map((c) => c.domain)];
  // Latest retained sighting per (domain, keyword) inside the window.
  const latest = new Map<string, AdObservationRow>();
  for (const obs of [...input.observations].sort((a, b) => a.observedAt.localeCompare(b.observedAt) || a.observationId.localeCompare(b.observationId))) {
    latest.set(`${obs.domain}|${obs.norm}`, obs);
  }
  const latestPrevious = new Map<string, AdObservationRow>();
  for (const obs of [...input.previousObservations].sort((a, b) => a.observedAt.localeCompare(b.observedAt) || a.observationId.localeCompare(b.observationId))) {
    latestPrevious.set(`${obs.domain}|${obs.norm}`, obs);
  }
  let matchedPairs = 0;
  const paidKeywords: AdsPaidKeywordRow[] = [...latest.entries()].map(([pairKey, obs]) => {
    const seen = input.observations.filter((o) => o.domain === obs.domain && o.norm === obs.norm);
    const firstSeenAt = seen.reduce((min, o) => (o.observedAt < min ? o.observedAt : min), seen[0].observedAt);
    const lastSeenAt = seen.reduce((max, o) => (o.observedAt > max ? o.observedAt : max), seen[0].observedAt);
    const previous = latestPrevious.get(pairKey) ?? null;
    if (previous) matchedPairs += 1;
    return {
      domain: obs.domain,
      keyword: obs.keyword,
      norm: obs.norm,
      position: obs.position,
      observedAt: obs.observedAt,
      firstSeenAt,
      lastSeenAt,
      landingPage: obs.landingPage,
      adCopyId: obs.adCopyId,
      previousPosition: previous ? previous.position : null,
      positionChange: previous ? previous.position - obs.position : null,
    };
  }).sort((a, b) => a.domain.localeCompare(b.domain) || a.keyword.localeCompare(b.keyword));
  // Observed paid keyword sets per domain: the denominator of the overlap.
  const normsByDomain = new Map<string, Set<string>>(domains.map((d): [string, Set<string>] => [d, new Set()]));
  for (const obs of input.observations) normsByDomain.get(obs.domain)!.add(obs.norm);
  const ownNorms = normsByDomain.get(panel.ownDomain)!;
  const ownHasAds = ownNorms.size > 0;
  // Latest imported spend range per domain: imported or null, never estimated.
  const spendByDomain = new Map<string, AdSpendRow>();
  for (const spend of [...input.spends].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd) || a.periodStart.localeCompare(b.periodStart) || a.spendId.localeCompare(b.spendId))) {
    spendByDomain.set(spend.domain, spend);
  }
  const competitors: AdsCompetitorRow[] = domains.map((domain) => {
    const norms = normsByDomain.get(domain)!;
    // An observed overlap, never an audience overlap; null when the own side
    // has no paid observation in the window.
    const shared = ownHasAds ? [...norms].filter((norm) => ownNorms.has(norm)).length : null;
    return {
      domain,
      isOwn: domain === panel.ownDomain,
      paidKeywords: norms.size,
      sharedWithOwn: shared,
      uniqueKeywords: shared !== null ? norms.size - shared : null,
      spend: spendByDomain.get(domain) ?? null,
    };
  });
  const landingMap = new Map<string, { domains: Set<string>; norms: Set<string>; copies: Set<string>; lastSeenAt: string }>();
  for (const obs of input.observations) {
    if (!obs.landingPage) continue;
    const entry = landingMap.get(obs.landingPage) ?? { domains: new Set(), norms: new Set(), copies: new Set(), lastSeenAt: obs.observedAt };
    entry.domains.add(obs.domain);
    entry.norms.add(obs.norm);
    if (obs.adCopyId) entry.copies.add(obs.adCopyId);
    if (obs.observedAt > entry.lastSeenAt) entry.lastSeenAt = obs.observedAt;
    landingMap.set(obs.landingPage, entry);
  }
  const landingPages: AdsLandingPageRow[] = [...landingMap.entries()].map(([landingPage, entry]) => ({
    landingPage,
    domains: [...entry.domains].sort(),
    paidKeywords: entry.norms.size,
    adCopies: entry.copies.size,
    lastSeenAt: entry.lastSeenAt,
  })).sort((a, b) => b.paidKeywords - a.paidKeywords || a.landingPage.localeCompare(b.landingPage));
  const anyObservations = input.observations.length > 0;
  const everyDomainObserved = domains.every((domain) => normsByDomain.get(domain)!.size > 0);
  return {
    computationId: hash(`${panel.id}|${panel.version}|ads|${input.cohort ? cohortKey(input.cohort) : "none"}|${input.previousCohort ? cohortKey(input.previousCohort) : "none"}|${input.observations.length}|${input.previousObservations.length}|${input.copies.length}|${input.spends.length}`).slice(0, 32),
    panelId: panel.id,
    panelVersion: panel.version,
    metricVersion: ADS_METRIC_VERSION,
    cohort: input.cohort,
    previousCohort: input.previousCohort,
    paidKeywords,
    // Verbatim gallery: every retained copy with its own sighting history,
    // latest sighting first. The text never changes after import.
    adCopies: [...input.copies].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt) || a.copyId.localeCompare(b.copyId)),
    competitors,
    landingPages,
    unknownReason: anyObservations ? null : "aucune observation publicitaire importée pour cette fenêtre : les mots-clés payants restent Unknown, jamais zéro, jamais devinés",
    confidence: anyObservations && everyDomainObserved ? "medium" : "low",
    summary: { observations: input.observations.length, copies: input.copies.length, spends: input.spends.length, matchedPairs },
  };
}

/* ---------------- pla-v1 engine (CR-13) ---------------- */

/** One PLA position: the latest retained observation of one (domain, product)
 * pair. The price is the observed range with its observation date and source:
 * always "Observed on [date] via [source]", never a current price. */
export interface PlaPositionRow {
  domain: string;
  product: string;
  norm: string;
  mode: "product" | "offer";
  priceLow: number;
  priceHigh: number;
  currency: string;
  observedAt: string;
  firstSeenAt: string;
  lastSeenAt: string;
  method: PlaMethod;
  source: string;
  landingPage: string | null;
  category: string | null;
  copyId: string | null;
}

/** PLA competitors tab: observed product counts and observed price ranges.
 * sharedWithOwn is null when the own domain has no PLA observation: an absent
 * own side is never a zero overlap. */
export interface PlaCompetitorRow {
  domain: string;
  isOwn: boolean;
  products: number;
  /** Observed price range across the domain's observed products, or null without observation. */
  priceLow: number | null;
  priceHigh: number | null;
  currency: string | null;
  sharedWithOwn: number | null;
  uniqueProducts: number | null;
}

export interface PlaComputation {
  computationId: string;
  panelId: string;
  panelVersion: number;
  metricVersion: string;
  positions: PlaPositionRow[];
  competitors: PlaCompetitorRow[];
  copies: PlaCopyRow[];
  unknownReason: string | null;
  confidence: "low" | "medium";
  summary: { observations: number; copies: number };
}

/** Deterministic PLA / shopping research (`pla-v1`): observed product
 * positions with their observed prices (a price is always an observation
 * with its date and source, never a current price), the observed product
 * overlap between panel domains and the verbatim PLA copy gallery. For a
 * service business the same engine maps offers (mode "offer"): the mapping is
 * explicit, never guessed. An unobserved side stays Unknown, never zero. */
export function computePla(input: {
  panel: CompetitorPanelRow;
  observations: PlaObservationRow[];
  copies: PlaCopyRow[];
}): PlaComputation {
  const panel = input.panel;
  const domains = [panel.ownDomain, ...panel.competitors.map((c) => c.domain)];
  // Latest retained observation per (domain, product) pair.
  const latest = new Map<string, PlaObservationRow>();
  for (const obs of [...input.observations].sort((a, b) => a.observedAt.localeCompare(b.observedAt) || a.observationId.localeCompare(b.observationId))) {
    latest.set(`${obs.domain}|${obs.norm}`, obs);
  }
  const positions: PlaPositionRow[] = [...latest.entries()].map(([, obs]) => {
    const seen = input.observations.filter((o) => o.domain === obs.domain && o.norm === obs.norm);
    const firstSeenAt = seen.reduce((min, o) => (o.observedAt < min ? o.observedAt : min), seen[0].observedAt);
    const lastSeenAt = seen.reduce((max, o) => (o.observedAt > max ? o.observedAt : max), seen[0].observedAt);
    return {
      domain: obs.domain,
      product: obs.product,
      norm: obs.norm,
      mode: obs.mode,
      priceLow: obs.priceLow,
      priceHigh: obs.priceHigh,
      currency: obs.currency,
      observedAt: obs.observedAt,
      firstSeenAt,
      lastSeenAt,
      method: obs.method,
      source: obs.source, // every displayed price carries its observation source
      landingPage: obs.landingPage,
      category: obs.category,
      copyId: obs.copyId,
    };
  }).sort((a, b) => a.domain.localeCompare(b.domain) || a.product.localeCompare(b.product));
  // Observed product sets per domain: the denominator of the overlap.
  const normsByDomain = new Map<string, Set<string>>(domains.map((d): [string, Set<string>] => [d, new Set()]));
  const latestByDomain = new Map<string, PlaObservationRow>();
  for (const obs of input.observations) {
    normsByDomain.get(obs.domain)!.add(obs.norm);
    const current = latestByDomain.get(obs.domain);
    if (!current || obs.observedAt > current.observedAt) latestByDomain.set(obs.domain, obs);
  }
  const ownNorms = normsByDomain.get(panel.ownDomain)!;
  const ownHasPla = ownNorms.size > 0;
  const competitors: PlaCompetitorRow[] = domains.map((domain) => {
    const norms = normsByDomain.get(domain)!;
    const rows = input.observations.filter((o) => o.domain === domain);
    const observed = rows.length > 0;
    const shared = ownHasPla ? [...norms].filter((norm) => ownNorms.has(norm)).length : null;
    return {
      domain,
      isOwn: domain === panel.ownDomain,
      products: norms.size,
      // An observed price range, or null without observation: never invented.
      priceLow: observed ? Math.min(...rows.map((o) => o.priceLow)) : null,
      priceHigh: observed ? Math.max(...rows.map((o) => o.priceHigh)) : null,
      currency: observed ? (latestByDomain.get(domain)?.currency ?? null) : null,
      sharedWithOwn: shared,
      uniqueProducts: shared !== null ? norms.size - shared : null,
    };
  });
  const anyObservations = input.observations.length > 0;
  const everyDomainObserved = domains.every((domain) => normsByDomain.get(domain)!.size > 0);
  return {
    computationId: hash(`${panel.id}|${panel.version}|pla|${input.observations.length}|${input.copies.length}`).slice(0, 32),
    panelId: panel.id,
    panelVersion: panel.version,
    metricVersion: PLA_METRIC_VERSION,
    positions,
    competitors,
    // Verbatim gallery: every retained copy with its sighting history, latest
    // sighting first. The text never changes after import.
    copies: [...input.copies].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt) || a.copyId.localeCompare(b.copyId)),
    unknownReason: anyObservations ? null : "aucune observation PLA importée : les produits et les prix restent Unknown, jamais zéro, jamais devinés",
    confidence: anyObservations && everyDomainObserved ? "medium" : "low",
    summary: { observations: input.observations.length, copies: input.copies.length },
  };
}

/* ---------------- toppages-v1 engine (CR-15) ---------------- */

/** One observed page of one panel domain: a URL the operator actually imported
 * in one matched cohort. A page is only ever observed, never judged: no word
 * count, no readability heuristic, never a quality proof. */
export interface TopPageRow {
  domain: string;
  isOwn: boolean;
  url: string;
  /** Distinct observed keywords of this page in the matched cohort. */
  observedKeywords: number;
  /** The page's best-observed keyword, verbatim. */
  topKeyword: string | null;
  /** Best observed position of the top keyword; null = observed outside the declared depth, never a zero. */
  topPosition: number | null;
  firstObservedAt: string;
  /** Freshness: the last observation date retained for this page. */
  lastObservedAt: string;
  evidenceIds: string[];
}

/** One content gap topic: only ever a topic observed at a competitor where
 * the own domain has no observation at all (`topic-missing`) or no retained
 * page URL (`page-unconfirmed`). The intent is never guessed here and no
 * brief is ever created from this view. */
export interface ContentGapRow {
  norm: string;
  /** Representative observed keyword, verbatim. */
  topic: string;
  /** Declared intents live in the keyword gap; an intent is never guessed here: always null. */
  intent: null;
  competitorCoverage: Array<{ domain: string; url: string | null; position: number | null; lastObservedAt: string }>;
  /** Own coverage: null = no own observation in the cohort; url null = observed without a retained URL. */
  ownCoverage: { url: string | null; position: number | null; lastObservedAt: string } | null;
  gapType: "topic-missing" | "page-unconfirmed";
  /** No brief is created from this view: the status stays none, honestly. */
  briefStatus: "none";
  evidenceIds: string[];
}

/** A cannibalisation candidate: several own URLs observed for one topic in
 * the matched cohort. A candidate is an observation set, never a verdict:
 * confirming or rejecting it belongs to a reviewer, never the engine. */
export interface CannibalisationRow {
  norm: string;
  topic: string;
  urls: Array<{ url: string; position: number | null; lastObservedAt: string; evidenceIds: string[] }>;
  status: "candidate";
}

export interface TopPagesComputation {
  computationId: string;
  panelId: string;
  panelVersion: number;
  metricVersion: string;
  cohort: CohortDescriptor | null;
  /** Observed pages per domain, most observed keywords first. */
  pages: TopPageRow[];
  contentGap: ContentGapRow[];
  cannibalisation: CannibalisationRow[];
  unknownReason: string | null;
  confidence: "low" | "medium";
  summary: { observations: number; pages: number; gapTopics: number; cannibalisation: number };
}

/** Deterministic top pages / content gap (`toppages-v1`) from the retained
 * observations of one matched cohort. Pure and deterministic: same panel
 * version, same cohort, same retained evidence → byte-identical rows. A page
 * is only ever an observed URL, never judged; a content gap topic only ever
 * exists where a competitor is observed without an own observation, never
 * guessed; a cannibalisation candidate only ever exists on multiple own URLs
 * observed for one topic — a candidate, never a verdict. Without an import
 * the view answers Unknown, never zero. */
export function computeTopPages(input: {
  panel: CompetitorPanelRow;
  cohort: CohortDescriptor | null;
  observations: RankObservationRow[];
}): TopPagesComputation {
  const panel = input.panel;
  const domains = [panel.ownDomain, ...panel.competitors.map((c) => c.domain)];
  const retained = input.observations.filter((o) => domains.includes(o.domain));
  // Best observation per key: an observed position beats an unobserved one
  // (null = outside the declared depth), then the latest sighting wins;
  // deterministic tie-break on observationId.
  const bestOf = (rows: RankObservationRow[]) => rows.slice().sort((a, b) => {
    const av = a.position ?? Infinity; const bv = b.position ?? Infinity;
    if (av !== bv) return av - bv;
    if (a.observedAt !== b.observedAt) return b.observedAt.localeCompare(a.observedAt);
    return b.observationId.localeCompare(a.observationId);
  })[0];
  // Pages: one row per observed (domain, URL) pair of the cohort.
  const pageGroups = new Map<string, { domain: string; url: string; rows: RankObservationRow[] }>();
  for (const obs of retained) {
    if (!obs.url) continue; // a URL-less observation stays an observed keyword, never an invented page
    const key = `${obs.domain}|${obs.url}`;
    if (!pageGroups.has(key)) pageGroups.set(key, { domain: obs.domain, url: obs.url, rows: [] });
    pageGroups.get(key)!.rows.push(obs);
  }
  const pages: TopPageRow[] = [...pageGroups.values()].map(({ domain, url, rows }) => {
    const norms = [...new Set(rows.map((r) => r.norm))].sort((a, b) => a.localeCompare(b));
    const bestPerNorm = norms.map((norm) => bestOf(rows.filter((r) => r.norm === norm))!);
    const top = bestOf(bestPerNorm) ?? bestPerNorm[0];
    return {
      domain, isOwn: domain === panel.ownDomain, url,
      observedKeywords: norms.length,
      topKeyword: top.keyword,
      topPosition: top.position,
      firstObservedAt: rows.reduce((min, r) => (r.observedAt < min ? r.observedAt : min), rows[0].observedAt),
      lastObservedAt: rows.reduce((max, r) => (r.observedAt > max ? r.observedAt : max), rows[0].observedAt),
      evidenceIds: [...new Set(rows.map((r) => r.observationId))].sort((a, b) => a.localeCompare(b)),
    };
  }).sort((a, b) => a.domain.localeCompare(b.domain) || b.observedKeywords - a.observedKeywords
    || (a.topPosition ?? Infinity) - (b.topPosition ?? Infinity) || a.url.localeCompare(b.url));
  // Latest observation per (norm, domain): the coverage of every topic.
  const latest = latestObservations(retained);
  const byNorm = new Map<string, Map<string, RankObservationRow>>();
  for (const obs of latest.values()) {
    if (!byNorm.has(obs.norm)) byNorm.set(obs.norm, new Map());
    byNorm.get(obs.norm)!.set(obs.domain, obs);
  }
  // Content gap: only observed competitor topics without an own observation
  // (or without a retained own page URL) — never guessed, never invented.
  const contentGap: ContentGapRow[] = [];
  for (const [norm, perDomain] of byNorm) {
    const own = perDomain.get(panel.ownDomain) ?? null;
    if (own && own.url) continue; // own observed with a retained page: no gap row
    const coverage = [...panel.competitors].map((c) => perDomain.get(c.domain) ?? null);
    if (!coverage.some((obs) => obs !== null)) continue; // no competitor observed: no gap either
    const observed = coverage.filter((obs): obs is RankObservationRow => obs !== null)
      .sort((a, b) => a.domain.localeCompare(b.domain));
    const competitors = observed.map((obs) => ({ domain: obs.domain, url: obs.url, position: obs.position, lastObservedAt: obs.observedAt }));
    const involved = [...observed, ...(own ? [own] : [])];
    contentGap.push({
      norm,
      topic: observed[0].keyword, // verbatim representative of the observed topic
      intent: null, // never guessed here
      competitorCoverage: competitors,
      ownCoverage: own ? { url: own.url, position: own.position, lastObservedAt: own.observedAt } : null,
      gapType: own ? "page-unconfirmed" : "topic-missing",
      briefStatus: "none", // no brief is created from this view
      evidenceIds: involved.map((obs) => obs.observationId).sort((a, b) => a.localeCompare(b)),
    });
  }
  contentGap.sort((a, b) => (a.gapType === b.gapType ? a.norm.localeCompare(b.norm) : a.gapType === "topic-missing" ? -1 : 1));
  // Cannibalisation candidates: several own URLs observed for one topic.
  const cannibalisation: CannibalisationRow[] = [];
  for (const [norm, perDomain] of byNorm) {
    const own = perDomain.get(panel.ownDomain) ?? null;
    if (!own) continue;
    const ownRows = retained.filter((r) => r.norm === norm && r.domain === panel.ownDomain && r.url);
    const ownUrls = [...new Set(ownRows.map((r) => r.url!))].sort((a, b) => a.localeCompare(b));
    if (ownUrls.length < 2) continue;
    cannibalisation.push({
      norm,
      topic: own.keyword,
      urls: ownUrls.map((url) => {
        const rows = ownRows.filter((r) => r.url === url);
        const best = bestOf(rows)!;
        return { url, position: best.position, lastObservedAt: rows.reduce((max, r) => (r.observedAt > max ? r.observedAt : max), rows[0].observedAt), evidenceIds: [...new Set(rows.map((r) => r.observationId))].sort((a, b) => a.localeCompare(b)) };
      }),
      status: "candidate", // an observation set, never a verdict
    });
  }
  cannibalisation.sort((a, b) => a.norm.localeCompare(b.norm));
  const anyObservation = retained.length > 0;
  const anyUrl = retained.some((o) => o.url);
  const everyDomainWithPage = domains.every((domain) => retained.some((o) => o.domain === domain && o.url));
  return {
    computationId: hash(`${panel.id}|${panel.version}|toppages|${input.cohort ? cohortKey(input.cohort) : "none"}|${retained.length}`).slice(0, 32),
    panelId: panel.id,
    panelVersion: panel.version,
    metricVersion: TOP_PAGES_METRIC_VERSION,
    cohort: input.cohort,
    pages,
    contentGap,
    cannibalisation,
    unknownReason: !anyObservation
      ? "aucune observation importée pour cette cohorte : les pages dirigeant la visibilité restent Unknown, jamais zéro, jamais devinées"
      : !anyUrl
        ? "aucune URL d’observation importée dans cette cohorte : les pages dirigeant la visibilité restent Unknown, jamais devinées"
        : null,
    // Medium only when every declared domain has a retained observed page.
    confidence: anyUrl && everyDomainWithPage ? "medium" : "low",
    summary: { observations: retained.length, pages: pages.length, gapTopics: contentGap.length, cannibalisation: cannibalisation.length },
  };
}

/* ---------------- display-v1 engine (CR-17) ---------------- */

/** One claim of one imported creative: verbatim, linked to its creative. A
 * claim is always labelled "claim" — "Claim in creative, not verified fact":
 * the engine never verifies a claim. `coveringFact` is the operator-declared
 * confirmed fact that deterministically covers the claim (one normalized text
 * contains the other), or null — and null only ever means "flagged for
 * review", never "false", never an accusation. */
export interface DisplayClaimRow {
  claimId: string;
  creativeId: string;
  claimText: string;
  label: "claim";
  coveringFact: { factId: string; factText: string; source: string } | null;
  review: "covered" | "for-review";
}

/** One imported creative card: verbatim text, its sighting history, its
 * explicit operator-provided thumbnail (never auto-downloaded), its source
 * and its claims. No spend, no impressions, no reach is ever estimated. */
export interface DisplayCreativeRow {
  domain: string;
  isOwn: boolean;
  headline: string;
  body: string | null;
  cta: string | null;
  format: string;
  platform: string | null;
  thumbnailUrl: string | null;
  landingPage: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  sightings: number;
  method: string;
  source: string;
  claims: DisplayClaimRow[];
  evidenceId: string;
}

export interface DisplayComputation {
  computationId: string;
  panelId: string;
  panelVersion: number;
  metricVersion: string;
  /** Imported creative cards, domain then latest sighting first. */
  creatives: DisplayCreativeRow[];
  /** Operator-declared confirmed facts of the panel: verbatim with source. */
  confirmedFacts: Array<{ factId: string; factText: string; source: string }>;
  claimsCovered: number;
  claimsForReview: number;
  unknownReason: string | null;
  confidence: "low" | "medium";
  summary: { creatives: number; claims: number; facts: number; claimsCovered: number; claimsForReview: number };
}

/** Deterministic display & creative intelligence (`display-v1`) from the
 * retained operator imports only. Pure and deterministic: same panel version
 * and same retained evidence → byte-identical rows. Nothing is ever
 * auto-downloaded from an ad network; a creative and its claims are verbatim;
 * a claim without a covering confirmed fact is flagged for review, never
 * auto-accused. Without an import the view answers Unknown, never zero. */
export function computeDisplay(input: {
  panel: CompetitorPanelRow;
  creatives: CreativeRow[];
  claims: CreativeClaimRow[];
  facts: ConfirmedFactRow[];
}): DisplayComputation {
  const panel = input.panel;
  const domains = [panel.ownDomain, ...panel.competitors.map((c) => c.domain)];
  // Deterministic cover rule: a confirmed fact covers a claim when one
  // normalized text contains the other. Verbatim, explainable, never fuzzy.
  const covers = (claim: CreativeClaimRow, fact: ConfirmedFactRow): boolean =>
    fact.norm === claim.norm || fact.norm.includes(claim.norm) || claim.norm.includes(fact.norm);
  const claimsByCreative = new Map<string, CreativeClaimRow[]>();
  for (const claim of input.claims) {
    if (!claimsByCreative.has(claim.creativeId)) claimsByCreative.set(claim.creativeId, []);
    claimsByCreative.get(claim.creativeId)!.push(claim);
  }
  const creatives: DisplayCreativeRow[] = [...input.creatives]
    .filter((c) => domains.includes(c.domain))
    .sort((a, b) => a.domain.localeCompare(b.domain) || b.lastSeenAt.localeCompare(a.lastSeenAt) || a.headline.localeCompare(b.headline) || a.creativeId.localeCompare(b.creativeId))
    .map((creative) => {
      const claims = (claimsByCreative.get(creative.creativeId) ?? [])
        .slice()
        .sort((a, b) => a.norm.localeCompare(b.norm) || a.claimId.localeCompare(b.claimId))
        .map((claim) => {
          // The first covering fact wins (deterministic order: import order, then factId).
          const covering = input.facts
            .filter((fact) => covers(claim, fact))
            .sort((a, b) => b.importedAt.localeCompare(a.importedAt) || a.factId.localeCompare(b.factId))[0] ?? null;
          return {
            claimId: claim.claimId,
            creativeId: claim.creativeId,
            claimText: claim.claimText, // verbatim, never rewritten
            label: "claim" as const, // "Claim in creative, not verified fact"
            coveringFact: covering ? { factId: covering.factId, factText: covering.factText, source: covering.source } : null,
            // No covering fact = flagged for review, never auto-accused.
            review: covering ? ("covered" as const) : ("for-review" as const),
          };
        });
      return {
        domain: creative.domain,
        isOwn: creative.domain === panel.ownDomain,
        headline: creative.headline,
        body: creative.body,
        cta: creative.cta,
        format: creative.format,
        platform: creative.platform,
        thumbnailUrl: creative.thumbnailUrl,
        landingPage: creative.landingPage,
        firstSeenAt: creative.firstSeenAt,
        lastSeenAt: creative.lastSeenAt,
        sightings: creative.sightings,
        method: creative.method,
        source: creative.source,
        claims,
        evidenceId: creative.evidenceId,
      };
    });
  const allClaims = creatives.flatMap((c) => c.claims);
  const claimsCovered = allClaims.filter((c) => c.review === "covered").length;
  const everyDomainObserved = domains.every((domain) => input.creatives.some((c) => c.domain === domain));
  return {
    computationId: hash(`${panel.id}|${panel.version}|display|${input.creatives.length}|${input.claims.length}|${input.facts.length}`).slice(0, 32),
    panelId: panel.id,
    panelVersion: panel.version,
    metricVersion: DISPLAY_METRIC_VERSION,
    creatives,
    confirmedFacts: [...input.facts]
      .sort((a, b) => b.importedAt.localeCompare(a.importedAt) || a.factId.localeCompare(b.factId))
      .map((fact) => ({ factId: fact.factId, factText: fact.factText, source: fact.source })),
    claimsCovered,
    claimsForReview: allClaims.length - claimsCovered,
    unknownReason: input.creatives.length
      ? null
      : "aucun créatif importé : les créatifs display, vidéo et social des concurrents restent Unknown, jamais devinées, jamais inventées",
    // Medium only when every declared domain has an imported creative.
    confidence: input.creatives.length && everyDomainObserved ? "medium" : "low",
    summary: { creatives: creatives.length, claims: allClaims.length, facts: input.facts.length, claimsCovered, claimsForReview: allClaims.length - claimsCovered },
  };
}


/* ---------------- aivisibility-v1 engine (CR-19) ---------------- */

/** The AI visibility competitor module is behind an explicit, fail-closed
 * flag: off unless the operator sets COMPETITOR_AI_V1=true. A missing or
 * mistyped value never enables the module. The declared per-day API call
 * budget defaults to 0 — and no API collection exists in this module anyway:
 * answers only ever enter through an operator-triggered import. */
export function aiFlagEnabled(): boolean {
  return String(process.env.COMPETITOR_AI_V1 ?? "").trim().toLowerCase() === "true";
}

/** One prompt pool row: the prompt, its intent and locale, its cohort status
 * and its own status. A prompt from the template bank or the local generator
 * is a labelled hypothesis; it only becomes tracked when a retained answer
 * references it. */
export interface AiPoolPromptRow {
  promptId: string;
  text: string;
  intent: string;
  locale: string;
  cohortId: string;
  cohortStatus: AiCohortStatus;
  source: AiPromptSource;
  status: AiPromptStatus;
}

/** One mentions-table row: the verbatim claim, its engine and answer date,
 * its citation (null = a reported gap, never an invented citation), the host
 * classification of the cited host, its human review and the deterministic
 * judge verdict. The sentiment comes from the versioned local judge
 * `answer-judge-v1` on the verbatim answer text — it is a labelled heuristic
 * with its numerator and denominator, never a verdict. */
export interface AiViewMentionRow {
  mentionId: string;
  answerId: string;
  promptId: string | null;
  promptText: string | null;
  engine: AiEngine;
  observedAt: string;
  brand: string;
  isOwn: boolean;
  claimVerbatim: string;
  citationUrl: string | null;
  citationHost: string | null;
  hostClass: "own" | "competitor" | "third-party" | null;
  humanReview: AiHumanReview;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewFacts: string[];
  sentiment: Sentiment | null;
  /** Never high: a mention stays an observation, not a measurement. */
  confidence: "low" | "medium" | null;
  evidenceId: string;
}

/** A metric with its explicit numerator and denominator; the value is null
 * when the denominator is zero — never a guessed zero. */
export interface AiRational {
  value: number | null;
  numerator: number;
  denominator: number;
}

/** One competitor comparison row: Share of Voice (validated mentions only),
 * citation rate, recommendation prominence and sentiment, each with its
 * explicit numerator and denominator. */
export interface AiBrandComparisonRow {
  brand: string;
  isOwn: boolean;
  sov: AiRational;
  citationRate: AiRational;
  recommendationProminence: AiRational;
  sentiment: { positive: number; negative: number; mixed: number; unknown: number; net: number | null };
  validatedMentions: number;
}

export interface AiVisibilityComputation {
  computationId: string;
  panelId: string;
  panelVersion: number;
  metricVersion: string;
  judgeVersion: string;
  promptPool: AiPoolPromptRow[];
  mentions: AiViewMentionRow[];
  /** Only confirmed mentions ever count. The formula is always shown:
   * SoV = mentions validées de la marque / mentions validées totales du panneau. */
  sov: { formula: string; totalValidated: number; brands: Array<{ brand: string; sov: AiRational }> };
  /** Per engine, never pooled across engines or origins. */
  sovByEngine: Array<{ engine: AiEngine; validated: number; sampleConfidence: { level: ConfidenceLevel; responses: number; minimumMedium: number; minimumHigh: number }; brands: Array<{ brand: string; sov: AiRational }> }>;
  citationGap: {
    hosts: Array<{ host: string; class: "own" | "competitor" | "third-party"; validatedMentions: number }>;
    ownHosts: string[];
    competitorHosts: string[];
    thirdPartyHosts: string[];
    /** Validated mentions without a covering citation: reported gaps, never invented citations. */
    mentionsWithoutCitation: Array<{ mentionId: string; brand: string; claimVerbatim: string }>;
  };
  comparison: AiBrandComparisonRow[];
  /** The declared per-day budgets of the panel's cohorts. used stays 0: no
   * API collection exists in this module, nothing is ever charged. */
  budget: Array<{ cohortId: string; status: AiCohortStatus; budgetPerDay: number; used: number }>;
  unknownReason: string | null;
  confidence: "low" | "medium";
  summary: { cohorts: number; prompts: number; answers: number; mentions: number; validated: number; pending: number; rejected: number };
}

const aiRational = (numerator: number, denominator: number): AiRational => ({ value: denominator > 0 ? numerator / denominator : null, numerator, denominator });

/** Lowercase host of a retained citation URL (validated at import, never invented here). */
const safeHost = (url: string): string | null => { try { return new URL(url).hostname.toLowerCase() || null; } catch { return null; } };

const hostOfClass = (host: string, ownDomain: string, competitorDomains: string[]): "own" | "competitor" | "third-party" => {
  if (host === ownDomain || host.endsWith("." + ownDomain)) return "own";
  if (competitorDomains.some((domain) => host === domain || host.endsWith("." + domain))) return "competitor";
  return "third-party";
};

/** Deterministic AI visibility competitor view (`aivisibility-v1`, judged by
 * `answer-judge-v1`) from the retained operator imports only. Pure and
 * deterministic: same panel version and same retained evidence → byte-identical
 * rows. Only human-validated mentions ever count in the Share of Voice, with
 * the formula and the denominator always shown; engines are never pooled; a
 * mention without a covering citation is a reported gap, never an invented
 * citation; prominence and sentiment come from the versioned local judge and
 * are labelled heuristics, never verdicts. Without an import the view answers
 * Unknown, never zero. */
export function computeAiVisibility(input: {
  panel: CompetitorPanelRow;
  cohorts: AiCohortRow[];
  answers: AiAnswerRow[];
  mentions: AiMentionRow[];
}): AiVisibilityComputation {
  const panel = input.panel;
  const ownDomain = panel.ownDomain;
  const competitorDomains = panel.competitors.map((c) => c.domain);
  const domains = [ownDomain, ...competitorDomains];
  const judgeBrands: JudgeBrand[] = domains.map((domain) => ({ name: domain }));
  const answersById = new Map(input.answers.map((answer) => [answer.answerId, answer]));
  const promptById = new Map<string, { text: string; cohortId: string }>();
  for (const cohort of input.cohorts) {
    for (const prompt of cohort.prompts) promptById.set(prompt.promptId, { text: prompt.text, cohortId: cohort.cohortId });
  }

  // Mentions table rows with the deterministic local judge (answer-judge-v1).
  const mentions: AiViewMentionRow[] = [...input.mentions]
    .filter((mention) => domains.includes(mention.brand))
    .map((mention): AiViewMentionRow => {
      const answer = answersById.get(mention.answerId) ?? null;
      // The judge runs on the verbatim answer text with the operator-declared aliases: deterministic, local, never a model call.
      const verdict = answer ? judgeResponse({ answer: answer.answerText }, { name: mention.brand, aliases: mention.brandAliases }, judgeBrands) : null;
      const citationHost = mention.citationUrl ? safeHost(mention.citationUrl) : null;
      return {
        mentionId: mention.mentionId,
        answerId: mention.answerId,
        promptId: answer?.promptId ?? null,
        promptText: answer ? (promptById.get(answer.promptId)?.text ?? null) : null,
        engine: (answer?.engine ?? "imported") as AiEngine,
        observedAt: answer?.observedAt ?? "",
        brand: mention.brand,
        isOwn: mention.brand === ownDomain,
        claimVerbatim: mention.claimVerbatim, // verbatim, never rewritten
        citationUrl: mention.citationUrl,
        citationHost,
        hostClass: citationHost ? hostOfClass(citationHost, ownDomain, competitorDomains) : null,
        humanReview: mention.humanReview,
        reviewedBy: mention.reviewedBy,
        reviewedAt: mention.reviewedAt,
        reviewFacts: mention.reviewFacts, // each review names its facts, correctable per claim
        sentiment: verdict?.mentioned ? verdict.sentiment : null, // never invented: null when the brand is not in the answer text
        confidence: mention.humanReview === "rejected" ? null : mention.humanReview === "confirmed" ? (mention.citationUrl ? "medium" : "low") : "low",
        evidenceId: mention.evidenceId,
      };
    })
    .sort((a, b) => (b.observedAt || "").localeCompare(a.observedAt || "") || a.mentionId.localeCompare(b.mentionId));

  // Prompt pool: every cohort of the panel, every prompt, statuses never flipped by a caller.
  const promptPool: AiPoolPromptRow[] = [];
  for (const cohort of [...input.cohorts].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.cohortId.localeCompare(b.cohortId))) {
    for (const prompt of [...cohort.prompts].sort((a, b) => a.norm.localeCompare(b.norm) || a.promptId.localeCompare(b.promptId))) {
      promptPool.push({
        promptId: prompt.promptId,
        text: prompt.text,
        intent: prompt.intent,
        locale: cohort.locale,
        cohortId: cohort.cohortId,
        cohortStatus: cohort.status,
        source: prompt.source,
        status: prompt.status,
      });
    }
  }

  // Share of Voice: validated mentions only, formula always shown, engines never pooled.
  const validated = mentions.filter((mention) => mention.humanReview === "confirmed");
  const pending = mentions.filter((mention) => mention.humanReview === "pending").length;
  const rejected = mentions.filter((mention) => mention.humanReview === "rejected").length;
  const sovBrands = domains.map((domain) => ({
    brand: domain,
    sov: aiRational(validated.filter((mention) => mention.brand === domain).length, validated.length),
  }));
  const engines = [...new Set(input.answers.map((answer) => answer.engine))].sort();
  const sovByEngine = engines.map((engine) => {
    const engineMentions = validated.filter((mention) => mention.engine === engine);
    return {
      engine,
      validated: engineMentions.length,
      sampleConfidence: sampleConfidence(engineMentions.length),
      brands: domains.map((domain) => ({
        brand: domain,
        sov: aiRational(engineMentions.filter((mention) => mention.brand === domain).length, engineMentions.length),
      })),
    };
  });

  // Citation gap: hosts of validated mentions, classified own / competitor / third-party.
  const hostCounts = new Map<string, { class: "own" | "competitor" | "third-party"; validatedMentions: number }>();
  for (const mention of validated) {
    if (!mention.citationHost) continue; // a mention without a citation is a gap, never an invented citation
    const host = mention.citationHost;
    const entry = hostCounts.get(host) ?? { class: hostOfClass(host, ownDomain, competitorDomains), validatedMentions: 0 };
    entry.validatedMentions += 1;
    hostCounts.set(host, entry);
  }
  const hosts = [...hostCounts.entries()]
    .map(([host, entry]) => ({ host, ...entry }))
    .sort((a, b) => a.class.localeCompare(b.class) || a.host.localeCompare(b.host));

  // Competitor comparison: SoV, citation rate, prominence and sentiment, each
  // with its explicit numerator and denominator, judged by answer-judge-v1.
  const comparison: AiBrandComparisonRow[] = domains.map((domain) => {
    const brandValidated = validated.filter((mention) => mention.brand === domain);
    const cited = brandValidated.filter((mention) => mention.citationUrl !== null);
    // Prominence: mean earliness of the brand's first occurrence over the validated mentions the judge found in their answer text.
    let prominenceSum = 0;
    let prominenceCount = 0;
    for (const mention of brandValidated) {
      const answer = answersById.get(mention.answerId);
      if (!answer) continue;
      const verdict = judgeResponse({ answer: answer.answerText }, { name: mention.brand, aliases: input.mentions.find((m) => m.mentionId === mention.mentionId)?.brandAliases ?? [] }, judgeBrands);
      if (!verdict.mentioned || verdict.firstPosition === null) continue;
      if (answer.answerText.length > 0) {
        prominenceSum += 1 - verdict.firstPosition / answer.answerText.length;
        prominenceCount += 1;
      }
    }
    const sentiment = { positive: 0, negative: 0, mixed: 0, unknown: 0, net: null as number | null };
    for (const mention of brandValidated) {
      if (mention.sentiment === "positive") sentiment.positive += 1;
      else if (mention.sentiment === "negative") sentiment.negative += 1;
      else if (mention.sentiment === "mixed") sentiment.mixed += 1;
      else sentiment.unknown += 1;
    }
    sentiment.net = brandValidated.length ? (sentiment.positive - sentiment.negative) / brandValidated.length : null;
    return {
      brand: domain,
      isOwn: domain === ownDomain,
      sov: aiRational(brandValidated.length, validated.length),
      citationRate: aiRational(cited.length, brandValidated.length),
      recommendationProminence: aiRational(prominenceSum, prominenceCount),
      sentiment,
      validatedMentions: brandValidated.length,
    };
  });

  const everyDomainMentioned = domains.every((domain) => mentions.some((mention) => mention.brand === domain));
  return {
    computationId: hash(`${panel.id}|${panel.version}|ai-visibility|${input.cohorts.length}|${input.answers.length}|${input.mentions.length}`).slice(0, 32),
    panelId: panel.id,
    panelVersion: panel.version,
    metricVersion: AI_METRIC_VERSION,
    judgeVersion: ANSWER_JUDGE_VERSION,
    promptPool,
    mentions,
    sov: {
      formula: "SoV = mentions validées de la marque / mentions validées totales du panneau",
      totalValidated: validated.length,
      brands: sovBrands,
    },
    sovByEngine,
    citationGap: {
      hosts,
      ownHosts: hosts.filter((host) => host.class === "own").map((host) => host.host),
      competitorHosts: hosts.filter((host) => host.class === "competitor").map((host) => host.host),
      thirdPartyHosts: hosts.filter((host) => host.class === "third-party").map((host) => host.host),
      mentionsWithoutCitation: validated
        .filter((mention) => mention.citationUrl === null)
        .map((mention) => ({ mentionId: mention.mentionId, brand: mention.brand, claimVerbatim: mention.claimVerbatim })),
    },
    comparison,
    budget: [...input.cohorts]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.cohortId.localeCompare(b.cohortId))
      .map((cohort) => ({ cohortId: cohort.cohortId, status: cohort.status, budgetPerDay: cohort.budgetPerDay, used: 0 })),
    unknownReason: input.answers.length
      ? null
      : "aucune réponse IA importée : la visibilité IA des concurrents reste Unknown, jamais devinée, jamais inventée",
    // Medium only on a validated sample of at least the medium minimum, with every declared domain mentioned.
    confidence: validated.length >= CONFIDENCE_MIN_MEDIUM && everyDomainMentioned ? "medium" : "low",
    summary: {
      cohorts: input.cohorts.length,
      prompts: promptPool.length,
      answers: input.answers.length,
      mentions: mentions.length,
      validated: validated.length,
      pending,
      rejected,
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
const BACKLINK_IMPORT_NOTE = "Import autorisé, borné et déclenché par vous : aucun scraping, aucune collecte autonome. Les doublons (source, cible, ancre) sont signalés avec l’arête conservée, jamais fusionnés. Une arête de graphe d’hôtes n’est pas un lien éditorial confirmé : la distinction est conservée partout.";
const BACKLINK_GAP_NOTE = "Écart de backlinks calculé en local dans une seule cohorte de méthode, à partir de l’échantillon importé : l’absence de lien dans l’échantillon n’est jamais une preuve d’absence. Score d’écart = nombre de concurrents liens (0-4) × pertinence (0-1, manuelle) × qualité éditoriale (1.0 confirmé, 0.5 graphe d’hôtes), formule affichée en clair : jamais un score d’autorité, jamais une mesure de popularité inventée.";
const PROSPECT_NOTE = "Prospect CRM en brouillon avec preuve publique obligatoire : aucun prospect sans preuve d’un lien concurrent importé. Au plus un brouillon actif par prospect, rien n’est envoyé depuis GTM Growth, aucun contact n’est créé sans approbation administrateur.";
const GAP_NOTE = "Écart calculé en local à partir des observations importées, dans une seule cohorte appariée (moteur, marché, langue, appareil, profondeur, fenêtres égales). Une position absente est une absence d’observation, jamais une preuve d’absence. L’opportunité est une hypothèse pondérée transparente, jamais une mesure de volume.";
const TRACKING_NOTE = "Suivi de positions comparé uniquement sur des paires strictement comparables (même mot-clé, même domaine, même cohorte, même méthode, fenêtres de même longueur) : une paire non appariée reste Unknown avec son motif, jamais un zéro, jamais une preuve d’absence. Une baisse ou une entrée d’un concurrent dans le top 3 est une différence mesurée avec ses preuves avant/après, jamais une affirmation de causalité (conflitants possibles : méthode et profondeur de l’import, concurrence, saisonnalité, sorties de produit). Un changement de contenu concurrent ne se déclenche que sur un changement d’URL déclarée entre les deux fenêtres : un changement sous la même URL est inobservable depuis les imports, jamais deviné. L’alerte de baisse de SoV IA n’existe que derrière le drapeau COMPETITOR_AI_V1 (désactivé par défaut), uniquement sur des mentions validées observées dans les deux fenêtres, avec numérateurs et dénominateurs explicites : sans données IA validées dans une fenêtre, aucune alerte, jamais une preuve d’absence de baisse. Aucune planification n’est active par défaut : chaque comparaison est déclenchée par vous, à partir des imports autorisés conservés.";
const ATLAS_NOTE = "Atlas calculé en local dans une seule cohorte appariée et une seule cohorte de méthode, à partir des observations et échantillons importés : chaque KPI affiche son dénominateur et sa fenêtre. Aucun Authority Score n’est calculé ; un score importé d’un tiers serait affiché Importé avec sa source, jamais calculé par GTM Growth. Le trafic concurrent n’est jamais présenté comme mesuré. Ajouter un concurrent ne déclenche aucune récupération : aucune donnée avant un import que vous déclenchez.";
const TRAFFIC_IMPORT_NOTE = "Import autorisé de relevés de trafic, borné et déclenché par vous : le domaine propre seul peut être importé comme mesuré (GA4, GSC ou relevé manuel), un concurrent uniquement comme estimé avec sa méthode et sa source, jamais comme mesuré. Les doublons (domaine, période, nature) sont signalés avec le relevé conservé, jamais fusionnés. Rien n’est récupéré sans un import que vous déclenchez.";
const MARKET_SIZE_NOTE = "Taille de marché importée avec sa source et sa date d’observation : jamais calculée par GTM Growth, jamais présentée comme mesurée. Sans import, elle reste Unknown, aucune taille n’est inventée.";
const TRAFFIC_MARKET_NOTE = "Trafic et marché calculés en local à partir des relevés importés et des observations conservées : le trafic concurrent reste toujours Estimé (méthode et source affichées), le trafic propre seul peut être Mesuré. Aucune taille de marché n’est inventée : sans import, elle reste Unknown. Le marché ne liste que les acteurs du panneau déclaré, les parts sont des parts d’observations (mots-clés observés, échantillon de backlinks) avec leur dénominateur, le recoupement est un recoupement observé, jamais une audience réelle. Des fenêtres différentes sont signalées : chaque trafic reste avec sa fenêtre, jamais fusionné en un graphique.";
const ADS_IMPORT_NOTE = "Import publicitaire autorisé, borné et déclenché par vous (observation d’annonce SERP datée, export Google Ads en lecture seule ou relevé manuel de bibliothèque d’annonces) : aucun scraping, aucune collecte autonome. Les copies publicitaires sont conservées verbatim avec leur méthode et leurs dates, jamais réécrites ; une copie revue gagne une observation datée, son texte ne change jamais. Les doublons (mot-clé, domaine, date) sont signalés avec l’observation conservée, jamais fusionnés. La dépense n’est jamais estimée par GTM Growth : elle n’existe qu’importée, avec sa source et sa fourchette.";
const ADS_SPEND_NOTE = "Dépense publicitaire importée en fourchette avec sa source, sa période et sa devise : jamais estimée par GTM Growth, jamais présentée comme mesurée. Sans import, la dépense reste Unknown, aucun montant n’est inventé.";
const ADS_NOTE = "Vue publicitaire calculée en local à partir des observations importées : mots-clés payants observés, copies verbatim jamais réécrites sans approbation, pages de destination observées. Le changement de position n’est comparé que sur des fenêtres appariées de même longueur (même domaine, même mot-clé) : une paire non appariée reste Unknown, jamais zéro. Le recoupement de mots-clés payants est un recoupement observé avec son dénominateur, jamais une part d’audience. La dépense n’est jamais estimée : elle n’apparaît qu’importée avec sa source et sa fourchette. Le module publicitaire est derrière le drapeau COMPETITOR_ADS_V1, désactivé par défaut.";
const PLA_IMPORT_NOTE = "Import PLA autorisé, borné et déclenché par vous (observation Shopping SERP datée, export PLA ou relevé manuel de flux produits) : aucun scraping, aucune collecte autonome. Un prix est toujours « observé le [date] via [source] », jamais un prix actuel, jamais rafraîchi en silence. Pour un service sans produit physique, le module cartographie les offres (mode offre) : le mapping est explicite, jamais deviné. Les copies PLA sont conservées verbatim, jamais réécrites ; les doublons (produit, domaine, date, prix) sont signalés avec l’observation conservée, jamais fusionnés.";
const PLA_NOTE = "Vue PLA calculée en local à partir des observations importées : positions produits avec prix observés (toujours « observé le [date] via [source] », jamais un prix actuel), recoupement produit observé avec son dénominateur (jamais une audience), copies verbatim jamais réécrites. Sans observation, tout reste Unknown, jamais zéro. Le module PLA vit derrière le drapeau COMPETITOR_ADS_V1 (Phase 2 : annonces + PLA), désactivé par défaut.";
const TOP_PAGES_NOTE = "Vue pages de contenu calculée en local à partir des observations importées d’une seule cohorte appariée : une page n’est jamais jugée, seulement observée (aucune heuristique de longueur ou de lisibilité n’est calculée ici). Un écart de contenu n’existe que pour un sujet observé chez un concurrent sans observation propre, jamais deviné ; un candidat de cannibalisation n’existe que sur des URLs propres multiples observées pour un même sujet : un candidat n’est jamais un verdict, sa confirmation ou son rejet appartient à un relecteur. Sans observation, tout reste Unknown, jamais zéro. Rien n’est récupéré avant un import que vous déclenquez.";
const DISPLAY_IMPORT_NOTE = "Import de créatifs autorisé, borné et déclenché par vous (fichier manuel, URL importée explicitement ou API via l’opérateur) : aucun téléchargement automatique depuis un réseau publicitaire, aucun scraping, aucune collecte autonome. Les créatifs (display, vidéo, social) sont conservées verbatim avec leur méthode et leurs dates : une observation datée gagne un sighting, le texte ne change jamais ; la même ligne deux fois est un doublon signalé avec le créatif conservé, jamais fusionné. Les affirmations sont importées verbatim et reliées à leur créatif, toujours étiquetées « affirmation dans un créatif, pas un fait vérifié » : sans fait confirmé qui la couvre, une affirmation est signalée pour relecture, jamais accusée automatiquement. La vignette n’est jamais récupérée par GTM Growth : elle n’existe que si vous l’importez explicitement.";
const DISPLAY_FACTS_NOTE = "Faits confirmés déclarés par vous, verbatim avec leur source : jamais devinés, jamais extraits automatiquement. Ils servent uniquement de référence de comparaison aux affirmations des créatifs ; les doublons (fait normalisé identique) sont signalés avec le fait conservé, jamais fusionnés.";
const DISPLAY_NOTE = "Vue display calculée en local à partir des créatifs importés : cartes verbatim avec leur historique de sightings, leurs affirmations verbatim reliées et leur comparaison déterministe aux faits confirmés déclarés (une affirmation est couverte si un fait confirmé la contient, sinon elle est signalée pour relecture, jamais accusée automatiquement). Aucune dépense, aucun volume d’impressions, aucune portée n’est jamais estimé ici. Sans import, tout reste Unknown, jamais zéro. Le module créatifs vit derrière le drapeau COMPETITOR_ADS_V1 (Phase 2 : annonces + PLA + créatifs), désactivé par défaut.";
const AI_COHORT_NOTE = "Chaque prompt issu de la banque de modèles (template-bank) ou du générateur local est étiqueté Hypothèse ; un prompt manuel est votre propre formulation, jamais une hypothèse. Rien n’est collecté ici : la cohorte reste une hypothèse jusqu’à l’approbation administrateur qui déclare le budget journalier (0 par défaut : aucune collecte API n’existe dans ce module, aucun moteur n’est appelé, aucun scraping).";
const AI_IMPORT_NOTE = "Import de réponses IA autorisé, borné et déclenché par vous (export Meteoria, Peec AI, Qwairy, Profound ou relevé manuel) : origine toujours « imported », l’origine « api » est refusée, aucun moteur n’est appelé, aucun scraping, aucune collecte autonome. Les réponses et mentions sont conservées verbatim, jamais réécrites ; chaque mention démarre en attente de relecture humaine ; une mention sans citation couvrante garde une citation absente (un écart signalé, jamais une citation inventée). Les doublons (cohorte, prompt, moteur, date, texte) sont signalés avec la réponse conservée, jamais fusionnés.";
const AI_REVIEW_NOTE = "Relecture humaine d’une mention : confirmer ou rejeter, correctable par affirmation, chaque relecture nomme ses faits confirmés sourcés du panneau. Un faux positif ne reste jamais : une mention rejetée ne compte nulle part, seules les mentions confirmées comptent.";
const AI_NOTE = "Vue de visibilité IA calculée en local à partir des réponses importées : part de voix uniquement sur les mentions validées (formule affichée : SoV = mentions validées de la marque / mentions validées totales du panneau), par moteur sans jamais mettre en commun les moteurs ni les origines. Une mention sans citation couvrante est un écart signalé, jamais une citation inventée. Proéminence et sentiment viennent du juge local déterministe answer-judge-v1, avec numérateur, dénominateur et confiance d’échantillon : jamais un verdict. Sans import, tout reste Unknown, jamais zéro. Le module vit derrière le drapeau COMPETITOR_AI_V1 (Phase 3), désactivé par défaut, budget par défaut 0.";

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

/* ---------------- assistant-answer-v1 engine (CR-28, spec §6) ---------------- */

/** The evidence-grounded copilot is behind an explicit, fail-closed flag:
 * off unless the operator sets COMPETITOR_ASSISTANT_V1=true. A missing or
 * mistyped value never enables it. The copilot is deterministic and local:
 * no model call exists here — an answer is computed from the retained
 * evidence of the panel, every claim carries its evidence identifier, and an
 * absent observation keeps its reason in the Unknowns, never a zero. */
export function assistantFlagEnabled(): boolean {
  return String(process.env.COMPETITOR_ASSISTANT_V1 ?? "").trim().toLowerCase() === "true";
}

const ASSISTANT_NOTE = "Assistant déterministe et local : aucune réponse n’est produite par un modèle, chaque affirmation porte son identifiant de preuve, une absence garde son motif en Unknown (jamais un zéro, jamais une preuve d’absence), chaque action est une proposition jamais exécutée depuis GTM Growth, et la question libre est conservée verbatim sans jamais être interprétée. Les corrections d’un opérateur sont conservées avec leur motif et voyagent avec les réponses suivantes du panneau : les preuves ne sont jamais réécrites en silence. Le module est derrière le drapeau COMPETITOR_ASSISTANT_V1 (désactivé par défaut).";

/** One deterministic copilot answer (without the retention timestamp): same
 * structured question, same retained evidence, same identifiers. */
export type AssistantAnswerDraft = Omit<AssistantAnswerRow, "computedAt">;

/** The observation metadata behind the evidence bullets: the retained date and
 * method of every identifier cited by the answer. */
export type AssistantEvidenceMeta = Map<string, { date: string | null; method: string | null }>;

const assistantEvidence = (ids: readonly string[], meta: AssistantEvidenceMeta) =>
  [...new Set(ids)].sort().map((evidenceId) => ({ evidenceId, date: meta.get(evidenceId)?.date ?? null, method: meta.get(evidenceId)?.method ?? null }));

const assistantAnswer = (base: {
  kind: AssistantQuestionKind;
  panel: CompetitorPanelRow;
  target: string;
  questionVerbatim: string | null;
  answerKey: string;
  summary: string;
  evidence: AssistantAnswerDraft["evidence"];
  hypotheses: AssistantAnswerDraft["hypotheses"];
  actions: AssistantAnswerDraft["actions"];
  unknowns: AssistantAnswerDraft["unknowns"];
  confidence: AssistantAnswerDraft["confidence"];
}): AssistantAnswerDraft => ({
  answerId: hash(base.answerKey).slice(0, 32),
  panelId: base.panel.id,
  panelVersion: base.panel.version,
  questionKind: base.kind,
  target: base.target,
  questionVerbatim: base.questionVerbatim,
  summary: base.summary,
  evidence: base.evidence,
  hypotheses: base.hypotheses,
  actions: base.actions,
  unknowns: base.unknowns,
  confidence: base.confidence,
  helpful: null,
  metricVersion: ASSISTANT_METRIC_VERSION,
});

/** The honest refusal answer: a question without its retained evidence is
 * answered Unknown with its reason, never invented, never silent. */
const assistantUnknownAnswer = (input: {
  kind: AssistantQuestionKind; panel: CompetitorPanelRow; target: string; questionVerbatim: string | null; reason: string;
}): AssistantAnswerDraft => assistantAnswer({
  kind: input.kind, panel: input.panel, target: input.target, questionVerbatim: input.questionVerbatim,
  answerKey: `${input.kind}|${input.panel.id}|${input.panel.version}|${input.target}|unknown`,
  summary: `Aucune réponse calculée : ${input.reason}`,
  evidence: [], hypotheses: [], actions: [],
  unknowns: [{ reason: input.reason }],
  confidence: "low",
});

/** The retained keyword-gap computation payload (the engine's own rows and
 * summary, retained verbatim by the store). */
const gapPayload = (record: GapComputationRecord): { rows: GapRow[]; summary: GapComputation["summary"] } =>
  record.payload as { rows: GapRow[]; summary: GapComputation["summary"] };

const gapSampleSentence = (summary: GapComputation["summary"]) =>
  `L’échantillon est ${summary.samples.map((sample) => `${sample.domain} : ${sample.observed}`).join(", ")} (minimum ${summary.sampleMinimum}) : confiance ${summary.confidence}${summary.insufficientSample ? ", jamais gonflée" : ""}.`;

/** "Explain this Keyword Gap table" (spec §6.2): a deterministic reading of
 * one retained keyword-gap computation — counts, top opportunities, sample
 * and confidence, every claim with its evidence. */
function explainGapAnswer(input: {
  panel: CompetitorPanelRow; record: GapComputationRecord | null; meta: AssistantEvidenceMeta; questionVerbatim: string | null;
}): AssistantAnswerDraft {
  const kind = "explain-gap" as const;
  const target = input.record ? `gap:${input.record.computationId}` : "gap:none";
  if (!input.record || !input.record.cohort) return assistantUnknownAnswer({
    kind, panel: input.panel, target, questionVerbatim: input.questionVerbatim,
    reason: "Aucun calcul d’écart de mots-clés conservé pour ce panneau : lancez d’abord l’écart sur une cohorte appariée, l’assistant n’invente rien.",
  });
  const cohort = input.record.cohort;
  const payload = gapPayload(input.record);
  const rows = payload.rows;
  const summary = payload.summary;
  const counts = summary.countsByGapType;
  const top = rows.slice()
    .sort((a, b) => (b.opportunity.score ?? -1) - (a.opportunity.score ?? -1) || a.norm.localeCompare(b.norm))
    .slice(0, 3);
  const text = [
    `L’écart ${input.record.metricVersion} de la cohorte ${cohort.engine}/${cohort.market}/${cohort.locale}/${cohort.device} top ${cohort.depth} (${cohort.windowStart} → ${cohort.windowEnd}) porte sur ${rows.length} mots-clés : ${counts.missing} manquants, ${counts.weak} faibles, ${counts.shared} partagés, ${counts.untapped} inexploités, ${counts.strong} forts.`,
    `Les premières opportunités (hypothèse pondérée, jamais une mesure) sont ${top.map((row) => `« ${row.keyword} » (${row.gapType}, ${row.opportunity.score ?? "Unknown"}/100)`).join(", ")}.`,
    gapSampleSentence(summary),
  ].join(" ");
  const actions = top.filter((row) => row.opportunity.score !== null).map((row) => ({
    text: `Couvrir le mot-clé « ${row.keyword} » (écart ${row.gapType}, opportunité ${row.opportunity.score}/100) : relire la page observée et les positions concurrentes avant toute action.`,
    evidenceIds: row.evidenceIds,
    owner: "member",
    priority: (row.opportunity.score ?? 0) >= 80 ? "high" as const : (row.opportunity.score ?? 0) >= 50 ? "medium" as const : "low" as const,
    status: "proposed" as const,
  }));
  const unknowns: AssistantAnswerDraft["unknowns"] = [];
  if (summary.insufficientSample) {
    const under = summary.samples.filter((sample) => sample.observed < summary.sampleMinimum);
    unknowns.push({ reason: `Échantillon sous le minimum déclaré (${under.map((sample) => `${sample.domain} : ${sample.observed}/${summary.sampleMinimum}`)}) : confiance faible, jamais gonflée.` });
  }
  const unscored = rows.filter((row) => row.opportunity.score === null);
  if (unscored.length) unknowns.push({ reason: `${unscored.length} mot(s)-clé gardent un score Unknown (intention inconnue) : jamais devinés, jamais classés.` });
  return assistantAnswer({
    kind, panel: input.panel, target, questionVerbatim: input.questionVerbatim,
    answerKey: `${kind}|${input.panel.id}|${input.panel.version}|${input.record.computationId}`,
    summary: text,
    evidence: assistantEvidence(rows.flatMap((row) => row.evidenceIds), input.meta),
    hypotheses: [{ label: "Hypothèse", text: "Les écarts manquants ou inexploités peuvent refléter une demande non couverte comme les bornes de l’import : hypothèse à vérifier, jamais une mesure." }],
    actions, unknowns, confidence: summary.confidence,
  });
}

/** "Top N quick wins" (spec §6.2): the highest scored opportunities of one
 * retained computation, filtered by the declared intent — an unknown score
 * keeps the row unranked with its reason, never guessed. */
function prioritiseAnswer(input: {
  panel: CompetitorPanelRow; record: GapComputationRecord | null; meta: AssistantEvidenceMeta;
  intent: IntentKind | null; limit: number; questionVerbatim: string | null;
}): AssistantAnswerDraft {
  const kind = "prioritise" as const;
  const target = input.record ? `gap:${input.record.computationId}` : "gap:none";
  if (!input.record || !input.record.cohort) return assistantUnknownAnswer({
    kind, panel: input.panel, target, questionVerbatim: input.questionVerbatim,
    reason: "Aucun calcul d’écart de mots-clés conservé pour ce panneau : lancez d’abord l’écart sur une cohorte appariée, l’assistant n’invente rien.",
  });
  const cohort = input.record.cohort;
  const payload = gapPayload(input.record);
  const rows = payload.rows;
  const summary = payload.summary;
  const eligible = rows.filter((row) => (!input.intent || row.intent === input.intent) && row.opportunity.score !== null);
  const ranked = eligible.slice()
    .sort((a, b) => (b.opportunity.score ?? -1) - (a.opportunity.score ?? -1) || a.norm.localeCompare(b.norm))
    .slice(0, input.limit);
  const excludedUnscored = rows.filter((row) => (!input.intent || row.intent === input.intent) && row.opportunity.score === null);
  if (!ranked.length) {
    return assistantAnswer({
      kind, panel: input.panel, target, questionVerbatim: input.questionVerbatim,
      answerKey: `${kind}|${input.panel.id}|${input.panel.version}|${input.record.computationId}|${input.intent ?? "all"}|${input.limit}`,
      summary: `Aucune opportunité appariée${input.intent ? ` à l’intention ${input.intent}` : ""} dans l’écart ${input.record.metricVersion} de la cohorte ${cohort.windowStart} → ${cohort.windowEnd}. ${gapSampleSentence(summary)}`,
      evidence: assistantEvidence(rows.flatMap((row) => row.evidenceIds), input.meta),
      hypotheses: [],
      actions: [],
      unknowns: [{ reason: `Aucun mot-clé avec un score connu${input.intent ? ` pour l’intention déclarée ${input.intent}` : ""} : jamais inventé, jamais classé.` }],
      confidence: summary.confidence,
    });
  }
  const text = [
    `Les ${ranked.length} première(s) opportunité(s)${input.intent ? ` à intention ${input.intent}` : ""} de la cohorte ${cohort.engine}/${cohort.market}/${cohort.locale} (${cohort.windowStart} → ${cohort.windowEnd}) sont : ${ranked.map((row) => `« ${row.keyword} » (${row.gapType}, ${row.opportunity.score}/100)`).join(", ")}.`,
    "Chaque opportunité est une hypothèse pondérée transparente (écart × intention × faisabilité), jamais une mesure.",
    gapSampleSentence(summary),
  ].join(" ");
  const actions = ranked.map((row) => ({
    text: `Prioriser le mot-clé « ${row.keyword} » (écart ${row.gapType}, opportunité ${row.opportunity.score}/100) : relire la page observée et les positions concurrentes avant toute action.`,
    evidenceIds: row.evidenceIds,
    owner: "member",
    priority: (row.opportunity.score ?? 0) >= 80 ? "high" as const : (row.opportunity.score ?? 0) >= 50 ? "medium" as const : "low" as const,
    status: "proposed" as const,
  }));
  const unknowns: AssistantAnswerDraft["unknowns"] = [];
  if (excludedUnscored.length) unknowns.push({ reason: `${excludedUnscored.length} mot(s)-clé apparié(s) gardent un score Unknown (intention inconnue) : jamais devinés, jamais classés.` });
  if (summary.insufficientSample) unknowns.push({ reason: "Échantillon sous le minimum déclaré : confiance faible, jamais gonflée." });
  return assistantAnswer({
    kind, panel: input.panel, target, questionVerbatim: input.questionVerbatim,
    answerKey: `${kind}|${input.panel.id}|${input.panel.version}|${input.record.computationId}|${input.intent ?? "all"}|${input.limit}`,
    summary: text,
    evidence: assistantEvidence(ranked.flatMap((row) => row.evidenceIds), input.meta),
    hypotheses: [{ label: "Hypothèse", text: "Un score d’opportunité élevé reste une hypothèse pondérée : la faisabilité et l’intention sont déclarées, jamais mesurées." }],
    actions, unknowns, confidence: summary.confidence,
  });
}

/** "Compare my AI SoV vs Competitor A" (spec §6.2): per engine, over
 * human-validated mentions only, engines never pooled — and while the AI
 * module is off, no AI data is read at all, never a proof of absence. */
function compareAiSovAnswer(input: {
  panel: CompetitorPanelRow; computation: AiVisibilityComputation | null; aiDisabledReason: string | null;
  competitorDomain: string | null; questionVerbatim: string | null;
}): AssistantAnswerDraft {
  const kind = "compare-ai-sov" as const;
  const target = `ai-sov:${input.competitorDomain ?? "none"}`;
  if (input.aiDisabledReason || !input.computation) {
    const reason = input.aiDisabledReason
      ?? "Aucune donnée IA disponible : sans mentions validées, aucune comparaison, jamais une preuve d’absence.";
    return assistantUnknownAnswer({ kind, panel: input.panel, target, questionVerbatim: input.questionVerbatim, reason });
  }
  const own = input.panel.ownDomain;
  const engines = input.computation.sovByEngine;
  const perEngine = engines.map((engine) => ({
    engine: engine.engine,
    validated: engine.validated,
    own: engine.brands.find((brand) => brand.brand === own)?.sov ?? null,
    rival: input.competitorDomain ? engine.brands.find((brand) => brand.brand === input.competitorDomain)?.sov ?? null : null,
  }));
  const rational = (sov: { value: number | null; numerator: number; denominator: number } | null) => sov ? `${sov.numerator}/${sov.denominator}` : "Unknown";
  const text = [
    `Sur ${engines.length} moteur(s) IA observé(s) (${engines.map((engine) => engine.engine).join(", ")})${input.competitorDomain ? `, le SoV propre (${own}) face à ${input.competitorDomain}, par moteur et jamais fusionné` : `, le SoV propre par moteur, jamais fusionné`} : ${perEngine.map((row) => `${row.engine} : ${own} ${rational(row.own)} / ${input.competitorDomain ?? "concurrent"} ${rational(row.rival)}`).join(" ; ")}.`,
    "Le SoV ne compte que des mentions validées par un humain (SoV = mentions validées de la marque / mentions validées de la fenêtre), formule toujours affichée.",
    "Une différence mesurée n’est jamais une affirmation de causalité : conflitants possibles (choix des prompts importés, fenêtres de collecte, couverture des moteurs IA).",
  ].join(" ");
  const validatedMentions = input.computation.mentions.filter((mention) => mention.humanReview === "confirmed" && (mention.brand === own || (input.competitorDomain ? mention.brand === input.competitorDomain : false)));
  const meta: AssistantEvidenceMeta = new Map(input.computation.mentions.map((mention) => [mention.evidenceId, { date: mention.observedAt || null, method: mention.engine }]));
  const losing = perEngine.filter((row) => row.own && row.rival && row.rival.value !== null && row.own.value !== null && row.rival.value > row.own.value);
  const actions = losing.length ? [{
    text: `Renforcer la présence sur les prompts du ou des moteurs (${losing.map((row) => row.engine).join(", ")}) où le concurrent est plus cité : relire les mentions validées et l’angle des réponses (jamais exécuté depuis GTM Growth).`,
    evidenceIds: validatedMentions.filter((mention) => losing.some((row) => row.engine === mention.engine)).map((mention) => mention.evidenceId),
    owner: "member",
    priority: "medium" as const,
    status: "proposed" as const,
  }] : [];
  const unknowns = perEngine.filter((row) => row.validated === 0).map((row) => ({ reason: `Moteur ${row.engine} : aucune mention validée, jamais une preuve d’absence.` }));
  return assistantAnswer({
    kind, panel: input.panel, target, questionVerbatim: input.questionVerbatim,
    answerKey: `${kind}|${input.panel.id}|${input.panel.version}|${input.competitorDomain ?? "none"}`,
    summary: text,
    evidence: assistantEvidence(validatedMentions.map((mention) => mention.evidenceId), meta),
    hypotheses: [{ label: "Hypothèse", text: "Une variation de SoV peut refléter la composition des prompts importés comme un changement réel de mention : à recouper avec les mentions validées." }],
    actions, unknowns,
    confidence: engines.length && engines.every((engine) => engine.validated >= CONFIDENCE_MIN_MEDIUM) ? "medium" : "low",
  });
}

/** "Draft a brief from confirmed facts only" (spec §6.2): every section of
 * the draft names its confirmed facts verbatim with their sources; a topic
 * without a supporting fact stays Unsupported with a null answer, never
 * invented, and nothing is ever published from here. */
function draftBriefAnswer(input: {
  panel: CompetitorPanelRow; topic: string; facts: ConfirmedFactRow[]; record: GapComputationRecord | null; questionVerbatim: string | null;
}): AssistantAnswerDraft {
  const kind = "draft-brief" as const;
  const topicNorm = normalizeKeyword(input.topic);
  const target = `brief:${topicNorm}`;
  const tokens = topicNorm.split(" ").filter((token) => token.length >= 3);
  const matching = input.facts.filter((fact) => tokens.some((token) => fact.norm.includes(token)));
  if (!matching.length) {
    return assistantUnknownAnswer({
      kind, panel: input.panel, target, questionVerbatim: input.questionVerbatim,
      reason: `Aucun fait confirmé du panneau ne recoupe le sujet « ${input.topic} » : le brief reste Unsupported, jamais inventé.`,
    });
  }
  const gapRows = input.record && input.record.cohort
    ? gapPayload(input.record).rows.filter((row) => tokens.some((token) => row.norm.includes(token)))
    : [];
  const text = [
    `Le brouillon de brief « ${input.topic} » s’appuie sur ${matching.length} fait(s) confirmé(s) conservé(s) verbatim avec leur source.`,
    "Chaque section sans fait confirmé reste Unsupported avec réponse null, jamais inventée.",
    "Le brief est une proposition à relire : rien n’est publié depuis GTM Growth.",
  ].join(" ");
  return assistantAnswer({
    kind, panel: input.panel, target, questionVerbatim: input.questionVerbatim,
    answerKey: `${kind}|${input.panel.id}|${input.panel.version}|${topicNorm}`,
    summary: text,
    evidence: matching.map((fact) => ({ evidenceId: fact.evidenceId, date: fact.importedAt, method: "confirmed-fact" })),
    hypotheses: gapRows.map((row) => ({ label: "Hypothèse", text: `Le mot-clé « ${row.keyword} » présente un écart ${row.gapType} (opportunité ${row.opportunity.score ?? "Unknown"}/100) : section candidate à couvrir, hypothèse jamais une mesure.` })),
    actions: [{
      text: `Rédiger le brief « ${input.topic} » à partir des ${matching.length} fait(s) confirmé(s) ci-dessus (verbatim, sources affichées) puis le faire relire : jamais publié depuis GTM Growth.`,
      evidenceIds: matching.map((fact) => fact.evidenceId),
      owner: "member",
      priority: "medium" as const,
      status: "proposed" as const,
    }],
    unknowns: [],
    confidence: "medium",
  });
}

/** "Check this alert for confounders and sample size" (spec §6.2): a
 * deterministic audit of the recomputed tracking — every alert with its
 * before/after evidence, the confounders checklist, the sample sizes against
 * the declared minimum, and never a causal claim. */
function auditTrackingAnswer(input: {
  panel: CompetitorPanelRow; tracking: ReturnType<typeof computePositionTracking> | null; meta: AssistantEvidenceMeta; questionVerbatim: string | null;
}): AssistantAnswerDraft {
  const kind = "audit-tracking" as const;
  const target = input.tracking ? `tracking:${input.tracking.computationId}` : "tracking:none";
  if (!input.tracking) return assistantUnknownAnswer({
    kind, panel: input.panel, target, questionVerbatim: input.questionVerbatim,
    reason: "Aucun suivi de positions calculé pour cette cible : lancez d’abord la comparaison de deux fenêtres strictement comparables.",
  });
  const tracking = input.tracking;
  const alerts = tracking.alerts;
  const sampleText = tracking.summary.samples.map((sample) => `${sample.domain} : ${sample.observed}`).join(", ");
  const matchedText = tracking.summary.matchedPairs.map((pair) => `${pair.domain} : ${pair.matched}`).join(", ");
  const text = [
    `L’audit porte sur ${alerts.length} alerte(s) du suivi ${tracking.metricVersion} (paires strictement comparables : ${matchedText}).`,
    "Conflitants possibles pour chaque différence mesurée : méthode et profondeur de l’import, concurrence, saisonnalité, sorties de produit — jamais une affirmation de causalité.",
    `L’échantillon est ${sampleText} (minimum ${tracking.summary.sampleMinimum}) : confiance ${tracking.summary.confidence}${tracking.summary.insufficientSample ? ", jamais gonflée" : ""}.`,
  ].join(" ");
  const alertText = (alert: (typeof alerts)[number]) => `L’alerte ${alert.kind}${alert.keyword ? ` sur « ${alert.keyword} »` : ""}${alert.fromPosition !== null && alert.fromPosition !== undefined && alert.toPosition !== null && alert.toPosition !== undefined ? ` (${alert.fromPosition} → ${alert.toPosition})` : ""}`;
  const unknownReasons = [...new Set(tracking.rows.flatMap((row) => row.pairNotes.map((note) => note.reason)))].map((reason) => ({ reason }));
  if (tracking.summary.insufficientSample) unknownReasons.push({ reason: "Échantillon sous le minimum déclaré : confiance faible, jamais gonflée." });
  return assistantAnswer({
    kind, panel: input.panel, target, questionVerbatim: input.questionVerbatim,
    answerKey: `${kind}|${input.panel.id}|${input.panel.version}|${tracking.computationId}`,
    summary: text,
    evidence: assistantEvidence(alerts.flatMap((alert) => alert.evidenceIds), input.meta),
    hypotheses: alerts.map((alert) => ({ label: "Hypothèse", text: `${alertText(alert)} peut avoir plusieurs causes concurrentes : à vérifier avant toute action.` })),
    actions: alerts.map((alert) => ({
      text: `Relire ${alertText(alert).toLowerCase()} avec ses preuves avant/après et valider la cause : action proposée, jamais exécutée depuis GTM Growth.`,
      evidenceIds: alert.evidenceIds,
      owner: "member",
      priority: alert.kind === "critical" ? "high" as const : "medium" as const,
      status: "proposed" as const,
    })),
    unknowns: unknownReasons,
    confidence: tracking.summary.confidence,
  });
}

/** The deterministic copilot entry point (spec §6.2): the structured kind
 * selects the computation; the free-text question is kept verbatim for the
 * audit trail and never parsed. Every answer is computed locally from the
 * retained evidence — no model call, nothing invented. */
export function computeAssistantAnswer(input: {
  panel: CompetitorPanelRow;
  kind: AssistantQuestionKind;
  questionVerbatim: string | null;
  gapComputation?: GapComputationRecord | null;
  evidenceMeta?: AssistantEvidenceMeta;
  intent?: IntentKind | null;
  limit?: number;
  aiComputation?: AiVisibilityComputation | null;
  aiDisabledReason?: string | null;
  competitorDomain?: string | null;
  topic?: string | null;
  facts?: ConfirmedFactRow[];
  tracking?: ReturnType<typeof computePositionTracking> | null;
}): AssistantAnswerDraft {
  switch (input.kind) {
    case "explain-gap":
      return explainGapAnswer({ panel: input.panel, record: input.gapComputation ?? null, meta: input.evidenceMeta ?? new Map(), questionVerbatim: input.questionVerbatim });
    case "prioritise":
      return prioritiseAnswer({ panel: input.panel, record: input.gapComputation ?? null, meta: input.evidenceMeta ?? new Map(), intent: input.intent ?? null, limit: input.limit ?? 5, questionVerbatim: input.questionVerbatim });
    case "compare-ai-sov":
      return compareAiSovAnswer({ panel: input.panel, computation: input.aiComputation ?? null, aiDisabledReason: input.aiDisabledReason ?? null, competitorDomain: input.competitorDomain ?? null, questionVerbatim: input.questionVerbatim });
    case "draft-brief":
      return draftBriefAnswer({ panel: input.panel, topic: input.topic ?? "", facts: input.facts ?? [], record: input.gapComputation ?? null, questionVerbatim: input.questionVerbatim });
    case "audit-tracking":
      return auditTrackingAnswer({ panel: input.panel, tracking: input.tracking ?? null, meta: input.evidenceMeta ?? new Map(), questionVerbatim: input.questionVerbatim });
  }
}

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
        // The advertising screens are only drawn when the module flag is on:
        // the flag gates the display too, never a half-enabled interface.
        adsEnabled: adsFlagEnabled(),
        // The AI visibility screens are only drawn when the Phase 3 flag is on:
        // fail-closed, budget default 0, never a half-enabled interface.
        aiEnabled: aiFlagEnabled(),
        // The assistant screens are only drawn when the copilot flag is on:
        // fail-closed, deterministic and local, never a half-enabled interface.
        assistantEnabled: assistantFlagEnabled(),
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

    /** Deterministic position tracking vs competitors (`position-tracking-v1`):
     * the current window against one strictly comparable previous equal window,
     * from retained imports only. A mismatched previous window is a refusal
     * listing the incompatibilities; a pair without a matched observation in
     * both windows keeps its change Unknown with the reason, never a zero. */
    { path: "/competitor-research/position-tracking", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      const keywordSetId = str(ctx.body.keywordSetId);
      if (!panelId) throw new Error("panelId requis.");
      const panel = getCompetitorPanel(tenant.id, panelId);
      if (panel.status !== "active") throw new Error("Panneau archivé : les calculs conservés restent consultables, aucune nouvelle comparaison.");
      if (!keywordSetId) throw new Error("Un ensemble de mots-clés déclaré est requis (keywordSetId) : le suivi compare une demande déclarée, jamais une base inventée.");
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
        return { data: [], rows: [], unknownReason: "Aucun import pour cette cohorte sur cette fenêtre : rien n’est inventé.", panel: { id: panel.id, version: panel.version }, cohort: requested, note: TRACKING_NOTE };
      }
      const previousWindowStart = str(ctx.body.previousWindowStart);
      const previousWindowEnd = str(ctx.body.previousWindowEnd);
      let previousCohort: CohortDescriptor | null = null;
      let previousObservations: RankObservationRow[] = [];
      if (previousWindowStart && previousWindowEnd) {
        previousCohort = validateCohort({
          engine: requested.engine, market: requested.market, locale: requested.locale, device: requested.device, depth: requested.depth,
          windowStart: previousWindowStart, windowEnd: previousWindowEnd,
        });
        const incompatibilities = trackingIncompatibilities(requested, previousCohort);
        if (incompatibilities.length) {
          return {
            refused: true,
            incompatibilities,
            requestedCohort: requested,
            requestedPreviousCohort: previousCohort,
            observedCohorts: cohorts.map((c) => c.cohort),
            note: "Fenêtres non comparables : le suivi est refusé avec les incompatibilités listées, jamais fusionné en un graphique.",
          };
        }
        previousObservations = listPanelObservations(tenant.id, panelId, previousCohort);
        if (!previousObservations.length) {
          return {
            refused: true,
            incompatibilities: [`aucun import pour la fenêtre précédente ${previousCohort.windowStart} → ${previousCohort.windowEnd}`],
            requestedCohort: requested,
            requestedPreviousCohort: previousCohort,
            observedCohorts: cohorts.map((c) => c.cohort),
            note: "Aucune observation conservée pour la fenêtre précédente : la comparaison est refusée avec les cohortes observées listées, jamais fusionnée.",
          };
        }
      } else {
        // Deterministic default: the latest observed strictly comparable window
        // before the current one (same engine, market, locale, device, depth,
        // same window length). Without one, every change stays Unknown.
        const candidates = cohorts
          .map((c) => c.cohort)
          .filter((c) => c.engine === requested.engine && c.market === requested.market && c.locale === requested.locale
            && c.device === requested.device && c.depth === requested.depth
            && cohortWindowDays(c) === cohortWindowDays(requested) && c.windowEnd < requested.windowStart);
        if (candidates.length) {
          previousCohort = candidates[candidates.length - 1];
          previousObservations = listPanelObservations(tenant.id, panelId, previousCohort);
        }
      }
      // AI SoV drop alert (spec §5.12): only behind the fail-closed
      // COMPETITOR_AI_V1 flag, only from human-validated mentions whose answer
      // was observed inside the two compared windows, panel-level formula as
      // in the AI visibility view (SoV = own validated mentions / all
      // validated mentions of the panel). No validated mention in a window
      // means no alert — never a claim that the Share of Voice did not drop.
      let aiSov: { before: AiRational | null; now: AiRational | null; evidenceIds: string[] } | null = null;
      let aiSovCoverage: { enabled: boolean; reason: string | null; before: AiRational | null; now: AiRational | null } = {
        enabled: false,
        reason: "Module IA derrière le drapeau COMPETITOR_AI_V1 (désactivé par défaut) : aucune alerte de baisse de SoV IA n’est calculée, jamais une preuve d’absence de baisse.",
        before: null,
        now: null,
      };
      if (aiFlagEnabled()) {
        const answersById = new Map(listAiAnswers(tenant.id, panelId).map((answer) => [answer.answerId, answer]));
        const confirmed = listAiMentions(tenant.id, panelId)
          .filter((mention) => mention.humanReview === "confirmed" && answersById.has(mention.answerId));
        const inWindow = (window: CohortDescriptor | null) => window
          ? confirmed.filter((mention) => {
            const observedAt = (answersById.get(mention.answerId)!.observedAt ?? "").slice(0, 10);
            return observedAt >= window.windowStart && observedAt <= window.windowEnd;
          })
          : [];
        const beforeMentions = inWindow(previousCohort);
        const nowMentions = inWindow(requested);
        const sovOf = (mentions: AiMentionRow[]) => aiRational(mentions.filter((mention) => mention.brand === panel.ownDomain).length, mentions.length);
        const before = sovOf(beforeMentions);
        const now = sovOf(nowMentions);
        aiSov = {
          before,
          now,
          evidenceIds: [...new Set([...beforeMentions, ...nowMentions].filter((mention) => mention.brand === panel.ownDomain).map((mention) => mention.evidenceId))].sort(),
        };
        aiSovCoverage = {
          enabled: true,
          reason: before.value === null && now.value === null
            ? "Aucune mention IA validée dans aucune des deux fenêtres : aucune alerte de baisse de SoV, jamais une preuve d’absence de baisse."
            : before.value === null
              ? "Aucune mention IA validée dans la fenêtre précédente : aucune alerte de baisse de SoV, jamais une preuve d’absence de baisse."
              : now.value === null
                ? "Aucune mention IA validée dans la fenêtre courante : aucune alerte de baisse de SoV, jamais une preuve d’absence de baisse."
                : null,
          before,
          now,
        };
      }
      const computation = computePositionTracking({
        panel,
        cohort: requested,
        previousCohort,
        keywords: set.items.map((item) => ({ keyword: item.keyword, norm: item.norm })),
        observations,
        previousObservations,
        sampleMinimum,
        aiSov,
      });
      // Position history per keyword across the strictly comparable observed
      // windows (same engine, market, locale, device, depth, same window
      // length, ending at or before the current one): equal windows only, the
      // chart data behind the history drawers, never merged across cohorts.
      const domains = [panel.ownDomain, ...panel.competitors.map((c) => c.domain)];
      const history: Array<{ cohort: CohortDescriptor; perKeyword: Array<{ norm: string; keyword: string; positions: Record<string, number | null> }> }> = cohorts
        .map((c) => c.cohort)
        .filter((c) => c.engine === requested.engine && c.market === requested.market && c.locale === requested.locale
          && c.device === requested.device && c.depth === requested.depth
          && cohortWindowDays(c) === cohortWindowDays(requested) && c.windowEnd <= requested.windowEnd)
        .sort((a, b) => a.windowEnd.localeCompare(b.windowEnd))
        .map((cohort) => {
          const latest = latestObservations(listPanelObservations(tenant.id, panelId, cohort).filter((o) => domains.includes(o.domain)));
          return {
            cohort,
            perKeyword: set.items.map((item) => {
              const positions: Record<string, number | null> = {};
              for (const domain of domains) positions[domain] = latest.get(`${item.norm}|${domain}`)?.position ?? null;
              return { norm: item.norm, keyword: item.keyword, positions };
            }),
          };
        });
      return {
        panel: { id: panel.id, version: panel.version, ownDomain: panel.ownDomain, competitors: panel.competitors.map((c) => c.domain) },
        cohort: requested,
        previousCohort,
        observedCohorts: cohorts.map((c) => c.cohort),
        history,
        metricVersion: POSITION_TRACKING_METRIC_VERSION,
        rows: computation.rows,
        alerts: computation.alerts,
        summary: computation.summary,
        aiSov: aiSovCoverage,
        note: TRACKING_NOTE,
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

    /** Competitor atlas / domain overview (`atlas-v1`): KPI cards, trend and
     * competitor table from the retained observations of one matched cohort
     * and the retained backlink sample of one method cohort. No Authority
     * Score, no traffic estimate: an unobserved side stays Unknown with its
     * reason, never a zero. */
    { path: "/competitor-research/atlas", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const panel = getCompetitorPanel(tenant.id, panelId);
      if (panel.status !== "active") throw new Error("Panneau archivé : les preuves et calculs conservés restent consultables, aucune nouvelle comparaison.");
      const sampleMinimum = num(ctx.body.sampleMinimum, GAP_SAMPLE_MINIMUM_DEFAULT, 5, 500);
      const cohorts = listPanelCohorts(tenant.id, panelId);
      // Without an explicit window, the latest retained cohort of the panel is
      // the only honest default: the atlas never crosses cohorts.
      const requested = str(ctx.body.windowStart) && str(ctx.body.windowEnd)
        ? cohortFromBody(ctx.body, panel)
        : cohorts.length ? cohorts[cohorts.length - 1].cohort : null;
      let observations: RankObservationRow[] = [];
      if (requested) {
        observations = listPanelObservations(tenant.id, panelId, requested);
        if (!observations.length) {
          if (cohorts.length) {
            const last = cohorts[cohorts.length - 1];
            return {
              refused: true,
              incompatibilities: cohortIncompatibilities(requested, last.cohort),
              observedCohort: last.cohort,
              note: "Cohortes non appariées : l’atlas est refusé avec les incompatibilités listées, jamais fusionné en un graphique.",
            };
          }
          return {
            domains: [],
            trend: [],
            unknownReason: "Aucun import d’observations pour cette cohorte : rien n’est inventé.",
            panel: { id: panel.id, version: panel.version },
            note: ATLAS_NOTE,
          };
        }
      }
      const methodCohorts = listPanelMethodCohorts(tenant.id, panelId);
      const methodCohort = str(ctx.body.methodCohort) || (methodCohorts.length ? methodCohorts[methodCohorts.length - 1].methodCohort : "");
      const edges = methodCohort ? listPanelBacklinks(tenant.id, panelId, methodCohort) : [];
      // Opportunity: the top 5 gaps of the latest retained keyword-gap
      // computation — a retained, reproducible result, never recomputed here.
      const retainedKeyword = listGapComputations(tenant.id, panelId, "keyword")[0] ?? null;
      let opportunity: { computationId: string; metricVersion: string; top: Array<{ keyword: string; gapType: GapType; score: number | null }> } | null = null;
      if (retainedKeyword) {
        const record = getGapComputation(tenant.id, retainedKeyword.computationId);
        const payload = record.payload as { summary?: { top10?: Array<{ keyword: string; gapType: GapType; score: number | null }> } };
        opportunity = { computationId: record.computationId, metricVersion: record.metricVersion, top: payload.summary?.top10 ?? [] };
      }
      // Trend: observed keywords per domain across the strictly comparable
      // equal windows only (same engine, market, locale, device, depth, same
      // window length, ending at or before the current one), chronological.
      const trendWindows = requested
        ? cohorts
          .map((c) => c.cohort)
          .filter((c) => c.engine === requested.engine && c.market === requested.market && c.locale === requested.locale
            && c.device === requested.device && c.depth === requested.depth
            && cohortWindowDays(c) === cohortWindowDays(requested) && c.windowEnd <= requested.windowEnd)
          .map((cohort) => ({ cohort, observations: listPanelObservations(tenant.id, panelId, cohort) }))
        : [];
      const computation = computeAtlas({
        panel,
        cohort: requested,
        observations,
        trendWindows,
        methodCohort: methodCohort || null,
        edges,
        opportunity,
        sampleMinimum,
      });
      return {
        panel: { id: panel.id, version: panel.version, ownDomain: panel.ownDomain, competitors: panel.competitors.map((c) => c.domain) },
        cohort: requested,
        observedCohorts: cohorts.map((c) => c.cohort),
        methodCohort: methodCohort || null,
        methodCohorts,
        metricVersion: ATLAS_METRIC_VERSION,
        domains: computation.domains,
        trend: computation.trend,
        opportunity: computation.opportunity,
        aiShareOfVoice: computation.aiShareOfVoice,
        traffic: computation.traffic,
        summary: computation.summary,
        note: panel.competitors.length
          ? ATLAS_NOTE
          : `${ATLAS_NOTE} Aucun concurrent déclaré : ajoutez un concurrent pour comparer, aucune donnée ne sera récupérée avant un import que vous déclenchez.`,
      };
    } },

    /** Authorized, bounded backlink sample import (CR-03): duplicates are
     * reported with the kept edge, a host-graph edge never becomes a confirmed
     * editorial link, and only panel domains can be targets. */
    { path: "/competitor-research/backlinks/import", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const rawRows = Array.isArray(ctx.body.rows) ? (ctx.body.rows as unknown[]) : [];
      if (!rawRows.length) throw new Error("Au moins une arête de backlink est requise.");
      if (rawRows.length > BACKLINK_IMPORT_MAX) throw new Error(`${BACKLINK_IMPORT_MAX} arêtes maximum par import.`);
      const rows: BacklinkEdgeInput[] = rawRows.map((raw): BacklinkEdgeInput => {
        const row = (typeof raw === "object" && raw ? raw : {}) as Record<string, unknown>;
        return {
          sourceUrl: typeof row.sourceUrl === "string" ? row.sourceUrl : "",
          targetUrl: typeof row.targetUrl === "string" ? row.targetUrl : "",
          anchor: typeof row.anchor === "string" ? row.anchor : null,
          follow: typeof row.follow === "boolean" ? row.follow : null,
          firstSeen: typeof row.firstSeen === "string" ? row.firstSeen : "",
          lastSeen: typeof row.lastSeen === "string" ? row.lastSeen : undefined,
          verification: row.verification === "confirmed-editorial" ? "confirmed-editorial" : row.verification === "host-graph" ? "host-graph" : undefined,
          method: row.method === "common-crawl" ? "common-crawl" : row.method === "manual" ? "manual" : row.method === "import" ? "import" : undefined,
        };
      });
      const result = importBacklinkEdges(tenant.id, panelId, ctx.body.methodCohort, rows);
      return {
        ...result,
        methodCohorts: listPanelMethodCohorts(tenant.id, panelId),
        note: BACKLINK_IMPORT_NOTE,
      };
    } },

    /** Deterministic backlink gap (`backlink-gap-v1`) from the retained edges
     * of one method cohort. A method cohort without import answers Unknown or
     * is refused with the observed cohorts listed; a side under the disclosed
     * sample minimum is flagged, never dropped. */
    { path: "/competitor-research/backlink-gap", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const panel = getCompetitorPanel(tenant.id, panelId);
      if (panel.status !== "active") throw new Error("Panneau archivé : les calculs conservés restent consultables, aucune nouvelle comparaison.");
      const methodCohorts = listPanelMethodCohorts(tenant.id, panelId);
      if (!methodCohorts.length) {
        return {
          rows: [], data: [],
          unknownReason: "Aucun échantillon de backlinks importé pour ce panneau : rien n’est inventé, aucun score d’autorité n’est estimé.",
          panel: { id: panel.id, version: panel.version, ownDomain: panel.ownDomain, competitors: panel.competitors.map((c) => c.domain) },
          methodCohorts: [],
          note: BACKLINK_GAP_NOTE,
        };
      }
      const requested = str(ctx.body.methodCohort) ?? methodCohorts[methodCohorts.length - 1].methodCohort;
      const edges = listPanelBacklinks(tenant.id, panelId, requested);
      if (!edges.length) {
        return {
          refused: true,
          requestedMethodCohort: requested,
          observedMethodCohorts: methodCohorts.map((c) => c.methodCohort),
          note: "Cohorte de méthode non appariée : aucun échantillon importé pour cette cohorte, la comparaison est refusée avec les cohortes observées listées, jamais fusionnée.",
        };
      }
      const relevanceRaw = (ctx.body.relevance ?? {}) as Record<string, unknown>;
      const relevance: Record<string, number> = {};
      for (const [domain, value] of Object.entries(relevanceRaw)) {
        const n = typeof value === "number" ? value : Number(value);
        if (Number.isFinite(n) && n >= 0 && n <= 1) relevance[domain.trim().toLowerCase()] = n;
      }
      const sampleMinimum = num(ctx.body.sampleMinimum, BACKLINK_SAMPLE_MINIMUM_DEFAULT, 5, 500);
      const computation = computeBacklinkGap({
        panel, methodCohort: requested, edges, relevance,
        prospects: listBacklinkProspects(tenant.id, panelId),
        sampleMinimum,
      });
      retainGapComputation(tenant.id, {
        computationId: computation.computationId,
        panelId: computation.panelId,
        panelVersion: computation.panelVersion,
        kind: "backlink",
        cohort: null,
        methodCohort: computation.methodCohort,
        keywordSetId: "",
        keywordCount: 0,
        metricVersion: computation.metricVersion,
        computedAt: new Date().toISOString(),
        payload: { rows: computation.rows, summary: computation.summary },
      });
      return {
        panel: { id: panel.id, version: panel.version, ownDomain: panel.ownDomain, competitors: panel.competitors.map((c) => c.domain) },
        methodCohort: requested,
        methodCohorts,
        metricVersion: BACKLINK_GAP_METRIC_VERSION,
        rows: computation.rows,
        summary: computation.summary,
        prospects: listBacklinkProspects(tenant.id, panelId),
        computations: listGapComputations(tenant.id, panelId, "backlink"),
        note: BACKLINK_GAP_NOTE,
      };
    } },

    { path: "/competitor-research/backlink-gap/prospects", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      return { prospects: listBacklinkProspects(tenant.id, panelId || undefined), note: PROSPECT_NOTE };
    } },

    /** A member drafts a CRM prospect only from an imported edge's public proof
     * page: no prospect without evidence, at most one active draft per
     * prospect, nothing ever sent from GTM Growth. */
    { path: "/competitor-research/backlink-gap/prospect-draft", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      const methodCohort = str(ctx.body.methodCohort);
      const referringDomain = str(ctx.body.referringDomain);
      const proofPage = str(ctx.body.proofPage);
      const relevanceText = str(ctx.body.relevanceText);
      const rationale = str(ctx.body.rationale);
      if (!panelId || !methodCohort || !referringDomain || !proofPage || !relevanceText || !rationale) {
        throw new Error("panelId, methodCohort, referringDomain, proofPage, relevanceText et rationale requis.");
      }
      const prospect = createBacklinkProspect(tenant.id, {
        panelId, methodCohort, referringDomain, proofPage, relevanceText, rationale,
        crmContact: str(ctx.body.crmContact) ?? null,
        draftedBy: ctx.user?.sub ?? null,
      });
      return { prospect, note: PROSPECT_NOTE };
    } },

    { path: "/competitor-research/backlink-gap/prospect-approve", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const prospectId = str(ctx.body.prospectId);
      if (!prospectId) throw new Error("prospectId requis.");
      const prospect = setBacklinkProspectStatus(tenant.id, prospectId, "approve", { by: ctx.user?.sub ?? null });
      return { prospect, note: "Approuvé pour traitement hors de GTM Growth : aucun envoi, aucun contact n’est créé depuis la plateforme." };
    } },

    { path: "/competitor-research/backlink-gap/prospect-revoke", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const prospectId = str(ctx.body.prospectId);
      const reason = str(ctx.body.reason);
      if (!prospectId) throw new Error("prospectId requis.");
      const prospect = setBacklinkProspectStatus(tenant.id, prospectId, "revoke", { by: ctx.user?.sub ?? null, reason });
      return { prospect, note: "Révocation durable avec trace complète : l’historique du prospect est conservé, jamais réécrit." };
    } },

    { path: "/competitor-research/backlink-gap/prospect-ignore", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const prospectId = str(ctx.body.prospectId);
      const reason = str(ctx.body.reason);
      if (!prospectId) throw new Error("prospectId requis.");
      const prospect = setBacklinkProspectStatus(tenant.id, prospectId, "ignore", { by: ctx.user?.sub ?? null, reason });
      return { prospect, note: "Ignoré avec motif conservé : la décision reste traçable, jamais silencieuse." };
    } },

    /** Authorized, bounded traffic import (CR-09): the own domain may be
     * imported as Measured (GA4, GSC or a manual reading), a competitor only
     * ever as an Estimate with its method and source — a measured competitor
     * record is refused, never stored. Duplicates are reported with the kept
     * record, never merged. */
    { path: "/competitor-research/traffic/import", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const rawRows = Array.isArray(ctx.body.rows) ? (ctx.body.rows as unknown[]) : [];
      if (!rawRows.length) throw new Error("Au moins un relevé de trafic est requis.");
      if (rawRows.length > TRAFFIC_IMPORT_MAX) throw new Error(`${TRAFFIC_IMPORT_MAX} relevés maximum par import.`);
      const rows: TrafficRecordInput[] = rawRows.map((raw): TrafficRecordInput => {
        const row = (typeof raw === "object" && raw ? raw : {}) as Record<string, unknown>;
        return {
          domain: typeof row.domain === "string" ? row.domain : "",
          kind: row.kind === "measured" ? "measured" : row.kind === "estimated" ? "estimated" : ("" as unknown as TrafficKind),
          periodStart: typeof row.periodStart === "string" ? row.periodStart : "",
          periodEnd: typeof row.periodEnd === "string" ? row.periodEnd : "",
          visitsLow: (row.visitsLow ?? null) as number | null,
          visitsHigh: (row.visitsHigh ?? null) as number | null,
          visitsPoint: (row.visitsPoint ?? null) as number | null,
          channels: (row.channels && typeof row.channels === "object" && !Array.isArray(row.channels) ? row.channels : undefined) as Record<string, number | null> | undefined,
          confidence: (typeof row.confidence === "string" ? row.confidence : undefined) as TrafficConfidence | undefined,
          method: typeof row.method === "string" ? row.method : undefined,
          sampleSize: (row.sampleSize ?? null) as number | null,
          source: (typeof row.source === "string" ? row.source : undefined) as TrafficSource | undefined,
        };
      });
      const result = importTrafficRecords(tenant.id, panelId, rows, ctx.user?.sub ?? null);
      return { ...result, note: TRAFFIC_IMPORT_NOTE };
    } },

    /** One operator-imported market size: it only ever exists imported, with
     * its source and observation date — never computed by GTM Growth. */
    { path: "/competitor-research/market-size/import", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const marketSize = importMarketSize(tenant.id, {
        panelId,
        marketName: str(ctx.body.marketName),
        sizeLow: ctx.body.sizeLow,
        sizeHigh: ctx.body.sizeHigh,
        unit: str(ctx.body.unit),
        source: str(ctx.body.source) ?? "",
        observedAt: str(ctx.body.observedAt),
        note: str(ctx.body.note),
      }, ctx.user?.sub ?? null);
      return { marketSize, note: MARKET_SIZE_NOTE };
    } },

    /** Deterministic traffic and market overview (`traffic-market-v1`) from
     * the retained traffic records, the retained observations of one matched
     * cohort and the retained backlink sample of one method cohort. Competitor
     * traffic is only ever Estimated; without an import a side stays Unknown
     * with its reason, never zero; different windows are signalled, never
     * merged into one chart. */
    { path: "/competitor-research/traffic-market", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const panel = getCompetitorPanel(tenant.id, panelId);
      if (panel.status !== "active") throw new Error("Panneau archivé : les preuves et calculs conservés restent consultables, aucune nouvelle comparaison.");
      const cohorts = listPanelCohorts(tenant.id, panelId);
      // Without an explicit window, the latest retained cohort of the panel is
      // the only honest default: the market shares never cross cohorts.
      const requested = str(ctx.body.windowStart) && str(ctx.body.windowEnd)
        ? cohortFromBody(ctx.body, panel)
        : cohorts.length ? cohorts[cohorts.length - 1].cohort : null;
      let observations: RankObservationRow[] = [];
      if (requested) {
        observations = listPanelObservations(tenant.id, panelId, requested);
        if (!observations.length) {
          if (cohorts.length) {
            const last = cohorts[cohorts.length - 1];
            return {
              refused: true,
              incompatibilities: cohortIncompatibilities(requested, last.cohort),
              observedCohort: last.cohort,
              note: "Cohortes non appariées : la vue trafic et marché est refusée avec les incompatibilités listées, jamais fusionnée en un graphique.",
            };
          }
          // A requested window without any import keeps the keyword side
          // Unknown: nothing is invented, no share is guessed.
          observations = [];
        }
      }
      const methodCohorts = listPanelMethodCohorts(tenant.id, panelId);
      const methodCohort = str(ctx.body.methodCohort) || (methodCohorts.length ? methodCohorts[methodCohorts.length - 1].methodCohort : "");
      const edges = methodCohort ? listPanelBacklinks(tenant.id, panelId, methodCohort) : [];
      const records = listTrafficRecords(tenant.id, panelId);
      const marketSize = listMarketSizes(tenant.id, panelId)[0] ?? null;
      const computation = computeTrafficMarket({
        panel, records, cohort: requested, observations,
        methodCohort: methodCohort || null, edges, marketSize,
      });
      return {
        panel: { id: panel.id, version: panel.version, ownDomain: panel.ownDomain, competitors: panel.competitors.map((c) => c.domain) },
        cohort: requested,
        observedCohorts: cohorts.map((c) => c.cohort),
        methodCohort: methodCohort || null,
        methodCohorts,
        ...computation, // carries metricVersion: TRAFFIC_MARKET_METRIC_VERSION
        note: TRAFFIC_MARKET_NOTE,
      };
    } },

    /** Bounded paid observation import (flag-gated): SERP ad sightings, Google
     * Ads read-only exports or manual ad library readings. Copies are stored
     * verbatim with their source and dates; duplicates are reported with the
     * retained observation, never merged; spend is never estimated. */
    { path: "/competitor-research/ads/import", needsUrl: false, handler: async (ctx) => {
      if (!adsFlagEnabled()) throw new Error("Module publicitaire non activé : définissez COMPETITOR_ADS_V1=true pour activer les imports et vues publicitaires (désactivé par défaut).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const cohort = cohortFromBody(ctx.body);
      const rawRows = Array.isArray(ctx.body.rows) ? (ctx.body.rows as unknown[]) : [];
      if (!rawRows.length) throw new Error("Au moins une observation publicitaire est requise.");
      if (rawRows.length > ADS_IMPORT_MAX) throw new Error(`${ADS_IMPORT_MAX} observations publicitaires maximum par import.`);
      const rows: AdObservationInput[] = rawRows.map((raw) => {
        const row = (typeof raw === "string" ? { keyword: raw } : raw) as Record<string, unknown>;
        const keyword = typeof row.keyword === "string" ? row.keyword : "";
        if (!keyword.trim()) throw new Error("Mot-clé requis pour chaque observation publicitaire.");
        const method = typeof row.method === "string" ? row.method : "serp-ad-import";
        if (!["serp-ad-import", "google-ads-import", "manual"].includes(method)) throw new Error("Méthode publicitaire non autorisée (serp-ad-import, google-ads-import ou manual).");
        return {
          keyword,
          domain: typeof row.domain === "string" ? row.domain : "",
          position: row.position,
          landingPage: typeof row.landingPage === "string" ? row.landingPage : undefined,
          headline: typeof row.headline === "string" ? row.headline : undefined,
          description: typeof row.description === "string" ? row.description : undefined,
          displayUrl: typeof row.displayUrl === "string" ? row.displayUrl : undefined,
          observedAt: typeof row.observedAt === "string" ? row.observedAt : "",
          method: method as AdsMethod,
        };
      });
      const result = importAdObservations(tenant.id, panelId, cohort, rows, ctx.user?.sub ?? null);
      return {
        ...result,
        cohort,
        note: ADS_IMPORT_NOTE,
      };
    } },

    /** One operator-imported spend range (flag-gated): a range with its source,
     * period and currency, or a refusal. Spend is never estimated by GTM
     * Growth, so without an import it simply stays Unknown. */
    { path: "/competitor-research/ads/spend/import", needsUrl: false, handler: async (ctx) => {
      if (!adsFlagEnabled()) throw new Error("Module publicitaire non activé : définissez COMPETITOR_ADS_V1=true pour activer les imports et vues publicitaires (désactivé par défaut).");
      const tenant = tenantOf(ctx);
      const spend = importAdSpend(tenant.id, {
        panelId: str(ctx.body.panelId) ?? "",
        domain: str(ctx.body.domain) ?? "",
        spendLow: ctx.body.spendLow,
        spendHigh: ctx.body.spendHigh,
        currency: str(ctx.body.currency),
        periodStart: str(ctx.body.periodStart) ?? "",
        periodEnd: str(ctx.body.periodEnd) ?? "",
        source: str(ctx.body.source) ?? "",
        confidence: str(ctx.body.confidence),
        note: str(ctx.body.note),
      }, ctx.user?.sub ?? null);
      return { spend, note: ADS_SPEND_NOTE };
    } },

    /** Deterministic advertising research view (`ads-v1`, flag-gated): paid
     * keywords observed in the window, verbatim ad copies, observed keyword
     * overlap between panel domains, observed landing pages and imported
     * spend ranges. A position change only exists on matched equal windows;
     * without an import the view answers Unknown, never zero. */
    { path: "/competitor-research/ads", needsUrl: false, handler: async (ctx) => {
      if (!adsFlagEnabled()) throw new Error("Module publicitaire non activé : définissez COMPETITOR_ADS_V1=true pour activer les imports et vues publicitaires (désactivé par défaut).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const panel = getCompetitorPanel(tenant.id, panelId);
      if (panel.status !== "active") throw new Error("Panneau archivé : les preuves et calculs conservés restent consultables, aucune nouvelle comparaison.");
      const adCohorts = listAdCohorts(tenant.id, panelId);
      // Without an explicit window, the latest observed ad window of the panel
      // is the only honest default: the view never crosses cohorts.
      const explicit = Boolean(str(ctx.body.windowStart) && str(ctx.body.windowEnd));
      const requested = explicit ? cohortFromBody(ctx.body, panel) : adCohorts.length ? adCohorts[0].cohort : null;
      let observations: AdObservationRow[] = [];
      if (requested) {
        observations = listAdObservations(tenant.id, panelId).filter((o) => cohortKey(o.cohort) === cohortKey(requested));
        if (!observations.length && adCohorts.length) {
          return {
            refused: true,
            incompatibilities: cohortIncompatibilities(requested, adCohorts[0].cohort),
            observedCohort: adCohorts[0].cohort,
            note: "Cohortes publicitaires non appariées : la vue Ads est refusée avec les incompatibilités listées, jamais fusionnée.",
          };
        }
      }
      // Previous window: explicit, or the latest other window of the same
      // length strictly before the requested one. An explicit previous window
      // without any retained import is a refusal, never an empty comparison.
      let previousCohort: CohortDescriptor | null = null;
      let previousObservations: AdObservationRow[] = [];
      const explicitPrevious = Boolean(str(ctx.body.previousWindowStart) && str(ctx.body.previousWindowEnd));
      if (requested && explicitPrevious) {
        const prev = validateCohort({
          engine: str(ctx.body.engine) ?? requested.engine,
          market: str(ctx.body.market) ?? requested.market,
          locale: str(ctx.body.locale) ?? requested.locale,
          device: str(ctx.body.device) ?? requested.device,
          depth: ctx.body.depth !== undefined ? ctx.body.depth : requested.depth,
          windowStart: str(ctx.body.previousWindowStart) ?? "",
          windowEnd: str(ctx.body.previousWindowEnd) ?? "",
        });
        previousCohort = prev;
        const previousIncompatibilities = trackingIncompatibilities(requested, prev);
        if (previousIncompatibilities.length) throw new Error(`Fenêtre précédente non comparable : ${previousIncompatibilities.join(" ; ")}.`);
        previousObservations = listAdObservations(tenant.id, panelId).filter((o) => cohortKey(o.cohort) === cohortKey(prev));
        if (!previousObservations.length) {
          return {
            refused: true,
            incompatibilities: ["fenêtre précédente demandée sans observation publicitaire importée"],
            requestedCohort: requested,
            previousCohort,
            note: "Fenêtre précédente sans import publicitaire conservé : la comparaison de positions est refusée, jamais remplie de zéros.",
          };
        }
      } else if (requested) {
        const candidate = adCohorts.find((c) => cohortKey(c.cohort) !== cohortKey(requested) && trackingIncompatibilities(requested, c.cohort).length === 0);
        if (candidate) {
          previousCohort = candidate.cohort;
          previousObservations = listAdObservations(tenant.id, panelId).filter((o) => cohortKey(o.cohort) === cohortKey(candidate.cohort));
        }
      }
      const copies = listAdCopies(tenant.id, panelId);
      const spends = listAdSpends(tenant.id, panelId);
      const computation = computeAds({ panel, cohort: requested, previousCohort, observations, previousObservations, copies, spends });
      return {
        panel: { id: panel.id, version: panel.version, ownDomain: panel.ownDomain, competitors: panel.competitors.map((c) => c.domain) },
        observedCohorts: adCohorts.map((c) => c.cohort),
        ...computation, // carries metricVersion: ADS_METRIC_VERSION
        note: ADS_NOTE,
      };
    } },

    /** Bounded PLA import (flag-gated): SERP shopping sightings, PLA exports
     * or manual product feed readings. Every row carries its observation date
     * and its source: a price is always "Observed on [date] via [source]",
     * never a current price. Copies are stored verbatim; duplicates are
     * reported with the retained observation, never merged. */
    { path: "/competitor-research/pla/import", needsUrl: false, handler: async (ctx) => {
      if (!adsFlagEnabled()) throw new Error("Module publicitaire non activé : définissez COMPETITOR_ADS_V1=true pour activer les imports et vues PLA (désactivé par défaut).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const rawRows = Array.isArray(ctx.body.rows) ? (ctx.body.rows as unknown[]) : [];
      if (!rawRows.length) throw new Error("Au moins une observation PLA est requise.");
      if (rawRows.length > PLA_IMPORT_MAX) throw new Error(`${PLA_IMPORT_MAX} observations PLA maximum par import.`);
      const rows: PlaObservationInput[] = rawRows.map((raw) => {
        const row = (typeof raw === "string" ? { product: raw } : raw) as Record<string, unknown>;
        const product = typeof row.product === "string" ? row.product : "";
        if (!product.trim()) throw new Error("Produit ou offre requis pour chaque observation PLA.");
        const method = typeof row.method === "string" ? row.method : "serp-shopping-import";
        if (!["serp-shopping-import", "pla-import", "product-feed-import", "manual"].includes(method)) throw new Error("Méthode PLA non autorisée (serp-shopping-import, pla-import, product-feed-import ou manual).");
        return {
          product,
          domain: typeof row.domain === "string" ? row.domain : "",
          priceLow: row.priceLow,
          priceHigh: row.priceHigh,
          currency: typeof row.currency === "string" ? row.currency : undefined,
          observedAt: typeof row.observedAt === "string" ? row.observedAt : "",
          method: method as PlaMethod,
          source: typeof row.source === "string" ? row.source : "",
          landingPage: typeof row.landingPage === "string" ? row.landingPage : undefined,
          copyText: typeof row.copyText === "string" ? row.copyText : undefined,
          category: typeof row.category === "string" ? row.category : undefined,
          mode: typeof row.mode === "string" ? row.mode : undefined,
        };
      });
      const result = importPlaObservations(tenant.id, panelId, rows, ctx.user?.sub ?? null);
      return {
        ...result,
        note: PLA_IMPORT_NOTE,
      };
    } },

    /** Deterministic PLA / shopping research view (`pla-v1`, flag-gated):
     * observed product positions with observed prices, the observed product
     * overlap between panel domains and the verbatim PLA copy gallery. A
     * price is always an observation with its date and source, never a
     * current price; without an import the view answers Unknown, never zero. */
    { path: "/competitor-research/pla", needsUrl: false, handler: async (ctx) => {
      if (!adsFlagEnabled()) throw new Error("Module publicitaire non activé : définissez COMPETITOR_ADS_V1=true pour activer les imports et vues PLA (désactivé par défaut).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const panel = getCompetitorPanel(tenant.id, panelId);
      if (panel.status !== "active") throw new Error("Panneau archivé : les preuves et calculs conservés restent consultables, aucune nouvelle comparaison.");
      const computation = computePla({
        panel,
        observations: listPlaObservations(tenant.id, panelId),
        copies: listPlaCopies(tenant.id, panelId),
      });
      return {
        panel: { id: panel.id, version: panel.version, ownDomain: panel.ownDomain, competitors: panel.competitors.map((c) => c.domain) },
        ...computation, // carries metricVersion: PLA_METRIC_VERSION
        note: PLA_NOTE,
      };
    } },

    /** Deterministic top pages / content gap view (`toppages-v1`): the pages
     * observed per panel domain in one matched cohort with their observed
     * keywords, top keyword and freshness; content gap topics only where a
     * competitor is observed without an own observation (never guessed); a
     * cannibalisation candidate only on multiple own URLs observed for one
     * topic — a candidate, never a verdict. A page is observed, never judged:
     * no word count, no readability heuristic is ever computed here. */
    { path: "/competitor-research/top-pages", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const panel = getCompetitorPanel(tenant.id, panelId);
      if (panel.status !== "active") throw new Error("Panneau archivé : les preuves et calculs conservés restent consultables, aucune nouvelle comparaison.");
      const cohorts = listPanelCohorts(tenant.id, panelId);
      // Without an explicit window, the latest retained cohort of the panel is
      // the only honest default: the page inventory never crosses cohorts.
      const requested = str(ctx.body.windowStart) && str(ctx.body.windowEnd)
        ? cohortFromBody(ctx.body, panel)
        : cohorts.length ? cohorts[cohorts.length - 1].cohort : null;
      let observations: RankObservationRow[] = [];
      if (requested) {
        observations = listPanelObservations(tenant.id, panelId, requested);
        if (!observations.length) {
          if (cohorts.length) {
            const last = cohorts[cohorts.length - 1];
            return {
              refused: true,
              incompatibilities: cohortIncompatibilities(requested, last.cohort),
              observedCohort: last.cohort,
              note: "Cohortes non appariées : la vue pages de contenu est refusée avec les incompatibilités listées, jamais fusionnée en un graphique.",
            };
          }
          // A requested window without any import keeps the view Unknown:
          // nothing is invented, no page is guessed.
          observations = [];
        }
      }
      const computation = computeTopPages({ panel, cohort: requested, observations });
      return {
        panel: { id: panel.id, version: panel.version, ownDomain: panel.ownDomain, competitors: panel.competitors.map((c) => c.domain) },
        observedCohorts: cohorts.map((c) => c.cohort),
        ...computation, // carries metricVersion: TOP_PAGES_METRIC_VERSION and cohort: requested
        note: TOP_PAGES_NOTE,
      };
    } },

    /** Bounded creative import (flag-gated): manual file, explicit URL or
     * operator API only — no auto-download from ad networks, no scraping. The
     * creative text is verbatim with its sighting history; claims are imported
     * verbatim and linked to their creative, labelled "claim in a creative,
     * not a verified fact". */
    { path: "/competitor-research/display/creatives/import", needsUrl: false, handler: async (ctx) => {
      if (!adsFlagEnabled()) throw new Error("Module publicitaire non activé : définissez COMPETITOR_ADS_V1=true pour activer les imports et vues créatifs (désactivé par défaut).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const rawRows = Array.isArray(ctx.body.rows) ? (ctx.body.rows as unknown[]) : [];
      if (!rawRows.length) throw new Error("Au moins un créatif est requis.");
      if (rawRows.length > 200) throw new Error("200 créatifs maximum par import.");
      const rows: CreativeInput[] = rawRows.map((raw) => {
        const row = (typeof raw === "string" ? { headline: raw } : raw) as Record<string, unknown>;
        const headline = typeof row.headline === "string" ? row.headline : "";
        if (!headline.trim()) throw new Error("Titre (headline) requis pour chaque créatif : le texte importé reste verbatim, jamais réécrit.");
        const method = typeof row.method === "string" ? row.method : "manual-url";
        if (!["manual-file", "manual-url", "operator-api"].includes(method)) throw new Error("Méthode de créatif non autorisée (manual-file, manual-url ou operator-api) : aucun téléchargement automatique.");
        const format = typeof row.format === "string" ? row.format : "display";
        if (!["display", "video", "social"].includes(format)) throw new Error("Format de créatif non autorisé (display, video ou social).");
        return {
          headline,
          domain: typeof row.domain === "string" ? row.domain : "",
          body: typeof row.body === "string" ? row.body : undefined,
          cta: typeof row.cta === "string" ? row.cta : undefined,
          format,
          platform: typeof row.platform === "string" ? row.platform : undefined,
          thumbnailUrl: typeof row.thumbnailUrl === "string" ? row.thumbnailUrl : undefined,
          landingPage: typeof row.landingPage === "string" ? row.landingPage : undefined,
          firstSeen: typeof row.firstSeen === "string" ? row.firstSeen : "",
          lastSeen: typeof row.lastSeen === "string" ? row.lastSeen : undefined,
          method: method as CreativeMethod,
          source: typeof row.source === "string" ? row.source : "",
          claims: Array.isArray(row.claims) ? (row.claims as unknown[]).filter((c): c is string => typeof c === "string") : undefined,
        };
      });
      const result = importCreatives(tenant.id, panelId, rows, ctx.user?.sub ?? null);
      return {
        ...result,
        note: DISPLAY_IMPORT_NOTE,
      };
    } },

    /** Bounded operator-declared confirmed facts import (flag-gated): the
     * comparison reference of the imported claims. Verbatim with source,
     * never guessed; duplicates reported with the kept fact, never merged. */
    { path: "/competitor-research/display/facts/import", needsUrl: false, handler: async (ctx) => {
      if (!adsFlagEnabled()) throw new Error("Module publicitaire non activé : définissez COMPETITOR_ADS_V1=true pour activer les imports et vues créatifs (désactivé par défaut).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const rawRows = Array.isArray(ctx.body.rows) ? (ctx.body.rows as unknown[]) : [];
      if (!rawRows.length) throw new Error("Au moins un fait confirmé est requis.");
      const rows = rawRows.map((raw) => {
        const row = (typeof raw === "string" ? { factText: raw } : raw) as Record<string, unknown>;
        return { factText: typeof row.factText === "string" ? row.factText : "", source: typeof row.source === "string" ? row.source : "" };
      });
      const result = importConfirmedFacts(tenant.id, panelId, rows, ctx.user?.sub ?? null);
      return {
        ...result,
        note: DISPLAY_FACTS_NOTE,
      };
    } },

    /** Deterministic display & creative intelligence view (`display-v1`,
     * flag-gated): verbatim creative cards with their sighting history and
     * claims, compared deterministically to the operator-declared confirmed
     * facts. An uncovered claim is flagged for review, never auto-accused; no
     * spend, no impressions, no reach is ever estimated; without an import
     * the view answers Unknown, never zero. */
    { path: "/competitor-research/display", needsUrl: false, handler: async (ctx) => {
      if (!adsFlagEnabled()) throw new Error("Module publicitaire non activé : définissez COMPETITOR_ADS_V1=true pour activer les imports et vues créatifs (désactivé par défaut).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const panel = getCompetitorPanel(tenant.id, panelId);
      if (panel.status !== "active") throw new Error("Panneau archivé : les preuves et calculs conservés restent consultables, aucune nouvelle comparaison.");
      const computation = computeDisplay({
        panel,
        creatives: listCreatives(tenant.id, panelId),
        claims: listCreativeClaims(tenant.id, panelId),
        facts: listConfirmedFacts(tenant.id, panelId),
      });
      return {
        panel: { id: panel.id, version: panel.version, ownDomain: panel.ownDomain, competitors: panel.competitors.map((c) => c.domain) },
        ...computation, // carries metricVersion: DISPLAY_METRIC_VERSION
        note: DISPLAY_NOTE,
      };
    } },

    /** AI visibility prompt cohort creation (flag-gated, member-level): a
     * declared offer, locale, intent and measurement objective, status
     * hypothesis, budget 0. Template-bank and local-generator prompts are
     * labelled hypotheses; manual prompts are the operator's own words. */
    { path: "/competitor-research/ai-visibility/cohort/create", needsUrl: false, handler: async (ctx) => {
      if (!aiFlagEnabled()) throw new Error("Module IA non activé : définissez COMPETITOR_AI_V1=true pour activer les cohortes de prompts IA (désactivé par défaut, budget par défaut 0).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const prompts: AiPromptDraft[] = (Array.isArray(ctx.body.prompts) ? ctx.body.prompts : []).map((raw) => {
        const row = (typeof raw === "string" ? { text: raw } : raw) as Record<string, unknown>;
        return { text: typeof row.text === "string" ? row.text : "", intent: typeof row.intent === "string" ? row.intent : undefined, source: row.source };
      });
      const result = createAiCohort(tenant.id, panelId, {
        offer: str(ctx.body.offer) ?? "",
        locale: str(ctx.body.locale) ?? "",
        intent: str(ctx.body.intent) ?? "",
        measurementObjective: str(ctx.body.measurementObjective) ?? "",
        prompts,
      }, ctx.user?.sub ?? null);
      return { ...result, note: AI_COHORT_NOTE };
    } },

    /** Prompt additions to one cohort (flag-gated, member-level); duplicates
     * (normalized text) are reported with the kept prompt, never merged. */
    { path: "/competitor-research/ai-visibility/cohort/prompts/add", needsUrl: false, handler: async (ctx) => {
      if (!aiFlagEnabled()) throw new Error("Module IA non activé : définissez COMPETITOR_AI_V1=true pour activer les cohortes de prompts IA (désactivé par défaut, budget par défaut 0).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      const cohortId = str(ctx.body.cohortId);
      if (!panelId || !cohortId) throw new Error("panelId et cohortId requis.");
      const prompts: AiPromptDraft[] = (Array.isArray(ctx.body.prompts) ? ctx.body.prompts : []).map((raw) => {
        const row = (typeof raw === "string" ? { text: raw } : raw) as Record<string, unknown>;
        return { text: typeof row.text === "string" ? row.text : "", intent: typeof row.intent === "string" ? row.intent : undefined, source: row.source };
      });
      const result = addAiCohortPrompts(tenant.id, panelId, cohortId, prompts);
      return { ...result, note: AI_COHORT_NOTE };
    } },

    /** Administrator approval (flag-gated): declares the per-day API call
     * budget and moves the cohort to approved. A budget of 0 means no
     * collection — and no collection exists in this module anyway. */
    { path: "/competitor-research/ai-visibility/cohort/approve", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      if (!aiFlagEnabled()) throw new Error("Module IA non activé : définissez COMPETITOR_AI_V1=true pour activer les cohortes de prompts IA (désactivé par défaut, budget par défaut 0).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      const cohortId = str(ctx.body.cohortId);
      if (!panelId || !cohortId) throw new Error("panelId et cohortId requis.");
      const cohort = approveAiCohort(tenant.id, panelId, cohortId, num(ctx.body.budgetPerDay, 0, 0, 1000000), ctx.user?.sub ?? null);
      return { cohort, note: AI_COHORT_NOTE };
    } },

    /** Administrator archive (flag-gated): a soft delete that keeps the
     * retained evidence. */
    { path: "/competitor-research/ai-visibility/cohort/archive", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      if (!aiFlagEnabled()) throw new Error("Module IA non activé : définissez COMPETITOR_AI_V1=true pour activer les cohortes de prompts IA (désactivé par défaut, budget par défaut 0).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      const cohortId = str(ctx.body.cohortId);
      if (!panelId || !cohortId) throw new Error("panelId et cohortId requis.");
      const cohort = archiveAiCohort(tenant.id, panelId, cohortId);
      return { cohort, note: AI_COHORT_NOTE };
    } },

    /** Bounded operator-triggered AI answer import (flag-gated,
     * member-level): Meteoria, Peec AI, Qwairy, Profound export or manual
     * record only — origin always "imported", an "api" origin is refused
     * fail-closed, no engine is called, nothing is scraped. Mentions are the
     * operator's verbatim extraction and start pending human review. */
    { path: "/competitor-research/ai-visibility/answers/import", needsUrl: false, handler: async (ctx) => {
      if (!aiFlagEnabled()) throw new Error("Module IA non activé : définissez COMPETITOR_AI_V1=true pour activer les cohortes de prompts IA (désactivé par défaut, budget par défaut 0).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const rawRows = Array.isArray(ctx.body.rows) ? (ctx.body.rows as unknown[]) : [];
      if (!rawRows.length) throw new Error("Au moins une réponse est requise.");
      if (rawRows.length > 200) throw new Error("200 réponses maximum par import.");
      const rows: AiAnswerInput[] = rawRows.map((raw) => {
        const row = (typeof raw === "string" ? { answerText: raw } : raw) as Record<string, unknown>;
        const mentions = (Array.isArray(row.mentions) ? row.mentions : []).map((mentionRaw) => {
          const mention = (typeof mentionRaw === "string" ? { brand: mentionRaw, claimVerbatim: mentionRaw } : mentionRaw) as Record<string, unknown>;
          return {
            brand: typeof mention.brand === "string" ? mention.brand : "",
            claimVerbatim: typeof mention.claimVerbatim === "string" ? mention.claimVerbatim : "",
            citationUrl: typeof mention.citationUrl === "string" && mention.citationUrl.trim() ? mention.citationUrl : null,
            brandAliases: Array.isArray(mention.brandAliases) ? (mention.brandAliases as unknown[]).filter((alias): alias is string => typeof alias === "string") : [],
          };
        });
        return {
          cohortId: typeof row.cohortId === "string" ? row.cohortId : "",
          promptId: typeof row.promptId === "string" ? row.promptId : "",
          engine: (typeof row.engine === "string" ? row.engine : "") as AiEngine,
          origin: typeof row.origin === "string" ? row.origin : undefined,
          answerText: typeof row.answerText === "string" ? row.answerText : "",
          citations: Array.isArray(row.citations) ? (row.citations as unknown[]).filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [],
          observedAt: typeof row.observedAt === "string" ? row.observedAt : "",
          collectionMode: typeof row.collectionMode === "string" ? row.collectionMode : "",
          mentions,
        };
      });
      const result = importAiAnswers(tenant.id, panelId, rows, ctx.user?.sub ?? null);
      return { ...result, note: AI_IMPORT_NOTE };
    } },

    /** Human review of one mention (flag-gated, member-level): confirm or
     * reject, correctable per claim, each review names its confirmed facts. */
    { path: "/competitor-research/ai-visibility/mention/review", needsUrl: false, handler: async (ctx) => {
      if (!aiFlagEnabled()) throw new Error("Module IA non activé : définissez COMPETITOR_AI_V1=true pour activer les cohortes de prompts IA (désactivé par défaut, budget par défaut 0).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      const mentionId = str(ctx.body.mentionId);
      const decision = str(ctx.body.decision);
      if (!panelId || !mentionId) throw new Error("panelId et mentionId requis.");
      if (decision !== "confirm" && decision !== "reject") throw new Error("Décision de relecture invalide (confirm ou reject).");
      const reviewFacts = Array.isArray(ctx.body.reviewFacts) ? (ctx.body.reviewFacts as unknown[]).filter((factId): factId is string => typeof factId === "string" && factId.trim().length > 0) : [];
      const mention = reviewAiMention(tenant.id, panelId, mentionId, decision, ctx.user?.sub ?? null, reviewFacts);
      return { mention, note: AI_REVIEW_NOTE };
    } },

    /** Deterministic AI visibility competitor view (`aivisibility-v1`, judged
     * by `answer-judge-v1`, flag-gated): prompt pool, verbatim mentions with
     * their human review, Share of Voice over validated mentions only with
     * the formula and the denominator always shown, per-engine breakdown
     * (never pooled), citation gap with own/competitor/third-party host
     * classification, competitor comparison with explicit numerators and
     * denominators. Without an import the view answers Unknown, never zero. */
    { path: "/competitor-research/ai-visibility", needsUrl: false, handler: async (ctx) => {
      if (!aiFlagEnabled()) throw new Error("Module IA non activé : définissez COMPETITOR_AI_V1=true pour activer les cohortes de prompts IA (désactivé par défaut, budget par défaut 0).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      if (!panelId) throw new Error("panelId requis.");
      const panel = getCompetitorPanel(tenant.id, panelId);
      if (panel.status !== "active") throw new Error("Panneau archivé : les preuves et calculs conservés restent consultables, aucune nouvelle comparaison.");
      const computation = computeAiVisibility({
        panel,
        cohorts: listAiCohorts(tenant.id, panelId),
        answers: listAiAnswers(tenant.id, panelId),
        mentions: listAiMentions(tenant.id, panelId),
      });
      return {
        panel: { id: panel.id, version: panel.version, ownDomain: panel.ownDomain, competitors: panel.competitors.map((c) => c.domain) },
        ...computation, // carries metricVersion: AI_METRIC_VERSION and judgeVersion: ANSWER_JUDGE_VERSION
        note: AI_NOTE,
      };
    } },

    /** Evidence-grounded assistant ask (spec §6, `assistant-answer-v1`,
     * fail-closed flag COMPETITOR_ASSISTANT_V1): the structured question kind
     * selects one deterministic, local computation from the retained evidence
     * — no model call exists. The free-text question is kept verbatim and
     * never parsed; every claim carries its evidence identifier; an absent
     * observation keeps its reason in the Unknowns, never a zero. The
     * operator corrections of the panel travel with the answer. */
    { path: "/competitor-research/assistant/ask", needsUrl: false, handler: async (ctx) => {
      if (!assistantFlagEnabled()) throw new Error("Assistant non activé : définissez COMPETITOR_ASSISTANT_V1=true pour activer le copilote déterministe du studio (désactivé par défaut, aucun appel de modèle).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId);
      const questionKind = str(ctx.body.questionKind);
      if (!panelId) throw new Error("panelId requis.");
      if (!questionKind || !ASSISTANT_QUESTION_KINDS.includes(questionKind as AssistantQuestionKind)) {
        throw new Error(`Type de question inconnu (${questionKind ?? "absent"}) : les questions structurées sont ${ASSISTANT_QUESTION_KINDS.join(", ")}, la question libre est conservée verbatim et jamais interprétée.`);
      }
      const kind = questionKind as AssistantQuestionKind;
      const panel = getCompetitorPanel(tenant.id, panelId);
      if (panel.status !== "active") throw new Error("Panneau archivé : les preuves et calculs conservés restent consultables, aucune nouvelle comparaison.");
      // The free-text question is an audit trail, never an input: only the
      // structured kind selects the computation.
      const questionVerbatim = str(ctx.body.questionVerbatim) ?? null;
      // Keyword-gap evidence: the retained computation the question is about
      // (explicit, or the latest retained one). A backlink computation or a
      // computation of another panel is a refusal, never a merge.
      let gapComputation: GapComputationRecord | null = null;
      if (kind === "explain-gap" || kind === "prioritise" || kind === "draft-brief") {
        const computationId = str(ctx.body.computationId);
        const latest = listGapComputations(tenant.id, panelId)[0] ?? null;
        const targetId = computationId ?? latest?.computationId ?? null;
        if (targetId) {
          const record = getGapComputation(tenant.id, targetId);
          if (record.panelId !== panelId) throw new Error("Calcul conservé d’un autre panneau : jamais fusionné.");
          if (record.kind && record.kind !== "keyword") throw new Error("Calcul conservé d’une autre nature (backlink) : l’assistant ne lit que les écarts de mots-clés, jamais une fusion.");
          gapComputation = record;
        }
      }
      // Observation metadata behind the evidence bullets: the retained date
      // and method of every identifier the answer cites.
      const evidenceMeta: AssistantEvidenceMeta = gapComputation?.cohort
        ? new Map(listPanelObservations(tenant.id, panelId, gapComputation.cohort)
          .map((observation) => [observation.observationId, { date: observation.observedAt, method: observation.method }]))
        : new Map();
      let intent: IntentKind | null = null;
      if (kind === "prioritise") {
        const rawIntent = str(ctx.body.intent);
        if (rawIntent) {
          if (!INTENTS.includes(rawIntent as IntentKind)) throw new Error(`Intention inconnue (${rawIntent}) : les intentions déclarées sont ${INTENTS.join(", ")}, jamais devinées.`);
          intent = rawIntent as IntentKind;
        }
      }
      let competitorDomain: string | null = null;
      let aiComputation: AiVisibilityComputation | null = null;
      let aiDisabledReason: string | null = null;
      if (kind === "compare-ai-sov") {
        const rawDomain = str(ctx.body.competitorDomain);
        if (!rawDomain) throw new Error("Domaine concurrent requis pour la comparaison SoV IA : le concurrent est déclaré, jamais deviné.");
        const normalized = normalizeDomain(rawDomain);
        if (!panel.competitors.some((competitor) => competitor.domain === normalized)) throw new Error("Domaine non déclaré comme concurrent du panneau : un concurrent n’est jamais deviné.");
        competitorDomain = normalized;
        if (aiFlagEnabled()) {
          aiComputation = computeAiVisibility({
            panel,
            cohorts: listAiCohorts(tenant.id, panelId),
            answers: listAiAnswers(tenant.id, panelId),
            mentions: listAiMentions(tenant.id, panelId),
          });
        } else {
          // Fail-closed: while the AI flag is off, no AI data is read at all —
          // the assistant answers Unknown with the reason, never a proof of
          // absence.
          aiDisabledReason = "Module IA derrière le drapeau COMPETITOR_AI_V1 (désactivé par défaut) : aucune donnée IA n’est lue, jamais une preuve d’absence.";
        }
      }
      let topic: string | null = null;
      let facts: ConfirmedFactRow[] = [];
      if (kind === "draft-brief") {
        topic = str(ctx.body.topic) ?? null;
        if (!topic) throw new Error("Sujet requis pour le brouillon de brief : le brief ne couvre que les faits confirmés qui recoupent le sujet, jamais une invention.");
        facts = listConfirmedFacts(tenant.id, panelId);
      }
      let tracking: ReturnType<typeof computePositionTracking> | null = null;
      if (kind === "audit-tracking") {
        const keywordSetId = str(ctx.body.keywordSetId);
        if (!keywordSetId) throw new Error("Un ensemble de mots-clés déclaré est requis (keywordSetId) : l’audit porte sur le suivi d’une demande déclarée, jamais une base inventée.");
        const set = getKeywordSet(tenant.id, keywordSetId);
        if (!set.items.length) throw new Error("L’ensemble de mots-clés déclaré est vide.");
        const sampleMinimum = num(ctx.body.sampleMinimum, GAP_SAMPLE_MINIMUM_DEFAULT, 5, 500);
        const cohorts = listPanelCohorts(tenant.id, panelId);
        const requested = str(ctx.body.windowStart) && str(ctx.body.windowEnd)
          ? cohortFromBody(ctx.body, panel)
          : cohorts.length ? cohorts[cohorts.length - 1].cohort : cohortFromBody(ctx.body, panel);
        const observations = listPanelObservations(tenant.id, panelId, requested);
        if (observations.length) {
          const previousWindowStart = str(ctx.body.previousWindowStart);
          const previousWindowEnd = str(ctx.body.previousWindowEnd);
          let previousCohort: CohortDescriptor | null = null;
          let previousObservations: RankObservationRow[] = [];
          if (previousWindowStart && previousWindowEnd) {
            previousCohort = validateCohort({
              engine: requested.engine, market: requested.market, locale: requested.locale, device: requested.device, depth: requested.depth,
              windowStart: previousWindowStart, windowEnd: previousWindowEnd,
            });
            const incompatibilities = trackingIncompatibilities(requested, previousCohort);
            if (incompatibilities.length) throw new Error(`Fenêtres non comparables : ${incompatibilities.join(", ")}. Le suivi est refusé, jamais fusionné.`);
            previousObservations = listPanelObservations(tenant.id, panelId, previousCohort);
            if (!previousObservations.length) throw new Error(`Aucune observation conservée pour la fenêtre précédente ${previousCohort.windowStart} → ${previousCohort.windowEnd} : la comparaison est refusée, jamais fusionnée.`);
          } else {
            // Deterministic default: the latest strictly comparable window
            // before the current one (same engine, market, locale, device,
            // depth, same window length). Without one, every change stays
            // Unknown with its reason.
            const candidates = cohorts
              .map((c) => c.cohort)
              .filter((c) => c.engine === requested.engine && c.market === requested.market && c.locale === requested.locale
                && c.device === requested.device && c.depth === requested.depth
                && cohortWindowDays(c) === cohortWindowDays(requested) && c.windowEnd < requested.windowStart);
            if (candidates.length) {
              previousCohort = candidates[candidates.length - 1];
              previousObservations = listPanelObservations(tenant.id, panelId, previousCohort);
            }
          }
          tracking = computePositionTracking({
            panel,
            cohort: requested,
            previousCohort,
            keywords: set.items.map((item) => ({ keyword: item.keyword, norm: item.norm })),
            observations,
            previousObservations,
            sampleMinimum,
          });
          const meta = new Map([
            ...observations.map((observation) => [observation.observationId, { date: observation.observedAt, method: observation.method }] as const),
            ...previousObservations.map((observation) => [observation.observationId, { date: observation.observedAt, method: observation.method }] as const),
          ]);
          for (const [id, value] of meta) if (!evidenceMeta.has(id)) evidenceMeta.set(id, value);
        }
      }
      const draft = computeAssistantAnswer({
        panel,
        kind,
        questionVerbatim,
        gapComputation,
        evidenceMeta,
        intent,
        limit: kind === "prioritise" ? num(ctx.body.limit, 5, 1, 20) : undefined,
        aiComputation,
        aiDisabledReason,
        competitorDomain,
        topic,
        facts,
        tracking,
      });
      const answer: AssistantAnswerRow = { ...draft, computedAt: new Date().toISOString() };
      retainAssistantAnswer(tenant.id, answer);
      return {
        answer,
        corrections: listAssistantCorrections(tenant.id, panelId),
        metricVersion: ASSISTANT_METRIC_VERSION,
        note: ASSISTANT_NOTE,
      };
    } },

    /** "Was this answer helpful?" (spec §6.6): confirmed here; a correction
     * always goes through the correction flow, never a silent edit. */
    { path: "/competitor-research/assistant/feedback", needsUrl: false, handler: async (ctx) => {
      if (!assistantFlagEnabled()) throw new Error("Assistant non activé : définissez COMPETITOR_ASSISTANT_V1=true pour activer le copilote déterministe du studio (désactivé par défaut, aucun appel de modèle).");
      const tenant = tenantOf(ctx);
      const answerId = str(ctx.body.answerId);
      if (!answerId) throw new Error("answerId requis.");
      if (str(ctx.body.helpful) !== "confirmed") throw new Error("Seule la confirmation passe ici (helpful=confirmed) : toute correction passe par /competitor-research/assistant/correct avec son motif, jamais une réécriture en silence.");
      const answer = setAssistantAnswerHelpful(tenant.id, answerId, "confirmed");
      return { answer, corrections: listAssistantCorrections(tenant.id, answer.panelId), metricVersion: ASSISTANT_METRIC_VERSION, note: ASSISTANT_NOTE };
    } },

    /** Operator correction of one answer (spec §6.6): the correction names its
     * claim, its replacement and its mandatory reason; the original answer is
     * retained for the audit and the correction travels with the panel's next
     * answers — the retained evidence is never silently rewritten. */
    { path: "/competitor-research/assistant/correct", needsUrl: false, handler: async (ctx) => {
      if (!assistantFlagEnabled()) throw new Error("Assistant non activé : définissez COMPETITOR_ASSISTANT_V1=true pour activer le copilote déterministe du studio (désactivé par défaut, aucun appel de modèle).");
      const tenant = tenantOf(ctx);
      const answerId = str(ctx.body.answerId);
      if (!answerId) throw new Error("answerId requis.");
      const answer = getAssistantAnswer(tenant.id, answerId);
      const correction = createAssistantCorrection(tenant.id, answer.panelId, answerId, {
        claim: str(ctx.body.claim) ?? "",
        correction: str(ctx.body.correction) ?? "",
        reason: str(ctx.body.reason) ?? "",
        correctedBy: ctx.user?.sub ?? null,
      });
      const corrected = setAssistantAnswerHelpful(tenant.id, answerId, "corrected");
      return { correction, answer: corrected, corrections: listAssistantCorrections(tenant.id, answer.panelId), metricVersion: ASSISTANT_METRIC_VERSION, note: ASSISTANT_NOTE };
    } },

    /** Review queue of the copilot (spec §6.6): retained answers and
     * corrections of one panel (or the tenant), most recent first. */
    { path: "/competitor-research/assistant/queue", needsUrl: false, handler: async (ctx) => {
      if (!assistantFlagEnabled()) throw new Error("Assistant non activé : définissez COMPETITOR_ASSISTANT_V1=true pour activer le copilote déterministe du studio (désactivé par défaut, aucun appel de modèle).");
      const tenant = tenantOf(ctx);
      const panelId = str(ctx.body.panelId) ?? undefined;
      return {
        answers: listAssistantAnswers(tenant.id, panelId),
        corrections: listAssistantCorrections(tenant.id, panelId),
        metricVersion: ASSISTANT_METRIC_VERSION,
        note: ASSISTANT_NOTE,
      };
    } },
  ];
}


