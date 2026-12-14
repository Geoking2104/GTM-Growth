/** G05.03 — Journey connector adapters: Shopify, PrestaShop, WooCommerce,
 * HubSpot and Pipedrive, qualified sequentially. An adapter is a declared
 * read contract — pagination, scopes, rate-limit budget, retries, explicit
 * record mapping into the G05.01 journey event schema — never a hidden
 * connector call: this module performs no network I/O at all. A real import
 * requires a connection to an adapter qualified by a real authorized sandbox
 * or a consenting pilot, and external writes are off by default. Credentials
 * are never stored here, only an opaque operator-side reference; revocation
 * is durable and connection deletion is a real, tested deletion. */
import type { JourneyEventKind, JourneySourceChannel } from './journey-events.js';
import { JOURNEY_EVENT_BATCH_MAX, validateJourneyEvent, type JourneyEvent, type JourneyEventSource } from './journey-events.js';

export const JOURNEY_ADAPTER_VERSION = 1;
export const JOURNEY_ADAPTERS_KEPT_QUALIFICATIONS = 50;
export const JOURNEY_ADAPTERS_KEPT_CONNECTIONS = 100;
export const JOURNEY_ADAPTERS_KEPT_RUNS = 2000;
export const JOURNEY_ADAPTER_EVIDENCE_MAX = 600;
export const JOURNEY_ADAPTER_NOTE_MAX = 500;
export const JOURNEY_ADAPTER_CREDENTIAL_REF_MAX = 300;
/** Versioned schema note carried by every route. */
export const JOURNEY_ADAPTERS_NOTE = "Un registre d'adaptateurs versionné (journey-adapters-v1) : chaque import réel vient d'une connexion autorisée vers un adaptateur qualifié par un bac à sable autorisé réel ou un pilote consentant, avec pagination bornée, idempotence par identifiant, budget d'appels et tentatives bornés et mappage explicite vers le schéma d'événements de parcours ; la révocation est durable, la suppression de connexion est réelle et testée, les écritures externes sont désactivées par défaut et aucun secret n'est jamais stocké ici.";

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
/** A bounded integer input: absent values fall back to the default, anything
 * non-integer or out of bounds is a refusal, never a silent clamp. */
const intOf = (value: unknown, label: string, min: number, max: number, fallback: number): number => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw new Error(`${label} (${min} à ${max}).`);
  return value;
};

export const JOURNEY_ADAPTER_IDS = ['shopify', 'prestashop', 'woocommerce', 'hubspot', 'pipedrive'] as const;
export type JourneyAdapterId = typeof JOURNEY_ADAPTER_IDS[number];

/** One declared adapter contract: what a real connector worker may read,
 * under which scopes, how pages and cursors work, the internal call budget
 * and retry bound, and how each external record type maps to a journey
 * event kind. External writes stay off by default. */
export interface JourneyAdapter {
  id: JourneyAdapterId;
  kind: 'commerce' | 'crm';
  label: string;
  sourceChannel: JourneySourceChannel;
  pagination: 'cursor' | 'page';
  pageSize: number;
  maxCallsPerRun: number;
  maxRetries: number;
  scopes: string[];
  operations: string[];
  writes: 'off' | 'draft';
  recordKinds: Record<string, JourneyEventKind>;
}

/** The five declared adapters, qualified sequentially: Shopify and
 * PrestaShop first, then WooCommerce, HubSpot and Pipedrive. The values are
 * the operator's internal bounds — a connector worker may never spend more
 * calls or retries than the declared budget. */
export const JOURNEY_ADAPTERS: Record<JourneyAdapterId, JourneyAdapter> = {
  shopify: {
    id: 'shopify', kind: 'commerce', label: 'Shopify (Admin API)', sourceChannel: 'ecommerce',
    pagination: 'cursor', pageSize: 250, maxCallsPerRun: 10, maxRetries: 3,
    scopes: ['read_orders', 'read_customers'], operations: ['orders.list', 'customers.list'], writes: 'off',
    recordKinds: { order: 'purchase', subscription: 'retention', checkout: 'form' },
  },
  prestashop: {
    id: 'prestashop', kind: 'commerce', label: 'PrestaShop (webservice)', sourceChannel: 'ecommerce',
    pagination: 'page', pageSize: 100, maxCallsPerRun: 10, maxRetries: 3,
    scopes: ['webservice:orders', 'webservice:customers'], operations: ['orders.list', 'customers.list'], writes: 'off',
    recordKinds: { order: 'purchase', newsletter: 'retention', contact_form: 'form' },
  },
  woocommerce: {
    id: 'woocommerce', kind: 'commerce', label: 'WooCommerce (REST)', sourceChannel: 'ecommerce',
    pagination: 'page', pageSize: 100, maxCallsPerRun: 10, maxRetries: 3,
    scopes: ['read'], operations: ['orders.list', 'customers.list'], writes: 'off',
    recordKinds: { order: 'purchase', subscription: 'retention', contact_form: 'form' },
  },
  hubspot: {
    id: 'hubspot', kind: 'crm', label: 'HubSpot (CRM API)', sourceChannel: 'crm',
    pagination: 'cursor', pageSize: 100, maxCallsPerRun: 10, maxRetries: 3,
    scopes: ['crm.objects.deals.read', 'crm.objects.contacts.read'], operations: ['deals.list', 'contacts.list'], writes: 'off',
    recordKinds: { deal_won: 'purchase', lead: 'acquisition', form: 'form', call: 'call' },
  },
  pipedrive: {
    id: 'pipedrive', kind: 'crm', label: 'Pipedrive (API v1)', sourceChannel: 'crm',
    pagination: 'cursor', pageSize: 100, maxCallsPerRun: 10, maxRetries: 3,
    scopes: ['deals:read', 'contacts:read'], operations: ['deals.list', 'persons.list'], writes: 'off',
    recordKinds: { deal_won: 'purchase', lead: 'acquisition', form: 'form', call: 'call' },
  },
};

export function journeyAdapterOf(id: unknown): JourneyAdapter {
  const key = text(id) as JourneyAdapterId;
  if (!JOURNEY_ADAPTER_IDS.includes(key)) throw new Error('Adaptateur inconnu (shopify, prestashop, woocommerce, hubspot ou pipedrive).');
  return JOURNEY_ADAPTERS[key];
}

/** The qualification state of one adapter: qualified only by a real
 * authorized sandbox or a consenting pilot, with the written evidence kept
 * — pending and refused are honest states, never a silent default. */
export const JOURNEY_ADAPTER_QUALIFICATION_STATUSES = ['pending', 'qualified', 'refused'] as const;
export type JourneyAdapterQualificationStatus = typeof JOURNEY_ADAPTER_QUALIFICATION_STATUSES[number];

export interface JourneyAdapterQualification {
  id: string;
  adapterId: JourneyAdapterId;
  status: JourneyAdapterQualificationStatus;
  evidence: string;
  qualifiedBy: string;
  qualifiedAt: string;
  note: string;
}

export interface JourneyAdapterQualificationInput {
  id?: unknown;
  adapterId?: unknown;
  status?: unknown;
  evidence?: unknown;
  note?: unknown;
}

export function validateJourneyAdapterQualification(input: JourneyAdapterQualificationInput, qualifiedBy: unknown, at: string): JourneyAdapterQualification {
  const id = shortId(input?.id, 'Identifiant de qualification requis', 120);
  const adapterId = journeyAdapterOf(input?.adapterId).id;
  const status = text(input?.status) as JourneyAdapterQualificationStatus;
  if (!JOURNEY_ADAPTER_QUALIFICATION_STATUSES.includes(status)) throw new Error('Statut de qualification requis (pending, qualified ou refused).');
  const evidence = text(input?.evidence);
  if (!evidence || evidence.length > JOURNEY_ADAPTER_EVIDENCE_MAX) throw new Error(`Justification de qualification requise (${JOURNEY_ADAPTER_EVIDENCE_MAX} caractères au maximum) : un bac à sable autorisé réel ou un pilote consentant.`);
  return { id, adapterId, status, evidence, qualifiedBy: principal(qualifiedBy, 'Qualificateur'), qualifiedAt: timestamp(at), note: bounded(input?.note, JOURNEY_ADAPTER_NOTE_MAX) };
}

/** The latest declared qualification of one adapter, deterministically. */
export function latestJourneyAdapterQualification(qualifications: JourneyAdapterQualification[], adapterId: JourneyAdapterId): JourneyAdapterQualification | null {
  const own = qualifications.filter((qualification) => qualification.adapterId === adapterId);
  if (own.length === 0) return null;
  const sorted = own.slice().sort((a, b) => a.qualifiedAt.localeCompare(b.qualifiedAt) || a.id.localeCompare(b.id));
  return sorted[sorted.length - 1];
}

/** One authorized connection to an adapter: it feeds one declared G05.01
 * event source, keeps only an opaque credential reference (never the
 * secret), and can be durably revoked and really deleted. */
export interface JourneyAdapterConnection {
  id: string;
  adapterId: JourneyAdapterId;
  sourceId: string;
  credentialRef: string | null;
  authorizedBy: string;
  authorizedAt: string;
  revokedAt: string | null;
  note: string;
}

export interface JourneyAdapterConnectionInput {
  id?: unknown;
  adapterId?: unknown;
  sourceId?: unknown;
  credentialRef?: unknown;
  note?: unknown;
}

export function validateJourneyAdapterConnection(input: JourneyAdapterConnectionInput, authorizedBy: unknown, at: string): JourneyAdapterConnection {
  const id = shortId(input?.id, 'Identifiant de connexion requis', 120);
  const adapterId = journeyAdapterOf(input?.adapterId).id;
  const sourceId = shortId(input?.sourceId, 'Source d\'événement requise');
  const credentialRef = bounded(input?.credentialRef, JOURNEY_ADAPTER_CREDENTIAL_REF_MAX);
  return { id, adapterId, sourceId, credentialRef: credentialRef || null, authorizedBy: principal(authorizedBy, 'Autorisateur'), authorizedAt: timestamp(at), revokedAt: null, note: bounded(input?.note, JOURNEY_ADAPTER_NOTE_MAX) };
}

/** One bounded import run: a caller-supplied page of external records,
 * mapped fail-closed into the shared journey event schema. The call budget
 * and retry bound are the adapter's declared limits — an over-budget run is
 * a refusal, never a silent clamp. */
export interface JourneyAdapterRunPlan {
  id: string;
  connectionId: string;
  pages: number;
  calls: number;
  pageCursor: string | null;
  retryCount: number;
  requested: number;
}

export interface JourneyAdapterRunInput {
  id?: unknown;
  connectionId?: unknown;
  pages?: unknown;
  pageCursor?: unknown;
  retryCount?: unknown;
  records?: unknown;
}

export function planJourneyAdapterRun(adapter: JourneyAdapter, input: JourneyAdapterRunInput): JourneyAdapterRunPlan {
  const id = shortId(input?.id, 'Identifiant d\'import requis', 120);
  const connectionId = shortId(input?.connectionId, 'Connexion d\'import requise', 120);
  const pages = intOf(input?.pages, 'Budget de pages requis', 1, adapter.maxCallsPerRun, 1);
  const pageCursor = bounded(input?.pageCursor, JOURNEY_ADAPTER_CREDENTIAL_REF_MAX) || null;
  const retryCount = intOf(input?.retryCount, 'Nombre de tentatives requis', 0, adapter.maxRetries, 0);
  const records = input?.records;
  if (!Array.isArray(records) || records.length < 1 || records.length > pages * adapter.pageSize) throw new Error(`Page(s) d'enregistrements requise(s) (1 à ${pages * adapter.pageSize} pour ce budget de ${pages} appel(s)).`);
  return { id, connectionId, pages, calls: pages, pageCursor, retryCount, requested: records.length };
}

/** One external record: its type is mapped explicitly by the adapter, its
 * consent reference is required (the source system must carry it, the
 * adapter never invents one), and its amount is only ever a purchase fact. */
export interface JourneyAdapterRecordInput {
  externalId?: unknown;
  type?: unknown;
  contactKey?: unknown;
  pageUrl?: unknown;
  occurredAt?: unknown;
  consentRef?: unknown;
  amount?: unknown;
  detail?: unknown;
}

export function mapJourneyAdapterRecord(adapter: JourneyAdapter, record: JourneyAdapterRecordInput, source: JourneyEventSource, importedBy: unknown, at: string): JourneyEvent {
  const externalId = shortId(record?.externalId, 'Identifiant externe requis', 120);
  const kind = adapter.recordKinds[text(record?.type)] as JourneyEventKind | undefined;
  if (!kind) throw new Error(`Type d'enregistrement inconnu pour cet adaptateur (${adapter.id}).`);
  return validateJourneyEvent({
    id: externalId,
    sourceId: source.id,
    kind,
    contactKey: record?.contactKey,
    pageUrl: record?.pageUrl,
    occurredAt: record?.occurredAt,
    consentRef: record?.consentRef,
    dedupKey: `${adapter.id}:${externalId}`.slice(0, 300),
    amount: record?.amount,
    detail: record?.detail,
  }, source, importedBy, at);
}

export function mapJourneyAdapterPage(adapter: JourneyAdapter, records: unknown, source: JourneyEventSource, importedBy: unknown, at: string): JourneyEvent[] {
  if (!Array.isArray(records) || records.length < 1 || records.length > JOURNEY_EVENT_BATCH_MAX) throw new Error(`Un lot d'enregistrements requis (1 à ${JOURNEY_EVENT_BATCH_MAX}).`);
  return (records as JourneyAdapterRecordInput[]).map((record) => mapJourneyAdapterRecord(adapter, record, source, importedBy, at));
}

/** The resume cursor of one mapped page: for cursor adapters the last
 * mapped external id, deterministic from the provided records only. */
export function nextJourneyAdapterCursor(adapter: JourneyAdapter, events: JourneyEvent[]): string | null {
  if (adapter.pagination !== 'cursor' || events.length === 0) return null;
  return events[events.length - 1].id;
}
