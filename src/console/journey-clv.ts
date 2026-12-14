/** G05.06 — Customer lifetime value, repeat purchase and retention
 * analytics. The cohort and the horizon are declared explicitly, never
 * a silent default, and the value actually observed stays separated
 * from the value modeled to the horizon: actual and modeled are two
 * different fields, never merged and never confused. Missing data
 * remains unknown — a contact with no stored event, a horizon that is
 * not yet elapsed or a purchase without its amount is reported as
 * unknown, never silently zero. Nothing is fetched, sent or published
 * from this module. */
import type { JourneyEvent, JourneyEventSource } from './journey-events.js';

export const JOURNEY_CLV_VERSION = 1;
export const JOURNEY_CLV_COHORTS_KEPT = 100;
export const JOURNEY_CLV_NOTE_MAX = 500;
export const JOURNEY_CLV_COHORT_LABEL_MAX = 200;
export const CLV_HORIZON_DAYS_MAX = 3650;
export const CLV_CONTACT_KEYS_MAX = 500;
export const CLV_CONTACT_KEY_MAX = 200;
export const CLV_AMOUNT_MAX = 1_000_000_000_000;
/** Versioned schema note carried by every route. */
export const JOURNEY_CLV_NOTE = "Une analytique de valeur vie client versionnée (journey-clv-v1) : la cohorte et l'horizon sont déclarés explicitement, la valeur réellement observée et la valeur modélisée jusqu'à l'horizon restent séparées, les achats répétés et la rétention sont mesurés sur la même cohorte et la même fenêtre, et toute donnée manquante reste inconnue — jamais zéro par défaut.";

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

/** One declared cohort: an explicit list of contact keys and an explicit
 * horizon in days — never an inferred cohort and never a hidden
 * horizon. */
export interface ClvCohort {
  id: string;
  label: string;
  horizonDays: number;
  contactKeys: string[];
  note: string;
  declaredBy: string;
  declaredAt: string;
}

export interface ClvCohortInput {
  id?: unknown;
  label?: unknown;
  horizonDays?: unknown;
  contactKeys?: unknown;
  note?: unknown;
}

export function validateClvCohort(input: ClvCohortInput, declaredBy: unknown, at: string): ClvCohort {
  const id = shortId(input?.id, 'Identifiant de cohorte requis');
  const label = text(input?.label);
  if (!label || label.length > JOURNEY_CLV_COHORT_LABEL_MAX) throw new Error(`Libellé de cohorte requis (${JOURNEY_CLV_COHORT_LABEL_MAX} caractères au maximum).`);
  const horizonDays = intOf(input?.horizonDays, 1, CLV_HORIZON_DAYS_MAX, `Horizon explicite requis en jours (entier 1 à ${CLV_HORIZON_DAYS_MAX}).`);
  const raw = input?.contactKeys;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > CLV_CONTACT_KEYS_MAX) throw new Error(`Clés de contact explicites requises (1 à ${CLV_CONTACT_KEYS_MAX}).`);
  const cleaned = [...new Set((raw as unknown[]).map((item) => text(item)))];
  if (cleaned.length !== raw.length || cleaned.some((key) => key.length < 1 || key.length > CLV_CONTACT_KEY_MAX)) throw new Error(`Clés de contact explicites requises (${CLV_CONTACT_KEY_MAX} caractères au maximum, sans doublon).`);
  const contactKeys = cleaned.slice().sort((a, b) => a.localeCompare(b));
  return { id, label, horizonDays, contactKeys, note: bounded(input?.note, JOURNEY_CLV_NOTE_MAX), declaredBy: principal(declaredBy, 'Déclarant'), declaredAt: timestamp(at) };
}

/** One contact of the cohort, with the value actually observed and the
 * value modeled to the horizon kept apart. A null actual means the
 * horizon is not yet elapsed (or the contact is absent), a null modeled
 * means there is no observed purchase to extrapolate from — unknown,
 * never zero. */
export interface ClvCurrencyAmount {
  currency: string;
  minorUnits: number;
}

export interface ClvContactReport {
  contactKey: string;
  firstSeen: string | null;
  horizonEnd: string | null;
  horizonComplete: boolean;
  observedEvents: number;
  purchases: number;
  purchasesWithoutAmount: number;
  repeatPurchases: number;
  actualNetByCurrency: ClvCurrencyAmount[] | null;
  modeledNetByCurrency: ClvCurrencyAmount[] | null;
  retained: boolean | null;
}

export interface ClvReport {
  version: number;
  evaluatedAt: string;
  cohort: { id: string; label: string; horizonDays: number; contacts: number };
  contacts: ClvContactReport[];
  actual: {
    contactsKnown: number;
    contactsUnknown: number;
    netByCurrency: ClvCurrencyAmount[];
  };
  modeled: {
    method: 'observed-rate-extrapolation';
    contactsModeled: number;
    contactsUnknown: number;
    netByCurrency: ClvCurrencyAmount[];
  };
  retention: { contacts: number; retainedContacts: number; horizonDays: number };
  repeat: { contacts: number; repeatContacts: number; repeatPurchases: number };
  coverage: {
    eventsTotal: number;
    withContactKey: number;
    withoutContactKey: number;
    purchasesTotal: number;
    purchasesWithoutAmount: number;
    sources: Array<{ sourceId: string; label: string; events: number }>;
  };
}

const sumByCurrency = (purchases: JourneyEvent[]): ClvCurrencyAmount[] => {
  const totals = new Map<string, number>();
  for (const purchase of purchases) {
    const amount = purchase.amount;
    if (!amount) continue;
    totals.set(amount.currency, (totals.get(amount.currency) ?? 0) + amount.minorUnits);
  }
  return [...totals.entries()].map(([currency, minorUnits]) => ({ currency, minorUnits })).sort((a, b) => a.currency.localeCompare(b.currency));
};

const sumTotals = (lists: Array<ClvCurrencyAmount[] | null>): ClvCurrencyAmount[] => {
  const totals = new Map<string, number>();
  for (const list of lists) {
    if (list === null) continue;
    for (const { currency, minorUnits } of list) totals.set(currency, (totals.get(currency) ?? 0) + minorUnits);
  }
  return [...totals.entries()].map(([currency, minorUnits]) => ({ currency, minorUnits })).sort((a, b) => a.currency.localeCompare(b.currency));
};

export function buildClvReport(cohort: ClvCohort, sources: JourneyEventSource[], events: JourneyEvent[], at: string): ClvReport {
  const atIso = timestamp(at);
  const contacts: ClvContactReport[] = cohort.contactKeys.map((contactKey): ClvContactReport => {
    const own = events.filter((event) => event.contactKey === contactKey);
    const sorted = own.slice().sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id));
    const firstSeen = sorted.length > 0 ? sorted[0].occurredAt : null;
    const horizonEnd = firstSeen !== null ? new Date(Date.parse(firstSeen) + cohort.horizonDays * 86_400_000).toISOString() : null;
    const horizonComplete = firstSeen !== null && horizonEnd !== null && Date.parse(atIso) >= Date.parse(horizonEnd);
    const observedEnd = horizonEnd !== null ? (Date.parse(atIso) < Date.parse(horizonEnd) ? atIso : horizonEnd) : null;
    const windowEvents = firstSeen !== null && observedEnd !== null
      ? own.filter((event) => event.occurredAt >= firstSeen && event.occurredAt <= observedEnd)
      : ([] as JourneyEvent[]);
    const purchases = windowEvents.filter((event) => event.kind === 'purchase');
    const purchasesWithAmount = purchases.filter((event) => event.amount !== null);
    const purchasesWithoutAmount = purchases.length - purchasesWithAmount.length;
    const repeatPurchases = Math.max(0, purchases.length - 1);
    const retained = firstSeen !== null ? windowEvents.some((event) => event.occurredAt > firstSeen) : null;
    /** Actual value is final only once the horizon has elapsed; before
     * that it stays unknown, never a partial guess. A purchase without
     * its amount is unknown value, never zero. */
    let actualNetByCurrency: ClvCurrencyAmount[] | null = null;
    if (horizonComplete && horizonEnd !== null) {
      const inHorizon = purchases.filter((event) => event.occurredAt <= horizonEnd);
      const withAmount = inHorizon.filter((event) => event.amount !== null);
      actualNetByCurrency = withAmount.length === 0 && inHorizon.length > 0 ? null : sumByCurrency(withAmount);
    }
    /** Modeled value is a separate projection to the full horizon from
     * the observed purchase rate; with no observed purchase, or no
     * elapsed day, it stays unknown. */
    let modeledNetByCurrency: ClvCurrencyAmount[] | null = null;
    if (firstSeen !== null && observedEnd !== null && purchasesWithAmount.length > 0) {
      const elapsedDays = Math.floor((Date.parse(observedEnd) - Date.parse(firstSeen)) / 86_400_000);
      if (elapsedDays >= 1) {
        const observed = sumByCurrency(purchasesWithAmount.filter((event) => event.occurredAt <= observedEnd));
        modeledNetByCurrency = observed.map(({ currency, minorUnits }) => ({ currency, minorUnits: Math.round((minorUnits / elapsedDays) * cohort.horizonDays) }));
      }
    }
    return { contactKey, firstSeen, horizonEnd, horizonComplete, observedEvents: windowEvents.length, purchases: purchases.length, purchasesWithoutAmount, repeatPurchases, actualNetByCurrency, modeledNetByCurrency, retained };
  }).sort((a, b) => a.contactKey.localeCompare(b.contactKey));
  const actualKnown = contacts.filter((contact) => contact.actualNetByCurrency !== null);
  const modeledKnown = contacts.filter((contact) => contact.modeledNetByCurrency !== null);
  const labelById = new Map(sources.map((source) => [source.id, source.label]));
  const eventsBySource = new Map<string, number>();
  for (const event of events) eventsBySource.set(event.sourceId, (eventsBySource.get(event.sourceId) ?? 0) + 1);
  return {
    version: JOURNEY_CLV_VERSION,
    evaluatedAt: atIso,
    cohort: { id: cohort.id, label: cohort.label, horizonDays: cohort.horizonDays, contacts: cohort.contactKeys.length },
    contacts,
    actual: { contactsKnown: actualKnown.length, contactsUnknown: contacts.length - actualKnown.length, netByCurrency: sumTotals(contacts.map((contact) => contact.actualNetByCurrency)) },
    modeled: { method: 'observed-rate-extrapolation', contactsModeled: modeledKnown.length, contactsUnknown: contacts.length - modeledKnown.length, netByCurrency: sumTotals(contacts.map((contact) => contact.modeledNetByCurrency)) },
    retention: { contacts: contacts.length, retainedContacts: contacts.filter((contact) => contact.retained === true).length, horizonDays: cohort.horizonDays },
    repeat: { contacts: contacts.length, repeatContacts: contacts.filter((contact) => contact.repeatPurchases > 0).length, repeatPurchases: contacts.reduce((sum, contact) => sum + contact.repeatPurchases, 0) },
    coverage: {
      eventsTotal: events.length,
      withContactKey: events.filter((event) => event.contactKey !== null).length,
      withoutContactKey: events.filter((event) => event.contactKey === null).length,
      purchasesTotal: events.filter((event) => event.kind === 'purchase').length,
      purchasesWithoutAmount: events.filter((event) => event.kind === 'purchase' && event.amount === null).length,
      sources: [...eventsBySource.entries()].map(([sourceId, count]) => ({ sourceId, label: labelById.get(sourceId) ?? sourceId, events: count })).sort((a, b) => a.sourceId.localeCompare(b.sourceId)),
    },
  };
}
