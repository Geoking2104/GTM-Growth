/** Authorized crawler-log monitoring and editorial impact timeline console
 * routes (G03.07).
 *
 * The tenant imports excerpts of its own authorized server logs — nothing
 * crawls on its own here — and every entry keeps its bot identity evidence
 * verbatim. A declared publication event, optionally linked to an approved
 * G03.06 brief, anchors the impact timeline: the measured observations
 * before and after it, over explicit equal-length windows, with the
 * versioned G03.03 metric definitions — and the reported difference is a
 * measured difference, never a causal claim. */
import type { ConsoleRoute, HandlerContext } from "./util.js";
import { str } from "./util.js";
import { getDataset } from "./ai-visibility-store.js";
import { getBrief } from "./answer-accuracy-store.js";
import {
  CRAWLER_IMPACT_VERSION,
  IMPACT_NOTE,
  LOG_IMPORT_MAX,
  crawlerActivity,
  impactTimeline,
  validateCrawlerLogEntry,
  validatePublicationEvent,
  type ImpactDataset,
} from "./crawler-impact.js";
import {
  countLogEntries,
  deletePublication,
  getPublication,
  insertLogEntries,
  listLogEntries,
  listPublications,
  upsertPublication,
} from "./crawler-impact-store.js";

export function crawlerImpactRoutes(): ConsoleRoute[] {
  const tenantOf = (ctx: HandlerContext) => {
    const tenant = ctx.tenancy?.tenant;
    if (!tenant) throw new Error("Sélectionnez un tenant.");
    return tenant;
  };
  return [
    { path: "/crawler-impact/log-import", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const raw = ctx.body.entries;
      if (!Array.isArray(raw) || !raw.length) throw new Error("Entrées de journal requises : importez au moins une ligne de journal autorisée.");
      if (raw.length > LOG_IMPORT_MAX) throw new Error(`Au plus ${LOG_IMPORT_MAX} lignes de journal par import.`);
      const entries = raw.map((entry) => validateCrawlerLogEntry(entry as Record<string, unknown>));
      const stored = insertLogEntries(tenant.id, entries);
      return { imported: stored.imported, deduplicated: stored.deduplicated, kept: countLogEntries(tenant.id), activity: crawlerActivity(listLogEntries(tenant.id)), note: IMPACT_NOTE };
    } },

    { path: "/crawler-impact/activity", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const activity = crawlerActivity(listLogEntries(tenant.id), {
        bot: str(ctx.body.bot as string) ?? null,
        from: str(ctx.body.from as string) ?? null,
        to: str(ctx.body.to as string) ?? null,
      });
      return { activity, note: IMPACT_NOTE };
    } },

    { path: "/crawler-impact/publication-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const publication = validatePublicationEvent({ id: ctx.body.id, brand: ctx.body.brand, briefId: ctx.body.briefId, targetUrl: ctx.body.targetUrl, publishedAt: ctx.body.publishedAt, note: ctx.body.note });
      if (publication.briefId) {
        const brief = getBrief(tenant.id, publication.briefId);
        if (!brief || brief.status !== "approved") throw new Error(`Brief approuvé requis : ${publication.briefId} n'est pas un brief approuvé — une publication ne se lie qu'à un brief décidé.`);
      }
      upsertPublication(tenant.id, publication);
      return { publication, note: IMPACT_NOTE };
    } },

    { path: "/crawler-impact/publication-list", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      return { publications: listPublications(tenant.id, { brand: str(ctx.body.brand as string) ?? null }), note: IMPACT_NOTE };
    } },

    { path: "/crawler-impact/publication-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de publication requis.");
      return { deleted: deletePublication(tenant.id, id) };
    } },

    { path: "/crawler-impact/timeline", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const publicationId = str(ctx.body.publicationId as string);
      if (!publicationId) throw new Error("Identifiant de publication requis.");
      const publication = getPublication(tenant.id, publicationId);
      if (!publication) throw new Error("Publication introuvable.");
      const datasetId = str(ctx.body.datasetId as string);
      if (!datasetId) throw new Error("id de jeu de données requis.");
      const dataset = getDataset<ImpactDataset>(tenant.id, datasetId);
      if (!dataset) throw new Error("Jeu de données introuvable.");
      const timeline = impactTimeline(dataset, publication, { windowDays: ctx.body.windowDays, engine: ctx.body.engine, mode: ctx.body.mode });
      return { timeline, impactVersion: CRAWLER_IMPACT_VERSION, note: IMPACT_NOTE };
    } },
  ];
}
