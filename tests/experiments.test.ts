import { describe, expect, it, vi } from "vitest";
import {
  EXPERIMENTS_NOTE,
  EXPERIMENT_TEMPLATES,
  approveExperiment,
  checkExperimentAvailability,
  experimentSummary,
  validateExperiment,
  type Experiment,
  type ExperimentAvailability,
} from "../src/console/experiments.js";
import type { JourneyEvent } from "../src/console/journey-events.js";

vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
const at = () => new Date().toISOString();

const draftInput = (extra: Record<string, unknown> = {}) => ({
  id: "exp-001",
  templateId: "product-page-content",
  label: "Page produit phare",
  objective: "Augmenter le trafic organique vers la page produit phare.",
  hypothesis: "Une fiche produit enrichie (faq, preuves, comparatif) augmente les visites organiques.",
  intervention: "Réécriture de la fiche produit avec FAQ et preuves, relire et publier.",
  baseline: "2 400 visites organiques/mois sur les 90 derniers jours (GSC, exported).",
  kpi: "Visites organiques hebdomadaires",
  owner: "marie",
  budget: 50000,
  budgetCurrency: "EUR",
  windowStart: "2026-10-01",
  windowEnd: "2026-12-31",
  note: "Expérience pilote",
  ...extra,
});
const events = (list: Array<{ occurredAt: string; kind: string }>) => list as unknown as JourneyEvent[];

describe("experiments module (G06.01)", () => {
  it("validates a complete draft experiment fail-closed", () => {
    const experiment: Experiment = validateExperiment(draftInput(), "user-1", at());
    expect(experiment).toMatchObject({ id: "exp-001", templateId: "product-page-content", status: "draft", owner: "marie", budget: 50000, budgetCurrency: "EUR", windowStart: "2026-10-01", windowEnd: "2026-12-31", createdBy: "user-1", createdAt: "2026-12-15T10:00:00.000Z" });
    expect(experiment.availability).toBeNull(); // availability is checked, never presumed
    expect(experiment.approvedBy).toBeNull();
    expect(experiment.approvalRationale).toBeNull();
  });

  it("refuses each missing required field", () => {
    for (const field of ["templateId", "label", "objective", "hypothesis", "intervention", "baseline", "kpi", "owner", "budget", "budgetCurrency", "windowStart", "windowEnd"]) {
      const input = draftInput();
      delete input[field];
      expect(() => validateExperiment(input, "user-1", at())).toThrow();
    }
  });

  it("validates the measurement window and the declared template", () => {
    expect(() => validateExperiment(draftInput({ windowEnd: "2026-10-01" }), "user-1", at())).toThrow(/La fenêtre de mesure doit finir après son début/);
    expect(() => validateExperiment(draftInput({ windowStart: "2026-01-01", windowEnd: "2027-03-01" }), "user-1", at())).toThrow(/Fenêtre de mesure trop longue/);
    expect(() => validateExperiment(draftInput({ windowEnd: "2026-02-30" }), "user-1", at())).toThrow(/Fin de fenêtre de mesure requise/); // a real calendar date, never an invented one
    expect(() => validateExperiment(draftInput({ templateId: "invented-template" }), "user-1", at())).toThrow(/Modèle d’expérience requis/); // never a silent default
  });

  it("bounds the budget and the currency", () => {
    expect(() => validateExperiment(draftInput({ budget: -1 }), "user-1", at())).toThrow();
    expect(() => validateExperiment(draftInput({ budget: 1.5 }), "user-1", at())).toThrow();
    expect(() => validateExperiment(draftInput({ budget: 1_000_000_000_001 }), "user-1", at())).toThrow();
    expect(() => validateExperiment(draftInput({ budgetCurrency: "eur" }), "user-1", at())).toThrow(/Devise de budget requise/);
    expect(validateExperiment(draftInput({ budget: 0 }), "user-1", at()).budget).toBe(0); // a zero-cost experiment is explicit, not missing
  });

  it("reports baseline data availability without presumption", () => {
    const experiment = validateExperiment(draftInput(), "user-1", at());
    const availability: ExperimentAvailability = checkExperimentAvailability(experiment, events([
      { occurredAt: "2026-10-02T08:00:00.000Z", kind: "landing" },
      { occurredAt: "2026-11-20T08:00:00.000Z", kind: "purchase" },
      { occurredAt: "2027-01-05T08:00:00.000Z", kind: "landing" }, // outside the window, never counted
    ]));
    expect(availability).toMatchObject({ version: 1, windowStart: "2026-10-01", windowEnd: "2026-12-31", eventsInWindow: 2, kindsPresent: ["landing", "purchase"], firstEventAt: "2026-10-02T08:00:00.000Z", lastEventAt: "2026-11-20T08:00:00.000Z", available: true });
    const empty = checkExperimentAvailability(experiment, []);
    expect(empty).toMatchObject({ eventsInWindow: 0, available: false, firstEventAt: null, lastEventAt: null }); // an empty window says zero, not unknown
  });

  it("approves a draft only with available data and a rationale", () => {
    const experiment = validateExperiment(draftInput(), "user-1", at());
    const unavailable = checkExperimentAvailability(experiment, []);
    expect(() => approveExperiment(experiment, unavailable, "admin-1", "Données suffisantes.", at())).toThrow(/Données de référence indisponibles/);
    const availability = checkExperimentAvailability(experiment, events([{ occurredAt: "2026-11-01T08:00:00.000Z", kind: "landing" }]));
    expect(() => approveExperiment(experiment, availability, "admin-1", "   ", at())).toThrow(/Justification d’approbation requise/);
    const approved = approveExperiment(experiment, availability, "admin-1", "Fenêtre couverte par des événements datés.", at());
    expect(approved).toMatchObject({ status: "approved", approvedBy: "admin-1", approvedAt: "2026-12-15T10:00:00.000Z", approvalRationale: "Fenêtre couverte par des événements datés." });
    expect(approved.availability).toEqual(availability); // the approval records the availability it was granted on
  });

  it("refuses an incoherent or repeated approval", () => {
    const experiment = validateExperiment(draftInput(), "user-1", at());
    const availability = checkExperimentAvailability(experiment, events([{ occurredAt: "2026-11-01T08:00:00.000Z", kind: "landing" }]));
    const foreign: ExperimentAvailability = { ...availability, windowEnd: "2026-12-30" };
    expect(() => approveExperiment(experiment, foreign, "admin-1", "Raison.", at())).toThrow(/Disponibilité incohérente/);
    const approved = approveExperiment(experiment, availability, "admin-1", "Raison.", at());
    expect(() => approveExperiment(approved, availability, "admin-1", "Encore.", at())).toThrow(/déjà approuvée/); // one approval per draft
  });

  it("summarizes with every status and template always present", () => {
    const draft = validateExperiment(draftInput(), "user-1", at());
    const availability = checkExperimentAvailability(draft, events([{ occurredAt: "2026-11-01T08:00:00.000Z", kind: "landing" }]));
    const approved = approveExperiment(draft, availability, "admin-1", "Raison.", at());
    const summary = experimentSummary([draft, approved]);
    expect(summary).toMatchObject({ version: 1, experiments: 2, byStatus: { draft: 1, approved: 1 } });
    for (const template of EXPERIMENT_TEMPLATES) expect(summary.byTemplate[template.id]).toBeGreaterThanOrEqual(0);
    expect(summary.byTemplate["product-page-content"]).toBe(2);
    expect(EXPERIMENTS_NOTE).toContain("experiments-v1"); // the versioned schema note is carried everywhere
  });
});
