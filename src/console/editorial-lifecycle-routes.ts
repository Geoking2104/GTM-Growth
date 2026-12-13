/** Editorial inventory and lifecycle console routes (G04.01).
 *
 * A tenant-scoped inventory of content items, each carried through the
 * explicit lifecycle: gap → brief → draft → review → publication →
 * verification → refresh — one adjacent stage at a time. Every stage is
 * linked to evidence only: named confirmed product facts, a target page, an
 * explicit action and a declared owner; the brief-to-review stages anchor on
 * an approved G03.06 brief, the publication-to-refresh stages anchor on a
 * declared G03.07 publication — verified live in their stores, never
 * inferred and never silently defaulted. */
import type { ConsoleRoute, HandlerContext } from "./util.js";
import { str } from "./util.js";
import { getBrief } from "./answer-accuracy-store.js";
import { getPublication } from "./crawler-impact-store.js";
import {
  EDITORIAL_NOTE,
  lifecycleSummary,
  requirementOf,
  transitionItem,
  validateEditorialItem,
  type EditorialItem,
  type EditorialStage,
} from "./editorial-lifecycle.js";
import { deleteItem, getItem, listItems, upsertItem } from "./editorial-lifecycle-store.js";

export function editorialLifecycleRoutes(): ConsoleRoute[] {
  const tenantOf = (ctx: HandlerContext) => {
    const tenant = ctx.tenancy?.tenant;
    if (!tenant) throw new Error("Sélectionnez un tenant.");
    return tenant;
  };
  /** Verify the evidence links a stage claims, live in their stores: an
   * approved brief (G03.06), a declared publication (G03.07). */
  const verifyLinks = (tenantId: string, item: EditorialItem): void => {
    if (item.briefId) {
      const brief = getBrief(tenantId, item.briefId);
      if (!brief || brief.status !== "approved") throw new Error(`Brief approuvé requis : ${item.briefId} n'est pas un brief approuvé — le stade s'ancre sur un brief G03.06 approuvé.`);
    }
    if (item.publicationId) {
      const publication = getPublication(tenantId, item.publicationId);
      if (!publication) throw new Error(`Publication déclarée introuvable : ${item.publicationId} — le stade s'ancre sur une publication G03.07 déclarée.`);
    }
  };
  return [
    { path: "/editorial-lifecycle/item-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const item = validateEditorialItem({ id: ctx.body.id, brand: ctx.body.brand, stage: ctx.body.stage, factIds: ctx.body.factIds, targetUrl: ctx.body.targetUrl, briefId: ctx.body.briefId, publicationId: ctx.body.publicationId, action: ctx.body.action, owner: ctx.body.owner, note: ctx.body.note }, new Date().toISOString());
      requirementOf(item);
      const existing = getItem(tenant.id, item.id);
      if (existing && existing.stage !== item.stage) throw new Error(`Un item ne change de stade que par une transition adjacente : ${existing.stage} → ${item.stage} doit passer par /editorial-lifecycle/item-transition.`);
      /** A correction in place keeps the audit trail intact. */
      const stored: EditorialItem = existing ? { ...item, stageHistory: existing.stageHistory } : item;
      verifyLinks(tenant.id, stored);
      upsertItem(tenant.id, stored);
      return { item: stored, note: EDITORIAL_NOTE };
    } },

    { path: "/editorial-lifecycle/item-list", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      return { items: listItems(tenant.id, { brand: str(ctx.body.brand as string) ?? null, stage: str(ctx.body.stage as string) ?? null }), note: EDITORIAL_NOTE };
    } },

    { path: "/editorial-lifecycle/item-transition", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant d'item requis.");
      const existing = getItem(tenant.id, id);
      if (!existing) throw new Error("Item introuvable.");
      const updated = transitionItem(existing, str(ctx.body.toStage as string) as EditorialStage, new Date().toISOString());
      verifyLinks(tenant.id, updated);
      upsertItem(tenant.id, updated);
      return { item: updated, note: EDITORIAL_NOTE };
    } },

    { path: "/editorial-lifecycle/summary", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      return { summary: lifecycleSummary(listItems(tenant.id)), note: EDITORIAL_NOTE };
    } },

    { path: "/editorial-lifecycle/item-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant d'item requis.");
      return { deleted: deleteItem(tenant.id, id), note: EDITORIAL_NOTE };
    } },
  ];
}
