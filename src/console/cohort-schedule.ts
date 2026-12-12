/** Engine connector routes and cohort collection runner (G03.02).
 *
 * Scheduled collection of prompt cohorts (G03.01) through explicitly
 * qualified native engine connectors. A run is deny-by-default: qualified
 * engine, configured credential, declared brands and both daily budgets must
 * cover the attempt; every attempt (success or failure) is written to the
 * budget ledger before the next decision, and failed prompts are retried at
 * most within the bounded retry policy, backoff included. Each run record
 * keeps the stable cohort metadata snapshot. Connectors call the engine's
 * official API only; no consumer-UI scraping exists in this path, and no
 * connector is mandatory — imports and local analysis stay complete. */
import type { ConsoleRoute, HandlerContext } from "./util.js";
import { str, num } from "./util.js";
import { collectProvider, providerConfig } from "./ai-visibility-providers.js";
import { resolveAIAccount, type AICredential } from "./ai-connections.js";
import { normalizeImport } from "./ai-visibility.js";
import { insertDataset } from "./ai-visibility-store.js";
import { recordAnswerHistory } from "./answer-history.js";
import { getPromptCohort } from "./prompt-portfolio-store.js";
import {
  COLLECTION_NOTE,
  COHORT_ENGINES,
  ENGINE_CONNECTORS,
  ENGINE_CONNECTORS_VERSION,
  authorizeCohortRun,
  isCohortEngine,
  ledgerDay,
  nextDueAtMs,
  nextRetry,
  planCohortRun,
  qualifyEngine,
  type CohortEngine,
  type EngineBudgets,
  type EngineQualification,
  type RetryPolicy,
  type StableCohortMetadata,
} from "./cohort-collection.js";
import {
  deleteSchedule,
  getQualification,
  getSchedule,
  insertRun,
  ledgerFor,
  listRuns,
  listSchedules,
  recordLedger,
  revokeQualification,
  saveSchedule,
  setScheduleEnabled,
  touchScheduleRun,
  upsertQualification,
  type CohortRunRecord,
  type CohortSchedule,
  type RunState,
} from "./cohort-schedule-store.js";

export interface CohortScheduleDeps {
  /** Injectable transport (tests never reach the network). */
  transport?: typeof fetch;
  /** Injectable collector, same contract as collectProvider. */
  collect?: typeof collectProvider;
  /** Injectable backoff sleep. */
  sleep?: (ms: number) => Promise<void>;
  /** Injectable clock. */
  now?: () => Date;
}

export interface CohortRunInput {
  cohortId: string;
  engine: CohortEngine;
  brands?: unknown;
  accountId?: unknown;
}

const stableMetadata = (cohort: { id: string; name: string; offer: string; locale: string; intent: string; objective: string }): StableCohortMetadata => ({
  cohortId: cohort.id,
  cohortName: cohort.name,
  offer: cohort.offer,
  locale: cohort.locale,
  intent: cohort.intent,
  objective: cohort.objective,
});

/** One bounded, budgeted cohort collection. Fail-closed at every step: an
 * unqualified engine, a missing credential, missing brands or an exhausted
 * budget produces a blocked run record, never a silent attempt. */
export async function runCohortCollection(
  tenantId: string,
  input: CohortRunInput,
  schedule: CohortSchedule | null,
  deps: CohortScheduleDeps = {},
): Promise<CohortRunRecord> {
  const transport = deps.transport ?? fetch;
  const collect = deps.collect ?? collectProvider;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); }));
  const nowFn = deps.now ?? (() => new Date());
  const startedAtMs = nowFn().getTime();
  const day = ledgerDay(startedAtMs);

  const cohort = getPromptCohort(tenantId, input.cohortId);
  const metadata = stableMetadata(cohort);
  const runId = crypto.randomUUID();
  const finish = (partial: Partial<CohortRunRecord> & { state: RunState }): CohortRunRecord => ({
    id: runId,
    engine: input.engine,
    cohort: metadata,
    prompts: [],
    plannedCalls: 0,
    attempts: 0,
    succeeded: 0,
    failed: [],
    blockReason: null,
    datasetId: null,
    ledgerDay: day,
    startedAt: new Date(startedAtMs).toISOString(),
    finishedAt: nowFn().toISOString(),
    ...partial,
  });

  const qualification = getQualification(tenantId, input.engine);
  if (!cohort.prompts.length) return persist(tenantId, schedule, finish({ state: "blocked", blockReason: "cohort-empty" }), null);
  if (!qualification) return persist(tenantId, schedule, finish({ state: "blocked", blockReason: "engine-not-qualified" }), null);
  const plan = planCohortRun(cohort, qualification, { cursor: schedule?.cursor ?? 0 });

  let account: AICredential;
  let model: string;
  try {
    const config = providerConfig(input.engine, tenantId);
    model = config.model;
    const accountId = input.accountId !== undefined ? input.accountId : schedule?.accountId ?? undefined;
    account = resolveAIAccount(tenantId, input.engine, accountId);
  } catch {
    return persist(tenantId, schedule, finish({ state: "blocked", blockReason: "engine-not-authorized", prompts: plan.prompts, plannedCalls: plan.plannedCalls }), null);
  }
  if (!account.key) {
    return persist(tenantId, schedule, finish({ state: "blocked", blockReason: "engine-not-authorized", prompts: plan.prompts, plannedCalls: plan.plannedCalls }), null);
  }

  const rawBrands = input.brands !== undefined ? input.brands : schedule?.brands;
  const brandNames = (Array.isArray(rawBrands) ? rawBrands : []).filter((brand): brand is string => typeof brand === "string" && brand.trim().length >= 3);
  if (!brandNames.length) {
    return persist(tenantId, schedule, finish({ state: "blocked", blockReason: "brands-required", prompts: plan.prompts, plannedCalls: plan.plannedCalls }), null);
  }
  const brands = brandNames.map((name) => ({ name: name.trim(), aliases: [] as string[] }));

  const first = authorizeCohortRun({ qualification, credentialConfigured: Boolean(account.key), dailyCalls: ledgerFor(tenantId, input.engine, day).calls, dailyUsdMicros: ledgerFor(tenantId, input.engine, day).usdMicros, plannedCalls: plan.plannedCalls });
  if (!first.allowed) {
    return persist(tenantId, schedule, finish({ state: "blocked", blockReason: first.reason, prompts: plan.prompts, plannedCalls: plan.plannedCalls }), null);
  }

  const remaining = [...plan.prompts];
  const succeeded: Array<{ promptId: string; observation: Record<string, unknown> }> = [];
  const failures = new Map<string, { promptId: string; text: string; reason: string }>();
  let attempts = 0;
  let stoppedReason: string | null = null;
  while (remaining.length && attempts < qualification.retries.maxAttempts) {
    const ledger = ledgerFor(tenantId, input.engine, day);
    const authorization = authorizeCohortRun({ qualification, credentialConfigured: true, dailyCalls: ledger.calls, dailyUsdMicros: ledger.usdMicros, plannedCalls: remaining.length });
    if (!authorization.allowed) { stoppedReason = authorization.reason; break; }
    attempts += 1;
    const result = await collect(input.engine, { confirmed: true, prompts: remaining.map((prompt) => prompt.text), brands }, account.key, model, transport, account);
    recordLedger(tenantId, input.engine, day, remaining.length, remaining.length * qualification.budgets.estimateUsdMicros);
    const stillFailing: typeof remaining = [];
    for (const item of remaining) {
      const success = result.successes.find((observation) => (observation as { prompt: string }).prompt === item.text);
      if (success) {
        failures.delete(item.promptId);
        succeeded.push({ promptId: item.promptId, observation: success as Record<string, unknown> });
        continue;
      }
      const failure = result.failures.find((entry) => entry.prompt === item.text);
      failures.set(item.promptId, { promptId: item.promptId, text: item.text, reason: failure?.reason ?? "no-result" });
      stillFailing.push(item);
    }
    remaining.length = 0;
    if (!stillFailing.length) break;
    const retry = nextRetry({ failedCount: stillFailing.length, attempts, policy: qualification.retries });
    if (!retry.retry) break;
    remaining.push(...stillFailing);
    await sleep(retry.backoffMs);
  }

  const failed = [...failures.values()];
  let state: RunState = succeeded.length === plan.plannedCalls ? "completed" : succeeded.length ? "partial" : "failed";
  let datasetId: string | null = null;
  if (succeeded.length) {
    try {
      const dataset = normalizeImport({ brands, responses: succeeded.map((entry) => entry.observation) }, "collected");
      insertDataset(tenantId, dataset, `cohort-run:${runId}`);
      recordAnswerHistory(tenantId, dataset.id, { cohort: metadata }); // G03.03: versioned metrics per origin and brand
      datasetId = dataset.id;
    } catch {
      state = "publication-error";
    }
  }

  return persist(tenantId, schedule, finish({
    prompts: plan.prompts,
    plannedCalls: plan.plannedCalls,
    attempts,
    succeeded: succeeded.length,
    failed,
    state,
    blockReason: stoppedReason,
    datasetId,
  }), attempts > 0 ? plan.nextCursor : null);
}

function persist(tenantId: string, schedule: CohortSchedule | null, record: CohortRunRecord, rotateTo: number | null): CohortRunRecord {
  insertRun(tenantId, record);
  if (schedule) {
    touchScheduleRun(tenantId, schedule.cohortId, schedule.engine, {
      lastRunAt: record.finishedAt,
      cursor: rotateTo ?? schedule.cursor,
    });
  }
  return record;
}

/** One scheduler pass for a tenant: run every enabled, due schedule once.
 * Never throws; a schedule on a deleted cohort or a blocked engine becomes
 * a detail entry, and its lastRunAt still advances (no tick spam). */
export async function runDueCohortCollections(tenantId: string, deps: CohortScheduleDeps = {}): Promise<Array<{ cohortId: string; engine: CohortEngine; state: string; succeeded: number; plannedCalls: number }>> {
  const out: Array<{ cohortId: string; engine: CohortEngine; state: string; succeeded: number; plannedCalls: number }> = [];
  const nowMs = (deps.now ?? (() => new Date()))().getTime();
  for (const schedule of listSchedules(tenantId)) {
    const due = nextDueAtMs(schedule, nowMs);
    if (due === null || due > nowMs) continue;
    try {
      const record = await runCohortCollection(tenantId, { cohortId: schedule.cohortId, engine: schedule.engine, brands: schedule.brands, accountId: schedule.accountId ?? undefined }, schedule, deps);
      out.push({ cohortId: schedule.cohortId, engine: schedule.engine, state: record.state, succeeded: record.succeeded, plannedCalls: record.plannedCalls });
    } catch (error) {
      out.push({ cohortId: schedule.cohortId, engine: schedule.engine, state: `error:${(error as Error).message.slice(0, 80)}`, succeeded: 0, plannedCalls: 0 });
    }
  }
  return out;
}

/* ---------------- routes ---------------- */

const tenantOf = (ctx: HandlerContext) => {
  const tenant = ctx.tenancy?.tenant;
  if (!tenant) throw new Error("Sélectionnez un tenant.");
  return tenant;
};

const engineOf = (raw: unknown): CohortEngine => {
  const value = str(raw as string);
  if (!value || !isCohortEngine(value)) throw new Error(`Moteur non supporté : ${String(value)}. Moteurs : ${COHORT_ENGINES.join(", ")}.`);
  return value;
};

export function cohortScheduleRoutes(deps: CohortScheduleDeps = {}): ConsoleRoute[] {
  return [
    { path: "/engine-connectors/registry", needsUrl: false, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      return {
        version: ENGINE_CONNECTORS_VERSION,
        engines: COHORT_ENGINES.map((engine) => {
          const qualification = getQualification(tenantId, engine);
          return {
            engine,
            name: ENGINE_CONNECTORS[engine].name,
            endpoint: ENGINE_CONNECTORS[engine].endpoint,
            terms: qualification?.terms ?? { basis: "official-api" as const, endpoint: ENGINE_CONNECTORS[engine].endpoint, consumerUiScraping: false as const },
            qualified: Boolean(qualification),
            budgets: qualification?.budgets ?? null,
            retries: qualification?.retries ?? null,
            qualifiedAt: qualification?.qualifiedAt ?? null,
          };
        }),
        note: COLLECTION_NOTE,
      };
    } },

    { path: "/engine-connectors/qualify", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      const engine = engineOf(ctx.body.engine);
      const qualification = qualifyEngine(engine, ctx.body.budgets as EngineBudgets, ctx.body.retries as RetryPolicy, new Date().toISOString());
      upsertQualification(tenantId, qualification);
      return { qualification, note: COLLECTION_NOTE };
    } },

    { path: "/engine-connectors/revoke", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      const engine = engineOf(ctx.body.engine);
      return { revoked: revokeQualification(tenantId, engine) };
    } },

    { path: "/engine-connectors/schedules", needsUrl: false, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      const nowMs = (deps.now ?? (() => new Date()))().getTime();
      return {
        schedules: listSchedules(tenantId).map((schedule) => ({ ...schedule, dueAtMs: nextDueAtMs(schedule, nowMs) })),
        note: COLLECTION_NOTE,
      };
    } },

    { path: "/engine-connectors/schedule", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      const engine = engineOf(ctx.body.engine);
      const cohortId = str(ctx.body.cohortId as string);
      if (!cohortId) throw new Error("id de cohorte requis.");
      getPromptCohort(tenantId, cohortId); // the cohort must exist in this workspace
      if (!getQualification(tenantId, engine)) throw new Error("Qualifiez d'abord le connecteur de ce moteur (budgets et retries déclarés).");
      const schedule = saveSchedule(tenantId, {
        cohortId,
        engine,
        intervalHours: num(ctx.body.intervalHours, 24, 1, 168),
        brands: ctx.body.brands,
        accountId: typeof ctx.body.accountId === "string" ? ctx.body.accountId : null,
      });
      return { schedule, note: COLLECTION_NOTE };
    } },

    { path: "/engine-connectors/schedule/pause", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      const engine = engineOf(ctx.body.engine);
      const cohortId = str(ctx.body.cohortId as string);
      if (!cohortId) throw new Error("id de cohorte requis.");
      const enabled = ctx.body.enabled === true;
      return { schedule: setScheduleEnabled(tenantId, cohortId, engine, enabled) };
    } },

    { path: "/engine-connectors/schedule/delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      const engine = engineOf(ctx.body.engine);
      const cohortId = str(ctx.body.cohortId as string);
      if (!cohortId) throw new Error("id de cohorte requis.");
      if (!deleteSchedule(tenantId, cohortId, engine)) throw new Error("Planification introuvable.");
      return { deleted: true };
    } },

    { path: "/engine-connectors/run", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      const engine = engineOf(ctx.body.engine);
      const cohortId = str(ctx.body.cohortId as string);
      if (!cohortId) throw new Error("id de cohorte requis.");
      const schedule = getSchedule(tenantId, cohortId, engine);
      const run = await runCohortCollection(tenantId, { cohortId, engine, brands: ctx.body.brands, accountId: ctx.body.accountId }, schedule, deps);
      return { run, note: COLLECTION_NOTE };
    } },

    { path: "/engine-connectors/runs", needsUrl: false, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      return { runs: listRuns(tenantId, num(ctx.body.limit, 50, 1, 50)) };
    } },
  ];
}

export type { EngineQualification };
