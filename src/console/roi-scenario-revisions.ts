/** G07.04 — Growth ROI Studio: saving versioned scenarios. A saved
 * scenario is an immutable revision: it is never modified after the
 * fact, a change is a new revision of the same declared scenario,
 * never a rewrite of the recorded one. Comparing assumptions reports
 * the declared differences between two revisions of the same
 * scenario — the facts, never a silent reconciliation and never a
 * winner. Exporting to reports reproduces the numbers from the
 * immutable revision (reproducible, never recomputed differently) and
 * carries the disclaimer: a projection of declared assumptions is
 * never a measured performance and no improvement is ever guaranteed.
 * Saving is an authenticated member's declaration, signed by that
 * member; the public calculator stays anonymous and saves nothing.
 * This module validates, compares and builds: it never fetches,
 * executes or stores anything, and no projected result is ever
 * represented as measured performance. */
import { validateRoiScenario, computeRoi, type RoiScenario } from './roi-scenarios.js';
import { buildRoiDisplay, type RoiDisplay } from './roi-display.js';

export const ROI_REVISIONS_VERSION = 1;
export const ROI_REVISIONS_KEPT = 200;
export const ROI_REVISION_ID_MAX = 80;
/** Versioned schema note carried by every route. */
export const ROI_REVISIONS_NOTE = "Des révisions de scénario versionnées (roi-scenario-revisions-v1) : chaque révision enregistrée est immuable, une modification est une nouvelle révision, jamais une réécriture au même identifiant ; la comparaison rapporte les différences déclarées entre deux révisions d'un même scénario, jamais une réconciliation silencieuse ; l'export reproduit les nombres depuis la révision immuable et porte l'avertissement du rapport ; aucune amélioration n'est garantie et aucun résultat projeté n'est jamais représenté comme une performance mesurée.";
/** The disclaimer carried by every exported report: reproducible
 * numbers, declared assumptions, never a measured performance. */
export const ROI_REPORT_DISCLAIMER = "Avertissement du rapport : les nombres de ce rapport sont reproductibles depuis la révision immuable du scénario déclaré (chaque intrant déclare sa provenance et son étiquette observée ou supposée) ; une projection d'hypothèses déclarées n'est jamais une performance mesurée, aucune amélioration n'est garantie et aucune recommandation n'y est formulée.";

/** The declared assumption keys compared between two revisions: the
 * scenario-level declarations and every editable input with its
 * provenance and its observed or assumed label. */
export const ROI_COMPARED_KEYS = ['currency', 'horizonMonths', 'rampMonths', 'baselineVisits', 'trafficUplift', 'conversionRate', 'averageOrderValue', 'contributionMargin', 'monthlyCost', 'oneTimeCost'] as const;

export interface RoiScenarioRevisionInput {
  id?: unknown;
  scenarioId?: unknown;
  scenario?: unknown;
}

/** One saved revision of one declared scenario, as validated before
 * the store assigns the immutable revision number: the member's
 * signed data-backed scenario, under a caller-declared revision id
 * and a scenario id that groups the revisions of the same declared
 * scenario. */
export interface RoiScenarioRevisionDraft {
  id: string;
  scenarioId: string;
  scenario: RoiScenario;
  savedBy: string;
  savedAt: string;
}

/** The immutable record: the draft plus the revision number the store
 * assigns — the next one of its scenario, never reused, never
 * rewritten. */
export interface RoiScenarioRevision extends RoiScenarioRevisionDraft {
  revision: number;
}

/** One declared difference between two revisions: the older value, the
 * newer value and whether the declaration changed — the facts, never
 * a judgment and never a recommended direction. */
export interface RoiAssumptionDiff {
  key: string;
  older: unknown;
  newer: unknown;
  changed: boolean;
}

/** The comparison of the assumptions of two revisions of the same
 * declared scenario: every compared key with its two declared values,
 * changed or unchanged — never a winner and never a reconciliation. */
export interface RoiRevisionComparison {
  version: number;
  scenarioId: string;
  from: { id: string; revision: number; savedBy: string; savedAt: string };
  to: { id: string; revision: number; savedBy: string; savedAt: string };
  assumptions: RoiAssumptionDiff[];
}

/** The exported report of one immutable revision: the revision
 * header, the declared scenario with every input's provenance, the
 * headline facts carried from the shared computation, the labeled
 * monthly and annual tables of G07.03 and the disclaimer —
 * reproducible numbers, never a measured performance. */
export interface RoiScenarioReport {
  version: number;
  kind: 'report';
  disclaimer: string;
  note: string;
  revision: { id: string; scenarioId: string; revision: number; savedBy: string; savedAt: string };
  scenario: RoiScenario;
  facts: { currency: string; horizonMonths: number; roi: number | null; paybackMonth: number | null; netContribution: number; growthCost: number; cumulativeInvestment: number; cumulativeNet: number };
  display: RoiDisplay;
  method: string;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const shortId = (value: unknown, label: string): string => {
  const id = text(value);
  if (!new RegExp(`^[a-zA-Z0-9_-]{1,${ROI_REVISION_ID_MAX}}$`).test(id)) throw new Error(`${label} (${ROI_REVISION_ID_MAX} caractères au maximum).`);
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

/** A revision saves a member's declared scenario: the mode is fixed to
 * data-backed (the public calculator is anonymous by design and saves
 * nothing), the scenario is fully validated against the G07.01
 * contract and signed by the saving member, and the revision
 * identifies both the record (its id, never reused) and the declared
 * scenario it belongs to (its scenarioId, grouping the revisions of
 * the same question). */
export function validateScenarioRevision(input: RoiScenarioRevisionInput, savedBy: unknown, at: string): RoiScenarioRevisionDraft {
  const id = shortId(input?.id, 'Identifiant de révision requis');
  const scenarioId = shortId(input?.scenarioId, 'Identifiant de scénario requis');
  const raw = input?.scenario;
  if (raw === undefined || raw === null) throw new Error('Scénario requis : une révision enregistre un scénario déclaré complet, jamais un identifiant seul.');
  return {
    id,
    scenarioId,
    scenario: validateRoiScenario(raw, 'data-backed', savedBy, at),
    savedBy: principal(savedBy, 'Déclarant'),
    savedAt: timestamp(at),
  };
}

const same = (older: unknown, newer: unknown): boolean => JSON.stringify(older) === JSON.stringify(newer);

/** The comparison of the assumptions of two revisions of the same
 * declared scenario: every compared key reports its older declared
 * value, its newer declared value and whether it changed — the facts
 * of the declaration, never a winner, never a recommended direction
 * and never a silent reconciliation of the two revisions. */
export function compareScenarioRevisions(from: RoiScenarioRevision, to: RoiScenarioRevision): RoiRevisionComparison {
  if (from.scenarioId !== to.scenarioId) throw new Error('Comparaison impossible : deux révisions du même scénario déclaré se comparent, jamais deux scénarios différents.');
  if (from.id === to.id) throw new Error('Comparaison impossible : deux révisions distinctes se comparent, jamais une révision avec elle-même.');
  const scalar = (key: 'currency' | 'horizonMonths' | 'rampMonths'): RoiAssumptionDiff => ({
    key,
    older: from.scenario[key],
    newer: to.scenario[key],
    changed: from.scenario[key] !== to.scenario[key],
  });
  const inputKey = (key: Exclude<(typeof ROI_COMPARED_KEYS)[number], 'currency' | 'horizonMonths' | 'rampMonths'>): RoiAssumptionDiff => ({
    key,
    older: from.scenario.inputs[key],
    newer: to.scenario.inputs[key],
    changed: !same(from.scenario.inputs[key], to.scenario.inputs[key]),
  });
  return {
    version: ROI_REVISIONS_VERSION,
    scenarioId: from.scenarioId,
    from: { id: from.id, revision: from.revision, savedBy: from.savedBy, savedAt: from.savedAt },
    to: { id: to.id, revision: to.revision, savedBy: to.savedBy, savedAt: to.savedAt },
    assumptions: [scalar('currency'), scalar('horizonMonths'), scalar('rampMonths'), ...['baselineVisits', 'trafficUplift', 'conversionRate', 'averageOrderValue', 'contributionMargin', 'monthlyCost', 'oneTimeCost'].map(inputKey)],
  };
}

/** The exported report of one immutable revision: the numbers are
 * reproduced from the recorded scenario — the same shared contract,
 * the same deterministic rounding, identically on every export — and
 * the report carries its disclaimer: a projection of declared
 * assumptions is never a measured performance and no improvement is
 * ever guaranteed. */
export function buildScenarioReport(revision: RoiScenarioRevision): RoiScenarioReport {
  const computed = computeRoi(revision.scenario);
  const display = buildRoiDisplay(revision.scenario, computed);
  return {
    version: ROI_REVISIONS_VERSION,
    kind: 'report',
    disclaimer: ROI_REPORT_DISCLAIMER,
    note: ROI_REVISIONS_NOTE,
    revision: { id: revision.id, scenarioId: revision.scenarioId, revision: revision.revision, savedBy: revision.savedBy, savedAt: revision.savedAt },
    scenario: revision.scenario,
    facts: {
      currency: computed.currency,
      horizonMonths: computed.horizonMonths,
      roi: computed.totals.roi,
      paybackMonth: computed.paybackMonth,
      netContribution: computed.totals.netContribution,
      growthCost: computed.totals.growthCost,
      cumulativeInvestment: display.cumulativeInvestment,
      cumulativeNet: display.cumulativeNet,
    },
    display,
    method: computed.method,
  };
}
