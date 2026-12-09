import { capturePublicDetails } from "../freeread/report360.js";
import type { Express, Request, Response } from "express";
import { checkTarget, publicClientIp } from "../http/public-api.js";
import type { AuditStore } from "../audit-jobs/store.js";
import { runFreeRead } from "../freeread/index.js";
import { fetchPublicPage } from "../http/public-fetch.js";
import { auditFileStem, invitationWorkspaceUrl } from "../report/identity.js";
import { reportQr } from "../report/action-appendix.js";
import { renderActionPlanMarkdown, renderReportMarkdown, renderReportPdf } from "./export.js";
import { archivedSampleActionMarkdown, archivedSampleIdentity, archivedSamplePdf, openDpeSample } from "./archive.js";
import { isArchivedSample, ReportAccessService, ReportAccessError, type MailSender, type ReportReader, type ReportLanguage } from "./service.js";
import { parseBrand, brandSlug } from "./brand.js";
import { parseFollowUpChoice } from "./follow-ups.js";
import { createSmtpSender, smtpSettings } from "./mailer.js";

const COOKIE = "gtm_report_session";
const MAX_JSON_LENGTH = 2_048;

export interface ReportAccessDependencies {
  service?: ReportAccessService;
  send?: MailSender;
  reader?: ReportReader;
  publicOrigin?: string;
  validateUrl?: typeof checkTarget;
  audits?: AuditStore;
}

function cookieToken(req: Request): string | null {
  for (const part of (req.headers.cookie || "").split(";")) {
    const pair = part.trim();
    if (pair.startsWith(`${COOKIE}=`)) return pair.slice(COOKIE.length + 1);
  }
  return null;
}
function apiError(res: Response, error: unknown): Response {
  if (error instanceof ReportAccessError) return res.status(error.status).json({ error: error.code });
  // Do not expose raw mail, database, target URL or dependency failures.
  return res.status(502).json({ error: "report_unavailable" });
}

export function mountReportAccessApi(app: Express, deps: ReportAccessDependencies = {}) {
  const settings = smtpSettings();
  const configured = process.env.REPORT_ACCESS_ENABLED === "true" && (process.env.REPORT_ACCESS_SECRET || "").length >= 32 && Boolean(settings);
  const service = deps.service ?? (configured ? new ReportAccessService({
    dbPath: process.env.REPORT_ACCESS_DB_PATH || "data/report-access.sqlite3",
    secret: process.env.REPORT_ACCESS_SECRET!,
  }) : null);
  const sender = deps.send ?? (configured && settings ? createSmtpSender(settings) : null);
  const reader = deps.reader ?? (async (url: string) => {
    const result = await runFreeRead({ url, timeoutMs: 12_000, fetcher: fetchPublicPage });
    if (result.httpStatus < 200 || result.httpStatus >= 400) throw new ReportAccessError(502, "report_unavailable");
    return result.report360;
  });
  const origin = deps.publicOrigin || settings?.publicOrigin || "https://gtm.kayroslab.com";
  const available = Boolean(service && sender);

  app.use("/api/report-access", (_req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  app.get("/api/report-access/status", (_req, res) => res.json({ enabled: available }));

  const sameOrigin = (req: Request, res: Response): boolean => {
    const from = req.get("Origin");
    if (from && from !== origin) { res.status(403).json({ error: "origin_not_allowed" }); return false; }
    return true;
  };

  app.post("/api/report-access/invite", async (req, res) => {
    if (!available || !service || !sender) return res.status(503).json({ error: "mail_not_configured" });
    if (!sameOrigin(req, res)) return;
    if (JSON.stringify(req.body || {}).length > MAX_JSON_LENGTH) return res.status(413).json({ error: "payload_too_large" });
    const body = req.body || {};
    const sample = body.sample === "opendpe";
    if (body.sample !== undefined && (!sample || body.url !== undefined || body.auditId !== undefined || body.snapshotRef !== undefined || body.brand != null || body.followUp != null)) return res.status(400).json({ error: "invalid_sample" });
    if ((!sample && typeof body.url !== "string") || typeof body.email !== "string" || !["fr", "en"].includes(body.language)) return res.status(400).json({ error: "invalid_request" });
    if (body.snapshotRef !== undefined && (typeof body.snapshotRef !== "string" || !/^[0-9a-f]{64}$/.test(body.snapshotRef) || body.auditId !== undefined))
      return res.status(400).json({ error: "invalid_snapshot" });
    const brand = body.brand == null ? null : parseBrand(body.brand);
    if (body.brand != null && !brand) return res.status(400).json({ error: "invalid_brand" });
    const followUp = parseFollowUpChoice(body.followUp);
    if (followUp === null) return res.status(400).json({ error: "invalid_follow_up" });
    // Saved snapshots already carry the server-observed URL. Only a fresh read needs DNS.
    const checked = sample || body.snapshotRef || body.auditId !== undefined
      ? { ok: true, url: sample ? openDpeSample.sourceUrl : String(body.url) }
      : await (deps.validateUrl ?? checkTarget)(body.url);
    if (!checked.ok || !checked.url) return res.status(400).json({ error: "invalid_url" });
    try {
      const snapshotReader: ReportReader = body.auditId !== undefined ? async () => {
        if (!deps.audits) throw new ReportAccessError(503, "audit_jobs_disabled");
        const job = await deps.audits.authorised(body.auditId, body.auditToken);
        if (job.status !== "completed" || !job.result) throw new ReportAccessError(409, "audit_not_ready");
        const result = job.result;
        if (body.url !== result.report360.sourceUrl && body.url !== job.url) throw new ReportAccessError(400, "invalid_snapshot");
        if (result.report360.publicDetails || !result.tables || !result.evidence) return result.report360;
        return { ...result.report360, publicDetails: capturePublicDetails(result) };
      } : body.snapshotRef ? async url => service.readSnapshot(body.snapshotRef, url) : reader;
      const result = await service.invite({ email: body.email, url: checked.url, language: body.language as ReportLanguage,
        ip: publicClientIp(req), requestKey: req.get("Idempotency-Key"), snapshotId: sample ? "archive:opendpe" : typeof body.auditId === "string" ? body.auditId : body.snapshotRef, brand, followUp }, sample ? async () => openDpeSample : snapshotReader, sender);
      return res.status(201).json({ ok: true, id: result.id, expiresIn: result.expiresIn });
    } catch (error) { return apiError(res, error); }
  });

  app.post("/api/report-access/request-code", async (req, res) => {
    if (!available || !service || !sender) return res.status(503).json({ error: "mail_not_configured" });
    if (!sameOrigin(req, res)) return;
    if (JSON.stringify(req.body || {}).length > MAX_JSON_LENGTH) return res.status(413).json({ error: "payload_too_large" });
    try {
      await service.renewCode({ id: req.body?.id, email: req.body?.email, ip: publicClientIp(req) }, sender);
      return res.status(202).json({ ok: true });
    } catch (error) { return apiError(res, error); }
  });

  app.post("/api/report-access/verify", (req, res) => {
    if (!available || !service) return res.status(503).json({ error: "mail_not_configured" });
    if (!sameOrigin(req, res)) return;
    if (JSON.stringify(req.body || {}).length > MAX_JSON_LENGTH) return res.status(413).json({ error: "payload_too_large" });
    try {
      const result = service.verify(req.body || {});
      res.cookie(COOKIE, result.token, {
        httpOnly: true, secure: origin.startsWith("https:"), sameSite: "strict", path: "/api/report-access",
        maxAge: result.expiresIn * 1000,
      });
      return res.json({ ok: true, expiresIn: result.expiresIn });
    } catch (error) { return apiError(res, error); }
  });

  app.post("/api/report-access/resend", async (req, res) => {
    if (!available || !service || !sender) return res.status(503).json({ error: "mail_not_configured" });
    if (!sameOrigin(req, res)) return;
    if (JSON.stringify(req.body || {}).length > MAX_JSON_LENGTH) return res.status(413).json({ error: "payload_too_large" });
    try {
      const result = await service.resend(req.body || {}, sender);
      return res.json({ ok: true, id: result.id, expiresIn: result.expiresIn });
    } catch (error) { return apiError(res, error); }
  });

  const authorised = (req: Request, res: Response, includeEvidence = false) => {
    if (!available || !service) { res.status(503).json({ error: "mail_not_configured" }); return null; }
    try { return service.authorisedReport(req.query.id, cookieToken(req), includeEvidence); }
    catch (error) { apiError(res, error); return null; }
  };
  app.get("/api/report-access/report", (req, res) => {
    const result = authorised(req, res, true);
    if (!result) return;
    const language = req.query.lang ?? result.language;
    if (language !== "fr" && language !== "en") return res.status(400).json({ error: "invalid_language" });
    const workspaceUrl = invitationWorkspaceUrl(origin, String(req.query.id), language);
    const workspace = { workspaceUrl, workspaceQr: reportQr(workspaceUrl).createDataURL(4) };
    if (isArchivedSample(result.report)) return res.json({ ...workspace, sample: result.report.sample, language });
    res.json({ ...workspace, report360: result.report, language, brand: result.brand, visibilityEvidence: result.visibilityEvidence });
  });
  // J+14/J+28 scheduled plan for a verified session: milestones and dispatch
  // state only; the recipient address itself never leaves the store.
  app.get("/api/report-access/follow-ups", (req, res) => {
    if (!available || !service) return res.status(503).json({ error: "mail_not_configured" });
    if (!sameOrigin(req, res)) return;
    try { return res.json(service.authorisedFollowUps(req.query.id, cookieToken(req))); }
    catch (error) { return apiError(res, error); }
  });
  app.get("/api/report-access/download", async (req, res) => {
    const result = authorised(req, res);
    if (!result) return;
    const format = req.query.format;
    if (format !== "md" && format !== "actions-md" && format !== "pdf") return res.status(400).json({ error: "invalid_format" });
    const language = req.query.lang ?? result.language;
    if (language !== "fr" && language !== "en") return res.status(400).json({ error: "invalid_language" });
    const workspaceUrl = invitationWorkspaceUrl(origin, String(req.query.id), language);
    try {
      const archive = isArchivedSample(result.report);
      if (archive && format === "md") return res.status(400).json({ error: "invalid_format" });
      const identity = isArchivedSample(result.report) ? await archivedSampleIdentity() : result.report;
      const stem = auditFileStem(identity.sourceUrl, identity.observedAt, archive ? "en" : language);
      const label = result.brand ? brandSlug(result.brand.name) : "gtm-growth";
      const type = format === "actions-md" ? "actions" : archive ? "geo" : "report-360";
      const extension = format === "pdf" ? "pdf" : "md";
      const name = `${label}-${stem}-${type}-${archive ? "en" : language}.${extension}`;
      let content: string | Buffer;
      if (isArchivedSample(result.report)) {
        content = format === "pdf" ? await archivedSamplePdf(workspaceUrl) : await archivedSampleActionMarkdown();
      } else if (format === "pdf") {
        content = await renderReportPdf(result.report, language, { brand: result.brand, workspaceUrl });
      } else {
        content = format === "actions-md" ? renderActionPlanMarkdown(result.report, language)
          : renderReportMarkdown(result.report, language, { brand: result.brand });
      }
      const disposition = format === "pdf" && req.query.disposition === "inline" ? "inline" : "attachment";
      res.setHeader("Content-Disposition", `${disposition}; filename="${name}"`);
      return res.type(format === "pdf" ? "application/pdf" : "text/markdown; charset=utf-8").send(content);
    } catch { return res.status(500).json({ error: "export_unavailable" }); }
  });
  return available ? service : null;
}
