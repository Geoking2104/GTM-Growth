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
 * construction. The default response is unchanged. */
import type { ConsoleRoute, HandlerContext } from './util.js';
import { str } from './util.js';
import { changeDecision, logDecision, readDecision, type ActionEstimateRecord } from './decision-store.js';
import { decisionPrincipal } from './decision-context.js';
import * as plans from '../scenarios/service.js';
import { ActionLedger } from '../actions/ledger.js';
import { ACTION_MODEL_VERSION, dedupeActions, fromApplyDiff, fromAuditFinding, fromCampaignAction, fromCoachProposal, fromPapOperation, type UnifiedAction } from '../actions/model.js';
import { PRIORITY_MODEL_VERSION, UNKNOWN_ESTIMATES, actionMatches, campaignEstimates, mergeEstimates, openDependencies, priorityScore, rankActions, type ActionEstimates, type ActionFilter, type ActionPriority, type EstimateOverride, type PrioritySort } from '../actions/priority.js';
import { VIEWS_MODEL_VERSION, backlogView, dependenciesView, ganttView, kanbanView, progressOf, type PrioritizedAction } from '../actions/views.js';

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
      return { modelVersion: ACTION_MODEL_VERSION, priorityModelVersion: PRIORITY_MODEL_VERSION, actions, ...(views ? { views } : {}) };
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
  ];
}
