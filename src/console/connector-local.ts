/** G09.03 — Local import path: every new functionality keeps an import
 * or local path without a mandatory paid provider. The G05.03 adapters
 * (Shopify, PrestaShop, WooCommerce, HubSpot, Pipedrive) declare the
 * record mapping of each import functionality into the G05.01 journey
 * event schema; this module declares the local path of that same
 * mapping — the operator's own records, imported locally in one
 * bounded page, with no connection, no qualification, no credential and
 * no provider, at a declared cost of zero (never an estimate). This
 * module performs no network I/O at all: nothing is ever fetched, sent
 * or published from here, and an out-of-bounds page is a refusal,
 * never a silent clamp. */
import { JOURNEY_ADAPTER_IDS, journeyAdapterOf, type JourneyAdapter, type JourneyAdapterId } from './journey-adapters.js';
import type { JourneyEventKind, JourneyEventSource } from './journey-events.js';
import { JOURNEY_EVENT_BATCH_MAX, validateJourneyEvent, type JourneyEvent } from './journey-events.js';
import type { ConnectorDeclaration } from './connector-sdk.js';

export const CONNECTOR_LOCAL_VERSION = 1;
export const CONNECTOR_LOCAL_KEPT_RUNS = 2000;
export const CONNECTOR_LOCAL_NOTE_MAX = 500;
/** Versioned schema note carried by every route. */
export const CONNECTOR_LOCAL_NOTE = "Un chemin d'import local versionné (connector-local-v1) : chaque fonctionnalité garde un chemin d'import local sans fournisseur payant obligatoire — mêmes types d'enregistrements et même mappage vers le schéma d'événements que le contrat de l'adaptateur, lot borné validé en bloc sinon refusé, idempotence par identifiant externe (local:identifiant), coût déclaré de zéro jamais estimé, aucune connexion, aucune qualification ni identifiant requis — rien n'est jamais récupéré ni envoyé d'ici.";

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const shortId = (value: unknown, label: string, max = 80): string => {
  const id = text(value);
  if (!new RegExp(`^[a-zA-Z0-9_-]{1,${max}}$`).test(id)) throw new Error(`${label} (${max} caractères au maximum).`);
  return id;
};
const timestamp = (at: string): string => {
  if (typeof at !== 'string' || Number.isNaN(Date.parse(at)) || new Date(at).toISOString() !== at) throw new Error('Horodatage ISO (UTC) requis.');
  return at;
};

/** The local idempotency scheme: the external record id, prefixed
 * 'local' — a local import never collides with a provider import of the
 * same record, both provenances stay visible side by side. */
export const CONNECTOR_LOCAL_IDEMPOTENCY_KEY = 'local:externalId';

/** The local import path of one adapter's functionality: the same
 * record mapping into the journey event schema, bounded pages, a
 * declared zero cost — and no provider, connection, qualification or
 * credential ever required. */
export interface ConnectorLocalPath {
  version: number;
  adapterId: JourneyAdapterId;
  kind: 'commerce' | 'crm';
  sourceChannel: string;
  label: string;
  recordKinds: Record<string, JourneyEventKind>;
  maxRecordsPerRun: number;
  idempotencyKey: typeof CONNECTOR_LOCAL_IDEMPOTENCY_KEY;
  costUnits: number;
  providerRequired: false;
  connectionRequired: false;
  qualificationRequired: false;
  credentialRequired: false;
}

export function connectorLocalPathOf(adapter: JourneyAdapter): ConnectorLocalPath {
  return {
    version: CONNECTOR_LOCAL_VERSION,
    adapterId: adapter.id,
    kind: adapter.kind,
    sourceChannel: adapter.sourceChannel,
    label: adapter.label,
    recordKinds: { ...adapter.recordKinds },
    maxRecordsPerRun: JOURNEY_EVENT_BATCH_MAX,
    idempotencyKey: CONNECTOR_LOCAL_IDEMPOTENCY_KEY,
    costUnits: 0,
    providerRequired: false,
    connectionRequired: false,
    qualificationRequired: false,
    credentialRequired: false,
  };
}

/** The local path of every declared adapter functionality — available
 * before and without any G09.01 declaration: the provider path is an
 * acceleration, never a dependency. */
export function connectorLocalPaths(): ConnectorLocalPath[] {
  return JOURNEY_ADAPTER_IDS.map((id) => connectorLocalPathOf(journeyAdapterOf(id)));
}

/** One local record: its type is mapped explicitly by the adapter's own
 * contract — the exact mapping the connector path uses — its consent
 * reference is required (the local source file must carry it, never an
 * invented one), and its amount is only ever a purchase fact. */
export interface ConnectorLocalRecordInput {
  externalId?: unknown;
  type?: unknown;
  contactKey?: unknown;
  pageUrl?: unknown;
  occurredAt?: unknown;
  consentRef?: unknown;
  amount?: unknown;
  detail?: unknown;
}

export function mapConnectorLocalRecord(adapter: JourneyAdapter, record: ConnectorLocalRecordInput, source: JourneyEventSource, importedBy: unknown, at: string): JourneyEvent {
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
    dedupKey: `local:${externalId}`.slice(0, 300),
    amount: record?.amount,
    detail: record?.detail,
  }, source, importedBy, at);
}

/** The whole local page is validated fail-closed before anything is
 * stored — an out-of-bounds page or a duplicate dedup key inside one
 * page is a refusal, never a silent partial import. */
export function mapConnectorLocalPage(adapter: JourneyAdapter, records: unknown, source: JourneyEventSource, importedBy: unknown, at: string): JourneyEvent[] {
  if (!Array.isArray(records) || records.length < 1 || records.length > JOURNEY_EVENT_BATCH_MAX) throw new Error(`Un lot d'enregistrements local requis (1 à ${JOURNEY_EVENT_BATCH_MAX}).`);
  const at_ = timestamp(at);
  const events = (records as ConnectorLocalRecordInput[]).map((record) => mapConnectorLocalRecord(adapter, record, source, importedBy, at_));
  const seen = new Set<string>();
  for (const event of events) {
    if (event.dedupKey === null) continue;
    if (seen.has(event.dedupKey)) throw new Error('Clé de déduplication en double dans le lot local.');
    seen.add(event.dedupKey);
  }
  return events;
}

/** The local parity audit of one declared connector contract: the
 * declared mapping is covered by the local path — computed, never
 * presumed — and the local cost is a declared zero against the
 * connector's own declared monthly budget. */
export interface ConnectorLocalAudit {
  version: number;
  declarationId: string;
  adapterId: JourneyAdapterId;
  label: string;
  localPath: ConnectorLocalPath;
  coveredKinds: string[];
  uncoveredKinds: string[];
  parity: boolean;
  connectorCostUnitsPerMonth: number;
  localCostUnitsPerMonth: number;
  providerRequired: false;
}

export function buildConnectorLocalAudit(declaration: ConnectorDeclaration): ConnectorLocalAudit {
  const adapter = journeyAdapterOf(declaration.adapterId);
  const localPath = connectorLocalPathOf(adapter);
  const keys = Object.keys(declaration.mapping);
  const uncoveredKinds = keys.filter((key) => localPath.recordKinds[key] !== declaration.mapping[key]);
  return {
    version: CONNECTOR_LOCAL_VERSION,
    declarationId: declaration.id,
    adapterId: adapter.id,
    label: declaration.label,
    localPath,
    coveredKinds: keys.filter((key) => localPath.recordKinds[key] === declaration.mapping[key]),
    uncoveredKinds,
    parity: uncoveredKinds.length === 0,
    connectorCostUnitsPerMonth: declaration.maxCostUnitsPerMonth,
    localCostUnitsPerMonth: 0,
    providerRequired: false,
  };
}

export function buildConnectorLocalAudits(declarations: ConnectorDeclaration[]): ConnectorLocalAudit[] {
  return declarations.map((declaration) => buildConnectorLocalAudit(declaration));
}

/** The coverage verdict of the tenant's declared connectors: an honest,
 * computed verdict — every declaration keeps a local path or the gap is
 * reported explicitly, never presumed away. */
export interface ConnectorLocalCoverage {
  version: number;
  audited: number;
  covered: number;
  missingLocalPath: string[];
  providerRequired: false;
}

export function connectorLocalCoverage(audits: ConnectorLocalAudit[]): ConnectorLocalCoverage {
  const missingLocalPath = audits.filter((audit) => !audit.parity).map((audit) => audit.declarationId);
  return { version: CONNECTOR_LOCAL_VERSION, audited: audits.length, covered: audits.length - missingLocalPath.length, missingLocalPath, providerRequired: false };
}
