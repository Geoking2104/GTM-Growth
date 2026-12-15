import { describe, expect, it, vi } from "vitest";
import { computeRoi, validateRoiScenario, type RoiScenario } from "../src/console/roi-scenarios.js";
import { buildRoiDisplay } from "../src/console/roi-display.js";
import {
  ROI_COMPARED_KEYS,
  ROI_REPORT_DISCLAIMER,
  ROI_REVISIONS_NOTE,
  buildScenarioReport,
  compareScenarioRevisions,
  validateScenarioRevision,
  type RoiScenarioRevision,
} from "../src/console/roi-scenario-revisions.js";

vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
const at = () => new Date().toISOString();

const input = (value: number, provenance = "Hypothèse déclarée du scénario.", kind: "observed" | "assumed" = "assumed") => ({ value, provenance, kind });
const scenarioInput = (extra: Record<string, unknown> = {}) => ({
  currency: "EUR", horizonMonths: 1, rampMonths: 0,
  baselineVisits: input(10000), trafficUplift: input(0.2), conversionRate: input(0.02),
  averageOrderValue: input(150), contributionMargin: input(0.4),
  monthlyCost: input(500), oneTimeCost: input(0), ...extra,
});
const revisionInput = (extra: Record<string, unknown> = {}) => ({
  id: "rev-1", scenarioId: "homepage-uplift", scenario: scenarioInput(), ...extra,
});
/** A revision as the store records it: the validated draft plus the
 * immutable revision number the store assigns. */
const revision = (extra: Partial<RoiScenarioRevision> = {}): RoiScenarioRevision => ({
  ...validateScenarioRevision(revisionInput(), "member-1", at()),
  revision: 1,
  ...extra,
});

describe("roi scenario revisions module (G07.04)", () => {
  it("validates a saved revision fail-closed and signs the data-backed scenario", () => {
    const draft = validateScenarioRevision(revisionInput(), "member-1", at());
    expect(draft).toMatchObject({ id: "rev-1", scenarioId: "homepage-uplift", savedBy: "member-1" });
    expect(draft.scenario).toMatchObject({ mode: "data-backed", currency: "EUR", declaredBy: "member-1" }); // signed by the saving member
    expect(() => validateScenarioRevision(revisionInput({ id: "invalide!" }), "member-1", at())).toThrow(/Identifiant de révision requis/);
    expect(() => validateScenarioRevision(revisionInput({ scenarioId: "" }), "member-1", at())).toThrow(/Identifiant de scénario requis/);
    expect(() => validateScenarioRevision({ id: "rev-1", scenarioId: "homepage-uplift" }, "member-1", at())).toThrow(/Scénario requis/); // never an id alone
    expect(() => validateScenarioRevision(revisionInput(), "", at())).toThrow(/Déclarant requis/);
    expect(() => validateScenarioRevision(revisionInput(), "member-1", "hier")).toThrow(/Horodatage ISO/);
    // the public calculator is anonymous by design and saves nothing: the mode is fixed, never client-declared
    expect(validateScenarioRevision(revisionInput(), "member-1", at()).scenario.mode).toBe("data-backed");
  });

  it("compares the declared assumptions of two revisions of the same scenario, the facts only", () => {
    const first = revision();
    const second = revision({
      id: "rev-2",
      revision: 2,
      savedAt: "2026-12-16T10:00:00.000Z",
      scenario: validateRoiScenario(scenarioInput({ trafficUplift: input(0.3), horizonMonths: 2 }), "data-backed", "member-1", at()) as RoiScenario,
    });
    const comparison = compareScenarioRevisions(first, second);
    expect(comparison.scenarioId).toBe("homepage-uplift");
    expect(comparison.from).toMatchObject({ id: "rev-1", revision: 1 });
    expect(comparison.to).toMatchObject({ id: "rev-2", revision: 2 });
    expect(comparison.assumptions.map(({ key, changed }) => `${key}:${changed}`)).toEqual(ROI_COMPARED_KEYS.map((key) => `${key}:${key === "trafficUplift" || key === "horizonMonths"}`));
    const uplift = comparison.assumptions.find(({ key }) => key === "trafficUplift");
    expect(uplift).toMatchObject({ older: { value: 0.2, kind: "assumed" }, newer: { value: 0.3, kind: "assumed" }, changed: true });
    expect(comparison.assumptions.find(({ key }) => key === "currency")).toMatchObject({ older: "EUR", newer: "EUR", changed: false });
    expect(JSON.stringify(comparison).includes("winner")).toBe(false); // the facts, never a winner
  });

  it("refuses a comparison across scenarios or of a revision with itself", () => {
    const first = revision();
    const otherTrack = revision({ id: "rev-9", scenarioId: "landing-redesign" });
    expect(() => compareScenarioRevisions(first, otherTrack)).toThrow(/jamais deux scénarios différents/);
    expect(() => compareScenarioRevisions(first, first)).toThrow(/jamais une révision avec elle-même/);
  });

  it("reports a changed provenance or label as a declared difference, never reconciled silently", () => {
    const first = revision();
    const observed = revision({
      id: "rev-2",
      revision: 2,
      scenario: validateRoiScenario(scenarioInput({ baselineVisits: input(10000, "GA4 exporté, sessions de novembre.", "observed") }), "data-backed", "member-1", at()) as RoiScenario,
    });
    const comparison = compareScenarioRevisions(first, observed);
    expect(comparison.assumptions.find(({ key }) => key === "baselineVisits")).toMatchObject({
      older: { value: 10000, kind: "assumed" },
      newer: { value: 10000, provenance: "GA4 exporté, sessions de novembre.", kind: "observed" },
      changed: true, // same value, a different declared provenance is a declared difference
    });
  });

  it("builds a reproducible report from the immutable revision, with the disclaimer", () => {
    const saved = revision();
    const first = buildScenarioReport(saved);
    const second = buildScenarioReport(saved);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second)); // reproducible numbers, identically on every export
    expect(first).toMatchObject({ version: 1, kind: "report", disclaimer: ROI_REPORT_DISCLAIMER, note: ROI_REVISIONS_NOTE });
    expect(first.revision).toMatchObject({ id: "rev-1", scenarioId: "homepage-uplift", revision: 1, savedBy: "member-1" });
    expect(first.facts).toEqual({ currency: "EUR", horizonMonths: 1, roi: 3.8, paybackMonth: 1, netContribution: 1900, growthCost: 500, cumulativeInvestment: 500, cumulativeNet: 1900 });
    // the report carries the labeled display of G07.03 and the shared contract, never a second calculation
    const scenario = validateRoiScenario(scenarioInput(), "data-backed", "member-1", at());
    expect(first.display).toEqual(buildRoiDisplay(scenario, computeRoi(scenario)));
    expect(first.method).toContain("Contrat mensuel déclaré");
    expect(first.disclaimer).toContain("jamais une performance mesurée");
    expect(first.disclaimer).toContain("aucune amélioration n'est garantie");
  });
});
