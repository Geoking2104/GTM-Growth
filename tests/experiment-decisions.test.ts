import { describe, expect, it, vi } from "vitest";
import {
  EXPERIMENT_DECISIONS,
  EXPERIMENT_DECISIONS_NOTE,
  experimentDecisionSummary,
  projectMemory,
  validateExperimentDecision,
  type ExperimentDecision,
  type ProjectMemory,
} from "../src/console/experiment-decisions.js";
import { approveExperiment, checkExperimentAvailability, validateExperiment } from "../src/console/experiments.js";
import { validateMeasurementPlan, type MeasurementPlan } from "../src/console/experiment-measurement.js";
import type { JourneyEvent } from "../src/console/journey-events.js";

vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
const at = () => new Date().toISOString();
const events = (list: Array<{ occurredAt: string; kind: string }>) => list as unknown as JourneyEvent[];

const draftExperiment = () => validateExperiment({
  id: "exp-001", templateId: "product-page-content", label: "Page produit phare",
  objective: "Augmenter le trafic organique vers la page produit phare.",
  hypothesis: "Une fiche produit enrichie (faq, preuves, comparatif) augmente les visites organiques.",
  intervention: "Réécriture de la fiche produit avec FAQ et preuves, relire et publier.",
  baseline: "2 400 visites organiques/mois sur les 90 derniers jours (GSC, exported).",
  kpi: "Visites organiques hebdomadaires", owner: "marie", budget: 50000, budgetCurrency: "EUR",
  windowStart: "2026-11-01", windowEnd: "2026-12-31",
}, "user-1", at());

const approvedExperiment = () => {
  const draft = draftExperiment();
  const availability = checkExperimentAvailability(draft, events([{ occurredAt: "2026-12-01T00:00:00.000Z", kind: "landing" }]));
  return approveExperiment(draft, availability, "admin-1", "Fenêtre couverte par des événements datés.", at());
};

const planInput = (extra: Record<string, unknown> = {}) => ({
  id: "plan-001", experimentId: "exp-001", design: "ab", exposureSplit: 20,
  baselineRate: 0.1, mdeRate: 0.02, sampleSize: 8000,
  confounders: ["Saisonnalité des recherches", "Campagnes simultanées"],
  note: "Plan déclaré avant activation.", ...extra,
});

const decisionInput = (extra: Record<string, unknown> = {}) => ({
  id: "dec-001", experimentId: "exp-001", planId: "plan-001", decision: "retain",
  rationale: "La mesure encadrée par son incertitude confirme l'effet déclaré.",
  learning: "Une fiche produit enrichie augmente les visites organiques de la page phare.",
  ...extra,
});

const approvedPlan = (experiment = approvedExperiment()): MeasurementPlan =>
  validateMeasurementPlan(planInput(), experiment, "user-1", at());

describe("experiment decisions module (G06.04)", () => {
  it("validates a complete retain decision with its rationale and learning", () => {
    const decision: ExperimentDecision = validateExperimentDecision(decisionInput(), approvedExperiment(), approvedPlan(), "user-1", at());
    expect(decision).toMatchObject({
      id: "dec-001", experimentId: "exp-001", planId: "plan-001", decision: "retain",
      rationale: "La mesure encadrée par son incertitude confirme l'effet déclaré.",
      learning: "Une fiche produit enrichie augmente les visites organiques de la page phare.",
      decidedBy: "user-1", decidedAt: "2026-12-15T10:00:00.000Z",
    });
    expect(EXPERIMENT_DECISIONS_NOTE).toContain("experiment-decisions-v1");
  });

  it("refuses a draft experiment, incoherent references and an invented decision", () => {
    expect(() => validateExperimentDecision(decisionInput(), draftExperiment(), approvedPlan(), "user-1", at()))
      .toThrow(/Expérience non approuvée/); // only an approved experiment can be decided on
    const experiment = approvedExperiment();
    const plan = approvedPlan(experiment);
    expect(() => validateExperimentDecision(decisionInput({ experimentId: "exp-autre" }), experiment, plan, "user-1", at()))
      .toThrow(/Expérience incohérente/);
    expect(() => validateExperimentDecision(decisionInput({ planId: "plan-autre" }), experiment, plan, "user-1", at()))
      .toThrow(/Plan de mesure incohérent/);
    expect(() => validateExperimentDecision(decisionInput({ decision: "pivot" }), experiment, plan, "user-1", at()))
      .toThrow(/Décision requise/); // a decision is declared, never invented
  });

  it("requires a written rationale and learning, both bounded", () => {
    const experiment = approvedExperiment();
    const plan = approvedPlan(experiment);
    expect(() => validateExperimentDecision(decisionInput({ rationale: "   " }), experiment, plan, "user-1", at()))
      .toThrow(/Justification de décision requise/); // a decision without its reason is a silent default
    expect(() => validateExperimentDecision(decisionInput({ rationale: "x".repeat(601) }), experiment, plan, "user-1", at()))
      .toThrow(/600 caractères au maximum/);
    expect(() => validateExperimentDecision(decisionInput({ learning: "" }), experiment, plan, "user-1", at()))
      .toThrow(/Apprentissage requis pour la mémoire projet/);
    expect(() => validateExperimentDecision(decisionInput({ learning: "y".repeat(601) }), experiment, plan, "user-1", at()))
      .toThrow(/600 caractères au maximum/);
  });

  it("requires a decided-by principal and an ISO UTC timestamp", () => {
    const experiment = approvedExperiment();
    const plan = approvedPlan(experiment);
    expect(() => validateExperimentDecision(decisionInput(), experiment, plan, "  ", at()))
      .toThrow(/Décideur requis/); // a decision is signed, never anonymous
    expect(() => validateExperimentDecision(decisionInput(), experiment, plan, "user-1", "2026-12-15T10:00:00.000+01:00"))
      .toThrow(/Horodatage ISO \(UTC\) requis/);
    expect(() => validateExperimentDecision(decisionInput(), experiment, plan, "user-1", "not-a-date"))
      .toThrow(/Horodatage ISO \(UTC\) requis/);
  });

  it("refuses a measurement plan that belongs to another experiment", () => {
    const experiment = approvedExperiment();
    const foreign = { ...approvedPlan(experiment), experimentId: "exp-autre" } as MeasurementPlan;
    expect(() => validateExperimentDecision(decisionInput(), experiment, foreign, "user-1", at()))
      .toThrow(/Expérience incohérente avec le plan de mesure/); // the decision refers to the plan that carried the measured result
  });

  it("accepts every declared decision kind, exactly those four", () => {
    const experiment = approvedExperiment();
    const plan = approvedPlan(experiment);
    for (const kind of EXPERIMENT_DECISIONS) {
      const decision = validateExperimentDecision(decisionInput({ decision: kind }), experiment, plan, "user-1", at());
      expect(decision.decision).toBe(kind);
    }
    expect(EXPERIMENT_DECISIONS).toEqual(["retain", "revise", "stop", "roll-back"]);
  });

  it("summarizes by decision and never a success rate", () => {
    const empty = experimentDecisionSummary([]);
    expect(empty).toEqual({ version: 1, decisions: 0, byDecision: { retain: 0, revise: 0, stop: 0, "roll-back": 0 } });
    const experiment = approvedExperiment();
    const plan = approvedPlan(experiment);
    const decisions = [
      validateExperimentDecision(decisionInput(), experiment, plan, "user-1", at()),
      validateExperimentDecision(decisionInput({ id: "dec-002" }), experiment, plan, "user-1", at()),
      validateExperimentDecision(decisionInput({ id: "dec-003", decision: "stop" }), experiment, plan, "user-1", at()),
    ];
    const summary = experimentDecisionSummary(decisions);
    expect(summary).toEqual({ version: 1, decisions: 3, byDecision: { retain: 2, revise: 0, stop: 1, "roll-back": 0 } });
    expect(JSON.stringify(summary).includes("rate")).toBe(false); // never a success rate
  });

  it("builds a project memory faithful to the recorded decisions", () => {
    const experiment = approvedExperiment();
    const plan = approvedPlan(experiment);
    const decision = validateExperimentDecision(decisionInput({ decision: "revise" }), experiment, plan, "user-1", at());
    const memory: ProjectMemory = projectMemory([decision]);
    expect(memory).toEqual({
      version: 1,
      entries: [{
        id: "dec-001", experimentId: "exp-001", planId: "plan-001", decision: "revise",
        learning: "Une fiche produit enrichie augmente les visites organiques de la page phare.",
        decidedAt: "2026-12-15T10:00:00.000Z",
      }],
    });
    expect(memory.entries[0]).not.toHaveProperty("rationale"); // the memory carries the learning, not the full rationale
    expect(EXPERIMENT_DECISIONS_NOTE).toContain("mémoire projet"); // subsequent recommendations refer to it
  });
});
