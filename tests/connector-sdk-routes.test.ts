import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { connectorSdkRoutes } from "../src/console/connector-sdk-routes.js";
import { countDeclarations } from "../src/console/connector-sdk-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "connector-sdk-"));
/** Fresh ops store per test: connector declarations live in the shared
 * operations sqlite store, next to the journey stores they narrow. */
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

const routeMap = () => connectorSdkRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const declarationBody = (extra: Record<string, unknown> = {}) => ({
  id: "conn-sdk-1", adapterId: "shopify", label: "Boutique principale",
  readOperations: ["orders.list"], writeOperations: [], writes: "off",
  scopes: ["read_orders"], mapping: { order: "purchase" },
  pageSize: 50, maxCallsPerRun: 5, maxCallsPerDay: 100, maxCostUnitsPerMonth: 0,
  maxRetries: 2, idempotencyKey: "adapter:externalId", credentialHandling: "operatorRef",
  retentionDays: 730, disconnectBehavior: "purge", note: "", ...extra,
});

type Declaration = { id: string; adapterId: string; label: string; writes: string; maxCallsPerRun: number; maxCallsPerDay: number };
type Contract = { version: number; declarationId: string; adapterId: string; kind: string; sourceChannel: string; pagination: string; pageSize: number };
type Verdict = { allowed: boolean; refusals: string[]; withinDailyCalls: boolean; withinMonthlyCost: boolean };
type DisconnectPlan = { behavior: string; actions: string[] };

describe("connector SDK routes (G09.01)", () => {
  it("guards the connector routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/connector-sdk/declaration-save", "/connector-sdk/declaration-delete"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/connector-sdk/declaration-list", "/connector-sdk/contract", "/connector-sdk/quota-check"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/connector-sdk/declaration-list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/connector-sdk/declaration-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/connector-sdk/declaration-save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // declaring a connector contract is administrator-only
    const robot = ctx({ body: declarationBody() });
    robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/connector-sdk/declaration-save")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never declares a connector
    await expect(map.get("/connector-sdk/declaration-save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Adaptateur requis/);
    await expect(map.get("/connector-sdk/declaration-save")!.handler(ctx({ body: declarationBody({ adapterId: "blackhole" }) }))).rejects.toThrow(/Adaptateur inconnu/);
    await expect(map.get("/connector-sdk/declaration-save")!.handler(ctx({ body: declarationBody({ readOperations: ["inventory.list"] }) }))).rejects.toThrow(/hors contrat de l'adaptateur/);
    await expect(map.get("/connector-sdk/declaration-save")!.handler(ctx({ body: declarationBody({ credentialHandling: "inline" }) }))).rejects.toThrow(/référence opaque d'identifiant/);
    await expect(map.get("/connector-sdk/declaration-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de connecteur requis/);
    await expect(map.get("/connector-sdk/declaration-delete")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Connecteur introuvable/);
    await expect(map.get("/connector-sdk/contract")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de connecteur requis/);
    await expect(map.get("/connector-sdk/contract")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Connecteur introuvable/);
    await expect(map.get("/connector-sdk/quota-check")!.handler(ctx({ body: { id: "missing", requestedCalls: 1 } }))).rejects.toThrow(/Connecteur introuvable/);
  });

  it("saves declarations idempotently, lists and really deletes", async () => {
    useStores();
    const map = routeMap();
    const saved = await map.get("/connector-sdk/declaration-save")!.handler(ctx({ body: declarationBody() })) as { declaration: Declaration; note: string };
    expect(saved.declaration).toMatchObject({ id: "conn-sdk-1", adapterId: "shopify", label: "Boutique principale", writes: "off", maxCallsPerRun: 5, maxCallsPerDay: 100 });
    expect(saved.note).toContain("connector-sdk-v1");
    await map.get("/connector-sdk/declaration-save")!.handler(ctx({ body: declarationBody({ label: "Boutique principale (corrigée).", maxCallsPerRun: 3 }) }));
    expect(countDeclarations("client-one")).toBe(1); // idempotent per id, corrected in place
    const listed = await map.get("/connector-sdk/declaration-list")!.handler(ctx()) as { declarations: Declaration[]; note: string };
    expect(listed.declarations).toHaveLength(1);
    expect(listed.declarations[0].label).toBe("Boutique principale (corrigée).");
    expect(listed.declarations[0].maxCallsPerRun).toBe(3);
    expect(listed.note).toContain("chemin d'import local sans fournisseur payant obligatoire");
    const deleted = await map.get("/connector-sdk/declaration-delete")!.handler(ctx({ body: { id: "conn-sdk-1" } })) as { deleted: string };
    expect(deleted.deleted).toBe("conn-sdk-1");
    expect(countDeclarations("client-one")).toBe(0); // deletion is real
    await expect(map.get("/connector-sdk/declaration-delete")!.handler(ctx({ body: { id: "conn-sdk-1" } }))).rejects.toThrow(/Connecteur introuvable/);
  });

  it("shows the effective contract and refuses over-quota runs explicitly", async () => {
    useStores();
    const map = routeMap();
    await map.get("/connector-sdk/declaration-save")!.handler(ctx({ body: declarationBody() }));
    const contract = await map.get("/connector-sdk/contract")!.handler(ctx({ body: { id: "conn-sdk-1" } })) as { contract: Contract; disconnectPlan: DisconnectPlan; note: string };
    expect(contract.contract).toMatchObject({ version: 1, declarationId: "conn-sdk-1", adapterId: "shopify", kind: "commerce", sourceChannel: "ecommerce", pagination: "cursor", pageSize: 50 });
    expect(contract.disconnectPlan.behavior).toBe("purge"); // the declared behavior is shown, never guessed
    expect(contract.disconnectPlan.actions[1]).toMatch(/référence opaque d'identifiant est retirée/);
    const within = await map.get("/connector-sdk/quota-check")!.handler(ctx({ body: { id: "conn-sdk-1", requestedCalls: 2, callsToday: 98, costUnitsThisMonth: 0 } })) as { verdict: Verdict };
    expect(within.verdict).toEqual({ allowed: true, refusals: [], withinDailyCalls: true, withinMonthlyCost: true });
    const refused = await map.get("/connector-sdk/quota-check")!.handler(ctx({ body: { id: "conn-sdk-1", requestedCalls: 2, callsToday: 99, costUnitsThisMonth: 0 } })) as { verdict: Verdict };
    expect(refused.verdict.allowed).toBe(false); // an over-quota run is refused, never silently clamped
    expect(refused.verdict.refusals[0]).toMatch(/Quota quotidien d'appels dépassé/);
    await expect(map.get("/connector-sdk/quota-check")!.handler(ctx({ body: { id: "conn-sdk-1", requestedCalls: 6, callsToday: 0, costUnitsThisMonth: 0 } }))).rejects.toThrow(/Budget d'appels par exécution dépassé/);
    await expect(map.get("/connector-sdk/quota-check")!.handler(ctx({ body: { id: "conn-sdk-1", callsToday: 0, costUnitsThisMonth: 0 } }))).rejects.toThrow(/Appels demandés requis/);
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await map.get("/connector-sdk/declaration-save")!.handler(ctx({ body: declarationBody() }));
    const other = otherTenantCtx();
    expect((await map.get("/connector-sdk/declaration-list")!.handler(other) as { declarations: Declaration[] }).declarations).toHaveLength(0);
    await expect(map.get("/connector-sdk/contract")!.handler({ ...other, body: { id: "conn-sdk-1" } })).rejects.toThrow(/Connecteur introuvable/); // no cross-tenant contract leak
    await expect(map.get("/connector-sdk/quota-check")!.handler({ ...other, body: { id: "conn-sdk-1", requestedCalls: 1, callsToday: 0, costUnitsThisMonth: 0 } })).rejects.toThrow(/Connecteur introuvable/);
    await expect(map.get("/connector-sdk/declaration-delete")!.handler({ ...other, body: { id: "conn-sdk-1" } })).rejects.toThrow(/Connecteur introuvable/);
    expect(countDeclarations("blogilvista")).toBe(0);
    expect(countDeclarations("client-one")).toBe(1);
  });
});
