/** G09.01 — Connector SDK: each adapter declares its read and write
 * operations, authorization scopes, record mapping into the journey event
 * schema, pagination and cursor strategy, quotas and costs, retry and
 * idempotency policy, credential handling, retention and disconnect
 * behavior — one explicit contract per connector, narrowed from the
 * adapter's own declared bounds, never broadened. A declaration is a
 * contract, not a connection: this module performs no network I/O at all,
 * credentials are never stored here (only an opaque operator-side
 * reference is ever referenced), external writes are declared but never
 * executed, and every quota verdict is a refusal, never a silent clamp. */
import { journeyAdapterOf, type JourneyAdapter, type JourneyAdapterId } from './journey-adapters.js';
import type { JourneyEventKind } from './journey-events.js';

export const CONNECTOR_SDK_VERSION = 1;
export const CONNECTOR_SDK_KEPT = 100;
export const CONNECTOR_SDK_NOTE_MAX = 500;
export const CONNECTOR_SDK_LABEL_MAX = 200;
export const CONNECTOR_SDK_OPERATION_MAX = 80;
export const CONNECTOR_SDK_MAX_OPERATIONS = 20;
export const CONNECTOR_SDK_MAX_SCOPES = 20;
export const CONNECTOR_SDK_MAX_MAPPINGS = 50;
export const CONNECTOR_SDK_MAX_CALLS_PER_DAY = 10000;
export const CONNECTOR_SDK_MAX_COST_UNITS_PER_MONTH = 1000000;
export const CONNECTOR_SDK_MAX_RETENTION_DAYS = 3650;
/** Versioned schema note carried by every route. */
export const CONNECTOR_SDK_NOTE = "Un SDK de connecteurs versionné (connector-sdk-v1) : chaque connecteur déclaré réduit explicitement le contrat de son adaptateur — opérations de lecture, opérations d'écriture déclarées jamais exécutées ici, scopes, mappage vers le schéma d'événements, pagination et curseur, quotas et coûts, tentatives et idempotence, identifiants, rétention et comportement de déconnexion — ; aucun secret n'est jamais stocké ici (seule une référence opaque côté opérateur existe), tout dépassement de quota est un refus explicite jamais un ajustement silencieux, et chaque fonctionnalité garde un chemin d'import local sans fournisseur payant obligatoire.";

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const bounded = (value: unknown, max: number): string => text(value).slice(0, max);
const shortId = (value: unknown, label: string, max = 80): string => {
  const id = text(value);
  if (!new RegExp(`^[a-zA-Z0-9_.:-]{1,${max}}$`).test(id)) throw new Error(`${label} (${max} caractères au maximum).`);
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
/** A bounded integer input: a refusal message carries the honest bounds,
 * nothing is ever silently clamped. */
const intOf = (value: unknown, label: string, min: number, max: number): number => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw new Error(`${label} (${min} à ${max}).`);
  return value;
};

/** The declared write policy: external writes stay off by default, and
 * 'draft' only ever declares write operations for a future supervised
 * write worker — nothing is ever executed from this module. */
export const CONNECTOR_SDK_WRITES = ['off', 'draft'] as const;
export type ConnectorSdkWrites = typeof CONNECTOR_SDK_WRITES[number];
/** The only accepted credential handling: an opaque operator-side
 * reference, never a stored secret. */
export const CONNECTOR_SDK_CREDENTIAL_HANDLINGS = ['operatorRef'] as const;
export type ConnectorSdkCredentialHandling = typeof CONNECTOR_SDK_CREDENTIAL_HANDLINGS[number];
/** The only proven idempotency scheme: the adapter id and the external
 * record id, exactly the G05.03 mapping's dedup key. */
export const CONNECTOR_SDK_IDEMPOTENCY_KEYS = ['adapter:externalId'] as const;
export type ConnectorSdkIdempotencyKey = typeof CONNECTOR_SDK_IDEMPOTENCY_KEYS[number];
/** The declared disconnect behavior: imported data is purged for good, or
 * retained with its provenance. The opaque credential reference is always
 * dropped. */
export const CONNECTOR_SDK_DISCONNECT_BEHAVIORS = ['purge', 'retain'] as const;
export type ConnectorSdkDisconnectBehavior = typeof CONNECTOR_SDK_DISCONNECT_BEHAVIORS[number];

/** One connector declaration: an explicit, narrowed contract over a
 * declared G05.03 adapter. Every bound is the operator's own, at or below
 * the adapter's declared maxima — a declaration may never broaden the
 * adapter contract. */
export interface ConnectorDeclaration {
  id: string;
  adapterId: JourneyAdapterId;
  label: string;
  readOperations: string[];
  writeOperations: string[];
  writes: ConnectorSdkWrites;
  scopes: string[];
  mapping: Record<string, JourneyEventKind>;
  pagination: 'cursor' | 'page';
  pageSize: number;
  maxCallsPerRun: number;
  maxCallsPerDay: number;
  maxCostUnitsPerMonth: number;
  maxRetries: number;
  idempotencyKey: ConnectorSdkIdempotencyKey;
  credentialHandling: ConnectorSdkCredentialHandling;
  retentionDays: number;
  disconnectBehavior: ConnectorSdkDisconnectBehavior;
  note: string;
  declaredBy: string;
  declaredAt: string;
}

export interface ConnectorDeclarationInput {
  id?: unknown;
  adapterId?: unknown;
  label?: unknown;
  readOperations?: unknown;
  writeOperations?: unknown;
  writes?: unknown;
  scopes?: unknown;
  mapping?: unknown;
  pageSize?: unknown;
  maxCallsPerRun?: unknown;
  maxCallsPerDay?: unknown;
  maxCostUnitsPerMonth?: unknown;
  maxRetries?: unknown;
  idempotencyKey?: unknown;
  credentialHandling?: unknown;
  retentionDays?: unknown;
  disconnectBehavior?: unknown;
  note?: unknown;
}

/** A closed list of bounded operation identifiers, each within the
 * adapter's own contract when `within` is given — a connector may narrow
 * what an adapter offers, never broaden it. */
const operationList = (value: unknown, label: string, max: number, within?: string[]): string[] => {
  if (!Array.isArray(value) || value.length < 1 || value.length > max) throw new Error(`${label} (1 à ${max}).`);
  const list = value.map((entry) => shortId(entry, `${label} : identifiant d'opération requis`, CONNECTOR_SDK_OPERATION_MAX));
  if (new Set(list).size !== list.length) throw new Error(`${label} : opération dupliquée.`);
  if (within) for (const operation of list) if (!within.includes(operation)) throw new Error(`${label} : opération hors contrat de l'adaptateur (${operation}).`);
  return list;
};

export function validateConnectorDeclaration(input: ConnectorDeclarationInput, adapter: JourneyAdapter, declaredBy: unknown, at: string): ConnectorDeclaration {
  const id = shortId(input?.id, 'Identifiant de connecteur requis', 120);
  const label = text(input?.label);
  if (!label || label.length > CONNECTOR_SDK_LABEL_MAX) throw new Error(`Libellé de connecteur requis (${CONNECTOR_SDK_LABEL_MAX} caractères au maximum).`);
  const readOperations = operationList(input?.readOperations, 'Opérations de lecture requises', CONNECTOR_SDK_MAX_OPERATIONS, adapter.operations);
  const writeOperationsInput = input?.writeOperations;
  const writeOperations = Array.isArray(writeOperationsInput) && writeOperationsInput.length > 0
    ? operationList(writeOperationsInput, 'Opérations d\'écriture invalides', CONNECTOR_SDK_MAX_OPERATIONS)
    : [];
  const writes = text(input?.writes) as ConnectorSdkWrites;
  if (!CONNECTOR_SDK_WRITES.includes(writes)) throw new Error('Politique d\'écriture requise (off ou draft).');
  if (writes === 'draft' && writeOperations.length === 0) throw new Error('Une politique d\'écriture draft exige au moins une opération d\'écriture déclarée.');
  const scopes = operationList(input?.scopes, 'Scopes requis', CONNECTOR_SDK_MAX_SCOPES, adapter.scopes);
  const mappingInput = input?.mapping;
  if (typeof mappingInput !== 'object' || mappingInput === null || Array.isArray(mappingInput)) throw new Error('Mappage requis (objet type vers genre d\'événement).');
  const mappingKeys = Object.keys(mappingInput);
  if (mappingKeys.length < 1 || mappingKeys.length > CONNECTOR_SDK_MAX_MAPPINGS) throw new Error(`Mappage requis (1 à ${CONNECTOR_SDK_MAX_MAPPINGS} entrées).`);
  const mapping: Record<string, JourneyEventKind> = {};
  for (const key of mappingKeys) {
    if (!(key in adapter.recordKinds)) throw new Error(`Mappage hors contrat de l'adaptateur (${key}).`);
    const kind = (mappingInput as Record<string, unknown>)[key];
    if (kind !== adapter.recordKinds[key]) throw new Error(`Mappage incohérent avec le contrat de l'adaptateur (${key}).`);
    mapping[key] = adapter.recordKinds[key];
  }
  const pagination = adapter.pagination;
  const pageSize = intOf(input?.pageSize, 'Taille de page requise', 1, adapter.pageSize);
  const maxCallsPerRun = intOf(input?.maxCallsPerRun, 'Budget d\'appels par exécution requis', 1, adapter.maxCallsPerRun);
  const maxCallsPerDay = intOf(input?.maxCallsPerDay, 'Quota d\'appels par jour requis', maxCallsPerRun, CONNECTOR_SDK_MAX_CALLS_PER_DAY);
  const maxCostUnitsPerMonth = intOf(input?.maxCostUnitsPerMonth, 'Budget de coûts mensuel requis', 0, CONNECTOR_SDK_MAX_COST_UNITS_PER_MONTH);
  const maxRetries = intOf(input?.maxRetries, 'Nombre de tentatives requis', 0, adapter.maxRetries);
  const idempotencyKey = text(input?.idempotencyKey) as ConnectorSdkIdempotencyKey;
  if (!CONNECTOR_SDK_IDEMPOTENCY_KEYS.includes(idempotencyKey)) throw new Error('Seul le schéma d\'idempotence prouvé est accepté (adapter:externalId).');
  const credentialHandling = text(input?.credentialHandling) as ConnectorSdkCredentialHandling;
  if (!CONNECTOR_SDK_CREDENTIAL_HANDLINGS.includes(credentialHandling)) throw new Error('Seule une référence opaque d\'identifiant côté opérateur est acceptée (operatorRef), jamais un secret stocké.');
  const retentionDays = intOf(input?.retentionDays, 'Rétention requise', 1, CONNECTOR_SDK_MAX_RETENTION_DAYS);
  const disconnectBehavior = text(input?.disconnectBehavior) as ConnectorSdkDisconnectBehavior;
  if (!CONNECTOR_SDK_DISCONNECT_BEHAVIORS.includes(disconnectBehavior)) throw new Error('Comportement de déconnexion requis (purge ou retain).');
  return { id, adapterId: adapter.id, label, readOperations, writeOperations, writes, scopes, mapping, pagination, pageSize, maxCallsPerRun, maxCallsPerDay, maxCostUnitsPerMonth, maxRetries, idempotencyKey, credentialHandling, retentionDays, disconnectBehavior, note: bounded(input?.note, CONNECTOR_SDK_NOTE_MAX), declaredBy: principal(declaredBy, 'Déclarant'), declaredAt: timestamp(at) };
}

/** The effective contract of one declaration: the declared, narrowed
 * bounds together with the adapter's own identity, deterministic from the
 * declaration alone. */
export interface ConnectorContract {
  version: number;
  declarationId: string;
  adapterId: JourneyAdapterId;
  kind: 'commerce' | 'crm';
  sourceChannel: string;
  label: string;
  readOperations: string[];
  writeOperations: string[];
  writes: ConnectorSdkWrites;
  scopes: string[];
  mapping: Record<string, JourneyEventKind>;
  pagination: 'cursor' | 'page';
  pageSize: number;
  maxCallsPerRun: number;
  maxCallsPerDay: number;
  maxCostUnitsPerMonth: number;
  maxRetries: number;
  idempotencyKey: ConnectorSdkIdempotencyKey;
  credentialHandling: ConnectorSdkCredentialHandling;
  retentionDays: number;
  disconnectBehavior: ConnectorSdkDisconnectBehavior;
}

export function connectorContractOf(declaration: ConnectorDeclaration): ConnectorContract {
  const adapter = journeyAdapterOf(declaration.adapterId);
  return {
    version: CONNECTOR_SDK_VERSION,
    declarationId: declaration.id,
    adapterId: adapter.id,
    kind: adapter.kind,
    sourceChannel: adapter.sourceChannel,
    label: declaration.label,
    readOperations: declaration.readOperations.slice(),
    writeOperations: declaration.writeOperations.slice(),
    writes: declaration.writes,
    scopes: declaration.scopes.slice(),
    mapping: { ...declaration.mapping },
    pagination: declaration.pagination,
    pageSize: declaration.pageSize,
    maxCallsPerRun: declaration.maxCallsPerRun,
    maxCallsPerDay: declaration.maxCallsPerDay,
    maxCostUnitsPerMonth: declaration.maxCostUnitsPerMonth,
    maxRetries: declaration.maxRetries,
    idempotencyKey: declaration.idempotencyKey,
    credentialHandling: declaration.credentialHandling,
    retentionDays: declaration.retentionDays,
    disconnectBehavior: declaration.disconnectBehavior,
  };
}

/** One bounded connector run plan: the caller's declared page budget and
 * retry count, within the declaration's own narrowed bounds. An
 * over-budget plan is a refusal, never a silent clamp. */
export interface ConnectorRunPlan {
  id: string;
  declarationId: string;
  pages: number;
  calls: number;
  retryCount: number;
}

export interface ConnectorRunInput {
  id?: unknown;
  pages?: unknown;
  retryCount?: unknown;
}

export function planConnectorRun(declaration: ConnectorDeclaration, input: ConnectorRunInput): ConnectorRunPlan {
  const id = shortId(input?.id, 'Identifiant d\'exécution requis', 120);
  const pages = intOf(input?.pages, 'Budget de pages requis', 1, declaration.maxCallsPerRun);
  const retryCount = intOf(input?.retryCount, 'Nombre de tentatives requis', 0, declaration.maxRetries);
  return { id, declarationId: declaration.id, pages, calls: pages, retryCount };
}

/** A fail-closed quota verdict over the declared daily call quota and the
 * declared monthly cost budget: every breach is an explicit refusal,
 * nothing is ever clamped or silently absorbed. */
export interface ConnectorQuotaUsage {
  callsToday: number;
  costUnitsThisMonth: number;
}

export interface ConnectorQuotaVerdict {
  allowed: boolean;
  refusals: string[];
  withinDailyCalls: boolean;
  withinMonthlyCost: boolean;
}

export function checkConnectorQuota(declaration: ConnectorDeclaration, usage: ConnectorQuotaUsage, requestedCalls: number): ConnectorQuotaVerdict {
  const callsToday = intOf(usage?.callsToday, 'Appels du jour requis', 0, Number.MAX_SAFE_INTEGER);
  const costUnitsThisMonth = intOf(usage?.costUnitsThisMonth, 'Coûts du mois requis', 0, Number.MAX_SAFE_INTEGER);
  const requested = intOf(requestedCalls, 'Appels demandés requis', 1, Number.MAX_SAFE_INTEGER);
  if (requested > declaration.maxCallsPerRun) throw new Error(`Budget d'appels par exécution dépassé (${requested} > ${declaration.maxCallsPerRun}) : refus, jamais un ajustement silencieux.`);
  const refusals: string[] = [];
  const withinDailyCalls = callsToday + requested <= declaration.maxCallsPerDay;
  if (!withinDailyCalls) refusals.push(`Quota quotidien d'appels dépassé (${callsToday} + ${requested} > ${declaration.maxCallsPerDay}).`);
  const withinMonthlyCost = costUnitsThisMonth <= declaration.maxCostUnitsPerMonth;
  if (!withinMonthlyCost) refusals.push(`Budget mensuel de coûts dépassé (${costUnitsThisMonth} > ${declaration.maxCostUnitsPerMonth}).`);
  return { allowed: refusals.length === 0, refusals, withinDailyCalls, withinMonthlyCost };
}

/** The declared disconnect plan: what happens to the imported data and to
 * the opaque credential reference when the connector is disconnected. The
 * credential reference is always dropped, in both behaviors. */
export interface ConnectorDisconnectPlan {
  behavior: ConnectorSdkDisconnectBehavior;
  actions: string[];
}

export function connectorDisconnectPlan(declaration: ConnectorDeclaration): ConnectorDisconnectPlan {
  if (declaration.disconnectBehavior === 'purge') {
    return { behavior: 'purge', actions: ['Les imports de ce connecteur sont supprimés pour de bon.', 'La référence opaque d\'identifiant est retirée.', 'La déclaration reste pour traçabilité.'] };
  }
  return { behavior: 'retain', actions: ['Les imports de ce connecteur sont conservés avec leur provenance.', 'La référence opaque d\'identifiant est retirée.', 'La déclaration reste pour traçabilité.'] };
}

/** The idempotency key of one external record: exactly the G05.03
 * mapping's dedup key scheme, deterministic from the declaration alone. */
export function connectorIdempotencyKeyOf(declaration: ConnectorDeclaration, externalId: string): string {
  return `${declaration.adapterId}:${externalId}`.slice(0, 300);
}
