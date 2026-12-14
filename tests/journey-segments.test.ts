import { describe, expect, it } from "vitest";
import type { JourneyEvent, JourneyEventSource } from "../src/console/journey-events.js";
import type { JourneyIdentityLink } from "../src/console/journey-identity.js";
import {
  JOURNEY_SEGMENTS_VERSION,
  SEGMENT_CONDITION_TYPES,
  SEGMENT_RULE_CONDITIONS_MAX,
  buildSegmentReport,
  contactJourneyStats,
  evaluateSegmentConditions,
  validateSegmentCondition,
  validateSegmentRule,
  type SegmentCondition,
  type SegmentRule,
} from "../src/console/journey-segments.js";

const event = (extra: Partial<JourneyEvent> = {}): JourneyEvent => ({
  id: "evt-1", sourceId: "src-web-1", kind: "landing", contactKey: "key-1", pageUrl: null,
  occurredAt: "2026-12-01T09:00:00.000Z", consentRef: "consent-1", dedupKey: null, amount: null,
  detail: "Observé.", importedBy: "owner-1", importedAt: "2026-12-01T10:00:00.000Z", ...extra,
});
const link = (extra: Partial<JourneyIdentityLink> = {}): JourneyIdentityLink => ({
  id: "lnk-1", contactId: "contact-1", contactKey: "key-1", basis: "form-submission",
  evidence: "Formulaire déposé par le contact.", declaredBy: "owner-1",
  declaredAt: "2026-12-01T00:00:00.000Z", revokedAt: null, ...extra,
});
const rule = (extra: Partial<SegmentRule> = {}): SegmentRule => ({
  id: "seg-1", kind: "qualification", label: "Prospect qualifié", basis: "Une forme envoyée puis un achat.",
  conditions: [{ type: "kindCount", kind: "form", min: 1 }], note: "", declaredBy: "owner-1",
  declaredAt: "2026-12-10T00:00:00.000Z", ...extra,
});
const source = (extra: Partial<JourneyEventSource> = {}): JourneyEventSource => ({
  id: "src-web-1", channel: "web", label: "Site vitrine (parcours)", authorizedBy: "owner-1",
  authorizedAt: "2026-11-01T00:00:00.000Z", note: "", ...extra,
});
const at = "2026-12-14T00:00:00.000Z";

describe("journey segments module (G05.04)", () => {
  it("validates a segment rule fail-closed with an explicit basis", () => {
    const saved = validateSegmentRule({ id: "seg-1", kind: "qualification", label: "Prospect qualifié", basis: "Une forme envoyée puis un achat.", conditions: [{ type: "kindCount", kind: "form", min: 1 }], note: "Édité par un humain." }, "owner-1", at);
    expect(saved).toMatchObject({ id: "seg-1", kind: "qualification", declaredBy: "owner-1", declaredAt: at });
    expect(saved.conditions).toEqual([{ type: "kindCount", kind: "form", min: 1 }]);
    expect(() => validateSegmentRule({ id: "seg-x", kind: "scoring", label: "X", basis: "B", conditions: [{ type: "kindCount", kind: "form", min: 1 }] }, "owner-1", at)).toThrow(/Type de règle requis/);
    expect(() => validateSegmentRule({ id: "seg-x", kind: "qualification", label: "", basis: "B", conditions: [{ type: "kindCount", kind: "form", min: 1 }] }, "owner-1", at)).toThrow(/Libellé de règle requis/);
    expect(() => validateSegmentRule({ id: "seg-x", kind: "qualification", label: "L", basis: "", conditions: [{ type: "kindCount", kind: "form", min: 1 }] }, "owner-1", at)).toThrow(/Base de règle explicite requise/);
    expect(() => validateSegmentRule({ id: "seg-x", kind: "qualification", label: "L", basis: "B", conditions: [] }, "owner-1", at)).toThrow(/Conditions explicites requises/);
    expect(() => validateSegmentRule({ id: "seg-x", kind: "qualification", label: "L", basis: "B", conditions: Array.from({ length: SEGMENT_RULE_CONDITIONS_MAX + 1 }, () => ({ type: "resolvedIdentity" })) }, "owner-1", at)).toThrow(/Conditions explicites requises/);
    expect(() => validateSegmentRule({ id: "seg-x", kind: "qualification", label: "L", basis: "B", conditions: [{ type: "kindCount", kind: "click", min: 1 }] }, "owner-1", at)).toThrow(/Type d'événement requis/);
    expect(() => validateSegmentRule({ id: "seg-x", kind: "qualification", label: "L", basis: "B", conditions: [{ type: "kindCount", kind: "form" }] }, "owner-1", at)).toThrow(/Minimum requis/);
    expect(() => validateSegmentRule({ id: "seg-x", kind: "qualification", label: "L", basis: "B", conditions: [{ type: "purchaseTotal", currency: "eur", minorUnits: 100 }] }, "owner-1", at)).toThrow(/Devise requise/);
    expect(() => validateSegmentRule({ id: "seg-x", kind: "qualification", label: "L", basis: "B", conditions: [{ type: "lastSeenWithinDays", days: 0 }] }, "owner-1", at)).toThrow(/Durée requise/);
    expect(() => validateSegmentRule({ id: "seg-x", kind: "qualification", label: "L", basis: "B", conditions: [{ type: "kindCount", kind: "form", min: 1 }] }, "", at)).toThrow(/Déclarant requis/);
  });

  it("never infers sensitive traits: the condition whitelist is closed", () => {
    expect(SEGMENT_CONDITION_TYPES).toEqual(["kindCount", "purchaseTotal", "resolvedIdentity", "anonymousContact", "lastSeenWithinDays", "firstSeenWithinDays"]);
    // Any inferred-trait style condition is an explicit refusal, never a silent default.
    expect(() => validateSegmentCondition({ type: "ageRange", min: 18 })).toThrow(/Type de condition requis/);
    expect(() => validateSegmentCondition({ type: "inferredInterest" })).toThrow(/Type de condition requis/);
    expect(() => validateSegmentCondition({ type: "demographicTrait", trait: "income" })).toThrow(/Type de condition requis/);
    expect(() => validateSegmentCondition({})).toThrow(/Type de condition requis/);
    expect(validateSegmentCondition({ type: "kindCount", kind: "purchase", min: 2 })).toEqual({ type: "kindCount", kind: "purchase", min: 2 });
    expect(validateSegmentCondition({ type: "purchaseTotal", currency: "EUR", minorUnits: 4900 })).toEqual({ type: "purchaseTotal", currency: "EUR", minorUnits: 4900 });
    expect(validateSegmentCondition({ type: "resolvedIdentity" })).toEqual({ type: "resolvedIdentity" });
    expect(validateSegmentCondition({ type: "anonymousContact" })).toEqual({ type: "anonymousContact" });
    expect(validateSegmentCondition({ type: "lastSeenWithinDays", days: 30 })).toEqual({ type: "lastSeenWithinDays", days: 30 });
    expect(validateSegmentCondition({ type: "firstSeenWithinDays", days: 7 })).toEqual({ type: "firstSeenWithinDays", days: 7 });
  });

  it("computes per-contact journey stats with lawful identity resolution", () => {
    const events = [
      event({ id: "evt-1", kind: "landing", occurredAt: "2026-12-01T09:00:00.000Z" }),
      event({ id: "evt-2", kind: "form", occurredAt: "2026-12-02T09:00:00.000Z" }),
      event({ id: "evt-3", kind: "purchase", amount: { currency: "EUR", minorUnits: 4900 }, occurredAt: "2026-12-03T09:00:00.000Z" }),
      event({ id: "evt-4", kind: "purchase", amount: { currency: "EUR", minorUnits: 100 }, occurredAt: "2026-12-04T09:00:00.000Z" }),
      event({ id: "evt-5", kind: "purchase", amount: { currency: "USD", minorUnits: 500 }, occurredAt: "2026-12-05T09:00:00.000Z" }),
      event({ id: "evt-6", contactKey: "key-2", kind: "content" }),
      event({ id: "evt-7", contactKey: null, kind: "call" }),
    ];
    const stats = contactJourneyStats(events, [link()]);
    expect(stats.map((entry) => entry.contactKey)).toEqual(["key-1", "key-2"]);
    const first = stats[0];
    expect(first.eventsTotal).toBe(5);
    expect(first.byKind).toEqual({ acquisition: 0, landing: 1, content: 0, form: 1, call: 0, purchase: 3, retention: 0 });
    expect(first.purchases).toEqual([{ currency: "EUR", minorUnits: 5000, count: 2 }, { currency: "USD", minorUnits: 500, count: 1 }]); // totals per currency, never summed across currencies
    expect(first.firstSeen).toBe("2026-12-01T09:00:00.000Z");
    expect(first.lastSeen).toBe("2026-12-05T09:00:00.000Z");
    expect(first.identity).toMatchObject({ anonymous: false, conflict: false, contactId: "contact-1" });
    expect(stats[1].identity).toMatchObject({ anonymous: true, conflict: false, contactId: null }); // anonymous stays anonymous
    expect(() => contactJourneyStats([event({ id: "evt-none", contactKey: null })], [link()])).not.toThrow();
  });

  it("keeps an identity conflict unresolved and never merges it into a segment", () => {
    const events = [event({ contactKey: "key-conflict", kind: "form" })];
    const conflicting = [
      link({ id: "lnk-a", contactId: "contact-1", contactKey: "key-conflict" }),
      link({ id: "lnk-b", contactId: "contact-2", contactKey: "key-conflict" }),
    ];
    const stats = contactJourneyStats(events, conflicting);
    expect(stats[0].identity).toMatchObject({ anonymous: true, conflict: true, contactId: null });
    const resolvedConditions = evaluateSegmentConditions([{ type: "resolvedIdentity" }], stats[0], at);
    expect(resolvedConditions).toEqual([{ type: "resolvedIdentity", matched: false }]);
    const anonymousConditions = evaluateSegmentConditions([{ type: "anonymousContact" }], stats[0], at);
    expect(anonymousConditions).toEqual([{ type: "anonymousContact", matched: false }]); // a conflict is unresolved, not anonymous
  });

  it("evaluates explicit observed-fact conditions, all of them required", () => {
    const stats = contactJourneyStats([
      event({ kind: "form" }),
      event({ id: "evt-2", kind: "purchase", amount: { currency: "EUR", minorUnits: 4900 }, occurredAt: "2026-12-10T09:00:00.000Z" }),
    ], [link()])[0];
    const conditions: SegmentCondition[] = [
      { type: "kindCount", kind: "form", min: 1 },
      { type: "purchaseTotal", currency: "EUR", minorUnits: 4900 },
      { type: "resolvedIdentity" },
      { type: "lastSeenWithinDays", days: 4 },
      { type: "firstSeenWithinDays", days: 30 },
    ];
    expect(evaluateSegmentConditions(conditions, stats, at).every((match) => match.matched)).toBe(true);
    expect(evaluateSegmentConditions([{ type: "kindCount", kind: "form", min: 2 }], stats, at)).toEqual([{ type: "kindCount", matched: false }]);
    expect(evaluateSegmentConditions([{ type: "purchaseTotal", currency: "EUR", minorUnits: 4901 }], stats, at)).toEqual([{ type: "purchaseTotal", matched: false }]);
    expect(evaluateSegmentConditions([{ type: "purchaseTotal", currency: "USD", minorUnits: 1 }], stats, at)).toEqual([{ type: "purchaseTotal", matched: false }]); // a currency with no purchase is zero, never converted
    expect(evaluateSegmentConditions([{ type: "lastSeenWithinDays", days: 3 }], stats, at)).toEqual([{ type: "lastSeenWithinDays", matched: false }]); // last seen 2026-12-10, evaluated 2026-12-14
    expect(evaluateSegmentConditions([{ type: "firstSeenWithinDays", days: 12 }], stats, at)).toEqual([{ type: "firstSeenWithinDays", matched: false }]); // first seen 2026-12-01, evaluated 2026-12-14
    expect(evaluateSegmentConditions(conditions.slice(0, 2), stats, at).map((match) => match.matched)).toEqual([true, true]);
  });

  it("assigns at most one lifecycle and one pipeline stage, latest declared wins", () => {
    const events = [event({ kind: "form" })];
    const rules = [
      rule({ id: "seg-early", kind: "lifecycle", declaredAt: "2026-12-01T00:00:00.000Z" }),
      rule({ id: "seg-late", kind: "lifecycle", declaredAt: "2026-12-05T00:00:00.000Z" }),
      rule({ id: "seg-pipe", kind: "pipeline", conditions: [{ type: "kindCount", kind: "form", min: 1 }], declaredAt: "2026-12-02T00:00:00.000Z" }),
    ];
    const report = buildSegmentReport(rules, [source()], events, [link()], at);
    const contact = report.contacts[0];
    expect(contact.segments).toEqual(["seg-early", "seg-late", "seg-pipe"]); // every matching rule is listed
    expect(contact.lifecycle).toBe("seg-late"); // the latest declared matching lifecycle rule wins
    expect(contact.pipeline).toBe("seg-pipe");
    const empty = buildSegmentReport([rule({ id: "seg-none", kind: "pipeline", conditions: [{ type: "kindCount", kind: "call", min: 1 }] })], [source()], events, [link()], at);
    expect(empty.contacts[0].pipeline).toBeNull(); // no invented stage
    expect(empty.segments[0].members).toEqual([]);
  });

  it("shows the sources and the coverage that fed the report", () => {
    const events = [
      event({ id: "evt-1", kind: "form", contactKey: "key-1" }),
      event({ id: "evt-2", kind: "call", contactKey: "key-1" }),
      event({ id: "evt-3", kind: "landing", contactKey: null }),
      event({ id: "evt-4", kind: "content", contactKey: "key-2", sourceId: "src-crm-1" }),
    ];
    const report = buildSegmentReport(
      [rule({ id: "seg-form", conditions: [{ type: "kindCount", kind: "form", min: 1 }] })],
      [source(), source({ id: "src-crm-1", channel: "crm", label: "CRM importé" })],
      events,
      [],
      at,
    );
    expect(report.version).toBe(JOURNEY_SEGMENTS_VERSION);
    expect(report.evaluatedAt).toBe(at);
    expect(report.coverage).toEqual({ eventsTotal: 4, withContactKey: 3, withoutContactKey: 1, sources: [{ sourceId: "src-crm-1", label: "CRM importé", events: 1 }, { sourceId: "src-web-1", label: "Site vitrine (parcours)", events: 3 }] });
    expect(report.segments[0]).toMatchObject({ id: "seg-form", kind: "qualification", members: ["key-1"] });
    expect(report.contacts.map((contact) => contact.contactKey)).toEqual(["key-1", "key-2"]);
    expect(report.contacts[0].identity).toMatchObject({ anonymous: true, conflict: false, contactId: null }); // no link declared, the contact stays anonymous
    expect(report.contacts[1].segments).toEqual([]); // key-2 never entered the form segment
  });
});
