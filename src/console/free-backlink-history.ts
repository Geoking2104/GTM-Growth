/** G01.05 — Backlink history, bounded authorized verification, gap analysis
 * and CRM prospect drafts over the authorized link samples the tenant
 * already analysed (free-backlinks). No second research store and no new
 * data vendor: dated samples are re-analysed from the submitted import and
 * compared only within one matched method cohort (tenant-export or
 * common-crawl-graph). A host-graph edge is never presented as a confirmed
 * editorial link: only a recorded bounded authorized verification — a human
 * attestation of one observed page-level pair — upgrades page evidence. An
 * omitted host is never proof of absence, and CRM prospect drafts stay
 * local records: no autonomous outreach, no email, no remote write. */
import { decisionPrincipal, fingerprint } from "./decision-context.js";
import { changeDecision, logDecision, readDecision } from "./decision-store.js";
import { analyseBacklinks, parseBacklinkSample } from "./free-backlinks.js";
import { scopeOfTenant } from "./free-rank-history.js";
import { crmPrincipal } from "./crm.js";
import { createNative } from "../crm/service.js";
import type { ConsoleRoute, HandlerContext } from "./util.js";

export const BACKLINK_HISTORY_METHOD = "backlink-history-v1";
export const BACKLINK_VERIFICATION_METHOD = "manual-authorized-fetch-v1";
export const BACKLINK_HISTORY_CAPACITY = 20;
export const BACKLINK_VERIFICATION_CAPACITY = 200;
export const BACKLINK_DRAFT_CAPACITY = 200;

export type BacklinkSource = "tenant-export" | "common-crawl-graph";
export interface BacklinkEdge { from: string; to: string; sourceUrl?: string; targetUrl?: string; anchor?: string; rel?: string }
/** Structural view of one analyseBacklinks result, as stored per sample. */
export type BacklinkSample = ReturnType<typeof analyseBacklinks>;
export interface BacklinkSnapshot { id: string; cohort: string; scope: string; storedAt: string; sample: BacklinkSample }
/** One bounded authorized verification: the actor attests having checked one
 * observed page-level pair themselves (bounded, authorized check by the
 * operator, never an automated crawl). Host-graph edges cannot qualify. */
export interface LinkVerification { id: string; host: string; sourceUrl: string; targetUrl: string; verifiedAt: string; actor: string; method: string }
export interface BacklinkProspectDraft {
  id: string; domain: string; scope: string; createdAt: string; actor: string;
  competitors: string[]; firstSeen: string; lastSeen: string; sources: BacklinkSource[];
  evidence: BacklinkEdge[]; rationale: string; status: "draft" | "created"; profileId?: string;
}

const HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
function within(host: string, domains: Set<string>): boolean {
  return [...domains].some(d => host === d || host.endsWith("." + d));
}
const hasPagePair = (edge: BacklinkEdge) => Boolean(edge.sourceUrl) && Boolean(edge.targetUrl);
const rivalOf = (to: string, rivals: Set<string>): string => {
  for (const rival of [...rivals].sort()) if (within(to, new Set([rival]))) return rival;
  return "";
};

export interface BacklinkHistoryFilters { source?: BacklinkSource; host?: string }
const BACKLINK_FILTER_KEYS: readonly string[] = ["source", "host"];

/** Strict, bounded filter parsing. Unknown fields are refused instead of ignored. */
export function parseBacklinkHistoryFilters(body: unknown): BacklinkHistoryFilters {
  if (body === undefined || body === null) return {};
  if (typeof body !== "object" || Array.isArray(body)) throw new Error("INVALID_BACKLINK_HISTORY_FILTER");
  const input = body as Record<string, unknown>;
  const out: BacklinkHistoryFilters = {};
  const source = input.source;
  if (source !== undefined && source !== null && source !== "") {
    if (source !== "tenant-export" && source !== "common-crawl-graph") throw new Error("INVALID_BACKLINK_HISTORY_FILTER");
    out.source = source;
  }
  const host = input.host;
  if (host !== undefined && host !== null) {
    if (typeof host !== "string" || host.length > 253) throw new Error("INVALID_BACKLINK_HISTORY_FILTER");
    const trimmed = host.trim().toLowerCase();
    if (trimmed && !HOST_RE.test(trimmed)) throw new Error("INVALID_BACKLINK_HISTORY_FILTER");
    if (trimmed) out.host = trimmed;
  }
  for (const key of Object.keys(input)) if (!BACKLINK_FILTER_KEYS.includes(key)) throw new Error("UNKNOWN_BACKLINK_HISTORY_FIELD");
  return out;
}

/** Strict body parsing for the write routes: an object with exactly the
 * allowed keys and an explicit confirmation, mirroring the strict style of
 * the other free console routes. */
function parseConfirmed(body: unknown, keys: readonly string[]): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new Error("INVALID_BACKLINK_REQUEST");
  const input = body as Record<string, unknown>;
  for (const key of Object.keys(input)) if (!keys.includes(key)) throw new Error("UNKNOWN_BACKLINK_HISTORY_FIELD");
  if (input.confirmed !== true) throw new Error("CONFIRMATION_REQUIRED");
  return input;
}
function idOf(input: Record<string, unknown>, key: string): string {
  const value = input[key];
  if (typeof value !== "string" || value.length !== 64 || !/^[a-f0-9]+$/.test(value)) throw new Error("INVALID_BACKLINK_REQUEST");
  return value;
}
function domainOf(input: Record<string, unknown>): string {
  const value = input.domain;
  if (typeof value !== "string" || value.length > 253) throw new Error("INVALID_BACKLINK_REQUEST");
  const host = value.trim().toLowerCase();
  if (!HOST_RE.test(host)) throw new Error("INVALID_BACKLINK_REQUEST");
  return host;
}
/** Validates a page URL but keeps the submitted spelling: stored edges and
 * verifications compare raw strings, never normalized variants. */
function pageUrlOf(input: Record<string, unknown>, key: string): string {
  const value = input[key];
  if (typeof value !== "string" || value.length > 2048) throw new Error("INVALID_BACKLINK_VERIFICATION");
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error("INVALID_BACKLINK_VERIFICATION"); }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error("INVALID_BACKLINK_VERIFICATION");
  return value;
}

export type BacklinkEvidenceKind = "host-graph-edge" | "page-evidence" | "confirmed-editorial";
export interface BacklinkHostPoint {
  date: string;
  /** The host appears in that date's submitted samples (own- or rival-directed edges). */
  present: boolean;
  ownEdges: number;
  rivalEdges: number;
  /** Own-directed edges with an observed page pair. */
  pageEvidence: number;
  /** Own-directed page pairs covered by a recorded bounded verification. */
  confirmedEditorial: number;
  /** Evidence kind of the own-directed links; null when no own link is observed. */
  kind: BacklinkEvidenceKind | null;
  /** Observed own-directed page pairs behind this point, so a reviewer can
   * record one bounded verification per pair. Host-graph edges have none. */
  pairs: Array<{ sampleId: string; sourceUrl: string; targetUrl: string; confirmed: boolean }>;
}
export interface BacklinkHostSeries {
  host: string;
  linksToOwn: boolean;
  competitors: string[];
  points: BacklinkHostPoint[];
  observed: number;
  omitted: number;
}
export interface BacklinkGap {
  domain: string;
  competitors: string[];
  firstSeen: string;
  lastSeen: string;
  samples: number;
  evidence: BacklinkEdge[];
  status: "own-link-not-in-sample";
}
export interface BacklinkCohortHistory {
  cohort: string;
  source: BacklinkSource;
  snapshots: number;
  dates: Array<{ date: string; uniqueEdges: number }>;
  ownReferringHosts: Array<{ date: string; hosts: number }>;
  hosts: BacklinkHostSeries[];
  hostCount: number;
  gaps: BacklinkGap[];
  gapCount: number;
}
export interface BacklinkDraftView {
  id: string; domain: string; status: "draft" | "created"; createdAt: string;
  competitors: string[]; firstSeen: string; lastSeen: string; rationale: string; profileId?: string;
}
export interface BacklinkHistoryReport {
  method: string;
  provenance: string;
  coverage: string;
  thirdPartyCostUsd: number;
  matchedCohorts: number;
  cohorts: BacklinkCohortHistory[];
  verifications: Array<{ id: string; host: string; sourceUrl: string; targetUrl: string; verifiedAt: string; method: string }>;
  drafts: BacklinkDraftView[];
  note: string;
  limits: string[];
}

const HOSTS_PER_COHORT = 200;
const GAPS_PER_COHORT = 100;
const EVIDENCE_PER_GAP = 10;
const PAIRS_PER_POINT = 10;

/** Deterministic backlink history: the same snapshots, verifications and
 * filters give a byte-identical report, whatever the input order. */
export function buildBacklinkHistory(
  snapshots: BacklinkSnapshot[],
  own: Set<string>,
  rivals: Set<string>,
  verifications: LinkVerification[] = [],
  filters: BacklinkHistoryFilters = {},
): BacklinkHistoryReport {
  const verifiedPairs = new Set(verifications.map(v => [v.host, v.sourceUrl, v.targetUrl].join("\n")));
  const byCohort = new Map<string, BacklinkSnapshot[]>();
  for (const snapshot of snapshots) {
    if (!byCohort.has(snapshot.cohort)) byCohort.set(snapshot.cohort, []);
    const group = byCohort.get(snapshot.cohort)!;
    if (!group.some(s => s.id === snapshot.id)) group.push(snapshot);
  }
  const cohorts: BacklinkCohortHistory[] = [];
  for (const [cohort, group] of [...byCohort.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))) {
    const ordered = [...group].sort((a, b) => a.sample.observedOn.localeCompare(b.sample.observedOn) || a.id.localeCompare(b.id));
    const source = ordered[0].sample.source;
    if (filters.source !== undefined && source !== filters.source) continue;
    const dates: Array<{ date: string; uniqueEdges: number }> = [];
    const perDate = new Map<string, BacklinkSnapshot[]>();
    for (const snapshot of ordered) {
      const date = snapshot.sample.observedOn;
      if (!perDate.has(date)) perDate.set(date, []);
      perDate.get(date)!.push(snapshot);
      const existing = dates.find(d => d.date === date);
      if (existing) existing.uniqueEdges += snapshot.sample.uniqueEdges;
      else dates.push({ date, uniqueEdges: snapshot.sample.uniqueEdges });
    }
    const ownReferringHosts = [...perDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, group]) => ({
      date, hosts: new Set(group.flatMap(s => s.sample.rows.filter(r => within(r.to, own) && !within(r.from, own)).map(r => r.from))).size,
    }));
    const externalHosts = [...new Set(ordered.flatMap(s => s.sample.rows
      .filter(r => !within(r.from, own) && !within(r.from, rivals)).map(r => r.from)))].sort();
    const selected = filters.host === undefined ? externalHosts : externalHosts.filter(h => h === filters.host);
    const hosts: BacklinkHostSeries[] = selected.map(host => {
      const points: BacklinkHostPoint[] = [...perDate.keys()].sort().map(date => {
        const samples = perDate.get(date)!;
        const ownEdges = samples.flatMap(s => s.sample.rows.filter(r => r.from === host && within(r.to, own)));
        const rivalEdges = samples.flatMap(s => s.sample.rows.filter(r => r.from === host && within(r.to, rivals)));
        const ownPairs = ownEdges.filter(hasPagePair);
        const pairs = ownPairs.map(edge => {
          const sampleId = samples.find(s => s.sample.rows.some(r => r.from === host && r.sourceUrl === edge.sourceUrl && r.targetUrl === edge.targetUrl))!.id;
          const confirmed = verifiedPairs.has([host, edge.sourceUrl ?? "", edge.targetUrl ?? ""].join("\n"));
          return { sampleId, sourceUrl: edge.sourceUrl ?? "", targetUrl: edge.targetUrl ?? "", confirmed };
        }).slice(0, PAIRS_PER_POINT);
        const confirmedEditorial = pairs.filter(p => p.confirmed).length;
        const ownCount = ownEdges.length;
        const kind: BacklinkEvidenceKind | null = ownCount === 0 ? null
          : confirmedEditorial > 0 ? "confirmed-editorial"
          : ownPairs.length > 0 ? "page-evidence"
          : "host-graph-edge";
        return { date, present: ownCount + rivalEdges.length > 0, ownEdges: ownCount, rivalEdges: rivalEdges.length, pageEvidence: ownPairs.length, confirmedEditorial, kind, pairs };
      });
      const observed = points.filter(p => p.present).length;
      const competitors = [...new Set(ordered.flatMap(s => s.sample.rows
        .filter(r => r.from === host && within(r.to, rivals)).map(r => rivalOf(r.to, rivals)).filter(Boolean)))].sort();
      return { host, linksToOwn: points.some(p => p.ownEdges > 0), competitors, points, observed, omitted: points.length - observed };
    });
    const gapHosts = externalHosts.filter(host => {
      const toOwn = ordered.some(s => s.sample.rows.some(r => r.from === host && within(r.to, own)));
      const toRivals = ordered.some(s => s.sample.rows.some(r => r.from === host && within(r.to, rivals)));
      return !toOwn && toRivals;
    });
    const gaps: BacklinkGap[] = gapHosts.map(host => {
      const seenIn = ordered.filter(s => s.sample.rows.some(r => r.from === host));
      const datesSeen = seenIn.map(s => s.sample.observedOn).sort();
      return {
        domain: host,
        competitors: [...new Set(seenIn.flatMap(s => s.sample.rows
          .filter(r => r.from === host && within(r.to, rivals)).map(r => rivalOf(r.to, rivals)).filter(Boolean)))].sort(),
        firstSeen: datesSeen[0], lastSeen: datesSeen[datesSeen.length - 1],
        samples: seenIn.length,
        evidence: seenIn.flatMap(s => s.sample.rows.filter(r => r.from === host && within(r.to, rivals))).slice(0, EVIDENCE_PER_GAP),
        status: "own-link-not-in-sample" as const,
      };
    });
    cohorts.push({
      cohort, source, snapshots: ordered.length, dates, ownReferringHosts,
      hosts: hosts.slice(0, HOSTS_PER_COHORT), hostCount: hosts.length,
      gaps: gaps.sort((a, b) => b.competitors.length - a.competitors.length || a.domain.localeCompare(b.domain)).slice(0, GAPS_PER_COHORT),
      gapCount: gaps.length,
    });
  }
  return {
    method: BACKLINK_HISTORY_METHOD,
    provenance: "tenant-import",
    coverage: "submitted-edges-only",
    thirdPartyCostUsd: 0,
    matchedCohorts: cohorts.length,
    cohorts,
    verifications: [...verifications].sort((a, b) => a.id.localeCompare(b.id))
      .map(v => ({ id: v.id, host: v.host, sourceUrl: v.sourceUrl, targetUrl: v.targetUrl, verifiedAt: v.verifiedAt, method: v.method })),
    drafts: [],
    note: "Comparaison uniquement entre échantillons de même méthode (export autorisé ou graphe Common Crawl). Une arête de graphe d'hôtes n'est pas un lien éditorial confirmé : seule une vérification bornée autorisée, enregistrée par un humain sur une paire d'URL observée, confirme un lien. Un hôte absent d'un échantillon n'est pas une preuve d'absence ; chaque point conserve sa date, sa méthode et sa taille d'échantillon.",
    limits: [
      "Not an exhaustive backlink index",
      "Graph edges can include resource links; only a recorded bounded verification confirms an editorial link",
      "Absence from the submitted samples does not prove absence from the web",
    ],
  };
}

/** State and CRM access injected for tests; production uses the durable stores. */
export interface BacklinkHistoryDeps {
  readState?: (tenantId: string) => any;
  changeState?: <T>(tenantId: string, change: (s: any) => T) => T;
  crmCreate?: (principal: unknown, key: string, input: { label: string; externalUrl: string }) => { profileId: string };
  now?: () => string;
}

interface ScopedState { own: Set<string>; rivals: Set<string>; scope: string; state: any }
function scopedState(tenant: { domains: string[] }, state: any): ScopedState {
  const own = new Set((tenant.domains ?? []).map(d => d.toLowerCase()));
  const competitors: string[] = state?.growthMemory?.memory?.competitors ?? [];
  const rivals = new Set(competitors.filter(d => !within(d, own)));
  return { own, rivals, scope: scopeOfTenant({ domains: tenant.domains }, competitors), state };
}
const defaultChange = <T>(tenantId: string, change: (s: any) => T): T => changeDecision(tenantId, change);

export function backlinkHistory(ctx: HandlerContext, deps: BacklinkHistoryDeps = {}) {
  const { tenant } = decisionPrincipal(ctx);
  const read = deps.readState ?? ((tenantId: string) => readDecision(tenantId));
  const scoped = scopedState(tenant, read(tenant.id));
  const snapshots: BacklinkSnapshot[] = (scoped.state.freeBacklinkHistory ?? []).filter((s: BacklinkSnapshot) => s.scope === scoped.scope);
  const verifications: LinkVerification[] = scoped.state.backlinkVerifications ?? [];
  const drafts: BacklinkProspectDraft[] = (scoped.state.backlinkProspectDrafts ?? []).filter((d: BacklinkProspectDraft) => d.scope === scoped.scope);
  const report = buildBacklinkHistory(
    snapshots, scoped.own, scoped.rivals,
    verifications,
    parseBacklinkHistoryFilters(ctx.body),
  );
  report.drafts = drafts
    .map((d: BacklinkProspectDraft): BacklinkDraftView => ({ id: d.id, domain: d.domain, status: d.status, createdAt: d.createdAt, competitors: d.competitors, firstSeen: d.firstSeen, lastSeen: d.lastSeen, rationale: d.rationale, ...(d.profileId ? { profileId: d.profileId } : {}) }))
    .sort((a, b) => a.domain.localeCompare(b.domain));
  return report;
}

export function saveBacklinkSample(ctx: HandlerContext, deps: BacklinkHistoryDeps = {}) {
  const { tenant, actor } = decisionPrincipal(ctx, true);
  const input = parseConfirmed(ctx.body, ["confirmed", "sample"]);
  const read = deps.readState ?? ((tenantId: string) => readDecision(tenantId));
  const scoped = scopedState(tenant, read(tenant.id));
  const analysis = analyseBacklinks(parseBacklinkSample(input.sample), scoped.own, scoped.rivals);
  const cohort = fingerprint([analysis.source]);
  const id = fingerprint([scoped.scope, cohort, analysis.observedOn, analysis.reference]);
  const storedAt = (deps.now ?? (() => new Date().toISOString()))();
  const change = deps.changeState ?? defaultChange;
  return change(tenant.id, (s: any) => {
    const snapshots: BacklinkSnapshot[] = s.freeBacklinkHistory ?? [];
    const existing = snapshots.find(v => v.id === id);
    if (existing) {
      if (fingerprint(existing.sample) !== fingerprint(analysis)) throw new Error("DECISION_CHANGED");
      return { id, reused: true };
    }
    if (snapshots.length >= BACKLINK_HISTORY_CAPACITY) throw new Error("BACKLINK_HISTORY_CAPACITY");
    snapshots.push({ id, cohort, scope: scoped.scope, storedAt, sample: analysis });
    s.freeBacklinkHistory = snapshots;
    logDecision(s, actor, "backlink-sample-saved", id);
    return { id, reused: false };
  });
}

export function deleteBacklinkSample(ctx: HandlerContext, deps: BacklinkHistoryDeps = {}) {
  const { tenant, actor } = decisionPrincipal(ctx, true);
  const input = parseConfirmed(ctx.body, ["confirmed", "id"]);
  const id = idOf(input, "id");
  const change = deps.changeState ?? defaultChange;
  return change(tenant.id, (s: any) => {
    const before = (s.freeBacklinkHistory ?? []).length;
    s.freeBacklinkHistory = (s.freeBacklinkHistory ?? []).filter((v: BacklinkSnapshot) => v.id !== id);
    if (s.freeBacklinkHistory.length === before) throw new Error("BACKLINK_SAMPLE_NOT_FOUND");
    logDecision(s, actor, "backlink-sample-deleted", id);
    return { ok: true };
  });
}

export function verifyBacklinkLink(ctx: HandlerContext, deps: BacklinkHistoryDeps = {}) {
  const { tenant, actor } = decisionPrincipal(ctx, true);
  const input = parseConfirmed(ctx.body, ["confirmed", "sampleId", "sourceUrl", "targetUrl"]);
  const sourceUrl = pageUrlOf(input, "sourceUrl");
  const targetUrl = pageUrlOf(input, "targetUrl");
  const read = deps.readState ?? ((tenantId: string) => readDecision(tenantId));
  const scoped = scopedState(tenant, read(tenant.id));
  const sampleId = idOf(input, "sampleId");
  const snapshots: BacklinkSnapshot[] = scoped.state.freeBacklinkHistory ?? [];
  const snapshot = snapshots.find(s => s.id === sampleId && s.scope === scoped.scope);
  if (!snapshot) throw new Error("BACKLINK_SAMPLE_NOT_FOUND");
  const host = new URL(sourceUrl).hostname;
  const edge = snapshot.sample.rows.find(r => r.from === host && r.sourceUrl === sourceUrl && r.targetUrl === targetUrl);
  if (!edge || !hasPagePair(edge)) throw new Error("BACKLINK_VERIFICATION_NEEDS_PAGE_EVIDENCE");
  if (!within(edge.to, scoped.own)) throw new Error("BACKLINK_VERIFICATION_TARGET_NOT_OWN");
  const id = fingerprint([scoped.scope, host, sourceUrl, targetUrl]);
  const verifiedAt = (deps.now ?? (() => new Date().toISOString()))();
  const change = deps.changeState ?? defaultChange;
  return change(tenant.id, (s: any) => {
    const records: LinkVerification[] = s.backlinkVerifications ?? [];
    const existing = records.find(v => v.id === id);
    if (existing) return { id, reused: true };
    if (records.length >= BACKLINK_VERIFICATION_CAPACITY) throw new Error("BACKLINK_VERIFICATION_CAPACITY");
    records.push({ id, host, sourceUrl, targetUrl, verifiedAt, actor, method: BACKLINK_VERIFICATION_METHOD });
    s.backlinkVerifications = records;
    logDecision(s, actor, "backlink-link-verified", id);
    return { id, reused: false };
  });
}

export function createProspectDraft(ctx: HandlerContext, deps: BacklinkHistoryDeps = {}) {
  const { tenant, actor } = decisionPrincipal(ctx, true);
  const input = parseConfirmed(ctx.body, ["confirmed", "domain"]);
  const domain = domainOf(input);
  const read = deps.readState ?? ((tenantId: string) => readDecision(tenantId));
  const scoped = scopedState(tenant, read(tenant.id));
  const snapshots: BacklinkSnapshot[] = (scoped.state.freeBacklinkHistory ?? []).filter((s: BacklinkSnapshot) => s.scope === scoped.scope);
  const seenIn = snapshots.filter(s => s.sample.prospects.some(p => p.domain === domain));
  if (!seenIn.length) throw new Error("BACKLINK_PROSPECT_NOT_IN_SAMPLE");
  const competitors = [...new Set(seenIn.flatMap(s => s.sample.prospects.find(p => p.domain === domain)!.competitors))].sort();
  const sources = [...new Set(seenIn.map(s => s.sample.source))].sort();
  const dates = seenIn.map(s => s.sample.observedOn).sort();
  const firstSeen = dates[0], lastSeen = dates[dates.length - 1];
  const evidence = seenIn.flatMap(s => s.sample.prospects.find(p => p.domain === domain)!.evidence).slice(0, EVIDENCE_PER_GAP);
  const id = fingerprint(["backlink-prospect", scoped.scope, domain]);
  const createdAt = (deps.now ?? (() => new Date().toISOString()))();
  const change = deps.changeState ?? defaultChange;
  return change(tenant.id, (s: any) => {
    const drafts: BacklinkProspectDraft[] = s.backlinkProspectDrafts ?? [];
    const existing = drafts.find(d => d.id === id);
    if (existing) return { draftId: existing.id, status: existing.status, reused: true };
    if (drafts.length >= BACKLINK_DRAFT_CAPACITY) throw new Error("BACKLINK_DRAFT_CAPACITY");
    const rationale = ("Prospect backlink : " + domain + " a des liens vers " + competitors.join(", ") + " dans " + seenIn.length + " échantillon(s) " + sources.join(" / ") + " observés du " + firstSeen + " au " + lastSeen + " ; aucun lien vers le site propre dans les échantillons soumis (pas une preuve d'absence). Arête de graphe ≠ lien éditorial confirmé : vérification humaine bornée requise. Aucune prospection automatisée ; fiche locale uniquement.").slice(0, 500);
    drafts.push({ id, domain, scope: scoped.scope, createdAt, actor, competitors, firstSeen, lastSeen, sources, evidence, rationale, status: "draft" });
    s.backlinkProspectDrafts = drafts;
    logDecision(s, actor, "backlink-prospect-draft", id);
    return { draftId: id, status: "draft", reused: false };
  });
}

export function createProspectRecord(ctx: HandlerContext, deps: BacklinkHistoryDeps = {}) {
  const { tenant, actor } = decisionPrincipal(ctx, true);
  const input = parseConfirmed(ctx.body, ["confirmed", "draftId"]);
  const draftId = idOf(input, "draftId");
  const read = deps.readState ?? ((tenantId: string) => readDecision(tenantId));
  const scoped = scopedState(tenant, read(tenant.id));
  const change = deps.changeState ?? defaultChange;
  return change(tenant.id, (s: any) => {
    const draft = (s.backlinkProspectDrafts ?? []).find((d: BacklinkProspectDraft) => d.id === draftId && d.scope === scoped.scope);
    if (!draft) throw new Error("BACKLINK_DRAFT_NOT_FOUND");
    if (draft.status === "created") return { draftId, status: "created", profileId: draft.profileId ?? null, reused: true };
    const create = deps.crmCreate ?? ((principal: unknown, key: string, contact: { label: string; externalUrl: string }) => createNative(principal as never, key, contact));
    // Explicit local CRM record only; no email, no remote write, no autonomous outreach.
    const created = create(crmPrincipal(ctx), "backlink-" + fingerprint(draft.domain), { label: ("SEO prospect: " + draft.domain).slice(0, 120), externalUrl: "https://" + draft.domain + "/" });
    draft.status = "created";
    draft.profileId = created.profileId;
    logDecision(s, actor, "backlink-prospect-record", draftId);
    return { draftId, status: "created", profileId: created.profileId, reused: false };
  });
}

export const freeBacklinkHistoryRoutes: ConsoleRoute[] = [
  { path: "/decision/free-backlink-history", needsUrl: false, handler: async ctx => backlinkHistory(ctx) },
  { path: "/decision/free-backlink-history/save", needsUrl: false, adminOnly: true, handler: async ctx => saveBacklinkSample(ctx) },
  { path: "/decision/free-backlink-history/delete", needsUrl: false, adminOnly: true, handler: async ctx => deleteBacklinkSample(ctx) },
  { path: "/decision/free-backlink-history/verify", needsUrl: false, adminOnly: true, handler: async ctx => verifyBacklinkLink(ctx) },
  { path: "/decision/free-backlink-history/prospect-draft", needsUrl: false, adminOnly: true, handler: async ctx => createProspectDraft(ctx) },
  { path: "/decision/free-backlink-history/prospect-record", needsUrl: false, adminOnly: true, handler: async ctx => createProspectRecord(ctx) },
];
