/**
 * SQLite store for C02.04 WordPress integration:
 * scoped & revocable tokens (SHA-256 hashed at rest, shown once),
 * connected WordPress sites with health heartbeats, and per-tenant audit events.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import Database from "better-sqlite3";

export const WORDPRESS_SCOPES = [
  "telemetry:heartbeat",
  "tracking:config",
  "reports:embed",
  "content:draft",
] as const;

export type WordPressScope = (typeof WORDPRESS_SCOPES)[number];
export type WordPressConsentMode = "wait_for_consent" | "wp_consent_api" | "consent_mode_v2";
export type WordPressSiteStatus = "connected" | "stale" | "disconnected" | "revoked";

export interface WordPressTokenRecord {
  id: string;
  tenantId: string;
  label: string;
  siteUrl: string | null;
  tokenPrefix: string;
  scopes: WordPressScope[];
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  revokeReason: string | null;
}

export interface WordPressSiteRecord {
  id: string;
  tenantId: string;
  tokenId: string;
  siteUrl: string;
  siteName: string;
  wpVersion: string;
  phpVersion: string;
  pluginVersion: string;
  consentMode: WordPressConsentMode;
  gtmConfigured: boolean;
  ga4Configured: boolean;
  whiteLabel: boolean;
  status: WordPressSiteStatus;
  connectedAt: string;
  lastHeartbeatAt: string;
  disconnectedAt: string | null;
  uninstallReportedAt: string | null;
}

export interface WordPressAuditEvent {
  id: number;
  tenantId: string;
  action: string;
  actor: string;
  targetId: string | null;
  detail: string | null;
  at: string;
}

export const wordpressIntegrationEnabled = (env: NodeJS.ProcessEnv = process.env): boolean =>
  env.WORDPRESS_INTEGRATION_ENABLED === "true";

export function wordpressDataPath(env: NodeJS.ProcessEnv = process.env): string {
  if (env.WORDPRESS_INTEGRATION_DB_PATH) return env.WORDPRESS_INTEGRATION_DB_PATH;
  const anchor = env.DECISION_STORE_PATH || env.TENANTS_PATH || path.join(process.cwd(), "data", "tenants.json");
  return path.join(path.dirname(anchor), "wordpress-integration.sqlite3");
}

function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

const STALE_AFTER_MS = 48 * 3600 * 1000;

export class WordPressStore {
  private db: Database.Database;

  constructor(filePath: string = wordpressDataPath()) {
    if (filePath !== ":memory:") fs.mkdirSync(path.dirname(filePath), { recursive: true });
    this.db = new Database(filePath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS wp_tokens (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        label TEXT NOT NULL,
        site_url TEXT,
        token_prefix TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        scopes_json TEXT NOT NULL,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        last_used_at TEXT,
        revoked_at TEXT,
        revoked_by TEXT,
        revoke_reason TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_wp_tokens_tenant ON wp_tokens(tenant_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS wp_sites (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        token_id TEXT NOT NULL,
        site_url TEXT NOT NULL,
        site_name TEXT NOT NULL,
        wp_version TEXT NOT NULL,
        php_version TEXT NOT NULL,
        plugin_version TEXT NOT NULL,
        consent_mode TEXT NOT NULL,
        gtm_configured INTEGER NOT NULL DEFAULT 0,
        ga4_configured INTEGER NOT NULL DEFAULT 0,
        white_label INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        connected_at TEXT NOT NULL,
        last_heartbeat_at TEXT NOT NULL,
        disconnected_at TEXT,
        uninstall_reported_at TEXT,
        UNIQUE(tenant_id, site_url)
      );
      CREATE INDEX IF NOT EXISTS idx_wp_sites_tenant ON wp_sites(tenant_id, last_heartbeat_at DESC);

      CREATE TABLE IF NOT EXISTS wp_audit_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tenant_id TEXT NOT NULL,
        action TEXT NOT NULL,
        actor TEXT NOT NULL,
        target_id TEXT,
        detail TEXT,
        at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_wp_audit_tenant ON wp_audit_events(tenant_id, id DESC);
    `);
  }

  close(): void {
    this.db.close();
  }

  private mapToken(row: Record<string, unknown>): WordPressTokenRecord {
    return {
      id: String(row.id),
      tenantId: String(row.tenant_id),
      label: String(row.label),
      siteUrl: row.site_url ? String(row.site_url) : null,
      tokenPrefix: String(row.token_prefix),
      scopes: JSON.parse(String(row.scopes_json)) as WordPressScope[],
      createdBy: String(row.created_by),
      createdAt: String(row.created_at),
      expiresAt: String(row.expires_at),
      lastUsedAt: row.last_used_at ? String(row.last_used_at) : null,
      revokedAt: row.revoked_at ? String(row.revoked_at) : null,
      revokedBy: row.revoked_by ? String(row.revoked_by) : null,
      revokeReason: row.revoke_reason ? String(row.revoke_reason) : null,
    };
  }

  private mapSite(row: Record<string, unknown>, nowMs = Date.now()): WordPressSiteRecord {
    let status = String(row.status) as WordPressSiteStatus;
    const lastHb = String(row.last_heartbeat_at);
    if (status === "connected") {
      const hbMs = Date.parse(lastHb);
      if (Number.isFinite(hbMs) && nowMs - hbMs > STALE_AFTER_MS) status = "stale";
    }
    return {
      id: String(row.id),
      tenantId: String(row.tenant_id),
      tokenId: String(row.token_id),
      siteUrl: String(row.site_url),
      siteName: String(row.site_name),
      wpVersion: String(row.wp_version),
      phpVersion: String(row.php_version),
      pluginVersion: String(row.plugin_version),
      consentMode: String(row.consent_mode) as WordPressConsentMode,
      gtmConfigured: Boolean(row.gtm_configured),
      ga4Configured: Boolean(row.ga4_configured),
      whiteLabel: Boolean(row.white_label),
      status,
      connectedAt: String(row.connected_at),
      lastHeartbeatAt: lastHb,
      disconnectedAt: row.disconnected_at ? String(row.disconnected_at) : null,
      uninstallReportedAt: row.uninstall_reported_at ? String(row.uninstall_reported_at) : null,
    };
  }

  recordEvent(tenantId: string, action: string, actor: string, targetId: string | null = null, detail: string | null = null, now = new Date()): void {
    this.db.prepare(
      "INSERT INTO wp_audit_events (tenant_id, action, actor, target_id, detail, at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(tenantId, action, actor, targetId, detail, now.toISOString());
  }

  listEvents(tenantId: string, limit = 30): WordPressAuditEvent[] {
    const rows = this.db.prepare(
      "SELECT id, tenant_id, action, actor, target_id, detail, at FROM wp_audit_events WHERE tenant_id = ? ORDER BY id DESC LIMIT ?",
    ).all(tenantId, Math.max(1, Math.min(100, limit))) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: Number(r.id),
      tenantId: String(r.tenant_id),
      action: String(r.action),
      actor: String(r.actor),
      targetId: r.target_id ? String(r.target_id) : null,
      detail: r.detail ? String(r.detail) : null,
      at: String(r.at),
    }));
  }

  countActiveTokens(tenantId: string): number {
    const row = this.db.prepare(
      "SELECT COUNT(*) AS n FROM wp_tokens WHERE tenant_id = ? AND revoked_at IS NULL",
    ).get(tenantId) as { n: number };
    return row.n;
  }

  createToken(input: {
    tenantId: string;
    label: string;
    siteUrl: string | null;
    scopes: WordPressScope[];
    createdBy: string;
    expiresInDays: number;
    now?: Date;
  }): { token: WordPressTokenRecord; plaintextToken: string } {
    const now = input.now ?? new Date();
    const id = `wpt_${crypto.randomBytes(8).toString("hex")}`;
    const plaintextToken = `gtmw_${crypto.randomBytes(32).toString("base64url")}`;
    const tokenPrefix = plaintextToken.slice(0, 13);
    const tokenHash = sha256Hex(plaintextToken);
    const createdAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + input.expiresInDays * 86_400_000).toISOString();

    this.db.prepare(`
      INSERT INTO wp_tokens (id, tenant_id, label, site_url, token_prefix, token_hash, scopes_json, created_by, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, input.tenantId, input.label, input.siteUrl, tokenPrefix, tokenHash, JSON.stringify(input.scopes), input.createdBy, createdAt, expiresAt);

    this.recordEvent(input.tenantId, "token_created", input.createdBy, id, input.label, now);
    const saved = this.getToken(input.tenantId, id)!;
    return { token: saved, plaintextToken };
  }

  getToken(tenantId: string, tokenId: string): WordPressTokenRecord | null {
    const row = this.db.prepare("SELECT * FROM wp_tokens WHERE tenant_id = ? AND id = ?").get(tenantId, tokenId) as Record<string, unknown> | undefined;
    return row ? this.mapToken(row) : null;
  }

  listTokens(tenantId: string): WordPressTokenRecord[] {
    const rows = this.db.prepare(
      "SELECT * FROM wp_tokens WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100",
    ).all(tenantId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapToken(r));
  }

  authenticateToken(rawToken: string, now = new Date()): WordPressTokenRecord | null {
    if (!rawToken || !rawToken.startsWith("gtmw_") || rawToken.length < 24 || rawToken.length > 128) return null;
    const prefix = rawToken.slice(0, 13);
    const digest = sha256Hex(rawToken);
    const candidates = this.db.prepare("SELECT * FROM wp_tokens WHERE token_prefix = ?").all(prefix) as Array<Record<string, unknown>>;
    for (const row of candidates) {
      if (safeEqualHex(String(row.token_hash), digest)) {
        const record = this.mapToken(row);
        if (record.revokedAt) return null;
        if (Date.parse(record.expiresAt) <= now.getTime()) return null;
        this.db.prepare("UPDATE wp_tokens SET last_used_at = ? WHERE id = ?").run(now.toISOString(), record.id);
        return { ...record, lastUsedAt: now.toISOString() };
      }
    }
    return null;
  }

  revokeToken(tenantId: string, tokenId: string, actor: string, reason: string, now = new Date()): WordPressTokenRecord | null {
    const existing = this.getToken(tenantId, tokenId);
    if (!existing) return null;
    if (!existing.revokedAt) {
      const iso = now.toISOString();
      this.db.prepare("UPDATE wp_tokens SET revoked_at = ?, revoked_by = ?, revoke_reason = ? WHERE tenant_id = ? AND id = ?").run(iso, actor, reason, tenantId, tokenId);
      this.db.prepare("UPDATE wp_sites SET status = 'revoked', disconnected_at = COALESCE(disconnected_at, ?) WHERE tenant_id = ? AND token_id = ? AND status IN ('connected', 'stale')").run(iso, tenantId, tokenId);
      this.recordEvent(tenantId, "token_revoked", actor, tokenId, reason, now);
    }
    return this.getToken(tenantId, tokenId);
  }

  upsertSite(input: {
    tenantId: string;
    tokenId: string;
    siteUrl: string;
    siteName: string;
    wpVersion: string;
    phpVersion: string;
    pluginVersion: string;
    consentMode: WordPressConsentMode;
    gtmConfigured: boolean;
    ga4Configured: boolean;
    whiteLabel: boolean;
    eventAction: "site_connected" | "site_heartbeat";
    now?: Date;
  }): WordPressSiteRecord {
    const now = input.now ?? new Date();
    const iso = now.toISOString();
    const existing = this.db.prepare("SELECT id FROM wp_sites WHERE tenant_id = ? AND site_url = ?").get(input.tenantId, input.siteUrl) as { id: string } | undefined;
    const id = existing?.id ?? `wps_${crypto.randomBytes(8).toString("hex")}`;
    this.db.prepare(`
      INSERT INTO wp_sites (
        id, tenant_id, token_id, site_url, site_name, wp_version, php_version, plugin_version,
        consent_mode, gtm_configured, ga4_configured, white_label, status, connected_at, last_heartbeat_at, disconnected_at, uninstall_reported_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'connected', ?, ?, NULL, NULL)
      ON CONFLICT(tenant_id, site_url) DO UPDATE SET
        token_id = excluded.token_id,
        site_name = excluded.site_name,
        wp_version = excluded.wp_version,
        php_version = excluded.php_version,
        plugin_version = excluded.plugin_version,
        consent_mode = excluded.consent_mode,
        gtm_configured = excluded.gtm_configured,
        ga4_configured = excluded.ga4_configured,
        white_label = excluded.white_label,
        status = 'connected',
        last_heartbeat_at = excluded.last_heartbeat_at,
        disconnected_at = NULL
    `).run(
      id, input.tenantId, input.tokenId, input.siteUrl, input.siteName,
      input.wpVersion, input.phpVersion, input.pluginVersion,
      input.consentMode, input.gtmConfigured ? 1 : 0, input.ga4Configured ? 1 : 0, input.whiteLabel ? 1 : 0,
      iso, iso,
    );
    this.recordEvent(input.tenantId, input.eventAction, `wp:${input.siteUrl}`, id, `WP ${input.wpVersion} / PHP ${input.phpVersion} / v${input.pluginVersion}`, now);
    return this.getSite(input.tenantId, id, now.getTime())!;
  }

  getSite(tenantId: string, siteId: string, nowMs = Date.now()): WordPressSiteRecord | null {
    const row = this.db.prepare("SELECT * FROM wp_sites WHERE tenant_id = ? AND id = ?").get(tenantId, siteId) as Record<string, unknown> | undefined;
    return row ? this.mapSite(row, nowMs) : null;
  }

  listSites(tenantId: string, nowMs = Date.now()): WordPressSiteRecord[] {
    const rows = this.db.prepare(
      "SELECT * FROM wp_sites WHERE tenant_id = ? ORDER BY last_heartbeat_at DESC LIMIT 100",
    ).all(tenantId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapSite(r, nowMs));
  }

  disconnectSite(tenantId: string, siteId: string, actor: string, reason = "admin_disconnect", now = new Date()): WordPressSiteRecord | null {
    const site = this.getSite(tenantId, siteId, now.getTime());
    if (!site) return null;
    const iso = now.toISOString();
    this.db.prepare("UPDATE wp_sites SET status = 'disconnected', disconnected_at = ? WHERE tenant_id = ? AND id = ?").run(iso, tenantId, siteId);
    this.revokeToken(tenantId, site.tokenId, actor, reason, now);
    this.recordEvent(tenantId, "site_disconnected", actor, siteId, site.siteUrl, now);
    return this.getSite(tenantId, siteId, now.getTime());
  }

  disconnectByToken(token: WordPressTokenRecord, isUninstall: boolean, now = new Date()): void {
    const iso = now.toISOString();
    const reason = isUninstall ? "plugin_uninstalled" : "plugin_disconnected";
    if (isUninstall) {
      this.db.prepare("UPDATE wp_sites SET status = 'disconnected', disconnected_at = ?, uninstall_reported_at = ? WHERE tenant_id = ? AND token_id = ?").run(iso, iso, token.tenantId, token.id);
      this.recordEvent(token.tenantId, "site_uninstalled", `wp:${token.tokenPrefix}`, token.id, token.siteUrl, now);
    } else {
      this.db.prepare("UPDATE wp_sites SET status = 'disconnected', disconnected_at = ? WHERE tenant_id = ? AND token_id = ?").run(iso, token.tenantId, token.id);
      this.recordEvent(token.tenantId, "site_disconnected", `wp:${token.tokenPrefix}`, token.id, token.siteUrl, now);
    }
    this.revokeToken(token.tenantId, token.id, `wp:${token.tokenPrefix}`, reason, now);
  }
}
