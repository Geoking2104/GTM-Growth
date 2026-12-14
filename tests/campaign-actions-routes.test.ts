import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { closeScenarioStores } from "../src/scenarios/store.js";
import { createPlan } from "../src/scenarios/service.js";
import { campaignActionsRoutes } from "../src/console/campaign-actions-routes.js";
import { countApprovals } from "../src/console/campaign-approvals-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "campaign-actions-"));
/** Fresh scenarios and ops stores per test: campaign plans live in the
 * planning store, approval records in the shared operations sqlite store. */
const useStores = () => {
  const root = dir();
  process.env.SCENARIOS_PATH = path.join(root, "scenarios.sqlite3");
  process.env.OPS_STORE_PATH = path.join(root, "ops");
};
afterEach(() => {
  closeScenarioStores();
  closeOpsStores();
  delete process.env.SCENARIOS_PATH;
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

const routeMap = () => campaignActionsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const draftWith = (nodes: Array<Record<string, unknown>>) => ({ name: "Campagne GEO", objective: "Combleder les gaps mesurés", startDate: "2026-12-05", endDate: "2026-12-31", channels: ["seo", "content"], nodes });
const node = (id: string, title: string, owner: string, extra: Record<string, unknown> = {}) => ({ id, type: "action", title, channel: "seo", startDate: "2026-12-05", endDate: "2026-12-10", owner, status: "todo", effortHours: 2, budgetCents: 0, evidenceIds: [], checklist: [], ...extra });

type State = { id: string; title: string; owner: string | null; approved: boolean; conflictId: string | null; ready: boolean; approval: Approval | null };
type Approval = { actionId: string; title: string; owner: string | null; approvedBy: string; note: string };

describe("campaign actions routes (G04.03)", () => {
  it("guards the shared backlog with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/campaign-actions/approve", "/campaign-actions/approval-delete"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/campaign-actions/list", "/campaign-actions/conflicts", "/campaign-actions/summary"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/campaign-actions/list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/campaign-actions/approve")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/campaign-actions/approve")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // writes are administrator-only
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/campaign-actions/list")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never reads the backlog
    await expect(map.get("/campaign-actions/approve")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'action unifiée requis/);
    await expect(map.get("/campaign-actions/approve")!.handler(ctx({ body: { actionId: "act-0123456789abcdef" } }))).rejects.toThrow(/Action de campagne introuvable/);
    await expect(map.get("/campaign-actions/approval-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'action unifiée requis/);
  });

  it("carries one durable state per action and approves idempotently", async () => {
    useStores();
    const map = routeMap();
    createPlan("client-one", "owner-1", draftWith([node("n1", "Publier la page tarifs", "Camille")]));
    const listed = await map.get("/campaign-actions/list")!.handler(ctx()) as { actions: State[]; note: string };
    expect(listed.actions).toHaveLength(1);
    expect(listed.note).toContain("campaign-integration-v1");
    const action = listed.actions[0];
    expect(action).toMatchObject({ title: "Publier la page tarifs", approved: false, conflictId: null, ready: false });
    const approved = await map.get("/campaign-actions/approve")!.handler(ctx({ body: { actionId: action.id, note: "Prêt pour la semaine 51." } })) as { approval: Approval; note: string };
    expect(approved.approval).toMatchObject({ actionId: action.id, title: "Publier la page tarifs", owner: "Camille", approvedBy: "owner-1", note: "Prêt pour la semaine 51." });
    expect(approved.note).toContain("jamais fusionné silencieusement");
    await map.get("/campaign-actions/approve")!.handler(ctx({ body: { actionId: action.id, note: "Corrigé." } }));
    expect(countApprovals("client-one")).toBe(1); // one durable record per action, corrected in place
    const after = await map.get("/campaign-actions/list")!.handler(ctx()) as { actions: State[] };
    expect(after.actions[0]).toMatchObject({ id: action.id, approved: true, conflictId: null, ready: true });
    expect(after.actions[0].approval?.note).toBe("Corrigé.");
    const summary = await map.get("/campaign-actions/summary")!.handler(ctx()) as { summary: { version: number; actions: number; approved: number; conflicting: number; ready: number } };
    expect(summary.summary).toEqual({ version: 1, actions: 1, approved: 1, conflicting: 0, ready: 1 });
    const removed = await map.get("/campaign-actions/approval-delete")!.handler(ctx({ body: { actionId: action.id } })) as { deleted: boolean };
    expect(removed.deleted).toBe(true);
    expect(await map.get("/campaign-actions/approval-delete")!.handler(ctx({ body: { actionId: action.id } }))).toMatchObject({ deleted: false });
    expect(countApprovals("client-one")).toBe(0);
  });

  it("refuses approval without a declared owner or role", async () => {
    useStores();
    const map = routeMap();
    createPlan("client-one", "owner-1", draftWith([node("n1", "Publier la page tarifs", "")]));
    const listed = await map.get("/campaign-actions/list")!.handler(ctx()) as { actions: State[] };
    expect(listed.actions[0].owner).toBeNull(); // an absent owner stays explicit
    await expect(map.get("/campaign-actions/approve")!.handler(ctx({ body: { actionId: listed.actions[0].id } }))).rejects.toThrow(/Aucun propriétaire ni rôle responsable/);
    expect(countApprovals("client-one")).toBe(0);
  });

  it("flags duplicated work across plans, blocks approval and never merges", async () => {
    useStores();
    const map = routeMap();
    createPlan("client-one", "owner-1", draftWith([node("n1", "Publier la page tarifs", "Camille")]));
    createPlan("client-one", "owner-1", draftWith([node("n1", "Publier la page tarifs", "Nour")]));
    const listed = await map.get("/campaign-actions/list")!.handler(ctx()) as { actions: State[] };
    expect(listed.actions).toHaveLength(2);
    expect(new Set(listed.actions.map((action) => action.id)).size).toBe(2); // two records, no silent merge
    expect(listed.actions.every((action) => action.conflictId !== null)).toBe(true); // both carry the conflict flag
    expect(listed.actions.every((action) => !action.ready)).toBe(true);
    for (const action of listed.actions) {
      await expect(map.get("/campaign-actions/approve")!.handler(ctx({ body: { actionId: action.id } }))).rejects.toThrow(/Doublon conflictuel/);
    }
    expect(countApprovals("client-one")).toBe(0);
    const conflicts = await map.get("/campaign-actions/conflicts")!.handler(ctx()) as { conflicts: Array<{ id: string; title: string; channel: string | null; records: Array<{ planId: string | null; owner: string | null }>; divergent: string[] }> };
    expect(conflicts.conflicts).toHaveLength(1);
    expect(conflicts.conflicts[0]).toMatchObject({ title: "Publier la page tarifs", channel: "seo" });
    expect(conflicts.conflicts[0].records).toHaveLength(2);
    expect(conflicts.conflicts[0].divergent).toEqual(["owner"]); // the owners disagree between the duplicates
    const summary = await map.get("/campaign-actions/summary")!.handler(ctx()) as { summary: { actions: number; conflicting: number; ready: number } };
    expect(summary.summary).toMatchObject({ actions: 2, conflicting: 2, ready: 0 });
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    createPlan("client-one", "owner-1", draftWith([node("n1", "Publier la page tarifs", "Camille")]));
    createPlan("blogilvista", "owner-2", draftWith([node("n1", "Publier le billet showcase", "Ines")]));
    const listed = await map.get("/campaign-actions/list")!.handler(otherTenantCtx()) as { actions: State[] };
    expect(listed.actions.map((action) => action.title)).toEqual(["Publier le billet showcase"]); // no cross-tenant leak
    const foreign = (await map.get("/campaign-actions/list")!.handler(ctx()) as { actions: State[] }).actions[0].id;
    await expect(map.get("/campaign-actions/approve")!.handler(otherTenantCtx())).rejects.toThrow(/Identifiant d'action unifiée requis/);
    await expect(map.get("/campaign-actions/approve")!.handler({ ...otherTenantCtx(), body: { actionId: foreign } })).rejects.toThrow(/Action de campagne introuvable/);
    expect(countApprovals("blogilvista")).toBe(0);
    expect((await map.get("/campaign-actions/conflicts")!.handler(otherTenantCtx()) as { conflicts: unknown[] }).conflicts).toHaveLength(0);
    const summary = await map.get("/campaign-actions/summary")!.handler(otherTenantCtx()) as { summary: { actions: number } };
    expect(summary.summary.actions).toBe(1);
  });
});
