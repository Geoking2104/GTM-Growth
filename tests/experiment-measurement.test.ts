import { describe, expect, it, vi } from "vitest";
import {
  EXPERIMENT_DESIGNS,
  EXPERIMENT_MEASUREMENT_NOTE,
  measurementSummary,
  requiredSampleSize,
  validateMeasurementPlan,
  validateMeasurementResult,
  type MeasurementPlan,
  type MeasurementResult,
} from "../src/console/experiment-measurement.js";
import { approveExperiment, checkExperimentAvailability, validateExperiment } from "../src/console/experiments.js";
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

const resultInput = (extra: Record<string, unknown> = {}) => ({
  id: "res-001", planId: "plan-001", observed: 0.115, ciLower: 0.105, ciUpper: 0.125,
  windowStart: "2026-11-02", windowEnd: "2026-12-30",
  note: "Observation rapportée avec ses bornes.", ...extra,
});

describe("experiment measurement module (G06.03)", () => {
  it("validates a complete A/B plan against an approved experiment, KPI from the experiment", () => {
    const plan: MeasurementPlan = validateMeasurementPlan(planInput(), approvedExperiment(), "user-1", at());
    expect(plan).toMatchObject({
      id: "plan-001", experimentId: "exp-001", design: "ab",
      kpi: "Visites organiques hebdomadaires",
      exposureSplit: 20, baselineRate: 0.1, mdeRate: 0.02, sampleSize: 8000,
      requiredPerGroup: 3841, requiredTotal: 7682, sampleSizeAdequate: true,
      confounders: ["Saisonnalité des recherches", "Campagnes simultanées"],
      createdBy: "user-1", createdAt: "2026-12-15T10:00:00.000Z",
    });
    expect(EXPERIMENT_MEASUREMENT_NOTE).toContain("experiment-measurement-v1");
  });

  it("refuses a draft or incoherent experiment and an invented design", () => {
    expect(() => validateMeasurementPlan(planInput(), draftExperiment(), "user-1", at()))
      .toThrow(/Expérience non approuvée/); // only an approved experiment can be measured
    const experiment = approvedExperiment();
    expect(() => validateMeasurementPlan(planInput({ experimentId: "exp-autre" }), experiment, "user-1", at()))
      .toThrow(/Expérience incohérente/);
    expect(() => validateMeasurementPlan(planInput({ design: "time-series" }), experiment, "user-1", at()))
      .toThrow(/Dessin de mesure requis/); // a design is declared, never invented
    expect(() => validateMeasurementPlan(planInput({ sampleSize: 0 }), experiment, "user-1", at()))
      .toThrow(/Taille d'échantillon déclarée requise/);
  });

  it("applies exposure split discipline per design", () => {
    const experiment = approvedExperiment();
    expect(() => validateMeasurementPlan(planInput({ design: "before-after" }), experiment, "user-1", at()))
      .toThrow(/ne déclare pas de répartition d/); // before/after declares no split, an incoherent one is refused
    const beforeAfter = validateMeasurementPlan(planInput({ design: "before-after", exposureSplit: undefined }), experiment, "user-1", at());
    expect(beforeAfter.exposureSplit).toBeNull();
    expect(beforeAfter.design).toBe("before-after");
    expect(() => validateMeasurementPlan(planInput({ design: "holdout", exposureSplit: undefined }), experiment, "user-1", at()))
      .toThrow(/exposition requise pour un dessin holdout/); // holdout declares how much is exposed
    expect(() => validateMeasurementPlan(planInput({ exposureSplit: 0 }), experiment, "user-1", at()))
      .toThrow(/exposition requise pour un dessin holdout/);
    expect(() => validateMeasurementPlan(planInput({ exposureSplit: 100 }), experiment, "user-1", at()))
      .toThrow(/exposition requise pour un dessin holdout/);
  });

  it("computes the required sample size, never guesses it", () => {
    const required = requiredSampleSize(0.1, 0.02);
    expect(required).toMatchObject({ version: 1, perGroup: 3841, total: 7682 });
    expect(required.method).toContain("approximation normale à deux proportions"); // the method is carried with the answer
    const negative = requiredSampleSize(0.05, -0.01);
    expect(negative).toMatchObject({ perGroup: 6745, total: 13490 }); // a negative effect is just a direction
    expect(() => requiredSampleSize(0, 0.02)).toThrow(/Taux de base requis/);
    expect(() => requiredSampleSize(1, -0.02)).toThrow(/Taux de base requis/);
    expect(() => requiredSampleSize(0.5, 0)).toThrow(/Effet minimal détectable requis/);
    expect(() => requiredSampleSize(0.95, 0.1)).toThrow(/Taux résultant invalide/);
  });

  it("requires declared, bounded confounders", () => {
    const experiment = approvedExperiment();
    expect(() => validateMeasurementPlan(planInput({ confounders: [] }), experiment, "user-1", at()))
      .toThrow(/facteur de confusion déclaré requis/); // an unexplained comparison is never honest
    expect(() => validateMeasurementPlan(planInput({ confounders: ["   ", ""] }), experiment, "user-1", at()))
      .toThrow(/facteur de confusion déclaré requis/);
    expect(() => validateMeasurementPlan(planInput({ confounders: Array.from({ length: 21 }, (_, i) => `confounder-${i}`) }), experiment, "user-1", at()))
      .toThrow(/facteur de confusion déclaré requis/);
    const twenty = validateMeasurementPlan(planInput({ confounders: Array.from({ length: 20 }, (_, i) => `confounder-${i}`) }), experiment, "user-1", at());
    expect(twenty.confounders).toHaveLength(20);
  });

  it("validates an observed result with uncertainty inside the experiment window", () => {
    const experiment = approvedExperiment();
    const plan = validateMeasurementPlan(planInput(), experiment, "user-1", at());
    const result: MeasurementResult = validateMeasurementResult(resultInput(), plan, experiment, "user-1", at());
    expect(result).toMatchObject({
      id: "res-001", planId: "plan-001", experimentId: "exp-001", design: "ab",
      observed: 0.115, ciLower: 0.105, ciUpper: 0.125,
      windowStart: "2026-11-02", windowEnd: "2026-12-30",
      reportedBy: "user-1", reportedAt: "2026-12-15T10:00:00.000Z",
    });
  });

  it("refuses an incoherent result: interval, window, plan", () => {
    const experiment = approvedExperiment();
    const plan = validateMeasurementPlan(planInput(), experiment, "user-1", at());
    expect(() => validateMeasurementResult(resultInput({ id: "res-002", observed: 0.1, ciLower: 0.2, ciUpper: 0.3 }), plan, experiment, "user-1", at()))
      .toThrow(/intervalle d'incertitude déclaré doit encadrer/); // the bounds must bracket the observed value
    expect(() => validateMeasurementResult(resultInput({ id: "res-003", windowStart: "2026-10-01" }), plan, experiment, "user-1", at()))
      .toThrow(/fenêtre d'observation doit être comprise/); // never outside the experiment's declared window
    expect(() => validateMeasurementResult(resultInput({ id: "res-004", planId: "plan-autre" }), plan, experiment, "user-1", at()))
      .toThrow(/Plan de mesure incohérent/);
  });

  it("summarizes every design and never a success rate", () => {
    const empty = measurementSummary([], []);
    expect(empty).toEqual({ version: 1, plans: 0, byDesign: { "before-after": 0, holdout: 0, ab: 0 }, adequatePlans: 0, results: 0 });
    const experiment = approvedExperiment();
    const abPlan = validateMeasurementPlan(planInput({ sampleSize: 7682 }), experiment, "user-1", at());
    const holdout = validateMeasurementPlan(planInput({ id: "plan-002", design: "holdout", exposureSplit: 80, sampleSize: 100 }), experiment, "user-1", at());
    const result = validateMeasurementResult(resultInput(), abPlan, experiment, "user-1", at());
    const summary = measurementSummary([abPlan, holdout], [result]);
    expect(summary).toEqual({ version: 1, plans: 2, byDesign: { "before-after": 0, holdout: 1, ab: 1 }, adequatePlans: 1, results: 1 });
    expect(EXPERIMENT_DESIGNS).toEqual(["before-after", "holdout", "ab"]); // every design is always present
    expect(EXPERIMENT_MEASUREMENT_NOTE).toContain("jamais masquée");
  });
});
