/** U03.02 — Prioritize unified actions by estimated impact, effort,
 * confidence, dependencies and deadline. Estimates come from two honest
 * places only: what the source records already carry (campaign effort
 * hours and end dates) and the recorded manual overrides (actor, time
 * and reason travel with the values). Everything else stays an explicit
 * unknown — this module never guesses an estimate. Dependencies are the
 * campaign scheduling edges whose source action is not finished yet;
 * ranking surfaces them (blockedBy, ready) and orders what can start
 * first when scores tie. Actions with unknown estimates rank last,
 * never hidden. */
import { campaignActionId } from './model.js';

export const PRIORITY_MODEL_VERSION = 1;

/** Estimated impact (1-10), effort in hours, confidence (0-1) and deadline
 * (YYYY-MM-DD). null is an explicit unknown, never a zero in disguise. */
export interface ActionEstimates { impact: number | null; effortHours: number | null; confidence: number | null; deadline: string | null; }
export type EstimateField = 'impact' | 'effortHours' | 'confidence' | 'deadline';
export const ESTIMATE_FIELDS: EstimateField[] = ['impact', 'effortHours', 'confidence', 'deadline'];
export const UNKNOWN_ESTIMATES: ActionEstimates = { impact: null, effortHours: null, confidence: null, deadline: null };

/** A recorded manual override: the admin's actor, time and reason travel with the values. */
export type EstimateOverride = Partial<ActionEstimates> & { actor: string; at: string; reason: string };

export interface ActionPriority extends ActionEstimates {
  /** Estimate fields whose current value comes from the recorded manual override. */
  overridden: EstimateField[];
  /** Estimate fields no source provides: explicitly unknown, never guessed. */
  unknown: EstimateField[];
  /** Unified action IDs of the dependencies that are not finished yet. */
  blockedBy: string[];
  /** False while any dependency is unfinished. */
  ready: boolean;
  /** (impact × confidence) / (effort + 1); null while impact, effort or confidence is unknown. */
  score: number | null;
  /** 1-based rank inside the requested view; unknown estimates rank last. */
  rank: number;
}

export interface ActionFilter { channel?: string; owner?: string; status?: string; }
export type PrioritySort = 'priority' | 'deadline';

/** Campaign nodes are the only stored records that already carry effort and
 * deadline estimates. A zero effort is the schema default, not a real
 * estimate: it stays unknown instead of pretending the work is free. */
export function campaignEstimates(node: { effortHours?: unknown; endDate?: unknown }): ActionEstimates {
  const effortHours = typeof node?.effortHours === 'number' && Number.isFinite(node.effortHours) && node.effortHours > 0 ? node.effortHours : null;
  const deadline = typeof node?.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(node.endDate) ? node.endDate : null;
  return { impact: null, effortHours, confidence: null, deadline };
}

/** Open dependencies of the campaign actions, keyed by unified ID: the
 * scheduling edges (finish to start, start to start, approval gates) whose
 * source action is not done yet. Measurement feedback links are
 * observations, never scheduling dependencies. */
export function openDependencies(planId: string, plan: { nodes?: Array<{ id?: unknown; title?: unknown; status?: unknown }>; edges?: Array<{ source?: unknown; target?: unknown; type?: unknown }> }): Map<string, string[]> {
  const byNode = new Map<string, { id: string; done: boolean }>();
  for (const node of plan.nodes ?? []) {
    const id = campaignActionId(planId, node);
    const key = typeof node?.id === 'string' && node.id.trim() ? node.id.trim() : (typeof node?.title === 'string' ? node.title.trim() : '');
    if (id && key) byNode.set(key, { id, done: node?.status === 'done' });
  }
  const blocked = new Map<string, string[]>();
  for (const edge of plan.edges ?? []) {
    if (edge?.type === 'measurement_feedback') continue;
    const source = typeof edge?.source === 'string' ? byNode.get(edge.source) : undefined;
    const target = typeof edge?.target === 'string' ? byNode.get(edge.target) : undefined;
    if (!source || !target || source.done) continue;
    blocked.set(target.id, [...(blocked.get(target.id) ?? []), source.id]);
  }
  return blocked;
}

/** Merge derived estimates with the recorded override, field by field: an
 * override value wins; an explicit null clears the field to unknown. The
 * estimates route clears by removing the field from the stored record, so a
 * cleared route value falls back to the derived estimate; here null is null. */
export function mergeEstimates(derived: ActionEstimates, override: Partial<ActionEstimates> | null | undefined): { estimates: ActionEstimates; overridden: EstimateField[]; unknown: EstimateField[] } {
  const estimates: ActionEstimates = {
    impact: override?.impact !== undefined ? override.impact : derived.impact,
    effortHours: override?.effortHours !== undefined ? override.effortHours : derived.effortHours,
    confidence: override?.confidence !== undefined ? override.confidence : derived.confidence,
    deadline: override?.deadline !== undefined ? override.deadline : derived.deadline,
  };
  const overridden: EstimateField[] = [];
  if (override?.impact !== undefined && estimates.impact !== null) overridden.push('impact');
  if (override?.effortHours !== undefined && estimates.effortHours !== null) overridden.push('effortHours');
  if (override?.confidence !== undefined && estimates.confidence !== null) overridden.push('confidence');
  if (override?.deadline !== undefined && estimates.deadline !== null) overridden.push('deadline');
  return { estimates, overridden, unknown: ESTIMATE_FIELDS.filter(field => estimates[field] === null) };
}

/** Priority score: impact weighted by confidence, over effort. Any unknown
 * of the three keeps the score unknown — no partial guessing. */
export function priorityScore(estimates: ActionEstimates): number | null {
  const { impact, effortHours, confidence } = estimates;
  if (impact === null || effortHours === null || confidence === null) return null;
  return (impact * confidence) / (effortHours + 1);
}

export interface RankingEntry { score: number | null; deadline: string | null; ready: boolean; }

/** Rank one view: scored actions first (score descending), then ready before
 * still-blocked (dependencies), then the earliest deadline; actions with an
 * unknown score rank last, never hidden. The 'deadline' sort flips the first
 * key to the earliest deadline (unknown deadlines last). */
export function rankActions(entries: RankingEntry[], sort: PrioritySort = 'priority'): number[] {
  const ordered = entries
    .map((entry, index) => ({ entry, index }))
    .sort((left, right) => {
      const a = left.entry, b = right.entry;
      if (sort === 'deadline') {
        if ((a.deadline === null) !== (b.deadline === null)) return a.deadline === null ? 1 : -1;
        if (a.deadline !== null && b.deadline !== null && a.deadline !== b.deadline) return a.deadline < b.deadline ? -1 : 1;
      }
      if ((a.score === null) !== (b.score === null)) return a.score === null ? 1 : -1;
      if (a.score !== null && b.score !== null && a.score !== b.score) return b.score - a.score;
      if (a.ready !== b.ready) return a.ready ? -1 : 1;
      if ((a.deadline === null) !== (b.deadline === null)) return a.deadline === null ? 1 : -1;
      if (a.deadline !== null && b.deadline !== null && a.deadline !== b.deadline) return a.deadline < b.deadline ? -1 : 1;
      return left.index - right.index;
    });
  const ranks = new Array<number>(entries.length);
  ordered.forEach((item, position) => { ranks[item.index] = position + 1; });
  return ranks;
}

/** View filter: exact match on channel, role (owner) and state. A value no
 * action carries matches nothing; the filter never invents a row. */
export function actionMatches(action: { channel: string | null; owner: string | null; status: string }, filter: ActionFilter): boolean {
  if (filter.channel !== undefined && action.channel !== filter.channel) return false;
  if (filter.owner !== undefined && action.owner !== filter.owner) return false;
  if (filter.status !== undefined && action.status !== filter.status) return false;
  return true;
}
