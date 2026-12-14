import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { journeyAdaptersRoutes } from "../src/console/journey-adapters-routes.js";
import { countConnections, countQualifications, countRuns } from "../src/console/journey-adapters-store.js";
import { journeyEventsRoutes } from "../src/console/journey-events-routes.js";
import { countEvents } from "../src/console/journey-events-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "journey-adapters-"));
/** Fresh ops store per test: qualifications, connections, runs and journey
 * events live in the shared operations sqlite store. */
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

const routeMap = () => journeyAdaptersRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const eventsMap = () => journeyEventsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const sourceBody = (extra: Record<string, unknown> = {}) => ({ id: "src-shop-1", channel: "ecommerce", label: "Boutique (parcours)", ...extra });
const qualificationBody = (extra: Record<string, unknown> = {}) => ({ id: "qual-1", adapterId: "shopify", status: "qualified", evidence: "Bac à sable autorisé Shopify n°42, piloté avec consentement écrit du 2026-12-10.", ...extra });
const connectionBody = (extra: Record<string, unknown> = {}) => ({ id: "conn-shop-1", adapterId: "shopify", sourceId: "src-shop-1", credentialRef: "vault://shopify/prod", note: "Référence opérateur, jamais le secret.", ...extra });
const recordBody = (extra: Record<string, unknown> = {}) => ({
  externalId: "order-1024", type: "order", contactKey: "customer-42", occurredAt: "2026-12-10T11:05:00.000Z",
  consentRef: "consent-shop-1024", amount: { currency: "EUR", minorUnits: 4900 }, detail: "Commande n°1024 confirmée et payée.", ...extra,
});
const runBody = (extra: Record<string, unknown> = {}) => ({ id: "run-1", connectionId: "conn-shop-1", pages: 1, records: [recordBody()], ...extra });

type Qualification = { id: string; adapterId: string; status: string };
type Connection = { id: string; adapterId: string; revokedAt: string | null };
type Run = { id: string; calls: number; requested: number; mapped: string[]; duplicates: Array<{ id: string; dedupKey: string }> };
type Event = { id: string; kind: string };

describe("journey adapters routes (G05.03)", () => {
  it("guards adapter routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/journey-adapters/qualification-save", "/journey-adapters/connection-save", "/journey-adapters/connection-revoke", "/journey-adapters/connection-delete", "/journey-adapters/import-run"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/journey-adapters/list", "/journey-adapters/qualification-list", "/journey-adapters/connection-list"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/journey-adapters/list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-adapters/qualification-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-adapters/connection-save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // qualifications and connections are administrator-only
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/journey-adapters/list")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never reads the adapter registry
    const listed = await map.get("/journey-adapters/list")!.handler(ctx()) as { version: number; adapters: Array<{ id: string; writes: string }>; note: string };
    expect(listed.version).toBe(1);
    expect(listed.adapters.map((adapter) => adapter.id)).toEqual(["shopify", "prestashop", "woocommerce", "hubspot", "pipedrive"]);
    for (const adapter of listed.adapters) expect(adapter.writes).toBe("off"); // external writes stay off by default
    expect(listed.note).toContain("journey-adapters-v1");
    await expect(map.get("/journey-adapters/qualification-save")!.handler(ctx({ body: qualificationBody({ adapterId: "magento" }) }))).rejects.toThrow(/Adaptateur inconnu/);
    await expect(map.get("/journey-adapters/qualification-save")!.handler(ctx({ body: qualificationBody({ status: "maybe" }) }))).rejects.toThrow(/Statut de qualification requis/);
    await expect(map.get("/journey-adapters/qualification-save")!.handler(ctx({ body: qualificationBody({ evidence: "" }) }))).rejects.toThrow(/Justification de qualification requise/); // qualified only by evidenced sandbox or pilot
    await expect(map.get("/journey-adapters/connection-save")!.handler(ctx({ body: connectionBody() }))).rejects.toThrow(/Source d'événement introuvable/); // a connection feeds a declared authorized source
    await expect(map.get("/journey-adapters/connection-revoke")!.handler(ctx({ body: {} }))).rejects.toThrow(/Connexion requise/);
    await expect(map.get("/journey-adapters/connection-revoke")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Connexion introuvable pour ce tenant/);
    await expect(map.get("/journey-adapters/connection-delete")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Connexion introuvable pour ce tenant/);
    await expect(map.get("/journey-adapters/import-run")!.handler(ctx({ body: {} }))).rejects.toThrow(/Connexion d'import requise/);
    await expect(map.get("/journey-adapters/import-run")!.handler(ctx({ body: { connectionId: "missing" } }))).rejects.toThrow(/Connexion d'import introuvable pour ce tenant/);
  });

  it("qualifies an adapter and imports a page lawfully, idempotent per run id", async () => {
    useStores();
    const map = routeMap();
    const events = eventsMap();
    await events.get("/journey-events/source-save")!.handler(ctx({ body: sourceBody() }));
    const qualified = await map.get("/journey-adapters/qualification-save")!.handler(ctx({ body: qualificationBody() })) as { qualification: Qualification; note: string };
    expect(qualified.qualification).toMatchObject({ id: "qual-1", adapterId: "shopify", status: "qualified" });
    expect(qualified.note).toContain("bac à sable autorisé");
    await map.get("/journey-adapters/qualification-save")!.handler(ctx({ body: qualificationBody({ evidence: "Bac à sable autorisé Shopify n°43, revalidé le 2026-12-11." }) }));
    expect(countQualifications("client-one")).toBe(1); // idempotent per id, corrected in place
    const connected = await map.get("/journey-adapters/connection-save")!.handler(ctx({ body: connectionBody() })) as { connection: Connection };
    expect(connected.connection).toMatchObject({ id: "conn-shop-1", adapterId: "shopify", revokedAt: null });
    const run = await map.get("/journey-adapters/import-run")!.handler(ctx({ body: runBody({ records: [recordBody(), recordBody({ externalId: "sub-1", type: "subscription", amount: undefined, detail: "Abonnement newsletter confirmé." })] }) })) as { run: Run; nextCursor: string | null };
    expect(run.run).toMatchObject({ id: "run-1", calls: 1, requested: 2 });
    expect(run.run.mapped).toEqual(["order-1024", "sub-1"]);
    expect(run.run.duplicates).toEqual([]);
    expect(run.nextCursor).toBe("sub-1"); // a cursor adapter resumes from the last mapped external id
    expect(countEvents("client-one")).toBe(2); // adapter events land in the shared journey event store
    await map.get("/journey-adapters/import-run")!.handler(ctx({ body: runBody({ records: [recordBody(), recordBody({ externalId: "sub-1", type: "subscription", amount: undefined, detail: "Abonnement newsletter confirmé." })] }) }));
    expect(countRuns("client-one")).toBe(1); // re-running the same run id corrects in place, never duplicates
    expect(countEvents("client-one")).toBe(2);
    // A manual event already holding the adapter's dedup key is reported as a duplicate, never merged.
    await events.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-shop-1", events: [{
      id: "manual-999", sourceId: "src-shop-1", kind: "purchase", contactKey: "customer-42", pageUrl: null,
      occurredAt: "2026-12-10T11:06:00.000Z", consentRef: "consent-manual-999", dedupKey: "shopify:order-999",
      amount: { currency: "EUR", minorUnits: 100 }, detail: "Commande saisie manuellement pour contrôle.",
    }] } }));
    const duplicate = await map.get("/journey-adapters/import-run")!.handler(ctx({ body: runBody({ id: "run-2", records: [recordBody({ externalId: "order-999", detail: "Commande n°999 confirmée et payée." })] }) })) as { run: Run };
    expect(duplicate.run.mapped).toEqual([]);
    expect(duplicate.run.duplicates).toEqual([{ id: "order-999", dedupKey: "shopify:order-999" }]); // reported, never merged
    expect(countEvents("client-one")).toBe(3); // nothing new was stored
    const journey = await events.get("/journey-events/list")!.handler(ctx({ body: { kind: "purchase" } })) as { events: Event[] };
    expect(journey.events.map((event) => event.id).sort()).toEqual(["manual-999", "order-1024"]);
  });

  it("bounds pages and retries, revokes durably and deletes for real", async () => {
    useStores();
    const map = routeMap();
    const events = eventsMap();
    await events.get("/journey-events/source-save")!.handler(ctx({ body: sourceBody() }));
    await map.get("/journey-adapters/qualification-save")!.handler(ctx({ body: qualificationBody({ id: "qual-ps", adapterId: "prestashop", evidence: "Bac à sable PrestaShop autorisé, pilote consentant du 2026-12-09." }) }));
    await map.get("/journey-adapters/connection-save")!.handler(ctx({ body: connectionBody({ id: "conn-ps-1", adapterId: "prestashop" }) }));
    await expect(map.get("/journey-adapters/import-run")!.handler(ctx({ body: runBody({ id: "run-big", connectionId: "conn-ps-1", pages: 11 }) }))).rejects.toThrow(/Budget de pages requis/); // over-budget runs are refused, never clamped
    await expect(map.get("/journey-adapters/import-run")!.handler(ctx({ body: runBody({ id: "run-retry", connectionId: "conn-ps-1", retryCount: 4 }) }))).rejects.toThrow(/Nombre de tentatives requis/); // retries are bounded by the declared contract
    await expect(map.get("/journey-adapters/import-run")!.handler(ctx({ body: runBody({ id: "run-page", connectionId: "conn-ps-1", records: Array.from({ length: 101 }, (_, i) => recordBody({ externalId: `order-${i}` })) }) }))).rejects.toThrow(/Page\(s\) d'enregistrements requise\(s\)/); // one page is bounded by the page size
    expect(countEvents("client-one")).toBe(0); // every refused run imported nothing
    const run = await map.get("/journey-adapters/import-run")!.handler(ctx({ body: runBody({ id: "run-ps-1", connectionId: "conn-ps-1", records: [recordBody()] }) })) as { run: Run; nextCursor: string | null };
    expect(run.run.mapped).toEqual(["order-1024"]);
    expect(run.nextCursor).toBeNull(); // a page adapter resumes by page number, never an invented cursor
    await map.get("/journey-adapters/qualification-save")!.handler(ctx({ body: qualificationBody({ id: "qual-woo", adapterId: "woocommerce", status: "pending", evidence: "Bac à sable WooCommerce demandé au partenaire le 2026-12-12." }) }));
    await map.get("/journey-adapters/connection-save")!.handler(ctx({ body: connectionBody({ id: "conn-woo-1", adapterId: "woocommerce" }) }));
    await expect(map.get("/journey-adapters/import-run")!.handler(ctx({ body: runBody({ id: "run-woo", connectionId: "conn-woo-1" }) }))).rejects.toThrow(/Adaptateur non qualifié/); // pending is never qualified, however eager the caller
    const revoked = await map.get("/journey-adapters/connection-revoke")!.handler(ctx({ body: { id: "conn-ps-1" } })) as { connection: Connection };
    expect(revoked.connection.revokedAt).not.toBeNull(); // revocation is durable and dated
    await expect(map.get("/journey-adapters/import-run")!.handler(ctx({ body: runBody({ id: "run-after", connectionId: "conn-ps-1" }) }))).rejects.toThrow(/Connexion révoquée/); // no import is ever possible after revocation
    const deleted = await map.get("/journey-adapters/connection-delete")!.handler(ctx({ body: { id: "conn-ps-1" } })) as { deleted: { connection: string } };
    expect(deleted.deleted).toEqual({ connection: "conn-ps-1" });
    expect(countConnections("client-one")).toBe(1); // only the woocommerce connection remains
    expect(countRuns("client-one", "conn-ps-1")).toBe(0); // the deleted connection's runs went with it
    await expect(map.get("/journey-adapters/import-run")!.handler(ctx({ body: runBody({ id: "run-gone", connectionId: "conn-ps-1" }) }))).rejects.toThrow(/Connexion d'import introuvable/);
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    const events = eventsMap();
    await events.get("/journey-events/source-save")!.handler(ctx({ body: sourceBody() }));
    await map.get("/journey-adapters/qualification-save")!.handler(ctx({ body: qualificationBody() }));
    await map.get("/journey-adapters/connection-save")!.handler(ctx({ body: connectionBody() }));
    await map.get("/journey-adapters/import-run")!.handler(ctx({ body: runBody() }));
    const other = otherTenantCtx();
    const registry = await map.get("/journey-adapters/list")!.handler(other) as { version: number; adapters: Array<{ id: string }> };
    expect(registry.adapters.map((adapter) => adapter.id)).toEqual(["shopify", "prestashop", "woocommerce", "hubspot", "pipedrive"]); // the built-in registry is public, tenant state never leaks into it
    expect((await map.get("/journey-adapters/qualification-list")!.handler(other) as { qualifications: Qualification[] }).qualifications).toHaveLength(0);
    expect((await map.get("/journey-adapters/connection-list")!.handler(other) as { connections: Connection[] }).connections).toHaveLength(0);
    await expect(map.get("/journey-adapters/import-run")!.handler({ ...other, body: runBody() })).rejects.toThrow(/Connexion d'import introuvable/); // no cross-tenant connection leak
    await expect(map.get("/journey-adapters/connection-revoke")!.handler({ ...other, body: { id: "conn-shop-1" } })).rejects.toThrow(/Connexion introuvable pour ce tenant/);
    expect(countQualifications("blogilvista")).toBe(0);
    expect(countConnections("blogilvista")).toBe(0);
    expect(countRuns("blogilvista")).toBe(0);
    expect(countEvents("blogilvista")).toBe(0);
  });
});
