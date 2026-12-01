import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeGeoReportPdf, type PdfReportInput } from "../report/pdf.js";

/** Only this server-selected, immutable sample may be requested from the public form. */
export const openDpeSample = {
  kind: "archived_sample",
  sample: "opendpe",
  sourceUrl: "https://www.opendpe.net/",
} as const;

let cached: Promise<Buffer> | undefined;
export function archivedSamplePdf(): Promise<Buffer> {
  cached ??= render().catch((error) => {
    cached = undefined;
    throw error;
  });
  return cached;
}

async function render(): Promise<Buffer> {
  const snapshot = JSON.parse(
    await readFile(new URL("../../site/reports/opendpe.json", import.meta.url), "utf8")
  ) as Omit<PdfReportInput, "generatedAt" | "outPath"> & { generatedAt: string };
  const dir = await mkdtemp(join(tmpdir(), "gtm-archive-"));
  try {
    const outPath = join(dir, "report.pdf");
    await writeGeoReportPdf({ ...snapshot, generatedAt: new Date(snapshot.generatedAt), outPath });
    return await readFile(outPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
