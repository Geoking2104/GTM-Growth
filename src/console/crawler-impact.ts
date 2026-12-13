/** Versioned authorized crawler-log monitoring and editorial impact
 * timeline (G03.07).
 *
 * Two pure, deterministic halves over first-party evidence only. First,
 * crawler-log monitoring: the tenant imports excerpts of its own
 * authorized server logs; every entry carries its bot identity evidence —
 * the verbatim user-agent string, a user-declared bot label, the access
 * date and the accessed URL — and nothing else. An access is an observed
 * access, never a proof of indexing. Second, the editorial impact
 * timeline: a declared publication event (optionally linked to an
 * approved G03.06 brief) is compared against the measured answer
 * observations before and after it, over explicit, equal-length,
 * non-overlapping UTC day windows. Each side carries the versioned G03.03
 * metric definitions with their explicit numerators and denominators, and
 * the reported difference is a measured difference between two windows —
 * never a causal claim: what was not measured stays absent, never zero. */
import { ANSWER_JUDGE_VERSION, ANSWER_METRICS_VERSION, answerMetrics, sampleConfidence, type BrandMetrics, type JudgeBrand, type Rational } from "./answer-metrics.js";

export const CRAWLER_IMPACT_VERSION = "crawler-impact-v1";

/** Bounded, versioned sizes. */
export const USER_AGENT_MAX = 500;
export const URL_MAX = 2048;
export const LOG_IMPORT_MAX = 2000;
export const LOG_ENTRIES_KEPT = 5000;
export const PUBLICATIONS_KEPT = 100;
export const PUBLICATION_NOTE_MAX = 500;
export const IMPACT_WINDOW_MIN = 1;
export const IMPACT_WINDOW_MAX = 366;

export const IMPACT_NOTE =
  "Surveillance de crawlers versionnée (crawler-impact-v1) : seuls des extraits de journaux serveur autorisés, importés explicitement par le tenant, sont analysés — l'identité d'un bot est sa preuve déclarée (user-agent verbatim, libellé, date, URL d'accès), jamais une inférence, et un accès observé n'est jamais une preuve d'indexation. La chronologie d'impact éditorial compare des observations mesurées avant et après une publication déclarée, sur des fenêtres UTC explicites de longueur égale et sans chevauchement, avec les définitions de métriques versionnées et leurs numérateurs et dénominateurs explicites ; la différence rapportée est une différence mesurée entre deux fenêtres, jamais une revendication de causalité — ce qui n'a pas été mesuré reste absent, jamais nul.";

const SLUG = /^[a-z0-9][a-z0-9-]{2,99}$/;
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/;
const DAY = /^\d{4}-\d\d-\d\d$/;

const trimmed = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** One observed crawler access, from an authorized first-party log import:
 * the bot identity evidence, verbatim and complete. */
export interface CrawlerLogEntry {
  /** User-declared bot label (never an inference from the user-agent). */
  bot: string;
  /** The verbatim user-agent string — the identity evidence, kept as declared. */
  userAgent: string;
  /** The accessed URL — the access scope, bounded. */
  url: string;
  /** ISO access timestamp. */
  accessedAt: string;
}

/** Fail-closed log-entry validation: a declared bot label, the verbatim
 * user-agent evidence, an http(s) accessed URL and an ISO access date.
 * Nothing is inferred here — the entry is exactly what the log said. */
export function validateCrawlerLogEntry(input: { bot?: unknown; userAgent?: unknown; url?: unknown; accessedAt?: unknown }): CrawlerLogEntry {
  const bot = trimmed(input.bot);
  if (!SLUG.test(bot)) throw new Error("Bot requis (slug : lettres minuscules, chiffres et tirets, 3 à 100 caractères).");
  const userAgent = typeof input.userAgent === "string" ? input.userAgent : "";
  if (!userAgent || userAgent.length > USER_AGENT_MAX || /[\u0000-\u0008\u000a-\u001f\u007f]/.test(userAgent)) throw new Error(`User-agent verbatim requis (${USER_AGENT_MAX} caractères maximum, preuve d'identité inchangée).`);
  const url = trimmed(input.url);
  if (!url || url.length > URL_MAX) throw new Error(`URL d'accès requise (${URL_MAX} caractères maximum).`);
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error("URL d'accès invalide."); }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("URL d'accès invalide : http(s) requis.");
  if (!parsed.hostname) throw new Error("URL d'accès invalide : hôte requis.");
  const accessedAt = trimmed(input.accessedAt);
  if (!ISO.test(accessedAt) || !Number.isFinite(Date.parse(accessedAt))) throw new Error("Horodatage d'accès ISO requis.");
  return { bot, userAgent, url: parsed.href, accessedAt };
}

/** Deterministic dedup key: the exact evidence tuple — re-importing the
 * same log line is idempotent, never a duplicate access. */
export const entryKeyOf = (entry: CrawlerLogEntry): string => JSON.stringify([entry.bot, entry.userAgent, entry.url, entry.accessedAt]);

/** Observed activity of one declared bot over a window — counts of what the
 * authorized logs show, never an inference beyond them. */
export interface BotActivity {
  bot: string;
  accesses: number;
  distinctUrls: number;
  activeDays: number;
  firstAccess: string | null;
  lastAccess: string | null;
}

export interface ActivityOptions {
  bot?: string | null;
  from?: string | null;
  to?: string | null;
}

/** Bounded activity aggregates per declared bot, over an explicit UTC day
 * window (inclusive both ends, null = unbounded on that side). An access is
 * counted once per observed log line — no rate is invented, no indexing is
 * implied, and a bot absent from the window is simply absent. */
export function crawlerActivity(entries: CrawlerLogEntry[], options: ActivityOptions = {}): { window: { from: string | null; to: string | null }; accesses: number; bots: BotActivity[] } {
  const bot = trimmed(options.bot);
  if (bot && !SLUG.test(bot)) throw new Error("Bot requis (slug : lettres minuscules, chiffres et tirets, 3 à 100 caractères).");
  const from = trimmed(options.from);
  const to = trimmed(options.to);
  if (from && (!DAY.test(from) || !Number.isFinite(Date.parse(from)))) throw new Error("Début de fenêtre requis (jour UTC AAAA-MM-JJ).");
  if (to && (!DAY.test(to) || !Number.isFinite(Date.parse(to)))) throw new Error("Fin de fenêtre requis (jour UTC AAAA-MM-JJ).");
  if (from && to && from > to) throw new Error("Fenêtre d'activité invalide : le début précède la fin.");
  const dayOf = (entry: CrawlerLogEntry): string => entry.accessedAt.slice(0, 10);
  const inWindow = (entry: CrawlerLogEntry): boolean => {
    const day = dayOf(entry);
    return (!from || day >= from) && (!to || day <= to);
  };
  const scoped = entries.filter((entry) => inWindow(entry) && (!bot || entry.bot === bot));
  const bots = new Map<string, { accesses: number; urls: Set<string>; days: Set<string> }>();
  for (const entry of scoped) {
    const agg = bots.get(entry.bot) ?? { accesses: 0, urls: new Set<string>(), days: new Set<string>() };
    agg.accesses += 1;
    agg.urls.add(entry.url);
    agg.days.add(dayOf(entry));
    bots.set(entry.bot, agg);
  }
  const sorted = [...bots.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return {
    window: { from: from || null, to: to || null },
    accesses: scoped.length,
    bots: sorted.map(([name, agg]) => {
      const days = [...agg.days].sort();
      const accesses = scoped.filter((entry) => entry.bot === name).map((entry) => entry.accessedAt).sort();
      return { bot: name, accesses: agg.accesses, distinctUrls: agg.urls.size, activeDays: agg.days.size, firstAccess: accesses[0] ?? null, lastAccess: accesses[accesses.length - 1] ?? null };
    }),
  };
}

/** A declared publication event: the editorial anchor the timeline measures
 * around. Optionally linked to an approved G03.06 brief — the link is
 * verified by the caller against the brief store, never assumed here. */
export interface PublicationEvent {
  id: string;
  brand: string;
  briefId: string | null;
  targetUrl: string;
  publishedAt: string;
  note: string | null;
}

/** Fail-closed publication validation. */
export function validatePublicationEvent(input: { id?: unknown; brand?: unknown; briefId?: unknown; targetUrl?: unknown; publishedAt?: unknown; note?: unknown }): PublicationEvent {
  const id = trimmed(input.id);
  if (!SLUG.test(id)) throw new Error("Identifiant de publication requis (slug : lettres minuscules, chiffres et tirets, 3 à 100 caractères).");
  const brand = trimmed(input.brand);
  if (!brand || brand.length > 100 || /[\u0000-\u001f\u007f]/.test(brand)) throw new Error("Marque de publication requise (100 caractères maximum).");
  const briefId = trimmed(input.briefId);
  if (briefId && !SLUG.test(briefId)) throw new Error("Identifiant de brief invalide (slug attendu).");
  const targetUrl = trimmed(input.targetUrl);
  if (!targetUrl || targetUrl.length > URL_MAX) throw new Error(`URL cible requise (${URL_MAX} caractères maximum).`);
  let parsed: URL;
  try { parsed = new URL(targetUrl); } catch { throw new Error("URL cible invalide."); }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("URL cible invalide : http(s) requis.");
  if (!parsed.hostname) throw new Error("URL cible invalide : hôte requis.");
  const publishedAt = trimmed(input.publishedAt);
  if (!ISO.test(publishedAt) || !Number.isFinite(Date.parse(publishedAt))) throw new Error("Horodatage de publication ISO requis.");
  const note = trimmed(input.note).replace(/\s+/g, " ");
  if (note.length > PUBLICATION_NOTE_MAX) throw new Error(`Note trop longue (${PUBLICATION_NOTE_MAX} caractères maximum).`);
  return { id, brand, briefId: briefId || null, targetUrl: parsed.href, publishedAt, note: note || null };
}

/** Structural subset of a stored dataset, for the impact timeline. */
export interface ImpactDataset {
  id: string;
  createdAt: string;
  brands: JudgeBrand[];
  observations: Array<{
    answer: string;
    observedAt: string;
    citations?: string[];
    citationSpans?: Array<{ start: number; end: number; url: string }>;
    measurement?: { engine?: string; mode?: string } | null;
  }>;
}

export interface ImpactTimelineOptions {
  windowDays?: unknown;
  engine?: unknown;
  mode?: unknown;
}

const dayOfIso = (iso: string): string => iso.slice(0, 10);
const addDays = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

/** One measured side of the timeline: an explicit UTC day window (inclusive
 * both ends), its observation count, its versioned sample confidence and
 * the versioned G03.03 metric definitions with explicit numerators and
 * denominators. */
export interface ImpactSegment {
  from: string;
  to: string;
  observations: number;
  sampleConfidence: ReturnType<typeof sampleConfidence>;
  metrics: BrandMetrics;
}

/** A measured difference between the two windows: the value and a direction,
 * or null when either side could not produce a value. This is a measured
 * difference only — the structure itself never carries a causal claim. */
export interface MeasuredDifference {
  value: number | null;
  direction: "up" | "down" | "flat" | null;
}

export interface ImpactDifference {
  mentionRate: MeasuredDifference;
  citationRate: MeasuredDifference;
  shareOfVoice: MeasuredDifference;
  recommendationProminence: MeasuredDifference;
  sentimentNet: MeasuredDifference;
}

/** The editorial impact timeline: the measured observations before and
 * after a declared publication, over two explicit, equal-length,
 * non-overlapping UTC day windows. The reported difference describes the
 * two measured windows only — it never claims the publication caused it. */
export interface ImpactTimeline {
  impactVersion: string;
  metricsVersion: string;
  judgeVersion: string;
  publication: PublicationEvent;
  datasetId: string;
  brand: string;
  origin: { engine: string | null; mode: string | null };
  windowDays: number;
  before: ImpactSegment;
  after: ImpactSegment;
  difference: ImpactDifference;
}

const diffOf = (before: number | null, after: number | null): MeasuredDifference => {
  if (before === null || after === null) return { value: null, direction: null };
  const value = after - before;
  return { value: Math.abs(value) <= 1e-9 ? 0 : value, direction: Math.abs(value) <= 1e-9 ? "flat" : value > 0 ? "up" : "down" };
};
const diffRational = (before: Rational, after: Rational): MeasuredDifference => diffOf(before.value, after.value);

/** Compare the measured observations around a declared publication, without
 * causal overclaim. The before window ends the day before the publication
 * day; the after window starts on the publication day — equal length,
 * sequential, non-overlapping by construction. An empty side is an explicit
 * refusal, never an implied zero. */
export function impactTimeline(dataset: ImpactDataset, publication: PublicationEvent, options: ImpactTimelineOptions = {}): ImpactTimeline {
  const windowDays = typeof options.windowDays === "number" ? options.windowDays : typeof options.windowDays === "string" && options.windowDays.trim() ? Number(options.windowDays) : 30;
  if (!Number.isInteger(windowDays) || windowDays < IMPACT_WINDOW_MIN || windowDays > IMPACT_WINDOW_MAX) throw new Error(`Fenêtre d'impact requise : ${IMPACT_WINDOW_MIN} à ${IMPACT_WINDOW_MAX} jours entiers.`);
  const engine = typeof options.engine === "string" && options.engine.trim() ? options.engine.trim() : null;
  const mode = typeof options.mode === "string" && options.mode.trim() ? options.mode.trim() : null;
  const brands = Array.isArray(dataset.brands) ? dataset.brands : [];
  if (!brands.some((item) => item?.name === publication.brand)) throw new Error(`Marque absente du jeu de données : ${publication.brand}.`);
  const publishedDay = dayOfIso(publication.publishedAt);
  const beforeFrom = addDays(publishedDay, -windowDays);
  const beforeTo = addDays(publishedDay, -1);
  const afterFrom = publishedDay;
  const afterTo = addDays(publishedDay, windowDays - 1);
  const inOrigin = (observation: ImpactDataset["observations"][number]): boolean => {
    const measurement = observation.measurement ?? null;
    const obsEngine = typeof measurement?.engine === "string" && measurement.engine ? measurement.engine : null;
    const obsMode = typeof measurement?.mode === "string" && measurement.mode ? measurement.mode : null;
    return (engine === null || obsEngine === engine) && (mode === null || obsMode === mode);
  };
  const beforeObservations: ImpactDataset["observations"] = [];
  const afterObservations: ImpactDataset["observations"] = [];
  for (const observation of dataset.observations) {
    if (!observation || typeof observation.answer !== "string") continue;
    if (!observation.observedAt || !ISO.test(observation.observedAt) || !Number.isFinite(Date.parse(observation.observedAt))) continue;
    if (!inOrigin(observation)) continue;
    const day = dayOfIso(observation.observedAt);
    if (day >= beforeFrom && day <= beforeTo) beforeObservations.push(observation);
    else if (day >= afterFrom && day <= afterTo) afterObservations.push(observation);
  }
  if (!beforeObservations.length) throw new Error(`Aucune observation mesurée avant la publication dans la fenêtre déclarée (${beforeFrom} → ${beforeTo}) : rien n'est inventé.`);
  if (!afterObservations.length) throw new Error(`Aucune observation mesurée après la publication dans la fenêtre déclarée (${afterFrom} → ${afterTo}) : rien n'est inventé.`);
  const segment = (from: string, to: string, observations: ImpactDataset["observations"]): ImpactSegment => {
    const measured = answerMetrics(observations, brands, publication.brand);
    return { from, to, observations: observations.length, sampleConfidence: sampleConfidence(observations.length), metrics: measured.metrics };
  };
  const before = segment(beforeFrom, beforeTo, beforeObservations);
  const after = segment(afterFrom, afterTo, afterObservations);
  return {
    impactVersion: CRAWLER_IMPACT_VERSION,
    metricsVersion: ANSWER_METRICS_VERSION,
    judgeVersion: ANSWER_JUDGE_VERSION,
    publication,
    datasetId: dataset.id,
    brand: publication.brand,
    origin: { engine, mode },
    windowDays,
    before,
    after,
    difference: {
      mentionRate: diffRational(before.metrics.mentionRate, after.metrics.mentionRate),
      citationRate: diffRational(before.metrics.citationRate, after.metrics.citationRate),
      shareOfVoice: diffRational(before.metrics.shareOfVoice, after.metrics.shareOfVoice),
      recommendationProminence: diffRational(before.metrics.recommendationProminence, after.metrics.recommendationProminence),
      sentimentNet: diffOf(before.metrics.sentiment.net, after.metrics.sentiment.net),
    },
  };
}
