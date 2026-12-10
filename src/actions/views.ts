/** U03.03 — Read-only projections of the unified action registry: backlog,
 * kanban, multichannel Gantt and dependencies. Every view derives from the
 * same versioned records (native status, retained owner, recorded estimates,
 * open dependencies, planned dates), so the dates, keyholders, blockers and
 * status an action shows are identical across views by construction. Nothing
 * is invented: an action without a planned window stays undated (never
 * placed on the Gantt), a column carries its native status label, and
 * progress counts finished native states — never a fabricated completion. */
import type { UnifiedAction } from './model.js';
import type { ActionPriority } from './priority.js';

export const VIEWS_MODEL_VERSION = 1;

export interface PrioritizedAction extends UnifiedAction { priority: ActionPriority; }

const DAY_MS = 86_400_000;
const dayIndex = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
const byRank = (left: PrioritizedAction, right: PrioritizedAction): number => (left.priority?.rank ?? 0) - (right.priority?.rank ?? 0) || left.id.localeCompare(right.id);

/** Native terminal states: an action finished in its source module. Failed,
 * cancelled and rejected records stay in their view, never counted as done. */
const FINISHED_STATES = new Set(['done', 'completed', 'succeeded']);
/** Documented column order for the kanban: the known workflow states first,
 * then any other native status in first-seen order (never invented labels). */
const KANBAN_ORDER = ['todo', 'planned', 'proposed', 'in_progress', 'approved', 'executing', 'blocked', 'reconciling', 'done', 'completed', 'succeeded'];

export interface ProgressView { total: number; finished: number; }
/** Progress counts finished native states only; an unfinished action is never
 * partially credited and a failed one is never completed. */
export function progressOf(actions: PrioritizedAction[]): ProgressView {
  return { total: actions.length, finished: actions.filter(action => FINISHED_STATES.has(action.status)).length };
}

/** Backlog: what to start next. Ready actions in rank order form the queue;
 * still-blocked actions follow in rank order with their open dependencies. */
export interface BacklogView { queue: PrioritizedAction[]; blocked: PrioritizedAction[]; }
export function backlogView(actions: PrioritizedAction[]): BacklogView {
  const sorted = [...actions].sort(byRank);
  return { queue: sorted.filter(action => action.priority?.ready !== false), blocked: sorted.filter(action => action.priority?.ready === false) };
}

/** Kanban: one column per native status observed in the view, in the
 * documented workflow order; cards inside a column keep the rank order. */
export interface KanbanColumn { status: string; count: number; actions: PrioritizedAction[]; }
export interface KanbanView { columns: KanbanColumn[]; }
export function kanbanView(actions: PrioritizedAction[]): KanbanView {
  const byStatus = new Map<string, PrioritizedAction[]>();
  for (const action of actions) {
    const status = action.status || 'planned';
    byStatus.set(status, [...(byStatus.get(status) ?? []), action]);
  }
  const seen = new Map([...byStatus.keys()].map((status, index) => [status, index]));
  const columns = [...byStatus.entries()]
    .map(([status, columnActions]): KanbanColumn => ({ status, count: columnActions.length, actions: [...columnActions].sort(byRank) }))
    .sort((left, right) => {
      const leftOrder = KANBAN_ORDER.indexOf(left.status), rightOrder = KANBAN_ORDER.indexOf(right.status);
      if (leftOrder !== rightOrder) return (leftOrder === -1 ? KANBAN_ORDER.length : leftOrder) - (rightOrder === -1 ? KANBAN_ORDER.length : rightOrder);
      return (seen.get(left.status) ?? 0) - (seen.get(right.status) ?? 0);
    });
  return { columns };
}

export interface GanttBar { id: string; title: string; owner: string | null; status: string; startDate: string; endDate: string; startDay: number; endDay: number; }
export interface GanttChannel { channel: string | null; bars: GanttBar[]; undated: PrioritizedAction[]; }
export interface GanttView { start: string | null; end: string | null; days: number; channels: GanttChannel[]; undated: PrioritizedAction[]; }
/** Multichannel Gantt: bars are placed from the planned window the records
 * carry, day-indexed against the observed window. An action without a real
 * start and end date (or with an inverted window) is never placed — it is
 * listed as undated, explicitly. */
export function ganttView(actions: PrioritizedAction[]): GanttView {
  const isDated = (action: PrioritizedAction): boolean =>
    typeof action.startDate === 'string' && typeof action.endDate === 'string' && action.startDate <= action.endDate;
  const dated = new Set(actions.filter(isDated));
  const start = [...dated].reduce<string | null>((earliest, action) => !earliest || action.startDate! < earliest ? action.startDate! : earliest, null);
  const end = [...dated].reduce<string | null>((latest, action) => !latest || action.endDate! > latest ? action.endDate! : latest, null);
  const days = start && end ? dayIndex(start, end) + 1 : 0;
  const channels = new Map<string | null, GanttChannel>();
  for (const action of actions) {
    const key = action.channel ?? null;
    const channel: GanttChannel = channels.get(key) ?? { channel: key, bars: [], undated: [] };
    if (dated.has(action)) channel.bars.push({ id: action.id, title: action.title, owner: action.owner, status: action.status, startDate: action.startDate!, endDate: action.endDate!, startDay: dayIndex(start!, action.startDate!), endDay: dayIndex(start!, action.endDate!) });
    else channel.undated.push(action);
    channels.set(key, channel);
  }
  const ordered = [...channels.values()].sort((left, right) => (left.channel ?? '\uffff').localeCompare(right.channel ?? '\uffff'));
  return { start, end, days, channels: ordered, undated: actions.filter(action => !dated.has(action)) };
}

export interface DependencyEdge { from: string; fromTitle: string; fromStatus: string; to: string; toTitle: string; toStatus: string; }
export interface UnresolvedDependency { id: string; title: string; missing: string[]; }
export interface DependenciesView { edges: DependencyEdge[]; unresolved: UnresolvedDependency[]; }
/** Dependencies: one edge per open dependency whose blocker is in the view
 * (with its native status); blockers outside the filtered view stay listed
 * with their unified ID instead of being dropped or invented. */
export function dependenciesView(actions: PrioritizedAction[]): DependenciesView {
  const byId = new Map(actions.map(action => [action.id, action]));
  const edges: DependencyEdge[] = [];
  const unresolved: UnresolvedDependency[] = [];
  for (const action of [...actions].sort(byRank)) {
    const blockers = action.priority?.blockedBy ?? [];
    if (!blockers.length) continue;
    const missing: string[] = [];
    for (const blocker of blockers) {
      const source = byId.get(blocker);
      if (source) edges.push({ from: source.id, fromTitle: source.title, fromStatus: source.status, to: action.id, toTitle: action.title, toStatus: action.status });
      else missing.push(blocker);
    }
    if (missing.length) unresolved.push({ id: action.id, title: action.title, missing });
  }
  return { edges, unresolved };
}
