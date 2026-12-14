import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { journeyIdentityRoutes } from "../src/console/journey-identity-routes.js";
import { countContacts, countLinks } from "../src/console/journey-identity-store.js";
import { journeyEventsRoutes } from "../src/console/journey-events-routes.js";
import { countEvents, listEvents } from "../src/console/journey-events-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "journey-identity-"));
/** Fresh ops store per test: contacts, identity links and journey events
 * live in the shared operations sqlite store. */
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

const routeMap = () => journeyIdentityRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const eventsMap = () => journeyEventsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const contactBody = (extra: Record<string, unknown> = {}) => ({ id: "ct-1", label: "Client Example", ...extra });
const linkBody = (extra: Record<string, unknown> = {}) => ({ id: "link-1", contactId: "ct-1", contactKey: "contact-42", basis: "account-login", evidence: "Connexion au compte client le 2026-12-10.", ...extra });
const sourceBody = (extra: Record<string, unknown> = {}) => ({ id: "src-web-1", channel: "web", label: "Site vitrine (parcours)", ...extra });
const eventBody = (extra: Record<string, unknown> = {}) => ({
  id: "evt-1", sourceId: "src-web-1", kind: "landing", contactKey: "contact-42", pageUrl: "https://example.com/pricing",
  occurredAt: "2026-12-10T09:00:00.000Z", consentRef: "consent-abc-123", dedupKey: "landing-pricing-20261210",
  detail: "Arrivée sur la page tarifs depuis une recherche.", ...extra,
});

type Contact = { id: string; label: string; linkCount?: number };
type Link = { id: string; contactId: string; contactKey: string; basis: string; revokedAt: string | null };
type Resolution = { anonymous: boolean; conflict: boolean; contactId: string | null; basis: string | null; candidates: Array<{ contactId: string; linkId: string; basis: string }> };
type Timeline = { version: number; eventsTotal: number; firstSeen: string | null; lastSeen: string | null; sessions: Array<{ index: number; sourceId: string; startAt: string; endAt: string; eventIds: string[]; kinds: string[] }>; stages: Record<string, { count: number; eventIds: string[] }>; identity: Resolution };
type Event = { id: string; contactKey: string | null };

describe("journey identity routes (G05.02)", () => {
  it("guards identity routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/journey-identity/contact-save", "/journey-identity/link-save", "/journey-identity/link-revoke", "/journey-identity/contact-erase"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/journey-identity/contact-list", "/journey-identity/resolve", "/journey-identity/timeline"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/journey-identity/contact-list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-identity/contact-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-identity/link-save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // identity declarations are administrator-only
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/journey-identity/resolve")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never resolves identities
    await expect(map.get("/journey-identity/link-save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Contact requis/);
    await expect(map.get("/journey-identity/link-save")!.handler(ctx({ body: { contactId: "missing" } }))).rejects.toThrow(/Contact introuvable pour ce tenant/);
    await expect(map.get("/journey-identity/link-revoke")!.handler(ctx({ body: {} }))).rejects.toThrow(/Lien d'identité requis/);
    await expect(map.get("/journey-identity/resolve")!.handler(ctx({ body: {} }))).rejects.toThrow(/Clé de contact requise/);
    await expect(map.get("/journey-identity/timeline")!.handler(ctx({ body: {} }))).rejects.toThrow(/Clé de contact requise/);
    await map.get("/journey-identity/contact-save")!.handler(ctx({ body: contactBody() }));
    await expect(map.get("/journey-identity/link-save")!.handler(ctx({ body: linkBody({ basis: "heuristic-guess" }) }))).rejects.toThrow(/Base d'identité requise/); // no heuristic basis is ever lawful
    await expect(map.get("/journey-identity/link-save")!.handler(ctx({ body: linkBody({ evidence: "" }) }))).rejects.toThrow(/Justification requise/); // a link without its documented evidence is refused
  });

  it("saves a contact and an identity link idempotently, resolves and builds the timeline", async () => {
    useStores();
    const map = routeMap();
    const events = eventsMap();
    await events.get("/journey-events/source-save")!.handler(ctx({ body: sourceBody() }));
    await events.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [
      eventBody(),
      eventBody({ id: "evt-2", kind: "content", occurredAt: "2026-12-10T09:10:00.000Z", dedupKey: "content-42" }),
      eventBody({ id: "evt-3", kind: "form", occurredAt: "2026-12-10T11:00:00.000Z", dedupKey: "form-42", pageUrl: "https://example.com/contact" }),
      eventBody({ id: "evt-4", kind: "purchase", occurredAt: "2026-12-10T11:05:00.000Z", dedupKey: "purchase-42", amount: { currency: "EUR", minorUnits: 4900 } }),
    ] } }));
    const saved = await map.get("/journey-identity/contact-save")!.handler(ctx({ body: contactBody() })) as { contact: Contact; note: string };
    expect(saved.contact).toMatchObject({ id: "ct-1", label: "Client Example" });
    expect(saved.note).toContain("journey-identity-v1");
    await map.get("/journey-identity/contact-save")!.handler(ctx({ body: contactBody({ label: "Client Example (corrigé)." }) }));
    expect(countContacts("client-one")).toBe(1); // idempotent per id, corrected in place
    const bound = await map.get("/journey-identity/link-save")!.handler(ctx({ body: linkBody() })) as { link: Link; note: string };
    expect(bound.link).toMatchObject({ id: "link-1", contactId: "ct-1", contactKey: "contact-42", basis: "account-login", revokedAt: null });
    expect(bound.note).toContain("l'anonyme reste anonyme");
    await map.get("/journey-identity/link-save")!.handler(ctx({ body: linkBody({ evidence: "Connexion confirmée le 2026-12-10." }) }));
    expect(countLinks("client-one")).toBe(1); // re-saving the same link id corrects in place, never duplicates
    const resolved = await map.get("/journey-identity/resolve")!.handler(ctx({ body: { contactKey: "contact-42" } })) as { resolution: Resolution };
    expect(resolved.resolution).toMatchObject({ anonymous: false, conflict: false, contactId: "ct-1", basis: "account-login" });
    const listed = await map.get("/journey-identity/contact-list")!.handler(ctx()) as { contacts: Contact[] };
    expect(listed.contacts[0]).toMatchObject({ id: "ct-1", linkCount: 1 });
    const timeline = await map.get("/journey-identity/timeline")!.handler(ctx({ body: { contactKey: "contact-42" } })) as { timeline: Timeline };
    expect(timeline.timeline).toMatchObject({ eventsTotal: 4, firstSeen: "2026-12-10T09:00:00.000Z", lastSeen: "2026-12-10T11:05:00.000Z" });
    expect(timeline.timeline.identity).toMatchObject({ anonymous: false, contactId: "ct-1" });
    expect(timeline.timeline.sessions).toEqual([
      { index: 1, sourceId: "src-web-1", startAt: "2026-12-10T09:00:00.000Z", endAt: "2026-12-10T09:10:00.000Z", eventIds: ["evt-1", "evt-2"], kinds: ["landing", "content"] },
      { index: 2, sourceId: "src-web-1", startAt: "2026-12-10T11:00:00.000Z", endAt: "2026-12-10T11:05:00.000Z", eventIds: ["evt-3", "evt-4"], kinds: ["form", "purchase"] }, // a 110-minute gap opens a new session
    ]);
    expect(timeline.timeline.stages).toEqual({ discovery: { count: 0, eventIds: [] }, interest: { count: 2, eventIds: ["evt-1", "evt-2"] }, consideration: { count: 1, eventIds: ["evt-3"] }, conversion: { count: 1, eventIds: ["evt-4"] }, retention: { count: 0, eventIds: [] } });
    const stranger = await map.get("/journey-identity/timeline")!.handler(ctx({ body: { contactKey: "contact-x" } })) as { timeline: Timeline };
    expect(stranger.timeline).toMatchObject({ eventsTotal: 0, firstSeen: null, lastSeen: null }); // an unknown key stays empty, never unknown
    expect(stranger.timeline.identity).toMatchObject({ anonymous: true });
  });

  it("reports conflicts, revokes to anonymous and erases a contact end-to-end", async () => {
    useStores();
    const map = routeMap();
    const events = eventsMap();
    await events.get("/journey-events/source-save")!.handler(ctx({ body: sourceBody() }));
    await events.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [
      eventBody(),
      eventBody({ id: "evt-2", kind: "form", occurredAt: "2026-12-10T09:05:00.000Z", dedupKey: "form-42", pageUrl: "https://example.com/contact" }),
      eventBody({ id: "evt-3", contactKey: "contact-99", dedupKey: "landing-99" }),
    ] } }));
    await map.get("/journey-identity/contact-save")!.handler(ctx({ body: contactBody() }));
    await map.get("/journey-identity/contact-save")!.handler(ctx({ body: contactBody({ id: "ct-2", label: "Second client" }) }));
    await map.get("/journey-identity/link-save")!.handler(ctx({ body: linkBody() }));
    await map.get("/journey-identity/link-save")!.handler(ctx({ body: linkBody({ id: "link-2", contactId: "ct-2", basis: "crm-record", evidence: "Fiche CRM n°88." }) }));
    const conflicted = await map.get("/journey-identity/resolve")!.handler(ctx({ body: { contactKey: "contact-42" } })) as { resolution: Resolution };
    expect(conflicted.resolution).toMatchObject({ anonymous: true, conflict: true, contactId: null }); // contradictory claims leave the identity unresolved
    expect(conflicted.resolution.candidates).toEqual([
      { contactId: "ct-1", linkId: "link-1", basis: "account-login" },
      { contactId: "ct-2", linkId: "link-2", basis: "crm-record" },
    ]); // every candidate is reported, never a silent merge
    const revoked = await map.get("/journey-identity/link-revoke")!.handler(ctx({ body: { id: "link-2" } })) as { link: Link };
    expect(revoked.link.revokedAt).not.toBeNull(); // revocation is durable and dated
    const resolved = await map.get("/journey-identity/resolve")!.handler(ctx({ body: { contactKey: "contact-42" } })) as { resolution: Resolution };
    expect(resolved.resolution).toMatchObject({ anonymous: false, conflict: false, contactId: "ct-1" });
    const erased = await map.get("/journey-identity/contact-erase")!.handler(ctx({ body: { contactId: "ct-1" } })) as { erased: { contact: string; links: number; eventsScrubbed: number } };
    expect(erased.erased).toEqual({ contact: "ct-1", links: 1, eventsScrubbed: 2 }); // the contact, its link and the identity of its events
    expect(countContacts("client-one")).toBe(1); // ct-2 remains, untouched by this erasure
    expect(countLinks("client-one")).toBe(1); // the revoked ct-2 link remains
    const after = await events.get("/journey-events/list")!.handler(ctx()) as { events: Event[] };
    const byId = new Map(after.events.map((event) => [event.id, event.contactKey]));
    expect(byId.get("evt-1")).toBeNull(); // the erased contact's events keep their facts, minus any identity
    expect(byId.get("evt-2")).toBeNull();
    expect(byId.get("evt-3")).toBe("contact-99"); // an unlinked key is not this contact's to erase
    const anonymous = await map.get("/journey-identity/resolve")!.handler(ctx({ body: { contactKey: "contact-42" } })) as { resolution: Resolution };
    expect(anonymous.resolution).toMatchObject({ anonymous: true, contactId: null }); // after erasure the key resolves to nobody
    await map.get("/journey-identity/link-save")!.handler(ctx({ body: linkBody({ id: "link-3", contactId: "ct-2", contactKey: "contact-99", basis: "purchase-order", evidence: "Commande n°1024 reliée au compte." }) }));
    const bound = await map.get("/journey-identity/resolve")!.handler(ctx({ body: { contactKey: "contact-99" } })) as { resolution: Resolution };
    expect(bound.resolution).toMatchObject({ anonymous: false, contactId: "ct-2" });
    await map.get("/journey-identity/link-revoke")!.handler(ctx({ body: { id: "link-3" } }));
    const fallen = await map.get("/journey-identity/resolve")!.handler(ctx({ body: { contactKey: "contact-99" } })) as { resolution: Resolution };
    expect(fallen.resolution).toMatchObject({ anonymous: true, contactId: null }); // revocation falls back to anonymous
    expect(countEvents("client-one")).toBe(3); // erasure never deletes the observed events themselves
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    const events = eventsMap();
    await events.get("/journey-events/source-save")!.handler(ctx({ body: sourceBody() }));
    await events.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [eventBody()] } }));
    await map.get("/journey-identity/contact-save")!.handler(ctx({ body: contactBody() }));
    await map.get("/journey-identity/link-save")!.handler(ctx({ body: linkBody() }));
    const other = otherTenantCtx();
    expect((await map.get("/journey-identity/contact-list")!.handler(other) as { contacts: Contact[] }).contacts).toHaveLength(0);
    expect((await map.get("/journey-identity/resolve")!.handler({ ...other, body: { contactKey: "contact-42" } }) as { resolution: Resolution }).resolution).toMatchObject({ anonymous: true, contactId: null }); // another tenant's link never resolves this key
    expect((await map.get("/journey-identity/timeline")!.handler({ ...other, body: { contactKey: "contact-42" } }) as { timeline: Timeline }).timeline).toMatchObject({ eventsTotal: 0 });
    await expect(map.get("/journey-identity/link-save")!.handler({ ...other, body: linkBody() })).rejects.toThrow(/Contact introuvable pour ce tenant/); // no cross-tenant contact leak
    await expect(map.get("/journey-identity/contact-erase")!.handler({ ...other, body: { contactId: "ct-1" } })).rejects.toThrow(/Contact introuvable pour ce tenant/);
    expect(countContacts("blogilvista")).toBe(0);
    expect(countLinks("blogilvista")).toBe(0);
    expect(countEvents("blogilvista")).toBe(0);
    expect(listEvents("blogilvista")).toHaveLength(0);
  });
});
