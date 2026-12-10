/** U03.01 — One versioned action model. Audit findings, coach proposals,
 * Campaign Studio actions, Apply Mode diffs and pre-approved (PAP) operations
 * all map onto the same record with a deterministic ID, so every screen and
 * every export shows the same action identity. Dedupe keeps the provenance
 * (every surface that surfaced the action) and the owner. This module maps and
 * links: it never proposes, approves, executes or stores anything. */
import { createHash } from 'node:crypto';

export const ACTION_MODEL_VERSION = 1;
export type ActionOrigin = 'audit' | 'coach' | 'campaign' | 'apply' | 'pap';

export interface ActionSourceRef { origin: ActionOrigin; id: string | null; route: string; }
export interface UnifiedAction {
  /** Deterministic identity: same logical action, same ID everywhere. */
  id: string;
  modelVersion: number;
  /** Primary origin; every further surface that surfaced the action is kept in sources. */
  origin: ActionOrigin;
  kind: string;
  title: string;
  target: string | null;
  channel: string | null;
  /** Retained owner: the assignee, the author or the responsible-role label; null stays explicit. */
  owner: string | null;
  /** Native status of the source record; the model never translates it into an invented state. */
  status: string;
  createdAt: string | null;
  /** Planned window (YYYY-MM-DD) when the source record carries one; null stays explicit (U03.03). */
  startDate: string | null;
  endDate: string | null;
  /** Source record version (plan version, operation revision). */
  version: number;
  sources: ActionSourceRef[];
}

/** Deterministic action ID: the same logical action (kind, target, key) always
 * receives the same ID on every screen and in every export. */
export function actionId(kind: string, target: string | null, key: string): string {
  const digest = createHash('sha256').update([ACTION_MODEL_VERSION, kind, target ?? '', key].join('\u0000')).digest('hex');
  return `act-${digest.slice(0, 16)}`;
}

const base = (origin: ActionOrigin): Pick<UnifiedAction, 'modelVersion' | 'origin' | 'channel' | 'owner' | 'status' | 'createdAt' | 'startDate' | 'endDate' | 'version' | 'target'> =>
  ({ modelVersion: ACTION_MODEL_VERSION, origin, target: null, channel: null, owner: null, status: 'planned', createdAt: null, startDate: null, endDate: null, version: 1 });
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
/** A real calendar date passes through; anything else stays an explicit unknown. */
const dateOf = (value: unknown): string | null => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value ? value : null;
};

/** Audit finding (GEO audit recommendation). A finding without its own action
 * text maps to nothing: the model never invents an action. */
export function fromAuditFinding(url: unknown, finding: { action?: unknown }): UnifiedAction | null {
  const title = text(finding?.action);
  if (!title) return null;
  const target = text(url) || null;
  return { ...base('audit'), id: actionId('audit-finding', target, title), kind: 'audit-finding', title, target, status: 'planned',
    sources: [{ origin: 'audit', id: null, route: '#overview' }] };
}

/** Coach proposal (the "next action" plan): the coach proposes, it never acts. */
export function fromCoachProposal(proposal: { key?: unknown; title?: unknown; route?: unknown }): UnifiedAction | null {
  const key = text(proposal?.key), title = text(proposal?.title);
  if (!key || !title) return null;
  const route = text(proposal?.route).startsWith('#') ? text(proposal.route) : '#overview';
  return { ...base('coach'), id: actionId('coach-proposal', null, key), kind: 'coach-proposal', title, target: null, status: 'planned',
    sources: [{ origin: 'coach', id: key, route }] };
}

export interface CampaignPlanLike { id: string; version?: number; }
export interface CampaignNodeLike { id?: unknown; title?: unknown; channel?: unknown; status?: unknown; owner?: unknown; assigneeId?: unknown; evidenceIds?: unknown; startDate?: unknown; endDate?: unknown; }
export interface CampaignEvidenceLike { id?: unknown; source?: unknown; sourceId?: unknown; }

/** Deterministic ID of a campaign action, shared by every derivation that
 * needs the same identity (priority estimates, open dependencies). */
export function campaignActionId(planId: unknown, node: { id?: unknown; title?: unknown }): string | null {
  const title = text(node?.title);
  const key = text(node?.id) || title;
  if (!key) return null;
  return actionId('campaign-action', text(planId) || null, key);
}

/** Campaign Studio action (scenario plan node). The owner is the assignee or
 * the responsible-role label; audit evidence provenance is retained so a
 * campaign action built from an audit finding links back to it. */
export function fromCampaignAction(plan: CampaignPlanLike, node: CampaignNodeLike, evidence: CampaignEvidenceLike[] = []): UnifiedAction | null {
  const title = text(node?.title);
  const id = campaignActionId(plan?.id, node);
  if (!title || !id) return null;
  const sources: ActionSourceRef[] = [{ origin: 'campaign', id: text(plan?.id) || null, route: '#studio/campaigns' }];
  const byId = new Map(evidence.map(item => [text(item?.id), item]));
  for (const evidenceId of Array.isArray(node?.evidenceIds) ? node.evidenceIds : []) {
    const item = byId.get(text(evidenceId));
    if (item?.source === 'audit') sources.push({ origin: 'audit', id: text(item?.sourceId) || null, route: '#overview' });
  }
  return { ...base('campaign'), id, kind: 'campaign-action', title,
    target: text(plan?.id) || null, channel: text(node?.channel) || null,
    owner: text(node?.assigneeId) || text(node?.owner) || null,
    status: text(node?.status) || 'planned', version: Number(plan?.version) || 1,
    startDate: dateOf(node?.startDate), endDate: dateOf(node?.endDate),
    sources };
}

/** Apply Mode diff (decision review of kind 'diff'): a preview with its own
 * lifecycle; the model only links it. Reviews of other kinds stay in their
 * module and map to nothing here. */
export function fromApplyDiff(review: { kind?: unknown; id?: unknown; title?: unknown; target?: unknown; author?: unknown; createdAt?: unknown; status?: unknown; digest?: unknown }): UnifiedAction | null {
  if (review?.kind !== 'diff') return null;
  const target = text(review?.target) || null;
  return { ...base('apply'), id: actionId('apply-diff', target, text(review?.digest) || text(review?.id)), kind: 'apply-diff',
    title: text(review?.title) || 'robots.txt · preview', target,
    owner: text(review?.author) || null, status: text(review?.status) || 'proposed',
    createdAt: text(review?.createdAt) || null, version: 1,
    sources: [{ origin: 'apply', id: text(review?.id) || null, route: '#apply_mode' }] };
}

/** Pre-approved operation (PAP ledger). The terms digest is the key, so the
 * same proposed terms always resolve to the same action ID. */
export function fromPapOperation(operation: { action?: unknown; id?: unknown; terms?: Record<string, unknown>; termsSha?: unknown; state?: unknown; createdBy?: unknown; createdAt?: unknown; revision?: unknown }): UnifiedAction | null {
  const kind = text(operation?.action);
  const key = text(operation?.termsSha);
  if (!kind || !key) return null;
  const terms = operation?.terms ?? {};
  const target = text(terms.url) || text(terms.host) || null;
  const createdAt = Number(operation?.createdAt);
  return { ...base('pap'), id: actionId(kind, target, key), kind, title: kind, target,
    owner: text(operation?.createdBy) || null, status: text(operation?.state) || 'proposed',
    createdAt: Number.isFinite(createdAt) ? new Date(createdAt).toISOString() : null,
    version: Number(operation?.revision) || 1,
    sources: [{ origin: 'pap', id: text(operation?.id) || null, route: '#ops/actions' }] };
}

/** Dedupe by unified ID: one logical action keeps every provenance source, the
 * first known owner, and the most recent source version, status and title. */
export function dedupeActions(actions: Array<UnifiedAction | null | undefined>): UnifiedAction[] {
  const byId = new Map<string, UnifiedAction>();
  for (const action of actions) {
    if (!action?.id) continue;
    const existing = byId.get(action.id);
    if (!existing) { byId.set(action.id, action); continue; }
    const seen = new Set(existing.sources.map(source => `${source.origin}\u0000${source.id}`));
    for (const source of action.sources) {
      const stamp = `${source.origin}\u0000${source.id}`;
      if (!seen.has(stamp)) { existing.sources.push(source); seen.add(stamp); }
    }
    if (!existing.owner && action.owner) existing.owner = action.owner;
    if ((action.version ?? 0) > (existing.version ?? 0)) {
      existing.version = action.version; existing.status = action.status; existing.title = action.title;
      existing.target = action.target ?? existing.target; existing.createdAt = action.createdAt ?? existing.createdAt;
      existing.startDate = action.startDate ?? existing.startDate; existing.endDate = action.endDate ?? existing.endDate;
    }
  }
  return [...byId.values()];
}
