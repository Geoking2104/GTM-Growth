import { readFileSync } from "node:fs";
import { rankedActions, projectedScore } from "../site/console/action-plan.js";
import { describe, expect, it, vi } from "vitest";
import PDFDocument from "pdfkit";
import { drawChannelGantt, geoPlanActions, proposedWindow, type PlanAction } from "../src/report/gantt.js";
import { actionPlanMarkdown, drawActionAppendix } from "../src/report/action-appendix.js";
import { registerReportFonts } from "../src/report/theme.js";

const action: PlanAction = { channel: "seo", title: "Review indexing", owner: "SEO lead", priority: "critical", effort: "medium", conditional: false };

describe("PDF channel Gantt", () => {
  it("keeps the archived ranking, Gantt rows and projections aligned with both homepages", () => {
    const { audit } = JSON.parse(readFileSync("site/reports/opendpe.json", "utf8"));
    const rows = rankedActions<{ checkId: string; priority: string; points: number }>(audit.recommendations);
    const ids = rows.map(r => r.checkId);
    expect(ids).toHaveLength(16);
    expect(rows.reduce((n, r) => n + r.points, 0)).toBe(29);
    expect([projectedScore(audit, 6), projectedScore(audit, 16)]).toEqual([86, 100]);
    expect(geoPlanActions(audit.recommendations).map(r => r.title.split(" · ")[0])).toEqual(ids);
    for (const file of ["site/index.html", "site/fr/index.html", "site/reports/opendpe.html"]) {
      const html = readFileSync(file, "utf8");
      expect([...html.matchAll(/data-check="([^"]+)"/g)].map(m => m[1])).toEqual(ids);
    }
  });

  it("uses priority and effort to propose bounded, relative weeks", () => {
    expect(proposedWindow(action)).toEqual([1, 2]);
    expect(proposedWindow({ ...action, priority: "medium", effort: "low" })).toEqual([2, 2]);
    expect(proposedWindow({ ...action, priority: "low", effort: "high" })).toEqual([3, 4]);
  });

  it("uses audit recommendations, including those outside the first twelve", () => {
    const rec = { category: "meta", action: "Set a title", priority: "high", checkId: "meta.title", points: 2 } as const;
    const rows = geoPlanActions([...Array(12).fill(rec), { ...rec, category: "ai_discovery", action: "Publish the discovery file" }]);
    expect(rows).toHaveLength(13);
    expect(rows[0]).toMatchObject({ channel: "seo", owner: "SEO team", title: "meta.title · Set a title" });
    expect(rows[12]).toMatchObject({ channel: "ai", owner: "Technical team", title: "meta.title · Publish the discovery file" });
  });

  it.each(["fr", "en"] as const)("keeps every action, its lead and the week axis on paginated %s charts", language => {
    const doc = new PDFDocument({ size: "A4", margin: 42, bufferPages: true });
    registerReportFonts(doc);
    const drawn = vi.spyOn(doc, "text");
    const rows = Array.from({ length: 42 }, (_, i) => ({ ...action, title: `Action ${i + 1}` }));
    drawChannelGantt(doc, rows, language);
    const labels = drawn.mock.calls.map(args => args[0]);
    const pages = doc.bufferedPageRange().count - 1;
    expect(pages).toBeGreaterThan(1);
    expect(labels.filter(label => label === (language === "fr" ? "S4" : "W4"))).toHaveLength(pages);
    for (const row of rows) expect(labels).toContain(row.title);
    expect(labels.filter(label => label === action.owner)).toHaveLength(rows.length);
    expect(labels).toContain("SMS");
    expect(labels).toContain(language === "fr" ? "Étape conditionnelle" : "Conditional step");
    doc.end();
  });
});

describe("standalone action brief", () => {
  it.each(["fr", "en"] as const)("embeds the same complete %s Markdown and draws the exact report link last", language => {
    const context = { sourceUrl: "https://example.com/store", observedAt: "2026-02-03T08:11:00Z", method: "geo-v2-public-evidence" };
    const actions = Array.from({ length: 25 }, (_, i) => ({ ...action, title: `Check ${i + 1}`, evidence: "JSON-LD scripts 0; parse errors 0; objects 0", verify: "Read the same URL again." }));
    const md = actionPlanMarkdown(context, actions, language);
    expect(md).toContain(context.sourceUrl);
    expect(md).toContain(context.observedAt);
    expect(md).toContain(language === "fr" ? "S1–S2" : "W1–W2");
    expect(md.match(/^- \[ \]/gm)).toHaveLength(26); // 25 audit actions and the conditional SMS pilot
    for (const row of actions) expect(md).toContain("- [ ] " + row.title + "\n");
    expect(md).toContain(language === "fr" ? "Constat relevé" : "Observed evidence");
    expect(md).toContain("JSON-LD scripts 0; parse errors 0; objects 0");
    expect(md).toContain("## SMS");
    expect(md).toContain(language === "fr" ? "Étape conditionnelle" : "Conditional step");

    const doc = new PDFDocument({ size: "A4", margin: 42, bufferPages: true });
    registerReportFonts(doc);
    const embedded = vi.spyOn(doc, "file");
    const text = vi.spyOn(doc, "text");
    const link = vi.spyOn(doc, "link");
    const url = `https://workspace.example/report/?id=saved&lang=${language}`;
    drawActionAppendix(doc, md, language, url);
    expect(embedded.mock.calls[0][0]).toEqual(Buffer.from(md, "utf8"));
    expect(embedded.mock.calls[0][1]?.type).toBe("text/markdown");
    const drawn = text.mock.calls.map(args => args[0]);
    for (const block of md.trimEnd().split("\n\n")) expect(drawn).toContain(block);
    expect(drawn.at(-1)).toBe(url);
    expect(link.mock.calls.some(args => args[4] === url)).toBe(true);
    expect(doc.bufferedPageRange().count).toBeGreaterThan(2);
    doc.end();
  });
});
