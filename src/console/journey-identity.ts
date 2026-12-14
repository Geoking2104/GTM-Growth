/** G05.02 — Session/contact timeline and lawful identity resolution.
 * A contact identity is never stitched heuristically: an identity link is
 * always explicit, justified by a documented basis and traceable. An
 * anonymous contact key stays anonymous absent such a link, contradictory
 * links are reported as a conflict and never auto-merged, revocation falls
 * back to anonymous, and erasing a contact removes the contact, its links
 * and the identity from its events. The timeline is assembled only from the
 * tenant's own observed journey events (G05.01), sessionized on the source
 * and a 30-minute gap, with all five journey stages always present — no
 * invented transition, no cross-key merge. */
import type { JourneyEvent, JourneyEventKind } from './journey-events.js';

export const JOURNEY_IDENTITY_VERSION = 1;
export const JOURNEY_CONTACTS_KEPT = 500;
export const JOURNEY_IDENTITY_LINKS_KEPT = 5000;
export const JOURNEY_SESSION_GAP_MS = 30 * 60_000;
export const JOURNEY_CONTACT_NOTE_MAX = 500;
export const JOURNEY_IDENTITY_EVIDENCE_MAX = 300;
/** Versioned schema note carried by every route. */
export const JOURNEY_IDENTITY_NOTE = "Une résolution d'identité versionnée (journey-identity-v1) : chaque lien d'identité est explicite, justifié par une base documentée obligatoire et traçable, l'anonyme reste anonyme sans base documentée, les conflits d'identité sont signalés et jamais fusionnés automatiquement, la révocation retombe sur l'anonyme et l'effacement d'un contact retire ses liens et son identité des événements — aucun recousage d'identité arbitraire n'existe ici.";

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

/** One canonical contact declared by an administrator — idempotent per id,
 * a correction happens in place and the declared basis lives on the link. */
export interface JourneyContact {
  id: string;
  label: string;
  note: string;
  declaredBy: string;
  declaredAt: string;
}

export interface JourneyContactInput {
  id?: unknown;
  label?: unknown;
  note?: unknown;
}

export function validateJourneyContact(input: JourneyContactInput, declaredBy: unknown, at: string): JourneyContact {
  const id = shortId(input?.id, 'Identifiant de contact requis');
  const label = text(input?.label);
  if (!label || label.length > 200) throw new Error('Libellé de contact requis (200 caractères au maximum).');
  return { id, label, note: bounded(input?.note, JOURNEY_CONTACT_NOTE_MAX), declaredBy: principal(declaredBy, 'Déclarant'), declaredAt: timestamp(at) };
}

/** The only lawful bases for binding a journey contact key to a contact:
 * each one is a documented, auditable fact — never a heuristic guess. */
export const IDENTITY_BASES = ['account-login', 'purchase-order', 'form-submission', 'crm-record', 'operator-declared'] as const;
export type IdentityBasis = typeof IDENTITY_BASES[number];

/** One explicit identity link: a contact key observed on authorized events,
 * bound to one contact under one documented basis, revocable at any time. */
export interface JourneyIdentityLink {
  id: string;
  contactId: string;
  contactKey: string;
  basis: IdentityBasis;
  evidence: string;
  declaredBy: string;
  declaredAt: string;
  revokedAt: string | null;
}

export interface JourneyIdentityLinkInput {
  id?: unknown;
  contactId?: unknown;
  contactKey?: unknown;
  basis?: unknown;
  evidence?: unknown;
}

export function validateJourneyIdentityLink(input: JourneyIdentityLinkInput, contact: JourneyContact, declaredBy: unknown, at: string): JourneyIdentityLink {
  const id = shortId(input?.id, 'Identifiant de lien requis', 120);
  if (text(input?.contactId) !== contact.id) throw new Error("Lien d'identité incohérent.");
  const contactKey = text(input?.contactKey);
  if (!contactKey || contactKey.length > 200) throw new Error('Clé de contact requise (200 caractères au maximum).');
  const basis = text(input?.basis) as IdentityBasis;
  if (!IDENTITY_BASES.includes(basis)) throw new Error('Base d\'identité requise (account-login, purchase-order, form-submission, crm-record ou operator-declared).');
  const evidence = text(input?.evidence);
  if (!evidence || evidence.length > JOURNEY_IDENTITY_EVIDENCE_MAX) throw new Error(`Justification requise (${JOURNEY_IDENTITY_EVIDENCE_MAX} caractères au maximum).`);
  return { id, contactId: contact.id, contactKey, basis, evidence, declaredBy: principal(declaredBy, 'Déclarant'), declaredAt: timestamp(at), revokedAt: null };
}

/** The resolution of one contact key: anonymous absent an active link,
 * resolved through one explicit link, and a reported conflict — never a
 * silent merge — when active links point to different contacts. */
export interface IdentityResolution {
  anonymous: boolean;
  conflict: boolean;
  contactId: string | null;
  basis: IdentityBasis | null;
  evidence: string | null;
  declaredAt: string | null;
  candidates: Array<{ contactId: string; linkId: string; basis: IdentityBasis }>;
}

const ANONYMOUS: IdentityResolution = { anonymous: true, conflict: false, contactId: null, basis: null, evidence: null, declaredAt: null, candidates: [] };

export function resolveIdentity(links: JourneyIdentityLink[], contactKey: string): IdentityResolution {
  const key = text(contactKey);
  if (!key) return ANONYMOUS;
  const active = links.filter((link) => link.contactKey === key && link.revokedAt === null);
  if (active.length === 0) return ANONYMOUS;
  const contactIds = [...new Set(active.map((link) => link.contactId))];
  if (contactIds.length > 1) {
    // Two documented bases contradict each other: every candidate is
    // reported, the identity stays unresolved and nothing is merged.
    return {
      anonymous: true, conflict: true, contactId: null, basis: null, evidence: null, declaredAt: null,
      candidates: active
        .map((link) => ({ contactId: link.contactId, linkId: link.id, basis: link.basis }))
        .sort((a, b) => a.contactId.localeCompare(b.contactId) || a.linkId.localeCompare(b.linkId)),
    };
  }
  const sorted = active.slice().sort((a, b) => a.declaredAt.localeCompare(b.declaredAt) || a.id.localeCompare(b.id));
  const chosen = sorted[sorted.length - 1];
  return { anonymous: false, conflict: false, contactId: contactIds[0], basis: chosen.basis, evidence: chosen.evidence, declaredAt: chosen.declaredAt, candidates: [] };
}

/** The five conceptual journey stages, each fed only by observed event
 * kinds — a stage with no event says zero, never an invented transition. */
export const JOURNEY_STAGES = ['discovery', 'interest', 'consideration', 'conversion', 'retention'] as const;
export type JourneyStage = typeof JOURNEY_STAGES[number];

export const JOURNEY_STAGE_BY_KIND: Record<JourneyEventKind, JourneyStage> = {
  acquisition: 'discovery',
  landing: 'interest',
  content: 'interest',
  form: 'consideration',
  call: 'conversion',
  purchase: 'conversion',
  retention: 'retention',
};

/** One observed session of one contact key: consecutive events on the same
 * source, split when the source changes or the gap exceeds 30 minutes. */
export interface TimelineSession {
  index: number;
  sourceId: string;
  startAt: string;
  endAt: string;
  eventIds: string[];
  kinds: JourneyEventKind[];
}

export interface JourneyTimeline {
  version: number;
  contactKey: string;
  identity: IdentityResolution;
  eventsTotal: number;
  firstSeen: string | null;
  lastSeen: string | null;
  sessions: TimelineSession[];
  stages: Record<JourneyStage, { count: number; eventIds: string[] }>;
}

export function buildTimeline(events: JourneyEvent[], links: JourneyIdentityLink[], contactKey: string): JourneyTimeline {
  const own = events
    .filter((event) => event.contactKey === contactKey)
    .slice()
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id));
  const sessions: TimelineSession[] = [];
  let current: JourneyEvent[] = [];
  const flush = () => {
    if (current.length === 0) return;
    const kinds: JourneyEventKind[] = [];
    for (const event of current) if (!kinds.includes(event.kind)) kinds.push(event.kind);
    sessions.push({
      index: sessions.length + 1,
      sourceId: current[0].sourceId,
      startAt: current[0].occurredAt,
      endAt: current[current.length - 1].occurredAt,
      eventIds: current.map((event) => event.id),
      kinds,
    });
    current = [];
  };
  for (const event of own) {
    const previous = current[current.length - 1];
    if (previous && (previous.sourceId !== event.sourceId || Date.parse(event.occurredAt) - Date.parse(previous.occurredAt) > JOURNEY_SESSION_GAP_MS)) flush();
    current.push(event);
  }
  flush();
  const stages = Object.fromEntries(JOURNEY_STAGES.map((stage) => [stage, { count: 0, eventIds: [] as string[] }])) as Record<JourneyStage, { count: number; eventIds: string[] }>;
  for (const event of own) {
    const bucket = stages[JOURNEY_STAGE_BY_KIND[event.kind]];
    bucket.count += 1;
    bucket.eventIds.push(event.id);
  }
  return {
    version: JOURNEY_IDENTITY_VERSION,
    contactKey,
    identity: resolveIdentity(links, contactKey),
    eventsTotal: own.length,
    firstSeen: own.length > 0 ? own[0].occurredAt : null,
    lastSeen: own.length > 0 ? own[own.length - 1].occurredAt : null,
    sessions,
    stages,
  };
}

/** Exactly what erasing one contact removes: every link of the contact
 * (revoked or not) and the identity of the events bound by its still-active
 * keys. A revoked link no longer asserts identity, so its key is left alone;
 * the other event facts stay untouched. */
export interface ErasureManifest {
  linkIds: string[];
  contactKeys: string[];
  eventIds: string[];
}

export function erasureManifest(contact: JourneyContact, links: JourneyIdentityLink[], events: JourneyEvent[]): ErasureManifest {
  const own = links.filter((link) => link.contactId === contact.id);
  const linkIds = own.map((link) => link.id).sort((a, b) => a.localeCompare(b));
  const contactKeys = [...new Set(own.filter((link) => link.revokedAt === null).map((link) => link.contactKey))].sort((a, b) => a.localeCompare(b));
  const eventIds = events
    .filter((event) => event.contactKey !== null && contactKeys.includes(event.contactKey))
    .map((event) => event.id)
    .sort((a, b) => a.localeCompare(b));
  return { linkIds, contactKeys, eventIds };
}
