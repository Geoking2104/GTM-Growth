import { describe, expect, it, afterAll, beforeAll } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import type { AddressInfo } from "node:net";
import type { OidcConfig } from "../src/console/auth.js";
import { buildConsoleRouter } from "../src/console/api.js";
import { TenantStore, type Tenant } from "../src/tenants/store.js";
import { resolveTenant, TenantAccessError } from "../src/tenants/context.js";

const file = (path: string): string => readFileSync(join(process.cwd(), path), "utf8");

describe("audit to account: self-registration is reachable end to end", () => {
  it("enables registration on the Keycloak realm import", () => {
    const realm = JSON.parse(file("deploy/kayroslab-vps/keycloak/realm-gtm-growth.json"));
    expect(realm.registrationAllowed).toBe(true);
  });

  it("keeps the OIDC contract identical between login and sign-up", () => {
    const auth = file("site/console/auth.js");
    expect(auth).toContain("export async function signup");
    expect(auth).toContain('authorize("registrations"');
    expect(auth).toContain('authorize("auth"');
    expect(auth).toMatch(/code_challenge_method.*S256/);
    expect(auth).toContain("login_hint");
  });

  it("exposes an account creation button and entry module on the console login card", () => {
    const html = file("site/console/index.html");
    expect(html).toContain('id="c-signup-btn"');
    expect(html).toContain('src="signup-entry.js"');
    const i18n = file("site/console/i18n.js");
    expect(i18n).toContain("signupCta");
    expect(i18n).toContain("signupSep");
  });

  it("hands the report CTA over to the shell and degrades to the login card", () => {
    const render = file("site/console/public-read.js");
    expect(render).toContain("gtm-request-signup");
    expect(render).toContain("cancelable: true");
    expect(render).toContain("scrollToLogin");
    expect(render).toContain("#c-login-form");
  });

  it("resumes the audited e-mail and deep links from the landing CTA", () => {
    const entry = file("site/console/signup-entry.js");
    expect(entry).toContain("gtm-report-email");
    expect(entry).toContain("addEventListener(\"gtm-request-signup\"");
    expect(entry).toContain("signup=1");
    expect(file("site/landing.js")).toContain("signup=1");
  });
});

const dir = mkdtempSync(join(tmpdir(), "signup-"));
process.env.REPORTS_PATH = join(dir, "reports");
process.env.LEADS_PATH = join(dir, "leads.jsonl");
writeFileSync(process.env.LEADS_PATH, "");

const ISS = "https://auth.example.com/realms/gtm-growth";
const store = new TenantStore(join(dir, "tenants.json"));
store.upsert({
  id: "acme", name: "acme", mode: "organization", issuer: ISS, domains: ["acme.fr"], emailDomains: ["acme.fr"],
  gscProperties: ["sc-domain:acme.fr"], branding: { primaryColor: "#112233" }, identityProviders: [], status: "active",
  createdAt: "", organizationId: "org-acme",
} satisfies Tenant);

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
const loader = async () => ({ keys: [jwk] });
const config: OidcConfig = { issuer: ISS, clientId: "gtm-console", jwksUrl: "https://auth.example.com/certs" };
const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
function token(claims: Record<string, unknown>) {
  const head = enc({ alg: "RS256", kid: "k1", typ: "JWT" });
  const body = enc({ iss: ISS, aud: "gtm-console", exp: Math.floor(Date.now() / 1000) + 300, sub: "u-new", ...claims });
  return `${head}.${body}.${sign("sha256", Buffer.from(`${head}.${body}`), privateKey).toString("base64url")}`;
}
/** A freshly self-registered account: valid identity, no organization, no group. */
const freshUser = { email: "nouveau@exemple.fr", preferred_username: "nouveau" };

const app = express();
app.use(express.json());
app.use("/c", buildConsoleRouter([], { config, jwksLoader: loader, store }));
let server: ReturnType<typeof app.listen>;
let root = "";
beforeAll(() => { server = app.listen(0); root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(() => server.close());

describe("freshly self-registered accounts stay deny-by-default and are guided by the console", () => {
  it("resolveTenant refuses an authenticated account without an active workspace", () => {
    expect(() => resolveTenant({ iss: ISS, ...freshUser } as never, store, ISS)).toThrow(TenantAccessError);
    expect(() => resolveTenant({ iss: ISS, ...freshUser } as never, store, ISS)).toThrow("Ce compte n'est rattaché à aucun tenant actif.");
  });

  it("GET /me and every tenant data route answer 403 for an account without a workspace", async () => {
    const auth = { Authorization: `Bearer ${token(freshUser)}` };
    const me = await fetch(`${root}/c/me`, { headers: auth });
    expect(me.status).toBe(403);
    expect(await me.json()).toEqual({ error: "Ce compte n'est rattaché à aucun tenant actif." });

    for (const route of ["/c/leads", "/c/reports"]) {
      const res = await fetch(`${root}${route}`, { headers: auth });
      expect(res.status).toBe(403);
    }
  });

  it("the console turns that specific 403 into the FR/EN 'account created, workspace pending' state", () => {
    const app = file("site/console/app.js");
    // The status of /me is kept so the no-workspace 403 can be told apart from others.
    expect(app).toContain("{ status: res.status });");
    expect(app).toMatch(/error\?\.status === 403 && \/rattaché à aucun tenant actif\//);
    // The welcome copy now lives in the self-serve onboarding panel rendered for that state.
    expect(app).toContain("if (state.noWorkspace) {");
    expect(app).toContain("renderSelfServeOnboarding(");
    const panel = file("site/console/self-serve-onboarding.js");
    expect(panel).toContain("Votre compte est créé. Bienvenue !");
    expect(panel).toContain("Your account is created. Welcome!");
    expect(panel).toContain("Demander l’activation de mon espace");
    expect(panel).toContain("Request my workspace activation");
    // The old empty-context path is gone.
    expect(app).not.toContain("!(me.memberships?.length)) state.noWorkspace = true");
  });
});
