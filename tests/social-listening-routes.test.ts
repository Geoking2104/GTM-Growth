import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { socialListeningRoutes } from "../src/console/social-listening-routes.js";
import { countMentions, countSources } from "../src/console/social-listening-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "social-listening-"));
/** Fresh ops store per test: listening sources and mentions live in the
 * shared operations sqlite store. */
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

const routeMap = () => socialListeningRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const sourceBody = (extra: Record<string, unknown> = {}) => ({ id: "src-li-1", platform: "linkedin", account: "@acme-crm", permission: "owner", termsAccepted: true, ...extra });
const mentionBody = (extra: Record<string, unknown> = {}) => ({
  id: "mention-1", platform: "linkedin", author: "@prospect-jules", excerpt: "Acme CRM a changé notre prospection.",
  url: "https://linkedin.com/posts/abc", keyword: "acme crm", observedAt: "2026-12-10T18:30:00.000Z",
  metrics: { likes: 24, comments: 6 }, ...extra,
});

type Source = { id: string; platform: string; account: string; mentionCount?: number; freshness?: { status: string; latestObservedAt: string | null } };
type Performance = { window: { from: string; to: string }; mentions: number; likes: number | null; comments: number | null; shares: number | null; views: number | null };

describe("social listening routes (G04.05)", () => {
  it("guards the listening with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/social-listening/source-save", "/social-listening/mention-import"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/social-listening/source-list", "/social-listening/performance", "/social-listening/summary"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/social-listening/source-list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/social-listening/source-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/social-listening/mention-import")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // imports are administrator-only
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/social-listening/source-list")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never reads the listening
    await expect(map.get("/social-listening/source-save")!.handler(ctx({ body: sourceBody({ termsAccepted: false }) }))).rejects.toThrow(/Acceptation explicite des conditions/); // platform terms are never assumed
    await expect(map.get("/social-listening/source-save")!.handler(ctx({ body: sourceBody({ platform: "pinterest" }) }))).rejects.toThrow(/Plateforme requise/);
    await expect(map.get("/social-listening/mention-import")!.handler(ctx({ body: {} }))).rejects.toThrow(/Source d'écoute requise/);
    await expect(map.get("/social-listening/mention-import")!.handler(ctx({ body: { sourceId: "missing" } }))).rejects.toThrow(/Source d'écoute introuvable/);
  });

  it("saves an authorized source idempotently and imports dated mentions in bounded batches", async () => {
    useStores();
    const map = routeMap();
    const saved = await map.get("/social-listening/source-save")!.handler(ctx({ body: sourceBody() })) as { source: Source; note: string };
    expect(saved.source).toMatchObject({ id: "src-li-1", platform: "linkedin", account: "@acme-crm", permission: "owner", termsAccepted: true });
    expect(saved.note).toContain("social-listening-v1");
    await map.get("/social-listening/source-save")!.handler(ctx({ body: sourceBody({ note: "Corrigé en place." }) }));
    expect(countSources("client-one")).toBe(1); // idempotent per id, corrected in place
    const imported = await map.get("/social-listening/mention-import")!.handler(ctx({ body: { sourceId: "src-li-1", mentions: [mentionBody(), mentionBody({ id: "mention-2", observedAt: "2026-12-11T10:00:00.000Z" })] } })) as { imported: number; note: string };
    expect(imported.imported).toBe(2);
    expect(imported.note).toContain("aucun contact non sollicité");
    await map.get("/social-listening/mention-import")!.handler(ctx({ body: { sourceId: "src-li-1", mentions: [mentionBody({ metrics: { likes: 30, comments: 8 } })] } }));
    expect(countMentions("client-one")).toBe(2); // re-importing the same mention id corrects in place, never duplicates
    await expect(map.get("/social-listening/mention-import")!.handler(ctx({ body: { sourceId: "src-li-1", mentions: [mentionBody({ id: "mention-x", platform: "x" })] } }))).rejects.toThrow(/Plateforme incohérente/);
    await expect(map.get("/social-listening/mention-import")!.handler(ctx({ body: { sourceId: "src-li-1", mentions: [mentionBody({ id: "mention-y", observedAt: new Date(Date.now() + 7 * 86_400_000).toISOString() })] } }))).rejects.toThrow(/Observation future refusée/); // source freshness is explicit
    await expect(map.get("/social-listening/mention-import")!.handler(ctx({ body: { sourceId: "src-li-1", mentions: [mentionBody({ id: "mention-z" }), mentionBody({ id: "bad id" })] } }))).rejects.toThrow(/Identifiant de mention requis/); // all-or-nothing batch
    expect(countMentions("client-one")).toBe(2); // the refused batch imported nothing
    const sources = await map.get("/social-listening/source-list")!.handler(ctx()) as { sources: Source[] };
    expect(sources.sources[0]).toMatchObject({ id: "src-li-1", mentionCount: 2, freshness: { status: "current", latestObservedAt: "2026-12-11T10:00:00.000Z" } });
  });

  it("analyzes performance over an explicit window per authorized source", async () => {
    useStores();
    const map = routeMap();
    await map.get("/social-listening/source-save")!.handler(ctx({ body: sourceBody() }));
    await map.get("/social-listening/mention-import")!.handler(ctx({ body: { sourceId: "src-li-1", mentions: [
      mentionBody({ observedAt: "2026-12-02T10:00:00.000Z", metrics: { likes: 12, views: 300 } }),
      mentionBody({ id: "mention-2", observedAt: "2026-12-12T10:00:00.000Z", metrics: { likes: 5, comments: 2 } }),
      mentionBody({ id: "mention-3", observedAt: "2026-11-15T10:00:00.000Z", metrics: { likes: 999 } }),
    ] } }));
    const report = await map.get("/social-listening/performance")!.handler(ctx({ body: { from: "2026-12-01", to: "2026-12-31" } })) as { platforms: Array<{ sourceId: string; platform: string; account: string; freshness: { status: string }; performance: Performance }> };
    expect(report.platforms).toHaveLength(1);
    expect(report.platforms[0]).toMatchObject({ sourceId: "src-li-1", platform: "linkedin", account: "@acme-crm", freshness: { status: "current" } });
    expect(report.platforms[0].performance).toEqual({ window: { from: "2026-12-01", to: "2026-12-31" }, mentions: 2, likes: 17, comments: 2, shares: null, views: 300 });
    await expect(map.get("/social-listening/performance")!.handler(ctx({ body: { from: "2026-12-31", to: "2026-12-01" } }))).rejects.toThrow(/la fin précède le début/);
    const summary = await map.get("/social-listening/summary")!.handler(ctx()) as { summary: { version: number; sources: number; mentions: number } };
    expect(summary.summary).toEqual({ version: 1, sources: 1, mentions: 3 });
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await map.get("/social-listening/source-save")!.handler(ctx({ body: sourceBody() }));
    await map.get("/social-listening/mention-import")!.handler(ctx({ body: { sourceId: "src-li-1", mentions: [mentionBody()] } }));
    const other = otherTenantCtx();
    expect((await map.get("/social-listening/source-list")!.handler(other) as { sources: Source[] }).sources).toHaveLength(0);
    expect((await map.get("/social-listening/summary")!.handler(other) as { summary: { sources: number; mentions: number } }).summary).toEqual({ version: 1, sources: 0, mentions: 0 });
    await expect(map.get("/social-listening/mention-import")!.handler({ ...other, body: { sourceId: "src-li-1", mentions: [mentionBody()] } })).rejects.toThrow(/Source d'écoute introuvable/); // no cross-tenant source leak
    await expect(map.get("/social-listening/performance")!.handler(other)).rejects.toThrow(/Début de fenêtre requis/); // analysis stays scoped to the tenant's own observations
    expect((await map.get("/social-listening/performance")!.handler({ ...other, body: { from: "2026-12-01", to: "2026-12-31" } }) as { platforms: unknown[] }).platforms).toHaveLength(0);
    expect(countSources("blogilvista")).toBe(0);
    expect(countMentions("blogilvista")).toBe(0);
  });
});
