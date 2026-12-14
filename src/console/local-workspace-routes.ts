/** Local multi-location workspace console routes (G04.04): GBP profiles,
 * dated performance imports, explicit listing health and supervised updates.
 * Every location profile is verified against a website the tenant actually
 * owns (live, fail-closed), every performance record is a dated authorized
 * import, health is computed from declared data only, and an update becomes
 * durable only through an explicit approval — nothing is published from
 * here, and no local rank grid is fabricated. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import { tenantOwnsUrl } from "../tenants/store.js";
import {
  LOCAL_WORKSPACE_NOTE,
  approveUpdate,
  latestPerformance,
  listingHealth,
  validateLocationProfile,
  validatePerformanceImport,
  validateUpdateProposal,
  withdrawUpdate,
  workspaceSummary,
  type LocationProfile,
} from "./local-workspace.js";
import { getLocation, listLocations, listPerformance, listUpdates, getUpdate, upsertLocation, upsertPerformance, upsertUpdate } from "./local-workspace-store.js";

export function localWorkspaceRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  /** The workspace state of one tenant: locations with their per-location
   * performance, health and updates — never pooled across locations. */
  const workspaceOf = (tenantId: string) => {
    const locations = listLocations(tenantId);
    const performance = listPerformance(tenantId);
    const updates = listUpdates(tenantId);
    return { locations, performance, updates };
  };
  const requireLocation = (tenantId: string, locationId: string): LocationProfile => {
    const location = getLocation(tenantId, locationId);
    if (!location) throw new Error("Établissement introuvable pour ce tenant.");
    return location;
  };
  return [
    { path: "/local-workspace/location-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const profile = validateLocationProfile(ctx.body, actor, at());
      if (!tenantOwnsUrl(tenant, profile.website)) throw new Error(`Site non détenu : ${profile.website} n'appartient pas aux domaines vérifiés du tenant — un profil d'établissement doit être vérifié avant d'être enregistré.`);
      upsertLocation(tenant.id, profile);
      return { location: profile, note: LOCAL_WORKSPACE_NOTE };
    } },

    { path: "/local-workspace/location-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const now = at();
      const { locations, performance, updates } = workspaceOf(tenant.id);
      return {
        locations: locations.map((location) => {
          const own = performance.filter((item) => item.locationId === location.id);
          return { ...location, latestPerformance: latestPerformance(own), health: listingHealth(location, own, now), updates: updates.filter((update) => update.locationId === location.id) };
        }),
        note: LOCAL_WORKSPACE_NOTE,
      };
    } },

    { path: "/local-workspace/performance-import", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const performance = validatePerformanceImport(ctx.body, actor, at());
      requireLocation(tenant.id, performance.locationId);
      upsertPerformance(tenant.id, performance);
      return { performance, note: LOCAL_WORKSPACE_NOTE };
    } },

    { path: "/local-workspace/health", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const now = at();
      const { locations, performance } = workspaceOf(tenant.id);
      return { health: locations.map((location) => listingHealth(location, performance.filter((item) => item.locationId === location.id), now)), note: LOCAL_WORKSPACE_NOTE };
    } },

    { path: "/local-workspace/update-propose", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const proposal = validateUpdateProposal(ctx.body, actor, at());
      requireLocation(tenant.id, proposal.locationId);
      const existing = getUpdate(tenant.id, proposal.id);
      if (existing && existing.status !== "proposed") throw new Error("Une mise à jour décidée (approuvée ou retirée) ne se réécrit pas : proposez-en une nouvelle.");
      upsertUpdate(tenant.id, proposal);
      return { update: proposal, note: LOCAL_WORKSPACE_NOTE };
    } },

    { path: "/local-workspace/update-approve", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de mise à jour requis.");
      const existing = getUpdate(tenant.id, id);
      if (!existing) throw new Error("Mise à jour introuvable pour ce tenant.");
      const approved = approveUpdate(existing, actor, at());
      upsertUpdate(tenant.id, approved);
      return { update: approved, note: LOCAL_WORKSPACE_NOTE };
    } },

    { path: "/local-workspace/update-withdraw", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de mise à jour requis.");
      const existing = getUpdate(tenant.id, id);
      if (!existing) throw new Error("Mise à jour introuvable pour ce tenant.");
      const withdrawn = withdrawUpdate(existing, at());
      upsertUpdate(tenant.id, withdrawn);
      return { update: withdrawn, note: LOCAL_WORKSPACE_NOTE };
    } },

    { path: "/local-workspace/summary", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const { locations, performance, updates } = workspaceOf(tenant.id);
      return { summary: workspaceSummary(locations, performance, updates), note: LOCAL_WORKSPACE_NOTE };
    } },
  ];
}
