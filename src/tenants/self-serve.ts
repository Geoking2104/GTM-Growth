/**
 * C01/C02 — Self-serve workspace creation for a signed-in account that is not
 * attached to any tenant yet (GET /console/me answers 403 "rattaché à aucun
 * tenant actif").
 *
 * The flow is off unless SELF_SERVE_WORKSPACE_ENABLED=true and the Keycloak
 * provisioner is configured. It creates one shared-realm organization tenant
 * for the verified account, attaches that existing user as tenant-admin, and
 * records the mapping subject → tenant so a retry never creates a second
 * workspace. No website domain is authorized here: domains stay empty until
 * the owner adds and verifies them. The account's email domain is never
 * registered as a tenant email domain, so a public mailbox provider can never
 * route other people into this workspace.
 */
import { createHash, randomBytes } from "node:crypto";
import Database from "better-sqlite3";
import { dirname, join, resolve } from "node:path";
import fs from "node:fs";
import type { KeycloakAdmin } from "./keycloak-admin.js";
import { TenantStore, validTenantId, type Tenant } from "./store.js";

export class SelfServeError extends Error {
  constructor(readonly status: number, message: string, readonly code: string) { super(message); }
}

export interface SelfServeRecord {
  subject: string;
  tenant_id: string;
  status: "creating" | "ready" | "failed";
  organization_id: string | null;
  created_at: string;
  updated_at: string;
}

export function selfServeEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.SELF_SERVE_WORKSPACE_ENABLED === "true";
}

export function selfServeDataPath(env: NodeJS.ProcessEnv = process.env): string {
  return resolve(env.SELF_SERVE_DATA_PATH ?? join(dirname(env.TENANTS_PATH ?? "data/tenants.json"), "self-serve.sqlite3"));
}

export class SelfServeStore {
  readonly db: Database.Database;
  constructor(file: string) {
    fs.mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    this.db = new Database(file, { timeout: 10000 });
    this.db.pragma("busy_timeout = 10000");
    this.db.exec(`CREATE TABLE IF NOT EXISTS self_serve_workspaces (
      subject TEXT PRIMARY KEY, tenant_id TEXT NOT NULL UNIQUE, status TEXT NOT NULL,
      organization_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`);
  }
  get(subject: string): SelfServeRecord | undefined {
    return this.db.prepare("SELECT * FROM self_serve_workspaces WHERE subject = ?").get(subject) as SelfServeRecord | undefined;
  }
  /** Reserve the subject → tenant mapping. Returns the existing record when the subject already reserved one. */
  reserve(subject: string, tenantId: string): SelfServeRecord {
    const now = new Date().toISOString();
    this.db.transaction(() => {
      if (!this.get(subject)) {
        this.db.prepare("INSERT INTO self_serve_workspaces (subject, tenant_id, status, organization_id, created_at, updated_at) VALUES (?, ?, 'creating', NULL, ?, ?)").run(subject, tenantId, now, now);
      }
    }).immediate();
    return this.get(subject)!;
  }
  mark(subject: string, status: SelfServeRecord["status"], organizationId?: string | null) {
    this.db.prepare("UPDATE self_serve_workspaces SET status = ?, organization_id = COALESCE(?, organization_id), updated_at = ? WHERE subject = ?").run(status, organizationId ?? null, new Date().toISOString(), subject);
  }
  close() { this.db.close(); }
}

export function workspaceSlug(name: string, subject: string): string {
  const base = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24).replace(/-+$/g, "");
  const stem = base.length >= 3 ? base : "workspace";
  const suffix = createHash("sha256").update(subject).digest("hex").slice(0, 6);
  return `${stem}-${suffix}`;
}

export function validateWorkspaceInput(body: unknown): { name: string; usageType: "company" | "agency" } {
  const input = (body ?? {}) as Record<string, unknown>;
  if (typeof input !== "object" || Array.isArray(input)) throw new SelfServeError(400, "Requête invalide.", "invalid_request");
  const extra = Object.keys(input).filter((k) => !["name", "usageType"].includes(k));
  if (extra.length) throw new SelfServeError(400, "Champ non autorisé.", "invalid_request");
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 80 || /[\u0000-\u001f<>]/.test(name)) throw new SelfServeError(400, "Nom d'espace requis (2 à 80 caractères).", "invalid_name");
  const usageType = input.usageType ?? "company";
  if (usageType !== "company" && usageType !== "agency") throw new SelfServeError(400, "Type d'usage invalide (company ou agency).", "invalid_usage");
  return { name, usageType };
}

async function ensureGroup(admin: KeycloakAdmin, realm: string, path: string[]): Promise<string> {
  let parentId: string | null = null;
  for (const name of path) {
    const list: { id: string; name: string }[] = parentId
      ? (await admin.call<{ id: string; name: string }[]>("GET", `/${realm}/groups/${parentId}/children?search=${encodeURIComponent(name)}&exact=true`)).data ?? []
      : (await admin.call<{ id: string; name: string }[]>("GET", `/${realm}/groups?search=${encodeURIComponent(name)}&exact=true`)).data ?? [];
    const found = list.find((g) => g.name === name);
    parentId = found ? found.id : await admin.create(parentId ? `/${realm}/groups/${parentId}/children` : `/${realm}/groups`, { name });
  }
  return parentId as string;
}

export interface SelfServeOptions {
  admin: KeycloakAdmin;
  store: TenantStore;
  records: SelfServeStore;
  publicKeycloakUrl: string;
  realm?: string;
  clientId?: string;
  consoleDomain?: string;
}

export interface SelfServeResult {
  tenant: { id: string; name: string; usageType: "company" | "agency" | null };
  created: boolean;
  reauthenticate: true;
}

/** Create (or resume) the workspace of one verified, tenant-less subject. */
export async function createSelfServeWorkspace(subject: string, input: { name: string; usageType: "company" | "agency" }, options: SelfServeOptions): Promise<SelfServeResult> {
  const { admin, store, records } = options;
  const realm = options.realm ?? "gtm-growth";
  const clientId = options.clientId ?? "gtm-console";
  const existing = records.get(subject);
  if (existing?.status === "ready") {
    const tenant = store.get(existing.tenant_id);
    if (tenant) return { tenant: { id: tenant.id, name: tenant.name, usageType: tenant.usageType ?? null }, created: false, reauthenticate: true };
  }
  let tenantId = existing?.tenant_id;
  if (!tenantId) {
    tenantId = workspaceSlug(input.name, subject);
    if (!validTenantId(tenantId) || store.get(tenantId)) tenantId = `ws-${randomBytes(5).toString("hex")}`;
    tenantId = records.reserve(subject, tenantId).tenant_id;
  }
  try {
    let tenant: Tenant | undefined = store.get(tenantId);
    let organizationId = records.get(subject)?.organization_id ?? tenant?.organizationId ?? null;
    if (!organizationId) {
      const orgs = (await admin.call<{ id: string; alias: string }[]>("GET", `/${realm}/organizations?search=${encodeURIComponent(tenantId)}&exact=true`)).data ?? [];
      organizationId = orgs.find((o) => o.alias === tenantId)?.id ?? null;
    }
    if (!organizationId) {
      const consoleOrigin = `https://${tenantId}.${options.consoleDomain ?? "gtm.kayroslab.com"}`;
      organizationId = await admin.create(`/${realm}/organizations`, { name: input.name, alias: tenantId, enabled: true, redirectUrl: `${consoleOrigin}/console/`, domains: [], attributes: { tenantId: [tenantId], selfServe: ["true"] } });
    }
    records.mark(subject, "creating", organizationId);
    const adminGroup = await ensureGroup(admin, realm, ["tenants", tenantId, "tenant-admin"]);
    await ensureGroup(admin, realm, ["tenants", tenantId, "tenant-user"]);

    const consoleOrigin = `https://${tenantId}.${options.consoleDomain ?? "gtm.kayroslab.com"}`;
    const clients = (await admin.call<{ id: string; redirectUris?: string[]; webOrigins?: string[]; attributes?: Record<string, string> }[]>("GET", `/${realm}/clients?clientId=${clientId}`)).data ?? [];
    const client = clients[0];
    if (!client) throw new Error(`Client ${clientId} introuvable`);
    const redirect = `${consoleOrigin}/console/*`;
    if (!(client.redirectUris ?? []).includes(redirect)) {
      const logout = (client.attributes?.["post.logout.redirect.uris"] ?? "").split("##").filter(Boolean);
      await admin.call("PUT", `/${realm}/clients/${client.id}`, { ...client, redirectUris: [...new Set([...(client.redirectUris ?? []), redirect])], webOrigins: [...new Set([...(client.webOrigins ?? []), consoleOrigin])], attributes: { ...client.attributes, "post.logout.redirect.uris": [...new Set([...logout, redirect])].join("##") } });
    }

    // Attach the already signed-in user; never create a second Keycloak account.
    const members = (await admin.call<{ id: string }[]>("GET", `/${realm}/organizations/${organizationId}/members?max=1000`)).data ?? [];
    if (!members.some((m) => m.id === subject)) {
      try { await admin.call("POST", `/${realm}/organizations/${organizationId}/members`, subject); }
      catch (error) { if (!/→ 409/.test((error as Error).message)) throw error; }
    }
    await admin.call("PUT", `/${realm}/users/${subject}/groups/${adminGroup}`);

    if (!tenant) {
      tenant = store.upsert({
        id: tenantId, name: input.name, mode: "organization", issuer: `${options.publicKeycloakUrl.replace(/\/$/, "")}/realms/${realm}`,
        organizationId, domains: [], emailDomains: [], gscProperties: [], usageType: input.usageType,
        branding: { displayName: input.name }, identityProviders: [], status: "active", createdAt: new Date().toISOString(),
      });
    }
    records.mark(subject, "ready", organizationId);
    return { tenant: { id: tenant.id, name: tenant.name, usageType: tenant.usageType ?? null }, created: !existing || existing.status !== "ready", reauthenticate: true };
  } catch {
    records.mark(subject, "failed");
    throw new SelfServeError(502, "La création de l'espace n'a pas abouti. Réessayez : aucune seconde création ne sera faite.", "provisioning_failed");
  }
}
