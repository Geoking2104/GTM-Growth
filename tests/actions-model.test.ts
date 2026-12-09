import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ACTION_MODEL_VERSION, actionId, dedupeActions,
  fromApplyDiff, fromAuditFinding, fromCampaignAction, fromCoachProposal, fromPapOperation,
  type UnifiedAction,
} from "../src/actions/model.js";
import { unifiedActionRoutes } from "../src/console/actions-unified.js";
import { changeDecision, closeDecisionStores } from "../src/console/decision-store.js";
import * as plans from "../src/scenarios/service.js";
import { closeScenarioStores } from "../src/scenarios/store.js";
import { ActionLedger } from "../src/actions/ledger.js";
import type { HandlerContext } from "../src/console/util.js";

describe("U03.01 — unified action model", () => {
  it("derives one deterministic ID per logical action", () => {
    const id = actionId("audit-finding", "https://example.com", "Ajouter des données structurées");
    expect(id).toMatch(/^act-[0-9a-f]{16}$/);
    expect(actionId("audit-finding", "https://example.com", "Ajouter des données structurées")).toBe(id);
    expect(actionId("audit-finding", "https://other.example", "Ajouter des données structurées")).not.toBe(id);
    expect(actionId("apply-diff", "https://example.com", "Ajouter des données structurées")).not.toBe(id);
  });

  it("maps audit findings and coach proposals without inventing anything", () => {
    const finding = fromAuditFinding("https://example.com", { action: "Ajouter des données structurées" });
    expect(finding).toMatchObject({ origin: "audit", kind: "audit-finding", target: "https://example.com", status: "planned", owner: null, modelVersion: ACTION_MODEL_VERSION });
    expect(finding!.sources).toEqual([{ origin: "audit", id: null, route: "#overview" }]);
    // No action text: no action, never a fabricated one.
    expect(fromAuditFinding("https://example.com", { category: "schema" })).toBeNull();
    expect(fromAuditFinding(null, {})).toBeNull();
    const coach = fromCoachProposal({ key: "connect-gsc", title: "Connecter Search Console", route: "#tracking/status" });
    expect(coach).toMatchObject({ origin: "coach", kind: "coach-proposal", title: "Connecter Search Console", status: "planned" });
    expect(coach!.sources[0].route).toBe("#tracking/status");
    expect(fromCoachProposal({ title: "Sans clé" })).toBeNull();
    expect(fromCoachProposal({ key: "k" })).toBeNull();
  });

  it("retains the campaign owner, channel, version and audit provenance", () => {
    const plan = { id: "plan-1", version: 3 };
    const evidence = [
      { id: "ev-audit", source: "audit", sourceId: "finding-7" },
      { id: "ev-intent", source: "intent", sourceId: "pin-2" },
    ];
    const node = { id: "n1", title: "Publier le correctif robots", channel: "seo", status: "in_progress", owner: "Équipe SEO", assigneeId: "user-9", evidenceIds: ["ev-audit", "ev-intent"] };
    const action = fromCampaignAction(plan, node, evidence);
    expect(action).toMatchObject({ origin: "campaign", kind: "campaign-action", target: "plan-1", channel: "seo", owner: "user-9", status: "in_progress", version: 3 });
    // Audit evidence links the campaign action back to its audit finding; intent evidence is not an audit origin.
    expect(action!.sources.map((s) => s.origin)).toEqual(["campaign", "audit"]);
    expect(action!.sources[1]).toEqual({ origin: "audit", id: "finding-7", route: "#overview" });
    // The responsible-role label is the owner when no assignee is set; without any, the owner stays explicit.
    expect(fromCampaignAction(plan, { id: "n2", title: "Relire le brouillon", owner: "Rédaction" }, [])!.owner).toBe("Rédaction");
    expect(fromCampaignAction(plan, { id: "n3", title: "Sans responsable" }, [])!.owner).toBeNull();
    expect(fromCampaignAction(plan, { id: "n4" }, [])).toBeNull();
  });

  it("maps Apply Mode diffs only, keeping the review lifecycle and author", () => {
    const diff = fromApplyDiff({ kind: "diff", id: "r1", title: "robots.txt · preview", target: "https://example.com", author: "author", createdAt: "2026-12-01T10:00:00.000Z", status: "approved", digest: "d1" });
    expect(diff).toMatchObject({ origin: "apply", kind: "apply-diff", target: "https://example.com", owner: "author", status: "approved", createdAt: "2026-12-01T10:00:00.000Z" });
    expect(diff!.id).toBe(actionId("apply-diff", "https://example.com", "d1"));
    // Other review kinds keep their module lifecycle: they map to nothing here.
    expect(fromApplyDiff({ kind: "wordpress", id: "r2", digest: "d2" })).toBeNull();
    expect(fromApplyDiff({ kind: "gtm", id: "r3", digest: "d3" })).toBeNull();
  });

  it("keys pre-approved operations on their exact terms digest", () => {
    const operation = { id: "op-1", action: "indexnow.submit", terms: { host: "exemple.fr", key: "abc123", urls: ["https://exemple.fr/page"] }, termsSha: "sha-1", state: "proposed", origin: "console", createdBy: "user-1", createdAt: 1_763_900_000_000, revision: 2 };
    const action = fromPapOperation(operation)!;
    expect(action).toMatchObject({ origin: "pap", kind: "indexnow.submit", target: "exemple.fr", owner: "user-1", status: "proposed", version: 2, createdAt: new Date(1_763_900_000_000).toISOString() });
    expect(action.id).toBe(actionId("indexnow.submit", "exemple.fr", "sha-1"));
    expect(fromPapOperation({ id: "op-2", action: "draft.generate" })).toBeNull();
  });

  it("dedupes one logical action while keeping provenance, owner and the latest version", () => {
    const base = { id: actionId("pap-operation", "exemple.fr", "sha-1"), kind: "pap-operation", title: "Soumission", modelVersion: ACTION_MODEL_VERSION };
    const first: UnifiedAction = { ...base, origin: "pap", target: "exemple.fr", channel: null, owner: null, status: "proposed", createdAt: null, version: 1, sources: [{ origin: "pap", id: "op-1", route: "#ops/actions" }] };
    const second: UnifiedAction = { ...base, origin: "campaign", target: "exemple.fr", channel: "seo", owner: "user-9", status: "approved", createdAt: "2026-12-02T10:00:00.000Z", version: 4, sources: [{ origin: "campaign", id: "plan-1", route: "#studio/campaigns" }, { origin: "pap", id: "op-1", route: "#ops/actions" }] };
    const merged = dedupeActions([first, second]);
    expect(merged).toHaveLength(1);
    expect(merged[0].sources).toEqual([{ origin: "pap", id: "op-1", route: "#ops/actions" }, { origin: "campaign", id: "plan-1", route: "#studio/campaigns" }]);
    expect(merged[0].owner).toBe("user-9"); // owner retained through the merge
    expect(merged[0].version).toBe(4);
    expect(merged[0].status).toBe("approved");
    // Distinct logical actions stay distinct records.
    const other: UnifiedAction = { ...base, id: actionId("pap-operation", "autre.fr", "sha-1"), origin: "pap", target: "autre.fr", channel: null, owner: null, status: "proposed", createdAt: null, version: 1, sources: [] };
    expect(dedupeActions([first, other])).toHaveLength(2);
    expect(dedupeActions([null, undefined, first])).toHaveLength(1);
  });
});

describe("U03.01 — unified action registry route", () => {
  let directory: string;
  let ledger: ActionLedger;
  const T0 = Date.parse("2026-12-01T12:00:00Z");
  const context = (body: Record<string, unknown> = {}): HandlerContext => ({
    url: "", body,
    user: { sub: "owner" },
    tenancy: { tenant: { id: "acme", name: "Acme", status: "active", domains: ["example.com"] } as never, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "acme", role: "tenant-admin" }] },
  }) as never;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "actions-model-"));
    vi.stubEnv("SCENARIOS_PATH", join(directory, "scenarios.sqlite3"));
    vi.stubEnv("DECISION_PATH", join(directory, "decisions.sqlite3"));
    ledger = new ActionLedger(join(directory, "actions.sqlite3"));
  });
  afterEach(() => {
    ledger.close(); closeScenarioStores(); closeDecisionStores();
    rmSync(directory, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });

  it("maps every stored source under one ID scheme, read-only", async () => {
    // Apply Mode diff review + a review of another kind (must stay out of scope).
    changeDecision("acme", (s) => {
      s.reviews.push(
        { id: "r1", kind: "diff", title: "robots.txt · preview", target: "https://example.com", origin: "Apply mode", author: "author", createdAt: "2026-12-01T10:00:00.000Z", expiresAt: "2026-12-08T10:00:00.000Z", digest: "d1", status: "proposed", payload: {} } as never,
        { id: "r2", kind: "wordpress", title: "Draft", target: "WordPress", origin: "ops", author: "author", createdAt: "2026-12-01T10:00:00.000Z", expiresAt: "2026-12-08T10:00:00.000Z", digest: "d2", status: "proposed", payload: {} } as never,
      );
    });
    // Campaign Studio action built on an audit finding.
    plans.createPlan("acme", "owner", {
      name: "Plan hiver", startDate: "2026-12-01", endDate: "2027-01-31",
      nodes: [{ id: "n1", type: "action", title: "Publier le correctif robots", channel: "seo", startDate: "2026-12-02", endDate: "2026-12-03", owner: "Équipe SEO", evidenceIds: ["ev1"] }],
      evidence: [{ id: "ev1", source: "audit", sourceId: "finding-7", title: "robots.txt incomplet", observedAt: "2026-12-01T10:00:00.000Z", kind: "observed" }],
    } as never);
    // Pre-approved operation.
    ledger.propose({ tenantId: "acme", action: "indexnow.submit", terms: { host: "example.com", key: "A1b2C3d4E5", urls: ["https://example.com/a"] }, origin: "console", actor: "admin-1", now: T0 });

    const [route] = unifiedActionRoutes({ ledger });
    expect(route.path).toBe("/actions/unified");
    expect(route.adminOnly).toBeUndefined(); // every member reads the registry
    const result = await route.handler(context({ url: "https://example.com", findings: [{ action: "Ajouter des données structurées" }, { category: "schema" }], coach: [{ key: "connect-gsc", title: "Connecter Search Console" }, { title: "Sans clé" }] })) as { modelVersion: number; actions: UnifiedAction[] };

    expect(result.modelVersion).toBe(ACTION_MODEL_VERSION);
    for (const action of result.actions) expect(action.id).toMatch(/^act-[0-9a-f]{16}$/);
    const kinds = result.actions.map((a) => a.kind);
    expect(kinds).toEqual(expect.arrayContaining(["apply-diff", "campaign-action", "indexnow.submit", "audit-finding", "coach-proposal"]));
    expect(kinds).not.toContain("wordpress"); // module proposals keep their own lifecycle
    // Audit finding without action text and coach proposal without key are not invented.
    expect(result.actions.filter((a) => a.kind === "audit-finding")).toHaveLength(1);
    expect(result.actions.filter((a) => a.kind === "coach-proposal")).toHaveLength(1);

    const campaign = result.actions.find((a) => a.kind === "campaign-action")!;
    expect(campaign.owner).toBe("Équipe SEO");
    expect(campaign.sources.map((s) => s.origin)).toEqual(["campaign", "audit"]);
    expect(campaign.sources[1].id).toBe("finding-7");
    const pap = result.actions.find((a) => a.kind === "indexnow.submit")!;
    expect(pap).toMatchObject({ origin: "pap", owner: "admin-1", status: "proposed", target: "example.com" });
    const diff = result.actions.find((a) => a.kind === "apply-diff")!;
    expect(diff).toMatchObject({ origin: "apply", owner: "author", status: "proposed", target: "https://example.com" });
  });

  it("keeps the registry scoped to the current workspace membership", async () => {
    const outsider: HandlerContext = { ...context(), tenancy: { tenant: { id: "acme", status: "active" } as never, memberships: [] } } as never;
    const [route] = unifiedActionRoutes({ ledger });
    await expect(route.handler(outsider)).rejects.toThrow();
  });
});
