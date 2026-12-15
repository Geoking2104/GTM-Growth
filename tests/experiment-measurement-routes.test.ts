import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { experimentsRoutes } from "../src/console/experiments-routes.js";
import { journeyEventsRoutes } from "../src/console/journey-events-routes.js";
import { experimentMeasurementRoutes } from "../src/console/experiment-measurement-routes.js";
import { countMeasurementPlans, countMeasurementResults } from "../src/console/experiment-measurement-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "experiment-measurements-"));
/** Fresh ops store per test: experiments, journey events and measurement
 * plans and results all live in the shared operations sqlite store. */
const useStores = () => {
  process.env.OPS_STORE_PATH = path.join(dir(), "ops");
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

const routeMap = (routes: ConsoleRoute[]) => routes.reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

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

const planInput = (extra: Record<string, unknown> = {}) => ({
  id: "plan-001", experimentId: "exp-1", design: "ab", exposureSplit: 20,
  baselineRate: 0.1, mdeRate: 0.02, sampleSize: 8000,
  confounders: ["Saisonnalité des recherches", "Campagnes simultanées"],
  note: "Plan déclaré avant activation.", ...extra,
});

const resultInput = (extra: Record<string, unknown> = {}) => ({
  id: "res-001", planId: "plan-001", observed: 0.115, ciLower: 0.105, ciUpper: 0.125,
  windowStart: "2026-11-02", windowEnd: "2026-12-30",
  note: "Observation rapportée avec ses bornes.", ...extra,
});

type Plan = { id: string; experimentId: string; design: string; kpi: string; exposureSplit: number | null; requiredPerGroup: number; requiredTotal: number; sampleSizeAdequate: boolean };
type Summary = { version: number; plans: number; byDesign: Record<string, number>; adequatePlans: number; results: number };
type Result = { id: string; planId: string; experimentId: string; design: string; observed: number; ciLower: number; ciUpper: number };

describe("experiment measurement routes (G06.03)", () => {
  it("guards the measurement routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap(experimentMeasurementRoutes());
    for (const route of ["/experiment-measurements/plan-save", "/experiment-measurements/plan-delete", "/experiment-measurements/result-save"]) expect(map.get(route)?.adminOnly).toBe(true); // plans, results and deletion are administrator-only
    expect(map.get("/experiment-measurements/plan-list")?.adminOnly).toBeFalsy();
    expect(map.get("/experiment-measurements/result-list")?.adminOnly).toBeFalsy();
    await expect(map.get("/experiment-measurements/plan-list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/experiment-measurements/plan-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/experiment-measurements/plan-save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/experiment-measurements/plan-save")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never declares a measurement
    await expect(map.get("/experiment-measurements/plan-save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'expérience requis/);
    await expect(map.get("/experiment-measurements/plan-save")!.handler(ctx({ body: { experimentId: "exp-9" } }))).rejects.toThrow(/Expérience introuvable/);
    await expect(map.get("/experiment-measurements/plan-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de plan de mesure requis/);
    await expect(map.get("/experiment-measurements/result-save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de plan requis/);
    await expect(map.get("/experiment-measurements/result-save")!.handler(ctx({ body: { planId: "missing" } }))).rejects.toThrow(/Plan de mesure introuvable/);
    await expect(map.get("/experiment-measurements/result-list")!.handler(ctx({ body: { planId: "missing" } }))).rejects.toThrow(/Plan de mesure introuvable/);
  });

  it("saves a measurement plan against an approved experiment, idempotent per id", async () => {
    useStores();
    await seedApprovedExperiment();
    const map = routeMap(experimentMeasurementRoutes());
    const saved = await map.get("/experiment-measurements/plan-save")!.handler(ctx({ body: planInput() })) as { plan: Plan; note: string };
    expect(saved.plan).toMatchObject({
      id: "plan-001", experimentId: "exp-1", design: "ab",
      kpi: "Visites organiques hebdomadaires", // the KPI comes from the experiment, never the client
      exposureSplit: 20, requiredPerGroup: 3841, requiredTotal: 7682, sampleSizeAdequate: true,
    });
    expect(saved.note).toContain("experiment-measurement-v1");
    await map.get("/experiment-measurements/plan-save")!.handler(ctx({ body: planInput() }));
    expect(countMeasurementPlans("client-one")).toBe(1); // idempotent per id
    const all = await map.get("/experiment-measurements/plan-list")!.handler(ctx()) as { plans: Plan[]; summary: Summary; note: string };
    expect(all.plans).toHaveLength(1);
    expect(all.summary).toEqual({ version: 1, plans: 1, byDesign: { "before-after": 0, holdout: 0, ab: 1 }, adequatePlans: 1, results: 0 });
    expect(all.note).toContain("jamais devinée"); // the required size is computed and reported, never guessed
  });

  it("refuses a draft experiment and an incoherent exposure split, and isolates tenants", async () => {
    useStores();
    const map = routeMap(experimentMeasurementRoutes());
    const experiments = routeMap(experimentsRoutes());
    await experiments.get("/experiments/draft-save")!.handler(ctx({ body: experimentBody() }));
    await expect(map.get("/experiment-measurements/plan-save")!.handler(ctx({ body: planInput() }))).rejects.toThrow(/Expérience non approuvée/); // a draft is never measured
    await seedApprovedExperiment();
    await expect(map.get("/experiment-measurements/plan-save")!.handler(ctx({ body: planInput({ design: "holdout", exposureSplit: undefined }) }))).rejects.toThrow(/Répartition d.exposition requise/); // a holdout declares how much is exposed
    await expect(map.get("/experiment-measurements/plan-save")!.handler(ctx({ body: planInput({ design: "before-after" }) }))).rejects.toThrow(/ne déclare pas de répartition/); // before/after declares no split
    expect(countMeasurementPlans("client-one")).toBe(0);
    expect((await map.get("/experiment-measurements/plan-list")!.handler(otherTenantCtx()) as { plans: Plan[] }).plans).toHaveLength(0); // no cross-tenant leak
    await expect(map.get("/experiment-measurements/plan-save")!.handler({ ...otherTenantCtx(), body: planInput() })).rejects.toThrow(/Expérience introuvable/);
    expect(countMeasurementPlans("blogilvista")).toBe(0);
  });

  it("saves an observed result with uncertainty, refuses incoherence, and really deletes", async () => {
    useStores();
    await seedApprovedExperiment();
    const map = routeMap(experimentMeasurementRoutes());
    await map.get("/experiment-measurements/plan-save")!.handler(ctx({ body: planInput() }));
    const saved = await map.get("/experiment-measurements/result-save")!.handler(ctx({ body: resultInput() })) as { result: Result; note: string };
    expect(saved.result).toMatchObject({ id: "res-001", planId: "plan-001", experimentId: "exp-1", design: "ab", observed: 0.115, ciLower: 0.105, ciUpper: 0.125 });
    expect(saved.note).toContain("jamais masquée"); // uncertainty is declared with its bounds, never hidden
    await map.get("/experiment-measurements/result-save")!.handler(ctx({ body: resultInput() }));
    expect(countMeasurementResults("client-one")).toBe(1); // idempotent per id
    const listed = await map.get("/experiment-measurements/result-list")!.handler(ctx({ body: { planId: "plan-001" } })) as { results: Result[] };
    expect(listed.results).toHaveLength(1);
    expect(listed.results[0].observed).toBe(0.115);
    await expect(map.get("/experiment-measurements/result-save")!.handler(ctx({ body: resultInput({ id: "res-002", observed: 0.1, ciLower: 0.2, ciUpper: 0.3 }) }))).rejects.toThrow(/intervalle d'incertitude déclaré doit encadrer/); // the bounds must bracket the observed value
    await expect(map.get("/experiment-measurements/result-save")!.handler(ctx({ body: resultInput({ id: "res-003", windowStart: "2026-10-01" }) }))).rejects.toThrow(/fenêtre d'observation doit être comprise/); // never outside the experiment's window
    const deleted = await map.get("/experiment-measurements/plan-delete")!.handler(ctx({ body: { id: "plan-001" } })) as { deleted: string };
    expect(deleted.deleted).toBe("plan-001");
    expect(countMeasurementPlans("client-one")).toBe(0); // deletion is real
    await expect(map.get("/experiment-measurements/plan-delete")!.handler(ctx({ body: { id: "plan-001" } }))).rejects.toThrow(/Plan de mesure introuvable/);
  });
});
