import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { actionPlanMarkdown } from "../report/action-appendix.js";
import { geoPlanActions } from "../report/gantt.js";
import { writeGeoReportPdf, type PdfReportInput } from "../report/pdf.js";

/** Only this server-selected, immutable sample may be requested from the public form. */
export const openDpeSample = {
  kind: "archived_sample",
  sample: "opendpe",
  sourceUrl: "https://www.opendpe.net/",
} as const;

type Archive = Omit<PdfReportInput, "generatedAt" | "outPath"> & { generatedAt: string };

async function readArchive(): Promise<Archive> {
  return JSON.parse(await readFile(new URL("../../site/reports/opendpe.json", import.meta.url), "utf8")) as Archive;
}

export async function archivedSampleIdentity() {
  const { audit, generatedAt } = await readArchive();
  return { sourceUrl: audit.url, observedAt: generatedAt };
}

export async function archivedSampleActionMarkdown(): Promise<string> {
  const { audit, generatedAt } = await readArchive();
  return actionPlanMarkdown({ sourceUrl: audit.url, observedAt: generatedAt, method: "GEO v1" }, geoPlanActions(audit.recommendations, audit.checks), "en");
}

export async function archivedSamplePdf(workspaceUrl?: string): Promise<Buffer> {
  // The archive is shared, but each rendered PDF contains the recipient's own report link.
  const snapshot = await readArchive();
  const dir = await mkdtemp(join(tmpdir(), "gtm-archive-"));
  try {
    const outPath = join(dir, "report.pdf");
    await writeGeoReportPdf({ ...snapshot, generatedAt: new Date(snapshot.generatedAt), outPath, workspaceUrl });
    return await readFile(outPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
