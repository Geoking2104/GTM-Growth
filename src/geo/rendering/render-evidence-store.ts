/**
 * Append-only evidence store for isolated verified-domain renders.
 * Deliberately separate from the production decision store, the GEO score
 * engine and the domain-grant registry: production scoring never reads this
 * database, and this module never imports scoring code beyond the shared
 * canonical JSON serializer.
 */
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { canonicalVerifiedHostname } from "./verified-domain.js";
import { canonicalJson } from "../score/v2/calculate.js";
import type { IsolatedRenderRecord, PhaseEvidence } from "./geo-renderer.js";

export const DEFAULT_RENDER_EVIDENCE_PATH = "/evidence/geo-render-evidence.sqlite3";
/** Hard storage bound for one evidence record; the record itself stays bounded. */
export const MAX_EVIDENCE_JSON_CHARS = 64 * 1024;
export const MAX_TITLE_CHARS = 512;
export const MAX_BODY_TEXT_CHARS = 5_000_000;
const MIN_RETENTION = 1;
const MAX_RETENTION = 100;
const DEFAULT_RETENTION = 20;
const MAX_LIST_ROWS = 50;

const idPattern = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$/;
const hashPattern = /^[a-f0-9]{64}$/;
const phaseStatuses: readonly string[] = ["complete", "render_incomplete"];

export interface RenderEvidenceRow {
  id: number;
  tenant_id: string;
  hostname: string;
  url: string;
  captured_at: string;
  method: string;
  overall_status: string;
  raw_status: string;
  desktop_status: string;
  mobile_status: string;
  evidence_json: string;
}

function fail(message: string): never {
  throw new Error(message);
}

function validatePhase(phase: unknown, name: string): PhaseEvidence {
  if (typeof phase !== "object" || phase === null || Array.isArray(phase)) fail(`Invalid ${name} phase evidence`);
  const candidate = phase as Partial<PhaseEvidence> & { error?: unknown };
  if (!phaseStatuses.includes(String(candidate.status))) fail(`Invalid ${name} phase status`);
  if (candidate.title !== null && candidate.title !== undefined &&
      (typeof candidate.title !== "string" || candidate.title.length > MAX_TITLE_CHARS)) fail(`Invalid ${name} phase title`);
  if (candidate.finalUrl !== null && candidate.finalUrl !== undefined &&
      (typeof candidate.finalUrl !== "string" || candidate.finalUrl.length > 2048)) fail(`Invalid ${name} final URL`);
  if (!Number.isSafeInteger(candidate.bodyTextLength) || (candidate.bodyTextLength as number) < 0 ||
      (candidate.bodyTextLength as number) > MAX_BODY_TEXT_CHARS) fail(`Invalid ${name} body text length`);
  if (!Number.isSafeInteger(candidate.blockedRequests) || (candidate.blockedRequests as number) < 0) fail(`Invalid ${name} blocked request count`);
  if (candidate.htmlHash !== null && candidate.htmlHash !== undefined &&
      (typeof candidate.htmlHash !== "string" || !hashPattern.test(candidate.htmlHash))) fail(`Invalid ${name} HTML hash`);
  if (candidate.error !== undefined && candidate.error !== null &&
      (typeof candidate.error !== "string" || candidate.error.length > 300)) fail(`Invalid ${name} phase error`);
  return {
    status: candidate.status as PhaseEvidence["status"],
    finalUrl: (candidate.finalUrl as string | null) ?? null,
    title: (candidate.title as string | null) ?? null,
    bodyTextLength: candidate.bodyTextLength as number,
    blockedRequests: candidate.blockedRequests as number,
    htmlHash: (candidate.htmlHash as string | null) ?? null,
    ...(candidate.error !== undefined && candidate.error !== null ? { error: candidate.error as string } : {}),
  };
}

/** Deterministic shape check; the store never repairs or guesses evidence. */
export function validateIsolatedRenderRecord(record: unknown, hostname: string): IsolatedRenderRecord {
  if (typeof record !== "object" || record === null || Array.isArray(record)) fail("Invalid render evidence record");
  const candidate = record as Partial<IsolatedRenderRecord> & Record<string, unknown>;
  if (candidate.format !== "geo-v2-render-v2") fail("Unsupported render evidence format");
  if (candidate.method !== "geo-isolated-render-2") fail("Unsupported render evidence method");
  if (!phaseStatuses.includes(String(candidate.status))) fail("Invalid overall render status");
  if (typeof candidate.url !== "string") fail("Missing render URL");
  let parsed: URL;
  try { parsed = new URL(candidate.url); }
  catch { return fail("Invalid render URL"); }
  if (parsed.protocol !== "https:" || parsed.hostname !== hostname || parsed.port ||
      parsed.username || parsed.password || parsed.hash) fail("Render URL is not the exact verified HTTPS host");
  if (typeof candidate.capturedAt !== "string" || !Number.isFinite(Date.parse(candidate.capturedAt))) fail("Invalid capture timestamp");
  const phases = candidate.phases;
  if (typeof phases !== "object" || phases === null) fail("Missing render phases");
  const raw = validatePhase((phases as Record<string, unknown>).raw, "raw");
  const desktop = validatePhase((phases as Record<string, unknown>).desktop, "desktop");
  const mobile = validatePhase((phases as Record<string, unknown>).mobile, "mobile");
  const deltas = candidate.deltas;
  if (!Array.isArray(deltas) || deltas.length !== 2) fail("Invalid render deltas");
  const expected = [["raw", "desktop"], ["desktop", "mobile"]];
  deltas.forEach((delta, index) => {
    if (typeof delta !== "object" || delta === null) fail("Invalid render delta");
    const entry = delta as Partial<{ from: string; to: string; titleMatches: unknown; textLengthDelta: unknown }>;
    if (entry.from !== expected[index][0] || entry.to !== expected[index][1]) fail("Invalid render delta direction");
    if (entry.titleMatches !== null && typeof entry.titleMatches !== "boolean") fail("Invalid render delta title match");
    if (entry.textLengthDelta !== null && (!Number.isSafeInteger(entry.textLengthDelta) ||
        Math.abs(entry.textLengthDelta as number) > MAX_BODY_TEXT_CHARS)) fail("Invalid render delta text length");
  });
  return {
    format: "geo-v2-render-v2", method: "geo-isolated-render-2",
    url: candidate.url, capturedAt: candidate.capturedAt as string,
    status: candidate.status as IsolatedRenderRecord["status"],
    phases: { raw, desktop, mobile },
    deltas: deltas as IsolatedRenderRecord["deltas"],
  };
}

/** One append-only table; pruning is bounded retention, never silent edits. */
export class RenderEvidenceStore {
  private readonly db: Database.Database;
  private readonly retention: number;

  constructor(file = process.env.GEO_RENDER_EVIDENCE_PATH ?? DEFAULT_RENDER_EVIDENCE_PATH) {
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true, mode: 0o700 });
    try { const fd = fs.openSync(file, "wx", 0o600); fs.closeSync(fd); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    this.db = new Database(file, { timeout: 10000 });
    this.db.pragma("busy_timeout = 10000");
    this.db.pragma("journal_mode = DELETE");
    this.db.pragma("synchronous = FULL");
    const requested = Number.parseInt(process.env.GEO_RENDER_EVIDENCE_RETENTION ?? "", 10);
    this.retention = Number.isInteger(requested)
      ? Math.min(Math.max(requested, MIN_RETENTION), MAX_RETENTION)
      : DEFAULT_RETENTION;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS render_evidence (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tenant_id TEXT NOT NULL, hostname TEXT NOT NULL, url TEXT NOT NULL,
        captured_at TEXT NOT NULL, method TEXT NOT NULL,
        overall_status TEXT NOT NULL CHECK(overall_status IN ('complete','render_incomplete')),
        raw_status TEXT NOT NULL, desktop_status TEXT NOT NULL, mobile_status TEXT NOT NULL,
        evidence_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS render_evidence_scope ON render_evidence(tenant_id, hostname, id);
    `);
  }

  close(): void { this.db.close(); }

  /** Validates, then appends atomically; older runs beyond retention are pruned in the same transaction. */
  append(tenantId: string, hostname: string, record: unknown, now = new Date()): number {
    if (!idPattern.test(tenantId)) throw new Error("Invalid tenant identity");
    canonicalVerifiedHostname(hostname);
    if (!Number.isFinite(now.getTime())) throw new Error("Invalid append time");
    const validated = validateIsolatedRenderRecord(record, hostname);
    const json = canonicalJson(validated);
    if (json.length > MAX_EVIDENCE_JSON_CHARS) throw new Error("Render evidence exceeds storage bound");
    return this.db.transaction(() => {
      const info = this.db.prepare(`INSERT INTO render_evidence
        (tenant_id,hostname,url,captured_at,method,overall_status,raw_status,desktop_status,mobile_status,evidence_json)
        VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .run(tenantId, hostname, validated.url, validated.capturedAt, validated.method,
          validated.status, validated.phases.raw.status, validated.phases.desktop.status,
          validated.phases.mobile.status, json);
      this.db.prepare(`DELETE FROM render_evidence WHERE tenant_id = ? AND hostname = ? AND id NOT IN
        (SELECT id FROM render_evidence WHERE tenant_id = ? AND hostname = ? ORDER BY id DESC LIMIT ?)`)
        .run(tenantId, hostname, tenantId, hostname, this.retention);
      if (info.changes !== 1) throw new Error("Render evidence append failed");
      return Number(info.lastInsertRowid);
    }).immediate();
  }

  /** Newest first; rows are bounded metadata plus the validated evidence JSON. */
  list(tenantId: string, hostname?: string, limit = 20): RenderEvidenceRow[] {
    if (!idPattern.test(tenantId)) throw new Error("Invalid tenant identity");
    const bounded = Math.min(Math.max(Math.trunc(limit) || 1, 1), MAX_LIST_ROWS);
    if (hostname === undefined) {
      return this.db.prepare(`SELECT * FROM render_evidence WHERE tenant_id = ? ORDER BY id DESC LIMIT ?`)
        .all(tenantId, bounded) as RenderEvidenceRow[];
    }
    canonicalVerifiedHostname(hostname);
    return this.db.prepare(`SELECT * FROM render_evidence WHERE tenant_id = ? AND hostname = ? ORDER BY id DESC LIMIT ?`)
      .all(tenantId, hostname, bounded) as RenderEvidenceRow[];
  }

  count(tenantId?: string, hostname?: string): number {
    if (tenantId === undefined && hostname === undefined) {
      return (this.db.prepare("SELECT COUNT(*) AS total FROM render_evidence").get() as { total: number }).total;
    }
    if (tenantId !== undefined && hostname === undefined) {
      const row = this.db.prepare("SELECT COUNT(*) AS total FROM render_evidence WHERE tenant_id = ?")
        .get(tenantId) as { total: number };
      return row.total;
    }
    if (!idPattern.test(tenantId ?? "")) throw new Error("Invalid tenant identity");
    canonicalVerifiedHostname(hostname as string);
    const row = this.db.prepare("SELECT COUNT(*) AS total FROM render_evidence WHERE tenant_id = ? AND hostname = ?")
      .get(tenantId as string, hostname as string) as { total: number };
    return row.total;
  }
}
