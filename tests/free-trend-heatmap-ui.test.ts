import { afterEach, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

function dom(lang = "fr") {
  const { document, window } = parseHTML("<html><body></body></html>");
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", window);
  vi.stubGlobal("Node", window.Node);
  vi.stubGlobal("location", { search: `?lang=${lang}` });
  vi.stubGlobal("localStorage", { getItem: () => lang, setItem: vi.fn() });
  return { document };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const trendAnswer = () => ({
  method: "trend-heatmap-v1",
  heatmapRules: "heatmap-rules-v1",
  intentRulesVersion: "intent-rules-fr-en-v1",
  provenance: "tenant-import",
  coverage: "submitted-rows-only",
  thirdPartyCostUsd: 0,
  windowSize: 1,
  minComparedSample: 3,
  pageOneResults: 10,
  matchedCohorts: 1,
  cohorts: [{
    cohort: "c1",
    dimensions: { engine: "google", market: "fr", locale: "fr", device: "desktop", depth: 20 },
    snapshots: 2,
    dates: [{ date: "2026-12-01", rows: 2 }, { date: "2026-12-08", rows: 1 }],
    windowSize: 1,
    needsSnapshots: 2,
    windowsComparable: true,
    windowA: { from: "2026-12-01", to: "2026-12-01" },
    windowB: { from: "2026-12-08", to: "2026-12-08" },
    keywordsTotal: 2,
    keywordsCompared: 1,
    trends: [
      { query: "prix crm", intent: "transactional", compared: true, positionA: 12, positionB: 3, delta: 9, status: "improving" },
      { query: "crm login", intent: "navigational", compared: false, positionA: 8, positionB: null, delta: null, status: "not-compared" },
    ],
    tally: { improving: 1, declining: 0, stable: 0 },
    beyondPageOne: 0,
    sampleStatus: "insufficient-sample",
  }],
  geographicSegments: [{
    market: "fr", locale: "fr",
    cohorts: [{ cohort: "c1", dimensions: { engine: "google", market: "fr", locale: "fr", device: "desktop", depth: 20 }, keywordsCompared: 1, improving: 1, declining: 0, stable: 0, beyondPageOne: 0 }],
    excluded: [],
    keywordsCompared: 1, improving: 1, declining: 0, stable: 0, beyondPageOne: 0,
    sampleStatus: "insufficient-sample",
  }],
  offerSegments: [
    { intent: "transactional", keywordsTotal: 1, keywordsCompared: 1, improving: 1, declining: 0, stable: 0, beyondPageOne: 0, sampleStatus: "insufficient-sample" },
    { intent: "navigational", keywordsTotal: 1, keywordsCompared: 0, improving: 0, declining: 0, stable: 0, beyondPageOne: 0, sampleStatus: "insufficient-sample" },
  ],
  heatmap: [{ market: "fr", locale: "fr", intent: "transactional", keywordsCompared: 1, improving: 1, declining: 0, stable: 0, beyondPageOne: 0, level: "insufficient-sample" }],
  notes: [
    "Échantillon minimal divulgué : 3 requêtes comparées avant de revendiquer une direction ou un niveau.",
    "Aucun volume de recherche, CPC ou difficulté n’est inventé ou estimé.",
  ],
});

const byText = (root: ParentNode, tag: string, text: string) =>
  [...root.querySelectorAll(tag)].find((node) => node.textContent === text) as HTMLButtonElement | undefined;

it.each(["fr", "en"] as const)("renders trends with sample disclosure and no invented metric in %s", async lang => {
  const { document } = dom(lang);
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-rank-trends") return Promise.resolve(JSON.parse(JSON.stringify(trendAnswer())));
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderTrendHeatmap } = await import("../site/console/free-rank-history.js");
  const panel = renderTrendHeatmap(api);
  document.body.append(panel);
  panel.open = true;
  const inputs = [...panel.querySelectorAll("input")];
  expect(inputs).toHaveLength(6);
  byText(panel, "button", lang === "fr" ? "Détecter les tendances" : "Detect trends")!.click();
  await flush();
  expect(calls).toHaveLength(1);
  expect(calls[0].path).toBe("/decision/free-rank-trends");
  expect(calls[0].body).toEqual({ window: 1 });
  expect(panel.textContent).toContain("trend-heatmap-v1");
  expect(panel.textContent).toContain("google · fr · fr · desktop · 20");
  expect(panel.textContent).toContain(lang === "fr" ? "Fenêtres comparables : 2026-12-01→2026-12-01 vs 2026-12-08→2026-12-08" : "Comparable windows: 2026-12-01→2026-12-01 vs 2026-12-08→2026-12-08");
  expect(panel.textContent).toContain(lang === "fr" ? "1 requête(s) comparée(s) sur 2" : "1 compared quer(y|ies) out of 2");
  expect(panel.textContent).toContain(lang === "fr" ? "statut : insufficient-sample" : "status: insufficient-sample");
  expect(panel.textContent).toContain("prix crm · transactional · 12→3 · " + (lang === "fr" ? "évolution : +9" : "change: +9") + " · improving");
  expect(panel.textContent).toContain("crm login · navigational · 8→— · " + (lang === "fr" ? "évolution : —" : "change: —") + " · not-compared");
  expect(panel.textContent).toContain("Échantillon minimal divulgué");
  expect(panel.textContent).toContain("Aucun volume de recherche, CPC ou difficulté");
  expect(panel.textContent).toContain(lang === "fr" ? "Segmentation géographique (marché · langue)" : "Geographic segmentation (market · locale)");
  expect(panel.textContent).toContain(lang === "fr" ? "Segmentation offre (intentions observées)" : "Offer segmentation (observed intents)");
  expect(panel.textContent).toContain(lang === "fr" ? "Heatmap des opportunités (marché · langue · intention)" : "Opportunity heatmap (market · locale · intent)");
  expect(panel.textContent).toContain("fr · fr · transactional");
  expect(panel.textContent).toContain(lang === "fr" ? "niveau : insufficient-sample" : "level: insufficient-sample");
});

it("sends only the filled filters and the requested window", async () => {
  const { document } = dom("fr");
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-rank-trends") return Promise.resolve(JSON.parse(JSON.stringify(trendAnswer())));
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderTrendHeatmap } = await import("../site/console/free-rank-history.js");
  const panel = renderTrendHeatmap(api);
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", "Détecter les tendances")!.click();
  await flush();
  expect(calls[0].body).toEqual({ window: 1 });
  const inputs = [...panel.querySelectorAll("input")];
  inputs[0].value = "google";
  inputs[4].value = "20";
  inputs[5].value = "3";
  byText(panel, "button", "Détecter les tendances")!.click();
  await flush();
  expect(calls[1].body).toEqual({ engine: "google", depth: 20, window: 3 });
  expect(calls).toHaveLength(2);
});

it("keeps the read-only panel available to a member", async () => {
  const { document } = dom("fr");
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-rank-trends") return Promise.resolve(JSON.parse(JSON.stringify(trendAnswer())));
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderTrendHeatmap } = await import("../site/console/free-rank-history.js");
  const panel = renderTrendHeatmap(api);
  document.body.append(panel);
  panel.open = true;
  const run = byText(panel, "button", "Détecter les tendances")!;
  expect(run.disabled).toBeFalsy();
  run.click();
  await flush();
  expect(calls).toHaveLength(1);
  expect(calls[0].path).toBe("/decision/free-rank-trends");
});

it("explains when no cohort matches the filters", async () => {
  const { document } = dom("fr");
  const api = (path: string) => {
    if (path === "/decision/free-rank-trends") return Promise.resolve({ ...trendAnswer(), matchedCohorts: 0, cohorts: [], geographicSegments: [], offerSegments: [], heatmap: [] });
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderTrendHeatmap } = await import("../site/console/free-rank-history.js");
  const panel = renderTrendHeatmap(api);
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", "Détecter les tendances")!.click();
  await flush();
  expect(panel.textContent).toContain("Aucun relevé comparable pour ces filtres.");
});

it("shows non-comparable windows with the disclosed requirement", async () => {
  const { document } = dom("fr");
  const answer = trendAnswer();
  answer.cohorts[0] = {
    ...answer.cohorts[0],
    snapshots: 3,
    windowsComparable: false,
    windowA: null,
    windowB: null,
    needsSnapshots: 4,
    trends: [],
    keywordsCompared: 0,
    tally: { improving: 0, declining: 0, stable: 0 },
    beyondPageOne: 0,
    sampleStatus: "insufficient-snapshots",
  };
  const api = (path: string) => {
    if (path === "/decision/free-rank-trends") return Promise.resolve(answer);
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderTrendHeatmap } = await import("../site/console/free-rank-history.js");
  const panel = renderTrendHeatmap(api);
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", "Détecter les tendances")!.click();
  await flush();
  expect(panel.textContent).toContain("Fenêtres non comparables : 3 relevé(s), il en faut 4");
  expect(panel.textContent).toContain("statut : insufficient-snapshots");
});
