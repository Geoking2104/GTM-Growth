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
import { experimentDecisionsRoutes } from "../src/console/experiment-decisions-routes.js";
import { countExperimentDecisions } from "../src/console/experiment-decisions-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "experiment-decisions-"));
/** Fresh ops store per test: experiments, journey events, measurement plans
 * and decisions all live in the shared operations sqlite store. */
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
 * approve the experiment through the real G06.01 routes, then declare one
 * A/B measurement plan through the real G06.03 routes: the decision refers
 * to that recorded chain, never to an invented result. */
const seedApprovedPlan = async () => {
  const map = routeMap(experimentsRoutes());
  const events = routeMap(journeyEventsRoutes());
  const plans = routeMap(experimentMeasurementRoutes());
  await map.get("/experiments/draft-save")!.handler(ctx({ body: experimentBody() }));
  await events.get("/journey-events/source-save")!.handler(ctx({ body: { id: "src-web-1", channel: "web", label: "Site web" } }));
  await events.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [
    { id: "evt-1", sourceId: "src-web-1", kind: "landing", contactKey: "contact-1", pageUrl: null, occurredAt: "2026-12-01T00:00:00.000Z", consentRef: "consent-exp-1", dedupKey: "land-1-20261201", detail: "Visite de page produit." },
  ] } }));
  await map.get("/experiments/approve")!.handler(ctx({ body: { id: "exp-1", approvalRationale: "Fenêtre couverte par des événements datés." } }));
  await plans.get("/experiment-measurements/plan-save")!.handler(ctx({ body: {
    id: "plan-001", experimentId: "exp-1", design: "ab", exposureSplit: 20,
    baselineRate: 0.1, mdeRate: 0.02, sampleSize: 8000,
    confounders: ["Saisonnalité des recherches", "Campagnes simultanées"], note: "Plan déclaré avant activation.",
  } }));
};

const decisionInput = (extra: Record<string, unknown> = {}) => ({
  id: "dec-001", experimentId: "exp-1", planId: "plan-001", decision: "retain",
  rationale: "La mesure encadrée par son incertitude confirme l'effet déclaré.",
  learning: "Une fiche produit enrichie augmente les visites organiques de la page phare.",
  ...extra,
});

type Decision = { id: string; experimentId: string; planId: string; decision: string; rationale: string; learning: string; decidedBy: string; decidedAt: string };
type Summary = { version: number; decisions: number; byDecision: Record<string, number> };
type MemoryEntry = { id: string; experimentId: string; planId: string; decision: string; learning: string; decidedAt: string };
type Memory = { version: number; entries: MemoryEntry[] };

describe("experiment decisions routes (G06.04)", () => {
  it("guards the decision routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap(experimentDecisionsRoutes());
    for (const route of ["/experiment-decisions/save", "/experiment-decisions/delete"]) expect(map.get(route)?.adminOnly).toBe(true); // decisions and deletion are administrator-only
    expect(map.get("/experiment-decisions/list")?.adminOnly).toBeFalsy();
    expect(map.get("/experiment-decisions/memory")?.adminOnly).toBeFalsy();
    await expect(map.get("/experiment-decisions/memory")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/experiment-decisions/save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/experiment-decisions/save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/experiment-decisions/save")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never decides
    await expect(map.get("/experiment-decisions/save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'expérience requis/);
    await expect(map.get("/experiment-decisions/save")!.handler(ctx({ body: { experimentId: "exp-9" } }))).rejects.toThrow(/Expérience introuvable/);
    await expect(map.get("/experiment-decisions/delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de décision requis/);
    await expect(map.get("/experiment-decisions/delete")!.handler(ctx({ body: { id: "dec-9" } }))).rejects.toThrow(/Décision introuvable/);
  });

  it("saves a retain decision against an approved experiment and its plan, idempotent per id", async () => {
    useStores();
    await seedApprovedPlan();
    const map = routeMap(experimentDecisionsRoutes());
    const saved = await map.get("/experiment-decisions/save")!.handler(ctx({ body: decisionInput() })) as { decision: Decision; note: string };
    expect(saved.decision).toMatchObject({
      id: "dec-001", experimentId: "exp-1", planId: "plan-001", decision: "retain",
      rationale: "La mesure encadrée par son incertitude confirme l'effet déclaré.",
      learning: "Une fiche produit enrichie augmente les visites organiques de la page phare.",
      decidedBy: "owner-1",
    });
    expect(saved.note).toContain("experiment-decisions-v1");
    await map.get("/experiment-decisions/save")!.handler(ctx({ body: decisionInput() }));
    expect(countExperimentDecisions("client-one")).toBe(1); // idempotent per id
    await expect(map.get("/experiment-decisions/save")!.handler(ctx({ body: decisionInput({ planId: undefined }) }))).rejects.toThrow(/Identifiant de plan requis/); // the plan is required, it carried the measured result
    await expect(map.get("/experiment-decisions/save")!.handler(ctx({ body: decisionInput({ planId: "plan-9" }) }))).rejects.toThrow(/Plan de mesure introuvable/);
    const all = await map.get("/experiment-decisions/list")!.handler(ctx()) as { decisions: Decision[]; summary: Summary; note: string };
    expect(all.decisions).toHaveLength(1);
    expect(all.summary).toEqual({ version: 1, decisions: 1, byDecision: { retain: 1, revise: 0, stop: 0, "roll-back": 0 } });
    expect(all.note).toContain("jamais prise silencieusement"); // a decision is never taken silently
  });

  it("refuses a draft experiment and isolates tenants", async () => {
    useStores();
    const map = routeMap(experimentDecisionsRoutes());
    const experiments = routeMap(experimentsRoutes());
    await experiments.get("/experiments/draft-save")!.handler(ctx({ body: experimentBody() }));
    await expect(map.get("/experiment-decisions/save")!.handler(ctx({ body: decisionInput() }))).rejects.toThrow(/Expérience non approuvée/); // a draft is never decided on
    expect(countExperimentDecisions("client-one")).toBe(0);
    expect((await map.get("/experiment-decisions/list")!.handler(otherTenantCtx()) as { decisions: Decision[] }).decisions).toHaveLength(0); // no cross-tenant leak
    expect((await map.get("/experiment-decisions/memory")!.handler(otherTenantCtx()) as { memory: Memory }).memory.entries).toHaveLength(0);
    await expect(map.get("/experiment-decisions/save")!.handler({ ...otherTenantCtx(), body: decisionInput() })).rejects.toThrow(/Expérience introuvable/);
    expect(countExperimentDecisions("blogilvista")).toBe(0);
  });

  it("serves the project memory filtered by experiment and really deletes", async () => {
    useStores();
    await seedApprovedPlan();
    const map = routeMap(experimentDecisionsRoutes());
    await map.get("/experiment-decisions/save")!.handler(ctx({ body: decisionInput({ decision: "revise" }) }));
    const scoped = await map.get("/experiment-decisions/memory")!.handler(ctx({ body: { experimentId: "exp-1" } })) as { memory: Memory; note: string };
    expect(scoped.memory.entries).toHaveLength(1);
    expect(scoped.memory.entries[0]).toMatchObject({
      id: "dec-001", experimentId: "exp-1", planId: "plan-001", decision: "revise",
      learning: "Une fiche produit enrichie augmente les visites organiques de la page phare.",
    });
    expect(scoped.note).toContain("mémoire projet"); // subsequent recommendations refer to the recorded result
    const foreign = await map.get("/experiment-decisions/memory")!.handler(ctx({ body: { experimentId: "exp-9" } })) as { memory: Memory };
    expect(foreign.memory.entries).toHaveLength(0); // an experiment with no recorded decision says zero, never unknown
    const deleted = await map.get("/experiment-decisions/delete")!.handler(ctx({ body: { id: "dec-001" } })) as { deleted: string };
    expect(deleted.deleted).toBe("dec-001");
    expect(countExperimentDecisions("client-one")).toBe(0); // deletion is real
    await expect(map.get("/experiment-decisions/delete")!.handler(ctx({ body: { id: "dec-001" } }))).rejects.toThrow(/Décision introuvable/);
    const after = await map.get("/experiment-decisions/list")!.handler(ctx()) as { summary: Summary };
    expect(after.summary.decisions).toBe(0);
  });
});
