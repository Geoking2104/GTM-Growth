import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { roiScenarioRevisionsRoutes } from "../src/console/roi-scenario-revisions-routes.js";
import { countScenarioRevisions } from "../src/console/roi-scenario-revisions-store.js";

vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));

const dir = () => mkdtempSync(path.join(tmpdir(), "roi-revisions-"));
/** Fresh ops store per test: the saved scenario revisions live in the
 * shared operations sqlite store. */
const useStores = () => {
  process.env.OPS_STORE_PATH = path.join(dir(), "ops");
};
afterEach(() => {
  closeOpsStores();
  delete process.env.OPS_STORE_PATH;
});

const tenant = (id = "client-one"): Tenant => ({ id, name: id, mode: "organization", issuer: "https://auth.example/realms/workspace", domains: ["example.com"], emailDomains: ["example.com"], gscProperties: ["sc-domain:example.com"], ga4Properties: ["123"], bingSites: ["https://example.com/"], gtmContainers: ["accounts/1/containers/2"], branding: {}, identityProviders: [], status: "active", createdAt: "2026-01-01T00:00:00Z" });
const adminCtx = (extra: Record<string, unknown> = {}) => ({
  url: "",
  body: {},
  user: { sub: "owner-1", preferred_username: "owner-1" },
  tenancy: { tenant: tenant(), role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] },
  ...extra,
}) as unknown as HandlerContext;
const memberCtx = (extra: Record<string, unknown> = {}) => adminCtx({
  tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] },
  ...extra,
});

const routeMap = (routes: ConsoleRoute[]) => routes.reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const map = () => routeMap(roiScenarioRevisionsRoutes());

const input = (value: number, provenance = "Hypothèse déclarée du scénario.", kind: "observed" | "assumed" = "assumed") => ({ value, provenance, kind });
const scenarioInput = (extra: Record<string, unknown> = {}) => ({
  currency: "EUR", horizonMonths: 1, rampMonths: 0,
  baselineVisits: input(10000), trafficUplift: input(0.2), conversionRate: input(0.02),
  averageOrderValue: input(150), contributionMargin: input(0.4),
  monthlyCost: input(500), oneTimeCost: input(0), ...extra,
});
const revisionBody = (extra: Record<string, unknown> = {}) => ({
  id: "rev-1", scenarioId: "homepage-uplift", scenario: scenarioInput(), ...extra,
});

type Revision = { id: string; scenarioId: string; revision: number; savedBy: string; scenario: { mode: string; currency: string; horizonMonths: number; declaredBy: string | null } };
type Comparison = { scenarioId: string; from: { id: string; revision: number }; to: { id: string; revision: number }; assumptions: Array<{ key: string; older: unknown; newer: unknown; changed: boolean }> };
type Report = { kind: string; disclaimer: string; revision: { id: string; scenarioId: string; revision: number }; facts: { roi: number | null; paybackMonth: number | null; netContribution: number; growthCost: number }; display: { monthly: unknown[]; annual: unknown[] } };

describe("roi scenario revisions routes (G07.04)", () => {
  it("saves immutable revisions behind a human administrator membership", async () => {
    useStores();
    const routes = map();
    expect(routes.get("/roi-scenario-revisions/save")?.adminOnly).toBeTruthy(); // durable writes are an administrator's
    // a member who is not an administrator never writes durable state, and a service account never declares
    await expect(routes.get("/roi-scenario-revisions/save")!.handler(memberCtx({ body: revisionBody() }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({
      user: { sub: "svc-1", preferred_username: "service-account-automation" },
      body: revisionBody(),
    }))).rejects.toThrow(/DECISION_ACCESS/);
    const saved = await routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({ body: revisionBody() })) as { revision: Revision };
    expect(saved.revision).toMatchObject({ id: "rev-1", scenarioId: "homepage-uplift", revision: 1, savedBy: "owner-1" });
    expect(saved.revision.scenario).toMatchObject({ mode: "data-backed", currency: "EUR", declaredBy: "owner-1" });
    expect(saved.note).toContain("roi-scenario-revisions-v1");
    // immutable: the same id is never overwritten, a change is a new revision of the same scenario
    await expect(routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({ body: revisionBody() }))).rejects.toThrow(/Révision immuable/);
    const second = await routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({
      body: revisionBody({ id: "rev-2", scenario: scenarioInput({ trafficUplift: input(0.3) }) }),
    })) as { revision: Revision };
    expect(second.revision.revision).toBe(2); // the next revision of the same declared scenario
    expect(countScenarioRevisions("client-one")).toBe(2);
    expect(countScenarioRevisions("blogilvista")).toBe(0); // another tenant's store never sees these revisions
  });

  it("refuses a fail-closed revision and keeps the tenancy scoped", async () => {
    useStores();
    const routes = map();
    await expect(routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({ body: { id: "rev-1", scenarioId: "homepage-uplift" } }))).rejects.toThrow(/Scénario requis/); // never an id alone
    await expect(routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({ body: revisionBody({ scenario: scenarioInput({ baselineVisits: input(10000, "GA4 exporté.", "observed") }) }) }))).resolves.toBeTruthy(); // observed inputs are a member's declaration
    await expect(routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({
      body: revisionBody({ id: "rev-obs", scenario: scenarioInput({ currency: "USD" }) }),
      tenancy: { tenant: tenant("blogilvista"), role: "tenant-admin", platformAdmin: false, memberships: [{ id: "blogilvista", role: "tenant-admin" }] },
    }))).resolves.toBeTruthy(); // the same ids may exist in another tenant, isolated stores
    expect(countScenarioRevisions("client-one")).toBe(1);
    expect(countScenarioRevisions("blogilvista")).toBe(1);
  });

  it("lists the recorded revisions, optionally scoped to one scenario, zero never unknown", async () => {
    useStores();
    const routes = map();
    await routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({ body: revisionBody() }));
    await routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({ body: revisionBody({ id: "rev-2", scenario: scenarioInput({ trafficUplift: input(0.3) }) }) }));
    await routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({ body: revisionBody({ id: "rev-l", scenarioId: "landing-redesign" }) }));
    const all = await routes.get("/roi-scenario-revisions/list")!.handler(memberCtx({})) as { revisions: Revision[]; count: number };
    expect(all.revisions).toHaveLength(3);
    expect(all.count).toBe(3);
    const scoped = await routes.get("/roi-scenario-revisions/list")!.handler(memberCtx({ body: { scenarioId: "homepage-uplift" } })) as { revisions: Revision[]; count: number };
    expect(scoped.revisions.map(({ id }) => id)).toEqual(["rev-1", "rev-2"]); // oldest revision first, the recorded order
    expect(scoped.revisions.map(({ revision }) => revision)).toEqual([1, 2]);
    const empty = await routes.get("/roi-scenario-revisions/list")!.handler(memberCtx({ body: { scenarioId: "unknown-track" } })) as { count: number };
    expect(empty.count).toBe(0); // zero, never unknown
    await expect(routes.get("/roi-scenario-revisions/list")!.handler({ body: {} } as unknown as HandlerContext)).rejects.toThrow(/DECISION_ACCESS/); // no membership, no recorded revisions
  });

  it("compares the assumptions of two revisions of the same declared scenario", async () => {
    useStores();
    const routes = map();
    await routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({ body: revisionBody() }));
    await routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({
      body: revisionBody({ id: "rev-2", scenario: scenarioInput({ trafficUplift: input(0.3), horizonMonths: 3 }) }),
    }));
    await routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({ body: revisionBody({ id: "rev-l", scenarioId: "landing-redesign" }) }));
    const result = await routes.get("/roi-scenario-revisions/compare")!.handler(memberCtx({ body: { fromId: "rev-1", toId: "rev-2" } })) as { comparison: Comparison };
    expect(result.comparison.scenarioId).toBe("homepage-uplift");
    expect(result.comparison.from).toMatchObject({ id: "rev-1", revision: 1 });
    expect(result.comparison.to).toMatchObject({ id: "rev-2", revision: 2 });
    expect(result.comparison.assumptions.find(({ key }) => key === "trafficUplift")).toMatchObject({ older: { value: 0.2 }, newer: { value: 0.3 }, changed: true });
    expect(result.comparison.assumptions.find(({ key }) => key === "horizonMonths")).toMatchObject({ older: 1, newer: 3, changed: true });
    expect(result.comparison.assumptions.find(({ key }) => key === "conversionRate")).toMatchObject({ changed: false });
    await expect(routes.get("/roi-scenario-revisions/compare")!.handler(memberCtx({ body: { fromId: "rev-1", toId: "rev-l" } }))).rejects.toThrow(/jamais deux scénarios différents/);
    await expect(routes.get("/roi-scenario-revisions/compare")!.handler(memberCtx({ body: { fromId: "rev-1", toId: "rev-1" } }))).rejects.toThrow(/jamais une révision avec elle-même/);
    await expect(routes.get("/roi-scenario-revisions/compare")!.handler(memberCtx({ body: { fromId: "rev-1", toId: "missing" } }))).rejects.toThrow(/Révision introuvable/);
    await expect(routes.get("/roi-scenario-revisions/compare")!.handler(memberCtx({ body: { fromId: "rev-1" } }))).rejects.toThrow(/Deux identifiants de révision requis/);
  });

  it("exports a reproducible report of the immutable revision, with the disclaimer", async () => {
    useStores();
    const routes = map();
    await routes.get("/roi-scenario-revisions/save")!.handler(adminCtx({ body: revisionBody() }));
    const first = await routes.get("/roi-scenario-revisions/export")!.handler(memberCtx({ body: { id: "rev-1" } })) as { report: Report };
    const second = await routes.get("/roi-scenario-revisions/export")!.handler(memberCtx({ body: { id: "rev-1" } })) as { report: Report };
    expect(JSON.stringify(first.report)).toBe(JSON.stringify(second.report)); // reproducible numbers, nothing recomputed differently
    expect(first.report).toMatchObject({ kind: "report" });
    expect(first.report.revision).toMatchObject({ id: "rev-1", scenarioId: "homepage-uplift", revision: 1 });
    expect(first.report.facts).toMatchObject({ roi: 3.8, paybackMonth: 1, netContribution: 1900, growthCost: 500 });
    expect(first.report.display.monthly).toHaveLength(1); // the labeled G07.03 display, carried in the report
    expect(first.report.display.annual[0]).toMatchObject({ label: "année 1", period: "annuel" });
    expect(first.report.disclaimer).toContain("jamais une performance mesurée");
    expect(first.report.disclaimer).toContain("aucune amélioration n'est garantie");
    await expect(routes.get("/roi-scenario-revisions/export")!.handler(memberCtx({ body: { id: "missing" } }))).rejects.toThrow(/Révision introuvable/);
    await expect(routes.get("/roi-scenario-revisions/export")!.handler(memberCtx({ body: {} }))).rejects.toThrow(/Identifiant de révision requis/);
    await expect(routes.get("/roi-scenario-revisions/export")!.handler({
      user: { sub: "svc-1", preferred_username: "service-account-automation" },
      tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] },
      body: { id: "rev-1" },
    } as unknown as HandlerContext)).rejects.toThrow(/DECISION_ACCESS/); // a service account never reads the recorded revisions
  });
});
