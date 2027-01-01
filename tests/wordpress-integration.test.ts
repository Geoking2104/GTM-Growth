import { afterEach, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { WordPressStore, wordpressIntegrationEnabled } from "../src/integrations/wordpress-store.js";
import {
  WordPressError,
  buildWordPressPluginRouter,
  evaluateCompatibility,
  normalizeWordPressSiteUrl,
  wordpressRoutes,
} from "../src/integrations/wordpress.js";
import { buildWordPressPluginZip } from "../src/integrations/wordpress-zip.js";
import type { Tenant } from "../src/tenants/store.js";
import type { HandlerContext } from "../src/console/util.js";

function fakeTenant(id: string, name: string): Tenant {
  return {
    id,
    name,
    mode: "organization",
    issuer: "https://auth.kayroslab.com/realms/gtm-growth",
    domains: [`${id}.example.com`],
    gscProperties: [],
    emailDomains: [`${id}.example.com`],
    branding: { displayName: name, primaryColor: "#2563eb" },
    identityProviders: [],
    status: "active",
  };
}

function ctxFor(tenant: Tenant, body: Record<string, unknown> = {}, role: "tenant-admin" | "tenant-user" = "tenant-admin"): HandlerContext {
  return {
    url: "",
    body,
    user: { sub: `${tenant.id}-user`, preferred_username: `${tenant.id}-admin` },
    tenancy: {
      tenant,
      role,
      platformAdmin: false,
      memberships: [{ id: tenant.id, name: tenant.name, role }],
    },
  };
}

async function startPluginApp(router: express.Router): Promise<{ url: string; close: () => Promise<void> }> {
  const app = express();
  app.use(express.json());
  app.use("/api/integrations/wordpress", router);
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  return {
    url: `http://127.0.0.1:${port}/api/integrations/wordpress`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

describe("WordPress integration (C02.04)", () => {
  const stores: WordPressStore[] = [];
  const makeStore = () => {
    const s = new WordPressStore(":memory:");
    stores.push(s);
    return s;
  };

  afterEach(() => {
    while (stores.length) stores.pop()?.close();
  });

  it("is disabled by default and degrades gracefully on console & plugin API", async () => {
    expect(wordpressIntegrationEnabled({})).toBe(false);
    const store = makeStore();
    const env: NodeJS.ProcessEnv = {};
    const routes = wordpressRoutes({ store, env });
    const statusRoute = routes.find((r) => r.path === "/decision/wordpress/status")!;
    const createRoute = routes.find((r) => r.path === "/decision/wordpress/tokens/create")!;
    const zipRoute = routes.find((r) => r.path === "/decision/wordpress/plugin-zip")!;
    const tenant = fakeTenant("acme", "ACME Agency");

    const status = (await statusRoute.handler(ctxFor(tenant))) as { enabled: boolean; editable: boolean; tokens: unknown[] };
    expect(status.enabled).toBe(false);
    expect(status.editable).toBe(true);
    expect(status.tokens).toEqual([]);

    await expect(createRoute.handler(ctxFor(tenant, { label: "Site prod" }))).rejects.toMatchObject({
      status: 503,
      code: "WORDPRESS_INTEGRATION_DISABLED",
    });

    // ZIP download stays available even when integration flag is off.
    const zip = (await zipRoute.handler(ctxFor(tenant, {}, "tenant-user"))) as { filename: string; sha256: string; contentBase64: string };
    expect(zip.filename).toMatch(/^gtm-growth-wordpress-.*\.zip$/);
    expect(zip.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(Buffer.from(zip.contentBase64, "base64").subarray(0, 4).toString("binary")).toBe("PK\x03\x04");

    // Plugin API returns 503 when disabled.
    const srv = await startPluginApp(buildWordPressPluginRouter({ store, env }));
    try {
      const res = await fetch(`${srv.url}/connect`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      expect(res.status).toBe(503);
      const data = (await res.json()) as { code: string };
      expect(data.code).toBe("WORDPRESS_INTEGRATION_DISABLED");
    } finally {
      await srv.close();
    }
  });

  it("enforces HTTPS-only public site URLs and blocks SSRF / private hosts", () => {
    expect(normalizeWordPressSiteUrl("https://www.acme.fr/blog/")).toBe("https://www.acme.fr/blog");
    for (const bad of [
      "http://www.acme.fr",
      "https://localhost/wp",
      "https://127.0.0.1/wp",
      "https://169.254.169.254/latest",
      "https://10.0.0.1/wp",
      "https://192.168.1.5/wp",
      "https://user:pass@acme.fr",
      "javascript:alert(1)",
      "not-a-url",
    ]) {
      expect(() => normalizeWordPressSiteUrl(bad)).toThrow(WordPressError);
    }
  });

  it("marks write console routes as adminOnly and isolates tenants (anti-IDOR)", async () => {
    const store = makeStore();
    const env: NodeJS.ProcessEnv = { WORDPRESS_INTEGRATION_ENABLED: "true" };
    const routes = wordpressRoutes({ store, env });

    const createRoute = routes.find((r) => r.path === "/decision/wordpress/tokens/create")!;
    const revokeRoute = routes.find((r) => r.path === "/decision/wordpress/tokens/revoke")!;
    const disconnectRoute = routes.find((r) => r.path === "/decision/wordpress/sites/disconnect")!;
    const statusRoute = routes.find((r) => r.path === "/decision/wordpress/status")!;

    expect(createRoute.adminOnly).toBe(true);
    expect(revokeRoute.adminOnly).toBe(true);
    expect(disconnectRoute.adminOnly).toBe(true);
    expect(statusRoute.adminOnly).toBeUndefined();

    const tenantA = fakeTenant("tenant-a", "Tenant A");
    const tenantB = fakeTenant("tenant-b", "Tenant B");

    const created = (await createRoute.handler(ctxFor(tenantA, {
      label: "Site A",
      siteUrl: "https://site-a.example.com/",
      scopes: ["telemetry:heartbeat", "tracking:config"],
      expiresInDays: 90,
    }))) as { token: { id: string; tokenPrefix: string }; plaintextToken: string };

    expect(created.plaintextToken.startsWith("gtmw_")).toBe(true);
    expect(created.token.tokenPrefix).toBe(created.plaintextToken.slice(0, 13));

    // Tenant B cannot see or revoke Tenant A's token.
    const statusB = (await statusRoute.handler(ctxFor(tenantB))) as { tokens: unknown[]; sites: unknown[] };
    expect(statusB.tokens).toHaveLength(0);
    await expect(revokeRoute.handler(ctxFor(tenantB, { tokenId: created.token.id, confirmed: true }))).rejects.toMatchObject({
      status: 404,
      code: "WORDPRESS_NOT_FOUND",
    });

    // Non-admin member sees editable=false and never sees plaintext token.
    const memberStatus = (await statusRoute.handler(ctxFor(tenantA, {}, "tenant-user"))) as { editable: boolean; tokens: Array<Record<string, unknown>> };
    expect(memberStatus.editable).toBe(false);
    expect(memberStatus.tokens).toHaveLength(1);
    expect(JSON.stringify(memberStatus.tokens)).not.toContain(created.plaintextToken);
  });

  it("handles full connect, pinned origin check, heartbeat, scope enforcement, disconnect, and uninstall revocation", async () => {
    const store = makeStore();
    const env: NodeJS.ProcessEnv = { WORDPRESS_INTEGRATION_ENABLED: "true" };
    let currentTime = new Date("2027-01-01T12:00:00Z");
    const now = () => currentTime;
    const tenant = fakeTenant("agency-1", "Kayros Agency");
    const routes = wordpressRoutes({ store, env, now });
    const createRoute = routes.find((r) => r.path === "/decision/wordpress/tokens/create")!;
    const statusRoute = routes.find((r) => r.path === "/decision/wordpress/status")!;

    const { plaintextToken } = (await createRoute.handler(ctxFor(tenant, {
      label: "Client WP",
      siteUrl: "https://client.example.fr",
      scopes: ["telemetry:heartbeat", "tracking:config"],
      expiresInDays: 90,
    }))) as { plaintextToken: string };

    const { plaintextToken: trackingOnlyToken } = (await createRoute.handler(ctxFor(tenant, {
      label: "Tracking only",
      scopes: ["tracking:config"],
      expiresInDays: 30,
    }))) as { plaintextToken: string };

    const srv = await startPluginApp(buildWordPressPluginRouter({ store, env, now }));
    try {
      // 1. Pinned origin mismatch -> 403
      const mismatch = await fetch(`${srv.url}/connect`, {
        method: "POST",
        headers: { Authorization: `Bearer ${plaintextToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ siteUrl: "https://other.example.fr", siteName: "Other", wpVersion: "6.7", phpVersion: "8.3", pluginVersion: "1.0.0" }),
      });
      expect(mismatch.status).toBe(403);
      expect(((await mismatch.json()) as { code: string }).code).toBe("WORDPRESS_SITE_MISMATCH");

      // 2. Valid connect -> 200
      const connected = await fetch(`${srv.url}/connect`, {
        method: "POST",
        headers: { Authorization: `Bearer ${plaintextToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          siteUrl: "https://client.example.fr/",
          siteName: "Client Vitrine",
          wpVersion: "6.7",
          phpVersion: "8.3",
          pluginVersion: "1.0.0",
          consentMode: "wait_for_consent",
          gtmConfigured: true,
          ga4Configured: false,
          whiteLabel: true,
        }),
      });
      expect(connected.status).toBe(200);
      const connJson = (await connected.json()) as { ok: boolean; compatibility: { status: string }; site: { status: string; gtmConfigured: boolean; whiteLabel: boolean } };
      expect(connJson.ok).toBe(true);
      expect(connJson.compatibility.status).toBe("compatible");
      expect(connJson.site.status).toBe("connected");
      expect(connJson.site.gtmConfigured).toBe(true);
      expect(connJson.site.whiteLabel).toBe(true);

      // 3. Missing scope on heartbeat -> 403
      const noScope = await fetch(`${srv.url}/heartbeat`, {
        method: "POST",
        headers: { Authorization: `Bearer ${trackingOnlyToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ siteUrl: "https://client.example.fr", wpVersion: "6.7", phpVersion: "8.3", pluginVersion: "1.0.0" }),
      });
      expect(noScope.status).toBe(403);
      expect(((await noScope.json()) as { code: string }).code).toBe("WORDPRESS_SCOPE_REQUIRED");

      // 4. Advance clock 72h -> site becomes stale, then heartbeat refreshes it
      currentTime = new Date("2027-01-04T12:00:00Z");
      const staleStatus = (await statusRoute.handler(ctxFor(tenant))) as { sites: Array<{ status: string }> };
      expect(staleStatus.sites[0].status).toBe("stale");

      const hb = await fetch(`${srv.url}/heartbeat`, {
        method: "POST",
        headers: { Authorization: `Bearer ${plaintextToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          siteUrl: "https://client.example.fr",
          siteName: "Client Vitrine",
          wpVersion: "6.7.1",
          phpVersion: "8.3",
          pluginVersion: "1.0.0",
          consentMode: "wp_consent_api",
          gtmConfigured: true,
          ga4Configured: true,
          whiteLabel: true,
        }),
      });
      expect(hb.status).toBe(200);
      const freshStatus = (await statusRoute.handler(ctxFor(tenant))) as { sites: Array<{ status: string; consentMode: string; wpVersion: string }> };
      expect(freshStatus.sites[0].status).toBe("connected");
      expect(freshStatus.sites[0].consentMode).toBe("wp_consent_api");
      expect(freshStatus.sites[0].wpVersion).toBe("6.7.1");

      // 5. Uninstall revokes token and marks site disconnected with uninstallReportedAt
      const uninst = await fetch(`${srv.url}/uninstall`, {
        method: "POST",
        headers: { Authorization: `Bearer ${plaintextToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ siteUrl: "https://client.example.fr", pluginVersion: "1.0.0" }),
      });
      expect(uninst.status).toBe(200);
      expect(await uninst.json()).toEqual({ ok: true, revoked: true, uninstalled: true });

      // Subsequent request with revoked token fails with 401
      const afterRevoke = await fetch(`${srv.url}/heartbeat`, {
        method: "POST",
        headers: { Authorization: `Bearer ${plaintextToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ siteUrl: "https://client.example.fr" }),
      });
      expect(afterRevoke.status).toBe(401);

      const finalStatus = (await statusRoute.handler(ctxFor(tenant))) as {
        sites: Array<{ status: string; uninstallReportedAt: string | null }>;
        events: Array<{ action: string }>;
      };
      expect(finalStatus.sites[0].status).toBe("disconnected");
      expect(finalStatus.sites[0].uninstallReportedAt).not.toBeNull();
      expect(finalStatus.events.some((e) => e.action === "site_uninstalled")).toBe(true);
    } finally {
      await srv.close();
    }
  });

  it("evaluates WP/PHP compatibility and enforces per-IP rate limiting", async () => {
    expect(evaluateCompatibility("6.7", "8.2").status).toBe("compatible");
    expect(evaluateCompatibility("5.9", "7.4").status).toBe("unsupported");

    const store = makeStore();
    const env: NodeJS.ProcessEnv = { WORDPRESS_INTEGRATION_ENABLED: "true" };
    const srv = await startPluginApp(buildWordPressPluginRouter({ store, env }));
    try {
      let saw429 = false;
      for (let i = 0; i < 35; i++) {
        const res = await fetch(`${srv.url}/connect`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        if (res.status === 429) {
          saw429 = true;
          break;
        }
      }
      expect(saw429).toBe(true);
    } finally {
      await srv.close();
    }
  });

  it("builds a reproducible WordPress plugin ZIP containing all expected files", () => {
    const a = buildWordPressPluginZip();
    const b = buildWordPressPluginZip();
    expect(a.sha256).toBe(b.sha256);
    expect(a.bytes).toBe(b.bytes);
    expect(a.buffer.subarray(0, 4).toString("binary")).toBe("PK\x03\x04");
    expect(a.files).toContain("gtm-growth/gtm-growth.php");
    expect(a.files).toContain("gtm-growth/uninstall.php");
    expect(a.files).toContain("gtm-growth/readme.txt");
    expect(a.files).toContain("gtm-growth/assets/admin.css");
    expect(a.files).toContain("gtm-growth/languages/gtm-growth.pot");
    expect(a.files).toContain("gtm-growth/languages/gtm-growth-fr_FR.po");
    expect(a.files).toContain("gtm-growth/languages/gtm-growth-fr_FR.mo");
  });
});
