/** G04.05 — Social listening and performance analysis from authorized
 * exports/APIs. A listening source is a declared account the user is
 * authorized to export from, with the platform terms explicitly accepted;
 * mentions are dated observations imported from that source only — a
 * future observation is a refusal, freshness stays explicit, and
 * performance aggregates only what was actually observed within an
 * explicit window. This module validates and computes: it never fetches,
 * posts, messages or stores anything. No autonomous unsolicited contact
 * exists here, and nothing is ever published from this module. */
export const SOCIAL_LISTENING_VERSION = 1;
export const LISTENING_SOURCES_KEPT = 100;
export const LISTENING_MENTIONS_KEPT = 5000;
export const LISTENING_NOTE_MAX = 500;
/** Explicit freshness threshold: the latest observation older than this
 * many days is stale, never silently current. */
export const LISTENING_STALE_DAYS = 45;
export const LISTENING_BATCH_MAX = 200;
export const SOCIAL_LISTENING_NOTE = "Une écoute sociale versionnée (social-listening-v1) : chaque source est un compte autorisé dont les conditions de plateforme sont explicitement acceptées, chaque mention est une observation datée importée depuis cette source (jamais une observation future), la fraîcheur reste explicite et les performances n'agrègent que ce qui a été observé dans une fenêtre déclarée ; aucun contact non sollicité n'est envoyé et rien n'est publié depuis ici.";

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

export const LISTENING_PLATFORMS = ['linkedin', 'x', 'instagram', 'facebook', 'tiktok', 'youtube'] as const;
export type ListeningPlatform = typeof LISTENING_PLATFORMS[number];
export type ListeningPermission = 'owner' | 'admin' | 'export';
/** One authorized listening source: a declared account the user may export
 * from, with the platform terms explicitly accepted and the declared
 * permission level. */
export interface ListeningSource {
  id: string;
  platform: ListeningPlatform;
  account: string;
  permission: ListeningPermission;
  termsAccepted: true;
  authorizedBy: string;
  authorizedAt: string;
  note: string;
}

export function validateListeningSource(input: { id?: unknown; platform?: unknown; account?: unknown; permission?: unknown; termsAccepted?: unknown; note?: unknown }, authorizedBy: string, at: string): ListeningSource {
  const id = shortId(input?.id, 'Identifiant de source requis');
  const platform = text(input?.platform) as ListeningPlatform;
  if (!LISTENING_PLATFORMS.includes(platform)) throw new Error('Plateforme requise (linkedin, x, instagram, facebook, tiktok ou youtube).');
  const account = text(input?.account);
  if (!account || account.length > 200) throw new Error('Compte autorisé requis (200 caractères au maximum).');
  const permission = text(input?.permission) as ListeningPermission;
  if (!['owner', 'admin', 'export'].includes(permission)) throw new Error("Niveau d'autorisation requis (owner, admin ou export).");
  if (input?.termsAccepted !== true) throw new Error("Acceptation explicite des conditions de la plateforme requise : une source non acceptée n'est jamais enregistrée.");
  return { id, platform, account, permission, termsAccepted: true, authorizedBy: principal(authorizedBy, 'Autorisateur'), authorizedAt: timestamp(at), note: bounded(input?.note, LISTENING_NOTE_MAX) };
}

export interface MentionMetrics { likes: number | null; comments: number | null; shares: number | null; views: number | null; }
/** One dated mention observed on one listening source: an excerpt, its
 * author and its engagement metrics as the export carried them — absent
 * metrics stay null, never invented zeros. */
export interface ListeningMention {
  id: string;
  sourceId: string;
  platform: ListeningPlatform;
  author: string;
  excerpt: string;
  url: string | null;
  keyword: string | null;
  observedAt: string;
  metrics: MentionMetrics;
  importedBy: string;
  importedAt: string;
}

const metric = (value: unknown): number | null => {
  if (value === undefined || value === null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 1_000_000_000) throw new Error('Chaque métrique est un entier positif borné, ou absente (null) — jamais une valeur inventée.');
  return parsed;
};

/** A real calendar date passes through; anything else is a refusal. */
const calendarDate = (value: unknown, label: string): string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${label} (date réelle au format YYYY-MM-DD).`);
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) throw new Error(`${label} (date réelle au format YYYY-MM-DD).`);
  return value;
};

export interface MentionInput {
  id?: unknown;
  platform?: unknown;
  author?: unknown;
  excerpt?: unknown;
  url?: unknown;
  keyword?: unknown;
  observedAt?: unknown;
  metrics?: { likes?: unknown; comments?: unknown; shares?: unknown; views?: unknown };
}

export function validateMention(input: MentionInput, source: ListeningSource, importedBy: string, at: string): ListeningMention {
  const id = shortId(input?.id, 'Identifiant de mention requis');
  const platform = text(input?.platform) as ListeningPlatform;
  if (platform !== source.platform) throw new Error("Plateforme incohérente avec la source d'écoute.");
  const author = text(input?.author);
  if (!author || author.length > 200) throw new Error('Auteur de la mention requis (200 caractères au maximum).');
  const excerpt = text(input?.excerpt);
  if (!excerpt || excerpt.length > 600) throw new Error('Extrait de la mention requis (600 caractères au maximum).');
  const url = text(input?.url);
  let href: string | null = null;
  if (url) {
    let parsed: URL;
    try { parsed = new URL(url); } catch { throw new Error('URL publique HTTP(S) requise.'); }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || !parsed.hostname) throw new Error('URL publique HTTP(S) requise.');
    href = parsed.href;
  }
  const observedRaw = input?.observedAt;
  if (typeof observedRaw !== 'string') throw new Error('Horodatage d\'observation ISO (UTC) requis.');
  const observedAt = timestamp(observedRaw);
  if (Date.parse(observedAt) > Date.parse(at) + 60_000) throw new Error('Observation future refusée : une mention est datée de son observation source, jamais de maintenant.');
  const metrics: MentionMetrics = {
    likes: metric(input?.metrics?.likes),
    comments: metric(input?.metrics?.comments),
    shares: metric(input?.metrics?.shares),
    views: metric(input?.metrics?.views),
  };
  return { id, sourceId: source.id, platform, author, excerpt, url: href, keyword: bounded(input?.keyword, 200) || null, observedAt, metrics, importedBy: principal(importedBy, 'Importateur'), importedAt: at };
}

/** A batch import is all-or-nothing: any invalid observation refuses the
 * whole batch, never a silent partial import. */
export function validateMentionBatch(input: unknown, source: ListeningSource, importedBy: string, at: string): ListeningMention[] {
  if (!Array.isArray(input) || input.length < 1 || input.length > LISTENING_BATCH_MAX) throw new Error(`Un lot de mentions requis (1 à ${LISTENING_BATCH_MAX} observations).`);
  return (input as MentionInput[]).map(item => validateMention(item, source, importedBy, at));
}

export type FreshnessStatus = 'current' | 'stale' | 'unknown';
export interface ListeningFreshness { status: FreshnessStatus; latestObservedAt: string | null; }

/** Explicit freshness of one source's observations: current within the
 * versioned threshold, stale beyond it, unknown when nothing was imported. */
export function listeningFreshness(mentions: ListeningMention[], at: string): ListeningFreshness {
  const now = Date.parse(timestamp(at));
  let latest: string | null = null;
  for (const mention of mentions) if (latest === null || mention.observedAt > latest) latest = mention.observedAt;
  if (latest === null) return { status: 'unknown', latestObservedAt: null };
  const days = Math.floor((now - Date.parse(latest)) / 86_400_000);
  return { status: days <= LISTENING_STALE_DAYS ? 'current' : 'stale', latestObservedAt: latest };
}

export interface ListeningPerformance {
  window: { from: string; to: string };
  mentions: number;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  views: number | null;
}

/** Measured aggregates over an explicit dated window: the mention count is
 * factual, each engagement total sums only what was actually observed — an
 * unobserved metric stays null, never an invented zero. */
export function listeningPerformance(mentions: ListeningMention[], from: unknown, to: unknown): ListeningPerformance {
  const start = calendarDate(from, 'Début de fenêtre requis');
  const end = calendarDate(to, 'Fin de fenêtre requis');
  if (end < start) throw new Error('Fenêtre invalide : la fin précède le début.');
  if ((Date.parse(end) - Date.parse(start)) / 86_400_000 > 366) throw new Error('Fenêtre trop longue (366 jours au maximum).');
  const inWindow = mentions.filter(mention => { const day = mention.observedAt.slice(0, 10); return day >= start && day <= end; });
  const total = (pick: (mention: ListeningMention) => number | null): number | null => {
    const values = inWindow.map(pick).filter((value): value is number => value !== null);
    return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
  };
  return { window: { from: start, to: end }, mentions: inWindow.length, likes: total(mention => mention.metrics.likes), comments: total(mention => mention.metrics.comments), shares: total(mention => mention.metrics.shares), views: total(mention => mention.metrics.views) };
}

/** Versioned counters; never a rate, never a score. */
export interface ListeningSummary { version: number; sources: number; mentions: number; }

export function listeningSummary(sources: ListeningSource[], mentions: ListeningMention[]): ListeningSummary {
  return { version: SOCIAL_LISTENING_VERSION, sources: sources.length, mentions: mentions.length };
}
