import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { journeyAdaptersRoutes } from "../src/console/journey-adapters-routes.js";
import { connectorAcceptanceRoutes } from "../src/console/connector-acceptance-routes.js";
import { countAcceptances } from "../src/console/connector-acceptance-store.js";
import { countQualifications } from "../src/console/journey-adapters-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "connector-acceptance-"));
/** Fresh ops store per test: acceptances and qualifications live in the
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

const routeMap = () => connectorAcceptanceRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const adapterRouteMap = () => journeyAdaptersRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

const negativeChecks = [
  { check: "unqualified-import", verdict: "refused" },
  { check: "revoked-connection", verdict: "refused" },
  { check: "unknown-record-type", verdict: "refused" },
  { check: "over-budget-page", verdict: "refused" },
  { check: "future-dated-record", verdict: "refused" },
  { check: "external-write", verdict: "refused" },
];
const acceptanceBody = (extra: Record<string, unknown> = {}) => ({
  id: "acceptance-1", adapterId: "shopify", kind: "authorized-sandbox",
  evidence: "Bac à sable autorisé réel du pilote, accès lecture vérifié.",
  fixtureRecords: [
    { externalId: "order-1001", type: "order", contactKey: "contact-1", occurredAt: "2026-12-10T00:00:00.000Z", consentRef: "consent-acceptance-1", amount: { currency: "EUR", minorUnits: 4900 }, detail: "Commande de la fixture d'acceptation." },
  ],
  negativeChecks, writes: "off", note: "Première acceptation.",
  ...extra,
});

/** Qualify an adapter through the real G05.03 routes: a real authorized
 * sandbox or a consenting pilot, evidenced in writing. */
const qualifyShopify = async () => {
  const adapters = adapterRouteMap();
  await adapters.get("/journey-adapters/qualification-save")!.handler(ctx({ body: { id: "qual-shopify", adapterId: "shopify", status: "qualified", evidence: "Bac à sable autorisé réel du pilote consentant." } }));
};

type Acceptance = { id: string; adapterId: string; kind: string; evidence: string; writes: string; acceptedBy: string; fixture: { records: number; mappedIds: string[]; kinds: string[] } };
type Panel = { adapterId: string; verdict: string; kind: string | null; evidence: string | null; writes: string | null; qualification: { status: string } | null };
type Coverage = { adapters: number; accepted: number; qualifiedPending: number; unqualified: string[]; externalWritesOff: boolean };

describe("connector acceptance routes (G09.04)", () => {
  it("guards the acceptance routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/connector-acceptance/save", "/connector-acceptance/delete"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/connector-acceptance/list", "/connector-acceptance/panels"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/connector-acceptance/list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/connector-acceptance/save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/connector-acceptance/save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // acceptance is administrator-only
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/connector-acceptance/save")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never records acceptance
    await expect(map.get("/connector-acceptance/save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Adaptateur requis/);
    await expect(map.get("/connector-acceptance/save")!.handler(ctx({ body: { adapterId: "unknown" } }))).rejects.toThrow(/Adaptateur inconnu/);
    await expect(map.get("/connector-acceptance/save")!.handler(ctx({ body: { adapterId: "shopify" } }))).rejects.toThrow(/Adaptateur non qualifié/); // acceptance requires the sandbox or pilot evidence first
    await expect(map.get("/connector-acceptance/delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'acceptation requis/);
    await expect(map.get("/connector-acceptance/delete")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Acceptation introuvable/);
  });

  it("records acceptances idempotently, lists and really deletes", async () => {
    useStores();
    const map = routeMap();
    await qualifyShopify();
    expect(countQualifications("client-one")).toBe(1);
    const saved = await map.get("/connector-acceptance/save")!.handler(ctx({ body: acceptanceBody() })) as { acceptance: Acceptance; note: string };
    expect(saved.note).toContain("connector-acceptance-v1");
    expect(saved.acceptance).toMatchObject({ id: "acceptance-1", adapterId: "shopify", kind: "authorized-sandbox", writes: "off", acceptedBy: "owner-1" });
    expect(saved.acceptance.fixture).toEqual({ records: 1, mappedIds: ["order-1001"], dedupKeys: ["shopify:order-1001"], kinds: ["purchase"] });
    await map.get("/connector-acceptance/save")!.handler(ctx({ body: acceptanceBody({ evidence: "Bac à sable re-vérifié avec le pilote consentant." }) }));
    expect(countAcceptances("client-one")).toBe(1); // idempotent per id, corrected in place
    const listed = await map.get("/connector-acceptance/list")!.handler(ctx()) as { acceptances: Acceptance[] };
    expect(listed.acceptances).toHaveLength(1);
    expect(listed.acceptances[0].evidence).toBe("Bac à sable re-vérifié avec le pilote consentant.");
    /** Fail-closed fixtures and checks are refused before anything is stored. */
    await expect(map.get("/connector-acceptance/save")!.handler(ctx({ body: acceptanceBody({ id: "acceptance-2", fixtureRecords: [] }) }))).rejects.toThrow(/Une fixture d'enregistrements requise/);
    const missingOne = [...negativeChecks.slice(0, 5), negativeChecks[0]]; // six entries, one duplicated, one missing
    await expect(map.get("/connector-acceptance/save")!.handler(ctx({ body: acceptanceBody({ id: "acceptance-2", negativeChecks: missingOne }) }))).rejects.toThrow(/Contrôle négatif manquant/);
    await expect(map.get("/connector-acceptance/save")!.handler(ctx({ body: acceptanceBody({ id: "acceptance-2", writes: "draft" }) }))).rejects.toThrow(/écriture off est acceptée/);
    expect(countAcceptances("client-one")).toBe(1); // nothing was stored from the refused saves
    const deleted = await map.get("/connector-acceptance/delete")!.handler(ctx({ body: { id: "acceptance-1" } })) as { deleted: string };
    expect(deleted.deleted).toBe("acceptance-1");
    expect(countAcceptances("client-one")).toBe(0); // deletion is real
    await expect(map.get("/connector-acceptance/delete")!.handler(ctx({ body: { id: "acceptance-1" } }))).rejects.toThrow(/Acceptation introuvable/);
  });

  it("computes the panels and coverage verdicts through the real qualification flow", async () => {
    useStores();
    const map = routeMap();
    /** Before any qualification every adapter verdict is unqualified. */
    let panels = await map.get("/connector-acceptance/panels")!.handler(ctx()) as { version: number; panels: Panel[]; coverage: Coverage; note: string };
    expect(panels.version).toBe(1);
    expect(panels.panels).toHaveLength(5);
    expect(panels.panels.every((panel) => panel.verdict === "unqualified")).toBe(true);
    expect(panels.coverage).toEqual({ version: 1, adapters: 5, accepted: 0, qualifiedPending: 0, unqualified: ["shopify", "prestashop", "woocommerce", "hubspot", "pipedrive"], externalWritesOff: true });
    expect(panels.note).toContain("consigné comme refus explicite");
    /** A qualified adapter without acceptance stays honestly pending. */
    await qualifyShopify();
    panels = await map.get("/connector-acceptance/panels")!.handler(ctx()) as { panels: Panel[]; coverage: Coverage };
    expect(panels.panels.find((panel) => panel.adapterId === "shopify")).toMatchObject({ verdict: "qualified-pending", kind: null, evidence: null, writes: null });
    expect(panels.coverage).toMatchObject({ accepted: 0, qualifiedPending: 1 });
    expect(panels.coverage.unqualified).toEqual(["prestashop", "woocommerce", "hubspot", "pipedrive"]);
    /** A complete acceptance makes the adapter accepted, writes off. */
    await map.get("/connector-acceptance/save")!.handler(ctx({ body: acceptanceBody() }));
    panels = await map.get("/connector-acceptance/panels")!.handler(ctx()) as { panels: Panel[]; coverage: Coverage };
    const accepted = panels.panels.find((panel) => panel.adapterId === "shopify");
    expect(accepted).toMatchObject({ verdict: "accepted", kind: "authorized-sandbox", writes: "off", qualification: { status: "qualified" } });
    expect(accepted?.evidence).toContain("Bac à sable autorisé réel");
    expect(panels.coverage).toMatchObject({ accepted: 1, qualifiedPending: 0, externalWritesOff: true });
    /** Deleting the acceptance returns the verdict to pending, honestly. */
    await map.get("/connector-acceptance/delete")!.handler(ctx({ body: { id: "acceptance-1" } }));
    panels = await map.get("/connector-acceptance/panels")!.handler(ctx()) as { panels: Panel[] };
    expect(panels.panels.find((panel) => panel.adapterId === "shopify")?.verdict).toBe("qualified-pending");
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await qualifyShopify();
    await map.get("/connector-acceptance/save")!.handler(ctx({ body: acceptanceBody() }));
    const other = otherTenantCtx();
    expect((await map.get("/connector-acceptance/list")!.handler(other) as { acceptances: Acceptance[] }).acceptances).toHaveLength(0);
    await expect(map.get("/connector-acceptance/save")!.handler({ ...other, body: acceptanceBody() })).rejects.toThrow(/Adaptateur non qualifié/); // the other tenant has no qualification, no acceptance
    await expect(map.get("/connector-acceptance/delete")!.handler({ ...other, body: { id: "acceptance-1" } })).rejects.toThrow(/Acceptation introuvable/); // no cross-tenant acceptance leak
    const otherPanels = await map.get("/connector-acceptance/panels")!.handler(other) as { panels: Panel[]; coverage: Coverage };
    expect(otherPanels.panels.every((panel) => panel.verdict === "unqualified")).toBe(true); // the other tenant's stores stay empty
    expect(countAcceptances("blogilvista")).toBe(0);
    expect(countAcceptances("client-one")).toBe(1);
  });
});
