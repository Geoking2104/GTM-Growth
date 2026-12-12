/** Prompt portfolio templates and local generation (G03.01).
 *
 * Pure, deterministic helpers for the prompt portfolio: one cohort binds a
 * user-declared offer to buyer questions, a locale, a search intent and a
 * measurement objective. Prompts are produced either from versioned templates
 * or by bounded local generation (paraphrase stems). Both origins are always
 * labeled hypotheses: they are candidate prompts to validate, never a
 * measurement of what engines answer — collection is a separate, authorized
 * step (G03.02). Nothing here calls a network, an engine or a model; the same
 * cohort always produces the same prompts, and the bank version travels with
 * every result. Manual prompts are the user's own words and are never
 * relabeled here. */
export type PromptOrigin = "manual" | "template" | "local-generation";
export const PROMPT_ORIGINS: readonly PromptOrigin[] = ["manual", "template", "local-generation"];

/** Search intents reuse the reviewed G01.02 segmentation vocabulary
 * (navigational, transactional, comparison, discovery, uncertain). */
export const COHORT_INTENTS: readonly string[] = ["navigational", "transactional", "comparison", "discovery", "uncertain"];
/** What the user wants to learn from the cohort's prompts. */
export const COHORT_OBJECTIVES: readonly string[] = ["visibility", "recommendation", "comparison", "explanation", "local"];

export const PROMPT_TEMPLATES_VERSION = "prompt-templates-v1";
export const PROMPT_VARIANTS_VERSION = "prompt-variants-v1";

export const COHORT_NAME_MAX = 120;
export const OFFER_MAX = 200;
export const QUESTION_MAX = 300;
export const PROMPT_MAX = 500;
export const TEMPLATE_PROMPTS_DEFAULT = 50;
export const VARIANTS_PER_QUESTION_DEFAULT = 2;
export const VARIANTS_PER_QUESTION_MAX = 4;

/** BCP-47-lite locale: a language subtag, optionally one region subtag
 * (alpha-2 like « FR » or numeric like « 029 »). Scripts stay out of scope. */
export const LOCALE_RE = /^[a-z]{2,3}(?:-[A-Z]{2}|-[0-9]{3})?$/;

/** Cohort descriptor used by the pure builders. */
export interface CohortDescriptor {
  name: string;
  offer: string;
  locale: string;
  intent: string;
  objective: string;
  questions: string[];
}

/** One prompt produced by a template bank or the local variant generator. */
export interface GeneratedPrompt {
  text: string;
  origin: "template" | "local-generation";
  /** Version of the bank that produced the text. */
  originVersion: string;
  /** Templates and local generation produce hypotheses, never facts. */
  hypothesis: true;
}

/** Case- and whitespace-insensitive identity of a question or a prompt. */
export function normalizePromptText(raw: string): string {
  return raw.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

export function cleanCohortName(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, " ");
  if (!clean) throw new Error("Nom de cohorte requis.");
  if (clean.length > COHORT_NAME_MAX) throw new Error(`Nom de cohorte trop long (${COHORT_NAME_MAX} caractères maximum).`);
  return clean;
}

export function cleanOffer(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, " ");
  if (!clean) throw new Error("Offre requise : chaque cohorte est liée à une offre déclarée.");
  if (clean.length > OFFER_MAX) throw new Error(`Offre trop longue (${OFFER_MAX} caractères maximum).`);
  return clean;
}

export function cleanLocale(raw: string): string {
  const clean = raw.trim();
  if (!LOCALE_RE.test(clean)) throw new Error(`Locale invalide : ${raw || "(vide)"} — format attendu « fr » ou « fr-FR ».`);
  return clean;
}

export function cleanIntent(raw: string): string {
  if (!COHORT_INTENTS.includes(raw)) throw new Error(`Intention non autorisée : ${raw}. Intensions valides : ${COHORT_INTENTS.join(", ")}.`);
  return raw;
}

export function cleanObjective(raw: string): string {
  if (!COHORT_OBJECTIVES.includes(raw)) throw new Error(`Objectif non autorisé : ${raw}. Objectifs valides : ${COHORT_OBJECTIVES.join(", ")}.`);
  return raw;
}

/** Language bank of a locale: French for a `fr` primary subtag, else English. */
export function bankOf(locale: string): "fr" | "en" {
  return locale.split("-")[0] === "fr" ? "fr" : "en";
}

/** One fixed template per (objective, language). Additions require a version
 * bump of PROMPT_TEMPLATES_VERSION. {q} is the buyer question, {offer} the
 * cohort's declared offer. */
const TEMPLATE_BANKS: Record<"fr" | "en", Record<string, string>> = {
  fr: {
    visibility: "{q}",
    recommendation: "{q} Quelles solutions recommandez-vous pour {offer} ?",
    comparison: "{q} Comparez les principales solutions pour {offer}.",
    explanation: "{q} Expliquez simplement ce qu'est {offer}.",
    local: "{q} Quelles solutions près de chez moi pour {offer} ?",
  },
  en: {
    visibility: "{q}",
    recommendation: "{q} Which solutions would you recommend for {offer}?",
    comparison: "{q} Compare the main solutions for {offer}.",
    explanation: "{q} Explain simply what {offer} is.",
    local: "{q} Which solutions near me for {offer}?",
  },
};

/** Deterministic paraphrase stems for local generation, most neutral first.
 * Additions require a version bump of PROMPT_VARIANTS_VERSION. */
const VARIANT_STEMS: Record<"fr" | "en", readonly string[]> = {
  fr: ["{q}", "Ma question : {q}", "Pour {offer} : {q}", "{q} — répondez de façon détaillée."],
  en: ["{q}", "My question: {q}", "For {offer}: {q}", "{q} — answer in detail."],
};

/** Deterministic, versioned template prompts: one per distinct question of the
 * cohort, through the objective's template. Same cohort, same prompts. */
export function buildTemplatePrompts(cohort: CohortDescriptor, options: { limit?: number } = {}): GeneratedPrompt[] {
  const limit = options.limit ?? TEMPLATE_PROMPTS_DEFAULT;
  const bank = bankOf(cohort.locale);
  const template = TEMPLATE_BANKS[bank][cohort.objective];
  if (!template) throw new Error(`Objectif non autorisé : ${cohort.objective}. Objectifs valides : ${COHORT_OBJECTIVES.join(", ")}.`);
  const out: GeneratedPrompt[] = [];
  const seen = new Set<string>();
  for (const raw of cohort.questions) {
    const question = raw.trim().replace(/\s+/g, " ");
    if (!question) continue;
    const text = template.replace("{q}", question).replace("{offer}", cohort.offer).replace(/\s+/g, " ").trim();
    if (text.length > PROMPT_MAX) continue; // a question that cannot fit is skipped, never truncated into a new meaning
    const norm = normalizePromptText(text);
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push({ text, origin: "template", originVersion: PROMPT_TEMPLATES_VERSION, hypothesis: true });
    if (out.length >= limit) break;
  }
  return out;
}

/** Bounded local generation: the first `perQuestion` paraphrase stems applied
 * to each distinct question. Deterministic, no model, no network. */
export function generateLocalPromptVariants(cohort: CohortDescriptor, options: { perQuestion?: number } = {}): GeneratedPrompt[] {
  const perQuestion = Math.min(Math.max(options.perQuestion ?? VARIANTS_PER_QUESTION_DEFAULT, 1), VARIANTS_PER_QUESTION_MAX);
  const bank = bankOf(cohort.locale);
  const stems = VARIANT_STEMS[bank].slice(0, perQuestion);
  const out: GeneratedPrompt[] = [];
  const seen = new Set<string>();
  for (const raw of cohort.questions) {
    const question = raw.trim().replace(/\s+/g, " ");
    if (!question) continue;
    for (const stem of stems) {
      const text = stem.replace("{q}", question).replace("{offer}", cohort.offer).replace(/\s+/g, " ").trim();
      if (text.length > PROMPT_MAX) continue;
      const norm = normalizePromptText(text);
      if (seen.has(norm)) continue;
      seen.add(norm);
      out.push({ text, origin: "local-generation", originVersion: PROMPT_VARIANTS_VERSION, hypothesis: true });
    }
  }
  return out;
}

/** Stable labeling note shared by the routes: what a hypothesis is here. */
export const HYPOTHESIS_NOTE =
  "Les prompts issus des templates ou de la génération locale sont des hypothèses à valider, jamais une mesure de ce que répondent les moteurs. Aucune collecte n'est déclenchée ici ; l'interrogation des moteurs est une étape séparée, autorisée et budgétée (G03.02).";

/** Provenance header every portfolio answer carries. */
export function portfolioProvenance(): { templatesVersion: string; variantsVersion: string } {
  return { templatesVersion: PROMPT_TEMPLATES_VERSION, variantsVersion: PROMPT_VARIANTS_VERSION };
}
