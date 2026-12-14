import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { journeyEventsRoutes } from "../src/console/journey-events-routes.js";
import { countEvents, countSources } from "../src/console/journey-events-store.js";
import { journeyRevenueRoutes } from "../src/console/journey-revenue-routes.js";
import { countAdjustments, countPolicies } from "../src/console/journey-revenue-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "journey-revenue-"));
/** Fresh ops store per test: revenue policies and adjustments live in
 * the shared operations sqlite store, next to the journey events they
 * read. */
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

const routeMap = () => journeyRevenueRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const eventRouteMap = () => journeyEventsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const policyBody = (extra: Record<string, unknown> = {}) => ({ id: "pol-first", label: "Première source du contact", model: "contact-first-source", ...extra });
const eventBody = (extra: Record<string, unknown> = {}) => ({
  id: "evt-a1", sourceId: "src-crm-1", kind: "acquisition", contactKey: "contact-1", pageUrl: null,
  occurredAt: "2026-12-02T09:00:00.000Z", consentRef: "consent-abc-123", dedupKey: "acq-1-20261202",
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
    eventBody({ id: "evt-a2", sourceId: "src-web-1", kind: "landing", contactKey: "contact-1", pageUrl: "https://example.com/pricing", occurredAt: "2026-12-03T09:00:00.000Z", dedupKey: "landing-20261203", detail: "Arrivée sur la page tarifs." }),
    eventBody({ id: "evt-a3", sourceId: "src-web-1", kind: "purchase", contactKey: "contact-1", pageUrl: null, occurredAt: "2026-12-10T09:00:00.000Z", dedupKey: "purchase-42", amount: { currency: "EUR", minorUnits: 4900 }, detail: "Achat confirmé (49,00 EUR)." }),
    eventBody({ id: "evt-b1", sourceId: "src-web-1", kind: "purchase", contactKey: "contact-2", pageUrl: null, occurredAt: "2026-12-11T09:00:00.000Z", dedupKey: "purchase-7", amount: { currency: "EUR", minorUnits: 100 }, detail: "Achat confirmé (1,00 EUR)." }),
    eventBody({ id: "evt-n1", sourceId: "src-web-1", kind: "purchase", contactKey: null, pageUrl: null, occurredAt: "2026-12-12T09:00:00.000Z", dedupKey: "purchase-anon", amount: { currency: "EUR", minorUnits: 2500 }, detail: "Achat sans contact déclaré." }),
    eventBody({ id: "evt-old", sourceId: "src-web-1", kind: "purchase", contactKey: "contact-2", pageUrl: null, occurredAt: "2026-10-01T09:00:00.000Z", dedupKey: "purchase-old", amount: { currency: "EUR", minorUnits: 999 }, detail: "Achat antérieur à la fenêtre." }),
  ] } }));
};
const window = { from: "2026-11-01T00:00:00.000Z", to: "2026-12-14T00:00:00.000Z" };

type Policy = { id: string; label: string; model: string; declaredBy: string; declaredAt: string };
type Adjustment = { id: string; kind: string; purchaseEventId: string; currency: string; minorUnits: number };
type Report = {
  version: number;
  evaluatedAt: string;
  window: { from: string; to: string };
  policy: { id: string; model: string; label: string };
  totals: Array<{ currency: string; purchases: number; grossMinorUnits: number; refunds: number; refundMinorUnits: number; cancellations: number; cancellationMinorUnits: number; netMinorUnits: number }>;
  attribution: {
    model: string;
    bySource: Array<{ sourceId: string; label: string; purchases: number; netByCurrency: Array<{ currency: string; netMinorUnits: number }> }>;
    unassigned: { purchases: number; netByCurrency: Array<{ currency: string; netMinorUnits: number }> };
  };
  coverage: { eventsTotal: number; purchasesTotal: number; purchasesInWindow: number; purchasesOutOfWindow: number; purchasesWithoutContactKey: number; adjustmentsNotApplied: number; windowTruncated: boolean; oldestEventAt: string | null; sources: Array<{ sourceId: string; label: string; events: number }> };
  ga4Join: { performed: boolean };
};

describe("journey revenue routes (G05.05)", () => {
  it("guards the revenue routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/journey-revenue/policy-save", "/journey-revenue/adjustment-save", "/journey-revenue/adjustment-delete"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/journey-revenue/policy-list", "/journey-revenue/adjustment-list", "/journey-revenue/report"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/journey-revenue/report")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-revenue/policy-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/journey-revenue/adjustment-save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // adjustments are administrator-only
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/journey-revenue/report")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never reads revenue
    await expect(map.get("/journey-revenue/policy-save")!.handler(ctx({ body: policyBody({ model: "last-click" }) }))).rejects.toThrow(/Modèle d'attribution requis/);
    await expect(map.get("/journey-revenue/adjustment-save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Événement d'achat requis/);
    await expect(map.get("/journey-revenue/adjustment-save")!.handler(ctx({ body: { purchaseEventId: "missing" } }))).rejects.toThrow(/Événement d'achat introuvable/);
    await expect(map.get("/journey-revenue/adjustment-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'ajustement requis/);
    await expect(map.get("/journey-revenue/adjustment-delete")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Ajustement introuvable/);
    await expect(map.get("/journey-revenue/report")!.handler(ctx({ body: {} }))).rejects.toThrow(/Fenêtre de dates requise/);
    await expect(map.get("/journey-revenue/report")!.handler(ctx({ body: { window } }))).rejects.toThrow(/Aucune politique d'attribution déclarée/); // no silent default policy
  });

  it("saves policies and adjustments idempotently, lists and really deletes", async () => {
    useStores();
    const map = routeMap();
    const saved = await map.get("/journey-revenue/policy-save")!.handler(ctx({ body: policyBody() })) as { policy: Policy; note: string };
    expect(saved.policy).toMatchObject({ id: "pol-first", label: "Première source du contact", model: "contact-first-source", declaredBy: "owner-1" });
    expect(saved.note).toContain("journey-revenue-v1");
    await map.get("/journey-revenue/policy-save")!.handler(ctx({ body: policyBody({ label: "Corrigé en place." }) }));
    expect(countPolicies("client-one")).toBe(1); // idempotent per id, corrected in place
    expect((await map.get("/journey-revenue/policy-list")!.handler(ctx()) as { policies: Policy[] }).policies).toHaveLength(1);
    await importJourney();
    expect(countSources("client-one")).toBe(2);
    expect(countEvents("client-one")).toBe(6);
    const adjustment = await map.get("/journey-revenue/adjustment-save")!.handler(ctx({ body: { id: "adj-1", kind: "refund", purchaseEventId: "evt-a3", currency: "EUR", minorUnits: 900 } })) as { adjustment: Adjustment; note: string };
    expect(adjustment.adjustment).toMatchObject({ id: "adj-1", kind: "refund", purchaseEventId: "evt-a3", currency: "EUR", minorUnits: 900 });
    expect(adjustment.note).toContain("bornés par leur achat");
    await map.get("/journey-revenue/adjustment-save")!.handler(ctx({ body: { id: "adj-1", kind: "refund", purchaseEventId: "evt-a3", currency: "EUR", minorUnits: 400 } }));
    expect(countAdjustments("client-one")).toBe(1); // re-declaring the same id corrects in place
    await expect(map.get("/journey-revenue/adjustment-save")!.handler(ctx({ body: { id: "adj-2", kind: "refund", purchaseEventId: "evt-a3", currency: "USD", minorUnits: 100 } }))).rejects.toThrow(/Devise d'ajustement incohérente/);
    await expect(map.get("/journey-revenue/adjustment-save")!.handler(ctx({ body: { id: "adj-2", kind: "refund", purchaseEventId: "evt-a3", currency: "EUR", minorUnits: 4600 } }))).rejects.toThrow(/Le total des ajustements dépasse/); // 400 already declared on a 4900 purchase
    expect(countAdjustments("client-one")).toBe(1);
    const deleted = await map.get("/journey-revenue/adjustment-delete")!.handler(ctx({ body: { id: "adj-1" } })) as { deleted: string };
    expect(deleted.deleted).toBe("adj-1");
    expect(countAdjustments("client-one")).toBe(0); // deletion is real
    expect((await map.get("/journey-revenue/adjustment-list")!.handler(ctx()) as { adjustments: Adjustment[] }).adjustments).toHaveLength(0);
    await expect(map.get("/journey-revenue/adjustment-delete")!.handler(ctx({ body: { id: "adj-1" } }))).rejects.toThrow(/Ajustement introuvable/);
  });

  it("computes the report end-to-end from imported events, currency-aware, with unassigned traffic explicit", async () => {
    useStores();
    const map = routeMap();
    await importJourney();
    await map.get("/journey-revenue/policy-save")!.handler(ctx({ body: policyBody() }));
    await map.get("/journey-revenue/adjustment-save")!.handler(ctx({ body: { id: "adj-1", kind: "refund", purchaseEventId: "evt-a3", currency: "EUR", minorUnits: 900 } }));
    const { report, note } = await map.get("/journey-revenue/report")!.handler(ctx({ body: { window } })) as { report: Report; note: string };
    expect(note).toContain("jamais sommés entre devises");
    expect(report.version).toBe(1);
    expect(report.window).toEqual(window);
    expect(report.policy).toEqual({ id: "pol-first", model: "contact-first-source", label: "Première source du contact" });
    expect(report.totals).toEqual([{ currency: "EUR", purchases: 3, grossMinorUnits: 7500, refunds: 1, refundMinorUnits: 900, cancellations: 0, cancellationMinorUnits: 0, netMinorUnits: 6600 }]);
    expect(report.attribution.bySource).toEqual([
      { sourceId: "src-crm-1", label: "CRM importé", purchases: 1, netByCurrency: [{ currency: "EUR", netMinorUnits: 4000 }] }, // contact-1's first observed source, net of its refund
      { sourceId: "src-web-1", label: "Site vitrine (parcours)", purchases: 1, netByCurrency: [{ currency: "EUR", netMinorUnits: 100 }] },
    ]);
    expect(report.attribution.unassigned).toEqual({ purchases: 1, netByCurrency: [{ currency: "EUR", netMinorUnits: 2500 }] }); // the purchase without a contact key is unassigned traffic, never guessed
    expect(report.coverage).toEqual({ eventsTotal: 6, purchasesTotal: 4, purchasesInWindow: 3, purchasesOutOfWindow: 1, purchasesWithoutContactKey: 1, adjustmentsNotApplied: 0, windowTruncated: false, oldestEventAt: "2026-10-01T09:00:00.000Z", sources: [{ sourceId: "src-crm-1", label: "CRM importé", events: 1 }, { sourceId: "src-web-1", label: "Site vitrine (parcours)", events: 5 }] });
    expect(report.ga4Join).toEqual({ performed: false }); // no GA4 join without an implemented and proven one
    // A refund on the out-of-window purchase is valid at save time and reported as not applied.
    await map.get("/journey-revenue/adjustment-save")!.handler(ctx({ body: { id: "adj-old", kind: "refund", purchaseEventId: "evt-old", currency: "EUR", minorUnits: 999 } }));
    const after = await map.get("/journey-revenue/report")!.handler(ctx({ body: { window } })) as { report: Report };
    expect(after.report.coverage.adjustmentsNotApplied).toBe(1); // never silently dropped
    expect(after.report.totals[0].netMinorUnits).toBe(6600); // and never subtracted either
    // Naming an unknown policy is a refusal.
    await expect(map.get("/journey-revenue/report")!.handler(ctx({ body: { window, policyId: "missing" } }))).rejects.toThrow(/Politique d'attribution introuvable/);
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await map.get("/journey-revenue/policy-save")!.handler(ctx({ body: policyBody() }));
    await importJourney();
    await map.get("/journey-revenue/adjustment-save")!.handler(ctx({ body: { id: "adj-1", kind: "refund", purchaseEventId: "evt-a3", currency: "EUR", minorUnits: 900 } }));
    const other = otherTenantCtx();
    expect((await map.get("/journey-revenue/policy-list")!.handler(other) as { policies: Policy[] }).policies).toHaveLength(0);
    expect((await map.get("/journey-revenue/adjustment-list")!.handler(other) as { adjustments: Adjustment[] }).adjustments).toHaveLength(0);
    await expect(map.get("/journey-revenue/adjustment-save")!.handler({ ...other, body: { id: "adj-x", kind: "refund", purchaseEventId: "evt-a3", currency: "EUR", minorUnits: 100 } })).rejects.toThrow(/Événement d'achat introuvable/); // no cross-tenant purchase leak
    await expect(map.get("/journey-revenue/report")!.handler({ ...other, body: { window } })).rejects.toThrow(/Aucune politique d'attribution déclarée/); // no cross-tenant policy leak
    expect(countPolicies("blogilvista")).toBe(0);
    expect(countAdjustments("blogilvista")).toBe(0);
    expect(countPolicies("client-one")).toBe(1);
    expect(countAdjustments("client-one")).toBe(1);
  });
});
