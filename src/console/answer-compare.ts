/** Versioned market, language, engine and matched-period comparisons (G03.05).
 *
 * Pure, deterministic comparison of answer segments across the dimensions
 * the epic names: market, language, engine and matched periods. A segment
 * is an exact measurement context — engine, mode, language and market each
 * an exact value or explicitly unspecified — over an explicit day window;
 * an observation joins a segment only on strict equality, so a specified
 * dimension never pools an unspecified one, and vice versa. Comparisons are
 * matched: the two sides differ on the declared axis only (identical
 * windows for market, language and engine comparisons; equal-length
 * sequential windows for period comparisons), share one brand panel, and
 * every refusal is stated — incompatible cohorts are never pooled anyway.
 * Metric values are the versioned G03.03 definitions (answer-metrics-v1
 * under the answer-judge-v1 judge) with their explicit numerators and
 * denominators; the results describe the measured segments only, never a
 * globally representative AI search. */
import { ANSWER_JUDGE_VERSION, ANSWER_METRICS_VERSION, answerMetrics, sampleConfidence, type BrandMetrics, type ConfidenceLevel, type JudgeBrand, type Rational } from "./answer-metrics.js";

export const ANSWER_COMPARE_VERSION = "answer-compare-v1";
/** Matched-window bounds (versioned with the comparison): a comparison window is 1 to 366 UTC days. */
export const COMPARE_WINDOW_MIN_DAYS = 1;
export const COMPARE_WINDOW_MAX_DAYS = 366;
/** Deltas within this epsilon are flat, never a fake direction. */
export const COMPARE_FLAT_EPSILON = 1e-9;

export const COMPARE_NOTE =
  "Comparaisons versionnées (answer-compare-v1) sur les métriques versionnées (answer-metrics-v1) du juge local (answer-judge-v1) : chaque valeur garde son numérateur et son dénominateur explicites. Les segments comparent uniquement des contextes mesurés explicitement appariés (moteur, mode, langue, marché, fenêtres appariées) ; aucune cohorte incompatible n'est mise en commun, une dimension non spécifiée n'est jamais mélangée à une dimension spécifiée, et ces résultats ne décrivent que les segments mesurés — jamais une recherche IA globalement représentative.";

export type CompareKind = "market" | "language" | "engine" | "period";
export type CompareMetric = "mentionRate" | "citationRate" | "shareOfVoice" | "recommendationProminence" | "sentiment";
export const COMPARE_KINDS: CompareKind[] = ["market", "language", "engine", "period"];
export const COMPARE_METRICS: CompareMetric[] = ["mentionRate", "citationRate", "shareOfVoice", "recommendationProminence", "sentiment"];

/** A measured segment context: every dimension is an exact value or null
 * (unspecified). An observation matches only on strict equality — the
 * unspecified bucket never pools a specified one, and markets, languages,
 * engines and modes are never mixed within a segment. */
export interface SegmentContext {
  engine: string | null;
  mode: string | null;
  language: string | null;
  market: string | null;
}

/** One side of a comparison: the segment context (each dimension optional,
 * unspecified when absent) and its explicit UTC day window, `to` inclusive. */
export interface CompareSide {
  engine?: string | null;
  mode?: string | null;
  language?: string | null;
  market?: string | null;
  from: string;
  to: string;
}

export interface CompareSpec {
  kind: CompareKind;
  metric: CompareMetric;
  brand: string;
  base: CompareSide;
  target: CompareSide;
}

/** Structural subset of a stored dataset, for comparisons. */
export interface CompareDataset {
  id: string;
  createdAt: string;
  brands: JudgeBrand[];
  observations: Array<{
    id: string;
    answer: string;
    citations?: string[];
    citationSpans?: Array<{ start: number; end: number; url: string }>;
    observedAt: string;
    measurement?: { engine?: string; mode?: string; language?: string; market?: string } | null;
  }>;
}

const DAY_MS = 86_400_000;

const cleanDimension = (value: unknown, label: string): string | null => {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new Error(`Contexte de mesure invalide (${label}).`);
  const text = value.trim();
  if (!text || text.length > 100 || /[\u0000-\u001f\u007f]/.test(text)) throw new Error(`Contexte de mesure invalide (${label}).`);
  return text;
};

/** Fail-closed segment context: market as a two-letter ISO code, language as
 * BCP-47, mode among the four measurement modes; nothing is guessed. */
export const parseSegmentContext = (input: unknown, label: string): SegmentContext => {
  const raw = (input && typeof input === "object" && !Array.isArray(input) ? input : {}) as Record<string, unknown>;
  const engine = cleanDimension(raw.engine, label);
  const mode = cleanDimension(raw.mode, label);
  let language = cleanDimension(raw.language, label);
  if (language !== null) {
    if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,3}$/i.test(language)) throw new Error(`Langue de segment invalide (${label}) : BCP-47 attendu.`);
    language = language.toLowerCase();
  }
  let market = cleanDimension(raw.market, label);
  if (market !== null) {
    if (!/^[a-z]{2}$/i.test(market)) throw new Error(`Marché de segment invalide (${label}) : code ISO à deux lettres attendu.`);
    market = market.toUpperCase();
  }
  if (mode !== null && !["api", "consumer", "tracker", "manual"].includes(mode)) throw new Error(`Mode de mesure inconnu (${label}) : api, consumer, tracker ou manual.`);
  return { engine, mode, language, market };
};

export interface ParsedWindow {
  from: string;
  to: string;
  days: number;
  startMs: number;
  /** Exclusive end. */
  endMs: number;
}

/** Fail-closed day window: explicit UTC dates, `to` inclusive, bounded length. */
export const parseWindow = (input: unknown, label: string): ParsedWindow => {
  const raw = (input && typeof input === "object" && !Array.isArray(input) ? input : {}) as Record<string, unknown>;
  const from = typeof raw.from === "string" ? raw.from.trim() : "";
  const to = typeof raw.to === "string" ? raw.to.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new Error(`Fenêtre ${label} requise (dates AAAA-MM-JJ).`);
  const startMs = Date.parse(`${from}T00:00:00Z`);
  const toMs = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(toMs) || toMs < startMs) throw new Error(`Fenêtre ${label} invalide.`);
  const days = (toMs - startMs) / DAY_MS + 1;
  if (days < COMPARE_WINDOW_MIN_DAYS || days > COMPARE_WINDOW_MAX_DAYS) throw new Error(`Fenêtre ${label} : de ${COMPARE_WINDOW_MIN_DAYS} à ${COMPARE_WINDOW_MAX_DAYS} jours.`);
  return { from, to, days, startMs, endMs: toMs + DAY_MS };
};

const contextOf = (observation: CompareDataset["observations"][number]): SegmentContext => {
  const measurement = observation.measurement ?? null;
  const pick = (value: unknown): string | null => (typeof value === "string" && value ? value : null);
  return { engine: pick(measurement?.engine), mode: pick(measurement?.mode), language: pick(measurement?.language), market: pick(measurement?.market) };
};

const contextKey = (context: SegmentContext): string => JSON.stringify([context.engine, context.mode, context.language, context.market]);

const sameContext = (a: SegmentContext, b: SegmentContext): boolean => a.engine === b.engine && a.mode === b.mode && a.language === b.language && a.market === b.market;

/** Brand-panel signature of a comparison dataset (name and sorted aliases);
 * contributors to both sides must share exactly one signature. */
export const comparePanelSignature = (brands: unknown): string =>
  JSON.stringify((Array.isArray(brands) ? (brands as JudgeBrand[]) : []).map((brand) => JSON.stringify([brand?.name, [...(Array.isArray(brand?.aliases) ? brand.aliases : [])].sort()])).sort());

export interface ObservedContext {
  context: SegmentContext;
  observations: number;
  firstObservedAt: string;
  lastObservedAt: string;
}

/** The honest inventory of what was actually measured: distinct contexts
 * with their observation counts and first/last observation timestamps,
 * deduplicated by observation id across datasets. The UI builds valid
 * segments from this, never guesses one. */
export function observedContexts(datasets: CompareDataset[]): ObservedContext[] {
  const seen = new Set<string>();
  const contexts = new Map<string, { context: SegmentContext; observations: number; first: number; last: number }>();
  for (const dataset of datasets ?? []) {
    if (!dataset || !Array.isArray(dataset.observations)) continue;
    for (const observation of dataset.observations) {
      if (!observation || typeof observation.id !== "string" || seen.has(observation.id)) continue;
      seen.add(observation.id);
      const at = Date.parse(observation.observedAt);
      if (!Number.isFinite(at)) continue;
      const context = contextOf(observation);
      const key = contextKey(context);
      const entry = contexts.get(key) ?? { context, observations: 0, first: at, last: at };
      entry.observations += 1;
      entry.first = Math.min(entry.first, at);
      entry.last = Math.max(entry.last, at);
      contexts.set(key, entry);
    }
  }
  return [...contexts.values()]
    .map((entry) => ({ context: entry.context, observations: entry.observations, firstObservedAt: new Date(entry.first).toISOString(), lastObservedAt: new Date(entry.last).toISOString() }))
    .sort((a, b) => b.observations - a.observations || contextKey(a.context).localeCompare(contextKey(b.context)));
}

export interface SideResult {
  context: SegmentContext;
  from: string;
  to: string;
  days: number;
  observations: number;
  confidence: { level: ConfidenceLevel; responses: number; minimumMedium: number; minimumHigh: number };
  value: number | null;
  numerator: number;
  denominator: number;
}

export interface CompareResult {
  compareVersion: string;
  metricsVersion: string;
  judgeVersion: string;
  comparable: boolean;
  incompatibilities: string[];
  kind: CompareKind;
  metric: CompareMetric;
  brand: string | null;
  base: SideResult;
  target: SideResult;
  delta: number | null;
  direction: "higher" | "lower" | "flat" | null;
  datasets: number;
}

interface Gathered {
  observations: CompareDataset["observations"];
  panels: string[];
  panelBrands: JudgeBrand[] | null;
}

/** Strict segment resolution: exact context equality (unspecified matches
 * unspecified only) inside the window, deduplicated by observation id; only
 * datasets that actually contribute join the panel discipline. */
const gather = (datasets: CompareDataset[], context: SegmentContext, window: ParsedWindow): Gathered => {
  const observations: CompareDataset["observations"] = [];
  const seen = new Set<string>();
  const panels = new Set<string>();
  let panelBrands: JudgeBrand[] | null = null;
  for (const dataset of datasets) {
    if (!dataset || !Array.isArray(dataset.observations)) continue;
    let contributed = false;
    for (const observation of dataset.observations) {
      if (!observation || typeof observation.id !== "string" || seen.has(observation.id)) continue;
      const at = Date.parse(observation.observedAt);
      if (!Number.isFinite(at) || at < window.startMs || at >= window.endMs) continue;
      if (!sameContext(contextOf(observation), context)) continue;
      seen.add(observation.id);
      observations.push(observation);
      contributed = true;
    }
    if (contributed) {
      panels.add(comparePanelSignature(dataset.brands));
      panelBrands ??= (dataset.brands as JudgeBrand[]);
    }
  }
  return { observations, panels: [...panels], panelBrands };
};

const toSide = (context: SegmentContext, window: ParsedWindow): SideResult => ({
  context,
  from: window.from,
  to: window.to,
  days: window.days,
  observations: 0,
  confidence: sampleConfidence(0),
  value: null,
  numerator: 0,
  denominator: 0,
});

const extractMetric = (metrics: BrandMetrics, metric: CompareMetric): { value: number | null; numerator: number; denominator: number } =>
  metric === "sentiment"
    ? { value: metrics.sentiment.net, numerator: metrics.sentiment.positive - metrics.sentiment.negative, denominator: metrics.sentiment.positive + metrics.sentiment.negative + metrics.sentiment.mixed + metrics.sentiment.unknown }
    : { value: (metrics[metric] as Rational).value, numerator: (metrics[metric] as Rational).numerator, denominator: (metrics[metric] as Rational).denominator };

/** Matched comparison of two segments, fail-closed and explicit: the sides
 * differ on the declared axis only, share one brand panel and matched
 * windows; every incompatibility is stated in order and nothing is pooled
 * anyway. Values come from the versioned G03.03 metric definitions. */
export function compareAnswers(spec: CompareSpec, datasets: CompareDataset[]): CompareResult {
  if (!spec || !COMPARE_KINDS.includes(spec.kind)) throw new Error("Type de comparaison inconnu : market, language, engine ou period.");
  if (!COMPARE_METRICS.includes(spec.metric)) throw new Error("Métrique inconnue : mentionRate, citationRate, shareOfVoice, recommendationProminence ou sentiment.");
  const brand = typeof spec.brand === "string" ? spec.brand.trim() : "";
  if (!brand || brand.length > 200) throw new Error("Marque requise pour une comparaison.");
  const baseContext = parseSegmentContext(spec.base, "de base");
  const targetContext = parseSegmentContext(spec.target, "cible");
  const baseWindow = parseWindow(spec.base, "de base");
  const targetWindow = parseWindow(spec.target, "cible");
  const incompatibilities: string[] = [];

  // 1. Declared axis: both sides carry the axis, with two different values (or, for a period comparison, one identical context).
  if (spec.kind === "period") {
    if (!sameContext(baseContext, targetContext)) incompatibilities.push("Comparaison de période : les contextes (moteur, mode, langue, marché) doivent être identiques de part et d'autre.");
  } else {
    const axis = spec.kind as "market" | "language" | "engine";
    const label = axis === "market" ? "marché" : axis === "language" ? "langue" : "moteur";
    if (baseContext[axis] === null || targetContext[axis] === null) incompatibilities.push(`Comparaison de ${label} : les deux segments doivent déclarer leur ${label}.`);
    else if (baseContext[axis] === targetContext[axis]) incompatibilities.push(`Comparaison de ${label} : les deux ${label}s sont identiques, rien à comparer.`);
  }

  // 2. Held-equal dimensions: only the declared axis varies.
  if (spec.kind !== "period") {
    const held: Array<[keyof SegmentContext, string]> = spec.kind === "market"
      ? [["engine", "moteur"], ["mode", "mode"], ["language", "langue"]]
      : spec.kind === "language"
        ? [["engine", "moteur"], ["mode", "mode"], ["market", "marché"]]
        : [["mode", "mode"], ["language", "langue"], ["market", "marché"]];
    const differing = held.filter(([key]) => baseContext[key] !== targetContext[key]).map(([, label]) => label);
    if (differing.length) incompatibilities.push(`Contextes non appariés : ${differing.join(", ")} doivent être identiques de part et d'autre.`);
  }

  // 3. Matched windows: identical for market, language and engine comparisons; equal length and forward, non-overlapping, for period comparisons.
  if (spec.kind === "period") {
    if (baseWindow.days !== targetWindow.days) incompatibilities.push("Fenêtres de longueurs différentes : la comparaison exige des périodes appariées.");
    if (targetWindow.startMs < baseWindow.endMs) incompatibilities.push("Chevauchement ou ordre inversé : la fenêtre cible doit suivre la fenêtre de base.");
  } else if (baseWindow.startMs !== targetWindow.startMs || baseWindow.endMs !== targetWindow.endMs) {
    incompatibilities.push("Fenêtres non appariées : les deux segments doivent couvrir exactement la même période.");
  }

  const scanned = Array.isArray(datasets) ? datasets.filter((dataset) => dataset && Array.isArray(dataset.observations)).length : 0;
  const base = gather(datasets ?? [], baseContext, baseWindow);
  const target = gather(datasets ?? [], targetContext, targetWindow);

  // 4. One brand panel across every contributing dataset — never pooled across panels.
  const panels = new Set([...base.panels, ...target.panels]);
  if (panels.size > 1) incompatibilities.push("Panneaux de marques différents : jamais de mise en commun de cohortes incompatibles.");
  const panelBrands = base.panelBrands ?? target.panelBrands;
  if (panelBrands && !panelBrands.some((item) => item?.name === brand)) incompatibilities.push(`Marque absente du panneau : ${brand}.`);

  // 5. Both sides measured: an empty segment is an explicit refusal, never a zero.
  if (!base.observations.length) incompatibilities.push("Aucune observation pour le segment de base : rien à comparer.");
  if (!target.observations.length) incompatibilities.push("Aucune observation pour le segment cible : rien à comparer.");

  if (incompatibilities.length) {
    return {
      compareVersion: ANSWER_COMPARE_VERSION,
      metricsVersion: ANSWER_METRICS_VERSION,
      judgeVersion: ANSWER_JUDGE_VERSION,
      comparable: false,
      incompatibilities,
      kind: spec.kind,
      metric: spec.metric,
      brand,
      base: { ...toSide(baseContext, baseWindow), observations: base.observations.length, confidence: sampleConfidence(base.observations.length) },
      target: { ...toSide(targetContext, targetWindow), observations: target.observations.length, confidence: sampleConfidence(target.observations.length) },
      delta: null,
      direction: null,
      datasets: scanned,
    };
  }

  const metricsOf = (observations: CompareDataset["observations"]): BrandMetrics => answerMetrics(observations, panelBrands as JudgeBrand[], brand).metrics;
  const baseExtract = extractMetric(metricsOf(base.observations), spec.metric);
  const targetExtract = extractMetric(metricsOf(target.observations), spec.metric);
  const delta = baseExtract.value !== null && targetExtract.value !== null ? targetExtract.value - baseExtract.value : null;
  return {
    compareVersion: ANSWER_COMPARE_VERSION,
    metricsVersion: ANSWER_METRICS_VERSION,
    judgeVersion: ANSWER_JUDGE_VERSION,
    comparable: true,
    incompatibilities: [],
    kind: spec.kind,
    metric: spec.metric,
    brand,
    base: { context: baseContext, from: baseWindow.from, to: baseWindow.to, days: baseWindow.days, observations: base.observations.length, confidence: sampleConfidence(base.observations.length), ...baseExtract },
    target: { context: targetContext, from: targetWindow.from, to: targetWindow.to, days: targetWindow.days, observations: target.observations.length, confidence: sampleConfidence(target.observations.length), ...targetExtract },
    delta,
    direction: delta === null ? null : Math.abs(delta) <= COMPARE_FLAT_EPSILON ? "flat" : delta > 0 ? "higher" : "lower",
    datasets: scanned,
  };
}
