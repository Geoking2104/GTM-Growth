import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { journeyEventsRoutes } from "../src/console/journey-events-routes.js";
import { countEvents, countSources } from "../src/console/journey-events-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "journey-events-"));
/** Fresh ops store per test: journey event sources and events live in the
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

const routeMap = () => journeyEventsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const sourceBody = (extra: Record<string, unknown> = {}) => ({ id: "src-web-1", channel: "web", label: "Site vitrine (parcours)", ...extra });
const eventBody = (extra: Record<string, unknown> = {}) => ({
  id: "evt-1", sourceId: "src-web-1", kind: "landing", contactKey: "contact-42", pageUrl: "https://example.com/pricing",
  occurredAt: "2026-12-10T09:00:00.000Z", consentRef: "consent-abc-123", dedupKey: "landing-pricing-20261210",
  detail: "Arrivée sur la page tarifs depuis une recherche.", ...extra,
});

type Source = { id: string; channel: string; eventCount?: number };
type Event = { id: string; kind: string; contactKey: string | null; pageUrl: string | null; consentRef: string; amount: { currency: string; minorUnits: number } | null };

describe("journey events routes (G05.01)", () => {
  it("guards the schema with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/journey-events/source-save", "/journey-events/event-import"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/journey-events/source-list", "/journey-events/list", "/journey-events/summary"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/journey-events/source-list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-events/source-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-events/event-import")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // imports are administrator-only
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/journey-events/source-list")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never reads the journey
    await expect(map.get("/journey-events/source-save")!.handler(ctx({ body: sourceBody({ channel: "carrier" }) }))).rejects.toThrow(/Canal de source requis/);
    await expect(map.get("/journey-events/event-import")!.handler(ctx({ body: {} }))).rejects.toThrow(/Source d'événement requise/);
    await expect(map.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "missing" } }))).rejects.toThrow(/Source d'événement introuvable/);
  });

  it("saves a source idempotently and imports events with explicit duplicate reporting", async () => {
    useStores();
    const map = routeMap();
    const saved = await map.get("/journey-events/source-save")!.handler(ctx({ body: sourceBody() })) as { source: Source; note: string };
    expect(saved.source).toMatchObject({ id: "src-web-1", channel: "web", label: "Site vitrine (parcours)" });
    expect(saved.note).toContain("journey-events-v1");
    await map.get("/journey-events/source-save")!.handler(ctx({ body: sourceBody({ label: "Corrigé en place." }) }));
    expect(countSources("client-one")).toBe(1); // idempotent per id, corrected in place
    const imported = await map.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [eventBody(), eventBody({ id: "evt-2", kind: "form", dedupKey: "form-demo-20261210" })] } })) as { added: string[]; duplicates: Array<{ id: string; dedupKey: string }>; note: string };
    expect(imported.added).toEqual(["evt-1", "evt-2"]);
    expect(imported.duplicates).toEqual([]);
    expect(imported.note).toContain("aucun pistage intersites");
    await map.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [eventBody({ detail: "Corrigé en place." })] } }));
    expect(countEvents("client-one")).toBe(2); // re-importing the same event id corrects in place, never duplicates
    const duplicate = await map.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [eventBody({ id: "evt-3" })] } })) as { added: string[]; duplicates: Array<{ id: string; dedupKey: string }> };
    expect(duplicate.added).toEqual([]);
    expect(duplicate.duplicates).toEqual([{ id: "evt-3", dedupKey: "landing-pricing-20261210" }]); // same source + same dedup key is reported, never merged
    expect(countEvents("client-one")).toBe(2);
    const sources = await map.get("/journey-events/source-list")!.handler(ctx()) as { sources: Source[] };
    expect(sources.sources[0]).toMatchObject({ id: "src-web-1", eventCount: 2 });
  });

  it("validates kinds, consent, pages and amounts end-to-end, all-or-nothing", async () => {
    useStores();
    const map = routeMap();
    await map.get("/journey-events/source-save")!.handler(ctx({ body: sourceBody() }));
    await map.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [
      eventBody({ kind: "purchase", dedupKey: "purchase-42", amount: { currency: "EUR", minorUnits: 4900 } }),
      eventBody({ id: "evt-2", kind: "call", contactKey: null, pageUrl: null, dedupKey: "call-42" }),
    ] } }));
    await expect(map.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [eventBody({ id: "evt-x", consentRef: "" })] } }))).rejects.toThrow(/Référence de consentement requise/); // no event without its consent reference
    await expect(map.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [eventBody({ id: "evt-y", occurredAt: new Date(Date.now() + 7 * 86_400_000).toISOString() })] } }))).rejects.toThrow(/Événement futur refusé/);
    await expect(map.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [eventBody({ id: "evt-z", pageUrl: "https://rival.example/pricing" })] } }))).rejects.toThrow(/hors périmètre/); // no unrelated cross-site tracking
    await expect(map.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [eventBody({ id: "evt-2b", kind: "content", amount: { currency: "EUR", minorUnits: 100 } })] } }))).rejects.toThrow(/Montant autorisé uniquement pour un événement purchase/);
    expect(countEvents("client-one")).toBe(2); // every refused batch imported nothing
    const list = await map.get("/journey-events/list")!.handler(ctx({ body: { kind: "purchase" } })) as { events: Event[] };
    expect(list.events).toHaveLength(1);
    expect(list.events[0]).toMatchObject({ id: "evt-1", kind: "purchase", amount: { currency: "EUR", minorUnits: 4900 } });
    await expect(map.get("/journey-events/list")!.handler(ctx({ body: { kind: "click" } }))).rejects.toThrow(/Type d'événement requis/);
    const summary = await map.get("/journey-events/summary")!.handler(ctx()) as { summary: { version: number; sources: number; events: number; byKind: Record<string, number> } };
    expect(summary.summary).toEqual({ version: 1, sources: 1, events: 2, byKind: { acquisition: 0, landing: 0, content: 0, form: 0, call: 1, purchase: 1, retention: 0 } });
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await map.get("/journey-events/source-save")!.handler(ctx({ body: sourceBody() }));
    await map.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [eventBody()] } }));
    const other = otherTenantCtx();
    expect((await map.get("/journey-events/source-list")!.handler(other) as { sources: Source[] }).sources).toHaveLength(0);
    expect((await map.get("/journey-events/list")!.handler(other) as { events: Event[] }).events).toHaveLength(0);
    expect((await map.get("/journey-events/summary")!.handler(other) as { summary: { version: number; sources: number; events: number } }).summary).toMatchObject({ version: 1, sources: 0, events: 0 });
    await expect(map.get("/journey-events/event-import")!.handler({ ...other, body: { sourceId: "src-web-1", events: [eventBody()] } })).rejects.toThrow(/Source d'événement introuvable/); // no cross-tenant source leak
    expect(countSources("blogilvista")).toBe(0);
    expect(countEvents("blogilvista")).toBe(0);
  });
});
