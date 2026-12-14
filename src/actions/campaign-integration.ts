/** G04.03 — Campaign Studio integrated with U03 (epic #166): one durable
 * action state per unified action, conflicting duplicates flagged (never
 * silently merged) and an owner-scoped approval flow. The same logical work
 * duplicated in two plans carries two unified IDs; this module surfaces the
 * duplicate explicitly instead of inventing a merge. It links, flags and
 * validates: it never proposes, merges or stores anything. */
import { createHash } from 'node:crypto';
import {
  dedupeActions,
  fromCampaignAction,
  type CampaignEvidenceLike,
  type CampaignNodeLike,
  type CampaignPlanLike,
  type UnifiedAction,
} from './model.js';

export const CAMPAIGN_INTEGRATION_VERSION = 1;
export const CAMPAIGN_APPROVALS_KEPT = 200;
export const CAMPAIGN_NOTE_MAX = 500;
export const CAMPAIGN_INTEGRATION_NOTE = "Une seule action durable par identifiant unifié (campaign-integration-v1) : un même travail dupliqué dans plusieurs plans est signalé comme conflictuel, jamais fusionné silencieusement ; l'approbation exige un propriétaire déclaré et l'absence de doublon conflictuel.";

/** One campaign plan as the integration sees it: identity and its nodes. */
export interface CampaignPlanSnapshot extends CampaignPlanLike {
  nodes?: CampaignNodeLike[];
  evidence?: CampaignEvidenceLike[];
}

/** Every Campaign Studio node, mapped onto the unified action model and
 * deduped by unified ID: one logical action keeps every provenance source. */
export function campaignActionsOf(plans: CampaignPlanSnapshot[]): UnifiedAction[] {
  const mapped: Array<UnifiedAction | null> = [];
  for (const plan of plans) {
    const nodes = Array.isArray(plan?.nodes) ? plan.nodes : [];
    const evidence = Array.isArray(plan?.evidence) ? plan.evidence : [];
    for (const node of nodes) mapped.push(fromCampaignAction(plan, node, evidence));
  }
  return dedupeActions(mapped);
}

export interface CampaignConflictRecord {
  actionId: string;
  planId: string | null;
  owner: string | null;
  status: string;
  startDate: string | null;
  endDate: string | null;
}
export type CampaignDivergence = 'owner' | 'status' | 'startDate' | 'endDate';
export interface CampaignConflict {
  id: string;
  title: string;
  channel: string | null;
  records: CampaignConflictRecord[];
  /** Fields that differ between the duplicate records; may be empty when the
   * records are identical — the duplicate is still flagged, never merged. */
  divergent: CampaignDivergence[];
}

const normalizeTitle = (title: string): string => title.trim().toLowerCase().replace(/\s+/g, ' ');

/** Flag logical duplicates across plans: same normalized title and channel
 * carried by two or more distinct unified IDs. Every duplicate is reported,
 * even when its records agree; nothing is ever merged. */
export function campaignConflicts(actions: UnifiedAction[]): CampaignConflict[] {
  const groups = new Map<string, UnifiedAction[]>();
  for (const action of actions) {
    if (!action?.id) continue;
    const key = `${normalizeTitle(action.title ?? '')}\u0000${action.channel ?? ''}`;
    const group = groups.get(key) ?? [];
    group.push(action);
    groups.set(key, group);
  }
  const conflicts: CampaignConflict[] = [];
  for (const [key, group] of groups) {
    if (new Set(group.map(action => action.id)).size < 2) continue;
    const records = group
      .slice()
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map(action => ({ actionId: action.id, planId: action.target, owner: action.owner, status: action.status, startDate: action.startDate, endDate: action.endDate }));
    const differs = (pick: (action: UnifiedAction) => unknown): boolean => new Set(group.map(pick)).size > 1;
    const divergent: CampaignDivergence[] = [];
    if (differs(action => action.owner)) divergent.push('owner');
    if (differs(action => action.status)) divergent.push('status');
    if (differs(action => action.startDate)) divergent.push('startDate');
    if (differs(action => action.endDate)) divergent.push('endDate');
    conflicts.push({
      id: `conflict-${createHash('sha256').update(key).digest('hex').slice(0, 16)}`,
      title: group[0].title,
      channel: group[0].channel,
      records,
      divergent,
    });
  }
  return conflicts.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Unified action ID → the conflict that flags it. */
export function conflictIndexOf(conflicts: CampaignConflict[]): Map<string, CampaignConflict> {
  const index = new Map<string, CampaignConflict>();
  for (const conflict of conflicts) for (const record of conflict.records) index.set(record.actionId, conflict);
  return index;
}

/** One durable approval of one unified campaign action, snapshotting the
 * owner and plan it was approved against; fail-closed on every field. */
export interface CampaignApproval {
  actionId: string;
  title: string;
  channel: string | null;
  planId: string | null;
  owner: string | null;
  approvedBy: string;
  approvedAt: string;
  note: string;
}

export function validateCampaignApproval(input: { actionId?: unknown; title?: unknown; channel?: unknown; planId?: unknown; owner?: unknown; note?: unknown }, approvedBy: string, at: string): CampaignApproval {
  const actionId = typeof input.actionId === 'string' ? input.actionId.trim() : '';
  if (!/^act-[0-9a-f]{16}$/.test(actionId)) throw new Error("Identifiant d'action unifiée requis (act-…, 16 caractères hexadécimaux).");
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title || title.length > 240) throw new Error("Titre de l'action requis (240 caractères au maximum).");
  const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  const channel = text(input.channel, 100) || null;
  const planId = text(input.planId, 200) || null;
  const owner = text(input.owner, 200) || null;
  const note = text(input.note, CAMPAIGN_NOTE_MAX);
  const by = typeof approvedBy === 'string' ? approvedBy.trim() : '';
  if (!by || by.length > 200) throw new Error('Approbateur requis (200 caractères au maximum).');
  if (typeof at !== 'string' || Number.isNaN(Date.parse(at)) || new Date(at).toISOString() !== at) throw new Error("Horodatage ISO (UTC) requis pour l'approbation.");
  return { actionId, title, channel, planId, owner, approvedBy: by, approvedAt: at, note };
}

/** One durable state per unified action: the action itself, its approval
 * record (or the explicit absence of one) and the conflict flagging it. */
export interface CampaignActionState extends UnifiedAction {
  approved: boolean;
  approval: CampaignApproval | null;
  conflictId: string | null;
  ready: boolean;
}

export function campaignActionState(action: UnifiedAction, approval: CampaignApproval | null = null, conflict: CampaignConflict | null = null): CampaignActionState {
  return { ...action, approved: approval !== null, approval, conflictId: conflict?.id ?? null, ready: approval !== null && conflict === null };
}

/** Versioned counters; never a completion rate — the shared backlog states
 * what is approved, conflicting and ready, nothing more. */
export interface CampaignSummary {
  version: number;
  actions: number;
  approved: number;
  conflicting: number;
  ready: number;
}

export function campaignSummary(states: CampaignActionState[]): CampaignSummary {
  return {
    version: CAMPAIGN_INTEGRATION_VERSION,
    actions: states.length,
    approved: states.filter(state => state.approved).length,
    conflicting: states.filter(state => state.conflictId !== null).length,
    ready: states.filter(state => state.ready).length,
  };
}
