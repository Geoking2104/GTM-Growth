/** Citation graph and source-review console routes (G03.04).
 *
 * The graph is computed on demand from stored datasets: actual cited URLs
 * and their observation timestamps, never an invented citation. Hosts are
 * classified structurally — own from the tenant's declared domains,
 * competitor only from an explicit user review, third-party otherwise — and
 * quality labels come from user reviews alone. One inventory per
 * measurement origin (never pooled), gain/loss under matched-comparison
 * discipline with every refusal stated. */
import type { ConsoleRoute, HandlerContext } from "./util.js";
import { str } from "./util.js";
import { getDataset } from "./ai-visibility-store.js";
import { citationGainLoss, citationInventories, hostOf, reviewSource, type CitationDataset } from "./citation-graph.js";
import { deleteSourceReview, listSourceReviews, upsertSourceReview } from "./source-review-store.js";

export const CITATION_NOTE =
  "Graphe de citations versionné (citation-graph-v1) : seules les URL réellement citées et leurs horodatages sont retenus, aucune citation n'est inventée. Le statut propre vient des domaines déclarés du tenant, le statut concurrent d'une revue explicite, le reste est tierce partie ; une qualité n'existe que si elle est revue. Les origines (moteur, mode) ne sont jamais mélangées et chaque refus de comparaison est explicite.";

export function citationInsightsRoutes(): ConsoleRoute[] {
  const tenantOf = (ctx: HandlerContext) => {
    const tenant = ctx.tenancy?.tenant;
    if (!tenant) throw new Error("Sélectionnez un tenant.");
    return tenant;
  };
  const ownHostsOf = (ctx: HandlerContext): string[] =>
    (tenantOf(ctx).domains ?? []).map((domain) => (typeof domain === "string" ? hostOf(domain) : null)).filter((host): host is string => host !== null);
  const datasetOf = (tenantId: string, datasetId: unknown): CitationDataset => {
    const id = str(datasetId as string);
    if (!id) throw new Error("id de jeu de données requis.");
    const dataset = getDataset<CitationDataset>(tenantId, id);
    if (!dataset) throw new Error("Jeu de données introuvable.");
    return dataset;
  };
  return [
    { path: "/citation-graph/build", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const dataset = datasetOf(tenant.id, ctx.body.datasetId);
      const inventories = citationInventories(dataset, {
        brand: str(ctx.body.brand as string) ?? null,
        engine: str(ctx.body.engine as string) ?? null,
        mode: str(ctx.body.mode as string) ?? null,
        ownHosts: ownHostsOf(ctx),
        reviews: listSourceReviews(tenant.id),
      });
      return { inventories, note: CITATION_NOTE };
    } },

    { path: "/citation-graph/gain-loss", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const from = datasetOf(tenant.id, ctx.body.fromDatasetId);
      const to = datasetOf(tenant.id, ctx.body.toDatasetId);
      const result = citationGainLoss(from, to, {
        engine: str(ctx.body.engine as string) ?? null,
        mode: str(ctx.body.mode as string) ?? null,
        ownHosts: ownHostsOf(ctx),
        reviews: listSourceReviews(tenant.id),
      });
      return { ...result, note: CITATION_NOTE };
    } },

    { path: "/citation-review/save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const review = reviewSource({ host: ctx.body.host, classification: ctx.body.classification, quality: ctx.body.quality, notes: ctx.body.notes }, new Date().toISOString());
      upsertSourceReview(tenant.id, review);
      return { review, note: CITATION_NOTE };
    } },

    { path: "/citation-review/list", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      return { reviews: listSourceReviews(tenant.id) };
    } },

    { path: "/citation-review/delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const host = str(ctx.body.host as string);
      if (!host) throw new Error("Hôte de source requis.");
      const normalized = hostOf(host);
      if (!normalized) throw new Error("Hôte de source requis (nom de domaine valide).");
      return { deleted: deleteSourceReview(tenant.id, normalized) };
    } },
  ];
}
