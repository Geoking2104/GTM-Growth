/** G04.06 — Digital PR and citation prospecting linked to CRM. A
 * prospect is an evidence-backed candidate: a public outlet page that
 * proves the opportunity, the CRM contact it is linked to, and the
 * user-written relevance and rationale. A pitch exists only after an
 * explicit confirmation, at most one per prospect, and revocation is
 * durable — a revoked prospect never receives a pitch again. This module
 * validates and computes: it never sends, messages or publishes
 * anything. No autonomous unsolicited outreach exists here. */
export const DIGITAL_PR_VERSION = 1;
export const PR_PROSPECTS_KEPT = 1000;
export const PR_PITCHES_KEPT = 1000;
/** Anti-spam cadence: one prospect receives at most one pitch, ever —
 * a withdrawn pitch does not free the slot. */
export const PR_PITCH_MAX_PER_PROSPECT = 1;
export const PR_PITCH_NOTE_MAX = 500;
export const PR_MESSAGE_MAX = 2000;
/** Versioned pipeline note carried by every route. */
export const PR_NOTE = "Une prospection PR et citations versionnée (digital-pr-v1) : chaque prospect est un candidat adossé à une preuve publique, lié à un contact CRM déclaré, avec une pertinence et une justification écrites ; un pitch n'existe qu'après confirmation explicite, au maximum un par prospect, et toute révocation est durable ; aucune prospection non sollicitée n'est envoyée depuis ici.";

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const bounded = (value: unknown, max: number): string => text(value).slice(0, max);
const shortId = (value: unknown, label: string): string => {
  const id = text(value);
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error(`${label} (80 caractères au maximum).`);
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
/** A required public HTTP(S) URL: an opaque proof or contact address —
 * never a credentials-carrying or private one. */
const publicUrl = (value: unknown, label: string): string => {
  const url = text(value);
  if (!url) throw new Error(`${label} requise.`);
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error(`${label} publique HTTP(S) requise.`); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || !parsed.hostname) throw new Error(`${label} publique HTTP(S) requise.`);
  return parsed.href;
};

export type PrPitchChannel = 'email' | 'form' | 'dm';
export const PR_PITCH_CHANNELS = ['email', 'form', 'dm'] as const;
export type PrProspectStatus = 'active' | 'revoked';
export type PrPitchStatus = 'confirmed' | 'withdrawn';

/** One evidence-backed PR/citation candidate: a public outlet page that
 * proves the opportunity, the declared CRM contact it is linked to, and
 * the user-written relevance and rationale. */
export interface PrProspect {
  id: string;
  outlet: string;
  evidenceUrl: string;
  crmContactKey: string;
  relevance: string;
  rationale: string;
  status: PrProspectStatus;
  revokedAt: string | null;
  revokedBy: string | null;
  revocationReason: string | null;
  createdBy: string;
  createdAt: string;
}

export interface PrProspectInput {
  id?: unknown;
  outlet?: unknown;
  evidenceUrl?: unknown;
  crmContactKey?: unknown;
  relevance?: unknown;
  rationale?: unknown;
}

export function validatePrProspect(input: PrProspectInput, createdBy: string, at: string): PrProspect {
  const id = shortId(input?.id, 'Identifiant de prospect requis');
  const outlet = text(input?.outlet);
  if (!outlet || outlet.length > 200) throw new Error('Média ou sortie requis (200 caractères au maximum).');
  const evidenceUrl = publicUrl(input?.evidenceUrl, 'Preuve');
  const crmContactKey = text(input?.crmContactKey);
  if (!crmContactKey || crmContactKey.length > 200) throw new Error('Contact CRM lié requis (200 caractères au maximum) : un prospect sans lien CRM est un refus.');
  const relevance = text(input?.relevance);
  if (!relevance || relevance.length > 600) throw new Error('Pertinence requise (600 caractères au maximum).');
  const rationale = text(input?.rationale);
  if (!rationale || rationale.length > 600) throw new Error('Justification requise (600 caractères au maximum).');
  return { id, outlet, evidenceUrl, crmContactKey, relevance, rationale, status: 'active', revokedAt: null, revokedBy: null, revocationReason: null, createdBy: principal(createdBy, 'Créateur'), createdAt: timestamp(at) };
}

/** Durable revocation: the prospect keeps its trace and never receives a
 * pitch again. Revocable at any time, for any declared reason. */
export function revokePrProspect(prospect: PrProspect, revokedBy: unknown, at: string, reason?: unknown): PrProspect {
  if (prospect.status === 'revoked') throw new Error('Prospect déjà révoqué : la révocation est durable.');
  return { ...prospect, status: 'revoked', revokedAt: timestamp(at), revokedBy: principal(revokedBy, 'Révocateur'), revocationReason: bounded(reason, PR_PITCH_NOTE_MAX) };
}

/** One confirmed outreach draft, linked to its prospect — prepared and
 * traced here, never sent from this module. */
export interface PrPitch {
  id: string;
  prospectId: string;
  channel: PrPitchChannel;
  subject: string;
  message: string;
  note: string;
  status: PrPitchStatus;
  withdrawnAt: string | null;
  withdrawnBy: string | null;
  confirmedBy: string;
  confirmedAt: string;
}

export interface PrPitchInput {
  id?: unknown;
  prospectId?: unknown;
  channel?: unknown;
  subject?: unknown;
  message?: unknown;
  note?: unknown;
  confirmed?: unknown;
}

/** A pitch exists only after an explicit confirmation, only against an
 * active prospect, and the anti-spam cadence allows at most one pitch
 * per prospect — ever: a withdrawn pitch does not free the slot. */
export function validatePrPitch(input: PrPitchInput, prospect: PrProspect, existingPitches: PrPitch[], confirmedBy: unknown, at: string): PrPitch {
  const id = shortId(input?.id, 'Identifiant de pitch requis');
  if (text(input?.prospectId) !== prospect.id) throw new Error('Pitch incohérent avec son prospect.');
  if (prospect.status !== 'active') throw new Error('Prospect révoqué : aucun pitch ne peut plus être préparé, la révocation est durable.');
  if (input?.confirmed !== true) throw new Error('Confirmation explicite requise : un pitch non confirmé n\'est jamais enregistré.');
  const channel = text(input?.channel) as PrPitchChannel;
  if (!PR_PITCH_CHANNELS.includes(channel)) throw new Error('Canal requis (email, form ou dm).');
  const subject = text(input?.subject);
  if (!subject || subject.length > 200) throw new Error('Objet du pitch requis (200 caractères au maximum).');
  const message = text(input?.message);
  if (!message || message.length > PR_MESSAGE_MAX) throw new Error(`Message du pitch requis (${PR_MESSAGE_MAX} caractères au maximum).`);
  const already = existingPitches.filter(pitch => pitch.prospectId === prospect.id && pitch.id !== id);
  if (already.length >= PR_PITCH_MAX_PER_PROSPECT) throw new Error(`Politique anti-spam : un prospect reçoit au maximum ${PR_PITCH_MAX_PER_PROSPECT} pitch, retiré ou non.`);
  return { id, prospectId: prospect.id, channel, subject, message, note: bounded(input?.note, PR_PITCH_NOTE_MAX), status: 'confirmed', withdrawnAt: null, withdrawnBy: null, confirmedBy: principal(confirmedBy, 'Confirmateur'), confirmedAt: timestamp(at) };
}

/** Withdrawal of a pitch: the draft is retired and traced, never sent,
 * and the prospect's anti-spam slot stays consumed. */
export function withdrawPrPitch(pitch: PrPitch, withdrawnBy: unknown, at: string): PrPitch {
  if (pitch.status === 'withdrawn') throw new Error('Pitch déjà retiré.');
  return { ...pitch, status: 'withdrawn', withdrawnAt: timestamp(at), withdrawnBy: principal(withdrawnBy, 'Retirant') };
}

/** Versioned counters; never a rate, never a score. */
export interface PrSummary { version: number; prospects: number; activeProspects: number; revokedProspects: number; pitches: number; withdrawnPitches: number; }

export function prSummary(prospects: PrProspect[], pitches: PrPitch[]): PrSummary {
  return {
    version: DIGITAL_PR_VERSION,
    prospects: prospects.length,
    activeProspects: prospects.filter(prospect => prospect.status === 'active').length,
    revokedProspects: prospects.filter(prospect => prospect.status === 'revoked').length,
    pitches: pitches.length,
    withdrawnPitches: pitches.filter(pitch => pitch.status === 'withdrawn').length,
  };
}
