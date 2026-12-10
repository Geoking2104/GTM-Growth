import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { addKeywordsToSet, createKeywordSet, type KeywordSet } from "../src/console/keyword-sets-store.js";
import { keywordSetRoutes } from "../src/console/keyword-sets.js";
import {
  TOPIC_EDGES_MAX,
  TOPIC_GRAPH_VERSION,
  TOPIC_NODES_MAX,
  buildTopicGraph,
  type ObservedQueryPage,
} from "../src/console/topic-graph.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "topicgraph-"));
afterEach(() => { closeOpsStores(); vi.unstubAllEnvs(); });

const setOf = (keywords: string[]): KeywordSet => {
  const meta = { id: "s1", name: "Offre CRM", site: null, createdAt: "2026-12-01T10:00:00.000Z", updatedAt: "2026-12-01T10:00:00.000Z" };
  const items = keywords.map((keyword, index) => ({
    keyword, norm: keyword.toLowerCase(), source: "manual", sourceRef: null,
    addedAt: `2026-12-0${(index % 9) + 1}T10:00:00.000Z`,
  }));
  return { ...meta, items };
};

const rows = (entries: Array<[string, string, number, number, number | null]>): ObservedQueryPage[] =>
  entries.map(([query, page, impressions, clicks, position]) => ({ query, page, impressions, clicks, position }));

const KEYWORDS = ["CRM pour PME", "logiciel CRM PME", "meilleur CRM comparatif"];

const OBSERVED = rows([
  ["CRM pour PME", "https://acme.fr/crm", 120, 5, 8.2],
  ["CRM pour PME", "https://acme.fr/crm-pme", 40, 1, 15],
]);

describe("topic graph (G01.03)", () => {
  it("pins the method version and reuses the versioned G01.02 building blocks", () => {
    const report = buildTopicGraph(setOf(KEYWORDS), { observed: OBSERVED });
    expect(report.method).toBe(TOPIC_GRAPH_VERSION);
    expect(report.method).toBe("topic-graph-cooccurrence-v1");
    expect(report.clusterMethod).toBe("complete-link-jaccard-v1");
    expect(report.intentRulesVersion).toBe("intent-rules-fr-en-v1");
    expect(report.threshold).toBe(0.5);
  });

  it("builds nodes and edges from the corpus and labels observed-query edges", () => {
    const report = buildTopicGraph(setOf(KEYWORDS), { observed: OBSERVED });
    // stopwords ("pour") never become topics; "crm" appears in every keyword
    expect(report.nodes).toContainEqual({ token: "crm", keywords: 3 });
    expect(report.nodes.some((node) => node.token === "pour")).toBe(false);
    // "crm" + "pme" co-occur in two saved keywords and in one observed query
    expect(report.edges).toContainEqual({ a: "crm", b: "pme", weight: 3, basis: "observed-query" });
    // an edge from the corpus only, never observed
    expect(report.edges).toContainEqual({ a: "comparatif", b: "meilleur", weight: 1, basis: "corpus" });
    expect(report.observed).toMatchObject({ provided: true, rows: 2 });
  });

  it("is byte-identical across runs and independent of input order", () => {
    const straight = buildTopicGraph(setOf(KEYWORDS), { observed: OBSERVED });
    expect(buildTopicGraph(setOf(KEYWORDS), { observed: OBSERVED })).toEqual(straight);
    expect(buildTopicGraph(setOf([...KEYWORDS].reverse()), { observed: [...OBSERVED].reverse() })).toEqual(straight);
  });

  it("maps queries to pages with an explicit basis and aggregates per page", () => {
    const report = buildTopicGraph(setOf(KEYWORDS), { observed: OBSERVED });
    const cluster = report.clusters.find((entry) => entry.keywords.some((keyword) => keyword.keyword === "CRM pour PME"));
    const observedKeyword = cluster?.keywords.find((keyword) => keyword.keyword === "CRM pour PME");
    expect(observedKeyword?.mappings).toEqual([
      { page: "https://acme.fr/crm", basis: "observed", impressions: 120, clicks: 5, position: 8.2, via: [] },
      { page: "https://acme.fr/crm-pme", basis: "observed", impressions: 40, clicks: 1, position: 15, via: [] },
    ]);
    // same cluster, never observed itself: labeled inference, with the supporting keywords
    const inferred = cluster?.keywords.find((keyword) => keyword.keyword === "logiciel CRM PME");
    expect(inferred?.mappings.every((mapping) => mapping.basis === "inferred-cluster")).toBe(true);
    expect(inferred?.mappings.every((mapping) => mapping.via.includes("CRM pour PME"))).toBe(true);
    // other cluster, no observation anywhere in it: no mapping at all
    const other = report.clusters.find((entry) => entry.label === "meilleur CRM comparatif");
    expect(other?.keywords[0].mappings).toHaveLength(0);
  });

  it("keeps reviewer corrections: pin adds, dismiss removes, dismiss unpins", () => {
    const pinned = buildTopicGraph(setOf(KEYWORDS), {
      observed: OBSERVED,
      corrections: [{ norm: "meilleur crm comparatif", page: "https://acme.fr/comparatif", kind: "pin" }],
    });
    const pinnedCluster = pinned.clusters.find((entry) => entry.label === "meilleur CRM comparatif");
    expect(pinnedCluster?.keywords[0].mappings).toContainEqual({ page: "https://acme.fr/comparatif", basis: "pinned", impressions: 0, clicks: 0, position: null, via: [] });
    expect(pinned.corrections).toEqual([{ norm: "meilleur crm comparatif", page: "https://acme.fr/comparatif", kind: "pin" }]);

    const dismissed = buildTopicGraph(setOf(KEYWORDS), {
      observed: OBSERVED,
      corrections: [{ norm: "crm pour pme", page: "https://acme.fr/crm-pme", kind: "dismiss" }],
    });
    const dismissedCluster = dismissed.clusters.find((entry) => entry.keywords.some((keyword) => keyword.keyword === "CRM pour PME"));
    const kept = dismissedCluster?.keywords.find((keyword) => keyword.keyword === "CRM pour PME")?.mappings ?? [];
    expect(kept.some((mapping) => mapping.page === "https://acme.fr/crm-pme")).toBe(false);
    expect(kept.some((mapping) => mapping.page === "https://acme.fr/crm" && mapping.basis === "observed")).toBe(true);

    // latest correction wins: dismissing a pinned page unpins it
    const unpinned = buildTopicGraph(setOf(KEYWORDS), {
      corrections: [
        { norm: "meilleur crm comparatif", page: "https://acme.fr/comparatif", kind: "pin" },
        { norm: "meilleur crm comparatif", page: "https://acme.fr/comparatif", kind: "dismiss" },
      ],
    });
    const unpinnedCluster = unpinned.clusters.find((entry) => entry.label === "meilleur CRM comparatif");
    expect(unpinnedCluster?.keywords[0].mappings).toHaveLength(0);

    // corrections on keywords outside the set are ignored
    expect(unpinned.corrections).toEqual([{ norm: "meilleur crm comparatif", page: "https://acme.fr/comparatif", kind: "dismiss" }]);
  });

  it("reports gaps with their evidence: none-provided versus observed-absent", () => {
    const withoutObservations = buildTopicGraph(setOf(KEYWORDS));
    expect(withoutObservations.gaps.every((gap) => gap.evidence === "none-provided")).toBe(true);
    expect(withoutObservations.observed).toMatchObject({ provided: false, rows: 0 });

    const withObservations = buildTopicGraph(setOf(KEYWORDS), { observed: OBSERVED });
    // the observed cluster is not a gap; the comparison cluster is
    expect(withObservations.gaps).toHaveLength(1);
    expect(withObservations.gaps[0]).toMatchObject({ label: "meilleur CRM comparatif", evidence: "observed-absent" });

    const pinnedGap = buildTopicGraph(setOf(KEYWORDS), {
      observed: OBSERVED,
      corrections: [{ norm: "meilleur crm comparatif", page: "https://acme.fr/comparatif", kind: "pin" }],
    });
    expect(pinnedGap.gaps).toHaveLength(0);
  });

  it("reports cannibalisation only when two or more pages are actually observed", () => {
    const report = buildTopicGraph(setOf(KEYWORDS), { observed: OBSERVED });
    expect(report.cannibalisation).toHaveLength(1);
    expect(report.cannibalisation[0]).toMatchObject({ label: "CRM pour PME" });
    expect(report.cannibalisation[0].pages).toEqual([
      { page: "https://acme.fr/crm", keywords: 1, impressions: 120, clicks: 5 },
      { page: "https://acme.fr/crm-pme", keywords: 1, impressions: 40, clicks: 1 },
    ]);
    // a reviewer dismissing one page dissolves the candidate
    const dismissed = buildTopicGraph(setOf(KEYWORDS), {
      observed: OBSERVED,
      corrections: [{ norm: "crm pour pme", page: "https://acme.fr/crm-pme", kind: "dismiss" }],
    });
    expect(dismissed.cannibalisation).toHaveLength(0);
    // with no observations at all there is no cannibalisation claim
    expect(buildTopicGraph(setOf(KEYWORDS)).cannibalisation).toHaveLength(0);
  });

  it("ignores observed rows that match no saved keyword", () => {
    const report = buildTopicGraph(setOf(KEYWORDS), {
      observed: rows([["logiciel de gestion", "https://acme.fr/gestion", 500, 10, 3]]),
    });
    expect(report.observed).toMatchObject({ provided: true, rows: 0 });
    expect(report.gaps.every((gap) => gap.evidence === "observed-absent")).toBe(true);
  });

  it("caps nodes and edges deterministically and reports the uncapped totals", () => {
    const many = Array.from({ length: 15 }, (_, i) => Array.from({ length: 15 }, (_, j) => `sujet${i}x${j}`).join(" "));
    const report = buildTopicGraph(setOf(many));
    expect(report.nodes).toHaveLength(TOPIC_NODES_MAX);
    expect(report.totals.nodes).toBe(225);
    expect(report.edges).toHaveLength(TOPIC_EDGES_MAX);
    expect(report.totals.edges).toBe(15 * (15 * 14 / 2));
  });
});

describe("topic graph route and reviewer corrections (G01.03)", () => {
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: ["sc-domain:acme.fr"] } },
    ...extra,
  }) as unknown as HandlerContext;

  const routes = (deps: { searchQueryPages?: (body: Record<string, unknown>) => Promise<unknown> } = {}) =>
    keywordSetRoutes(deps).reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

  const seeded = async () => {
    process.env.OPS_STORE_PATH = dir();
    const map = routes();
    const created = await map.get("/keyword-sets/create")!.handler(ctx({ body: { name: "Offre CRM" } })) as { set: { id: string } };
    await map.get("/keyword-sets/add")!.handler(ctx({ body: { id: created.set.id, source: "manual", keywords: KEYWORDS } }));
    return created.set.id;
  };

  it("reads as a member without observations (no write), with guards", async () => {
    const id = await seeded();
    const map = routes();
    expect(map.get("/keyword-sets/graph")?.adminOnly).toBeFalsy();
    const answer = await map.get("/keyword-sets/graph")!.handler(ctx({ body: { id } })) as {
      method: string; observed: { provided: boolean }; gaps: Array<{ evidence: string }>; note: string; corrections: unknown[];
    };
    expect(answer.method).toBe("topic-graph-cooccurrence-v1");
    expect(answer.observed.provided).toBe(false);
    expect(answer.gaps.every((gap) => gap.evidence === "none-provided")).toBe(true);
    expect(answer.corrections).toEqual([]);
    expect(answer.note).toContain("hypothèses");
    await expect(map.get("/keyword-sets/graph")!.handler(ctx({ body: {} }))).rejects.toThrow(/id requis/);
    await expect(map.get("/keyword-sets/graph")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/introuvable/);
    await expect(map.get("/keyword-sets/graph")!.handler(ctx({ tenancy: { tenant: null }, body: { id: "x" } }))).rejects.toThrow(/tenant/);
  });

  it("pairs first-party observations, refuses foreign properties and passes problems through", async () => {
    const id = await seeded();
    const gsc = vi.fn(async () => ({
      period: { start: "2026-11-12", end: "2026-12-10" },
      rows: [
        { query: "CRM pour PME", page: "https://acme.fr/crm", clicks: 5, impressions: 120, position: 8.2 },
        { query: "CRM pour PME", page: "https://acme.fr/crm-pme", clicks: 1, impressions: 40, position: 15 },
      ],
    }));
    const map = routes({ searchQueryPages: gsc as unknown as () => Promise<unknown> });
    const answer = await map.get("/keyword-sets/graph")!.handler(ctx({ body: { id, property: "sc-domain:acme.fr", days: 28 } })) as {
      observed: { provided: boolean; property: string; period: { start: string; end: string }; rows: number };
      cannibalisation: Array<{ pages: unknown[] }>;
      gaps: Array<{ evidence: string }>;
    };
    expect(answer.observed).toMatchObject({ provided: true, property: "sc-domain:acme.fr", period: { start: "2026-11-12", end: "2026-12-10" }, rows: 2 });
    expect(answer.cannibalisation).toHaveLength(1);
    expect(answer.gaps).toHaveLength(1);

    await expect(map.get("/keyword-sets/graph")!.handler(ctx({ body: { id, property: "sc-domain:other.fr" } }))).rejects.toThrow(/périmètre/);

    const problem = { problem: { state: "not-configured", message: "Aucune propriété Search Console configurée." } };
    const failing = routes({ searchQueryPages: vi.fn(async () => problem) as unknown as () => Promise<unknown> });
    await expect(failing.get("/keyword-sets/graph")!.handler(ctx({ body: { id, property: "sc-domain:acme.fr" } }))).resolves.toEqual(problem);
  });

  it("keeps reviewer pin, dismiss and reset as administrator-only writes", async () => {
    const id = await seeded();
    const map = routes();
    expect(map.get("/keyword-sets/map/pin")?.adminOnly).toBe(true);
    expect(map.get("/keyword-sets/map/dismiss")?.adminOnly).toBe(true);
    expect(map.get("/keyword-sets/map/reset")?.adminOnly).toBe(true);

    const pinned = await map.get("/keyword-sets/map/pin")!.handler(ctx({ body: { id, keyword: "meilleur CRM comparatif", page: "https://acme.fr/comparatif" } })) as { pinned: boolean };
    expect(pinned.pinned).toBe(true);

    const graph = await map.get("/keyword-sets/graph")!.handler(ctx({ body: { id } })) as {
      corrections: Array<{ norm: string; page: string; kind: string }>;
      gaps: Array<{ label: string }>;
    };
    expect(graph.corrections).toEqual([{ norm: "meilleur crm comparatif", page: "https://acme.fr/comparatif", kind: "pin" }]);
    // the pinned cluster left the gaps; the unpinned cluster remains one
    expect(graph.gaps).toHaveLength(1);
    expect(graph.gaps[0]).toMatchObject({ label: "CRM pour PME" });

    await expect(map.get("/keyword-sets/map/pin")!.handler(ctx({ body: { id, keyword: "CRM pour PME", page: "https://other.fr/crm" } }))).rejects.toThrow(/périmètre/);
    await expect(map.get("/keyword-sets/map/pin")!.handler(ctx({ body: { id, keyword: "absent", page: "https://acme.fr/crm" } }))).rejects.toThrow(/introuvable/);
    await expect(map.get("/keyword-sets/map/pin")!.handler(ctx({ body: { id } }))).rejects.toThrow(/requis/);

    const dismissed = await map.get("/keyword-sets/map/dismiss")!.handler(ctx({ body: { id, keyword: "meilleur CRM comparatif", page: "https://acme.fr/comparatif" } })) as { dismissed: boolean };
    expect(dismissed.dismissed).toBe(true);
    await expect(map.get("/keyword-sets/map/dismiss")!.handler(ctx({ body: { id, keyword: "CRM pour PME", page: "not a url" } }))).rejects.toThrow(/invalide/);

    const cleared = await map.get("/keyword-sets/map/reset")!.handler(ctx({ body: { id, keyword: "meilleur CRM comparatif" } })) as { cleared: number };
    expect(cleared.cleared).toBe(1);
    const afterReset = await map.get("/keyword-sets/graph")!.handler(ctx({ body: { id } })) as { corrections: unknown[] };
    expect(afterReset.corrections).toEqual([]);
  });

  it("keeps corrections tenant-scoped and starts new sets empty", async () => {
    const id = await seeded();
    const map = routes();
    await map.get("/keyword-sets/map/pin")!.handler(ctx({ body: { id, keyword: "CRM pour PME", page: "https://acme.fr/crm" } }));
    // tenant isolation: another tenant cannot read the first tenant's set or its corrections
    const otherCtx = { url: "", body: { id }, tenancy: { tenant: { id: "otherco", domains: ["other.fr"], gscProperties: [] } } } as unknown as HandlerContext;
    await expect(map.get("/keyword-sets/graph")!.handler(otherCtx)).rejects.toThrow(/introuvable/);
    // deleting the set removes its corrections; a new set starts empty
    await map.get("/keyword-sets/delete")!.handler(ctx({ body: { id } }));
    const recreated = await map.get("/keyword-sets/create")!.handler(ctx({ body: { name: "Offre CRM" } })) as { set: { id: string } };
    const answer = await map.get("/keyword-sets/graph")!.handler(ctx({ body: { id: recreated.set.id } })) as { corrections: unknown[] };
    expect(answer.corrections).toEqual([]);
  });

  it("bounds the corrections per set", async () => {
    process.env.OPS_STORE_PATH = dir();
    const map = routes();
    const created = await map.get("/keyword-sets/create")!.handler(ctx({ body: { name: "Bornes" } })) as { set: { id: string } };
    const id = created.set.id;
    const keywords = Array.from({ length: 60 }, (_, i) => `sujet ${i}`);
    await map.get("/keyword-sets/add")!.handler(ctx({ body: { id, source: "manual", keywords } }));
    for (let i = 0; i < 60; i++) {
      await map.get("/keyword-sets/map/pin")!.handler(ctx({ body: { id, keyword: `sujet ${i}`, page: `https://acme.fr/p${i}` } }));
    }
    // 60 corrections stored; each keyword can also dismiss a second page, but the cap is 100
    for (let i = 0; i < 40; i++) {
      await map.get("/keyword-sets/map/dismiss")!.handler(ctx({ body: { id, keyword: `sujet ${i}`, page: `https://acme.fr/q${i}` } }));
    }
    await expect(map.get("/keyword-sets/map/pin")!.handler(ctx({ body: { id, keyword: "sujet 59", page: "https://acme.fr/one-more" } }))).rejects.toThrow(/Limite de 100/);
    // updating an existing correction never hits the cap
    const again = await map.get("/keyword-sets/map/pin")!.handler(ctx({ body: { id, keyword: "sujet 0", page: "https://acme.fr/p0" } })) as { pinned: boolean };
    expect(again.pinned).toBe(true);
  });
});
