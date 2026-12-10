/** U04.01 — Canonical immutable report snapshot. One stored Report Studio
 * revision is the single source every surface renders from: the console
 * exports (HTML, PDF, Markdown), the MCP read tool and the client portal
 * all consume this exact snapshot, so findings, figures, locale, revision
 * and references cannot disagree across exports. The snapshot is a pure
 * projection of the stored revision: it adds no value, invents no finding
 * and redacts nothing (the redaction policy is declared verbatim); the
 * content digest identifies the exact revision any export was rendered
 * from, and every export carries it. U04.02 extends the same contract with
 * the executive first page (src/report/executive.ts): a pure localized
 * projection of these same fields, so every surface leads with it.
 * U04.04 adds the paginated contents structure (src/report/contents.ts):
 * the ordered table of contents, grouped workstreams, retained evidence,
 * competitive context and measurement plan every export paginates from. */
import { createHash } from "node:crypto";
import { executivePage } from "./executive.js";
import { reportContents } from "./contents.js";
import type { ExecutivePage } from "./executive.js";
import type { ReportContents } from "./contents.js";
import type { StudioAction, StudioRevision, StudioSection } from "./studio.js";
import type { WhiteLabelBrand } from "../report-access/brand.js";

/** U04.04 bumps the model: the snapshot gained the paginated contents
 * structure (ordered table of contents, grouped workstreams, retained
 * evidence with its screenshot policy, competitive context status,
 * measurement plan with owners). */
export const SNAPSHOT_MODEL_VERSION = 4;
/** Rendering contract version: bump when an export layout changes the way
 * snapshot values are presented, so consumers can compare generations.
 * U04.05 — consistent branding (resolved house/agency identity, growth
 * mark, accessible markup) changes the presentation, not the model. */
export const SNAPSHOT_RENDER_VERSION = 5;

/** One normalized figure: a counted value derived from the revision, never a
 * computed estimate. Fixtures compare these across exports. */
export interface SnapshotFigure { key: string; value: number }

/** One retained evidence reference a section points at (spec §4.2 references). */
export interface SnapshotReference { module: StudioSection["module"]; id: string; start: string; method: string }

/** Spec §4.2 ReportSnapshot: immutable revision, tenant scope, locale,
 * template version, findings (sections with their observation rows),
 * figures, action plan, branding, redaction policy and rendering version. */
export interface ReportSnapshot {
  modelVersion: number;
  renderVersion: number;
  /** Report ID and immutable revision number the snapshot pins. */
  id: string;
  revision: number;
  createdAt: string;
  title: string;
  summary: string;
  locale: "fr" | "en";
  /** Scope fingerprint of the tenant the revision was generated for. */
  tenantScope: string;
  templateVersion: { id: string; revision: number; name: string };
  branding: WhiteLabelBrand | null;
  findings: StudioSection[];
  figures: SnapshotFigure[];
  actionPlan: StudioAction[];
  /** U04.02 — Executive first page: main action, top three priorities,
   * grouped corrections, the 42 GEO control statuses and the missing
   * sources with what access unlocks. Pure projection of the fields above. */
  executive: ExecutivePage;
  /** U04.04 — Paginated contents structure: ordered table of contents,
   * grouped workstreams, retained evidence, competitive context and
   * measurement plan. Pure projection of the fields above. */
  contents: ReportContents;
  references: SnapshotReference[];
  /** Declared redaction policy: every field is exported verbatim. */
  redaction: { policy: "verbatim" };
  /** sha256 of the canonical projection: identical across every surface of
   * the same revision, different for any other content. */
  contentDigest: string;
}

/** Deterministic digest of the canonical projection: a fixed field order,
 * JSON-serialized; the same revision always digests identically. */
export function snapshotDigest(snapshot: Omit<ReportSnapshot, "contentDigest">): string {
  return createHash("sha256").update(JSON.stringify([
    snapshot.modelVersion, snapshot.renderVersion, snapshot.id, snapshot.revision, snapshot.createdAt,
    snapshot.locale, snapshot.tenantScope, snapshot.templateVersion, snapshot.branding,
    snapshot.findings, snapshot.figures, snapshot.actionPlan, snapshot.executive, snapshot.contents, snapshot.references, snapshot.redaction,
  ]), "utf8").digest("hex");
}

/** Project one stored immutable revision into the canonical snapshot. Pure:
 * same revision in, same snapshot out, nothing recomputed or invented. */
export function reportSnapshot(id: string, revision: StudioRevision): ReportSnapshot {
  const figures: SnapshotFigure[] = revision.sections.flatMap(section => [
    { key: `findings.${section.module}.rows`, value: section.rows.length },
    { key: `findings.${section.module}.totalRows`, value: section.totalRows },
  ]);
  figures.push({ key: "actionPlan", value: revision.actions.length });
  const snapshot: Omit<ReportSnapshot, "contentDigest"> = {
    modelVersion: SNAPSHOT_MODEL_VERSION,
    renderVersion: SNAPSHOT_RENDER_VERSION,
    id,
    revision: revision.revision,
    createdAt: revision.createdAt,
    title: revision.title,
    summary: revision.summary,
    locale: revision.template.language,
    tenantScope: revision.scopeFingerprint,
    templateVersion: { id: revision.template.id, revision: revision.template.revision, name: revision.template.name },
    branding: revision.template.brand,
    findings: revision.sections,
    figures,
    actionPlan: revision.actions,
    executive: executivePage(revision.template.language, revision.sections, revision.actions),
    contents: reportContents(revision.template.language, revision.sections, revision.actions),
    references: revision.sections.flatMap(section => section.auditRef ? [{ module: section.module, id: section.auditRef.id, start: section.auditRef.start, method: section.auditRef.method }] : []),
    redaction: { policy: "verbatim" },
  };
  return { ...snapshot, contentDigest: snapshotDigest(snapshot) };
}

/** Client-portal projection of the snapshot: the same canonical values every
 * export renders — same findings, figures, action plan, executive first
 * page, contents structure, locale, revision, references and digest —
 * without the workspace-internal fields (report ID, scope fingerprint,
 * internal template ID). */
export type SnapshotPresentation = Omit<ReportSnapshot, "id" | "tenantScope" | "templateVersion">;
export function snapshotPresentation(snapshot: ReportSnapshot): SnapshotPresentation {
  return {
    modelVersion: snapshot.modelVersion, renderVersion: snapshot.renderVersion,
    revision: snapshot.revision, createdAt: snapshot.createdAt,
    title: snapshot.title, summary: snapshot.summary, locale: snapshot.locale,
    branding: snapshot.branding, findings: snapshot.findings, figures: snapshot.figures,
    actionPlan: snapshot.actionPlan, executive: snapshot.executive, contents: snapshot.contents,
    references: snapshot.references,
    redaction: snapshot.redaction, contentDigest: snapshot.contentDigest,
  };
}
