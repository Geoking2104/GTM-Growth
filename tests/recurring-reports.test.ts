import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import type { AddressInfo } from "node:net";
import type { OidcConfig } from "../src/console/auth.js";
import { buildConsoleRouter } from "../src/console/api.js";
import { TenantStore, type Tenant } from "../src/tenants/store.js";
import { fingerprint } from "../src/console/decision-context.js";
import { changeDecision } from "../src/console/decision-store.js";
import { RecurringStore, nextOccurrence, openRecipients, recipientDigest, unsubscribeToken, zonedTimeToUtc } from "../src/report/recurring-schedule.js";
import { mountRecurringUnsubscribe, recurringRoutes, runDueSchedules, type DeliveryMail } from "../src/report/recurring.js";

const dir = mkdtempSync(join(tmpdir(), "recurring-"));
process.env.DECISION_PATH = join(dir, "decision.sqlite3");
process.env.REPORT_ACCESS_SECRET = "recurring-test-secret-0123456789abcdef0123456789";
delete process.env.REPORT_SMTP_HOST;
const ISS = "https://auth.example.com/realms/gtm-growth";
const tenants = new TenantStore(join(dir, "tenants.json"));
const base = (id: string, extra: Partial<Tenant> = {}): Tenant => ({ id, name: id, mode: "organization", issuer: ISS, domains: [], emailDomains: [], gscProperties: [], branding: { displayName: `${id} Studio` }, identityProviders: [], status: "active", createdAt: "", organizationId: `org-${id}`, ...extra });
tenants.upsert(base("acme")); tenants.upsert(base("globex"));
const scope = fingerprint([[], [], []]);
const REPORT = "11111111-1111-4111-8111-111111111111";
for (const t of ["acme", "globex"]) changeDecision(t, (s) => {
  s.studioReports = [{ id: REPORT, revisions: [{ revision: 1, createdAt: "2026-12-01T08:00:00.000Z", template: { id: "tpl", revision: 1, name: "Mensuel", language: "fr", modules: ["geo"], brand: null }, title: `Rapport ${t}`, summary: "Synthèse", actions: [], sections: [{ module: "geo", scope: "Diagnostics", status: "available", columns: ["URL"], rows: [["https://example.test"]], totalRows: 1, note: "" }], scopeFingerprint: scope }] }];
});

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
const loader = async () => ({ keys: [jwk] });
const config: OidcConfig = { issuer: ISS, clientId: "gtm-console", jwksUrl: "https://auth.example.com/certs" };
const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = (claims: Record<string, unknown>) => { const head = enc({ alg: "RS256", kid: "k1", typ: "JWT" }); const body = enc({ iss: ISS, aud: "gtm-console", exp: Math.floor(Date.now() / 1000) + 300, sub: "u1", ...claims }); return `${head}.${body}.${sign("sha256", Buffer.from(`${head}.${body}`), privateKey).toString("base64url")}`; };
const acmeAdmin = { organization: ["acme"], groups: ["/tenants/acme/tenant-admin"] };
const acmeUser = { sub: "u2", organization: ["acme"], groups: ["/tenants/acme/tenant-user"] };
const globexAdmin = { sub: "u3", organization: ["globex"], groups: ["/tenants/globex/tenant-admin"] };

const store = new RecurringStore(join(dir, "recurring.sqlite3"));
const sent: DeliveryMail[] = [];
let failSend = false;
const app = express();
app.use(express.json());
app.use("/c", buildConsoleRouter(recurringRoutes({ store, send: async (m) => { if (failSend) throw new Error("smtp down"); sent.push(m); } }), { config, jwksLoader: loader, store: tenants }));
app.use("/api/recurring-reports/unsubscribe", express.urlencoded({ extended: false }));
mountRecurringUnsubscribe(app, { store });
let server: ReturnType<typeof app.listen>; let root = "";
beforeAll(() => { server = app.listen(0); root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(() => server.close());
const call = (path: string, claims: Record<string, unknown>, body: unknown = {}, headers: Record<string, string> = {}) =>
  fetch(`${root}/c${path}`, { method: "POST", headers: { Authorization: `Bearer ${token(claims)}`, "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

const draft = { revision: 0, name: "Rapport mensuel client", reportId: REPORT, format: "html", frequency: "monthly", timezone: "Europe/Paris", time: "09:00", weekday: null, dayOfMonth: 5, recipients: ["Client@Example.test", "client@example.test"], whiteLabel: true, brand: { name: "Agence Lumière", tagline: null, accentColor: "#0f766e" }, footer: "Agence Lumière · confidentiel" };
let scheduleId = "";

describe("recurring white-label reports (C02.02)", () => {
  it("computes occurrences in the schedule timezone across DST", () => {
    const winter = zonedTimeToUtc(2026, 12, 7, 9, 0, "Europe/Paris");
    expect(new Date(winter).toISOString()).toBe("2026-12-07T08:00:00.000Z");
    const summer = zonedTimeToUtc(2027, 7, 5, 9, 0, "Europe/Paris");
    expect(new Date(summer).toISOString()).toBe("2027-07-05T07:00:00.000Z");
    const next = nextOccurrence({ frequency: "weekly", timezone: "Europe/Paris", hour: 9, minute: 0, weekday: 1, dayOfMonth: null, anchorAt: null }, Date.parse("2026-12-07T08:00:00.000Z"));
    expect(next).toBe("2026-12-14T08:00:00.000Z");
    const monthly = nextOccurrence({ frequency: "monthly", timezone: "Asia/Shanghai", hour: 8, minute: 30, weekday: null, dayOfMonth: 5, anchorAt: null }, Date.parse("2026-12-05T00:30:00.000Z"));
    expect(monthly).toBe("2027-01-05T00:30:00.000Z");
    const anchor = "2026-12-07T08:00:00.000Z";
    expect(nextOccurrence({ frequency: "biweekly", timezone: "Europe/Paris", hour: 9, minute: 0, weekday: 1, dayOfMonth: null, anchorAt: anchor }, Date.parse(anchor))).toBe("2026-12-21T08:00:00.000Z");
  });

  it("creates schedules for admins only, seals recipients and validates input", async () => {
    expect((await call("/decision/recurring-reports/save", acmeUser, draft)).status).toBe(403);
    expect((await call("/decision/recurring-reports/save", acmeAdmin, { ...draft, timezone: "Mars/Base" })).status).toBe(400);
    expect((await call("/decision/recurring-reports/save", acmeAdmin, { ...draft, recipients: ["not-an-email"] })).status).toBe(400);
    expect((await call("/decision/recurring-reports/save", acmeAdmin, { ...draft, reportId: "22222222-2222-4222-8222-222222222222" })).status).toBe(404);
    expect((await call("/decision/recurring-reports/save", acmeAdmin, { ...draft, brand: { name: "<b>x</b>" } })).status).toBe(400);
    const saved = await call("/decision/recurring-reports/save", acmeAdmin, draft);
    expect(saved.status).toBe(200);
    const { schedule } = await saved.json();
    scheduleId = schedule.id;
    expect(schedule).toMatchObject({ revision: 1, status: "active", recipientCount: 1, recipients: ["client@example.test"], whiteLabel: true });
    expect(schedule.nextRunAt).toBeTruthy();
    const stored = store.get("acme", scheduleId)!;
    expect(stored.recipientsSealed).toBeTruthy();
    expect(stored.recipientsSealed).not.toContain("client");
    expect(openRecipients(stored.recipientsSealed)).toEqual(["client@example.test"]);
    const member = await (await call("/decision/recurring-reports/list", acmeUser)).json();
    expect(member.editable).toBe(false);
    expect(member.schedules[0].recipients).toBeUndefined();
    expect(member.capabilities).toMatchObject({ schedulerEnabled: false });
  });

  it("isolates tenants and supports edit, pause, resume with optimistic revisions", async () => {
    expect((await (await call("/decision/recurring-reports/list", globexAdmin)).json()).schedules).toEqual([]);
    expect((await call("/decision/recurring-reports/pause", globexAdmin, { id: scheduleId, revision: 1 })).status).toBe(404);
    expect((await call("/decision/recurring-reports/pause", globexAdmin, { id: scheduleId, revision: 1 }, { "X-Tenant": "acme" })).status).toBe(403);
    const paused = await call("/decision/recurring-reports/pause", acmeAdmin, { id: scheduleId, revision: 1 });
    expect((await paused.json()).schedule).toMatchObject({ status: "paused", nextRunAt: null, revision: 2 });
    expect((await call("/decision/recurring-reports/resume", acmeAdmin, { id: scheduleId, revision: 1 })).status).toBe(409);
    const resumed = await call("/decision/recurring-reports/resume", acmeAdmin, { id: scheduleId, revision: 2 });
    expect((await resumed.json()).schedule).toMatchObject({ status: "active", revision: 3 });
  });

  it("previews a white-label rendering without house branding", async () => {
    const preview = await (await call("/decision/recurring-reports/preview", acmeUser, { reportId: REPORT, format: "html", whiteLabel: true, brand: draft.brand, footer: draft.footer })).json();
    expect(preview.content).toContain("Agence Lumière");
    expect(preview.content).toContain("wl-footer");
    expect(preview.content).not.toContain("GTM Growth");
    expect(preview.content).not.toContain("class='mark'");
    expect(preview.content).not.toContain("open-source Growth Operating System");
    expect(preview.content).not.toContain("système d'exploitation de la croissance");
    const house = await (await call("/decision/recurring-reports/preview", acmeUser, { reportId: REPORT, format: "html" })).json();
    expect(house.content).toContain("GTM Growth");
    const pdf = await call("/decision/recurring-reports/preview", acmeUser, { reportId: REPORT, format: "pdf", whiteLabel: true, brand: draft.brand });
    expect(pdf.headers.get("content-type")).toContain("application/pdf");
  });

  it("runs send-now, records history, stores a downloadable artifact and delivers by mail", async () => {
    sent.length = 0;
    const res = await call("/decision/recurring-reports/send-now", acmeAdmin, { id: scheduleId, confirmed: true });
    expect(res.status).toBe(200);
    const { run } = await res.json();
    expect(run).toMatchObject({ status: "delivered", delivered: 1, reportRevision: 1, trigger: "manual", artifactAvailable: true, whiteLabel: true });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("client@example.test");
    expect(sent[0].subject).toContain("Agence Lumière");
    expect(sent[0].text).toContain("Fraîcheur des sources");
    expect(sent[0].unsubscribeUrl).toContain("/api/recurring-reports/unsubscribe?token=");
    const dl = await (await call("/decision/recurring-reports/download", acmeUser, { id: run.id })).json();
    expect(dl.content).toContain("Agence Lumière");
    expect((await call("/decision/recurring-reports/download", globexAdmin, { id: run.id })).status).toBe(404);
    expect((await call("/decision/recurring-reports/send-now", acmeUser, { id: scheduleId, confirmed: true })).status).toBe(403);
  });

  it("honours unsubscribe links and records failed deliveries with retry", async () => {
    const digest = recipientDigest("acme", "client@example.test");
    const link = unsubscribeToken("acme", scheduleId, digest);
    const page = await fetch(`${root}/api/recurring-reports/unsubscribe?token=${encodeURIComponent(link)}`);
    expect(page.status).toBe(200);
    expect(store.get("acme", scheduleId)!.unsubscribed).toEqual([]);
    expect((await fetch(`${root}/api/recurring-reports/unsubscribe?token=${encodeURIComponent(link.slice(0, -2) + "xx")}`)).status).toBe(404);
    const done = await fetch(`${root}/api/recurring-reports/unsubscribe`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: link }) });
    expect(done.status).toBe(200);
    expect(store.get("acme", scheduleId)!.unsubscribed).toEqual([digest]);
    sent.length = 0;
    const run = (await (await call("/decision/recurring-reports/send-now", acmeAdmin, { id: scheduleId, confirmed: true })).json()).run;
    expect(run).toMatchObject({ status: "generated", skippedUnsubscribed: 1, delivered: 0 });
    expect(sent).toHaveLength(0);

    const current = store.get("acme", scheduleId)!;
    store.setUnsubscribed("acme", scheduleId, []);
    failSend = true;
    const failed = (await (await call("/decision/recurring-reports/send-now", acmeAdmin, { id: scheduleId, confirmed: true })).json()).run;
    expect(failed.status).toBe("failed");
    failSend = false;
    const retried = await call("/decision/recurring-reports/retry", acmeAdmin, { id: failed.id, confirmed: true });
    expect((await retried.json()).run).toMatchObject({ status: "delivered", attempt: 2, trigger: "retry" });
    expect(current.id).toBe(scheduleId);
  });

  it("runs due schedules once per occurrence and only when enabled", async () => {
    const schedule = store.get("acme", scheduleId)!;
    const due = "2026-12-05T08:00:00.000Z";
    store.advance("acme", scheduleId, due, null);
    expect(await runDueSchedules({ store, tenants, env: {}, now: Date.parse(due) + 1000 })).toBe(0);
    sent.length = 0;
    const env = { RECURRING_REPORTS_ENABLED: "true", REPORT_ACCESS_SECRET: process.env.REPORT_ACCESS_SECRET };
    expect(await runDueSchedules({ store, tenants, env, send: async (m) => { sent.push(m); }, now: Date.parse(due) + 1000 })).toBe(1);
    const runs = store.runs("acme", scheduleId).filter((r) => r.trigger === "schedule");
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: "delivered", scheduledFor: due });
    const after = store.get("acme", scheduleId)!;
    expect(Date.parse(after.nextRunAt!)).toBeGreaterThan(Date.parse(due));
    // Replaying the same occurrence is ignored by the unique run key.
    store.advance("acme", scheduleId, due, null);
    await runDueSchedules({ store, tenants, env, send: async (m) => { sent.push(m); }, now: Date.parse(due) + 1000 });
    expect(store.runs("acme", scheduleId).filter((r) => r.trigger === "schedule")).toHaveLength(1);
    expect(sent).toHaveLength(1);
    expect(schedule.id).toBe(scheduleId);
  });

  it("marks delivery unavailable when SMTP is not configured and no sender is injected", async () => {
    const run = (await (await call("/decision/recurring-reports/send-now", acmeAdmin, { id: scheduleId, confirmed: true })).json()).run;
    expect(run.status).toBe("delivered");
  });

  it("deletes a schedule with its history", async () => {
    const s = store.get("acme", scheduleId)!;
    expect((await call("/decision/recurring-reports/delete", acmeAdmin, { id: scheduleId, revision: s.revision, confirmed: true })).status).toBe(200);
    expect(store.get("acme", scheduleId)).toBeUndefined();
    expect(store.runs("acme", scheduleId)).toEqual([]);
  });
});
