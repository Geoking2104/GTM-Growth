import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import type { Tenant } from "../src/tenants/store.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { digitalPrRoutes } from "../src/console/digital-pr-routes.js";
import { countPitches, countProspects } from "../src/console/digital-pr-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "digital-pr-"));
/** Fresh ops store per test: PR prospects and pitches live in the shared
 * operations sqlite store. */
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

const routeMap = () => digitalPrRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
const prospectBody = (extra: Record<string, unknown> = {}) => ({ id: "prsp-1", outlet: "TechRD Magazine", evidenceUrl: "https://techrd.example/articles/ai-crm", crmContactKey: "contact-42", relevance: "Le média couvre notre catégorie et cite nos concurrents directs.", rationale: "Une actualité produit de la semaine rend le pitch pertinent maintenant.", ...extra });
const pitchBody = (extra: Record<string, unknown> = {}) => ({ id: "pitch-1", prospectId: "prsp-1", channel: "email", subject: "Acme CRM et votre article sur les CRM IA", message: "Bonjour, votre article cite notre catégorie ; Acme CRM publie justement une actualité datée cette semaine.", note: "Confirmé le lundi matin.", confirmed: true, ...extra });

type Prospect = { id: string; outlet: string; status: string; pitchCount?: number; revokedAt: string | null };
type Pitch = { id: string; prospectId: string; status: string; withdrawnAt: string | null };

describe("digital PR routes (G04.06)", () => {
  it("guards the pipeline with the principal scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/digital-pr/prospect-save", "/digital-pr/prospect-revoke", "/digital-pr/pitch-save", "/digital-pr/pitch-withdraw"]) expect(map.get(route)?.adminOnly).toBe(true);
    for (const route of ["/digital-pr/prospect-list", "/digital-pr/summary"]) expect(map.get(route)?.adminOnly).toBeFalsy();
    await expect(map.get("/digital-pr/prospect-list")!.handler(ctx({ tenancy: undefined, user: undefined }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/digital-pr/prospect-save")!.handler(ctx({ tenancy: { tenant: { ...tenant(), status: "inactive" }, role: "tenant-admin", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-admin" }] } }))).rejects.toThrow(/DECISION_ACCESS/);
    await expect(map.get("/digital-pr/pitch-save")!.handler(ctx({ tenancy: { tenant: tenant(), role: "tenant-user", platformAdmin: false, memberships: [{ id: "client-one", role: "tenant-user" }] } }))).rejects.toThrow(/DECISION_ACCESS/); // pitches are administrator-only
    const robot = ctx(); robot.user!.preferred_username = "service-account-automation";
    await expect(map.get("/digital-pr/prospect-list")!.handler(robot)).rejects.toThrow(/DECISION_ACCESS/); // a service account never reads the pipeline
    await expect(map.get("/digital-pr/prospect-save")!.handler(ctx({ body: prospectBody({ outlet: "  " }) }))).rejects.toThrow(/Média ou sortie requis/);
    await expect(map.get("/digital-pr/prospect-save")!.handler(ctx({ body: prospectBody({ crmContactKey: "" }) }))).rejects.toThrow(/Contact CRM lié requis/); // no prospect without a CRM link
    await expect(map.get("/digital-pr/pitch-save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Prospect lié requis/);
    await expect(map.get("/digital-pr/pitch-save")!.handler(ctx({ body: { prospectId: "missing" } }))).rejects.toThrow(/Prospect introuvable/);
    await expect(map.get("/digital-pr/prospect-revoke")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Prospect introuvable/);
    await expect(map.get("/digital-pr/pitch-withdraw")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Pitch introuvable/);
  });

  it("saves an evidence-backed prospect idempotently and confirms one pitch", async () => {
    useStores();
    const map = routeMap();
    const saved = await map.get("/digital-pr/prospect-save")!.handler(ctx({ body: prospectBody() })) as { prospect: Prospect; note: string };
    expect(saved.prospect).toMatchObject({ id: "prsp-1", outlet: "TechRD Magazine", status: "active", revokedAt: null });
    expect(saved.note).toContain("digital-pr-v1");
    await map.get("/digital-pr/prospect-save")!.handler(ctx({ body: prospectBody({ relevance: "Corrigée en place." }) }));
    expect(countProspects("client-one")).toBe(1); // idempotent per id, corrected in place
    const pitched = await map.get("/digital-pr/pitch-save")!.handler(ctx({ body: pitchBody() })) as { pitch: Pitch; note: string };
    expect(pitched.pitch).toMatchObject({ id: "pitch-1", prospectId: "prsp-1", status: "confirmed", withdrawnAt: null });
    expect(pitched.note).toContain("aucune prospection non sollicitée");
    await map.get("/digital-pr/pitch-save")!.handler(ctx({ body: pitchBody({ note: "Corrigé en place." }) }));
    expect(countPitches("client-one")).toBe(1); // re-confirming the same pitch id corrects in place, never duplicates
    await expect(map.get("/digital-pr/pitch-save")!.handler(ctx({ body: pitchBody({ id: "pitch-x", confirmed: false }) }))).rejects.toThrow(/Confirmation explicite requise/); // explicit confirmation, never assumed
    await expect(map.get("/digital-pr/pitch-save")!.handler(ctx({ body: pitchBody({ id: "pitch-y", channel: "carrier" }) }))).rejects.toThrow(/Canal requis/);
    const listed = await map.get("/digital-pr/prospect-list")!.handler(ctx()) as { prospects: Prospect[] };
    expect(listed.prospects[0]).toMatchObject({ id: "prsp-1", pitchCount: 1 });
  });

  it("enforces the anti-spam cadence and durable revocation end-to-end", async () => {
    useStores();
    const map = routeMap();
    await map.get("/digital-pr/prospect-save")!.handler(ctx({ body: prospectBody() }));
    await map.get("/digital-pr/pitch-save")!.handler(ctx({ body: pitchBody() }));
    await expect(map.get("/digital-pr/pitch-save")!.handler(ctx({ body: pitchBody({ id: "pitch-2" }) }))).rejects.toThrow(/Politique anti-spam/); // one prospect, one pitch, ever
    const withdrawn = await map.get("/digital-pr/pitch-withdraw")!.handler(ctx({ body: { id: "pitch-1" } })) as { pitch: Pitch };
    expect(withdrawn.pitch).toMatchObject({ id: "pitch-1", status: "withdrawn" });
    await expect(map.get("/digital-pr/pitch-withdraw")!.handler(ctx({ body: { id: "pitch-1" } }))).rejects.toThrow(/Pitch déjà retiré/); // withdrawal is one-shot
    await expect(map.get("/digital-pr/pitch-save")!.handler(ctx({ body: pitchBody({ id: "pitch-2" }) }))).rejects.toThrow(/Politique anti-spam/); // a withdrawn pitch keeps the slot consumed
    const revoked = await map.get("/digital-pr/prospect-revoke")!.handler(ctx({ body: { id: "prsp-1", reason: "Plus pertinent." } })) as { prospect: Prospect };
    expect(revoked.prospect).toMatchObject({ id: "prsp-1", status: "revoked" });
    await expect(map.get("/digital-pr/pitch-save")!.handler(ctx({ body: pitchBody({ id: "pitch-3" }) }))).rejects.toThrow(/Prospect révoqué/); // a revoked prospect never receives a pitch again
    await expect(map.get("/digital-pr/prospect-save")!.handler(ctx({ body: prospectBody() }))).rejects.toThrow(/réenregistré/); // revocation cannot be undone by re-saving
    await expect(map.get("/digital-pr/prospect-revoke")!.handler(ctx({ body: { id: "prsp-1" } }))).rejects.toThrow(/Prospect déjà révoqué/);
    const summary = await map.get("/digital-pr/summary")!.handler(ctx()) as { summary: { version: number; prospects: number; activeProspects: number; revokedProspects: number; pitches: number; withdrawnPitches: number } };
    expect(summary.summary).toEqual({ version: 1, prospects: 1, activeProspects: 0, revokedProspects: 1, pitches: 1, withdrawnPitches: 1 });
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await map.get("/digital-pr/prospect-save")!.handler(ctx({ body: prospectBody() }));
    await map.get("/digital-pr/pitch-save")!.handler(ctx({ body: pitchBody() }));
    const other = otherTenantCtx();
    expect((await map.get("/digital-pr/prospect-list")!.handler(other) as { prospects: Prospect[] }).prospects).toHaveLength(0);
    expect((await map.get("/digital-pr/summary")!.handler(other) as { summary: { version: number; prospects: number; activeProspects: number; revokedProspects: number; pitches: number; withdrawnPitches: number } }).summary).toEqual({ version: 1, prospects: 0, activeProspects: 0, revokedProspects: 0, pitches: 0, withdrawnPitches: 0 });
    await expect(map.get("/digital-pr/pitch-save")!.handler({ ...other, body: { prospectId: "prsp-1", ...pitchBody() } })).rejects.toThrow(/Prospect introuvable/); // no cross-tenant prospect leak
    await expect(map.get("/digital-pr/prospect-revoke")!.handler({ ...other, body: { id: "prsp-1" } })).rejects.toThrow(/Prospect introuvable/);
    await expect(map.get("/digital-pr/pitch-withdraw")!.handler({ ...other, body: { id: "pitch-1" } })).rejects.toThrow(/Pitch introuvable/); // no cross-tenant pitch leak
    expect(countProspects("blogilvista")).toBe(0);
    expect(countPitches("blogilvista")).toBe(0);
  });
});
