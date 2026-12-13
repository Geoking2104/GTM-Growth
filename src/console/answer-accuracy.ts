/** Versioned brand factual-accuracy review and product-grounded content
 * opportunities (G03.06).
 *
 * Pure, deterministic helpers for reviewing what engines say about a brand
 * against the tenant's own confirmed product facts. A fact is declared and
 * confirmed by the user — never inferred, never invented — and always names
 * its public product source URL. A claim is a verbatim brand-mention
 * sentence, extracted under the versioned G03.03 judge (answer-judge-v1),
 * per measurement origin. The user reviews each claim as consistent,
 * contradicted or unverifiable against confirmed facts; a review is
 * idempotent per claim, so a false positive can always be corrected.
 * Accuracy metrics are versioned with explicit numerators and denominators,
 * computed per origin and never pooled across origins. Content
 * opportunities are evidence-backed only: a contradicted claim, or a
 * confirmed fact not observed in the measured answers (an honest absence of
 * observation, never a proof of absence). An editorial brief exists only as
 * a draft until an explicit approval decides it, and its evidence keeps
 * the verbatim claims and facts it was built from. */
import { ANSWER_JUDGE_VERSION, judgeResponse, type JudgeBrand } from "./answer-metrics.js";

export const ANSWER_ACCURACY_VERSION = "answer-accuracy-v1";

/** Bounded, versioned sizes. */
export const FACT_TEXT_MIN = 10;
export const FACT_TEXT_MAX = 500;
export const FACTS_KEPT = 200;
export const CLAIM_REVIEWS_KEPT = 500;
export const BRIEFS_KEPT = 100;
export const ACCURACY_NOTES_MAX = 500;
export const BRIEF_CLAIM_KEYS_MAX = 10;
export const BRIEF_FACTS_MAX = 10;
export const CLAIM_KEY_MAX = 30000;

export const ACCURACY_NOTE =
  "Revue d'exactitude versionnée (answer-accuracy-v1) sur le juge local (answer-judge-v1) : chaque affirmation est une phrase de mention verbatim, comparée uniquement aux faits produit confirmés et déclarés par le tenant — jamais à un fait inventé ou inféré. Une revue est idempotente par affirmation : un faux positif se corrige toujours. Les métriques sont calculées par origine (moteur, mode), jamais mises en commun ; un fait non observé reste une absence de mesure, jamais une preuve d'absence ; le brief éditorial n'existe qu'après approbation explicite et ne s'appuie que sur des preuves verbatim.";

export type FactId = string;

/** A confirmed product fact, user-declared: the product-grounded truth
 * claims are compared against, with its public product source URL. */
export interface ProductFact {
  id: FactId;
  brand: string;
  fact: string;
  sourceUrl: string;
  confirmedAt: string;
}

const SLUG = /^[a-z0-9][a-z0-9-]{2,99}$/;
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/;

const trimmed = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const singleSpaced = (value: string): string => value.replace(/\s+/g, " ").trim();

/** Fail-closed fact validation: a slug id, a brand, a bounded fact text and
 * a public http(s) product source URL — a fact without its source is
 * refused, and nothing is ever inferred here. */
export function validateProductFact(input: { id?: unknown; brand?: unknown; fact?: unknown; sourceUrl?: unknown }, confirmedAt: string): ProductFact {
  const id = trimmed(input.id);
  if (!SLUG.test(id)) throw new Error("Identifiant de fait requis (slug : lettres minuscules, chiffres et tirets, 3 à 100 caractères).");
  const brand = trimmed(input.brand);
  if (!brand || brand.length > 100 || /[\u0000-\u001f\u007f]/.test(brand)) throw new Error("Marque de fait requise (100 caractères maximum).");
  const fact = singleSpaced(trimmed(input.fact));
  if (fact.length < FACT_TEXT_MIN || fact.length > FACT_TEXT_MAX) throw new Error(`Fait produit requis : ${FACT_TEXT_MIN} à ${FACT_TEXT_MAX} caractères.`);
  const sourceUrl = trimmed(input.sourceUrl);
  if (!sourceUrl || sourceUrl.length > 2048) throw new Error("URL source produit requise (2048 caractères maximum).");
  let parsed: URL;
  try { parsed = new URL(sourceUrl); } catch { throw new Error("URL source produit invalide."); }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("URL source produit invalide : http(s) requis.");
  if (!parsed.hostname) throw new Error("URL source produit invalide : hôte requis.");
  if (!ISO.test(confirmedAt) || !Number.isFinite(Date.parse(confirmedAt))) throw new Error("Horodatage de confirmation ISO requis.");
  return { id, brand, fact, sourceUrl: parsed.href, confirmedAt };
}

/** Structural subset of a stored dataset, for claim extraction. */
export interface AccuracyDataset {
  id: string;
  createdAt: string;
  brands: JudgeBrand[];
  observations: Array<{
    id: string;
    prompt: string;
    answer: string;
    observedAt: string;
    measurement?: { engine?: string; mode?: string } | null;
  }>;
}

export interface AnswerOrigin {
  engine: string | null;
  mode: string | null;
}

/** One verbatim brand-mention sentence, under the versioned judge, in one
 * measurement origin. The claim key is deterministic — the same dataset
 * always yields the same claims. */
export interface Claim {
  claimKey: string;
  datasetId: string;
  observationId: string;
  prompt: string;
  brand: string;
  sentence: string;
  origin: AnswerOrigin;
  observedAt: string;
}

const aliasesOf = (brand: JudgeBrand): string[] => {
  const raw = [brand.name, ...(Array.isArray(brand.aliases) ? brand.aliases : [])]
    .map((alias) => (typeof alias === "string" ? alias.trim() : ""))
    .filter((alias) => alias.length >= 3);
  return [...new Set(raw)];
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const pattern = (alias: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(alias)}(?![\\p{L}\\p{N}])`, "iu");
const sentencesOf = (answer: string): string[] => answer.split(/(?<=[.!?])\s+|\n+/u).filter(Boolean);

const originOf = (observation: AccuracyDataset["observations"][number]): AnswerOrigin => {
  const measurement = observation.measurement ?? null;
  return {
    engine: typeof measurement?.engine === "string" && measurement.engine ? measurement.engine : null,
    mode: typeof measurement?.mode === "string" && measurement.mode ? measurement.mode : null,
  };
};

/** Deterministic claim key: the exact observation, brand and sentence. */
export const claimKeyOf = (observationId: string, brand: string, sentence: string): string => JSON.stringify([observationId, brand, sentence]);

export interface ClaimOptions {
  brand?: string | null;
  engine?: string | null;
  mode?: string | null;
}

/** Extract the brand-mention claims of a dataset: every sentence that
 * mentions a brand under the versioned judge (answer-judge-v1), per
 * measurement origin — the same segmentation and alias matching as the
 * judge, so a claim is exactly a mention the judge counts. */
export function extractClaims(dataset: AccuracyDataset, options: ClaimOptions = {}): Claim[] {
  if (!Array.isArray(dataset.brands) || !dataset.brands.length) throw new Error("Jeu de données sans marques.");
  const brands = options.brand ? dataset.brands.filter((item) => item.name === options.brand) : dataset.brands;
  if (options.brand && !brands.length) throw new Error(`Marque absente du jeu de données : ${options.brand}.`);
  const claims: Claim[] = [];
  for (const observation of dataset.observations) {
    const origin = originOf(observation);
    if (options.engine !== undefined && options.engine !== null && origin.engine !== options.engine) continue;
    if (options.mode !== undefined && options.mode !== null && origin.mode !== options.mode) continue;
    if (!observation.answer) continue;
    const sentences = sentencesOf(observation.answer);
    for (const brand of brands) {
      // Judge parity: only observations the versioned judge counts as mentioned yield claims.
      if (!judgeResponse(observation, brand, dataset.brands).mentioned) continue;
      const aliases = aliasesOf(brand);
      for (const sentence of sentences) {
        if (!aliases.some((alias) => pattern(alias).test(sentence))) continue;
        claims.push({
          claimKey: claimKeyOf(observation.id, brand.name, sentence),
          datasetId: dataset.id,
          observationId: observation.id,
          prompt: observation.prompt,
          brand: brand.name,
          sentence,
          origin,
          observedAt: observation.observedAt,
        });
      }
    }
  }
  return claims.sort((a, b) => a.claimKey.localeCompare(b.claimKey));
}

export type ClaimVerdict = "consistent" | "contradicted" | "unverifiable";

/** A user review of one claim against confirmed facts. Idempotent per claim
 * key: re-reviewing corrects, never duplicates. */
export interface ClaimReview {
  claimKey: string;
  brand: string;
  /** Verbatim claim evidence retained with the review. */
  sentence: string;
  origin: AnswerOrigin;
  verdict: ClaimVerdict;
  /** The confirmed facts the verdict was reached against. */
  factIds: FactId[];
  notes: string | null;
  reviewedAt: string;
}

/** Fail-closed review validation: a verdict against explicit confirmed
 * facts — consistent and contradicted name at least one fact, unverifiable
 * names none (nothing confirmed to compare with). */
export function reviewClaim(input: { claimKey?: unknown; brand?: unknown; sentence?: unknown; verdict?: unknown; factIds?: unknown; notes?: unknown; origin?: unknown }, origin: AnswerOrigin, reviewedAt: string): ClaimReview {
  const claimKey = typeof input.claimKey === "string" ? input.claimKey : "";
  if (!claimKey || claimKey.length < 10 || claimKey.length > CLAIM_KEY_MAX) throw new Error(`Clé d'affirmation requise (10 à ${CLAIM_KEY_MAX} caractères).`);
  const brand = trimmed(input.brand);
  if (!brand || brand.length > 100 || /[\u0000-\u001f\u007f]/.test(brand)) throw new Error("Marque de revue requise (100 caractères maximum).");
  const sentence = typeof input.sentence === "string" ? input.sentence : "";
  if (!sentence || sentence.length > 20000) throw new Error("Phrase d'affirmation (preuve verbatim) requise.");
  const verdict = input.verdict;
  if (verdict !== "consistent" && verdict !== "contradicted" && verdict !== "unverifiable") {
    throw new Error("Verdict requis : consistent, contradicted ou unverifiable.");
  }
  const rawFactIds = Array.isArray(input.factIds) ? input.factIds : [];
  if (rawFactIds.length > 10) throw new Error("Au plus 10 faits confirmés par revue.");
  const factIds = [...new Set(rawFactIds.map((id) => trimmed(id)).filter(Boolean))];
  if (factIds.some((id) => !SLUG.test(id))) throw new Error("Identifiants de faits invalides (slug attendu).");
  if (verdict === "unverifiable" && factIds.length) throw new Error("Verdict non vérifiable : aucun fait confirmé ne doit être référencé.");
  if (verdict !== "unverifiable" && !factIds.length) throw new Error("Verdict appuyé sur des faits : référencez au moins un fait confirmé.");
  const notesRaw = singleSpaced(trimmed(input.notes));
  if (notesRaw.length > ACCURACY_NOTES_MAX) throw new Error(`Notes trop longues (${ACCURACY_NOTES_MAX} caractères maximum).`);
  if (!ISO.test(reviewedAt) || !Number.isFinite(Date.parse(reviewedAt))) throw new Error("Horodatage de revue ISO requis.");
  return { claimKey, brand, sentence, origin, verdict, factIds, notes: notesRaw || null, reviewedAt };
}

export interface AccuracyMetrics {
  accuracyVersion: string;
  judgeVersion: string;
  reviewed: number;
  consistent: number;
  contradicted: number;
  unverifiable: number;
  /** Consistent reviews / verifiable reviews (consistent + contradicted), null when none — never a guessed rate. */
  accuracyRate: { value: number | null; numerator: number; denominator: number };
}

/** Versioned accuracy metrics over reviews of one origin: explicit counts
 * and an explicit denominator — unreviewed claims never count as accurate,
 * and an empty sample is an explicit null, never a zero. */
export function accuracyMetrics(reviews: ClaimReview[]): AccuracyMetrics {
  const consistent = reviews.filter((review) => review.verdict === "consistent").length;
  const contradicted = reviews.filter((review) => review.verdict === "contradicted").length;
  const unverifiable = reviews.filter((review) => review.verdict === "unverifiable").length;
  const denominator = consistent + contradicted;
  return {
    accuracyVersion: ANSWER_ACCURACY_VERSION,
    judgeVersion: ANSWER_JUDGE_VERSION,
    reviewed: reviews.length,
    consistent,
    contradicted,
    unverifiable,
    accuracyRate: { value: denominator > 0 ? consistent / denominator : null, numerator: consistent, denominator },
  };
}

/** Group reviews per measurement origin — accuracy is never pooled across
 * origins; each group is computed and reported on its own. */
export function reviewsByOrigin(reviews: ClaimReview[]): Array<{ origin: AnswerOrigin; reviews: ClaimReview[] }> {
  const groups = new Map<string, { origin: AnswerOrigin; reviews: ClaimReview[] }>();
  for (const review of reviews) {
    const key = `${review.origin.engine ?? "-"}::${review.origin.mode ?? "-"}`;
    const group = groups.get(key) ?? { origin: review.origin, reviews: [] };
    group.reviews.push(review);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => `${a.origin.engine ?? "-"}::${a.origin.mode ?? "-"}`.localeCompare(`${b.origin.engine ?? "-"}::${b.origin.mode ?? "-"}`));
}

const STOPWORDS = new Set(["about", "above", "again", "other", "their", "there", "these", "those", "under", "until", "which", "while", "would", "could", "should", "apres", "aucune", "aussi", "autre", "autres", "avec", "avant", "ceux", "cette", "comme", "dont", "elles", "encore", "jamais", "leurs", "meme", "toujours", "vers"]);
const wordsOf = (text: string): Set<string> => {
  const normalized = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return new Set(normalized.split(/[^a-z0-9]+/).filter((word) => word.length >= 5 && !STOPWORDS.has(word)));
};

export interface FactSuggestion {
  factId: FactId;
  brand: string;
  sharedWords: string[];
}

/** Deterministic candidate facts for one claim sentence, by lexical overlap
 * only and within the claim's brand: a labeled suggestion to help the
 * review, never a verdict and never an invented match — another brand's
 * facts are never suggested. */
export function candidateFacts(sentence: string, facts: ProductFact[], brand: string): FactSuggestion[] {
  const sentenceWords = wordsOf(sentence);
  if (!sentenceWords.size) return [];
  const suggestions: FactSuggestion[] = [];
  for (const fact of facts) {
    if (fact.brand !== brand) continue;
    const shared = [...wordsOf(fact.fact)].filter((word) => sentenceWords.has(word)).sort();
    if (shared.length) suggestions.push({ factId: fact.id, brand: fact.brand, sharedWords: shared });
  }
  return suggestions.sort((a, b) => b.sharedWords.length - a.sharedWords.length || a.factId.localeCompare(b.factId));
}

export type OpportunityType = "contradicted-claim" | "unrepresented-fact";

export interface ContradictedClaimOpportunity {
  type: "contradicted-claim";
  brand: string;
  claimKey: string;
  sentence: string;
  observationId: string;
  datasetId: string;
  prompt: string;
  origin: AnswerOrigin;
  factIds: FactId[];
  reviewedAt: string;
}

export interface UnrepresentedFactOpportunity {
  type: "unrepresented-fact";
  brand: string;
  factId: FactId;
  fact: string;
  sourceUrl: string;
  /** Claims of this brand in the measured datasets — an honest absence of
   * observation, never a proof of absence. */
  measuredClaims: number;
}

export type ContentOpportunity = ContradictedClaimOpportunity | UnrepresentedFactOpportunity;

/** Evidence-backed content opportunities only: claims the user reviewed as
 * contradicted, and confirmed facts neither referenced by a consistent
 * review nor lexically observed in any measured claim. Nothing else — no
 * inferred opportunity, no guessed gap. */
export function contentOpportunities(claims: Claim[], reviews: ClaimReview[], facts: ProductFact[]): ContentOpportunity[] {
  const reviewsByKey = new Map(reviews.map((review) => [review.claimKey, review]));
  const claimsByKey = new Map(claims.map((claim) => [claim.claimKey, claim]));
  const opportunities: ContentOpportunity[] = [];
  for (const review of reviews) {
    if (review.verdict !== "contradicted") continue;
    const claim = claimsByKey.get(review.claimKey);
    if (!claim) continue; // the claim is no longer measurable: no evidence, no opportunity
    opportunities.push({
      type: "contradicted-claim",
      brand: claim.brand,
      claimKey: claim.claimKey,
      sentence: claim.sentence,
      observationId: claim.observationId,
      datasetId: claim.datasetId,
      prompt: claim.prompt,
      origin: claim.origin,
      factIds: review.factIds,
      reviewedAt: review.reviewedAt,
    });
  }
  for (const fact of facts) {
    const represented = reviews.some((review) => review.verdict === "consistent" && review.factIds.includes(fact.id) && review.brand === fact.brand);
    if (represented) continue;
    const factWords = wordsOf(fact.fact);
    const observed = claims.some((claim) => claim.brand === fact.brand && factWords.size > 0 && [...factWords].some((word) => wordsOf(claim.sentence).has(word)));
    if (observed) continue;
    const measuredClaims = claims.filter((claim) => claim.brand === fact.brand).length;
    opportunities.push({ type: "unrepresented-fact", brand: fact.brand, factId: fact.id, fact: fact.fact, sourceUrl: fact.sourceUrl, measuredClaims });
  }
  const sortKey = (item: ContentOpportunity): string => item.type === "contradicted-claim" ? item.claimKey : item.factId;
  return opportunities.sort((a, b) => a.type.localeCompare(b.type) || sortKey(a).localeCompare(sortKey(b)));
}

export type BriefStatus = "draft" | "approved" | "rejected";

/** An editorial brief. It exists only as a draft until an explicit
 * approval decides it; its evidence keeps the verbatim claims and facts it
 * was built from, and nothing is grounded outside them. */
export interface EditorialBrief {
  id: string;
  brand: string;
  type: OpportunityType;
  claimKeys: string[];
  factIds: FactId[];
  objective: string | null;
  status: BriefStatus;
  claims: Claim[];
  facts: ProductFact[];
  createdAt: string;
  decidedAt: string | null;
}

/** Fail-closed brief-draft validation. */
export function validateBriefDraft(input: { id?: unknown; brand?: unknown; type?: unknown; claimKeys?: unknown; factIds?: unknown; objective?: unknown }, createdAt: string): Omit<EditorialBrief, "claims" | "facts"> {
  const id = trimmed(input.id);
  if (!SLUG.test(id)) throw new Error("Identifiant de brief requis (slug : lettres minuscules, chiffres et tirets, 3 à 100 caractères).");
  const brand = trimmed(input.brand);
  if (!brand || brand.length > 100 || /[\u0000-\u001f\u007f]/.test(brand)) throw new Error("Marque de brief requise (100 caractères maximum).");
  const type = input.type;
  if (type !== "contradicted-claim" && type !== "unrepresented-fact") throw new Error("Type de brief requis : contradicted-claim ou unrepresented-fact.");
  const claimKeys = (Array.isArray(input.claimKeys) ? input.claimKeys : []).map((key) => trimmed(key)).filter(Boolean);
  if (claimKeys.length > BRIEF_CLAIM_KEYS_MAX) throw new Error(`Au plus ${BRIEF_CLAIM_KEYS_MAX} affirmations par brief.`);
  if (type === "contradicted-claim" && !claimKeys.length) throw new Error("Brief de correction : au moins une affirmation contredite requise.");
  if (type === "unrepresented-fact" && claimKeys.length) throw new Error("Brief de fait produit : aucune affirmation contredite attendue.");
  const factIds = [...new Set((Array.isArray(input.factIds) ? input.factIds : []).map((id) => trimmed(id)).filter(Boolean))];
  if (factIds.length > BRIEF_FACTS_MAX) throw new Error(`Au plus ${BRIEF_FACTS_MAX} faits par brief.`);
  if (!factIds.length) throw new Error("Brief ancré produit : au moins un fait confirmé requis.");
  if (factIds.some((id) => !SLUG.test(id))) throw new Error("Identifiants de faits invalides (slug attendu).");
  const objective = singleSpaced(trimmed(input.objective));
  if (objective.length > ACCURACY_NOTES_MAX) throw new Error(`Objectif trop long (${ACCURACY_NOTES_MAX} caractères maximum).`);
  if (!ISO.test(createdAt) || !Number.isFinite(Date.parse(createdAt))) throw new Error("Horodatage de création ISO requis.");
  return { id, brand, type, claimKeys, factIds, objective: objective || null, status: "draft", createdAt, decidedAt: null };
}

/** Approval is the only transition out of draft for an approved brief, and
 * it is explicit — a decided brief can never be re-decided here. */
export function decideBrief(brief: EditorialBrief, decision: "approved" | "rejected", decidedAt: string): EditorialBrief {
  if (brief.status !== "draft") throw new Error("Seul un brouillon peut être décidé : un brief déjà approuvé ou rejeté ne change plus.");
  if (!ISO.test(decidedAt) || !Number.isFinite(Date.parse(decidedAt))) throw new Error("Horodatage de décision ISO requis.");
  return { ...brief, status: decision, decidedAt };
}
