/** G04.04 — Local multi-location workspace: GBP profiles, performance,
 * listing health and supervised updates. Every location profile is verified
 * against a website the tenant owns (the check itself lives in the routes,
 * with the live tenant in hand), every performance record is a dated
 * authorized import, listing health stays explicit (a missing value is
 * missing, never invented) and every update is supervised: proposed, then
 * explicitly approved or withdrawn — nothing is ever published from here,
 * and no local rank grid is fabricated. This module validates and computes:
 * it never stores, fetches or publishes anything. */
export const LOCAL_WORKSPACE_VERSION = 1;
export const WORKSPACE_LOCATIONS_KEPT = 200;
export const WORKSPACE_PERFORMANCE_KEPT = 500;
export const WORKSPACE_UPDATES_KEPT = 500;
export const WORKSPACE_NOTE_MAX = 500;
/** Explicit freshness threshold: a performance import whose period ended
 * more than this many days ago is stale, never silently current. */
export const WORKSPACE_STALE_DAYS = 45;
export const LOCAL_WORKSPACE_NOTE = "Un espace de travail multi-établissements (local-workspace-v1) : chaque profil GBP est vérifié contre un site détenu par le tenant, chaque performance est un import daté autorisé, la santé des listings reste explicite, les mises à jour sont supervisées et jamais publiées automatiquement ; aucune grille de rang local n'est fabriquée.";

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const bounded = (value: unknown, max: number): string => text(value).slice(0, max);
const slug = (value: unknown): string => {
  const id = text(value);
  if (!/^[a-z0-9][a-z0-9-]{2,99}$/.test(id)) throw new Error("Identifiant d'établissement requis (slug : minuscules, chiffres et tirets).");
  return id;
};
const shortId = (value: unknown, label: string): string => {
  const id = text(value);
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error(`${label} (80 caractères au maximum).`);
  return id;
};
/** A real calendar date passes through; anything else is a refusal. */
const calendarDate = (value: unknown, label: string): string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${label} (date réelle au format YYYY-MM-DD).`);
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) throw new Error(`${label} (date réelle au format YYYY-MM-DD).`);
  return value;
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

/** One declared GBP location profile. The website is the verified
 * per-location scope: performance, health and updates attach to it and are
 * never pooled across locations. */
export interface LocationProfile {
  id: string;
  name: string;
  website: string;
  placeId: string | null;
  phone: string | null;
  primaryCategory: string;
  additionalCategories: string[];
  country: string;
  languages: string[];
  declaredBy: string;
  declaredAt: string;
  note: string;
}

export function validateLocationProfile(input: { id?: unknown; name?: unknown; website?: unknown; placeId?: unknown; phone?: unknown; primaryCategory?: unknown; additionalCategories?: unknown; country?: unknown; languages?: unknown; note?: unknown }, declaredBy: string, at: string): LocationProfile {
  const id = slug(input?.id);
  const name = text(input?.name);
  if (!name || name.length > 200) throw new Error("Nom d'établissement requis (200 caractères au maximum).");
  const websiteText = text(input?.website);
  let website: URL;
  try { website = new URL(websiteText); } catch { throw new Error('Site web public HTTP(S) requis.'); }
  if (!['http:', 'https:'].includes(website.protocol) || website.username || website.password || !website.hostname) throw new Error('Site web public HTTP(S) requis.');
  const placeId = bounded(input?.placeId, 128) || null;
  const phone = text(input?.phone);
  if (phone && !/^\+[1-9]\d{6,14}$/.test(phone)) throw new Error('Téléphone au format E.164 requis (par exemple +33123456789).');
  const primaryCategory = text(input?.primaryCategory);
  if (!primaryCategory || primaryCategory.length > 100) throw new Error('Catégorie principale requise (100 caractères au maximum).');
  const additionalCategories = [...new Set((Array.isArray(input?.additionalCategories) ? input.additionalCategories : []).map((item: unknown) => text(item)).filter(Boolean))].map(item => item.slice(0, 100));
  if (additionalCategories.length > 10) throw new Error('Dix catégories complémentaires au maximum.');
  const country = text(input?.country);
  if (!/^[A-Z]{2}$/.test(country)) throw new Error('Code pays ISO 3166-1 alpha-2 requis (par exemple FR).');
  const languages = [...new Set((Array.isArray(input?.languages) ? input.languages : []).map((item: unknown) => text(item)).filter(Boolean))].map(item => item.slice(0, 35));
  if (languages.length < 1 || languages.length > 20) throw new Error('Au moins une langue requise (vingt au maximum).');
  return { id, name, website: website.href, placeId, phone: phone || null, primaryCategory, additionalCategories, country, languages, declaredBy: principal(declaredBy, 'Déclarant'), declaredAt: timestamp(at), note: bounded(input?.note, WORKSPACE_NOTE_MAX) };
}

export type PerformanceSource = 'gbp-export' | 'manual-import';
export interface PerformanceMetrics { views: number | null; searches: number | null; calls: number | null; directions: number | null; interactions: number | null; bookings: number | null; }
/** One dated performance import for one location, from an authorized export.
 * An absent metric stays null — never an invented zero. */
export interface PerformanceImport {
  id: string;
  locationId: string;
  source: PerformanceSource;
  periodStart: string;
  periodEnd: string;
  metrics: PerformanceMetrics;
  importedBy: string;
  importedAt: string;
}

const metric = (value: unknown): number | null => {
  if (value === undefined || value === null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 1_000_000_000) throw new Error('Chaque métrique est un entier positif borné, ou absente (null) — jamais une valeur inventée.');
  return parsed;
};

export function validatePerformanceImport(input: { id?: unknown; locationId?: unknown; source?: unknown; periodStart?: unknown; periodEnd?: unknown; metrics?: { views?: unknown; searches?: unknown; calls?: unknown; directions?: unknown; interactions?: unknown; bookings?: unknown } }, importedBy: string, at: string): PerformanceImport {
  const id = shortId(input?.id, "Identifiant d'import requis");
  const locationId = slug(input?.locationId);
  const source = text(input?.source);
  if (source !== 'gbp-export' && source !== 'manual-import') throw new Error("Source d'import requise (gbp-export ou manual-import).");
  const periodStart = calendarDate(input?.periodStart, 'Période de début requise');
  const periodEnd = calendarDate(input?.periodEnd, 'Période de fin requise');
  if (periodEnd < periodStart) throw new Error('Période invalide : la fin précède le début.');
  if ((Date.parse(periodEnd) - Date.parse(periodStart)) / 86_400_000 > 366) throw new Error('Période trop longue (366 jours au maximum).');
  const metrics: PerformanceMetrics = {
    views: metric(input?.metrics?.views),
    searches: metric(input?.metrics?.searches),
    calls: metric(input?.metrics?.calls),
    directions: metric(input?.metrics?.directions),
    interactions: metric(input?.metrics?.interactions),
    bookings: metric(input?.metrics?.bookings),
  };
  if (Object.values(metrics).every(value => value === null)) throw new Error('Au moins une métrique observée requise : un import sans observation est un refus, jamais des zéros.');
  return { id, locationId, source, periodStart, periodEnd, metrics, importedBy: principal(importedBy, 'Importateur'), importedAt: timestamp(at) };
}

/** The most recent import of a location, by period end, then id — the only
 * "current data" the workspace ever reports. */
export function latestPerformance(imports: PerformanceImport[]): PerformanceImport | null {
  let latest: PerformanceImport | null = null;
  for (const item of imports) {
    if (!latest || item.periodEnd > latest.periodEnd || (item.periodEnd === latest.periodEnd && item.id > latest.id)) latest = item;
  }
  return latest;
}

export type HealthStatus = 'ok' | 'missing' | 'current' | 'stale' | 'unknown';
export interface HealthCheck { id: string; status: HealthStatus; detail: string; }
export interface ListingHealth { locationId: string; checks: HealthCheck[]; }

/** Explicit listing health, computed from declared data only: a missing
 * value is reported missing, stale data is reported stale, and there is
 * deliberately no invented grade or score. */
export function listingHealth(profile: LocationProfile, imports: PerformanceImport[], at: string): ListingHealth {
  const checks: HealthCheck[] = [];
  checks.push({ id: 'phone', status: profile.phone ? 'ok' : 'missing', detail: profile.phone ?? 'Aucun téléphone déclaré.' });
  checks.push({ id: 'place-id', status: profile.placeId ? 'ok' : 'missing', detail: profile.placeId ?? 'Aucun identifiant de lieu GBP déclaré.' });
  checks.push({ id: 'additional-categories', status: profile.additionalCategories.length ? 'ok' : 'missing', detail: profile.additionalCategories.length ? `${profile.additionalCategories.length} catégorie(s) complémentaire(s).` : 'Aucune catégorie complémentaire déclarée.' });
  const latest = latestPerformance(imports);
  if (!latest) checks.push({ id: 'performance-freshness', status: 'unknown', detail: 'Aucun import de performance déclaré.' });
  else {
    const days = Math.floor((Date.parse(timestamp(at)) - Date.parse(`${latest.periodEnd}T00:00:00.000Z`)) / 86_400_000);
    checks.push({ id: 'performance-freshness', status: days <= WORKSPACE_STALE_DAYS ? 'current' : 'stale', detail: days <= WORKSPACE_STALE_DAYS ? `Données observées jusqu'au ${latest.periodEnd}.` : `Dernières données au ${latest.periodEnd} : un import rafraîchi est requis.` });
  }
  return { locationId: profile.id, checks };
}

export const UPDATE_FIELDS = ['name', 'description', 'hours', 'categories', 'phone'] as const;
export type UpdateField = typeof UPDATE_FIELDS[number];
export type UpdateStatus = 'proposed' | 'approved' | 'withdrawn';
/** One supervised update of one location: proposed, then explicitly
 * approved or withdrawn. The approval records the accepted change; nothing
 * is published to any provider from here. */
export interface UpdateProposal {
  id: string;
  locationId: string;
  field: UpdateField;
  value: string;
  note: string;
  proposedBy: string;
  proposedAt: string;
  status: UpdateStatus;
  approvedBy: string | null;
  approvedAt: string | null;
}

export function validateUpdateProposal(input: { id?: unknown; locationId?: unknown; field?: unknown; value?: unknown; note?: unknown }, proposedBy: string, at: string): UpdateProposal {
  const id = shortId(input?.id, 'Identifiant de mise à jour requis');
  const locationId = slug(input?.locationId);
  const field = text(input?.field) as UpdateField;
  if (!UPDATE_FIELDS.includes(field)) throw new Error('Champ de mise à jour requis (name, description, hours, categories ou phone).');
  const value = text(input?.value);
  if (!value || value.length > 500) throw new Error('Valeur de mise à jour requise (500 caractères au maximum).');
  return { id, locationId, field, value, note: bounded(input?.note, WORKSPACE_NOTE_MAX), proposedBy: principal(proposedBy, 'Auteur'), proposedAt: timestamp(at), status: 'proposed', approvedBy: null, approvedAt: null };
}

/** Approval is single-use: an approved update never approves again, and a
 * withdrawn one is final — corrections go through a new proposal. */
export function approveUpdate(proposal: UpdateProposal, approvedBy: string, at: string): UpdateProposal {
  if (proposal.status === 'approved') throw new Error('Mise à jour déjà approuvée : une approbation est définitive, jamais répétée.');
  if (proposal.status === 'withdrawn') throw new Error('Mise à jour retirée : elle ne peut plus être approuvée.');
  return { ...proposal, status: 'approved', approvedBy: principal(approvedBy, 'Approbateur'), approvedAt: timestamp(at) };
}

export function withdrawUpdate(proposal: UpdateProposal, at: string): UpdateProposal {
  timestamp(at);
  if (proposal.status === 'withdrawn') throw new Error('Mise à jour déjà retirée.');
  return { ...proposal, status: 'withdrawn', approvedBy: null, approvedAt: null, note: proposal.note, proposedAt: proposal.proposedAt, proposedBy: proposal.proposedBy };
}

/** Versioned counters; never a rate, never a score. */
export interface WorkspaceSummary {
  version: number;
  locations: number;
  performanceImports: number;
  updatesProposed: number;
  updatesApproved: number;
  updatesWithdrawn: number;
}

export function workspaceSummary(locations: LocationProfile[], performance: PerformanceImport[], updates: UpdateProposal[]): WorkspaceSummary {
  return {
    version: LOCAL_WORKSPACE_VERSION,
    locations: locations.length,
    performanceImports: performance.length,
    updatesProposed: updates.filter(update => update.status === 'proposed').length,
    updatesApproved: updates.filter(update => update.status === 'approved').length,
    updatesWithdrawn: updates.filter(update => update.status === 'withdrawn').length,
  };
}
