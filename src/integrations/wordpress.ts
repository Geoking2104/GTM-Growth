/**
 * C02.04 — WordPress plugin & integration distribution backend:
 * - Console routes (/api/console/decision/wordpress/*) for token issue/revoke,
 *   connected sites monitoring, audit log, and reproducible plugin ZIP download.
 * - Plugin API (/api/integrations/wordpress/*) authenticated by scoped, revocable
 *   workspace tokens (SHA-256 hashed at rest, shown once) with rate limiting.
 */
import express, { type Express, type Request, type Response, type Router } from "express";
import { z } from "zod";
import type { ConsoleRoute, HandlerContext } from "../console/util.js";
import { TenantStore } from "../tenants/store.js";
import {
  WORDPRESS_SCOPES,
  WordPressStore,
  wordpressDataPath,
  wordpressIntegrationEnabled,
  type WordPressConsentMode,
  type WordPressScope,
} from "./wordpress-store.js";
import { WORDPRESS_PLUGIN_FILENAME, WORDPRESS_PLUGIN_VERSION, buildWordPressPluginZip } from "./wordpress-zip.js";

export const MIN_WP_VERSION = "6.0";
export const TESTED_WP_VERSION = "6.7";
export const MIN_PHP_VERSION = "8.0";

export class WordPressError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^127\./,
  /^10\./,
  /^0\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^\[?::1\]?$/i,
  /^\[?fe80:/i,
  /^\[?fc[0-9a-f]{2}:/i,
  /^\[?fd[0-9a-f]{2}:/i,
];

/**
 * Validate and canonicalize a WordPress site URL.
 * Requires HTTPS, rejects embedded credentials, query/hash, and private/loopback/metadata hosts.
 */
export function normalizeWordPressSiteUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 300) throw new WordPressError(400, "WORDPRESS_INVALID_SITE_URL", "URL du site WordPress invalide.");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new WordPressError(400, "WORDPRESS_INVALID_SITE_URL", "URL du site WordPress invalide.");
  }
  if (parsed.protocol !== "https:") {
    throw new WordPressError(400, "WORDPRESS_HTTPS_REQUIRED", "L’URL du site WordPress doit utiliser HTTPS.");
  }
  if (parsed.username || parsed.password) {
    throw new WordPressError(400, "WORDPRESS_INVALID_SITE_URL", "Aucun identifiant n’est autorisé dans l’URL du site.");
  }
  const host = parsed.hostname.toLowerCase();
  if (!host.includes(".") || PRIVATE_HOST_PATTERNS.some((p) => p.test(host))) {
    throw new WordPressError(400, "WORDPRESS_PRIVATE_HOST_BLOCKED", "Les hôtes locaux ou privés ne sont pas autorisés.");
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  return `${parsed.origin}${cleanPath}`;
}

function parseSemverTuple(raw: string): [number, number] | null {
  const m = raw.trim().match(/^(\d+)\.(\d+)/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

function gteVersion(actual: [number, number] | null, min: [number, number]): boolean {
  if (!actual) return false;
  return actual[0] > min[0] || (actual[0] === min[0] && actual[1] >= min[1]);
}

export function evaluateCompatibility(wpVersion: string, phpVersion: string) {
  const notes: string[] = [];
  const wpOk = gteVersion(parseSemverTuple(wpVersion), [6, 0]);
  const phpOk = gteVersion(parseSemverTuple(phpVersion), [8, 0]);
  if (!wpOk) notes.push(`WordPress ${wpVersion} < ${MIN_WP_VERSION}`);
  if (!phpOk) notes.push(`PHP ${phpVersion} < ${MIN_PHP_VERSION}`);
  return {
    status: wpOk && phpOk ? "compatible" : "unsupported",
    minWpVersion: MIN_WP_VERSION,
    testedWpVersion: TESTED_WP_VERSION,
    minPhpVersion: MIN_PHP_VERSION,
    pluginVersion: WORDPRESS_PLUGIN_VERSION,
    notes,
  };
}

const createTokenSchema = z.object({
  label: z.string().trim().min(2).max(100),
  siteUrl: z.string().trim().max(300).optional().nullable(),
  scopes: z.array(z.enum(WORDPRESS_SCOPES)).min(1).max(WORDPRESS_SCOPES.length).default(["telemetry:heartbeat", "tracking:config"]),
  expiresInDays: z.number().int().min(7).max(365).default(180),
}).strict();

const revokeTokenSchema = z.object({
  tokenId: z.string().regex(/^wpt_[a-f0-9]{16}$/),
  reason: z.string().trim().min(2).max(120).optional(),
  confirmed: z.literal(true),
}).strict();

const disconnectSiteSchema = z.object({
  siteId: z.string().regex(/^wps_[a-f0-9]{16}$/),
  confirmed: z.literal(true),
}).strict();

const pluginPayloadSchema = z.object({
  siteUrl: z.string().trim().min(8).max(300),
  siteName: z.string().trim().max(120).default("WordPress"),
  wpVersion: z.string().trim().regex(/^[0-9][0-9a-zA-Z._-]{0,24}$/).default("6.7"),
  phpVersion: z.string().trim().regex(/^[0-9][0-9a-zA-Z._-]{0,24}$/).default("8.2"),
  pluginVersion: z.string().trim().regex(/^[0-9][0-9a-zA-Z._-]{0,24}$/).default(WORDPRESS_PLUGIN_VERSION),
  consentMode: z.enum(["wait_for_consent", "wp_consent_api", "consent_mode_v2"]).default("wait_for_consent"),
  gtmConfigured: z.boolean().default(false),
  ga4Configured: z.boolean().default(false),
  whiteLabel: z.boolean().default(false),
}).strict();

const pluginDisconnectSchema = z.object({
  siteUrl: z.string().trim().max(300).optional(),
  pluginVersion: z.string().trim().max(25).optional(),
}).strict();

export interface WordPressDeps {
  store?: WordPressStore;
  tenantStore?: TenantStore;
  env?: NodeJS.ProcessEnv;
  now?: () => Date;
  pluginSourceDir?: string;
}

let sharedStore: WordPressStore | null = null;
let sharedStorePath: string | null = null;
function getDefaultStore(env: NodeJS.ProcessEnv): WordPressStore {
  const filePath = wordpressDataPath(env);
  if (!sharedStore || sharedStorePath !== filePath) {
    sharedStore = new WordPressStore(filePath);
    sharedStorePath = filePath;
  }
  return sharedStore;
}

function actorFrom(ctx: HandlerContext): string {
  return ctx.user?.preferred_username || ctx.user?.email || ctx.user?.sub || "admin";
}

function requireTenant(ctx: HandlerContext) {
  const tenant = ctx.tenancy?.tenant;
  if (!tenant) throw new WordPressError(400, "WORDPRESS_NO_TENANT", "Sélectionnez un espace client.");
  return tenant;
}

function isAdmin(ctx: HandlerContext): boolean {
  return Boolean(ctx.tenancy && (ctx.tenancy.platformAdmin || ctx.tenancy.role === "tenant-admin"));
}

function capabilitiesPayload(env: NodeJS.ProcessEnv) {
  return {
    integrationEnabled: wordpressIntegrationEnabled(env),
    publicOrigin: env.REPORT_PUBLIC_ORIGIN || env.MCP_PUBLIC_ORIGIN || "https://gtm.kayroslab.com",
    pluginVersion: WORDPRESS_PLUGIN_VERSION,
    pluginFilename: WORDPRESS_PLUGIN_FILENAME,
    minWpVersion: MIN_WP_VERSION,
    testedWpVersion: TESTED_WP_VERSION,
    minPhpVersion: MIN_PHP_VERSION,
    availableScopes: [...WORDPRESS_SCOPES],
  };
}

export function wordpressRoutes(deps: WordPressDeps = {}): ConsoleRoute[] {
  const env = () => deps.env ?? process.env;
  const store = () => deps.store ?? getDefaultStore(env());
  const now = () => deps.now?.() ?? new Date();

  return [
    {
      path: "/decision/wordpress/status",
      needsUrl: false,
      handler: async (ctx) => {
        const tenant = requireTenant(ctx);
        const currentEnv = env();
        const s = store();
        const nowMs = now().getTime();
        return {
          enabled: wordpressIntegrationEnabled(currentEnv),
          editable: isAdmin(ctx),
          capabilities: capabilitiesPayload(currentEnv),
          tokens: s.listTokens(tenant.id),
          sites: s.listSites(tenant.id, nowMs),
          events: s.listEvents(tenant.id, 25),
        };
      },
    },
    {
      path: "/decision/wordpress/tokens/create",
      needsUrl: false,
      adminOnly: true,
      handler: async (ctx) => {
        const tenant = requireTenant(ctx);
        const currentEnv = env();
        if (!wordpressIntegrationEnabled(currentEnv)) {
          throw new WordPressError(503, "WORDPRESS_INTEGRATION_DISABLED", "L’intégration WordPress est désactivée sur cette instance (WORDPRESS_INTEGRATION_ENABLED=true requis).");
        }
        const parsed = createTokenSchema.parse(ctx.body ?? {});
        const s = store();
        if (s.countActiveTokens(tenant.id) >= 25) {
          throw new WordPressError(409, "WORDPRESS_TOKEN_CAPACITY", "Limite de 25 jetons WordPress actifs atteinte pour cet espace.");
        }
        const pinnedSite = parsed.siteUrl ? normalizeWordPressSiteUrl(parsed.siteUrl) : null;
        const uniqueScopes = [...new Set(parsed.scopes)] as WordPressScope[];
        const { token, plaintextToken } = s.createToken({
          tenantId: tenant.id,
          label: parsed.label,
          siteUrl: pinnedSite,
          scopes: uniqueScopes,
          createdBy: actorFrom(ctx),
          expiresInDays: parsed.expiresInDays,
          now: now(),
        });
        return { token, plaintextToken };
      },
    },
    {
      path: "/decision/wordpress/tokens/revoke",
      needsUrl: false,
      adminOnly: true,
      handler: async (ctx) => {
        const tenant = requireTenant(ctx);
        const parsed = revokeTokenSchema.parse(ctx.body ?? {});
        const revoked = store().revokeToken(tenant.id, parsed.tokenId, actorFrom(ctx), parsed.reason ?? "admin_revoked", now());
        if (!revoked) throw new WordPressError(404, "WORDPRESS_NOT_FOUND", "Jeton WordPress introuvable.");
        return { token: revoked };
      },
    },
    {
      path: "/decision/wordpress/sites/disconnect",
      needsUrl: false,
      adminOnly: true,
      handler: async (ctx) => {
        const tenant = requireTenant(ctx);
        const parsed = disconnectSiteSchema.parse(ctx.body ?? {});
        const site = store().disconnectSite(tenant.id, parsed.siteId, actorFrom(ctx), "admin_disconnect", now());
        if (!site) throw new WordPressError(404, "WORDPRESS_NOT_FOUND", "Site WordPress introuvable.");
        return { site };
      },
    },
    {
      path: "/decision/wordpress/plugin-zip",
      needsUrl: false,
      handler: async (ctx) => {
        requireTenant(ctx);
        const archive = buildWordPressPluginZip(deps.pluginSourceDir);
        return {
          filename: archive.filename,
          version: archive.version,
          sha256: archive.sha256,
          bytes: archive.bytes,
          files: archive.files,
          contentBase64: archive.buffer.toString("base64"),
        };
      },
    },
  ];
}

export const wordpressIntegrationRoutes: ConsoleRoute[] = wordpressRoutes();

/**
 * Public plugin-facing Express router mounted at /api/integrations/wordpress.
 * Protected by feature flag, per-IP + per-token rate limits, and scoped Bearer tokens.
 */
export function buildWordPressPluginRouter(deps: WordPressDeps = {}): Router {
  const router = express.Router();
  const env = () => deps.env ?? process.env;
  const store = () => deps.store ?? getDefaultStore(env());
  const now = () => deps.now?.() ?? new Date();
  const ipHits = new Map<string, number[]>();
  const tokenHits = new Map<string, number[]>();

  function checkRate(map: Map<string, number[]>, key: string, windowMs: number, max: number): boolean {
    const t = now().getTime();
    const list = (map.get(key) ?? []).filter((x) => t - x < windowMs);
    list.push(t);
    map.set(key, list);
    return list.length <= max;
  }

  function extractBearer(req: Request): string {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) return "";
    return header.slice(7).trim();
  }

  router.use((req: Request, res: Response, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (!wordpressIntegrationEnabled(env())) {
      return res.status(503).json({
        error: "L’intégration WordPress est désactivée sur cette instance.",
        code: "WORDPRESS_INTEGRATION_DISABLED",
      });
    }
    const ip = req.ip || "unknown";
    if (!checkRate(ipHits, ip, 60_000, 30)) {
      return res.status(429).json({
        error: "Trop de requêtes depuis cette adresse.",
        code: "WORDPRESS_RATE_LIMITED",
      });
    }
    return next();
  });

  function authenticate(req: Request, res: Response, requiredScope?: WordPressScope) {
    const raw = extractBearer(req);
    const token = store().authenticateToken(raw, now());
    if (!token) {
      res.status(401).json({ error: "Jeton WordPress invalide, expiré ou révoqué.", code: "WORDPRESS_UNAUTHORIZED" });
      return null;
    }
    if (!checkRate(tokenHits, token.id, 3_600_000, 60)) {
      res.status(429).json({ error: "Quota horaire du jeton WordPress dépassé.", code: "WORDPRESS_RATE_LIMITED" });
      return null;
    }
    if (requiredScope && !token.scopes.includes(requiredScope)) {
      res.status(403).json({ error: `Permission requise manquante : ${requiredScope}.`, code: "WORDPRESS_SCOPE_REQUIRED" });
      return null;
    }
    return token;
  }

  function handleConnectOrHeartbeat(req: Request, res: Response, mode: "connect" | "heartbeat") {
    const token = authenticate(req, res, mode === "heartbeat" ? "telemetry:heartbeat" : undefined);
    if (!token) return;
    try {
      const parsed = pluginPayloadSchema.parse(req.body ?? {});
      const normalizedUrl = normalizeWordPressSiteUrl(parsed.siteUrl);
      if (token.siteUrl && token.siteUrl !== normalizedUrl) {
        return res.status(403).json({
          error: "Ce jeton est restreint à une autre URL de site WordPress.",
          code: "WORDPRESS_SITE_MISMATCH",
        });
      }
      const site = store().upsertSite({
        tenantId: token.tenantId,
        tokenId: token.id,
        siteUrl: normalizedUrl,
        siteName: parsed.siteName,
        wpVersion: parsed.wpVersion,
        phpVersion: parsed.phpVersion,
        pluginVersion: parsed.pluginVersion,
        consentMode: parsed.consentMode as WordPressConsentMode,
        gtmConfigured: parsed.gtmConfigured,
        ga4Configured: parsed.ga4Configured,
        whiteLabel: parsed.whiteLabel,
        eventAction: mode === "connect" ? "site_connected" : "site_heartbeat",
        now: now(),
      });
      const tenant = (deps.tenantStore ?? new TenantStore()).get(token.tenantId);
      return res.json({
        ok: true,
        site,
        scopes: token.scopes,
        compatibility: evaluateCompatibility(parsed.wpVersion, parsed.phpVersion),
        workspace: {
          id: token.tenantId,
          name: tenant?.branding?.displayName || tenant?.name || token.tenantId,
          primaryColor: tenant?.branding?.primaryColor || "#2563eb",
        },
      });
    } catch (error) {
      if (error instanceof WordPressError) return res.status(error.status).json({ error: error.message, code: error.code });
      if (error instanceof z.ZodError) return res.status(400).json({ error: "Données WordPress invalides.", code: "WORDPRESS_INVALID_PAYLOAD" });
      return res.status(500).json({ error: "Erreur interne WordPress.", code: "WORDPRESS_INTERNAL_ERROR" });
    }
  }

  router.post("/connect", (req, res) => handleConnectOrHeartbeat(req, res, "connect"));
  router.post("/heartbeat", (req, res) => handleConnectOrHeartbeat(req, res, "heartbeat"));

  function handleDisconnect(req: Request, res: Response, isUninstall: boolean) {
    const token = authenticate(req, res);
    if (!token) return;
    try {
      pluginDisconnectSchema.parse(req.body ?? {});
      store().disconnectByToken(token, isUninstall, now());
      return res.json({ ok: true, revoked: true, uninstalled: isUninstall });
    } catch {
      return res.status(400).json({ error: "Données de déconnexion invalides.", code: "WORDPRESS_INVALID_PAYLOAD" });
    }
  }

  router.post("/disconnect", (req, res) => handleDisconnect(req, res, false));
  router.post("/uninstall", (req, res) => handleDisconnect(req, res, true));

  return router;
}

export function mountWordPressIntegrationApi(app: Express, deps: WordPressDeps = {}): void {
  app.use("/api/integrations/wordpress", buildWordPressPluginRouter(deps));
}
