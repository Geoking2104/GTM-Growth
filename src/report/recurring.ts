/**
 * C02.02 — Recurring white-label reports: console routes, rendering and
 * the durable scheduler.
 *
 * A schedule pins one Report Studio report of the same tenant. Each run
 * renders the latest saved revision of that report (versioned delivery: the
 * run records the exact revision and snapshot digest) with the canonical
 * renderer, applies the schedule's white-label identity, stores the artifact
 * for in-console download, and e-mails it to the sealed recipients through
 * the existing strict-TLS report SMTP sender. Nothing is sent unless the
 * operator enabled RECURRING_REPORTS_ENABLED and SMTP is configured.
 */
import nodemailer from "nodemailer";
import { z } from "zod";
import type { Express, Request, Response } from "express";
import { decisionPrincipal } from "../console/decision-context.js";
import { readDecision } from "../console/decision-store.js";
import type { ConsoleRoute, HandlerContext } from "../console/util.js";
import { parseBrand, type WhiteLabelBrand } from "../report-access/brand.js";
import { normaliseReportEmail } from "../report-access/service.js";
import { smtpSettings, type SmtpSettings } from "../report-access/mailer.js";
import { TenantStore, type Tenant } from "../tenants/store.js";
import { readStudioForTenant, type StudioRevision } from "./studio.js";
import { reportSnapshot } from "./snapshot.js";
import { renderStudio } from "./studio-export.js";
import {
  RecurringStore, nextOccurrence, openRecipients, parseTimezone, readUnsubscribeToken, recipientDigest, recipientSealingAvailable,
  recurringDataPath, recurringReportsEnabled, sealRecipients, unsubscribeToken,
  type RecurringRun, type RecurringSchedule,
} from "./recurring-schedule.js";

const fail = (status: number, message: string) => Object.assign(new Error(message), { status });
const id = z.string().uuid();
const MAX_SCHEDULES = 20;
const MAX_RECIPIENTS = 10;
const MAX_ATTEMPTS = 3;
const cleanText = (max: number) => z.string().trim().max(max).refine((v) => !/[\u0000-\u001f<>]/.test(v), "invalid characters");

const scheduleInput = z.object({
  id: id.optional(),
  revision: z.number().int().nonnegative(),
  name: z.string().trim().min(1).max(120).refine((v) => !/[\u0000-\u001f<>]/.test(v)),
  reportId: id,
  format: z.enum(["html", "pdf"]).default("pdf"),
  frequency: z.enum(["weekly", "biweekly", "monthly"]),
  timezone: z.string().max(64),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  weekday: z.number().int().min(1).max(7).nullable().optional(),
  dayOfMonth: z.number().int().min(1).max(28).nullable().optional(),
  recipients: z.array(z.string().trim().min(3).max(254)).max(MAX_RECIPIENTS).default([]),
  whiteLabel: z.boolean().default(false),
  brand: z.object({ name: z.string().max(60), tagline: z.string().max(140).nullable().optional(), accentColor: z.string().max(7).nullable().optional() }).strict().nullable().optional(),
  footer: cleanText(200).nullable().optional(),
}).strict();

export interface DeliveryMail { to: string; subject: string; text: string; filename: string; content: Buffer; contentType: string; unsubscribeUrl: string | null }
export type DeliverySender = (mail: DeliveryMail) => Promise<void>;

export function createRecurringSender(settings: SmtpSettings): DeliverySender {
  const transport = nodemailer.createTransport({
    host: settings.host, port: settings.port, secure: settings.port === 465,
    requireTLS: settings.port !== 465, auth: { user: settings.user, pass: settings.password },
    connectionTimeout: 10_000, greetingTimeout: 8_000, socketTimeout: 15_000,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  });
  return async (mail) => {
    const headers: Record<string, string> = { "X-Auto-Response-Suppress": "All" };
    if (mail.unsubscribeUrl) headers["List-Unsubscribe"] = `<${mail.unsubscribeUrl}>`;
    await transport.sendMail({ from: settings.from, to: mail.to, subject: mail.subject, text: mail.text, headers, attachments: [{ filename: mail.filename, content: mail.content, contentType: mail.contentType }] });
  };
}

let shared: RecurringStore | null = null;
export function recurringStore(): RecurringStore {
  shared ??= new RecurringStore(recurringDataPath());
  return shared;
}

function latestRevision(tenant: Tenant, reportId: string): StudioRevision {
  const report = readDecision(tenant.id).studioReports?.find((r) => r.id === reportId);
  const last = report?.revisions.at(-1);
  if (!last) throw fail(404, "RECURRING_REPORT_NOT_FOUND");
  return readStudioForTenant(tenant, reportId, last.revision);
}

function resolveWhiteLabel(schedule: Pick<RecurringSchedule, "whiteLabel" | "brandName" | "brandTagline" | "accentColor">, revision: StudioRevision, tenant: Tenant): { brand: WhiteLabelBrand | null; whiteLabel: boolean } {
  if (!schedule.whiteLabel) return { brand: revision.template.brand, whiteLabel: Boolean(revision.template.brand) };
  const name = schedule.brandName || tenant.branding?.displayName || revision.template.brand?.name || tenant.name;
  const accent = schedule.accentColor || (/^#[0-9a-fA-F]{6}$/.test(tenant.branding?.primaryColor ?? "") ? tenant.branding.primaryColor! : null) || revision.template.brand?.accentColor || null;
  const parsed = parseBrand({ name: name.slice(0, 60), tagline: schedule.brandTagline || null, accentColor: accent });
  // A white-label report never falls back to the house identity: when the name
  // cannot be parsed, keep the tenant name stripped to safe characters.
  const brand = parsed ?? { name: (tenant.name.replace(/[^\p{L}\p{N} .,&'’-]/gu, " ").trim() || "Rapport").slice(0, 60), tagline: null, accentColor: null };
  return { brand: { ...brand, tagline: schedule.brandTagline || brand.tagline || "" } as WhiteLabelBrand, whiteLabel: true };
}

export interface RenderedReport { content: Buffer; format: "html" | "pdf"; revision: StudioRevision; digest: string; brandName: string | null; whiteLabel: boolean; freshness: RecurringRun["freshness"] }

export async function renderScheduledReport(tenant: Tenant, schedule: Pick<RecurringSchedule, "reportId" | "format" | "whiteLabel" | "brandName" | "brandTagline" | "accentColor" | "footer">): Promise<RenderedReport> {
  const revision = latestRevision(tenant, schedule.reportId);
  const { brand, whiteLabel } = resolveWhiteLabel(schedule, revision, tenant);
  const snapshot = reportSnapshot(schedule.reportId, { ...revision, template: { ...revision.template, brand } });
  const presentation = { hideHouseMark: whiteLabel, footer: schedule.footer || null };
  const out = await renderStudio(snapshot, schedule.format, presentation);
  const content = schedule.format === "pdf" ? (out as Buffer) : Buffer.from((out as { content: string }).content, "utf8");
  return {
    content, format: schedule.format, revision, digest: snapshot.contentDigest, brandName: whiteLabel ? brand?.name ?? null : brand?.name ?? null, whiteLabel,
    freshness: revision.sections.map((s) => ({ module: s.module, status: s.status, scope: s.scope })),
  };
}

function publicSchedule(s: RecurringSchedule, admin: boolean, env = process.env) {
  const recipients = admin ? openRecipients(s.recipientsSealed, env) : [];
  return {
    id: s.id, revision: s.revision, name: s.name, reportId: s.reportId, format: s.format, frequency: s.frequency, timezone: s.timezone,
    time: `${String(s.hour).padStart(2, "0")}:${String(s.minute).padStart(2, "0")}`, weekday: s.weekday, dayOfMonth: s.dayOfMonth,
    whiteLabel: s.whiteLabel, brand: s.whiteLabel ? { name: s.brandName, tagline: s.brandTagline, accentColor: s.accentColor } : null, footer: s.footer,
    recipientCount: s.recipientDigests.length, recipients: admin ? recipients : undefined,
    unsubscribedCount: s.unsubscribed.length, status: s.status, nextRunAt: s.nextRunAt, lastRunAt: s.lastRunAt, createdAt: s.createdAt, updatedAt: s.updatedAt,
  };
}

function publicRun(r: RecurringRun, store: RecurringStore) {
  return { ...r, tenantId: undefined, runKey: undefined, artifactAvailable: Boolean(store.artifact(r.tenantId, r.id)) };
}

function capabilities(env = process.env) {
  return {
    schedulerEnabled: recurringReportsEnabled(env),
    smtpConfigured: smtpSettings(env) !== null,
    recipientStorageReady: recipientSealingAvailable(env),
    agencySharingEnabled: env.AGENCY_SHARE_ENABLED === "true",
  };
}

function parseSchedule(body: unknown) {
  const input = scheduleInput.parse(body);
  const timezone = parseTimezone(input.timezone);
  if (!timezone) throw fail(400, "RECURRING_INVALID_TIMEZONE");
  if (input.frequency === "monthly" ? !input.dayOfMonth : !input.weekday) throw fail(400, "RECURRING_INVALID_CADENCE");
  const recipients: string[] = [];
  for (const raw of input.recipients) {
    const email = normaliseReportEmail(raw);
    if (!email) throw fail(400, "RECURRING_INVALID_RECIPIENT");
    if (!recipients.includes(email)) recipients.push(email);
  }
  let brand: WhiteLabelBrand | null = null;
  if (input.whiteLabel && input.brand) {
    brand = parseBrand({ name: input.brand.name, tagline: input.brand.tagline || null, accentColor: input.brand.accentColor || null });
    if (!brand) throw fail(400, "INVALID_REPORT_BRAND");
  }
  const [hour, minute] = input.time.split(":").map(Number);
  return { input, timezone, recipients, brand, hour, minute };
}

export function listRecurring(ctx: HandlerContext, store = recurringStore()) {
  const who = decisionPrincipal(ctx);
  z.object({}).strict().parse(ctx.body ?? {});
  const fp = new Set((readDecision(who.tenant.id).studioReports ?? []).map((r) => r.id));
  return {
    editable: who.admin, capabilities: capabilities(),
    schedules: store.list(who.tenant.id).map((s) => ({ ...publicSchedule(s, who.admin), reportAvailable: fp.has(s.reportId) })),
    runs: store.runs(who.tenant.id, undefined, 50).map((r) => publicRun(r, store)),
  };
}

export function saveRecurring(ctx: HandlerContext, store = recurringStore(), now = Date.now()) {
  const who = decisionPrincipal(ctx, true);
  const { input, timezone, recipients, brand, hour, minute } = parseSchedule(ctx.body);
  latestRevision(who.tenant, input.reportId);
  if (recipients.length && !recipientSealingAvailable()) throw fail(503, "RECURRING_SECRET_UNAVAILABLE");
  const stamp = new Date(now).toISOString();
  const cadence = { frequency: input.frequency, timezone, hour, minute, weekday: input.frequency === "monthly" ? null : input.weekday ?? null, dayOfMonth: input.frequency === "monthly" ? input.dayOfMonth ?? null : null };
  if (!input.id) {
    if (input.revision !== 0) throw fail(409, "DECISION_CHANGED");
    if (store.count(who.tenant.id) >= MAX_SCHEDULES) throw fail(409, "RECURRING_CAPACITY");
    const digests = recipients.map((e) => recipientDigest(who.tenant.id, e));
    const s: RecurringSchedule = {
      id: crypto.randomUUID(), tenantId: who.tenant.id, revision: 1, name: input.name, reportId: input.reportId, format: input.format, ...cadence, anchorAt: stamp,
      whiteLabel: input.whiteLabel, brandName: brand?.name ?? null, brandTagline: input.whiteLabel ? brand?.tagline ?? null : null, accentColor: brand?.accentColor ?? null, footer: input.footer || null,
      recipientsSealed: sealRecipients(recipients), recipientDigests: digests, unsubscribed: [], status: "active",
      nextRunAt: nextOccurrence({ ...cadence, anchorAt: stamp }, now), lastRunAt: null, createdBy: who.actor, createdAt: stamp, updatedAt: stamp,
    };
    store.insert(s);
    return { schedule: publicSchedule(s, true) };
  }
  const existing = store.get(who.tenant.id, input.id);
  if (!existing) throw fail(404, "RECURRING_NOT_FOUND");
  if (existing.revision !== input.revision) throw fail(409, "DECISION_CHANGED");
  const digests = recipients.map((e) => recipientDigest(who.tenant.id, e));
  const cadenceChanged = existing.frequency !== cadence.frequency || existing.timezone !== timezone || existing.hour !== hour || existing.minute !== minute || existing.weekday !== cadence.weekday || existing.dayOfMonth !== cadence.dayOfMonth;
  const anchorAt = cadenceChanged ? stamp : existing.anchorAt;
  const next: RecurringSchedule = {
    ...existing, revision: existing.revision + 1, name: input.name, reportId: input.reportId, format: input.format, ...cadence, anchorAt,
    whiteLabel: input.whiteLabel, brandName: brand?.name ?? null, brandTagline: input.whiteLabel ? brand?.tagline ?? null : null, accentColor: brand?.accentColor ?? null, footer: input.footer || null,
    recipientsSealed: sealRecipients(recipients), recipientDigests: digests, unsubscribed: existing.unsubscribed.filter((d) => digests.includes(d)),
    nextRunAt: existing.status === "active" ? nextOccurrence({ ...cadence, anchorAt }, now) : null, updatedAt: stamp,
  };
  if (!store.update(next, existing.revision)) throw fail(409, "DECISION_CHANGED");
  return { schedule: publicSchedule(next, true) };
}

export function setRecurringStatus(ctx: HandlerContext, status: "active" | "paused", store = recurringStore(), now = Date.now()) {
  const who = decisionPrincipal(ctx, true);
  const input = z.object({ id, revision: z.number().int().positive() }).strict().parse(ctx.body);
  const existing = store.get(who.tenant.id, input.id);
  if (!existing) throw fail(404, "RECURRING_NOT_FOUND");
  if (existing.revision !== input.revision) throw fail(409, "DECISION_CHANGED");
  const next = { ...existing, revision: existing.revision + 1, status, nextRunAt: status === "active" ? nextOccurrence(existing, now) : null, updatedAt: new Date(now).toISOString() };
  if (!store.update(next, existing.revision)) throw fail(409, "DECISION_CHANGED");
  return { schedule: publicSchedule(next, true) };
}

export function deleteRecurring(ctx: HandlerContext, store = recurringStore()) {
  const who = decisionPrincipal(ctx, true);
  const input = z.object({ id, revision: z.number().int().positive(), confirmed: z.literal(true) }).strict().parse(ctx.body);
  const existing = store.get(who.tenant.id, input.id);
  if (!existing) throw fail(404, "RECURRING_NOT_FOUND");
  if (existing.revision !== input.revision) throw fail(409, "DECISION_CHANGED");
  store.delete(who.tenant.id, input.id);
  return { deleted: input.id };
}

export async function previewRecurring(ctx: HandlerContext) {
  const who = decisionPrincipal(ctx);
  const input = z.object({
    reportId: id, format: z.enum(["html", "pdf"]).default("html"), whiteLabel: z.boolean().default(false),
    brand: z.object({ name: z.string().max(60), tagline: z.string().max(140).nullable().optional(), accentColor: z.string().max(7).nullable().optional() }).strict().nullable().optional(),
    footer: cleanText(200).nullable().optional(),
  }).strict().parse(ctx.body);
  let brand: WhiteLabelBrand | null = null;
  if (input.whiteLabel && input.brand?.name) { brand = parseBrand({ name: input.brand.name, tagline: input.brand.tagline || null, accentColor: input.brand.accentColor || null }); if (!brand) throw fail(400, "INVALID_REPORT_BRAND"); }
  const rendered = await renderScheduledReport(who.tenant, { reportId: input.reportId, format: input.format, whiteLabel: input.whiteLabel, brandName: brand?.name ?? null, brandTagline: input.whiteLabel ? brand?.tagline ?? null : null, accentColor: brand?.accentColor ?? null, footer: input.footer || null });
  if (input.format === "pdf") return rendered.content;
  return { format: "html", content: rendered.content.toString("utf8"), revision: rendered.revision.revision, digest: rendered.digest, whiteLabel: rendered.whiteLabel, brandName: rendered.brandName };
}

export function downloadRecurringRun(ctx: HandlerContext, store = recurringStore()) {
  const who = decisionPrincipal(ctx);
  const input = z.object({ id }).strict().parse(ctx.body);
  const run = store.getRun(who.tenant.id, input.id);
  const content = run ? store.artifact(who.tenant.id, run.id) : undefined;
  if (!run || !content) throw fail(404, "RECURRING_ARTIFACT_NOT_FOUND");
  if (run.format === "pdf") return content;
  return { format: "html", content: content.toString("utf8") };
}

export function historyRecurring(ctx: HandlerContext, store = recurringStore()) {
  const who = decisionPrincipal(ctx);
  const input = z.object({ scheduleId: id.optional(), limit: z.number().int().min(1).max(100).optional() }).strict().parse(ctx.body ?? {});
  if (input.scheduleId && !store.get(who.tenant.id, input.scheduleId)) throw fail(404, "RECURRING_NOT_FOUND");
  return { runs: store.runs(who.tenant.id, input.scheduleId, input.limit ?? 50).map((r) => publicRun(r, store)) };
}

function freshnessText(run: Pick<RecurringRun, "freshness" | "sourceRevisionAt" | "reportRevision">, fr: boolean) {
  const lines = run.freshness.map((f) => `- ${f.module}: ${f.status === "available" ? (fr ? "données disponibles" : "data available") : (fr ? "source indisponible" : "source unavailable")}${f.scope ? ` · ${f.scope}` : ""}`);
  return (fr ? `Version ${run.reportRevision} du rapport, enregistrée le ${run.sourceRevisionAt ?? "—"}. Fraîcheur des sources :` : `Report version ${run.reportRevision}, saved on ${run.sourceRevisionAt ?? "—"}. Source freshness:`) + "\n" + lines.join("\n");
}

export interface RunDeps { store?: RecurringStore; send?: DeliverySender | null; env?: NodeJS.ProcessEnv; tenants?: Pick<TenantStore, "get"> }

/** Execute one run. The run key makes scheduled occurrences idempotent. */
export async function executeRun(tenant: Tenant, schedule: RecurringSchedule, trigger: RecurringRun["trigger"], scheduledFor: string | null, deps: RunDeps = {}, attempt = 1): Promise<RecurringRun | null> {
  const store = deps.store ?? recurringStore();
  const env = deps.env ?? process.env;
  const runKey = trigger === "schedule" ? `${schedule.id}:${scheduledFor}` : `${schedule.id}:${trigger}:${crypto.randomUUID()}`;
  const runId = store.claimRun({
    tenantId: tenant.id, scheduleId: schedule.id, runKey, trigger, status: "generated", attempt, scheduledFor, startedAt: new Date().toISOString(), finishedAt: null,
    reportId: schedule.reportId, reportRevision: null, sourceRevisionAt: null, digest: null, format: schedule.format, whiteLabel: schedule.whiteLabel, brandName: null,
    recipientsTotal: 0, delivered: 0, failed: 0, skippedUnsubscribed: 0, error: null, freshness: [],
  });
  if (!runId) return null;
  let rendered: RenderedReport;
  try {
    rendered = await renderScheduledReport(tenant, schedule);
    store.saveArtifact(tenant.id, runId, rendered.content);
  } catch (error) {
    store.finishRun(runId, { status: "failed", finishedAt: new Date().toISOString(), error: String((error as Error).message || "render_failed").slice(0, 120) });
    return store.runById(runId)!;
  }
  const base = { reportRevision: rendered.revision.revision, sourceRevisionAt: rendered.revision.createdAt, digest: rendered.digest, freshness: rendered.freshness, whiteLabel: rendered.whiteLabel, brandName: rendered.brandName };
  const recipients = openRecipients(schedule.recipientsSealed, env);
  const active = recipients.filter((email) => { try { return !schedule.unsubscribed.includes(recipientDigest(tenant.id, email, env)); } catch { return true; } });
  const skipped = recipients.length - active.length;
  if (!active.length) {
    store.finishRun(runId, { ...base, status: "generated", finishedAt: new Date().toISOString(), recipientsTotal: recipients.length, skippedUnsubscribed: skipped });
    return store.runById(runId)!;
  }
  const settings = smtpSettings(env);
  const send = deps.send === undefined ? (settings ? createRecurringSender(settings) : null) : deps.send;
  if (!send) {
    store.finishRun(runId, { ...base, status: "delivery_unavailable", finishedAt: new Date().toISOString(), recipientsTotal: recipients.length, skippedUnsubscribed: skipped, error: "smtp_unconfigured" });
    return store.runById(runId)!;
  }
  const fr = rendered.revision.template.language === "fr";
  const origin = settings?.publicOrigin ?? "https://gtm.kayroslab.com";
  let delivered = 0, failed = 0;
  for (const email of active) {
    let unsubscribeUrl: string | null = null;
    try { unsubscribeUrl = new URL(`/api/recurring-reports/unsubscribe?token=${encodeURIComponent(unsubscribeToken(tenant.id, schedule.id, recipientDigest(tenant.id, email, env), env))}`, origin).href; } catch { unsubscribeUrl = null; }
    const sender = rendered.whiteLabel && rendered.brandName ? rendered.brandName : "GTM Growth";
    const subject = fr ? `${sender} - votre rapport « ${schedule.name} »` : `${sender} - your report "${schedule.name}"`;
    const text = (fr
      ? `Bonjour,\n\nVeuillez trouver ci-joint le rapport « ${schedule.name} ».\n\n${freshnessText({ freshness: rendered.freshness, sourceRevisionAt: rendered.revision.createdAt, reportRevision: rendered.revision.revision }, true)}\n\n`
      : `Hello,\n\nPlease find attached the report "${schedule.name}".\n\n${freshnessText({ freshness: rendered.freshness, sourceRevisionAt: rendered.revision.createdAt, reportRevision: rendered.revision.revision }, false)}\n\n`)
      + (unsubscribeUrl ? (fr ? `Pour ne plus recevoir ces rapports : ${unsubscribeUrl}` : `To stop receiving these reports: ${unsubscribeUrl}`) : "");
    try {
      await send({ to: email, subject, text, filename: `rapport-v${rendered.revision.revision}.${schedule.format}`, content: rendered.content, contentType: schedule.format === "pdf" ? "application/pdf" : "text/html", unsubscribeUrl });
      delivered++;
    } catch { failed++; }
  }
  const status: RecurringRun["status"] = failed === 0 ? "delivered" : delivered > 0 ? "partial" : "failed";
  store.finishRun(runId, { ...base, status, finishedAt: new Date().toISOString(), recipientsTotal: recipients.length, delivered, failed, skippedUnsubscribed: skipped, error: failed ? "delivery_failed" : null });
  return store.runById(runId)!;
}

export async function sendNowRecurring(ctx: HandlerContext, deps: RunDeps = {}) {
  const who = decisionPrincipal(ctx, true);
  const input = z.object({ id, confirmed: z.literal(true) }).strict().parse(ctx.body);
  const store = deps.store ?? recurringStore();
  const schedule = store.get(who.tenant.id, input.id);
  if (!schedule) throw fail(404, "RECURRING_NOT_FOUND");
  const run = await executeRun(who.tenant, schedule, "manual", null, { ...deps, store });
  return { run: run ? publicRun(run, store) : null };
}

export async function retryRecurringRun(ctx: HandlerContext, deps: RunDeps = {}) {
  const who = decisionPrincipal(ctx, true);
  const input = z.object({ id, confirmed: z.literal(true) }).strict().parse(ctx.body);
  const store = deps.store ?? recurringStore();
  const previous = store.getRun(who.tenant.id, input.id);
  if (!previous) throw fail(404, "RECURRING_NOT_FOUND");
  if (!["failed", "partial", "delivery_unavailable"].includes(previous.status)) throw fail(409, "RECURRING_NOT_RETRYABLE");
  if (previous.attempt >= MAX_ATTEMPTS) throw fail(409, "RECURRING_RETRY_LIMIT");
  const schedule = store.get(who.tenant.id, previous.scheduleId);
  if (!schedule) throw fail(404, "RECURRING_NOT_FOUND");
  const run = await executeRun(who.tenant, schedule, "retry", previous.scheduledFor, { ...deps, store }, previous.attempt + 1);
  return { run: run ? publicRun(run, store) : null };
}

/** One scheduler tick: claim due occurrences, advance next run first (idempotent), execute. */
export async function runDueSchedules(deps: RunDeps & { now?: number } = {}): Promise<number> {
  const env = deps.env ?? process.env;
  if (!recurringReportsEnabled(env)) return 0;
  const store = deps.store ?? recurringStore();
  const tenants = deps.tenants ?? new TenantStore();
  const now = deps.now ?? Date.now();
  let count = 0;
  for (const schedule of store.due(new Date(now).toISOString())) {
    const scheduledFor = schedule.nextRunAt!;
    let next: string | null = null;
    try { next = nextOccurrence(schedule, Math.max(now, Date.parse(scheduledFor))); } catch { next = null; }
    store.advance(schedule.tenantId, schedule.id, next, new Date(now).toISOString());
    const tenant = tenants.get(schedule.tenantId);
    if (!tenant || tenant.status !== "active") continue;
    const fresh = store.get(schedule.tenantId, schedule.id)!;
    await executeRun(tenant, { ...fresh, unsubscribed: schedule.unsubscribed }, "schedule", scheduledFor, { ...deps, store });
    count++;
  }
  return count;
}

export function startRecurringScheduler(deps: RunDeps & { intervalMs?: number } = {}): NodeJS.Timeout | null {
  if (!recurringReportsEnabled(deps.env ?? process.env)) return null;
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    runDueSchedules(deps).catch(() => undefined).finally(() => { running = false; });
  }, deps.intervalMs ?? 60_000);
  timer.unref();
  return timer;
}

/** Route table used by the console router; tests may inject a store and sender. */
export const recurringReportRoutes: ConsoleRoute[] = recurringRoutes();
export function recurringRoutes(deps: RunDeps = {}): ConsoleRoute[] {
  const store = () => deps.store ?? recurringStore();
  return [
    { path: "/decision/recurring-reports/list", needsUrl: false, handler: async (ctx) => listRecurring(ctx, store()) },
    { path: "/decision/recurring-reports/save", needsUrl: false, adminOnly: true, handler: async (ctx) => saveRecurring(ctx, store()) },
    { path: "/decision/recurring-reports/pause", needsUrl: false, adminOnly: true, handler: async (ctx) => setRecurringStatus(ctx, "paused", store()) },
    { path: "/decision/recurring-reports/resume", needsUrl: false, adminOnly: true, handler: async (ctx) => setRecurringStatus(ctx, "active", store()) },
    { path: "/decision/recurring-reports/delete", needsUrl: false, adminOnly: true, handler: async (ctx) => deleteRecurring(ctx, store()) },
    { path: "/decision/recurring-reports/preview", needsUrl: false, handler: async (ctx) => previewRecurring(ctx) },
    { path: "/decision/recurring-reports/send-now", needsUrl: false, adminOnly: true, handler: async (ctx) => sendNowRecurring(ctx, { ...deps, store: store() }) },
    { path: "/decision/recurring-reports/retry", needsUrl: false, adminOnly: true, handler: async (ctx) => retryRecurringRun(ctx, { ...deps, store: store() }) },
    { path: "/decision/recurring-reports/history", needsUrl: false, handler: async (ctx) => historyRecurring(ctx, store()) },
    { path: "/decision/recurring-reports/download", needsUrl: false, handler: async (ctx) => downloadRecurringRun(ctx, store()) },
  ];
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** Public self-service unsubscribe: GET shows a confirmation form, POST withdraws. */
export function mountRecurringUnsubscribe(app: Express, deps: RunDeps = {}): void {
  const hits = new Map<string, number[]>();
  const page = (lang: "fr" | "en", body: string) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${lang === "fr" ? "Désinscription" : "Unsubscribe"}</title></head><body><main>${body}</main></body></html>`;
  const handle = (commit: boolean) => (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'none'; form-action 'self'");
    const ip = req.ip ?? "?", now = Date.now();
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000); recent.push(now); hits.set(ip, recent);
    if (recent.length > 30) return res.status(429).type("text/plain").send("Too many requests");
    const lang: "fr" | "en" = String(req.query.lang ?? "") === "en" ? "en" : "fr";
    const token = String((commit ? (req.body as { token?: unknown })?.token : req.query.token) ?? "");
    const parsed = readUnsubscribeToken(token, deps.env ?? process.env);
    const store = deps.store ?? recurringStore();
    const schedule = parsed ? store.get(parsed.tenantId, parsed.scheduleId) : undefined;
    if (!parsed || !schedule) return res.status(404).type("html").send(page(lang, `<p>${lang === "fr" ? "Ce lien de désinscription n'est pas valide." : "This unsubscribe link is not valid."}</p>`));
    if (!commit) {
      return res.type("html").send(page(lang, `<h1>${lang === "fr" ? "Ne plus recevoir ces rapports" : "Stop receiving these reports"}</h1><form method="post" action="/api/recurring-reports/unsubscribe?lang=${lang}"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">${lang === "fr" ? "Confirmer la désinscription" : "Confirm unsubscribe"}</button></form>`));
    }
    if (!schedule.unsubscribed.includes(parsed.digest)) store.setUnsubscribed(parsed.tenantId, parsed.scheduleId, [...schedule.unsubscribed, parsed.digest]);
    return res.type("html").send(page(lang, `<p>${lang === "fr" ? "Votre désinscription est enregistrée. Vous ne recevrez plus ce rapport récurrent." : "Your unsubscribe request is recorded. You will no longer receive this recurring report."}</p>`));
  };
  app.get("/api/recurring-reports/unsubscribe", handle(false));
  app.post("/api/recurring-reports/unsubscribe", (req, res, next) => next(), handle(true));
}
