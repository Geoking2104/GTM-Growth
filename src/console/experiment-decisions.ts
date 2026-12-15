/** G06.04 — Experiment decisions: retain, revise, stop or roll back, each
 * declared explicitly with its rationale, and the learning recorded in the
 * project memory so that subsequent recommendations refer to a recorded
 * result. A decision is only ever taken on an approved experiment against
 * one of its declared measurement plans; no decision is ever taken
 * silently, no learning is ever invented and no projected result is ever
 * represented as measured performance. This module computes and
 * validates: it never fetches, executes or stores anything. */
import type { Experiment } from './experiments.js';
import type { MeasurementPlan } from './experiment-measurement.js';

export const EXPERIMENT_DECISIONS_VERSION = 1;
export const EXPERIMENT_DECISIONS_KEPT = 200;
export const EXPERIMENT_DECISION_ID_MAX = 80;
export const EXPERIMENT_DECISION_RATIONALE_MAX = 600;
export const EXPERIMENT_LEARNING_MAX = 600;
/** Versioned schema note carried by every route. */
export const EXPERIMENT_DECISIONS_NOTE = "Des décisions d'expérience versionnées (experiment-decisions-v1) : conserver, réviser, arrêter ou annuler sont des décisions déclarées explicitement avec leur justification ; l'apprentissage est enregistré dans la mémoire projet pour que les recommandations suivantes s'y réfèrent ; aucune décision n'est jamais prise silencieusement, aucun apprentissage n'est jamais inventé et aucun résultat projeté n'est jamais représenté comme une performance mesurée.";

/** The declared experiment decisions of the specification: keep what
 * works, correct what needs it, stop what does not, undo what broke. */
export const EXPERIMENT_DECISIONS = ['retain', 'revise', 'stop', 'roll-back'] as const;
export type ExperimentDecisionKind = typeof EXPERIMENT_DECISIONS[number];

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const shortId = (value: unknown, label: string, max = EXPERIMENT_DECISION_ID_MAX): string => {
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

/** One declared decision on one approved experiment, against one of its
 * declared measurement plans: the outcome, the written rationale and the
 * learning recorded in the project memory — never a silent default, and
 * never without referring to the plan that carried the measured result. */
export interface ExperimentDecision {
  id: string;
  experimentId: string;
  planId: string;
  decision: ExperimentDecisionKind;
  rationale: string;
  learning: string;
  decidedBy: string;
  decidedAt: string;
}

export interface ExperimentDecisionInput {
  id?: unknown;
  experimentId?: unknown;
  planId?: unknown;
  decision?: unknown;
  rationale?: unknown;
  learning?: unknown;
}

export function validateExperimentDecision(input: ExperimentDecisionInput, experiment: Experiment, plan: MeasurementPlan, decidedBy: unknown, at: string): ExperimentDecision {
  const id = shortId(input?.id, 'Identifiant de décision requis');
  const experimentId = text(input?.experimentId);
  if (!experimentId || experimentId !== experiment.id) throw new Error("Expérience incohérente : l'identifiant d'expérience doit correspondre à l'expérience enregistrée.");
  if (experiment.status !== 'approved') throw new Error("Expérience non approuvée : seules les expériences approuvées peuvent faire l'objet d'une décision.");
  const planId = text(input?.planId);
  if (!planId || planId !== plan.id) throw new Error("Plan de mesure incohérent : l'identifiant de plan doit correspondre au plan enregistré.");
  if (plan.experimentId !== experiment.id) throw new Error('Expérience incohérente avec le plan de mesure.');
  const decision = text(input?.decision) as ExperimentDecisionKind;
  if (!EXPERIMENT_DECISIONS.includes(decision)) throw new Error('Décision requise (retain, revise, stop ou roll-back).');
  /** The rationale is a written justification, never optional: a decision
   * without its reason is a silent default. */
  const rationale = text(input?.rationale);
  if (!rationale || rationale.length > EXPERIMENT_DECISION_RATIONALE_MAX) throw new Error(`Justification de décision requise (${EXPERIMENT_DECISION_RATIONALE_MAX} caractères au maximum).`);
  /** The learning is the project memory entry: what this experiment taught,
   * so that subsequent recommendations refer to a recorded result. */
  const learning = text(input?.learning);
  if (!learning || learning.length > EXPERIMENT_LEARNING_MAX) throw new Error(`Apprentissage requis pour la mémoire projet (${EXPERIMENT_LEARNING_MAX} caractères au maximum).`);
  return {
    id, experimentId, planId, decision,
    rationale: rationale.slice(0, EXPERIMENT_DECISION_RATIONALE_MAX),
    learning: learning.slice(0, EXPERIMENT_LEARNING_MAX),
    decidedBy: principal(decidedBy, 'Décideur'), decidedAt: timestamp(at),
  };
}

/** Versioned counters; never a success rate — the summary states how many
 * decisions exist per outcome, nothing more. */
export interface ExperimentDecisionSummary {
  version: number;
  decisions: number;
  byDecision: Record<ExperimentDecisionKind, number>;
}

export function experimentDecisionSummary(decisions: ExperimentDecision[]): ExperimentDecisionSummary {
  const byDecision = Object.fromEntries(EXPERIMENT_DECISIONS.map((decision) => [decision, 0])) as Record<ExperimentDecisionKind, number>;
  for (const decision of decisions) {
    if (!(decision.decision in byDecision)) throw new Error('Décision inconnue.');
    byDecision[decision.decision] += 1;
  }
  return { version: EXPERIMENT_DECISIONS_VERSION, decisions: decisions.length, byDecision };
}

/** The project memory of one tenant: every recorded decision as a durable
 * memory entry — the experiment, the plan that carried the measured
 * result, the outcome and the learning — so that subsequent recommendations
 * refer to a recorded result, never to an invented or projected one. */
export interface ProjectMemoryEntry {
  id: string;
  experimentId: string;
  planId: string;
  decision: ExperimentDecisionKind;
  learning: string;
  decidedAt: string;
}

export interface ProjectMemory {
  version: number;
  entries: ProjectMemoryEntry[];
}

export function projectMemory(decisions: ExperimentDecision[]): ProjectMemory {
  return {
    version: EXPERIMENT_DECISIONS_VERSION,
    entries: decisions.map((decision) => ({
      id: decision.id,
      experimentId: decision.experimentId,
      planId: decision.planId,
      decision: decision.decision,
      learning: decision.learning,
      decidedAt: decision.decidedAt,
    })),
  };
}
