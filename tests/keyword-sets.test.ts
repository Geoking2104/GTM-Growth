import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Fetcher } from "../src/geo/http.js";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import {
  KEYWORD_SETS_MAX,
  addKeywordsToSet,
  createKeywordSet,
  deleteKeywordSet,
  getKeywordSet,
  listKeywordSets,
  normalizeKeyword,
  removeKeywordFromSet,
  renameKeywordSet,
} from "../src/console/keyword-sets-store.js";
import { extractQuerySeeds, extractSiteSeeds, keywordSetRoutes, siteSeedsFromHtml } from "../src/console/keyword-sets.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "kwsets-"));
afterEach(() => { closeOpsStores(); vi.unstubAllEnvs(); });

describe("keyword set store (G01.01)", () => {
  it("normalizes keywords for identity but preserves the original spelling", () => {
    expect(normalizeKeyword("  Crm   pour PME ")).toBe("crm pour pme");
    expect(normalizeKeyword("Café")).toBe(normalizeKeyword("Café"));
    expect(normalizeKeyword("Café")).not.toBe(normalizeKeyword("cafe"));
  });

  it("creates, lists, renames and deletes sets with bounds", () => {
    process.env.OPS_STORE_PATH = dir();
    const set = createKeywordSet("acme", "Offre CRM", "acme.fr");
    expect(set).toMatchObject({ name: "Offre CRM", site: "acme.fr" });
    expect(() => createKeywordSet("acme", "offre crm")).toThrow(/existe déjà/);
    expect(() => createKeywordSet("acme", "x".repeat(121))).toThrow(/120 caractères/);
    expect(listKeywordSets("acme").map((s) => s.name)).toEqual(["Offre CRM"]);
    expect(renameKeywordSet("acme", set.id, "Offre CRM — marché FR").name).toBe("Offre CRM — marché FR");
    expect(() => getKeywordSet("acme", "missing")).toThrow(/introuvable/);
    expect(deleteKeywordSet("acme", set.id)).toBe(true);
    expect(listKeywordSets("acme")).toHaveLength(0);
    for (let i = 0; i < KEYWORD_SETS_MAX; i++) createKeywordSet("acme", `Set ${i + 1}`);
    expect(() => createKeywordSet("acme", "One too many")).toThrow(/Limite de 20 ensembles/);
  });

  it("keeps sets tenant-scoped and validates the tenant id", () => {
    process.env.OPS_STORE_PATH = dir();
    const set = createKeywordSet("acme", "Offre CRM");
    addKeywordsToSet("acme", set.id, "manual", [{ keyword: "crm pme" }]);
    const other = createKeywordSet("blogilvista", "Autre périmètre");
    expect(listKeywordSets("blogilvista")).toHaveLength(1);
    expect(listKeywordSets("blogilvista")[0].id).toBe(other.id);
    expect(getKeywordSet("blogilvista", other.id).items).toHaveLength(0);
    expect(() => listKeywordSets("ACME")).toThrow(/Invalid tenant/);
  });

  it("refuses duplicates structurally and keeps the first lineage, never merging sources", () => {
    process.env.OPS_STORE_PATH = dir();
    const set = createKeywordSet("acme", "Offre CRM");
    const first = addKeywordsToSet("acme", set.id, "site-content", [
      { keyword: "CRM pour PME", sourceRef: "https://acme.fr/crm" },
      { keyword: "logiciel crm" },
    ]);
    expect(first.added).toHaveLength(2);
    expect(first.duplicates).toHaveLength(0);
    const second = addKeywordsToSet("acme", set.id, "manual", [
      { keyword: "crm pour pme" },
      { keyword: "comparatif crm" },
    ]);
    expect(second.added.map((item) => item.keyword)).toEqual(["comparatif crm"]);
    expect(second.duplicates).toEqual([{ keyword: "crm pour pme", source: "site-content", sourceRef: "https://acme.fr/crm" }]);
    const items = getKeywordSet("acme", set.id).items;
    expect(items.find((item) => item.norm === "crm pour pme")).toMatchObject({ keyword: "CRM pour PME", source: "site-content" });
    expect(removeKeywordFromSet("acme", set.id, "  CRM   Pour PME ")).toBe(true);
    expect(removeKeywordFromSet("acme", set.id, "CRM pour PME")).toBe(false);
    expect(() => addKeywordsToSet("acme", set.id, "nonsense", [{ keyword: "x" }])).toThrow(/Source non autorisée/);
  });

  it("bounds keywords and set size", () => {
    process.env.OPS_STORE_PATH = dir();
    const set = createKeywordSet("acme", "Offre CRM");
    expect(() => addKeywordsToSet("acme", set.id, "manual", [{ keyword: "x".repeat(201) }])).toThrow(/200 caractères/);
    expect(() => addKeywordsToSet("acme", set.id, "manual", Array.from({ length: 201 }, (_, i) => ({ keyword: `mot ${i}` })))).toThrow(/200 mots-clés maximum/);
    for (let batch = 0; batch < 5; batch++) {
      addKeywordsToSet("acme", set.id, "manual", Array.from({ length: 200 }, (_, i) => ({ keyword: `mot ${batch * 200 + i}` })));
    }
    expect(() => addKeywordsToSet("acme", set.id, "manual", [{ keyword: "mot de trop" }])).toThrow(/Limite de 1000/);
    expect(listKeywordSets("acme")[0].keywords).toBe(1000);
    expect(listKeywordSets("acme")[0].sources).toEqual({ manual: 1000 });
  });
});

describe("seed extraction (G01.01)", () => {
  const page = `<!doctype html><html><head><title>CRM pour PME — Logiciel de gestion | Acme</title>
    <meta name="description" content="Le CRM simple pour les petites et moyennes entreprises. Essai gratuit, sans carte bancaire.">
    <script>tracking(); var ignored = "seo tool";</script></head>
    <body><h1>CRM pour PME</h1><h2>Gérez vos contacts commerciaux</h2><h2>CRM pour PME</h2><h2>2026</h2>
    <p>Le CRM simple pour les petites et moyennes entreprises.</p></body></html>`;

  it("extracts deterministic site seeds from the page's own text, deduped and capped", () => {
    const seeds = siteSeedsFromHtml(page);
    expect(seeds[0]).toBe("CRM pour PME"); // title first
    expect(seeds).toContain("Logiciel de gestion");
    expect(seeds).toContain("Gérez vos contacts commerciaux");
    expect(seeds).toContain("Le CRM simple pour les petites et moyennes entreprises");
    expect(seeds.filter((seed) => seed === "CRM pour PME")).toHaveLength(1); // dedupe across title/h1/h2
    expect(seeds).not.toContain("seo tool"); // script content never becomes a seed
    expect(seeds).not.toContain("2026"); // numbers-only segments are dropped
    expect(siteSeedsFromHtml(page, 3)).toHaveLength(3); // cap respected
  });

  it("merges seeds across pages keeping the first reference", () => {
    const seeds = extractSiteSeeds([
      { url: "https://acme.fr/", html: page },
      { url: "https://acme.fr/crm", html: `<html><head><title>CRM pour PME</title></head><body><h1>Essai gratuit CRM</h1></body></html>` },
    ]);
    const dup = seeds.find((seed) => seed.keyword === "CRM pour PME");
    expect(dup?.ref).toBe("https://acme.fr/");
    expect(seeds.find((seed) => seed.keyword === "Essai gratuit CRM")?.ref).toBe("https://acme.fr/crm");
    expect(extractSiteSeeds([{ url: "https://acme.fr/", html: page }], 2)).toHaveLength(2);
  });

  it("ranks first-party query seeds by observed impressions without inventing anything", () => {
    const seeds = extractQuerySeeds([
      { query: "crm pme", impressions: 120, clicks: 8, position: 7.2 },
      { query: "logiciel crm", impressions: 900, clicks: 40, position: 2.1 },
      { query: "logiciel CRM", impressions: 900, clicks: 12, position: 4 },
      { query: "bruit", impressions: 3, clicks: 0 },
      { query: "", impressions: 50 },
    ]);
    expect(seeds.map((seed) => seed.keyword)).toEqual(["logiciel crm", "crm pme"]);
    expect(seeds[0]).toMatchObject({ impressions: 900, clicks: 40, position: 2.1 });
    expect(extractQuerySeeds([{ query: "a", impressions: 1 }], { minImpressions: 0, limit: 1 })).toHaveLength(1);
  });
});

describe("keyword set routes (G01.01)", () => {
  const routes = (deps: Parameters<typeof keywordSetRoutes>[0] = {}) => {
    const gscQuery = async (body: { property?: string }) => ({
      property: body.property ?? "",
      period: { start: "2026-11-01", end: "2026-11-28", prevStart: "2026-10-01", prevEnd: "2026-10-28" },
      rows: [
        { query: "crm pme", page: "https://acme.fr/crm", clicks: 8, impressions: 120, ctr: 0.06, position: 7.2 },
        { query: "essai crm", page: "https://acme.fr/", clicks: 2, impressions: 30, ctr: 0.07, position: 12 },
      ],
    });
    const fetchPage: Fetcher = async (url) => ({
      url, status: 200, ok: true, headers: {},
      body: `<!doctype html><html><head><title>CRM pour PME</title></head><body><h1>Gérez vos contacts commerciaux</h1></body></html>`,
    });
    return keywordSetRoutes({ searchQueryPages: gscQuery as unknown as Parameters<typeof keywordSetRoutes>[0]["searchQueryPages"], fetchPage, ...deps })
      .reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());
  };
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "", body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], gscProperties: ["sc-domain:acme.fr"] } },
    ...extra,
  }) as unknown as HandlerContext;

  it("guards writes with adminOnly and the tenant scope", async () => {
    process.env.OPS_STORE_PATH = dir();
    const map = routes();
    expect(map.get("/keyword-sets/create")?.adminOnly).toBe(true);
    expect(map.get("/keyword-sets/add")?.adminOnly).toBe(true);
    expect(map.get("/keyword-sets/seeds/site")?.adminOnly).toBe(true);
    expect(map.get("/keyword-sets/list")?.adminOnly).toBeFalsy();
    await expect(map.get("/keyword-sets/list")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
  });

  it("creates a set only on a tenant-owned site and expands seeds from owned pages", async () => {
    process.env.OPS_STORE_PATH = dir();
    const map = routes();
    await expect(map.get("/keyword-sets/create")!.handler(ctx({ body: { name: "Offre CRM", site: "competitor.fr" } })))
      .rejects.toThrow(/hors périmètre/);
    await map.get("/keyword-sets/create")!.handler(ctx({ body: { name: "Offre CRM", site: "acme.fr" } }));
    await expect(map.get("/keyword-sets/seeds/site")!.handler(ctx({ body: { urls: ["https://competitor.fr/"] } })))
      .rejects.toThrow(/hors périmètre/);
    const seeds = await map.get("/keyword-sets/seeds/site")!.handler(ctx({ body: { urls: ["https://acme.fr/crm"] } })) as { seeds: Array<{ keyword: string; ref: string }>; note: string };
    expect(seeds.seeds.map((seed) => seed.keyword)).toEqual(["CRM pour PME", "Gérez vos contacts commerciaux"]);
    expect(seeds.seeds[0].ref).toBe("https://acme.fr/crm");
    expect(seeds.note).toContain("hypothèses");
  });

  it("expands first-party seeds from an authorized Search Console property only", async () => {
    process.env.OPS_STORE_PATH = dir();
    const map = routes();
    await expect(map.get("/keyword-sets/seeds/search-console")!.handler(ctx({ body: { property: "sc-domain:other.fr" } })))
      .rejects.toThrow(/hors périmètre/);
    const answer = await map.get("/keyword-sets/seeds/search-console")!.handler(ctx({ body: { property: "sc-domain:acme.fr", days: 28 } })) as {
      seeds: Array<{ keyword: string; impressions: number; ref: string }>; sourceRef: string;
    };
    expect(answer.sourceRef).toBe("sc-domain:acme.fr · 2026-11-01 → 2026-11-28");
    expect(answer.seeds.map((seed) => seed.keyword)).toEqual(["crm pme", "essai crm"]);
    expect(answer.seeds[0].ref).toBe(answer.sourceRef);
  });

  it("runs the full flow: create, add with lineage, duplicates, remove, delete", async () => {
    process.env.OPS_STORE_PATH = dir();
    const map = routes();
    const created = await map.get("/keyword-sets/create")!.handler(ctx({ body: { name: "Offre CRM" } })) as { set: { id: string } };
    const id = created.set.id;

    const siteSeeds = await map.get("/keyword-sets/seeds/site")!.handler(ctx({ body: { urls: ["https://acme.fr/crm"] } })) as { seeds: Array<{ keyword: string; ref: string }> };
    const added = await map.get("/keyword-sets/add")!.handler(ctx({ body: { id, source: "site-content", entries: siteSeeds.seeds.map((seed) => ({ keyword: seed.keyword, sourceRef: seed.ref })) } })) as {
      added: unknown[]; duplicates: unknown[]; set: { items: Array<{ keyword: string; source: string; sourceRef: string | null }> };
    };
    expect(added.added).toHaveLength(2);
    expect(added.set.items.find((item) => item.keyword === "CRM pour PME")).toMatchObject({ source: "site-content", sourceRef: "https://acme.fr/crm" });

    const manual = await map.get("/keyword-sets/add")!.handler(ctx({ body: { id, source: "manual", keywords: ["crm pour pme", "comparatif crm"] } })) as {
      added: unknown[]; duplicates: Array<{ source: string }>;
    };
    expect(manual.added).toHaveLength(1);
    expect(manual.duplicates[0]).toMatchObject({ source: "site-content" });

    await expect(map.get("/keyword-sets/add")!.handler(ctx({ body: { id, source: "import", keywords: ["mot"] } }))).rejects.toThrow(/libellé d’import/);
    const imported = await map.get("/keyword-sets/add")!.handler(ctx({ body: { id, source: "import", sourceRef: "Agence 2026-12", keywords: ["audit crm"] } })) as { set: { items: Array<{ source: string; sourceRef: string | null }> } };
    expect(imported.set.items.find((item) => item.source === "import")).toMatchObject({ sourceRef: "Agence 2026-12" });
    await expect(map.get("/keyword-sets/add")!.handler(ctx({ body: { id, source: "manual" } }))).rejects.toThrow(/Au moins un mot-clé/);

    const items = await map.get("/keyword-sets/items")!.handler(ctx({ body: { id } })) as { set: { name: string; items: unknown[] } };
    expect(items.set.items).toHaveLength(4);
    expect(items.set.name).toBe("Offre CRM");

    await map.get("/keyword-sets/remove-keyword")!.handler(ctx({ body: { id, keyword: "COMPARATIF CRM" } }));
    const afterRemove = await map.get("/keyword-sets/items")!.handler(ctx({ body: { id } })) as { set: { items: unknown[] } };
    expect(afterRemove.set.items).toHaveLength(3);

    const list = await map.get("/keyword-sets/list")!.handler(ctx()) as { sets: Array<{ keywords: number; sources: Record<string, number> }> };
    expect(list.sets[0]).toMatchObject({ keywords: 3, sources: { "site-content": 2, import: 1 } });

    await expect(map.get("/keyword-sets/delete")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/introuvable/);
    await map.get("/keyword-sets/delete")!.handler(ctx({ body: { id } }));
    expect((await map.get("/keyword-sets/list")!.handler(ctx()) as { sets: unknown[] }).sets).toHaveLength(0);
  });
});
