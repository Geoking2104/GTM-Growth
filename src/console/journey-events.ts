/** G05.01 — Shared event schema for acquisition, landing, content,
 * form, call, purchase and retention events. Every event comes from a
 * declared authorized source, carries an explicit consent reference, is
 * dated by its source (a future timestamp is a refusal) and duplicates
 * are reported, never merged. There is no unrelated cross-site tracking
 * here: an event carries at most one tenant-owned page URL, an absent
 * identity stays absent, and nothing is ever fetched, sent or published
 * from this module. */
export const JOURNEY_EVENT_VERSION = 1;
export const JOURNEY_EVENT_SOURCES_KEPT = 100;
export const JOURNEY_EVENTS_KEPT = 20000;
export const JOURNEY_EVENT_BATCH_MAX = 200;
export const JOURNEY_NOTE_MAX = 500;
export const JOURNEY_DETAIL_MAX = 600;
/** Versioned schema note carried by every route. */
export const JOURNEY_EVENTS_NOTE = "Un schéma d'événements de parcours versionné (journey-events-v1) : chaque événement vient d'une source autorisée déclarée, porte une référence de consentement explicite, est daté de sa source (jamais dans le futur) et les doublons sont rapportés, jamais fusionnés ; aucun pistage intersites non lié n'existe ici et une identité absente reste absente.";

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
/** A public HTTP(S) URL, or nothing: an event never carries a private
 * protocol, credentials or an opaque tracking target. */
const publicUrl = (value: unknown): string | null => {
  const url = text(value);
  if (!url) return null;
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error('URL publique HTTP(S) requise.'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || !parsed.hostname) throw new Error('URL publique HTTP(S) requise.');
  return parsed.href;
};

export const JOURNEY_SOURCE_CHANNELS = ['web', 'form', 'call', 'ecommerce', 'crm', 'import'] as const;
export type JourneySourceChannel = typeof JOURNEY_SOURCE_CHANNELS[number];

/** One declared authorized event source: the channel the events come
 * from, declared by an administrator — idempotent per id, never a
 * connector call. */
export interface JourneyEventSource {
  id: string;
  channel: JourneySourceChannel;
  label: string;
  authorizedBy: string;
  authorizedAt: string;
  note: string;
}

export interface JourneyEventSourceInput {
  id?: unknown;
  channel?: unknown;
  label?: unknown;
  note?: unknown;
}

export function validateJourneyEventSource(input: JourneyEventSourceInput, authorizedBy: unknown, at: string): JourneyEventSource {
  const id = shortId(input?.id, 'Identifiant de source requis');
  const channel = text(input?.channel) as JourneySourceChannel;
  if (!JOURNEY_SOURCE_CHANNELS.includes(channel)) throw new Error('Canal de source requis (web, form, call, ecommerce, crm ou import).');
  const label = text(input?.label);
  if (!label || label.length > 200) throw new Error('Libellé de source requis (200 caractères au maximum).');
  return { id, channel, label, authorizedBy: principal(authorizedBy, 'Autorisateur'), authorizedAt: timestamp(at), note: bounded(input?.note, JOURNEY_NOTE_MAX) };
}

export const JOURNEY_EVENT_KINDS = ['acquisition', 'landing', 'content', 'form', 'call', 'purchase', 'retention'] as const;
export type JourneyEventKind = typeof JOURNEY_EVENT_KINDS[number];

/** One dated journey event on one authorized source: an explicit
 * consent reference is always required, the amount in minor units is
 * only ever a purchase fact, and an absent identity stays absent. */
export interface JourneyEvent {
  id: string;
  sourceId: string;
  kind: JourneyEventKind;
  contactKey: string | null;
  pageUrl: string | null;
  occurredAt: string;
  consentRef: string;
  dedupKey: string | null;
  amount: { currency: string; minorUnits: number } | null;
  detail: string;
  importedBy: string;
  importedAt: string;
}

export interface JourneyEventInput {
  id?: unknown;
  sourceId?: unknown;
  kind?: unknown;
  contactKey?: unknown;
  pageUrl?: unknown;
  occurredAt?: unknown;
  consentRef?: unknown;
  dedupKey?: unknown;
  amount?: { currency?: unknown; minorUnits?: unknown };
  detail?: unknown;
}

/** The amount is only ever a purchase fact: a 3-letter currency and a
 * non-negative integer in minor units — never an invented value. */
const amountOf = (input: JourneyEventInput, kind: JourneyEventKind): { currency: string; minorUnits: number } | null => {
  const raw = input?.amount;
  if (raw === undefined || raw === null || raw === '') return null;
  if (kind !== 'purchase') throw new Error('Montant autorisé uniquement pour un événement purchase.');
  if (typeof raw !== 'object') throw new Error('Montant en unités mineures requis (entier positif borné).');
  const currency = text((raw as { currency?: unknown }).currency);
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Devise requise (3 lettres, ex. EUR).');
  const minor = (raw as { minorUnits?: unknown }).minorUnits;
  const parsed = typeof minor === 'number' ? minor : Number(minor);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 1_000_000_000_000) throw new Error('Montant en unités mineures requis (entier positif borné).');
  return { currency, minorUnits: parsed };
};

export function validateJourneyEvent(input: JourneyEventInput, source: JourneyEventSource, importedBy: unknown, at: string): JourneyEvent {
  const id = shortId(input?.id, "Identifiant d'événement requis", 120);
  if (text(input?.sourceId) !== source.id) throw new Error("Source d'événement incohérente.");
  const kind = text(input?.kind) as JourneyEventKind;
  if (!JOURNEY_EVENT_KINDS.includes(kind)) throw new Error("Type d'événement requis (acquisition, landing, content, form, call, purchase ou retention).");
  const contactKey = text(input?.contactKey);
  if (contactKey.length > 200) throw new Error('Contact déclaré invalide (200 caractères au maximum).');
  const pageUrl = publicUrl(input?.pageUrl);
  const occurredRaw = input?.occurredAt;
  if (typeof occurredRaw !== 'string') throw new Error("Horodatage d'observation ISO (UTC) requis.");
  const occurredAt = timestamp(occurredRaw);
  if (Date.parse(occurredAt) > Date.parse(at) + 60_000) throw new Error('Événement futur refusé : un événement est daté de sa source, jamais de maintenant.');
  const consentRef = text(input?.consentRef);
  if (!consentRef || consentRef.length > 300) throw new Error('Référence de consentement requise (300 caractères au maximum).');
  const dedupKey = text(input?.dedupKey);
  if (dedupKey.length > 300) throw new Error('Clé de déduplication invalide (300 caractères au maximum).');
  const detail = text(input?.detail);
  if (!detail || detail.length > JOURNEY_DETAIL_MAX) throw new Error(`Détail d'événement requis (${JOURNEY_DETAIL_MAX} caractères au maximum).`);
  return { id, sourceId: source.id, kind, contactKey: contactKey || null, pageUrl, occurredAt, consentRef, dedupKey: dedupKey || null, amount: amountOf(input, kind), detail, importedBy: principal(importedBy, 'Importateur'), importedAt: at };
}

/** A batch import is all-or-nothing on validation, and a duplicate
 * deduplication key inside one batch is a client error: the whole
 * batch is refused, never a silent partial import. */
export function validateJourneyEventBatch(input: unknown, source: JourneyEventSource, importedBy: unknown, at: string): JourneyEvent[] {
  if (!Array.isArray(input) || input.length < 1 || input.length > JOURNEY_EVENT_BATCH_MAX) throw new Error(`Un lot d'événements requis (1 à ${JOURNEY_EVENT_BATCH_MAX}).`);
  const events = (input as JourneyEventInput[]).map(item => validateJourneyEvent(item, source, importedBy, at));
  const seen = new Set<string>();
  for (const event of events) {
    if (event.dedupKey === null) continue;
    if (seen.has(event.dedupKey)) throw new Error('Clé de déduplication en double dans le lot.');
    seen.add(event.dedupKey);
  }
  return events;
}

/** Versioned counters per event kind, never a rate: every kind is
 * always present, an empty journey says zero, not unknown. */
export interface JourneyEventSummary {
  version: number;
  sources: number;
  events: number;
  byKind: Record<JourneyEventKind, number>;
}

export function journeyEventSummary(sources: JourneyEventSource[], events: JourneyEvent[]): JourneyEventSummary {
  const byKind = Object.fromEntries(JOURNEY_EVENT_KINDS.map(kind => [kind, 0])) as Record<JourneyEventKind, number>;
  for (const event of events) byKind[event.kind] += 1;
  return { version: JOURNEY_EVENT_VERSION, sources: sources.length, events: events.length, byKind };
}
