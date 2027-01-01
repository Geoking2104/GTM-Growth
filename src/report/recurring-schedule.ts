/**
 * C02.02 — Recurring white-label report schedules (U04.07 contract:
 * durable opt-in schedule, explicit timezone, retries, unsubscribe, source
 * freshness disclosure).
 *
 * Schedules, runs and artifacts live in their own SQLite file, always keyed
 * by tenant. Recipient addresses are sealed with AES-256-GCM under a key
 * derived from REPORT_ACCESS_SECRET and are only returned to workspace
 * administrators. Automatic dispatch is fail-closed: it only runs when
 * RECURRING_REPORTS_ENABLED=true.
 */
import Database from "better-sqlite3";
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import fs from "node:fs";

export type Frequency = "weekly" | "biweekly" | "monthly";
export type ScheduleStatus = "active" | "paused";
export type RunStatus = "generated" | "delivered" | "partial" | "delivery_unavailable" | "failed" | "skipped";
export type RunTrigger = "schedule" | "manual" | "retry";

export interface RecurringSchedule {
  id: string;
  tenantId: string;
  revision: number;
  name: string;
  reportId: string;
  format: "html" | "pdf";
  frequency: Frequency;
  timezone: string;
  hour: number;
  minute: number;
  weekday: number | null;
  dayOfMonth: number | null;
  anchorAt: string | null;
  whiteLabel: boolean;
  brandName: string | null;
  brandTagline: string | null;
  accentColor: string | null;
  footer: string | null;
  recipientsSealed: string | null;
  recipientDigests: string[];
  unsubscribed: string[];
  status: ScheduleStatus;
  nextRunAt: string | null;
  lastRunAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringRun {
  id: string;
  tenantId: string;
  scheduleId: string;
  runKey: string;
  trigger: RunTrigger;
  status: RunStatus;
  attempt: number;
  scheduledFor: string | null;
  startedAt: string;
  finishedAt: string | null;
  reportId: string;
  reportRevision: number | null;
  sourceRevisionAt: string | null;
  digest: string | null;
  format: "html" | "pdf";
  whiteLabel: boolean;
  brandName: string | null;
  recipientsTotal: number;
  delivered: number;
  failed: number;
  skippedUnsubscribed: number;
  error: string | null;
  freshness: { module: string; status: string; scope: string }[];
}

export const recurringReportsEnabled = (env: NodeJS.ProcessEnv = process.env): boolean => env.RECURRING_REPORTS_ENABLED === "true";

export function recurringDataPath(env: NodeJS.ProcessEnv = process.env): string {
  return resolve(env.RECURRING_REPORTS_PATH ?? join(dirname(env.DECISION_PATH ?? join(dirname(env.TENANTS_PATH ?? "data/tenants.json"), "decision.sqlite3")), "recurring-reports.sqlite3"));
}

function secret(env: NodeJS.ProcessEnv = process.env): Buffer | null {
  const value = env.REPORT_ACCESS_SECRET;
  return value && value.length >= 32 ? Buffer.from(value) : null;
}
export const recipientSealingAvailable = (env: NodeJS.ProcessEnv = process.env): boolean => secret(env) !== null;

function key(purpose: string, env?: NodeJS.ProcessEnv): Buffer {
  const s = secret(env);
  if (!s) throw Object.assign(new Error("RECURRING_SECRET_UNAVAILABLE"), { status: 503 });
  return Buffer.from(hkdfSync("sha256", s, Buffer.from("gtm-recurring-reports"), Buffer.from(purpose), 32));
}

export function sealRecipients(list: string[], env?: NodeJS.ProcessEnv): string | null {
  if (!list.length) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("recipients", env), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(list), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

export function openRecipients(sealed: string | null, env?: NodeJS.ProcessEnv): string[] {
  if (!sealed) return [];
  try {
    const raw = Buffer.from(sealed, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key("recipients", env), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const parsed = JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8"));
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch { return []; }
}

/** Pseudonymous, tenant-bound digest of one recipient; safe to store and compare. */
export function recipientDigest(tenantId: string, email: string, env?: NodeJS.ProcessEnv): string {
  return createHmac("sha256", key("digest", env)).update(`${tenantId}\n${email}`).digest("hex");
}

export function unsubscribeToken(tenantId: string, scheduleId: string, digest: string, env?: NodeJS.ProcessEnv): string {
  const payload = Buffer.from(JSON.stringify({ t: tenantId, s: scheduleId, d: digest })).toString("base64url");
  const mac = createHmac("sha256", key("unsubscribe", env)).update(payload).digest("base64url");
  return `${payload}.${mac}`;
}

export function readUnsubscribeToken(token: string, env?: NodeJS.ProcessEnv): { tenantId: string; scheduleId: string; digest: string } | null {
  if (typeof token !== "string" || token.length > 600) return null;
  const [payload, mac] = token.split(".");
  if (!payload || !mac || !/^[A-Za-z0-9_-]+$/.test(payload) || !/^[A-Za-z0-9_-]+$/.test(mac)) return null;
  let expected: string;
  try { expected = createHmac("sha256", key("unsubscribe", env)).update(payload).digest("base64url"); } catch { return null; }
  const a = Buffer.from(mac), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof parsed.t !== "string" || typeof parsed.s !== "string" || typeof parsed.d !== "string") return null;
    return { tenantId: parsed.t, scheduleId: parsed.s, digest: parsed.d };
  } catch { return null; }
}

export function parseTimezone(value: unknown): string | null {
  if (typeof value !== "string" || !value || value.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(value)) return null;
  try { new Intl.DateTimeFormat("en-US", { timeZone: value }); return value; } catch { return null; }
}

function zoned(instant: number, tz: string) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(new Date(instant)).reduce<Record<string, string>>((a, x) => { a[x.type] = x.value; return a; }, {});
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour) % 24, mi: Number(p.minute), s: Number(p.second) };
}
function offset(instant: number, tz: string): number {
  const z = zoned(instant, tz);
  return Date.UTC(z.y, z.m - 1, z.d, z.h, z.mi, z.s) - Math.floor(instant / 1000) * 1000;
}
/** UTC instant of a local wall-clock time; two passes absorb DST changes. */
export function zonedTimeToUtc(y: number, m: number, d: number, h: number, mi: number, tz: string): number {
  const wall = Date.UTC(y, m - 1, d, h, mi);
  let guess = wall - offset(wall, tz);
  guess = wall - offset(guess, tz);
  return guess;
}
const weekdayOf = (y: number, m: number, d: number) => ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1; // 1 = Monday … 7 = Sunday

export interface Cadence { frequency: Frequency; timezone: string; hour: number; minute: number; weekday: number | null; dayOfMonth: number | null; anchorAt: string | null }

/** First occurrence strictly after `after`. Biweekly keeps the parity of the anchor week. */
export function nextOccurrence(c: Cadence, after: number): string {
  const start = zoned(after, c.timezone);
  const anchor = c.anchorAt ? Date.parse(c.anchorAt) : after;
  const anchorDay = zoned(Number.isFinite(anchor) ? anchor : after, c.timezone);
  const anchorWeek = Math.floor(Date.UTC(anchorDay.y, anchorDay.m - 1, anchorDay.d) / 86_400_000 / 7);
  for (let i = 0; i <= 70; i++) {
    const day = new Date(Date.UTC(start.y, start.m - 1, start.d + i));
    const y = day.getUTCFullYear(), m = day.getUTCMonth() + 1, d = day.getUTCDate();
    if (c.frequency === "monthly") {
      if (d !== (c.dayOfMonth ?? 1)) continue;
    } else {
      if (weekdayOf(y, m, d) !== (c.weekday ?? 1)) continue;
      if (c.frequency === "biweekly") {
        const week = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000 / 7);
        if (((week - anchorWeek) % 2 + 2) % 2 !== 0) continue;
      }
    }
    const instant = zonedTimeToUtc(y, m, d, c.hour, c.minute, c.timezone);
    if (instant > after) return new Date(instant).toISOString();
  }
  throw new Error("RECURRING_NO_OCCURRENCE");
}

type Row = Record<string, unknown>;
const toSchedule = (r: Row): RecurringSchedule => ({
  id: String(r.id), tenantId: String(r.tenant_id), revision: Number(r.revision), name: String(r.name), reportId: String(r.report_id),
  format: r.format as "html" | "pdf", frequency: r.frequency as Frequency, timezone: String(r.timezone), hour: Number(r.hour), minute: Number(r.minute),
  weekday: r.weekday === null ? null : Number(r.weekday), dayOfMonth: r.day_of_month === null ? null : Number(r.day_of_month), anchorAt: (r.anchor_at as string) ?? null,
  whiteLabel: Boolean(r.white_label), brandName: (r.brand_name as string) ?? null, brandTagline: (r.brand_tagline as string) ?? null, accentColor: (r.accent_color as string) ?? null, footer: (r.footer as string) ?? null,
  recipientsSealed: (r.recipients_sealed as string) ?? null, recipientDigests: JSON.parse(String(r.recipient_digests)), unsubscribed: JSON.parse(String(r.unsubscribed)),
  status: r.status as ScheduleStatus, nextRunAt: (r.next_run_at as string) ?? null, lastRunAt: (r.last_run_at as string) ?? null,
  createdBy: String(r.created_by), createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});
const toRun = (r: Row): RecurringRun => ({
  id: String(r.id), tenantId: String(r.tenant_id), scheduleId: String(r.schedule_id), runKey: String(r.run_key), trigger: r.trigger as RunTrigger, status: r.status as RunStatus,
  attempt: Number(r.attempt), scheduledFor: (r.scheduled_for as string) ?? null, startedAt: String(r.started_at), finishedAt: (r.finished_at as string) ?? null,
  reportId: String(r.report_id), reportRevision: r.report_revision === null ? null : Number(r.report_revision), sourceRevisionAt: (r.source_revision_at as string) ?? null,
  digest: (r.digest as string) ?? null, format: r.format as "html" | "pdf", whiteLabel: Boolean(r.white_label), brandName: (r.brand_name as string) ?? null,
  recipientsTotal: Number(r.recipients_total), delivered: Number(r.delivered), failed: Number(r.failed), skippedUnsubscribed: Number(r.skipped_unsubscribed),
  error: (r.error as string) ?? null, freshness: JSON.parse(String(r.freshness)),
});

export class RecurringStore {
  readonly db: Database.Database;
  constructor(file: string) {
    if (file !== ":memory:") fs.mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    this.db = new Database(file, { timeout: 10000 });
    this.db.pragma("busy_timeout = 10000");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS recurring_schedules (
        id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, revision INTEGER NOT NULL, name TEXT NOT NULL, report_id TEXT NOT NULL,
        format TEXT NOT NULL, frequency TEXT NOT NULL, timezone TEXT NOT NULL, hour INTEGER NOT NULL, minute INTEGER NOT NULL,
        weekday INTEGER, day_of_month INTEGER, anchor_at TEXT, white_label INTEGER NOT NULL, brand_name TEXT, brand_tagline TEXT,
        accent_color TEXT, footer TEXT, recipients_sealed TEXT, recipient_digests TEXT NOT NULL, unsubscribed TEXT NOT NULL,
        status TEXT NOT NULL, next_run_at TEXT, last_run_at TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS recurring_schedules_tenant ON recurring_schedules (tenant_id);
      CREATE INDEX IF NOT EXISTS recurring_schedules_due ON recurring_schedules (status, next_run_at);
      CREATE TABLE IF NOT EXISTS recurring_runs (
        id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, schedule_id TEXT NOT NULL, run_key TEXT NOT NULL UNIQUE, trigger TEXT NOT NULL,
        status TEXT NOT NULL, attempt INTEGER NOT NULL, scheduled_for TEXT, started_at TEXT NOT NULL, finished_at TEXT,
        report_id TEXT NOT NULL, report_revision INTEGER, source_revision_at TEXT, digest TEXT, format TEXT NOT NULL, white_label INTEGER NOT NULL,
        brand_name TEXT, recipients_total INTEGER NOT NULL, delivered INTEGER NOT NULL, failed INTEGER NOT NULL, skipped_unsubscribed INTEGER NOT NULL,
        error TEXT, freshness TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS recurring_runs_schedule ON recurring_runs (tenant_id, schedule_id, started_at);
      CREATE TABLE IF NOT EXISTS recurring_artifacts (run_id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, content BLOB NOT NULL, sha256 TEXT NOT NULL);
    `);
  }
  list(tenantId: string): RecurringSchedule[] {
    return (this.db.prepare("SELECT * FROM recurring_schedules WHERE tenant_id = ? ORDER BY created_at DESC").all(tenantId) as Row[]).map(toSchedule);
  }
  get(tenantId: string, id: string): RecurringSchedule | undefined {
    const r = this.db.prepare("SELECT * FROM recurring_schedules WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
    return r ? toSchedule(r) : undefined;
  }
  count(tenantId: string): number {
    return Number((this.db.prepare("SELECT COUNT(*) AS n FROM recurring_schedules WHERE tenant_id = ?").get(tenantId) as { n: number }).n);
  }
  insert(s: RecurringSchedule) {
    this.db.prepare(`INSERT INTO recurring_schedules VALUES (@id,@tenantId,@revision,@name,@reportId,@format,@frequency,@timezone,@hour,@minute,@weekday,@dayOfMonth,@anchorAt,@whiteLabel,@brandName,@brandTagline,@accentColor,@footer,@recipientsSealed,@recipientDigests,@unsubscribed,@status,@nextRunAt,@lastRunAt,@createdBy,@createdAt,@updatedAt)`)
      .run({ ...s, whiteLabel: s.whiteLabel ? 1 : 0, recipientDigests: JSON.stringify(s.recipientDigests), unsubscribed: JSON.stringify(s.unsubscribed) });
  }
  /** Optimistic update: returns false when the revision changed meanwhile. */
  update(s: RecurringSchedule, expectedRevision: number): boolean {
    const r = this.db.prepare(`UPDATE recurring_schedules SET revision=@revision,name=@name,report_id=@reportId,format=@format,frequency=@frequency,timezone=@timezone,hour=@hour,minute=@minute,weekday=@weekday,day_of_month=@dayOfMonth,anchor_at=@anchorAt,white_label=@whiteLabel,brand_name=@brandName,brand_tagline=@brandTagline,accent_color=@accentColor,footer=@footer,recipients_sealed=@recipientsSealed,recipient_digests=@recipientDigests,unsubscribed=@unsubscribed,status=@status,next_run_at=@nextRunAt,last_run_at=@lastRunAt,updated_at=@updatedAt WHERE tenant_id=@tenantId AND id=@id AND revision=@expected`)
      .run({ ...s, whiteLabel: s.whiteLabel ? 1 : 0, recipientDigests: JSON.stringify(s.recipientDigests), unsubscribed: JSON.stringify(s.unsubscribed), expected: expectedRevision });
    return r.changes === 1;
  }
  /** Scheduler bookkeeping that does not bump the user-facing revision. */
  advance(tenantId: string, id: string, nextRunAt: string | null, lastRunAt: string | null) {
    this.db.prepare("UPDATE recurring_schedules SET next_run_at = ?, last_run_at = COALESCE(?, last_run_at) WHERE tenant_id = ? AND id = ?").run(nextRunAt, lastRunAt, tenantId, id);
  }
  setUnsubscribed(tenantId: string, id: string, unsubscribed: string[]) {
    this.db.prepare("UPDATE recurring_schedules SET unsubscribed = ?, updated_at = ? WHERE tenant_id = ? AND id = ?").run(JSON.stringify(unsubscribed), new Date().toISOString(), tenantId, id);
  }
  delete(tenantId: string, id: string): boolean {
    return this.db.transaction(() => {
      const runs = this.db.prepare("SELECT id FROM recurring_runs WHERE tenant_id = ? AND schedule_id = ?").all(tenantId, id) as { id: string }[];
      for (const r of runs) this.db.prepare("DELETE FROM recurring_artifacts WHERE run_id = ? AND tenant_id = ?").run(r.id, tenantId);
      this.db.prepare("DELETE FROM recurring_runs WHERE tenant_id = ? AND schedule_id = ?").run(tenantId, id);
      return this.db.prepare("DELETE FROM recurring_schedules WHERE tenant_id = ? AND id = ?").run(tenantId, id).changes === 1;
    })();
  }
  due(nowIso: string, limit = 20): RecurringSchedule[] {
    return (this.db.prepare("SELECT * FROM recurring_schedules WHERE status = 'active' AND next_run_at IS NOT NULL AND next_run_at <= ? ORDER BY next_run_at LIMIT ?").all(nowIso, limit) as Row[]).map(toSchedule);
  }
  /** Claim a run key. Returns the new run id, or null when this occurrence was already claimed (idempotent). */
  claimRun(run: Omit<RecurringRun, "id">): string | null {
    const id = randomUUID();
    const r = this.db.prepare(`INSERT OR IGNORE INTO recurring_runs VALUES (@id,@tenantId,@scheduleId,@runKey,@trigger,@status,@attempt,@scheduledFor,@startedAt,@finishedAt,@reportId,@reportRevision,@sourceRevisionAt,@digest,@format,@whiteLabel,@brandName,@recipientsTotal,@delivered,@failed,@skippedUnsubscribed,@error,@freshness)`)
      .run({ ...run, id, whiteLabel: run.whiteLabel ? 1 : 0, freshness: JSON.stringify(run.freshness) });
    return r.changes === 1 ? id : null;
  }
  finishRun(id: string, patch: Partial<RecurringRun>) {
    const current = this.runById(id);
    if (!current) return;
    const next = { ...current, ...patch };
    this.db.prepare(`UPDATE recurring_runs SET status=@status,attempt=@attempt,finished_at=@finishedAt,report_revision=@reportRevision,source_revision_at=@sourceRevisionAt,digest=@digest,brand_name=@brandName,white_label=@whiteLabel,recipients_total=@recipientsTotal,delivered=@delivered,failed=@failed,skipped_unsubscribed=@skippedUnsubscribed,error=@error,freshness=@freshness WHERE id=@id`)
      .run({ ...next, id, whiteLabel: next.whiteLabel ? 1 : 0, freshness: JSON.stringify(next.freshness) });
  }
  runById(id: string): RecurringRun | undefined {
    const r = this.db.prepare("SELECT * FROM recurring_runs WHERE id = ?").get(id) as Row | undefined;
    return r ? toRun(r) : undefined;
  }
  runByKey(runKey: string): RecurringRun | undefined {
    const r = this.db.prepare("SELECT * FROM recurring_runs WHERE run_key = ?").get(runKey) as Row | undefined;
    return r ? toRun(r) : undefined;
  }
  runs(tenantId: string, scheduleId?: string, limit = 50): RecurringRun[] {
    const rows = scheduleId
      ? this.db.prepare("SELECT * FROM recurring_runs WHERE tenant_id = ? AND schedule_id = ? ORDER BY started_at DESC LIMIT ?").all(tenantId, scheduleId, limit)
      : this.db.prepare("SELECT * FROM recurring_runs WHERE tenant_id = ? ORDER BY started_at DESC LIMIT ?").all(tenantId, limit);
    return (rows as Row[]).map(toRun);
  }
  getRun(tenantId: string, id: string): RecurringRun | undefined {
    const r = this.db.prepare("SELECT * FROM recurring_runs WHERE tenant_id = ? AND id = ?").get(tenantId, id) as Row | undefined;
    return r ? toRun(r) : undefined;
  }
  saveArtifact(tenantId: string, runId: string, content: Buffer) {
    this.db.prepare("INSERT OR REPLACE INTO recurring_artifacts (run_id, tenant_id, content, sha256) VALUES (?, ?, ?, ?)").run(runId, tenantId, content, createHash("sha256").update(content).digest("hex"));
    // Keep the 20 most recent artifacts per schedule's tenant bounded overall per schedule.
    const old = this.db.prepare(`SELECT a.run_id FROM recurring_artifacts a JOIN recurring_runs r ON r.id = a.run_id WHERE a.tenant_id = ? AND r.schedule_id = (SELECT schedule_id FROM recurring_runs WHERE id = ?) ORDER BY r.started_at DESC LIMIT -1 OFFSET 20`).all(tenantId, runId) as { run_id: string }[];
    for (const o of old) this.db.prepare("DELETE FROM recurring_artifacts WHERE run_id = ?").run(o.run_id);
  }
  artifact(tenantId: string, runId: string): Buffer | undefined {
    const r = this.db.prepare("SELECT content FROM recurring_artifacts WHERE tenant_id = ? AND run_id = ?").get(tenantId, runId) as { content: Buffer } | undefined;
    return r?.content;
  }
  close() { this.db.close(); }
}
