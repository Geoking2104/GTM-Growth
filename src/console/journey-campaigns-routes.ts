/** Journey campaign console routes (G05.07): lifecycle campaign drafts and
 * supervised execution through authorized adapters. A draft targets a
 * declared lifecycle segment rule, an authorized adapter connection and an
 * explicit consent reference; unsubscribe and suppression controls are
 * respected before any recipient is selected, test mode always comes
 * first, execution is supervised by an administrator, and nothing is ever
 * sent from these routes — no autonomous bulk outreach exists here. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import {
  JOURNEY_CAMPAIGNS_NOTE,
  buildJourneyCampaignExecution,
  buildJourneyCampaignPreview,
  journeyCampaignAdapterOf,
  validateJourneyCampaign,
  validateJourneyCampaignControl,
} from "./journey-campaigns.js";
import {
  deleteCampaign,
  deleteControl,
  deleteExecution,
  getCampaign,
  getControl,
  listCampaigns,
  listControls,
  listExecutions,
  upsertCampaign,
  upsertControl,
  upsertExecution,
} from "./journey-campaigns-store.js";
import { getConnection, listQualifications } from "./journey-adapters-store.js";
import { getRule } from "./journey-segments-store.js";
import { listEvents, listSources } from "./journey-events-store.js";
import { listLinks } from "./journey-identity-store.js";

export function journeyCampaignsRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  /** The authorized adapter and the declared lifecycle rule of one
   * campaign, resolved fail-closed from the tenant's own stores. */
  const contextOf = (tenantId: string, campaignId: string) => {
    const campaign = getCampaign(tenantId, campaignId);
    if (!campaign) throw new Error("Campagne introuvable pour ce tenant.");
    const connection = getConnection(tenantId, campaign.connectionId);
    if (!connection) throw new Error("Connexion autorisée introuvable pour ce tenant.");
    const adapter = journeyCampaignAdapterOf(connection, listQualifications(tenantId));
    const rule = getRule(tenantId, campaign.segmentRuleId);
    if (!rule) throw new Error("Règle de segment introuvable pour ce tenant.");
    return { campaign, connection, adapter, rule };
  };
  return [
    { path: "/journey-campaigns/draft-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const connectionId = str(ctx.body.connectionId as string);
      if (!connectionId) throw new Error("Connexion autorisée requise.");
      const connection = getConnection(tenant.id, connectionId);
      if (!connection) throw new Error("Connexion autorisée introuvable pour ce tenant.");
      const adapter = journeyCampaignAdapterOf(connection, listQualifications(tenant.id));
      const segmentRuleId = str(ctx.body.segmentRuleId as string);
      if (!segmentRuleId) throw new Error("Règle de segment requise.");
      const rule = getRule(tenant.id, segmentRuleId);
      if (!rule) throw new Error("Règle de segment introuvable pour ce tenant.");
      const campaign = validateJourneyCampaign(ctx.body, adapter, rule, actor, at());
      /** A corrected draft goes back to draft: it must be tested again
       * before any supervised execution, and the previous execution of
       * this id is removed — a corrected campaign is never silently
       * considered already executed. */
      deleteExecution(tenant.id, campaign.id);
      upsertCampaign(tenant.id, campaign);
      return { campaign, note: JOURNEY_CAMPAIGNS_NOTE };
    } },

    { path: "/journey-campaigns/draft-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { campaigns: listCampaigns(tenant.id), note: JOURNEY_CAMPAIGNS_NOTE };
    } },

    { path: "/journey-campaigns/draft-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de campagne requis.");
      if (!getCampaign(tenant.id, id)) throw new Error("Campagne introuvable pour ce tenant.");
      deleteCampaign(tenant.id, id);
      return { deleted: id, note: JOURNEY_CAMPAIGNS_NOTE };
    } },

    { path: "/journey-campaigns/control-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const control = validateJourneyCampaignControl(ctx.body, actor, at());
      upsertControl(tenant.id, control);
      return { control, note: JOURNEY_CAMPAIGNS_NOTE };
    } },

    { path: "/journey-campaigns/control-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { controls: listControls(tenant.id), note: JOURNEY_CAMPAIGNS_NOTE };
    } },

    { path: "/journey-campaigns/control-delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("Identifiant de contrôle requis.");
      if (!getControl(tenant.id, id)) throw new Error("Contrôle introuvable pour ce tenant.");
      deleteControl(tenant.id, id);
      return { deleted: id, note: JOURNEY_CAMPAIGNS_NOTE };
    } },

    { path: "/journey-campaigns/test", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const campaignId = str(ctx.body.campaignId as string);
      if (!campaignId) throw new Error("Identifiant de campagne requis.");
      const { campaign, adapter, rule } = contextOf(tenant.id, campaignId);
      if (campaign.status === 'executed') throw new Error("Campagne déjà exécutée : corrigez le brouillon pour la tester à nouveau.");
      const preview = buildJourneyCampaignPreview(campaign, rule, listSources(tenant.id), listEvents(tenant.id), listLinks(tenant.id), listControls(tenant.id), at());
      const tested: typeof campaign = { ...campaign, status: 'tested' };
      upsertCampaign(tenant.id, tested);
      return { preview, campaign: tested, note: JOURNEY_CAMPAIGNS_NOTE };
    } },

    { path: "/journey-campaigns/execute", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const campaignId = str(ctx.body.campaignId as string);
      if (!campaignId) throw new Error("Identifiant de campagne requis.");
      const { campaign, rule } = contextOf(tenant.id, campaignId);
      if (campaign.status === 'executed') throw new Error("Campagne déjà exécutée : corrigez le brouillon pour la tester à nouveau.");
      if (campaign.status !== 'tested') throw new Error("Mode test requis avant l'exécution supervisée.");
      const execution = buildJourneyCampaignExecution(campaign, rule, listSources(tenant.id), listEvents(tenant.id), listLinks(tenant.id), listControls(tenant.id), actor, at());
      upsertExecution(tenant.id, execution);
      const executed: typeof campaign = { ...campaign, status: 'executed' };
      upsertCampaign(tenant.id, executed);
      return { execution, campaign: executed, note: JOURNEY_CAMPAIGNS_NOTE };
    } },

    { path: "/journey-campaigns/execution-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      return { executions: listExecutions(tenant.id), note: JOURNEY_CAMPAIGNS_NOTE };
    } },
  ];
}
