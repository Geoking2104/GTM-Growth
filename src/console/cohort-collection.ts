/** Engine connector qualification and cohort collection planning (G03.02).
 *
 * Pure, deterministic helpers for scheduled collection of prompt cohorts
 * (G03.01) through native engine connectors. A connector is qualified
 * explicitly, per engine, with declared budgets and a bounded retry policy;
 * the qualification states its terms basis: the engine's official API only —
 * consumer-UI scraping is structurally absent, never configured. Nothing here
 * is mandatory: the platform stays fully usable through imports and local
 * analysis with zero qualified connectors. Authorization is deny-by-default:
 * an engine collects only when qualified for the tenant, a credential is
 * configured, and both the daily call and cost budgets cover the attempt.
 * Every plan and run carries stable cohort metadata so answer history
 * (G03.03) can compare runs over time without re-deriving anything. */
export const ENGINE_CONNECTORS_VERSION = "engine-connectors-v1";

export const COHORT_ENGINES = ["claude", "mistral", "grok"] as const;
export type CohortEngine = (typeof COHORT_ENGINES)[number];

/** Official API endpoints only; the terms basis every qualification declares. */
export const ENGINE_CONNECTORS: Record<CohortEngine, { name: string; endpoint: string }> = {
  claude: { name: "Claude", endpoint: "https://api.anthropic.com/v1/messages" },
  mistral: { name: "Mistral", endpoint: "https://api.mistral.ai/v1/conversations" },
  grok: { name: "Grok", endpoint: "https://api.x.ai/v1/responses" },
};

export const CALLS_PER_RUN_MIN = 1;
export const CALLS_PER_RUN_MAX = 5;
export const CALLS_PER_DAY_MIN = 1;
export const CALLS_PER_DAY_MAX = 4800;
export const USD_MICROS_MIN = 1;
export const USD_MICROS_MAX = 2_000_000_000;
export const RETRY_ATTEMPTS_MIN = 1;
export const RETRY_ATTEMPTS_MAX = 3;
export const BACKOFF_MS_MIN = 1000;
export const BACKOFF_MS_MAX = 60_000;
export const INTERVAL_HOURS_MIN = 1;
export const INTERVAL_HOURS_MAX = 168;
export const SCHEDULE_BRANDS_MAX = 5;
export const BRAND_NAME_MAX = 100;
export const RUN_HISTORY_KEPT = 50;

export interface EngineBudgets {
  /** Prompts sent per run (bounded window of the cohort). */
  maxCallsPerRun: number;
  /** Engine calls per UTC day, attempts included. */
  maxCallsPerDay: number;
  /** Declared cost estimate per call, in USD micros. */
  estimateUsdMicros: number;
  /** Daily cost ceiling in USD micros, estimates counted. */
  maxDailyUsdMicros: number;
}

export interface RetryPolicy {
  /** Total attempts per prompt, retries included (1 = never retried). */
  maxAttempts: number;
  /** Fixed backoff between attempts, multiplied by the attempt number. */
  backoffMs: number;
}

export interface EngineQualification {
  engine: CohortEngine;
  budgets: EngineBudgets;
  retries: RetryPolicy;
  terms: { basis: "official-api"; endpoint: string; consumerUiScraping: false };
  connectorsVersion: string;
  qualifiedAt: string;
}

export function isCohortEngine(value: unknown): value is CohortEngine {
  return COHORT_ENGINES.includes(value as CohortEngine);
}

const intIn = (value: unknown, min: number, max: number, label: string): number => {
  const n = typeof value === "number" ? value : NaN;
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${label} : entier attendu entre ${min} et ${max}.`);
  return n;
};

/** Fail-closed qualification of one engine's connector. Every bound is
 * explicit; nothing defaults silently to a dangerous value. */
export function qualifyEngine(engine: CohortEngine, budgets: EngineBudgets, retries: RetryPolicy, qualifiedAt: string): EngineQualification {
  if (!isCohortEngine(engine)) throw new Error(`Moteur non supporté : ${String(engine)}. Moteurs : ${COHORT_ENGINES.join(", ")}.`);
  const clean: EngineBudgets = {
    maxCallsPerRun: intIn(budgets?.maxCallsPerRun, CALLS_PER_RUN_MIN, CALLS_PER_RUN_MAX, "Appels par exécution"),
    maxCallsPerDay: intIn(budgets?.maxCallsPerDay, CALLS_PER_DAY_MIN, CALLS_PER_DAY_MAX, "Appels par jour"),
    estimateUsdMicros: intIn(budgets?.estimateUsdMicros, USD_MICROS_MIN, USD_MICROS_MAX, "Coût estimé par appel (micros USD)"),
    maxDailyUsdMicros: intIn(budgets?.maxDailyUsdMicros, USD_MICROS_MIN, USD_MICROS_MAX, "Budget quotidien (micros USD)"),
  };
  if (clean.estimateUsdMicros > clean.maxDailyUsdMicros) throw new Error("Le budget quotidien doit couvrir au moins un appel estimé.");
  const policy: RetryPolicy = {
    maxAttempts: intIn(retries?.maxAttempts, RETRY_ATTEMPTS_MIN, RETRY_ATTEMPTS_MAX, "Tentatives"),
    backoffMs: intIn(retries?.backoffMs, BACKOFF_MS_MIN, BACKOFF_MS_MAX, "Délai entre tentatives (ms)"),
  };
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(qualifiedAt) || !Number.isFinite(Date.parse(qualifiedAt))) {
    throw new Error("Horodatage de qualification ISO requis.");
  }
  return {
    engine,
    budgets: clean,
    retries: policy,
    terms: { basis: "official-api", endpoint: ENGINE_CONNECTORS[engine].endpoint, consumerUiScraping: false },
    connectorsVersion: ENGINE_CONNECTORS_VERSION,
    qualifiedAt,
  };
}

/** Structural subset of a stored prompt cohort (G03.01), for planning. */
export interface CohortForCollection {
  id: string;
  name: string;
  offer: string;
  locale: string;
  intent: string;
  objective: string;
  prompts: Array<{ id: string; text: string; norm: string; origin: string; hypothesis: boolean; addedAt: string }>;
}

/** Stable cohort metadata: travels with every plan and run record. */
export interface StableCohortMetadata {
  cohortId: string;
  cohortName: string;
  offer: string;
  locale: string;
  intent: string;
  objective: string;
}

export interface PlannedPrompt {
  promptId: string;
  text: string;
  origin: string;
  hypothesis: boolean;
}

export interface CohortRunPlan {
  cohort: StableCohortMetadata;
  prompts: PlannedPrompt[];
  plannedCalls: number;
  /** Next rotation offset, so successive runs cover the whole cohort. */
  nextCursor: number;
}

/** Deterministic run plan: a bounded window of the cohort's prompts, ordered
 * by insertion then identity, rotating with the cursor. The window never
 * contains the same prompt twice (engines reject duplicate prompts). */
export function planCohortRun(cohort: CohortForCollection, qualification: EngineQualification, options: { cursor?: number } = {}): CohortRunPlan {
  if (!cohort.prompts.length) throw new Error("Aucun prompt dans la cohorte : rien à collecter.");
  const sorted = [...cohort.prompts].sort((a, b) => a.addedAt.localeCompare(b.addedAt) || a.norm.localeCompare(b.norm));
  const cursor = Math.max(0, Math.floor(options.cursor ?? 0)) % sorted.length;
  const window = Math.min(qualification.budgets.maxCallsPerRun, sorted.length);
  const prompts: PlannedPrompt[] = [];
  for (let i = 0; i < window; i++) {
    const prompt = sorted[(cursor + i) % sorted.length];
    prompts.push({ promptId: prompt.id, text: prompt.text, origin: prompt.origin, hypothesis: prompt.hypothesis });
  }
  return {
    cohort: { cohortId: cohort.id, cohortName: cohort.name, offer: cohort.offer, locale: cohort.locale, intent: cohort.intent, objective: cohort.objective },
    prompts,
    plannedCalls: prompts.length,
    nextCursor: (cursor + window) % sorted.length,
  };
}

export type AuthorizationReason = "engine-not-qualified" | "engine-not-authorized" | "daily-call-budget" | "daily-cost-budget";

export interface RunAuthorization {
  allowed: boolean;
  reason: AuthorizationReason | null;
}

/** Deny-by-default authorization of one run attempt. Each check is ordered
 * and explicit; an unknown state always refuses. */
export function authorizeCohortRun(input: {
  qualification: EngineQualification | null;
  credentialConfigured: boolean;
  dailyCalls: number;
  dailyUsdMicros: number;
  plannedCalls: number;
}): RunAuthorization {
  if (!input.qualification) return { allowed: false, reason: "engine-not-qualified" };
  if (!input.credentialConfigured) return { allowed: false, reason: "engine-not-authorized" };
  if (input.dailyCalls + input.plannedCalls > input.qualification.budgets.maxCallsPerDay) return { allowed: false, reason: "daily-call-budget" };
  const projectedCost = input.dailyUsdMicros + input.plannedCalls * input.qualification.budgets.estimateUsdMicros;
  if (projectedCost > input.qualification.budgets.maxDailyUsdMicros) return { allowed: false, reason: "daily-cost-budget" };
  return { allowed: true, reason: null };
}

/** Bounded retry decision: only failed prompts are retried, attempts are
 * capped by the policy, and the backoff grows linearly with the attempt. */
export function nextRetry(input: { failedCount: number; attempts: number; policy: RetryPolicy }): { retry: boolean; backoffMs: number } {
  if (input.failedCount <= 0 || input.attempts >= input.policy.maxAttempts) return { retry: false, backoffMs: 0 };
  return { retry: true, backoffMs: input.policy.backoffMs * input.attempts };
}

export interface ScheduleLike {
  enabled: boolean;
  intervalHours: number;
  lastRunAt: string | null;
}

/** When a schedule is due next, in epoch ms; null when paused. A schedule
 * without a run yet is due immediately. */
export function nextDueAtMs(schedule: ScheduleLike, nowMs: number): number | null {
  if (!schedule.enabled) return null;
  if (!schedule.lastRunAt) return nowMs;
  const last = Date.parse(schedule.lastRunAt);
  if (!Number.isFinite(last)) return nowMs;
  return last + schedule.intervalHours * 3_600_000;
}

export function scheduleDue(schedule: ScheduleLike, nowMs: number): boolean {
  const due = nextDueAtMs(schedule, nowMs);
  return due !== null && due <= nowMs;
}

/** The day key of the budget ledger (UTC, ISO date). */
export function ledgerDay(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/** Shared note: terms basis, optionality and budget accounting. */
export const COLLECTION_NOTE =
  "Connecteur qualifié : API officielle du moteur uniquement, dans le respect de ses conditions (aucun scraping d'interface grand public). Aucune API payante n'est obligatoire : la plateforme reste pleinement utilisable par imports et analyse locale. Chaque tentative consomme les budgets déclarés (appels et coût estimé) ; un budget épuisé refuse l'exécution, jamais le contournement.";
