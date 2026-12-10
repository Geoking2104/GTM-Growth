/** U03.01 + U03.02 — Unified action registry routes. One versioned action
 * model maps the stored records of Apply Mode (decision reviews of kind
 * 'diff'), Campaign Studio (scenario plan nodes, with their audit evidence
 * provenance) and the pre-approved operations ledger, plus the audit
 * findings and coach proposals the caller observed on this tenant's own
 * reads. The registry route stays read-only: it maps and links under one
 * ID scheme; it never proposes, approves, executes or stores anything.
 * U03.02 adds the honest prioritization on top of that mapping: estimates
 * derived from the source records (campaign effort hours and end dates)
 * merged with the tenant's recorded manual overrides, unknown estimates
 * kept explicit, open dependencies surfaced, and one rank per requested
 * view with channel/role/state filters. The estimates route records a
 * manual override (tenant-admin only, with actor, time and reason in the
 * decision audit log).
 * U03.03 extends the registry route with the read-only action views
 * (backlog, kanban, multichannel Gantt, dependencies): requested with
 * includeViews, they project the same ranked array the table shows, so
 * dates, keyholders, blockers and status are consistent across views by
 * construction. The default response is unchanged.
 * U03.04 adds the supervised execution lifecycle on top of the mapping: the
 * registry response carries the current cycle summary of every mapped
 * action, and the lifecycle route (tenant-admin only) walks the spec §4.3
 * state model one honest step at a time — reviewed change digest, drift
 * guard and single-use approval at start, one receipt per consumed
 * approval, readback that keeps completion distinct from verification, and
 * an explicit rollback where the target supports one.
 * U03.05 closes the loop with comparable before/after observations: the
 * registry response carries the current outcome of every mapped action, and
 * the outcome route (tenant-admin only) records one honest step at a time —
 * a before snapshot taken while the execution has not started, one after
 * observation once the receipt is completed, compared only when metric,
 * scope and unit are comparable (improved, regressed, unchanged or
 * inconclusive — never "success"), an explicit uncertainty kept when the
 * comparison cannot conclude, and a follow-up next action. */
import type { ConsoleRoute, HandlerContext } from './util.js';
import { str, num } from './util.js';
import { changeDecision, logDecision, readDecision, type ActionEstimateRecord } from './decision-store.js';
import { decisionPrincipal } from './decision-context.js';
import * as plans from '../scenarios/service.js';
import { ActionLedger } from '../actions/ledger.js';
import { ACTION_MODEL_VERSION, dedupeActions, fromApplyDiff, fromAuditFinding, fromCampaignAction, fromCoachProposal, fromPapOperation, type UnifiedAction } from '../actions/model.js';
import { PRIORITY_MODEL_VERSION, UNKNOWN_ESTIMATES, actionMatches, campaignEstimates, mergeEstimates, openDependencies, priorityScore, rankActions, type ActionEstimates, type ActionFilter, type ActionPriority, type EstimateOverride, type PrioritySort } from '../actions/priority.js';
import { VIEWS_MODEL_VERSION, backlogView, dependenciesView, ganttView, kanbanView, progressOf, type PrioritizedAction } from '../actions/views.js';
import { LIFECYCLE_MODEL_VERSION, approvalExpired, changeDigestOf, gestureAllowed, lifecycleSummary, newReceipt, TERMINAL_STATUSES, type ActionLifecycle, type LifecycleEvent, type LifecycleGesture, type LifecycleOutcome } from '../actions/lifecycle.js';
import { OUTCOME_MODEL_VERSION, compareOutcome, type ActionOutcome, type OutcomeObservation } from '../actions/outcome.js';

export interface UnifiedActionDeps { ledger?: ActionLedger; }
let defaultLedger: ActionLedger | null = null;
/** The server keeps one SQLite authority across processes; tests inject their own. */
const ledgerOf = (deps: UnifiedActionDeps): ActionLedger => {
  if (deps.ledger) return deps.ledger;
  defaultLedger ??= new ActionLedger(process.env.ACTIONS_DB_PATH || 'data/actions.sqlite3');
  return defaultLedger;
};

/** The latest recorded override per action ID: field by field, the last write wins. */
function latestOverrides(records: ActionEstimateRecord[]): Map<string, EstimateOverride> {
  const byId = new Map<string, EstimateOverride>();
  for (const record of records) {
    if (!record?.id) continue;
    byId.set(record.id, { impact: record.impact, effortHours: record.effortHours, confidence: record.confidence, deadline: record.deadline, actor: record.actor, at: record.at, reason: record.reason });
  }
  return byId;
}

/** View filter from the request body: exact channel, role (owner) and state values. */
function filterOf(body: Record<string, unknown>): ActionFilter {
  const raw = body.filter;
  const record = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const value = (key: string): string | undefined => {
    const entry = record[key];
    return typeof entry === 'string' && entry.trim() ? entry.trim() : undefined;
  };
  return { channel: value('channel'), owner: value('owner'), status: value('status') };
}

interface EstimateInput { impact?: number | null; effortHours?: number | null; confidence?: number | null; deadline?: string | null; }
const validImpact = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 10) throw new Error("L'impact estimé est un entier de 1 à 10.");
  return value;
};
const validEffort = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 10000) throw new Error("L'effort estimé est un nombre d'heures fini, entre 0 et 10 000.");
  return value;
};
const validConfidence = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) throw new Error('La confiance estimée est une probabilité entre 0 et 1.');
  return value;
};
const validDeadline = (value: unknown): string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("L'échéance est une date calendaire réelle au format AAAA-MM-JJ.");
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) throw new Error("L'échéance est une date calendaire réelle au format AAAA-MM-JJ.");
  return value;
};
/** Validate the requested estimate fields. A null value explicitly clears the
 * field (it falls back to its derived value or stays unknown); an invalid
 * value is refused, never clamped into a fake estimate. */
function estimateInput(body: Record<string, unknown>): EstimateInput {
  const input: EstimateInput = {};
  let provided = 0;
  if ('impact' in body) { input.impact = body.impact === null ? null : validImpact(body.impact); provided++; }
  if ('effortHours' in body) { input.effortHours = body.effortHours === null ? null : validEffort(body.effortHours); provided++; }
  if ('confidence' in body) { input.confidence = body.confidence === null ? null : validConfidence(body.confidence); provided++; }
  if ('deadline' in body) { input.deadline = body.deadline === null ? null : validDeadline(body.deadline); provided++; }
  if (!provided) throw new Error('Au moins une estimation est requise : impact, effort, confiance ou échéance.');
  return input;
}

/** The prioritized registry for the caller's tenant, computed once: the
 * versioned mapping of every stored record (decision reviews of kind
 * 'diff', campaign plan nodes with their audit evidence provenance, the
 * pre-approved operations ledger, plus the audit findings and coach
 * proposals observed on this read), deduplicated under one ID scheme,
 * filtered by channel, role and state, merged with the recorded manual
 * overrides and ranked for the requested sort. Both the registry table and
 * the U03.03 views render this same array, so no view can disagree with
 * the table it is derived from. */
function prioritizedRegistry(ctx: HandlerContext, deps: UnifiedActionDeps): PrioritizedAction[] {
  const who = decisionPrincipal(ctx);
  const state = readDecision(who.tenant.id);
  const overrides = latestOverrides(state.actionEstimates ?? []);
  const collected: Array<UnifiedAction | null> = [];
  const derived = new Map<string, ActionEstimates>();
  const blockedBy = new Map<string, string[]>();
  for (const review of state.reviews ?? []) collected.push(fromApplyDiff(review));
  for (const plan of plans.listPlans(who.tenant.id)) {
    for (const node of plan.nodes) {
      const action = fromCampaignAction(plan, node, plan.evidence);
      collected.push(action);
      if (action) derived.set(action.id, campaignEstimates(node));
    }
    for (const [id, blockers] of openDependencies(plan.id, plan)) blockedBy.set(id, blockers);
  }
  for (const operation of ledgerOf(deps).list(who.tenant.id, 100)) collected.push(fromPapOperation(operation));
  // Findings and coach proposals are mapped under the same ID scheme so
  // they join the registry with the same identity; nothing is stored here.
  const url = typeof ctx.body.url === 'string' ? ctx.body.url : null;
  const findings = Array.isArray(ctx.body.findings) ? ctx.body.findings.slice(0, 200) : [];
  for (const finding of findings) collected.push(fromAuditFinding(url, finding as Record<string, unknown>));
  const coach = Array.isArray(ctx.body.coach) ? ctx.body.coach.slice(0, 50) : [];
  for (const proposal of coach) collected.push(fromCoachProposal(proposal as Record<string, unknown>));
  // One prioritized view: filter by channel, role and state, then rank.
  const filter = filterOf(ctx.body);
  const sort: PrioritySort = ctx.body.sort === 'deadline' ? 'deadline' : 'priority';
  const view = dedupeActions(collected).filter(action => actionMatches(action, filter));
  const priorities = view.map(action => {
    const merged = mergeEstimates(derived.get(action.id) ?? UNKNOWN_ESTIMATES, overrides.get(action.id));
    const open = blockedBy.get(action.id) ?? [];
    return { estimates: merged.estimates, overridden: merged.overridden, unknown: merged.unknown, blockedBy: open, ready: open.length === 0, score: priorityScore(merged.estimates) };
  });
  const ranks = rankActions(priorities.map(({ score, estimates, ready }) => ({ score, deadline: estimates.deadline, ready })), sort);
  return view
    .map((action, index) => ({ ...action, priority: { ...priorities[index].estimates, overridden: priorities[index].overridden, unknown: priorities[index].unknown, blockedBy: priorities[index].blockedBy, ready: priorities[index].ready, score: priorities[index].score, rank: ranks[index] } satisfies ActionPriority }))
    .sort((left, right) => left.priority.rank - right.priority.rank);
}

export function unifiedActionRoutes(deps: UnifiedActionDeps = {}): ConsoleRoute[] {
  return [
    { path: '/actions/unified', needsUrl: false, handler: async (ctx: HandlerContext) => {
      const actions = prioritizedRegistry(ctx, deps);
      // U03.03 views: requested with includeViews, projected from the same
      // ranked array above — the table and every view share one truth.
      const views = ctx.body.includeViews === true
        ? { modelVersion: VIEWS_MODEL_VERSION, backlog: backlogView(actions), kanban: kanbanView(actions), gantt: ganttView(actions), dependencies: dependenciesView(actions), progress: progressOf(actions) }
        : null;
      // U03.04: the current supervised cycle of every mapped action — the
      // latest record per action, never an invented one.
      const state = readDecision(decisionPrincipal(ctx).tenant.id);
      const currentCycles = new Map<string, ActionLifecycle>();
      for (const record of state.actionLifecycle ?? []) currentCycles.set(record.id, record);
      const active: Record<string, ReturnType<typeof lifecycleSummary>> = {};
      for (const action of actions) {
        const record = currentCycles.get(action.id);
        if (record) active[action.id] = lifecycleSummary(record);
      }
      const lifecycle = { modelVersion: LIFECYCLE_MODEL_VERSION, active };
      // U03.05: the current before/after outcome of every mapped action —
      // the latest observation record per action, as observed, never recomputed.
      const currentOutcomes = new Map<string, ActionOutcome>();
      for (const record of state.actionOutcomes ?? []) currentOutcomes.set(record.id, record);
      const observed: Record<string, ActionOutcome> = {};
      for (const action of actions) {
        const record = currentOutcomes.get(action.id);
        if (record) observed[action.id] = record;
      }
      const outcomes = { modelVersion: OUTCOME_MODEL_VERSION, active: observed };
      return { modelVersion: ACTION_MODEL_VERSION, priorityModelVersion: PRIORITY_MODEL_VERSION, actions, lifecycle, outcomes, ...(views ? { views } : {}) };
    } },
    /* U03.02 — Record a manual estimate override. Tenant-admin only. The
     * values, the actor, the time and the reason are recorded in the
     * decision store and journaled in its audit log; a null field clears
     * the estimate back to its derived value (or unknown). */
    { path: '/actions/unified/estimates', needsUrl: false, adminOnly: true, handler: async (ctx: HandlerContext) => {
      const who = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id);
      if (!id || !/^act-[0-9a-f]{16}$/.test(id)) throw new Error("Identifiant d'action unifié requis (format act-…).");
      const reason = str(ctx.body.reason);
      if (!reason) throw new Error('Motif requis : toute estimation manuelle est enregistrée avec son auteur, son horodatage et son motif.');
      if (reason.length > 1000) throw new Error('Motif trop long (1 000 caractères au plus).');
      const input = estimateInput(ctx.body);
      const record = changeDecision<ActionEstimateRecord | null>(who.tenant.id, state => {
        const last = (state.actionEstimates ?? []).filter(entry => entry.id === id).at(-1);
        // Field by field: the new value wins, a null clears, an untouched field keeps the previous override.
        const merged = {
          impact: input.impact !== undefined ? input.impact : (last?.impact ?? null),
          effortHours: input.effortHours !== undefined ? input.effortHours : (last?.effortHours ?? null),
          confidence: input.confidence !== undefined ? input.confidence : (last?.confidence ?? null),
          deadline: input.deadline !== undefined ? input.deadline : (last?.deadline ?? null),
        };
        const entry: ActionEstimateRecord = { id, actor: who.actor, at: new Date().toISOString(), reason };
        if (merged.impact !== null) entry.impact = merged.impact;
        if (merged.effortHours !== null) entry.effortHours = merged.effortHours;
        if (merged.confidence !== null) entry.confidence = merged.confidence;
        if (merged.deadline !== null) entry.deadline = merged.deadline;
        const keep = merged.impact !== null || merged.effortHours !== null || merged.confidence !== null || merged.deadline !== null;
        state.actionEstimates = [...(state.actionEstimates ?? []).filter(recordEntry => recordEntry.id !== id), ...(keep ? [entry] : [])].slice(-1000);
        logDecision(state, who.actor, 'action.estimate', id);
        return keep ? entry : null;
      });
      return {
        modelVersion: ACTION_MODEL_VERSION, priorityModelVersion: PRIORITY_MODEL_VERSION, override: record,
        note: record
          ? 'Estimation enregistrée : auteur, horodatage et motif conservés ; la priorité est recalculée à la lecture suivante du registre.'
          : 'Dernière estimation annulée : le champ retombe sur la valeur dérivée ou reste explicitement inconnu.',
      };
    } },
    /* U03.04 — Walk the supervised execution lifecycle one honest step at a
     * time. Tenant-admin only; every step is journaled (record history and
     * decision audit log). The step set is explicit: review records the
     * change digest and the observed target precondition; approve grants a
     * single-use approval with an expiry; start consumes that approval once
     * and refuses any drift (payload or precondition) with nothing executed;
     * complete records the receipt outcome (a success only moves to
     * verification_pending — completion is never verification); verify
     * records the readback and keeps a non-matching observation uncertain;
     * reject and cancel require an explicit reason; rollback records the
     * status where the target supports one. */
    { path: '/actions/unified/lifecycle', needsUrl: false, adminOnly: true, handler: async (ctx: HandlerContext) => {
      const who = decisionPrincipal(ctx, true);
      const gesture = str(ctx.body.step);
      const gestures: LifecycleGesture[] = ['review', 'approve', 'start', 'complete', 'verify', 'reject', 'cancel', 'rollback'];
      if (!gesture || !gestures.includes(gesture as LifecycleGesture)) throw new Error('Étape de cycle inconnue : review, approve, start, complete, verify, reject, cancel ou rollback.');
      const id = str(ctx.body.id);
      if (!id || !/^act-[0-9a-f]{16}$/.test(id)) throw new Error("Identifiant d'action unifié requis (format act-…).");
      // The lifecycle supervises actions the unified model actually maps; an
      // unknown ID is never invented into a cycle.
      const known = new Set(prioritizedRegistry(ctx, deps).map(action => action.id));
      if (!known.has(id)) throw new Error("Action inconnue du registre unifié : le cycle supervise uniquement les actions mappées.");
      const now = new Date();
      const record = changeDecision<ActionLifecycle>(who.tenant.id, state => {
        const all = state.actionLifecycle ?? [];
        const index = all.map(entry => entry.id).lastIndexOf(id);
        const current = index >= 0 ? all[index] : null;
        const event = (name: LifecycleGesture, detail?: string): LifecycleEvent =>
          ({ at: now.toISOString(), actor: who.actor, event: name, ...(detail ? { detail: detail.replace(/\s+/g, ' ').slice(0, 300) } : {}) });
        const save = (updated: ActionLifecycle): ActionLifecycle => {
          const next = index >= 0 ? [...all.slice(0, index), updated, ...all.slice(index + 1)] : [...all, updated];
          state.actionLifecycle = next.slice(-500);
          logDecision(state, who.actor, 'action.lifecycle', id);
          return updated;
        };
        if (!gestureAllowed(gesture as LifecycleGesture, current?.status ?? null)) {
          throw new Error(`Transition refusée : l'étape « ${gesture} » ne part pas de l'état ${current ? `« ${current.status} »` : 'absent (aucun cycle relu)'} du cycle courant.`);
        }
        if (gesture === 'review') {
          const change = str(ctx.body.change);
          if (!change) throw new Error('Changement relu requis : le cycle s\'ouvre sur le texte exact du changement à exécuter.');
          if (change.length > 8000) throw new Error('Changement trop long (8 000 caractères au plus).');
          const target = str(ctx.body.target);
          if (!target) throw new Error('Cible requise : la ressource visée par le changement est enregistrée avec le cycle.');
          if (target.length > 200) throw new Error('Cible trop longue (200 caractères au plus).');
          const precondition = str(ctx.body.precondition) ?? null;
          if (precondition && precondition.length > 200) throw new Error('Précondition trop longue (200 caractères au plus).');
          const digest = changeDigestOf(change);
          const opened: ActionLifecycle = {
            modelVersion: LIFECYCLE_MODEL_VERSION, id, cycle: (current?.cycle ?? 0) + 1, status: 'reviewed', reason: null,
            changeDigest: digest, target, precondition,
            reviewer: who.actor, reviewedAt: now.toISOString(),
            approver: null, approvedAt: null, expiresAt: null, consumedAt: null,
            executor: null, startedAt: null, completedAt: null, receiptId: null, outcome: null, readback: null, rollback: null,
            history: [event('review', `digest ${digest.slice(0, 12)} · cible ${target}`)],
          };
          return save(opened);
        }
        // Every other step mutates the current cycle; gestureAllowed guarantees
        // a non-null current here, the guard keeps the types honest.
        if (!current) throw new Error('Aucun cycle relu pour cette action : ouvrez un cycle avec l\'étape review.');
        const active = current;
        if (gesture === 'approve') {
          const ttlHours = num(ctx.body.ttlHours, 24, 1, 168);
          const expiresAt = new Date(now.getTime() + ttlHours * 3_600_000).toISOString();
          return save({ ...active, status: 'approved', approver: who.actor, approvedAt: now.toISOString(), expiresAt,
            history: [...active.history, event('approve', `expire ${expiresAt}`)] });
        }
        if (gesture === 'start') {
          if (approvalExpired(active, now)) throw new Error("Approbation expirée : elle ne se prolonge jamais, rouvrez un cycle relu puis réapprouvez le changement.");
          if (active.consumedAt !== null) throw new Error("Approbation déjà consommée : une approbation est à usage unique, rouvrez un cycle relu puis réapprouvez le changement.");
          const change = str(ctx.body.change);
          if (!change) throw new Error('Changement observé requis : le démarrage relit le texte exact du changement (garde de dérive).');
          const digest = changeDigestOf(change);
          if (digest !== active.changeDigest) throw new Error(`Dérive détectée : le changement observé (digest ${digest.slice(0, 12)}) ne correspond pas au digest relu (${active.changeDigest.slice(0, 12)}). Rien n'est exécuté.`);
          const observed = str(ctx.body.precondition) ?? null;
          if (active.precondition && observed && observed !== active.precondition) throw new Error(`Dérive détectée : la précondition observée ne correspond pas à celle relue (${active.precondition}). Rien n'est exécuté.`);
          const receiptId = newReceipt();
          return save({ ...active, status: 'executing', consumedAt: now.toISOString(), executor: who.actor, startedAt: now.toISOString(), receiptId,
            history: [...active.history, event('start', `reçu ${receiptId}`)] });
        }
        if (gesture === 'complete') {
          const outcome = str(ctx.body.outcome);
          if (outcome !== 'succeeded' && outcome !== 'failed' && outcome !== 'uncertain') throw new Error('Résultat requis : succeeded, failed ou uncertain — le reçu porte le résultat observé, jamais un succès supposé.');
          const reason = str(ctx.body.reason) ?? null;
          if (outcome !== 'succeeded' && !reason) throw new Error('Motif requis : un échec ou une incertitude est enregistré avec son motif explicite.');
          const status = outcome === 'succeeded' ? 'verification_pending' : outcome;
          return save({ ...active, status, outcome, reason: outcome === 'succeeded' ? active.reason : reason, completedAt: now.toISOString(),
            history: [...active.history, event('complete', `${outcome}${reason ? ` · ${reason}` : ''}`)] });
        }
        if (gesture === 'verify') {
          if (typeof ctx.body.matches !== 'boolean') throw new Error('Readback explicite requis : la vérification constate une correspondance (true) ou une différence (false).');
          const note = str(ctx.body.note) ?? null;
          if (note && note.length > 1000) throw new Error('Observation trop longue (1 000 caractères au plus).');
          const readback = { at: now.toISOString(), by: who.actor, matches: ctx.body.matches, note };
          if (ctx.body.matches) {
            return save({ ...active, status: 'verified', readback,
              history: [...active.history, event('verify', 'readback conforme')] });
          }
          const reason = note ?? str(ctx.body.reason);
          if (!reason) throw new Error('Motif requis : un readback non conforme est enregistré avec son motif explicite — l\'incertitude est conservée, jamais effacée.');
          return save({ ...active, status: 'uncertain', reason, readback,
            history: [...active.history, event('verify', `readback non conforme · ${reason}`)] });
        }
        if (gesture === 'reject' || gesture === 'cancel') {
          const reason = str(ctx.body.reason);
          if (!reason) throw new Error('Motif requis : un rejet ou une annulation est enregistré avec son motif explicite.');
          if (reason.length > 1000) throw new Error('Motif trop long (1 000 caractères au plus).');
          return save({ ...active, status: gesture === 'reject' ? 'rejected' : 'cancelled', reason, completedAt: gesture === 'cancel' ? now.toISOString() : active.completedAt,
            history: [...active.history, event(gesture, reason)] });
        }
        // rollback: declared where the target supports one.
        const reason = str(ctx.body.reason);
        if (!reason) throw new Error('Motif requis : un rollback est enregistré avec son motif explicite.');
        if (reason.length > 1000) throw new Error('Motif trop long (1 000 caractères au plus).');
        const performed = ctx.body.performed;
        if (typeof performed !== 'boolean') throw new Error('Déclaration explicite requise : performed true (rollback effectué) ou false (non supporté par la cible).');
        const rollback = { status: (performed ? 'done' : 'not_supported') as 'done' | 'not_supported', at: now.toISOString(), by: who.actor, note: reason };
        return save(performed
          ? { ...active, status: 'rolled_back', reason, rollback, history: [...active.history, event('rollback', `effectué · ${reason}`)] }
          : { ...active, rollback, history: [...active.history, event('rollback', `non supporté · ${reason}`)] });
      });
      return {
        modelVersion: ACTION_MODEL_VERSION, lifecycleModelVersion: LIFECYCLE_MODEL_VERSION, record,
        note: `Cycle ${record.cycle} de ${id} : état « ${record.status} » enregistré avec son auteur et son horodatage.`,
      };
    } },
    /* U03.05 — Close the supervised loop with comparable before/after
     * observations. Tenant-admin only; every step is journaled in the
     * decision audit log, one explicit step per request. before attaches a
     * metric snapshot to the current cycle while the execution has not
     * started (an observed value, its scope, its unit and the direction in
     * which the metric improves); after records one observation once the
     * receipt is completed and computes the honest result — improved,
     * regressed, unchanged when metric, scope and unit are comparable,
     * inconclusive otherwise, with the uncertainty kept explicit; followup
     * records the next action the observation calls for. Never "success":
     * the receipt already says whether the execution completed. */
    { path: '/actions/unified/outcome', needsUrl: false, adminOnly: true, handler: async (ctx: HandlerContext) => {
      const who = decisionPrincipal(ctx, true);
      const step = str(ctx.body.step);
      const steps = ['before', 'after', 'followup'];
      if (!step || !steps.includes(step)) throw new Error("Étape d'observation inconnue : before, after ou followup.");
      const id = str(ctx.body.id);
      if (!id || !/^act-[0-9a-f]{16}$/.test(id)) throw new Error("Identifiant d'action unifié requis (format act-…).");
      // The loop closes mapped actions only; an unknown ID is never observed.
      const known = new Set(prioritizedRegistry(ctx, deps).map(action => action.id));
      if (!known.has(id)) throw new Error("Action inconnue du registre unifié : les observations ferment la boucle des actions mappées uniquement.");
      // An actual observation only: a finite measured value, never clamped
      // into a fake one by a coercion helper.
      const observedValue = (value: unknown): number => {
        if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Valeur observée requise : un nombre fini, mesuré — jamais une valeur inventée.');
        return value;
      };
      const metricOf = (value: unknown): string => {
        const metric = str(value);
        if (!metric) throw new Error('Métrique requise : la comparaison porte sur une métrique nommée, observée avant et après.');
        if (metric.length > 200) throw new Error('Métrique trop longue (200 caractères au plus).');
        return metric;
      };
      const bounded = (value: unknown, label: string, max: number): string | null => {
        const text = str(value) ?? null;
        if (text && text.length > max) throw new Error(`${label} (${max} caractères au plus).`);
        return text;
      };
      const now = new Date();
      const record = changeDecision<ActionOutcome>(who.tenant.id, state => {
        const all = state.actionOutcomes ?? [];
        const save = (updated: ActionOutcome, index: number): ActionOutcome => {
          const next = index >= 0 ? [...all.slice(0, index), updated, ...all.slice(index + 1)] : [...all, updated];
          state.actionOutcomes = next.slice(-500);
          logDecision(state, who.actor, 'action.outcome', id);
          return updated;
        };
        // The current supervised cycle drives the guards: the before precedes
        // its execution, the after follows its completed receipt.
        const cycles = state.actionLifecycle ?? [];
        const cycleIndex = cycles.map(entry => entry.id).lastIndexOf(id);
        const cycle = cycleIndex >= 0 ? cycles[cycleIndex] : null;
        // One outcome record per (action, cycle): the loop of the current cycle.
        let index = -1;
        for (let position = all.length - 1; position >= 0; position--) {
          if (all[position].id === id && all[position].cycle === (cycle?.cycle ?? -1)) { index = position; break; }
        }
        const current = index >= 0 ? all[index] : null;
        if (step === 'before') {
          if (!cycle) throw new Error('Aucun cycle supervisé pour cette action : ouvrez un cycle relu (review) avant d\'observer l\'avant.');
          if (cycle.startedAt !== null || cycle.completedAt !== null || TERMINAL_STATUSES.has(cycle.status)) {
            throw new Error(`Trop tard pour l'avant : le cycle ${cycle.cycle} est ${cycle.status}${cycle.startedAt ? ' et l\'exécution a démarré' : ''}. Un relevé avant doit précéder le changement observé.`);
          }
          if (current?.after !== null && current) throw new Error(`Ce cycle porte déjà son observation après : la boucle ${current.cycle} est refermée, rouvrez un cycle relu pour en fermer une autre.`);
          const direction = str(ctx.body.direction);
          if (direction !== 'higher' && direction !== 'lower') throw new Error("Direction requise : higher (une valeur plus haute est meilleure) ou lower (une valeur plus basse est meilleure) — le sens d'amélioration est enregistré avec l'avant, jamais deviné après.");
          const before: OutcomeObservation = {
            at: now.toISOString(), by: who.actor,
            metric: metricOf(ctx.body.metric),
            scope: bounded(ctx.body.scope, 'Périmètre trop long', 200),
            value: observedValue(ctx.body.value),
            unit: bounded(ctx.body.unit, 'Unité trop longue', 50),
            note: bounded(ctx.body.note, 'Note trop longue', 1000),
          };
          const opened: ActionOutcome = {
            modelVersion: OUTCOME_MODEL_VERSION, id, cycle: cycle.cycle, status: 'before', direction,
            before, after: null, result: null, uncertainty: null,
            nextAction: current?.nextAction ?? null, receiptId: cycle.receiptId ?? null,
          };
          return save(opened, index);
        }
        if (step === 'after') {
          if (!cycle) throw new Error('Aucun cycle supervisé pour cette action : l\'après s\'observe sur le cycle relu qui porte l\'avant.');
          if (cycle.startedAt === null || cycle.completedAt === null) {
            throw new Error(`L'après s'observe une fois l'exécution conclue : le cycle ${cycle.cycle} est ${cycle.status}${cycle.completedAt ? '' : ' et le reçu n\'est pas terminé'}.`);
          }
          if (!current) throw new Error(`Aucun relevé avant pour le cycle ${cycle.cycle} : l'après se compare à un avant explicite, jamais à une valeur supposée.`);
          if (current.after !== null) throw new Error(`Ce cycle porte déjà son observation après : la boucle ${current.cycle} est refermée, rouvrez un cycle relu pour en fermer une autre.`);
          const after: OutcomeObservation = {
            at: now.toISOString(), by: who.actor,
            metric: metricOf(ctx.body.metric),
            scope: bounded(ctx.body.scope, 'Périmètre trop long', 200),
            value: observedValue(ctx.body.value),
            unit: bounded(ctx.body.unit, 'Unité trop longue', 50),
            note: bounded(ctx.body.note, 'Note trop longue', 1000),
          };
          const result = compareOutcome(current.direction, current.before, after);
          const uncertainty = str(ctx.body.uncertainty) ?? null;
          if (uncertainty && uncertainty.length > 1000) throw new Error('Incertitude trop longue (1 000 caractères au plus).');
          if (result === 'inconclusive' && !uncertainty) {
            throw new Error('Comparaison non concluante (métrique, périmètre ou unité différent) : le motif de l\'incertitude est requis — il est conservé, jamais effacé.');
          }
          const nextAction = str(ctx.body.nextAction) ?? null;
          if (nextAction && nextAction.length > 1000) throw new Error('Prochaine action trop longue (1 000 caractères au plus).');
          return save({ ...current, status: 'closed', after, result, uncertainty, ...(nextAction ? { nextAction } : {}) , receiptId: current.receiptId ?? cycle.receiptId }, index);
        }
        // followup: the next action the observation calls for.
        let latest = -1;
        for (let position = all.length - 1; position >= 0; position--) {
          if (all[position].id === id) { latest = position; break; }
        }
        if (latest < 0) throw new Error('Aucune observation pour cette action : le suivi s\'attache à un relevé avant/après existant.');
        const nextAction = str(ctx.body.nextAction);
        if (!nextAction) throw new Error('Prochaine action requise : le suivi enregistre l\'action suivante explicitement, jamais une suggestion inventée.');
        if (nextAction.length > 1000) throw new Error('Prochaine action trop longue (1 000 caractères au plus).');
        return save({ ...all[latest], nextAction }, latest);
      });
      return {
        modelVersion: ACTION_MODEL_VERSION, outcomeModelVersion: OUTCOME_MODEL_VERSION, record,
        note: step === 'before'
          ? `Relevé avant enregistré pour le cycle ${record.cycle} de ${id} : métrique « ${record.before.metric} », valeur ${record.before.value} observée — l'après la comparera à métrique, périmètre et unité comparables.`
          : step === 'after'
            ? `Boucle refermée pour le cycle ${record.cycle} de ${id} : résultat « ${record.result} » (métrique « ${record.before.metric} », ${record.before.value} → ${record.after?.value})${record.result === 'inconclusive' ? ` ; incertitude conservée : ${record.uncertainty}` : ''}. La complétion du reçu reste distincte du résultat observé.`
            : `Suivi enregistré pour le cycle ${record.cycle} de ${id} : prochaine action conservée avec son auteur et son horodatage.`,
      };
    } },
  ];
}
