import { describe, expect, it } from "vitest";
import {
  JOURNEY_CONTACTS_KEPT,
  JOURNEY_IDENTITY_EVIDENCE_MAX,
  JOURNEY_IDENTITY_LINKS_KEPT,
  JOURNEY_IDENTITY_NOTE,
  JOURNEY_IDENTITY_VERSION,
  JOURNEY_SESSION_GAP_MS,
  JOURNEY_STAGES,
  JOURNEY_STAGE_BY_KIND,
  buildTimeline,
  erasureManifest,
  resolveIdentity,
  validateJourneyContact,
  validateJourneyIdentityLink,
  type IdentityResolution,
  type JourneyContact,
  type JourneyEvent,
  type JourneyIdentityLink,
} from "../src/console/journey-identity.js";
import {
  validateJourneyEvent,
  validateJourneyEventSource,
  type JourneyEventSource,
} from "../src/console/journey-events.js";

const NOW = "2026-12-14T14:00:00.000Z";
const sourceInput = (extra: Record<string, unknown> = {}) => ({ id: "src-web-1", channel: "web", label: "Site vitrine (parcours)", note: "Pages et formulaires du site.", ...extra });
const eventInput = (extra: Record<string, unknown> = {}) => ({
  id: "evt-1", sourceId: "src-web-1", kind: "landing", contactKey: "contact-42",
  pageUrl: "https://example.com/pricing", occurredAt: "2026-12-10T09:00:00.000Z",
  consentRef: "consent-abc-123", dedupKey: "landing-pricing-20261210",
  detail: "Arrivée sur la page tarifs depuis une recherche.", ...extra,
});
const contactInput = (extra: Record<string, unknown> = {}) => ({ id: "ct-1", label: "Client Example", note: "Contact client déclaré.", ...extra });
const linkInput = (extra: Record<string, unknown> = {}) => ({
  id: "link-1", contactId: "ct-1", contactKey: "contact-42", basis: "account-login",
  evidence: "Connexion au compte client le 2026-12-10.", ...extra,
});

const source = (): JourneyEventSource => validateJourneyEventSource(sourceInput(), "owner-1", NOW);
const event = (extra: Record<string, unknown> = {}): JourneyEvent => validateJourneyEvent(eventInput(extra), source(), "owner-1", NOW);
const contact = (): JourneyContact => validateJourneyContact(contactInput(), "owner-1", NOW);
const link = (extra: Record<string, unknown> = {}, declaredAt = NOW): JourneyIdentityLink => validateJourneyIdentityLink(linkInput(extra), contact(), "owner-1", declaredAt);
const revoked = (extra: Record<string, unknown> = {}): JourneyIdentityLink => {
  const base = link(extra);
  return { ...base, revokedAt: "2026-12-12T08:00:00.000Z" };
};

describe("journey identity (G05.02)", () => {
  it("validates a contact and an identity link fail-closed, documented basis required", () => {
    const saved = validateJourneyContact(contactInput(), "owner-1", NOW);
    expect(saved).toMatchObject({ id: "ct-1", label: "Client Example", declaredBy: "owner-1", declaredAt: NOW });
    expect(() => validateJourneyContact(contactInput({ id: "bad id" }), "owner-1", NOW)).toThrow(/Identifiant de contact requis/);
    expect(() => validateJourneyContact(contactInput({ label: "  " }), "owner-1", NOW)).toThrow(/Libellé de contact requis/);
    expect(() => validateJourneyContact(contactInput(), "", NOW)).toThrow(/Déclarant requis/);
    expect(() => validateJourneyContact(contactInput(), "owner-1", "2026-12-14")).toThrow(/Horodatage ISO/);
    const bound = validateJourneyIdentityLink(linkInput(), saved, "owner-1", NOW);
    expect(bound).toMatchObject({ id: "link-1", contactId: "ct-1", contactKey: "contact-42", basis: "account-login", revokedAt: null });
    expect(() => validateJourneyIdentityLink(linkInput({ contactId: "ct-other" }), saved, "owner-1", NOW)).toThrow(/Lien d'identité incohérent/);
    expect(() => validateJourneyIdentityLink(linkInput({ contactKey: "" }), saved, "owner-1", NOW)).toThrow(/Clé de contact requise/);
    expect(() => validateJourneyIdentityLink(linkInput({ basis: "heuristic-guess" }), saved, "owner-1", NOW)).toThrow(/Base d'identité requise/); // no heuristic basis is ever lawful
    expect(() => validateJourneyIdentityLink(linkInput({ evidence: "" }), saved, "owner-1", NOW)).toThrow(/Justification requise/); // a link without its documented evidence is refused
    expect(() => validateJourneyIdentityLink(linkInput({ evidence: "x".repeat(JOURNEY_IDENTITY_EVIDENCE_MAX + 1) }), saved, "owner-1", NOW)).toThrow(/Justification requise/);
    expect(JOURNEY_CONTACTS_KEPT).toBeGreaterThan(0);
    expect(JOURNEY_IDENTITY_LINKS_KEPT).toBeGreaterThan(0);
  });

  it("keeps an anonymous contact key anonymous absent a documented link", () => {
    const anonymous: IdentityResolution = { anonymous: true, conflict: false, contactId: null, basis: null, evidence: null, declaredAt: null, candidates: [] };
    expect(resolveIdentity([], "contact-42")).toEqual(anonymous); // no link at all
    expect(resolveIdentity([link()], "")).toEqual(anonymous); // no key, no identity
    const own = event({ contactKey: "contact-42" });
    const other = event({ id: "evt-2", contactKey: "contact-77", kind: "purchase", dedupKey: "purchase-77" });
    const timeline = buildTimeline([other, own], [link({ contactKey: "contact-77" })], "contact-42");
    expect(timeline.identity).toEqual(anonymous); // someone else's link never resolves this key
    expect(timeline.eventsTotal).toBe(1); // the other key's events never leak into this timeline
    expect(timeline.stages).toEqual({ discovery: { count: 0, eventIds: [] }, interest: { count: 1, eventIds: ["evt-1"] }, consideration: { count: 0, eventIds: [] }, conversion: { count: 0, eventIds: [] }, retention: { count: 0, eventIds: [] } });
  });

  it("resolves one lawful identity through an explicit link with its basis", () => {
    const resolved = resolveIdentity([link()], "contact-42");
    expect(resolved).toEqual({ anonymous: false, conflict: false, contactId: "ct-1", basis: "account-login", evidence: "Connexion au compte client le 2026-12-10.", declaredAt: NOW, candidates: [] });
    // Two links to the same contact stay one identity: the most recent
    // declaration carries the basis, deterministically.
    const both = resolveIdentity([link({ id: "link-a", evidence: "Connexion au compte client le 2026-12-09." }, "2026-12-13T10:00:00.000Z"), link({ id: "link-b", basis: "purchase-order", evidence: "Commande n°1024 reliée au compte." })], "contact-42");
    expect(both).toMatchObject({ anonymous: false, conflict: false, contactId: "ct-1", basis: "purchase-order", declaredAt: NOW });
  });

  it("reports identity conflicts, never auto-merges", () => {
    const otherContact = validateJourneyContact(contactInput({ id: "ct-2", label: "Second client" }), "owner-1", NOW);
    const conflicting = validateJourneyIdentityLink(linkInput({ id: "link-2", contactId: "ct-2", basis: "crm-record", evidence: "Fiche CRM n°88." }), otherContact, "owner-1", NOW);
    const resolution = resolveIdentity([link(), conflicting], "contact-42");
    expect(resolution.conflict).toBe(true);
    expect(resolution.anonymous).toBe(true); // contradictory claims leave the identity unresolved
    expect(resolution.contactId).toBeNull(); // never a silent merge of two contacts
    expect(resolution.candidates).toEqual([
      { contactId: "ct-1", linkId: "link-1", basis: "account-login" },
      { contactId: "ct-2", linkId: "link-2", basis: "crm-record" },
    ]); // every candidate is reported, sorted deterministically
  });

  it("sessionizes and stages the timeline deterministically, only from observed events", () => {
    const crm = validateJourneyEventSource(sourceInput({ id: "src-crm-1", channel: "crm", label: "CRM importé" }), "owner-1", NOW);
    const journey: JourneyEvent[] = [
      event({ id: "evt-1", kind: "acquisition", occurredAt: "2026-12-10T08:00:00.000Z", dedupKey: "acq-42" }),
      event({ id: "evt-2", kind: "landing", occurredAt: "2026-12-10T08:20:00.000Z" }),
      event({ id: "evt-3", kind: "content", occurredAt: "2026-12-10T09:00:00.000Z", dedupKey: "content-42" }), // 40 minutes later: a new session
      event({ id: "evt-4", kind: "form", occurredAt: "2026-12-10T09:05:00.000Z", dedupKey: "form-42" }),
      { ...event({ id: "evt-5", kind: "purchase", occurredAt: "2026-12-10T09:06:00.000Z", dedupKey: "purchase-42", amount: { currency: "EUR", minorUnits: 4900 } }), sourceId: crm.id }, // source change: a new session
      { ...event({ id: "evt-6", kind: "retention", occurredAt: "2026-12-10T09:30:00.000Z", dedupKey: "retention-42", pageUrl: null }), sourceId: crm.id },
    ];
    const timeline = buildTimeline(journey, [link()], "contact-42");
    expect(JOURNEY_SESSION_GAP_MS).toBe(30 * 60_000);
    expect(timeline.version).toBe(JOURNEY_IDENTITY_VERSION);
    expect(timeline.eventsTotal).toBe(6);
    expect(timeline.firstSeen).toBe("2026-12-10T08:00:00.000Z");
    expect(timeline.lastSeen).toBe("2026-12-10T09:30:00.000Z");
    expect(timeline.sessions).toEqual([
      { index: 1, sourceId: "src-web-1", startAt: "2026-12-10T08:00:00.000Z", endAt: "2026-12-10T08:20:00.000Z", eventIds: ["evt-1", "evt-2"], kinds: ["acquisition", "landing"] },
      { index: 2, sourceId: "src-web-1", startAt: "2026-12-10T09:00:00.000Z", endAt: "2026-12-10T09:05:00.000Z", eventIds: ["evt-3", "evt-4"], kinds: ["content", "form"] },
      { index: 3, sourceId: "src-crm-1", startAt: "2026-12-10T09:06:00.000Z", endAt: "2026-12-10T09:30:00.000Z", eventIds: ["evt-5", "evt-6"], kinds: ["purchase", "retention"] },
    ]);
    expect(timeline.stages).toEqual({
      discovery: { count: 1, eventIds: ["evt-1"] },
      interest: { count: 2, eventIds: ["evt-2", "evt-3"] },
      consideration: { count: 1, eventIds: ["evt-4"] },
      conversion: { count: 1, eventIds: ["evt-5"] },
      retention: { count: 1, eventIds: ["evt-6"] },
    });
    expect(Object.keys(timeline.stages)).toEqual([...JOURNEY_STAGES]); // every stage always present, an absent stage says zero
    expect(new Set(Object.values(JOURNEY_STAGE_BY_KIND))).toEqual(new Set([...JOURNEY_STAGES])); // every kind feeds exactly one stage
    // An unknown key has an empty, still fully-shaped timeline — never unknown.
    const empty = buildTimeline(journey, [], "nobody");
    expect(empty).toMatchObject({ eventsTotal: 0, firstSeen: null, lastSeen: null, sessions: [] });
    expect(empty.stages).toEqual({ discovery: { count: 0, eventIds: [] }, interest: { count: 0, eventIds: [] }, consideration: { count: 0, eventIds: [] }, conversion: { count: 0, eventIds: [] }, retention: { count: 0, eventIds: [] } });
    const build = () => JSON.stringify(buildTimeline(journey, [link()], "contact-42"));
    expect(build()).toBe(build()); // deterministic
  });

  it("falls back to anonymous after a revocation", () => {
    expect(resolveIdentity([revoked()], "contact-42").anonymous).toBe(true); // a revoked link asserts nothing
    expect(resolveIdentity([revoked(), link({ id: "link-2", basis: "form-submission", evidence: "Formulaire de contact décembre." })], "contact-42")).toMatchObject({ anonymous: false, contactId: "ct-1", basis: "form-submission" });
  });

  it("plans erasure exactly, and the note carries the law", () => {
    const ct1 = contact();
    const active42 = link({ id: "link-1" });
    const revoked42 = revoked({ id: "link-2" });
    const active99 = link({ id: "link-3", contactKey: "contact-99", basis: "purchase-order", evidence: "Commande n°7 reliée au compte." });
    const events = [
      event({ id: "evt-1" }),
      event({ id: "evt-2", kind: "form", contactKey: "contact-42", dedupKey: "form-42" }),
      event({ id: "evt-3", contactKey: "contact-99", dedupKey: "landing-99" }),
      event({ id: "evt-4", contactKey: "contact-77", dedupKey: "landing-77" }), // never linked: untouched by this erasure
    ];
    const manifest = erasureManifest(ct1, [active42, revoked42, active99], events);
    expect(manifest.linkIds).toEqual(["link-1", "link-2", "link-3"]); // every link of the contact goes, revoked or not
    expect(manifest.contactKeys).toEqual(["contact-42", "contact-99"]); // only the still-active keys are asserted identities
    expect(manifest.eventIds).toEqual(["evt-1", "evt-2", "evt-3"]); // exactly the events of those keys, never the unlinked one
    expect(JOURNEY_IDENTITY_NOTE).toContain("journey-identity-v1");
    expect(JOURNEY_IDENTITY_NOTE).toContain("l'anonyme reste anonyme");
    expect(JOURNEY_IDENTITY_NOTE).toContain("jamais fusionnés automatiquement");
  });
});
