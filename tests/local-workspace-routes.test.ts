import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { localWorkspaceRoutes } from "../src/console/local-workspace-routes.js";
import { countLocations, countPerformance, countUpdates } from "../src/console/local-workspace-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "local-workspace-"));
/** Fresh ops store per test: locations, performance imports and update
 * proposals all live in the shared operations sqlite store. */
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

const routeMap = () => localWorkspaceRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const locationBody = (extra: Record<string, unknown> = {}) => ({ id: "paris-11e", name: "Atelier Paris 11e", website: "https://example.com/paris-11e", placeId: "ChIJPxxxx", phone: "+33123456789", primaryCategory: "Boulangerie", additionalCategories: ["Pâtisserie"], country: "FR", languages: ["fr"], ...extra });

type Location = { id: string; name: string; website: string; latestPerformance: { id: string; periodEnd: string; metrics: Record<string, number | null> } | null; health: { locationId: string; checks: Array<{ id: string; status: string; detail: string }> }; updates: Array<{ id: string; status: string }> };
type Update = { id: string; status: string; approvedBy: string | null };

async function saveLocation(map: Map<string, ConsoleRoute>, body = locationBody(), context = ctx()) {
  return map.get("/local-workspace/location-save")!.handler({ ...context, body }) as Promise<{ location: Location; note: string }>;
}

describe("local workspace routes (G04.04)", () => {
  it("guards the workspace with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/local-workspace/location-save", "/local-workspace/performance-import", "/local-workspace/update-propose", "/local-workspace/update-approve", "/local-workspace/update-withdraw"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/local-workspace/location-list", "/local-workspace/health", "/local-workspace/summary"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/local-workspace/location-list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/local-workspace/health")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/local-workspace/location-save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // writes are administrator-only
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/local-workspace/location-list")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never reads the workspace
    await expect(map.get("/local-workspace/location-save")!.handler(ctx({ body: { ...locationBody(), id: "Bad Slug" } }))).rejects.toThrow(/Identifiant d'établissement requis/);
    await expect(map.get("/local-workspace/location-save")!.handler(ctx({ body: { ...locationBody(), name: "  " } }))).rejects.toThrow(/Nom d'établissement requis/);
    await expect(map.get("/local-workspace/location-save")!.handler(ctx({ body: { ...locationBody(), country: "france" } }))).rejects.toThrow(/Code pays ISO/);
    await expect(map.get("/local-workspace/update-approve")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de mise à jour/);
    await expect(map.get("/local-workspace/update-approve")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Mise à jour introuvable/);
    await expect(map.get("/local-workspace/performance-import")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'import/);
  });

  it("verifies ownership live: a profile must point at a tenant-owned website", async () => {
    useStores();
    const map = routeMap();
    await expect(saveLocation(map, locationBody({ website: "https://foreign.example/paris-11e" }))).rejects.toThrow(/Site non détenu/); // never saved, never verified for a foreign domain
    await expect(saveLocation(map, locationBody({ website: "ftp://example.com/paris-11e" }))).rejects.toThrow(/Site web public HTTP/);
    const saved = await saveLocation(map);
    expect(saved.location).toMatchObject({ id: "paris-11e", website: "https://example.com/paris-11e" });
    expect(saved.note).toContain("local-workspace-v1");
    await saveLocation(map, locationBody({ note: "Corrigé en place." }));
    expect(countLocations("client-one")).toBe(1); // idempotent per id, corrected in place
    const subdomain = await saveLocation(map, locationBody({ id: "lyon-2e", website: "https://shop.example.com/lyon-2e", name: "Atelier Lyon 2e" }));
    expect(subdomain.location.website).toBe("https://shop.example.com/lyon-2e"); // a verified subdomain of a tenant domain is in scope
    expect(countLocations("client-one")).toBe(2);
  });

  it("imports dated performance idempotently and computes explicit listing health", async () => {
    useStores();
    const map = routeMap();
    await saveLocation(map);
    const imported = await map.get("/local-workspace/performance-import")!.handler(ctx({ body: { id: "imp-nov", locationId: "paris-11e", source: "gbp-export", periodStart: "2026-11-01", periodEnd: "2026-11-30", metrics: { views: 1200, calls: 14, directions: 33 } } })) as { performance: { id: string; metrics: Record<string, number | null> }; note: string };
    expect(imported.performance.metrics).toEqual({ views: 1200, searches: null, calls: 14, directions: 33, interactions: null, bookings: null });
    expect(imported.note).toContain("aucune grille de rang local n'est fabriquée");
    await map.get("/local-workspace/performance-import")!.handler(ctx({ body: { id: "imp-nov", locationId: "paris-11e", source: "gbp-export", periodStart: "2026-11-01", periodEnd: "2026-11-30", metrics: { views: 1250, calls: 15, directions: 40 } } }));
    expect(countPerformance("client-one")).toBe(1); // one durable record per import id, corrected in place
    await expect(map.get("/local-workspace/performance-import")!.handler(ctx({ body: { id: "imp-x", locationId: "unknown-16e", source: "gbp-export", periodStart: "2026-11-01", periodEnd: "2026-11-30", metrics: { views: 1 } } }))).rejects.toThrow(/Établissement introuvable/); // data attaches to a verified location only
    await expect(map.get("/local-workspace/performance-import")!.handler(ctx({ body: { id: "imp-y", locationId: "paris-11e", source: "gbp-export", periodStart: "2026-11-01", periodEnd: "2026-11-30", metrics: {} } }))).rejects.toThrow(/Au moins une métrique observée/);
    const listed = await map.get("/local-workspace/location-list")!.handler(ctx()) as { locations: Location[] };
    expect(listed.locations).toHaveLength(1);
    expect(listed.locations[0].latestPerformance).toMatchObject({ id: "imp-nov", periodEnd: "2026-11-30" });
    expect(listed.locations[0].health.checks.map(check => [check.id, check.status])).toEqual([["phone", "ok"], ["place-id", "ok"], ["additional-categories", "ok"], ["performance-freshness", "current"]]);
    const health = await map.get("/local-workspace/health")!.handler(ctx()) as { health: Location["health"][] };
    expect(health.health[0].checks.find(check => check.id === "performance-freshness")).toMatchObject({ status: "current" });
  });

  it("carries updates through proposal, single-use approval and withdrawal", async () => {
    useStores();
    const map = routeMap();
    await saveLocation(map);
    const proposed = await map.get("/local-workspace/update-propose")!.handler(ctx({ body: { id: "upd-hours", locationId: "paris-11e", field: "hours", value: "Lu–Sa 08:00–19:00", note: "Horaires d'hiver." } })) as { update: Update };
    expect(proposed.update).toMatchObject({ id: "upd-hours", status: "proposed", approvedBy: null });
    await expect(map.get("/local-workspace/update-propose")!.handler(ctx({ body: { id: "upd-hours", locationId: "paris-11e", field: "hours", value: "Corrigé." } }))).resolves.toMatchObject({ update: { status: "proposed" } }); // an open proposal corrects in place
    expect(countUpdates("client-one")).toBe(1);
    await expect(map.get("/local-workspace/update-propose")!.handler(ctx({ body: { id: "upd-x", locationId: "unknown-16e", field: "hours", value: "A" } }))).rejects.toThrow(/Établissement introuvable/); // an update anchors on a verified location only
    const approved = await map.get("/local-workspace/update-approve")!.handler(ctx({ body: { id: "upd-hours" } })) as { update: Update };
    expect(approved.update).toMatchObject({ status: "approved", approvedBy: "owner-1" });
    await expect(map.get("/local-workspace/update-approve")!.handler(ctx({ body: { id: "upd-hours" } }))).rejects.toThrow(/déjà approuvée/); // approval is single-use
    await expect(map.get("/local-workspace/update-propose")!.handler(ctx({ body: { id: "upd-hours", locationId: "paris-11e", field: "hours", value: "Réécriture." } }))).rejects.toThrow(/ne se réécrit pas/); // a decided update never rewrites silently
    await map.get("/local-workspace/update-propose")!.handler(ctx({ body: { id: "upd-cat", locationId: "paris-11e", field: "categories", value: "Boulangerie-Pâtisserie" } }));
    const withdrawn = await map.get("/local-workspace/update-withdraw")!.handler(ctx({ body: { id: "upd-cat" } })) as { update: Update };
    expect(withdrawn.update).toMatchObject({ status: "withdrawn", approvedBy: null });
    await expect(map.get("/local-workspace/update-withdraw")!.handler(ctx({ body: { id: "upd-cat" } }))).rejects.toThrow(/déjà retirée/);
    const summary = await map.get("/local-workspace/summary")!.handler(ctx()) as { summary: { version: number; locations: number; performanceImports: number; updatesProposed: number; updatesApproved: number; updatesWithdrawn: number } };
    expect(summary.summary).toEqual({ version: 1, locations: 1, performanceImports: 0, updatesProposed: 0, updatesApproved: 1, updatesWithdrawn: 1 });
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await saveLocation(map);
    await map.get("/local-workspace/performance-import")!.handler(ctx({ body: { id: "imp-nov", locationId: "paris-11e", source: "gbp-export", periodStart: "2026-11-01", periodEnd: "2026-11-30", metrics: { views: 120 } } }));
    await map.get("/local-workspace/update-propose")!.handler(ctx({ body: { id: "upd-hours", locationId: "paris-11e", field: "hours", value: "Lu–Sa 08:00–19:00" } }));
    const other = otherTenantCtx();
    expect((await map.get("/local-workspace/location-list")!.handler(other) as { locations: Location[] }).locations).toHaveLength(0);
    expect((await map.get("/local-workspace/health")!.handler(other) as { health: Location["health"][] }).health).toHaveLength(0);
    expect((await map.get("/local-workspace/summary")!.handler(other) as { summary: { locations: number } }).summary.locations).toBe(0);
    await expect(saveLocation(map, locationBody({ website: "https://blogilvista.fr/paris-11e" }), other)).rejects.toThrow(/Site non détenu/); // tenant B owns no example.com domain
    await expect(map.get("/local-workspace/performance-import")!.handler({ ...other, body: { id: "imp-b", locationId: "paris-11e", source: "gbp-export", periodStart: "2026-11-01", periodEnd: "2026-11-30", metrics: { views: 1 } } })).rejects.toThrow(/Établissement introuvable/); // no cross-tenant location leak
    await expect(map.get("/local-workspace/update-approve")!.handler({ ...other, body: { id: "upd-hours" } })).rejects.toThrow(/Mise à jour introuvable/); // no cross-tenant update leak
    expect(countLocations("blogilvista")).toBe(0);
    expect(countPerformance("blogilvista")).toBe(0);
    expect(countUpdates("blogilvista")).toBe(0);
  });
});
