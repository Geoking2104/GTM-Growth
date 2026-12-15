import { describe, expect, it, vi } from "vitest";
import {
  computeRoi,
  computeRoiSet,
  validateRoiScenario,
  validateRoiScenarioSet,
  type RoiComputation,
  type RoiScenario,
  type RoiScenarioSet,
  type RoiSetComputation,
} from "../src/console/roi-scenarios.js";
import {
  ROI_DISPLAY_NOTE,
  ROI_DISPLAY_PERIODS,
  buildRoiDisplay,
  buildRoiSetDisplay,
  type RoiDisplay,
  type RoiDisplayRow,
  type RoiSetDisplay,
} from "../src/console/roi-display.js";

vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
const at = () => new Date().toISOString();

const input = (value: number, provenance = "Hypothèse déclarée du scénario.", kind: "observed" | "assumed" = "assumed") => ({ value, provenance, kind });
const scenarioInput = (extra: Record<string, unknown> = {}) => ({
  currency: "EUR", horizonMonths: 1, rampMonths: 0,
  baselineVisits: input(10000), trafficUplift: input(0.2), conversionRate: input(0.02),
  averageOrderValue: input(150), contributionMargin: input(0.4),
  monthlyCost: input(500), oneTimeCost: input(0), ...extra,
});
const setInput = (extra: { conservative?: Record<string, unknown>; base?: Record<string, unknown>; optimistic?: Record<string, unknown> } = {}) => ({
  conservative: scenarioInput({ trafficUplift: input(0.1), ...extra.conservative }),
  base: scenarioInput({ trafficUplift: input(0.2), ...extra.base }),
  optimistic: scenarioInput({ trafficUplift: input(0.3), ...extra.optimistic }),
});

const sumRows = (rows: RoiDisplayRow[], key: "incrementalConversions" | "incrementalRevenue" | "incrementalContribution" | "netContribution") =>
  rows.reduce((total, row) => total + row[key], 0);

describe("roi display module (G07.03)", () => {
  it("builds the monthly and annual tables with labeled periods from the shared computation", () => {
    const scenario: RoiScenario = validateRoiScenario(scenarioInput(), "public", null, at());
    const computed: RoiComputation = computeRoi(scenario);
    const display: RoiDisplay = buildRoiDisplay(scenario, computed);
    expect(display.periods).toEqual(ROI_DISPLAY_PERIODS);
    expect(display.monthly).toHaveLength(1);
    expect(display.monthly[0]).toMatchObject({
      period: "mensuel", label: "mois 1", fromMonth: 1, toMonth: 1,
      incrementalConversions: 40, incrementalRevenue: 6000, incrementalContribution: 2400,
      netContribution: 1900, cumulativeInvestment: 500, cumulativeNet: 1900,
    });
    expect(display.annual[0]).toMatchObject({
      period: "annuel", label: "année 1", fromMonth: 1, toMonth: 1,
      incrementalConversions: 40, incrementalRevenue: 6000, incrementalContribution: 2400,
      netContribution: 1900, cumulativeInvestment: 500, cumulativeNet: 1900,
    });
    expect(display.roi).toBe(3.8);
    expect(display.paybackMonth).toBe(1);
    expect(display.cumulativeInvestment).toBe(computed.totals.growthCost); // the declared costs, never a second calculation
    expect(display.method).toBe(computed.method); // chart and tables share the calculation contract
    expect(display.note).toBe(ROI_DISPLAY_NOTE);
    expect(display.note).toContain("roi-display-v1");
  });

  it("aggregates the annual rows over twelve-month years, labeled and bounded by the horizon", () => {
    const scenario = validateRoiScenario(scenarioInput({ horizonMonths: 13, rampMonths: 2, monthlyCost: input(750) }), "public", null, at());
    const computed = computeRoi(scenario);
    const display = buildRoiDisplay(scenario, computed);
    expect(display.annual).toHaveLength(2);
    expect(display.annual[0]).toMatchObject({
      period: "annuel", label: "année 1", fromMonth: 1, toMonth: 12,
      incrementalConversions: 460, incrementalRevenue: 69000, incrementalContribution: 27600,
      netContribution: 18600, cumulativeInvestment: 9000, cumulativeNet: 18600,
    });
    expect(display.annual[1]).toMatchObject({
      period: "annuel", label: "année 2", fromMonth: 13, toMonth: 13,
      incrementalConversions: 40, incrementalRevenue: 6000, incrementalContribution: 2400,
      netContribution: 1650, cumulativeInvestment: 9750, cumulativeNet: 20250,
    });
    for (const key of ["incrementalConversions", "incrementalRevenue", "incrementalContribution", "netContribution"] as const) {
      expect(Math.abs(sumRows(display.annual, key) - sumRows(display.monthly, key))).toBeLessThan(0.000001); // annual and monthly add up exactly
    }
    expect(display.cumulativeInvestment).toBe(9750); // 13 declared months, never extrapolated
  });

  it("carries the undefined return on investment at zero cost and the loss as declared", () => {
    const zeroCost = validateRoiScenario(scenarioInput({ monthlyCost: input(0), oneTimeCost: input(0) }), "public", null, at());
    const zero = buildRoiDisplay(zeroCost, computeRoi(zeroCost));
    expect(zero.roi).toBeNull(); // undefined, never zero and never invented
    expect(zero.cumulativeInvestment).toBe(0);
    const zeroTraffic = validateRoiScenario(scenarioInput({ baselineVisits: input(0), horizonMonths: 3 }), "public", null, at());
    const loss = buildRoiDisplay(zeroTraffic, computeRoi(zeroTraffic));
    expect(loss.roi).toBe(-1); // -1500 / 1500, the declared loss as declared
    expect(loss.paybackMonth).toBeNull(); // never reached inside the horizon, never extrapolated
    expect(loss.cumulativeInvestment).toBe(1500);
    expect(loss.cumulativeNet).toBe(-1500);
    const negativeMargin = validateRoiScenario(scenarioInput({ contributionMargin: input(-0.2) }), "public", null, at());
    const negative = buildRoiDisplay(negativeMargin, computeRoi(negativeMargin));
    expect(negative.monthly[0].incrementalContribution).toBe(-1200); // a negative margin is a declared scenario
    expect(negative.roi).toBe(-3.4);
    expect(negative.paybackMonth).toBeNull();
  });

  it("follows the declared costs for the cumulative investment, one-time in the first month", () => {
    const scenario = validateRoiScenario(scenarioInput({ horizonMonths: 3, oneTimeCost: input(6000) }), "public", null, at());
    const computed = computeRoi(scenario);
    const display = buildRoiDisplay(scenario, computed);
    expect(display.monthly.map((row) => row.cumulativeInvestment)).toEqual([6500, 7000, 7500]);
    expect(display.monthly[0].cumulativeNet).toBe(-4100); // 1900 - 6000 in the first month
    expect(display.paybackMonth).toBeNull();
    expect(display.cumulativeInvestment).toBe(computed.totals.growthCost); // 3 × 500 + 6000
    expect(display.annual).toHaveLength(1);
    expect(display.annual[0].cumulativeInvestment).toBe(7500);
  });

  it("refuses the display of a computation that is not the scenario's own", () => {
    const scenario = validateRoiScenario(scenarioInput(), "public", null, at());
    const otherCurrency = validateRoiScenario(scenarioInput({ currency: "USD" }), "public", null, at());
    const otherHorizon = validateRoiScenario(scenarioInput({ horizonMonths: 2 }), "public", null, at());
    expect(() => buildRoiDisplay(scenario, computeRoi(otherCurrency))).toThrow(/même devise, même horizon/);
    expect(() => buildRoiDisplay(scenario, computeRoi(otherHorizon))).toThrow(/jamais un autre calcul/);
  });

  it("builds one labeled display per named kind of the set, never a ranking", () => {
    const set: RoiScenarioSet = validateRoiScenarioSet(setInput(), "public", null, at());
    const computed: RoiSetComputation = computeRoiSet(set);
    const display: RoiSetDisplay = buildRoiSetDisplay(set, computed);
    expect(display.scenarios.map(({ kind }) => kind)).toEqual(["conservative", "base", "optimistic"]);
    expect(display.scenarios.map(({ label }) => label)).toEqual(["conservateur", "de base", "optimiste"]);
    for (const { kind, display: one } of display.scenarios) {
      expect(one.roi).toBe(computed.summary.byKind[kind].roi); // the same facts, carried per label
      expect(one.paybackMonth).toBe(computed.summary.byKind[kind].paybackMonth);
      expect(one.annual).toHaveLength(1);
      expect(one.note).toBe(ROI_DISPLAY_NOTE);
    }
    expect(display.scenarios[1].display.roi).toBe(3.8);
    expect(JSON.stringify(display).includes("winner")).toBe(false); // the facts, never a winner
    const otherSet = validateRoiScenarioSet(setInput({ conservative: { horizonMonths: 2 }, base: { horizonMonths: 2 }, optimistic: { horizonMonths: 2 } }), "public", null, at());
    expect(() => buildRoiSetDisplay(set, computeRoiSet(otherSet))).toThrow(/même devise, même horizon/); // a set never borrows another set's computation
  });

  it("shares every figure with the computation, never recomputed, with deterministic rounding", () => {
    const scenario = validateRoiScenario(scenarioInput({ horizonMonths: 12, rampMonths: 3, averageOrderValue: input(149.99), conversionRate: input(0.0234) }), "public", null, at());
    const computed = computeRoi(scenario);
    const display = buildRoiDisplay(scenario, computed);
    expect(display.monthly).toHaveLength(12);
    for (let index = 0; index < 12; index++) {
      expect(display.monthly[index]).toMatchObject({
        period: "mensuel", label: `mois ${index + 1}`,
        incrementalConversions: computed.monthly[index].incrementalConversions,
        incrementalRevenue: computed.monthly[index].incrementalRevenue,
        incrementalContribution: computed.monthly[index].incrementalContribution,
        netContribution: computed.monthly[index].netContribution,
        cumulativeNet: computed.monthly[index].cumulativeNet,
      });
    }
    expect(display.annual).toHaveLength(1);
    expect(display.annual[0]).toMatchObject({ label: "année 1", fromMonth: 1, toMonth: 12 });
    expect(display.roi).toBe(computed.totals.roi);
    expect(display.paybackMonth).toBe(computed.paybackMonth);
    expect(display.cumulativeInvestment).toBe(computed.totals.growthCost); // 12 × 500
    expect(Math.abs(display.annual[0].incrementalConversions - sumRows(display.monthly, "incrementalConversions"))).toBeLessThan(0.000001); // the annual table adds up to the monthly table exactly
  });
});
