import { describe, expect, it } from "vitest";
import {
  JOURNEY_EVENT_BATCH_MAX,
  JOURNEY_EVENT_KINDS,
  JOURNEY_EVENTS_NOTE,
  JOURNEY_EVENT_SOURCES_KEPT,
  JOURNEY_EVENTS_KEPT,
  JOURNEY_EVENT_VERSION,
  journeyEventSummary,
  validateJourneyEvent,
  validateJourneyEventBatch,
  validateJourneyEventSource,
  type JourneyEvent,
} from "../src/console/journey-events.js";

const NOW = "2026-12-14T14:00:00.000Z";
const sourceInput = (extra: Record<string, unknown> = {}) => ({ id: "src-web-1", channel: "web", label: "Site vitrine (parcours)", note: "Pages et formulaires du site.", ...extra });
const eventInput = (extra: Record<string, unknown> = {}) => ({
  id: "evt-1", sourceId: "src-web-1", kind: "landing", contactKey: "contact-42",
  pageUrl: "https://example.com/pricing", occurredAt: "2026-12-10T09:00:00.000Z",
  consentRef: "consent-abc-123", dedupKey: "landing-pricing-20261210",
  detail: "Arrivée sur la page tarifs depuis une recherche.", ...extra,
});

describe("journey events (G05.01)", () => {
  it("validates an authorized event source fail-closed on every field", () => {
    const source = validateJourneyEventSource(sourceInput(), "owner-1", NOW);
    expect(source).toMatchObject({ id: "src-web-1", channel: "web", label: "Site vitrine (parcours)", authorizedBy: "owner-1", authorizedAt: NOW });
    expect(() => validateJourneyEventSource(sourceInput({ id: "bad id" }), "owner-1", NOW)).toThrow(/Identifiant de source requis/);
    expect(() => validateJourneyEventSource(sourceInput({ channel: "carrier" }), "owner-1", NOW)).toThrow(/Canal de source requis/);
    expect(() => validateJourneyEventSource(sourceInput({ label: "  " }), "owner-1", NOW)).toThrow(/Libellé de source requis/);
    expect(() => validateJourneyEventSource(sourceInput(), "", NOW)).toThrow(/Autorisateur requis/);
    expect(() => validateJourneyEventSource(sourceInput(), "owner-1", "2026-12-14")).toThrow(/Horodatage ISO/);
    expect(JOURNEY_EVENT_SOURCES_KEPT).toBeGreaterThan(0);
    expect(JOURNEY_EVENTS_KEPT).toBeGreaterThan(0);
  });

  it("validates one dated event fail-closed, consent reference required", () => {
    const source = validateJourneyEventSource(sourceInput(), "owner-1", NOW);
    const event = validateJourneyEvent(eventInput(), source, "owner-1", NOW);
    expect(event).toMatchObject({ id: "evt-1", sourceId: "src-web-1", kind: "landing", contactKey: "contact-42", pageUrl: "https://example.com/pricing", occurredAt: "2026-12-10T09:00:00.000Z", consentRef: "consent-abc-123", dedupKey: "landing-pricing-20261210", amount: null, importedBy: "owner-1", importedAt: NOW });
    expect(() => validateJourneyEvent(eventInput({ sourceId: "src-other" }), source, "owner-1", NOW)).toThrow(/Source d'événement incohérente/); // an event is bound to its declared source
    expect(() => validateJourneyEvent(eventInput({ kind: "click" }), source, "owner-1", NOW)).toThrow(/Type d'événement requis/);
    expect(() => validateJourneyEvent(eventInput({ consentRef: "" }), source, "owner-1", NOW)).toThrow(/Référence de consentement requise/); // no event without its consent reference
    expect(() => validateJourneyEvent(eventInput({ detail: "" }), source, "owner-1", NOW)).toThrow(/Détail d'événement requis/);
    expect(() => validateJourneyEvent(eventInput({ occurredAt: "2026-12-20T09:00:00.000Z" }), source, "owner-1", NOW)).toThrow(/Événement futur refusé/); // dated by its source, never by now
    expect(() => validateJourneyEvent(eventInput({ occurredAt: "hier" }), source, "owner-1", NOW)).toThrow(/Horodatage ISO/);
    expect(() => validateJourneyEvent(eventInput(), source, "", NOW)).toThrow(/Importateur requis/);
  });

  it("refuses cross-site and credentials-carrying pages, keeps an absent identity absent", () => {
    const source = validateJourneyEventSource(sourceInput(), "owner-1", NOW);
    expect(() => validateJourneyEvent(eventInput({ pageUrl: "ftp://example.com/pricing" }), source, "owner-1", NOW)).toThrow(/URL publique HTTP/);
    expect(() => validateJourneyEvent(eventInput({ pageUrl: "https://user:pass@example.com/pricing" }), source, "owner-1", NOW)).toThrow(/URL publique HTTP/);
    const withoutPage = validateJourneyEvent(eventInput({ id: "evt-2", pageUrl: "", contactKey: "" }), source, "owner-1", NOW);
    expect(withoutPage.pageUrl).toBeNull();
    expect(withoutPage.contactKey).toBeNull(); // anonymous stays anonymous, never an invented identity
    expect(() => validateJourneyEvent(eventInput({ contactKey: "x".repeat(201) }), source, "owner-1", NOW)).toThrow(/Contact déclaré invalide/);
    expect(() => validateJourneyEvent(eventInput({ dedupKey: "k".repeat(301) }), source, "owner-1", NOW)).toThrow(/Clé de déduplication/);
  });

  it("restricts amounts to purchase events, with a real currency in minor units", () => {
    const source = validateJourneyEventSource(sourceInput(), "owner-1", NOW);
    expect(() => validateJourneyEvent(eventInput({ kind: "content", amount: { currency: "EUR", minorUnits: 4900 } }), source, "owner-1", NOW)).toThrow(/Montant autorisé uniquement pour un événement purchase/);
    const purchase = validateJourneyEvent(eventInput({ kind: "purchase", amount: { currency: "EUR", minorUnits: 4900 } }), source, "owner-1", NOW);
    expect(purchase.amount).toEqual({ currency: "EUR", minorUnits: 4900 });
    expect(() => validateJourneyEvent(eventInput({ kind: "purchase", amount: { currency: "eur", minorUnits: 4900 } }), source, "owner-1", NOW)).toThrow(/Devise requise/);
    expect(() => validateJourneyEvent(eventInput({ kind: "purchase", amount: { currency: "EUR", minorUnits: 12.5 } }), source, "owner-1", NOW)).toThrow(/unités mineures/);
    expect(() => validateJourneyEvent(eventInput({ kind: "purchase", amount: { currency: "EUR", minorUnits: -1 } }), source, "owner-1", NOW)).toThrow(/unités mineures/);
  });

  it("deduplicates within one batch, all-or-nothing, never a silent partial import", () => {
    const source = validateJourneyEventSource(sourceInput(), "owner-1", NOW);
    const batch = validateJourneyEventBatch([eventInput(), eventInput({ id: "evt-2", kind: "form", dedupKey: "form-demo-20261210" })], source, "owner-1", NOW);
    expect(batch).toHaveLength(2);
    expect(() => validateJourneyEventBatch([], source, "owner-1", NOW)).toThrow(/Un lot d'événements requis/);
    expect(() => validateJourneyEventBatch([eventInput(), eventInput({ id: "evt-2" })], source, "owner-1", NOW)).toThrow(/Clé de déduplication en double dans le lot/); // same dedup key twice in one batch is a client error
    expect(() => validateJourneyEventBatch([eventInput(), eventInput({ id: "bad id" })], source, "owner-1", NOW)).toThrow(/Identifiant d'événement requis/); // the whole batch is refused
    expect(() => validateJourneyEventBatch(Array.from({ length: JOURNEY_EVENT_BATCH_MAX + 1 }, (_, i) => eventInput({ id: `evt-${i}`, dedupKey: `k-${i}` })), source, "owner-1", NOW)).toThrow(/Un lot d'événements requis/); // bounded batch
  });

  it("summarizes the journey per kind with versioned counters, never a rate", () => {
    const source = validateJourneyEventSource(sourceInput(), "owner-1", NOW);
    const events: JourneyEvent[] = [
      validateJourneyEvent(eventInput(), source, "owner-1", NOW),
      validateJourneyEvent(eventInput({ id: "evt-2", kind: "form" }), source, "owner-1", NOW),
      validateJourneyEvent(eventInput({ id: "evt-3", kind: "purchase", dedupKey: "purchase-42" }), source, "owner-1", NOW),
    ];
    const zeroed = Object.fromEntries(JOURNEY_EVENT_KINDS.map(kind => [kind, 0]));
    expect(journeyEventSummary([source], events)).toEqual({ version: JOURNEY_EVENT_VERSION, sources: 1, events: 3, byKind: { ...zeroed, landing: 1, form: 1, purchase: 1 } });
    expect(journeyEventSummary([], [])).toEqual({ version: JOURNEY_EVENT_VERSION, sources: 0, events: 0, byKind: zeroed }); // every kind always present, an empty journey says zero
    expect(JOURNEY_EVENTS_NOTE).toContain("journey-events-v1");
    expect(JOURNEY_EVENTS_NOTE).toContain("aucun pistage intersites");
  });

  it("is deterministic: the same authorized events produce the same journey", () => {
    const build = () => {
      const source = validateJourneyEventSource(sourceInput(), "owner-1", NOW);
      const events = [
        validateJourneyEvent(eventInput(), source, "owner-1", NOW),
        validateJourneyEvent(eventInput({ id: "evt-2", kind: "call", contactKey: null, pageUrl: null, dedupKey: "call-42" }), source, "owner-1", NOW),
      ];
      return JSON.stringify({ source, events, summary: journeyEventSummary([source], events) });
    };
    expect(build()).toBe(build());
  });
});
