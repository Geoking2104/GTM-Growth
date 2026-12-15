import { describe, expect, it, vi } from "vitest";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { roiScenariosRoutes } from "../src/console/roi-scenarios-routes.js";

vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));

const routeMap = () => roiScenariosRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const tenant = (id = "client-one"): Tenant => ({ id, name: id, mode: "organization", issuer: "https://auth.example/realms/workspace", domains: ["example.com"], emailDomains: ["example.com"], gscProperties: ["sc-domain:example.com"], ga4Properties: ["123"], bingSites: ["https://example.com/"], gtmContainers: ["accounts/1/containers/2"], branding: {}, identityProviders: [], status: "active", createdAt: "2026-01-01T00:00:00Z" });
const makeCtx = (extra: Record<string, unknown> = {}) => ({
  url: "",
  body: {},
  user: { sub: "member-1", preferred_username: "member-1" },
  tenancy: { tenant: tenant(), role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] },
  ...extra,
}) as unknown as HandlerContext;

const input = (value: number, provenance = "Hypothèse déclarée du scénario.", kind: "observed" | "assumed" = "assumed") => ({ value, provenance, kind });
const scenarioInput = (extra: Record<string, unknown> = {}) => ({
  currency: "EUR", horizonMonths: 1, rampMonths: 0,
  baselineVisits: input(10000), trafficUplift: input(0.2), conversionRate: input(0.02),
  averageOrderValue: input(150), contributionMargin: input(0.4),
  monthlyCost: input(500), oneTimeCost: input(0), ...extra,
});

type Scenario = { version: number; mode: string; currency: string; period: string; declaredBy: string | null; inputs: Record<string, { value: number; kind: string }> };
type Computed = { monthly: unknown[]; totals: { incrementalConversions: number; netContribution: number; growthCost: number; roi: number | null }; paybackMonth: number | null };

describe("roi scenarios routes (G07.01)", () => {
  it("keeps the data-backed mode behind a human membership, the public mode is open", async () => {
    const map = routeMap();
    expect(map.get("/roi-scenarios/calculate-public")?.adminOnly).toBeFalsy();
    expect(map.get("/roi-scenarios/calculate-backed")?.adminOnly).toBeFalsy(); // a member declares, not only an administrator
    // the public mode works with no tenancy and no identity — a visitor declares their assumptions
    const open = await map.get("/roi-scenarios/calculate-public")!.handler({ body: scenarioInput() } as unknown as HandlerContext) as { computed: Computed };
    expect(open.computed.totals.roi).toBe(3.8);
    await expect(map.get("/roi-scenarios/calculate-backed")!.handler({ body: scenarioInput() } as unknown as HandlerContext)).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/roi-scenarios/calculate-backed")!.handler(makeCtx({ body: scenarioInput() }))).resolves.toBeTruthy();
    await expect(map.get("/roi-scenarios/calculate-backed")!.handler(makeCtx({
      user: { sub: "svc-1", preferred_username: "service-account-automation" },
      body: scenarioInput(),
    }))).rejects.toThrow(/DECISION_ACCESS/); // a service account never declares a scenario
    await expect(map.get("/roi-scenarios/calculate-backed")!.handler(makeCtx({
      tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] },
      body: scenarioInput(),
    }))).rejects.toThrow(/DECISION_ACCESS/);
  });

  it("refuses an observed input through the public route, fail-closed on every field", async () => {
    const map = routeMap();
    await expect(map.get("/roi-scenarios/calculate-public")!.handler({ body: {} } as unknown as HandlerContext))
      .rejects.toThrow(/Devise requise/); // fail-closed, never a default value
    await expect(map.get("/roi-scenarios/calculate-public")!.handler({ body: scenarioInput({ baselineVisits: input(10000, "GA4 exporté.", "observed") }) } as unknown as HandlerContext))
      .rejects.toThrow(/Intrant observé refusé en mode public/);
    await expect(map.get("/roi-scenarios/calculate-public")!.handler({ body: scenarioInput({ horizonMonths: 40 }) } as unknown as HandlerContext))
      .rejects.toThrow(/Horizon de scénario requis/);
  });

  it("computes the data-backed mode with observed inputs signed by the member", async () => {
    const map = routeMap();
    const observed = scenarioInput({
      baselineVisits: input(10000, "GA4 exporté, sessions de novembre.", "observed"),
      conversionRate: input(0.02, "Commerce, taux observé.", "observed"),
    });
    const result = await map.get("/roi-scenarios/calculate-backed")!.handler(makeCtx({
      tenancy: { tenant: tenant("blogilvista"), role: "tenant-user", platformAdmin: false, memberships: [{ id: "blogilvista", role: "tenant-user" }] },
      body: observed,
    })) as { scenario: Scenario; computed: Computed; note: string };
    expect(result.scenario).toMatchObject({ mode: "data-backed", currency: "EUR", declaredBy: "member-1", period: "monthly" });
    expect(result.scenario.inputs.baselineVisits).toMatchObject({ value: 10000, kind: "observed" });
    expect(result.computed.totals).toMatchObject({ incrementalConversions: 40, netContribution: 1900, roi: 3.8 });
    expect(result.note).toContain("roi-scenarios-v1"); // the versioned schema note on every response
    expect(result.note).toContain("jamais représenté comme une performance mesurée"); // no projected result is ever measured performance
  });

  it("stores nothing and repeats the computation identically", async () => {
    const map = routeMap();
    const body = scenarioInput({ horizonMonths: 6, rampMonths: 2, monthlyCost: input(750) });
    const first = await map.get("/roi-scenarios/calculate-public")!.handler({ body } as unknown as HandlerContext) as { scenario: Scenario; computed: Computed };
    const second = await map.get("/roi-scenarios/calculate-public")!.handler({ body } as unknown as HandlerContext) as { scenario: Scenario; computed: Computed };
    expect(JSON.stringify(first.computed)).toBe(JSON.stringify(second.computed)); // reproducible numbers
    expect(first.computed.monthly).toHaveLength(6);
    expect(first.computed.totals.growthCost).toBe(4500);
    expect(first.scenario.declaredBy).toBeNull(); // the public mode is anonymous by design
  });
});
