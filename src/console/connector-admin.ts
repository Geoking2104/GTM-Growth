/** G09.02 — Reusable connector admin UI: one versioned, deterministic
 * panel per declared connector contract, built only from the tenant's own
 * stores — the G09.01 declarations and settings, the G05.03 connections,
 * qualifications and import runs. Each panel shows the connection state
 * (authorized or durably revoked), the qualification state (pending,
 * qualified or refused), the health of the observed imports (runs, mapped
 * records, reported duplicates), the freshness of the last import against
 * a declared threshold (current, stale or unknown — never a guess), and
 * the daily call usage against the declared quota, explicit and never
 * clamped. This module performs no network I/O at all and invents
 * nothing: an absent connection, qualification, run or threshold stays
 * explicitly unknown. */
import type { ConnectorDeclaration } from './connector-sdk.js';
import type { JourneyAdapterConnection, JourneyAdapterQualification } from './journey-adapters.js';
import { latestJourneyAdapterQualification } from './journey-adapters.js';
import type { JourneyAdapterRunRecord } from './journey-adapters-store.js';

export const CONNECTOR_ADMIN_VERSION = 1;
export const CONNECTOR_ADMIN_KEPT = 100;
export const CONNECTOR_ADMIN_NOTE_MAX = 500;
export const CONNECTOR_ADMIN_FRESHNESS_MAX_DAYS = 90;
/** Versioned schema note carried by every route. */
export const CONNECTOR_ADMIN_NOTE = "Une interface d'administration des connecteurs versionnée (connector-admin-v1) : un panneau réutilisable par contrat de connecteur déclaré, construit uniquement depuis les magasins du tenant — connexions autorisées ou révoquées durablement, qualification au plus tard statut déclaré, santé des imports réellement observés (exécutions, enregistrements mappés, doublons rapportés jamais fusionnés), fraîcheur de la dernière importation face à un seuil déclaré (actuelle, obsolète ou inconnue, jamais devinée) et appels du jour face au quota déclaré — chaque état absent reste explicitement inconnu et rien n'est jamais envoyé ni récupéré d'ici.";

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
const intOf = (value: unknown, label: string, min: number, max: number): number => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw new Error(`${label} (${min} à ${max}).`);
  return value;
};

/** One admin settings record per declared connector: the freshness
 * threshold of its imports, declared explicitly — freshness without a
 * declared threshold stays unknown, never guessed. */
export interface ConnectorAdminSettings {
  id: string;
  declarationId: string;
  freshnessDays: number;
  note: string;
  declaredBy: string;
  declaredAt: string;
}

export interface ConnectorAdminSettingsInput {
  id?: unknown;
  declarationId?: unknown;
  freshnessDays?: unknown;
  note?: unknown;
}

export function validateConnectorAdminSettings(input: ConnectorAdminSettingsInput, declaredBy: unknown, at: string): ConnectorAdminSettings {
  const id = shortId(input?.id, 'Identifiant de réglage requis', 120);
  const declarationId = shortId(input?.declarationId, 'Connecteur déclaré requis', 120);
  const freshnessDays = intOf(input?.freshnessDays, 'Seuil de fraîcheur requis', 1, CONNECTOR_ADMIN_FRESHNESS_MAX_DAYS);
  return { id, declarationId, freshnessDays, note: bounded(input?.note, CONNECTOR_ADMIN_NOTE_MAX), declaredBy: principal(declaredBy, 'Déclarant'), declaredAt: timestamp(at) };
}

/** One reusable admin panel: the connector contract's identity, its
 * connections and their durable revocation state, the adapter's latest
 * declared qualification, the health of the observed imports, the
 * freshness of the last import against the declared threshold, and the
 * daily call usage against the declared quota. */
export interface ConnectorAdminPanel {
  version: number;
  declarationId: string;
  adapterId: string;
  label: string;
  writes: 'off' | 'draft';
  connections: Array<{ id: string; authorizedBy: string; authorizedAt: string; revokedAt: string | null }>;
  revokedConnectionIds: string[];
  qualification: { status: string; qualifiedBy: string; qualifiedAt: string } | null;
  health: { runs: number; mapped: number; duplicates: number; lastRunAt: string | null };
  freshness: 'current' | 'stale' | 'unknown';
  quota: { callsToday: number; maxCallsPerDay: number; withinDailyCalls: boolean };
}

/** The reusable admin panels, one per declared connector contract, built
 * deterministically from the tenant's own stores at the given instant:
 * the freshness verdict stays unknown without a run or without declared
 * settings — an honest state, never a silent default. */
export function buildConnectorAdminPanels(declarations: ConnectorDeclaration[], settings: ConnectorAdminSettings[], connections: JourneyAdapterConnection[], qualifications: JourneyAdapterQualification[], runs: JourneyAdapterRunRecord[], at: string): ConnectorAdminPanel[] {
  const now = timestamp(at);
  const today = now.slice(0, 10);
  return declarations.map((declaration) => {
    const own = connections.filter((connection) => connection.adapterId === declaration.adapterId);
    const connectionIds = new Set(own.map((connection) => connection.id));
    const ownRuns = runs.filter((run) => connectionIds.has(run.connectionId));
    const lastRunAt = ownRuns.length === 0 ? null : ownRuns.map((run) => run.ranAt).sort((a, b) => a.localeCompare(b))[ownRuns.length - 1];
    const ownSettings = settings.find((entry) => entry.declarationId === declaration.id) ?? null;
    let freshness: 'current' | 'stale' | 'unknown' = 'unknown';
    if (lastRunAt !== null && ownSettings !== null) {
      const ageDays = (Date.parse(now) - Date.parse(lastRunAt)) / 86400000;
      freshness = ageDays > ownSettings.freshnessDays ? 'stale' : 'current';
    }
    const qualification = latestJourneyAdapterQualification(qualifications, declaration.adapterId);
    const callsToday = ownRuns.filter((run) => run.ranAt.slice(0, 10) === today).reduce((sum, run) => sum + run.calls, 0);
    return {
      version: CONNECTOR_ADMIN_VERSION,
      declarationId: declaration.id,
      adapterId: declaration.adapterId,
      label: declaration.label,
      writes: declaration.writes,
      connections: own.map((connection) => ({ id: connection.id, authorizedBy: connection.authorizedBy, authorizedAt: connection.authorizedAt, revokedAt: connection.revokedAt })),
      revokedConnectionIds: own.filter((connection) => connection.revokedAt !== null).map((connection) => connection.id),
      qualification: qualification === null ? null : { status: qualification.status, qualifiedBy: qualification.qualifiedBy, qualifiedAt: qualification.qualifiedAt },
      health: {
        runs: ownRuns.length,
        mapped: ownRuns.reduce((sum, run) => sum + run.mapped.length, 0),
        duplicates: ownRuns.reduce((sum, run) => sum + run.duplicates.length, 0),
        lastRunAt,
      },
      freshness,
      quota: { callsToday, maxCallsPerDay: declaration.maxCallsPerDay, withinDailyCalls: callsToday <= declaration.maxCallsPerDay },
    };
  });
}
