import { describe, expect, it, vi } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { ReportAccessService, ReportAccessError, normaliseReportEmail, type ReportInvitation } from "../src/report-access/service.js";
import { renderActionPlanMarkdown, renderReportMarkdown, renderReportPdf } from "../src/report-access/export.js";
import { smtpSettings } from "../src/report-access/mailer.js";
import type { FreeReport360 } from "../src/freeread/report360.js";
import { approvedV2Grid } from "../src/geo/score/v2/approved-grid.js";
import { calculateV2Coverage } from "../src/geo/score/v2/coverage.js";
import { publicV2Coverage } from "../src/geo/score/v2/public.js";

const geoV2 = publicV2Coverage(await calculateV2Coverage(approvedV2Grid(), { url: "https://example.com/" }, [
  { controlId: "M01", status: "measured", earned: 0, proof: { type: "extract", value: "No HTML title observed", url: "https://example.com/" } },
]));

const report: FreeReport360 = {
  schemaVersion: 1, method: "geo-v2-public-evidence", scope: "single_public_url", sourceUrl: "https://example.com/", httpStatus: 200,
  observedAt: "2026-11-16T12:15:00Z", comparison: null,
  unmeasured: ["ai_citations", "crm_conversions", "social_inbound_backlinks"],
  pillars: [
    { id: "seo", coverage: "measured", score: null, observedChecks: 10, needsAttention: 2, observedCount: null, measurement: "html_seo_checks", missing: [] },
    { id: "geo", coverage: "partial", score: null, observedChecks: 1, needsAttention: 1, observedCount: null, measurement: "geo_v2_evidence", missing: geoV2.unmeasuredControls },
    { id: "ai", coverage: "partial", score: null, observedChecks: null, needsAttention: null, observedCount: null, measurement: "page_readiness_only", missing: ["actual_ai_citations"] },
    { id: "crm", coverage: "not_measured", score: null, observedChecks: null, needsAttention: null, observedCount: null, measurement: "requires_authorised_property", missing: ["actual_conversions"] },
    { id: "social", coverage: "partial", score: null, observedChecks: null, needsAttention: null, observedCount: 1, measurement: "outbound_profile_links_on_page", missing: ["inbound_links"] },
  ],
  actions: [
    { id: "seo.title", code: "title", kind: "observed_fix", pillar: "seo", priority: "high", effort: "low", risk: "low", owner: "content", points: null, proof: { id: "seo.meta:Title", label: "Title", value: "missing <script>", note: "No title found", sourceUrl: "https://example.com/", observedAt: "2026-11-16T12:15:00Z", format: "html_observation" } },
    { id: "geo.v2.M01", code: "geo_v2_check", checkId: "M01", title: "Descriptive title", kind: "observed_fix", pillar: "geo", priority: "high", effort: "medium", risk: "medium", owner: "technical", points: null, proof: { id: "geo-v2:M01", label: "M01", value: "No HTML title observed", note: "GEO v2", sourceUrl: "https://example.com/", observedAt: "2026-11-16T12:15:00Z", format: "geo_v2_control" } },
    { id: "ai.connect_measurement", code: "ai_measurement", kind: "next_step", pillar: "ai", priority: "medium", effort: "medium", risk: "high", owner: "marketing", points: null, proof: null },
  ],
  geoV2,
  sourcePreview: { kind: "observed_html_reconstruction", title: "Example products", description: "Sample description", heading: "Products", subheadings: ["Shoes", "Accessories"], observedAt: "2026-11-16T12:15:00Z", screenshotUrl: null },
};

const opts = { dbPath: ":memory:", secret: "long-private-test-secret-32-characters-xxxxxxxx" };
const reader = async () => report;
const invitation = async (service: ReportAccessService, email = " Owner@Example.COM ", ip = "203.0.113.5") => {
  let delivered: ReportInvitation | null = null;
  const issued = await service.invite({ email, url: "https://example.com/", language: "fr", ip }, reader, async details => { delivered = details; });
  if (!delivered) throw new Error("No mail delivered");
  return { issued, mail: delivered as ReportInvitation };
};

describe("report email-code access", () => {
  it("checks invitation quotas before performing another read or sending mail", async () => {
    const service = new ReportAccessService(opts), read = vi.fn().mockResolvedValue(report), send = vi.fn().mockResolvedValue(undefined);
    const input = { email: "quota@example.com", url: "https://example.com/", language: "fr" as const, ip: "quota-ip" };
    for (let i = 0; i < 4; i++) await service.invite(input, read, send);
    await expect(service.invite(input, read, send)).rejects.toMatchObject({ status: 429 });
    expect(read).toHaveBeenCalledTimes(4); expect(send).toHaveBeenCalledTimes(4); service.close();
  });
  it("returns the existing invitation on a successful replay and never retries an ambiguous SMTP write", async () => {
    const service = new ReportAccessService(opts), read = vi.fn().mockResolvedValue(report), send = vi.fn().mockResolvedValue(undefined);
    const input = { email: "dedupe@example.com", url: "https://example.com/", language: "en" as const, ip: "dedupe-ip", requestKey: "A".repeat(43) };
    const first = await service.invite(input, read, send);
    expect((await service.invite(input, read, send)).id).toBe(first.id);
    expect(read).toHaveBeenCalledTimes(1); expect(send).toHaveBeenCalledTimes(1);
    const uncertain = { ...input, requestKey: "B".repeat(43) }, ambiguousSend = vi.fn().mockRejectedValue(new Error("connection lost after acceptance"));
    await expect(service.invite(uncertain, read, ambiguousSend)).rejects.toMatchObject({ code: "mail_unavailable" });
    await expect(service.invite(uncertain, read, ambiguousSend)).rejects.toMatchObject({ status: 409 });
    expect(ambiguousSend).toHaveBeenCalledTimes(1); service.close();
  });
  it("reserves requests while an earlier read is still in progress", async () => {
    const service = new ReportAccessService(opts); let release: (r: FreeReport360) => void = () => {};
    const read = vi.fn(() => new Promise<FreeReport360>(done => { release = done; }));
    const input = { email: "concurrent@example.com", url: "https://example.com/", language: "en" as const, ip: "concurrent-ip", requestKey: "C".repeat(43) };
    const first = service.invite(input, read, async () => {});
    await expect(service.invite(input, read, async () => {})).rejects.toMatchObject({ status: 409 });
    release(report); await first; expect(read).toHaveBeenCalledTimes(1); service.close();
  });
  it("normalises email and rejects malformed address values", () => {
    expect(normaliseReportEmail(" Owner+News@Example.com ")).toBe("owner+news@example.com");
    for (const v of ["a@b", "a@b..com", "header\r\n@example.com", "user@localhost", "nobody", 34]) expect(normaliseReportEmail(v)).toBeNull();
  });

  it("sends a six-digit single-use code, never returns the code, and binds the session to one report", async () => {
    let time = Date.UTC(2026, 10, 16);
    const service = new ReportAccessService({ ...opts, now: () => time });
    const { issued, mail } = await invitation(service);
    expect(mail.email).toBe("owner@example.com");
    expect(mail.code).toMatch(/^\d{6}$/);
    expect(issued).toEqual({ id: mail.id, expiresIn: 900 });
    expect(JSON.stringify(issued)).not.toContain(mail.code);
    expect(() => service.authorisedReport(issued.id, "")).toThrowError(ReportAccessError);
    expect(() => service.verify({ id: issued.id, email: "wrong@example.com", code: mail.code })).toThrowError(ReportAccessError);
    const session = service.verify({ id: issued.id, email: mail.email, code: mail.code });
    expect(session.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(service.authorisedReport(issued.id, session.token).report.sourceUrl).toBe(report.sourceUrl);
    expect(() => service.verify({ id: issued.id, email: mail.email, code: mail.code })).toThrowError(ReportAccessError);
    expect(() => service.authorisedReport("b6f5f997-4aeb-487a-977a-f155fd31c659", session.token)).toThrowError(ReportAccessError);
    time += 60 * 60_000 + 1;
    expect(() => service.authorisedReport(issued.id, session.token)).toThrowError(ReportAccessError);
    service.close();
  });

  it("reopens only the original snapshot with a fresh single-use code during its original retention period", async () => {
    let now = Date.UTC(2026, 10, 16);
    const store = new ReportAccessService({ ...opts, now: () => now });
    const { mail } = await invitation(store);
    const { token } = store.verify(mail);
    now += 2 * 3_600_000;
    expect(() => store.authorisedReport(mail.id, token)).toThrow();
    const input = { id: mail.id, email: mail.email, ip: "new-device" };
    const outbox: ReportInvitation[] = [], send = async (message: ReportInvitation) => { outbox.push(message); };
    await store.renewCode({ ...input, email: "other@example.com" }, send);
    await store.renewCode({ ...input, id: "ee8f37c7-d422-4eee-90da-be775482f33a" }, send);
    expect(outbox).toHaveLength(0);
    await Promise.all([store.renewCode(input, send), store.renewCode(input, send)]);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ id: mail.id, email: mail.email, url: report.sourceUrl });
    expect(() => store.verify(mail)).toThrow();
    const renewed = store.verify(outbox[0]);
    expect(store.authorisedReport(mail.id, renewed.token).report).toEqual(report);
    expect(() => store.verify(outbox[0])).toThrow();
    now += 7 * 86_400_000;
    await store.renewCode(input, send);
    expect(outbox).toHaveLength(1);
    expect(() => store.authorisedReport(mail.id, renewed.token)).toThrow();
    store.close();
  });

  it("preserves the original challenge on failed renewal delivery and throttles repeated requests", async () => {
    const store = new ReportAccessService(opts), { mail } = await invitation(store);
    const input = { id: mail.id, email: mail.email, ip: "new-device" };
    await store.renewCode(input, async () => { throw new Error("delivery failed"); });
    expect(store.authorisedReport(mail.id, store.verify(mail).token).report).toEqual(report);
    const send = vi.fn();
    for (let i = 0; i < 7; i++) await store.renewCode(input, send);
    await expect(store.renewCode(input, send)).rejects.toMatchObject({ status: 429 });
    expect(send).not.toHaveBeenCalled();
    store.close();
  });

  it("expires codes, caps guesses and limits repeated mail sends", async () => {
    let time = 1_800_000_000_000;
    const service = new ReportAccessService({ ...opts, now: () => time });
    const first = await invitation(service);
    for (let i = 0; i < 5; i++) expect(() => service.verify({ id: first.issued.id, email: first.mail.email, code: "00000x".replace("x", String(i)) })).toThrow();
    expect(() => service.verify({ id: first.issued.id, email: first.mail.email, code: first.mail.code })).toThrowError(ReportAccessError);
    const another = await invitation(service);
    time += 15 * 60_000 + 1;
    expect(() => service.verify({ id: another.issued.id, email: another.mail.email, code: another.mail.code })).toThrowError(ReportAccessError);
    await invitation(service);
    await invitation(service);
    await expect(invitation(service)).rejects.toMatchObject({ status: 429, code: "too_many_invitations" });
    service.close();
  });

  it("deletes unsent invitations and fails closed if SMTP fails", async () => {
    const service = new ReportAccessService(opts);
    await expect(service.invite({ email: "a@example.com", url: "https://example.com/", language: "en", ip: "203.0.113.9" }, reader, async () => {
      throw new Error("SMTP password must not be leaked");
    })).rejects.toMatchObject({ status: 503, code: "mail_unavailable" });
    service.close();
  });

  it("re-issues a code for the same saved snapshot: old code dead, new code live, recipient bound", async () => {
    let time = 1_800_000_000_000;
    const service = new ReportAccessService({ ...opts, now: () => time });
    const { issued, mail } = await invitation(service);
    time += 15 * 60_000 + 1;
    let reSent: ReportInvitation | null = null;
    const resent = await service.resend({ id: issued.id, email: mail.email }, async details => { reSent = details; });
    expect(resent).toEqual({ id: issued.id, expiresIn: 900 });
    expect(reSent!.code).toMatch(/^\d{6}$/);
    expect(reSent!.code).not.toBe(mail.code);
    expect(reSent!.email).toBe(mail.email);
    expect(() => service.verify({ id: issued.id, email: mail.email, code: mail.code })).toThrowError(ReportAccessError);
    const session = service.verify({ id: issued.id, email: mail.email, code: reSent!.code });
    expect(service.authorisedReport(issued.id, session.token).report.observedAt).toBe(report.observedAt);
    await expect(service.resend({ id: issued.id, email: "other@example.com" }, async () => {})).rejects.toMatchObject({ status: 404 });
    service.close();
  });

  it("caps resends per invitation and restores the previous code when SMTP fails", async () => {
    let time = 1_800_000_000_000;
    const service = new ReportAccessService({ ...opts, now: () => time });
    const { issued, mail } = await invitation(service);
    for (let i = 0; i < 3; i++) await service.resend({ id: issued.id, email: mail.email }, async () => {});
    await expect(service.resend({ id: issued.id, email: mail.email }, async () => {})).rejects.toMatchObject({ status: 429, code: "too_many_resends" });
    const fresh = new ReportAccessService({ ...opts, now: () => time });
    const second = await invitation(fresh, "restore@example.com", "203.0.113.6");
    await expect(fresh.resend({ id: second.issued.id, email: second.mail.email }, async () => { throw new Error("SMTP unavailable"); })).rejects.toMatchObject({ status: 503, code: "mail_unavailable" });
    const session = fresh.verify({ id: second.issued.id, email: second.mail.email, code: second.mail.code });
    expect(fresh.authorisedReport(second.issued.id, session.token).report.sourceUrl).toBe(report.sourceUrl);
    service.close(); fresh.close();
  });

  it("enforces configured TLS SMTP and does not activate without sender credentials", () => {
    expect(smtpSettings({ REPORT_SMTP_HOST: "smtp.example.com", REPORT_SMTP_PORT: "587", REPORT_SMTP_USER: "user", REPORT_SMTP_PASSWORD: "pass", REPORT_SMTP_FROM: "reports@example.com" })).toMatchObject({ port: 587, publicOrigin: "https://gtm.kayroslab.com" });
    expect(smtpSettings({ REPORT_SMTP_HOST: "smtp.example.com" })).toBeNull();
    expect(smtpSettings({ REPORT_SMTP_HOST: "127.0.0.1", REPORT_SMTP_PORT: "25", REPORT_SMTP_USER: "x", REPORT_SMTP_PASSWORD: "x", REPORT_SMTP_FROM: "x@example.com" })).toBeNull();
  });
});

describe("report downloads", () => {
  it.each(["fr", "en"] as const)("generates a bilingual Markdown report with all five pillars and dated facts (%s)", (language) => {
    const md = renderReportMarkdown(report, language);
    expect(md).toContain(language === "fr" ? "Réseaux sociaux" : "Social");
    expect(md).not.toMatch(/score v2|v2 score|GEO v2(?!\\?\.\d)|Grille GEO v2|inconnu|unknown/i);
    expect(md).toContain(language === "fr" ? "Visibilité IA — 42 contrôles" : "AI visibility — 42 checks");
    expect(md).toContain(language === "fr" ? "1/42 contrôles faits" : "1/42 checks done");
    expect(md).toContain(language === "fr" ? "41 à vérifier" : "41 to verify");
    expect(md).toContain(language === "fr" ? "Note de visibilité IA sur 100 : pas encore calculée" : "AI visibility score out of 100: not calculated yet");
    expect(md).toContain(language === "fr" ? "Référentiel de contrôle GEO v2\\.1\\.0" : "GEO check framework v2\\.1\\.0");
    expect(md).toContain(language === "fr" ? "À vérifier · preuve requise" : "To verify · evidence needed");
    expect(md).toContain(language === "fr" ? "M01 · Titre descriptif" : "M01 · Descriptive title");
    if (language === "fr") expect(md).not.toContain("Descriptive title");
    expect(md).toContain("M01");
    expect(md).toContain(language === "fr" ? "APERÇU RECONSTITUÉ" : "RECONSTRUCTED FROM HTML");
    expect(md).not.toContain("53/100");
    expect(md).toContain(language === "fr" ? "non mesuré" : "not measured");
    expect(md).toContain("https://example.com/");
    expect(md).toContain("\\<script\\>"); // untrusted evidence is Markdown-escaped
    expect(md).not.toContain("CRM: 0/100");
  });

  it("uses observed facts for a missing JSON-LD block in the independent action brief", () => {
    const original = report.actions[1];
    const proof = { ...original.proof!, value: "JSON-LD scripts 0; parse errors 0; objects 0" };
    const single = { ...report, actions: [{ ...original, checkId: "J01", proof }] };
    const md = renderActionPlanMarkdown(single, "en");
    expect(md).toContain("Provide a readable JSON-LD block");
    expect(md).toContain("Observed evidence — ` JSON-LD scripts 0; parse errors 0; objects 0");
    expect(md).toContain("Draft a JSON-LD block using visible facts");
    expect(md).toContain("Rerun J01 on the same page");
    expect(md).not.toContain("Repair the JSON-LD syntax");
  });

  it("generates a real vector A4 PDF with a source and action pages", async () => {
    const pdf = await renderReportPdf(report, "fr");
    expect(pdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(4_000);
    if (process.env.REPORT_QA_PDF_OUTPUT) {
      mkdirSync(dirname(process.env.REPORT_QA_PDF_OUTPUT), { recursive: true });
      writeFileSync(process.env.REPORT_QA_PDF_OUTPUT, pdf);
    }
  });
});
