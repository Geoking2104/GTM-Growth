import { describe, expect, it, vi, afterEach } from "vitest";
import { parseHTML } from "linkedom";
import { readFileSync } from "node:fs";
import { renderFreeReport360 } from "../site/console/report360.js";
import { approvedV2Grid } from "../src/geo/score/v2/approved-grid.js";
import { calculateV2Coverage } from "../src/geo/score/v2/coverage.js";
import { publicV2Coverage } from "../src/geo/score/v2/public.js";

import PDFDocument from "pdfkit";
import { drawMetrics } from "../src/report-access/metrics-pdf.js";
import { registerReportFonts } from "../src/report/theme.js";
import type { FreeReport360 } from "../src/freeread/report360.js";

const baseReport = {
  schemaVersion: 1, method: "geo-v1-public-page", scope: "single_public_url",
  sourceUrl: "https://example.com/products", observedAt: "2026-11-16T10:20:00Z",
  pillars: [
    { id: "seo", coverage: "measured", score: null, observedChecks: 6, needsAttention: 2 },
    { id: "geo", coverage: "measured", score: 56, observedChecks: 10, needsAttention: 4 },
    { id: "ai", coverage: "partial", score: null, observedChecks: null, needsAttention: null },
    { id: "crm", coverage: "not_measured", score: null, observedChecks: null, needsAttention: null },
    { id: "social", coverage: "partial", score: null, observedChecks: null, needsAttention: null, observedCount: 0 },
  ],
  actions: [
    { id: "seo.title", code: "title", pillar: "seo", kind: "observed_fix", priority: "high", effort: "low", owner: "content", points: null, proof: { label: "Title", value: "missing <script>alert(1)</script>", note: "Observed HTML", sourceUrl: "https://example.com/products", observedAt: "2026-11-16T10:20:00Z" } },
    { id: "ai.connect_measurement", code: "ai_measurement", pillar: "ai", kind: "next_step", priority: "medium", effort: "medium", owner: "marketing", points: null, proof: null },
    { id: "crm.connect_conversions", code: "crm_measurement", pillar: "crm", kind: "next_step", priority: "medium", effort: "medium", owner: "analytics", points: null, proof: null },
    { id: "social.validate_presence", code: "social_presence", pillar: "social", kind: "next_step", priority: "low", effort: "low", owner: "marketing", points: null, proof: null },
  ],
};

afterEach(() => vi.unstubAllGlobals());
function render(lang: "fr" | "en", report: any = baseReport) {
  const { document, window } = parseHTML("<html><body></body></html>");
  vi.stubGlobal("document", document); vi.stubGlobal("window", window);
  const tree = renderFreeReport360(report, lang);
  document.body.append(tree);
  return { document, window, tree };
}

describe("bilingual free 360 report", () => {
  it("uses the HTML counts in the PDF, including zero, unknown and not applicable", () => {
    const controls = ["measured", "measured", "unknown", "not_applicable"].map((status, i) => ({
      controlId: "M0" + (i + 1), title: "Test", category: "meta", status,
      outcome: ["pass", "review", "unknown", "not_applicable"][i],
    }));
    const report = { ...baseReport, method: "geo-v2-public-evidence", geoV2: { controls, gridVersion: "v2" } };
    const { tree } = render("fr", report);
    const html = tree.querySelector('[data-category="meta"]');
    expect(html.querySelector(".report360-v2-category-count").textContent).toBe("2/4 observés");
    const doc = new PDFDocument();
    registerReportFonts(doc);
    const printed = vi.spyOn(doc, "text");
    drawMetrics(doc, report as unknown as FreeReport360, "fr", { meta: ["Métadonnées", "Metadata"] });
    const text = printed.mock.calls.map(args => String(args[0]));
    expect(text).toContain(tree.querySelector(".report360-pillar-seo [role=progressbar]").getAttribute("aria-valuenow") + " %");
    const idx = text.indexOf("Métadonnées");
    expect(text.slice(idx + 1, idx + 8)).toEqual([
      html.querySelector(".report360-v2-category-count").textContent.split(" ")[0], "50 %", "75 %",
      ...["pass", "review", "unknown"].map(key => html.querySelector(".report360-v2-cell-" + key + " .report360-v2-cell-value").textContent),
      "1",
    ]);
    doc.end(); doc.resume();
  });

  it.each(["fr", "en"] as const)("renders five distinct pillars, source, proof and an actionable plan in %s", (lang) => {
    const { document, tree } = render(lang);
    expect(tree.querySelectorAll(".report360-pillar")).toHaveLength(5);
    expect([...tree.querySelectorAll(".report360-pillar a")].map((a) => a.getAttribute("href"))).toEqual(
      ["audit", "geo", "ai_visibility", "crm/connections", "social/connections"].map((tab) => `/console/?lang=${lang}#${tab}`),
    );
    expect(tree.querySelectorAll(".report360-action")).toHaveLength(4);
    expect(tree.querySelectorAll(".report360-steps li")).toHaveLength(12);
    expect(tree.querySelectorAll(".report360-proof code")).toHaveLength(1);
    expect(tree.textContent).toContain(lang === "fr" ? "Moteurs IA" : "AI engines");
    expect(tree.textContent).toContain(lang === "fr" ? "Non mesuré" : "Not measured");
    expect(tree.textContent).not.toContain("0/100");
    expect(tree.querySelector(".report360-source")?.getAttribute("href")).toBe("https://example.com/products");
    expect(tree.querySelector(".report360-footer .report360-workspace")?.getAttribute("href")).toBe("#c-login-form");
    expect(tree.querySelectorAll(".report360-copy")).toHaveLength(4);
    expect(document.querySelector("script")).toBeNull(); // untrusted text cannot run
    expect(tree.querySelector(".report360-proof code")?.textContent).toContain("<script>");
  });

  it("filters actual actions without removing conditional steps or claiming a CRM failure", () => {
    const { tree } = render("fr");
    const button = [...tree.querySelectorAll(".report360-filter")].find(b => b.dataset.pillar === "crm");
    button?.onclick?.();
    expect(button?.getAttribute("aria-pressed")).toBe("true");
    expect([...tree.querySelectorAll(".report360-action")].filter(a => !a.hidden).map(a => a.dataset.pillar)).toEqual(["crm"]);
    expect(tree.querySelector(".report360-action-crm")?.textContent).toContain("Étape conditionnelle");
  });

  it("copies the human-readable steps with dated source proof", async () => {
    const { tree } = render("en");
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const button = tree.querySelector(".report360-action-seo .report360-copy");
    await button?.onclick?.();
    expect(writeText).toHaveBeenCalledOnce();
    expect(writeText.mock.calls[0][0]).toContain("https://example.com/products");
    expect(writeText.mock.calls[0][0]).toContain("2026-11-16T10:20:00Z");
    expect(button?.textContent).toBe("Action copied");
  });

  it.each(["fr", "en"] as const)("keeps the audit identity and complete Gantt in the printable overview (%s)", lang => {
    const { document, window, tree } = render(lang);
    document.title = "Console";
    expect(tree.querySelector(".report360-brand img").getAttribute("src")).toBe("/assets/logo-128.png");
    expect(tree.querySelector(".report360-meta time").textContent).toContain("10:20 UTC");
    expect(tree.querySelectorAll(".report360-gantt tbody tr:not(:first-child)")).toHaveLength(baseReport.actions.length + 1);
    expect(tree.querySelectorAll(".report360-gantt [data-channel=sms] td.planned")).toHaveLength(2);
    expect(tree.querySelector(".report360-gantt [data-channel=sms]").textContent).toContain(lang === "fr" ? "Étape conditionnelle" : "Conditional next step");
    window.dispatchEvent(new window.Event("beforeprint"));
    expect(document.title).toContain("example.com-2026-11-16");
    window.dispatchEvent(new window.Event("afterprint"));
    expect(document.title).toBe("Console");
  });

  it("sends a public PDF request to email verification", () => {
    const { tree } = render("en");
    expect(tree.querySelector(".report360-print")?.getAttribute("href")).toBe("#report-invitation");
    expect(tree.querySelector(".report360-print")?.textContent).toContain("Download");
  });

  it.each(["fr", "en"] as const)("shows a source-linked 42-control v2 ledger, safe visual preview and connected-module actions in %s", async (lang) => {
    const v2 = publicV2Coverage(await calculateV2Coverage(approvedV2Grid(), { url: "https://example.com/products" }, [
      { controlId: "M01", status: "measured", earned: 0, proof: { type: "extract", value: "No <title> found", url: "https://example.com/products" } },
    ]));
    const report = {
      ...baseReport,
      method: "geo-v2-public-evidence",
      pillars: baseReport.pillars.map(p => p.id === "geo" ? { ...p, score: null, coverage: "partial", observedChecks: 1 } : p),
      geoV2: v2,
      sourcePreview: {
        kind: "observed_html_reconstruction", title: "<script>unsafe</script> Products", description: "A real page description",
        heading: "A shop heading", subheadings: ["Popular products", "Contact"], screenshotUrl: null,
      },
      actions: [...baseReport.actions, { id: "geo.v2.M01", code: "geo_v2_check", checkId: "M01", title: "Descriptive title", pillar: "geo", kind: "observed_fix", priority: "high", effort: "low", risk: "low", owner: "technical", points: null, proof: { label: "M01", value: "No HTML title", sourceUrl: "https://example.com/products", observedAt: baseReport.observedAt } }],
    };
    const { document, tree } = render(lang, report);
    expect(tree.querySelectorAll(".report360-v2-row")).toHaveLength(42);
    expect(tree.querySelectorAll(".report360-v2-category")).toHaveLength(8);
    expect(tree.querySelectorAll(".report360-v2-unknown")).toHaveLength(41);
    expect(tree.querySelectorAll(".report360-v2-measured")).toHaveLength(1);
    expect(tree.querySelector(".report360-visual")?.textContent).toContain("<script>unsafe</script>");
    expect(tree.querySelector(".report360-visual")?.textContent).toContain(lang === "fr" ? "PAS UNE CAPTURE" : "NOT A SCREENSHOT");
    expect(document.querySelector("script")).toBeNull();
    expect(tree.querySelectorAll(".report360-connection")).toHaveLength(3);
    expect(tree.querySelector(".report360-connection-ai a")?.getAttribute("href")).toBe(`/console/?lang=${lang}#ai_visibility`);
    expect(tree.querySelector(".report360-connection-crm a")?.getAttribute("href")).toBe(`/console/?lang=${lang}#crm/connections`);
    expect(tree.querySelector(".report360-connection-social a")?.getAttribute("href")).toBe(`/console/?lang=${lang}#social/connections`);
    expect(tree.textContent).not.toContain("56/100");
    expect(tree.textContent).not.toContain("No HTML title: 0/100");    // Plain-language score status instead of "v2" jargon, integrated with the category table.
    expect(tree.textContent?.match(/.{0,60}(score v2|v2 score|GEO v2(?!\.\d)|Grille GEO v2).{0,60}/i)?.[0] ?? null).toBeNull();
    const status = tree.querySelector(".report360-v2-score-incomplete");
    expect(status?.textContent).toContain(lang === "fr" ? "Note de visibilité IA sur 100 : pas encore calculée" : "AI visibility score out of 100: not calculated yet");
    expect(status?.textContent).toContain(lang === "fr" ? "1 contrôles sur 42 sont faits et 41 restent à vérifier" : "1 of 42 checks are done and 41 still need verifying");
    expect(status?.querySelectorAll(".report360-v2-missing li").length).toBeGreaterThan(0);
    expect(status?.querySelector("a")?.getAttribute("href")).toBe("#c-login-form");
    const rows = [...tree.querySelectorAll(".report360-v2-category")];
    expect(rows.every(row => row.querySelectorAll(".report360-v2-cell").length === 3)).toBe(true);
    const total = (key: string) => rows.reduce((sum, row) => sum + Number(row.querySelector(`.report360-v2-cell-${key} .report360-v2-cell-value`)?.textContent), 0);
    expect(total("pass") + total("review")).toBe(1);
    expect(total("unknown")).toBe(41);
    expect(tree.querySelector(".report360-v2-method")?.textContent).toMatch(/\d/);
  });
});
