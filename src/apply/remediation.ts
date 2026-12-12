/**
 * Remediation draft workflows (G02.06): robots, metadata, schema, llms.txt and
 * CMS content. A draft is always a bounded, fail-closed dry-run plan carrying a
 * preview diff, a scoped target, drift-guard evidence, an explicit permission
 * policy and the declared readback/rollback acceptance path. A draft never
 * writes and never authorizes a write: publication goes only through the Apply
 * Mode approve -> execute pipeline (scoped adapter, encrypted pre-write backup,
 * post-write readback, second-approval rollback).
 */
import { createHash } from "node:crypto";
import { boundedLcsDiff } from "./preview.js";
import { verifyPostApplyProposal, type PostApplyProposal } from "./post-proposal.js";
import { generateRobotsFix } from "../geo/generate/robots.js";
import { generateLlmsTxt } from "../geo/generate/llms.js";
import { generateJsonLd, renderJsonLdScript, type SchemaOptions } from "../geo/generate/schema.js";
import { extractLlmsLinks, compareLlmsToSitemap } from "../geo/drift.js";
import type { SitemapEntry } from "../geo/sitemap.js";

export type RemediationDomain = "robots" | "metadata" | "schema" | "llms-txt" | "cms-content";
export type RemediationTargetKind = "robots" | "llms" | "page-head" | "page-schema" | "wordpress-post";
export type RemediationDriftMethod = "llms-sitemap-drift" | "observed-content-cas";

/** Drift-guard evidence carried by every draft. `inSync` is null until an observation exists. */
export interface RemediationDriftGuard {
  method: RemediationDriftMethod;
  /** llms.txt links that no longer exist in the sitemap (llms-txt domain only). */
  stale: string[];
  /** Sitemap pages not linked from llms.txt (llms-txt domain only). */
  missing: string[];
  inSync: boolean | null;
}
export interface RemediationDraft {
  version: "remediation-draft-v1";
  draftId: string;
  tenantId: string;
  domain: RemediationDomain;
  target: { kind: RemediationTargetKind; url: string; path: string };
  observed: { sha256: string; fetchedFrom: string };
  proposedSha256: string;
  diffSha256: string;
  before: string;
  after: string;
  diff: string;
  changed: boolean;
  createdAt: string;
  expiresAt: string;
  manualReview: string[];
  driftGuard: RemediationDriftGuard;
  /** Only the CMS-content draft names an executable pipeline; every other domain stays preview-only until a scoped adapter exists. */
  executableVia: "apply-post-v1" | null;
  /** A draft is a plan, never authorization or an executed write. */
  mode: "dry-run";
}

const TENANT_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;
const TTL_MS = 15 * 60_000;
const LIMIT_BYTES = 64 * 1024;
const LIMIT_LINES = 400;
const PAGE_LIMIT_BYTES = 1_000_000;
const DRIFT_LIST_LIMIT = 25;
const TITLE_MIN = 20, TITLE_MAX = 60;
const sha256 = (value: string): string => createHash("sha256").update(value, "utf8").digest("hex");

function boundedDraftText(value: string, label: string): string {
  if (Buffer.byteLength(value, "utf8") > LIMIT_BYTES || value.includes("\0") ||
      value.split("\n").length > LIMIT_LINES)
    throw new Error(`${label} exceeds the remediation draft text budget`);
  return value;
}
/** A public HTTPS origin, without credentials, port, query or fragment. */
function publicOrigin(siteUrl: string): string {
  const site = new URL(siteUrl);
  if (site.protocol !== "https:" || site.port || site.username || site.password ||
      site.search || site.hash || !site.hostname.includes("."))
    throw new Error("A remediation draft requires a public HTTPS site origin");
  return site.origin;
}
/** A public HTTPS page URL; the path stays part of the scoped target. */
function publicPageUrl(pageUrl: string): URL {
  const page = new URL(pageUrl);
  if (page.protocol !== "https:" || page.port || page.username || page.password ||
      page.search || page.hash || !page.hostname.includes("."))
    throw new Error("A remediation draft requires a public HTTPS page URL without credentials or parameters");
  return page;
}
function fingerprint(draft: RemediationDraft): string {
  return sha256(JSON.stringify({
    tenant: draft.tenantId, domain: draft.domain,
    kind: draft.target.kind, url: draft.target.url, path: draft.target.path,
    observedSha: draft.observed.sha256, proposedSha: draft.proposedSha256, diffSha: draft.diffSha256,
    manualReview: draft.manualReview, driftGuard: draft.driftGuard,
    executableVia: draft.executableVia, createdAt: draft.createdAt, expiresAt: draft.expiresAt,
  }));
}
function createDraft(input: {
  tenantId: string; domain: RemediationDomain;
  target: { kind: RemediationTargetKind; url: string; path: string };
  before: string; after: string; manualReview: string[];
  driftGuard: RemediationDriftGuard; executableVia: "apply-post-v1" | null; now?: Date;
}): RemediationDraft {
  if (!TENANT_RE.test(input.tenantId)) throw new Error("Tenant identifier is invalid");
  const before = boundedDraftText(input.before, "Current content");
  const after = boundedDraftText(input.after, "Proposed content");
  const now = input.now ?? new Date();
  if (!Number.isFinite(now.getTime())) throw new Error("Invalid remediation draft date");
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + TTL_MS).toISOString();
  const diff = boundedLcsDiff(input.target.path, input.target.path, before, after);
  const draft: RemediationDraft = {
    version: "remediation-draft-v1", draftId: "", tenantId: input.tenantId, domain: input.domain,
    target: input.target,
    observed: { sha256: sha256(before), fetchedFrom: input.target.url },
    proposedSha256: sha256(after), diffSha256: sha256(diff),
    before, after, diff, changed: before !== after,
    createdAt, expiresAt,
    manualReview: [...new Set(input.manualReview)].map(note => note.slice(0, 500)),
    driftGuard: input.driftGuard, executableVia: input.executableVia, mode: "dry-run",
  };
  draft.draftId = fingerprint(draft);
  return draft;
}
const casGuard: RemediationDriftGuard = { method: "observed-content-cas", stale: [], missing: [], inSync: null };

/** robots.txt remediation: AI-crawler groups are appended, blocked bots are reported, never overridden. */
export function draftRobotsRemediation(input: {
  tenantId: string; siteUrl: string; observedStatus: 200 | 404; before: string; now?: Date;
}): RemediationDraft {
  const origin = publicOrigin(input.siteUrl);
  if (input.observedStatus === 404 && input.before) throw new Error("A missing robots.txt cannot have existing content");
  const before = input.observedStatus === 200 ? input.before : "";
  const fix = generateRobotsFix({ baseUrl: origin, existing: input.observedStatus === 200 ? before : null });
  const manualReview = fix.blocked.map(bot => `Existing rule blocks ${bot}; no automatic override proposed.`);
  return createDraft({ tenantId: input.tenantId, domain: "robots",
    target: { kind: "robots", url: `${origin}/robots.txt`, path: "/robots.txt" },
    before, after: fix.content, manualReview, driftGuard: casGuard, executableVia: null, now: input.now });
}

/** llms.txt remediation: regenerated from the sitemap, with explicit drift evidence against the observed file. */
export function draftLlmsTxtRemediation(input: {
  tenantId: string; siteUrl: string; observedStatus: 200 | 404; before: string;
  entries: SitemapEntry[]; siteName?: string; now?: Date;
}): RemediationDraft {
  const origin = publicOrigin(input.siteUrl);
  if (input.observedStatus === 404 && input.before) throw new Error("A missing llms.txt cannot have existing content");
  const before = input.observedStatus === 200 ? input.before : "";
  const drift = compareLlmsToSitemap(extractLlmsLinks(before, origin), input.entries.map(entry => entry.url));
  const after = generateLlmsTxt({ baseUrl: origin, entries: input.entries, siteName: input.siteName });
  const manualReview: string[] = [];
  if (input.observedStatus === 404) manualReview.push("No llms.txt was observed; the draft creates one from the sitemap.");
  if (drift.staleInLlms.length) manualReview.push(`${drift.staleInLlms.length} observed llms.txt links are no longer in the sitemap; the generated file drops them.`);
  if (drift.missingFromLlms.length) manualReview.push(`${drift.missingFromLlms.length} sitemap pages were never linked; the generated file adds the highest-priority ones first.`);
  const driftGuard: RemediationDriftGuard = {
    method: "llms-sitemap-drift",
    stale: drift.staleInLlms.slice(0, DRIFT_LIST_LIMIT),
    missing: drift.missingFromLlms.slice(0, DRIFT_LIST_LIMIT),
    inSync: input.observedStatus === 200 && drift.staleInLlms.length === 0,
  };
  return createDraft({ tenantId: input.tenantId, domain: "llms-txt",
    target: { kind: "llms", url: `${origin}/llms.txt`, path: "/llms.txt" },
    before, after, manualReview, driftGuard, executableVia: null, now: input.now });
}

const escapeText = (value: string): string => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttribute = (value: string): string => escapeText(value).replace(/"/g, "&quot;");

/** Page head metadata remediation: a bounded title + description draft on one exact page. */
export function draftMetadataRemediation(input: {
  tenantId: string; pageUrl: string; pageHtml: string; title: string; description: string; now?: Date;
}): RemediationDraft {
  const page = publicPageUrl(input.pageUrl);
  if (Buffer.byteLength(input.pageHtml, "utf8") > PAGE_LIMIT_BYTES) throw new Error("The observed page exceeds the remediation draft budget");
  if (!input.title.trim() || input.title.length > 300 || !input.description.trim() || input.description.length > 500)
    throw new Error("A bounded proposed title (1-300 characters) and description (1-500 characters) are required");
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(input.pageHtml);
  const currentTitle = titleMatch ? titleMatch[1].trim() : "";
  const descTag = /<meta[^>]+name=["']description["'][^>]*>/i.exec(input.pageHtml)?.[0] ?? "";
  const currentDescription = /content=["']([^"']*)["']/i.exec(descTag)?.[1] ?? "";
  const before = [titleMatch ? `<title>${currentTitle}</title>` : "", descTag ? `<meta name="description" content="${currentDescription}">` : ""].join("\n");
  const after = `<title>${escapeText(input.title.trim())}</title>\n<meta name="description" content="${escapeAttribute(input.description.trim())}">`;
  const manualReview: string[] = [];
  if (input.title.trim().length < TITLE_MIN || input.title.trim().length > TITLE_MAX)
    manualReview.push(`The proposed title is ${input.title.trim().length} characters; the report rule targets ${TITLE_MIN}-${TITLE_MAX}.`);
  if (input.description.trim().length < 150 || input.description.trim().length > 160)
    manualReview.push(`The proposed description is ${input.description.trim().length} characters; aim for 150-160 so it survives a snippet.`);
  return createDraft({ tenantId: input.tenantId, domain: "metadata",
    target: { kind: "page-head", url: page.href, path: page.pathname || "/" },
    before, after, manualReview, driftGuard: casGuard, executableVia: null, now: input.now });
}

/** JSON-LD schema remediation: one script block for one exact page, generated from bounded facts. */
export function draftSchemaRemediation(input: {
  tenantId: string; pageUrl: string; pageHtml: string; options: SchemaOptions; now?: Date;
}): RemediationDraft {
  const page = publicPageUrl(input.pageUrl);
  if (Buffer.byteLength(input.pageHtml, "utf8") > PAGE_LIMIT_BYTES) throw new Error("The observed page exceeds the remediation draft budget");
  const before = /<script[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/i.exec(input.pageHtml)?.[0] ?? "";
  const after = renderJsonLdScript(generateJsonLd({ ...input.options, url: page.href }));
  return createDraft({ tenantId: input.tenantId, domain: "schema",
    target: { kind: "page-schema", url: page.href, path: page.pathname || "/" },
    before, after,
    manualReview: ["The JSON-LD template is generated from the provided facts; schema semantics remain the site owner's responsibility."],
    driftGuard: casGuard, executableVia: null, now: input.now });
}

/** CMS-content remediation: the unified view of an existing verified WordPress post proposal. */
export function draftCmsContentRemediation(input: {
  tenantId: string; proposal: PostApplyProposal; now?: Date;
}): RemediationDraft {
  if (!verifyPostApplyProposal(input.proposal)) throw new Error("Only a structurally verified post proposal may back a CMS-content remediation draft");
  if (input.tenantId !== input.proposal.tenantId) throw new Error("Cross-tenant proposal rejected");
  const proposal = input.proposal;
  return createDraft({ tenantId: input.tenantId, domain: "cms-content",
    target: { kind: "wordpress-post", url: proposal.target.url, path: proposal.target.path },
    before: proposal.before, after: proposal.after,
    manualReview: [...proposal.manualReview, "Publication goes only through the /apply/approve and /apply/execute pipeline, with an encrypted pre-write backup, post-write readback and second-approval rollback."],
    driftGuard: casGuard, executableVia: "apply-post-v1", now: input.now });
}

/** Fail-closed structural verification: a tampered draft is never stored, approved or executed. */
export function verifyRemediationDraft(draft: RemediationDraft): boolean {
  try {
    const created = Date.parse(draft.createdAt), expires = Date.parse(draft.expiresAt);
    if (!Number.isFinite(created) || !Number.isFinite(expires) || expires - created !== TTL_MS) return false;
    if (draft.version !== "remediation-draft-v1" || draft.mode !== "dry-run") return false;
    if (!TENANT_RE.test(draft.tenantId)) return false;
    const domains = new Set<RemediationDomain>(["robots", "metadata", "schema", "llms-txt", "cms-content"]);
    if (!domains.has(draft.domain)) return false;
    const url = new URL(draft.target.url);
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.search || url.hash) return false;
    if (draft.domain === "robots") {
      if (draft.target.kind !== "robots" || draft.target.path !== "/robots.txt" ||
          draft.target.url !== `${url.origin}/robots.txt`) return false;
    } else if (draft.domain === "llms-txt") {
      if (draft.target.kind !== "llms" || draft.target.path !== "/llms.txt" ||
          draft.target.url !== `${url.origin}/llms.txt`) return false;
    } else if (draft.domain === "metadata" || draft.domain === "schema") {
      if (draft.target.kind !== (draft.domain === "metadata" ? "page-head" : "page-schema") ||
          draft.target.path !== (url.pathname || "/")) return false;
    } else if (draft.domain === "cms-content") {
      if (draft.target.kind !== "wordpress-post" ||
          !/^\/wp-json\/wp\/v2\/(posts|pages)\/[1-9][0-9]{0,9}$/.test(draft.target.path)) return false;
    }
    const guardMethod: RemediationDriftMethod = draft.domain === "llms-txt" ? "llms-sitemap-drift" : "observed-content-cas";
    if (draft.driftGuard.method !== guardMethod) return false;
    if (draft.driftGuard.method === "observed-content-cas" &&
        (draft.driftGuard.stale.length || draft.driftGuard.missing.length || draft.driftGuard.inSync !== null)) return false;
    if (draft.executableVia !== (draft.domain === "cms-content" ? "apply-post-v1" : null)) return false;
    if (!Array.isArray(draft.manualReview) ||
        draft.manualReview.some(note => typeof note !== "string" || note.length > 500)) return false;
    boundedDraftText(draft.before, "Current content");
    boundedDraftText(draft.after, "Proposed content");
    if (draft.observed.fetchedFrom !== draft.target.url) return false;
    if (draft.observed.sha256 !== sha256(draft.before) || draft.proposedSha256 !== sha256(draft.after)) return false;
    if (draft.diff !== boundedLcsDiff(draft.target.path, draft.target.path, draft.before, draft.after)) return false;
    if (draft.diffSha256 !== sha256(draft.diff) || draft.changed !== (draft.before !== draft.after)) return false;
    return draft.draftId === fingerprint(draft);
  } catch { return false; }
}

export interface RemediationPermissionContext {
  tenantId: string;
  actorId: string;
  role: "reader" | "editor" | "approver" | "admin";
  /** Loaded from the trusted tenant registry by the caller; never from request JSON. */
  domainGrant: { hostname: string; expiresAt: string } | null;
  now?: Date;
}
export interface RemediationPermissionDecision {
  allowed: boolean;
  reasons: string[];
  /** Holding a draft never authorizes publication, whatever this decision says. */
  publication: "not-authorized-by-draft";
  authorizationPath: string;
}
const REMEDIATION_AUTHORIZATION_PATH =
  "Apply Mode approve -> execute pipeline: scoped adapter, encrypted pre-write backup, post-write readback and second-approval rollback";

/** Pure deny-by-default policy for holding a remediation draft. Never executes or authorizes a write. */
export function evaluateRemediationPermission(
  draft: RemediationDraft, context: RemediationPermissionContext,
): RemediationPermissionDecision {
  const reasons: string[] = [];
  const now = context.now ?? new Date();
  const current = now.getTime();
  if (!Number.isFinite(current)) { reasons.push("Invalid current time"); }
  if (!verifyRemediationDraft(draft)) reasons.push("Draft contents have been tampered with");
  if (context.tenantId !== draft.tenantId) reasons.push("Cross-tenant draft rejected");
  if (!context.actorId.trim()) reasons.push("Authenticated actor is missing");
  if (context.role === "reader") reasons.push("A tenant editor, approver or admin is required to hold a remediation draft");
  const created = Date.parse(draft.createdAt), expires = Date.parse(draft.expiresAt);
  if (!Number.isFinite(created) || !Number.isFinite(expires) || created > current || expires <= current)
    reasons.push("Draft is expired or has invalid timestamps");
  if (!context.domainGrant) reasons.push("A currently verified exact-host domain grant is required");
  else {
    let host: string | null = null;
    try { host = new URL(draft.target.url).hostname.replace(/^www\./, ""); } catch { reasons.push("Draft target is not a valid URL"); }
    const granted = String(context.domainGrant.hostname || "").replace(/^www\./, "");
    const grantExpiry = Date.parse(context.domainGrant.expiresAt);
    if (host !== null && host !== granted) reasons.push("Target is not under the verified exact host");
    if (!Number.isFinite(grantExpiry) || grantExpiry <= current) reasons.push("Verified domain grant is expired");
  }
  return { allowed: reasons.length === 0, reasons, publication: "not-authorized-by-draft", authorizationPath: REMEDIATION_AUTHORIZATION_PATH };
}

/** Post-write readback acceptance: the live content must match the reviewed proposed SHA-256. */
export function evaluateRemediationReadback(input: {
  proposedSha256: string; observedSha256: string | null;
}): { verdict: "verified" | "to_verify" | "uncertain" } {
  if (input.observedSha256 === null) return { verdict: "uncertain" };
  return { verdict: input.observedSha256 === input.proposedSha256 ? "verified" : "to_verify" };
}

/** Rollback acceptance: an idempotent restore that never clobbers a target that has moved on. */
export function evaluateRollbackReadiness(input: {
  snapshotSha256: string; liveSha256: string | null; writtenSha256: string | null;
}): { verdict: "already-restored" | "restorable" | "conflict" | "uncertain" } {
  if (input.liveSha256 === null) return { verdict: "uncertain" };
  if (input.liveSha256 === input.snapshotSha256) return { verdict: "already-restored" };
  if (input.writtenSha256 !== null && input.liveSha256 === input.writtenSha256) return { verdict: "restorable" };
  return { verdict: "conflict" };
}

/** Machine-readable acceptance summary attached to every draft response. */
export function remediationAcceptance(draft: RemediationDraft): {
  preview: string; permission: string; target: RemediationDraft["target"];
  driftGuard: RemediationDriftGuard; readback: string; rollback: string;
  directPublication: string; executableVia: "apply-post-v1" | null;
} {
  return {
    preview: "bounded unified diff, dry-run only",
    permission: "tenant member with a currently verified exact-host domain grant; execution still requires the separate Apply Mode approval",
    target: draft.target,
    driftGuard: draft.driftGuard,
    readback: "the live target is re-inspected after an approved write and must match the reviewed proposed SHA-256",
    rollback: "the encrypted pre-write snapshot is restored only after a second explicit approval; a target that moved on is never clobbered",
    directPublication: "never without separate authorization",
    executableVia: draft.executableVia,
  };
}
