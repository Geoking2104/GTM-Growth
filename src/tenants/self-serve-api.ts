/**
 * Routes for self-serve workspace creation. Mounted outside the tenancy
 * middleware on purpose: the callers are signed-in accounts with no tenant.
 *
 *   GET  /api/onboarding/workspace  → availability and the caller's own state
 *   POST /api/onboarding/workspace  → create (or resume) the caller's workspace
 */
import express, { type Express, type Request, type Response } from "express";
import { requireOidc, oidcConfigFromEnv, type JwksLoader, type OidcConfig, type TokenClaims } from "../console/auth.js";
import { KeycloakAdmin, keycloakAdminFromEnv } from "./keycloak-admin.js";
import { TenantStore } from "./store.js";
import { organizationsOf } from "./context.js";
import { SelfServeError, SelfServeStore, createSelfServeWorkspace, selfServeDataPath, selfServeEnabled, validateWorkspaceInput } from "./self-serve.js";

export interface SelfServeApiOptions {
  config?: OidcConfig | null;
  loader?: JwksLoader;
  store?: TenantStore;
  admin?: KeycloakAdmin | null;
  records?: SelfServeStore;
  env?: NodeJS.ProcessEnv;
}

const WINDOW_MS = 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function hasMembership(claims: TokenClaims, store: TenantStore, primaryIssuer: string): boolean {
  if ((claims.realm_access?.roles ?? []).includes("platform-admin")) return true;
  if (claims.iss && claims.iss !== primaryIssuer) {
    const tenant = store.byIssuer(claims.iss);
    const roles = claims.realm_access?.roles ?? [];
    return Boolean(tenant && tenant.status === "active" && (roles.includes("tenant-admin") || roles.includes("tenant-user")));
  }
  const orgs = new Set(organizationsOf(claims));
  return (claims.groups ?? []).some((g) => {
    const m = /^\/tenants\/([a-z0-9-]+)\/(tenant-admin|tenant-user)$/.exec(g);
    if (!m || !orgs.has(m[1])) return false;
    const t = store.get(m[1]);
    return Boolean(t && t.mode === "organization" && t.status === "active");
  });
}

export function mountSelfServeApi(app: Express, options: SelfServeApiOptions = {}): void {
  const env = options.env ?? process.env;
  const store = options.store ?? new TenantStore();
  const config = options.config === undefined ? oidcConfigFromEnv() : options.config;
  const router = express.Router();
  router.use(requireOidc(config, options.loader));
  let records: SelfServeStore | null = options.records ?? null;
  const attempts = new Map<string, number[]>();

  const availability = () => {
    if (!selfServeEnabled(env)) return { available: false, reason: "disabled" as const };
    const adminCfg = options.admin === undefined ? keycloakAdminFromEnv(env) : options.admin;
    if (!adminCfg) return { available: false, reason: "provisioner_unconfigured" as const };
    return { available: true, reason: null };
  };

  const state = (claims: TokenClaims) => {
    const avail = availability();
    const record = avail.available || records ? (() => { try { records ??= new SelfServeStore(selfServeDataPath(env)); return claims.sub ? records.get(claims.sub) : undefined; } catch { return undefined; } })() : undefined;
    const member = hasMembership(claims, store, config?.issuer ?? "");
    return {
      enabled: avail.available,
      reason: avail.reason,
      hasWorkspace: member,
      workspace: record ? { id: record.tenant_id, status: record.status } : null,
      reauthenticate: Boolean(record?.status === "ready" && !member),
    };
  };

  router.get("/workspace", (_req: Request, res: Response) => {
    const claims = (res.locals as { user: TokenClaims }).user;
    if (!claims.sub) return res.status(401).json({ error: "Jeton sans sujet." });
    res.setHeader("Cache-Control", "no-store");
    return res.json(state(claims));
  });

  router.post("/workspace", async (req: Request, res: Response) => {
    const claims = (res.locals as { user: TokenClaims }).user;
    res.setHeader("Cache-Control", "no-store");
    if (!claims.sub) return res.status(401).json({ error: "Jeton sans sujet." });
    const origin = req.headers.origin;
    if (origin) {
      let allowed = false;
      try {
        const host = new URL(origin).hostname;
        const domain = env.CONSOLE_DOMAIN ?? "gtm.kayroslab.com";
        allowed = new URL(origin).protocol === "https:" && (host === domain || host.endsWith(`.${domain}`));
      } catch { allowed = false; }
      if (env.SELF_SERVE_ALLOWED_ORIGIN && origin === env.SELF_SERVE_ALLOWED_ORIGIN) allowed = true;
      if (!allowed) return res.status(403).json({ error: "Origine non autorisée.", code: "origin" });
    }
    const avail = availability();
    if (!avail.available) {
      return res.status(503).json({ error: avail.reason === "disabled" ? "La création d'espace en libre-service n'est pas activée." : "La création d'espace est indisponible : le service d'identité n'est pas configuré.", code: avail.reason });
    }
    if ((claims as TokenClaims & { email_verified?: boolean }).email_verified !== true) {
      return res.status(403).json({ error: "Vérifiez votre adresse e-mail avant de créer un espace.", code: "email_unverified" });
    }
    if (hasMembership(claims, store, config?.issuer ?? "")) return res.status(409).json({ error: "Ce compte est déjà rattaché à un espace.", code: "already_member" });
    let input;
    try { input = validateWorkspaceInput(req.body); } catch (error) {
      const e = error as SelfServeError; return res.status(e.status ?? 400).json({ error: e.message, code: e.code });
    }
    const now = Date.now();
    const hits = (attempts.get(claims.sub) ?? []).filter((t) => now - t < WINDOW_MS);
    if (hits.length >= MAX_ATTEMPTS) return res.status(429).json({ error: "Trop de tentatives. Réessayez plus tard.", code: "rate_limited" });
    hits.push(now); attempts.set(claims.sub, hits);
    try {
      records ??= new SelfServeStore(selfServeDataPath(env));
      const adminCfg = keycloakAdminFromEnv(env);
      const admin = options.admin ?? (adminCfg ? new KeycloakAdmin(adminCfg) : null);
      if (!admin || !config) return res.status(503).json({ error: "La création d'espace est indisponible : le service d'identité n'est pas configuré.", code: "provisioner_unconfigured" });
      const result = await createSelfServeWorkspace(claims.sub, input, { admin, store, records, publicKeycloakUrl: new URL(config.issuer).origin, consoleDomain: env.CONSOLE_DOMAIN });
      return res.status(result.created ? 201 : 200).json(result);
    } catch (error) {
      if (error instanceof SelfServeError) return res.status(error.status).json({ error: error.message, code: error.code });
      return res.status(500).json({ error: "La création de l'espace a échoué.", code: "internal" });
    }
  });

  app.use("/api/onboarding", router);
}
