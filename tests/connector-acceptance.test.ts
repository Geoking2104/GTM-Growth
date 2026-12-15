import { describe, expect, it } from "vitest";
import { journeyAdapterOf, type JourneyAdapterId } from "../src/console/journey-adapters.js";
import type { JourneyAdapterQualification } from "../src/console/journey-adapters.js";
import {
  CONNECTOR_ACCEPTANCE_NEGATIVE_CHECKS,
  buildConnectorAcceptancePanels,
  connectorAcceptanceCoverage,
  latestConnectorAcceptance,
  validateConnectorAcceptance,
  type ConnectorAcceptance,
} from "../src/console/connector-acceptance.js";

const at = "2026-12-14T12:00:00.000Z";
const fixtureRecord = (extra: Record<string, unknown> = {}) => ({
  externalId: "order-1001", type: "order", contactKey: "contact-1",
  occurredAt: "2026-12-10T00:00:00.000Z", consentRef: "consent-acceptance-1",
  detail: "Commande de la fixture d'acceptation.", amount: { currency: "EUR", minorUnits: 4900 }, ...extra,
});
const negativeChecks = (extra: Array<Record<string, unknown>> = []) =>
  CONNECTOR_ACCEPTANCE_NEGATIVE_CHECKS.map((check) => ({ check, verdict: "refused" }))
    .map((entry) => extra.find((override) => override.check === entry.check) ?? entry);
const acceptanceInput = (extra: Record<string, unknown> = {}) => ({
  id: "acceptance-1", adapterId: "shopify", kind: "authorized-sandbox",
  evidence: "Bac à sable autorisé réel du pilote, accès lecture vérifié.",
  fixtureRecords: [fixtureRecord(), fixtureRecord({ externalId: "order-1002", type: "subscription", detail: "Abonnement de la fixture.", amount: undefined })],
  negativeChecks: negativeChecks(), writes: "off", note: "Première acceptation.",
  ...extra,
});

describe("connector acceptance module (G09.04)", () => {
  it("validates a complete acceptance per kind, fixtures mapped through the adapter contract", () => {
    const acceptance = validateConnectorAcceptance(acceptanceInput(), "owner-1", at);
    expect(acceptance).toMatchObject({ id: "acceptance-1", adapterId: "shopify", kind: "authorized-sandbox", writes: "off", acceptedBy: "owner-1", acceptedAt: at });
    expect(acceptance.evidence).toBe("Bac à sable autorisé réel du pilote, accès lecture vérifié.");
    expect(acceptance.fixture).toEqual({
      records: 2,
      mappedIds: ["order-1001", "order-1002"],
      dedupKeys: ["shopify:order-1001", "shopify:order-1002"],
      kinds: ["purchase", "retention"], // the adapter's own mapping, unchanged
    });
    expect(acceptance.negativeChecks).toHaveLength(6);
    expect(acceptance.negativeChecks.every((entry) => entry.verdict === "refused")).toBe(true);
    const pilot = validateConnectorAcceptance(acceptanceInput({ id: "acceptance-2", kind: "consenting-pilot" }), "owner-1", at);
    expect(pilot.kind).toBe("consenting-pilot"); // the two accepted kinds
  });

  it("refuses unknown kinds, missing evidence and non-off write policies fail-closed", () => {
    expect(() => validateConnectorAcceptance(acceptanceInput({ kind: "simulated" }), "owner-1", at)).toThrow(/Type d'acceptation requis/);
    expect(() => validateConnectorAcceptance(acceptanceInput({ evidence: "" }), "owner-1", at)).toThrow(/Justification d'acceptation requise/);
    expect(() => validateConnectorAcceptance(acceptanceInput({ writes: "draft" }), "owner-1", at)).toThrow(/écriture off est acceptée/); // external writes stay off by default
    expect(() => validateConnectorAcceptance(acceptanceInput({ id: "mauvais id!" }), "owner-1", at)).toThrow(/Identifiant d'acceptation requis/);
  });

  it("refuses invalid fixtures fail-closed: bounds, unknown types, duplicates, future dates", () => {
    expect(() => validateConnectorAcceptance(acceptanceInput({ fixtureRecords: [] }), "owner-1", at)).toThrow(/Une fixture d'enregistrements requise/);
    expect(() => validateConnectorAcceptance(acceptanceInput({ fixtureRecords: [{ ...fixtureRecord(), type: "unknown_kind" }] }), "owner-1", at)).toThrow(/Type d'enregistrement inconnu/);
    expect(() => validateConnectorAcceptance(acceptanceInput({ fixtureRecords: [fixtureRecord(), fixtureRecord({ contactKey: "contact-2" })] }), "owner-1", at)).toThrow(/en double dans la fixture/);
    expect(() => validateConnectorAcceptance(acceptanceInput({ fixtureRecords: [{ ...fixtureRecord(), occurredAt: "2027-01-01T00:00:00.000Z" }] }), "owner-1", at)).toThrow(/futur refusé/);
    expect(() => validateConnectorAcceptance(acceptanceInput({ fixtureRecords: [{ ...fixtureRecord(), consentRef: "" }] }), "owner-1", at)).toThrow(/consentement requis/);
  });

  it("requires every negative permission check, each recorded as a refusal", () => {
    expect(() => validateConnectorAcceptance(acceptanceInput({ negativeChecks: [] }), "owner-1", at)).toThrow(/six contrôles de permission négatifs sont requis/);
    const missingOne = [...negativeChecks().slice(0, 5), negativeChecks()[0]]; // six entries, one duplicated, one missing
    expect(() => validateConnectorAcceptance(acceptanceInput({ negativeChecks: missingOne }), "owner-1", at)).toThrow(/Contrôle négatif manquant/);
    expect(() => validateConnectorAcceptance(acceptanceInput({ negativeChecks: negativeChecks([{ check: "external-write", verdict: "passed" }]) }), "owner-1", at)).toThrow(/ne peut être consigné que comme refus/);
    expect(() => validateConnectorAcceptance(acceptanceInput({ negativeChecks: negativeChecks([{ check: "unqualified-import", verdict: "allowed" }]) }), "owner-1", at)).toThrow(/ne peut être consigné que comme refus/);
  });

  it("resolves the latest acceptance per adapter deterministically", () => {
    const first = validateConnectorAcceptance(acceptanceInput(), "owner-1", at);
    const second = validateConnectorAcceptance(acceptanceInput({ id: "acceptance-2", evidence: "Pilote consentant vérifié en production." }), "owner-2", "2026-12-15T00:00:00.000Z");
    expect(latestConnectorAcceptance([first, second], "shopify")?.id).toBe("acceptance-2");
    expect(latestConnectorAcceptance([first, second], "hubspot" as JourneyAdapterId)).toBeNull();
  });

  it("computes the panels and verdicts honestly from the stored records", () => {
    const qualification = (adapterId: string, status: string, qualifiedAt: string): JourneyAdapterQualification =>
      ({ id: `qual-${adapterId}`, adapterId: adapterId as JourneyAdapterQualification["adapterId"], status: status as JourneyAdapterQualification["status"], evidence: "Bac à sable autorisé réel.", qualifiedBy: "owner-1", qualifiedAt, note: "" });
    const acceptance = validateConnectorAcceptance(acceptanceInput(), "owner-1", at);
    /** Unqualified adapter, no acceptance: verdict unqualified. */
    let panels = buildConnectorAcceptancePanels([], []);
    expect(panels).toHaveLength(5);
    expect(panels.every((panel) => panel.verdict === "unqualified")).toBe(true);
    expect(panels.find((panel) => panel.adapterId === "shopify")).toMatchObject({ adapterId: "shopify", kind: null, evidence: null, qualification: null, fixture: null, verdict: "unqualified" });
    /** Qualified adapter without acceptance: qualified-pending. */
    panels = buildConnectorAcceptancePanels([], [qualification("shopify", "qualified", at)]);
    expect(panels.find((panel) => panel.adapterId === "shopify")?.verdict).toBe("qualified-pending");
    /** Qualified with a complete acceptance: accepted. */
    panels = buildConnectorAcceptancePanels([acceptance], [qualification("shopify", "qualified", at)]);
    const accepted = panels.find((panel) => panel.adapterId === "shopify");
    expect(accepted).toMatchObject({ verdict: "accepted", kind: "authorized-sandbox", writes: "off" });
    expect(accepted?.fixture?.records).toBe(2);
    expect(accepted?.negativeChecks).toHaveLength(6);
    /** A pending or refused qualification never yields an acceptance. */
    panels = buildConnectorAcceptancePanels([acceptance], [qualification("shopify", "pending", at)]);
    expect(panels.find((panel) => panel.adapterId === "shopify")?.verdict).toBe("unqualified");
  });

  it("never presumes parity: a drifted stored acceptance stays pending, and coverage reports it honestly", () => {
    const qualification: JourneyAdapterQualification = { id: "qual-shopify", adapterId: "shopify", status: "qualified", evidence: "Bac à sable autorisé réel.", qualifiedBy: "owner-1", qualifiedAt: at, note: "" };
    const acceptance = validateConnectorAcceptance(acceptanceInput(), "owner-1", at);
    /** A future drift (a stored acceptance losing a check or enabling
     * writes) is reported honestly by the computed verdict. */
    const drifted = { ...acceptance, negativeChecks: acceptance.negativeChecks.slice(0, 5) } as unknown as ConnectorAcceptance;
    const driftedWrites = { ...acceptance, writes: "draft" } as unknown as ConnectorAcceptance;
    let panels = buildConnectorAcceptancePanels([drifted], [qualification]);
    expect(panels.find((panel) => panel.adapterId === "shopify")?.verdict).toBe("qualified-pending"); // incomplete checks void acceptance
    panels = buildConnectorAcceptancePanels([driftedWrites], [qualification]);
    expect(panels.find((panel) => panel.adapterId === "shopify")?.verdict).toBe("qualified-pending"); // writes must be off
    const coverage = connectorAcceptanceCoverage(panels);
    expect(coverage).toMatchObject({ version: 1, adapters: 5, accepted: 0, qualifiedPending: 1 });
    expect(coverage.unqualified).toHaveLength(4);
    expect(coverage.externalWritesOff).toBe(false); // the drift is reported, never absorbed
    const full = connectorAcceptanceCoverage(buildConnectorAcceptancePanels([acceptance], [qualification]));
    expect(full).toMatchObject({ accepted: 1, qualifiedPending: 0 });
    expect(full.unqualified).toEqual(["prestashop", "woocommerce", "hubspot", "pipedrive"]);
    expect(full.externalWritesOff).toBe(true);
  });
});
