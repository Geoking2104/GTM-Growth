import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import type { AddressInfo } from "node:net";
import type { OidcConfig } from "../src/console/auth.js";
import { buildConsoleRouter } from "../src/console/api.js";
import { TenantStore, type Tenant } from "../src/tenants/store.js";
import { agencyDistributionRoutes } from "../src/console/agency-distribution.js";
import { changeDecision } from "../src/console/decision-store.js";

const dir = mkdtempSync(join(tmpdir(), "agency-"));
process.env.DECISION_PATH = join(dir, "decision.sqlite3");
const ISS = "https://auth.example.com/realms/gtm-growth";
const store = new TenantStore(join(dir, "tenants.json"));
const base = (id: string): Tenant => ({ id, name: id, mode: "organization", issuer: ISS, domains: [], emailDomains: [], gscProperties: [], branding: {}, identityProviders: [], status: "active", createdAt: "", organizationId: `org-${id}` });
store.upsert(base("acme")); store.upsert(base("globex"));
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
const loader = async () => ({ keys: [jwk] });
const config: OidcConfig = { issuer: ISS, clientId: "gtm-console", jwksUrl: "https://auth.example.com/certs" };
const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = (claims: Record<string, unknown>) => { const head = enc({ alg: "RS256", kid: "k1", typ: "JWT" }); const body = enc({ iss: ISS, aud: "gtm-console", exp: Math.floor(Date.now() / 1000) + 300, sub: "u1", ...claims }); return `${head}.${body}.${sign("sha256", Buffer.from(`${head}.${body}`), privateKey).toString("base64url")}`; };
const acmeAdmin = { organization: ["acme"], groups: ["/tenants/acme/tenant-admin"] };
const acmeUser = { sub: "u2", organization: ["acme"], groups: ["/tenants/acme/tenant-user"] };
const globexAdmin = { sub: "u3", organization: ["globex"], groups: ["/tenants/globex/tenant-admin"] };
const platform = { sub: "root", realm_access: { roles: ["platform-admin"] } };

const app = express();
app.use(express.json());
app.use("/c", buildConsoleRouter(agencyDistributionRoutes, { config, jwksLoader: loader, store }));
let server: ReturnType<typeof app.listen>; let root = "";
beforeAll(() => { server = app.listen(0); root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(() => server.close());
const call = (path: string, claims: Record<string, unknown>, body: unknown = {}, headers: Record<string, string> = {}) =>
  fetch(`${root}/c${path}`, { method: "POST", headers: { Authorization: `Bearer ${token(claims)}`, "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

const draft = { revision: 0, name: "Audit client local", kind: "audit", language: "fr", description: "Parcours type", steps: ["Audit", "Restitution"] };

describe("agency distribution (C02.01)", () => {
  it("stores versioned templates per tenant and isolates them", async () => {
    const saved = await call("/decision/agency/templates/save", acmeAdmin, draft);
    expect(saved.status).toBe(200);
    const { template } = await saved.json();
    expect(template).toMatchObject({ revision: 1, name: "Audit client local" });
    const other = await (await call("/decision/agency/templates/list", globexAdmin)).json();
    expect(other.templates).toEqual([]);
    const mine = await (await call("/decision/agency/templates/list", acmeUser)).json();
    expect(mine.templates).toHaveLength(1);
    expect(mine.editable).toBe(false);
    const stale = await call("/decision/agency/templates/save", acmeAdmin, { ...draft, id: template.id, revision: 0 });
    expect(stale.status).toBe(409);
    const updated = await call("/decision/agency/templates/save", acmeAdmin, { ...draft, id: template.id, revision: 1, name: "Audit v2" });
    expect((await updated.json()).template.revision).toBe(2);
    const foreign = await call("/decision/agency/templates/delete", globexAdmin, { id: template.id, revision: 2 });
    expect(foreign.status).toBe(404);
    expect((await call("/decision/agency/templates/save", acmeUser, draft)).status).toBe(403);
    expect((await call("/decision/agency/templates/save", acmeAdmin, { ...draft, steps: ["<script>"] })).status).toBe(400);
    expect((await call("/decision/agency/templates/save", acmeAdmin, { ...draft, tenantId: "globex" })).status).toBe(400);
  });

  it("denies platform admins without membership and tenant-less accounts", async () => {
    expect((await call("/decision/agency/templates/list", platform, {}, { "X-Tenant": "acme" })).status).toBe(403);
    const none = await call("/decision/agency/templates/list", { sub: "lonely" });
    expect(none.status).toBe(403);
    expect((await none.json()).error).toMatch(/rattaché à aucun tenant actif/);
  });

  it("projects the approval history of the selected tenant only", async () => {
    changeDecision("acme", (s) => {
      s.reviews.push({ id: "r1", kind: "content", title: "Page locale", target: "https://acme.fr", origin: "editorial", author: "author-1", createdAt: "2026-12-01T10:00:00Z", expiresAt: "2026-12-08T10:00:00Z", digest: "d", status: "approved", payload: { secret: "hidden" }, approval: { actor: "admin-1", at: "2026-12-02T10:00:00Z", comment: "OK client" } });
    });
    const history = await (await call("/decision/agency/approvals/history", acmeUser)).json();
    expect(history.total).toBe(1);
    expect(history.reviews[0]).toMatchObject({ title: "Page locale", status: "approved", decidedBy: "admin-1", comment: "OK client" });
    expect(JSON.stringify(history)).not.toContain("hidden");
    expect(history.collaboration.some((e: { action: string }) => e.action === "agency-template-saved")).toBe(true);
    const other = await (await call("/decision/agency/approvals/history", globexAdmin)).json();
    expect(other.total).toBe(0);
  });
});
