import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { closeVisibilityStores, insertDataset } from "../src/console/ai-visibility-store.js";
import { normalizeImport } from "../src/console/ai-visibility.js";
import { citationInsightsRoutes } from "../src/console/citation-insights.js";
import { countSourceReviews } from "../src/console/source-review-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "citation-insights-"));
/** Fresh stores per test: the ops store and the dataset store are separate files. */
const useStores = () => {
  const root = dir();
  process.env.OPS_STORE_PATH = root;
  process.env.AI_VISIBILITY_PATH = path.join(root, "ai-visibility");
};
afterEach(() => {
  closeOpsStores();
  closeVisibilityStores();
  delete process.env.OPS_STORE_PATH;
  delete process.env.AI_VISIBILITY_PATH;
  vi.unstubAllEnvs();
});

const ctx = (extra: Record<string, unknown> = {}) => ({
  url: "",
  body: {},
  tenancy: { tenant: { id: "acme", domains: ["acme.fr"] } },
  ...extra,
}) as unknown as HandlerContext;

const routeMap = () => citationInsightsRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

/** An imported dataset whose responses carry citations, spans and a measurement context. */
type RawResponse = { answer: string; citations?: string[]; citationSpans?: Array<{ start: number; end: number; url: string }>; measurement?: { engine: string; mode: "api" | "consumer" } };
const makeDataset = (tenant: string, responses: RawResponse[], brands: Array<{ name: string; aliases: string[] }> = [{ name: "Acme CRM", aliases: [] }]) => {
  const dataset = normalizeImport({
    brands,
    responses: responses.map((response, i) => ({
      prompt: `Question ${i + 1} ?`,
      answer: response.answer,
      source: "Import de test",
      observedAt: "2026-12-12T09:00:00Z",
      ...(response.citations ? { citations: response.citations } : {}),
      ...(response.citationSpans ? { citationSpans: response.citationSpans } : {}),
      ...(response.measurement ? { measurement: response.measurement } : {}),
    })),
  }, "imported");
  insertDataset(tenant, dataset);
  return dataset;
};

type Inventory = { origin: { engine: string | null; mode: string | null }; observations: number; nodes: Array<{ host: string; classification: string; quality: string | null; citations: number }>; ownCoverage: { ownHosts: string[]; ownCited: boolean; ownHostsCited: string[]; ownHostsMissing: string[] }; gaps: Array<{ observationId: string; prompt: string }>; gapsTotal: number };
type GainLoss = { comparable: boolean; incompatibilities: string[]; origin: { engine: string | null; mode: string | null } | null; gained: Array<{ url: string; host: string; classification: string }>; lost: Array<{ url: string; host: string; classification: string }> };

describe("citation review routes (G03.04)", () => {
  it("guards writes with adminOnly and the tenant scope", async () => {
    useStores();
    const map = routeMap();
    expect(map.get("/citation-review/save")?.adminOnly).toBe(true);
    expect(map.get("/citation-review/delete")?.adminOnly).toBe(true);
    for (const route of ["/citation-graph/build", "/citation-graph/gain-loss", "/citation-review/list"]) {
      expect(map.get(route)?.adminOnly).toBeFalsy();
    }
    await expect(map.get("/citation-review/save")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/citation-graph/build")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/citation-graph/build")!.handler(ctx({ body: {} }))).rejects.toThrow(/id de jeu de données/);
    await expect(map.get("/citation-graph/build")!.handler(ctx({ body: { datasetId: "missing" } }))).rejects.toThrow(/introuvable/);
    await expect(map.get("/citation-review/save")!.handler(ctx({ body: { host: "competitor.io" } }))).rejects.toThrow(/Revue vide/);
    await expect(map.get("/citation-review/save")!.handler(ctx({ body: { host: "acme.fr", classification: "own" } }))).rejects.toThrow(/concurrent/);
    await expect(map.get("/citation-review/delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Hôte de source requis/);
  });

  it("upserts reviews idempotently per host, lists and deletes them", async () => {
    useStores();
    const map = routeMap();
    const saved = await map.get("/citation-review/save")!.handler(ctx({ body: { host: "competitor.io", classification: "competitor", quality: "authoritative", notes: "Concurrent direct." } })) as { review: { host: string; classification: string; quality: string } };
    expect(saved.review).toMatchObject({ host: "competitor.io", classification: "competitor", quality: "authoritative" });

    await map.get("/citation-review/save")!.handler(ctx({ body: { host: "competitor.io", quality: "low-quality" } })); // idempotent: same host updates in place
    expect(countSourceReviews("acme")).toBe(1);
    const listed = await map.get("/citation-review/list")!.handler(ctx()) as { reviews: Array<{ host: string; quality: string | null; classification: string | null }> };
    expect(listed.reviews).toHaveLength(1);
    expect(listed.reviews[0]).toMatchObject({ host: "competitor.io", quality: "low-quality", classification: null }); // the update replaced the declaration

    const removed = await map.get("/citation-review/delete")!.handler(ctx({ body: { host: "competitor.io" } })) as { deleted: boolean };
    expect(removed.deleted).toBe(true);
    const again = await map.get("/citation-review/delete")!.handler(ctx({ body: { host: "competitor.io" } })) as { deleted: boolean };
    expect(again.deleted).toBe(false);
    expect(countSourceReviews("acme")).toBe(0);
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await map.get("/citation-review/save")!.handler(ctx({ body: { host: "competitor.io", classification: "competitor" } }));
    const other = ctx({ tenancy: { tenant: { id: "blogilvista", domains: ["blogilvista.fr"] } } });
    const listed = await map.get("/citation-review/list")!.handler(other) as { reviews: unknown[] };
    expect(listed.reviews).toHaveLength(0); // no review leaks across tenants
    const dataset = makeDataset("acme", [{ answer: "Acme CRM est excellent.", measurement: { engine: "claude", mode: "api" } }]);
    await expect(map.get("/citation-graph/build")!.handler(ctx({ ...other, body: { datasetId: dataset.id } }))).rejects.toThrow(/introuvable/); // no dataset leaks either
    expect(countSourceReviews("blogilvista")).toBe(0);
  });
});

describe("citation graph routes (G03.04)", () => {
  it("builds the graph with structural classifications and declared reviews", async () => {
    useStores();
    const map = routeMap();
    await map.get("/citation-review/save")!.handler(ctx({ body: { host: "competitor.io", classification: "competitor", quality: "mixed", notes: "Concurrent direct." } }));
    const dataset = makeDataset("acme", [
      { answer: "Acme CRM est excellent, la preuve sur le site.", citations: ["https://www.acme.fr/doc", "https://competitor.io/compare", "https://press.example.com/news"], citationSpans: [{ start: 0, end: 8, url: "https://www.acme.fr/doc" }], measurement: { engine: "claude", mode: "api" } },
    ]);
    const built = await map.get("/citation-graph/build")!.handler(ctx({ body: { datasetId: dataset.id, brand: "Acme CRM" } })) as { inventories: Inventory[]; note: string };
    expect(built.note).toContain("citation-graph-v1");
    expect(built.inventories).toHaveLength(1);
    const [inventory] = built.inventories;
    expect(inventory.origin).toEqual({ engine: "claude", mode: "api" });
    const nodes = new Map(inventory.nodes.map((node) => [node.host, node]));
    expect(nodes.get("acme.fr")).toMatchObject({ classification: "own", quality: null, citations: 1 }); // structural: tenant domains
    expect(nodes.get("competitor.io")).toMatchObject({ classification: "competitor", quality: "mixed" }); // declared review only
    expect(nodes.get("press.example.com")).toMatchObject({ classification: "third-party", quality: null }); // quality exists only when reviewed
    expect(inventory.ownCoverage).toEqual({ ownHosts: ["acme.fr"], ownCited: true, ownHostsCited: ["acme.fr"], ownHostsMissing: [] });
    expect(inventory.gapsTotal).toBe(0); // the citation span covers the brand's first occurrence
  });

  it("reports unbacked mentions as gaps, never as invented citations", async () => {
    useStores();
    const map = routeMap();
    const dataset = makeDataset("acme", [
      { answer: "Acme CRM est excellent, la preuve sur le site.", citations: ["https://acme.fr/doc"], citationSpans: [{ start: 0, end: 8, url: "https://acme.fr/doc" }], measurement: { engine: "claude", mode: "api" } },
      { answer: "Acme CRM reste discret sur ce point.", measurement: { engine: "claude", mode: "api" } },
    ]);
    const built = await map.get("/citation-graph/build")!.handler(ctx({ body: { datasetId: dataset.id, brand: "Acme CRM" } })) as { inventories: Inventory[] };
    const [inventory] = built.inventories;
    expect(inventory.gapsTotal).toBe(1);
    expect(inventory.gaps[0].prompt).toBe("Question 2 ?");
    expect(inventory.nodes.every((node) => node.host === "acme.fr")).toBe(true); // no invented host to back the mention
  });

  it("keeps one inventory per origin and filters by engine", async () => {
    useStores();
    const map = routeMap();
    const dataset = makeDataset("acme", [
      { answer: "Acme CRM est excellent.", citations: ["https://acme.fr/a"], measurement: { engine: "claude", mode: "api" } },
      { answer: "Acme CRM est fiable aussi.", citations: ["https://acme.fr/b"], measurement: { engine: "mistral", mode: "api" } },
    ]);
    const all = await map.get("/citation-graph/build")!.handler(ctx({ body: { datasetId: dataset.id } })) as { inventories: Inventory[] };
    expect(all.inventories).toHaveLength(2); // claude and mistral are never pooled
    expect(all.inventories.map((item) => item.origin.engine).sort()).toEqual(["claude", "mistral"]);
    const filtered = await map.get("/citation-graph/build")!.handler(ctx({ body: { datasetId: dataset.id, engine: "mistral" } })) as { inventories: Inventory[] };
    expect(filtered.inventories).toHaveLength(1);
    expect(filtered.inventories[0].observations).toBe(1);
    const none = await map.get("/citation-graph/build")!.handler(ctx({ body: { datasetId: dataset.id, engine: "grok" } })) as { inventories: Inventory[] };
    expect(none.inventories).toHaveLength(0); // no observation matches: nothing invented, nothing pooled
  });

  it("compares citation gain/loss under matched-comparison discipline", async () => {
    useStores();
    const map = routeMap();
    const from = makeDataset("acme", [
      { answer: "Acme CRM est excellent.", citations: ["https://acme.fr/a", "https://shared.example.com/s"], citationSpans: [{ start: 0, end: 8, url: "https://acme.fr/a" }], measurement: { engine: "claude", mode: "api" } },
    ]);
    const to = makeDataset("acme", [
      { answer: "Acme CRM est excellent.", citations: ["https://shared.example.com/s", "https://acme.fr/b"], citationSpans: [{ start: 0, end: 8, url: "https://acme.fr/b" }], measurement: { engine: "claude", mode: "api" } },
    ]);
    const result = await map.get("/citation-graph/gain-loss")!.handler(ctx({ body: { fromDatasetId: from.id, toDatasetId: to.id } })) as GainLoss & { note: string };
    expect(result.comparable).toBe(true);
    expect(result.origin).toEqual({ engine: "claude", mode: "api" });
    expect(result.gained).toEqual([{ url: "https://acme.fr/b", host: "acme.fr", classification: "own" }]);
    expect(result.lost).toEqual([{ url: "https://acme.fr/a", host: "acme.fr", classification: "own" }]);
    expect(result.note).toContain("citation-graph-v1");

    const mismatch = makeDataset("acme", [{ answer: "Acme CRM est excellent.", citations: ["https://acme.fr/b"], measurement: { engine: "claude", mode: "api" } }], [{ name: "Acme CRM", aliases: [] }, { name: "Other CRM", aliases: [] }]);
    const refused = await map.get("/citation-graph/gain-loss")!.handler(ctx({ body: { fromDatasetId: from.id, toDatasetId: mismatch.id } })) as GainLoss;
    expect(refused.comparable).toBe(false);
    expect(refused.incompatibilities[0]).toContain("Panneaux de marques différents");

    const multiFrom = makeDataset("acme", [
      { answer: "Acme CRM est excellent.", citations: ["https://acme.fr/x"], measurement: { engine: "claude", mode: "api" } },
      { answer: "Acme CRM est fiable aussi.", citations: ["https://acme.fr/y"], measurement: { engine: "mistral", mode: "api" } },
    ]);
    const multiTo = makeDataset("acme", [
      { answer: "Acme CRM est excellent.", citations: ["https://acme.fr/x"], measurement: { engine: "claude", mode: "api" } },
      { answer: "Acme CRM est fiable aussi.", citations: ["https://acme.fr/z"], measurement: { engine: "mistral", mode: "api" } },
    ]);
    const pooled = await map.get("/citation-graph/gain-loss")!.handler(ctx({ body: { fromDatasetId: multiFrom.id, toDatasetId: multiTo.id } })) as GainLoss;
    expect(pooled.comparable).toBe(false);
    expect(pooled.incompatibilities).toContain("Plusieurs origines : précisez le moteur et le mode pour comparer une seule origine.");
    const explicit = await map.get("/citation-graph/gain-loss")!.handler(ctx({ body: { fromDatasetId: multiFrom.id, toDatasetId: multiTo.id, engine: "mistral" } })) as GainLoss;
    expect(explicit.comparable).toBe(true);
    expect(explicit.gained).toEqual([{ url: "https://acme.fr/z", host: "acme.fr", classification: "own" }]);
  });
});
