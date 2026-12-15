/** G06.01 — Growth experiment drafts: objective, hypothesis, intervention,
 * baseline, KPI, owner, budget and measurement window. Required fields are
 * validated fail-closed, baseline data availability is checked and reported
 * (never presumed), and activation requires an explicit user approval with
 * rationale — an unapproved experiment never measures anything. No causal
 * claim is ever made from a simple time comparison, and no projected result
 * is ever represented as measured performance. */
import type { JourneyEvent } from './journey-events.js';

export const EXPERIMENTS_VERSION = 1;
export const EXPERIMENTS_KEPT = 100;
export const EXPERIMENT_NOTE_MAX = 500;
export const EXPERIMENT_LABEL_MAX = 200;
export const EXPERIMENT_OBJECTIVE_MAX = 600;
export const EXPERIMENT_HYPOTHESIS_MAX = 1000;
export const EXPERIMENT_INTERVENTION_MAX = 1000;
export const EXPERIMENT_BASELINE_MAX = 600;
export const EXPERIMENT_KPI_MAX = 200;
export const EXPERIMENT_RATIONALE_MAX = 600;
export const EXPERIMENT_BUDGET_MAX = 1_000_000_000_000;
export const EXPERIMENT_WINDOW_MAX_DAYS = 366;
/** Versioned schema note carried by every route. */
export const EXPERIMENTS_NOTE = "Des expériences de croissance versionnées (experiments-v1) : objectif, hypothèse, intervention, référence de base, KPI, responsable, budget et fenêtre de mesure sont requis et validés ; la disponibilité des données de référence est vérifiée et rapportée, jamais présumée ; l'activation exige une approbation explicite de l'utilisateur, et aucune comparaison temporelle simple n'est jamais présentée comme une preuve de causalité.";

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const bounded = (value: unknown, max: number): string => text(value).slice(0, max);
const shortId = (value: unknown, label: string, max = 80): string => {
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
/** A real calendar date (YYYY-MM-DD): an experiment window is never an
 * invented or ambiguous date. */
const dateOf = (value: unknown, label: string): string => {
  const date = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(label);
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) throw new Error(label);
  return date;
};

/** The initial experiment templates of the specification: each one is a
 * declared starting point, never a silent default. */
export const EXPERIMENT_TEMPLATES = [
  { id: 'product-page-content', label: 'Contenu de page produit et trafic organique' },
  { id: 'schema-ctr', label: 'Balisage schema et taux de clic' },
  { id: 'comparison-ai-mentions', label: 'Contenu comparatif et mentions/citations IA' },
  { id: 'cta-conversion', label: 'Appel à l’action et conversion' },
  { id: 'gbp-calls', label: 'Fiche GBP et appels/itinéraires' },
  { id: 'internal-linking', label: 'Maillage interne et indexation' },
  { id: 'campaign-leads', label: 'Campagne et prospects qualifiés' },
  { id: 'onboarding-activation', label: 'Intégration et activation' },
  { id: 'content-refresh', label: 'Rafraîchissement de contenu et trafic/conversion' },
] as const;
export type ExperimentTemplate = typeof EXPERIMENT_TEMPLATES[number];

/** An experiment is a draft until a user explicitly approves it, after a
 * data availability check that is reported, never presumed. */
export const EXPERIMENT_STATUSES = ['draft', 'approved'] as const;
export type ExperimentStatus = typeof EXPERIMENT_STATUSES[number];

export interface ExperimentAvailability {
  version: number;
  windowStart: string;
  windowEnd: string;
  eventsInWindow: number;
  kindsPresent: string[];
  firstEventAt: string | null;
  lastEventAt: string | null;
  available: boolean;
}

export interface Experiment {
  id: string;
  templateId: string;
  label: string;
  objective: string;
  hypothesis: string;
  intervention: string;
  baseline: string;
  kpi: string;
  owner: string;
  budget: number;
  budgetCurrency: string;
  windowStart: string;
  windowEnd: string;
  status: ExperimentStatus;
  availability: ExperimentAvailability | null;
  note: string;
  createdBy: string;
  createdAt: string;
  approvedBy: string | null;
  approvedAt: string | null;
  approvalRationale: string | null;
}

export interface ExperimentInput {
  id?: unknown;
  templateId?: unknown;
  label?: unknown;
  objective?: unknown;
  hypothesis?: unknown;
  intervention?: unknown;
  baseline?: unknown;
  kpi?: unknown;
  owner?: unknown;
  budget?: unknown;
  budgetCurrency?: unknown;
  windowStart?: unknown;
  windowEnd?: unknown;
  note?: unknown;
}

export function validateExperiment(input: ExperimentInput, createdBy: unknown, at: string): Experiment {
  const id = shortId(input?.id, 'Identifiant d’expérience requis');
  const templateId = text(input?.templateId);
  if (!EXPERIMENT_TEMPLATES.some((template) => template.id === templateId)) throw new Error('Modèle d’expérience requis (modèle déclaré de la spécification).');
  const label = text(input?.label);
  if (!label || label.length > EXPERIMENT_LABEL_MAX) throw new Error(`Libellé d’expérience requis (${EXPERIMENT_LABEL_MAX} caractères au maximum).`);
  const objective = text(input?.objective);
  if (!objective || objective.length > EXPERIMENT_OBJECTIVE_MAX) throw new Error(`Objectif d’expérience requis (${EXPERIMENT_OBJECTIVE_MAX} caractères au maximum).`);
  const hypothesis = text(input?.hypothesis);
  if (!hypothesis || hypothesis.length > EXPERIMENT_HYPOTHESIS_MAX) throw new Error(`Hypothèse d’expérience requise (${EXPERIMENT_HYPOTHESIS_MAX} caractères au maximum).`);
  const intervention = text(input?.intervention);
  if (!intervention || intervention.length > EXPERIMENT_INTERVENTION_MAX) throw new Error(`Intervention d’expérience requise (${EXPERIMENT_INTERVENTION_MAX} caractères au maximum).`);
  const baseline = text(input?.baseline);
  if (!baseline || baseline.length > EXPERIMENT_BASELINE_MAX) throw new Error(`Référence de base requise (${EXPERIMENT_BASELINE_MAX} caractères au maximum).`);
  const kpi = text(input?.kpi);
  if (!kpi || kpi.length > EXPERIMENT_KPI_MAX) throw new Error(`KPI d’expérience requis (${EXPERIMENT_KPI_MAX} caractères au maximum).`);
  const owner = principal(input?.owner, 'Responsable d’expérience');
  const budget = intOf(input?.budget, 0, EXPERIMENT_BUDGET_MAX, `Budget d’expérience requis (entier 0 à ${EXPERIMENT_BUDGET_MAX} unités mineures).`);
  const budgetCurrency = text(input?.budgetCurrency);
  if (!/^[A-Z]{3}$/.test(budgetCurrency)) throw new Error('Devise de budget requise (3 lettres, ex. EUR).');
  const windowStart = dateOf(input?.windowStart, 'Début de fenêtre de mesure requis (date réelle AAAA-MM-JJ).');
  const windowEnd = dateOf(input?.windowEnd, 'Fin de fenêtre de mesure requise (date réelle AAAA-MM-JJ).');
  if (Date.parse(windowEnd) <= Date.parse(windowStart)) throw new Error('La fenêtre de mesure doit finir après son début.');
  const windowDays = Math.round((Date.parse(`${windowEnd}T00:00:00.000Z`) - Date.parse(`${windowStart}T00:00:00.000Z`)) / 86_400_000);
  if (windowDays > EXPERIMENT_WINDOW_MAX_DAYS) throw new Error(`Fenêtre de mesure trop longue (${EXPERIMENT_WINDOW_MAX_DAYS} jours au maximum).`);
  return { id, templateId, label, objective, hypothesis, intervention, baseline, kpi, owner, budget, budgetCurrency, windowStart, windowEnd, status: 'draft', availability: null, note: bounded(input?.note, EXPERIMENT_NOTE_MAX), createdBy: principal(createdBy, 'Créateur'), createdAt: timestamp(at), approvedBy: null, approvedAt: null, approvalRationale: null };
}

/** The baseline data availability of one experiment, computed from the
 * tenant's own dated journey events: exact counts in the declared
 * measurement window, the kinds actually present, and the first and last
 * observed timestamps. An empty window says zero and unavailable, never
 * unknown — and availability is never presumed from the window alone. */
export function checkExperimentAvailability(experiment: Experiment, events: JourneyEvent[]): ExperimentAvailability {
  const from = Date.parse(`${experiment.windowStart}T00:00:00.000Z`);
  const to = Date.parse(`${experiment.windowEnd}T23:59:59.999Z`);
  const inWindow = events.filter((event) => { const when = Date.parse(event.occurredAt); return when >= from && when <= to; });
  const kindsPresent = [...new Set(inWindow.map((event) => event.kind))].sort();
  const times = inWindow.map((event) => event.occurredAt).sort();
  return {
    version: EXPERIMENTS_VERSION,
    windowStart: experiment.windowStart,
    windowEnd: experiment.windowEnd,
    eventsInWindow: inWindow.length,
    kindsPresent,
    firstEventAt: times.length > 0 ? times[0] : null,
    lastEventAt: times.length > 0 ? times[times.length - 1] : null,
    available: inWindow.length > 0,
  };
}

/** Approval is an explicit user decision with a rationale, only on a draft,
 * only on a fresh availability check of the declared window — an
 * unapproved or incoherent experiment is refused, never silently
 * activated. */
export function approveExperiment(experiment: Experiment, availability: ExperimentAvailability, approvedBy: unknown, rationale: unknown, at: string): Experiment {
  if (experiment.status !== 'draft') throw new Error('Expérience déjà approuvée : corrigez le brouillon pour la soumettre à une nouvelle approbation.');
  if (!availability || !availability.available) throw new Error('Données de référence indisponibles : l’approbation exige des événements de parcours datés dans la fenêtre de mesure déclarée.');
  if (availability.windowStart !== experiment.windowStart || availability.windowEnd !== experiment.windowEnd) throw new Error('Disponibilité incohérente avec la fenêtre de mesure déclarée.');
  const reason = text(rationale);
  if (!reason || reason.length > EXPERIMENT_RATIONALE_MAX) throw new Error(`Justification d’approbation requise (${EXPERIMENT_RATIONALE_MAX} caractères au maximum).`);
  return { ...experiment, status: 'approved', availability, approvedBy: principal(approvedBy, 'Approbateur'), approvedAt: timestamp(at), approvalRationale: reason };
}

/** Versioned experiment counters: every status and every template is
 * always present, an empty list says zero, not unknown. */
export interface ExperimentSummary {
  version: number;
  experiments: number;
  byStatus: Record<ExperimentStatus, number>;
  byTemplate: Record<string, number>;
}

export function experimentSummary(experiments: Experiment[]): ExperimentSummary {
  const byStatus = Object.fromEntries(EXPERIMENT_STATUSES.map((status) => [status, 0])) as Record<ExperimentStatus, number>;
  const byTemplate = Object.fromEntries(EXPERIMENT_TEMPLATES.map((template) => [template.id, 0]));
  for (const experiment of experiments) {
    byStatus[experiment.status] += 1;
    if (!(experiment.templateId in byTemplate)) throw new Error('Modèle d’expérience inconnu.');
    byTemplate[experiment.templateId] += 1;
  }
  return { version: EXPERIMENTS_VERSION, experiments: experiments.length, byStatus, byTemplate };
}
