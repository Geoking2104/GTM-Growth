/** AEO-content preparation console routes (G04.02).
 *
 * Reuses the AEO Writer over the tenant's stored visibility panel and
 * confirmed product facts (G03.06) to prepare the content types the spec
 * names: FAQs, comparison pages, product content, structured data and
 * internal links. A draft is grounded on an observed prompt only, its only
 * supported claims are named confirmed facts kept verbatim with their
 * source pages, and every generated question no fact supports is flagged
 * unsupported — never answered by invention. The draft stays editable
 * while it is a draft, and only an explicit approval decides it: nothing is
 * published from here. */
import type { ConsoleRoute, HandlerContext } from "./util.js";
import { str } from "./util.js";
import { getDataset, latestDataset } from "./ai-visibility-store.js";
import type { Dataset } from "./ai-visibility.js";
import { panelPrompts } from "./aeo-writer.js";
import { listFacts } from "./answer-accuracy-store.js";
import {
  AEO_CONTENT_NOTE,
  approveContentDraft,
  contentDraftSummary,
  prepareContentDraft,
} from "./aeo-content.js";
import { deleteDraft, getDraft, listDrafts, saveDraft, upsertDraftWhileDraft } from "./aeo-content-store.js";

export function aeoContentRoutes(): ConsoleRoute[] {
  const tenantOf = (ctx: HandlerContext) => {
    const tenant = ctx.tenancy?.tenant;
    if (!tenant) throw new Error("Sélectionnez un tenant.");
    return tenant;
  };
  const datasetOf = (tenantId: string, datasetId: string | null): Dataset | undefined =>
    datasetId ? getDataset<Dataset>(tenantId, datasetId) : latestDataset<Dataset>(tenantId);
  const observedPromptsOf = (dataset: Dataset) => panelPrompts(dataset, 50);
  return [
    { path: "/aeo-content/draft-generate", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const dataset = datasetOf(tenant.id, str(ctx.body.datasetId as string) || null);
      if (!dataset) throw new Error("Panneau de visibilité IA introuvable pour ce tenant.");
      const draft = prepareContentDraft({ id: ctx.body.id, brand: ctx.body.brand, type: ctx.body.type, prompt: ctx.body.prompt, factIds: ctx.body.factIds, note: ctx.body.note }, observedPromptsOf(dataset), listFacts(tenant.id, { brand: str(ctx.body.brand as string) ?? null }), dataset.id, new Date().toISOString());
      upsertDraftWhileDraft(tenant.id, draft);
      return { draft, note: AEO_CONTENT_NOTE };
    } },

    { path: "/aeo-content/draft-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de brouillon requis.");
      const existing = getDraft(tenant.id, id);
      if (!existing) throw new Error("Brouillon introuvable.");
      if (existing.status !== "draft") throw new Error("Un brouillon de contenu déjà approuvé ne peut pas être modifié : créez-en un nouveau.");
      const dataset = datasetOf(tenant.id, existing.datasetId);
      if (!dataset) throw new Error("Panneau de visibilité IA introuvable pour ce tenant.");
      const revised = prepareContentDraft({ id, brand: existing.brand, type: existing.type, prompt: ctx.body.prompt, factIds: ctx.body.factIds, note: ctx.body.note }, observedPromptsOf(dataset), listFacts(tenant.id, { brand: existing.brand }), existing.datasetId, new Date().toISOString());
      upsertDraftWhileDraft(tenant.id, revised);
      return { draft: revised, note: AEO_CONTENT_NOTE };
    } },

    { path: "/aeo-content/draft-approve", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de brouillon requis.");
      const existing = getDraft(tenant.id, id);
      if (!existing) throw new Error("Brouillon introuvable.");
      const approved = approveContentDraft(existing, new Date().toISOString());
      saveDraft(tenant.id, approved);
      return { draft: approved, note: AEO_CONTENT_NOTE };
    } },

    { path: "/aeo-content/draft-list", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      return { drafts: listDrafts(tenant.id, { brand: str(ctx.body.brand as string) ?? null, type: str(ctx.body.type as string) ?? null, status: str(ctx.body.status as string) ?? null }), note: AEO_CONTENT_NOTE };
    } },

    { path: "/aeo-content/draft-summary", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      return { summary: contentDraftSummary(listDrafts(tenant.id)), note: AEO_CONTENT_NOTE };
    } },

    { path: "/aeo-content/draft-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de brouillon requis.");
      return { deleted: deleteDraft(tenant.id, id), note: AEO_CONTENT_NOTE };
    } },
  ];
}
