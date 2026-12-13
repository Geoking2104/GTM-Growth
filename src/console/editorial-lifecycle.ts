/** Versioned editorial inventory and lifecycle (G04.01).
 *
 * A tenant-scoped inventory of content items, each carried through the
 * explicit lifecycle the spec names: gap → brief → draft → review →
 * publication → verification → refresh. Every stage is linked to evidence
 * only: named confirmed product facts, a target page, an explicit next
 * action and a declared owner — and to the G03 slices that hold the
 * underlying evidence: an approved G03.06 brief anchors the brief-to-review
 * stages, a declared G03.07 publication anchors the publication-to-refresh
 * stages. Transitions move one adjacent stage forward only (a refresh may
 * re-run); nothing is inferred, nothing is skipped, and a stage requirement
 * is an explicit refusal, never a silent default. */
export const EDITORIAL_LIFECYCLE_VERSION = "editorial-lifecycle-v1";

/** Bounded, versioned sizes. */
export const EDITORIAL_ITEMS_KEPT = 200;
export const EDITORIAL_FACTS_MAX = 10;
export const EDITORIAL_ACTION_MAX = 500;
export const EDITORIAL_OWNER_MAX = 100;
export const EDITORIAL_NOTE_MAX = 500;
export const TARGET_URL_MAX = 2048;

export const EDITORIAL_NOTE =
  "Inventaire éditorial versionné (editorial-lifecycle-v1) : chaque item traverse les stades explicites gap → brief → draft → review → publication → verification → refresh, une transition adjacente à la fois — un rafraîchissement peut se relancer, rien ne se saute et rien ne revient en arrière. Tous les stades exigent des preuves : au moins un fait produit confirmé, une page cible, une action explicite et un propriétaire déclaré ; les stades brief à review sont ancrés sur un brief approuvé (G03.06) et les stades publication à refresh sur une publication déclarée (G03.07) — jamais une inférence, jamais un stade silencieux.";

/** The explicit, ordered lifecycle stages. */
export const EDITORIAL_STAGES = ["gap", "brief", "draft", "review", "publication", "verification", "refresh"] as const;
export type EditorialStage = (typeof EDITORIAL_STAGES)[number];

const SLUG = /^[a-z0-9][a-z0-9-]{2,99}$/;
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/;

const trimmed = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** One editorial inventory item, at one explicit lifecycle stage. */
export interface EditorialItem {
  id: string;
  brand: string;
  stage: EditorialStage;
  /** The confirmed product facts this item is grounded on (G03.06 fact ids). */
  factIds: string[];
  /** The target page this item exists to change. */
  targetUrl: string;
  /** The approved G03.06 brief anchoring the brief-to-review stages, when reached. */
  briefId: string | null;
  /** The declared G03.07 publication anchoring the publication-to-refresh stages, when reached. */
  publicationId: string | null;
  /** The explicit next action — never empty, at every stage. */
  action: string;
  /** The declared owner — a name the user gave, never an inferred role. */
  owner: string;
  note: string | null;
  /** The audit trail of stage transitions, oldest first. */
  stageHistory: Array<{ stage: EditorialStage; at: string }>;
  updatedAt: string;
}

/** Fail-closed item validation: a slug id, a brand, an explicit stage, named
 * product facts, a target page, an explicit action and a declared owner.
 * The brief and publication links are optional here — each stage states
 * which it requires, and the route verifies the link exists in its store. */
export function validateEditorialItem(input: { id?: unknown; brand?: unknown; stage?: unknown; factIds?: unknown; targetUrl?: unknown; briefId?: unknown; publicationId?: unknown; action?: unknown; owner?: unknown; note?: unknown }, updatedAt: string): EditorialItem {
  const id = trimmed(input.id);
  if (!SLUG.test(id)) throw new Error("Identifiant d'item requis (slug : lettres minuscules, chiffres et tirets, 3 à 100 caractères).");
  const brand = trimmed(input.brand);
  if (!brand || brand.length > EDITORIAL_OWNER_MAX || /[\u0000-\u001f\u007f]/.test(brand)) throw new Error(`Marque d'item requise (${EDITORIAL_OWNER_MAX} caractères maximum).`);
  const stage = input.stage;
  if (typeof stage !== "string" || !(EDITORIAL_STAGES as readonly string[]).includes(stage)) throw new Error(`Stade requis parmi : ${EDITORIAL_STAGES.join(", ")}.`);
  const stageOf = stage as EditorialStage;
  const factIds = [...new Set((Array.isArray(input.factIds) ? input.factIds : []).map((id) => trimmed(id)).filter(Boolean))];
  if (factIds.length > EDITORIAL_FACTS_MAX) throw new Error(`Au plus ${EDITORIAL_FACTS_MAX} faits produit par item.`);
  if (factIds.some((id) => !SLUG.test(id))) throw new Error("Identifiants de faits invalides (slug attendu).");
  const targetUrl = trimmed(input.targetUrl);
  if (!targetUrl || targetUrl.length > TARGET_URL_MAX) throw new Error(`URL cible requise (${TARGET_URL_MAX} caractères maximum).`);
  let parsed: URL;
  try { parsed = new URL(targetUrl); } catch { throw new Error("URL cible invalide."); }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("URL cible invalide : http(s) requis.");
  if (!parsed.hostname) throw new Error("URL cible invalide : hôte requis.");
  const briefId = trimmed(input.briefId);
  if (briefId && !SLUG.test(briefId)) throw new Error("Identifiant de brief invalide (slug attendu).");
  const publicationId = trimmed(input.publicationId);
  if (publicationId && !SLUG.test(publicationId)) throw new Error("Identifiant de publication invalide (slug attendu).");
  const action = trimmed(input.action).replace(/\s+/g, " ");
  if (!action || action.length > EDITORIAL_ACTION_MAX) throw new Error(`Action explicite requise (${EDITORIAL_ACTION_MAX} caractères maximum).`);
  const owner = trimmed(input.owner);
  if (!owner || owner.length > EDITORIAL_OWNER_MAX || /[\u0000-\u001f\u007f]/.test(owner)) throw new Error(`Propriétaire déclaré requis (${EDITORIAL_OWNER_MAX} caractères maximum).`);
  const note = trimmed(input.note).replace(/\s+/g, " ");
  if (note.length > EDITORIAL_NOTE_MAX) throw new Error(`Note trop longue (${EDITORIAL_NOTE_MAX} caractères maximum).`);
  if (!ISO.test(updatedAt) || !Number.isFinite(Date.parse(updatedAt))) throw new Error("Horodatage ISO requis.");
  return { id, brand, stage: stageOf, factIds, targetUrl: parsed.href, briefId: briefId || null, publicationId: publicationId || null, action, owner, note: note || null, stageHistory: [{ stage: stageOf, at: updatedAt }], updatedAt };
}

/** The stages whose evidence is an approved brief (G03.06), and those whose
 * evidence is a declared publication (G03.07). */
export const BRIEF_STAGES: readonly EditorialStage[] = ["brief", "draft", "review"];
export const PUBLICATION_STAGES: readonly EditorialStage[] = ["publication", "verification", "refresh"];

/** The explicit stage requirements — a violation is an explicit refusal,
 * never a silent default or an invented link. */
export function requirementOf(item: Pick<EditorialItem, "factIds" | "stage" | "briefId" | "publicationId" | "action" | "owner" | "targetUrl">): void {
  if (!item.factIds.length) throw new Error(`Stade ${item.stage} : au moins un fait produit confirmé requis — chaque stade reste ancré produit.`);
  if (!item.action) throw new Error(`Stade ${item.stage} : action explicite requise.`);
  if (!item.owner) throw new Error(`Stade ${item.stage} : propriétaire déclaré requis.`);
  if (!item.targetUrl) throw new Error(`Stade ${item.stage} : page cible requise.`);
  if ((BRIEF_STAGES as readonly string[]).includes(item.stage) && !item.briefId) throw new Error(`Stade ${item.stage} : brief approuvé requis — le stade est ancré sur un brief G03.06 approuvé.`);
  if ((PUBLICATION_STAGES as readonly string[]).includes(item.stage) && !item.publicationId) throw new Error(`Stade ${item.stage} : publication déclarée requise — le stade est ancré sur une publication G03.07.`);
}

/** Adjacent-forward transitions only: one stage at a time, never a skip,
 * never a step back — and a refresh may re-run in place. */
export function canTransition(from: EditorialStage, to: EditorialStage): boolean {
  const fromIndex = (EDITORIAL_STAGES as readonly string[]).indexOf(from);
  const toIndex = (EDITORIAL_STAGES as readonly string[]).indexOf(to);
  return fromIndex >= 0 && toIndex >= 0 && (toIndex === fromIndex + 1 || (from === "refresh" && to === "refresh"));
}

/** Transition one item to the next adjacent stage, after checking the
 * target stage's requirements. The audit trail keeps every transition. */
export function transitionItem(item: EditorialItem, toStage: EditorialStage, at: string): EditorialItem {
  if (typeof toStage !== "string" || !(EDITORIAL_STAGES as readonly string[]).includes(toStage)) throw new Error(`Stade requis parmi : ${EDITORIAL_STAGES.join(", ")}.`);
  if (toStage === item.stage && item.stage !== "refresh") throw new Error(`Déjà au stade ${item.stage} : une transition est un pas adjacent en avant.`);
  if (!canTransition(item.stage, toStage)) throw new Error(`Transition invalide : ${item.stage} → ${toStage}. Les stades avancent d'un pas adjacent à la fois, sans saut ni retour.`);
  if (!ISO.test(at) || !Number.isFinite(Date.parse(at))) throw new Error("Horodatage ISO requis.");
  const updated: EditorialItem = { ...item, stage: toStage, updatedAt: at, stageHistory: [...item.stageHistory, { stage: toStage, at }] };
  requirementOf(updated);
  return updated;
}

/** Versioned lifecycle counts per stage, in the explicit stage order — a
 * count of what the inventory holds, never a completion rate. */
export function lifecycleSummary(items: EditorialItem[]): { lifecycleVersion: string; items: number; stages: Array<{ stage: EditorialStage; count: number }> } {
  return {
    lifecycleVersion: EDITORIAL_LIFECYCLE_VERSION,
    items: items.length,
    stages: EDITORIAL_STAGES.map((stage) => ({ stage, count: items.filter((item) => item.stage === stage).length })),
  };
}
