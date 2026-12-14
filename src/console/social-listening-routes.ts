/** Social listening console routes (G04.05): authorized listening sources,
 * dated mention imports and explicit performance analysis. A source is a
 * declared account with the platform terms explicitly accepted; mentions are
 * dated observations imported from that source only (a future observation
 * is a refusal), freshness stays explicit and performance aggregates only
 * what was observed within an explicit window. No autonomous unsolicited
 * contact exists here, and nothing is ever published from these routes. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import {
  SOCIAL_LISTENING_NOTE,
  listeningFreshness,
  listeningPerformance,
  listeningSummary,
  validateListeningSource,
  validateMentionBatch,
} from "./social-listening.js";
import { getSource, listMentions, listSources, upsertMention, upsertSource } from "./social-listening-store.js";

export function socialListeningRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/social-listening/source-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const source = validateListeningSource(ctx.body, actor, at());
      upsertSource(tenant.id, source);
      return { source, note: SOCIAL_LISTENING_NOTE };
    } },

    { path: "/social-listening/source-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const now = at();
      const mentions = listMentions(tenant.id);
      return {
        sources: listSources(tenant.id).map((source) => {
          const own = mentions.filter((mention) => mention.sourceId === source.id);
          return { ...source, mentionCount: own.length, freshness: listeningFreshness(own, now) };
        }),
        note: SOCIAL_LISTENING_NOTE,
      };
    } },

    { path: "/social-listening/mention-import", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const sourceId = str(ctx.body.sourceId as string);
      if (!sourceId) throw new Error("Source d'écoute requise.");
      const source = getSource(tenant.id, sourceId);
      if (!source) throw new Error("Source d'écoute introuvable pour ce tenant.");
      const mentions = validateMentionBatch(ctx.body.mentions, source, actor, at());
      for (const mention of mentions) upsertMention(tenant.id, mention);
      return { imported: mentions.length, note: SOCIAL_LISTENING_NOTE };
    } },

    { path: "/social-listening/performance", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      /** The window is validated fail-closed even for an empty workspace. */
      const window = listeningPerformance([], ctx.body.from, ctx.body.to).window;
      const mentions = listMentions(tenant.id);
      const now = at();
      return {
        platforms: listSources(tenant.id).map((source) => {
          const own = mentions.filter((mention) => mention.sourceId === source.id);
          return { sourceId: source.id, platform: source.platform, account: source.account, freshness: listeningFreshness(own, now), performance: listeningPerformance(own, window.from, window.to) };
        }),
        note: SOCIAL_LISTENING_NOTE,
      };
    } },

    { path: "/social-listening/summary", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { summary: listeningSummary(listSources(tenant.id), listMentions(tenant.id)), note: SOCIAL_LISTENING_NOTE };
    } },
  ];
}
