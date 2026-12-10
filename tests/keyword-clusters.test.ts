import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { addKeywordsToSet, createKeywordSet, type KeywordSet } from "../src/console/keyword-sets-store.js";
import { keywordSetRoutes } from "../src/console/keyword-sets.js";
import {
  CLUSTER_METHOD,
  INTENT_PRIORITY,
  INTENT_RULES_VERSION,
  classifyIntent,
  clusterKeywordSet,
} from "../src/console/keyword-clusters.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "kwclusters-"));
afterEach(() => { closeOpsStores(); vi.unstubAllEnvs(); });

const setOf = (keywords: string[], source = "manual"): KeywordSet => {
  const meta = { id: "s1", name: "Offre CRM", site: null, createdAt: "2026-12-01T10:00:00.000Z", updatedAt: "2026-12-01T10:00:00.000Z" };
  const items = keywords.map((keyword, index) => ({
    keyword, norm: keyword.toLowerCase(), source, sourceRef: null,
    addedAt: `2026-12-0${(index % 9) + 1}T10:00:00.000Z`,
  }));
  return { ...meta, items };
};

describe("intent segmentation (G01.02)", () => {
  it("classifies the four intents from bilingual signals and reports every matched signal", () => {
    expect(classifyIntent("Avis meilleur CRM pour PME")).toMatchObject({ intent: "comparison" });
    expect(classifyIntent("Avis meilleur CRM pour PME").matched.comparison).toEqual(["avis", "meilleur"]);
    expect(classifyIntent("best crm software review")).toMatchObject({ intent: "comparison" });
    expect(classifyIntent("tarif crm abonnement")).toMatchObject({ intent: "transactional" });
    expect(classifyIntent("crm price and buy online")).toMatchObject({ intent: "transactional" });
    expect(classifyIntent("connexion espace client")).toMatchObject({ intent: "navigational" });
    expect(classifyIntent("télécharger l’application mobile")).toMatchObject({ intent: "navigational" });
    expect(classifyIntent("comment installer google tag manager")).toMatchObject({ intent: "discovery" });
    expect(classifyIntent("what is a crm system")).toMatchObject({ intent: "discovery" });
  });

  it("leaves plain research keywords uncertain instead of guessing", () => {
    expect(classifyIntent("crm pour pme")).toEqual({ intent: "uncertain", matched: {} });
    expect(classifyIntent("logiciel de gestion")).toEqual({ intent: "uncertain", matched: {} });
  });

  it("resolves multi-intent keywords with the fixed, documented priority", () => {
    const both = classifyIntent("meilleur prix crm");
    expect(both.intent).toBe("transactional");
    expect(both.matched.comparison).toEqual(["meilleur"]);
    expect(both.matched.transactional).toEqual(["prix"]);
    expect(classifyIntent("meilleur crm")).toMatchObject({ intent: "comparison" });
  });

  it("pins the rule version and the priority order so results stay reproducible", () => {
    expect(INTENT_RULES_VERSION).toBe("intent-rules-fr-en-v1");
    expect(INTENT_PRIORITY).toEqual(["navigational", "transactional", "comparison", "discovery"]);
  });
});

describe("deterministic clustering (G01.02)", () => {
  const KEYWORDS = [
    "CRM pour PME",
    "logiciel CRM PME",
    "essai gratuit CRM",
    "meilleur CRM comparatif",
    "comment installer un CRM",
  ];

  it("clusters on token overlap with a pinned method and full coverage", () => {
    const report = clusterKeywordSet(setOf(KEYWORDS));
    expect(report.method).toBe(CLUSTER_METHOD);
    expect(report.method).toBe("complete-link-jaccard-v1");
    expect(report.intentRulesVersion).toBe(INTENT_RULES_VERSION);
    expect(report.threshold).toBe(0.5);
    // every keyword appears in exactly one cluster
    const seen = report.clusters.flatMap((cluster) => cluster.keywords.map((item) => item.keyword));
    expect([...seen].sort()).toEqual([...KEYWORDS].sort());
    expect(report.clusters.length).toBeGreaterThan(1);
    // "CRM pour PME" and "logiciel CRM PME" share their significant tokens and cluster together
    const pme = report.clusters.find((cluster) => cluster.keywords.some((item) => item.keyword === "CRM pour PME"));
    expect(pme?.keywords.map((item) => item.keyword)).toEqual(["CRM pour PME", "logiciel CRM PME"]);
    expect(pme?.dominantIntent).toBe("uncertain");
  });

  it("is byte-identical across runs and independent of input order", () => {
    const straight = clusterKeywordSet(setOf(KEYWORDS));
    const again = clusterKeywordSet(setOf(KEYWORDS));
    expect(again).toEqual(straight);
    const shuffled = clusterKeywordSet(setOf([...KEYWORDS].reverse()));
    expect(shuffled).toEqual(straight);
  });

  it("merges stopword-only differences at a high threshold and splits at a low one", () => {
    const near = setOf(["crm pme", "CRM pour PME"]);
    expect(clusterKeywordSet(near, { threshold: 0.9 }).clusters).toHaveLength(1);
    const far = setOf(["crm pme", "logiciel de gestion"]);
    expect(clusterKeywordSet(far, { threshold: 0.3 }).clusters).toHaveLength(2);
  });

  it("bounds the threshold even when called out of range", () => {
    const report = clusterKeywordSet(setOf(["crm pme", "logiciel de gestion"]), { threshold: 5 });
    expect(report.threshold).toBe(0.9);
  });

  it("segments each cluster with an intent histogram and a priority-resolved dominant intent", () => {
    const report = clusterKeywordSet(setOf([
      "meilleur CRM comparatif",
      "comparatif CRM PME",
      "comment installer un CRM",
      "comment installer CRM",
    ]));
    const comparison = report.clusters.find((cluster) => cluster.keywords.some((item) => item.keyword === "meilleur CRM comparatif"));
    expect(comparison?.intents).toEqual({ comparison: 2 });
    expect(comparison?.dominantIntent).toBe("comparison");
    expect(comparison?.keywords[0].signals.length).toBeGreaterThan(0);
    const discovery = report.clusters.find((cluster) => cluster.keywords.some((item) => item.keyword === "comment installer un CRM"));
    expect(discovery?.dominantIntent).toBe("discovery");
    expect(discovery?.intents).toEqual({ discovery: 2 });
  });

  it("orders clusters by size then label, deterministically", () => {
    const report = clusterKeywordSet(setOf(["crm pme", "logiciel de gestion", "essai gratuit crm"]));
    expect(report.clusters.map((cluster) => cluster.keywords.length)).toEqual([...report.clusters].map((c) => c.keywords.length).sort((a, b) => b - a));
    const singles = report.clusters.filter((cluster) => cluster.keywords.length === report.clusters[0].keywords.length);
    expect(singles.map((cluster) => cluster.label)).toEqual([...singles.map((cluster) => cluster.label)].sort((a, b) => a.localeCompare(b)));
  });
});

describe("keyword set cluster route (G01.02)", () => {
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: [] } },
    ...extra,
  }) as unknown as HandlerContext;

  const routes = () => keywordSetRoutes()
    .reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

  it("reads as a member (no write) and answers with the versioned method", async () => {
    process.env.OPS_STORE_PATH = dir();
    const map = routes();
    expect(map.get("/keyword-sets/clusters")?.adminOnly).toBeFalsy();
    const created = await map.get("/keyword-sets/create")!.handler(ctx({ body: { name: "Offre CRM" } })) as { set: { id: string } };
    await map.get("/keyword-sets/add")!.handler(ctx({ body: { id: created.set.id, source: "manual", keywords: ["crm pme", "logiciel crm pme", "meilleur crm comparatif"] } }));
    const answer = await map.get("/keyword-sets/clusters")!.handler(ctx({ body: { id: created.set.id } })) as {
      set: { keywords: number };
      method: string;
      threshold: number;
      intentRulesVersion: string;
      clusters: Array<{ keywords: unknown[] }>;
      note: string;
    };
    expect(answer.set.keywords).toBe(3);
    expect(answer.method).toBe("complete-link-jaccard-v1");
    expect(answer.threshold).toBe(0.5);
    expect(answer.intentRulesVersion).toBe("intent-rules-fr-en-v1");
    expect(answer.clusters.reduce((total, cluster) => total + cluster.keywords.length, 0)).toBe(3);
    expect(answer.note).toContain("hypothèses");
  });

  it("requires the tenant and an existing set", async () => {
    process.env.OPS_STORE_PATH = dir();
    const map = routes();
    await expect(map.get("/keyword-sets/clusters")!.handler(ctx({ body: {} }))).rejects.toThrow(/id requis/);
    await expect(map.get("/keyword-sets/clusters")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/introuvable/);
    await expect(map.get("/keyword-sets/clusters")!.handler(ctx({ tenancy: { tenant: null }, body: { id: "x" } }))).rejects.toThrow(/tenant/);
  });

  it("recomputes the same deterministic answer from the saved store", async () => {
    process.env.OPS_STORE_PATH = dir();
    const map = routes();
    const created = await map.get("/keyword-sets/create")!.handler(ctx({ body: { name: "Offre CRM" } })) as { set: { id: string } };
    const id = created.set.id;
    addKeywordsToSet("acme", id, "manual", [
      { keyword: "CRM pour PME" },
      { keyword: "logiciel CRM PME" },
      { keyword: "comment choisir un CRM" },
    ]);
    const first = await map.get("/keyword-sets/clusters")!.handler(ctx({ body: { id } }));
    const second = await map.get("/keyword-sets/clusters")!.handler(ctx({ body: { id } }));
    expect(second).toEqual(first);
    expect((first as { clusters: unknown[] }).clusters.length).toBe(2);
  });
});
