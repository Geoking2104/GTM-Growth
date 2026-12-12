import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ISOLATED_RENDER_FORMAT,
  ISOLATED_RENDER_METHOD,
  renderVerifiedDomain,
} from "../src/geo/rendering/geo-renderer.js";
import type { IsolatedRenderRecord, PhaseEvidence } from "../src/geo/rendering/geo-renderer.js";
import {
  DEFAULT_RENDER_EVIDENCE_PATH,
  MAX_EVIDENCE_JSON_CHARS,
  MAX_TITLE_CHARS,
  RenderEvidenceStore,
} from "../src/geo/rendering/render-evidence-store.js";
import { canonicalJson, sha256 } from "../src/geo/score/v2/calculate.js";
import type { VerifiedDomainGrant } from "../src/geo/rendering/verified-domain.js";

const HOST = "example.com";
const URL_ = `https://${HOST}/`;
const PROXY = "http://egress:3128";
const NOW = new Date("2026-12-12T00:00:00Z");
const grant: VerifiedDomainGrant = {
  hostname: HOST, status: "verified",
  verifiedAt: "2026-12-01T00:00:00Z", expiresAt: "2026-12-19T00:00:00Z",
};

interface PhaseScript {
  html?: string;
  title?: string;
  text?: string;
  finalUrl?: string;
  extraRequest?: string;
}

interface Scripted {
  default?: PhaseScript;
  raw?: PhaseScript;
  desktop?: PhaseScript;
  mobile?: PhaseScript;
}

/** Minimal Playwright double: records context options, drives the route policy. */
function fakeBrowser(scripted: Scripted) {
  const contexts: Array<Record<string, unknown>> = [];
  const blocked: Array<{ url: string; phase: string }> = [];
  let phase = -1;
  const scriptFor = (current: number) => {
    const name = current === 0 ? "raw" : current === 1 ? "desktop" : "mobile";
    return { html: "<html><body>Body</body></html>", title: "Example", text: "Body", ...scripted.default, ...(scripted as Record<string, PhaseScript | undefined>)[name] };
  };
  const browser = {
    async newContext(options: Record<string, unknown>) {
      contexts.push(options);
      let handler: ((route: Record<string, unknown>) => Promise<void>) | undefined;
      return {
        async newPage() {
          phase += 1;
          const current = phase;
          const script = scriptFor(current);
          return {
            setDefaultTimeout(_timeout: number) {},
            async route(_pattern: string, callback: (route: Record<string, unknown>) => Promise<void>) { handler = callback; },
            async goto(url: string) {
              const requests = [url, ...(script.extraRequest ? [script.extraRequest] : [])];
              for (const requestUrl of requests) {
                await handler!({
                  request: () => ({ url: () => requestUrl, resourceType: () => "document" }),
                  abort: async () => { blocked.push({ url: requestUrl, phase: current === 0 ? "raw" : current === 1 ? "desktop" : "mobile" }); },
                  continue: async () => {},
                  fulfill: async () => {},
                });
              }
            },
            url() { return script.finalUrl ?? URL_; },
            async title() { return script.title ?? "Example"; },
            async content() { return script.html ?? "<html><body>Body</body></html>"; },
            locator: () => ({ async innerText() { return script.text ?? "Body"; } }),
          };
        },
        async close() {},
      };
    },
    async close() {},
  };
  return { browser, contexts, blocked };
}

function render(scripted: Scripted = {}) {
  const mock = fakeBrowser(scripted);
  const promise = renderVerifiedDomain(URL_, grant, PROXY, { launch: async () => mock.browser as never, now: NOW });
  return { mock, promise };
}

function phaseFixture(overrides: Partial<PhaseEvidence> = {}): PhaseEvidence {
  return {
    status: "complete", finalUrl: URL_, title: "Example", bodyTextLength: 4,
    blockedRequests: 0, htmlHash: "a".repeat(64), ...overrides,
  };
}

function recordFixture(overrides: Partial<IsolatedRenderRecord> = {}): IsolatedRenderRecord {
  const raw = phaseFixture(), desktop = phaseFixture(), mobile = phaseFixture();
  return {
    format: ISOLATED_RENDER_FORMAT, method: ISOLATED_RENDER_METHOD,
    url: URL_, capturedAt: "2026-12-12T10:00:00Z", status: "complete",
    phases: { raw, desktop, mobile },
    deltas: [
      { from: "raw", to: "desktop", titleMatches: true, textLengthDelta: 0 },
      { from: "desktop", to: "mobile", titleMatches: true, textLengthDelta: 0 },
    ],
    ...overrides,
  };
}

describe("isolated verified-domain renderer", () => {
  it("runs raw, desktop and mobile passes with the fixed viewport policy", async () => {
    const { mock, promise } = render();
    const record = await promise;
    expect(mock.contexts.length).toBe(3);
    expect(mock.contexts[0]?.javaScriptEnabled).toBe(false);
    expect(mock.contexts[1]?.javaScriptEnabled).toBe(true);
    expect(mock.contexts[1]?.viewport).toEqual({ width: 1366, height: 768 });
    expect(mock.contexts[1]?.isMobile).toBe(false);
    expect(mock.contexts[1]?.hasTouch).toBe(false);
    expect(mock.contexts[2]?.viewport).toEqual({ width: 390, height: 844 });
    expect(mock.contexts[2]?.isMobile).toBe(true);
    expect(mock.contexts[2]?.hasTouch).toBe(true);
    expect(record.format).toBe("geo-v2-render-v2");
    expect(record.method).toBe(ISOLATED_RENDER_METHOD);
    expect(record.status).toBe("complete");
    expect(record.capturedAt).toBe("2026-12-12T00:00:00.000Z");
    expect(record.phases.raw.status).toBe("complete");
    expect(record.phases.desktop.status).toBe("complete");
    expect(record.phases.mobile.status).toBe("complete");
    expect(record.deltas).toEqual([
      { from: "raw", to: "desktop", titleMatches: true, textLengthDelta: 0 },
      { from: "desktop", to: "mobile", titleMatches: true, textLengthDelta: 0 },
    ]);
  });

  it("blocks and counts off-host requests per phase without stopping other phases", async () => {
    const { mock, promise } = render({ desktop: { extraRequest: "https://off-host.example/pixel.png" } });
    const record = await promise;
    expect(record.status).toBe("render_incomplete");
    expect(record.phases.desktop.blockedRequests).toBe(1);
    expect(record.phases.desktop.status).toBe("render_incomplete");
    expect(record.phases.raw.blockedRequests).toBe(0);
    expect(record.phases.mobile.blockedRequests).toBe(0);
    expect(mock.blocked).toEqual([{ url: "https://off-host.example/pixel.png", phase: "desktop" }]);
    expect(record.deltas[0]?.titleMatches).toBeNull();
    expect(record.deltas[0]?.textLengthDelta).toBeNull();
  });

  it("re-authorizes the final URL on every phase and records the failure", async () => {
    const { promise } = render({ raw: { finalUrl: "https://other.example/" } });
    const record = await promise;
    expect(record.status).toBe("render_incomplete");
    expect(record.phases.raw.status).toBe("render_incomplete");
    expect(record.phases.raw.finalUrl).toBe("https://other.example/");
    expect(record.phases.raw.htmlHash).toBeNull();
    expect(record.phases.raw.error).toMatch(/exact verified public HTTPS hostname/);
    expect(record.phases.desktop.status).toBe("complete");
  });

  it("bounds the stored title and rejects oversized rendered documents", async () => {
    const bounded = await render({ default: { title: "T".repeat(600) } }).promise;
    expect(bounded.phases.desktop.title?.length).toBe(MAX_TITLE_CHARS);
    const oversized = await render({ default: { html: "x".repeat(5 * 1024 * 1024 + 1) } }).promise;
    expect(oversized.phases.mobile.status).toBe("render_incomplete");
    expect(oversized.phases.mobile.htmlHash).toBeNull();
    expect(oversized.phases.mobile.error).toBe("Rendered document too large");
  });

  it("keeps a deterministic HTML hash and exposes only bounded evidence fields", async () => {
    const html = '<html><body><a href="/secret-token-page">Hidden</a></body></html>';
    const { promise } = render({ default: { html, title: "Example", text: "Hidden" } });
    const record = await promise;
    expect(record.phases.desktop.htmlHash).toBe(await sha256(canonicalJson(html)));
    const serialized = JSON.stringify(record);
    expect(serialized).not.toContain("secret-token-page");
    expect(serialized).not.toContain("renderedHtml");
    expect(serialized.length).toBeLessThan(MAX_EVIDENCE_JSON_CHARS);
  });

  it("reports desktop and mobile field deltas against the raw pass", async () => {
    const { promise } = render({
      raw: { title: "Raw", text: "Raw body" },
      desktop: { title: "Raw", text: "Raw body extended" },
      mobile: { title: "Mobile", text: "Raw body extended" },
    });
    const record = await promise;
    expect(record.deltas[0]).toEqual({ from: "raw", to: "desktop", titleMatches: true, textLengthDelta: 9 });
    expect(record.deltas[1]).toEqual({ from: "desktop", to: "mobile", titleMatches: false, textLengthDelta: 0 });
  });
});

describe("separated render evidence store", () => {
  const directories: string[] = [];
  const stores: RenderEvidenceStore[] = [];

  function store(): RenderEvidenceStore {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gtm-geo-render-evidence-"));
    directories.push(dir);
    const created = new RenderEvidenceStore(path.join(dir, "evidence.sqlite3"));
    stores.push(created);
    return created;
  }
  afterEach(() => {
    for (const entry of stores.splice(0)) entry.close();
    for (const dir of directories.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("appends and lists bounded evidence rows, newest first", () => {
    const db = store();
    const first = recordFixture();
    const second = recordFixture({ capturedAt: "2026-12-12T11:00:00Z", status: "render_incomplete" });
    db.append("tenant-a", HOST, first);
    db.append("tenant-a", HOST, second);
    expect(db.count("tenant-a", HOST)).toBe(2);
    const rows = db.list("tenant-a", HOST);
    expect(rows.length).toBe(2);
    expect(rows[0]?.captured_at).toBe("2026-12-12T11:00:00Z");
    expect(rows[0]?.overall_status).toBe("render_incomplete");
    expect(rows[0]?.evidence_json).toBe(canonicalJson(second));
    expect(JSON.parse(rows[0]?.evidence_json ?? "{}")).toEqual(second);
    expect(rows[1]?.evidence_json).toBe(canonicalJson(first));
  });

  it("enforces tenant isolation and prunes beyond the bounded retention", () => {
    const db = store();
    for (let index = 0; index < 25; index += 1) {
      db.append("tenant-a", HOST, recordFixture({ capturedAt: `2026-12-12T10:${String(index).padStart(2, "0")}:00Z` }));
    }
    db.append("tenant-b", HOST, recordFixture());
    expect(db.count("tenant-a", HOST)).toBe(20);
    expect(db.count("tenant-b", HOST)).toBe(1);
    expect(db.count("tenant-b")).toBe(1);
    const rows = db.list("tenant-a", HOST, 50);
    expect(rows.length).toBe(20);
    expect(rows[0]?.captured_at).toBe("2026-12-12T10:24:00Z");
  });

  it("rejects malformed or off-scope evidence without writing anything", () => {
    const db = store();
    expect(() => db.append("tenant-a", HOST, recordFixture({ format: "geo-v2-render-v1" as never }))).toThrow(/format/);
    expect(() => db.append("tenant-a", HOST, recordFixture({ url: "https://other.example/" }))).toThrow(/exact verified HTTPS host/);
    expect(() => db.append("tenant-a", HOST, recordFixture({
      phases: { raw: phaseFixture(), desktop: phaseFixture({ title: "T".repeat(513) }), mobile: phaseFixture() },
    }))).toThrow(/desktop phase title/);
    expect(() => db.append("tenant-a", HOST, recordFixture({
      phases: { raw: phaseFixture(), desktop: phaseFixture(), mobile: phaseFixture({ htmlHash: "nothash" }) },
    }))).toThrow(/mobile HTML hash/);
    expect(() => db.append("tenant-a", HOST, recordFixture({ deltas: [] }))).toThrow(/deltas/);
    expect(() => db.append("../escape", HOST, recordFixture())).toThrow(/tenant identity/);
    expect(db.count()).toBe(0);
  });

  it("keeps the evidence store separate from the production data volume", () => {
    expect(DEFAULT_RENDER_EVIDENCE_PATH).toBe("/evidence/geo-render-evidence.sqlite3");
    expect(DEFAULT_RENDER_EVIDENCE_PATH.startsWith("/data")).toBe(false);
    expect(MAX_EVIDENCE_JSON_CHARS).toBe(64 * 1024);
  });
});
