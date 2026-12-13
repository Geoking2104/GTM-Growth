import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeVisibilityStores, insertDataset } from "../src/console/ai-visibility-store.js";
import { normalizeImport } from "../src/console/ai-visibility.js";
import { answerCompareRoutes } from "../src/console/answer-compare-routes.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "answer-compare-"));
/** Fresh dataset store per test. */
const useStores = () => {
  const root = dir();
  process.env.AI_VISIBILITY_PATH = path.join(root, "ai-visibility");
};
afterEach(() => {
  closeVisibilityStores();
  delete process.env.AI_VISIBILITY_PATH;
  vi.unstubAllEnvs();
});

const ctx = (extra: Record<string, unknown> = {}) => ({
  url: "",
  body: {},
  tenancy: { tenant: { id: "acme", domains: ["acme.fr"] } },
  ...extra,
}) as unknown as HandlerContext;

const routeMap = () => answerCompareRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

type RawResponse = { answer: string; at?: string; engine?: string; mode?: "api" | "consumer"; language?: string; market?: string; spans?: Array<{ start: number; end: number; url: string }> };
const makeDataset = (tenant: string, responses: RawResponse[], brands: Array<{ name: string; aliases: string[] }> = [{ name: "Acme CRM", aliases: [] }, { name: "Beta CRM", aliases: [] }]) => {
  const dataset = normalizeImport({
    brands,
    responses: responses.map((response, i) => ({
      prompt: `Question ${i + 1} ?`,
      answer: response.answer,
      source: "Import de test",
      observedAt: response.at ?? "2026-11-05T09:00:00Z",
      ...(response.spans ? { citationSpans: response.spans } : {}),
      ...(response.engine || response.mode || response.language || response.market
        ? { measurement: { ...(response.engine ? { engine: response.engine } : {}), ...(response.mode ? { mode: response.mode } : {}), ...(response.language ? { language: response.language } : {}), ...(response.market ? { market: response.market } : {}) } }
        : {}),
    })),
  }, "imported");
  insertDataset(tenant, dataset);
  return dataset;
};

type CompareResult = {
  comparable: boolean;
  incompatibilities: string[];
  kind: string;
  datasets: number;
  base: { observations: number; value: number | null; numerator: number; denominator: number };
  target: { observations: number; value: number | null; numerator: number; denominator: number };
  delta: number | null;
  direction: string | null;
  note: string;
};
type Contexts = { contexts: Array<{ context: { engine: string | null; mode: string | null; language: string | null; market: string | null }; observations: number }>; note: string };

const marketBody = (overrides: Record<string, unknown> = {}) => ({
  kind: "market",
  metric: "mentionRate",
  brand: "Acme CRM",
  base: { engine: "claude", mode: "api", language: "fr", market: "FR", from: "2026-11-01", to: "2026-11-30" },
  target: { engine: "claude", mode: "api", language: "fr", market: "US", from: "2026-11-01", to: "2026-11-30" },
  ...overrides,
});

describe("answer comparison routes (G03.05)", () => {
  it("guards the tenant scope and fails closed on malformed specs", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/answer-compare/contexts", "/answer-compare/compare"]) {
      expect(map.get(route)?.adminOnly).toBeFalsy(); // read-only, like the G03.03 history reads
    }
    await expect(map.get("/answer-compare/contexts")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/answer-compare/compare")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/answer-compare/compare")!.handler(ctx({ body: {} }))).rejects.toThrow(/Type de comparaison/);
    await expect(map.get("/answer-compare/compare")!.handler(ctx({ body: marketBody({ base: { engine: "claude", mode: "api", language: "fr", market: "FR", from: "", to: "" } }) }))).rejects.toThrow(/Fenêtre .* requise/);
    await expect(map.get("/answer-compare/compare")!.handler(ctx({ body: marketBody({ kind: "sector" }) }))).rejects.toThrow(/Type de comparaison/);
  });

  it("lists observed contexts honestly and never pools the unspecified market", async () => {
    useStores();
    const map = routeMap();
    makeDataset("acme", [
      { answer: "Acme CRM est excellent.", engine: "claude", mode: "api", language: "fr", market: "FR" },
      { answer: "Acme CRM est fiable aussi.", engine: "claude", mode: "api", language: "fr", market: "FR" },
      { answer: "Beta CRM est fiable.", engine: "mistral", mode: "api", language: "fr", market: "FR" },
      { answer: "Acme CRM est excellent.", engine: "claude", mode: "api", language: "fr", market: "US" },
      { answer: "Acme CRM est excellent.", engine: "claude", mode: "api", language: "fr" }, // no market: its own context
    ]);
    const listed = await map.get("/answer-compare/contexts")!.handler(ctx()) as Contexts;
    expect(listed.note).toContain("answer-compare-v1");
    expect(listed.contexts).toHaveLength(4);
    expect(listed.contexts[0]).toMatchObject({ context: { engine: "claude", mode: "api", language: "fr", market: "FR" }, observations: 2 });
    const unspecified = listed.contexts.find((entry) => entry.context.market === null);
    expect(unspecified?.observations).toBe(1); // never merged into the FR context

    const other = ctx({ tenancy: { tenant: { id: "blogilvista", domains: ["blogilvista.fr"] } } });
    const isolated = await map.get("/answer-compare/contexts")!.handler(other) as Contexts;
    expect(isolated.contexts).toHaveLength(0); // no dataset leaks across tenants
  });

  it("compares markets end-to-end with explicit denominators", async () => {
    useStores();
    const map = routeMap();
    makeDataset("acme", [
      { answer: "Acme CRM est excellent.", engine: "claude", mode: "api", language: "fr", market: "FR" },
      { answer: "Beta CRM est fiable.", engine: "claude", mode: "api", language: "fr", market: "FR" },
    ]);
    makeDataset("acme", [
      { answer: "Acme CRM est excellent.", engine: "claude", mode: "api", language: "fr", market: "US" },
      { answer: "Acme CRM est fiable aussi.", engine: "claude", mode: "api", language: "fr", market: "US" },
    ]);
    const result = await map.get("/answer-compare/compare")!.handler(ctx({ body: marketBody() })) as CompareResult;
    expect(result.comparable).toBe(true);
    expect(result.incompatibilities).toEqual([]);
    expect(result.kind).toBe("market");
    expect(result.note).toContain("jamais une recherche IA globalement représentative");
    expect(result.base.observations).toBe(2);
    expect(result.target.observations).toBe(2);
    expect(result.base.value).toBeCloseTo(0.5, 10);
    expect(result.target.value).toBe(1);
    expect(result.delta).toBeCloseTo(0.5, 10);
    expect(result.direction).toBe("higher");
  });

  it("refuses unmatched windows, unmeasured segments and incompatible panels explicitly", async () => {
    useStores();
    const map = routeMap();
    makeDataset("acme", [
      { answer: "Acme CRM est excellent.", engine: "claude", mode: "api", language: "fr", market: "FR" },
      { answer: "Beta CRM est fiable.", engine: "claude", mode: "api", language: "fr", market: "FR" },
    ]);
    makeDataset("acme", [
      { answer: "Acme CRM est excellent.", engine: "claude", mode: "api", language: "fr", market: "US" },
      { answer: "Acme CRM est fiable aussi.", engine: "claude", mode: "api", language: "fr", market: "US" },
    ]);
    const unmatched = await map.get("/answer-compare/compare")!.handler(ctx({ body: marketBody({ target: { engine: "claude", mode: "api", language: "fr", market: "US", from: "2026-10-01", to: "2026-10-30" } }) })) as CompareResult;
    expect(unmatched.comparable).toBe(false);
    expect(unmatched.incompatibilities[0]).toContain("Fenêtres non appariées");

    const unmeasured = await map.get("/answer-compare/compare")!.handler(ctx({ body: marketBody({ base: { engine: "claude", mode: "api", language: "fr", market: "DE", from: "2026-11-01", to: "2026-11-30" } }) })) as CompareResult;
    expect(unmeasured.comparable).toBe(false);
    expect(unmeasured.incompatibilities).toContain("Aucune observation pour le segment de base : rien à comparer.");

    makeDataset("acme", [{ answer: "Acme CRM est excellent.", engine: "claude", mode: "api", language: "fr", market: "GB" }], [{ name: "Acme CRM", aliases: ["Acme"] }, { name: "Beta CRM", aliases: [] }]);
    const pooled = await map.get("/answer-compare/compare")!.handler(ctx({ body: marketBody({ target: { engine: "claude", mode: "api", language: "fr", market: "GB", from: "2026-11-01", to: "2026-11-30" } }) })) as CompareResult;
    expect(pooled.comparable).toBe(false);
    expect(pooled.incompatibilities).toContain("Panneaux de marques différents : jamais de mise en commun de cohortes incompatibles.");
  });

  it("compares matched sequential periods for one identical context", async () => {
    useStores();
    const map = routeMap();
    makeDataset("acme", [
      { answer: "Acme CRM est excellent.", engine: "claude", mode: "api", language: "fr", market: "FR", at: "2026-11-05T09:00:00Z" },
      { answer: "Acme CRM est discret.", engine: "claude", mode: "api", language: "fr", market: "FR", at: "2026-11-20T09:00:00Z" },
      { answer: "Acme CRM est excellent.", engine: "claude", mode: "api", language: "fr", market: "FR", at: "2026-12-05T09:00:00Z" },
      { answer: "Acme CRM est fiable aussi.", engine: "claude", mode: "api", language: "fr", market: "FR", at: "2026-12-20T09:00:00Z" },
    ]);
    const body = {
      kind: "period",
      metric: "mentionRate",
      brand: "Acme CRM",
      base: { engine: "claude", mode: "api", language: "fr", market: "FR", from: "2026-11-01", to: "2026-11-28" },
      target: { engine: "claude", mode: "api", language: "fr", market: "FR", from: "2026-12-01", to: "2026-12-28" },
    };
    const result = await map.get("/answer-compare/compare")!.handler(ctx({ body })) as CompareResult;
    expect(result.comparable).toBe(true);
    expect(result.base.observations).toBe(2);
    expect(result.target.observations).toBe(2);
    expect(result.base.value).toBe(1);
    expect(result.target.value).toBe(1);
    expect(result.delta).toBe(0);
    expect(result.direction).toBe("flat");
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    makeDataset("acme", [
      { answer: "Acme CRM est excellent.", engine: "claude", mode: "api", language: "fr", market: "FR" },
      { answer: "Acme CRM est fiable aussi.", engine: "claude", mode: "api", language: "fr", market: "US" },
    ]);
    const other = ctx({ tenancy: { tenant: { id: "blogilvista", domains: ["blogilvista.fr"] } } });
    const result = await map.get("/answer-compare/compare")!.handler(ctx({ ...other, body: marketBody() })) as CompareResult;
    expect(result.comparable).toBe(false);
    expect(result.datasets).toBe(0);
    expect(result.incompatibilities).toContain("Aucune observation pour le segment de base : rien à comparer.");
    expect(result.incompatibilities).toContain("Aucune observation pour le segment cible : rien à comparer.");
  });
});
