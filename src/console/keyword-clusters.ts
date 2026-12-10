/** Semantic clustering and intent segmentation over saved keyword sets (G01.02).
 *
 * Everything is computed in-house from the tenant's own saved keywords: no
 * external provider, no embedding model, no invented demand. Two deterministic,
 * versioned building blocks:
 *
 * - intent segmentation: a fixed, reviewed bilingual (FR/EN) signal table classifies
 *   each keyword as navigational, transactional, comparison, discovery or
 *   uncertain, and reports every matched signal so a reviewer can see why;
 * - clustering: bounded complete-link grouping on token overlap (Jaccard over
 *   the same stopword-aware tokens as the Keyword Explorer), so the same set
 *   always produces the same clusters.
 *
 * The output is explicitly hypotheses for review, never a measurement of demand:
 * no volume, no difficulty, no SERP-overlap claim. The method and rule version
 * travel with every answer so results stay reproducible. */
import { tokens } from "./keywords.js";
import type { KeywordSet, KeywordSetItem, KeywordSource } from "./keyword-sets-store.js";

export type Intent = "navigational" | "transactional" | "comparison" | "discovery" | "uncertain";
type SignalIntent = Exclude<Intent, "uncertain">;

/** Version of the clustering method (complete-link Jaccard on token overlap). */
export const CLUSTER_METHOD = "complete-link-jaccard-v1";
/** Version of the bilingual intent signal table. */
export const INTENT_RULES_VERSION = "intent-rules-fr-en-v1";
export const CLUSTER_THRESHOLD_DEFAULT = 0.5;
export const CLUSTER_THRESHOLD_MIN = 0.1;
export const CLUSTER_THRESHOLD_MAX = 0.9;
/** Deterministic priority when several intents match: access first, then
 * transaction, then comparison; informational discovery is the weakest claim. */
export const INTENT_PRIORITY: readonly SignalIntent[] = ["navigational", "transactional", "comparison", "discovery"];
/** Tie-break order for the dominant intent of a cluster: the fixed priority
 * first, uncertain last so a named intent wins ties against unknown. */
const DOMINANT_TIE_BREAK: readonly Intent[] = ["navigational", "transactional", "comparison", "discovery", "uncertain"];

/** Bilingual intent signals, matched on accent-stripped lowercase tokens of
 * the raw keyword (stopwords are intentionally kept here: "comment", "how",
 * "what", "vs"... carry the intent). Additions require a version bump. */
const SIGNALS: Record<SignalIntent, readonly string[]> = {
  navigational: [
    "connexion", "connecter", "login", "log", "signin", "espace", "compte", "portail", "acces",
    "telecharger", "telechargement", "download", "app", "application", "officiel", "official",
  ],
  transactional: [
    "acheter", "achat", "achats", "prix", "tarif", "tarifs", "devis", "promo", "promotion",
    "reduction", "reductions", "abonnement", "essai", "commander", "louer", "buy", "price",
    "prices", "pricing", "trial", "subscribe", "subscription", "order", "shop", "discount",
    "coupon", "deal", "demo",
  ],
  comparison: [
    "meilleur", "meilleure", "comparatif", "comparer", "comparaison", "versus", "vs", "avis",
    "opinion", "alternative", "alternatives", "top", "difference", "differences", "quelle",
    "quel", "best", "better", "review", "reviews", "compare", "which",
  ],
  discovery: [
    "qu", "quoi", "comment", "pourquoi", "quand", "guide", "guides", "formation", "former",
    "tutoriel", "tutoriels", "exemple", "exemples", "definition", "definir", "expliquer",
    "comprendre", "cours", "apprendre", "idee", "idees", "astuce", "astuces", "how", "what",
    "why", "when", "where", "tutorial", "tutorials", "course", "learn", "learning", "example",
    "examples", "explained", "explain", "training", "ideas", "tips",
  ],
};

/** Accent-stripped lowercase tokens of the raw keyword, stopwords kept. */
function rawTokens(input: string): string[] {
  return input.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
}

export interface IntentClassification {
  intent: Intent;
  /** Every matched signal token, grouped by the intent it supports. */
  matched: Partial<Record<SignalIntent, string[]>>;
}

/** Classify one keyword with the fixed bilingual signal table. Deterministic:
 * the dominant intent is the highest-priority kind with at least one match,
 * and every matched signal is reported for review. */
export function classifyIntent(keyword: string): IntentClassification {
  const found = rawTokens(keyword);
  const matched: Partial<Record<SignalIntent, string[]>> = {};
  let intent: Intent = "uncertain";
  for (const kind of INTENT_PRIORITY) {
    const hits = SIGNALS[kind].filter((signal) => found.includes(signal));
    if (hits.length) {
      matched[kind] = [...new Set(hits)].sort((a, b) => a.localeCompare(b));
      if (intent === "uncertain") intent = kind;
    }
  }
  return { intent, matched };
}

const jaccard = (a: Set<string>, b: Set<string>): number => {
  const union = new Set([...a, ...b]).size;
  return union ? [...a].filter((token) => b.has(token)).length / union : 0;
};

export interface ClusterKeyword {
  keyword: string;
  source: KeywordSource;
  intent: Intent;
  /** Matched intent signal tokens, deduplicated and sorted (review evidence). */
  signals: string[];
}

export interface KeywordCluster {
  /** Original spelling of the lexicographically-first normalized keyword. */
  label: string;
  keywords: ClusterKeyword[];
  /** Intent histogram of the cluster (never empty). */
  intents: Partial<Record<Intent, number>>;
  /** Highest-count intent; ties break by the fixed intent priority. */
  dominantIntent: Intent;
}

export interface ClusterReport {
  method: typeof CLUSTER_METHOD;
  threshold: number;
  intentRulesVersion: typeof INTENT_RULES_VERSION;
  clusters: KeywordCluster[];
}

/** Deterministic complete-link clustering of one saved keyword set on token
 * overlap. Same set + same threshold => byte-identical report. Every keyword
 * of the set appears in exactly one cluster. */
export function clusterKeywordSet(set: KeywordSet, options: { threshold?: number } = {}): ClusterReport {
  const threshold = Math.min(Math.max(options.threshold ?? CLUSTER_THRESHOLD_DEFAULT, CLUSTER_THRESHOLD_MIN), CLUSTER_THRESHOLD_MAX);
  const items = [...set.items].sort((a, b) => a.norm.localeCompare(b.norm));
  const groups: Array<{ items: KeywordSetItem[]; tokenSets: Array<Set<string>> }> = [];
  for (const item of items) {
    const tokenSet = new Set(tokens(item.keyword));
    const group = groups.find((candidate) => candidate.tokenSets.every((other) => jaccard(tokenSet, other) >= threshold));
    if (group) { group.items.push(item); group.tokenSets.push(tokenSet); }
    else groups.push({ items: [item], tokenSets: [tokenSet] });
  }
  const clusters: KeywordCluster[] = groups.map((group) => {
    const keywords: ClusterKeyword[] = group.items.map((item) => {
      const classification = classifyIntent(item.keyword);
      const signals = [...new Set(Object.values(classification.matched).flatMap((hits) => hits ?? []))].sort((a, b) => a.localeCompare(b));
      return { keyword: item.keyword, source: item.source, intent: classification.intent, signals };
    });
    const intents: Partial<Record<Intent, number>> = {};
    for (const keyword of keywords) intents[keyword.intent] = (intents[keyword.intent] ?? 0) + 1;
    let dominantIntent: Intent = "uncertain";
    for (const kind of DOMINANT_TIE_BREAK) if ((intents[kind] ?? 0) > (intents[dominantIntent] ?? 0)) dominantIntent = kind;
    return { label: group.items[0].keyword, keywords, intents, dominantIntent };
  });
  clusters.sort((a, b) => b.keywords.length - a.keywords.length || a.label.localeCompare(b.label));
  return { method: CLUSTER_METHOD, threshold, intentRulesVersion: INTENT_RULES_VERSION, clusters };
}
