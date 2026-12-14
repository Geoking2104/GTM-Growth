import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { journeyEventsRoutes } from "../src/console/journey-events-routes.js";
import { journeyAdaptersRoutes } from "../src/console/journey-adapters-routes.js";
import { journeySegmentsRoutes } from "../src/console/journey-segments-routes.js";
import { journeyCampaignsRoutes } from "../src/console/journey-campaigns-routes.js";
import { countCampaigns, countControls, countExecutions } from "../src/console/journey-campaigns-store.js";
import { countEvents, countSources } from "../src/console/journey-events-store.js";
import { countConnections, countQualifications } from "../src/console/journey-adapters-store.js";
import { countRules } from "../src/console/journey-segments-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "journey-campaigns-"));
/** Fresh ops store per test: campaigns, controls and executions live in the
 * shared operations sqlite store, next to the journey events, adapters
 * and segment rules they read. */
const useStores = () => {
  process.env.OPS_STORE_PATH = dir();
};
afterEach(() => {
  closeOpsStores();
  delete process.env.OPS_STORE_PATH;
  vi.unstubAllEnvs();
});

const tenant = (id = "client-one"): Tenant => ({ id, name: id, mode: "organization", issuer: "https://auth.example/realms/workspace", domains: ["example.com"], emailDomains: ["example.com"], gscProperties: ["sc-domain:example.com"], ga4Properties: ["123"], bingSites: ["https://example.com/"], gtmContainers: ["accounts/1/containers/2"], branding: {}, identityProviders: [], status: "active", createdAt: "2026-01-01T00:00:00Z" });
const ctx = (extra: Record<string, unknown> = {}) => ({
  url: "",
  body: {},
  user: { sub: "owner-1", preferred_username: "owner-1" },
  tenancy: { tenant: tenant(), role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] },
  ...extra,
}) as unknown as HandlerContext;
const otherTenantCtx = () => ctx({ tenancy: { tenant: tenant("blogilvista"), role: "tenant-admin", platformAdmin: false, memberships: [{ id: "blogilvista", role: "tenant-admin" }] } });

const routeMap = () => journeyCampaignsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const eventRouteMap = () => journeyEventsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const adapterRouteMap = () => journeyAdaptersRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const segmentRouteMap = () => journeySegmentsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const eventBody = (extra: Record<string, unknown> = {}) => ({
  id: "evt-1", sourceId: "src-crm-1", kind: "acquisition", contactKey: "contact-1", pageUrl: null,
  occurredAt: "2026-12-01T00:00:00.000Z", consentRef: "consent-campaign-1", dedupKey: "acq-1-20261201",
  detail: "Premier contact observé.", ...extra,
});
const campaignBody = (extra: Record<string, unknown> = {}) => ({
  id: "camp-1", label: "Réactivation décembre", connectionId: "conn-1", segmentRuleId: "rule-lifecycle-1",
  subject: "On a pensé à vous", body: "Un message supervisé, jamais envoyé d'ici.",
  consentRef: "consent-campaign-1", maxRecipients: 100, ...extra,
});
const controlBody = (extra: Record<string, unknown> = {}) => ({
  id: "ctrl-1", type: "unsubscribe", contactKey: "contact-5", reason: "Demande explicite du contact.", ...extra,
});

/** Import the tenant's own observed events through the real G05.01 routes. */
const importJourney = async () => {
  const events = eventRouteMap();
  await events.get("/journey-events/source-save")!.handler(ctx({ body: { id: "src-crm-1", channel: "crm", label: "CRM importé" } }));
  await events.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-crm-1", events: [
    eventBody(),
    eventBody({ id: "evt-2", contactKey: "contact-2", consentRef: "consent-other", dedupKey: "acq-2-20261201" }),
    eventBody({ id: "evt-3", contactKey: "contact-3", dedupKey: "acq-3-20261201" }),
    eventBody({ id: "evt-4", contactKey: "contact-4", dedupKey: "acq-4-20261201" }),
    eventBody({ id: "evt-5", contactKey: "contact-5", dedupKey: "acq-5-20261201" }),
  ] } }));
};
/** Declare the authorized adapter, the lifecycle segment rule and the
 * campaign controls through the real G05.03 and G05.04 routes. */
const importSetup = async () => {
  const adapters = adapterRouteMap();
  const segments = segmentRouteMap();
  await importJourney();
  await adapters.get("/journey-adapters/qualification-save")!.handler(ctx({ body: { id: "qual-1", adapterId: "hubspot", status: "qualified", evidence: "Bac à sable autorisé réel." } }));
  await adapters.get("/journey-adapters/connection-save")!.handler(ctx({ body: { id: "conn-1", adapterId: "hubspot", sourceId: "src-crm-1" } }));
  await segments.get("/journey-segments/rule-save")!.handler(ctx({ body: { id: "rule-lifecycle-1", kind: "lifecycle", label: "Contacts actifs", basis: "Au moins un événement d'acquisition observé.", conditions: [{ type: "kindCount", kind: "acquisition", min: 1 }] } }));
};

type Campaign = { id: string; label: string; status: string; connectionId: string; segmentRuleId: string; consentRef: string; maxRecipients: number };
type Control = { id: string; type: string; contactKey: string; reason: string };
type Audience = { segmentContacts: string[]; withConsent: string[]; withoutConsent: string[]; unsubscribed: string[]; suppressed: string[]; eligible: string[]; recipients: string[]; truncated: boolean };
type Preview = { version: number; campaignId: string; connectionId: string; adapterId: string; segmentRuleId: string; consentRef: string; at: string; audience: Audience };
type Execution = { version: number; campaignId: string; connectionId: string; adapterId: string; segmentRuleId: string; consentRef: string; executedBy: string; executedAt: string; audience: Audience };

describe("journey campaigns routes (G05.07)", () => {
  it("guards the campaign routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/journey-campaigns/draft-save", "/journey-campaigns/draft-delete", "/journey-campaigns/control-save", "/journey-campaigns/control-delete", "/journey-campaigns/test", "/journey-campaigns/execute"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/journey-campaigns/draft-list", "/journey-campaigns/control-list", "/journey-campaigns/execution-list"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/journey-campaigns/execution-list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-campaigns/draft-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-campaigns/test")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // supervised execution is administrator-only
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/journey-campaigns/execute")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never executes a campaign
    await expect(map.get("/journey-campaigns/draft-save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Connexion autorisée requise/);
    await expect(map.get("/journey-campaigns/draft-save")!.handler(ctx({ body: { connectionId: "missing" } }))).rejects.toThrow(/Connexion autorisée introuvable/);
    await expect(map.get("/journey-campaigns/draft-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de campagne requis/);
    await expect(map.get("/journey-campaigns/draft-delete")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Campagne introuvable/);
    await expect(map.get("/journey-campaigns/control-save")!.handler(ctx({ body: { type: "blacklist" } }))).rejects.toThrow(/Type de contrôle requis/);
    await expect(map.get("/journey-campaigns/control-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de contrôle requis/);
    await expect(map.get("/journey-campaigns/control-delete")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Contrôle introuvable/);
    await expect(map.get("/journey-campaigns/test")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de campagne requis/);
    await expect(map.get("/journey-campaigns/test")!.handler(ctx({ body: { campaignId: "missing" } }))).rejects.toThrow(/Campagne introuvable/);
    await expect(map.get("/journey-campaigns/execute")!.handler(ctx({ body: { campaignId: "missing" } }))).rejects.toThrow(/Campagne introuvable/);
  });

  it("saves drafts and controls idempotently, lists and really deletes", async () => {
    useStores();
    const map = routeMap();
    await importSetup();
    const saved = await map.get("/journey-campaigns/draft-save")!.handler(ctx({ body: campaignBody() })) as { campaign: Campaign; note: string };
    expect(saved.campaign).toMatchObject({ id: "camp-1", label: "Réactivation décembre", status: "draft", connectionId: "conn-1", segmentRuleId: "rule-lifecycle-1", consentRef: "consent-campaign-1", maxRecipients: 100 });
    expect(saved.note).toContain("journey-campaigns-v1");
    await map.get("/journey-campaigns/draft-save")!.handler(ctx({ body: campaignBody({ label: "Corrigée en place." }) }));
    expect(countCampaigns("client-one")).toBe(1); // idempotent per id, corrected in place
    const listed = await map.get("/journey-campaigns/draft-list")!.handler(ctx()) as { campaigns: Campaign[]; note: string };
    expect(listed.campaigns).toHaveLength(1);
    expect(listed.campaigns[0].label).toBe("Corrigée en place.");
    expect(listed.note).toContain("aucun envoi autonome de masse");
    const control = await map.get("/journey-campaigns/control-save")!.handler(ctx({ body: controlBody() })) as { control: Control; note: string };
    expect(control.control).toMatchObject({ id: "ctrl-1", type: "unsubscribe", contactKey: "contact-5", reason: "Demande explicite du contact." });
    await map.get("/journey-campaigns/control-save")!.handler(ctx({ body: controlBody({ reason: "Demande confirmée." }) }));
    expect(countControls("client-one")).toBe(1); // re-declaring the same id corrects in place
    const controls = await map.get("/journey-campaigns/control-list")!.handler(ctx()) as { controls: Control[] };
    expect(controls.controls).toHaveLength(1);
    expect(controls.controls[0].reason).toBe("Demande confirmée.");
    const deletedControl = await map.get("/journey-campaigns/control-delete")!.handler(ctx({ body: { id: "ctrl-1" } })) as { deleted: string };
    expect(deletedControl.deleted).toBe("ctrl-1");
    expect(countControls("client-one")).toBe(0); // deletion is real
    const deletedCampaign = await map.get("/journey-campaigns/draft-delete")!.handler(ctx({ body: { id: "camp-1" } })) as { deleted: string };
    expect(deletedCampaign.deleted).toBe("camp-1");
    expect(countCampaigns("client-one")).toBe(0); // deletion is real
    await expect(map.get("/journey-campaigns/draft-delete")!.handler(ctx({ body: { id: "camp-1" } }))).rejects.toThrow(/Campagne introuvable/);
  });

  it("previews in test mode, then executes supervised with consent and controls respected", async () => {
    useStores();
    const map = routeMap();
    await importSetup();
    await map.get("/journey-campaigns/control-save")!.handler(ctx({ body: { id: "ctrl-unsub", type: "unsubscribe", contactKey: "contact-5", reason: "Demande explicite du contact." } }));
    await map.get("/journey-campaigns/control-save")!.handler(ctx({ body: { id: "ctrl-suppr", type: "suppression", contactKey: "contact-3", reason: "Demande du client." } }));
    await map.get("/journey-campaigns/draft-save")!.handler(ctx({ body: campaignBody() }));
    expect(countSources("client-one")).toBe(1);
    expect(countEvents("client-one")).toBe(5);
    expect(countQualifications("client-one")).toBe(1);
    expect(countConnections("client-one")).toBe(1);
    expect(countRules("client-one")).toBe(1);
    const tested = await map.get("/journey-campaigns/test")!.handler(ctx({ body: { campaignId: "camp-1" } })) as { preview: Preview; campaign: Campaign; note: string };
    expect(tested.note).toContain("mode test");
    expect(tested.campaign.status).toBe("tested");
    expect(tested.preview).toMatchObject({ version: 1, campaignId: "camp-1", connectionId: "conn-1", adapterId: "hubspot", segmentRuleId: "rule-lifecycle-1", consentRef: "consent-campaign-1" });
    expect(tested.preview.audience).toEqual({
      segmentContacts: ["contact-1", "contact-2", "contact-3", "contact-4", "contact-5"],
      withConsent: ["contact-1", "contact-3", "contact-4", "contact-5"],
      withoutConsent: ["contact-2"],
      unsubscribed: ["contact-5"],
      suppressed: ["contact-3"],
      eligible: ["contact-1", "contact-4"],
      recipients: ["contact-1", "contact-4"],
      truncated: false,
    });
    const executed = await map.get("/journey-campaigns/execute")!.handler(ctx({ body: { campaignId: "camp-1" } })) as { execution: Execution; campaign: Campaign; note: string };
    expect(executed.note).toContain("jamais envoyé");
    expect(executed.campaign.status).toBe("executed");
    expect(executed.execution).toMatchObject({ version: 1, campaignId: "camp-1", executedBy: "owner-1" });
    expect(executed.execution.audience.recipients).toEqual(["contact-1", "contact-4"]); // consent, unsubscribe and suppression are respected
    expect(countExecutions("client-one")).toBe(1);
    const executions = await map.get("/journey-campaigns/execution-list")!.handler(ctx()) as { executions: Execution[] };
    expect(executions.executions).toHaveLength(1);
    await expect(map.get("/journey-campaigns/execute")!.handler(ctx({ body: { campaignId: "camp-1" } }))).rejects.toThrow(/Campagne déjà exécutée/); // one supervised execution per draft
    // Correcting the draft resets it to draft and removes the previous execution.
    await map.get("/journey-campaigns/draft-save")!.handler(ctx({ body: campaignBody({ label: "Corrigée après exécution." }) }));
    expect(countExecutions("client-one")).toBe(0);
    const reset = await map.get("/journey-campaigns/draft-list")!.handler(ctx()) as { campaigns: Campaign[] };
    expect(reset.campaigns[0]).toMatchObject({ id: "camp-1", label: "Corrigée après exécution.", status: "draft" });
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await importSetup();
    await map.get("/journey-campaigns/draft-save")!.handler(ctx({ body: campaignBody() }));
    const other = otherTenantCtx();
    expect((await map.get("/journey-campaigns/draft-list")!.handler(other) as { campaigns: Campaign[] }).campaigns).toHaveLength(0);
    await expect(map.get("/journey-campaigns/test")!.handler({ ...other, body: { campaignId: "camp-1" } })).rejects.toThrow(/Campagne introuvable/); // no cross-tenant campaign leak
    await expect(map.get("/journey-campaigns/execute")!.handler({ ...other, body: { campaignId: "camp-1" } })).rejects.toThrow(/Campagne introuvable/);
    await expect(map.get("/journey-campaigns/draft-delete")!.handler({ ...other, body: { id: "camp-1" } })).rejects.toThrow(/Campagne introuvable/);
    expect(countCampaigns("blogilvista")).toBe(0);
    expect(countControls("blogilvista")).toBe(0);
    expect(countExecutions("blogilvista")).toBe(0);
    expect(countCampaigns("client-one")).toBe(1);
  });
});
