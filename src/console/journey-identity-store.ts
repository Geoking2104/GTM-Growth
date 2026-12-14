/** Durable journey identity storage (G05.02), in the shared operations
 * sqlite store, mirroring the G05.01 journey events store.
 *
 * Two bounded tables per tenant: canonical contacts and explicit identity
 * links — each idempotent per id, so a record can be corrected in place,
 * and retention is bounded per tenant. Erasure is a real erasure: the
 * contact row, its link rows and the identity of the linked events are
 * removed, and nothing is kept behind a soft-delete flag. */
import { database } from "./ops-store.js";
import { validTenantId } from "../tenants/store.js";
import {
  JOURNEY_CONTACTS_KEPT,
  JOURNEY_IDENTITY_LINKS_KEPT,
  type JourneyContact,
  type JourneyIdentityLink,
} from "./journey-identity.js";

const now = () => new Date().toISOString();
const validateTenant = (id: string) => { if (!validTenantId(id)) throw new Error("Invalid tenant"); };

type Row = { payload: string };

function ensureSchema(): void {
  database().exec(
    "CREATE TABLE IF NOT EXISTS journey_contacts (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS journey_identity_links (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));" +
    "CREATE TABLE IF NOT EXISTS journey_events (tenant_id TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (tenant_id, id));"
  );
}

function upsert(table: "journey_contacts" | "journey_identity_links", kept: number, tenantId: string, id: string, payload: unknown): void {
  validateTenant(tenantId);
  ensureSchema();
  const db = database();
  db.prepare(`INSERT INTO ${table} (tenant_id, id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (tenant_id, id) DO UPDATE SET payload = excluded.payload`)
    .run(tenantId, id, now(), JSON.stringify(payload));
  const keep = (db.prepare(`SELECT id FROM ${table} WHERE tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT ?`).all(tenantId, kept) as Array<{ id: string }>).map((row) => row.id);
  if (keep.length === kept) {
    db.prepare(`DELETE FROM ${table} WHERE tenant_id = ? AND id NOT IN (${keep.map(() => "?").join(",")})`).run(tenantId, ...keep);
  }
}

function list<T>(table: "journey_contacts" | "journey_identity_links", tenantId: string): T[] {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare(`SELECT payload FROM ${table} WHERE tenant_id = ? ORDER BY created_at DESC, id DESC`).all(tenantId) as Row[])
    .map((row) => JSON.parse(row.payload) as T);
}

export function upsertContact(tenantId: string, contact: JourneyContact): JourneyContact {
  upsert("journey_contacts", JOURNEY_CONTACTS_KEPT, tenantId, contact.id, contact);
  return contact;
}
export function getContact(tenantId: string, id: string): JourneyContact | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM journey_contacts WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as JourneyContact : undefined;
}
export function listContacts(tenantId: string): JourneyContact[] {
  return list<JourneyContact>("journey_contacts", tenantId);
}
export function countContacts(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_contacts WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
/** A real erasure: the contact row is deleted, never a soft-delete flag. */
export function deleteContact(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM journey_contacts WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}

export function upsertLink(tenantId: string, link: JourneyIdentityLink): JourneyIdentityLink {
  upsert("journey_identity_links", JOURNEY_IDENTITY_LINKS_KEPT, tenantId, link.id, link);
  return link;
}
export function getLink(tenantId: string, id: string): JourneyIdentityLink | undefined {
  validateTenant(tenantId);
  ensureSchema();
  const row = database().prepare("SELECT payload FROM journey_identity_links WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
  return row ? JSON.parse(row.payload) as JourneyIdentityLink : undefined;
}
export function listLinks(tenantId: string): JourneyIdentityLink[] {
  return list<JourneyIdentityLink>("journey_identity_links", tenantId);
}
export function countLinks(tenantId: string): number {
  validateTenant(tenantId);
  ensureSchema();
  return (database().prepare("SELECT COUNT(*) AS n FROM journey_identity_links WHERE tenant_id = ?").get(tenantId) as { n: number }).n;
}
/** Revocation is durable too: the link row is deleted with its contact. */
export function deleteLink(tenantId: string, id: string): boolean {
  validateTenant(tenantId);
  ensureSchema();
  return database().prepare("DELETE FROM journey_identity_links WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes > 0;
}

/** Removes the contact key from the listed journey events: the events stay,
 * with all their other facts, but no identity is left behind. */
export function scrubEventIdentities(tenantId: string, eventIds: string[]): number {
  validateTenant(tenantId);
  ensureSchema();
  if (eventIds.length === 0) return 0;
  const db = database();
  let scrubbed = 0;
  for (const id of eventIds) {
    const row = db.prepare("SELECT payload FROM journey_events WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
    if (!row) continue;
    const event = JSON.parse(row.payload) as { contactKey: string | null };
    if (event.contactKey === null) continue;
    event.contactKey = null;
    db.prepare("UPDATE journey_events SET payload = ? WHERE tenant_id = ? AND id = ?").run(JSON.stringify(event), tenantId, id);
    scrubbed += 1;
  }
  return scrubbed;
}
