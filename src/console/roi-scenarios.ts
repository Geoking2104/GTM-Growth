/** G07.01 — Growth ROI Studio: a public scenario calculator and an
 * authenticated data-backed mode, over editable inputs that each
 * declare their provenance, one currency per scenario (never mixed)
 * and whether they are observed or assumed. The computation follows
 * the declared monthly ecommerce contract of the specification:
 * incremental visits from the baseline by the traffic uplift (scaled
 * by the adoption ramp), conversions from the conversion rate, revenue
 * from the average order value, contribution from the margin, net
 * contribution after the recurring cost, cumulative net less the
 * one-time cost, payback when the cumulative net first reaches zero
 * and a return on investment that is undefined at zero cost — never
 * invented. The public mode only ever accepts assumed inputs: an
 * observed value requires the authenticated mode, backed by the
 * tenant's own recorded data. This module computes and validates: it
 * never fetches, executes or stores anything, and no projected result
 * is ever represented as measured performance. */
export const ROI_SCENARIO_VERSION = 1;
export const ROI_PROVENANCE_MAX = 300;
export const ROI_VALUE_MAX = 1_000_000_000;
export const ROI_UPLIFT_MAX = 10;
export const ROI_HORIZON_MAX_MONTHS = 36;
export const ROI_RAMP_MAX_MONTHS = 12;
/** Versioned schema note carried by every route. */
export const ROI_SCENARIO_NOTE = "Des scénarios de retour sur investissement versionnés (roi-scenarios-v1) : chaque intrant modifiable déclare sa provenance et son étiquette observée ou supposée, dans une seule devise par scénario, jamais mélangée ; le calcul suit le contrat mensuel déclaré (visites incrémentaires, conversions, revenu, contribution, net cumulé et mois de retour sur investissement, indéfini à coût nul) ; le mode public n'accepte que des intrants supposés, une valeur observée exige le mode authentifié adossé aux données du tenant ; aucun résultat projeté n'est jamais représenté comme une performance mesurée.";

/** The declared input kinds of the specification: a value is either
 * observed (it comes from recorded data) or assumed (it is a declared
 * hypothesis) — never both and never neither. */
export const ROI_INPUT_KINDS = ['observed', 'assumed'] as const;
export type RoiInputKind = typeof ROI_INPUT_KINDS[number];

/** The declared modes of the specification: the public calculator
 * works on assumed inputs alone; the data-backed mode is an
 * authenticated member's calculation where observed inputs refer to
 * the tenant's own recorded data. */
export const ROI_MODES = ['public', 'data-backed'] as const;
export type RoiMode = typeof ROI_MODES[number];

export interface RoiInput {
  value: number;
  provenance: string;
  kind: RoiInputKind;
}

export interface RoiScenarioInput {
  currency?: unknown;
  horizonMonths?: unknown;
  rampMonths?: unknown;
  baselineVisits?: unknown;
  trafficUplift?: unknown;
  conversionRate?: unknown;
  averageOrderValue?: unknown;
  contributionMargin?: unknown;
  monthlyCost?: unknown;
  oneTimeCost?: unknown;
}

/** One declared scenario: the editable inputs with their provenance
 * and kind, in one currency, over a monthly period — the public mode
 * is anonymous by design, the data-backed mode is signed by the
 * workspace member who declared it. */
export interface RoiScenario {
  version: number;
  mode: RoiMode;
  currency: string;
  period: 'monthly';
  horizonMonths: number;
  rampMonths: number;
  inputs: {
    baselineVisits: RoiInput;
    trafficUplift: RoiInput;
    conversionRate: RoiInput;
    averageOrderValue: RoiInput;
    contributionMargin: RoiInput;
    monthlyCost: RoiInput;
    oneTimeCost: RoiInput;
  };
  declaredBy: string | null;
  declaredAt: string;
}

export interface RoiMonth {
  month: number;
  incrementalVisits: number;
  incrementalConversions: number;
  incrementalRevenue: number;
  incrementalContribution: number;
  netContribution: number;
  cumulativeNet: number;
}

export interface RoiTotals {
  incrementalVisits: number;
  incrementalConversions: number;
  incrementalRevenue: number;
  incrementalContribution: number;
  netContribution: number;
  growthCost: number;
  roi: number | null;
}

/** The computed scenario: every reported figure comes from the
 * declared contract, rounded deterministically so that the monthly
 * table and the totals add up exactly — reproducible numbers, never
 * guessed. The payback month is reported only when the cumulative
 * net reaches zero inside the horizon, never extrapolated. */
export interface RoiComputation {
  version: number;
  currency: string;
  period: 'monthly';
  horizonMonths: number;
  monthly: RoiMonth[];
  totals: RoiTotals;
  paybackMonth: number | null;
  method: string;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const timestamp = (at: unknown): string => {
  if (typeof at !== 'string' || Number.isNaN(Date.parse(at)) || new Date(at).toISOString() !== at) throw new Error('Horodatage ISO (UTC) requis.');
  return at;
};

const principal = (value: unknown, label: string): string => {
  const actor = text(value);
  if (!actor || actor.length > 200) throw new Error(`${label} requis (200 caractères au maximum).`);
  return actor;
};

/** One editable input: a finite value inside its declared bounds, a
 * written provenance (where the value comes from, never invented) and
 * a declared kind — observed or assumed, never defaulted. */
function validateRoiInput(input: unknown, min: number, max: number, valueMessage: string, provenanceLabel: string): RoiInput {
  const raw = (input ?? {}) as Record<string, unknown>;
  const value = typeof raw.value === 'number' ? raw.value : Number(raw.value);
  if (!Number.isFinite(value) || value < min || value > max) throw new Error(valueMessage);
  const provenance = text(raw.provenance);
  if (!provenance || provenance.length > ROI_PROVENANCE_MAX) throw new Error(`Provenance requise pour ${provenanceLabel} (${ROI_PROVENANCE_MAX} caractères au maximum).`);
  const kind = text(raw.kind) as RoiInputKind;
  if (!ROI_INPUT_KINDS.includes(kind)) throw new Error(`Étiquette d'intrant requise pour ${provenanceLabel} (observed ou assumed).`);
  return { value, provenance: provenance.slice(0, ROI_PROVENANCE_MAX), kind };
}

/** A declared scenario: the mode is fixed by the calling route (the
 * public route can only ever produce public scenarios), the currency
 * is one three-letter code for the whole scenario — never mixed — and
 * every editable input carries its provenance and its observed or
 * assumed label. In the public mode an observed input is refused: an
 * observed value requires the authenticated mode, backed by the
 * tenant's own recorded data. The data-backed mode is signed by the
 * declaring member; the public mode is anonymous by design. */
export function validateRoiScenario(input: RoiScenarioInput, mode: RoiMode, declaredBy: unknown, at: string): RoiScenario {
  const declaredMode = text(mode) as RoiMode;
  if (!ROI_MODES.includes(declaredMode)) throw new Error('Mode de scénario requis (public ou data-backed).');
  const currency = text(input?.currency);
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Devise requise (3 lettres, ex. EUR).');
  const horizonRaw = input?.horizonMonths;
  const horizonMonths = typeof horizonRaw === 'number' ? horizonRaw : Number(horizonRaw);
  if (!Number.isSafeInteger(horizonMonths) || horizonMonths < 1 || horizonMonths > ROI_HORIZON_MAX_MONTHS) throw new Error(`Horizon de scénario requis en mois entiers (1 à ${ROI_HORIZON_MAX_MONTHS}).`);
  const rampRaw = input?.rampMonths;
  const rampMonths = typeof rampRaw === 'number' ? rampRaw : Number(rampRaw);
  if (!Number.isSafeInteger(rampMonths) || rampMonths < 0 || rampMonths > ROI_RAMP_MAX_MONTHS) throw new Error(`Rampe d'adoption requise en mois entiers (0 à ${ROI_RAMP_MAX_MONTHS}).`);
  const inputs = {
    baselineVisits: validateRoiInput(input?.baselineVisits, 0, ROI_VALUE_MAX, `Visites mensuelles de base requises (nombre fini entre 0 et ${ROI_VALUE_MAX}).`, 'les visites mensuelles de base'),
    trafficUplift: validateRoiInput(input?.trafficUplift, 0, ROI_UPLIFT_MAX, `Fraction d'augmentation de trafic requise (entre 0 et ${ROI_UPLIFT_MAX}).`, "la fraction d'augmentation de trafic"),
    conversionRate: validateRoiInput(input?.conversionRate, 0, 1, 'Taux de conversion requis (proportion entre 0 et 1).', 'le taux de conversion'),
    averageOrderValue: validateRoiInput(input?.averageOrderValue, 0, ROI_VALUE_MAX, `Panier moyen requis (nombre fini entre 0 et ${ROI_VALUE_MAX}).`, 'le panier moyen'),
    contributionMargin: validateRoiInput(input?.contributionMargin, -1, 1, 'Marge de contribution requise (proportion entre -1 et 1, une marge négative est un scénario déclaré).', 'la marge de contribution'),
    monthlyCost: validateRoiInput(input?.monthlyCost, 0, ROI_VALUE_MAX, `Coût mensuel de croissance requis (nombre fini entre 0 et ${ROI_VALUE_MAX}).`, 'le coût mensuel de croissance'),
    oneTimeCost: validateRoiInput(input?.oneTimeCost, 0, ROI_VALUE_MAX, `Coût unique requis (nombre fini entre 0 et ${ROI_VALUE_MAX}).`, 'le coût unique'),
  };
  if (declaredMode === 'public') {
    for (const value of Object.values(inputs)) {
      if (value.kind === 'observed') throw new Error("Intrant observé refusé en mode public : une valeur observée exige le mode authentifié adossé aux données du tenant.");
    }
  }
  return {
    version: ROI_SCENARIO_VERSION,
    mode: declaredMode,
    currency,
    period: 'monthly',
    horizonMonths,
    rampMonths,
    inputs,
    declaredBy: declaredMode === 'data-backed' ? principal(declaredBy, 'Déclarant') : null,
    declaredAt: timestamp(at),
  };
}

/** The declared monthly ecommerce contract of the specification,
 * applied month by month: the traffic uplift scales linearly over the
 * adoption ramp (immediate when no ramp is declared), the one-time
 * cost is paid in the first month, the payback month is the first
 * month the cumulative net reaches zero inside the horizon (never
 * extrapolated), and the return on investment is undefined at zero
 * total cost — null, never zero and never an invented value. Every
 * figure is rounded to two decimals so the monthly table and the
 * totals add up exactly: reproducible numbers. */
export const ROI_CONTRACT = "Contrat mensuel déclaré : visites incrémentaires = visites de base × fraction d'augmentation × rampe d'adoption ; conversions = visites incrémentaires × taux de conversion ; revenu = conversions × panier moyen ; contribution = revenu × marge de contribution ; net = contribution − coût mensuel ; net cumulé diminué du coût unique au premier mois ; retour sur investissement = net total / coût total, indéfini à coût nul.";

export function computeRoi(scenario: RoiScenario): RoiComputation {
  const round = (value: number): number => Math.round(value * 100) / 100;
  const { inputs, horizonMonths, rampMonths, currency } = scenario;
  const monthly: RoiMonth[] = [];
  let cumulative = 0;
  let paybackMonth: number | null = null;
  for (let month = 1; month <= horizonMonths; month++) {
    const ramp = rampMonths > 0 ? Math.min(month, rampMonths) / rampMonths : 1;
    const incrementalVisits = inputs.baselineVisits.value * inputs.trafficUplift.value * ramp;
    const incrementalConversions = incrementalVisits * inputs.conversionRate.value;
    const incrementalRevenue = incrementalConversions * inputs.averageOrderValue.value;
    const incrementalContribution = incrementalRevenue * inputs.contributionMargin.value;
    const netContribution = incrementalContribution - inputs.monthlyCost.value;
    cumulative += netContribution - (month === 1 ? inputs.oneTimeCost.value : 0);
    if (paybackMonth === null && cumulative >= 0) paybackMonth = month;
    monthly.push({
      month,
      incrementalVisits: round(incrementalVisits),
      incrementalConversions: round(incrementalConversions),
      incrementalRevenue: round(incrementalRevenue),
      incrementalContribution: round(incrementalContribution),
      netContribution: round(netContribution),
      cumulativeNet: round(cumulative),
    });
  }
  const sumOf = (pick: (month: RoiMonth) => number): number => round(monthly.reduce((total, month) => total + pick(month), 0));
  const netContribution = sumOf((month) => month.netContribution);
  const growthCost = round(inputs.monthlyCost.value * horizonMonths + inputs.oneTimeCost.value);
  const roi = growthCost === 0 ? null : round(round(netContribution / growthCost * 10_000) / 10_000);
  return {
    version: ROI_SCENARIO_VERSION,
    currency,
    period: 'monthly',
    horizonMonths,
    monthly,
    totals: {
      incrementalVisits: sumOf((month) => month.incrementalVisits),
      incrementalConversions: sumOf((month) => month.incrementalConversions),
      incrementalRevenue: sumOf((month) => month.incrementalRevenue),
      incrementalContribution: sumOf((month) => month.incrementalContribution),
      netContribution,
      growthCost,
      roi,
    },
    paybackMonth,
    method: ROI_CONTRACT,
  };
}
