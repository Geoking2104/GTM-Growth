import { describe, expect, it } from "vitest";
import {
  BACKLINK_HISTORY_CAPACITY,
  BACKLINK_DRAFT_CAPACITY,
  BACKLINK_VERIFICATION_CAPACITY,
  BACKLINK_HISTORY_METHOD,
  BACKLINK_VERIFICATION_METHOD,
  buildBacklinkHistory,
  createProspectDraft,
  createProspectRecord,
  parseBacklinkHistoryFilters,
  saveBacklinkSample,
  verifyBacklinkLink,
  backlinkHistory,
  type BacklinkSnapshot,
  type LinkVerification,
} from "../src/console/free-backlink-history.js";
import { analyseBacklinks } from "../src/console/free-backlinks.js";
import { scopeOfTenant } from "../src/console/free-rank-history.js";
import type { HandlerContext } from "../src/console/util.js";

const own = new Set(["acme.fr"]);
const rivals = new Set(["rival.fr"]);
const scope = scopeOfTenant({ domains: ["Acme.fr"] }, ["rival.fr"]);

type ImportSample = Parameters<typeof analyseBacklinks>[0];
const importSample = (over: Partial<ImportSample> = {}): ImportSample => ({
  observedOn: "2026-12-01", source: "tenant-export", reference: "export-a", authorised: true,
  edges: [{ from: "publisher.com", to: "acme.fr", sourceUrl: "https://publisher.com/guide", targetUrl: "https://acme.fr/" }],
  ...over,
});
const snapshotOf = (analysis: ReturnType<typeof analyseBacklinks>, snapshotScope = scope): BacklinkSnapshot =>
  ({ id: "id-" + analysis.observedOn + "-" + analysis.reference, cohort: "c-" + analysis.source, scope: snapshotScope, storedAt: analysis.observedOn + "T09:00:00.000Z", sample: analysis });

const tenant = { id: "acme", status: "active", domains: ["Acme.fr"], gscProperties: [], ga4Properties: [] };
const ctxOf = (role: string, body: Record<string, unknown> = {}): HandlerContext =>
  ({ url: "", body, user: { sub: "user-1", preferred_username: "user-1", realm_access: { roles: [] } }, tenancy: { tenant, memberships: [{ id: "acme", role }] } }) as unknown as HandlerContext;

const baseState = () => ({
  freeBacklinkHistory: [] as BacklinkSnapshot[],
  backlinkVerifications: [] as LinkVerification[],
  backlinkProspectDrafts: [] as any[],
  growthMemory: { memory: { competitors: ["rival.fr"] } },
  auditLog: [] as Array<{ at: string; actor: string; action: string; target: string }>,
});
const apply = (store: any) => (tenantId: string, change: (s: any) => unknown) => change(store);

describe("backlink history — filters", () => {
  it("parses bounded filters and normalizes the host", () => {
    expect(parseBacklinkHistoryFilters({})).toEqual({});
    expect(parseBacklinkHistoryFilters({ source: "tenant-export", host: " Publisher.COM " })).toEqual({ source: "tenant-export", host: "publisher.com" });
    expect(parseBacklinkHistoryFilters({ host: "  " })).toEqual({});
    expect(parseBacklinkHistoryFilters(undefined)).toEqual({});
  });
  it("refuses unknown fields and invalid values instead of ignoring them", () => {
    expect(() => parseBacklinkHistoryFilters({ depth: 10 })).toThrow("UNKNOWN_BACKLINK_HISTORY_FIELD");
    expect(() => parseBacklinkHistoryFilters({ source: "ahrefs" })).toThrow("INVALID_BACKLINK_HISTORY_FILTER");
    expect(() => parseBacklinkHistoryFilters({ host: "not a host" })).toThrow("INVALID_BACKLINK_HISTORY_FILTER");
    expect(() => parseBacklinkHistoryFilters({ host: 5 })).toThrow("INVALID_BACKLINK_HISTORY_FILTER");
    expect(() => parseBacklinkHistoryFilters([1])).toThrow("INVALID_BACKLINK_HISTORY_FILTER");
  });
});

describe("backlink history — matched method cohorts", () => {
  const day1 = snapshotOf(analyseBacklinks(importSample({
    edges: [
      { from: "publisher.com", to: "acme.fr", sourceUrl: "https://publisher.com/guide", targetUrl: "https://acme.fr/" },
      { from: "guide.org", to: "acme.fr" },
      { from: "blog.com", to: "rival.fr", sourceUrl: "https://blog.com/a", targetUrl: "https://rival.fr/x" },
    ],
  }), own, rivals));
  const day2 = snapshotOf(analyseBacklinks(importSample({
    observedOn: "2026-12-08",
    edges: [
      { from: "publisher.com", to: "acme.fr", sourceUrl: "https://publisher.com/guide", targetUrl: "https://acme.fr/" },
      { from: "blog.com", to: "rival.fr", sourceUrl: "https://blog.com/a", targetUrl: "https://rival.fr/x" },
    ],
  }), own, rivals));
  const graph = snapshotOf(analyseBacklinks(importSample({
    observedOn: "2026-12-08", source: "common-crawl-graph", reference: "cc-2026-11",
    edges: [{ from: "press.com", to: "rival.fr" }],
  }), own, rivals));

  it("keeps methods in separate cohorts and never mixes them", () => {
    const report = buildBacklinkHistory([day2, graph, day1], own, rivals);
    expect(report.method).toBe(BACKLINK_HISTORY_METHOD);
    expect(report.matchedCohorts).toBe(2);
    expect(report.cohorts.map(c => c.source).sort()).toEqual(["common-crawl-graph", "tenant-export"]);
    expect(report.coverage).toBe("submitted-edges-only");
    expect(report.thirdPartyCostUsd).toBe(0);
    expect(report.note).toContain("pas une preuve d'absence");
  });
  it("applies the method and host filters", () => {
    expect(buildBacklinkHistory([day1, day2, graph], own, rivals, [], { source: "common-crawl-graph" }).matchedCohorts).toBe(1);
    const host = buildBacklinkHistory([day1, day2], own, rivals, [], { host: "publisher.com" });
    expect(host.cohorts[0].hosts).toHaveLength(1);
    expect(host.cohorts[0].hosts[0].host).toBe("publisher.com");
  });
  it("distinguishes host-graph edges, page evidence and confirmed editorial links", () => {
    const verification: LinkVerification = {
      id: "v1", host: "publisher.com", sourceUrl: "https://publisher.com/guide", targetUrl: "https://acme.fr/",
      verifiedAt: "2026-12-02T10:00:00.000Z", actor: "user-1", method: BACKLINK_VERIFICATION_METHOD,
    };
    const report = buildBacklinkHistory([day1, day2], own, rivals, [verification]);
    const hosts = report.cohorts[0].hosts;
    const publisher = hosts.find(h => h.host === "publisher.com")!;
    expect(publisher.points.every(p => p.kind === "confirmed-editorial")).toBe(true);
    expect(publisher.points[0].confirmedEditorial).toBe(1);
    expect(publisher.points[0].pairs[0].confirmed).toBe(true);
    const without = buildBacklinkHistory([day1, day2], own, rivals);
    expect(without.cohorts[0].hosts.find(h => h.host === "publisher.com")!.points[0].kind).toBe("page-evidence");
    // Host-only rows stay host-graph edges: never claimed editorial without a page pair.
    expect(without.cohorts[0].hosts.find(h => h.host === "guide.org")!.points[0].kind).toBe("host-graph-edge");
    expect(report.verifications).toHaveLength(1);
    expect(report.verifications[0].method).toBe(BACKLINK_VERIFICATION_METHOD);
  });
  it("keeps omitted dates unknown instead of proving absence", () => {
    const report = buildBacklinkHistory([day1, day2], own, rivals);
    const guide = report.cohorts[0].hosts.find(h => h.host === "guide.org")!;
    expect(guide.points.map(p => p.date)).toEqual(["2026-12-01", "2026-12-08"]);
    expect(guide.points[1].present).toBe(false);
    expect(guide.points[1].kind).toBeNull();
    expect(guide.omitted).toBe(1);
    expect(guide.linksToOwn).toBe(true);
  });
  it("builds gap analysis only from sample evidence, own-linked hosts excluded", () => {
    const report = buildBacklinkHistory([day1, day2, graph], own, rivals);
    const exportCohort = report.cohorts.find(c => c.source === "tenant-export")!;
    expect(exportCohort.gaps.map(g => g.domain)).toEqual(["blog.com"]);
    expect(exportCohort.gaps[0].competitors).toEqual(["rival.fr"]);
    expect(exportCohort.gaps[0].firstSeen).toBe("2026-12-01");
    expect(exportCohort.gaps[0].lastSeen).toBe("2026-12-08");
    expect(exportCohort.gaps[0].status).toBe("own-link-not-in-sample");
    const graphCohort = report.cohorts.find(c => c.source === "common-crawl-graph")!;
    expect(graphCohort.gaps.map(g => g.domain)).toEqual(["press.com"]);
    expect(graphCohort.dates[0].uniqueEdges).toBe(1);
  });
  it("is deterministic whatever the input order, with duplicate ids collapsed", () => {
    const first = buildBacklinkHistory([day2, day1, graph, day1], own, rivals);
    const second = buildBacklinkHistory([graph, day1, day2, day2], own, rivals);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first.cohorts.find(c => c.source === "tenant-export")!.snapshots).toBe(2);
  });
});

describe("backlink history — save route", () => {
  it("saves an authorized sample idempotently within the tenant scope", () => {
    const store = baseState();
    const deps = { readState: () => store, changeState: apply(store), now: () => "2026-12-01T12:00:00.000Z" };
    const body = { confirmed: true, sample: importSample() };
    const first = saveBacklinkSample(ctxOf("tenant-admin", body), deps);
    expect(first.reused).toBe(false);
    expect(store.freeBacklinkHistory).toHaveLength(1);
    expect(saveBacklinkSample(ctxOf("tenant-admin", body), deps)).toMatchObject({ id: first.id, reused: true });
    expect(store.freeBacklinkHistory).toHaveLength(1);
    expect(store.freeBacklinkHistory[0].storedAt).toBe("2026-12-01T12:00:00.000Z");
    expect(store.auditLog.map(e => e.action)).toEqual(["backlink-sample-saved"]);
  });
  it("refuses a changed sample under the same identity key", () => {
    const store = baseState();
    const deps = { readState: () => store, changeState: apply(store), now: () => "2026-12-01T12:00:00.000Z" };
    saveBacklinkSample(ctxOf("tenant-admin", { confirmed: true, sample: importSample() }), deps);
    const changed = importSample({ edges: [{ from: "other.com", to: "acme.fr", sourceUrl: "https://other.com/a", targetUrl: "https://acme.fr/b" }] });
    expect(() => saveBacklinkSample(ctxOf("tenant-admin", { confirmed: true, sample: changed }), deps)).toThrow("DECISION_CHANGED");
  });
  it("enforces the bounded snapshot capacity", () => {
    const store = baseState();
    const deps = { readState: () => store, changeState: apply(store), now: () => "2026-12-01T12:00:00.000Z" };
    for (let i = 0; i < BACKLINK_HISTORY_CAPACITY; i++) {
      saveBacklinkSample(ctxOf("tenant-admin", { confirmed: true, sample: importSample({ reference: "export-" + i }) }), deps);
    }
    expect(() => saveBacklinkSample(ctxOf("tenant-admin", { confirmed: true, sample: importSample({ reference: "overflow" }) }), deps)).toThrow("BACKLINK_HISTORY_CAPACITY");
  });
  it("requires an explicit confirmation and refuses unknown fields", () => {
    const store = baseState();
    const deps = { readState: () => store, changeState: apply(store) };
    expect(() => saveBacklinkSample(ctxOf("tenant-admin", { sample: importSample() }), deps)).toThrow("CONFIRMATION_REQUIRED");
    expect(() => saveBacklinkSample(ctxOf("tenant-admin", { confirmed: true, sample: importSample(), extra: 1 }), deps)).toThrow("UNKNOWN_BACKLINK_HISTORY_FIELD");
  });
});

describe("backlink history — bounded authorized verification", () => {
  const saved: BacklinkSnapshot = { ...snapshotOf(analyseBacklinks(importSample({
    edges: [
      { from: "publisher.com", to: "acme.fr", sourceUrl: "https://publisher.com/guide", targetUrl: "https://acme.fr/" },
      { from: "blog.com", to: "rival.fr", sourceUrl: "https://blog.com/a", targetUrl: "https://rival.fr/x" },
    ],
  }), own, rivals)), id: "a".repeat(64) };
  const graphSaved: BacklinkSnapshot = { ...snapshotOf(analyseBacklinks(importSample({
    source: "common-crawl-graph", reference: "cc-2026-11", edges: [{ from: "press.com", to: "acme.fr" }],
  }), own, rivals)), id: "b".repeat(64) };
  const state = () => ({ ...baseState(), freeBacklinkHistory: [saved, graphSaved] });
  const pair = { confirmed: true, sampleId: saved.id, sourceUrl: "https://publisher.com/guide", targetUrl: "https://acme.fr/" };

  it("records one human-attested verification per observed page pair", () => {
    const store = state();
    const deps = { readState: () => store, changeState: apply(store), now: () => "2026-12-02T08:00:00.000Z" };
    const first = verifyBacklinkLink(ctxOf("tenant-admin", pair), deps);
    expect(first.reused).toBe(false);
    expect(store.backlinkVerifications).toHaveLength(1);
    expect(store.backlinkVerifications[0]).toMatchObject({ host: "publisher.com", actor: "user-1", method: BACKLINK_VERIFICATION_METHOD, verifiedAt: "2026-12-02T08:00:00.000Z" });
    expect(verifyBacklinkLink(ctxOf("tenant-admin", pair), deps).reused).toBe(true);
    expect(store.backlinkVerifications).toHaveLength(1);
  });
  it("cannot confirm a host-graph edge or a competitor-directed pair", () => {
    const store = state();
    const deps = { readState: () => store, changeState: apply(store) };
    expect(() => verifyBacklinkLink(ctxOf("tenant-admin", {
      confirmed: true, sampleId: graphSaved.id, sourceUrl: "https://press.com/a", targetUrl: "https://acme.fr/b",
    }), deps)).toThrow("BACKLINK_VERIFICATION_NEEDS_PAGE_EVIDENCE");
    expect(() => verifyBacklinkLink(ctxOf("tenant-admin", {
      confirmed: true, sampleId: saved.id, sourceUrl: "https://blog.com/a", targetUrl: "https://rival.fr/x",
    }), deps)).toThrow("BACKLINK_VERIFICATION_TARGET_NOT_OWN");
    expect(() => verifyBacklinkLink(ctxOf("tenant-admin", {
      confirmed: true, sampleId: saved.id, sourceUrl: "https://publisher.com/missing", targetUrl: "https://acme.fr/",
    }), deps)).toThrow("BACKLINK_VERIFICATION_NEEDS_PAGE_EVIDENCE");
  });
  it("refuses an unknown sample, an out-of-scope snapshot and an invalid URL", () => {
    const store = state();
    const deps = { readState: () => store, changeState: apply(store) };
    expect(() => verifyBacklinkLink(ctxOf("tenant-admin", { ...pair, sampleId: "f".repeat(64) }), deps)).toThrow("BACKLINK_SAMPLE_NOT_FOUND");
    const otherScope: BacklinkSnapshot = { ...snapshotOf(saved.sample, "not-my-scope"), id: "c".repeat(64) };
    const store2 = { ...baseState(), freeBacklinkHistory: [otherScope] };
    expect(() => verifyBacklinkLink(ctxOf("tenant-admin", { ...pair, sampleId: otherScope.id }), { readState: () => store2, changeState: apply(store2) })).toThrow("BACKLINK_SAMPLE_NOT_FOUND");
    expect(() => verifyBacklinkLink(ctxOf("tenant-admin", { ...pair, sourceUrl: "ftp://publisher.com/guide" }), deps)).toThrow("INVALID_BACKLINK_VERIFICATION");
    expect(() => verifyBacklinkLink(ctxOf("tenant-admin", { ...pair, sampleId: "short" }), deps)).toThrow("INVALID_BACKLINK_REQUEST");
  });
  it("enforces the bounded verification capacity", () => {
    const store = state();
    store.backlinkVerifications = Array.from({ length: BACKLINK_VERIFICATION_CAPACITY }, (_, i) => ({
      id: "v" + i, host: "h" + i + ".com", sourceUrl: "https://h" + i + ".com/a", targetUrl: "https://acme.fr/",
      verifiedAt: "2026-12-02T08:00:00.000Z", actor: "user-1", method: BACKLINK_VERIFICATION_METHOD,
    }));
    const deps = { readState: () => store, changeState: apply(store) };
    expect(() => verifyBacklinkLink(ctxOf("tenant-admin", pair), deps)).toThrow("BACKLINK_VERIFICATION_CAPACITY");
  });
});

describe("backlink history — CRM prospect drafts", () => {
  const gapSample = snapshotOf(analyseBacklinks(importSample({
    edges: [{ from: "blog.com", to: "rival.fr", sourceUrl: "https://blog.com/a", targetUrl: "https://rival.fr/x" }],
  }), own, rivals));
  const state = () => ({ ...baseState(), freeBacklinkHistory: [gapSample] });

  it("creates an evidence-backed local draft and stays idempotent", () => {
    const store = state();
    const deps = { readState: () => store, changeState: apply(store), now: () => "2026-12-02T09:00:00.000Z" };
    const first = createProspectDraft(ctxOf("tenant-admin", { confirmed: true, domain: "blog.com" }), deps);
    expect(first).toMatchObject({ status: "draft", reused: false });
    expect(store.backlinkProspectDrafts).toHaveLength(1);
    const draft = store.backlinkProspectDrafts[0];
    expect(draft.competitors).toEqual(["rival.fr"]);
    expect(draft.firstSeen).toBe("2026-12-01");
    expect(draft.rationale).toContain("Aucune prospection automatisée");
    expect(draft.rationale).toContain("pas une preuve d'absence");
    expect(createProspectDraft(ctxOf("tenant-admin", { confirmed: true, domain: "blog.com" }), deps).reused).toBe(true);
    expect(store.backlinkProspectDrafts).toHaveLength(1);
  });
  it("refuses a domain that is no gap host in the saved samples", () => {
    const store = state();
    const deps = { readState: () => store, changeState: apply(store) };
    expect(() => createProspectDraft(ctxOf("tenant-admin", { confirmed: true, domain: "unknown.com" }), deps)).toThrow("BACKLINK_PROSPECT_NOT_IN_SAMPLE");
    const ownLinked = snapshotOf(analyseBacklinks(importSample({
      edges: [{ from: "publisher.com", to: "acme.fr", sourceUrl: "https://publisher.com/guide", targetUrl: "https://acme.fr/" }],
    }), own, rivals));
    const store2 = { ...baseState(), freeBacklinkHistory: [ownLinked] };
    const deps2 = { readState: () => store2, changeState: apply(store2) };
    expect(() => createProspectDraft(ctxOf("tenant-admin", { confirmed: true, domain: "publisher.com" }), deps2)).toThrow("BACKLINK_PROSPECT_NOT_IN_SAMPLE");
  });
  it("materializes the draft into a local CRM record once, with no outreach", () => {
    const store = state();
    const created: Array<{ key: string; label: string; externalUrl: string }> = [];
    const deps = {
      readState: () => store, changeState: apply(store), now: () => "2026-12-02T09:00:00.000Z",
      crmCreate: (_principal: unknown, key: string, input: { label: string; externalUrl: string }) => {
        created.push({ key, label: input.label, externalUrl: input.externalUrl });
        return { profileId: "profile-1" };
      },
    };
    createProspectDraft(ctxOf("tenant-admin", { confirmed: true, domain: "blog.com" }), deps);
    const draftId = store.backlinkProspectDrafts[0].id;
    const record = createProspectRecord(ctxOf("tenant-admin", { confirmed: true, draftId }), deps);
    expect(record).toMatchObject({ status: "created", profileId: "profile-1", reused: false });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ label: "SEO prospect: blog.com", externalUrl: "https://blog.com/" });
    expect(store.backlinkProspectDrafts[0].status).toBe("created");
    expect(createProspectRecord(ctxOf("tenant-admin", { confirmed: true, draftId }), deps)).toMatchObject({ reused: true, profileId: "profile-1" });
    expect(created).toHaveLength(1);
    expect(() => createProspectRecord(ctxOf("tenant-admin", { confirmed: true, draftId: "f".repeat(64) }), deps)).toThrow("BACKLINK_DRAFT_NOT_FOUND");
  });
  it("enforces the bounded draft capacity", () => {
    const store = state();
    store.backlinkProspectDrafts = Array.from({ length: BACKLINK_DRAFT_CAPACITY }, (_, i) => ({
      id: "d" + i, domain: "h" + i + ".com", scope, createdAt: "2026-12-02T09:00:00.000Z", actor: "user-1",
      competitors: ["rival.fr"], firstSeen: "2026-12-01", lastSeen: "2026-12-01", sources: ["tenant-export"],
      evidence: [], rationale: "r", status: "draft",
    }));
    const deps = { readState: () => store, changeState: apply(store) };
    expect(() => createProspectDraft(ctxOf("tenant-admin", { confirmed: true, domain: "blog.com" }), deps)).toThrow("BACKLINK_DRAFT_CAPACITY");
  });
});

describe("backlink history — read route", () => {
  const inScope = snapshotOf(analyseBacklinks(importSample(), own, rivals));
  const otherScope = snapshotOf(analyseBacklinks(importSample({ reference: "other" }), own, rivals), "not-my-scope");
  const store = { ...baseState(), freeBacklinkHistory: [inScope, otherScope] };

  it("serves the matched cohorts to a member and scopes to the tenant's own snapshots", () => {
    const report = backlinkHistory(ctxOf("member", {}), { readState: () => store });
    expect(report.matchedCohorts).toBe(1);
    expect(report.cohorts[0].snapshots).toBe(1);
    expect(report.cohorts[0].hosts[0].points[0].pairs[0].sourceUrl).toBe("https://publisher.com/guide");
    expect(report.drafts).toEqual([]);
  });
  it("refuses unknown filter fields on the route as well", () => {
    expect(() => backlinkHistory(ctxOf("member", { engine: "google" }), { readState: () => store })).toThrow("UNKNOWN_BACKLINK_HISTORY_FIELD");
  });
  it("refuses a request without tenant membership", async () => {
    const ctx = { url: "", body: {}, user: { sub: "user-1", preferred_username: "user-1", realm_access: { roles: [] } }, tenancy: { tenant, memberships: [] } } as unknown as HandlerContext;
    await expect(Promise.resolve().then(() => backlinkHistory(ctx, { readState: () => store }))).rejects.toThrow();
  });
});
