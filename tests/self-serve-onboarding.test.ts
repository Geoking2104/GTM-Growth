import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import type { AddressInfo } from "node:net";
import type { OidcConfig } from "../src/console/auth.js";
import { TenantStore } from "../src/tenants/store.js";
import { KeycloakAdmin } from "../src/tenants/keycloak-admin.js";
import { mountSelfServeApi } from "../src/tenants/self-serve-api.js";
import { SelfServeStore, validateWorkspaceInput, workspaceSlug } from "../src/tenants/self-serve.js";
import { resolveTenant } from "../src/tenants/context.js";

const dir = mkdtempSync(join(tmpdir(), "selfserve-"));
const ISS = "https://auth.example.com/realms/gtm-growth";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
const loader = async () => ({ keys: [jwk] });
const config: OidcConfig = { issuer: ISS, clientId: "gtm-console", jwksUrl: "https://auth.example.com/certs" };
const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
function token(claims: Record<string, unknown>) {
  const head = enc({ alg: "RS256", kid: "k1", typ: "JWT" });
  const body = enc({ iss: ISS, aud: "gtm-console", exp: Math.floor(Date.now() / 1000) + 300, ...claims });
  return `${head}.${body}.${sign("sha256", Buffer.from(`${head}.${body}`), privateKey).toString("base64url")}`;
}

const store = new TenantStore(join(dir, "tenants.json"));
store.upsert({ id: "acme", name: "Acme", mode: "organization", issuer: ISS, domains: [], emailDomains: [], gscProperties: [], branding: {}, identityProviders: [], status: "active", createdAt: "", organizationId: "org-acme" });

interface Call { method: string; path: string; body: unknown }
const calls: Call[] = [];
let failMembers = false;
const orgs = new Map<string, string>();
const members = new Map<string, Set<string>>();
const fakeFetch = (async (u: string | URL, init?: RequestInit) => {
  const url = String(u); const method = init?.method ?? "GET";
  const path = url.replace("http://kc/admin", "");
  const body = init?.body && typeof init.body === "string" && init.body.startsWith("{") ? JSON.parse(init.body) : init?.body;
  if (!url.endsWith("/token")) calls.push({ method, path, body });
  if (url.endsWith("/token")) return new Response(JSON.stringify({ access_token: "t", expires_in: 60 }), { status: 200 });
  if (path.includes("/organizations?search=")) { const alias = decodeURIComponent(path.split("search=")[1].split("&")[0]); const id = orgs.get(alias); return Response.json(id ? [{ id, alias }] : []); }
  if (method === "POST" && path.endsWith("/organizations")) { const id = `org-${orgs.size + 1}`; orgs.set((body as { alias: string }).alias, id); return new Response(null, { status: 201, headers: { location: `${url}/${id}` } }); }
  if (path.includes("/groups") && method === "GET") return Response.json([]);
  if (method === "POST" && path.includes("/groups")) return new Response(null, { status: 201, headers: { location: `${url}/g-${calls.length}` } });
  if (path.includes("/clients?clientId=")) return Response.json([{ id: "c1", redirectUris: [] }]);
  if (/\/members\?/.test(path)) { const org = path.split("/organizations/")[1].split("/")[0]; return Response.json([...(members.get(org) ?? [])].map((id) => ({ id }))); }
  if (method === "POST" && path.endsWith("/members")) {
    if (failMembers) return new Response(null, { status: 500 });
    const org = path.split("/organizations/")[1].split("/")[0];
    const set = members.get(org) ?? new Set<string>(); set.add(String(init?.body).replace(/^"|"$/g, "")); members.set(org, set);
    return new Response(null, { status: 201 });
  }
  return new Response(null, { status: 204 });
}) as typeof fetch;
const admin = new KeycloakAdmin({ baseUrl: "http://kc", authRealm: "master", clientId: "p", clientSecret: "s", fetch: fakeFetch });

function serve(env: NodeJS.ProcessEnv, records: SelfServeStore, withAdmin: KeycloakAdmin | null = admin) {
  const app = express();
  app.use(express.json());
  mountSelfServeApi(app, { config, loader, store, admin: withAdmin, records, env });
  const server = app.listen(0);
  return { server, root: () => `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

const records = new SelfServeStore(join(dir, "self.sqlite3"));
const enabled = serve({ SELF_SERVE_WORKSPACE_ENABLED: "true" }, records);
const disabled = serve({}, new SelfServeStore(join(dir, "disabled.sqlite3")));
const noAdmin = serve({ SELF_SERVE_WORKSPACE_ENABLED: "true" }, new SelfServeStore(join(dir, "noadmin.sqlite3")), null);
beforeAll(() => {});
afterAll(() => { enabled.server.close(); disabled.server.close(); noAdmin.server.close(); });

const req = (s: typeof enabled, method: string, claims: Record<string, unknown> | null, body?: unknown, headers: Record<string, string> = {}) =>
  fetch(`${s.root()}/api/onboarding/workspace`, { method, headers: { ...(claims ? { Authorization: `Bearer ${token(claims)}` } : {}), "Content-Type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });

const fresh = { sub: "user-new", email: "person@gmail.com", email_verified: true };

describe("self-serve workspace (C01 onboarding)", () => {
  it("requires authentication", async () => {
    expect((await req(enabled, "GET", null)).status).toBe(401);
    expect((await req(enabled, "POST", null, { name: "X Y" })).status).toBe(401);
  });

  it("reports disabled without creating anything, and keeps the unconfigured provisioner explicit", async () => {
    const off = await (await req(disabled, "GET", fresh)).json();
    expect(off).toMatchObject({ enabled: false, reason: "disabled", hasWorkspace: false });
    const post = await req(disabled, "POST", fresh, { name: "Studio" });
    expect(post.status).toBe(503);
    expect((await post.json()).code).toBe("disabled");
    const missing = await req(noAdmin, "POST", fresh, { name: "Studio" });
    expect(missing.status).toBe(503);
    expect((await missing.json()).code).toBe("provisioner_unconfigured");
    expect(store.list().map((t) => t.id)).toEqual(["acme"]);
  });

  it("validates input strictly", () => {
    expect(() => validateWorkspaceInput({ name: "A" })).toThrow();
    expect(() => validateWorkspaceInput({ name: "<b>Bad</b>" })).toThrow();
    expect(() => validateWorkspaceInput({ name: "Good", domains: ["evil.com"] })).toThrow();
    expect(() => validateWorkspaceInput({ name: "Good", usageType: "platform" })).toThrow();
    expect(validateWorkspaceInput({ name: "  Agence   Nord " })).toEqual({ name: "Agence Nord", usageType: "company" });
    expect(workspaceSlug("Agence Nord", "s")).toMatch(/^agence-nord-[0-9a-f]{6}$/);
  });

  it("rejects unverified email, foreign origins and existing members", async () => {
    expect((await req(enabled, "POST", { ...fresh, email_verified: false }, { name: "Studio" })).status).toBe(403);
    expect((await req(enabled, "POST", fresh, { name: "Studio" }, { Origin: "https://evil.example" })).status).toBe(403);
    const member = await req(enabled, "POST", { sub: "u-acme", email_verified: true, organization: ["acme"], groups: ["/tenants/acme/tenant-user"] }, { name: "Studio" });
    expect(member.status).toBe(409);
    expect((await req(enabled, "POST", fresh, { name: "x", role: "platform-admin" })).status).toBe(400);
  });

  it("creates one workspace for the existing user, idempotently, without domains or email domains", async () => {
    const created = await req(enabled, "POST", fresh, { name: "Studio Lumière", usageType: "agency" }, { Origin: "https://gtm.kayroslab.com" });
    expect(created.status).toBe(201);
    const data = await created.json();
    expect(data).toMatchObject({ created: true, reauthenticate: true, tenant: { name: "Studio Lumière", usageType: "agency" } });
    const tenant = store.get(data.tenant.id)!;
    expect(tenant.domains).toEqual([]);
    expect(tenant.emailDomains).toEqual([]);
    expect(tenant.mode).toBe("organization");
    const memberPosts = calls.filter((c) => c.method === "POST" && c.path.endsWith("/members"));
    expect(memberPosts).toHaveLength(1);
    expect(String(memberPosts[0].body)).toContain("user-new");
    expect(calls.some((c) => c.method === "POST" && /\/users$/.test(c.path))).toBe(false);

    const again = await req(enabled, "POST", fresh, { name: "Autre nom" });
    expect(again.status).toBe(200);
    expect((await again.json()).tenant.id).toBe(data.tenant.id);
    expect(store.list().filter((t) => t.id === data.tenant.id)).toHaveLength(1);
    expect(calls.filter((c) => c.method === "POST" && c.path.endsWith("/organizations"))).toHaveLength(1);

    const state = await (await req(enabled, "GET", fresh)).json();
    expect(state).toMatchObject({ enabled: true, reauthenticate: true, workspace: { id: data.tenant.id, status: "ready" } });

    // After signing in again the new claims resolve to the created tenant.
    const ctx = resolveTenant({ iss: ISS, sub: "user-new", organization: [data.tenant.id], groups: [`/tenants/${data.tenant.id}/tenant-admin`] }, store, ISS);
    expect(ctx.tenant?.id).toBe(data.tenant.id);
    expect(ctx.role).toBe("tenant-admin");
  });

  it("resumes the same tenant after a provisioning failure", async () => {
    const who = { sub: "user-retry", email_verified: true };
    failMembers = true;
    const failed = await req(enabled, "POST", who, { name: "Retry Co" });
    failMembers = false;
    expect(failed.status).toBe(502);
    const reserved = records.get("user-retry")!;
    expect(reserved.status).toBe("failed");
    const retried = await req(enabled, "POST", who, { name: "Retry Co" });
    expect(retried.status).toBe(201);
    expect((await retried.json()).tenant.id).toBe(reserved.tenant_id);
    expect(store.list().filter((t) => t.name === "Retry Co")).toHaveLength(1);
  });

  it("rate limits repeated attempts per subject", async () => {
    const who = { sub: "user-spam", email_verified: true };
    let last = 0;
    for (let i = 0; i < 6; i++) last = (await req(enabled, "POST", who, { name: "Spam Co" })).status;
    expect(last).toBe(429);
  });
});
