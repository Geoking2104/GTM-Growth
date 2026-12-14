import { describe, expect, it } from "vitest";
import { journeyAdapterOf, type JourneyAdapterConnection, type JourneyAdapterQualification } from "../src/console/journey-adapters.js";
import type { JourneyAdapterRunRecord } from "../src/console/journey-adapters-store.js";
import { validateConnectorDeclaration, type ConnectorDeclaration } from "../src/console/connector-sdk.js";
import {
  CONNECTOR_ADMIN_VERSION,
  buildConnectorAdminPanels,
  validateConnectorAdminSettings,
  type ConnectorAdminSettings,
} from "../src/console/connector-admin.js";

const at = "2026-12-14T12:00:00.000Z";
const shopify = journeyAdapterOf("shopify");
const hubspot = journeyAdapterOf("hubspot");
const declarationBody = (extra: Record<string, unknown> = {}) => ({
  id: "conn-sdk-1", adapterId: "shopify", label: "Boutique principale",
  readOperations: ["orders.list"], writeOperations: [], writes: "off",
  scopes: ["read_orders"], mapping: { order: "purchase" },
  pageSize: 50, maxCallsPerRun: 5, maxCallsPerDay: 100, maxCostUnitsPerMonth: 0,
  maxRetries: 2, idempotencyKey: "adapter:externalId", credentialHandling: "operatorRef",
  retentionDays: 730, disconnectBehavior: "purge", note: "", ...extra,
});
const declaration = (extra: Record<string, unknown> = {}, adapter = shopify): ConnectorDeclaration =>
  validateConnectorDeclaration(declarationBody(extra), adapter, "owner-1", at);
const settings = (extra: Record<string, unknown> = {}): ConnectorAdminSettings =>
  validateConnectorAdminSettings({ id: "set-1", declarationId: "conn-sdk-1", freshnessDays: 7, ...extra }, "owner-1", at);
const connection = (extra: Partial<JourneyAdapterConnection> = {}): JourneyAdapterConnection => ({
  id: "conn-1", adapterId: "shopify", sourceId: "src-1", credentialRef: null,
  authorizedBy: "owner-1", authorizedAt: "2026-12-01T00:00:00.000Z", revokedAt: null, note: "", ...extra,
});
const qualification = (extra: Partial<JourneyAdapterQualification> = {}): JourneyAdapterQualification => ({
  id: "qual-1", adapterId: "shopify", status: "qualified", evidence: "Bac à sable autorisé réel.",
  qualifiedBy: "owner-1", qualifiedAt: "2026-12-01T00:00:00.000Z", note: "", ...extra,
});
const run = (extra: Partial<JourneyAdapterRunRecord> = {}): JourneyAdapterRunRecord => ({
  id: "run-1", connectionId: "conn-1", adapterId: "shopify", pages: 1, calls: 1, pageCursor: null,
  retryCount: 0, requested: 1, mapped: ["evt-1"], duplicates: [], ranBy: "owner-1", ranAt: at, ...extra,
});
const panels = (extra: { declarations?: ConnectorDeclaration[]; settings?: ConnectorAdminSettings[]; connections?: JourneyAdapterConnection[]; qualifications?: JourneyAdapterQualification[]; runs?: JourneyAdapterRunRecord[]; at?: string } = {}) =>
  buildConnectorAdminPanels(
    extra.declarations ?? [declaration()],
    extra.settings ?? [settings()],
    extra.connections ?? [connection()],
    extra.qualifications ?? [qualification()],
    extra.runs ?? [run()],
    extra.at ?? at,
  );

describe("connector admin module (G09.02)", () => {
  it("validates the freshness settings fail-closed, never a silent default", () => {
    expect(settings()).toMatchObject({ id: "set-1", declarationId: "conn-sdk-1", freshnessDays: 7, declaredBy: "owner-1", declaredAt: at });
    expect(() => validateConnectorAdminSettings({ id: "set x", declarationId: "conn-sdk-1", freshnessDays: 7 }, "owner-1", at)).toThrow(/Identifiant de réglage requis/);
    expect(() => validateConnectorAdminSettings({ id: "set-1", declarationId: "", freshnessDays: 7 }, "owner-1", at)).toThrow(/Connecteur déclaré requis/);
    expect(() => validateConnectorAdminSettings({ id: "set-1", declarationId: "conn-sdk-1", freshnessDays: 0 }, "owner-1", at)).toThrow(/Seuil de fraîcheur requis/);
    expect(() => validateConnectorAdminSettings({ id: "set-1", declarationId: "conn-sdk-1", freshnessDays: 91 }, "owner-1", at)).toThrow(/Seuil de fraîcheur requis/);
    expect(() => validateConnectorAdminSettings({ id: "set-1", declarationId: "conn-sdk-1", freshnessDays: "7" }, "owner-1", at)).toThrow(/Seuil de fraîcheur requis/);
    expect(() => validateConnectorAdminSettings({ id: "set-1", declarationId: "conn-sdk-1", freshnessDays: 7 }, "", at)).toThrow(/Déclarant requis/);
  });

  it("keeps every absent state explicitly unknown, never guessed", () => {
    const [panel] = panels({ connections: [], qualifications: [], runs: [] });
    expect(panel).toMatchObject({ version: CONNECTOR_ADMIN_VERSION, declarationId: "conn-sdk-1", adapterId: "shopify", label: "Boutique principale", writes: "off" });
    expect(panel.connections).toEqual([]);
    expect(panel.revokedConnectionIds).toEqual([]);
    expect(panel.qualification).toBeNull(); // no qualification declared, none invented
    expect(panel.health).toEqual({ runs: 0, mapped: 0, duplicates: 0, lastRunAt: null });
    expect(panel.freshness).toBe("unknown"); // no run, no freshness verdict
    expect(panel.quota).toEqual({ callsToday: 0, maxCallsPerDay: 100, withinDailyCalls: true });
  });

  it("shows a qualified, connected connector with a fresh import as current", () => {
    const [panel] = panels();
    expect(panel.qualification).toMatchObject({ status: "qualified", qualifiedBy: "owner-1" });
    expect(panel.connections).toEqual([{ id: "conn-1", authorizedBy: "owner-1", authorizedAt: "2026-12-01T00:00:00.000Z", revokedAt: null }]);
    expect(panel.health).toMatchObject({ runs: 1, mapped: 1, duplicates: 0, lastRunAt: at });
    expect(panel.freshness).toBe("current"); // the import of today is fresh against the declared threshold
    expect(panel.quota).toEqual({ callsToday: 1, maxCallsPerDay: 100, withinDailyCalls: true });
  });

  it("declares a connector stale only past its declared threshold", () => {
    const staleRun = run({ ranAt: "2026-12-06T12:00:00.000Z" }); // 8 days old
    const [stale] = panels({ runs: [staleRun] });
    expect(stale.freshness).toBe("stale");
    const boundaryRun = run({ ranAt: "2026-12-07T12:00:00.000Z" }); // exactly 7 days old
    const [boundary] = panels({ runs: [boundaryRun] });
    expect(boundary.freshness).toBe("current"); // at the threshold the import is still current
    // Without declared settings the freshness verdict stays unknown, even with a run.
    const [unknown] = panels({ settings: [] });
    expect(unknown.freshness).toBe("unknown");
  });

  it("shows durable revocations and the declared qualification state", () => {
    const [panel] = panels({
      connections: [connection(), connection({ id: "conn-2", revokedAt: "2026-12-10T00:00:00.000Z" })],
      qualifications: [qualification({ status: "refused" })],
    });
    expect(panel.revokedConnectionIds).toEqual(["conn-2"]); // revocation is durable and shown
    expect(panel.connections[1].revokedAt).toBe("2026-12-10T00:00:00.000Z");
    expect(panel.qualification).toMatchObject({ status: "refused" }); // the latest declared state, never a guess
  });

  it("counts the day's calls explicitly and never clamps an over-quota usage", () => {
    const bounded = declaration({ maxCallsPerRun: 2, maxCallsPerDay: 2 });
    const [panel] = panels({ declarations: [bounded], runs: [run({ calls: 2 }), run({ id: "run-2", calls: 1, mapped: ["evt-2"] })] });
    expect(panel.quota).toEqual({ callsToday: 3, maxCallsPerDay: 2, withinDailyCalls: false }); // 3 > 2 is reported, never absorbed
    const [yesterdayOnly] = panels({ runs: [run({ ranAt: "2026-12-13T12:00:00.000Z" })] });
    expect(yesterdayOnly.quota.callsToday).toBe(0); // only today's calls count against today's quota
  });

  it("keeps every connector's panel to its own connections, runs and settings", () => {
    const hubDeclaration = validateConnectorDeclaration({
      ...declarationBody({ id: "conn-sdk-crm", adapterId: "hubspot", label: "CRM", readOperations: ["deals.list"], scopes: ["crm.objects.deals.read"], mapping: { deal_won: "purchase" }, maxCallsPerDay: 50 }),
    }, hubspot, "owner-1", at);
    const [shop, crm] = panels({
      declarations: [declaration(), hubDeclaration],
      connections: [connection(), connection({ id: "conn-crm", adapterId: "hubspot" })],
      runs: [run({ calls: 3, duplicates: [{ id: "d-1", dedupKey: "shopify:d-1" }] }), run({ id: "run-crm", connectionId: "conn-crm", adapterId: "hubspot" })],
    });
    expect(shop.adapterId).toBe("shopify");
    expect(shop.quota.callsToday).toBe(3);
    expect(shop.health.duplicates).toBe(1); // duplicates are reported, never merged away
    expect(crm.adapterId).toBe("hubspot");
    expect(crm.connections.map((entry) => entry.id)).toEqual(["conn-crm"]); // no cross-connector leak
    expect(crm.quota).toEqual({ callsToday: 1, maxCallsPerDay: 50, withinDailyCalls: true });
    expect(crm.freshness).toBe("unknown"); // the shopify settings never apply to the CRM connector
  });
});
