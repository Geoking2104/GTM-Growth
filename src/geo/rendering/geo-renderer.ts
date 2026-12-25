/**
 * One-shot offline-to-public rendering job for one ownership-verified domain.
 * Not an API route or a queue consumer. Three bounded passes over the same
 * fail-closed egress proxy: raw (no JavaScript), desktop and mobile. The
 * resulting evidence record contains bounded fields only and is persisted in
 * the dedicated append-only evidence store — never merged into production
 * scores.
 */
import fs from "node:fs";
import Database from "better-sqlite3";
import { chromium } from "playwright-core";
import type { Browser } from "playwright-core";
import { authorizeVerifiedAuditTarget } from "./verified-domain.js";
import type { AuditTarget, VerifiedDomainGrant } from "./verified-domain.js";
import { canonicalJson, sha256 } from "../score/v2/calculate.js";
import { RenderEvidenceStore } from "./render-evidence-store.js";
import { MAX_BODY_TEXT_CHARS, MAX_TITLE_CHARS } from "./render-evidence-store.js";

export const ISOLATED_RENDER_FORMAT = "geo-v2-render-v2";
export const ISOLATED_RENDER_METHOD = "geo-isolated-render-2";
/** Fixed viewports, identical to the offline technical render comparison. */
const DESKTOP_VIEWPORT = { width: 1366, height: 768 };
const MOBILE_VIEWPORT = { width: 390, height: 844 };
const MAX_HTML_CHARS = 5 * 1024 * 1024;
const PAGE_TIMEOUT_MS = 30_000;
const idPattern = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$/;

export interface PhaseEvidence {
  status: "complete" | "render_incomplete";
  finalUrl: string | null;
  title: string | null;
  bodyTextLength: number;
  blockedRequests: number;
  htmlHash: string | null;
  error?: string;
}

export interface IsolatedRenderRecord {
  format: "geo-v2-render-v2";
  method: "geo-isolated-render-2";
  url: string;
  capturedAt: string;
  status: "complete" | "render_incomplete";
  phases: { raw: PhaseEvidence; desktop: PhaseEvidence; mobile: PhaseEvidence };
  deltas: Array<{
    from: "raw" | "desktop";
    to: "desktop" | "mobile";
    titleMatches: boolean | null;
    textLengthDelta: number | null;
  }>;
}

export type LaunchBrowser = (options: {
  headless: boolean;
  chromiumSandbox: boolean;
  proxy: { server: string };
  args: string[];
}) => Promise<Browser>;

export interface RenderVerifiedDomainOptions {
  /** Injectable for tests; the default is the real sandboxed Chromium launcher. */
  launch?: LaunchBrowser;
  now?: Date;
}

type PhaseName = "raw" | "desktop" | "mobile";

/** Same fail-closed policy on every phase: exact verified HTTPS host only. */
async function runPhase(
  browser: Browser,
  target: AuditTarget,
  grant: VerifiedDomainGrant,
  phase: PhaseName,
  now: Date,
): Promise<PhaseEvidence> {
  const context = await browser.newContext({
    serviceWorkers: "block", acceptDownloads: false, ignoreHTTPSErrors: false,
    javaScriptEnabled: phase !== "raw",
    ...(phase === "desktop"
      ? { viewport: { ...DESKTOP_VIEWPORT }, isMobile: false, hasTouch: false }
      : {}),
    ...(phase === "mobile"
      ? { viewport: { ...MOBILE_VIEWPORT }, isMobile: true, hasTouch: true }
      : {}),
  });
  let blockedRequests = 0;
  let finalUrl: string | null = null;
  let title: string | null = null;
  let bodyTextLength = 0;
  let htmlHash: string | null = null;
  let error: string | undefined;
  try {
    const page = await context.newPage();
    await page.route("**/*", async (route) => {
      try {
        const requested = new URL(route.request().url());
        if (requested.protocol !== "https:" || requested.hostname !== target.hostname ||
            requested.port || requested.username || requested.password) throw new Error("Off-host request");
        await route.continue();
      } catch { blockedRequests++; await route.abort("blockedbyclient"); }
    });
    try {
      await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: PAGE_TIMEOUT_MS });
      finalUrl = page.url();
      authorizeVerifiedAuditTarget(finalUrl, grant, now);
      title = (await page.title()).slice(0, MAX_TITLE_CHARS);
      bodyTextLength = Math.min(
        (await page.locator("body").innerText({ timeout: 5000 })).length,
        MAX_BODY_TEXT_CHARS,
      );
      const html = await page.content();
      if (html.length > MAX_HTML_CHARS) throw new Error("Rendered document too large");
      htmlHash = await sha256(canonicalJson(html));
    } catch (cause) { error = cause instanceof Error ? cause.message.slice(0, 300) : "render_failed"; }
  } finally { await context.close(); }
  return {
    status: error || blockedRequests ? "render_incomplete" : "complete",
    finalUrl, title, bodyTextLength, blockedRequests, htmlHash,
    ...(error ? { error } : {}),
  };
}

function phaseFailed(phase: PhaseEvidence): boolean {
  return phase.status !== "complete";
}

function delta(from: "raw" | "desktop", to: "desktop" | "mobile", a: PhaseEvidence, b: PhaseEvidence):
  IsolatedRenderRecord["deltas"][number] {
  return {
    from, to,
    titleMatches: phaseFailed(a) || phaseFailed(b) || a.title === null || b.title === null
      ? null
      : a.title === b.title,
    textLengthDelta: phaseFailed(a) || phaseFailed(b) ? null : b.bodyTextLength - a.bodyTextLength,
  };
}

/** A caller must impose container-level memory/CPU/time/PID/egress limits. */
export async function renderVerifiedDomain(
  url: string,
  grant: VerifiedDomainGrant,
  proxy: string,
  options: RenderVerifiedDomainOptions = {},
): Promise<IsolatedRenderRecord> {
  const now = options.now ?? new Date();
  const target = authorizeVerifiedAuditTarget(url, grant, now);
  const proxyUrl = new URL(proxy);
  if (proxyUrl.protocol !== "http:" || proxyUrl.hostname !== "egress" || proxyUrl.port !== "3128" ||
      proxyUrl.username || proxyUrl.password) throw new Error("Dedicated egress proxy required");
  const launch: LaunchBrowser = options.launch ?? ((launchOptions) => chromium.launch(launchOptions));
  const browser = await launch({
    headless: true, chromiumSandbox: true, proxy: { server: proxy },
    args: ["--disable-background-networking", "--disable-extensions", "--no-first-run", "--disable-sync"],
  });
  let phases: IsolatedRenderRecord["phases"];
  try {
    phases = {
      raw: await runPhase(browser, target, grant, "raw", now),
      desktop: await runPhase(browser, target, grant, "desktop", now),
      mobile: await runPhase(browser, target, grant, "mobile", now),
    };
  } finally { await browser.close(); }
  const complete = !phaseFailed(phases.raw) && !phaseFailed(phases.desktop) && !phaseFailed(phases.mobile);
  return {
    format: ISOLATED_RENDER_FORMAT, method: ISOLATED_RENDER_METHOD,
    url: target.url, capturedAt: now.toISOString(),
    status: complete ? "complete" : "render_incomplete",
    phases,
    deltas: [
      delta("raw", "desktop", phases.raw, phases.desktop),
      delta("desktop", "mobile", phases.desktop, phases.mobile),
    ],
  };
}

function activeGrantReadOnly(file: string, tenantId: string, hostname: string): VerifiedDomainGrant {
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const row = db.prepare(`SELECT hostname, status, verified_at, expires_at FROM domain_grants
      WHERE hostname = ? AND tenant_id = ?`).get(hostname, tenantId) as {
        hostname: string; status: "verified" | "revoked"; verified_at: string; expires_at: string;
      } | undefined;
    if (!row) throw new Error("Verified tenant-domain grant not found");
    return { hostname: row.hostname, status: row.status, verifiedAt: row.verified_at, expiresAt: row.expires_at };
  } finally { db.close(); }
}

if (process.argv[1]?.endsWith("geo-renderer.js")) {
  const [tenantId, url] = process.argv.slice(2);
  const databasePath = process.env.GEO_DOMAIN_REGISTRY_PATH ?? "/registry/domain-verifications.sqlite3";
  if (!tenantId || !idPattern.test(tenantId) || !url ||
      !process.env.GEO_TARGET_HOSTNAME || !fs.existsSync(databasePath)) {
    throw new Error("Tenant, target URL, verified hostname and read-only registry are required");
  }
  const hostname = new URL(url).hostname;
  if (hostname !== process.env.GEO_TARGET_HOSTNAME) throw new Error("Target/proxy hostname mismatch");
  const grant = activeGrantReadOnly(databasePath, tenantId, hostname);
  renderVerifiedDomain(url, grant, "http://egress:3128")
    .then((record) => {
      const evidencePath = process.env.GEO_RENDER_EVIDENCE_PATH;
      if (evidencePath) {
        const store = new RenderEvidenceStore(evidencePath);
        try { store.append(tenantId, hostname, record); }
        finally { store.close(); }
      }
      process.stdout.write(`${JSON.stringify(record)}\n`);
      if (record.status !== "complete") process.exitCode = 2;
    })
    .catch((error) => { process.stderr.write(`${error instanceof Error ? error.message : "render_failed"}\n`); process.exitCode = 1; });
}
