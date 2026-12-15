import { describe, expect, it, vi } from "vitest";
import {
  EXPERIMENT_INTERVENTIONS_NOTE,
  attachExperimentInterventionReceipt,
  experimentInterventionSummary,
  nextExperimentInterventionVersion,
  validateExperimentIntervention,
  type ExperimentIntervention,
} from "../src/console/experiment-interventions.js";
import { approveExperiment, checkExperimentAvailability, validateExperiment } from "../src/console/experiments.js";
import type { JourneyEvent } from "../src/console/journey-events.js";
import { fromCampaignAction, type UnifiedAction } from "../src/actions/model.js";

vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
const at = () => new Date().toISOString();
const events = (list: Array<{ occurredAt: string; kind: string }>) => list as unknown as JourneyEvent[];

const draftExperiment = () => validateExperiment({
  id: "exp-001", templateId: "cta-conversion", label: "CTA page tarifs",
  objective: "Augmenter les conversions de la page tarifs.",
  hypothesis: "Un CTA reformulé augmente le taux de clic.",
  intervention: "Réécriture du CTA, relire et publier.",
  baseline: "3,1 % de clics sur 30 jours (export).",
  kpi: "Taux de clic du CTA", owner: "marie", budget: 0, budgetCurrency: "EUR",
  windowStart: "2026-10-01", windowEnd: "2026-12-31",
}, "user-1", at());

const approvedExperiment = () => {
  const draft = draftExperiment();
  const availability = checkExperimentAvailability(draft, events([{ occurredAt: "2026-11-01T08:00:00.000Z", kind: "landing" }]));
  return approveExperiment(draft, availability, "admin-1", "Fenêtre couverte par des événements datés.", at());
};

const campaignAction = (): UnifiedAction => {
  const action = fromCampaignAction({ id: "plan-001", version: 3 }, { id: "n1", title: "Publier la page tarifs", channel: "seo", owner: "Camille", status: "todo" }, []);
  if (!action) throw new Error("fixture action");
  return action;
};

const interventionInput = (extra: Record<string, unknown> = {}) => ({
  id: "itv-001", experimentId: "exp-001", actionId: campaignAction().id,
  change: "Reformulation du CTA en benefit-first, relue par Marie.",
  cohort: "Visiteurs de la page tarifs depuis la recherche organique.",
  reviewedBy: "reviewer-1", ...extra,
});

describe("experiment interventions module (G06.02)", () => {
  it("validates a complete intervention against an approved experiment and an existing unified action", () => {
    const intervention: ExperimentIntervention = validateExperimentIntervention(interventionInput(), approvedExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 1);
    expect(intervention).toMatchObject({
      id: "itv-001", experimentId: "exp-001", actionId: campaignAction().id,
      planId: "plan-001", version: 1,
      change: "Reformulation du CTA en benefit-first, relue par Marie.",
      cohort: "Visiteurs de la page tarifs depuis la recherche organique.",
      reviewedBy: "reviewer-1", reviewedAt: "2026-12-15T10:00:00.000Z",
      receipt: null, receiptDeclaredAt: null,
      createdBy: "user-1", createdAt: "2026-12-15T10:00:00.000Z",
    });
    /** The plan always comes from the action itself, never from the client. */
    const forged = interventionInput({ planId: "plan-invented" });
    const fromAction = validateExperimentIntervention(forged, approvedExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 1);
    expect(fromAction.planId).toBe("plan-001");
  });

  it("refuses a draft experiment and incoherent experiment or action", () => {
    expect(() => validateExperimentIntervention(interventionInput(), draftExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 1)).toThrow(/Expérience non approuvée/);
    expect(() => validateExperimentIntervention(interventionInput({ experimentId: "exp-other" }), approvedExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 1)).toThrow(/Expérience incohérente/);
    expect(() => validateExperimentIntervention(interventionInput({ actionId: "act-0123456789abcdef" }), approvedExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 1)).toThrow(/Action unifiée incohérente/);
    expect(() => validateExperimentIntervention(interventionInput({ actionId: "not-an-action" }), approvedExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 1)).toThrow(/Action unifiée incohérente/);
  });

  it("requires the reviewed change, the affected cohort and the reviewer", () => {
    for (const body of [interventionInput({ change: "" }), interventionInput({ cohort: "   " }), interventionInput({ id: "bad id!" })]) {
      expect(() => validateExperimentIntervention(body, approvedExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 1)).toThrow();
    }
    expect(() => validateExperimentIntervention(interventionInput(), approvedExperiment(), campaignAction(), "  ", "user-1", at(), 1)).toThrow(/Relecteur requis/);
  });

  it("bounds the declared texts and validates the version", () => {
    expect(() => validateExperimentIntervention(interventionInput({ change: "x".repeat(1001) }), approvedExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 1)).toThrow(/Changement relu requis/);
    expect(() => validateExperimentIntervention(interventionInput({ cohort: "x".repeat(301) }), approvedExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 1)).toThrow(/Cohorte affectée requise/);
    expect(() => validateExperimentIntervention(interventionInput(), approvedExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 0)).toThrow(/Version d'intervention requise/);
    const bounded = validateExperimentIntervention(interventionInput({ note: "n".repeat(600) }), approvedExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 1);
    expect(bounded.note).toHaveLength(500);
  });

  it("increments the version per (experiment, action) pair", () => {
    const action = campaignAction();
    const other = fromCampaignAction({ id: "plan-002", version: 1 }, { id: "n9", title: "Autre action", channel: "content", owner: "Nour", status: "todo" }, []);
    if (!other) throw new Error("fixture action");
    const base = validateExperimentIntervention(interventionInput(), approvedExperiment(), action, "reviewer-1", "user-1", at(), 4);
    const samePair = validateExperimentIntervention(interventionInput({ id: "itv-002" }), approvedExperiment(), action, "reviewer-1", "user-1", at(), 7);
    const otherPair = validateExperimentIntervention(interventionInput({ id: "itv-003", actionId: other.id }), approvedExperiment(), other, "reviewer-1", "user-1", at(), 2);
    expect(nextExperimentInterventionVersion([base, samePair, otherPair], "exp-001", action.id)).toBe(8);
    expect(nextExperimentInterventionVersion([base, samePair, otherPair], "exp-001", other.id)).toBe(3);
    expect(nextExperimentInterventionVersion([base, samePair, otherPair], "exp-other", action.id)).toBe(1);
    expect(nextExperimentInterventionVersion([], "exp-001", action.id)).toBe(1);
  });

  it("attaches the execution receipt once, never replacing it", () => {
    const intervention = validateExperimentIntervention(interventionInput(), approvedExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 1);
    const withReceipt = attachExperimentInterventionReceipt(intervention, "Exécuté le 14/12, ticket OPS-123.", at());
    expect(withReceipt).toMatchObject({ receipt: "Exécuté le 14/12, ticket OPS-123.", receiptDeclaredAt: "2026-12-15T10:00:00.000Z" });
    expect(() => attachExperimentInterventionReceipt(withReceipt, "Autre reçu.", at())).toThrow(/déjà déclaré/);
    expect(() => attachExperimentInterventionReceipt(intervention, "   ", at())).toThrow(/Reçu d'exécution requis/);
  });

  it("summarizes interventions, linked pairs and receipts", () => {
    const action = campaignAction();
    const a1 = validateExperimentIntervention(interventionInput(), approvedExperiment(), action, "reviewer-1", "user-1", at(), 1);
    const a2 = validateExperimentIntervention(interventionInput({ id: "itv-002" }), approvedExperiment(), action, "reviewer-1", "user-1", at(), 2);
    const withReceipt = { ...a2, receipt: "Exécuté.", receiptDeclaredAt: at() };
    expect(experimentInterventionSummary([a1, withReceipt])).toEqual({ version: 1, interventions: 2, pairs: 1, withReceipt: 1 });
    expect(experimentInterventionSummary([])).toEqual({ version: 1, interventions: 0, pairs: 0, withReceipt: 0 });
  });

  it("accepts an optional receipt at save time, stamped once", () => {
    const intervention = validateExperimentIntervention(interventionInput({ receipt: "Exécuté le 14/12, ticket OPS-123." }), approvedExperiment(), campaignAction(), "reviewer-1", "user-1", at(), 1);
    expect(intervention).toMatchObject({ receipt: "Exécuté le 14/12, ticket OPS-123.", receiptDeclaredAt: "2026-12-15T10:00:00.000Z" });
    expect(intervention.receiptDeclaredAt).toBe(intervention.createdAt);
    expect(EXPERIMENT_INTERVENTIONS_NOTE).toContain("experiment-interventions-v1");
  });
});
