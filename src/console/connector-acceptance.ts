/** G09.04 — Acceptance per adapter: a real authorized sandbox or a
 * consenting pilot, fixtures, negative permission tests, and external
 * writes off by default. Each recorded acceptance carries the written
 * evidence of the real authorized sandbox or consenting pilot (the
 * G05.03 qualification in progress or already declared), one fixture
 * page of records mapped fail-closed through the adapter's own
 * contract into the journey event schema, the six negative permission
 * checks each recorded as an explicit refusal (an acceptance may only
 * record refusals, never a passed check), and a write policy that must
 * stay 'off' — external writes remain disabled by default and are
 * never executed from here. This module performs no network I/O at
 * all: nothing is ever fetched, sent or published. */
import { JOURNEY_ADAPTER_IDS, journeyAdapterOf, latestJourneyAdapterQualification, mapJourneyAdapterRecord, type JourneyAdapter, type JourneyAdapterId, type JourneyAdapterQualification, type JourneyAdapterRecordInput } from './journey-adapters.js';
import { JOURNEY_EVENT_BATCH_MAX, type JourneyEventKind, type JourneyEventSource } from './journey-events.js';

export const CONNECTOR_ACCEPTANCE_VERSION = 1;
export const CONNECTOR_ACCEPTANCE_KEPT = 100;
export const CONNECTOR_ACCEPTANCE_EVIDENCE_MAX = 600;
export const CONNECTOR_ACCEPTANCE_NOTE_MAX = 500;
/** Versioned schema note carried by every route. */
export const CONNECTOR_ACCEPTANCE_NOTE = "Une acceptation par adaptateur versionnée (connector-acceptance-v1) : chaque enregistrement porte la justification écrite d'un bac à sable autorisé réel ou d'un pilote consentant, une fixture d'enregistrements mappée en bloc sinon refusée vers le schéma d'événements selon le contrat de l'adaptateur, les six contrôles de permission négatifs chacun consigné comme refus explicite (jamais un contrôle réussi), et une politique d'écriture strictement off — les écritures externes restent désactivées par défaut et rien n'est jamais exécuté, récupéré ni envoyé d'ici.";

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

/** The two accepted kinds of real acceptance: a real authorized sandbox,
 * or a consenting pilot — never a simulated or presumed one. */
export const CONNECTOR_ACCEPTANCE_KINDS = ['authorized-sandbox', 'consenting-pilot'] as const;
export type ConnectorAcceptanceKind = typeof CONNECTOR_ACCEPTANCE_KINDS[number];

/** The closed list of negative permission checks every acceptance must
 * record: an unqualified import is refused, a revoked connection is
 * refused, an unknown record type is refused, an over-budget page is
 * refused, a future-dated record is refused, and an external write is
 * refused — writes stay off by default. */
export const CONNECTOR_ACCEPTANCE_NEGATIVE_CHECKS = ['unqualified-import', 'revoked-connection', 'unknown-record-type', 'over-budget-page', 'future-dated-record', 'external-write'] as const;
export type ConnectorAcceptanceNegativeCheck = typeof CONNECTOR_ACCEPTANCE_NEGATIVE_CHECKS[number];

/** The only accepted write policy of an acceptance: off — external
 * writes are disabled by default and never executed from here. */
export const CONNECTOR_ACCEPTANCE_WRITES = ['off'] as const;
export type ConnectorAcceptanceWrites = typeof CONNECTOR_ACCEPTANCE_WRITES[number];

/** The fixture of one acceptance: a bounded page of records, mapped in
 * full through the adapter's own contract before anything is recorded
 * — an unknown record type, an out-of-bounds page or a duplicate dedup
 * key inside the fixture is a refusal, never a silent partial fixture. */
export interface ConnectorAcceptanceFixture {
  records: number;
  mappedIds: string[];
  dedupKeys: string[];
  kinds: JourneyEventKind[];
}

/** One recorded acceptance per adapter: the written evidence of the
 * real authorized sandbox or consenting pilot, the mapped fixture, the
 * six negative checks each recorded as a refusal, and the off write
 * policy. */
export interface ConnectorAcceptance {
  id: string;
  adapterId: JourneyAdapterId;
  kind: ConnectorAcceptanceKind;
  evidence: string;
  fixture: ConnectorAcceptanceFixture;
  negativeChecks: Array<{ check: ConnectorAcceptanceNegativeCheck; verdict: 'refused' }>;
  writes: ConnectorAcceptanceWrites;
  note: string;
  acceptedBy: string;
  acceptedAt: string;
}

export interface ConnectorAcceptanceInput {
  id?: unknown;
  adapterId?: unknown;
  kind?: unknown;
  evidence?: unknown;
  fixtureRecords?: unknown;
  negativeChecks?: unknown;
  writes?: unknown;
  note?: unknown;
}

export function validateConnectorAcceptance(input: ConnectorAcceptanceInput, acceptedBy: unknown, at: string): ConnectorAcceptance {
  const id = shortId(input?.id, 'Identifiant d\'acceptation requis', 120);
  const adapter = journeyAdapterOf(input?.adapterId);
  const kind = text(input?.kind) as ConnectorAcceptanceKind;
  if (!CONNECTOR_ACCEPTANCE_KINDS.includes(kind)) throw new Error('Type d\'acceptation requis (authorized-sandbox ou consenting-pilot).');
  const evidence = text(input?.evidence);
  if (!evidence || evidence.length > CONNECTOR_ACCEPTANCE_EVIDENCE_MAX) throw new Error(`Justification d'acceptation requise (${CONNECTOR_ACCEPTANCE_EVIDENCE_MAX} caractères au maximum) : un bac à sable autorisé réel ou un pilote consentant.`);
  const accepted = principal(acceptedBy, 'Acceptant');
  const atIso = timestamp(at);
  /** The fixture is mapped against a synthetic acceptance source of the
   * adapter's own channel: it never touches the tenant's stores. */
  const fixtureSource: JourneyEventSource = { id: `acceptance-${adapter.id}`, channel: adapter.sourceChannel, label: `Fixture d'acceptation (${adapter.label})`, authorizedBy: accepted, authorizedAt: atIso, note: '' };
  const fixtureInput = input?.fixtureRecords;
  if (!Array.isArray(fixtureInput) || fixtureInput.length < 1 || fixtureInput.length > JOURNEY_EVENT_BATCH_MAX) throw new Error(`Une fixture d'enregistrements requise (1 à ${JOURNEY_EVENT_BATCH_MAX}).`);
  const events = (fixtureInput as unknown[]).map((record) => mapJourneyAdapterRecord(adapter, record as JourneyAdapterRecordInput, fixtureSource, accepted, atIso));
  const seen = new Set<string>();
  for (const event of events) {
    if (event.dedupKey === null) continue;
    if (seen.has(event.dedupKey)) throw new Error('Clé de déduplication en double dans la fixture.');
    seen.add(event.dedupKey);
  }
  const fixture: ConnectorAcceptanceFixture = {
    records: events.length,
    mappedIds: events.map((event) => event.id),
    dedupKeys: events.map((event) => event.dedupKey as string),
    kinds: [...new Set(events.map((event) => event.kind))].sort(),
  };
  /** Every negative permission check must be recorded, each as an
   * explicit refusal — a passed or missing check voids the acceptance. */
  const checksInput = input?.negativeChecks;
  if (!Array.isArray(checksInput) || checksInput.length !== CONNECTOR_ACCEPTANCE_NEGATIVE_CHECKS.length) throw new Error(`Les six contrôles de permission négatifs sont requis (${CONNECTOR_ACCEPTANCE_NEGATIVE_CHECKS.join(', ')}).`);
  const negativeChecks: Array<{ check: ConnectorAcceptanceNegativeCheck; verdict: 'refused' }> = CONNECTOR_ACCEPTANCE_NEGATIVE_CHECKS.map((expected) => {
    const entry = checksInput.find((item) => text((item as { check?: unknown })?.check) === expected);
    if (!entry) throw new Error(`Contrôle négatif manquant (${expected}).`);
    if (text((entry as { verdict?: unknown })?.verdict) !== 'refused') throw new Error(`Un contrôle négatif ne peut être consigné que comme refus (${expected}).`);
    return { check: expected, verdict: 'refused' };
  });
  /** The write policy must stay off: external writes are disabled by
   * default and no acceptance ever executes one. */
  const writes = text(input?.writes) as ConnectorAcceptanceWrites;
  if (!CONNECTOR_ACCEPTANCE_WRITES.includes(writes)) throw new Error('Seule la politique d\'écriture off est acceptée : les écritures externes restent désactivées par défaut.');
  return { id, adapterId: adapter.id, kind, evidence, fixture, negativeChecks, writes, note: bounded(input?.note, CONNECTOR_ACCEPTANCE_NOTE_MAX), acceptedBy: accepted, acceptedAt: atIso };
}

/** The latest recorded acceptance of one adapter, deterministically. */
export function latestConnectorAcceptance(acceptances: ConnectorAcceptance[], adapterId: JourneyAdapterId): ConnectorAcceptance | null {
  const own = acceptances.filter((acceptance) => acceptance.adapterId === adapterId);
  if (own.length === 0) return null;
  const sorted = own.slice().sort((a, b) => a.acceptedAt.localeCompare(b.acceptedAt) || a.id.localeCompare(b.id));
  return sorted[sorted.length - 1];
}

/** One acceptance panel per declared adapter: the adapter's latest
 * qualification, its latest recorded acceptance, and the computed
 * verdict — accepted only when the adapter is qualified by a real
 * authorized sandbox or consenting pilot, the recorded acceptance
 * covers every negative check as a refusal and its write policy is off.
 * Every state is computed, never presumed. */
export interface ConnectorAcceptancePanel {
  version: number;
  adapterId: JourneyAdapterId;
  adapterLabel: string;
  kind: ConnectorAcceptanceKind | null;
  evidence: string | null;
  qualification: { status: string; qualifiedBy: string; qualifiedAt: string } | null;
  fixture: ConnectorAcceptanceFixture | null;
  negativeChecks: Array<{ check: ConnectorAcceptanceNegativeCheck; verdict: 'refused' }> | null;
  writes: ConnectorAcceptanceWrites | null;
  verdict: 'accepted' | 'qualified-pending' | 'unqualified';
}

export function buildConnectorAcceptancePanels(acceptances: ConnectorAcceptance[], qualifications: JourneyAdapterQualification[]): ConnectorAcceptancePanel[] {
  return JOURNEY_ADAPTER_IDS.map((adapterId) => {
    const adapter: JourneyAdapter = journeyAdapterOf(adapterId);
    const acceptance = latestConnectorAcceptance(acceptances, adapterId);
    const qualification = latestJourneyAdapterQualification(qualifications, adapterId);
    /** The verdict is computed from the stored records, never presumed:
     * a drifted or incomplete acceptance stays pending, not accepted. */
    const checksAllRefused = acceptance !== null
      && acceptance.negativeChecks.length === CONNECTOR_ACCEPTANCE_NEGATIVE_CHECKS.length
      && acceptance.negativeChecks.every((entry) => entry.verdict === 'refused');
    const writesOff = acceptance === null || acceptance.writes === 'off';
    const qualified = qualification !== null && qualification.status === 'qualified';
    const verdict: ConnectorAcceptancePanel['verdict'] = qualified && acceptance !== null && checksAllRefused && writesOff
      ? 'accepted'
      : qualified ? 'qualified-pending' : 'unqualified';
    return {
      version: CONNECTOR_ACCEPTANCE_VERSION,
      adapterId,
      adapterLabel: adapter.label,
      kind: acceptance === null ? null : acceptance.kind,
      evidence: acceptance === null ? null : acceptance.evidence,
      qualification: qualification === null ? null : { status: qualification.status, qualifiedBy: qualification.qualifiedBy, qualifiedAt: qualification.qualifiedAt },
      fixture: acceptance === null ? null : acceptance.fixture,
      negativeChecks: acceptance === null ? null : acceptance.negativeChecks,
      writes: acceptance === null ? null : acceptance.writes,
      verdict,
    };
  });
}

/** The acceptance coverage of every declared adapter: an honest,
 * computed verdict per adapter and across the whole set. */
export interface ConnectorAcceptanceCoverage {
  version: number;
  adapters: number;
  accepted: number;
  qualifiedPending: number;
  unqualified: string[];
  externalWritesOff: boolean;
}

export function connectorAcceptanceCoverage(panels: ConnectorAcceptancePanel[]): ConnectorAcceptanceCoverage {
  const unqualified = panels.filter((panel) => panel.verdict === 'unqualified').map((panel) => panel.adapterId);
  return {
    version: CONNECTOR_ACCEPTANCE_VERSION,
    adapters: panels.length,
    accepted: panels.filter((panel) => panel.verdict === 'accepted').length,
    qualifiedPending: panels.filter((panel) => panel.verdict === 'qualified-pending').length,
    unqualified,
    externalWritesOff: panels.every((panel) => panel.writes === null || panel.writes === 'off'),
  };
}
