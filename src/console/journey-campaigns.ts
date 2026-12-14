/** G05.07 — Lifecycle campaign drafts and supervised execution. A campaign
 * draft always targets a declared lifecycle segment rule, an authorized
 * adapter connection and an explicit consent reference; nothing is ever
 * sent from this module. Test mode comes first, execution is supervised by
 * an administrator, and unsubscribe or suppression controls are respected
 * before any recipient is ever selected — so no autonomous bulk outreach
 * exists here. */
import { buildSegmentReport, type SegmentRule } from './journey-segments.js';
import { journeyAdapterOf, latestJourneyAdapterQualification, type JourneyAdapter, type JourneyAdapterConnection, type JourneyAdapterQualification } from './journey-adapters.js';
import type { JourneyEvent, JourneyEventSource } from './journey-events.js';
import type { JourneyIdentityLink } from './journey-identity.js';

export const JOURNEY_CAMPAIGNS_VERSION = 1;
export const JOURNEY_CAMPAIGNS_KEPT = 100;
export const JOURNEY_CAMPAIGN_CONTROLS_KEPT = 5000;
export const JOURNEY_CAMPAIGN_EXECUTIONS_KEPT = 1000;
export const JOURNEY_CAMPAIGN_NOTE_MAX = 500;
export const JOURNEY_CAMPAIGN_LABEL_MAX = 200;
export const JOURNEY_CAMPAIGN_SUBJECT_MAX = 200;
export const JOURNEY_CAMPAIGN_BODY_MAX = 4000;
export const JOURNEY_CAMPAIGN_CONSENT_REF_MAX = 300;
export const JOURNEY_CAMPAIGN_MAX_RECIPIENTS = 1000;
export const JOURNEY_CAMPAIGN_REASON_MAX = 300;
/** Versioned schema note carried by every route. */
export const JOURNEY_CAMPAIGNS_NOTE = "Des campagnes de cycle de vie versionnées (journey-campaigns-v1) : chaque brouillon cible un segment de cycle de vie déclaré, une connexion autorisée et une référence de consentement explicite ; les désinscriptions et suppressions sont respectées avant toute sélection, le mode test vient toujours avant l'exécution supervisée, et rien n'est jamais envoyé d'ici — aucun envoi autonome de masse n'existe.";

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

/** The two durable control types: a contact who unsubscribed, and a
 * contact suppressed by the tenant. Both are respected before any
 * recipient is ever selected. */
export const JOURNEY_CAMPAIGN_CONTROL_TYPES = ['unsubscribe', 'suppression'] as const;
export type JourneyCampaignControlType = typeof JOURNEY_CAMPAIGN_CONTROL_TYPES[number];

export interface JourneyCampaignControl {
  id: string;
  type: JourneyCampaignControlType;
  contactKey: string;
  reason: string;
  declaredBy: string;
  declaredAt: string;
  note: string;
}

export interface JourneyCampaignControlInput {
  id?: unknown;
  type?: unknown;
  contactKey?: unknown;
  reason?: unknown;
  note?: unknown;
}

export function validateJourneyCampaignControl(input: JourneyCampaignControlInput, declaredBy: unknown, at: string): JourneyCampaignControl {
  const type = text(input?.type) as JourneyCampaignControlType;
  if (!JOURNEY_CAMPAIGN_CONTROL_TYPES.includes(type)) throw new Error('Type de contrôle requis (unsubscribe ou suppression).');
  const id = shortId(input?.id, 'Identifiant de contrôle requis', 120);
  const contactKey = text(input?.contactKey);
  if (!contactKey || contactKey.length > 200) throw new Error('Clé de contact requise (200 caractères au maximum).');
  const reason = text(input?.reason);
  if (!reason || reason.length > JOURNEY_CAMPAIGN_REASON_MAX) throw new Error(`Motif de contrôle requis (${JOURNEY_CAMPAIGN_REASON_MAX} caractères au maximum).`);
  return { id, type, contactKey, reason, declaredBy: principal(declaredBy, 'Déclarant'), declaredAt: timestamp(at), note: bounded(input?.note, JOURNEY_CAMPAIGN_NOTE_MAX) };
}

/** A campaign draft: an explicit lifecycle segment rule, an authorized
 * adapter connection, an explicit consent reference and an explicit
 * recipient bound. A draft is never sent; test mode comes first and
 * execution is supervised. */
export const JOURNEY_CAMPAIGN_STATUSES = ['draft', 'tested', 'executed'] as const;
export type JourneyCampaignStatus = typeof JOURNEY_CAMPAIGN_STATUSES[number];

export interface JourneyCampaign {
  id: string;
  label: string;
  connectionId: string;
  adapterId: string;
  segmentRuleId: string;
  subject: string;
  body: string;
  consentRef: string;
  maxRecipients: number;
  status: JourneyCampaignStatus;
  note: string;
  createdBy: string;
  createdAt: string;
}

export interface JourneyCampaignInput {
  id?: unknown;
  label?: unknown;
  connectionId?: unknown;
  segmentRuleId?: unknown;
  subject?: unknown;
  body?: unknown;
  consentRef?: unknown;
  maxRecipients?: unknown;
  note?: unknown;
}

/** The adapter a campaign may run through: never a revoked connection,
 * never an unqualified adapter, never a silent default. */
export function journeyCampaignAdapterOf(connection: JourneyAdapterConnection, qualifications: JourneyAdapterQualification[]): JourneyAdapter {
  if (connection.revokedAt !== null) throw new Error('Connexion révoquée : aucune campagne n\'est possible.');
  const adapter = journeyAdapterOf(connection.adapterId);
  const qualification = latestJourneyAdapterQualification(qualifications, adapter.id);
  if (!qualification || qualification.status !== 'qualified') throw new Error('Adaptateur non qualifié : une campagne exige un bac à sable autorisé ou un pilote consentant.');
  return adapter;
}

export function validateJourneyCampaign(input: JourneyCampaignInput, adapter: JourneyAdapter, rule: SegmentRule, createdBy: unknown, at: string): JourneyCampaign {
  const id = shortId(input?.id, 'Identifiant de campagne requis');
  const label = text(input?.label);
  if (!label || label.length > JOURNEY_CAMPAIGN_LABEL_MAX) throw new Error(`Libellé de campagne requis (${JOURNEY_CAMPAIGN_LABEL_MAX} caractères au maximum).`);
  const connectionId = shortId(input?.connectionId, 'Connexion autorisée requise', 120);
  const segmentRuleId = shortId(input?.segmentRuleId, 'Règle de segment requise');
  if (rule.id !== segmentRuleId) throw new Error('Règle de segment incohérente avec la campagne.');
  if (rule.kind !== 'lifecycle') throw new Error('Une campagne de cycle de vie exige une règle de segment de type lifecycle.');
  const subject = text(input?.subject);
  if (!subject || subject.length > JOURNEY_CAMPAIGN_SUBJECT_MAX) throw new Error(`Objet de campagne requis (${JOURNEY_CAMPAIGN_SUBJECT_MAX} caractères au maximum).`);
  const body = text(input?.body);
  if (!body || body.length > JOURNEY_CAMPAIGN_BODY_MAX) throw new Error(`Corps de campagne requis (${JOURNEY_CAMPAIGN_BODY_MAX} caractères au maximum).`);
  const consentRef = text(input?.consentRef);
  if (!consentRef || consentRef.length > JOURNEY_CAMPAIGN_CONSENT_REF_MAX) throw new Error(`Référence de consentement requise (${JOURNEY_CAMPAIGN_CONSENT_REF_MAX} caractères au maximum).`);
  const maxRecipients = intOf(input?.maxRecipients, 1, JOURNEY_CAMPAIGN_MAX_RECIPIENTS, `Nombre maximum de destinataires requis (entier 1 à ${JOURNEY_CAMPAIGN_MAX_RECIPIENTS}).`);
  return { id, label, connectionId, adapterId: adapter.id, segmentRuleId, subject, body, consentRef, maxRecipients, status: 'draft', note: bounded(input?.note, JOURNEY_CAMPAIGN_NOTE_MAX), createdBy: principal(createdBy, 'Créateur'), createdAt: timestamp(at) };
}

/** The audience of one campaign: the contacts whose current lifecycle
 * stage is the declared rule, reduced by the declared consent reference,
 * then by unsubscribe and suppression controls, then capped by the
 * declared recipient bound. Every exclusion is reported, never guessed. */
export interface JourneyCampaignAudience {
  segmentContacts: string[];
  withConsent: string[];
  withoutConsent: string[];
  unsubscribed: string[];
  suppressed: string[];
  eligible: string[];
  recipients: string[];
  truncated: boolean;
}

export function buildJourneyCampaignAudience(campaign: JourneyCampaign, rule: SegmentRule, sources: JourneyEventSource[], events: JourneyEvent[], links: JourneyIdentityLink[], controls: JourneyCampaignControl[], at: string): JourneyCampaignAudience {
  const report = buildSegmentReport([rule], sources, events, links, at);
  const segmentContacts = report.contacts.filter((contact) => contact.lifecycle === rule.id).map((contact) => contact.contactKey).sort((a, b) => a.localeCompare(b));
  const hasConsent = new Set(events.filter((event) => event.contactKey !== null && event.consentRef === campaign.consentRef).map((event) => event.contactKey as string));
  const withConsent = segmentContacts.filter((contactKey) => hasConsent.has(contactKey));
  const withoutConsent = segmentContacts.filter((contactKey) => !hasConsent.has(contactKey));
  const isUnsubscribed = new Set(controls.filter((control) => control.type === 'unsubscribe').map((control) => control.contactKey));
  const unsubscribed = withConsent.filter((contactKey) => isUnsubscribed.has(contactKey));
  const afterUnsubscribe = withConsent.filter((contactKey) => !isUnsubscribed.has(contactKey));
  const isSuppressed = new Set(controls.filter((control) => control.type === 'suppression').map((control) => control.contactKey));
  const suppressed = afterUnsubscribe.filter((contactKey) => isSuppressed.has(contactKey));
  const eligible = afterUnsubscribe.filter((contactKey) => !isSuppressed.has(contactKey));
  const recipients = eligible.slice(0, campaign.maxRecipients).sort((a, b) => a.localeCompare(b));
  return { segmentContacts, withConsent, withoutConsent, unsubscribed, suppressed, eligible, recipients, truncated: eligible.length > campaign.maxRecipients };
}

export interface JourneyCampaignPreview {
  version: number;
  campaignId: string;
  connectionId: string;
  adapterId: string;
  segmentRuleId: string;
  consentRef: string;
  at: string;
  audience: JourneyCampaignAudience;
}

export function buildJourneyCampaignPreview(campaign: JourneyCampaign, rule: SegmentRule, sources: JourneyEventSource[], events: JourneyEvent[], links: JourneyIdentityLink[], controls: JourneyCampaignControl[], at: string): JourneyCampaignPreview {
  return {
    version: JOURNEY_CAMPAIGNS_VERSION,
    campaignId: campaign.id,
    connectionId: campaign.connectionId,
    adapterId: campaign.adapterId,
    segmentRuleId: campaign.segmentRuleId,
    consentRef: campaign.consentRef,
    at: timestamp(at),
    audience: buildJourneyCampaignAudience(campaign, rule, sources, events, links, controls, at),
  };
}

export interface JourneyCampaignExecution {
  version: number;
  campaignId: string;
  connectionId: string;
  adapterId: string;
  segmentRuleId: string;
  consentRef: string;
  executedBy: string;
  executedAt: string;
  audience: JourneyCampaignAudience;
}

export function buildJourneyCampaignExecution(campaign: JourneyCampaign, rule: SegmentRule, sources: JourneyEventSource[], events: JourneyEvent[], links: JourneyIdentityLink[], controls: JourneyCampaignControl[], executedBy: unknown, at: string): JourneyCampaignExecution {
  return {
    version: JOURNEY_CAMPAIGNS_VERSION,
    campaignId: campaign.id,
    connectionId: campaign.connectionId,
    adapterId: campaign.adapterId,
    segmentRuleId: campaign.segmentRuleId,
    consentRef: campaign.consentRef,
    executedBy: principal(executedBy, 'Exécutant'),
    executedAt: timestamp(at),
    audience: buildJourneyCampaignAudience(campaign, rule, sources, events, links, controls, at),
  };
}
