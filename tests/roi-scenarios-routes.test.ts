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

const setInput = (extra: { conservative?: Record<string, unknown>; base?: Record<string, unknown>; optimistic?: Record<string, unknown> } = {}) => ({
  conservative: scenarioInput({ trafficUplift: input(0.1), ...extra.conservative }),
  base: scenarioInput({ trafficUplift: input(0.2), ...extra.base }),
  optimistic: scenarioInput({ trafficUplift: input(0.3), ...extra.optimistic }),
});

type SetSummary = { version: number; byKind: Record<string, { roi: number | null; paybackMonth: number | null; netContribution: number }> };

describe("roi scenario set routes (G07.02)", () => {
  it("keeps the data-backed set behind a human membership, the public set is open", async () => {
    const map = routeMap();
    expect(map.get("/roi-scenarios/set-calculate-public")?.adminOnly).toBeFalsy();
    expect(map.get("/roi-scenarios/set-calculate-backed")?.adminOnly).toBeFalsy();
    const open = await map.get("/roi-scenarios/set-calculate-public")!.handler({ body: setInput() } as unknown as HandlerContext) as { computed: { summary: SetSummary } };
    expect(open.computed.summary.byKind.base).toMatchObject({ roi: 3.8, netContribution: 1900 });
    await expect(map.get("/roi-scenarios/set-calculate-backed")!.handler({ body: setInput() } as unknown as HandlerContext)).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/roi-scenarios/set-calculate-backed")!.handler(makeCtx({ body: setInput() }))).resolves.toBeTruthy(); // a member declares, not only an administrator
    await expect(map.get("/roi-scenarios/set-calculate-backed")!.handler(makeCtx({
      user: { sub: "svc-1", preferred_username: "service-account-automation" },
      body: setInput(),
    }))).rejects.toThrow(/DECISION_ACCESS/); // a service account never declares a set
  });

  it("refuses a missing scenario and an observed input through the public set route", async () => {
    const map = routeMap();
    await expect(map.get("/roi-scenarios/set-calculate-public")!.handler({ body: {} } as unknown as HandlerContext))
      .rejects.toThrow(/Scénario conservateur requis/); // fail-closed, never silently completed
    await expect(map.get("/roi-scenarios/set-calculate-public")!.handler({ body: setInput({ base: { baselineVisits: input(10000, "GA4 exporté.", "observed") } }) } as unknown as HandlerContext))
      .rejects.toThrow(/Intrant observé refusé en mode public/);
    await expect(map.get("/roi-scenarios/set-calculate-public")!.handler({ body: setInput({ optimistic: { currency: "USD" } }) } as unknown as HandlerContext))
      .rejects.toThrow(/Devises incohérentes/); // one currency per set, never mixed
  });

  it("computes the signed data-backed set with the complete three-kind summary", async () => {
    const map = routeMap();
    const observed = setInput({ conservative: { baselineVisits: input(9000, "GA4 exporté, sessions de novembre.", "observed") } });
    const result = await map.get("/roi-scenarios/set-calculate-backed")!.handler(makeCtx({
      tenancy: { tenant: tenant("blogilvista"), role: "tenant-user", platformAdmin: false, memberships: [{ id: "blogilvista", role: "tenant-user" }] },
      body: observed,
    })) as { set: { mode: string; currency: string; declaredBy: string | null; horizonMonths: number; scenarios: unknown[] }; computed: { summary: SetSummary }; note: string };
    expect(result.set).toMatchObject({ mode: "data-backed", currency: "EUR", declaredBy: "member-1", horizonMonths: 1 });
    expect(result.set.scenarios).toHaveLength(3);
    // observed conservative: 9000 visits × 0.1 = 900 -> 18 conversions × 150 = 2700 × 0.4 = 1080 - 500 = 580
    expect(result.computed.summary.byKind).toEqual({
      conservative: { roi: 1.16, paybackMonth: 1, netContribution: 580 },
      base: { roi: 3.8, paybackMonth: 1, netContribution: 1900 },
      optimistic: { roi: 6.2, paybackMonth: 1, netContribution: 3100 },
    });
    expect(result.note).toContain("roi-scenarios-v1");
    expect(JSON.stringify(result.computed.summary).includes("winner")).toBe(false); // the facts, never a winner
  });
});

type DisplayRow = { period: string; label: string; fromMonth: number; toMonth: number; incrementalConversions: number; incrementalRevenue: number; incrementalContribution: number; netContribution: number; cumulativeInvestment: number; cumulativeNet: number };
type Display = { note: string; periods: string[]; horizonMonths: number; monthly: DisplayRow[]; annual: DisplayRow[]; roi: number | null; paybackMonth: number | null; cumulativeInvestment: number; method: string };
type SetDisplay = { note: string; currency: string; horizonMonths: number; scenarios: Array<{ kind: string; label: string; display: Display }> };

describe("roi display routes (G07.03)", () => {
  it("answers every single-scenario calculation with a display sharing the computed contract", async () => {
    const map = routeMap();
    const open = await map.get("/roi-scenarios/calculate-public")!.handler({ body: scenarioInput() } as unknown as HandlerContext) as { computed: Computed; display: Display };
    expect(open.display.periods).toEqual(["mensuel", "annuel"]); // monthly and annual periods labeled
    expect(open.display.monthly).toHaveLength(1);
    expect(open.display.monthly[0]).toMatchObject({ period: "mensuel", label: "mois 1", incrementalConversions: 40, cumulativeInvestment: 500, cumulativeNet: 1900 });
    expect(open.display.annual[0]).toMatchObject({ period: "annuel", label: "année 1", fromMonth: 1, toMonth: 1, incrementalConversions: 40, netContribution: 1900, cumulativeInvestment: 500 });
    expect(open.display.roi).toBe(3.8); // carried from the computation, never recomputed
    expect(open.display.paybackMonth).toBe(open.computed.paybackMonth);
    expect(open.display.cumulativeInvestment).toBe(open.computed.totals.growthCost);
    expect(open.display.method).toBe(open.computed.method); // chart and tables share the calculation contract
    expect(open.display.note).toContain("roi-display-v1");
    const backed = await map.get("/roi-scenarios/calculate-backed")!.handler(makeCtx({ body: scenarioInput() })) as { display: Display };
    expect(backed.display.annual).toHaveLength(1);
    expect(backed.display.roi).toBe(3.8);
  });

  it("answers the set routes with one labeled display per named kind", async () => {
    const map = routeMap();
    const result = await map.get("/roi-scenarios/set-calculate-public")!.handler({ body: setInput() } as unknown as HandlerContext) as { computed: { summary: SetSummary }; display: SetDisplay };
    expect(result.display.scenarios.map(({ kind }) => kind)).toEqual(["conservative", "base", "optimistic"]);
    expect(result.display.scenarios.map(({ label }) => label)).toEqual(["conservateur", "de base", "optimiste"]);
    for (const { kind, display } of result.display.scenarios) {
      expect(display.roi).toBe(result.computed.summary.byKind[kind].roi); // the same facts per label, never a second calculation
      expect(display.paybackMonth).toBe(result.computed.summary.byKind[kind].paybackMonth);
      expect(display.annual[0].label).toBe("année 1");
      expect(display.annual[0].period).toBe("annuel");
    }
    expect(result.display.scenarios[1].display.roi).toBe(3.8); // the base kind, by its own label
    expect(JSON.stringify(result.display).includes("winner")).toBe(false); // the facts, never a winner
  });

  it("keeps the display stateless and identical across repeated calculations", async () => {
    const map = routeMap();
    const body = scenarioInput({ horizonMonths: 6, rampMonths: 2, monthlyCost: input(750) });
    const first = await map.get("/roi-scenarios/calculate-public")!.handler({ body } as unknown as HandlerContext) as { display: Display };
    const second = await map.get("/roi-scenarios/calculate-public")!.handler({ body } as unknown as HandlerContext) as { display: Display };
    expect(JSON.stringify(first.display)).toBe(JSON.stringify(second.display)); // reproducible numbers, nothing stored
    expect(first.display.monthly).toHaveLength(6);
    expect(first.display.annual).toHaveLength(1); // six declared months are one labeled year, bounded by the horizon
    expect(first.display.annual[0]).toMatchObject({ label: "année 1", fromMonth: 1, toMonth: 6 });
    expect(first.display.cumulativeInvestment).toBe(4500); // 6 × 750
    expect(first.display.annual[0].cumulativeInvestment).toBe(4500);
  });
});
