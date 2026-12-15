import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { journeyEventsRoutes } from "../src/console/journey-events-routes.js";
import { connectorSdkRoutes } from "../src/console/connector-sdk-routes.js";
import { connectorLocalRoutes } from "../src/console/connector-local-routes.js";
import { countRuns } from "../src/console/connector-local-store.js";
import { countEvents, countSources } from "../src/console/journey-events-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "connector-local-"));
/** Fresh ops store per test: local import runs and journey events live in
 * the shared operations sqlite store, next to the G09.01 declarations. */
const useStores = () => {
  process.env.OPS_STORE_PATH = dir();
};
afterEach(() => {
  closeOpsStores();
  delete process.env.OPS_STORE_PATH;
  vi.unstubAllEnvs();
});

const tenant = (id = "client-one"): Tenant => ({ id, name: id, mode: "organization", issuer: "https://auth.example/realms/workspace", domains: ["example.com"], emailDomains: ["example.com"], gscProperties: ["sc-domain:example.com"], ga4Properties: ["123"], bingSites: ["https://example.com/"], gtmContainers: ["accounts/1/containers/2"], branding: {}, identityProviders: [], status: "active", createdAt: "2026-01-01T00:00:00Z" });
const ctx = (extra: Record<string, unknown> = {}) => ({
  url: "",
  body: {},
  user: { sub: "owner-1", preferred_username: "owner-1" },
  tenancy: { tenant: tenant(), role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] },
  ...extra,
}) as unknown as HandlerContext;
const otherTenantCtx = () => ctx({ tenancy: { tenant: tenant("blogilvista"), role: "tenant-admin", platformAdmin: false, memberships: [{ id: "blogilvista", role: "tenant-admin" }] } });

const routeMap = () => connectorLocalRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const eventRouteMap = () => journeyEventsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const sdkRouteMap = () => connectorSdkRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

const localRecord = (extra: Record<string, unknown> = {}) => ({
  externalId: "deal-1", type: "deal_won", contactKey: "contact-1",
  occurredAt: "2026-11-30T00:00:00.000Z", consentRef: "consent-local-1",
  detail: "Affaire gagnée importée localement.", ...extra,
});
const runBody = (extra: Record<string, unknown> = {}) => ({
  id: "local-run-1", adapterId: "hubspot", sourceId: "src-crm-1",
  records: [localRecord()], ...extra,
});

/** The tenant's own local source, declared through the real G05.01 routes —
 * no provider, no connection, no qualification is ever needed. */
const declareSource = async (id = "src-crm-1", channel = "crm") => {
  const events = eventRouteMap();
  await events.get("/journey-events/source-save")!.handler(ctx({ body: { id, channel, label: "Import local" } }));
};

type Run = { id: string; adapterId: string; sourceId: string; requested: number; mapped: string[]; duplicates: Array<{ id: string; dedupKey: string }>; costUnits: number; importedBy: string };
type Path = { adapterId: string; costUnits: number; providerRequired: boolean; connectionRequired: boolean; qualificationRequired: boolean; credentialRequired: boolean; recordKinds: Record<string, string> };
type Audit = { declarationId: string; adapterId: string; parity: boolean; coveredKinds: string[]; uncoveredKinds: string[]; connectorCostUnitsPerMonth: number; localCostUnitsPerMonth: number };
type Coverage = { audited: number; covered: number; missingLocalPath: string[] };

describe("connector local routes (G09.03)", () => {
  it("guards the local routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/connector-local/import-run", "/connector-local/run-delete"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/connector-local/paths", "/connector-local/audit", "/connector-local/run-list"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/connector-local/run-list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/connector-local/import-run")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/connector-local/import-run")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // a local import is administrator-supervised
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/connector-local/import-run")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never imports
    await expect(map.get("/connector-local/import-run")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'import local requis/);
    await expect(map.get("/connector-local/import-run")!.handler(ctx({ body: { id: "local-run-1" } }))).rejects.toThrow(/Adaptateur inconnu/);
    await expect(map.get("/connector-local/import-run")!.handler(ctx({ body: { id: "local-run-1", adapterId: "hubspot" } }))).rejects.toThrow(/Source d'événement requise/);
    await declareSource();
    await expect(map.get("/connector-local/import-run")!.handler(ctx({ body: { id: "local-run-1", adapterId: "hubspot", sourceId: "missing" } }))).rejects.toThrow(/Source d'événement introuvable/);
    await expect(map.get("/connector-local/import-run")!.handler(ctx({ body: { id: "local-run-1", adapterId: "shopify", sourceId: "src-crm-1" } }))).rejects.toThrow(/Canal de source incohérent/); // ecommerce adapter, crm source
    await expect(map.get("/connector-local/import-run")!.handler(ctx({ body: { id: "local-run-1", adapterId: "hubspot", sourceId: "src-crm-1", records: [] } }))).rejects.toThrow(/Un lot d'enregistrements local requis/);
    await expect(map.get("/connector-local/run-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'import local requis/);
    await expect(map.get("/connector-local/run-delete")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Import local introuvable/);
  });

  it("imports locally without any provider, connection or qualification, at a declared zero cost", async () => {
    useStores();
    const map = routeMap();
    await declareSource();
    expect(countSources("client-one")).toBe(1);
    const run = await map.get("/connector-local/import-run")!.handler(ctx({ body: runBody() })) as { run: Run; note: string };
    expect(run.note).toContain("connector-local-v1");
    expect(run.run).toMatchObject({ id: "local-run-1", adapterId: "hubspot", sourceId: "src-crm-1", requested: 1, mapped: ["deal-1"], duplicates: [], costUnits: 0, importedBy: "owner-1" });
    expect(countEvents("client-one")).toBe(1); // the records really landed in the shared journey event store
    expect(countRuns("client-one")).toBe(1);
    /** No qualification, no connection and no declaration were ever required:
     * the whole import ran through the local path alone. */
    /** Idempotent per id: re-running the same run id corrects in place. */
    await map.get("/connector-local/import-run")!.handler(ctx({ body: runBody({ records: [localRecord({ detail: "Affaire corrigée localement." })] }) }));
    expect(countRuns("client-one")).toBe(1);
    expect(countEvents("client-one")).toBe(1);
    const corrected = await map.get("/connector-local/run-list")!.handler(ctx()) as { runs: Run[] };
    expect(corrected.runs).toHaveLength(1);
    expect(corrected.runs[0]).toMatchObject({ id: "local-run-1", mapped: ["deal-1"], duplicates: [] });
    /** A duplicate is reported, never merged: an earlier event carrying the
     * same local dedup key under a different id is reported back. */
    const events = eventRouteMap();
    await events.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-crm-1", events: [
      { id: "evt-pre", sourceId: "src-crm-1", kind: "purchase", contactKey: "contact-9", occurredAt: "2026-11-29T00:00:00.000Z", consentRef: "consent-pre", dedupKey: "local:deal-2", detail: "Précédent import local." },
    ] } }));
    const duplicated = await map.get("/connector-local/import-run")!.handler(ctx({ body: runBody({ id: "local-run-2", records: [localRecord({ externalId: "deal-2" })] }) })) as { run: Run };
    expect(duplicated.run.mapped).toEqual([]);
    expect(duplicated.run.duplicates).toEqual([{ id: "deal-2", dedupKey: "local:deal-2" }]);
    expect(countEvents("client-one")).toBe(2); // the duplicate was reported, never stored twice
    expect(countRuns("client-one")).toBe(2);
    /** The tenant scope of every declared page is checked. */
    await expect(map.get("/connector-local/import-run")!.handler(ctx({ body: runBody({ id: "local-run-3", records: [localRecord({ externalId: "deal-3", pageUrl: "https://other.example/deal" })] }) }))).rejects.toThrow(/hors périmètre client/);
    expect(countRuns("client-one")).toBe(2); // nothing was stored from the refused run
  });

  it("declares the local paths of every adapter and audits the declared connectors", async () => {
    useStores();
    const map = routeMap();
    const paths = await map.get("/connector-local/paths")!.handler(ctx()) as { version: number; paths: Path[]; note: string };
    expect(paths.version).toBe(1);
    expect(paths.paths).toHaveLength(5);
    for (const path of paths.paths) {
      expect(path.costUnits).toBe(0);
      expect(path.providerRequired).toBe(false);
      expect(path.connectionRequired).toBe(false);
      expect(path.qualificationRequired).toBe(false);
      expect(path.credentialRequired).toBe(false);
    }
    expect(paths.paths.find((path) => path.adapterId === "shopify")!.recordKinds).toEqual({ order: "purchase", subscription: "retention", checkout: "form" });
    expect(paths.note).toContain("sans fournisseur payant obligatoire");
    /** Before any declaration the audit is honestly empty. */
    const empty = await map.get("/connector-local/audit")!.handler(ctx()) as { audits: Audit[]; coverage: Coverage };
    expect(empty.audits).toEqual([]);
    expect(empty.coverage).toEqual({ version: 1, audited: 0, covered: 0, missingLocalPath: [], providerRequired: false });
    /** Declaring a G09.01 connector keeps its local path: parity is computed. */
    const sdk = sdkRouteMap();
    await sdk.get("/connector-sdk/declaration-save")!.handler(ctx({ body: {
      id: "conn-sdk-1", adapterId: "hubspot", label: "HubSpot production",
      readOperations: ["deals.list"], writeOperations: [], writes: "off",
      scopes: ["crm.objects.deals.read"], mapping: { deal_won: "purchase", lead: "acquisition" },
      pageSize: 50, maxCallsPerRun: 5, maxCallsPerDay: 100, maxCostUnitsPerMonth: 1000,
      maxRetries: 2, idempotencyKey: "adapter:externalId", credentialHandling: "operatorRef",
      retentionDays: 365, disconnectBehavior: "retain", note: "Contrat de production.",
    } }));
    const audited = await map.get("/connector-local/audit")!.handler(ctx()) as { audits: Audit[]; coverage: Coverage };
    expect(audited.audits).toHaveLength(1);
    expect(audited.audits[0]).toMatchObject({ declarationId: "conn-sdk-1", adapterId: "hubspot", parity: true, coveredKinds: ["deal_won", "lead"], uncoveredKinds: [], connectorCostUnitsPerMonth: 1000, localCostUnitsPerMonth: 0 });
    expect(audited.coverage).toEqual({ version: 1, audited: 1, covered: 1, missingLocalPath: [], providerRequired: false });
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await declareSource();
    await map.get("/connector-local/import-run")!.handler(ctx({ body: runBody() }));
    const other = otherTenantCtx();
    expect((await map.get("/connector-local/run-list")!.handler(other) as { runs: Run[] }).runs).toHaveLength(0);
    await expect(map.get("/connector-local/run-delete")!.handler({ ...other, body: { id: "local-run-1" } })).rejects.toThrow(/Import local introuvable/); // no cross-tenant run leak
    const otherAudit = await map.get("/connector-local/audit")!.handler(other) as { audits: Audit[]; coverage: Coverage };
    expect(otherAudit.audits).toEqual([]); // the other tenant has its own declarations only
    expect(countRuns("blogilvista")).toBe(0);
    expect(countRuns("client-one")).toBe(1);
    /** Deleting a local run is real; the imported events stay with their local provenance. */
    const deleted = await map.get("/connector-local/run-delete")!.handler(ctx({ body: { id: "local-run-1" } })) as { deleted: string };
    expect(deleted.deleted).toBe("local-run-1");
    expect(countRuns("client-one")).toBe(0); // deletion is real
    expect(countEvents("client-one")).toBe(1); // the journey events stay
    await expect(map.get("/connector-local/run-delete")!.handler(ctx({ body: { id: "local-run-1" } }))).rejects.toThrow(/Import local introuvable/);
  });
});
