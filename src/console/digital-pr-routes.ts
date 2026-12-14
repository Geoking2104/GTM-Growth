/** Digital PR console routes (G04.06): evidence-backed citation/PR
 * prospects linked to CRM, explicitly confirmed pitch drafts, durable
 * revocation and an anti-spam cadence. A prospect is a public proof with
 * a declared CRM contact; a pitch exists only after explicit
 * confirmation, at most one per prospect; a revoked prospect never
 * receives a pitch again. No autonomous unsolicited outreach exists
 * here, and nothing is ever sent or published from these routes. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import {
  PR_NOTE,
  prSummary,
  revokePrProspect,
  validatePrPitch,
  validatePrProspect,
  withdrawPrPitch,
} from "./digital-pr.js";
import { getPitch, getProspect, listPitches, listProspects, upsertPitch, upsertProspect } from "./digital-pr-store.js";

export function digitalPrRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/digital-pr/prospect-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const existing = getProspect(tenant.id, str(ctx.body.id as string) ?? "");
      if (existing?.status === "revoked") throw new Error("Un prospect révoqué ne peut pas être réenregistré : la révocation est durable.");
      const prospect = validatePrProspect(ctx.body, actor, at());
      upsertProspect(tenant.id, prospect);
      return { prospect, note: PR_NOTE };
    } },

    { path: "/digital-pr/prospect-revoke", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const prospect = getProspect(tenant.id, str(ctx.body.id as string) ?? "");
      if (!prospect) throw new Error("Prospect introuvable pour ce tenant.");
      const revoked = revokePrProspect(prospect, actor, at(), ctx.body.reason);
      upsertProspect(tenant.id, revoked);
      return { prospect: revoked, note: PR_NOTE };
    } },

    { path: "/digital-pr/prospect-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const pitches = listPitches(tenant.id);
      return {
        prospects: listProspects(tenant.id).map((prospect) => ({
          ...prospect,
          pitchCount: pitches.filter((pitch) => pitch.prospectId === prospect.id).length,
        })),
        note: PR_NOTE,
      };
    } },

    { path: "/digital-pr/pitch-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const prospectId = str(ctx.body.prospectId as string);
      if (!prospectId) throw new Error("Prospect lié requis.");
      const prospect = getProspect(tenant.id, prospectId);
      if (!prospect) throw new Error("Prospect introuvable pour ce tenant.");
      const pitch = validatePrPitch(ctx.body, prospect, listPitches(tenant.id), actor, at());
      upsertPitch(tenant.id, pitch);
      return { pitch, note: PR_NOTE };
    } },

    { path: "/digital-pr/pitch-withdraw", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const pitch = getPitch(tenant.id, str(ctx.body.id as string) ?? "");
      if (!pitch) throw new Error("Pitch introuvable pour ce tenant.");
      const withdrawn = withdrawPrPitch(pitch, actor, at());
      upsertPitch(tenant.id, withdrawn);
      return { pitch: withdrawn, note: PR_NOTE };
    } },

    { path: "/digital-pr/summary", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { summary: prSummary(listProspects(tenant.id), listPitches(tenant.id)), note: PR_NOTE };
    } },
  ];
}
