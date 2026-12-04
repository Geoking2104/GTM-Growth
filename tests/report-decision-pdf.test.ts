import PDFDocument from "pdfkit";
import { describe, expect, it, vi } from "vitest";
import { reportNavigation } from "../src/report-access/navigation-pdf.js";
import { registerReportFonts } from "../src/report/theme.js";
import { drawMetrics } from "../src/report-access/metrics-pdf.js";
import type { FreeReport360 } from "../src/freeread/report360.js";

describe("decision report pages", () => {
  it("indexes actual multi-page output and assigns each footer and bookmark to its rendered page", () => {
    const pdf = new PDFDocument({ size: "A4", margin: 42, bufferPages: true });
    registerReportFonts(pdf);
    const outline = vi.spyOn(pdf.outline, "addItem");
    const link = vi.spyOn(pdf, "goTo");
    const labels = vi.spyOn(pdf, "text");
    const nav = reportNavigation(pdf, true);
    nav.cover("Synthèse");
    nav.reserveContents();
    nav.section("empty", "Absent", () => {});
    nav.section("checks", "Contrôles", () => { pdf.addPage(); pdf.addPage(); pdf.addPage(); });
    nav.section("access", "Accès", () => { pdf.addPage(); });
    nav.finish("GTM Growth · kayroslab.com · example.org · v2 · 2026-12-04");
    expect(pdf.bufferedPageRange().count).toBe(6);
    expect(outline.mock.calls.map(call => call[0])).toEqual(["Synthèse", "Sommaire", "Contrôles", "Accès"]);
    expect(labels.mock.calls.map(call => call[0])).toContain("3–5");
    expect(labels.mock.calls.filter(call => call[0] === "360°  /  Contrôles")).toHaveLength(3);
    expect(labels.mock.calls.filter(call => String(call[0]).includes("kayroslab.com"))).toHaveLength(6);
    expect(link.mock.calls.map(call => call[4])).toContain("checks");
    expect(link.mock.calls.map(call => call[4])).toContain("contents");
    pdf.end();
  });

  it("prints both denominators and shows undefined compliance for an unobserved family", () => {
    const pdf = new PDFDocument({ size: "A4", margin: 42, bufferPages: true });
    registerReportFonts(pdf);
    const drawn = vi.spyOn(pdf, "text");
    const report = { pillars: [], geoV2: { controls: [
      { category: "meta", status: "measured", outcome: "pass" },
      { category: "meta", status: "measured", outcome: "review" },
      { category: "meta", status: "unknown", outcome: "unknown" },
      { category: "meta", status: "not_applicable", outcome: "not_applicable" },
      { category: "rendering", status: "unknown", outcome: "unknown" },
    ] } } as unknown as FreeReport360;
    drawMetrics(pdf, report, "fr", { meta: ["Métadonnées", "Metadata"], rendering: ["Rendu", "Rendering"] });
    const labels = drawn.mock.calls.map(call => call[0]);
    expect(labels).toContain("2/4 · 50 %");
    expect(labels).toContain("1/2 · 50 %");
    expect(labels).toContain("0/0 · Indisponible");
    expect(labels).not.toContain("0/0 · 0 %");
    pdf.end();
  });
});
