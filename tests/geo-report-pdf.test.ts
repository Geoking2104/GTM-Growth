import { stat, writeFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";

const auditMock = vi.hoisted(() => ({ runGeoAudit: vi.fn() }));
const citabilityMock = vi.hoisted(() => ({ runCitability: vi.fn() }));
const pdfMock = vi.hoisted(() => ({ writeGeoReportPdf: vi.fn() }));

vi.mock("../src/geo/audit.js", () => ({ runGeoAudit: auditMock.runGeoAudit }));
vi.mock("../src/geo/citability.js", () => ({ runCitability: citabilityMock.runCitability }));
vi.mock("../src/report/pdf.js", () => ({ writeGeoReportPdf: pdfMock.writeGeoReportPdf }));

import { handleToolCall, tools } from "../src/tools/index.js";

const fakeAudit = {
  url: "https://www.example.com/",
  score: 38,
  band: "foundation",
  details: {
    robots: { botsAllowed: ["Googlebot", "OAI-SearchBot"] },
    schema: { hasOrganization: true, hasWebsite: false, hasFaq: false, hasArticle: false },
    content: {
      hasHeadingHierarchy: true,
      hasListsOrTables: true,
      hasFrontLoading: false,
      numbersCount: 1,
      headingCount: 6,
      externalLinksCount: 2,
    },
    llms: { found: false, wordCount: 0, linksCount: 0 },
    signals: { freshnessDate: null },
    brand_entity: { kgPillarCount: 1, brandNameConsistent: true },
  },
};

const writesPdf = (body: string | Buffer) =>
  pdfMock.writeGeoReportPdf.mockImplementation(async (input: { outPath: string }) => {
    await writeFile(input.outPath, body);
  });

const payloadOf = (result: { content?: Array<{ text?: string }> }) =>
  JSON.parse(result.content?.[0]?.text ?? "{}");

describe("geo_report_pdf", () => {
  it("registers the tool beside the other GEO contracts", () => {
    const tool = tools.find((item) => item.name === "geo_report_pdf");
    expect(tool, "geo_report_pdf must be registered in src/tools/geo.ts").toBeTruthy();
  });

  it("refuses a call without a url, through the real dispatcher", async () => {
    const result = await handleToolCall("geo_report_pdf", {});
    expect(result.isError).toBe(true);
    expect(String(result.content?.[0]?.text)).toMatch(/Invalid arguments/);
  });

  it("returns the rendered PDF as base64 with its metadata", async () => {
    auditMock.runGeoAudit.mockResolvedValue(fakeAudit);
    citabilityMock.runCitability.mockResolvedValue({ score: 52 });
    writesPdf("%PDF-1.4\n%geo report test\n");

    const result = await handleToolCall("geo_report_pdf", { url: "https://www.example.com/" });
    expect(result.isError).toBeFalsy();
    const payload = payloadOf(result);
    expect(payload.filename).toBe("www.example.com-geo-report.pdf");
    expect(payload.bytes).toBeGreaterThan(0);
    expect(payload.score).toBe(38);
    expect(payload.band).toBe("foundation");
    expect(Buffer.from(payload.pdfBase64, "base64").toString("utf8")).toContain("%PDF-1.4");

    const input = pdfMock.writeGeoReportPdf.mock.calls[0][0];
    expect(input.platforms).toHaveLength(7);
    expect(input.citability).toEqual({ score: 52 });
    expect(input.brandName).toBeUndefined();
  });

  it("tolerates a citability failure and forwards the branding inputs", async () => {
    auditMock.runGeoAudit.mockResolvedValue(fakeAudit);
    citabilityMock.runCitability.mockRejectedValue(new Error("offline"));
    writesPdf("%PDF-1.4\n");

    const result = await handleToolCall("geo_report_pdf", {
      url: "https://www.example.com/",
      brandName: "Corthay",
      contactUrl: "https://www.example.com/contact",
    });
    expect(result.isError).toBeFalsy();
    const input = pdfMock.writeGeoReportPdf.mock.calls.at(-1)![0];
    expect(input.citability).toBeUndefined();
    expect(input.brandName).toBe("Corthay");
    expect(input.contactUrl).toBe("https://www.example.com/contact");
  });

  it("always removes the temporary file", async () => {
    auditMock.runGeoAudit.mockResolvedValue(fakeAudit);
    citabilityMock.runCitability.mockResolvedValue(undefined);
    let written = "";
    pdfMock.writeGeoReportPdf.mockImplementation(async (input: { outPath: string }) => {
      written = input.outPath;
      await writeFile(input.outPath, "%PDF-1.4\n");
    });

    await handleToolCall("geo_report_pdf", { url: "https://www.example.com/" });
    expect(written).toContain("gtm-mcp-");
    await expect(stat(written)).rejects.toThrow();
  });

  it("refuses an oversized export instead of truncating it", async () => {
    auditMock.runGeoAudit.mockResolvedValue(fakeAudit);
    citabilityMock.runCitability.mockResolvedValue(undefined);
    writesPdf(Buffer.alloc(2_000_001, 0x25));

    const result = await handleToolCall("geo_report_pdf", { url: "https://www.example.com/" });
    expect(result.isError).toBe(true);
    expect(String(result.content?.[0]?.text)).toMatch(/2 MB bound/);
  });
});
