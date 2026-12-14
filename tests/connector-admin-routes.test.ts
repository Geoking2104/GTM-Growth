import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { connectorAdminRoutes } from "../src/console/connector-admin-routes.js";
import { connectorSdkRoutes } from "../src/console/connector-sdk-routes.js";
import { countSettings } from "../src/console/connector-admin-store.js";
import { countRuns } from "../src/console/journey-adapters-store.js";
import { journeyAdaptersRoutes } from "../src/console/journey-adapters-routes.js";
import { journeyEventsRoutes } from "../src/console/journey-events-routes.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "connector-admin-"));
/** Fresh ops store per test: the admin panels read the shared operations
 * sqlite store — connector declarations and settings, adapter
 * qualifications, connections and import runs, journey events. */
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

const routeMap = () => connectorAdminRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const sdkMap = () => connectorSdkRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const adaptersMap = () => journeyAdaptersRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const eventsMap = () => journeyEventsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const settingsBody = (extra: Record<string, unknown> = {}) => ({ id: "set-1", declarationId: "conn-sdk-1", freshnessDays: 7, ...extra });
const declarationBody = (extra: Record<string, unknown> = {}) => ({
  id: "conn-sdk-1", adapterId: "shopify", label: "Boutique principale",
  readOperations: ["orders.list"], writeOperations: [], writes: "off",
  scopes: ["read_orders"], mapping: { order: "purchase" },
  pageSize: 50, maxCallsPerRun: 5, maxCallsPerDay: 100, maxCostUnitsPerMonth: 0,
  maxRetries: 2, idempotencyKey: "adapter:externalId", credentialHandling: "operatorRef",
  retentionDays: 730, disconnectBehavior: "purge", note: "", ...extra,
});

/** Set up a real qualified shopify connector with one lawful import run,
 * through the real G05.01 and G05.03 routes. */
const importSetup = async () => {
  const events = eventsMap();
  const adapters = adaptersMap();
  await events.get("/journey-events/source-save")!.handler(ctx({ body: { id: "src-shop-1", channel: "ecommerce", label: "Boutique (parcours)" } }));
  await adapters.get("/journey-adapters/qualification-save")!.handler(ctx({ body: { id: "qual-1", adapterId: "shopify", status: "qualified", evidence: "Bac à sable autorisé Shopify n°42, piloté avec consentement écrit du 2026-12-10." } }));
  await adapters.get("/journey-adapters/connection-save")!.handler(ctx({ body: { id: "conn-shop-1", adapterId: "shopify", sourceId: "src-shop-1", credentialRef: "vault://shopify/prod", note: "Référence opérateur, jamais le secret." } }));
  await adapters.get("/journey-adapters/import-run")!.handler(ctx({ body: { id: "run-1", connectionId: "conn-shop-1", pages: 1, records: [{
    externalId: "order-1024", type: "order", contactKey: "customer-42", occurredAt: "2026-12-10T11:05:00.000Z",
    consentRef: "consent-shop-1024", amount: { currency: "EUR", minorUnits: 4900 }, detail: "Commande n°1024 confirmée et payée.",
  }] } }));
};

type Settings = { id: string; declarationId: string; freshnessDays: number };
type Panel = {
  version: number; declarationId: string; adapterId: string; label: string; writes: string;
  connections: Array<{ id: string; revokedAt: string | null }>; revokedConnectionIds: string[];
  qualification: { status: string; qualifiedBy: string } | null;
  health: { runs: number; mapped: number; duplicates: number; lastRunAt: string | null };
  freshness: string;
  quota: { callsToday: number; maxCallsPerDay: number; withinDailyCalls: boolean };
};

describe("connector admin routes (G09.02)", () => {
  it("guards the admin routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/connector-admin/settings-save", "/connector-admin/settings-delete"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/connector-admin/settings-list", "/connector-admin/panels"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/connector-admin/panels")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/connector-admin/settings-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/connector-admin/settings-save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // declaring freshness thresholds is administrator-only
    const robot = ctx({ body: settingsBody() });
    robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/connector-admin/settings-save")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never declares a threshold
    await expect(map.get("/connector-admin/settings-save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Connecteur déclaré requis/);
    await expect(map.get("/connector-admin/settings-save")!.handler(ctx({ body: settingsBody({ declarationId: "missing" }) }))).rejects.toThrow(/Connecteur déclaré introuvable/);
    const sdk = sdkMap();
    await sdk.get("/connector-sdk/declaration-save")!.handler(ctx({ body: declarationBody() }));
    await expect(map.get("/connector-admin/settings-save")!.handler(ctx({ body: settingsBody({ freshnessDays: 0 }) }))).rejects.toThrow(/Seuil de fraîcheur requis/);
    await expect(map.get("/connector-admin/settings-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de réglage requis/);
    await expect(map.get("/connector-admin/settings-delete")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Réglage introuvable/);
  });

  it("saves freshness settings idempotently, lists and really deletes", async () => {
    useStores();
    const map = routeMap();
    const sdk = sdkMap();
    await sdk.get("/connector-sdk/declaration-save")!.handler(ctx({ body: declarationBody() }));
    const saved = await map.get("/connector-admin/settings-save")!.handler(ctx({ body: settingsBody() })) as { settings: Settings; note: string };
    expect(saved.settings).toMatchObject({ id: "set-1", declarationId: "conn-sdk-1", freshnessDays: 7 });
    expect(saved.note).toContain("connector-admin-v1");
    await map.get("/connector-admin/settings-save")!.handler(ctx({ body: settingsBody({ freshnessDays: 14 }) }));
    expect(countSettings("client-one")).toBe(1); // idempotent per id, corrected in place
    const listed = await map.get("/connector-admin/settings-list")!.handler(ctx()) as { settings: Settings[] };
    expect(listed.settings).toHaveLength(1);
    expect(listed.settings[0].freshnessDays).toBe(14);
    const deleted = await map.get("/connector-admin/settings-delete")!.handler(ctx({ body: { id: "set-1" } })) as { deleted: string };
    expect(deleted.deleted).toBe("set-1");
    expect(countSettings("client-one")).toBe(0); // deletion is real
    await expect(map.get("/connector-admin/settings-delete")!.handler(ctx({ body: { id: "set-1" } }))).rejects.toThrow(/Réglage introuvable/);
  });

  it("builds the reusable panels from the tenant's own stores only", async () => {
    useStores();
    const map = routeMap();
    const sdk = sdkMap();
    await importSetup();
    await sdk.get("/connector-sdk/declaration-save")!.handler(ctx({ body: declarationBody() }));
    expect(countRuns("client-one")).toBe(1);
    // Without declared settings the freshness verdict stays unknown, never guessed.
    const before = await map.get("/connector-admin/panels")!.handler(ctx()) as { panels: Panel[]; note: string };
    expect(before.panels).toHaveLength(1);
    expect(before.panels[0]).toMatchObject({ version: 1, declarationId: "conn-sdk-1", adapterId: "shopify", label: "Boutique principale", writes: "off" });
    expect(before.panels[0].qualification).toMatchObject({ status: "qualified", qualifiedBy: "owner-1" });
    expect(before.panels[0].connections).toMatchObject([{ id: "conn-shop-1", revokedAt: null }]);
    expect(before.panels[0].revokedConnectionIds).toEqual([]);
    expect(before.panels[0].health).toMatchObject({ runs: 1, mapped: 1, duplicates: 0 });
    expect(before.panels[0].freshness).toBe("unknown");
    expect(before.panels[0].quota).toEqual({ callsToday: 1, maxCallsPerDay: 100, withinDailyCalls: true }); // today's run is counted against the declared quota
    expect(before.note).toContain("jamais devinée");
    await map.get("/connector-admin/settings-save")!.handler(ctx({ body: settingsBody() }));
    const after = await map.get("/connector-admin/panels")!.handler(ctx()) as { panels: Panel[] };
    expect(after.panels[0].freshness).toBe("current"); // the declared threshold turns the observed run into a verdict
    // A durable revocation is shown in the panel, and the panel never invents a state.
    const adapters = adaptersMap();
    await adapters.get("/journey-adapters/connection-revoke")!.handler(ctx({ body: { id: "conn-shop-1" } }));
    const revoked = await map.get("/connector-admin/panels")!.handler(ctx()) as { panels: Panel[] };
    expect(revoked.panels[0].revokedConnectionIds).toEqual(["conn-shop-1"]);
    expect(revoked.panels[0].connections[0].revokedAt).not.toBeNull();
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    const sdk = sdkMap();
    await importSetup();
    await sdk.get("/connector-sdk/declaration-save")!.handler(ctx({ body: declarationBody() }));
    await map.get("/connector-admin/settings-save")!.handler(ctx({ body: settingsBody() }));
    const other = otherTenantCtx();
    expect((await map.get("/connector-admin/settings-list")!.handler(other) as { settings: Settings[] }).settings).toHaveLength(0);
    expect((await map.get("/connector-admin/panels")!.handler(other) as { panels: Panel[] }).panels).toHaveLength(0); // no cross-tenant declaration leak
    await expect(map.get("/connector-admin/settings-save")!.handler({ ...other, body: settingsBody() })).rejects.toThrow(/Connecteur déclaré introuvable/); // the other tenant has no such declaration
    await expect(map.get("/connector-admin/settings-delete")!.handler({ ...other, body: { id: "set-1" } })).rejects.toThrow(/Réglage introuvable/);
    expect(countSettings("blogilvista")).toBe(0);
    expect(countSettings("client-one")).toBe(1);
  });
});
