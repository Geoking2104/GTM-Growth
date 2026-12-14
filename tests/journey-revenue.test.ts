import { describe, expect, it } from "vitest";
import type { JourneyEvent, JourneyEventSource } from "../src/console/journey-events.js";
import {
  JOURNEY_REVENUE_VERSION,
  buildRevenueReport,
  validateRevenueAdjustment,
  validateRevenuePolicy,
  validateRevenueWindow,
  type RevenueAdjustment,
  type RevenuePolicy,
} from "../src/console/journey-revenue.js";

const event = (extra: Partial<JourneyEvent> = {}): JourneyEvent => ({
  id: "evt-1", sourceId: "src-web-1", kind: "landing", contactKey: "contact-1", pageUrl: null,
  occurredAt: "2026-12-03T09:00:00.000Z", consentRef: "consent-1", dedupKey: null, amount: null,
  detail: "Observé.", importedBy: "owner-1", importedAt: "2026-12-03T10:00:00.000Z", ...extra,
});
const purchase = (extra: Partial<JourneyEvent> = {}): JourneyEvent => event({
  id: "evt-buy-1", kind: "purchase", amount: { currency: "EUR", minorUnits: 4900 },
  occurredAt: "2026-12-10T09:00:00.000Z", ...extra,
});
const policy = (extra: Partial<RevenuePolicy> = {}): RevenuePolicy => ({
  id: "pol-1", label: "Première source du contact", model: "contact-first-source", note: "",
  declaredBy: "owner-1", declaredAt: "2026-12-10T00:00:00.000Z", ...extra,
});
const adjustment = (extra: Partial<RevenueAdjustment> = {}): RevenueAdjustment => ({
  id: "adj-1", kind: "refund", purchaseEventId: "evt-buy-1", currency: "EUR", minorUnits: 900,
  declaredBy: "owner-1", declaredAt: "2026-12-11T00:00:00.000Z", note: "", ...extra,
});
const source = (extra: Partial<JourneyEventSource> = {}): JourneyEventSource => ({
  id: "src-web-1", channel: "web", label: "Site vitrine (parcours)", authorizedBy: "owner-1",
  authorizedAt: "2026-11-01T00:00:00.000Z", note: "", ...extra,
});
const at = "2026-12-14T00:00:00.000Z";
const window = { from: "2026-12-01T00:00:00.000Z", to: "2026-12-14T00:00:00.000Z" };

describe("journey revenue module (G05.05)", () => {
  it("validates an attribution policy fail-closed, never a silent default", () => {
    const saved = validateRevenuePolicy({ id: "pol-1", label: "Première source du contact", model: "contact-first-source" }, "owner-1", at);
    expect(saved).toMatchObject({ id: "pol-1", label: "Première source du contact", model: "contact-first-source", declaredBy: "owner-1", declaredAt: at });
    expect(() => validateRevenuePolicy({ id: "pol-x", label: "L", model: "last-click" }, "owner-1", at)).toThrow(/Modèle d'attribution requis/);
    expect(() => validateRevenuePolicy({ id: "pol-x", label: "", model: "purchase-source" }, "owner-1", at)).toThrow(/Libellé de politique requis/);
    expect(() => validateRevenuePolicy({ id: "pol x", label: "L", model: "purchase-source" }, "owner-1", at)).toThrow(/Identifiant de politique requis/);
    expect(() => validateRevenuePolicy({ id: "pol-x", label: "L", model: "purchase-source" }, "", at)).toThrow(/Déclarant requis/);
  });

  it("validates refunds and cancellations bounded by their purchase", () => {
    const buy = purchase();
    const saved = validateRevenueAdjustment({ id: "adj-1", kind: "refund", purchaseEventId: "evt-buy-1", currency: "EUR", minorUnits: 900 }, buy, [], "owner-1", at);
    expect(saved).toMatchObject({ id: "adj-1", kind: "refund", purchaseEventId: "evt-buy-1", currency: "EUR", minorUnits: 900, declaredBy: "owner-1" });
    expect(() => validateRevenueAdjustment({ id: "adj-x", kind: "rebate", purchaseEventId: "evt-buy-1", currency: "EUR", minorUnits: 100 }, buy, [], "owner-1", at)).toThrow(/Type d'ajustement requis/);
    expect(() => validateRevenueAdjustment({ id: "adj-x", kind: "refund", purchaseEventId: "evt-other", currency: "EUR", minorUnits: 100 }, buy, [], "owner-1", at)).toThrow(/Ajustement incohérent/);
    expect(() => validateRevenueAdjustment({ id: "adj-x", kind: "refund", purchaseEventId: "evt-1", currency: "EUR", minorUnits: 100 }, event({ id: "evt-1" }), [], "owner-1", at)).toThrow(/Ajustement autorisé uniquement/);
    expect(() => validateRevenueAdjustment({ id: "adj-x", kind: "refund", purchaseEventId: "evt-buy-1", currency: "USD", minorUnits: 100 }, buy, [], "owner-1", at)).toThrow(/Devise d'ajustement incohérente/);
    expect(() => validateRevenueAdjustment({ id: "adj-x", kind: "refund", purchaseEventId: "evt-buy-1", currency: "EUR", minorUnits: 5000 }, buy, [], "owner-1", at)).toThrow(/Remboursement supérieur/);
    expect(() => validateRevenueAdjustment({ id: "adj-x", kind: "cancellation", purchaseEventId: "evt-buy-1", currency: "EUR", minorUnits: 900 }, buy, [], "owner-1", at)).toThrow(/annulation doit reprendre exactement/);
    expect(validateRevenueAdjustment({ id: "adj-x", kind: "cancellation", purchaseEventId: "evt-buy-1", currency: "EUR", minorUnits: 4900 }, buy, [], "owner-1", at)).toMatchObject({ kind: "cancellation", minorUnits: 4900 });
    expect(() => validateRevenueAdjustment({ id: "adj-x", kind: "refund", purchaseEventId: "evt-buy-1", currency: "EUR", minorUnits: 0 }, buy, [], "owner-1", at)).toThrow(/Montant d'ajustement requis/);
    expect(() => validateRevenueAdjustment({ id: "adj-2", kind: "refund", purchaseEventId: "evt-buy-1", currency: "EUR", minorUnits: 901 }, buy, [adjustment({ id: "adj-0", minorUnits: 4000 })], "owner-1", at)).toThrow(/Le total des ajustements dépasse/);
    // re-declaring the same id is a correction in place, not a new subtraction
    expect(validateRevenueAdjustment({ id: "adj-1", kind: "refund", purchaseEventId: "evt-buy-1", currency: "EUR", minorUnits: 400 }, buy, [adjustment({ minorUnits: 4000 })], "owner-1", at)).toMatchObject({ id: "adj-1", minorUnits: 400 });
  });

  it("computes currency-aware totals, never summed across currencies", () => {
    const events = [
      purchase({ id: "evt-buy-1", contactKey: "contact-1", occurredAt: "2026-12-10T09:00:00.000Z" }),
      purchase({ id: "evt-buy-2", contactKey: "contact-2", amount: { currency: "EUR", minorUnits: 100 }, occurredAt: "2026-12-11T09:00:00.000Z" }),
      purchase({ id: "evt-buy-3", contactKey: "contact-3", amount: { currency: "USD", minorUnits: 500 }, occurredAt: "2026-12-12T09:00:00.000Z" }),
      event({ id: "evt-form", kind: "form" }),
    ];
    const report = buildRevenueReport(policy({ model: "purchase-source" }), [source()], events, [], window, at);
    expect(report.totals).toEqual([
      { currency: "EUR", purchases: 2, grossMinorUnits: 5000, refunds: 0, refundMinorUnits: 0, cancellations: 0, cancellationMinorUnits: 0, netMinorUnits: 5000 },
      { currency: "USD", purchases: 1, grossMinorUnits: 500, refunds: 0, refundMinorUnits: 0, cancellations: 0, cancellationMinorUnits: 0, netMinorUnits: 500 },
    ]);
    expect(report.totals[0].netMinorUnits).toBe(5000); // never 5500: EUR is never summed with USD
  });

  it("applies explicit refunds and cancellations to the net per currency", () => {
    const events = [
      purchase({ id: "evt-buy-1", contactKey: "contact-1" }),
      purchase({ id: "evt-buy-2", contactKey: "contact-2", amount: { currency: "EUR", minorUnits: 100 }, occurredAt: "2026-12-11T09:00:00.000Z" }),
    ];
    const adjustments = [
      adjustment({ id: "adj-1", kind: "refund", purchaseEventId: "evt-buy-1", minorUnits: 900 }),
      adjustment({ id: "adj-2", kind: "cancellation", purchaseEventId: "evt-buy-2", minorUnits: 100 }),
    ];
    const report = buildRevenueReport(policy({ model: "purchase-source" }), [source()], events, adjustments, window, at);
    expect(report.totals).toEqual([
      { currency: "EUR", purchases: 2, grossMinorUnits: 5000, refunds: 1, refundMinorUnits: 900, cancellations: 1, cancellationMinorUnits: 100, netMinorUnits: 4000 },
    ]);
  });

  it("honors explicit date windows and reports truncation", () => {
    const events = [
      purchase({ id: "evt-old", contactKey: "contact-2", amount: { currency: "EUR", minorUnits: 999 }, occurredAt: "2026-10-01T09:00:00.000Z" }),
      purchase({ id: "evt-buy-1", contactKey: "contact-1" }),
      event({ id: "evt-landing", occurredAt: "2026-12-05T09:00:00.000Z" }),
    ];
    const report = buildRevenueReport(policy({ model: "purchase-source" }), [source()], events, [], window, at);
    expect(report.coverage).toMatchObject({ eventsTotal: 3, purchasesTotal: 2, purchasesInWindow: 1, purchasesOutOfWindow: 1, windowTruncated: false, oldestEventAt: "2026-10-01T09:00:00.000Z" });
    expect(report.totals).toEqual([{ currency: "EUR", purchases: 1, grossMinorUnits: 4900, refunds: 0, refundMinorUnits: 0, cancellations: 0, cancellationMinorUnits: 0, netMinorUnits: 4900 }]);
    // The stored history starts after the window start: the window may be truncated, and that is shown.
    const truncated = buildRevenueReport(policy({ model: "purchase-source" }), [source()], [events[1], events[2]], [], window, at);
    expect(truncated.coverage).toMatchObject({ windowTruncated: true, oldestEventAt: "2026-12-05T09:00:00.000Z" });
    expect(validateRevenueWindow({ from: "2026-12-01T00:00:00.000Z", to: "2026-12-14T00:00:00.000Z" }, at)).toEqual(window);
    expect(() => validateRevenueWindow({ to: "2026-12-14T00:00:00.000Z" }, at)).toThrow(/Fenêtre de dates requise/);
    expect(() => validateRevenueWindow({ from: "2026-12-14T00:00:00.000Z", to: "2026-12-01T00:00:00.000Z" }, at)).toThrow(/Fenêtre de dates invalide/);
    expect(() => validateRevenueWindow({ from: "2026-12-01T00:00:00.000Z", to: "2027-01-01T00:00:00.000Z" }, at)).toThrow(/Fenêtre future refusée/);
  });

  it("attributes purchases per the declared model with unassigned traffic explicit", () => {
    const events = [
      event({ id: "evt-a1", sourceId: "src-crm-1", kind: "acquisition", contactKey: "contact-1", occurredAt: "2026-12-02T09:00:00.000Z" }),
      event({ id: "evt-a2", kind: "landing", contactKey: "contact-1", occurredAt: "2026-12-03T09:00:00.000Z" }),
      purchase({ id: "evt-buy-1", contactKey: "contact-1", occurredAt: "2026-12-10T09:00:00.000Z" }),
      purchase({ id: "evt-buy-2", contactKey: "contact-2", amount: { currency: "EUR", minorUnits: 100 }, occurredAt: "2026-12-11T09:00:00.000Z" }),
      purchase({ id: "evt-buy-3", contactKey: null, amount: { currency: "EUR", minorUnits: 2500 }, occurredAt: "2026-12-12T09:00:00.000Z" }),
    ];
    const sources = [source(), source({ id: "src-crm-1", channel: "crm", label: "CRM importé" })];
    // purchase-source: every purchase is attributed to its own event source, even without a contact key.
    const direct = buildRevenueReport(policy({ model: "purchase-source" }), sources, events, [], window, at);
    expect(direct.attribution.bySource).toEqual([{ sourceId: "src-web-1", label: "Site vitrine (parcours)", purchases: 3, netByCurrency: [{ currency: "EUR", netMinorUnits: 7500 }] }]);
    expect(direct.attribution.unassigned).toEqual({ purchases: 0, netByCurrency: [] });
    // contact-first-source: the first source observed for the contact key, including the purchase itself.
    const first = buildRevenueReport(policy({ model: "contact-first-source" }), sources, events, [], window, at);
    expect(first.attribution.bySource).toEqual([
      { sourceId: "src-crm-1", label: "CRM importé", purchases: 1, netByCurrency: [{ currency: "EUR", netMinorUnits: 4900 }] },
      { sourceId: "src-web-1", label: "Site vitrine (parcours)", purchases: 1, netByCurrency: [{ currency: "EUR", netMinorUnits: 100 }] },
    ]);
    expect(first.attribution.unassigned).toEqual({ purchases: 1, netByCurrency: [{ currency: "EUR", netMinorUnits: 2500 }] }); // a purchase without a contact key has no first source: unassigned, never guessed
    // contact-last-source: the last source strictly before the purchase; unattributable purchases are unassigned, never guessed.
    const last = buildRevenueReport(policy({ model: "contact-last-source" }), sources, events, [], window, at);
    expect(last.attribution.bySource).toEqual([{ sourceId: "src-web-1", label: "Site vitrine (parcours)", purchases: 1, netByCurrency: [{ currency: "EUR", netMinorUnits: 4900 }] }]);
    expect(last.attribution.unassigned).toEqual({ purchases: 2, netByCurrency: [{ currency: "EUR", netMinorUnits: 2600 }] }); // a first-ever purchase and a purchase without contact key
  });

  it("reports sources, coverage, non-applied adjustments and no GA4 join", () => {
    const events = [
      purchase({ id: "evt-buy-1", contactKey: "contact-1" }),
      purchase({ id: "evt-old", contactKey: "contact-2", amount: { currency: "EUR", minorUnits: 999 }, occurredAt: "2026-10-01T09:00:00.000Z" }),
    ];
    const adjustments = [
      adjustment({ id: "adj-1", kind: "refund", purchaseEventId: "evt-buy-1", minorUnits: 900 }),
      adjustment({ id: "adj-old", kind: "refund", purchaseEventId: "evt-old", minorUnits: 999 }), // out of the window: never applied, never dropped
      adjustment({ id: "adj-gone", kind: "refund", purchaseEventId: "evt-gone", minorUnits: 100 }), // purchase no longer stored
    ];
    const report = buildRevenueReport(policy({ model: "purchase-source" }), [source()], events, adjustments, window, at);
    expect(report.version).toBe(JOURNEY_REVENUE_VERSION);
    expect(report.evaluatedAt).toBe(at);
    expect(report.window).toEqual(window);
    expect(report.policy).toEqual({ id: "pol-1", model: "purchase-source", label: "Première source du contact" });
    expect(report.totals[0]).toMatchObject({ currency: "EUR", purchases: 1, grossMinorUnits: 4900, refunds: 1, refundMinorUnits: 900, netMinorUnits: 4000 });
    expect(report.coverage.adjustmentsNotApplied).toBe(2);
    expect(report.coverage.purchasesWithoutContactKey).toBe(0);
    expect(report.coverage.sources).toEqual([{ sourceId: "src-web-1", label: "Site vitrine (parcours)", events: 2 }]);
    expect(report.ga4Join).toEqual({ performed: false }); // a GA4 join happens only when implemented and proven
    const empty = buildRevenueReport(policy({ model: "purchase-source" }), [], [], [], window, at);
    expect(empty.totals).toEqual([]);
    expect(empty.attribution.bySource).toEqual([]);
    expect(empty.attribution.unassigned).toEqual({ purchases: 0, netByCurrency: [] });
    expect(empty.coverage).toMatchObject({ eventsTotal: 0, purchasesTotal: 0, purchasesInWindow: 0, purchasesOutOfWindow: 0, windowTruncated: false, oldestEventAt: null, sources: [] }); // an empty journey says zero, not unknown
  });
});
