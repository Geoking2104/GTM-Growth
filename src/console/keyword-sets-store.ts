/** Durable keyword-set storage (G01.01): saved keyword sets with per-keyword
 * source lineage, tenant-scoped, in the shared operations sqlite store.
 *
 * Duplicate handling is structural: the normalized keyword is the primary key
 * inside a set, so the same query can never be stored twice. The first lineage
 * wins and later duplicates are reported with their existing source, never
 * merged silently. Sources are authorized, declared kinds only — manual entry,
 * the tenant's own site content, first-party Search Console queries or a
 * labelled import — and every item keeps the reference that produced it. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";

export type KeywordSource = "manual" | "site-content" | "search-console" | "import";

export const KEYWORD_SOURCES: readonly KeywordSource[] = ["manual", "site-content", "search-console", "import"];
export const KEYWORD_SETS_MAX = 20;
export const KEYWORD_SET_ITEMS_MAX = 1000;
export const KEYWORD_ADD_BATCH_MAX = 200;

export interface KeywordSetMeta {
  id: string;
  name: string;
  /** Normalized host the set is scoped to, when the tenant declared one. */
  site: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KeywordSetSummary extends KeywordSetMeta {
  keywords: number;
  sources: Partial<Record<KeywordSource, number>>;
}

export interface KeywordSetItem {
  keyword: string;
  norm: string;
  source: KeywordSource;
  sourceRef: string | null;
  addedAt: string;
}

export interface KeywordSet extends KeywordSetMeta {
  items: KeywordSetItem[];
}

/** Case- and whitespace-insensitive identity of a keyword inside one set. */
export function normalizeKeyword(raw: string): string {
  return raw.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

type MetaRow = { payload: string; created_at: string };
type ItemRow = { payload: string; created_at: string };

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

function ensureSchema(): void {
  database().exec(`CREATE TABLE IF NOT EXISTS keyword_sets (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));
                   CREATE TABLE IF NOT EXISTS keyword_set_items (tenant_id TEXT NOT NULL, set_id TEXT NOT NULL, norm TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, set_id, norm));
                   CREATE TABLE IF NOT EXISTS keyword_mapping_corrections (tenant_id TEXT NOT NULL, set_id TEXT NOT NULL, norm TEXT NOT NULL, page TEXT NOT NULL, updated_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, set_id, norm, page));`);
}

const cleanName = (name: string): string => {
  const clean = name.trim().replace(/\s+/g, " ");
  if (!clean) throw new Error("Nom d'ensemble requis.");
  if (clean.length > 120) throw new Error("Nom d'ensemble trop long (120 caractères maximum).");
  return clean;
};

function readMeta(tenantId: string, id: string): KeywordSetMeta {
  ensureSchema();
  const meta = database().prepare("SELECT payload FROM keyword_sets WHERE tenant_id = ? AND id = ?").get(tenantId, id) as MetaRow | undefined;
  if (!meta) throw new Error("Ensemble de mots-clés introuvable.");
  return JSON.parse(meta.payload) as KeywordSetMeta;
}

function writeMeta(tenantId: string, meta: KeywordSetMeta): void {
  database().prepare("INSERT INTO keyword_sets (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload").run(tenantId, meta.id, meta.createdAt, JSON.stringify(meta));
}

function assertUniqueName(tenantId: string, name: string, exceptId?: string): void {
  const clash = listKeywordSets(tenantId).find((set) => set.name.toLowerCase() === name.toLowerCase() && set.id !== exceptId);
  if (clash) throw new Error(`Un ensemble nommé « ${name} » existe déjà.`);
}

export function createKeywordSet(tenantId: string, name: string, site: string | null = null): KeywordSetMeta {
  validateTenant(tenantId);
  const clean = cleanName(name);
  ensureSchema();
  assertUniqueName(tenantId, clean);
  if (listKeywordSets(tenantId).length >= KEYWORD_SETS_MAX) throw new Error(`Limite de ${KEYWORD_SETS_MAX} ensembles atteinte.`);
  const meta: KeywordSetMeta = { id: crypto.randomUUID(), name: clean, site, createdAt: now(), updatedAt: now() };
  writeMeta(tenantId, meta);
  return meta;
}

export function listKeywordSets(tenantId: string): KeywordSetSummary[] {
  validateTenant(tenantId);
  ensureSchema();
  const metas = (database().prepare("SELECT payload FROM keyword_sets WHERE tenant_id = ? ORDER BY created_at, id").all(tenantId) as MetaRow[]).map((row) => JSON.parse(row.payload) as KeywordSetMeta);
  return metas.map((meta) => {
    const items = (database().prepare("SELECT payload FROM keyword_set_items WHERE tenant_id = ? AND set_id = ?").all(tenantId, meta.id) as ItemRow[]).map((row) => JSON.parse(row.payload) as KeywordSetItem);
    const sources: Partial<Record<KeywordSource, number>> = {};
    for (const item of items) sources[item.source] = (sources[item.source] ?? 0) + 1;
    return { ...meta, keywords: items.length, sources };
  });
}

export function getKeywordSet(tenantId: string, id: string): KeywordSet {
  validateTenant(tenantId);
  const meta = readMeta(tenantId, id);
  const items = (database().prepare("SELECT payload FROM keyword_set_items WHERE tenant_id = ? AND set_id = ? ORDER BY created_at, norm").all(tenantId, id) as ItemRow[]).map((row) => JSON.parse(row.payload) as KeywordSetItem);
  return { ...meta, items };
}

export function renameKeywordSet(tenantId: string, id: string, name: string): KeywordSetMeta {
  validateTenant(tenantId);
  const clean = cleanName(name);
  assertUniqueName(tenantId, clean, id);
  const meta = readMeta(tenantId, id);
  const updated = { ...meta, name: clean, updatedAt: now() };
  writeMeta(tenantId, updated);
  return updated;
}

export function deleteKeywordSet(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  const removed = db.prepare("DELETE FROM keyword_sets WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes;
  db.prepare("DELETE FROM keyword_set_items WHERE tenant_id = ? AND set_id = ?").run(tenantId, id);
  db.prepare("DELETE FROM keyword_mapping_corrections WHERE tenant_id = ? AND set_id = ?").run(tenantId, id);
  return removed > 0;
}

export interface KeywordAddResult {
  added: KeywordSetItem[];
  /** Requested keywords that were already in the set, with their stored lineage. */
  duplicates: Array<{ keyword: string; source: KeywordSource; sourceRef: string | null }>;
}

export function addKeywordsToSet(
  tenantId: string,
  id: string,
  source: KeywordSource,
  entries: Array<{ keyword: string; sourceRef?: string }>,
): KeywordAddResult {
  validateTenant(tenantId);
  if (!KEYWORD_SOURCES.includes(source)) throw new Error("Source non autorisée.");
  if (!entries.length) throw new Error("Au moins un mot-clé est requis.");
  if (entries.length > KEYWORD_ADD_BATCH_MAX) throw new Error(`${KEYWORD_ADD_BATCH_MAX} mots-clés maximum par ajout.`);
  const meta = readMeta(tenantId, id);
  const db = database();
  ensureSchema();
  const insert = db.prepare("INSERT INTO keyword_set_items (tenant_id, set_id, norm, created_at, payload) VALUES (?, ?, ?, ?, ?)");
  const existing = new Map<string, KeywordSetItem>();
  for (const row of db.prepare("SELECT payload FROM keyword_set_items WHERE tenant_id = ? AND set_id = ?").all(tenantId, id) as ItemRow[]) {
    const item = JSON.parse(row.payload) as KeywordSetItem;
    existing.set(item.norm, item);
  }
  const result: KeywordAddResult = { added: [], duplicates: [] };
  const seen = new Set<string>();
  let total = existing.size;
  const addedAt = now();
  for (const entry of entries) {
    const keyword = entry.keyword.trim().replace(/\s+/g, " ");
    if (!keyword) continue;
    if (keyword.length > 200) throw new Error("Mot-clé trop long (200 caractères maximum).");
    const norm = normalizeKeyword(keyword);
    const sourceRef = entry.sourceRef !== undefined && entry.sourceRef !== null ? entry.sourceRef.trim().slice(0, 300) || null : null;
    const already = existing.get(norm) ?? (seen.has(norm) ? result.added.find((item) => item.norm === norm) : undefined);
    if (already) {
      result.duplicates.push({ keyword, source: already.source, sourceRef: already.sourceRef });
      continue;
    }
    if (total >= KEYWORD_SET_ITEMS_MAX) throw new Error(`Limite de ${KEYWORD_SET_ITEMS_MAX} mots-clés par ensemble atteinte.`);
    const item: KeywordSetItem = { keyword, norm, source, sourceRef, addedAt };
    insert.run(tenantId, id, norm, addedAt, JSON.stringify(item));
    result.added.push(item);
    seen.add(norm);
    total += 1;
  }
  if (result.added.length) writeMeta(tenantId, { ...meta, updatedAt: now() });
  return result;
}

export function removeKeywordFromSet(tenantId: string, id: string, keyword: string): boolean {
  validateTenant(tenantId);
  const meta = readMeta(tenantId, id);
  const removed = database().prepare("DELETE FROM keyword_set_items WHERE tenant_id = ? AND set_id = ? AND norm = ?").run(tenantId, id, normalizeKeyword(keyword)).changes > 0;
  if (removed) writeMeta(tenantId, { ...meta, updatedAt: now() });
  return removed;
}

/* ---------- reviewer mapping corrections (G01.03) ---------- */

/** One reviewer correction for a (keyword, page) mapping of one set: pin the
 * page as the mapping to keep, or dismiss it from the candidates. The latest
 * correction wins; dismissing a pinned page unpins it. */
export interface MappingCorrectionRow { norm: string; page: string; kind: "pin" | "dismiss"; updatedAt: string }

export const MAPPING_CORRECTIONS_MAX = 100;

export function listMappingCorrections(tenantId: string, id: string): MappingCorrectionRow[] {
  validateTenant(tenantId);
  readMeta(tenantId, id);
  ensureSchema();
  return (database().prepare("SELECT payload FROM keyword_mapping_corrections WHERE tenant_id = ? AND set_id = ? ORDER BY norm, page").all(tenantId, id) as ItemRow[])
    .map((row) => JSON.parse(row.payload) as MappingCorrectionRow);
}

export function setMappingCorrection(tenantId: string, id: string, keyword: string, page: string, kind: "pin" | "dismiss"): MappingCorrectionRow {
  validateTenant(tenantId);
  const norm = normalizeKeyword(keyword);
  const set = getKeywordSet(tenantId, id);
  if (!set.items.some((item) => item.norm === norm)) throw new Error("Mot-clé introuvable dans l'ensemble.");
  ensureSchema();
  const db = database();
  const existing = db.prepare("SELECT payload FROM keyword_mapping_corrections WHERE tenant_id = ? AND set_id = ? AND norm = ? AND page = ?").get(tenantId, id, norm, page) as ItemRow | undefined;
  if (!existing) {
    const counted = db.prepare("SELECT COUNT(*) AS n FROM keyword_mapping_corrections WHERE tenant_id = ? AND set_id = ?").get(tenantId, id) as { n: number };
    if (counted.n >= MAPPING_CORRECTIONS_MAX) throw new Error(`Limite de ${MAPPING_CORRECTIONS_MAX} corrections de correspondance par ensemble atteinte.`);
  }
  const row: MappingCorrectionRow = { norm, page, kind, updatedAt: now() };
  db.prepare("INSERT INTO keyword_mapping_corrections (tenant_id, set_id, norm, page, updated_at, payload) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (tenant_id, set_id, norm, page) DO UPDATE SET updated_at = excluded.updated_at, payload = excluded.payload")
    .run(tenantId, id, norm, page, row.updatedAt, JSON.stringify(row));
  return row;
}

/** Drop every correction of one keyword (reviewer undo), returning the count removed. */
export function clearMappingCorrections(tenantId: string, id: string, keyword: string): number {
  validateTenant(tenantId);
  readMeta(tenantId, id);
  ensureSchema();
  return database().prepare("DELETE FROM keyword_mapping_corrections WHERE tenant_id = ? AND set_id = ? AND norm = ?").run(tenantId, id, normalizeKeyword(keyword)).changes;
}
