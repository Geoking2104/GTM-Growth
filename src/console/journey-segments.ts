/** G05.04 — Lead qualification, lifecycle segments, pipeline and
 * customer cohorts. Every segment rule is explicit and user-editable:
 * an administrator declares it, corrects it in place and deletes it.
 * Evaluation reads only the tenant's own authorized journey events
 * (G05.01) and explicit identity links (G05.02) — the condition
 * whitelist is closed over observed facts, so no sensitive trait is
 * ever inferred, an anonymous contact stays anonymous and an identity
 * conflict is never merged into a segment that requires resolution.
 * Sources and coverage are always shown: which sources fed the report,
 * how many events carried a contact key and how many could not be
 * evaluated. Nothing is fetched, sent or published from this module. */
import { JOURNEY_EVENT_KINDS, type JourneyEvent, type JourneyEventKind, type JourneyEventSource } from './journey-events.js';
import { resolveIdentity, type IdentityResolution, type JourneyIdentityLink } from './journey-identity.js';

export const JOURNEY_SEGMENTS_VERSION = 1;
export const JOURNEY_SEGMENT_RULES_KEPT = 100;
export const JOURNEY_SEGMENT_NOTE_MAX = 500;
export const JOURNEY_SEGMENT_BASIS_MAX = 300;
export const SEGMENT_RULE_CONDITIONS_MAX = 10;
export const SEGMENT_DAYS_MAX = 3650;
export const SEGMENT_KIND_COUNT_MAX = 10_000;
export const SEGMENT_AMOUNT_MAX = 1_000_000_000_000;
/** Versioned schema note carried by every route. */
export const JOURNEY_SEGMENTS_NOTE = "Des segments de parcours versionnés (journey-segments-v1) : chaque règle est explicite, éditable et déclarée par un administrateur, l'évaluation ne lit que les événements et identités autorisés du tenant, aucun trait sensible n'est inféré, et la source comme la couverture (événements sans contact compris) sont toujours affichées.";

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

/** The four explicit rule families: lead qualification scores nothing,
 * lifecycle segments, pipeline stages and customer cohorts are all
 * declared rules — never an invented default. */
export const SEGMENT_RULE_KINDS = ['qualification', 'lifecycle', 'pipeline', 'cohort'] as const;
export type SegmentRuleKind = typeof SEGMENT_RULE_KINDS[number];

/** The closed condition whitelist: observed journey facts only. There
 * is deliberately no condition on a demographic, an interest or any
 * other inferred trait — an unknown condition type is a refusal. */
export const SEGMENT_CONDITION_TYPES = ['kindCount', 'purchaseTotal', 'resolvedIdentity', 'anonymousContact', 'lastSeenWithinDays', 'firstSeenWithinDays'] as const;
export type SegmentConditionType = typeof SEGMENT_CONDITION_TYPES[number];

export type SegmentCondition =
  | { type: 'kindCount'; kind: JourneyEventKind; min: number }
  | { type: 'purchaseTotal'; currency: string; minorUnits: number }
  | { type: 'resolvedIdentity' }
  | { type: 'anonymousContact' }
  | { type: 'lastSeenWithinDays'; days: number }
  | { type: 'firstSeenWithinDays'; days: number };

export interface SegmentConditionInput {
  type?: unknown;
  kind?: unknown;
  min?: unknown;
  currency?: unknown;
  minorUnits?: unknown;
  days?: unknown;
}

const CONDITION_ERROR = `Type de condition requis (kindCount, purchaseTotal, resolvedIdentity, anonymousContact, lastSeenWithinDays ou firstSeenWithinDays) — aucun trait sensible n'est inféré.`;

export function validateSegmentCondition(input: SegmentConditionInput): SegmentCondition {
  const type = text(input?.type) as SegmentConditionType;
  switch (type) {
    case 'kindCount': {
      const kind = text(input?.kind) as JourneyEventKind;
      if (!JOURNEY_EVENT_KINDS.includes(kind)) throw new Error("Type d'événement requis pour la condition kindCount.");
      const min = intOf(input?.min, 1, SEGMENT_KIND_COUNT_MAX, `Minimum requis pour la condition kindCount (entier 1 à ${SEGMENT_KIND_COUNT_MAX}).`);
      return { type: 'kindCount', kind, min };
    }
    case 'purchaseTotal': {
      const currency = text(input?.currency);
      if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Devise requise pour la condition purchaseTotal (3 lettres, ex. EUR).');
      const minorUnits = intOf(input?.minorUnits, 1, SEGMENT_AMOUNT_MAX, 'Montant en unités mineures requis (entier positif borné).');
      return { type: 'purchaseTotal', currency, minorUnits };
    }
    case 'resolvedIdentity':
      return { type: 'resolvedIdentity' };
    case 'anonymousContact':
      return { type: 'anonymousContact' };
    case 'lastSeenWithinDays': {
      const days = intOf(input?.days, 1, SEGMENT_DAYS_MAX, `Durée requise en jours pour la condition lastSeenWithinDays (1 à ${SEGMENT_DAYS_MAX}).`);
      return { type: 'lastSeenWithinDays', days };
    }
    case 'firstSeenWithinDays': {
      const days = intOf(input?.days, 1, SEGMENT_DAYS_MAX, `Durée requise en jours pour la condition firstSeenWithinDays (1 à ${SEGMENT_DAYS_MAX}).`);
      return { type: 'firstSeenWithinDays', days };
    }
    default:
      throw new Error(CONDITION_ERROR);
  }
}

/** One user-editable segment rule: idempotent per id (a correction
 * happens in place), with an explicit basis and at least one explicit
 * condition — all conditions must hold (AND, never a hidden or). */
export interface SegmentRule {
  id: string;
  kind: SegmentRuleKind;
  label: string;
  basis: string;
  conditions: SegmentCondition[];
  note: string;
  declaredBy: string;
  declaredAt: string;
}

export interface SegmentRuleInput {
  id?: unknown;
  kind?: unknown;
  label?: unknown;
  basis?: unknown;
  conditions?: unknown;
  note?: unknown;
}

export function validateSegmentRule(input: SegmentRuleInput, declaredBy: unknown, at: string): SegmentRule {
  const id = shortId(input?.id, 'Identifiant de règle requis');
  const kind = text(input?.kind) as SegmentRuleKind;
  if (!SEGMENT_RULE_KINDS.includes(kind)) throw new Error('Type de règle requis (qualification, lifecycle, pipeline ou cohort).');
  const label = text(input?.label);
  if (!label || label.length > 200) throw new Error('Libellé de règle requis (200 caractères au maximum).');
  const basis = text(input?.basis);
  if (!basis || basis.length > JOURNEY_SEGMENT_BASIS_MAX) throw new Error(`Base de règle explicite requise (${JOURNEY_SEGMENT_BASIS_MAX} caractères au maximum).`);
  const raw = input?.conditions;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > SEGMENT_RULE_CONDITIONS_MAX) throw new Error(`Conditions explicites requises (1 à ${SEGMENT_RULE_CONDITIONS_MAX}).`);
  const conditions = (raw as SegmentConditionInput[]).map((item) => validateSegmentCondition(item));
  return { id, kind, label, basis, conditions, note: bounded(input?.note, JOURNEY_SEGMENT_NOTE_MAX), declaredBy: principal(declaredBy, 'Déclarant'), declaredAt: timestamp(at) };
}

/** Observed journey facts of one contact key: event counts per kind,
 * purchase totals per currency (never summed across currencies), the
 * lawful identity resolution and first/last sighting. */
export interface ContactPurchases {
  currency: string;
  minorUnits: number;
  count: number;
}

export interface ContactJourneyStats {
  contactKey: string;
  identity: IdentityResolution;
  eventsTotal: number;
  byKind: Record<JourneyEventKind, number>;
  purchases: ContactPurchases[];
  firstSeen: string;
  lastSeen: string;
}

export function contactJourneyStats(events: JourneyEvent[], links: JourneyIdentityLink[]): ContactJourneyStats[] {
  const keys = [...new Set(events.filter((event) => event.contactKey !== null).map((event) => event.contactKey as string))].sort((a, b) => a.localeCompare(b));
  return keys.map((contactKey) => {
    const own = events.filter((event) => event.contactKey === contactKey);
    const byKind = Object.fromEntries(JOURNEY_EVENT_KINDS.map((kind) => [kind, 0])) as Record<JourneyEventKind, number>;
    const totals = new Map<string, ContactPurchases>();
    for (const event of own) {
      byKind[event.kind] += 1;
      if (event.kind === 'purchase' && event.amount) {
        const entry = totals.get(event.amount.currency) ?? { currency: event.amount.currency, minorUnits: 0, count: 0 };
        entry.minorUnits += event.amount.minorUnits;
        entry.count += 1;
        totals.set(event.amount.currency, entry);
      }
    }
    const sorted = own.slice().sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id));
    return { contactKey, identity: resolveIdentity(links, contactKey), eventsTotal: own.length, byKind, purchases: [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency)), firstSeen: sorted[0].occurredAt, lastSeen: sorted[sorted.length - 1].occurredAt };
  });
}

/** Every condition of a rule must hold on the observed facts — a
 * conflict of identity never satisfies a resolution requirement, and an
 * anonymous contact stays anonymous. */
export interface SegmentConditionMatch {
  type: SegmentConditionType;
  matched: boolean;
}

export function evaluateSegmentConditions(conditions: SegmentCondition[], stats: ContactJourneyStats, at: string): SegmentConditionMatch[] {
  return conditions.map((condition): SegmentConditionMatch => {
    let matched = false;
    switch (condition.type) {
      case 'kindCount':
        matched = stats.byKind[condition.kind] >= condition.min;
        break;
      case 'purchaseTotal':
        matched = (stats.purchases.find((entry) => entry.currency === condition.currency)?.minorUnits ?? 0) >= condition.minorUnits;
        break;
      case 'resolvedIdentity':
        matched = stats.identity.anonymous === false;
        break;
      case 'anonymousContact':
        matched = stats.identity.anonymous === true && stats.identity.conflict === false;
        break;
      case 'lastSeenWithinDays':
        matched = Date.parse(at) - Date.parse(stats.lastSeen) <= condition.days * 86_400_000;
        break;
      case 'firstSeenWithinDays':
        matched = Date.parse(at) - Date.parse(stats.firstSeen) <= condition.days * 86_400_000;
        break;
    }
    return { type: condition.type, matched };
  });
}

/** The full report: members per segment, at most one lifecycle and one
 * pipeline stage per contact (the latest declared matching rule wins,
 * null when none), and the sources and coverage that fed it. */
export interface SegmentReportContact {
  contactKey: string;
  identity: { anonymous: boolean; conflict: boolean; contactId: string | null };
  eventsTotal: number;
  byKind: Record<JourneyEventKind, number>;
  purchases: ContactPurchases[];
  firstSeen: string;
  lastSeen: string;
  segments: string[];
  lifecycle: string | null;
  pipeline: string | null;
}

export interface SegmentReport {
  version: number;
  evaluatedAt: string;
  contacts: SegmentReportContact[];
  segments: Array<{ id: string; kind: SegmentRuleKind; label: string; members: string[] }>;
  coverage: {
    eventsTotal: number;
    withContactKey: number;
    withoutContactKey: number;
    sources: Array<{ sourceId: string; label: string; events: number }>;
  };
}

export function buildSegmentReport(rules: SegmentRule[], sources: JourneyEventSource[], events: JourneyEvent[], links: JourneyIdentityLink[], at: string): SegmentReport {
  /** Rules are evaluated and listed in id order, so the report never
   * depends on storage retrieval order — a deleted or corrected rule
   * changes the report by its content, never by its position. */
  const ordered = rules.slice().sort((a, b) => a.id.localeCompare(b.id));
  const stats = contactJourneyStats(events, links);
  const contacts: SegmentReportContact[] = stats.map((stat) => {
    const evaluated = ordered.map((rule) => ({ rule, matches: evaluateSegmentConditions(rule.conditions, stat, at).every((match) => match.matched) }));
    const latestOf = (kind: SegmentRuleKind): string | null => {
      const chosen = evaluated.filter((entry) => entry.matches && entry.rule.kind === kind).sort((a, b) => a.rule.declaredAt.localeCompare(b.rule.declaredAt) || a.rule.id.localeCompare(b.rule.id));
      return chosen.length > 0 ? chosen[chosen.length - 1].rule.id : null;
    };
    return {
      contactKey: stat.contactKey,
      identity: { anonymous: stat.identity.anonymous, conflict: stat.identity.conflict, contactId: stat.identity.contactId },
      eventsTotal: stat.eventsTotal,
      byKind: stat.byKind,
      purchases: stat.purchases,
      firstSeen: stat.firstSeen,
      lastSeen: stat.lastSeen,
      segments: evaluated.filter((entry) => entry.matches).map((entry) => entry.rule.id),
      lifecycle: latestOf('lifecycle'),
      pipeline: latestOf('pipeline'),
    };
  }).sort((a, b) => a.contactKey.localeCompare(b.contactKey));
  const labelById = new Map(sources.map((source) => [source.id, source.label]));
  const eventsBySource = new Map<string, number>();
  for (const event of events) eventsBySource.set(event.sourceId, (eventsBySource.get(event.sourceId) ?? 0) + 1);
  return {
    version: JOURNEY_SEGMENTS_VERSION,
    evaluatedAt: timestamp(at),
    contacts,
    segments: ordered.map((rule) => ({ id: rule.id, kind: rule.kind, label: rule.label, members: contacts.filter((contact) => contact.segments.includes(rule.id)).map((contact) => contact.contactKey) })),
    coverage: {
      eventsTotal: events.length,
      withContactKey: events.filter((event) => event.contactKey !== null).length,
      withoutContactKey: events.filter((event) => event.contactKey === null).length,
      sources: [...eventsBySource.entries()].map(([sourceId, count]) => ({ sourceId, label: labelById.get(sourceId) ?? sourceId, events: count })).sort((a, b) => a.sourceId.localeCompare(b.sourceId)),
    },
  };
}
