import { describe, expect, it, vi } from "vitest";
import PDFDocument from "pdfkit";
import { drawChannelGantt, geoPlanActions, proposedWindow, type PlanAction } from "../src/report/gantt.js";
import { registerReportFonts } from "../src/report/theme.js";

const action: PlanAction = { channel: "seo", title: "Review indexing", owner: "SEO lead", priority: "critical", effort: "medium", conditional: false };

describe("PDF channel Gantt", () => {
  it("uses priority and effort to propose bounded, relative weeks", () => {
    expect(proposedWindow(action)).toEqual([1, 2]);
    expect(proposedWindow({ ...action, priority: "medium", effort: "low" })).toEqual([2, 2]);
    expect(proposedWindow({ ...action, priority: "low", effort: "high" })).toEqual([3, 4]);
  });

  it("uses audit recommendations, including those outside the first twelve", () => {
    const rec = { category: "meta", action: "Set a title", priority: "high", checkId: "meta.title", points: 2 } as const;
    const rows = geoPlanActions([...Array(12).fill(rec), { ...rec, category: "ai_discovery", action: "Publish the discovery file" }]);
    expect(rows).toHaveLength(13);
    expect(rows[0]).toMatchObject({ channel: "seo", owner: "SEO team", title: rec.action });
    expect(rows[12]).toMatchObject({ channel: "ai", owner: "Technical team", title: "Publish the discovery file" });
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
