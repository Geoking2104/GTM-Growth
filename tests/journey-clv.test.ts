import { describe, expect, it } from "vitest";
import type { JourneyEvent, JourneyEventSource } from "../src/console/journey-events.js";
import {
  JOURNEY_CLV_VERSION,
  buildClvReport,
  validateClvCohort,
  type ClvCohort,
} from "../src/console/journey-clv.js";

const event = (extra: Partial<JourneyEvent> = {}): JourneyEvent => ({
  id: "evt-1", sourceId: "src-web-1", kind: "acquisition", contactKey: "contact-1", pageUrl: null,
  occurredAt: "2026-11-01T00:00:00.000Z", consentRef: "consent-1", dedupKey: null, amount: null,
  detail: "Observé.", importedBy: "owner-1", importedAt: "2026-11-01T01:00:00.000Z", ...extra,
});
const purchase = (extra: Partial<JourneyEvent> = {}): JourneyEvent => event({
  id: "evt-buy-1", kind: "purchase", amount: { currency: "EUR", minorUnits: 4900 },
  occurredAt: "2026-11-05T00:00:00.000Z", ...extra,
});
const cohort = (extra: Partial<ClvCohort> = {}): ClvCohort => ({
  id: "cohort-1", label: "Cohorte décembre", horizonDays: 30, contactKeys: ["contact-1"], note: "",
  declaredBy: "owner-1", declaredAt: "2026-12-01T00:00:00.000Z", ...extra,
});
const source = (extra: Partial<JourneyEventSource> = {}): JourneyEventSource => ({
  id: "src-web-1", channel: "web", label: "Site vitrine (parcours)", authorizedBy: "owner-1",
  authorizedAt: "2026-11-01T00:00:00.000Z", note: "", ...extra,
});
const at = "2026-12-14T00:00:00.000Z";

describe("journey CLV module (G05.06)", () => {
  it("validates a cohort and its horizon fail-closed, never a silent default", () => {
    const saved = validateClvCohort({ id: "cohort-1", label: "Cohorte décembre", horizonDays: 30, contactKeys: ["contact-2", "contact-1"] }, "owner-1", at);
    expect(saved).toMatchObject({ id: "cohort-1", label: "Cohorte décembre", horizonDays: 30, contactKeys: ["contact-1", "contact-2"], declaredBy: "owner-1", declaredAt: at });
    expect(() => validateClvCohort({ id: "cohort x", label: "L", horizonDays: 30, contactKeys: ["contact-1"] }, "owner-1", at)).toThrow(/Identifiant de cohorte requis/);
    expect(() => validateClvCohort({ id: "cohort-x", label: "", horizonDays: 30, contactKeys: ["contact-1"] }, "owner-1", at)).toThrow(/Libellé de cohorte requis/);
    expect(() => validateClvCohort({ id: "cohort-x", label: "L", horizonDays: 0, contactKeys: ["contact-1"] }, "owner-1", at)).toThrow(/Horizon explicite requis/);
    expect(() => validateClvCohort({ id: "cohort-x", label: "L", horizonDays: 30, contactKeys: [] }, "owner-1", at)).toThrow(/Clés de contact explicites requises/);
    expect(() => validateClvCohort({ id: "cohort-x", label: "L", horizonDays: 30, contactKeys: [""] }, "owner-1", at)).toThrow(/Clés de contact explicites requises/);
    expect(() => validateClvCohort({ id: "cohort-x", label: "L", horizonDays: 30, contactKeys: ["contact-1", "contact-1"] }, "owner-1", at)).toThrow(/Clés de contact explicites requises/);
    expect(() => validateClvCohort({ id: "cohort-x", label: "L", horizonDays: 30, contactKeys: ["contact-1"] }, "", at)).toThrow(/Déclarant requis/);
  });

  it("keeps the actual observed value and the modeled value separated", () => {
    const events = [
      event({ id: "evt-a1", contactKey: "contact-1", occurredAt: "2026-11-01T00:00:00.000Z" }),
      purchase({ id: "evt-buy-1", contactKey: "contact-1", occurredAt: "2026-11-05T00:00:00.000Z" }),
      purchase({ id: "evt-buy-2", contactKey: "contact-1", amount: { currency: "EUR", minorUnits: 1000 }, occurredAt: "2026-11-20T00:00:00.000Z" }),
      event({ id: "evt-a2", contactKey: "contact-2", occurredAt: "2026-12-01T00:00:00.000Z" }),
      purchase({ id: "evt-buy-3", contactKey: "contact-2", amount: { currency: "EUR", minorUnits: 1000 }, occurredAt: "2026-12-05T00:00:00.000Z" }),
    ];
    const report = buildClvReport(cohort({ contactKeys: ["contact-1", "contact-2"] }), [source()], events, at);
    expect(report.version).toBe(JOURNEY_CLV_VERSION);
    expect(report.modeled.method).toBe("observed-rate-extrapolation");
    expect(report.actual.netByCurrency).toEqual([{ currency: "EUR", minorUnits: 5900 }]);
    expect(report.modeled.netByCurrency).toEqual([{ currency: "EUR", minorUnits: 8208 }]); // 5900 observed + 2308 modeled for the incomplete horizon
    expect(report.actual).toMatchObject({ contactsKnown: 1, contactsUnknown: 1 });
    expect(report.modeled).toMatchObject({ contactsModeled: 2, contactsUnknown: 0 });
    expect(report.contacts[0]).toMatchObject({ contactKey: "contact-1", horizonComplete: true, actualNetByCurrency: [{ currency: "EUR", minorUnits: 5900 }], modeledNetByCurrency: [{ currency: "EUR", minorUnits: 5900 }] });
    expect(report.contacts[1]).toMatchObject({ contactKey: "contact-2", horizonComplete: false, actualNetByCurrency: null, modeledNetByCurrency: [{ currency: "EUR", minorUnits: 2308 }] });
  });

  it("measures repeat purchase and retention on the declared cohort and horizon", () => {
    const events = [
      event({ id: "evt-a1", contactKey: "contact-1", occurredAt: "2026-11-01T00:00:00.000Z" }),
      purchase({ id: "evt-buy-1", contactKey: "contact-1", occurredAt: "2026-11-05T00:00:00.000Z" }),
      purchase({ id: "evt-buy-2", contactKey: "contact-1", amount: { currency: "EUR", minorUnits: 1000 }, occurredAt: "2026-11-20T00:00:00.000Z" }),
      event({ id: "evt-a2", contactKey: "contact-2", occurredAt: "2026-12-01T00:00:00.000Z" }),
      purchase({ id: "evt-buy-3", contactKey: "contact-2", amount: { currency: "EUR", minorUnits: 1000 }, occurredAt: "2026-12-05T00:00:00.000Z" }),
      event({ id: "evt-l2", contactKey: "contact-2", kind: "landing", occurredAt: "2026-12-10T00:00:00.000Z" }),
    ];
    const report = buildClvReport(cohort({ contactKeys: ["contact-1", "contact-2"] }), [source()], events, at);
    expect(report.repeat).toEqual({ contacts: 2, repeatContacts: 1, repeatPurchases: 1 });
    expect(report.retention).toEqual({ contacts: 2, retainedContacts: 2, horizonDays: 30 });
    expect(report.contacts[0]).toMatchObject({ repeatPurchases: 1, retained: true });
    expect(report.contacts[1]).toMatchObject({ repeatPurchases: 0, retained: true });
  });

  it("never sums actual or modeled value across currencies", () => {
    const events = [
      event({ id: "evt-a1", contactKey: "contact-1", occurredAt: "2026-11-01T00:00:00.000Z" }),
      purchase({ id: "evt-buy-1", contactKey: "contact-1", occurredAt: "2026-11-05T00:00:00.000Z" }),
      purchase({ id: "evt-buy-2", contactKey: "contact-1", amount: { currency: "USD", minorUnits: 500 }, occurredAt: "2026-11-06T00:00:00.000Z" }),
    ];
    const report = buildClvReport(cohort(), [source()], events, at);
    expect(report.actual.netByCurrency).toEqual([
      { currency: "EUR", minorUnits: 4900 },
      { currency: "USD", minorUnits: 500 },
    ]);
    expect(report.modeled.netByCurrency).toEqual([
      { currency: "EUR", minorUnits: 4900 },
      { currency: "USD", minorUnits: 500 },
    ]);
    expect(report.actual.netByCurrency).toHaveLength(2); // never one cross-currency total
  });

  it("keeps a purchase without its amount unknown, never zero", () => {
    const events = [
      event({ id: "evt-a1", contactKey: "contact-1", occurredAt: "2026-11-01T00:00:00.000Z" }),
      purchase({ id: "evt-buy-1", contactKey: "contact-1", amount: null, occurredAt: "2026-11-05T00:00:00.000Z" }),
    ];
    const report = buildClvReport(cohort(), [source()], events, at);
    expect(report.contacts[0]).toMatchObject({ horizonComplete: true, purchases: 1, purchasesWithoutAmount: 1, actualNetByCurrency: null, modeledNetByCurrency: null });
    expect(report.coverage.purchasesWithoutAmount).toBe(1);
  });

  it("keeps the actual value unknown while the horizon is not yet elapsed, and models to the horizon", () => {
    const events = [
      event({ id: "evt-a1", contactKey: "contact-1", occurredAt: "2026-12-01T00:00:00.000Z" }),
      purchase({ id: "evt-buy-1", contactKey: "contact-1", amount: { currency: "EUR", minorUnits: 1000 }, occurredAt: "2026-12-05T00:00:00.000Z" }),
    ];
    const report = buildClvReport(cohort(), [source()], events, at);
    expect(report.contacts[0]).toMatchObject({ horizonComplete: false, horizonEnd: "2026-12-31T00:00:00.000Z", actualNetByCurrency: null, modeledNetByCurrency: [{ currency: "EUR", minorUnits: 2308 }] });
    expect(report.actual).toMatchObject({ contactsKnown: 0, contactsUnknown: 1 });
    expect(report.modeled).toMatchObject({ contactsModeled: 1, contactsUnknown: 0 });
  });

  it("reports sources and coverage, and keeps an absent contact unknown rather than zero", () => {
    const events = [
      event({ id: "evt-a1", contactKey: "contact-1", occurredAt: "2026-11-01T00:00:00.000Z" }),
      purchase({ id: "evt-buy-1", contactKey: "contact-2", occurredAt: "2026-11-05T00:00:00.000Z" }),
      purchase({ id: "evt-buy-2", contactKey: null, occurredAt: "2026-11-06T00:00:00.000Z" }),
    ];
    const report = buildClvReport(cohort({ contactKeys: ["contact-1", "contact-9"] }), [source()], events, at);
    expect(report.coverage).toEqual({
      eventsTotal: 3, withContactKey: 2, withoutContactKey: 1, purchasesTotal: 2, purchasesWithoutAmount: 0,
      sources: [{ sourceId: "src-web-1", label: "Site vitrine (parcours)", events: 3 }],
    });
    expect(report.contacts[0]).toMatchObject({ contactKey: "contact-1", firstSeen: "2026-11-01T00:00:00.000Z", actualNetByCurrency: [], modeledNetByCurrency: null, retained: false });
    expect(report.contacts[1]).toMatchObject({ contactKey: "contact-9", firstSeen: null, horizonComplete: false, actualNetByCurrency: null, modeledNetByCurrency: null, retained: null }); // an absent contact stays unknown, never zero
  });
});
