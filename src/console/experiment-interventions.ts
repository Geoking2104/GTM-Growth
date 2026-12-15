/** G06.02 — Versioned experiment interventions: the reviewed change that
 * links an approved growth experiment to one existing unified action of the
 * Action Center (a Campaign Studio plan node). Each intervention carries the
 * reviewed change, its timestamp, the declared affected cohort and the
 * action's execution receipt exactly as reported — never invented. One
 * durable action state: an intervention only links an existing unified
 * action (never a parallel one), a conflicting action is refused, and an
 * execution receipt, once declared for a version, is never silently
 * replaced. This module validates and links: it never executes, measures
 * or stores anything. */
import type { Experiment } from './experiments.js';
import type { UnifiedAction } from '../actions/model.js';

export const EXPERIMENT_INTERVENTIONS_VERSION = 1;
export const EXPERIMENT_INTERVENTIONS_KEPT = 200;
export const EXPERIMENT_INTERVENTION_ID_MAX = 80;
export const EXPERIMENT_INTERVENTION_CHANGE_MAX = 1000;
export const EXPERIMENT_INTERVENTION_COHORT_MAX = 300;
export const EXPERIMENT_INTERVENTION_RECEIPT_MAX = 300;
export const EXPERIMENT_INTERVENTION_NOTE_MAX = 500;
/** Versioned schema note carried by every route. */
export const EXPERIMENT_INTERVENTIONS_NOTE = "Des interventions d'expérience versionnées (experiment-interventions-v1) : chaque intervention relie une expérience approuvée à une action unifiée existante de l'Action Center — un seul état d'action durable, aucun état parallèle ni contournement — avec le changement relu, son horodatage, la cohorte affectée déclarée et le reçu d'exécution de l'action rapporté tel quel, jamais inventé.";

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const bounded = (value: unknown, max: number): string => text(value).slice(0, max);
const shortId = (value: unknown, label: string, max = EXPERIMENT_INTERVENTION_ID_MAX): string => {
  const id = text(value);
  if (!new RegExp(`^[a-zA-Z0-9_-]{1,${max}}$`).test(id)) throw new Error(`${label} (${max} caractères au maximum).`);
  return id;
};
const timestamp = (at: string): string => {
  if (typeof at !== 'string' || Number.isNaN(Date.parse(at)) || new Date(at).toISOString() !== at) throw new Error('Horodatage ISO (UTC) requis.');
  return at;
};
const principal = (value: unknown, label: string): string => {
  const actor = text(value);
  if (!actor || actor.length > 200) throw new Error(`${label} requis (200 caractères au maximum).`);
  return actor;
};
const intOf = (value: unknown, min: number, max: number, label: string): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw new Error(label);
  return parsed;
};

export interface ExperimentIntervention {
  id: string;
  experimentId: string;
  actionId: string;
  /** The plan the unified action comes from: taken from the action itself,
   * never from the client. */
  planId: string | null;
  version: number;
  change: string;
  cohort: string;
  reviewedBy: string;
  reviewedAt: string;
  receipt: string | null;
  receiptDeclaredAt: string | null;
  note: string;
  createdBy: string;
  createdAt: string;
}

export interface ExperimentInterventionInput {
  id?: unknown;
  experimentId?: unknown;
  actionId?: unknown;
  change?: unknown;
  cohort?: unknown;
  reviewedBy?: unknown;
  receipt?: unknown;
  note?: unknown;
}

/** Fail-closed validation of one intervention: the experiment must be the
 * stored approved one, the action must be the existing unified action, and
 * every declared field is required and bounded. The plan comes from the
 * action, the version from the caller's version counter — never the client. */
export function validateExperimentIntervention(input: ExperimentInterventionInput, experiment: Experiment, action: UnifiedAction, reviewedBy: unknown, createdBy: unknown, at: string, version: unknown): ExperimentIntervention {
  const id = shortId(input?.id, "Identifiant d'intervention requis");
  const experimentId = text(input?.experimentId);
  if (!experimentId || experimentId !== experiment.id) throw new Error("Expérience incohérente : l'identifiant d'expérience doit correspondre à l'expérience enregistrée.");
  if (experiment.status !== 'approved') throw new Error("Expérience non approuvée : seules les expériences approuvées peuvent recevoir une intervention.");
  const actionId = text(input?.actionId);
  if (!/^act-[0-9a-f]{16}$/.test(actionId) || actionId !== action.id) throw new Error("Action unifiée incohérente : l'identifiant d'action doit correspondre à l'action unifiée existante de l'Action Center.");
  const change = text(input?.change);
  if (!change || change.length > EXPERIMENT_INTERVENTION_CHANGE_MAX) throw new Error(`Changement relu requis (${EXPERIMENT_INTERVENTION_CHANGE_MAX} caractères au maximum).`);
  const cohort = text(input?.cohort);
  if (!cohort || cohort.length > EXPERIMENT_INTERVENTION_COHORT_MAX) throw new Error(`Cohorte affectée requise (${EXPERIMENT_INTERVENTION_COHORT_MAX} caractères au maximum).`);
  const reviewer = principal(reviewedBy, 'Relecteur');
  const stamped = timestamp(at);
  const rawReceipt = text(input?.receipt);
  const receipt = rawReceipt ? rawReceipt.slice(0, EXPERIMENT_INTERVENTION_RECEIPT_MAX) : null;
  return {
    id, experimentId, actionId,
    planId: action.target ?? null,
    version: intOf(version, 1, Number.MAX_SAFE_INTEGER, "Version d'intervention requise (entier 1 au minimum)."),
    change, cohort, reviewedBy: reviewer, reviewedAt: stamped,
    receipt, receiptDeclaredAt: receipt !== null ? stamped : null,
    note: bounded(input?.note, EXPERIMENT_INTERVENTION_NOTE_MAX),
    createdBy: principal(createdBy, 'Créateur'), createdAt: stamped,
  };
}

/** The next version of one (experiment, action) pair: every saved
 * intervention of the pair increments the version, so a corrected change is
 * a new version, never a silent overwrite of the reviewed history. */
export function nextExperimentInterventionVersion(interventions: ExperimentIntervention[], experimentId: string, actionId: string): number {
  let max = 0;
  for (const intervention of interventions) {
    if (intervention.experimentId === experimentId && intervention.actionId === actionId && intervention.version > max) max = intervention.version;
  }
  return max + 1;
}

/** Declare the action's execution receipt on one intervention version,
 * exactly as reported: durable, never replaced — a second declaration is
 * refused, and an empty receipt is refused too. */
export function attachExperimentInterventionReceipt(intervention: ExperimentIntervention, receipt: unknown, at: string): ExperimentIntervention {
  if (intervention.receipt !== null) throw new Error("Un reçu d'exécution est déjà déclaré pour cette version d'intervention.");
  const reported = text(receipt);
  if (!reported) throw new Error(`Reçu d'exécution requis (${EXPERIMENT_INTERVENTION_RECEIPT_MAX} caractères au maximum).`);
  return { ...intervention, receipt: reported.slice(0, EXPERIMENT_INTERVENTION_RECEIPT_MAX), receiptDeclaredAt: timestamp(at) };
}

/** Versioned counters; never a completion rate — the summary states how
 * many interventions exist, how many (experiment, action) pairs are linked
 * and how many versions carry a receipt, nothing more. */
export interface ExperimentInterventionSummary {
  version: number;
  interventions: number;
  pairs: number;
  withReceipt: number;
}

export function experimentInterventionSummary(interventions: ExperimentIntervention[]): ExperimentInterventionSummary {
  const pairs = new Set<string>();
  let withReceipt = 0;
  for (const intervention of interventions) {
    pairs.add(`${intervention.experimentId}\u0000${intervention.actionId}`);
    if (intervention.receipt !== null) withReceipt += 1;
  }
  return { version: EXPERIMENT_INTERVENTIONS_VERSION, interventions: interventions.length, pairs: pairs.size, withReceipt };
}
