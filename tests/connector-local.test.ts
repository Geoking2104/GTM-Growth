import { describe, expect, it } from "vitest";
import { journeyAdapterOf, type JourneyAdapter } from "../src/console/journey-adapters.js";
import type { JourneyEventSource } from "../src/console/journey-events.js";
import { validateConnectorDeclaration, type ConnectorDeclaration } from "../src/console/connector-sdk.js";
import {
  CONNECTOR_LOCAL_IDEMPOTENCY_KEY,
  buildConnectorLocalAudit,
  buildConnectorLocalAudits,
  connectorLocalCoverage,
  connectorLocalPathOf,
  connectorLocalPaths,
  mapConnectorLocalPage,
} from "../src/console/connector-local.js";

const at = "2026-12-01T00:00:00.000Z";
const source: JourneyEventSource = { id: "src-crm-1", channel: "crm", label: "CRM local", authorizedBy: "owner-1", authorizedAt: at, note: "" };
const record = (extra: Record<string, unknown> = {}) => ({
  externalId: "deal-1", type: "deal_won", contactKey: "contact-1",
  occurredAt: "2026-11-30T00:00:00.000Z", consentRef: "consent-local-1",
  detail: "Affaire gagnée importée localement.", ...extra,
});

const declarationOf = (extra: Record<string, unknown> = {}): ConnectorDeclaration => validateConnectorDeclaration({
  id: "conn-sdk-1", adapterId: "hubspot", label: "HubSpot production",
  readOperations: ["deals.list"], writeOperations: [], writes: "off",
  scopes: ["crm.objects.deals.read"], mapping: { deal_won: "purchase", lead: "acquisition" },
  pageSize: 50, maxCallsPerRun: 5, maxCallsPerDay: 100, maxCostUnitsPerMonth: 1000,
  maxRetries: 2, idempotencyKey: "adapter:externalId", credentialHandling: "operatorRef",
  retentionDays: 365, disconnectBehavior: "retain", note: "Contrat de production.",
  ...extra,
}, journeyAdapterOf("hubspot"), "owner-1", at);

describe("connector local module (G09.03)", () => {
  it("declares the local path of every adapter without any provider", () => {
    const paths = connectorLocalPaths();
    expect(paths).toHaveLength(5);
    for (const path of paths) {
      const adapter = journeyAdapterOf(path.adapterId) as JourneyAdapter;
      expect(path).toMatchObject({ version: 1, kind: adapter.kind, sourceChannel: adapter.sourceChannel, label: adapter.label });
      expect(path.recordKinds).toEqual(adapter.recordKinds);
      expect(path.maxRecordsPerRun).toBe(200);
      expect(path.idempotencyKey).toBe(CONNECTOR_LOCAL_IDEMPOTENCY_KEY);
      expect(path.costUnits).toBe(0); // a declared zero, never an estimate
      expect(path.providerRequired).toBe(false);
      expect(path.connectionRequired).toBe(false);
      expect(path.qualificationRequired).toBe(false);
      expect(path.credentialRequired).toBe(false);
    }
  });

  it("maps local records into the journey event schema with local provenance", () => {
    const adapter = journeyAdapterOf("hubspot");
    const events = mapConnectorLocalPage(adapter, [record(), record({ externalId: "deal-2", type: "lead", contactKey: "contact-2", detail: "Piste locale." })], source, "owner-1", at);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ id: "deal-1", sourceId: "src-crm-1", kind: "purchase", contactKey: "contact-1", consentRef: "consent-local-1", dedupKey: "local:deal-1", importedBy: "owner-1" });
    expect(events[1]).toMatchObject({ id: "deal-2", kind: "acquisition", dedupKey: "local:deal-2" }); // the adapter's own mapping, unchanged
    expect(events[0].amount).toBeNull(); // an amount is only ever a purchase fact
    const purchased = mapConnectorLocalPage(adapter, [record({ amount: { currency: "EUR", minorUnits: 4200 } })], source, "owner-1", at);
    expect(purchased[0].amount).toEqual({ currency: "EUR", minorUnits: 4200 });
  });

  it("refuses unknown record types, out-of-bounds pages and duplicate keys fail-closed", () => {
    const adapter = journeyAdapterOf("hubspot");
    expect(() => mapConnectorLocalPage(adapter, [record({ type: "unknown_kind" })], source, "owner-1", at)).toThrow(/Type d'enregistrement inconnu/);
    expect(() => mapConnectorLocalPage(adapter, [], source, "owner-1", at)).toThrow(/Un lot d'enregistrements local requis/);
    expect(() => mapConnectorLocalPage(adapter, Array.from({ length: 201 }, (_, i) => record({ externalId: `deal-${i}` })), source, "owner-1", at)).toThrow(/Un lot d'enregistrements local requis/);
    expect(() => mapConnectorLocalPage(adapter, [record(), record({ contactKey: "contact-2" })], source, "owner-1", at)).toThrow(/en double dans le lot local/);
  });

  it("follows the journey event validation: consent, dates and amounts are never invented", () => {
    const adapter = journeyAdapterOf("hubspot");
    expect(() => mapConnectorLocalPage(adapter, [record({ consentRef: "" })], source, "owner-1", at)).toThrow(/consentement requis/);
    expect(() => mapConnectorLocalPage(adapter, [record({ occurredAt: "2027-01-01T00:00:00.000Z" })], source, "owner-1", at)).toThrow(/futur refusé/);
    expect(() => mapConnectorLocalPage(adapter, [record({ type: "lead", amount: { currency: "EUR", minorUnits: 100 } })], source, "owner-1", at)).toThrow(/Montant autorisé uniquement pour un événement purchase/);
    expect(() => mapConnectorLocalPage(adapter, [record({ detail: "" })], source, "owner-1", at)).toThrow(/Détail d'événement requis/);
  });

  it("keeps a local path per adapter independent of any declaration", () => {
    const path = connectorLocalPathOf(journeyAdapterOf("shopify"));
    expect(path).toMatchObject({ adapterId: "shopify", kind: "commerce", sourceChannel: "ecommerce" });
    expect(path.recordKinds).toEqual({ order: "purchase", subscription: "retention", checkout: "form" });
    expect(path.providerRequired).toBe(false); // the local path exists before and without any G09.01 declaration
  });

  it("audits the local parity of every declared connector contract", () => {
    const declaration = declarationOf();
    const audit = buildConnectorLocalAudit(declaration);
    expect(audit).toMatchObject({ version: 1, declarationId: "conn-sdk-1", adapterId: "hubspot", label: "HubSpot production" });
    expect(audit.coveredKinds).toEqual(["deal_won", "lead"]);
    expect(audit.uncoveredKinds).toEqual([]);
    expect(audit.parity).toBe(true); // computed, never presumed
    expect(audit.connectorCostUnitsPerMonth).toBe(1000);
    expect(audit.localCostUnitsPerMonth).toBe(0); // the local path costs a declared zero
    expect(audit.localPath.providerRequired).toBe(false);
  });

  it("reports uncovered mapping kinds honestly and summarizes the coverage", () => {
    /** A future declaration could drift from its adapter contract; the audit
     * must report the gap honestly instead of presuming parity. The crafted
     * object simulates that divergence without weakening validation. */
    const drifted = { ...declarationOf(), mapping: { deal_won: "purchase", secret_kind: "call" } } as unknown as ConnectorDeclaration;
    const audits = buildConnectorLocalAudits([declarationOf(), drifted]);
    expect(audits).toHaveLength(2);
    expect(audits[1].parity).toBe(false);
    expect(audits[1].uncoveredKinds).toEqual(["secret_kind"]); // a gap is reported, never silently absorbed
    const coverage = connectorLocalCoverage(audits);
    expect(coverage).toEqual({ version: 1, audited: 2, covered: 1, missingLocalPath: ["conn-sdk-1"], providerRequired: false });
  });
});
