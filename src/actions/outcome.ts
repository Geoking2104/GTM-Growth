/** U03.05 — Before/after observations closing the supervised loop. The
 * lifecycle (U03.04) records that a change ran and was read back; this
 * module records what the change actually did to one observed metric: a
 * "before" snapshot attaches to the cycle while the execution has not
 * started, one "after" observation closes it once the receipt is
 * completed. The comparison is honest by construction: it is computed
 * only when the metric, the scope and the unit are comparable, and its
 * vocabulary is improved, regressed, unchanged or inconclusive — never
 * "success", because completion (the receipt) stays distinct from the
 * observed effect. An unexplained non-comparable observation keeps an
 * explicit uncertainty instead of being forced into a claim, and a
 * follow-up next action travels with the record. */
export const OUTCOME_MODEL_VERSION = 1;

/** Which way the metric improves: 'higher' (a bigger value is better) or
 * 'lower' (a smaller value is better). Recorded with the before snapshot,
 * re-used by the comparison — the direction is never guessed later. */
export type ObservationDirection = 'higher' | 'lower';

/** One metric observation: what was measured, on which scope, at which
 * value, in which unit, by whom and when. An actual observation only. */
export interface OutcomeObservation {
  at: string;
  by: string;
  metric: string;
  scope: string | null;
  value: number;
  unit: string | null;
  note: string | null;
}

/** Honest comparison vocabulary: there is no "success" here — the receipt
 * already says whether the execution completed, this says what moved. */
export type OutcomeResult = 'improved' | 'regressed' | 'unchanged' | 'inconclusive';

export type OutcomeStatus = 'before' | 'closed';

/** One outcome record per (action, cycle): the before snapshot, the
 * closing after observation, the computed result, the preserved
 * uncertainty and the follow-up next action. */
export interface ActionOutcome {
  modelVersion: number;
  /** Unified action ID (act-…) the observation closes. */
  id: string;
  /** Supervised cycle the record attaches to; a new cycle opens a new loop. */
  cycle: number;
  /** 'before' while the loop is waiting for its after observation, 'closed' once observed. */
  status: OutcomeStatus;
  /** Improvement direction recorded with the before snapshot. */
  direction: ObservationDirection;
  before: OutcomeObservation;
  after: OutcomeObservation | null;
  result: OutcomeResult | null;
  /** Explicit reason the comparison stayed inconclusive; preserved, never erased. */
  uncertainty: string | null;
  /** Follow-up: the next action the observation calls for, if any. */
  nextAction: string | null;
  /** Execution receipt of the supervised cycle, when it was already consumed. */
  receiptId: string | null;
}

/** Comparable observations: same metric, same scope, same unit. Anything
 * else is honestly inconclusive, never forced into a comparison. */
export function comparableObservations(before: OutcomeObservation, after: OutcomeObservation): boolean {
  return before.metric === after.metric
    && (before.scope ?? '') === (after.scope ?? '')
    && (before.unit ?? '') === (after.unit ?? '');
}

/** Honest comparison of the observed effect: computed only from
 * comparable observations and the recorded direction, never from a
 * guess. An equal value is unchanged; the direction decides improved
 * versus regressed; a non-comparable pair stays inconclusive. */
export function compareOutcome(direction: ObservationDirection, before: OutcomeObservation, after: OutcomeObservation): OutcomeResult {
  if (!comparableObservations(before, after)) return 'inconclusive';
  if (after.value === before.value) return 'unchanged';
  const improved = (after.value > before.value) === (direction === 'higher');
  return improved ? 'improved' : 'regressed';
}
