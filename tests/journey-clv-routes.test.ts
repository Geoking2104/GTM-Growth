import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { journeyEventsRoutes } from "../src/console/journey-events-routes.js";
import { countEvents, countSources } from "../src/console/journey-events-store.js";
import { journeyClvRoutes } from "../src/console/journey-clv-routes.js";
import { countCohorts } from "../src/console/journey-clv-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "journey-clv-"));
/** Fresh ops store per test: CLV cohorts live in the shared operations
 * sqlite store, next to the journey events they read. */
const useStores = () => {
  process.env.OPS_STORE_PATH = dir();
};
afterEach(() => {
  closeOpsStores();
  delete process.env.OPS_STORE_PATH;
  vi.useRealTimers();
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

const routeMap = () => journeyClvRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const eventRouteMap = () => journeyEventsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const cohortBody = (extra: Record<string, unknown> = {}) => ({ id: "cohort-1", label: "Cohorte décembre", horizonDays: 30, contactKeys: ["contact-1", "contact-2"], ...extra });
const eventBody = (extra: Record<string, unknown> = {}) => ({
  id: "evt-a1", sourceId: "src-crm-1", kind: "acquisition", contactKey: "contact-1", pageUrl: null,
  occurredAt: "2026-11-01T00:00:00.000Z", consentRef: "consent-abc-123", dedupKey: "acq-1-20261101",
  detail: "Premier contact observé.", ...extra,
});
/** Import the tenant's own observed events through the real G05.01 routes. */
const importJourney = async () => {
  const events = eventRouteMap();
  await events.get("/journey-events/source-save")!.handler(ctx({ body: { id: "src-web-1", channel: "web", label: "Site vitrine (parcours)" } }));
  await events.get("/journey-events/source-save")!.handler(ctx({ body: { id: "src-crm-1", channel: "crm", label: "CRM importé" } }));
  await events.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-crm-1", events: [
    eventBody(),
  ] } }));
  await events.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [
    eventBody({ id: "evt-buy-1", sourceId: "src-web-1", kind: "purchase", contactKey: "contact-1", pageUrl: null, occurredAt: "2026-11-05T00:00:00.000Z", dedupKey: "purchase-42", amount: { currency: "EUR", minorUnits: 4900 }, detail: "Achat confirmé (49,00 EUR)." }),
    eventBody({ id: "evt-buy-2", sourceId: "src-web-1", kind: "purchase", contactKey: "contact-1", pageUrl: null, occurredAt: "2026-11-20T00:00:00.000Z", dedupKey: "purchase-43", amount: { currency: "EUR", minorUnits: 1000 }, detail: "Achat confirmé (10,00 EUR)." }),
    eventBody({ id: "evt-a2", sourceId: "src-web-1", kind: "acquisition", contactKey: "contact-2", pageUrl: null, occurredAt: "2026-12-01T00:00:00.000Z", dedupKey: "acq-2-20261201", detail: "Premier contact observé." }),
    eventBody({ id: "evt-buy-3", sourceId: "src-web-1", kind: "purchase", contactKey: "contact-2", pageUrl: null, occurredAt: "2026-12-05T00:00:00.000Z", dedupKey: "purchase-44", amount: { currency: "EUR", minorUnits: 1000 }, detail: "Achat confirmé (10,00 EUR)." }),
    eventBody({ id: "evt-buy-anon", sourceId: "src-web-1", kind: "purchase", contactKey: null, pageUrl: null, occurredAt: "2026-12-06T00:00:00.000Z", dedupKey: "purchase-anon", amount: { currency: "EUR", minorUnits: 2500 }, detail: "Achat sans contact déclaré." }),
  ] } }));
};

type Cohort = { id: string; label: string; horizonDays: number; contactKeys: string[]; declaredBy: string; declaredAt: string };
type Report = {
  version: number;
  evaluatedAt: string;
  cohort: { id: string; label: string; horizonDays: number; contacts: number };
  contacts: Array<{ contactKey: string; firstSeen: string | null; horizonEnd: string | null; horizonComplete: boolean; observedEvents: number; purchases: number; purchasesWithoutAmount: number; repeatPurchases: number; actualNetByCurrency: Array<{ currency: string; minorUnits: number }> | null; modeledNetByCurrency: Array<{ currency: string; minorUnits: number }> | null; retained: boolean | null }>;
  actual: { contactsKnown: number; contactsUnknown: number; netByCurrency: Array<{ currency: string; minorUnits: number }> };
  modeled: { method: string; contactsModeled: number; contactsUnknown: number; netByCurrency: Array<{ currency: string; minorUnits: number }> };
  retention: { contacts: number; retainedContacts: number; horizonDays: number };
  repeat: { contacts: number; repeatContacts: number; repeatPurchases: number };
  coverage: { eventsTotal: number; withContactKey: number; withoutContactKey: number; purchasesTotal: number; purchasesWithoutAmount: number; sources: Array<{ sourceId: string; label: string; events: number }> };
};

describe("journey CLV routes (G05.06)", () => {
  it("guards the CLV routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/journey-clv/cohort-save", "/journey-clv/cohort-delete"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/journey-clv/cohort-list", "/journey-clv/report"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/journey-clv/report")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-clv/cohort-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-clv/cohort-save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // cohorts are administrator-only
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/journey-clv/report")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never reads CLV
    await expect(map.get("/journey-clv/cohort-save")!.handler(ctx({ body: cohortBody({ label: "" }) }))).rejects.toThrow(/Libellé de cohorte requis/);
    await expect(map.get("/journey-clv/cohort-save")!.handler(ctx({ body: cohortBody({ horizonDays: 0 }) }))).rejects.toThrow(/Horizon explicite requis/);
    await expect(map.get("/journey-clv/cohort-save")!.handler(ctx({ body: cohortBody({ contactKeys: [] }) }))).rejects.toThrow(/Clés de contact explicites requises/);
    await expect(map.get("/journey-clv/cohort-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de cohorte requis/);
    await expect(map.get("/journey-clv/cohort-delete")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Cohorte introuvable/);
    await expect(map.get("/journey-clv/report")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de cohorte requis/); // no silent default cohort
    await expect(map.get("/journey-clv/report")!.handler(ctx({ body: { cohortId: "missing" } }))).rejects.toThrow(/Cohorte introuvable/);
  });

  it("saves cohorts idempotently, lists and really deletes", async () => {
    useStores();
    const map = routeMap();
    const saved = await map.get("/journey-clv/cohort-save")!.handler(ctx({ body: cohortBody() })) as { cohort: Cohort; note: string };
    expect(saved.cohort).toMatchObject({ id: "cohort-1", label: "Cohorte décembre", horizonDays: 30, contactKeys: ["contact-1", "contact-2"], declaredBy: "owner-1" });
    expect(saved.note).toContain("journey-clv-v1");
    await map.get("/journey-clv/cohort-save")!.handler(ctx({ body: cohortBody({ label: "Corrigée en place." }) }));
    expect(countCohorts("client-one")).toBe(1); // idempotent per id, corrected in place
    const listed = await map.get("/journey-clv/cohort-list")!.handler(ctx()) as { cohorts: Cohort[]; note: string };
    expect(listed.cohorts).toHaveLength(1);
    expect(listed.cohorts[0].label).toBe("Corrigée en place.");
    expect(listed.note).toContain("jamais zéro par défaut");
    const deleted = await map.get("/journey-clv/cohort-delete")!.handler(ctx({ body: { id: "cohort-1" } })) as { deleted: string };
    expect(deleted.deleted).toBe("cohort-1");
    expect(countCohorts("client-one")).toBe(0); // deletion is real
    await expect(map.get("/journey-clv/cohort-delete")!.handler(ctx({ body: { id: "cohort-1" } }))).rejects.toThrow(/Cohorte introuvable/);
  });

  it("computes the report end-to-end from imported events, actual and modeled separated", async () => {
    useStores();
    /** The modeled value extrapolates the observed purchase rate at the
     * evaluation instant, so this test pins one fixed instant — otherwise
     * the expectation would drift with the calendar (13 elapsed days
     * here: 1000 / 13 * 30 = 2308 modeled for contact-2). */
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-14T12:00:00.000Z"));
    const map = routeMap();
    await importJourney();
    expect(countSources("client-one")).toBe(2);
    expect(countEvents("client-one")).toBe(6);
    await map.get("/journey-clv/cohort-save")!.handler(ctx({ body: cohortBody() }));
    const { report, note } = await map.get("/journey-clv/report")!.handler(ctx({ body: { cohortId: "cohort-1" } })) as { report: Report; note: string };
    expect(note).toContain("séparées");
    expect(report.cohort).toEqual({ id: "cohort-1", label: "Cohorte décembre", horizonDays: 30, contacts: 2 });
    expect(report.actual.netByCurrency).toEqual([{ currency: "EUR", minorUnits: 5900 }]); // contact-1's horizon is complete: 4900 + 1000
    expect(report.modeled.netByCurrency).toEqual([{ currency: "EUR", minorUnits: 8208 }]); // 5900 actual + 2308 modeled for contact-2's incomplete horizon
    expect(report.actual).toMatchObject({ contactsKnown: 1, contactsUnknown: 1 });
    expect(report.modeled).toMatchObject({ method: "observed-rate-extrapolation", contactsModeled: 2, contactsUnknown: 0 });
    expect(report.repeat).toEqual({ contacts: 2, repeatContacts: 1, repeatPurchases: 1 });
    expect(report.retention).toEqual({ contacts: 2, retainedContacts: 2, horizonDays: 30 });
    expect(report.coverage).toMatchObject({ eventsTotal: 6, withContactKey: 5, withoutContactKey: 1, purchasesTotal: 4, purchasesWithoutAmount: 0 });
    // A deleted cohort is evaluated nowhere.
    await map.get("/journey-clv/cohort-delete")!.handler(ctx({ body: { id: "cohort-1" } }));
    await expect(map.get("/journey-clv/report")!.handler(ctx({ body: { cohortId: "cohort-1" } }))).rejects.toThrow(/Cohorte introuvable/);
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await importJourney();
    await map.get("/journey-clv/cohort-save")!.handler(ctx({ body: cohortBody() }));
    const other = otherTenantCtx();
    expect((await map.get("/journey-clv/cohort-list")!.handler(other) as { cohorts: Cohort[] }).cohorts).toHaveLength(0);
    await expect(map.get("/journey-clv/report")!.handler({ ...other, body: { cohortId: "cohort-1" } })).rejects.toThrow(/Cohorte introuvable/); // no cross-tenant cohort leak
    await expect(map.get("/journey-clv/cohort-delete")!.handler({ ...other, body: { id: "cohort-1" } })).rejects.toThrow(/Cohorte introuvable/);
    expect(countCohorts("blogilvista")).toBe(0);
    expect(countCohorts("client-one")).toBe(1);
  });
});
