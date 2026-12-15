/** G06.03 — Experiment measurement designs: before/after, holdout or A/B,
 * declared explicitly, never defaulted. The required sample size is
 * computed (two-proportion normal approximation) and reported next to the
 * declared one, never guessed nor silently enforced; the confounders that
 * could explain a movement are declared, never ignored; the observed
 * result carries a declared uncertainty with explicit bounds, reported as
 * declared and never masked. This module computes and validates: it never
 * fetches, executes or stores anything, and no simple time comparison is
 * ever presented as proof of causality — a result is an observation, not
 * a conclusion. */
import type { Experiment } from './experiments.js';

export const EXPERIMENT_MEASUREMENT_VERSION = 1;
export const EXPERIMENT_MEASUREMENTS_KEPT = 200;
export const EXPERIMENT_MEASUREMENT_ID_MAX = 80;
export const MEASUREMENT_CONFOUNDER_MAX = 200;
export const MEASUREMENT_CONFOUNDERS_MAX = 20;
export const MEASUREMENT_NOTE_MAX = 500;
export const MEASUREMENT_SAMPLE_MAX = 1_000_000_000;
/** Versioned schema note carried by every route. */
export const EXPERIMENT_MEASUREMENT_NOTE = "Des mesures d'expérience versionnées (experiment-measurement-v1) : avant/après, holdout ou A/B sont des dessins déclarés explicitement ; la taille d'échantillon requise est calculée (approximation normale à deux proportions) et rapportée, jamais devinée ; les facteurs de confusion sont déclarés ; l'incertitude est déclarée avec ses bornes, jamais masquée ; aucune comparaison temporelle simple n'est jamais présentée comme une preuve de causalité et aucun résultat projeté n'est jamais représenté comme une performance mesurée.";

/** The declared measurement designs of the specification. */
export const EXPERIMENT_DESIGNS = ['before-after', 'holdout', 'ab'] as const;
export type ExperimentDesign = typeof EXPERIMENT_DESIGNS[number];

const Z_ALPHA = 1.959964; // two-sided 5%
const Z_POWER = 0.841621; // 80% power

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const bounded = (value: unknown, max: number): string => text(value).slice(0, max);
const shortId = (value: unknown, label: string, max = EXPERIMENT_MEASUREMENT_ID_MAX): string => {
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
const finiteOf = (value: unknown, label: string): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) throw new Error(label);
  return parsed;
};
/** A real calendar date (YYYY-MM-DD), never an invented one. */
const dateOf = (value: unknown, label: string): string => {
  const date = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(label);
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) throw new Error(label);
  return date;
};

/** The required sample size for a two-proportion comparison, computed with
 * the standard normal approximation (two-sided 5%, 80% power, equal
 * groups): the answer is math on declared inputs, never a guess, and the
 * method is carried with the result. */
export interface RequiredSampleSize {
  version: number;
  perGroup: number;
  total: number;
  method: string;
}

export function requiredSampleSize(baselineRate: unknown, mdeRate: unknown): RequiredSampleSize {
  const p1 = finiteOf(baselineRate, 'Taux de base requis (proportion strictement comprise entre 0 et 1).');
  if (p1 <= 0 || p1 >= 1) throw new Error('Taux de base requis (proportion strictement comprise entre 0 et 1).');
  const d = finiteOf(mdeRate, 'Effet minimal détectable requis (variation absolue non nulle).');
  if (d === 0) throw new Error('Effet minimal détectable requis (variation absolue non nulle).');
  const p2 = p1 + d;
  if (p2 <= 0 || p2 >= 1) throw new Error('Taux résultant invalide : le taux de base plus l’effet doit rester strictement entre 0 et 1.');
  const pBar = (p1 + p2) / 2;
  const numerator = Z_ALPHA * Math.sqrt(2 * pBar * (1 - pBar)) + Z_POWER * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
  const perGroup = Math.ceil((numerator * numerator) / (d * d));
  return {
    version: EXPERIMENT_MEASUREMENT_VERSION,
    perGroup,
    total: 2 * perGroup,
    method: 'approximation normale à deux proportions (alpha 5 % bilatéral, puissance 80 %, groupes égaux)',
  };
}

/** One declared measurement plan: the design, the exposure split it needs,
 * the declared baseline and minimum detectable effect, the declared sample
 * size with the computed requirement reported next to it, and the
 * confounders that could explain a movement. The KPI always comes from the
 * experiment, never from the client. */
export interface MeasurementPlan {
  id: string;
  experimentId: string;
  design: ExperimentDesign;
  kpi: string;
  /** Percentage exposed, required for holdout and A/B; null for before/after. */
  exposureSplit: number | null;
  baselineRate: number;
  mdeRate: number;
  sampleSize: number;
  requiredPerGroup: number;
  requiredTotal: number;
  sampleSizeAdequate: boolean;
  confounders: string[];
  note: string;
  createdBy: string;
  createdAt: string;
}

export interface MeasurementPlanInput {
  id?: unknown;
  experimentId?: unknown;
  design?: unknown;
  exposureSplit?: unknown;
  baselineRate?: unknown;
  mdeRate?: unknown;
  sampleSize?: unknown;
  confounders?: unknown;
  note?: unknown;
}

export function validateMeasurementPlan(input: MeasurementPlanInput, experiment: Experiment, createdBy: unknown, at: string): MeasurementPlan {
  const id = shortId(input?.id, 'Identifiant de plan de mesure requis');
  const experimentId = text(input?.experimentId);
  if (!experimentId || experimentId !== experiment.id) throw new Error("Expérience incohérente : l'identifiant d'expérience doit correspondre à l'expérience enregistrée.");
  if (experiment.status !== 'approved') throw new Error('Expérience non approuvée : seules les expériences approuvées peuvent être mesurées.');
  const design = text(input?.design) as ExperimentDesign;
  if (!EXPERIMENT_DESIGNS.includes(design)) throw new Error('Dessin de mesure requis (before-after, holdout ou ab).');
  /** Exposure split discipline: a holdout or A/B declares how much of the
   * cohort is exposed; a before/after declares none — an incoherent split
   * is refused, never ignored. */
  let exposureSplit: number | null = null;
  if (design === 'before-after') {
    const declared = input?.exposureSplit;
    if (declared !== undefined && declared !== null && String(declared).trim() !== '') throw new Error('Un dessin avant/après ne déclare pas de répartition d’exposition.');
  } else {
    exposureSplit = intOf(input?.exposureSplit, 1, 99, 'Répartition d’exposition requise pour un dessin holdout ou A/B (1 à 99, pourcentage exposé).');
  }
  const required = requiredSampleSize(input?.baselineRate, input?.mdeRate);
  const sampleSize = intOf(input?.sampleSize, 1, MEASUREMENT_SAMPLE_MAX, `Taille d'échantillon déclarée requise (entier 1 à ${MEASUREMENT_SAMPLE_MAX}).`);
  /** Declared confounders: what else could explain the movement. At least
   * one must be named — an unexplained comparison is never honest. */
  const rawConfounders = Array.isArray(input?.confounders) ? input.confounders as unknown[] : [];
  const confounders = rawConfounders.map((item) => text(item)).filter((item) => item !== '').map((item) => item.slice(0, MEASUREMENT_CONFOUNDER_MAX));
  if (confounders.length < 1 || confounders.length > MEASUREMENT_CONFOUNDERS_MAX) throw new Error(`Au moins un facteur de confusion déclaré requis (${MEASUREMENT_CONFOUNDERS_MAX} au maximum, ${MEASUREMENT_CONFOUNDER_MAX} caractères chacun).`);
  return {
    id, experimentId, design,
    kpi: experiment.kpi,
    exposureSplit,
    baselineRate: finiteOf(input?.baselineRate, 'Taux de base requis (proportion strictement comprise entre 0 et 1).'),
    mdeRate: finiteOf(input?.mdeRate, 'Effet minimal détectable requis (variation absolue non nulle).'),
    sampleSize,
    requiredPerGroup: required.perGroup,
    requiredTotal: required.total,
    sampleSizeAdequate: sampleSize >= required.total,
    confounders,
    note: bounded(input?.note, MEASUREMENT_NOTE_MAX),
    createdBy: principal(createdBy, 'Créateur'), createdAt: timestamp(at),
  };
}

/** One observed result, reported as declared with its uncertainty bounds:
 * an observation inside the experiment's declared measurement window,
 * never a conclusion — the interval must bracket the observed value, and a
 * window outside the experiment's is refused. */
export interface MeasurementResult {
  id: string;
  planId: string;
  experimentId: string;
  design: ExperimentDesign;
  observed: number;
  ciLower: number;
  ciUpper: number;
  windowStart: string;
  windowEnd: string;
  note: string;
  reportedBy: string;
  reportedAt: string;
}

export interface MeasurementResultInput {
  id?: unknown;
  planId?: unknown;
  observed?: unknown;
  ciLower?: unknown;
  ciUpper?: unknown;
  windowStart?: unknown;
  windowEnd?: unknown;
  note?: unknown;
}

export function validateMeasurementResult(input: MeasurementResultInput, plan: MeasurementPlan, experiment: Experiment, reportedBy: unknown, at: string): MeasurementResult {
  const id = shortId(input?.id, 'Identifiant de résultat de mesure requis');
  const planId = text(input?.planId);
  if (!planId || planId !== plan.id) throw new Error("Plan de mesure incohérent : l'identifiant de plan doit correspondre au plan enregistré.");
  if (plan.experimentId !== experiment.id) throw new Error('Expérience incohérente avec le plan de mesure.');
  const observed = finiteOf(input?.observed, 'Valeur observée requise (nombre).');
  const ciLower = finiteOf(input?.ciLower, 'Borne inférieure d’incertitude requise (nombre).');
  const ciUpper = finiteOf(input?.ciUpper, 'Borne supérieure d’incertitude requise (nombre).');
  if (!(ciLower <= observed && observed <= ciUpper)) throw new Error("L'intervalle d'incertitude déclaré doit encadrer la valeur observée.");
  const windowStart = dateOf(input?.windowStart, 'Début de fenêtre d’observation requis (date réelle AAAA-MM-JJ).');
  const windowEnd = dateOf(input?.windowEnd, 'Fin de fenêtre d’observation requise (date réelle AAAA-MM-JJ).');
  if (Date.parse(windowEnd) <= Date.parse(windowStart)) throw new Error('La fenêtre d’observation doit finir après son début.');
  if (windowStart < experiment.windowStart || windowEnd > experiment.windowEnd) throw new Error("La fenêtre d'observation doit être comprise dans la fenêtre de mesure déclarée de l'expérience.");
  return {
    id, planId, experimentId: plan.experimentId, design: plan.design,
    observed, ciLower, ciUpper, windowStart, windowEnd,
    note: bounded(input?.note, MEASUREMENT_NOTE_MAX),
    reportedBy: principal(reportedBy, 'Rapporteur'), reportedAt: timestamp(at),
  };
}

/** Versioned counters; never a success rate — the summary states how many
 * plans exist per design, how many carry a sample size at least equal to
 * the computed requirement, and how many results were reported, nothing
 * more. */
export interface MeasurementSummary {
  version: number;
  plans: number;
  byDesign: Record<ExperimentDesign, number>;
  adequatePlans: number;
  results: number;
}

export function measurementSummary(plans: MeasurementPlan[], results: MeasurementResult[]): MeasurementSummary {
  const byDesign = Object.fromEntries(EXPERIMENT_DESIGNS.map((design) => [design, 0])) as Record<ExperimentDesign, number>;
  for (const plan of plans) {
    if (!(plan.design in byDesign)) throw new Error('Dessin de mesure inconnu.');
    byDesign[plan.design] += 1;
  }
  return {
    version: EXPERIMENT_MEASUREMENT_VERSION,
    plans: plans.length,
    byDesign,
    adequatePlans: plans.filter((plan) => plan.sampleSizeAdequate).length,
    results: results.length,
  };
}
