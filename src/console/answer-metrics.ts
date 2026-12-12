/** Versioned answer-history metrics (G03.03).
 *
 * Pure, deterministic metric definitions for the answer history: mention
 * rate, citation rate, share of voice, recommendation prominence and
 * sentiment. Everything is versioned — the metric definitions
 * (`answer-metrics-v1`) and the local judge (`answer-judge-v1`) — and every
 * metric carries its explicit numerator and denominator, never a bare
 * percentage. The judge mirrors the G01 lexical heuristic (sentence split,
 * alias patterns, polarity word lists, ambiguous and multi-brand sentences
 * skipped) so a stored dataset always yields the same metrics; it stays a
 * local, unvalidated heuristic — no model call, no network, nothing invented.
 * Origins are distinct: metrics are computed per (engine, mode) measurement
 * context and never pooled across engines or across API/consumer origins.
 * Sample confidence is explicit and versioned: a small sample is reported as
 * such, never as certainty. */
export const ANSWER_METRICS_VERSION = "answer-metrics-v1";
export const ANSWER_JUDGE_VERSION = "answer-judge-v1";

/** Confidence thresholds (versioned with the metrics): a sample below the
 * medium minimum is low, below the high minimum is medium. */
export const CONFIDENCE_MIN_MEDIUM = 10;
export const CONFIDENCE_MIN_HIGH = 30;
/** One history entry per (dataset, origin, brand); imports already bound brands to ten. */
export const HISTORY_BRANDS_MAX = 10;

export type Sentiment = "positive" | "negative" | "mixed" | "unknown";
export type ConfidenceLevel = "insufficient" | "low" | "medium" | "high";

/** A metric with its explicit denominator; value is null when the
 * denominator is zero — never a guessed zero. */
export interface Rational {
  value: number | null;
  numerator: number;
  denominator: number;
}

/** How an answer was measured: engine and mode from the measurement
 * context, null when the dataset carries none (legacy imports). */
export interface AnswerOrigin {
  engine: string | null;
  mode: string | null;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const pattern = (alias: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(alias)}(?![\\p{L}\\p{N}])`, "iu");
const POSITIVE = /\b(excellent|reliable|trusted|great|good|recommandé|fiable|efficace|utile|satisfaisant)\b/iu;
const NEGATIVE = /\b(poor|bad|unreliable|expensive|weak|médiocre|mauvais|coûteux|cher|lent|décevant)\b/iu;
const AMBIGUOUS = /\b(not|no|never|isn't|isnt|pas|jamais|sans|aucun|aucune|ni)\b/iu;

/** Structural subset of a stored observation, for judging. */
export interface JudgeResponse {
  answer: string;
  citations?: string[];
  citationSpans?: Array<{ start: number; end: number; url: string }>;
  measurement?: { engine?: string; mode?: string } | null;
}

export interface JudgeBrand {
  name: string;
  aliases?: string[];
}

export interface JudgeVerdict {
  mentioned: boolean;
  /** Lexical sentiment of the mention sentences; null when not mentioned. */
  sentiment: Sentiment | null;
  /** A citation span covers the brand's first occurrence in the answer. */
  citationBacked: boolean;
  /** Char index of the brand's first occurrence, null when absent. */
  firstPosition: number | null;
}

const aliasesOf = (brand: JudgeBrand): string[] => {
  const raw = [brand.name, ...(Array.isArray(brand.aliases) ? brand.aliases : [])]
    .map((alias) => (typeof alias === "string" ? alias.trim() : ""))
    .filter((alias) => alias.length >= 3);
  return [...new Set(raw)];
};

const sentencesOf = (answer: string): string[] => answer.split(/(?<=[.!?])\s+|\n+/u).filter(Boolean);

/** The versioned local judge (answer-judge-v1): deterministic mention,
 * sentiment, citation-backing and position verdict for one brand in one
 * response. `allBrands` gives the full panel so ambiguous multi-brand
 * sentences are skipped for sentiment, exactly like the storage heuristic. */
export function judgeResponse(response: JudgeResponse, brand: JudgeBrand, allBrands: JudgeBrand[]): JudgeVerdict {
  const aliases = aliasesOf(brand);
  if (!aliases.length || !response.answer) return { mentioned: false, sentiment: null, citationBacked: false, firstPosition: null };
  const sentences = sentencesOf(response.answer);
  const found = sentences.filter((sentence) => aliases.some((alias) => pattern(alias).test(sentence)));
  if (!found.length) return { mentioned: false, sentiment: null, citationBacked: false, firstPosition: null };

  let pos = false;
  let neg = false;
  for (const sentence of found) {
    const differentBrands = allBrands.filter((other) => other.name !== brand.name && aliasesOf(other).some((alias) => pattern(alias).test(sentence))).length > 0;
    if (differentBrands || AMBIGUOUS.test(sentence)) continue;
    pos ||= POSITIVE.test(sentence);
    neg ||= NEGATIVE.test(sentence);
  }
  const sentiment: Sentiment = pos && neg ? "mixed" : pos ? "positive" : neg ? "negative" : "unknown";

  // First occurrence of any alias in the raw answer, for prominence and citation backing.
  let firstPosition: number | null = null;
  let firstLength = 0;
  for (const alias of aliases) {
    const match = pattern(alias).exec(response.answer);
    if (match && (firstPosition === null || match.index < firstPosition)) { firstPosition = match.index; firstLength = match[0].length; }
  }
  const spans = Array.isArray(response.citationSpans) ? response.citationSpans : [];
  const citationBacked = firstPosition !== null && spans.some((span) => span.start < firstPosition + firstLength && span.end > firstPosition);
  return { mentioned: true, sentiment, citationBacked, firstPosition };
}

/** Versioned sample confidence: explicit thresholds, honest about small
 * samples; insufficient when nothing was measured. */
export function sampleConfidence(responses: number): { level: ConfidenceLevel; responses: number; minimumMedium: number; minimumHigh: number } {
  const level: ConfidenceLevel = responses <= 0 ? "insufficient" : responses < CONFIDENCE_MIN_MEDIUM ? "low" : responses < CONFIDENCE_MIN_HIGH ? "medium" : "high";
  return { level, responses, minimumMedium: CONFIDENCE_MIN_MEDIUM, minimumHigh: CONFIDENCE_MIN_HIGH };
}

export interface BrandMetrics {
  /** Responses mentioning the brand / responses in the sample. */
  mentionRate: Rational;
  /** Citation-backed mentions / mentions (a mention without a covering citation span is never counted as cited). */
  citationRate: Rational;
  /** Brand mention pairs / all mention pairs across the dataset's brands (mention unit: response × brand). */
  shareOfVoice: Rational;
  /** Mean earliness of the brand's first occurrence over mentioning responses (1 = answer start). */
  recommendationProminence: Rational;
  sentiment: { positive: number; negative: number; mixed: number; unknown: number; net: number | null };
}

/** Structural subset of a stored dataset, for metrics. */
export interface MetricsDataset {
  id: string;
  createdAt: string;
  brands: JudgeBrand[];
  observations: JudgeResponse[];
}

const rational = (numerator: number, denominator: number): Rational => ({ value: denominator > 0 ? numerator / denominator : null, numerator, denominator });

/** The versioned metric definitions, computed per brand over one origin
 * group of responses. Mentions, sentiment, citation backing and prominence
 * all come from the versioned judge — the same dataset always yields the
 * same metrics. */
export function answerMetrics(observations: JudgeResponse[], brands: JudgeBrand[], activeBrand: string): { sampleSize: number; metrics: BrandMetrics; judgeVersion: string; metricsVersion: string } {
  const brand = brands.find((item) => item.name === activeBrand);
  if (!brand) throw new Error(`Marque absente du jeu de données : ${activeBrand}.`);
  const verdicts = observations.map((observation) => judgeResponse(observation, brand, brands));
  const mentions = verdicts.filter((verdict) => verdict.mentioned);
  const cited = mentions.filter((verdict) => verdict.citationBacked);
  const others = brands.filter((item) => item.name !== activeBrand);
  const otherPairs = others.reduce((sum, other) => sum + observations.filter((observation) => judgeResponse(observation, other, brands).mentioned).length, 0);
  let prominenceSum = 0;
  for (let i = 0; i < observations.length; i++) {
    const verdict = verdicts[i];
    if (!verdict.mentioned || verdict.firstPosition === null) continue;
    const length = observations[i].answer.length;
    if (length > 0) prominenceSum += 1 - verdict.firstPosition / length;
  }
  const sentiment = { positive: 0, negative: 0, mixed: 0, unknown: 0, net: null as number | null };
  for (const verdict of mentions) {
    if (verdict.sentiment === "positive") sentiment.positive += 1;
    else if (verdict.sentiment === "negative") sentiment.negative += 1;
    else if (verdict.sentiment === "mixed") sentiment.mixed += 1;
    else sentiment.unknown += 1;
  }
  sentiment.net = mentions.length ? (sentiment.positive - sentiment.negative) / mentions.length : null;
  return {
    sampleSize: observations.length,
    judgeVersion: ANSWER_JUDGE_VERSION,
    metricsVersion: ANSWER_METRICS_VERSION,
    metrics: {
      mentionRate: rational(mentions.length, observations.length),
      citationRate: rational(cited.length, mentions.length),
      shareOfVoice: rational(mentions.length, mentions.length + otherPairs),
      recommendationProminence: rational(prominenceSum, mentions.length),
      sentiment,
    },
  };
}

/** Stable cohort metadata snapshot (G03.02), carried into history entries
 * recorded from a cohort run. */
export interface HistoryCohort {
  cohortId: string;
  cohortName: string;
  offer: string;
  locale: string;
  intent: string;
  objective: string;
}

export interface HistoryEntry {
  /** Deterministic: dataset, origin and brand — re-recording updates, never duplicates. */
  id: string;
  datasetId: string;
  day: string;
  brand: string;
  origin: AnswerOrigin;
  cohort: HistoryCohort | null;
  sample: { responses: number };
  metrics: BrandMetrics;
  confidence: { level: ConfidenceLevel; responses: number; minimumMedium: number; minimumHigh: number };
  metricsVersion: string;
  judgeVersion: string;
  createdAt: string;
}

const dayOf = (iso: string): string => {
  if (!/^\d{4}-\d\d-\d\dT/.test(iso) || !Number.isFinite(Date.parse(iso))) throw new Error("Horodatage ISO requis.");
  return new Date(iso).toISOString().slice(0, 10);
};

const originKey = (origin: AnswerOrigin): string => `${origin.engine ?? "-"}::${origin.mode ?? "-"}`;

/** One history entry per (dataset, origin, brand). Responses are grouped by
 * measurement origin — an engine's API answers are never pooled with another
 * engine's, with consumer-mode answers, or with measurement-less imports. */
export function historyEntries(dataset: MetricsDataset, options: { cohort?: HistoryCohort | null; recordedAt?: string } = {}): HistoryEntry[] {
  if (!Array.isArray(dataset.brands) || !dataset.brands.length) throw new Error("Jeu de données sans marques.");
  if (dataset.brands.length > HISTORY_BRANDS_MAX) throw new Error(`Au plus ${HISTORY_BRANDS_MAX} marques sont mesurées.`);
  const createdAt = typeof options.recordedAt === "string" && options.recordedAt ? options.recordedAt : new Date().toISOString();
  const day = dayOf(dataset.createdAt);
  const groups = new Map<string, { origin: AnswerOrigin; observations: JudgeResponse[] }>();
  for (const observation of dataset.observations) {
    const measurement = observation.measurement ?? null;
    const origin: AnswerOrigin = { engine: typeof measurement?.engine === "string" && measurement.engine ? measurement.engine : null, mode: typeof measurement?.mode === "string" && measurement.mode ? measurement.mode : null };
    const key = originKey(origin);
    const group = groups.get(key) ?? { origin, observations: [] };
    group.observations.push(observation);
    groups.set(key, group);
  }
  const entries: HistoryEntry[] = [];
  for (const { origin, observations } of groups.values()) {
    for (const brand of dataset.brands) {
      const { sampleSize, metrics, judgeVersion, metricsVersion } = answerMetrics(observations, dataset.brands, brand.name);
      entries.push({
        id: `${dataset.id}::${originKey(origin)}::${brand.name}`,
        datasetId: dataset.id,
        day,
        brand: brand.name,
        origin,
        cohort: options.cohort ?? null,
        sample: { responses: sampleSize },
        metrics,
        confidence: sampleConfidence(sampleSize),
        metricsVersion,
        judgeVersion,
        createdAt,
      });
    }
  }
  return entries;
}

export interface TrendPoint {
  day: string;
  datasetId: string;
  metrics: BrandMetrics;
  confidence: { level: ConfidenceLevel; responses: number; minimumMedium: number; minimumHigh: number };
}

export interface TrendDelta {
  from: string;
  to: string;
  metric: keyof BrandMetrics;
  change: number | null;
}

/** Trend over one (brand, origin) series only. Entries from other engines,
 * other modes or other brands are never pooled; fewer than two points is an
 * explicit refusal, never an implied flat trend. */
export function answerTrend(entries: HistoryEntry[], filter: { brand: string; engine?: string | null; mode?: string | null }): {
  comparable: boolean;
  reason: string | null;
  brand: string | null;
  origin: AnswerOrigin | null;
  points: TrendPoint[];
  deltas: TrendDelta[];
} {
  const series = entries.filter((entry) => entry.brand === filter.brand);
  if (!series.length) return { comparable: false, reason: "Aucune entrée d'historique pour cette marque.", brand: filter.brand, origin: null, points: [], deltas: [] };
  const reference = series[0];
  const engine = filter.engine !== undefined ? filter.engine : reference.origin.engine;
  const mode = filter.mode !== undefined ? filter.mode : reference.origin.mode;
  const matching = series.filter((entry) => entry.origin.engine === engine && entry.origin.mode === mode);
  const excluded = series.length - matching.length;
  if (matching.length < 2) {
    return { comparable: false, reason: excluded ? "Moins de deux entrées de la même origine (moteur et mode) : jamais de mise en commun incompatible." : "Moins de deux entrées : aucune tendance dérivée.", brand: filter.brand, origin: { engine, mode }, points: matching.map(toPoint), deltas: [] };
  }
  const ordered = [...matching].sort((a, b) => a.day.localeCompare(b.day) || a.datasetId.localeCompare(b.datasetId));
  const points = ordered.map(toPoint);
  const metricKeys: Array<keyof BrandMetrics> = ["mentionRate", "citationRate", "shareOfVoice", "recommendationProminence"];
  const deltas: TrendDelta[] = [];
  for (let i = 1; i < ordered.length; i++) {
    for (const metric of metricKeys) {
      const before = ordered[i - 1].metrics[metric] as Rational;
      const after = ordered[i].metrics[metric] as Rational;
      deltas.push({ from: ordered[i - 1].datasetId, to: ordered[i].datasetId, metric, change: before.value !== null && after.value !== null ? after.value - before.value : null });
    }
  }
  return { comparable: true, reason: null, brand: filter.brand, origin: { engine, mode }, points, deltas };
}

const toPoint = (entry: HistoryEntry): TrendPoint => ({ day: entry.day, datasetId: entry.datasetId, metrics: entry.metrics, confidence: entry.confidence });
