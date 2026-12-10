/** U03.04 — Supervised execution lifecycle for unified actions. The unified
 * registry maps and prioritizes; this module adds the honest supervision on
 * top of it: a reviewed change digest, a drift guard at execution time, a
 * single-use approval with an expiry, one execution receipt per consumed
 * approval, a readback that distinguishes completion from success, and a
 * rollback status where the target supports it. Nothing is inferred: a
 * terminal state carries an explicit reason, an uncertain readback stays
 * uncertain, and a consumed approval is never reusable — the cycle opens a
 * new review instead. The state model follows spec §4.3: proposed →
 * reviewed → approved → executing → verification_pending → verified, with
 * rejected, failed, cancelled, uncertain and rolled_back as explicit
 * alternatives. */
import { createHash, randomUUID } from 'node:crypto';

export const LIFECYCLE_MODEL_VERSION = 1;

export type LifecycleStatus =
  | 'reviewed' | 'approved' | 'executing' | 'verification_pending' | 'verified'
  | 'rejected' | 'failed' | 'cancelled' | 'uncertain' | 'rolled_back';

export type LifecycleGesture = 'review' | 'approve' | 'start' | 'complete' | 'verify' | 'reject' | 'cancel' | 'rollback';

export type LifecycleOutcome = 'succeeded' | 'failed' | 'uncertain';

export interface LifecycleEvent { at: string; actor: string; event: LifecycleGesture; detail?: string }

export interface ActionLifecycle {
  modelVersion: number;
  /** Unified action ID (act-…) the cycle supervises. */
  id: string;
  /** 1-based cycle: a terminal record never mutates; a new review opens the next cycle. */
  cycle: number;
  status: LifecycleStatus;
  /** Explicit reason for rejected, failed, cancelled, uncertain or rolled_back; null otherwise. */
  reason: string | null;
  /** sha256 of the reviewed change payload: the execution re-checks it (drift guard). */
  changeDigest: string;
  /** Target resource the change applies to, as reviewed. */
  target: string;
  /** Precondition of the target observed at review time; the executor re-observes it (drift guard). */
  precondition: string | null;
  reviewer: string; reviewedAt: string;
  /** Single-use approval: one approver, one expiry, one consumption timestamp; never reset. */
  approver: string | null; approvedAt: string | null; expiresAt: string | null; consumedAt: string | null;
  executor: string | null; startedAt: string | null; completedAt: string | null;
  /** Execution receipt (receipt-…), assigned when the approval is consumed. */
  receiptId: string | null;
  outcome: LifecycleOutcome | null;
  /** Post-execution readback: what the verifier observed back, matched or not. */
  readback: { at: string; by: string; matches: boolean; note: string | null } | null;
  /** Rollback record where the target supports one; null while never declared. */
  rollback: { status: 'done' | 'not_supported' | 'failed'; at: string; by: string; note: string | null } | null;
  history: LifecycleEvent[];
}

/** Terminal statuses: the record is closed for forward transitions; only a new
 * review (next cycle) may follow, or a rollback from the eligible states. */
export const TERMINAL_STATUSES: ReadonlySet<LifecycleStatus> = new Set(['rejected', 'failed', 'cancelled', 'uncertain', 'verified', 'rolled_back']);

/** Statuses an explicit reason is mandatory for: never closed silently. */
export const REASONED_STATUSES: ReadonlySet<LifecycleStatus> = new Set(['rejected', 'failed', 'cancelled', 'uncertain', 'rolled_back']);

/** Allowed source statuses per gesture. A review opens a cycle only when no
 * cycle is active; the registry never invents a supervised action. */
export const GESTURE_SOURCES: Record<LifecycleGesture, readonly LifecycleStatus[]> = {
  review: [],
  approve: ['reviewed'],
  start: ['approved'],
  complete: ['executing'],
  verify: ['verification_pending'],
  reject: ['reviewed', 'approved'],
  cancel: ['reviewed', 'approved', 'executing'],
  rollback: ['verification_pending', 'verified', 'failed', 'uncertain'],
};

/** Digest of the reviewed change payload: deterministic, compared again at
 * execution time — a drifted payload never executes. */
export function changeDigestOf(change: string): string {
  return createHash('sha256').update(change, 'utf8').digest('hex');
}

/** One receipt per consumed approval: random, never guessable, journaled with
 * the completed execution. */
export const newReceipt = (): string => `receipt-${randomUUID()}`;

/** True when the gesture may run from the current state of the cycle. */
export function gestureAllowed(gesture: LifecycleGesture, current: LifecycleStatus | null): boolean {
  if (gesture === 'review') return current === null || TERMINAL_STATUSES.has(current);
  return current !== null && GESTURE_SOURCES[gesture].includes(current);
}

/** Single-use approval window: expired when it was never consumed and its
 * expiry passed — the approval must be granted again, never prolonged. */
export function approvalExpired(record: Pick<ActionLifecycle, 'consumedAt' | 'expiresAt'>, now: Date): boolean {
  return record.consumedAt === null && record.expiresAt !== null && now.getTime() >= Date.parse(record.expiresAt);
}

/** Compact registry summary of the current cycle: every supervised field,
 * without the event history. */
export interface LifecycleSummary {
  modelVersion: number; cycle: number; status: LifecycleStatus; reason: string | null;
  changeDigest: string; target: string; precondition: string | null;
  reviewer: string; reviewedAt: string;
  approver: string | null; approvedAt: string | null; expiresAt: string | null; consumedAt: string | null;
  executor: string | null; startedAt: string | null; completedAt: string | null; receiptId: string | null;
  outcome: LifecycleOutcome | null;
  readback: ActionLifecycle['readback']; rollback: ActionLifecycle['rollback'];
}
export function lifecycleSummary(record: ActionLifecycle): LifecycleSummary {
  return {
    modelVersion: record.modelVersion, cycle: record.cycle, status: record.status, reason: record.reason,
    changeDigest: record.changeDigest, target: record.target, precondition: record.precondition,
    reviewer: record.reviewer, reviewedAt: record.reviewedAt,
    approver: record.approver, approvedAt: record.approvedAt, expiresAt: record.expiresAt, consumedAt: record.consumedAt,
    executor: record.executor, startedAt: record.startedAt, completedAt: record.completedAt, receiptId: record.receiptId,
    outcome: record.outcome, readback: record.readback, rollback: record.rollback,
  };
}
