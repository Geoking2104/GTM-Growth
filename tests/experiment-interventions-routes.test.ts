import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { closeScenarioStores } from "../src/scenarios/store.js";
import { createPlan } from "../src/scenarios/service.js";
import { experimentsRoutes } from "../src/console/experiments-routes.js";
import { journeyEventsRoutes } from "../src/console/journey-events-routes.js";
import { campaignActionsRoutes } from "../src/console/campaign-actions-routes.js";
import { experimentInterventionsRoutes } from "../src/console/experiment-interventions-routes.js";
import { countExperimentInterventions } from "../src/console/experiment-interventions-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "experiment-interventions-"));
/** Fresh scenarios and ops stores per test: campaign plans live in the
 * planning store, experiments, journey events and interventions in the
 * shared operations sqlite store. */
const useStores = () => {
  const root = dir();
  process.env.SCENARIOS_PATH = path.join(root, "scenarios.sqlite3");
  process.env.OPS_STORE_PATH = path.join(root, "ops");
};
afterEach(() => {
  closeScenarioStores();
  closeOpsStores();
  delete process.env.SCENARIOS_PATH;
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

const routeMap = (routes: ConsoleRoute[]) => routes.reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const draftWith = (nodes: Array<Record<string, unknown>>) => ({ name: "Campagne GEO", objective: "Combler les gaps mesurés", startDate: "2026-12-05", endDate: "2026-12-31", channels: ["seo", "content"], nodes });
const node = (id: string, title: string, owner: string, extra: Record<string, unknown> = {}) => ({ id, type: "action", title, channel: "seo", startDate: "2026-12-05", endDate: "2026-12-10", owner, status: "todo", effortHours: 2, budgetCents: 0, evidenceIds: [], checklist: [], ...extra });

const experimentBody = (extra: Record<string, unknown> = {}) => ({
  id: "exp-1", templateId: "product-page-content", label: "Page produit phare",
  objective: "Augmenter le trafic organique vers la page produit phare.",
  hypothesis: "Une fiche produit enrichie (faq, preuves, comparatif) augmente les visites organiques.",
  intervention: "Réécriture de la fiche produit avec FAQ et preuves, relire et publier.",
  baseline: "2 400 visites organiques/mois sur les 90 derniers jours (GSC, exported).",
  kpi: "Visites organiques hebdomadaires", owner: "marie", budget: 50000, budgetCurrency: "EUR",
  windowStart: "2026-11-01", windowEnd: "2026-12-31", note: "Expérience pilote", ...extra,
});

/** Import the tenant's own observed events through the real G05.01 routes,
 * then approve the experiment through the real G06.01 routes. */
const seedApprovedExperiment = async () => {
  const map = routeMap(experimentsRoutes());
  const events = routeMap(journeyEventsRoutes());
  await map.get("/experiments/draft-save")!.handler(ctx({ body: experimentBody() }));
  await events.get("/journey-events/source-save")!.handler(ctx({ body: { id: "src-web-1", channel: "web", label: "Site web" } }));
  await events.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [
    { id: "evt-1", sourceId: "src-web-1", kind: "landing", contactKey: "contact-1", pageUrl: null, occurredAt: "2026-12-01T00:00:00.000Z", consentRef: "consent-exp-1", dedupKey: "land-1-20261201", detail: "Visite de page produit." },
  ] } }));
  await map.get("/experiments/approve")!.handler(ctx({ body: { id: "exp-1", approvalRationale: "Fenêtre couverte par des événements datés." } }));
};

const interventionBody = (actionId: string, extra: Record<string, unknown> = {}) => ({
  id: "itv-1", experimentId: "exp-1", actionId,
  change: "Réécriture de la fiche produit avec FAQ et preuves, relue par Marie.",
  cohort: "Visiteurs organiques de la page produit phare.",
  reviewedBy: "reviewer-1", ...extra,
});

type Intervention = { id: string; experimentId: string; actionId: string; planId: string | null; version: number; reviewedBy: string; receipt: string | null; receiptDeclaredAt: string | null };
type Summary = { version: number; interventions: number; pairs: number; withReceipt: number };
type ActionState = { id: string; title: string; conflictId: string | null };

describe("experiment intervention routes (G06.02)", () => {
  it("guards the intervention routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap(experimentInterventionsRoutes());
    for (const route of ["/experiment-interventions/save", "/experiment-interventions/delete", "/experiment-interventions/receipt"]) expect(map.get(route)?.adminOnly).toBe(true); // linking, receipts and deletion are administrator-only
    expect(map.get("/experiment-interventions/list")?.adminOnly).toBeFalsy();
    await expect(map.get("/experiment-interventions/list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/experiment-interventions/save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/experiment-interventions/save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/experiment-interventions/save")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never links an intervention
    await expect(map.get("/experiment-interventions/save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'expérience requis/);
    await expect(map.get("/experiment-interventions/save")!.handler(ctx({ body: { experimentId: "exp-9" } }))).rejects.toThrow(/Expérience introuvable/);
    await expect(map.get("/experiment-interventions/delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'intervention requis/);
    await expect(map.get("/experiment-interventions/receipt")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'intervention requis/);
    await expect(map.get("/experiment-interventions/receipt")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Intervention introuvable/);
  });

  it("links an approved experiment to an existing unified action as a new version per save", async () => {
    useStores();
    const plan = createPlan("client-one", "owner-1", draftWith([node("n1", "Publier la page tarifs", "Camille")]));
    const actions = routeMap(campaignActionsRoutes());
    const listed = await actions.get("/campaign-actions/list")!.handler(ctx()) as { actions: ActionState[] };
    const action = listed.actions[0];
    await seedApprovedExperiment();
    const map = routeMap(experimentInterventionsRoutes());
    const saved = await map.get("/experiment-interventions/save")!.handler(ctx({ body: interventionBody(action.id) })) as { intervention: Intervention; note: string };
    expect(saved.intervention).toMatchObject({ id: "itv-1", experimentId: "exp-1", actionId: action.id, planId: plan.id, version: 1, reviewedBy: "reviewer-1", receipt: null });
    expect(saved.note).toContain("experiment-interventions-v1");
    const corrected = await map.get("/experiment-interventions/save")!.handler(ctx({ body: interventionBody(action.id, { change: "Corrigé après relecture : FAQ raccourcie." }) })) as { intervention: Intervention };
    expect(corrected.intervention.version).toBe(2); // a corrected change is a new version of the pair
    expect(countExperimentInterventions("client-one")).toBe(1); // idempotent per id, corrected in place
    const all = await map.get("/experiment-interventions/list")!.handler(ctx()) as { interventions: Intervention[]; summary: Summary; note: string };
    expect(all.interventions).toHaveLength(1);
    expect(all.summary).toEqual({ version: 1, interventions: 1, pairs: 1, withReceipt: 0 });
    expect(all.note).toContain("jamais inventé");
  });

  it("refuses a draft experiment, an unknown or conflicting action, and isolates tenants", async () => {
    useStores();
    const map = routeMap(experimentInterventionsRoutes());
    const experiments = routeMap(experimentsRoutes());
    await experiments.get("/experiments/draft-save")!.handler(ctx({ body: experimentBody() }));
    await expect(map.get("/experiment-interventions/save")!.handler(ctx({ body: interventionBody("act-0123456789abcdef") }))).rejects.toThrow(/Expérience non approuvée/); // a draft never receives an intervention
    await seedApprovedExperiment();
    await expect(map.get("/experiment-interventions/save")!.handler(ctx({ body: interventionBody("act-0123456789abcdef") }))).rejects.toThrow(/Action unifiée introuvable/); // no parallel action state, ever
    createPlan("client-one", "owner-1", draftWith([node("n1", "Publier la page tarifs", "Camille")]));
    createPlan("client-one", "owner-1", draftWith([node("n1", "Publier la page tarifs", "Nour")])); // same work duplicated across plans: conflict
    const actions = routeMap(campaignActionsRoutes());
    const duplicated = (await actions.get("/campaign-actions/list")!.handler(ctx()) as { actions: ActionState[] }).actions;
    expect(duplicated).toHaveLength(2);
    for (const conflict of duplicated) {
      await expect(map.get("/experiment-interventions/save")!.handler(ctx({ body: interventionBody(conflict.id) }))).rejects.toThrow(/Action unifiée conflictuelle/);
    }
    expect(countExperimentInterventions("client-one")).toBe(0);
    expect((await map.get("/experiment-interventions/list")!.handler(otherTenantCtx()) as { interventions: Intervention[] }).interventions).toHaveLength(0); // no cross-tenant leak
    await expect(map.get("/experiment-interventions/save")!.handler({ ...otherTenantCtx(), body: interventionBody("act-0123456789abcdef") })).rejects.toThrow(/Expérience introuvable/);
    expect(countExperimentInterventions("blogilvista")).toBe(0);
  });

  it("declares the execution receipt once and really deletes", async () => {
    useStores();
    createPlan("client-one", "owner-1", draftWith([node("n1", "Publier la page tarifs", "Camille")]));
    const actions = routeMap(campaignActionsRoutes());
    const action = (await actions.get("/campaign-actions/list")!.handler(ctx()) as { actions: ActionState[] }).actions[0];
    await seedApprovedExperiment();
    const map = routeMap(experimentInterventionsRoutes());
    await map.get("/experiment-interventions/save")!.handler(ctx({ body: interventionBody(action.id) }));
    const receipted = await map.get("/experiment-interventions/receipt")!.handler(ctx({ body: { id: "itv-1", receipt: "Exécuté le 14/12, ticket OPS-123." } })) as { intervention: Intervention; note: string };
    expect(receipted.intervention.receipt).toBe("Exécuté le 14/12, ticket OPS-123.");
    expect(receipted.intervention.receiptDeclaredAt).toBeTruthy(); // the receipt is stamped exactly as declared
    await expect(map.get("/experiment-interventions/receipt")!.handler(ctx({ body: { id: "itv-1", receipt: "Autre reçu." } }))).rejects.toThrow(/déjà déclaré/); // durable, never replaced
    const listed = await map.get("/experiment-interventions/list")!.handler(ctx()) as { summary: Summary };
    expect(listed.summary).toMatchObject({ interventions: 1, pairs: 1, withReceipt: 1 });
    const deleted = await map.get("/experiment-interventions/delete")!.handler(ctx({ body: { id: "itv-1" } })) as { deleted: string };
    expect(deleted.deleted).toBe("itv-1");
    expect(countExperimentInterventions("client-one")).toBe(0); // deletion is real
    await expect(map.get("/experiment-interventions/delete")!.handler(ctx({ body: { id: "itv-1" } }))).rejects.toThrow(/Intervention introuvable/);
  });
});
