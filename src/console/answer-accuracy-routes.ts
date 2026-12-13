/** Brand factual-accuracy console routes (G03.06).
 *
 * Confirmed product facts, verbatim claim extraction per measurement
 * origin, correctable claim reviews (a false positive is always fixable),
 * per-origin accuracy metrics, evidence-backed content opportunities and
 * approval-gated editorial briefs: a brief exists only as a draft until
 * an explicit approval decides it, and it is grounded only on the
 * verbatim claims and confirmed facts it was built from — never an
 * invented product fact. */
import type { ConsoleRoute, HandlerContext } from "./util.js";
import { str } from "./util.js";
import { getDataset, recentDatasets } from "./ai-visibility-store.js";
import {
  ACCURACY_NOTE,
  accuracyMetrics,
  candidateFacts,
  contentOpportunities,
  decideBrief,
  extractClaims,
  reviewsByOrigin,
  reviewClaim,
  validateBriefDraft,
  validateProductFact,
  type AccuracyDataset,
  type Claim,
  type EditorialBrief,
  type ProductFact,
} from "./answer-accuracy.js";
import {
  deleteFact,
  getBrief,
  listBriefs,
  listClaimReviews,
  listFacts,
  saveBrief,
  upsertBriefDraft,
  upsertClaimReview,
  upsertFact,
} from "./answer-accuracy-store.js";

export function answerAccuracyRoutes(): ConsoleRoute[] {
  const tenantOf = (ctx: HandlerContext) => {
    const tenant = ctx.tenancy?.tenant;
    if (!tenant) throw new Error("Sélectionnez un tenant.");
    return tenant;
  };
  const factsOf = (tenantId: string, brand: string | null | undefined): ProductFact[] => listFacts(tenantId, { brand: brand ?? null });
  const datasetsOf = (tenantId: string): AccuracyDataset[] => [...recentDatasets<AccuracyDataset>(tenantId)];
  /** Claims across every stored dataset (bounded by the dataset store), one
   * measurement origin each — never pooled. */
  const claimsOf = (tenantId: string, brand: string | null | undefined): Claim[] => datasetsOf(tenantId).flatMap((dataset) => {
    try { return extractClaims(dataset, { brand: brand ?? null }); } catch { return [] as Claim[]; }
  });
  return [
    { path: "/answer-accuracy/fact-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const fact = validateProductFact({ id: ctx.body.id, brand: ctx.body.brand, fact: ctx.body.fact, sourceUrl: ctx.body.sourceUrl }, new Date().toISOString());
      upsertFact(tenant.id, fact);
      return { fact, note: ACCURACY_NOTE };
    } },

    { path: "/answer-accuracy/fact-list", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const brand = str(ctx.body.brand as string) ?? null;
      return { facts: factsOf(tenant.id, brand), note: ACCURACY_NOTE };
    } },

    { path: "/answer-accuracy/fact-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de fait requis.");
      return { deleted: deleteFact(tenant.id, id) };
    } },

    { path: "/answer-accuracy/claims", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const datasetId = str(ctx.body.datasetId as string);
      if (!datasetId) throw new Error("id de jeu de données requis.");
      const dataset = getDataset<AccuracyDataset>(tenant.id, datasetId);
      if (!dataset) throw new Error("Jeu de données introuvable.");
      const brand = str(ctx.body.brand as string) ?? null;
      const claims = extractClaims(dataset, {
        brand,
        engine: str(ctx.body.engine as string) ?? null,
        mode: str(ctx.body.mode as string) ?? null,
      });
      const facts = factsOf(tenant.id, brand);
      const reviews = new Map(listClaimReviews(tenant.id, { brand }).map((review) => [review.claimKey, review]));
      return {
        claims: claims.map((claim) => ({ ...claim, candidateFacts: candidateFacts(claim.sentence, facts, claim.brand), review: reviews.get(claim.claimKey) ?? null })),
        note: ACCURACY_NOTE,
      };
    } },

    { path: "/answer-accuracy/review-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const brand = str(ctx.body.brand as string);
      if (!brand) throw new Error("Marque requise pour une revue.");
      const factIds = Array.isArray(ctx.body.factIds) ? (ctx.body.factIds as unknown[]) : [];
      const known = new Map(factsOf(tenant.id, brand).map((fact) => [fact.id, fact]));
      for (const id of factIds.map((id) => (typeof id === "string" ? id.trim() : ""))) {
        if (!id || !known.has(id)) throw new Error(`Fait produit confirmé introuvable pour cette marque : ${id}.`);
      }
      const review = reviewClaim(
        { claimKey: ctx.body.claimKey, brand, sentence: ctx.body.sentence, verdict: ctx.body.verdict, factIds, notes: ctx.body.notes },
        { engine: str(ctx.body.engine as string) ?? null, mode: str(ctx.body.mode as string) ?? null },
        new Date().toISOString(),
      );
      upsertClaimReview(tenant.id, review);
      return { review, note: ACCURACY_NOTE };
    } },

    { path: "/answer-accuracy/metrics", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const brand = str(ctx.body.brand as string);
      if (!brand) throw new Error("Marque requise pour des métriques d'exactitude.");
      let reviews = listClaimReviews(tenant.id, { brand });
      const engine = str(ctx.body.engine as string);
      const mode = str(ctx.body.mode as string);
      if (engine) reviews = reviews.filter((review) => review.origin.engine === engine);
      if (mode) reviews = reviews.filter((review) => review.origin.mode === mode);
      const groups = reviewsByOrigin(reviews);
      return { origins: groups.map((group) => ({ origin: group.origin, metrics: accuracyMetrics(group.reviews) })), note: ACCURACY_NOTE };
    } },

    { path: "/answer-accuracy/opportunities", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const brand = str(ctx.body.brand as string) ?? null;
      const claims = claimsOf(tenant.id, brand);
      const reviews = listClaimReviews(tenant.id, { brand });
      const facts = factsOf(tenant.id, brand);
      return { opportunities: contentOpportunities(claims, reviews, facts), note: ACCURACY_NOTE };
    } },

    { path: "/answer-accuracy/brief-draft", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const draft = validateBriefDraft({ id: ctx.body.id, brand: ctx.body.brand, type: ctx.body.type, claimKeys: ctx.body.claimKeys, factIds: ctx.body.factIds, objective: ctx.body.objective }, new Date().toISOString());
      const brand = draft.brand;
      const claims = claimsOf(tenant.id, brand);
      const reviews = listClaimReviews(tenant.id, { brand });
      const facts = factsOf(tenant.id, brand);
      const opportunities = contentOpportunities(claims, reviews, facts);
      const brief: EditorialBrief = { ...draft, claims: [], facts: [] };
      if (draft.type === "contradicted-claim") {
        const available = new Map(opportunities.filter((item) => item.type === "contradicted-claim").map((item) => [item.claimKey, item]));
        const claimsByKey = new Map(claims.map((claim) => [claim.claimKey, claim]));
        brief.claims = draft.claimKeys.flatMap((claimKey) => {
          if (!available.has(claimKey)) throw new Error(`Affirmation contredite introuvable ou non contredite : ${claimKey}.`);
          const claim = claimsByKey.get(claimKey);
          return claim ? [claim] : [];
        });
        if (!brief.claims.length) throw new Error("Aucune affirmation contredite mesurable : preuve requise, rien d'inventé.");
      }
      const unrepresented = new Set(opportunities.filter((item) => item.type === "unrepresented-fact").map((item) => item.factId));
      const factsById = new Map(facts.map((fact) => [fact.id, fact]));
      brief.facts = draft.factIds.flatMap((factId) => {
        if (draft.type === "unrepresented-fact" && !unrepresented.has(factId)) throw new Error(`Fait non représenté introuvable ou déjà observé : ${factId}.`);
        const fact = factsById.get(factId);
        if (!fact) throw new Error(`Fait produit confirmé introuvable pour cette marque : ${factId}.`);
        return [fact];
      });
      upsertBriefDraft(tenant.id, brief);
      return { brief, note: ACCURACY_NOTE };
    } },

    { path: "/answer-accuracy/brief-approve", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de brief requis.");
      const brief = getBrief(tenant.id, id);
      if (!brief) throw new Error("Brief introuvable.");
      const approved = decideBrief(brief, "approved", new Date().toISOString());
      saveBrief(tenant.id, approved);
      return { brief: approved, note: ACCURACY_NOTE };
    } },

    { path: "/answer-accuracy/brief-reject", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de brief requis.");
      const brief = getBrief(tenant.id, id);
      if (!brief) throw new Error("Brief introuvable.");
      const rejected = decideBrief(brief, "rejected", new Date().toISOString());
      saveBrief(tenant.id, rejected);
      return { brief: rejected, note: ACCURACY_NOTE };
    } },

    { path: "/answer-accuracy/brief-list", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      return { briefs: listBriefs(tenant.id, { brand: str(ctx.body.brand as string) ?? null, status: str(ctx.body.status as string) ?? null }), note: ACCURACY_NOTE };
    } },
  ];
}
