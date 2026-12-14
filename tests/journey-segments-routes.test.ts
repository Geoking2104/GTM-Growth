import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { journeyEventsRoutes } from "../src/console/journey-events-routes.js";
import { countEvents, countSources } from "../src/console/journey-events-store.js";
import { journeySegmentsRoutes } from "../src/console/journey-segments-routes.js";
import { countRules } from "../src/console/journey-segments-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "journey-segments-"));
/** Fresh ops store per test: segment rules live in the shared
 * operations sqlite store, next to the journey events they read. */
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

const routeMap = () => journeySegmentsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const eventRouteMap = () => journeyEventsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const sourceBody = (extra: Record<string, unknown> = {}) => ({ id: "src-web-1", channel: "web", label: "Site vitrine (parcours)", ...extra });
const eventBody = (extra: Record<string, unknown> = {}) => ({
  id: "evt-1", sourceId: "src-web-1", kind: "landing", contactKey: "contact-42", pageUrl: "https://example.com/pricing",
  occurredAt: "2026-12-10T09:00:00.000Z", consentRef: "consent-abc-123", dedupKey: "landing-pricing-20261210",
  detail: "Arrivée sur la page tarifs depuis une recherche.", ...extra,
});
const ruleBody = (extra: Record<string, unknown> = {}) => ({
  id: "seg-mql", kind: "qualification", label: "MQL explicite", basis: "Une forme envoyée par le contact.",
  conditions: [{ type: "kindCount", kind: "form", min: 1 }], ...extra,
});
/** Import the tenant's own observed events through the real G05.01 routes. */
const importJourney = async () => {
  const events = eventRouteMap();
  await events.get("/journey-events/source-save")!.handler(ctx({ body: sourceBody() }));
  await events.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [
    eventBody(),
    eventBody({ id: "evt-2", kind: "form", dedupKey: "form-demo-20261210", detail: "Formulaire de demande de démo." }),
    eventBody({ id: "evt-3", kind: "call", contactKey: null, pageUrl: null, dedupKey: "call-anon-20261210", detail: "Appel entrant sans contact déclaré." }),
    eventBody({ id: "evt-4", kind: "purchase", dedupKey: "purchase-42", amount: { currency: "EUR", minorUnits: 4900 }, detail: "Achat confirmé (49,00 EUR)." }),
  ] } }));
};

type Rule = { id: string; kind: string; label: string; basis: string; conditions: Array<Record<string, unknown>>; declaredBy: string; declaredAt: string };
type Report = {
  version: number;
  evaluatedAt: string;
  contacts: Array<{ contactKey: string; identity: { anonymous: boolean; conflict: boolean; contactId: string | null }; segments: string[]; lifecycle: string | null; pipeline: string | null }>;
  segments: Array<{ id: string; kind: string; label: string; members: string[] }>;
  coverage: { eventsTotal: number; withContactKey: number; withoutContactKey: number; sources: Array<{ sourceId: string; label: string; events: number }> };
};

describe("journey segments routes (G05.04)", () => {
  it("guards the segment rules with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/journey-segments/rule-save", "/journey-segments/rule-delete"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/journey-segments/rule-list", "/journey-segments/evaluate"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/journey-segments/evaluate")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-segments/rule-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-segments/rule-save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // rule edits are administrator-only
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/journey-segments/rule-list")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never reads segment rules
    await expect(map.get("/journey-segments/rule-save")!.handler(ctx({ body: ruleBody({ kind: "scoring" }) }))).rejects.toThrow(/Type de règle requis/);
    await expect(map.get("/journey-segments/rule-save")!.handler(ctx({ body: ruleBody({ basis: "" }) }))).rejects.toThrow(/Base de règle explicite requise/);
    await expect(map.get("/journey-segments/rule-save")!.handler(ctx({ body: ruleBody({ conditions: [{ type: "demographicTrait", trait: "income" }] }) }))).rejects.toThrow(/Type de condition requis/); // no inferred sensitive trait, ever
    await expect(map.get("/journey-segments/rule-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de règle requis/);
    await expect(map.get("/journey-segments/rule-delete")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Règle introuvable/);
  });

  it("saves, lists and deletes segment rules, corrected in place", async () => {
    useStores();
    const map = routeMap();
    const saved = await map.get("/journey-segments/rule-save")!.handler(ctx({ body: ruleBody() })) as { rule: Rule; note: string };
    expect(saved.rule).toMatchObject({ id: "seg-mql", kind: "qualification", label: "MQL explicite", basis: "Une forme envoyée par le contact.", declaredBy: "owner-1" });
    expect(saved.rule.conditions).toEqual([{ type: "kindCount", kind: "form", min: 1 }]);
    expect(saved.note).toContain("journey-segments-v1");
    await map.get("/journey-segments/rule-save")!.handler(ctx({ body: ruleBody({ label: "MQL corrigé en place." }) }));
    expect(countRules("client-one")).toBe(1); // idempotent per id, corrected in place
    const listed = await map.get("/journey-segments/rule-list")!.handler(ctx()) as { rules: Rule[]; note: string };
    expect(listed.rules).toHaveLength(1);
    expect(listed.rules[0]).toMatchObject({ id: "seg-mql", label: "MQL corrigé en place." });
    expect(listed.note).toContain("aucun trait sensible");
    const deleted = await map.get("/journey-segments/rule-delete")!.handler(ctx({ body: { id: "seg-mql" } })) as { deleted: string };
    expect(deleted.deleted).toBe("seg-mql");
    expect(countRules("client-one")).toBe(0); // deletion is real
    expect((await map.get("/journey-segments/rule-list")!.handler(ctx()) as { rules: Rule[] }).rules).toHaveLength(0);
    await expect(map.get("/journey-segments/rule-delete")!.handler(ctx({ body: { id: "seg-mql" } }))).rejects.toThrow(/Règle introuvable/);
  });

  it("evaluates explicit rules over the tenant's own imported events with sources and coverage shown", async () => {
    useStores();
    const map = routeMap();
    await importJourney();
    expect(countSources("client-one")).toBe(1);
    expect(countEvents("client-one")).toBe(4);
    await map.get("/journey-segments/rule-save")!.handler(ctx({ body: ruleBody() }));
    await map.get("/journey-segments/rule-save")!.handler(ctx({ body: ruleBody({ id: "seg-client", kind: "lifecycle", label: "Client", basis: "Un achat confirmé.", conditions: [{ type: "purchaseTotal", currency: "EUR", minorUnits: 4900 }] }) }));
    await map.get("/journey-segments/rule-save")!.handler(ctx({ body: ruleBody({ id: "seg-pipe-deal", kind: "pipeline", label: "Affaire identifiée", basis: "Identité résolue par un lien actif.", conditions: [{ type: "resolvedIdentity" }] }) }));
    const { report, note } = await map.get("/journey-segments/evaluate")!.handler(ctx()) as { report: Report; note: string };
    expect(note).toContain("journey-segments-v1");
    expect(report.version).toBe(1);
    expect(report.coverage).toEqual({ eventsTotal: 4, withContactKey: 3, withoutContactKey: 1, sources: [{ sourceId: "src-web-1", label: "Site vitrine (parcours)", events: 4 }] });
    expect(report.contacts).toHaveLength(1); // the anonymous call event carries no contact key, it is counted in coverage and never evaluated
    const contact = report.contacts[0];
    expect(contact).toMatchObject({ contactKey: "contact-42", identity: { anonymous: true, conflict: false, contactId: null }, segments: ["seg-client", "seg-mql"], lifecycle: "seg-client", pipeline: null });
    expect(report.segments).toEqual([
      { id: "seg-client", kind: "lifecycle", label: "Client", members: ["contact-42"] },
      { id: "seg-mql", kind: "qualification", label: "MQL explicite", members: ["contact-42"] },
      { id: "seg-pipe-deal", kind: "pipeline", label: "Affaire identifiée", members: [] }, // anonymous stays anonymous: no identity link, no pipeline stage
    ]);
    await map.get("/journey-segments/rule-delete")!.handler(ctx({ body: { id: "seg-mql" } }));
    const after = await map.get("/journey-segments/evaluate")!.handler(ctx()) as { report: Report };
    expect(after.report.segments.map((segment) => segment.id)).toEqual(["seg-client", "seg-pipe-deal"]); // a deleted rule evaluates nowhere, immediately
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await map.get("/journey-segments/rule-save")!.handler(ctx({ body: ruleBody() }));
    const other = otherTenantCtx();
    expect((await map.get("/journey-segments/rule-list")!.handler(other) as { rules: Rule[] }).rules).toHaveLength(0);
    const { report } = await map.get("/journey-segments/evaluate")!.handler(other) as { report: Report };
    expect(report.coverage).toEqual({ eventsTotal: 0, withContactKey: 0, withoutContactKey: 0, sources: [] });
    expect(report.contacts).toEqual([]);
    await expect(map.get("/journey-segments/rule-delete")!.handler({ ...other, body: { id: "seg-mql" } })).rejects.toThrow(/Règle introuvable/); // no cross-tenant rule leak
    expect(countRules("blogilvista")).toBe(0);
    expect(countRules("client-one")).toBe(1);
  });
});
