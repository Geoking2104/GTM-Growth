import { describe, expect, it } from "vitest";
import type { JourneyEvent, JourneyEventSource } from "../src/console/journey-events.js";
import type { JourneyIdentityLink } from "../src/console/journey-identity.js";
import { journeyAdapterOf, type JourneyAdapterConnection, type JourneyAdapterQualification } from "../src/console/journey-adapters.js";
import type { SegmentRule } from "../src/console/journey-segments.js";
import {
  JOURNEY_CAMPAIGNS_VERSION,
  buildJourneyCampaignAudience,
  buildJourneyCampaignExecution,
  buildJourneyCampaignPreview,
  journeyCampaignAdapterOf,
  validateJourneyCampaign,
  validateJourneyCampaignControl,
  type JourneyCampaign,
  type JourneyCampaignControl,
} from "../src/console/journey-campaigns.js";

const at = "2026-12-14T00:00:00.000Z";
const source = (extra: Partial<JourneyEventSource> = {}): JourneyEventSource => ({
  id: "src-crm-1", channel: "crm", label: "CRM importé", authorizedBy: "owner-1",
  authorizedAt: "2026-11-01T00:00:00.000Z", note: "", ...extra,
});
const event = (extra: Partial<JourneyEvent> = {}): JourneyEvent => ({
  id: "evt-1", sourceId: "src-crm-1", kind: "acquisition", contactKey: "contact-1", pageUrl: null,
  occurredAt: "2026-12-01T00:00:00.000Z", consentRef: "consent-campaign-1", dedupKey: null, amount: null,
  detail: "Observé.", importedBy: "owner-1", importedAt: "2026-12-01T01:00:00.000Z", ...extra,
});
const rule = (extra: Partial<SegmentRule> = {}): SegmentRule => ({
  id: "rule-lifecycle-1", kind: "lifecycle", label: "Contacts actifs", basis: "Au moins un événement d'acquisition observé.",
  conditions: [{ type: "kindCount", kind: "acquisition", min: 1 }], note: "",
  declaredBy: "owner-1", declaredAt: "2026-12-01T00:00:00.000Z", ...extra,
});
const adapter = journeyAdapterOf("hubspot");
const connection = (extra: Partial<JourneyAdapterConnection> = {}): JourneyAdapterConnection => ({
  id: "conn-1", adapterId: "hubspot", sourceId: "src-crm-1", credentialRef: null,
  authorizedBy: "owner-1", authorizedAt: "2026-12-01T00:00:00.000Z", revokedAt: null, note: "", ...extra,
});
const qualification = (extra: Partial<JourneyAdapterQualification> = {}): JourneyAdapterQualification => ({
  id: "qual-1", adapterId: "hubspot", status: "qualified", evidence: "Bac à sable autorisé réel.",
  qualifiedBy: "owner-1", qualifiedAt: "2026-12-01T00:00:00.000Z", note: "", ...extra,
});
const campaign = (extra: Partial<JourneyCampaign> = {}): JourneyCampaign => ({
  id: "camp-1", label: "Réactivation décembre", connectionId: "conn-1", adapterId: "hubspot",
  segmentRuleId: "rule-lifecycle-1", subject: "On a pensé à vous", body: "Un message supervisé, jamais envoyé d'ici.",
  consentRef: "consent-campaign-1", maxRecipients: 100, status: "draft", note: "",
  createdBy: "owner-1", createdAt: "2026-12-01T00:00:00.000Z", ...extra,
});
const control = (extra: Partial<JourneyCampaignControl> = {}): JourneyCampaignControl => ({
  id: "ctrl-1", type: "unsubscribe", contactKey: "contact-5", reason: "Demande explicite du contact.",
  declaredBy: "owner-1", declaredAt: "2026-12-02T00:00:00.000Z", note: "", ...extra,
});

const events = (): JourneyEvent[] => [
  event({ id: "evt-1", contactKey: "contact-1", occurredAt: "2026-12-01T00:00:00.000Z" }),
  event({ id: "evt-2", contactKey: "contact-2", consentRef: "consent-other", occurredAt: "2026-12-01T00:00:00.000Z" }),
  event({ id: "evt-3", contactKey: "contact-3", occurredAt: "2026-12-01T00:00:00.000Z" }),
  event({ id: "evt-4", contactKey: "contact-4", occurredAt: "2026-12-01T00:00:00.000Z" }),
  event({ id: "evt-5", contactKey: "contact-5", occurredAt: "2026-12-01T00:00:00.000Z" }),
];
const controls = (): JourneyCampaignControl[] => [
  control({ id: "ctrl-unsub", type: "unsubscribe", contactKey: "contact-5" }),
  control({ id: "ctrl-suppr", type: "suppression", contactKey: "contact-3", reason: "Demande du client." }),
];

describe("journey campaigns module (G05.07)", () => {
  it("validates a campaign fail-closed, never a silent default", () => {
    const saved = validateJourneyCampaign({ id: "camp-1", label: "Réactivation décembre", connectionId: "conn-1", segmentRuleId: "rule-lifecycle-1", subject: "On a pensé à vous", body: "Un message supervisé.", consentRef: "consent-campaign-1", maxRecipients: 100 }, adapter, rule(), "owner-1", at);
    expect(saved).toMatchObject({ id: "camp-1", label: "Réactivation décembre", connectionId: "conn-1", adapterId: "hubspot", segmentRuleId: "rule-lifecycle-1", subject: "On a pensé à vous", consentRef: "consent-campaign-1", maxRecipients: 100, status: "draft", createdBy: "owner-1", createdAt: at });
    expect(() => validateJourneyCampaign({ id: "camp x", label: "L", connectionId: "conn-1", segmentRuleId: "rule-lifecycle-1", subject: "S", body: "B", consentRef: "c", maxRecipients: 1 }, adapter, rule(), "owner-1", at)).toThrow(/Identifiant de campagne requis/);
    expect(() => validateJourneyCampaign({ id: "camp-x", label: "", connectionId: "conn-1", segmentRuleId: "rule-lifecycle-1", subject: "S", body: "B", consentRef: "c", maxRecipients: 1 }, adapter, rule(), "owner-1", at)).toThrow(/Libellé de campagne requis/);
    expect(() => validateJourneyCampaign({ id: "camp-x", label: "L", connectionId: "conn-1", segmentRuleId: "rule-other", subject: "S", body: "B", consentRef: "c", maxRecipients: 1 }, adapter, rule(), "owner-1", at)).toThrow(/Règle de segment incohérente/);
    expect(() => validateJourneyCampaign({ id: "camp-x", label: "L", connectionId: "conn-1", segmentRuleId: "rule-lifecycle-1", subject: "", body: "B", consentRef: "c", maxRecipients: 1 }, adapter, rule(), "owner-1", at)).toThrow(/Objet de campagne requis/);
    expect(() => validateJourneyCampaign({ id: "camp-x", label: "L", connectionId: "conn-1", segmentRuleId: "rule-lifecycle-1", subject: "S", body: "", consentRef: "c", maxRecipients: 1 }, adapter, rule(), "owner-1", at)).toThrow(/Corps de campagne requis/);
    expect(() => validateJourneyCampaign({ id: "camp-x", label: "L", connectionId: "conn-1", segmentRuleId: "rule-lifecycle-1", subject: "S", body: "B", consentRef: "", maxRecipients: 1 }, adapter, rule(), "owner-1", at)).toThrow(/Référence de consentement requise/);
    expect(() => validateJourneyCampaign({ id: "camp-x", label: "L", connectionId: "conn-1", segmentRuleId: "rule-lifecycle-1", subject: "S", body: "B", consentRef: "c", maxRecipients: 0 }, adapter, rule(), "owner-1", at)).toThrow(/Nombre maximum de destinataires requis/);
    expect(() => validateJourneyCampaign({ id: "camp-x", label: "L", connectionId: "conn-1", segmentRuleId: "rule-lifecycle-1", subject: "S", body: "B", consentRef: "c", maxRecipients: 1 }, adapter, rule({ kind: "qualification" }), "owner-1", at)).toThrow(/type lifecycle/);
  });

  it("validates unsubscribe and suppression controls fail-closed", () => {
    const saved = validateJourneyCampaignControl({ id: "ctrl-1", type: "unsubscribe", contactKey: "contact-5", reason: "Demande explicite du contact." }, "owner-1", at);
    expect(saved).toMatchObject({ id: "ctrl-1", type: "unsubscribe", contactKey: "contact-5", reason: "Demande explicite du contact.", declaredBy: "owner-1", declaredAt: at });
    expect(() => validateJourneyCampaignControl({ id: "ctrl-x", type: "blacklist", contactKey: "contact-5", reason: "R" }, "owner-1", at)).toThrow(/Type de contrôle requis/);
    expect(() => validateJourneyCampaignControl({ id: "ctrl-x", type: "unsubscribe", contactKey: "", reason: "R" }, "owner-1", at)).toThrow(/Clé de contact requise/);
    expect(() => validateJourneyCampaignControl({ id: "ctrl-x", type: "suppression", contactKey: "contact-5", reason: "" }, "owner-1", at)).toThrow(/Motif de contrôle requis/);
    expect(() => validateJourneyCampaignControl({ id: "ctrl-x", type: "unsubscribe", contactKey: "contact-5", reason: "R" }, "", at)).toThrow(/Déclarant requis/);
  });

  it("resolves an authorized adapter only from a qualified, non-revoked connection", () => {
    expect(journeyCampaignAdapterOf(connection(), [qualification()])).toMatchObject({ id: "hubspot", kind: "crm" });
    expect(() => journeyCampaignAdapterOf(connection({ revokedAt: at }), [qualification()])).toThrow(/Connexion révoquée/);
    expect(() => journeyCampaignAdapterOf(connection(), [qualification({ status: "pending" })])).toThrow(/Adaptateur non qualifié/);
    expect(() => journeyCampaignAdapterOf(connection(), [])).toThrow(/Adaptateur non qualifié/);
  });

  it("builds the audience from the lifecycle segment, consent, unsubscribe and suppression", () => {
    const audience = buildJourneyCampaignAudience(campaign(), rule(), [source()], events(), [] as JourneyIdentityLink[], controls(), at);
    expect(audience.segmentContacts).toEqual(["contact-1", "contact-2", "contact-3", "contact-4", "contact-5"]);
    expect(audience.withConsent).toEqual(["contact-1", "contact-3", "contact-4", "contact-5"]);
    expect(audience.withoutConsent).toEqual(["contact-2"]); // no event carries the campaign consent reference
    expect(audience.unsubscribed).toEqual(["contact-5"]); // consent was present, then the unsubscribe control removed it
    expect(audience.suppressed).toEqual(["contact-3"]); // suppression is respected after unsubscribe
    expect(audience.eligible).toEqual(["contact-1", "contact-4"]);
    expect(audience.recipients).toEqual(["contact-1", "contact-4"]);
    expect(audience.truncated).toBe(false);
  });

  it("caps recipients at the declared bound and reports truncation", () => {
    const capped = buildJourneyCampaignAudience(campaign({ maxRecipients: 1 }), rule(), [source()], events(), [] as JourneyIdentityLink[], controls(), at);
    expect(capped.eligible).toEqual(["contact-1", "contact-4"]);
    expect(capped.recipients).toEqual(["contact-1"]);
    expect(capped.truncated).toBe(true); // the bound is explicit and never silently exceeded
  });

  it("builds a preview and a supervised execution with the same audience", () => {
    const preview = buildJourneyCampaignPreview(campaign(), rule(), [source()], events(), [] as JourneyIdentityLink[], controls(), at);
    expect(preview).toMatchObject({ version: JOURNEY_CAMPAIGNS_VERSION, campaignId: "camp-1", connectionId: "conn-1", adapterId: "hubspot", segmentRuleId: "rule-lifecycle-1", consentRef: "consent-campaign-1", at });
    expect(preview.audience.recipients).toEqual(["contact-1", "contact-4"]);
    const execution = buildJourneyCampaignExecution(campaign({ status: "tested" }), rule(), [source()], events(), [] as JourneyIdentityLink[], controls(), "owner-1", at);
    expect(execution).toMatchObject({ version: JOURNEY_CAMPAIGNS_VERSION, campaignId: "camp-1", executedBy: "owner-1", executedAt: at });
    expect(execution.audience).toEqual(preview.audience); // the execution sees exactly what the test mode previewed
  });

  it("keeps the campaign within its declared lifecycle rule and never invents a stage", () => {
    const audience = buildJourneyCampaignAudience(campaign(), rule({ conditions: [{ type: "kindCount", kind: "purchase", min: 1 }] }), [source()], events(), [] as JourneyIdentityLink[], controls(), at);
    expect(audience.segmentContacts).toEqual([]); // no contact is ever added to a lifecycle stage it did not match
    expect(audience.recipients).toEqual([]);
  });
});
