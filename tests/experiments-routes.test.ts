import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/console/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { experimentsRoutes } from "../src/console/experiments-routes.js";
import { journeyEventsRoutes } from "../src/console/journey-events-routes.js";
import { countEvents, countSources } from "../src/console/journey-events-store.js";
import { countExperiments } from "../src/console/experiments-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "experiments-"));
/** Fresh ops store per test: experiments live in the shared operations
 * sqlite store, next to the journey events their availability reads. */
const useStores = () => { process.env.OPS_STORE_PATH = dir(); };
afterEach(() => { closeOpsStores(); delete process.env.OPS_STORE_PATH; });

const tenant = (id = "client-one"): Tenant => ({ id, name: id, mode: "organization", issuer: "https://auth.example/realms/workspace", domains: ["example.com"], emailDomains: ["example.com"], gscProperties: ["sc-domain:example.com"], ga4Properties: ["123"], bingSites: ["https://example.com/"], gtmContainers: ["accounts/1/containers/2"], branding: {}, identityProviders: [], status: "active", createdAt: "2026-01-01T00:00:00Z" });
const ctx = (extra: Record<string, unknown> = {}) => ({
  url: "",
  body: {},
  user: { sub: "owner-1", preferred_username: "owner-1" },
  tenancy: { tenant: tenant(), role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] },
  ...extra,
}) as unknown as HandlerContext;
const otherTenantCtx = () => ctx({ tenancy: { tenant: tenant("blogilvista"), role: "tenant-admin", platformAdmin: false, memberships: [{ id: "blogilvista", role: "tenant-admin" }] } });

const routeMap = () => experimentsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const eventRouteMap = () => journeyEventsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const experimentBody = (extra: Record<string, unknown> = {}) => ({
  id: "exp-1", templateId: "product-page-content", label: "Page produit phare",
  objective: "Augmenter le trafic organique vers la page produit phare.",
  hypothesis: "Une fiche produit enrichie (faq, preuves, comparatif) augmente les visites organiques.",
  intervention: "Réécriture de la fiche produit avec FAQ et preuves, relire et publier.",
  baseline: "2 400 visites organiques/mois sur les 90 derniers jours (GSC, exported).",
  kpi: "Visites organiques hebdomadaires", owner: "marie", budget: 50000, budgetCurrency: "EUR",
  windowStart: "2026-11-01", windowEnd: "2026-12-31", note: "Expérience pilote", ...extra,
});

/** Import the tenant's own observed events through the real G05.01 routes:
 * the availability check and the approval only ever read dated events that
 * were declared here. */
const importJourney = async () => {
  const events = eventRouteMap();
  await events.get("/journey-events/source-save")!.handler(ctx({ body: { id: "src-web-1", channel: "web", label: "Site web" } }));
  await events.get("/journey-events/event-import")!.handler(ctx({ body: { sourceId: "src-web-1", events: [
    { id: "evt-1", sourceId: "src-web-1", kind: "landing", contactKey: "contact-1", pageUrl: null, occurredAt: "2026-12-01T00:00:00.000Z", consentRef: "consent-exp-1", dedupKey: "land-1-20261201", detail: "Visite de page produit." },
  ] } }));
};

type Experiment = { id: string; label: string; status: string; templateId: string; windowStart: string; windowEnd: string; approvedBy: string | null; approvalRationale: string | null; availability: { eventsInWindow: number; available: boolean } | null };
type Availability = { version: number; windowStart: string; windowEnd: string; eventsInWindow: number; available: boolean };

describe("experiment routes (G06.01)", () => {
  it("guards the experiment routes with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/experiments/draft-save", "/experiments/draft-delete", "/experiments/approve"]) expect(map.get(route)?.adminOnly).toBe(true); // drafts and approval are administrator-only
    for (const route of ["/experiments/draft-list", "/experiments/availability-check"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/experiments/draft-list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/experiments/draft-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/experiments/approve")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/experiments/approve")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never approves an experiment
    await expect(map.get("/experiments/draft-save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d’expérience requis/);
    await expect(map.get("/experiments/draft-save")!.handler(ctx({ body: experimentBody({ templateId: "invented" }) }))).rejects.toThrow(/Modèle d’expérience requis/);
    await expect(map.get("/experiments/draft-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d’expérience requis/);
    await expect(map.get("/experiments/draft-delete")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Expérience introuvable/);
    await expect(map.get("/experiments/availability-check")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Expérience introuvable/);
    await expect(map.get("/experiments/approve")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Expérience introuvable/);
  });

  it("saves drafts idempotently, lists and really deletes", async () => {
    useStores();
    const map = routeMap();
    const saved = await map.get("/experiments/draft-save")!.handler(ctx({ body: experimentBody() })) as { experiment: Experiment; note: string };
    expect(saved.experiment).toMatchObject({ id: "exp-1", label: "Page produit phare", status: "draft", templateId: "product-page-content", windowStart: "2026-11-01", windowEnd: "2026-12-31" });
    expect(saved.note).toContain("experiments-v1");
    await map.get("/experiments/draft-save")!.handler(ctx({ body: experimentBody({ label: "Corrigée en place." }) }));
    expect(countExperiments("client-one")).toBe(1); // idempotent per id, corrected in place
    const listed = await map.get("/experiments/draft-list")!.handler(ctx()) as { experiments: Experiment[]; note: string };
    expect(listed.experiments).toHaveLength(1);
    expect(listed.experiments[0].label).toBe("Corrigée en place.");
    expect(listed.note).toContain("jamais présumée");
    const deleted = await map.get("/experiments/draft-delete")!.handler(ctx({ body: { id: "exp-1" } })) as { deleted: string };
    expect(deleted.deleted).toBe("exp-1");
    expect(countExperiments("client-one")).toBe(0); // deletion is real
    await expect(map.get("/experiments/draft-delete")!.handler(ctx({ body: { id: "exp-1" } }))).rejects.toThrow(/Expérience introuvable/);
  });

  it("refuses approval without baseline data and approves with an explicit rationale", async () => {
    useStores();
    const map = routeMap();
    await map.get("/experiments/draft-save")!.handler(ctx({ body: experimentBody() }));
    await expect(map.get("/experiments/approve")!.handler(ctx({ body: { id: "exp-1", approvalRationale: "Prêt." } }))).rejects.toThrow(/Données de référence indisponibles/); // approval is refused without dated events in the window
    await importJourney();
    expect(countSources("client-one")).toBe(1);
    expect(countEvents("client-one")).toBe(1);
    const availability = await map.get("/experiments/availability-check")!.handler(ctx({ body: { id: "exp-1" } })) as { availability: Availability };
    expect(availability.availability).toMatchObject({ version: 1, windowStart: "2026-11-01", windowEnd: "2026-12-31", eventsInWindow: 1, available: true });
    await expect(map.get("/experiments/approve")!.handler(ctx({ body: { id: "exp-1" } }))).rejects.toThrow(/Justification d’approbation requise/); // the rationale is explicit, never defaulted
    const approved = await map.get("/experiments/approve")!.handler(ctx({ body: { id: "exp-1", approvalRationale: "Fenêtre couverte par des événements datés." } })) as { experiment: Experiment };
    expect(approved.experiment).toMatchObject({ id: "exp-1", status: "approved", approvedBy: "owner-1", approvalRationale: "Fenêtre couverte par des événements datés." });
    expect(approved.experiment.availability).toMatchObject({ eventsInWindow: 1, available: true }); // the approval records the availability it was granted on
    await expect(map.get("/experiments/approve")!.handler(ctx({ body: { id: "exp-1", approvalRationale: "Encore." } }))).rejects.toThrow(/déjà approuvée/); // one approval per draft
    await map.get("/experiments/draft-save")!.handler(ctx({ body: experimentBody({ label: "Corrigée après approbation." }) }));
    const reset = await map.get("/experiments/draft-list")!.handler(ctx()) as { experiments: Experiment[] };
    expect(reset.experiments[0]).toMatchObject({ id: "exp-1", label: "Corrigée après approbation.", status: "draft", approvedBy: null }); // a corrected experiment goes back to draft and must be re-approved
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await map.get("/experiments/draft-save")!.handler(ctx({ body: experimentBody() }));
    const other = otherTenantCtx();
    expect((await map.get("/experiments/draft-list")!.handler(other) as { experiments: Experiment[] }).experiments).toHaveLength(0);
    await expect(map.get("/experiments/availability-check")!.handler({ ...other, body: { id: "exp-1" } })).rejects.toThrow(/Expérience introuvable/); // no cross-tenant experiment leak
    await expect(map.get("/experiments/approve")!.handler({ ...other, body: { id: "exp-1", approvalRationale: "Raison." } })).rejects.toThrow(/Expérience introuvable/);
    await expect(map.get("/experiments/draft-delete")!.handler({ ...other, body: { id: "exp-1" } })).rejects.toThrow(/Expérience introuvable/);
    expect(countExperiments("blogilvista")).toBe(0);
    expect(countExperiments("client-one")).toBe(1);
  });
});
