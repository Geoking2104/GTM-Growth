/** Durable prompt-portfolio storage (G03.01): tenant-scoped prompt cohorts in
 * the shared operations sqlite store.
 *
 * A cohort binds a user-declared offer to buyer questions, a locale, a search
 * intent and a measurement objective. Duplicate handling is structural: the
 * normalized question (and prompt) text is the primary key inside one cohort,
 * so the same text can never be stored twice — the first entry wins and later
 * duplicates are reported, never merged silently. The hypothesis label is
 * structural too: template and locally generated prompts are hypotheses
 * because of their origin, manual prompts are the user's own words; a caller
 * can never flip either. Nothing here collects anything: the portfolio is a
 * research store, engine collection is a separate authorized step (G03.02). */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import {
  cleanCohortName,
  cleanIntent,
  cleanLocale,
  cleanObjective,
  cleanOffer,
  normalizePromptText,
  PROMPT_MAX,
  PROMPT_ORIGINS,
  QUESTION_MAX,
  type PromptOrigin,
} from "./prompt-templates.js";

export const PROMPT_COHORTS_MAX = 20;
export const COHORT_QUESTIONS_MAX = 50;
export const COHORT_PROMPTS_MAX = 200;
export const PROMPT_ADD_BATCH_MAX = 100;
export const QUESTION_ADD_BATCH_MAX = 50;

export interface PromptCohortMeta {
  id: string;
  name: string;
  /** Declared offer the cohort is linked to (user's words, never guessed). */
  offer: string;
  locale: string;
  intent: string;
  objective: string;
  createdAt: string;
  updatedAt: string;
}

export interface PromptCohortSummary extends PromptCohortMeta {
  questions: number;
  prompts: number;
  promptsByOrigin: Partial<Record<PromptOrigin, number>>;
  /** Number of prompts labeled hypothesis (template + local generation). */
  hypotheses: number;
}

export interface CohortQuestion {
  question: string;
  norm: string;
  addedAt: string;
}

export interface StoredPrompt {
  id: string;
  text: string;
  norm: string;
  origin: PromptOrigin;
  /** Version of the bank that produced the text (null for manual prompts). */
  originVersion: string | null;
  hypothesis: boolean;
  addedAt: string;
  editedAt: string | null;
}

export interface PromptCohort extends PromptCohortMeta {
  questions: CohortQuestion[];
  prompts: StoredPrompt[];
}

export interface CohortFields {
  name: string;
  offer: string;
  locale: string;
  intent: string;
  objective: string;
}

type MetaRow = { payload: string; created_at: string };
type ItemRow = { payload: string; created_at: string };

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

/** The hypothesis label is decided by the origin alone, never by the caller. */
const hypothesisOf = (origin: PromptOrigin): boolean => origin !== "manual";

function ensureSchema(): void {
  database().exec(`CREATE TABLE IF NOT EXISTS prompt_cohorts (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));
                   CREATE TABLE IF NOT EXISTS prompt_cohort_questions (tenant_id TEXT NOT NULL, cohort_id TEXT NOT NULL, norm TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, cohort_id, norm));
                   CREATE TABLE IF NOT EXISTS prompt_cohort_prompts (tenant_id TEXT NOT NULL, cohort_id TEXT NOT NULL, norm TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, cohort_id, norm));`);
}

function readMeta(tenantId: string, id: string): PromptCohortMeta {
  ensureSchema();
  const meta = database().prepare("SELECT payload FROM prompt_cohorts WHERE tenant_id = ? AND id = ?").get(tenantId, id) as MetaRow | undefined;
  if (!meta) throw new Error("Cohorte de prompts introuvable.");
  return JSON.parse(meta.payload) as PromptCohortMeta;
}

function writeMeta(tenantId: string, meta: PromptCohortMeta): void {
  database().prepare("INSERT INTO prompt_cohorts (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload")
    .run(tenantId, meta.id, meta.createdAt, JSON.stringify(meta));
}

export function createPromptCohort(tenantId: string, fields: CohortFields): PromptCohortMeta {
  validateTenant(tenantId);
  const name = cleanCohortName(fields.name);
  const offer = cleanOffer(fields.offer);
  const locale = cleanLocale(fields.locale);
  const intent = cleanIntent(fields.intent);
  const objective = cleanObjective(fields.objective);
  ensureSchema();
  if (listPromptCohorts(tenantId).length >= PROMPT_COHORTS_MAX) throw new Error(`Limite de ${PROMPT_COHORTS_MAX} cohortes atteinte.`);
  const meta: PromptCohortMeta = { id: crypto.randomUUID(), name, offer, locale, intent, objective, createdAt: now(), updatedAt: now() };
  writeMeta(tenantId, meta);
  return meta;
}

export function listPromptCohorts(tenantId: string): PromptCohortSummary[] {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  const metas = (db.prepare("SELECT payload FROM prompt_cohorts WHERE tenant_id = ? ORDER BY created_at, id").all(tenantId) as MetaRow[]).map((row) => JSON.parse(row.payload) as PromptCohortMeta);
  return metas.map((meta) => {
    const questions = (db.prepare("SELECT payload FROM prompt_cohort_questions WHERE tenant_id = ? AND cohort_id = ?").all(tenantId, meta.id) as ItemRow[]).length;
    const prompts = (db.prepare("SELECT payload FROM prompt_cohort_prompts WHERE tenant_id = ? AND cohort_id = ?").all(tenantId, meta.id) as ItemRow[]).map((row) => JSON.parse(row.payload) as StoredPrompt);
    const promptsByOrigin: Partial<Record<PromptOrigin, number>> = {};
    let hypotheses = 0;
    for (const prompt of prompts) {
      promptsByOrigin[prompt.origin] = (promptsByOrigin[prompt.origin] ?? 0) + 1;
      if (prompt.hypothesis) hypotheses += 1;
    }
    return { ...meta, questions, prompts: prompts.length, promptsByOrigin, hypotheses };
  });
}

export function getPromptCohort(tenantId: string, id: string): PromptCohort {
  validateTenant(tenantId);
  const meta = readMeta(tenantId, id);
  const db = database();
  ensureSchema();
  const questions = (db.prepare("SELECT payload FROM prompt_cohort_questions WHERE tenant_id = ? AND cohort_id = ? ORDER BY created_at, norm").all(tenantId, id) as ItemRow[]).map((row) => JSON.parse(row.payload) as CohortQuestion);
  const prompts = (db.prepare("SELECT payload FROM prompt_cohort_prompts WHERE tenant_id = ? AND cohort_id = ? ORDER BY created_at, norm").all(tenantId, id) as ItemRow[]).map((row) => JSON.parse(row.payload) as StoredPrompt);
  return { ...meta, questions, prompts };
}

/** Edit one cohort's declared fields (acceptance: the user can edit cohorts).
 * Only the provided fields change; identity and timestamps are preserved
 * except updatedAt. */
export function updatePromptCohort(tenantId: string, id: string, changes: Partial<CohortFields>): PromptCohortMeta {
  validateTenant(tenantId);
  const meta = readMeta(tenantId, id);
  const merged: CohortFields = {
    name: changes.name !== undefined ? cleanCohortName(changes.name) : meta.name,
    offer: changes.offer !== undefined ? cleanOffer(changes.offer) : meta.offer,
    locale: changes.locale !== undefined ? cleanLocale(changes.locale) : meta.locale,
    intent: changes.intent !== undefined ? cleanIntent(changes.intent) : meta.intent,
    objective: changes.objective !== undefined ? cleanObjective(changes.objective) : meta.objective,
  };
  const updated: PromptCohortMeta = { ...meta, ...merged, updatedAt: now() };
  writeMeta(tenantId, updated);
  return updated;
}

export function deletePromptCohort(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  const removed = db.prepare("DELETE FROM prompt_cohorts WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes;
  db.prepare("DELETE FROM prompt_cohort_questions WHERE tenant_id = ? AND cohort_id = ?").run(tenantId, id);
  db.prepare("DELETE FROM prompt_cohort_prompts WHERE tenant_id = ? AND cohort_id = ?").run(tenantId, id);
  return removed > 0;
}

export interface QuestionAddResult {
  added: CohortQuestion[];
  /** Requested questions already in the cohort, with their stored text. */
  duplicates: Array<{ question: string }>;
}

export function addCohortQuestions(tenantId: string, id: string, questions: string[]): QuestionAddResult {
  validateTenant(tenantId);
  if (!questions.length) throw new Error("Au moins une question est requise.");
  if (questions.length > QUESTION_ADD_BATCH_MAX) throw new Error(`${QUESTION_ADD_BATCH_MAX} questions maximum par ajout.`);
  const meta = readMeta(tenantId, id);
  ensureSchema();
  const db = database();
  const insert = db.prepare("INSERT INTO prompt_cohort_questions (tenant_id, cohort_id, norm, created_at, payload) VALUES (?, ?, ?, ?, ?)");
  const existing = new Set<string>((db.prepare("SELECT norm FROM prompt_cohort_questions WHERE tenant_id = ? AND cohort_id = ?").all(tenantId, id) as Array<{ norm: string }>).map((row) => row.norm));
  const result: QuestionAddResult = { added: [], duplicates: [] };
  const seen = new Set<string>();
  let total = existing.size;
  const addedAt = now();
  for (const raw of questions) {
    const question = raw.trim().replace(/\s+/g, " ");
    if (!question) continue;
    if (question.length > QUESTION_MAX) throw new Error(`Question trop longue (${QUESTION_MAX} caractères maximum).`);
    const norm = normalizePromptText(question);
    if (existing.has(norm) || seen.has(norm)) {
      result.duplicates.push({ question });
      continue;
    }
    if (total >= COHORT_QUESTIONS_MAX) throw new Error(`Limite de ${COHORT_QUESTIONS_MAX} questions par cohorte atteinte.`);
    const item: CohortQuestion = { question, norm, addedAt };
    insert.run(tenantId, id, norm, addedAt, JSON.stringify(item));
    result.added.push(item);
    seen.add(norm);
    total += 1;
  }
  if (result.added.length) writeMeta(tenantId, { ...meta, updatedAt: now() });
  return result;
}

export function removeCohortQuestion(tenantId: string, id: string, question: string): boolean {
  validateTenant(tenantId);
  const meta = readMeta(tenantId, id);
  ensureSchema();
  const removed = database().prepare("DELETE FROM prompt_cohort_questions WHERE tenant_id = ? AND cohort_id = ? AND norm = ?").run(tenantId, id, normalizePromptText(question)).changes > 0;
  if (removed) writeMeta(tenantId, { ...meta, updatedAt: now() });
  return removed;
}

export interface PromptAddResult {
  added: StoredPrompt[];
  /** Requested prompts already in the cohort, with their stored origin. */
  duplicates: Array<{ text: string; origin: PromptOrigin }>;
}

export interface PromptDraftItem {
  text: string;
  origin: PromptOrigin;
  originVersion?: string | null;
}

export function addCohortPrompts(tenantId: string, id: string, items: PromptDraftItem[]): PromptAddResult {
  validateTenant(tenantId);
  if (!items.length) throw new Error("Au moins un prompt est requis.");
  if (items.length > PROMPT_ADD_BATCH_MAX) throw new Error(`${PROMPT_ADD_BATCH_MAX} prompts maximum par ajout.`);
  const meta = readMeta(tenantId, id);
  ensureSchema();
  const db = database();
  const insert = db.prepare("INSERT INTO prompt_cohort_prompts (tenant_id, cohort_id, norm, created_at, payload) VALUES (?, ?, ?, ?, ?)");
  const existing = new Map<string, StoredPrompt>();
  for (const row of db.prepare("SELECT payload FROM prompt_cohort_prompts WHERE tenant_id = ? AND cohort_id = ?").all(tenantId, id) as ItemRow[]) {
    const prompt = JSON.parse(row.payload) as StoredPrompt;
    existing.set(prompt.norm, prompt);
  }
  const result: PromptAddResult = { added: [], duplicates: [] };
  const seen = new Set<string>();
  let total = existing.size;
  const addedAt = now();
  for (const item of items) {
    if (!PROMPT_ORIGINS.includes(item.origin)) throw new Error("Origine non autorisée.");
    const text = item.text.trim().replace(/\s+/g, " ");
    if (!text) continue;
    if (text.length > PROMPT_MAX) throw new Error(`Prompt trop long (${PROMPT_MAX} caractères maximum).`);
    const norm = normalizePromptText(text);
    const already = existing.get(norm) ?? (seen.has(norm) ? result.added.find((p) => p.norm === norm) : undefined);
    if (already) {
      result.duplicates.push({ text, origin: already.origin });
      continue;
    }
    if (total >= COHORT_PROMPTS_MAX) throw new Error(`Limite de ${COHORT_PROMPTS_MAX} prompts par cohorte atteinte.`);
    const prompt: StoredPrompt = {
      id: crypto.randomUUID(),
      text,
      norm,
      origin: item.origin,
      originVersion: item.origin === "manual" ? null : item.originVersion ?? null,
      hypothesis: hypothesisOf(item.origin),
      addedAt,
      editedAt: null,
    };
    insert.run(tenantId, id, norm, addedAt, JSON.stringify(prompt));
    result.added.push(prompt);
    seen.add(norm);
    total += 1;
  }
  if (result.added.length) writeMeta(tenantId, { ...meta, updatedAt: now() });
  return result;
}

export function editCohortPrompt(tenantId: string, id: string, promptId: string, text: string): StoredPrompt {
  validateTenant(tenantId);
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) throw new Error("Texte de prompt requis.");
  if (clean.length > PROMPT_MAX) throw new Error(`Prompt trop long (${PROMPT_MAX} caractères maximum).`);
  const meta = readMeta(tenantId, id);
  ensureSchema();
  const db = database();
  const prompts = (db.prepare("SELECT payload FROM prompt_cohort_prompts WHERE tenant_id = ? AND cohort_id = ?").all(tenantId, id) as ItemRow[]).map((row) => JSON.parse(row.payload) as StoredPrompt);
  const prompt = prompts.find((p) => p.id === promptId);
  if (!prompt) throw new Error("Prompt introuvable dans la cohorte.");
  const norm = normalizePromptText(clean);
  if (prompts.some((p) => p.norm === norm && p.id !== promptId)) throw new Error("Un prompt identique existe déjà dans la cohorte.");
  const updated: StoredPrompt = { ...prompt, text: clean, norm, editedAt: now() };
  db.prepare("UPDATE prompt_cohort_prompts SET norm = ?, payload = ? WHERE tenant_id = ? AND cohort_id = ? AND norm = ?").run(updated.norm, JSON.stringify(updated), tenantId, id, prompt.norm);
  writeMeta(tenantId, { ...meta, updatedAt: now() });
  return updated;
}

export function removeCohortPrompt(tenantId: string, id: string, promptId: string): boolean {
  validateTenant(tenantId);
  const meta = readMeta(tenantId, id);
  ensureSchema();
  const db = database();
  const prompts = (db.prepare("SELECT payload FROM prompt_cohort_prompts WHERE tenant_id = ? AND cohort_id = ?").all(tenantId, id) as ItemRow[]).map((row) => JSON.parse(row.payload) as StoredPrompt);
  const prompt = prompts.find((p) => p.id === promptId);
  if (!prompt) return false;
  db.prepare("DELETE FROM prompt_cohort_prompts WHERE tenant_id = ? AND cohort_id = ? AND norm = ?").run(tenantId, id, prompt.norm);
  writeMeta(tenantId, { ...meta, updatedAt: now() });
  return true;
}
