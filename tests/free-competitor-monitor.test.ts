import { describe, expect, it } from "vitest";
import {
  COMPETITOR_MONITOR_METHOD,
  MONITOR_BOT,
  MONITOR_CAPACITY,
  MONITOR_SNAPSHOT_CAPACITY,
  buildMonitorReport,
  configureMonitor,
  deleteMonitor,
  diffMonitorContent,
  evaluateRobotsForPath,
  extractMonitorContent,
  readMonitor,
  runMonitor,
  type CompetitorMonitor,
  type MonitorAlert,
  type MonitorFetchResult,
  type MonitorSnapshot,
} from "../src/console/free-competitor-monitor.js";
import type { HandlerContext } from "../src/console/util.js";

const tenant = { id: "acme", status: "active", domains: ["Acme.fr"], gscProperties: [], ga4Properties: [] };
const ctxOf = (role: string, body: Record<string, unknown> = {}): HandlerContext =>
  ({ url: "", body, user: { sub: "user-1", preferred_username: "user-1", realm_access: { roles: [] } }, tenancy: { tenant, memberships: [{ id: "acme", role }] } }) as unknown as HandlerContext;

const baseState = () => ({
  growthMemory: { memory: { competitors: ["rival.fr"] } },
  freeCompetitorMonitors: [] as CompetitorMonitor[],
  freeCompetitorMonitorSnapshots: [] as MonitorSnapshot[],
  freeCompetitorMonitorAlerts: [] as MonitorAlert[],
  auditLog: [] as Array<{ at: string; actor: string; action: string; target: string }>,
});
const apply = (store: any) => (tenantId: string, change: (s: any) => unknown) => change(store);
const readOf = (store: any) => () => store;

const PAGE = "https://rival.fr/pricing";
const monitorState = () => {
  const state = baseState();
  state.freeCompetitorMonitors = [{ domain: "rival.fr", cadenceDays: 7, pages: [PAGE], createdAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-01T09:00:00.000Z", actor: "admin-1" }];
  return state;
};

const htmlOf = (over: { title?: string; description?: string; headings?: Array<[string, string]>; text?: string; script?: string } = {}) =>
  "<!doctype html><html><head><title>" + (over.title ?? "Rival CRM") + '</title><meta name="description" content="' + (over.description ?? "Le CRM des PME") + '"></head><body>'
  + (over.headings ?? [["h1", "Rival CRM"], ["h2", "Offres"]]).map(([tag, text]) => `<${tag}>${text}</${tag}>`).join("")
  + "<p>" + (over.text ?? "Essai gratuit pendant 14 jours puis 29 € par mois.") + "</p>"
  + (over.script ? `<script>${over.script}</script>` : "")
  + "</body></html>";

const pageResult = (body: string, over: Partial<MonitorFetchResult> = {}): MonitorFetchResult =>
  ({ status: 200, contentType: "text/html", body, finalUrl: PAGE, ...over });

describe("competitor monitor — configure", () => {
  it("configures a registered competitor domain with strict bounded validation", () => {
    const store = baseState();
    const result = configureMonitor(ctxOf("tenant-admin", { confirmed: true, domain: " Rival.fr ", cadenceDays: 7, pages: ["https://rival.fr/pricing"] }), { readState: readOf(store), changeState: apply(store), now: () => "2026-12-01T09:00:00.000Z" });
    expect(result).toEqual({ domain: "rival.fr", cadenceDays: 7, pages: [PAGE], updated: false });
    expect(store.freeCompetitorMonitors).toHaveLength(1);
    expect(store.auditLog.at(-1)).toMatchObject({ action: "competitor-monitor-configured", target: "rival.fr" });
  });
  it("refuses unregistered, own, malformed and raw-IP domains", () => {
    const store = baseState();
    const deps = { readState: readOf(store), changeState: apply(store) };
    expect(() => configureMonitor(ctxOf("tenant-admin", { confirmed: true, domain: "other.fr", cadenceDays: 7, pages: ["https://other.fr/"] }), deps)).toThrow("COMPETITOR_NOT_REGISTERED");
    expect(() => configureMonitor(ctxOf("tenant-admin", { confirmed: true, domain: "acme.fr", cadenceDays: 7, pages: ["https://acme.fr/"] }), deps)).toThrow("DOMAIN_MUST_BE_COMPETITOR");
    expect(() => configureMonitor(ctxOf("tenant-admin", { confirmed: true, domain: "not a host", cadenceDays: 7, pages: [PAGE] }), deps)).toThrow("INVALID_MONITOR_REQUEST");
    expect(() => configureMonitor(ctxOf("tenant-admin", { confirmed: true, domain: "192.168.0.1", cadenceDays: 7, pages: ["https://192.168.0.1/"] }), deps)).toThrow("INVALID_MONITOR_DOMAIN");
  });
  it("refuses invalid cadence, pages, unknown fields, missing confirmation and members", () => {
    const store = baseState();
    const deps = { readState: readOf(store), changeState: apply(store) };
    for (const cadenceDays of [0, 91, 1.5]) {
      expect(() => configureMonitor(ctxOf("tenant-admin", { confirmed: true, domain: "rival.fr", cadenceDays, pages: [PAGE] }), deps)).toThrow("INVALID_MONITOR_CADENCE");
    }
    for (const pages of [[], ["http://rival.fr/"], ["https://sub.rival.fr/"], ["https://user:pass@rival.fr/"], ["https://rival.fr/", "https://rival.fr/a", "https://rival.fr/b", "https://rival.fr/c"]]) {
      expect(() => configureMonitor(ctxOf("tenant-admin", { confirmed: true, domain: "rival.fr", cadenceDays: 7, pages }), deps)).toThrow("INVALID_MONITOR_PAGES");
    }
    expect(() => configureMonitor(ctxOf("tenant-admin", { confirmed: true, domain: "rival.fr", cadenceDays: 7, pages: [PAGE], robots: true }), deps)).toThrow("UNKNOWN_MONITOR_FIELD");
    expect(() => configureMonitor(ctxOf("tenant-admin", { domain: "rival.fr", cadenceDays: 7, pages: [PAGE] }), deps)).toThrow("CONFIRMATION_REQUIRED");
    expect(() => configureMonitor(ctxOf("member", { confirmed: true, domain: "rival.fr", cadenceDays: 7, pages: [PAGE] }), deps)).toThrow();
  });
  it("updates an existing monitor instead of duplicating it", () => {
    const store = monitorState();
    const deps = { readState: readOf(store), changeState: apply(store), now: () => "2026-12-02T09:00:00.000Z" };
    const result = configureMonitor(ctxOf("tenant-admin", { confirmed: true, domain: "rival.fr", cadenceDays: 3, pages: [PAGE, "https://rival.fr/"] }), deps);
    expect(result.updated).toBe(true);
    expect(store.freeCompetitorMonitors).toHaveLength(1);
    expect(store.freeCompetitorMonitors[0]).toMatchObject({ cadenceDays: 3, pages: [PAGE, "https://rival.fr/"] });
  });
  it("refuses an eleventh monitor at capacity", () => {
    const competitors = Array.from({ length: 11 }, (_, i) => `c${i + 1}.fr`);
    const store = baseState();
    store.growthMemory.memory.competitors = competitors;
    store.freeCompetitorMonitors = competitors.slice(0, 10).map((domain) => ({ domain, cadenceDays: 7, pages: [`https://${domain}/`], createdAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-01T09:00:00.000Z", actor: "admin-1" }));
    expect(() => configureMonitor(ctxOf("tenant-admin", { confirmed: true, domain: "c11.fr", cadenceDays: 7, pages: ["https://c11.fr/"] }), { readState: readOf(store), changeState: apply(store) })).toThrow("MONITOR_CAPACITY");
  });
});

describe("competitor monitor — extraction, diff and robots", () => {
  it("extracts only observed content: title, description, headings and offer fragments", () => {
    const html = htmlOf({ title: "Rival CRM — Offres", description: "Le CRM des PME", script: 'var promo = "gratuit 100 $";' });
    const content = extractMonitorContent(html);
    expect(content.title).toBe("Rival CRM — Offres");
    expect(content.metaDescription).toBe("Le CRM des PME");
    expect(content.headings).toEqual(["H1: Rival CRM", "H2: Offres"]);
    expect(content.offers.length).toBeGreaterThan(0);
    expect(content.offers.some((offer) => offer.includes("29 €"))).toBe(true);
    // script content is never visible text and never becomes offer evidence
    expect(content.offers.some((offer) => offer.includes("100 $"))).toBe(false);
    expect(extractMonitorContent(html).digest).toBe(content.digest);
    expect(extractMonitorContent(htmlOf({ title: "Autre titre" })).digest).not.toBe(content.digest);
  });
  it("diffs structured before/after evidence and stays silent without change", () => {
    const before = extractMonitorContent(htmlOf({ title: "Rival CRM" }));
    const sameAgain = extractMonitorContent(htmlOf({ title: "Rival CRM" }));
    expect(diffMonitorContent(before, sameAgain)).toEqual([]);
    const titleOnly = diffMonitorContent(before, extractMonitorContent(htmlOf({ title: "Rival CRM — Offres 2027" })));
    expect(titleOnly).toEqual([{ kind: "title-changed", before: "Rival CRM", after: "Rival CRM — Offres 2027", added: [], removed: [] }]);
    const full = diffMonitorContent(before, extractMonitorContent(htmlOf({ title: "Rival CRM", description: "Nouvelle description", headings: [["h1", "Rival CRM"], ["h2", "Tarifs"]], text: "Désormais 39 € par mois." })));
    expect(full.map((change) => change.kind)).toEqual(["description-changed", "heading-changed", "offer-changed"]);
    expect(full[1]).toMatchObject({ added: ["H2: Tarifs"], removed: ["H2: Offres"] });
    expect(full[2].added.some((offer) => offer.includes("39 €"))).toBe(true);
    expect(full[2].removed.some((offer) => offer.includes("29 €"))).toBe(true);
  });
  it("applies RFC 9309 robots semantics for the declared bot and the page path", () => {
    expect(evaluateRobotsForPath("", "/pricing")).toEqual({ status: "missing", matchedAgent: null });
    expect(evaluateRobotsForPath("User-agent: Googlebot\nDisallow: /", "/pricing")).toEqual({ status: "missing", matchedAgent: null });
    expect(evaluateRobotsForPath("User-agent: *\nDisallow: /", "/pricing")).toEqual({ status: "blocked", matchedAgent: "*" });
    expect(evaluateRobotsForPath(`User-agent: ${MONITOR_BOT}\nDisallow: /`, "/pricing")).toEqual({ status: "blocked", matchedAgent: MONITOR_BOT });
    expect(evaluateRobotsForPath("User-agent: *\nDisallow: /private", "/pricing")).toEqual({ status: "allowed", matchedAgent: "*" });
    expect(evaluateRobotsForPath("User-agent: *\nDisallow: /\nAllow: /pricing", "/pricing")).toEqual({ status: "allowed", matchedAgent: "*" });
    expect(evaluateRobotsForPath("User-agent: *\nDisallow: /\nAllow: /pricing", "/blog/post")).toEqual({ status: "blocked", matchedAgent: "*" });
  });
});

describe("competitor monitor — authorized bounded run", () => {
  const time = (dayOffset: number) => new Date(Date.UTC(2026, 11, 10 + dayOffset, 9, 0, 0)).toISOString();
  const fetcherOf = (robots: string | null, result: MonitorFetchResult | null, robotsStatus = 200) =>
    async (url: string): Promise<MonitorFetchResult> => {
      if (url === "https://rival.fr/robots.txt") {
        return { status: robotsStatus, contentType: "text/plain", body: robots ?? "", finalUrl: url };
      }
      if (url === PAGE && result) return result;
      throw new Error("unexpected fetch " + url);
    };
  const runWith = (store: any, fetcher: (url: string) => Promise<MonitorFetchResult>, now: () => string, body: Record<string, unknown> = {}) =>
    runMonitor(ctxOf("tenant-admin", { confirmed: true, authorised: true, domain: "rival.fr", page: PAGE, ...body }), { readState: readOf(store), changeState: apply(store), fetcher, now });

  it("records the first observation as an explicit baseline, robots respected", async () => {
    const store = monitorState();
    const result = await runWith(store, fetcherOf("User-agent: *\nAllow: /", pageResult(htmlOf())), () => time(0));
    expect(result.method).toBe(COMPETITOR_MONITOR_METHOD);
    expect(result.method).toBe("competitor-monitor-v1");
    expect(result.status).toBe("observed");
    expect(result.firstObservation).toBe(true);
    expect(result.changed).toBe(false);
    expect(result.diff).toEqual([]);
    expect(result.robots).toEqual({ status: "allowed", matchedAgent: "*" });
    expect(result.provenance).toBe("authorized-bounded-fetch");
    expect(result.coverage).toBe("single-page-observation");
    expect(result.thirdPartyCostUsd).toBe(0);
    expect(store.freeCompetitorMonitorSnapshots).toHaveLength(1);
    expect(store.freeCompetitorMonitorSnapshots[0]).toMatchObject({ domain: "rival.fr", page: PAGE, httpStatus: 200, robotsStatus: "allowed" });
    expect(store.freeCompetitorMonitorAlerts).toEqual([]);
  });
  it("honours the user-controlled cadence and discloses the next eligible date", async () => {
    const store = monitorState();
    await runWith(store, fetcherOf("User-agent: *\nAllow: /", pageResult(htmlOf())), () => time(0));
    const notDue = await runWith(store, fetcherOf("User-agent: *\nAllow: /", pageResult(htmlOf())), () => time(1));
    expect(notDue.status).toBe("not-due");
    expect(notDue.cadenceDays).toBe(7);
    expect(notDue.lastObservedAt).toBe(time(0));
    expect(notDue.nextEligibleAt).toBe("2026-12-17T09:00:00.000Z");
    expect(store.freeCompetitorMonitorSnapshots).toHaveLength(1);
  });
  it("turns a repeated identical change into a deduplicated alert with an occurrence counter", async () => {
    const store = monitorState();
    const titleA = htmlOf({ title: "Rival CRM" });
    const titleB = htmlOf({ title: "Rival CRM — Offres 2027" });
    await runWith(store, fetcherOf("User-agent: *\nAllow: /", pageResult(titleA)), () => time(0));
    const first = await runWith(store, fetcherOf("User-agent: *\nAllow: /", pageResult(titleB)), () => time(8));
    expect(first.changed).toBe(true);
    expect(first.diff).toEqual([{ kind: "title-changed", before: "Rival CRM", after: "Rival CRM — Offres 2027", added: [], removed: [] }]);
    expect(first.alerts).toEqual([{ id: first.alerts[0].id, kind: "title-changed", occurrences: 1, reused: false }]);
    await runWith(store, fetcherOf("User-agent: *\nAllow: /", pageResult(titleA)), () => time(16));
    const again = await runWith(store, fetcherOf("User-agent: *\nAllow: /", pageResult(titleB)), () => time(24));
    expect(again.alerts).toEqual([{ id: first.alerts[0].id, kind: "title-changed", occurrences: 2, reused: true }]);
    expect(store.freeCompetitorMonitorAlerts).toHaveLength(2);
    const alerts: MonitorAlert[] = store.freeCompetitorMonitorAlerts;
    const forward = alerts.find((alert) => alert.before === "Rival CRM")!;
    expect(forward).toMatchObject({ kind: "title-changed", after: "Rival CRM — Offres 2027", occurrences: 2, domain: "rival.fr", page: PAGE });
    expect(forward.firstSeenAt).toBe(time(8));
    expect(forward.lastSeenAt).toBe(time(24));
  });
  it("never fetches when robots.txt blocks our bot, and stores nothing", async () => {
    const store = monitorState();
    const result = await runWith(store, fetcherOf("User-agent: *\nDisallow: /", pageResult(htmlOf())), () => time(0));
    expect(result.status).toBe("robots-blocked");
    expect(result.robots).toEqual({ status: "blocked", matchedAgent: "*" });
    expect(store.freeCompetitorMonitorSnapshots).toHaveLength(0);
    expect(store.freeCompetitorMonitorAlerts).toHaveLength(0);
    expect(store.auditLog).toHaveLength(0);
  });
  it("refuses conservatively when robots.txt is unreachable (server error)", async () => {
    const store = monitorState();
    const result = await runWith(store, fetcherOf(null, pageResult(htmlOf()), 500), () => time(0));
    expect(result.status).toBe("robots-unreachable");
    expect(store.freeCompetitorMonitorSnapshots).toHaveLength(0);
  });
  it("never turns a fetch failure into a snapshot, an alert or a change", async () => {
    for (const result of [pageResult(htmlOf(), { status: 404 }), pageResult(htmlOf(), { contentType: "application/json" }), pageResult(htmlOf(), { finalUrl: "https://elsewhere.fr/pricing" })]) {
      const store = monitorState();
      const outcome = await runWith(store, fetcherOf("User-agent: *\nAllow: /", result), () => time(0));
      expect(outcome.status).toBe("fetch-failed");
      expect(["http-status", "not-html", "redirect-off-host"]).toContain(outcome.reason);
      expect(store.freeCompetitorMonitorSnapshots).toHaveLength(0);
      expect(store.freeCompetitorMonitorAlerts).toHaveLength(0);
    }
    const store = monitorState();
    const networkError = async (url: string): Promise<MonitorFetchResult> => {
      if (url === "https://rival.fr/robots.txt") return { status: 200, contentType: "text/plain", body: "User-agent: *\nAllow: /", finalUrl: url };
      throw new Error("connection reset");
    };
    const outcome = await runWith(store, networkError, () => time(0));
    expect(outcome.status).toBe("fetch-failed");
    expect(outcome.reason).toBe("network-error");
    expect(store.freeCompetitorMonitorSnapshots).toHaveLength(0);
  });
  it("requires the configuration, the exact page, the authorization and the confirmation", async () => {
    const store = monitorState();
    const deps = { readState: readOf(store), changeState: apply(store), fetcher: fetcherOf("User-agent: *\nAllow: /", pageResult(htmlOf())), now: () => time(0) };
    const empty = baseState();
    await expect(runMonitor(ctxOf("tenant-admin", { confirmed: true, authorised: true, domain: "rival.fr", page: PAGE }), { ...deps, readState: readOf(empty) })).rejects.toThrow("MONITOR_NOT_CONFIGURED");
    await expect(runMonitor(ctxOf("tenant-admin", { confirmed: true, authorised: true, domain: "rival.fr", page: "https://rival.fr/other" }), deps)).rejects.toThrow("MONITOR_PAGE_NOT_CONFIGURED");
    await expect(runMonitor(ctxOf("tenant-admin", { confirmed: true, domain: "rival.fr", page: PAGE }), deps)).rejects.toThrow("AUTHORIZATION_REQUIRED");
    await expect(runMonitor(ctxOf("tenant-admin", { authorised: true, domain: "rival.fr", page: PAGE }), deps)).rejects.toThrow("CONFIRMATION_REQUIRED");
    await expect(runMonitor(ctxOf("member", { confirmed: true, authorised: true, domain: "rival.fr", page: PAGE }), deps)).rejects.toThrow();
  });
  it("evicts the oldest snapshot at capacity and discloses the eviction", async () => {
    const store = monitorState();
    const baseline = extractMonitorContent(htmlOf());
    for (let i = 0; i < MONITOR_SNAPSHOT_CAPACITY; i++) {
      store.freeCompetitorMonitorSnapshots.push({ id: `old-${String(i).padStart(2, "0")}`, domain: "rival.fr", page: PAGE, observedAt: `2026-11-30T09:${String(i).padStart(2, "0")}:00.000Z`, httpStatus: 200, robotsStatus: "allowed", robotsAgent: "*", content: baseline });
    }
    const result = await runWith(store, fetcherOf("User-agent: *\nAllow: /", pageResult(htmlOf())), () => time(0));
    expect(result.status).toBe("observed");
    expect(result.evictedSnapshotId).toBe("old-00");
    expect(store.freeCompetitorMonitorSnapshots).toHaveLength(MONITOR_SNAPSHOT_CAPACITY);
  });
});

describe("competitor monitor — report, read and delete", () => {
  const monitorOf = (over: Partial<CompetitorMonitor> = {}): CompetitorMonitor =>
    ({ domain: "rival.fr", cadenceDays: 7, pages: [PAGE, "https://rival.fr/"], createdAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-02T09:00:00.000Z", actor: "admin-1", ...over });
  const snapshotOf = (observedAt: string, over: Partial<MonitorSnapshot> = {}): MonitorSnapshot =>
    ({ id: "s-" + observedAt, domain: "rival.fr", page: PAGE, observedAt, httpStatus: 200, robotsStatus: "allowed", robotsAgent: "*", content: extractMonitorContent(htmlOf()), ...over });
  const alertOf = (over: Partial<MonitorAlert> = {}): MonitorAlert =>
    ({ id: "a1", domain: "rival.fr", page: PAGE, kind: "title-changed", before: "A", after: "B", added: [], removed: [], firstSeenAt: "2026-12-10T09:00:00.000Z", lastSeenAt: "2026-12-20T09:00:00.000Z", occurrences: 1, ...over });

  it("builds a deterministic view with due pages, eligibility and filtered alerts", () => {
    const report = buildMonitorReport(
      [monitorOf(), monitorOf({ domain: "z.fr", pages: ["https://z.fr/"] })],
      [snapshotOf("2026-12-10T09:00:00.000Z"), snapshotOf("2026-12-12T09:00:00.000Z")],
      [alertOf(), alertOf({ id: "a2", lastSeenAt: "2026-12-25T09:00:00.000Z" })],
      {},
      "2026-12-14T09:00:00.000Z",
    );
    expect(report.method).toBe(COMPETITOR_MONITOR_METHOD);
    expect(report.provenance).toBe("authorized-bounded-fetch");
    expect(report.coverage).toBe("single-page-observation");
    expect(report.thirdPartyCostUsd).toBe(0);
    expect(report.monitors.map((m) => m.domain)).toEqual(["rival.fr", "z.fr"]);
    const rival = report.monitors[0];
    expect(rival.snapshots).toBe(2);
    const pricing = rival.pages[0];
    expect(pricing).toMatchObject({ url: PAGE, lastObservedAt: "2026-12-12T09:00:00.000Z", httpStatus: 200, robotsStatus: "allowed", nextEligibleAt: "2026-12-19T09:00:00.000Z", due: false, snapshots: 2 });
    expect(rival.pages[1]).toMatchObject({ url: "https://rival.fr/", lastObservedAt: null, due: true, snapshots: 0 });
    expect(report.alerts.map((a) => a.id)).toEqual(["a2", "a1"]);
    expect(report.alertCount).toBe(2);
    expect(report.note).toContain("robots.txt respecté");
    expect(report.limits).toHaveLength(3);
    const filtered = buildMonitorReport([monitorOf()], [snapshotOf("2026-12-10T09:00:00.000Z")], [alertOf()], { domain: "rival.fr", page: PAGE }, "2026-12-20T09:00:00.000Z");
    expect(filtered.monitors[0].pages).toHaveLength(1);
    expect(filtered.alerts).toHaveLength(1);
    expect(buildMonitorReport([monitorOf()], [], [alertOf()], { domain: "other.fr" }).monitors).toEqual([]);
    const first = buildMonitorReport([monitorOf()], [snapshotOf("2026-12-01T09:00:00.000Z")], [], {}, "2026-12-08T09:00:00.000Z");
    const second = buildMonitorReport([monitorOf()], [snapshotOf("2026-12-01T09:00:00.000Z")], [], {}, "2026-12-08T09:00:00.000Z");
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });
  it("serves the read-only view to a member with strict filters", () => {
    const store = monitorState();
    store.freeCompetitorMonitorAlerts = [alertOf()];
    const report = readMonitor(ctxOf("member"), { readState: readOf(store), changeState: apply(store), now: () => "2026-12-14T09:00:00.000Z" });
    expect(report.monitors).toHaveLength(1);
    expect(report.monitors[0].pages[0].due).toBe(true);
    expect(report.alerts).toHaveLength(1);
    expect(() => readMonitor(ctxOf("member", { cadence: 7 }), { readState: readOf(store) })).toThrow("UNKNOWN_MONITOR_FIELD");
    expect(() => readMonitor(ctxOf("member", { domain: "not a host" }), { readState: readOf(store) })).toThrow("INVALID_MONITOR_FILTER");
    expect(() => readMonitor(ctxOf("member", { domain: " rival.fr " }), { readState: readOf(store) })).not.toThrow();
  });
  it("deletes the configuration only and keeps the observed evidence", () => {
    const store = monitorState();
    store.freeCompetitorMonitorSnapshots = [snapshotOf("2026-12-10T09:00:00.000Z")];
    store.freeCompetitorMonitorAlerts = [alertOf()];
    const result = deleteMonitor(ctxOf("tenant-admin", { confirmed: true, domain: "rival.fr" }), { readState: readOf(store), changeState: apply(store) });
    expect(result).toEqual({ ok: true, domain: "rival.fr" });
    expect(store.freeCompetitorMonitors).toEqual([]);
    expect(store.freeCompetitorMonitorSnapshots).toHaveLength(1);
    expect(store.freeCompetitorMonitorAlerts).toHaveLength(1);
    expect(() => deleteMonitor(ctxOf("tenant-admin", { confirmed: true, domain: "rival.fr" }), { readState: readOf(store), changeState: apply(store) })).toThrow("MONITOR_NOT_FOUND");
  });
});
