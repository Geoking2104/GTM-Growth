/** AEO-content preparation (G04.02), reusing the AEO Writer generators.
 *
 * A versioned preparation of the content types the spec names — FAQs,
 * comparison pages, product content, structured data and internal links —
 * from the AEO Writer's open-source generators, grounded on evidence only:
 * the questions come from the tenant's stored visibility panel (a prompt the
 * panel never observed is refused, never invented), and the only supported
 * claims are the tenant's confirmed product facts (G03.06), kept verbatim
 * with their source pages. Every generated question no confirmed fact
 * supports is flagged unsupported explicitly, with a null answer — never an
 * invented one. A draft stays editable while it is a draft, and only an
 * explicit approval decides it: nothing is ever published from here. */
import { generateOutline, generateTitles } from "./generators.js";
import { candidateFacts, type ProductFact } from "./answer-accuracy.js";
import { fold } from "../geo/text.js";

export const AEO_CONTENT_VERSION = "aeo-content-v1";

/** Bounded, versioned sizes. */
export const AEO_CONTENT_DRAFTS_KEPT = 100;
export const AEO_CONTENT_FACTS_MAX = 10;
export const AEO_CONTENT_QUESTIONS_MAX = 10;
export const AEO_CONTENT_PROMPT_MAX = 300;
export const AEO_CONTENT_NOTE_MAX = 500;
export const AEO_CONTENT_TITLES = 3;

export const AEO_CONTENT_NOTE =
  "Préparation de contenu versionnée (aeo-content-v1) réutilisant les générateurs open source de l'AEO Writer : les questions viennent du panneau de visibilité stocké, les seules affirmations soutenues sont les faits produit confirmés (G03.06) gardés verbatim avec leurs pages source, et toute question générée sans fait la soutenant est signalée non soutenue — réponse nulle, jamais une invention. Le brouillon reste modifiable tant qu'il n'est pas approuvé, et seule une approbation explicite le décide ; rien n'est publié depuis ici.";

/** The explicit content types the spec names. */
export const CONTENT_TYPES = ["faq", "comparison", "product", "structured-data", "internal-links"] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];
export type DraftStatus = "draft" | "approved";

const SLUG = /^[a-z0-9][a-z0-9-]{2,99}$/;
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/;

const trimmed = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const clipping = (text: string, max: number) => text.replace(/\s+/g, " ").trim().slice(0, max);

export interface DraftSource {
  factId: string;
  sourceUrl: string;
}

/** One generated question: supported only when a named confirmed fact shares
 * its vocabulary — the answer is that fact, kept verbatim with its source. */
export interface DraftQuestion {
  question: string;
  answer: string | null;
  source: DraftSource | null;
  supported: boolean;
}

/** Structured data built only from supported questions: an FAQPage whose
 * accepted answers are the confirmed facts verbatim — an unsupported
 * question is simply absent, never given an invented answer. */
export interface DraftStructuredData {
  "@context": "https://schema.org";
  "@type": "FAQPage";
  mainEntity: Array<{ "@type": "Question"; name: string; acceptedAnswer: { "@type": "Answer"; text: string; sourceFactId: string } }>;
}

export interface AeoContentDraft {
  id: string;
  brand: string;
  type: ContentType;
  /** The stored panel the prompt was observed in (evidence provenance). */
  datasetId: string;
  /** The observed question this draft answers, verbatim from the panel. */
  prompt: string;
  status: DraftStatus;
  decidedAt: string | null;
  titles: Array<{ text: string; chars: number }>;
  outline: { h1: string; sections: Array<{ h2: string; h3: string[] }>; faq: string[] };
  questions: DraftQuestion[];
  /** The supported claims: the named confirmed facts, verbatim, with sources. */
  claims: Array<{ text: string; source: DraftSource }>;
  /** Internal links to the pages holding the evidence, verbatim URLs. */
  internalLinks: Array<{ url: string; anchor: string }>;
  /** The generated questions no confirmed fact supports — flagged, never answered. */
  unsupported: string[];
  structuredData: DraftStructuredData;
  note: string | null;
  updatedAt: string;
}

/** Fail-closed draft preparation: an observed prompt only, named confirmed
 * facts only, reused AEO Writer generators, and explicit flags for every
 * unsupported generated question. */
export function prepareContentDraft(
  input: { id?: unknown; brand?: unknown; type?: unknown; prompt?: unknown; factIds?: unknown; note?: unknown },
  observedPrompts: Array<{ prompt: string; observedAt: string | null }>,
  facts: ProductFact[],
  datasetId: string,
  at: string,
): AeoContentDraft {
  const id = trimmed(input.id);
  if (!SLUG.test(id)) throw new Error("Identifiant de brouillon requis (slug : lettres minuscules, chiffres et tirets, 3 à 100 caractères).");
  const brand = trimmed(input.brand);
  if (!brand || brand.length > 100 || /[\u0000-\u001f\u007f]/.test(brand)) throw new Error("Marque requise (100 caractères maximum).");
  const type = input.type;
  if (typeof type !== "string" || !(CONTENT_TYPES as readonly string[]).includes(type)) throw new Error(`Type de contenu requis parmi : ${CONTENT_TYPES.join(", ")}.`);
  if (!SLUG.test(datasetId)) throw new Error("Identifiant de panneau invalide (slug attendu).");
  const prompt = trimmed(input.prompt);
  if (!prompt || prompt.length > AEO_CONTENT_PROMPT_MAX) throw new Error(`Prompt observé requis (${AEO_CONTENT_PROMPT_MAX} caractères maximum).`);
  const observed = observedPrompts.find((row) => fold(row.prompt) === fold(prompt));
  if (!observed) throw new Error("Prompt introuvable dans le panneau stocké : un brouillon part d'une question réellement observée, jamais inventée.");
  const factIds = [...new Set((Array.isArray(input.factIds) ? input.factIds : []).map((id) => trimmed(id)).filter(Boolean))];
  if (!factIds.length) throw new Error("Au moins un fait produit confirmé requis — un brouillon part des sources.");
  if (factIds.length > AEO_CONTENT_FACTS_MAX) throw new Error(`Au plus ${AEO_CONTENT_FACTS_MAX} faits produit par brouillon.`);
  if (factIds.some((id) => !SLUG.test(id))) throw new Error("Identifiants de faits invalides (slug attendu).");
  const named = factIds.map((factId) => {
    const fact = facts.find((row) => row.id === factId && row.brand === brand);
    if (!fact) throw new Error(`Fait produit confirmé introuvable pour cette marque : ${factId}.`);
    return fact;
  });
  const note = trimmed(input.note).replace(/\s+/g, " ");
  if (note.length > AEO_CONTENT_NOTE_MAX) throw new Error(`Note trop longue (${AEO_CONTENT_NOTE_MAX} caractères maximum).`);
  if (!ISO.test(at) || !Number.isFinite(Date.parse(at))) throw new Error("Horodatage ISO requis.");

  const keyword = clipping(observed.prompt, 120);
  const titles = generateTitles({ keyword, brand }).slice(0, AEO_CONTENT_TITLES);
  const outline = generateOutline({ keyword, brand });
  const questions: DraftQuestion[] = outline.faq.slice(0, AEO_CONTENT_QUESTIONS_MAX).map((question) => {
    const suggestions = candidateFacts(question, named, brand);
    if (!suggestions.length) return { question, answer: null, source: null, supported: false };
    const fact = named.find((row) => row.id === suggestions[0].factId)!;
    return { question, answer: fact.fact, source: { factId: fact.id, sourceUrl: fact.sourceUrl }, supported: true };
  });
  const unsupported = questions.filter((question) => !question.supported).map((question) => question.question);
  const claims = named.map((fact) => ({ text: fact.fact, source: { factId: fact.id, sourceUrl: fact.sourceUrl } }));
  const internalLinks: Array<{ url: string; anchor: string }> = [];
  for (const fact of named) {
    if (!internalLinks.some((link) => link.url === fact.sourceUrl)) internalLinks.push({ url: fact.sourceUrl, anchor: clipping(fact.fact, 80) });
  }
  const structuredData: DraftStructuredData = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: questions.filter((question) => question.supported).map((question) => ({
      "@type": "Question",
      name: question.question,
      acceptedAnswer: { "@type": "Answer", text: question.answer ?? "", sourceFactId: question.source?.factId ?? "" },
    })),
  };
  return {
    id, brand, type: type as ContentType, datasetId,
    prompt: clipping(observed.prompt, AEO_CONTENT_PROMPT_MAX),
    status: "draft", decidedAt: null,
    titles, outline, questions, claims, internalLinks, unsupported, structuredData,
    note: note || null, updatedAt: at,
  };
}

/** Approve a draft: the explicit decision that freezes it — an approved
 * draft is never edited again, a new draft is created instead. */
export function approveContentDraft(draft: AeoContentDraft, at: string): AeoContentDraft {
  if (draft.status !== "draft") throw new Error("Un brouillon de contenu déjà approuvé ne peut pas être modifié : créez-en un nouveau.");
  if (!ISO.test(at) || !Number.isFinite(Date.parse(at))) throw new Error("Horodatage ISO requis.");
  return { ...draft, status: "approved", decidedAt: at, updatedAt: at };
}

/** Versioned counts per content type and status, in the explicit type
 * order — a count of what exists, never a completion rate. */
export function contentDraftSummary(drafts: AeoContentDraft[]): { contentVersion: string; drafts: number; types: Array<{ type: ContentType; draft: number; approved: number }> } {
  return {
    contentVersion: AEO_CONTENT_VERSION,
    drafts: drafts.length,
    types: CONTENT_TYPES.map((type) => ({
      type,
      draft: drafts.filter((draft) => draft.type === type && draft.status === "draft").length,
      approved: drafts.filter((draft) => draft.type === type && draft.status === "approved").length,
    })),
  };
}
