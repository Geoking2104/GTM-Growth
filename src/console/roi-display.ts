/** G07.03 — Growth ROI Studio: the display of a computed scenario and
 * of a computed set. The monthly and the annual tables share the same
 * declared calculation contract as the chart: no figure is
 * recomputed or invented here — every reported value comes from the
 * computed monthly table, the declared costs of the scenario (the
 * recurring monthly cost and the one-time cost paid in the first
 * month) and the computation's own return on investment and payback
 * month. The cumulative investment follows the declared costs; the
 * return on investment stays undefined at zero cost and the payback
 * month is only ever the one the computation reached inside the
 * declared horizon, never extrapolated. Every row carries its
 * period label, monthly or annual, and no projected result is ever
 * represented as measured performance. This module builds display
 * structures over an existing computation: it never fetches, executes
 * or stores anything. */
import { ROI_SET_KINDS, type RoiComputation, type RoiScenario, type RoiScenarioSet, type RoiSetComputation, type RoiSetKind } from './roi-scenarios.js';

/** Versioned schema note carried by every display. */
export const ROI_DISPLAY_VERSION = 1;

/** The labeled periods of the display: a row is either monthly or
 * annual, never unlabeled and never mixed. */
export const ROI_DISPLAY_PERIODS = ['mensuel', 'annuel'] as const;
export type RoiDisplayPeriod = typeof ROI_DISPLAY_PERIODS[number];

export const ROI_DISPLAY_NOTE = "Un affichage versionné (roi-display-v1) des scénarios calculés : le tableau mensuel et le tableau annuel partagent le même contrat de calcul déclaré, aucune figure n'y est recalculée ni inventée ; l'investissement cumulé suit les coûts déclarés (coût mensuel récurrent et coût unique payé au premier mois) ; le retour sur investissement reste indéfini à coût nul et le mois de retour sur investissement n'est jamais extrapolé au-delà de l'horizon déclaré ; chaque ligne porte son étiquette de période, mensuelle ou annuelle ; aucun résultat projeté n'est jamais représenté comme une performance mesurée.";

/** One display row: the labeled period (monthly or annual), the
 * bounded month range it covers and the figures it reports — all
 * carried from the shared computation, plus the cumulative
 * investment of the declared costs up to the end of the row. */
export interface RoiDisplayRow {
  period: RoiDisplayPeriod;
  label: string;
  fromMonth: number;
  toMonth: number;
  incrementalConversions: number;
  incrementalRevenue: number;
  incrementalContribution: number;
  netContribution: number;
  cumulativeInvestment: number;
  cumulativeNet: number;
}

/** The display of one computed scenario: the monthly table, the
 * annual table and the headline facts, every figure shared with the
 * computation — the same contract, the same numbers, the same
 * currency and the same horizon. */
export interface RoiDisplay {
  version: number;
  note: string;
  currency: string;
  periods: RoiDisplayPeriod[];
  horizonMonths: number;
  monthly: RoiDisplayRow[];
  annual: RoiDisplayRow[];
  roi: number | null;
  paybackMonth: number | null;
  cumulativeInvestment: number;
  cumulativeNet: number;
  method: string;
}

/** The display of a computed set: one labeled display per named
 * scenario — conservative, base and optimistic — each sharing its own
 * computation, never a winner, never a ranking. */
export interface RoiSetDisplay {
  version: number;
  note: string;
  currency: string;
  horizonMonths: number;
  scenarios: Array<{ kind: RoiSetKind; label: string; display: RoiDisplay }>;
}

const round = (value: number): number => Math.round(value * 100) / 100;

const ROI_SET_KIND_LABELS: Record<RoiSetKind, string> = {
  conservative: 'conservateur',
  base: 'de base',
  optimistic: 'optimiste',
};

/** The display never mixes a scenario with another scenario's
 * computation: the shared calculation contract must answer for the
 * exact declared scenario, same currency and same horizon — anything
 * else is refused, never silently displayed. */
function shareComputation(scenario: RoiScenario, computed: RoiComputation, what: string): void {
  if (computed.currency !== scenario.currency || computed.horizonMonths !== scenario.horizonMonths) {
    throw new Error(`Affichage impossible : le calcul partagé doit être celui ${what} (même devise, même horizon), jamais un autre calcul.`);
  }
}

/** The display of one computed scenario. The monthly rows carry the
 * computed figures unchanged and the cumulative investment of the
 * declared costs up to each month; the annual rows aggregate the
 * monthly rows over twelve-month years, labeled and bounded by the
 * declared horizon — their sums add up to the monthly sums exactly,
 * and their cumulative figures are the ones of their last month. */
export function buildRoiDisplay(scenario: RoiScenario, computed: RoiComputation): RoiDisplay {
  shareComputation(scenario, computed, 'du scénario déclaré');
  const monthlyCost = scenario.inputs.monthlyCost.value;
  const oneTimeCost = scenario.inputs.oneTimeCost.value;
  const monthly: RoiDisplayRow[] = computed.monthly.map((month) => ({
    period: 'mensuel',
    label: `mois ${month.month}`,
    fromMonth: month.month,
    toMonth: month.month,
    incrementalConversions: month.incrementalConversions,
    incrementalRevenue: month.incrementalRevenue,
    incrementalContribution: month.incrementalContribution,
    netContribution: month.netContribution,
    cumulativeInvestment: round(month.month * monthlyCost + oneTimeCost),
    cumulativeNet: month.cumulativeNet,
  }));
  const annual: RoiDisplayRow[] = [];
  for (let year = 1; (year - 1) * 12 < scenario.horizonMonths; year++) {
    const fromMonth = (year - 1) * 12 + 1;
    const toMonth = Math.min(year * 12, scenario.horizonMonths);
    const rows = monthly.filter((row) => row.fromMonth >= fromMonth && row.toMonth <= toMonth);
    const last = rows[rows.length - 1];
    if (!last) throw new Error('Ligne annuelle impossible : chaque année déclarée contient au moins un mois calculé, jamais une année vide.');
    const sumOf = (pick: (row: RoiDisplayRow) => number): number => round(rows.reduce((total, row) => total + pick(row), 0));
    annual.push({
      period: 'annuel',
      label: `année ${year}`,
      fromMonth,
      toMonth,
      incrementalConversions: sumOf((row) => row.incrementalConversions),
      incrementalRevenue: sumOf((row) => row.incrementalRevenue),
      incrementalContribution: sumOf((row) => row.incrementalContribution),
      netContribution: sumOf((row) => row.netContribution),
      cumulativeInvestment: last.cumulativeInvestment,
      cumulativeNet: last.cumulativeNet,
    });
  }
  const lastMonthly = monthly[monthly.length - 1];
  if (!lastMonthly) throw new Error('Affichage impossible : un horizon déclaré contient au moins un mois calculé.');
  return {
    version: ROI_DISPLAY_VERSION,
    note: ROI_DISPLAY_NOTE,
    currency: computed.currency,
    periods: [...ROI_DISPLAY_PERIODS],
    horizonMonths: computed.horizonMonths,
    monthly,
    annual,
    roi: computed.totals.roi,
    paybackMonth: computed.paybackMonth,
    cumulativeInvestment: lastMonthly.cumulativeInvestment,
    cumulativeNet: lastMonthly.cumulativeNet,
    method: computed.method,
  };
}

/** The display of a computed set: exactly one labeled display per
 * named scenario of the set, each built from its own declared
 * scenario and its own computation — the facts per label, never a
 * winner and never a ranking. */
export function buildRoiSetDisplay(set: RoiScenarioSet, computedSet: RoiSetComputation): RoiSetDisplay {
  if (computedSet.currency !== set.currency || computedSet.horizonMonths !== set.horizonMonths) {
    throw new Error('Affichage impossible : le calcul partagé doit être celui du jeu déclaré (même devise, même horizon), jamais un autre calcul.');
  }
  const scenarios = ROI_SET_KINDS.map((kind) => {
    const declared = set.scenarios.find((item) => item.kind === kind);
    if (!declared) throw new Error('Scénario absent du jeu de scénarios : chaque scénario déclaré est affiché, jamais silencieusement omis.');
    const computed = computedSet.scenarios.find((item) => item.kind === kind);
    if (!computed) throw new Error('Calcul absent du jeu de scénarios : chaque scénario calculé est affiché, jamais silencieusement omis.');
    return { kind, label: ROI_SET_KIND_LABELS[kind], display: buildRoiDisplay(declared.scenario, computed.computed) };
  });
  return {
    version: ROI_DISPLAY_VERSION,
    note: ROI_DISPLAY_NOTE,
    currency: set.currency,
    horizonMonths: set.horizonMonths,
    scenarios,
  };
}
