import { describe, expect, it, vi } from "vitest";
import {
  ROI_CONTRACT,
  ROI_INPUT_KINDS,
  ROI_MODES,
  ROI_SCENARIO_NOTE,
  ROI_SET_KINDS,
  computeRoi,
  computeRoiSet,
  validateRoiScenario,
  validateRoiScenarioSet,
  type RoiComputation,
  type RoiScenario,
  type RoiScenarioSet,
  type RoiSetComputation,
} from "../src/console/roi-scenarios.js";

vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
const at = () => new Date().toISOString();

/** Every editable input declares its provenance and its observed or
 * assumed label — assumed by default in the fixtures. */
const input = (value: number, provenance = "Hypothèse déclarée du scénario.", kind: "observed" | "assumed" = "assumed") => ({ value, provenance, kind });
const scenarioInput = (extra: Record<string, unknown> = {}) => ({
  currency: "EUR", horizonMonths: 1, rampMonths: 0,
  baselineVisits: input(10000, "Déclaration du scénario."),
  trafficUplift: input(0.2),
  conversionRate: input(0.02),
  averageOrderValue: input(150),
  contributionMargin: input(0.4),
  monthlyCost: input(500),
  oneTimeCost: input(0),
  ...extra,
});

describe("roi scenarios module (G07.01)", () => {
  it("computes the declared monthly contract of the specification exactly", () => {
    const scenario: RoiScenario = validateRoiScenario(scenarioInput(), "public", null, at());
    const computed: RoiComputation = computeRoi(scenario);
    expect(computed.monthly).toHaveLength(1);
    expect(computed.monthly[0]).toMatchObject({
      month: 1, incrementalVisits: 2000, incrementalConversions: 40,
      incrementalRevenue: 6000, incrementalContribution: 2400,
      netContribution: 1900, cumulativeNet: 1900,
    });
    expect(computed.totals).toMatchObject({
      incrementalVisits: 2000, incrementalConversions: 40, incrementalRevenue: 6000,
      incrementalContribution: 2400, netContribution: 1900, growthCost: 500, roi: 3.8,
    });
    expect(computed.paybackMonth).toBe(1);
    expect(computed.method).toContain("indéfini à coût nul"); // the contract is carried with the numbers
    expect(ROI_SCENARIO_NOTE).toContain("roi-scenarios-v1");
  });

  it("refuses an observed input in public mode and signs the data-backed mode", () => {
    const observed = scenarioInput({ baselineVisits: input(10000, "GA4 exporté, sessions décembre.", "observed") });
    expect(() => validateRoiScenario(observed, "public", null, at()))
      .toThrow(/Intrant observé refusé en mode public/); // a public visitor speaks for no tenant's recorded data
    expect(() => validateRoiScenario(observed, "data-backed", null, at()))
      .toThrow(/Déclarant requis/); // the authenticated mode is signed, never anonymous
    const backed = validateRoiScenario(observed, "data-backed", "member-1", at());
    expect(backed).toMatchObject({ mode: "data-backed", declaredBy: "member-1", period: "monthly" });
    expect(backed.inputs.baselineVisits).toMatchObject({ value: 10000, kind: "observed" });
  });

  it("validates every input fail-closed: bounds, currency, horizon and ramp", () => {
    expect(() => validateRoiScenario(scenarioInput({ conversionRate: input(1.5) }), "public", null, at()))
      .toThrow(/Taux de conversion requis/);
    expect(() => validateRoiScenario(scenarioInput({ contributionMargin: input(-1.5) }), "public", null, at()))
      .toThrow(/Marge de contribution requise/); // a negative margin is declared, never below -1
    expect(() => validateRoiScenario(scenarioInput({ baselineVisits: input("beaucoup" as unknown as number) }), "public", null, at()))
      .toThrow(/Visites mensuelles de base requises/);
    expect(() => validateRoiScenario(scenarioInput({ currency: "eur" }), "public", null, at()))
      .toThrow(/Devise requise/); // one three-letter currency per scenario, never mixed
    expect(() => validateRoiScenario(scenarioInput({ horizonMonths: 37 }), "public", null, at()))
      .toThrow(/Horizon de scénario requis/);
    expect(() => validateRoiScenario(scenarioInput({ horizonMonths: 0 }), "public", null, at()))
      .toThrow(/Horizon de scénario requis/);
    expect(() => validateRoiScenario(scenarioInput({ rampMonths: 13 }), "public", null, at()))
      .toThrow(/Rampe d.adoption requise/);
    expect(() => validateRoiScenario(scenarioInput(), "marketing" as never, null, at()))
      .toThrow(/Mode de scénario requis/); // the mode is declared, never invented
  });

  it("requires a written provenance and a declared kind for every input", () => {
    expect(() => validateRoiScenario(scenarioInput({ monthlyCost: input(500, "   ") }), "public", null, at()))
      .toThrow(/Provenance requise pour le coût mensuel de croissance/); // where a value comes from is never optional
    expect(() => validateRoiScenario(scenarioInput({ monthlyCost: input(500, "x".repeat(301)) }), "public", null, at()))
      .toThrow(/300 caractères au maximum/);
    expect(() => validateRoiScenario(scenarioInput({ averageOrderValue: { value: 150, provenance: "Déclaré." } }), "public", null, at()))
      .toThrow(/Étiquette d.intrant requise pour le panier moyen/); // observed or assumed, never defaulted
    expect(() => validateRoiScenario(scenarioInput({ averageOrderValue: input(150, "Déclaré.", "devined" as never) }), "public", null, at()))
      .toThrow(/Étiquette d.intrant requise/);
  });

  it("leaves the return on investment undefined at zero cost, never invented", () => {
    const zeroCost = validateRoiScenario(scenarioInput({ monthlyCost: input(0), oneTimeCost: input(0) }), "public", null, at());
    const computed = computeRoi(zeroCost);
    expect(computed.totals.growthCost).toBe(0);
    expect(computed.totals.roi).toBeNull(); // undefined, never zero and never infinite
    expect(computed.method).toContain("indéfini à coût nul");
  });

  it("scales the uplift over the declared adoption ramp", () => {
    const scenario = validateRoiScenario(scenarioInput({ horizonMonths: 2, rampMonths: 2 }), "public", null, at());
    const computed = computeRoi(scenario);
    expect(computed.monthly[0]).toMatchObject({ month: 1, incrementalVisits: 1000, incrementalConversions: 20 });
    expect(computed.monthly[1]).toMatchObject({ month: 2, incrementalVisits: 2000, incrementalConversions: 40 });
    expect(computed.totals.incrementalVisits).toBe(3000); // the ramp never doubles the effect
  });

  it("reports the payback month when reached, never extrapolated", () => {
    const never = computeRoi(validateRoiScenario(scenarioInput({ horizonMonths: 3, oneTimeCost: input(6000) }), "public", null, at()));
    expect(never.monthly[0].cumulativeNet).toBe(-4100); // 1900 - 6000 in the first month
    expect(never.paybackMonth).toBeNull(); // never reached inside the horizon, never extrapolated
    const reached = computeRoi(validateRoiScenario(scenarioInput({ horizonMonths: 3, oneTimeCost: input(8000), trafficUplift: input(0.4) }), "public", null, at()));
    // monthly net: 4000 visits -> 80 conversions -> 12000 revenue -> 4800 contribution - 500 = 4300
    expect(reached.monthly[0].cumulativeNet).toBe(-3700); // 4300 - 8000
    expect(reached.monthly[1].cumulativeNet).toBe(600); // crosses zero in the second month
    expect(reached.paybackMonth).toBe(2);
  });

  it("adds the monthly table and the totals exactly, reproducible numbers", () => {
    const scenario = validateRoiScenario(scenarioInput({ horizonMonths: 12, rampMonths: 3, averageOrderValue: input(149.99), conversionRate: input(0.0234) }), "public", null, at());
    const computed = computeRoi(scenario);
    const sum = (key: keyof (typeof computed.monthly)[number]) => computed.monthly.reduce((total, month) => total + month[key], 0);
    for (const key of ["incrementalVisits", "incrementalConversions", "incrementalRevenue", "incrementalContribution", "netContribution"] as const) {
      expect(Math.abs(sum(key) - computed.totals[key])).toBeLessThan(0.000001); // the table and the totals share the contract
    }
    expect(computed.totals.growthCost).toBe(6000);
    expect(ROI_INPUT_KINDS).toEqual(["observed", "assumed"]);
    expect(ROI_MODES).toEqual(["public", "data-backed"]);
    expect(ROI_CONTRACT).toContain("rampe d'adoption");
  });
});

const setInput = (extra: { conservative?: Record<string, unknown>; base?: Record<string, unknown>; optimistic?: Record<string, unknown> } = {}) => ({
  conservative: scenarioInput({ trafficUplift: input(0.1), ...extra.conservative }),
  base: scenarioInput({ trafficUplift: input(0.2), ...extra.base }),
  optimistic: scenarioInput({ trafficUplift: input(0.3), ...extra.optimistic }),
});

describe("roi scenario sets module (G07.02)", () => {
  it("computes the three named scenarios and summarizes the facts per kind", () => {
    const set: RoiScenarioSet = validateRoiScenarioSet(setInput(), "public", null, at());
    const computed: RoiSetComputation = computeRoiSet(set);
    expect(set.scenarios).toHaveLength(3);
    expect(set.scenarios.map(({ kind }) => kind)).toEqual(["conservative", "base", "optimistic"]);
    // conservative: 1000 visits -> 20 conversions -> 3000 -> 1200 - 500 = 700 (roi 1.4)
    // base: 1900 net (roi 3.8); optimistic: 3000 visits -> 60 -> 9000 -> 3600 - 500 = 3100 (roi 6.2)
    expect(computed.summary.byKind).toEqual({
      conservative: { roi: 1.4, paybackMonth: 1, netContribution: 700 },
      base: { roi: 3.8, paybackMonth: 1, netContribution: 1900 },
      optimistic: { roi: 6.2, paybackMonth: 1, netContribution: 3100 },
    });
    expect(JSON.stringify(computed.summary).includes("winner")).toBe(false); // never a winner, never a ranking
    expect(computed.method).toContain("indéfini à coût nul"); // the same declared contract carries every scenario
  });

  it("requires exactly the three declared scenarios, never a missing or invented one", () => {
    expect(() => validateRoiScenarioSet({ conservative: scenarioInput(), optimistic: scenarioInput() }, "public", null, at()))
      .toThrow(/Scénario de base requis/);
    expect(() => validateRoiScenarioSet({}, "public", null, at()))
      .toThrow(/Scénario conservateur requis/);
    expect(() => validateRoiScenarioSet({ ...setInput(), base: { currency: "EUR" } }, "public", null, at()))
      .toThrow(/Horizon de scénario requis/); // an incomplete scenario is refused, never silently completed
    expect(ROI_SET_KINDS).toEqual(["conservative", "base", "optimistic"]);
  });

  it("refuses mixed currencies and incoherent horizons across the set", () => {
    expect(() => validateRoiScenarioSet(setInput({ optimistic: { currency: "USD" } }), "public", null, at()))
      .toThrow(/Devises incohérentes/); // one currency per set, never mixed
    expect(() => validateRoiScenarioSet(setInput({ base: { horizonMonths: 6 } }), "public", null, at()))
      .toThrow(/Horizons incohérents/); // the three share one declared horizon
  });

  it("computes the zero-cost, zero-traffic and negative-margin cases as declared", () => {
    const zeroCost = computeRoiSet(validateRoiScenarioSet(setInput({
      conservative: { monthlyCost: input(0), oneTimeCost: input(0) },
      base: { monthlyCost: input(0), oneTimeCost: input(0) },
      optimistic: { monthlyCost: input(0), oneTimeCost: input(0) },
    }), "public", null, at()));
    expect(zeroCost.summary.byKind.conservative.roi).toBeNull(); // undefined at zero cost, never zero nor infinite
    expect(zeroCost.summary.byKind.base.roi).toBeNull();
    expect(zeroCost.summary.byKind.optimistic.roi).toBeNull();
    const zeroTraffic = computeRoiSet(validateRoiScenarioSet(setInput({
      conservative: { baselineVisits: input(0), horizonMonths: 3 },
      base: { baselineVisits: input(0), horizonMonths: 3 },
      optimistic: { baselineVisits: input(0), horizonMonths: 3 },
    }), "public", null, at()));
    expect(zeroTraffic.summary.byKind.base).toEqual({ roi: -1, paybackMonth: null, netContribution: -1500 }); // the declared monthly loss, never reached payback
    const negativeMargin = computeRoiSet(validateRoiScenarioSet(setInput({
      conservative: { contributionMargin: input(-0.2) },
      base: { contributionMargin: input(-0.2) },
      optimistic: { contributionMargin: input(-0.2) },
    }), "public", null, at()));
    expect(negativeMargin.summary.byKind.base.netContribution).toBe(-1700); // 6000 revenue × -0.2 = -1200, less the 500 cost
    expect(negativeMargin.summary.byKind.base.roi).toBe(-3.4); // a declared loss stays negative, never clamped
  });

  it("applies the ramp to every scenario of the set, with exact totals", () => {
    const set = validateRoiScenarioSet(setInput({
      conservative: { horizonMonths: 4, rampMonths: 2 },
      base: { horizonMonths: 4, rampMonths: 2 },
      optimistic: { horizonMonths: 4, rampMonths: 2 },
    }), "public", null, at());
    const computed = computeRoiSet(set);
    for (const { computed: one } of computed.scenarios) {
      const sum = (key: "incrementalVisits" | "incrementalConversions" | "incrementalRevenue" | "incrementalContribution" | "netContribution") => one.monthly.reduce((total, month) => total + month[key], 0);
      for (const key of ["incrementalVisits", "incrementalConversions", "incrementalRevenue", "incrementalContribution", "netContribution"] as const) {
        expect(Math.abs(sum(key) - one.totals[key])).toBeLessThan(0.000001); // the monthly table and the totals add up exactly
      }
      expect(one.monthly[0].incrementalVisits).toBeLessThan(one.monthly[1].incrementalVisits); // the ramp scales the effect
    }
    expect(computed.scenarios[1].computed.totals.incrementalVisits).toBe(7000); // base, ramp 2: 1000 in month 1 then 2000 (three full months)
  });

  it("signs the data-backed set and refuses an observed input in the public set", () => {
    const observed = setInput({ base: { baselineVisits: input(10000, "GA4 exporté.", "observed") } });
    expect(() => validateRoiScenarioSet(observed, "public", null, at()))
      .toThrow(/Intrant observé refusé en mode public/);
    const backed = validateRoiScenarioSet(observed, "data-backed", "member-1", at());
    expect(backed).toMatchObject({ mode: "data-backed", declaredBy: "member-1" }); // the whole set is signed once by its declarer
    expect(backed.scenarios).toHaveLength(3);
  });
});
