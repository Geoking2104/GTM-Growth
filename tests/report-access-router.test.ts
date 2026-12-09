import { afterEach, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { mountReportAccessApi } from "../src/report-access/router.js";
import { ReportAccessService, type ReportInvitation } from "../src/report-access/service.js";
import type { FreeReport360 } from "../src/freeread/report360.js";

const report: FreeReport360 = {
  schemaVersion: 1, method: "geo-v2-public-evidence", scope: "single_public_url", sourceUrl: "https://example.org/", observedAt: "2026-11-16T13:00:00Z", httpStatus: 200,
  comparison: null, unmeasured: ["ai_citations"],
  pillars: [
    { id: "seo", coverage: "measured", score: null, observedChecks: 1, needsAttention: 0, observedCount: null, measurement: "html_seo_checks", missing: [] },
    { id: "geo", coverage: "measured", score: 80, observedChecks: 10, needsAttention: 2, observedCount: null, measurement: "geo_v1_readiness", missing: [] },
    { id: "ai", coverage: "partial", score: null, observedChecks: null, needsAttention: null, observedCount: null, measurement: "page_readiness_only", missing: [] },
    { id: "crm", coverage: "not_measured", score: null, observedChecks: null, needsAttention: null, observedCount: null, measurement: "requires_authorised_property", missing: [] },
    { id: "social", coverage: "partial", score: null, observedChecks: null, needsAttention: null, observedCount: 0, measurement: "outbound_profile_links_on_page", missing: ["inbound_links"] },
  ], actions: [],
};

const servers: Server[] = [];
const stores: ReportAccessService[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>(done => server.close(() => done()))));
  stores.splice(0).forEach(store => store.close());
});

describe("email-gated report routes", () => {
  it("rejects cross-origin changes and unverified HTML/PDF/MD reads, then serves only a verified session", async () => {
    let sent: ReportInvitation | undefined;
    const service = new ReportAccessService({ dbPath: ":memory:", secret: "another-test-secret-that-is-long-enough-xxxx" });
    stores.push(service);
    const app = express(); app.use(express.json());
    mountReportAccessApi(app, { service, send: async data => { sent = data; }, reader: async () => report, publicOrigin: "http://localhost",
      validateUrl: async () => ({ ok: true, url: "https://example.com/" }) });
    const server = app.listen(0, "127.0.0.1"); servers.push(server);
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address(); if (!address || typeof address === "string") throw new Error("No port");
    const base = `http://127.0.0.1:${address.port}/api/report-access`;
    const status = await fetch(`${base}/status`); expect(await status.json()).toMatchObject({ enabled: true });

    const forbidden = await fetch(`${base}/invite`, { method: "POST", headers: { Origin: "https://attacker.example", "Content-Type": "application/json" }, body: JSON.stringify({ url: "https://example.org/", email: "reader@example.org", language: "fr" }) });
    expect(forbidden.status).toBe(403);
    const before = await fetch(`${base}/report?id=wrong`); expect(before.status).toBe(401);

    // Production uses checkTarget's DNS/IP protections; this test injects a public URL verdict.
    const invite = await fetch(`${base}/invite`, { method: "POST", headers: { Origin: "http://localhost", "Content-Type": "application/json" }, body: JSON.stringify({ url: "https://example.com/", email: "reader@example.org", language: "fr" }) });
    expect(invite.status).toBe(201);
    const data = await invite.json() as { id: string };
    expect(data.id).toBe(sent?.id);
    const evidence = { source: 'Provider', observedAt: report.observedAt, excerpt: 'Specific authorised excerpt', citations: ['https://source.example/proof'] };
    service.shareVisibilityEvidence({ id: data.id, email: 'reader@example.org', page: report.sourceUrl, tenantId: 'acme', pinId: 'pin', evidence });
    const protectedHtml = await fetch(`${base}/report?id=${data.id}`);
    expect(protectedHtml.status).toBe(401);
    expect(await protectedHtml.text()).not.toContain(evidence.excerpt);
    expect((await fetch(`${base}/download?id=${data.id}&format=pdf`)).status).toBe(401);
    const protectedRead = await fetch(`${base}/download?id=${data.id}&format=md`);
    expect(protectedRead.status).toBe(401);

    const verified = await fetch(`${base}/verify`, { method: "POST", headers: { Origin: "http://localhost", "Content-Type": "application/json" }, body: JSON.stringify({ id: data.id, email: "reader@example.org", code: sent!.code }) });
    expect(verified.status).toBe(200);
    const cookie = verified.headers.get("set-cookie")?.split(";")[0] || "";
    expect(cookie).toContain("gtm_report_session=");
    expect(verified.headers.get("set-cookie")).toContain("HttpOnly");
    const html = await fetch(`${base}/report?id=${data.id}`, { headers: { Cookie: cookie } });
    expect(html.status).toBe(200);
    expect(await html.json()).toMatchObject({ report360: { sourceUrl: report.sourceUrl }, visibilityEvidence: [evidence] });
    expect(html.headers.get('cache-control')).toContain('no-store');
    const md = await fetch(`${base}/download?id=${data.id}&format=md`, { headers: { Cookie: cookie } });
    expect(md.status).toBe(200);
    expect(md.headers.get("content-disposition")).toContain("gtm-growth-example.org-2026-11-16-report-360-fr.md");
    const markdown = await md.text();
    expect(markdown).toContain("Rapport gratuit");
    expect(markdown).not.toContain(evidence.excerpt);
    const switched = await fetch(`${base}/download?id=${data.id}&format=actions-md&lang=en`, { headers: { Cookie: cookie } });
    expect(switched.headers.get("content-disposition")).toContain("actions-en.md");
    expect(await switched.text()).toContain("# Audit action plan");
    const badLocale = await fetch(`${base}/download?id=${data.id}&format=pdf&lang=xx`, { headers: { Cookie: cookie } });
    expect(badLocale.status).toBe(400);
    const actions = await fetch(`${base}/download?id=${data.id}&format=actions-md`, { headers: { Cookie: cookie } });
    expect(actions.headers.get("content-disposition")).toContain("example.org-2026-11-16-actions-fr.md");
    expect(await actions.text()).toContain(report.observedAt);
    expect((await fetch(`${base}/download?id=${data.id}&format=actions-md`)).status).toBe(401);
    const pdf = await fetch(`${base}/download?id=${data.id}&format=pdf&disposition=inline`, { headers: { Cookie: cookie } });
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-type")).toContain("application/pdf");
    expect(pdf.headers.get("content-disposition")).toBe('inline; filename="gtm-growth-example.org-2026-11-16-report-360-fr.pdf"');
    expect(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
  });
  it("invites the recipient to the original synchronous observation after a new audit of the same URL", async () => {
    let now = Date.now();
    const service = new ReportAccessService({ dbPath: ":memory:", secret: "original-synchronous-read-test-only-xxxx", now: () => now });
    stores.push(service);
    const ref = service.saveSnapshot(report);
    expect(ref).toMatch(/^[0-9a-f]{64}$/);
    service.saveSnapshot({ ...report, observedAt: "2026-12-04T08:30:00Z" });
    const sent: ReportInvitation[] = [];
    const app = express(); app.use(express.json());
    mountReportAccessApi(app, { service, send: async mail => { sent.push(mail); }, publicOrigin: "http://localhost",
      reader: async () => { throw new Error("No fresh read expected"); } });
    const server = app.listen(0, "127.0.0.1"); servers.push(server);
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address(); if (!address || typeof address === "string") throw new Error("No port");
    const base = `http://127.0.0.1:${address.port}/api/report-access`;
    const invite = (url: string) => fetch(base + "/invite", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, email: "reader@example.org", language: "en", snapshotRef: ref }) });
    expect((await invite(report.sourceUrl)).status).toBe(201);
    const { id, email, code } = sent[0];
    expect(service.authorisedReport(id, service.verify({ id, email, code }).token).report).toEqual(report);
    expect((await invite("https://other.example/")).status).toBe(410);
    now += 86_400_001;
    expect((await invite(report.sourceUrl)).status).toBe(410);
    expect(sent).toHaveLength(1);
  });

  it("binds the archived PDF to its own verified recipient and invitation", async () => {
    const sent: ReportInvitation[] = [];
    const service = new ReportAccessService({ dbPath: ":memory:", secret: "archive-tests-only-xxxxxxxxxxxxxxxxxxxxxxxx" });
    stores.push(service);
    const app = express(); app.use(express.json());
    mountReportAccessApi(app, { service, send: async data => { sent.push(data); }, publicOrigin: "http://localhost",
      reader: async () => { throw new Error("An archived report must never trigger a new audit"); } });
    const server = app.listen(0, "127.0.0.1"); servers.push(server);
    await new Promise<void>(resolve => server.once("listening", resolve));
    const addr = server.address(); if (!addr || typeof addr === "string") throw new Error("No port");
    const api = `http://127.0.0.1:${addr.port}/api/report-access`;
    const post = (path: string, body: object) => fetch(api + path, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const request = { sample: "opendpe", language: "en", email: "reader@example.org" };
    expect((await post("/invite", { ...request, sample: "unknown" })).status).toBe(400);
    expect((await post("/invite", { ...request, url: "https://example.org/" })).status).toBe(400);
    expect((await post("/invite", request)).status).toBe(201);
    const { id, code, email } = sent[0];
    const url = `${api}/download?id=${id}&format=pdf`;
    expect((await fetch(url)).status).toBe(401);
    expect((await post("/verify", { id, email: "other@example.org", code })).status).toBe(401);
    expect((await post("/verify", { id, email, code: code === "000000" ? "999999" : "000000" })).status).toBe(401);
    const verified = await post("/verify", { id, email, code });
    expect(verified.status).toBe(200);
    const headers = { Cookie: verified.headers.get("set-cookie")!.split(";")[0] };
    expect((await post("/verify", { id, email, code })).status).toBe(401);
    expect((await post("/invite", { ...request, email: "other@example.org" })).status).toBe(201);
    expect((await fetch(`${api}/download?id=${sent[1].id}&format=pdf`, { headers })).status).toBe(401);
    const actions = await fetch(`${api}/download?id=${id}&format=actions-md`, { headers });
    expect(actions.headers.get("content-disposition")).toContain("www.opendpe.net-2026-11-02-actions-en.md");
    expect(await actions.text()).toContain("https://www.opendpe.net");
    const pdf = await fetch(url, { headers });
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-disposition")).toContain("gtm-growth-www.opendpe.net-2026-11-02-geo-en.pdf");
    expect(pdf.headers.get("cache-control")).toContain("no-store");
    expect(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("re-sends a bounded fresh code for the same snapshot without re-reading the page", async () => {
    let sent: ReportInvitation | undefined;
    const service = new ReportAccessService({ dbPath: ":memory:", secret: "another-test-secret-that-is-long-enough-xxxx" });
    stores.push(service);
    let reads = 0;
    const app = express(); app.use(express.json());
    mountReportAccessApi(app, { service, send: async data => { sent = data; }, reader: async () => { reads += 1; return report; }, publicOrigin: "http://localhost",
      validateUrl: async () => ({ ok: true, url: "https://example.com/" }) });
    const server = app.listen(0, "127.0.0.1"); servers.push(server);
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address(); if (!address || typeof address === "string") throw new Error("No port");
    const base = `http://127.0.0.1:${address.port}/api/report-access`;
    const invite = await fetch(`${base}/invite`, { method: "POST", headers: { Origin: "http://localhost", "Content-Type": "application/json" }, body: JSON.stringify({ url: "https://example.com/", email: "resend@example.org", language: "en" }) });
    expect(invite.status).toBe(201);
    const { id } = await invite.json() as { id: string };
    const firstCode = sent!.code;
    const crossOrigin = await fetch(`${base}/resend`, { method: "POST", headers: { Origin: "https://attacker.example", "Content-Type": "application/json" }, body: JSON.stringify({ id, email: "resend@example.org" }) });
    expect(crossOrigin.status).toBe(403);
    const wrongRecipient = await fetch(`${base}/resend`, { method: "POST", headers: { Origin: "http://localhost", "Content-Type": "application/json" }, body: JSON.stringify({ id, email: "other@example.org" }) });
    expect(wrongRecipient.status).toBe(404);
    const resent = await fetch(`${base}/resend`, { method: "POST", headers: { Origin: "http://localhost", "Content-Type": "application/json" }, body: JSON.stringify({ id, email: "resend@example.org" }) });
    expect(resent.status).toBe(200);
    expect(await resent.json()).toMatchObject({ ok: true, id });
    expect(sent!.code).toMatch(/^\d{6}$/);
    expect(sent!.code).not.toBe(firstCode);
    expect(reads).toBe(1);
  });
});
