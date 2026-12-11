/** G01.07 — Competitor content/offer change monitoring. The tenant declares
 * which registered competitor domains (project memory) and which exact pages
 * to watch; every check is one bounded, user-triggered, explicitly authorized
 * fetch of a single page, respecting the competitor's robots.txt (RFC 9309
 * path check for our declared bot; a blocked path or an unreachable robots.txt
 * is never fetched). No autonomous background crawling, no second research
 * store. A snapshot only keeps the observed page content (title, meta
 * description, headings, offer fragments); alerts are structured before/after
 * diff evidence, deduplicated by change fingerprint with an occurrence
 * counter; a fetch failure is never interpreted as a content change, and no
 * market volume, CPC or difficulty is ever invented. */
import { decisionPrincipal, fingerprint } from "./decision-context.js";
import { changeDecision, logDecision, readDecision } from "./decision-store.js";
import { HtmlDoc, type HtmlNode } from "../geo/html.js";
import { parseRobots } from "../geo/robots.js";
import { USER_AGENT } from "../geo/config.js";
import type { ConsoleRoute, HandlerContext } from "./util.js";

export const COMPETITOR_MONITOR_METHOD = "competitor-monitor-v1";
/** Bot identity declared to competitor servers and matched in robots.txt. */
export const MONITOR_BOT = "GTMGrowthGEO";
export const MONITOR_CAPACITY = 10;
export const MONITOR_MAX_PAGES = 3;
export const MONITOR_SNAPSHOT_CAPACITY = 60;
export const MONITOR_ALERT_CAPACITY = 200;
export const MONITOR_CADENCE_MIN_DAYS = 1;
export const MONITOR_CADENCE_MAX_DAYS = 90;
export const MONITOR_HEADING_MAX = 30;
export const MONITOR_OFFER_MAX = 20;
export const MONITOR_FETCH_MAX_BYTES = 2_000_000;
export const MONITOR_FETCH_TIMEOUT_MS = 10_000;

const HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export interface CompetitorMonitor {
  domain: string;
  /** User-controlled cadence, in days, applied per page. */
  cadenceDays: number;
  /** Exact https pages watched on the domain host (1..3). */
  pages: string[];
  createdAt: string;
  updatedAt: string;
  actor: string;
}
export interface MonitorContent {
  title: string | null;
  metaDescription: string | null;
  headings: string[];
  /** Observed offer fragments: text around prices or promo keywords. */
  offers: string[];
  digest: string;
}
export interface MonitorSnapshot {
  id: string;
  domain: string;
  page: string;
  observedAt: string;
  httpStatus: number;
  robotsStatus: string;
  robotsAgent: string | null;
  content: MonitorContent;
}
export type MonitorAlertKind = "title-changed" | "description-changed" | "heading-changed" | "offer-changed";
export interface MonitorChange {
  kind: MonitorAlertKind;
  before: string | null;
  after: string | null;
  added: string[];
  removed: string[];
}
export interface MonitorAlert extends MonitorChange {
  id: string;
  domain: string;
  page: string;
  firstSeenAt: string;
  lastSeenAt: string;
  occurrences: number;
}

/** Price or promo signal in the observed body text. */
const OFFER_RE = /(?:\d+(?:[.,]\d{1,2})?\s*(?:€|\$|£|eur\b|euros?\b|usd\b))|(?:[-−]\s?\d{1,2}\s?%)|(?:\b(?:promo|promotion|réduction|remises?|soldes?|essai gratuit|gratuites?|gratuit|discount|deal|free trial)\b)/gi;

/** Extract the observed content of one fetched page. Deterministic: the same
 * HTML always gives the same fields, offers and digest, whatever the order
 * of the input beyond the document itself. */
export function extractMonitorContent(html: string): MonitorContent {
  const doc = HtmlDoc.parse(html);
  const title = doc.title()?.replace(/\s+/g, " ").trim().slice(0, 300) || null;
  const metaDescription = doc.metaByName("description")?.attrs.content?.replace(/\s+/g, " ").trim().slice(0, 500) || null;
  const headings: string[] = [];
  const walk = (node: HtmlNode): void => {
    const match = /^h([1-6])$/.exec(node.tag);
    if (match) {
      const text = doc.textOf(node).replace(/\s+/g, " ").trim().slice(0, 160);
      if (text) headings.push(`H${match[1]}: ${text}`);
    }
    for (const child of node.children) walk(child);
  };
  walk(doc.root);
  const bodyText = doc.bodyText().replace(/\s+/g, " ");
  const offers: string[] = [];
  OFFER_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = OFFER_RE.exec(bodyText)) !== null && offers.length < MONITOR_OFFER_MAX) {
    const start = Math.max(0, match.index - 60);
    const fragment = bodyText.slice(start, Math.min(bodyText.length, match.index + match[0].length + 60)).trim().slice(0, 200);
    if (fragment && !offers.includes(fragment)) offers.push(fragment);
  }
  const cappedHeadings = headings.slice(0, MONITOR_HEADING_MAX);
  return {
    title, metaDescription,
    headings: cappedHeadings, offers,
    digest: fingerprint([title, metaDescription, cappedHeadings, offers]),
  };
}

/** Structured diff evidence between two observed snapshots of the same page.
 * Only observed values travel; nothing is inferred about the cause. */
export function diffMonitorContent(previous: MonitorContent, current: MonitorContent): MonitorChange[] {
  const changes: MonitorChange[] = [];
  if (previous.title !== current.title) {
    changes.push({ kind: "title-changed", before: previous.title, after: current.title, added: [], removed: [] });
  }
  if (previous.metaDescription !== current.metaDescription) {
    changes.push({ kind: "description-changed", before: previous.metaDescription, after: current.metaDescription, added: [], removed: [] });
  }
  const headingsAdded = current.headings.filter((h) => !previous.headings.includes(h));
  const headingsRemoved = previous.headings.filter((h) => !current.headings.includes(h));
  if (headingsAdded.length || headingsRemoved.length) {
    changes.push({ kind: "heading-changed", before: null, after: null, added: headingsAdded, removed: headingsRemoved });
  }
  const offersAdded = current.offers.filter((o) => !previous.offers.includes(o));
  const offersRemoved = previous.offers.filter((o) => !current.offers.includes(o));
  if (offersAdded.length || offersRemoved.length) {
    changes.push({ kind: "offer-changed", before: null, after: null, added: offersAdded, removed: offersRemoved });
  }
  return changes;
}

export interface RobotsDecision { status: "allowed" | "blocked" | "missing"; matchedAgent: string | null }
/** RFC 9309 path check for our declared bot, mirroring src/geo/robots.ts
 * semantics: longest matching rule wins, Allow wins ties; a Disallow group
 * with no matching rule leaves the path allowed; no group at all means the
 * robots.txt does not restrict us. */
export function evaluateRobotsForPath(robotsText: string, path: string, bot: string = MONITOR_BOT): RobotsDecision {
  const groups = parseRobots(robotsText);
  const agent = Object.keys(groups).find((name) => name.toLowerCase() === bot.toLowerCase())
    ?? (Object.prototype.hasOwnProperty.call(groups, "*") ? "*" : null);
  if (!agent) return { status: "missing", matchedAgent: null };
  const rules = groups[agent];
  let decision: boolean | null = null;
  let bestLength = -1;
  for (const disallow of rules.disallow) {
    if (!disallow) continue;
    if (path.startsWith(disallow) || disallow === "/") {
      if (disallow.length > bestLength) { bestLength = disallow.length; decision = false; }
    }
  }
  for (const allow of rules.allow) {
    if (!allow) continue;
    if (path.startsWith(allow) || allow === "/") {
      if (allow.length > bestLength) { bestLength = allow.length; decision = true; }
      else if (allow.length === bestLength) decision = true;
    }
  }
  return { status: decision === false ? "blocked" : "allowed", matchedAgent: agent };
}

export interface MonitorFetchResult { status: number; contentType: string; body: string; finalUrl: string }
export type MonitorFetcher = (url: string) => Promise<MonitorFetchResult>;
/** One bounded GET: declared bot identity, 10 s timeout, 2 MB body cap,
 * redirects followed but the final host must stay the monitored domain. */
export const defaultMonitorFetcher: MonitorFetcher = async (url) => {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html,text/plain,*/*;q=0.8" },
    redirect: "follow",
    signal: AbortSignal.timeout(MONITOR_FETCH_TIMEOUT_MS),
  });
  const body = (await res.text()).slice(0, MONITOR_FETCH_MAX_BYTES);
  return { status: res.status, contentType: res.headers.get("content-type") ?? "", body, finalUrl: res.url || url };
};

/** Strict body parsing for the write routes: exactly the allowed keys plus an
 * explicit confirmation, mirroring the other free console routes. */
function parseMonitorRequest(body: unknown, keys: readonly string[]): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new Error("INVALID_MONITOR_REQUEST");
  const input = body as Record<string, unknown>;
  for (const key of Object.keys(input)) if (!keys.includes(key)) throw new Error("UNKNOWN_MONITOR_FIELD");
  if (input.confirmed !== true) throw new Error("CONFIRMATION_REQUIRED");
  return input;
}

export interface MonitorFilters { domain?: string; page?: string }
const MONITOR_FILTER_KEYS: readonly string[] = ["domain", "page"];
/** Strict, bounded filter parsing; unknown fields are refused instead of ignored. */
export function parseMonitorFilters(body: unknown): MonitorFilters {
  if (body === undefined || body === null) return {};
  if (typeof body !== "object" || Array.isArray(body)) throw new Error("INVALID_MONITOR_FILTER");
  const input = body as Record<string, unknown>;
  const out: MonitorFilters = {};
  const domain = input.domain;
  if (domain !== undefined && domain !== null && domain !== "") {
    if (typeof domain !== "string" || domain.length > 253) throw new Error("INVALID_MONITOR_FILTER");
    const trimmed = domain.trim().toLowerCase();
    if (trimmed && !HOST_RE.test(trimmed)) throw new Error("INVALID_MONITOR_FILTER");
    if (trimmed) out.domain = trimmed;
  }
  const page = input.page;
  if (page !== undefined && page !== null && page !== "") {
    if (typeof page !== "string" || page.length > 2048) throw new Error("INVALID_MONITOR_FILTER");
    const trimmed = page.trim();
    if (trimmed) out.page = trimmed;
  }
  for (const key of Object.keys(input)) if (!MONITOR_FILTER_KEYS.includes(key)) throw new Error("UNKNOWN_MONITOR_FIELD");
  return out;
}

function monitorDomainOf(input: Record<string, unknown>): string {
  const value = input.domain;
  if (typeof value !== "string" || value.length > 253) throw new Error("INVALID_MONITOR_REQUEST");
  const host = value.trim().toLowerCase();
  if (!HOST_RE.test(host)) throw new Error("INVALID_MONITOR_REQUEST");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) throw new Error("INVALID_MONITOR_DOMAIN");
  return host;
}
function monitorPagesOf(input: Record<string, unknown>, domain: string): string[] {
  const value = input.pages;
  if (!Array.isArray(value) || value.length < 1 || value.length > MONITOR_MAX_PAGES) throw new Error("INVALID_MONITOR_PAGES");
  const pages: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || item.length > 2048) throw new Error("INVALID_MONITOR_PAGES");
    let parsed: URL;
    try { parsed = new URL(item.trim()); } catch { throw new Error("INVALID_MONITOR_PAGES"); }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.hostname !== domain) throw new Error("INVALID_MONITOR_PAGES");
    if (!pages.includes(parsed.href)) pages.push(parsed.href);
  }
  if (!pages.length) throw new Error("INVALID_MONITOR_PAGES");
  return pages;
}
function monitorCadenceOf(input: Record<string, unknown>): number {
  const value = input.cadenceDays;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < MONITOR_CADENCE_MIN_DAYS || parsed > MONITOR_CADENCE_MAX_DAYS) throw new Error("INVALID_MONITOR_CADENCE");
  return parsed;
}

/** State and clock injected for tests; production uses the durable store. */
export interface CompetitorMonitorDeps {
  readState?: (tenantId: string) => any;
  changeState?: <T>(tenantId: string, change: (s: any) => T) => T;
  fetcher?: MonitorFetcher;
  now?: () => string;
}
const defaultChange = <T>(tenantId: string, change: (s: any) => T): T => changeDecision(tenantId, change);

export function configureMonitor(ctx: HandlerContext, deps: CompetitorMonitorDeps = {}) {
  const { tenant, actor } = decisionPrincipal(ctx, true);
  const input = parseMonitorRequest(ctx.body, ["confirmed", "domain", "cadenceDays", "pages"]);
  const domain = monitorDomainOf(input);
  const cadenceDays = monitorCadenceOf(input);
  const pages = monitorPagesOf(input, domain);
  const read = deps.readState ?? ((tenantId: string) => readDecision(tenantId));
  const state = read(tenant.id);
  const own = new Set((tenant.domains ?? []).map((d) => d.toLowerCase()));
  if (own.has(domain)) throw new Error("DOMAIN_MUST_BE_COMPETITOR");
  const competitors: string[] = state?.growthMemory?.memory?.competitors ?? [];
  if (!competitors.includes(domain)) throw new Error("COMPETITOR_NOT_REGISTERED");
  const now = (deps.now ?? (() => new Date().toISOString()))();
  const change = deps.changeState ?? defaultChange;
  return change(tenant.id, (s: any) => {
    const monitors: CompetitorMonitor[] = s.freeCompetitorMonitors ?? [];
    const existing = monitors.find((m) => m.domain === domain);
    if (!existing && monitors.length >= MONITOR_CAPACITY) throw new Error("MONITOR_CAPACITY");
    if (existing) {
      existing.cadenceDays = cadenceDays;
      existing.pages = pages;
      existing.updatedAt = now;
      existing.actor = actor;
      logDecision(s, actor, "competitor-monitor-updated", domain);
      return { domain, cadenceDays, pages, updated: true };
    }
    monitors.push({ domain, cadenceDays, pages, createdAt: now, updatedAt: now, actor });
    s.freeCompetitorMonitors = monitors;
    logDecision(s, actor, "competitor-monitor-configured", domain);
    return { domain, cadenceDays, pages, updated: false };
  });
}

const latestSnapshot = (snapshots: MonitorSnapshot[], domain: string, page: string): MonitorSnapshot | null =>
  [...snapshots.filter((s) => s.domain === domain && s.page === page)]
    .sort((a, b) => a.observedAt.localeCompare(b.observedAt))
    .at(-1) ?? null;

/** One authorized bounded check of a single monitored page. */
export async function runMonitor(ctx: HandlerContext, deps: CompetitorMonitorDeps = {}) {
  const { tenant, actor } = decisionPrincipal(ctx, true);
  const input = parseMonitorRequest(ctx.body, ["confirmed", "authorised", "domain", "page"]);
  if (input.authorised !== true) throw new Error("AUTHORIZATION_REQUIRED");
  const domain = monitorDomainOf(input);
  const pageRaw = input.page;
  if (typeof pageRaw !== "string" || pageRaw.length > 2048) throw new Error("INVALID_MONITOR_REQUEST");
  let pagePath = "/";
  try { pagePath = new URL(pageRaw).pathname; } catch { throw new Error("INVALID_MONITOR_REQUEST"); }
  const read = deps.readState ?? ((tenantId: string) => readDecision(tenantId));
  const state = read(tenant.id);
  const monitors: CompetitorMonitor[] = state?.freeCompetitorMonitors ?? [];
  const monitor: CompetitorMonitor | undefined = monitors.find((m) => m.domain === domain);
  if (!monitor) throw new Error("MONITOR_NOT_CONFIGURED");
  if (!monitor.pages.includes(pageRaw)) throw new Error("MONITOR_PAGE_NOT_CONFIGURED");
  const nowIso = (deps.now ?? (() => new Date().toISOString()))();
  const nowMs = new Date(nowIso).getTime();
  const previous = latestSnapshot(state?.freeCompetitorMonitorSnapshots ?? [], domain, pageRaw);
  if (previous) {
    const nextEligibleMs = new Date(previous.observedAt).getTime() + monitor.cadenceDays * 86_400_000;
    if (nowMs < nextEligibleMs) {
      return {
        method: COMPETITOR_MONITOR_METHOD, status: "not-due" as const,
        domain, page: pageRaw, cadenceDays: monitor.cadenceDays,
        lastObservedAt: previous.observedAt, nextEligibleAt: new Date(nextEligibleMs).toISOString(),
        provenance: "authorized-bounded-fetch", thirdPartyCostUsd: 0,
        note: "Cadence contrôlée par l'utilisateur : la page a déjà été vérifiée dans la fenêtre choisie.",
      };
    }
  }
  const fetcher = deps.fetcher ?? defaultMonitorFetcher;
  // robots.txt first (RFC 9309): a blocked path is never fetched, and an
  // unreachable robots.txt (server error) is treated conservatively.
  let robots: RobotsDecision = { status: "missing", matchedAgent: null };
  try {
    const robotsRes = await fetcher(`https://${domain}/robots.txt`);
    if (robotsRes.status >= 500 || new URL(robotsRes.finalUrl).hostname !== domain) {
      return {
        method: COMPETITOR_MONITOR_METHOD, status: "robots-unreachable" as const,
        domain, page: pageRaw, provenance: "authorized-bounded-fetch", thirdPartyCostUsd: 0,
        note: "robots.txt inaccessible (erreur serveur ou redirection hors domaine) : aucun fetch effectué.",
      };
    }
    if (robotsRes.status < 400) robots = evaluateRobotsForPath(robotsRes.body, pagePath);
  } catch {
    return {
      method: COMPETITOR_MONITOR_METHOD, status: "robots-unreachable" as const,
      domain, page: pageRaw, provenance: "authorized-bounded-fetch", thirdPartyCostUsd: 0,
      note: "robots.txt inaccessible (erreur serveur ou redirection hors domaine) : aucun fetch effectué.",
    };
  }
  if (robots.status === "blocked") {
    return {
      method: COMPETITOR_MONITOR_METHOD, status: "robots-blocked" as const,
      domain, page: pageRaw, robots,
      provenance: "authorized-bounded-fetch", thirdPartyCostUsd: 0,
      note: "La page est bloquée par robots.txt pour notre agent déclaré : aucun fetch effectué.",
    };
  }
  let res: MonitorFetchResult;
  try {
    res = await fetcher(pageRaw);
  } catch {
    return {
      method: COMPETITOR_MONITOR_METHOD, status: "fetch-failed" as const,
      domain, page: pageRaw, httpStatus: 0, reason: "network-error", robots,
      provenance: "authorized-bounded-fetch", thirdPartyCostUsd: 0,
      note: "Échec de récupération : jamais interprété comme un changement de contenu.",
    };
  }
  if (new URL(res.finalUrl).hostname !== domain) {
    return {
      method: COMPETITOR_MONITOR_METHOD, status: "fetch-failed" as const,
      domain, page: pageRaw, httpStatus: res.status, reason: "redirect-off-host", robots,
      provenance: "authorized-bounded-fetch", thirdPartyCostUsd: 0,
      note: "Redirection hors du domaine surveillé : page non récupérée, jamais interprétée comme un changement.",
    };
  }
  if (res.status !== 200 || !res.contentType.includes("html")) {
    return {
      method: COMPETITOR_MONITOR_METHOD, status: "fetch-failed" as const,
      domain, page: pageRaw, httpStatus: res.status, reason: res.status !== 200 ? "http-status" : "not-html", robots,
      provenance: "authorized-bounded-fetch", thirdPartyCostUsd: 0,
      note: "Échec de récupération : jamais interprété comme un changement de contenu.",
    };
  }
  const content = extractMonitorContent(res.body);
  const changes = previous ? diffMonitorContent(previous.content, content) : [];
  const snapshotId = fingerprint([domain, pageRaw, nowIso]);
  const change = deps.changeState ?? defaultChange;
  const stored = change(tenant.id, (s: any) => {
    const snapshots: MonitorSnapshot[] = s.freeCompetitorMonitorSnapshots ?? [];
    if (snapshots.some((snap: MonitorSnapshot) => snap.id === snapshotId)) throw new Error("DECISION_CHANGED");
    let evictedSnapshotId: string | null = null;
    while (snapshots.length >= MONITOR_SNAPSHOT_CAPACITY) {
      evictedSnapshotId = snapshots.shift()?.id ?? null;
    }
    snapshots.push({ id: snapshotId, domain, page: pageRaw, observedAt: nowIso, httpStatus: res.status, robotsStatus: robots.status, robotsAgent: robots.matchedAgent, content });
    s.freeCompetitorMonitorSnapshots = snapshots;
    const alerts: MonitorAlert[] = s.freeCompetitorMonitorAlerts ?? [];
    const alertResults: Array<{ id: string; kind: MonitorAlertKind; occurrences: number; reused: boolean }> = [];
    for (const diff of changes) {
      const id = fingerprint([domain, pageRaw, diff.kind, diff.before, diff.after, diff.added, diff.removed]);
      const existing = alerts.find((a) => a.id === id);
      if (existing) {
        existing.lastSeenAt = nowIso;
        existing.occurrences += 1;
        alertResults.push({ id, kind: diff.kind, occurrences: existing.occurrences, reused: true });
      } else {
        if (alerts.length >= MONITOR_ALERT_CAPACITY) {
          alerts.sort((a, b) => a.firstSeenAt.localeCompare(b.firstSeenAt));
          alerts.shift();
        }
        alerts.push({ id, domain, page: pageRaw, ...diff, firstSeenAt: nowIso, lastSeenAt: nowIso, occurrences: 1 });
        alertResults.push({ id, kind: diff.kind, occurrences: 1, reused: false });
      }
    }
    s.freeCompetitorMonitorAlerts = alerts;
    logDecision(s, actor, "competitor-monitor-run", snapshotId);
    return { alerts: alertResults, evictedSnapshotId };
  });
  return {
    method: COMPETITOR_MONITOR_METHOD, status: "observed" as const,
    domain, page: pageRaw, observedAt: nowIso,
    httpStatus: res.status, robots,
    firstObservation: previous === null,
    changed: changes.length > 0,
    diff: changes,
    alerts: stored.alerts,
    evictedSnapshotId: stored.evictedSnapshotId,
    provenance: "authorized-bounded-fetch",
    coverage: "single-page-observation",
    thirdPartyCostUsd: 0,
    note: "Contenu observé avant/après uniquement ; alertes dédupliquées par empreinte de changement ; aucune métrique de marché inventée.",
  };
}

export function deleteMonitor(ctx: HandlerContext, deps: CompetitorMonitorDeps = {}) {
  const { tenant, actor } = decisionPrincipal(ctx, true);
  const input = parseMonitorRequest(ctx.body, ["confirmed", "domain"]);
  const domain = monitorDomainOf(input);
  const change = deps.changeState ?? defaultChange;
  return change(tenant.id, (s: any) => {
    const monitors: CompetitorMonitor[] = s.freeCompetitorMonitors ?? [];
    if (!monitors.some((m) => m.domain === domain)) throw new Error("MONITOR_NOT_FOUND");
    s.freeCompetitorMonitors = monitors.filter((m) => m.domain !== domain);
    logDecision(s, actor, "competitor-monitor-deleted", domain);
    return { ok: true, domain };
  });
}

export interface MonitorPageView {
  url: string;
  lastObservedAt: string | null;
  httpStatus: number | null;
  robotsStatus: string | null;
  nextEligibleAt: string | null;
  due: boolean;
  snapshots: number;
}
export interface MonitorView {
  domain: string;
  cadenceDays: number;
  pages: MonitorPageView[];
  updatedAt: string;
  snapshots: number;
}
export interface MonitorReport {
  method: string;
  provenance: string;
  coverage: string;
  thirdPartyCostUsd: number;
  monitors: MonitorView[];
  alerts: MonitorAlert[];
  alertCount: number;
  note: string;
  limits: string[];
}

/** Deterministic monitoring view: same inputs, same now, byte-identical
 * answer, whatever the input order. */
export function buildMonitorReport(
  monitors: CompetitorMonitor[],
  snapshots: MonitorSnapshot[],
  alerts: MonitorAlert[],
  filters: MonitorFilters = {},
  now?: string,
): MonitorReport {
  const nowMs = now !== undefined ? new Date(now).getTime() : Date.now();
  const views: MonitorView[] = monitors
    .filter((m) => filters.domain === undefined || m.domain === filters.domain)
    .sort((a, b) => a.domain.localeCompare(b.domain))
    .map((monitor) => ({
      domain: monitor.domain,
      cadenceDays: monitor.cadenceDays,
      updatedAt: monitor.updatedAt,
      snapshots: snapshots.filter((s) => s.domain === monitor.domain).length,
      pages: monitor.pages
        .filter((page) => filters.page === undefined || page === filters.page)
        .map((page) => {
          const pageSnapshots = snapshots.filter((s) => s.domain === monitor.domain && s.page === page);
          const last = latestSnapshot(snapshots, monitor.domain, page);
          const nextEligibleAt = last ? new Date(new Date(last.observedAt).getTime() + monitor.cadenceDays * 86_400_000).toISOString() : null;
          return {
            url: page,
            lastObservedAt: last?.observedAt ?? null,
            httpStatus: last?.httpStatus ?? null,
            robotsStatus: last?.robotsStatus ?? null,
            nextEligibleAt,
            due: nextEligibleAt === null ? true : nowMs >= new Date(nextEligibleAt).getTime(),
            snapshots: pageSnapshots.length,
          };
        }),
    }));
  const selectedAlerts = alerts
    .filter((a) => filters.domain === undefined || a.domain === filters.domain)
    .filter((a) => filters.page === undefined || a.page === filters.page)
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt) || a.id.localeCompare(b.id));
  return {
    method: COMPETITOR_MONITOR_METHOD,
    provenance: "authorized-bounded-fetch",
    coverage: "single-page-observation",
    thirdPartyCostUsd: 0,
    monitors: views,
    alerts: selectedAlerts,
    alertCount: selectedAlerts.length,
    note: "Vérification ponctuelle et bornée d'une page autorisée (robots.txt respecté, cadence fixée par l'utilisateur, aucun fetch autonome en arrière-plan). Les alertes reposent uniquement sur le contenu observé avant/après ; une alerte identique répétée est dédoublonnée (compteur d'occurrences). Un échec de récupération n'est jamais interprété comme un changement, et aucune métrique de marché n'est inventée.",
    limits: [
      "Not a continuous crawler: one page per user-triggered run, robots.txt respected",
      "Alerts are deduplicated by change fingerprint with an occurrence counter",
      "Fetch failures are never interpreted as content changes",
    ],
  };
}

export function readMonitor(ctx: HandlerContext, deps: CompetitorMonitorDeps = {}) {
  const { tenant } = decisionPrincipal(ctx);
  const filters = parseMonitorFilters(ctx.body);
  const read = deps.readState ?? ((tenantId: string) => readDecision(tenantId));
  const state = read(tenant.id);
  return buildMonitorReport(
    state?.freeCompetitorMonitors ?? [],
    state?.freeCompetitorMonitorSnapshots ?? [],
    state?.freeCompetitorMonitorAlerts ?? [],
    filters,
    deps.now?.(),
  );
}

export const freeCompetitorMonitorRoutes: ConsoleRoute[] = [
  { path: "/decision/free-competitor-monitor", needsUrl: false, handler: async (ctx) => readMonitor(ctx) },
  { path: "/decision/free-competitor-monitor/configure", needsUrl: false, adminOnly: true, handler: async (ctx) => configureMonitor(ctx) },
  { path: "/decision/free-competitor-monitor/run", needsUrl: false, adminOnly: true, handler: async (ctx) => await runMonitor(ctx) },
  { path: "/decision/free-competitor-monitor/delete", needsUrl: false, adminOnly: true, handler: async (ctx) => deleteMonitor(ctx) },
];
