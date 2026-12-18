import { afterEach, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

function dom(lang = "en") {
  const { document, window } = parseHTML("<html><body></body></html>");
  // linkedom deliberately omits the browser's writable select.value API.
  Object.defineProperty(window.HTMLSelectElement.prototype, "value", {
    configurable: true,
    get() { return [...this.options].find(o => o.selected)?.value || ""; },
    // linkedom's option.selected setter deselects the currently selected sibling as a
    // side effect, so a naive per-option loop loses the target selection: clear every
    // option first, then select the matching one last.
    set(value) {
      for (const option of this.options) option.removeAttribute("selected");
      for (const option of this.options) if (option.value === value) { option.setAttribute("selected", ""); break; }
    },
  });
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", window);
  vi.stubGlobal("Node", window.Node);
  vi.stubGlobal("location", { search: `?lang=${lang}` });
  vi.stubGlobal("localStorage", { getItem: () => lang, setItem: vi.fn() });
  return { document, window };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const admin = { platformAdmin: true };
const member = { role: "member" };

const panel = {
  id: "p1", name: "Offre CRM", ownDomain: "acme.fr",
  competitors: [{ domain: "beta.fr", label: "Beta", colour: "#7c3aed", addedBy: null, addedAt: "2026-12-01T10:00:00.000Z" }],
  market: "FR", locale: "fr-FR", engine: "google", device: "all",
  status: "active", version: 2, archiveReason: null, createdBy: null,
  createdAt: "2026-12-01T10:00:00.000Z", updatedAt: "2026-12-02T10:00:00.000Z",
};
const cohort = { engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10, windowStart: "2026-11-01", windowEnd: "2026-11-30" };

const gapRow = (over: Record<string, unknown> = {}) => ({
  gapId: "g1", keyword: "crm pour pme", norm: "crm pour pme", intent: null,
  ownDomain: "acme.fr", ownPosition: 12, ownUrl: "https://acme.fr/crm",
  competitorPositions: { "beta.fr": 2 }, noObservation: [], gapType: "weak",
  opportunity: {
    score: null, unknownReason: "Intention non renseignée : l’opportunité reste inconnue, elle n’est jamais devinée.",
    gapWeight: 0.8, intentWeight: null, feasibilityWeight: 0.3, feasibilityBasis: "none",
  },
  withoutVolume: true, evidenceIds: ["obs-1", "obs-2"], ...over,
} as Record<string, any>);

const gapAnswer = (rows: Record<string, any>[], over: Record<string, unknown> = {}) => ({
  panel: { id: "p1", version: 2, ownDomain: "acme.fr", competitors: ["beta.fr"] },
  cohort, keywordSet: { id: "s1", name: "Offre", keywords: rows.length },
  metricVersion: "gap-v1", rows,
  summary: {
    keywords: rows.length,
    countsByGapType: { missing: 0, weak: 1, strong: 0, shared: 0, untapped: rows.length - 1 },
    countsByIntent: {}, samples: [{ domain: "acme.fr", observed: 30 }, { domain: "beta.fr", observed: 30 }],
    sampleMinimum: 30, insufficientSample: false, confidence: "medium",
    top10: rows.map((row) => ({ keyword: row.keyword, gapType: row.gapType, score: row.opportunity.score })),
  },
  computations: [], note: "Écart calculé en local à partir des observations importées.",
  ...over,
});

/** Console API fake capturing every call; per-path queues are consumed in order. */
const apiWith = (answers: Record<string, unknown> = {}) => {
  const calls: Array<{ path: string; body: any }> = [];
  const queues = new Map(Object.entries(answers).map(([path, value]) => [path, Array.isArray(value) ? [...value] : [value]]));
  const persistent = new Map(Object.entries(answers).filter(([, value]) => !Array.isArray(value)));
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    const queue = queues.get(path);
    if (!queue?.length) throw new Error(`Unexpected call ${path}`);
    const answer = queue.shift();
    if (persistent.has(path) && !queue.length) queue.push(answer);
    return Promise.resolve(JSON.parse(JSON.stringify(answer)));
  };
  return { calls, api };
};

const openPanelView = async (api: any, document: Document, me = admin) => {
  const { renderCompetitorResearch } = await import("../site/console/competitor-research.js");
  const box = renderCompetitorResearch({ api, me });
  document.body.append(box);
  await vi.waitFor(() => expect(box.textContent).toContain("Offre CRM — acme.fr"));
  (box.querySelector("button") as HTMLButtonElement).click();
  await vi.waitFor(() => expect(box.textContent).toContain("beta.fr — Beta"));
  return box;
};

const bySummary = (root: ParentNode, text: string) =>
  [...root.querySelectorAll("details")].find((details) => details.querySelector("summary")?.textContent === text) as HTMLDetailsElement | undefined;

const buttonByText = (root: ParentNode, text: string) =>
  [...root.querySelectorAll("button")].find((button) => button.textContent === text) as HTMLButtonElement | undefined;

it("parses documented observation lines, keeping an empty position an observation, never a zero", async () => {
  dom("en");
  const { parseObservations } = await import("../site/console/competitor-research.js");
  expect(parseObservations("crm pour pme; acme.fr; 3; 2026-11-10\nlogiciel crm; beta.fr; 2026-11-11; https://beta.fr/crm")).toEqual([
    { keyword: "crm pour pme", domain: "acme.fr", position: 3, observedAt: "2026-11-10", url: null },
    { keyword: "logiciel crm", domain: "beta.fr", position: null, observedAt: "2026-11-11", url: "https://beta.fr/crm" },
  ]);
  expect(parseObservations("\n  \ncrm; acme.fr; 1; 2026-11-10\n")).toHaveLength(1);
});

it.each(["fr", "en"])("lists declared panels without ever inferring a competitor in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({ "/competitor-research/panel/list": { panels: [panel], note: "Un concurrent n’est jamais deviné." } });
  const { renderCompetitorResearch } = await import("../site/console/competitor-research.js");
  const box = renderCompetitorResearch({ api, me: admin });
  document.body.append(box);
  await flush();
  expect(calls.map((call) => call.path)).toEqual(["/competitor-research/panel/list"]);
  expect(box.textContent).toContain(lang === "fr" ? "Studio de recherche concurrentielle" : "Competitor research studio");
  expect(box.textContent).toContain("Offre CRM — acme.fr (v2");
  expect(box.textContent).toContain(lang === "fr" ? "n’est deviné" : "ever inferred");
  expect(box.querySelector("[role=status]")).toBeTruthy();
});

it.each(["fr", "en"])("keeps panel writes administrator-only while members still import and compare in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [{ cohort, observations: 30, lastObservedAt: "2026-11-20T10:00:00.000Z" }], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
  });
  const box = await openPanelView(api, document, member);
  expect(buttonByText(box, lang === "fr" ? "Créer un panneau" : "Create a panel")).toBeUndefined();
  expect(buttonByText(box, lang === "fr" ? "Retirer" : "Remove")).toBeUndefined();
  expect(buttonByText(box, lang === "fr" ? "Archiver le panneau" : "Archive the panel")).toBeUndefined();
  expect(bySummary(box, lang === "fr" ? "Importer des observations" : "Import observations")).toBeTruthy();
  expect(bySummary(box, lang === "fr" ? "Écart de mots-clés (gap-v1)" : "Keyword gap (gap-v1)")).toBeTruthy();
});

it.each(["fr", "en"])("imports one declared cohort and reports duplicates with the kept evidence, never merged, in %s", async lang => {
  const { document } = dom(lang);
  const importAnswer = {
    added: 1, duplicates: [{ keyword: "logiciel crm", domain: "beta.fr", observedAt: "2026-11-10", keptObservationId: "obs-9" }],
    cohort, total: 5, note: "Import autorisé, borné et déclenché par vous.",
  };
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [] },
    "/competitor-research/observations/import": importAnswer,
  });
  const box = await openPanelView(api, document, admin);
  const importBox = bySummary(box, lang === "fr" ? "Importer des observations" : "Import observations")!;
  const dates = [...importBox.querySelectorAll("input")].filter((input) => input.getAttribute("type") === "date");
  dates[0].value = "2026-11-01"; dates[1].value = "2026-11-30";
  const textarea = importBox.querySelector("textarea")!;
  textarea.value = "crm pour pme; acme.fr; 12; 2026-11-10\nlogiciel crm; beta.fr; 2026-11-10";
  buttonByText(importBox, lang === "fr" ? "Importer le lot" : "Import the batch")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("obs-9"));
  const call = calls.find((c) => c.path === "/competitor-research/observations/import")!;
  expect(call.body.panelId).toBe("p1");
  expect(call.body.windowStart).toBe("2026-11-01");
  expect(call.body.depth).toBe(10);
  expect(call.body.rows).toEqual([
    { keyword: "crm pour pme", domain: "acme.fr", position: 12, observedAt: "2026-11-10", url: null, method: "serp-import", provider: null },
    { keyword: "logiciel crm", domain: "beta.fr", position: null, observedAt: "2026-11-10", url: null, method: "serp-import", provider: null },
  ]);
  expect(box.textContent).toContain(lang === "fr" ? "1 observation(s) ajoutée(s)" : "1 observation(s) added");
  expect(box.textContent).toContain("logiciel crm — beta.fr — 2026-11-10");
  expect(box.textContent).toContain(lang === "fr" ? "jamais fusionnés" : "never merged");
});

it.each(["fr", "en"])("refuses an unmatched cohort with the listed incompatibilities, then reuses the observed cohort, in %s", async lang => {
  const { document } = dom(lang);
  const observed = { ...cohort, windowStart: "2026-11-10", windowEnd: "2026-11-20" };
  const refusal = {
    refused: true, incompatibilities: ["moteur : bing ≠ google", `fenêtre : 2026-11-01 → 2026-11-30 ≠ ${observed.windowStart} → ${observed.windowEnd}`],
    observedCohort: observed, note: "Cohortes non appariées.",
  };
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [{ cohort: observed, observations: 30, lastObservedAt: "2026-11-20T10:00:00.000Z" }], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/keyword-gap": [refusal, gapAnswer([gapRow()])],
  });
  const box = await openPanelView(api, document, admin);
  const gapBox = bySummary(box, lang === "fr" ? "Écart de mots-clés (gap-v1)" : "Keyword gap (gap-v1)")!;
  const dates = [...gapBox.querySelectorAll("input")].filter((input) => input.getAttribute("type") === "date");
  dates[0].value = "2026-11-01"; dates[1].value = "2026-11-30";
  buttonByText(gapBox, lang === "fr" ? "Calculer l’écart" : "Compute the gap")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Comparaison refusée : cohortes non appariées" : "Comparison refused: unmatched cohorts"));
  expect(box.textContent).toContain("moteur : bing ≠ google");
  expect(box.textContent).toContain(lang === "fr" ? "jamais fusionnée en un graphique" : "never merged into one chart");
  buttonByText(box, lang === "fr" ? "Utiliser la cohorte observée" : "Use the observed cohort")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Notre position" : "Our position"));
  const gapCalls = calls.filter((c) => c.path === "/competitor-research/keyword-gap");
  expect(gapCalls).toHaveLength(2);
  expect(gapCalls[1].body.windowStart).toBe("2026-11-10");
  expect(gapCalls[1].body.windowEnd).toBe("2026-11-20");
  expect(gapCalls[1].body.engine).toBe("google");
});

it.each(["fr", "en"])("keeps an unknown intent Unknown until the operator declares it, then recomputes, in %s", async lang => {
  const { document, window } = dom(lang);
  const declared = gapRow({
    keyword: "logiciel crm", norm: "logiciel crm", gapType: "untapped", intent: "transactional",
    ownPosition: null, ownUrl: null, competitorPositions: { "beta.fr": null }, noObservation: ["acme.fr", "beta.fr"],
    opportunity: { score: 42, unknownReason: null, gapWeight: 0.7, intentWeight: 1, feasibilityWeight: 0.6, feasibilityBasis: "memory" },
  });
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/keyword-gap": [gapAnswer([gapRow(), declared]), gapAnswer([gapRow({ intent: "transactional", opportunity: { ...gapRow().opportunity, score: 80, intentWeight: 1 } }), declared])],
  });
  const box = await openPanelView(api, document, admin);
  const gapBox = bySummary(box, lang === "fr" ? "Écart de mots-clés (gap-v1)" : "Keyword gap (gap-v1)")!;
  buttonByText(gapBox, lang === "fr" ? "Calculer l’écart" : "Compute the gap")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("crm pour pme"));
  // An unknown intent stays Unknown, and a missing position is an absence of observation, never a zero.
  expect(box.textContent).toContain(lang === "fr" ? "Inconnue" : "Unknown");
  expect(box.textContent).toContain("42");
  const absence = box.querySelector("td[aria-label]")!;
  expect(absence.getAttribute("aria-label")).toContain(lang === "fr" ? "absence d’observation" : "no observation");
  expect(box.textContent).toContain(lang === "fr" ? "jamais un zéro" : "never a zero");
  // Declaring the intent recomputes the transparent weighted hypothesis with the declared map.
  const intentSelect = [...box.querySelectorAll("select")].find((s) => s.getAttribute("aria-label")?.includes("crm pour pme"))!;
  intentSelect.value = "transactional";
  intentSelect.dispatchEvent(new (window as any).Event("change"));
  await vi.waitFor(() => expect(calls.filter((c) => c.path === "/competitor-research/keyword-gap")).toHaveLength(2));
  const last = calls.filter((c) => c.path === "/competitor-research/keyword-gap")[1];
  expect(last.body.intents).toEqual({ "crm pour pme": "transactional" });
  await vi.waitFor(() => expect(box.textContent).toContain("80"));
});

it.each(["fr", "en"])("opens a retained computation read-only with its pinned cohort in %s", async lang => {
  const { document } = dom(lang);
  const computation = {
    computationId: "c1234567890", panelId: "p1", panelVersion: 1, metricVersion: "gap-v1",
    cohort, keywordSetId: "s1", keywordCount: 1, computedAt: "2026-12-03T10:00:00.000Z",
    payload: { rows: [gapRow()], summary: gapAnswer([gapRow()]).summary },
  };
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [{ computationId: computation.computationId, panelVersion: 1, metricVersion: "gap-v1", cohort, keywordCount: 1, computedAt: computation.computedAt }], note: "note" },
    "/keyword-sets/list": { sets: [] },
    "/competitor-research/gap/get": { computation, metricVersion: "gap-v1", note: "note" },
  });
  const box = await openPanelView(api, document, admin);
  expect(box.textContent).toContain("c1234567");
  buttonByText(box, lang === "fr" ? "Consulter" : "Open")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("crm pour pme"));
  expect(calls.find((c) => c.path === "/competitor-research/gap/get")?.body.computationId).toBe("c1234567890");
  // Read-only: the retained computation shows the recorded basis, never fresh editing controls.
  expect([...box.querySelectorAll("select")].some((s) => s.getAttribute("aria-label")?.includes(lang === "fr" ? "Intention pour" : "Intent for"))).toBe(false);
});

/* ---- backlink gap screens (CR-04) ---- */

const backlinkRow = (over: Record<string, unknown> = {}) => ({
  gapId: "bg1", referringDomain: "press.example.com", linksToOwn: 0,
  linksToCompetitors: { "beta.fr": 2 }, competitorsLinking: 1, editorialQuality: 0.5,
  relevance: null, gapScore: null, anchors: ["meilleur CRM"],
  proofPage: "https://press.example.com/guide", prospectStatus: "none", evidenceIds: ["e1", "e2"], ...over,
} as Record<string, any>);

const backlinkAnswer = (rows: Record<string, any>[], over: Record<string, unknown> = {}) => ({
  panel: { id: "p1", version: 2, ownDomain: "acme.fr", competitors: ["beta.fr"] },
  methodCohort: "cc-2026-11",
  methodCohorts: [{ methodCohort: "cc-2026-11", edges: 40, lastSeen: "2026-11-20" }],
  metricVersion: "backlink-gap-v1", rows,
  summary: { referringDomains: rows.length, edges: [{ domain: "acme.fr", edges: 10 }, { domain: "beta.fr", edges: 30 }], sampleMinimum: 30, insufficientSample: false, confidence: "medium" },
  prospects: [], computations: [], note: "Écart de backlinks calculé en local.",
  ...over,
});

const prospectFixture = (over: Record<string, unknown> = {}) => ({
  prospectId: "pr-1", panelId: "p1", methodCohort: "cc-2026-11", referringDomain: "press.example.com",
  proofPage: "https://press.example.com/guide", relevanceText: "Presse CRM B2B", rationale: "Guide comparatif cité",
  crmContact: null, status: "draft", reason: null,
  history: [{ at: "2026-12-10T10:00:00.000Z", by: "u1", action: "draft", reason: null }],
  draftedBy: "u1", approvedBy: null, createdAt: "2026-12-10T10:00:00.000Z", updatedAt: "2026-12-10T10:00:00.000Z",
  ...over,
} as Record<string, any>);

it("parses documented backlink edge lines, keeping follow, last seen and the cohort honest", async () => {
  dom("en");
  const { parseBacklinkEdges } = await import("../site/console/competitor-research.js");
  expect(parseBacklinkEdges(
    "https://press.example.com/guide; https://beta.fr/crm; meilleur CRM; true; 2026-11-05; 2026-11-20; cc-2026-11\n" +
    "https://blog.example.org/post; https://beta.fr/crm; ; false; 2026-11-06; ; cc-2026-11\n" +
    "https://news.example.net/a; https://acme.fr; voir aussi; oui; 2026-11-07; 2026-11-07; cc-2026-11",
  )).toEqual([
    { sourceUrl: "https://press.example.com/guide", targetUrl: "https://beta.fr/crm", anchor: "meilleur CRM", follow: true, firstSeen: "2026-11-05", lastSeen: "2026-11-20", methodCohort: "cc-2026-11" },
    { sourceUrl: "https://blog.example.org/post", targetUrl: "https://beta.fr/crm", anchor: null, follow: false, firstSeen: "2026-11-06", lastSeen: undefined, methodCohort: "cc-2026-11" },
    { sourceUrl: "https://news.example.net/a", targetUrl: "https://acme.fr", anchor: "voir aussi", follow: true, firstSeen: "2026-11-07", lastSeen: "2026-11-07", methodCohort: "cc-2026-11" },
  ]);
  expect(parseBacklinkEdges("\n  \n")).toEqual([]);
});

it.each(["fr", "en"])("imports one backlink batch with a single method cohort and reports duplicates with the kept edge, never merged, in %s", async lang => {
  const { document } = dom(lang);
  const importAnswer = {
    added: 1,
    duplicates: [{ sourceUrl: "https://blog.example.org/post", targetUrl: "https://beta.fr/crm", anchor: null, keptEdgeId: "e-9" }],
    methodCohort: "cc-2026-11", total: 5,
    methodCohorts: [{ methodCohort: "cc-2026-11", edges: 5, lastSeen: "2026-11-20" }],
    note: "Import autorisé, borné et déclenché par vous : aucun scraping.",
  };
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [] },
    "/competitor-research/backlinks/import": importAnswer,
  });
  const box = await openPanelView(api, document, member);
  const importBox = bySummary(box, lang === "fr" ? "Importer un échantillon de backlinks" : "Import a backlink sample")!;
  const textarea = importBox.querySelector("textarea")!;
  textarea.value = "https://press.example.com/guide; https://beta.fr/crm; meilleur CRM; true; 2026-11-05; 2026-11-20; cc-2026-11\nhttps://blog.example.org/post; https://beta.fr/crm; ; false; 2026-11-06; ; cc-2026-11";
  buttonByText(importBox, lang === "fr" ? "Importer le lot de backlinks" : "Import the backlink batch")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("e-9"));
  const call = calls.find((c) => c.path === "/competitor-research/backlinks/import")!;
  expect(call.body.panelId).toBe("p1");
  expect(call.body.methodCohort).toBe("cc-2026-11");
  expect(call.body.rows).toEqual([
    { sourceUrl: "https://press.example.com/guide", targetUrl: "https://beta.fr/crm", anchor: "meilleur CRM", follow: true, firstSeen: "2026-11-05", lastSeen: "2026-11-20" },
    { sourceUrl: "https://blog.example.org/post", targetUrl: "https://beta.fr/crm", anchor: null, follow: false, firstSeen: "2026-11-06", lastSeen: undefined },
  ]);
  expect(box.textContent).toContain(lang === "fr" ? "1 arête(s) ajoutée(s)" : "1 edge(s) added");
  expect(box.textContent).toContain(lang === "fr" ? "jamais fusionnés" : "never merged");
});

it.each(["fr", "en"])("refuses a multi-cohort backlink batch before any call, one cohort per batch only, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [] },
  });
  const box = await openPanelView(api, document, member);
  const importBox = bySummary(box, lang === "fr" ? "Importer un échantillon de backlinks" : "Import a backlink sample")!;
  importBox.querySelector("textarea")!.value = "https://a.example.com/x; https://beta.fr/crm; ; ; 2026-11-05; ; cc-2026-11\nhttps://b.example.com/y; https://beta.fr/crm; ; ; 2026-11-05; ; cc-2026-12";
  buttonByText(importBox, lang === "fr" ? "Importer le lot de backlinks" : "Import the backlink batch")!.click();
  await flush();
  expect(calls.some((c) => c.path === "/competitor-research/backlinks/import")).toBe(false);
  expect(box.textContent).toContain(lang === "fr" ? "Une seule cohorte de méthode par lot" : "One method cohort per batch");
});

it.each(["fr", "en"])("computes the backlink gap, shows the formula, keeps an undeclared relevance Unknown, then recomputes with the declared one, in %s", async lang => {
  const { document } = dom(lang);
  const answered = backlinkAnswer([
    backlinkRow(),
    backlinkRow({ referringDomain: "daily.example.net", linksToOwn: 1, linksToCompetitors: { "beta.fr": 4 }, editorialQuality: 1, relevance: 0.8, gapScore: 0.8, anchors: [], proofPage: "https://daily.example.net/news", evidenceIds: ["e3"] }),
  ]);
  const recomputed = backlinkAnswer([backlinkRow({ relevance: 0.8, gapScore: 0.4 })]);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [] },
    "/competitor-research/backlink-gap": [answered, recomputed],
  });
  const box = await openPanelView(api, document, member);
  const backlinkBox = bySummary(box, lang === "fr" ? "Écart de backlinks (backlink-gap-v1)" : "Backlink gap (backlink-gap-v1)")!;
  buttonByText(backlinkBox, lang === "fr" ? "Calculer l’écart de backlinks" : "Compute the backlink gap")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("press.example.com"));
  // The formula is shown in clear text, and an undeclared relevance stays Unknown, never guessed.
  expect(box.textContent).toContain(lang === "fr" ? "Score d’écart = nombre de concurrents liens (0-4) × pertinence" : "Gap score = competitors linking (0-4) x relevance");
  expect(box.textContent).toContain(lang === "fr" ? "graphe d’hôtes" : "host-graph");
  expect(box.textContent).toContain(lang === "fr" ? "Inconnue" : "Unknown");
  expect(box.textContent).toContain(lang === "fr" ? "jamais une preuve d’absence" : "never a proof of absence");
  // Declaring the manual relevance of one row recomputes the gap with the declared map.
  const input = [...box.querySelectorAll("input")].find((i) => i.getAttribute("aria-label")?.includes("press.example.com"))!;
  input.value = "0.8";
  buttonByText(input.closest("tr")!, lang === "fr" ? "Recalculer" : "Recompute")!.click();
  await vi.waitFor(() => expect(calls.filter((c) => c.path === "/competitor-research/backlink-gap")).toHaveLength(2));
  const last = calls.filter((c) => c.path === "/competitor-research/backlink-gap")[1];
  expect(last.body.relevance).toEqual({ "press.example.com": 0.8 });
  await vi.waitFor(() => expect(box.textContent).toContain("0.4"));
});

it.each(["fr", "en"])("refuses an unmatched method cohort with the observed cohorts listed, then reuses one, in %s", async lang => {
  const { document, window } = dom(lang);
  const refusal = { refused: true, requestedMethodCohort: "cc-2026-10", observedMethodCohorts: ["cc-2026-11"], note: "Cohorte de méthode non appariée." };
  const first = backlinkAnswer([backlinkRow()], { methodCohorts: [{ methodCohort: "cc-2026-11", edges: 40, lastSeen: "2026-11-20" }, { methodCohort: "cc-2026-10", edges: 0, lastSeen: "2026-10-31" }] });
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [] },
    "/competitor-research/backlink-gap": [first, refusal, backlinkAnswer([backlinkRow()])],
  });
  const box = await openPanelView(api, document, member);
  const backlinkBox = bySummary(box, lang === "fr" ? "Écart de backlinks (backlink-gap-v1)" : "Backlink gap (backlink-gap-v1)")!;
  buttonByText(backlinkBox, lang === "fr" ? "Calculer l’écart de backlinks" : "Compute the backlink gap")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("press.example.com"));
  // Ask for the empty cohort: the comparison is refused with the observed cohort listed, never merged.
  const cohortSelect = [...box.querySelectorAll("select")].find((s) => s.getAttribute("aria-label")?.includes(lang === "fr" ? "Cohorte de méthode" : "Method cohort"))!;
  cohortSelect.value = "cc-2026-10";
  cohortSelect.dispatchEvent(new (window as any).Event("change"));
  buttonByText(backlinkBox, lang === "fr" ? "Calculer l’écart de backlinks" : "Compute the backlink gap")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Comparaison refusée : cohorte de méthode non appariée" : "Comparison refused: unmatched method cohort"));
  expect(box.textContent).toContain("cc-2026-10");
  expect(box.textContent).toContain(lang === "fr" ? "jamais fusionnée" : "never merged");
  buttonByText(box, `${lang === "fr" ? "Utiliser la cohorte observée" : "Use the observed cohort"} cc-2026-11`)!.click();
  await vi.waitFor(() => expect(calls.filter((c) => c.path === "/competitor-research/backlink-gap")).toHaveLength(3));
  const last = calls.filter((c) => c.path === "/competitor-research/backlink-gap")[2];
  expect(last.body.methodCohort).toBe("cc-2026-11");
  await vi.waitFor(() => expect(box.textContent).toContain("press.example.com"));
});

it.each(["fr", "en"])("drafts a CRM prospect only with its public proof page, then the admin approves it, in %s", async lang => {
  const { document } = dom(lang);
  const a1 = backlinkAnswer([backlinkRow()]);
  const a2 = backlinkAnswer([backlinkRow({ prospectStatus: "draft" })], { prospects: [prospectFixture()] });
  const a3 = backlinkAnswer([backlinkRow({ prospectStatus: "approved" })], { prospects: [prospectFixture({ status: "approved", approvedBy: "u2" })] });
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [] },
    "/competitor-research/backlink-gap": [a1, a2, a3],
    "/competitor-research/backlink-gap/prospect-draft": { prospect: prospectFixture(), note: "Prospect CRM en brouillon avec preuve publique obligatoire." },
    "/competitor-research/backlink-gap/prospect-approve": { prospect: prospectFixture({ status: "approved", approvedBy: "u2" }), note: "Approuvé pour traitement hors de GTM Growth." },
  });
  const box = await openPanelView(api, document, admin);
  const backlinkBox = bySummary(box, lang === "fr" ? "Écart de backlinks (backlink-gap-v1)" : "Backlink gap (backlink-gap-v1)")!;
  buttonByText(backlinkBox, lang === "fr" ? "Calculer l’écart de backlinks" : "Compute the backlink gap")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("press.example.com"));
  // The draft form carries the row's public proof page and refuses an empty rationale: no prospect without evidence.
  const prospectBox = [...box.querySelectorAll("details")].find((d) => d.querySelector("summary")?.textContent === (lang === "fr" ? "Prospect CRM" : "CRM prospect"))!;
  const textareas = [...prospectBox.querySelectorAll("textarea")];
  textareas[0]!.value = "Presse CRM B2B";
  buttonByText(prospectBox, lang === "fr" ? "Créer le brouillon prospect" : "Create the prospect draft")!.click();
  await flush();
  expect(calls.some((c) => c.path === "/competitor-research/backlink-gap/prospect-draft")).toBe(false);
  textareas[1]!.value = "Guide comparatif cité";
  buttonByText(prospectBox, lang === "fr" ? "Créer le brouillon prospect" : "Create the prospect draft")!.click();
  await vi.waitFor(() => expect(calls.some((c) => c.path === "/competitor-research/backlink-gap/prospect-draft")));
  const draft = calls.find((c) => c.path === "/competitor-research/backlink-gap/prospect-draft")!;
  expect(draft.body).toEqual({
    panelId: "p1", methodCohort: "cc-2026-11", referringDomain: "press.example.com",
    proofPage: "https://press.example.com/guide", relevanceText: "Presse CRM B2B",
    rationale: "Guide comparatif cité", crmContact: null,
  });
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Brouillon" : "Draft"));
  buttonByText(box, lang === "fr" ? "Approuver" : "Approve")!.click();
  await vi.waitFor(() => expect(calls.some((c) => c.path === "/competitor-research/backlink-gap/prospect-approve")));
  expect(calls.find((c) => c.path === "/competitor-research/backlink-gap/prospect-approve")!.body.prospectId).toBe("pr-1");
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Approuvé" : "Approved"));
});

it.each(["fr", "en"])("keeps prospect approval and revocation administrator-only while members ignore with a reason, in %s", async lang => {
  const { document } = dom(lang);
  const a1 = backlinkAnswer([backlinkRow({ prospectStatus: "draft" })], { prospects: [prospectFixture()] });
  const a2 = backlinkAnswer([backlinkRow({ prospectStatus: "ignored" })], { prospects: [prospectFixture({ status: "ignored", reason: "Hors cible" })] });
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [] },
    "/competitor-research/backlink-gap": [a1, a2],
    "/competitor-research/backlink-gap/prospect-ignore": { prospect: prospectFixture({ status: "ignored", reason: "Hors cible" }), note: "Ignoré avec motif conservé." },
  });
  const box = await openPanelView(api, document, member);
  const backlinkBox = bySummary(box, lang === "fr" ? "Écart de backlinks (backlink-gap-v1)" : "Backlink gap (backlink-gap-v1)")!;
  buttonByText(backlinkBox, lang === "fr" ? "Calculer l’écart de backlinks" : "Compute the backlink gap")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Brouillon" : "Draft"));
  expect(buttonByText(box, lang === "fr" ? "Approuver" : "Approve")).toBeUndefined();
  expect(buttonByText(box, lang === "fr" ? "Révoquer" : "Revoke")).toBeUndefined();
  // A member can still ignore, but only with a reason: the decision stays traceable, never silent.
  const prospectBox = [...box.querySelectorAll("details")].find((d) => d.querySelector("summary")?.textContent === (lang === "fr" ? "Prospect CRM" : "CRM prospect"))!;
  buttonByText(prospectBox, lang === "fr" ? "Ignorer" : "Ignore")!.click();
  await flush();
  expect(calls.some((c) => c.path === "/competitor-research/backlink-gap/prospect-ignore")).toBe(false);
  const reasonInput = [...prospectBox.querySelectorAll("input")].find((i) => i.getAttribute("placeholder")?.includes(lang === "fr" ? "Motif d’ignorance" : "Ignore reason"))!;
  reasonInput.value = "Hors cible";
  buttonByText(prospectBox, lang === "fr" ? "Ignorer" : "Ignore")!.click();
  await vi.waitFor(() => expect(calls.some((c) => c.path === "/competitor-research/backlink-gap/prospect-ignore")));
  expect(calls.find((c) => c.path === "/competitor-research/backlink-gap/prospect-ignore")!.body.reason).toBe("Hors cible");
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Ignoré" : "Ignored"));
});

it.each(["fr", "en"])("answers Unknown without any imported sample and opens a retained backlink computation read-only, in %s", async lang => {
  const { document } = dom(lang);
  const unknown = {
    rows: [], data: [], unknownReason: "Aucun échantillon de backlinks importé pour ce panneau : rien n’est inventé, aucun score d’autorité n’est estimé.",
    panel: { id: "p1", version: 2, ownDomain: "acme.fr", competitors: ["beta.fr"] }, methodCohorts: [],
    note: "Écart de backlinks calculé en local.",
  };
  const computation = {
    computationId: "b1234567890", panelId: "p1", panelVersion: 2, kind: "backlink", cohort: null, methodCohort: "cc-2026-11",
    keywordSetId: "", keywordCount: 0, metricVersion: "backlink-gap-v1", computedAt: "2026-12-10T09:00:00.000Z",
    payload: { rows: [backlinkRow()], summary: backlinkAnswer([]).summary },
  };
  const answered = backlinkAnswer([backlinkRow()], { computations: [{ computationId: computation.computationId, panelVersion: 2, kind: "backlink", methodCohort: "cc-2026-11", metricVersion: "backlink-gap-v1", computedAt: computation.computedAt }] });
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [] },
    "/competitor-research/backlink-gap": [unknown, answered],
    "/competitor-research/gap/get": { computation, metricVersion: "backlink-gap-v1", note: "note" },
  });
  const box = await openPanelView(api, document, member);
  const backlinkBox = bySummary(box, lang === "fr" ? "Écart de backlinks (backlink-gap-v1)" : "Backlink gap (backlink-gap-v1)")!;
  buttonByText(backlinkBox, lang === "fr" ? "Calculer l’écart de backlinks" : "Compute the backlink gap")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("Aucun échantillon de backlinks importé"));
  // A sample now exists: the retained computation opens read-only, never fresh editing controls.
  buttonByText(backlinkBox, lang === "fr" ? "Calculer l’écart de backlinks" : "Compute the backlink gap")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("b1234567"));
  buttonByText(box, lang === "fr" ? "Consulter" : "Open")!.click();
  await vi.waitFor(() => expect(calls.some((c) => c.path === "/competitor-research/gap/get")).toBe(true));
  expect(calls.find((c) => c.path === "/competitor-research/gap/get")?.body.computationId).toBe("b1234567890");
  // Read-only: the retained computation opens with its recorded basis, never fresh editing controls.
  const retainedView = [...box.querySelectorAll("details")].find((d) => d.querySelector("summary")?.textContent?.includes("b1234567"))!;
  expect([...retainedView.querySelectorAll("input")].some((i) => i.getAttribute("aria-label")?.includes(lang === "fr" ? "Pertinence pour" : "Relevance for"))).toBe(false);
  expect([...retainedView.querySelectorAll("button")].some((b) => b.textContent === (lang === "fr" ? "Recalculer" : "Recompute"))).toBe(false);
});

/* ---- position tracking screens (CR-06) ---- */

const trackingRow = (over: Record<string, unknown> = {}) => ({
  trackingId: "t1", keyword: "crm pour pme", norm: "crm pour pme", ownDomain: "acme.fr",
  ownPosition: 14, ownPreviousPosition: 4, ownChange: 10,
  competitorPositions: { "beta.fr": 2 }, competitorPreviousPositions: { "beta.fr": 5 }, competitorChanges: { "beta.fr": -3 },
  alert: "critical", noObservation: [], pairNotes: [], evidenceIds: ["obs-1", "obs-2"], ...over,
} as Record<string, any>);

const trackingAnswer = (rows: Record<string, any>[], over: Record<string, unknown> = {}) => ({
  panel: { id: "p1", version: 2, ownDomain: "acme.fr", competitors: ["beta.fr"] },
  cohort, previousCohort: { ...cohort, windowStart: "2026-10-02", windowEnd: "2026-10-31" },
  observedCohorts: [cohort],
  history: [
    { cohort: { ...cohort, windowStart: "2026-10-02", windowEnd: "2026-10-31" }, perKeyword: [{ norm: "crm pour pme", keyword: "crm pour pme", positions: { "acme.fr": 4, "beta.fr": 5 } }] },
    { cohort, perKeyword: [{ norm: "crm pour pme", keyword: "crm pour pme", positions: { "acme.fr": 14, "beta.fr": 2 } }] },
  ],
  metricVersion: "position-tracking-v2", rows,
  alerts: rows.some((row) => row.alert === "critical")
    ? [{ alertId: "a1", kind: "critical", keyword: "crm pour pme", norm: "crm pour pme", domain: "acme.fr", fromPosition: 4, toPosition: 14, evidenceIds: ["obs-1", "obs-2"] }]
    : [],
  summary: {
    keywords: rows.length, matchedPairs: [{ domain: "acme.fr", matched: 1 }, { domain: "beta.fr", matched: 1 }],
    alertCounts: { warning: 0, critical: 1, "new-competitor-top-3": 0, "competitor-content-change": 0, "ai-sov-drop": 0 },
    samples: [{ domain: "acme.fr", observed: 30 }, { domain: "beta.fr", observed: 30 }],
    sampleMinimum: 30, insufficientSample: false, confidence: "medium",
  },
  note: "Suivi de positions comparé uniquement sur des paires strictement comparables.",
  ...over,
});

it.each(["fr", "en"])("tracks positions with measured changes, Unknown unmatched pairs, alerts with before/after evidence and draft actions, in %s", async lang => {
  const { document } = dom(lang);
  const answered = trackingAnswer([
    trackingRow(),
    trackingRow({
      keyword: "audit dpe", norm: "audit dpe", ownPosition: 8, ownPreviousPosition: null, ownChange: null, alert: "none",
      competitorPositions: { "beta.fr": null }, competitorPreviousPositions: { "beta.fr": null }, competitorChanges: { "beta.fr": null },
      pairNotes: [
        { domain: "acme.fr", reason: "aucune observation dans la fenêtre précédente" },
        { domain: "beta.fr", reason: "aucune observation dans aucune des deux fenêtres" },
      ], evidenceIds: ["obs-3"],
    }),
  ]);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/position-tracking": answered,
  });
  const box = await openPanelView(api, document, member);
  const trackingBox = bySummary(box, lang === "fr" ? "Suivi de positions (position-tracking-v2)" : "Position tracking (position-tracking-v2)")!;
  buttonByText(trackingBox, lang === "fr" ? "Suivre les positions" : "Track positions")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("crm pour pme"));
  expect(calls.find((c) => c.path === "/competitor-research/position-tracking")!.body.keywordSetId).toBe("s1");
  expect(box.textContent).toContain("+10"); // a measured difference, positive = positions lost
  expect(box.textContent).toContain(lang === "fr" ? "Inconnue" : "Unknown"); // an unmatched pair stays Unknown, never a zero
  expect(box.textContent).toContain("aucune observation dans la fenêtre précédente"); // with its reason
  expect(box.textContent).toContain(lang === "fr" ? "Critique : baisse de 10+ positions" : "Critical: 10+ position drop");
  expect(box.textContent).toContain(lang === "fr" ? "jamais un zéro" : "never a zero");
  expect(box.textContent).toContain("2026-10-02 → 2026-10-31 : acme.fr 4, beta.fr 5"); // equal-windows history, never merged
  // Alerts: strictly comparable pairs, before/after evidence, confounders, a draft action never executed.
  expect(box.textContent).toContain(lang === "fr" ? "Alertes (paires strictement comparables)" : "Alerts (strictly comparable pairs)");
  expect(box.textContent).toContain("4 → 14");
  expect(box.textContent).toContain(lang === "fr" ? "jamais une affirmation de causalité" : "never a causal claim");
  expect(box.textContent).toContain(lang === "fr" ? "Brouillon d’action suggéré" : "Suggested action draft");
});

it.each(["fr", "en"])("refuses an incomparable previous window with the incompatibilities listed, then reuses an observed window, in %s", async lang => {
  const { document } = dom(lang);
  const refusal = {
    refused: true,
    incompatibilities: ["fenêtres de longueurs différentes : 30 j ≠ 31 j"],
    requestedCohort: cohort,
    requestedPreviousCohort: { ...cohort, windowStart: "2026-10-01", windowEnd: "2026-10-31" },
    observedCohorts: [{ ...cohort, windowStart: "2026-10-02", windowEnd: "2026-10-31" }],
    note: "Fenêtres non comparables.",
  };
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/position-tracking": [refusal, trackingAnswer([trackingRow()])],
  });
  const box = await openPanelView(api, document, member);
  const trackingBox = bySummary(box, lang === "fr" ? "Suivi de positions (position-tracking-v2)" : "Position tracking (position-tracking-v2)")!;
  buttonByText(trackingBox, lang === "fr" ? "Suivre les positions" : "Track positions")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Comparaison refusée : fenêtres non comparables" : "Comparison refused: incomparable windows"));
  expect(box.textContent).toContain("fenêtres de longueurs différentes : 30 j ≠ 31 j");
  expect(box.textContent).toContain(lang === "fr" ? "jamais fusionné en un graphique" : "never merged into one chart");
  buttonByText(box, `${lang === "fr" ? "Comparer avec la fenêtre observée" : "Compare with the observed window"} 2026-10-02 → 2026-10-31`)!.click();
  await vi.waitFor(() => expect(calls.filter((c) => c.path === "/competitor-research/position-tracking")).toHaveLength(2));
  const last = calls.filter((c) => c.path === "/competitor-research/position-tracking")[1];
  expect(last.body.previousWindowStart).toBe("2026-10-02");
  expect(last.body.previousWindowEnd).toBe("2026-10-31");
  await vi.waitFor(() => expect(box.textContent).toContain("crm pour pme"));
});

it.each(["fr", "en"])("answers Unknown without any import for the tracking window, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 1 }] },
    "/competitor-research/position-tracking": { rows: [], data: [], unknownReason: "Aucun import pour cette cohorte sur cette fenêtre : rien n’est inventé.", note: "Suivi de positions." },
  });
  const box = await openPanelView(api, document, member);
  const trackingBox = bySummary(box, lang === "fr" ? "Suivi de positions (position-tracking-v2)" : "Position tracking (position-tracking-v2)")!;
  buttonByText(trackingBox, lang === "fr" ? "Suivre les positions" : "Track positions")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("Aucun import pour cette cohorte"));
});

it.each(["fr", "en"])("labels the competitor content change and AI SoV drop alerts with their evidence and drafts, and discloses the AI SoV coverage, in %s", async lang => {
  const { document } = dom(lang);
  const answered = trackingAnswer([trackingRow({ alert: "none" })], {
    alerts: [
      { alertId: "a2", kind: "competitor-content-change", keyword: "crm pour pme", norm: "crm pour pme", domain: "beta.fr", fromUrl: "https://beta.fr/crm", toUrl: "https://beta.fr/crm-v2", fromPosition: 2, toPosition: 2, evidenceIds: ["obs-1", "obs-4"] },
      { alertId: "a3", kind: "ai-sov-drop", domain: "acme.fr", sov: { before: { value: 0.75, numerator: 3, denominator: 4 }, now: { value: 0.4, numerator: 2, denominator: 5 } }, evidenceIds: ["ev-1", "ev-2", "ev-3", "ev-4", "ev-5"] },
    ] as Record<string, any>[],
    summary: {
      keywords: 1, matchedPairs: [{ domain: "acme.fr", matched: 1 }, { domain: "beta.fr", matched: 1 }],
      alertCounts: { warning: 0, critical: 0, "new-competitor-top-3": 0, "competitor-content-change": 1, "ai-sov-drop": 1 },
      samples: [{ domain: "acme.fr", observed: 30 }, { domain: "beta.fr", observed: 30 }],
      sampleMinimum: 30, insufficientSample: false, confidence: "medium",
    },
    aiSov: {
      enabled: true, reason: null,
      before: { value: 0.75, numerator: 3, denominator: 4 },
      now: { value: 0.4, numerator: 2, denominator: 5 },
    },
  });
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 1 }] },
    "/competitor-research/position-tracking": answered,
  });
  const box = await openPanelView(api, document, member);
  const trackingBox = bySummary(box, lang === "fr" ? "Suivi de positions (position-tracking-v2)" : "Position tracking (position-tracking-v2)")!;
  buttonByText(trackingBox, lang === "fr" ? "Suivre les positions" : "Track positions")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Changement de page déclarée d’un concurrent" : "Competitor declared page change"));
  // The content change line shows the declared URL change, never a guessed content change under the same URL.
  expect(box.textContent).toContain("crm pour pme — beta.fr : https://beta.fr/crm → https://beta.fr/crm-v2");
  // The AI SoV drop line shows the explicit numerators and denominators of both windows.
  expect(box.textContent).toContain(lang === "fr" ? "Baisse de SoV IA (mentions validées)" : "AI SoV drop (validated mentions)");
  expect(box.textContent).toContain("3/4 → 2/5");
  // The AI SoV coverage note is disclosed honestly: validated mentions only, behind the flag.
  expect(box.textContent).toContain(lang === "fr" ? "SoV IA incluse" : "AI SoV included");
  expect(box.textContent).toContain("COMPETITOR_AI_V1");
  // The AI SoV alert carries its own comparability note: validated mentions of both windows, never a proof of absence.
  expect(box.textContent).toContain(lang === "fr" ? "uniquement les mentions validées par un humain" : "only human-validated mentions");
  expect(box.textContent).toContain(lang === "fr" ? "Brouillon d’action suggéré" : "Suggested action draft");
});

it.each(["fr", "en"])("extends the no-alert message to the new kinds and discloses the disabled AI SoV coverage with its reason, in %s", async lang => {
  const { document } = dom(lang);
  const answered = trackingAnswer([trackingRow({ alert: "none" })], {
    aiSov: {
      enabled: false,
      reason: "Module IA derrière le drapeau COMPETITOR_AI_V1 (désactivé par défaut) : aucune alerte de baisse de SoV IA n’est calculée, jamais une preuve d’absence de baisse.",
      before: null, now: null,
    },
  });
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 1 }] },
    "/competitor-research/position-tracking": answered,
  });
  const box = await openPanelView(api, document, member);
  const trackingBox = bySummary(box, lang === "fr" ? "Suivi de positions (position-tracking-v2)" : "Position tracking (position-tracking-v2)")!;
  buttonByText(trackingBox, lang === "fr" ? "Suivre les positions" : "Track positions")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Aucune alerte" : "No alert"));
  // The no-alert message covers the five alert kinds, including the two new ones.
  expect(box.textContent).toContain(lang === "fr" ? "aucun changement de page déclarée d’un concurrent" : "no competitor declared page change");
  expect(box.textContent).toContain(lang === "fr" ? "aucune baisse de SoV IA sur mentions validées" : "no AI SoV drop on validated mentions");
  // Behind the disabled flag, the coverage note discloses the reason, never a proof of absence.
  expect(box.textContent).toContain(lang === "fr" ? "SoV IA non incluse" : "AI SoV not included");
  expect(box.textContent).toContain("COMPETITOR_AI_V1 (désactivé par défaut)");
});

/* ---- atlas screens (CR-08) ---- */

const atlasDomain = (over: Record<string, unknown> = {}) => ({
  domain: "acme.fr", isOwn: true, observedKeywords: 2, sharedKeywords: 2, missingKeywords: 0,
  referringDomains: 1, backlinkEdges: 1, lastObservedAt: "2026-11-20", methods: ["serp-import"],
  sample: 2, insufficientSample: false, evidenceIds: ["obs-1", "obs-2"], evidenceCount: 2, unknownReasons: [], ...over,
} as Record<string, any>);

const atlasAnswer = (over: Record<string, unknown> = {}) => ({
  panel: { id: "p1", version: 2, ownDomain: "acme.fr", competitors: ["beta.fr"] },
  cohort, observedCohorts: [cohort], methodCohort: "cc-2026-11",
  methodCohorts: [{ methodCohort: "cc-2026-11", edges: 3, lastSeen: "2026-11-20" }],
  metricVersion: "atlas-v1",
  domains: [
    atlasDomain(),
    atlasDomain({ domain: "beta.fr", isOwn: false, observedKeywords: 3, sharedKeywords: 2, missingKeywords: 1, referringDomains: 2, backlinkEdges: 2, sample: 3, evidenceIds: ["obs-3"], evidenceCount: 3 }),
  ],
  trend: [
    { windowStart: "2026-10-02", windowEnd: "2026-10-31", perDomain: { "acme.fr": 1, "beta.fr": 2 } },
    { windowStart: "2026-11-01", windowEnd: "2026-11-30", perDomain: { "acme.fr": 2, "beta.fr": 3 } },
  ],
  opportunity: {
    status: "retained", computationId: "c1", metricVersion: "gap-v1",
    formula: "Opportunité = Pondération d’écart × Pondération d’intention × Faisabilité (gap-v1, hypothèse pondérée transparente)",
    top: [{ keyword: "crm pour pme", gapType: "weak", score: 80 }], sum: 170, unknownReason: null,
  },
  aiShareOfVoice: { status: "unknown", reason: "La part de voix IA n’est mesurée qu’à partir de mentions validées (phase 3) : elle reste Unknown ici, jamais estimée." },
  traffic: { status: "unknown", reason: "Le trafic d’un concurrent n’est jamais présenté comme mesuré : sans import déclaré, il reste Unknown, jamais estimé." },
  summary: { sampleMinimum: 30, insufficientSample: false, confidence: "medium", competitors: 1 },
  note: "Atlas calculé en local dans une seule cohorte appariée et une seule cohorte de méthode.",
  ...over,
} as Record<string, any>);

it.each(["fr", "en"])("opens the atlas with per-domain KPI cards carrying denominators and windows, the equal-window trend, the retained opportunity and Unknown AI SoV and traffic, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/atlas": atlasAnswer(),
  });
  const box = await openPanelView(api, document, member);
  const atlasBox = bySummary(box, lang === "fr" ? "Atlas des concurrents (atlas-v1)" : "Competitor atlas (atlas-v1)")!;
  buttonByText(atlasBox, lang === "fr" ? "Ouvrir l’atlas" : "Open the atlas")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("cc-2026-11"));
  const call = calls.find((c) => c.path === "/competitor-research/atlas")!;
  expect(call.body.panelId).toBe("p1");
  expect(call.body.sampleMinimum).toBe(30);
  expect(box.textContent).toContain("atlas-v1");
  // every KPI carries its denominator and its window
  expect(box.textContent).toContain(lang === "fr"
    ? "Mots-clés observés : 3 / 3 observation(s) retenue(s) (2026-11-01 → 2026-11-30)"
    : "Observed keywords : 3 / 3 retained observation(s) (2026-11-01 → 2026-11-30)");
  expect(box.textContent).toContain(lang === "fr" ? "Domaines référents : 2 (2 arête(s))" : "Referring domains : 2 (2 edge(s))");
  // equal windows only, chronological, never merged
  expect(box.textContent).toContain("2026-10-02 → 2026-10-31 : acme.fr 1, beta.fr 2");
  // the top 5 opportunities of the retained keyword gap, never recomputed, formula visible
  expect(box.textContent).toContain("170");
  expect(box.textContent).toContain("Faisabilité");
  // AI SoV and traffic stay Unknown with their reasons, never estimated
  expect(box.textContent).toContain(lang === "fr" ? "Part de voix IA : Inconnue" : "AI share of voice : Unknown");
  expect(box.textContent).toContain("jamais présenté comme mesuré");
  // no Authority Score, ever
  expect(box.textContent).toContain(lang === "fr" ? "Aucun Authority Score n’est calculé" : "No Authority Score is computed");
  // evidence travels with every card
  expect([...box.querySelectorAll("details")].some((d) => d.querySelector("summary")?.textContent === (lang === "fr" ? "Preuves" : "Evidence"))).toBe(true);
});

it.each(["fr", "en"])("refuses an unmatched atlas window with the incompatibilities listed, then reuses the observed cohort, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/atlas": [
      { refused: true, incompatibilities: ["fenêtre : 2026-12-01 → 2026-12-31 ≠ 2026-11-01 → 2026-11-30"], observedCohort: cohort, note: "Cohortes non appariées." },
      atlasAnswer(),
    ],
  });
  const box = await openPanelView(api, document, member);
  const atlasBox = bySummary(box, lang === "fr" ? "Atlas des concurrents (atlas-v1)" : "Competitor atlas (atlas-v1)")!;
  buttonByText(atlasBox, lang === "fr" ? "Ouvrir l’atlas" : "Open the atlas")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Atlas refusé : cohortes non appariées" : "Atlas refused: unmatched cohorts"));
  expect(box.textContent).toContain("fenêtre : 2026-12-01 → 2026-12-31 ≠ 2026-11-01 → 2026-11-30");
  expect(box.textContent).toContain(lang === "fr" ? "jamais fusionné en un graphique" : "never merged into one chart");
  buttonByText(box, lang === "fr" ? "Utiliser la cohorte observée" : "Use the observed cohort")!.click();
  await vi.waitFor(() => expect(calls.filter((c) => c.path === "/competitor-research/atlas")).toHaveLength(2));
  const last = calls.filter((c) => c.path === "/competitor-research/atlas")[1];
  expect(last.body.windowStart).toBe("2026-11-01");
  expect(last.body.windowEnd).toBe("2026-11-30");
  await vi.waitFor(() => expect(box.textContent).toContain("170"));
});

it.each(["fr", "en"])("keeps every atlas KPI Unknown without an import and shows the empty state without a declared competitor, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 1 }] },
    "/competitor-research/atlas": {
      panel: { id: "p1", version: 2, ownDomain: "acme.fr", competitors: [] },
      cohort: null, observedCohorts: [], methodCohort: null, methodCohorts: [],
      metricVersion: "atlas-v1",
      domains: [atlasDomain({ observedKeywords: null, sharedKeywords: null, missingKeywords: null, referringDomains: null, backlinkEdges: null, sample: 0, lastObservedAt: null, methods: [], evidenceIds: [], evidenceCount: 0, unknownReasons: ["aucune cohorte d’observations retenue : les KPI mots-clés restent Unknown, rien n’est inventé"] })],
      trend: [],
      opportunity: { status: "unknown", computationId: null, metricVersion: null, formula: "Opportunité = Pondération d’écart × Pondération d’intention × Faisabilité (gap-v1, hypothèse pondérée transparente)", top: [], sum: null, unknownReason: "Aucun calcul d’écart de mots-clés conservé pour ce panneau : l’opportunité reste Unknown avec sa raison, jamais inventée." },
      aiShareOfVoice: { status: "unknown", reason: "phase 3" },
      traffic: { status: "unknown", reason: "jamais estimé" },
      summary: { sampleMinimum: 30, insufficientSample: false, confidence: "medium", competitors: 0 },
      note: "Ajoutez un concurrent pour comparer, aucune donnée ne sera récupérée avant un import que vous déclenchez.",
    },
  });
  const box = await openPanelView(api, document, member);
  const atlasBox = bySummary(box, lang === "fr" ? "Atlas des concurrents (atlas-v1)" : "Competitor atlas (atlas-v1)")!;
  buttonByText(atlasBox, lang === "fr" ? "Ouvrir l’atlas" : "Open the atlas")!.click();
  // The empty-state invitation is the backend's note, kept verbatim (FR) in both
  // languages: the wait itself targets the rendered atlas output, never the
  // section summary that already carries "atlas-v1" before any response.
  await vi.waitFor(() => expect(box.textContent).toContain("Ajoutez un concurrent pour comparer"));
  expect(box.textContent).toContain(lang === "fr" ? "Inconnue" : "Unknown"); // every KPI stays Unknown, never a zero
  expect(box.textContent).toContain("aucune cohorte d’observations retenue");
});

/* ---- traffic and market screens (CR-10) ---- */

const trafficAnswer = (over: Record<string, unknown> = {}) => ({
  panel: { id: "p1", version: 2, ownDomain: "acme.fr", competitors: ["beta.fr"] },
  cohort, observedCohorts: [cohort], methodCohort: "cc-2026-11",
  methodCohorts: [{ methodCohort: "cc-2026-11", edges: 3, lastSeen: "2026-11-20" }],
  computationId: "tm-1", panelId: "p1", panelVersion: 2,
  metricVersion: "traffic-market-v1", comparableWindows: true,
  rows: [
    { domain: "acme.fr", isOwn: true, kind: "measured", periodStart: "2026-11-01", periodEnd: "2026-11-30", visitsLow: null, visitsHigh: null, visitsPoint: 12000, channels: { organic: 9000, direct: 3000 }, confidence: "medium", method: "ga4", sampleSize: null, source: "ga4", evidenceId: "tr-own", unknownReason: null },
    { domain: "beta.fr", isOwn: false, kind: "estimated", periodStart: "2026-11-01", periodEnd: "2026-11-30", visitsLow: 8000, visitsHigh: 20000, visitsPoint: null, channels: {}, confidence: "low", method: "panel-tiers", sampleSize: 120, source: "import", evidenceId: "tr-rival", unknownReason: null },
  ],
  market: {
    players: [{ domain: "acme.fr", isOwn: true }, { domain: "beta.fr", isOwn: false }],
    keywordShares: [{ domain: "acme.fr", observedKeywords: 2, share: 50 }, { domain: "beta.fr", observedKeywords: 2, share: 50 }],
    backlinkShares: [{ domain: "acme.fr", edges: 1, share: 50 }, { domain: "beta.fr", edges: 1, share: 50 }],
    marketSize: { marketSizeId: "ms-1", panelId: "p1", marketName: "FR", sizeLow: 900000, sizeHigh: 1200000, unit: "visits", source: "Xerfi 2026", observedAt: "2026-11-15", note: null, importedBy: null, importedAt: "2026-12-01T10:00:00.000Z" },
  },
  overlap: {
    keywords: [{ domain: "beta.fr", sharedWithOwn: 2 }],
    referringDomains: [{ domain: "beta.fr", sharedWithOwn: 1 }],
  },
  summary: { cohort, methodCohort: "cc-2026-11", observedKeywordsTotal: 4, edgesTotal: 2, confidence: "medium" },
  note: "Trafic et marché calculés en local à partir des relevés importés.",
  ...over,
} as Record<string, any>);

it.each(["fr", "en"])("imports a measured own record then an estimated competitor, then shows the view with denominators everywhere, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/traffic/import": { added: 1, duplicates: [], total: 2, note: "Import autorisé de relevés de trafic, borné et déclenché par vous." },
    "/competitor-research/traffic-market": trafficAnswer(),
  });
  const box = await openPanelView(api, document, member);
  const trafficBox = bySummary(box, lang === "fr" ? "Trafic et marché (traffic-market-v1)" : "Traffic and market (traffic-market-v1)")!;
  // the honesty rule is displayed before any import
  expect(trafficBox.textContent).toContain(lang === "fr" ? "jamais en point" : "never a point");
  const importBox = bySummary(trafficBox, lang === "fr" ? "Importer un relevé de trafic" : "Import a traffic record")!;
  const selects = [...importBox.querySelectorAll("select")] as HTMLSelectElement[];
  const inputs = [...importBox.querySelectorAll("input")] as HTMLInputElement[];
  selects[0].value = "acme.fr";
  selects[1].value = "measured";
  inputs[0].value = "2026-11-01"; inputs[1].value = "2026-11-30";
  inputs[4].value = "12000"; // a measured point, own domain only
  buttonByText(importBox, lang === "fr" ? "Importer le relevé" : "Import the record")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "1 relevé(s) ajouté(s)" : "1 record(s) added"));
  const first = calls.find((c) => c.path === "/competitor-research/traffic/import")!;
  expect(first.body.rows[0]).toMatchObject({ domain: "acme.fr", kind: "measured", periodStart: "2026-11-01", periodEnd: "2026-11-30", visitsPoint: 12000, visitsLow: null, visitsHigh: null, source: "ga4" });
  selects[0].value = "beta.fr"; // a competitor: estimated with a range, never a point
  selects[1].value = "estimated";
  inputs[2].value = "8000"; inputs[3].value = "20000"; inputs[4].value = "";
  inputs[5].value = "panel-tiers";
  buttonByText(importBox, lang === "fr" ? "Importer le relevé" : "Import the record")!.click();
  await vi.waitFor(() => expect(calls.filter((c) => c.path === "/competitor-research/traffic/import")).toHaveLength(2));
  const second = calls.filter((c) => c.path === "/competitor-research/traffic/import")[1];
  expect(second.body.rows[0]).toMatchObject({ domain: "beta.fr", kind: "estimated", visitsLow: 8000, visitsHigh: 20000, visitsPoint: null, method: "panel-tiers" });
  await vi.waitFor(() => expect(box.textContent).toContain("traffic-market-v1"));
  // own traffic: measured, a point with its window; channels travel as imported
  expect(box.textContent).toContain(lang === "fr" ? "12000 (Mesuré) · 2026-11-01 → 2026-11-30" : "12000 (Measured) · 2026-11-01 → 2026-11-30");
  expect(box.textContent).toContain("organic : 9000");
  // competitor traffic: estimated range only, method and source travel, never the real traffic
  expect(box.textContent).toContain(lang === "fr" ? "8000 → 20000 (Estimé)" : "8000 → 20000 (Estimated)");
  expect(box.textContent).toContain("panel-tiers");
  expect(box.textContent).toContain(lang === "fr" ? "jamais le trafic réel du concurrent" : "never the competitor's real traffic");
  // shares carry their denominator, they are never market shares
  expect(box.textContent).toContain(lang === "fr" ? "dénominateur : 4" : "denominator : 4");
  expect(box.textContent).toContain("acme.fr : 2 / 4 = 50%");
  // the market size exists only imported, with source and observation date
  expect(box.textContent).toContain("900000 → 1200000 visits");
  expect(box.textContent).toContain("Xerfi 2026");
  expect(box.textContent).toContain(lang === "fr" ? "observée le 2026-11-15" : "observed on 2026-11-15");
  // the overlap stays an observed overlap, never an audience
  expect(box.textContent).toContain(lang === "fr" ? "jamais une audience réelle" : "never a real audience");
});

it.each(["fr", "en"])("refuses an unmatched traffic window, then reuses the observed cohort, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/traffic-market": [
      { refused: true, incompatibilities: ["fenêtre : 2026-12-01 → 2026-12-31 ≠ 2026-11-01 → 2026-11-30"], observedCohort: cohort, note: "Cohortes non appariées." },
      trafficAnswer(),
    ],
  });
  const box = await openPanelView(api, document, member);
  const trafficBox = bySummary(box, lang === "fr" ? "Trafic et marché (traffic-market-v1)" : "Traffic and market (traffic-market-v1)")!;
  const viewBox = bySummary(trafficBox, lang === "fr" ? "Vue trafic et marché" : "Traffic and market view")!;
  const inputs = [...viewBox.querySelectorAll("input")] as HTMLInputElement[];
  inputs[2].value = "2026-12-01"; inputs[3].value = "2026-12-31";
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue trafic et marché" : "Open the traffic and market view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Vue refusée : cohortes non appariées" : "View refused: unmatched cohorts"));
  expect(box.textContent).toContain("fenêtre : 2026-12-01 → 2026-12-31 ≠ 2026-11-01 → 2026-11-30");
  expect(box.textContent).toContain(lang === "fr" ? "jamais fusionnée en un graphique" : "never merged into one chart");
  buttonByText(box, lang === "fr" ? "Utiliser la cohorte observée" : "Use the observed cohort")!.click();
  await vi.waitFor(() => expect(calls.filter((c) => c.path === "/competitor-research/traffic-market")).toHaveLength(2));
  const last = calls.filter((c) => c.path === "/competitor-research/traffic-market")[1];
  expect(last.body.windowStart).toBe("2026-11-01");
  expect(last.body.windowEnd).toBe("2026-11-30");
  await vi.waitFor(() => expect(box.textContent).toContain("traffic-market-v1"));
});

it.each(["fr", "en"])("keeps traffic Unknown without an import and the market size Unknown without one, in %s", async lang => {
  const { document } = dom(lang);
  const unknownRow = (domain: string, isOwn: boolean) => ({ domain, isOwn, kind: null, periodStart: null, periodEnd: null, visitsLow: null, visitsHigh: null, visitsPoint: null, channels: null, confidence: null, method: null, sampleSize: null, source: null, evidenceId: null, unknownReason: `aucun relevé de trafic importé pour ${domain} : le trafic reste Unknown, jamais zéro, jamais estimé` });
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/traffic-market": trafficAnswer({
      cohort: null, observedCohorts: [], methodCohort: null, methodCohorts: [], comparableWindows: true,
      rows: [unknownRow("acme.fr", true), unknownRow("beta.fr", false)],
      market: {
        players: [{ domain: "acme.fr", isOwn: true }, { domain: "beta.fr", isOwn: false }],
        keywordShares: [{ domain: "acme.fr", observedKeywords: null, share: null }, { domain: "beta.fr", observedKeywords: null, share: null }],
        backlinkShares: [{ domain: "acme.fr", edges: null, share: null }, { domain: "beta.fr", edges: null, share: null }],
        marketSize: null,
      },
      overlap: { keywords: [{ domain: "beta.fr", sharedWithOwn: null }], referringDomains: [{ domain: "beta.fr", sharedWithOwn: null }] },
      summary: { cohort: null, methodCohort: null, observedKeywordsTotal: null, edgesTotal: null, confidence: "low" },
    }),
  });
  const box = await openPanelView(api, document, member);
  const trafficBox = bySummary(box, lang === "fr" ? "Trafic et marché (traffic-market-v1)" : "Traffic and market (traffic-market-v1)")!;
  buttonByText(trafficBox, lang === "fr" ? "Ouvrir la vue trafic et marché" : "Open the traffic and market view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("traffic-market-v1"));
  // no record: Unknown with its reason, never a zero
  expect(box.textContent).toContain(lang === "fr" ? "Trafic : Inconnu" : "Traffic : Unknown");
  expect(box.textContent).toContain("le trafic reste Unknown, jamais zéro, jamais estimé");
  // no market size import: Unknown, never computed, never invented
  expect(box.textContent).toContain(lang === "fr" ? "Aucune taille de marché importée" : "No market size imported");
  expect(box.textContent).toContain(lang === "fr" ? "jamais calculée, jamais inventée" : "never computed, never invented");
  // shares without a cohort or a sample stay Unknown with a null denominator
  expect(box.textContent).toContain(lang === "fr" ? "dénominateur : Inconnu" : "denominator : Unknown");
});

it.each(["fr", "en"])("shows the backend refusal verbatim when a measured competitor record is pushed, in %s", async lang => {
  const { document } = dom(lang);
  const base = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
  });
  const calls: Array<{ path: string; body: any }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/competitor-research/traffic/import") {
      return Promise.reject(new Error("Le trafic d’un concurrent n’est jamais mesuré : seul le domaine propre peut être importé comme mesuré (GA4, GSC ou relevé manuel)."));
    }
    return base.api(path, body);
  };
  const box = await openPanelView(api, document, member);
  const trafficBox = bySummary(box, lang === "fr" ? "Trafic et marché (traffic-market-v1)" : "Traffic and market (traffic-market-v1)")!;
  const importBox = bySummary(trafficBox, lang === "fr" ? "Importer un relevé de trafic" : "Import a traffic record")!;
  const selects = [...importBox.querySelectorAll("select")] as HTMLSelectElement[];
  const inputs = [...importBox.querySelectorAll("input")] as HTMLInputElement[];
  selects[0].value = "beta.fr"; // a competitor declared as measured: refused, never stored
  selects[1].value = "measured";
  inputs[0].value = "2026-11-01"; inputs[1].value = "2026-11-30";
  inputs[4].value = "5000";
  buttonByText(importBox, lang === "fr" ? "Importer le relevé" : "Import the record")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("jamais mesuré"));
  expect(box.querySelector('[role="status"]')!.textContent).toContain("GA4, GSC ou relevé manuel");
});

it.each(["fr", "en"])("imports a market size only as a range with its source and observation date, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/market-size/import": { marketSize: { marketSizeId: "ms-1", panelId: "p1", marketName: "FR", sizeLow: 900000, sizeHigh: 1200000, unit: "visits", source: "Xerfi 2026", observedAt: "2026-11-15", note: null, importedBy: null, importedAt: "2026-12-01T10:00:00.000Z" }, note: "Taille de marché importée avec sa source et sa date d’observation : jamais calculée par GTM Growth." },
    "/competitor-research/traffic-market": trafficAnswer(),
  });
  const box = await openPanelView(api, document, member);
  const trafficBox = bySummary(box, lang === "fr" ? "Trafic et marché (traffic-market-v1)" : "Traffic and market (traffic-market-v1)")!;
  const sizeBox = bySummary(trafficBox, lang === "fr" ? "Importer une taille de marché" : "Import a market size")!;
  const inputs = [...sizeBox.querySelectorAll("input")] as HTMLInputElement[];
  inputs[0].value = "FR"; inputs[1].value = "900000"; inputs[2].value = "1200000";
  inputs[4].value = "Xerfi 2026"; inputs[5].value = "2026-11-15";
  buttonByText(sizeBox, lang === "fr" ? "Importer la taille de marché" : "Import the market size")!.click();
  await vi.waitFor(() => expect(calls.filter((c) => c.path === "/competitor-research/market-size/import")).toHaveLength(1));
  const call = calls.find((c) => c.path === "/competitor-research/market-size/import")!;
  expect(call.body).toMatchObject({ panelId: "p1", marketName: "FR", sizeLow: 900000, sizeHigh: 1200000, unit: "visits", source: "Xerfi 2026", observedAt: "2026-11-15" });
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Taille de marché importée : FR — 900000 → 1200000 visits" : "Market size imported: FR — 900000 → 1200000 visits"));
  expect(box.textContent).toContain("jamais calculée par GTM Growth");
});

/* ---- advertising screens (CR-12) ---- */

const adsAnswer = (over: Record<string, unknown> = {}) => ({
  panel: { id: "p1", version: 2, ownDomain: "acme.fr", competitors: ["beta.fr"] },
  cohort, observedCohorts: [cohort], previousCohort: null,
  computationId: "ads-1", panelId: "p1", panelVersion: 2, metricVersion: "ads-v1",
  paidKeywords: [
    { domain: "acme.fr", keyword: "crm pme", norm: "crm pme", position: 3, observedAt: "2026-11-20", firstSeenAt: "2026-11-05", lastSeenAt: "2026-11-20", landingPage: "https://acme.fr/crm", adCopyId: null, previousPosition: 5, positionChange: 2 },
    { domain: "beta.fr", keyword: "essai crm", norm: "essai crm", position: 1, observedAt: "2026-11-25", firstSeenAt: "2026-11-20", lastSeenAt: "2026-11-25", landingPage: "https://beta.fr/essai", adCopyId: "c1", previousPosition: null, positionChange: null },
  ],
  adCopies: [
    { copyId: "c1", panelId: "p1", domain: "beta.fr", headline: "Essai gratuit CRM", description: "Installez en 5 minutes", displayUrl: "beta.fr", landingPage: "https://beta.fr/essai", firstSeenAt: "2026-11-20", lastSeenAt: "2026-11-25", sightings: 2, method: "serp-ad-import", evidenceId: "c1", importedBy: null, importedAt: "2026-12-01T10:00:00.000Z" },
  ],
  competitors: [
    { domain: "acme.fr", isOwn: true, paidKeywords: 1, sharedWithOwn: 1, uniqueKeywords: 0, spend: { spendId: "s1", panelId: "p1", domain: "acme.fr", spendLow: 1000, spendHigh: 2000, currency: "EUR", periodStart: "2026-11-01", periodEnd: "2026-11-30", source: "Google Ads export", confidence: "low", note: null, importedBy: null, importedAt: "2026-12-01T10:00:00.000Z" } },
    { domain: "beta.fr", isOwn: false, paidKeywords: 1, sharedWithOwn: 0, uniqueKeywords: 1, spend: null },
  ],
  landingPages: [
    { landingPage: "https://acme.fr/crm", domains: ["acme.fr"], paidKeywords: 1, adCopies: 0, lastSeenAt: "2026-11-20" },
    { landingPage: "https://beta.fr/essai", domains: ["beta.fr"], paidKeywords: 1, adCopies: 1, lastSeenAt: "2026-11-25" },
  ],
  unknownReason: null, confidence: "medium",
  summary: { observations: 3, copies: 1, spends: 1, matchedPairs: 1 },
  note: "Vue publicitaire calculée en local à partir des observations importées.",
  ...over,
} as Record<string, any>);

it.each(["fr", "en"])("hides the ads screens and shows the operator instruction while the flag is off, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: false, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
  });
  const box = await openPanelView(api, document, member);
  const adsBox = bySummary(box, lang === "fr" ? "Publicité (ads-v1)" : "Advertising (ads-v1)")!;
  // the flag gates the display too: no ads screens at all while off
  expect(adsBox.textContent).toContain("COMPETITOR_ADS_V1=true");
  expect(bySummary(adsBox, lang === "fr" ? "Importer une observation publicitaire" : "Import a paid observation")).toBeUndefined();
  expect(bySummary(adsBox, lang === "fr" ? "Vue publicitaire" : "Advertising view")).toBeUndefined();
});

it.each(["fr", "en"])("imports a paid observation with a verbatim copy and a spend range, then shows the view with matched changes only, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/ads/import": { added: 1, copiesAdded: 1, copySightings: [{ domain: "beta.fr", headline: "Essai gratuit CRM", firstSeenAt: "2026-11-20", lastSeenAt: "2026-11-25", sightings: 2 }], duplicates: [], cohort, total: 2, note: "Import publicitaire autorisé, borné et déclenché par vous." },
    "/competitor-research/ads/spend/import": { spend: { spendId: "s1", panelId: "p1", domain: "acme.fr", spendLow: 1000, spendHigh: 2000, currency: "EUR", periodStart: "2026-11-01", periodEnd: "2026-11-30", source: "Google Ads export", confidence: "low", note: null, importedBy: null, importedAt: "2026-12-01T10:00:00.000Z" }, note: "Dépense importée : jamais estimée par GTM Growth." },
    "/competitor-research/ads": adsAnswer(),
  });
  const box = await openPanelView(api, document, member);
  const adsBox = bySummary(box, lang === "fr" ? "Publicité (ads-v1)" : "Advertising (ads-v1)")!;
  expect(adsBox.textContent).toContain(lang === "fr" ? "jamais estimée" : "never estimated");
  const importBox = bySummary(adsBox, lang === "fr" ? "Importer une observation publicitaire" : "Import a paid observation")!;
  const inputs = [...importBox.querySelectorAll("input")] as HTMLInputElement[];
  inputs[2].value = "2026-11-01"; inputs[3].value = "2026-11-30"; // the matched cohort window
  inputs[4].value = "crm pme";
  inputs[5].value = "3"; // a paid position, an observed auction slot
  inputs[6].value = "2026-11-20";
  inputs[8].value = "Essai gratuit CRM"; // a verbatim copy travels with its sighting
  buttonByText(importBox, lang === "fr" ? "Importer l’observation publicitaire" : "Import the paid observation")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "1 observation(s) publicitaire(s) ajoutée(s)" : "1 paid observation(s) added"));
  const importCall = calls.find((c) => c.path === "/competitor-research/ads/import")!;
  expect(importCall.body.rows[0]).toMatchObject({ keyword: "crm pme", domain: "acme.fr", position: 3, observedAt: "2026-11-20", method: "serp-ad-import", headline: "Essai gratuit CRM" });
  expect(importCall.body).toMatchObject({ panelId: "p1", engine: "google", market: "FR", locale: "fr-FR", device: "all", depth: 10, windowStart: "2026-11-01", windowEnd: "2026-11-30" });
  expect(box.textContent).toContain(lang === "fr" ? "le texte verbatim ne change jamais" : "the verbatim text never changes");
  // spend: a range with its source, or nothing; never estimated
  const spendBox = bySummary(adsBox, lang === "fr" ? "Importer une dépense publicitaire" : "Import an ad spend")!;
  const spendSelects = [...spendBox.querySelectorAll("select")] as HTMLSelectElement[];
  const spendInputs = [...spendBox.querySelectorAll("input")] as HTMLInputElement[];
  spendSelects[1].value = "medium";
  spendInputs[0].value = "1000"; spendInputs[1].value = "2000";
  spendInputs[3].value = "2026-11-01"; spendInputs[4].value = "2026-11-30";
  spendInputs[5].value = "Google Ads export";
  buttonByText(spendBox, lang === "fr" ? "Importer la dépense" : "Import the spend")!.click();
  await vi.waitFor(() => expect(calls.filter((c) => c.path === "/competitor-research/ads/spend/import")).toHaveLength(1));
  expect(calls.find((c) => c.path === "/competitor-research/ads/spend/import")!.body).toMatchObject({ panelId: "p1", domain: "acme.fr", spendLow: 1000, spendHigh: 2000, currency: "EUR", periodStart: "2026-11-01", periodEnd: "2026-11-30", source: "Google Ads export", confidence: "medium" });
  await vi.waitFor(() => expect(box.textContent).toContain("1000 → 2000 EUR"));
  // the view: matched changes only, verbatim gallery, spend imported or Unknown
  const viewBox = bySummary(adsBox, lang === "fr" ? "Vue publicitaire" : "Advertising view")!;
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue publicitaire" : "Open the advertising view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("ads-v1"));
  expect(box.textContent).toContain("+2"); // a matched equal-window gain, displayed with its sign
  expect(box.textContent).toContain("2026-11-05 → 2026-11-20"); // first/last seen
  expect(box.textContent).toContain("Essai gratuit CRM"); // verbatim, never rewritten
  expect(box.textContent).toContain("2 × " + (lang === "fr" ? "observée" : "sighted"));
  expect(box.textContent).toContain("Google Ads export"); // the imported spend with its source
  expect(box.textContent).toContain(lang === "fr" ? "Inconnue — jamais estimée" : "Unknown — never estimated"); // a competitor without an import: never estimated
  expect(box.textContent).toContain(lang === "fr" ? "jamais une part d’audience" : "never an audience share");
  expect(box.textContent).toContain(lang === "fr" ? "Copies publicitaires (verbatim, jamais réécrites)" : "Ad copies (verbatim, never rewritten)");
});

it.each(["fr", "en"])("refuses an unmatched ads window, then reuses the observed cohort, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/ads": [
      { refused: true, incompatibilities: ["fenêtre : 2026-12-01 → 2026-12-31 ≠ 2026-11-01 → 2026-11-30"], observedCohort: cohort, note: "Cohortes publicitaires non appariées." },
      adsAnswer(),
    ],
  });
  const box = await openPanelView(api, document, member);
  const adsBox = bySummary(box, lang === "fr" ? "Publicité (ads-v1)" : "Advertising (ads-v1)")!;
  const viewBox = bySummary(adsBox, lang === "fr" ? "Vue publicitaire" : "Advertising view")!;
  const inputs = [...viewBox.querySelectorAll("input")] as HTMLInputElement[];
  inputs[2].value = "2026-12-01"; inputs[3].value = "2026-12-31"; // a window with no retained import
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue publicitaire" : "Open the advertising view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Vue refusée : fenêtres non appariées" : "View refused: unmatched windows"));
  expect(box.textContent).toContain("2026-12-01 → 2026-12-31 ≠ 2026-11-01 → 2026-11-30");
  buttonByText(box, lang === "fr" ? "Utiliser la cohorte observée" : "Use the observed cohort")!.click();
  await vi.waitFor(() => expect(calls.filter((c) => c.path === "/competitor-research/ads")).toHaveLength(2));
  const reused = calls.filter((c) => c.path === "/competitor-research/ads")[1];
  expect(reused.body).toMatchObject({ windowStart: "2026-11-01", windowEnd: "2026-11-30" }); // the observed cohort, reused in one click
  await vi.waitFor(() => expect(box.textContent).toContain("ads-v1"));
});

it.each(["fr", "en"])("keeps the ads view Unknown without any import, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/ads": adsAnswer({
      paidKeywords: [], adCopies: [], competitors: [
        { domain: "acme.fr", isOwn: true, paidKeywords: 0, sharedWithOwn: null, uniqueKeywords: null, spend: null },
        { domain: "beta.fr", isOwn: false, paidKeywords: 0, sharedWithOwn: null, uniqueKeywords: null, spend: null },
      ], landingPages: [],
      unknownReason: "aucune observation publicitaire importée pour cette fenêtre : les mots-clés payants restent Unknown, jamais zéro, jamais devinés",
      confidence: "low", summary: { observations: 0, copies: 0, spends: 0, matchedPairs: 0 },
    }),
  });
  const box = await openPanelView(api, document, member);
  const adsBox = bySummary(box, lang === "fr" ? "Publicité (ads-v1)" : "Advertising (ads-v1)")!;
  const viewBox = bySummary(adsBox, lang === "fr" ? "Vue publicitaire" : "Advertising view")!;
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue publicitaire" : "Open the advertising view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("ads-v1"));
  expect(box.textContent).toContain(lang === "fr" ? "Inconnu" : "Unknown");
  expect(box.textContent).toContain("jamais zéro, jamais devinés"); // no observation: Unknown, never zero
});

/* ---- PLA / shopping screens (CR-14) ---- */

const plaAnswer = (over: Record<string, unknown> = {}) => ({
  panel: { id: "p1", version: 2, ownDomain: "acme.fr", competitors: ["beta.fr"] },
  computationId: "plac1", panelId: "p1", panelVersion: 2, metricVersion: "pla-v1",
  positions: [
    { domain: "acme.fr", product: "Pack audit DPE", norm: "pack audit dpe", mode: "offer", priceLow: 490, priceHigh: 690, currency: "EUR", observedAt: "2026-11-20", firstSeenAt: "2026-11-05", lastSeenAt: "2026-11-20", method: "serp-shopping-import", source: "Shopping SERP", landingPage: "https://acme.fr/dpe", category: "diagnostic", copyId: "c1" },
    { domain: "beta.fr", product: "CRM Starter", norm: "crm starter", mode: "product", priceLow: 29, priceHigh: 29, currency: "EUR", observedAt: "2026-11-25", firstSeenAt: "2026-11-25", lastSeenAt: "2026-11-25", method: "pla-import", source: "Export PLA concurrent", landingPage: null, category: null, copyId: null },
  ],
  copies: [
    { copyId: "c1", panelId: "p1", domain: "acme.fr", copyText: "Audit DPE certifié en 48 h", landingPage: "https://acme.fr/dpe", firstSeenAt: "2026-11-05", lastSeenAt: "2026-11-20", sightings: 2, method: "serp-shopping-import", evidenceId: "c1", importedBy: null, importedAt: "2026-12-01T10:00:00.000Z" },
  ],
  competitors: [
    { domain: "acme.fr", isOwn: true, products: 1, priceLow: 490, priceHigh: 690, currency: "EUR", sharedWithOwn: 1, uniqueProducts: 0 },
    { domain: "beta.fr", isOwn: false, products: 1, priceLow: 29, priceHigh: 29, currency: "EUR", sharedWithOwn: 0, uniqueProducts: 1 },
  ],
  unknownReason: null, confidence: "medium",
  summary: { observations: 3, copies: 1 },
  note: "Vue PLA calculée en local à partir des observations importées.",
  ...over,
} as Record<string, any>);

it.each(["fr", "en"])("hides the PLA screens and shows the operator instruction while the flag is off, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: false, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
  });
  const box = await openPanelView(api, document, member);
  const plaBox = bySummary(box, "PLA / Shopping (pla-v1)")!;
  // the same Phase 2 flag gates the PLA display: no PLA screens at all while off
  expect(plaBox.textContent).toContain("COMPETITOR_ADS_V1=true");
  expect(bySummary(plaBox, lang === "fr" ? "Importer une observation PLA" : "Import a PLA observation")).toBeUndefined();
  expect(bySummary(plaBox, lang === "fr" ? "Vue PLA" : "PLA view")).toBeUndefined();
});

it.each(["fr", "en"])("imports a PLA observation with a dated price and its source, then shows the view with observed prices only, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/pla/import": { added: 1, copiesAdded: 1, copySightings: [{ domain: "acme.fr", copyText: "Audit DPE certifié en 48 h", firstSeenAt: "2026-11-05", lastSeenAt: "2026-11-20", sightings: 2 }], duplicates: [{ product: "CRM Starter", domain: "beta.fr", observedAt: "2026-11-25", keptObservationId: "obs-9" }], total: 4, note: "Import PLA autorisé, borné et déclenché par vous : un prix est toujours « observé le [date] via [source] », jamais un prix actuel." },
    "/competitor-research/pla": plaAnswer(),
  });
  const box = await openPanelView(api, document, member);
  const plaBox = bySummary(box, "PLA / Shopping (pla-v1)")!;
  expect(plaBox.textContent).toContain(lang === "fr" ? "jamais des prix actuels" : "never current prices");
  const importBox = bySummary(plaBox, lang === "fr" ? "Importer une observation PLA" : "Import a PLA observation")!;
  const selects = [...importBox.querySelectorAll("select")] as HTMLSelectElement[];
  const inputs = [...importBox.querySelectorAll("input")] as HTMLInputElement[];
  selects[0].value = "acme.fr";
  selects[1].value = "offer"; // an explicit offer mapping for a service, never guessed
  inputs[0].value = "Pack audit DPE";
  inputs[1].value = "490"; inputs[2].value = "690"; // the observed range, never a current price
  inputs[4].value = "2026-11-20";
  inputs[5].value = "Shopping SERP";
  inputs[6].value = "https://acme.fr/dpe";
  inputs[7].value = "diagnostic";
  inputs[8].value = "Audit DPE certifié en 48 h"; // a verbatim copy travels with its sighting
  buttonByText(importBox, lang === "fr" ? "Importer l’observation PLA" : "Import the PLA observation")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "1 observation(s) PLA ajoutée(s)" : "1 PLA observation(s) added"));
  const importCall = calls.find((c) => c.path === "/competitor-research/pla/import")!;
  expect(importCall.body.rows[0]).toMatchObject({ product: "Pack audit DPE", domain: "acme.fr", mode: "offer", priceLow: 490, priceHigh: 690, currency: "EUR", observedAt: "2026-11-20", method: "serp-shopping-import", source: "Shopping SERP", landingPage: "https://acme.fr/dpe", category: "diagnostic", copyText: "Audit DPE certifié en 48 h" });
  expect(importCall.body).toMatchObject({ panelId: "p1" });
  expect(box.textContent).toContain(lang === "fr" ? "le texte verbatim ne change jamais" : "the verbatim text never changes");
  expect(box.textContent).toContain("CRM Starter — beta.fr — 2026-11-25"); // a duplicate is reported with the kept observation, never merged
  expect(box.textContent).toContain(lang === "fr" ? "jamais un prix actuel" : "never a current price");
  // the view: observed positions only, every price with its date and source
  await vi.waitFor(() => expect(box.textContent).toContain("pla-v1"));
  const viewBox = bySummary(plaBox, lang === "fr" ? "Vue PLA" : "PLA view")!;
  expect(box.textContent).toContain("490 → 690 EUR");
  expect(box.textContent).toContain(lang === "fr" ? "observé le 2026-11-20 via Shopping SERP" : "observed on 2026-11-20 via Shopping SERP");
  expect(viewBox.querySelector("table")!.textContent).toContain(lang === "fr" ? "Offre" : "Offer"); // the explicit offer mode label
  expect(box.textContent).toContain("« Audit DPE certifié en 48 h »"); // verbatim, never rewritten
  expect(box.textContent).toContain("2 × " + (lang === "fr" ? "observée" : "sighted"));
  expect(box.textContent).toContain(lang === "fr" ? "Copies PLA (verbatim, jamais réécrites)" : "PLA copies (verbatim, never rewritten)");
  expect(box.textContent).toContain((lang === "fr" ? "partagés avec le domaine propre" : "shared with the own domain") + " : 1");
  expect(box.textContent).toContain("29 → 29 EUR"); // an observed point price is a range with equal bounds
  expect(box.textContent).toContain((lang === "fr" ? "Confiance" : "Confidence") + " : medium");
  expect(box.textContent).toContain(lang === "fr" ? "moyenne uniquement si chaque domaine déclaré a une observation PLA" : "medium only when every declared domain has a PLA observation");
});

it.each(["fr", "en"])("keeps the PLA view Unknown without any import, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/pla": plaAnswer({
      positions: [], copies: [],
      competitors: [
        { domain: "acme.fr", isOwn: true, products: 0, priceLow: null, priceHigh: null, currency: null, sharedWithOwn: null, uniqueProducts: null },
        { domain: "beta.fr", isOwn: false, products: 0, priceLow: null, priceHigh: null, currency: null, sharedWithOwn: null, uniqueProducts: null },
      ],
      unknownReason: "aucune observation PLA importée : les produits et les prix restent Unknown, jamais zéro, jamais devinés",
      confidence: "low", summary: { observations: 0, copies: 0 },
    }),
  });
  const box = await openPanelView(api, document, member);
  const plaBox = bySummary(box, "PLA / Shopping (pla-v1)")!;
  const viewBox = bySummary(plaBox, lang === "fr" ? "Vue PLA" : "PLA view")!;
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue PLA" : "Open the PLA view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("pla-v1"));
  expect(box.textContent).toContain(lang === "fr" ? "Inconnu" : "Unknown");
  expect(box.textContent).toContain("jamais zéro, jamais devinés"); // no observation: Unknown, never zero
});

it.each(["fr", "en"])("keeps the PLA overlap Unknown when the own domain has no PLA observation, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/pla": plaAnswer({
      positions: [
        { domain: "beta.fr", product: "CRM Starter", norm: "crm starter", mode: "product", priceLow: 29, priceHigh: 29, currency: "EUR", observedAt: "2026-11-25", firstSeenAt: "2026-11-25", lastSeenAt: "2026-11-25", method: "pla-import", source: "Export PLA concurrent", landingPage: null, category: null, copyId: null },
      ],
      copies: [],
      competitors: [
        { domain: "acme.fr", isOwn: true, products: 0, priceLow: null, priceHigh: null, currency: null, sharedWithOwn: null, uniqueProducts: null },
        { domain: "beta.fr", isOwn: false, products: 1, priceLow: 29, priceHigh: 29, currency: "EUR", sharedWithOwn: null, uniqueProducts: null },
      ],
      confidence: "low", summary: { observations: 1, copies: 0 },
    }),
  });
  const box = await openPanelView(api, document, member);
  const plaBox = bySummary(box, "PLA / Shopping (pla-v1)")!;
  const viewBox = bySummary(plaBox, lang === "fr" ? "Vue PLA" : "PLA view")!;
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue PLA" : "Open the PLA view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("pla-v1"));
  expect(box.textContent).toContain("29 → 29 EUR"); // the observed competitor price
  expect(box.textContent).toContain(lang === "fr" ? "Inconnu (aucune observation PLA du domaine propre)" : "Unknown (no PLA observation of the own domain)"); // an absent own side is never a zero overlap
  expect(box.textContent).toContain(lang === "fr" ? "Inconnu — jamais inventé" : "Unknown — never invented"); // no invented price range without an observation
  expect(box.textContent).toContain((lang === "fr" ? "Confiance" : "Confidence") + " : low");
});

/* ---- top pages / content gap screens (CR-16) ---- */

const topAnswer = (over: Record<string, unknown> = {}) => ({
  panel: { id: "p1", version: 2, ownDomain: "acme.fr", competitors: ["beta.fr"] },
  observedCohorts: [cohort],
  computationId: "tp1", panelId: "p1", panelVersion: 2, metricVersion: "toppages-v1", cohort,
  pages: [
    { domain: "acme.fr", isOwn: true, url: "https://acme.fr/crm", observedKeywords: 2, topKeyword: "logiciel crm", topPosition: 3, firstObservedAt: "2026-11-05", lastObservedAt: "2026-11-12", evidenceIds: ["r1", "r3"] },
    { domain: "acme.fr", isOwn: true, url: "https://acme.fr/guide-crm", observedKeywords: 1, topKeyword: "crm pme", topPosition: 8, firstObservedAt: "2026-11-10", lastObservedAt: "2026-11-10", evidenceIds: ["r2"] },
    { domain: "beta.fr", isOwn: false, url: "https://beta.fr/dpe", observedKeywords: 1, topKeyword: "audit dpe", topPosition: 1, firstObservedAt: "2026-11-15", lastObservedAt: "2026-11-15", evidenceIds: ["r4"] },
    { domain: "beta.fr", isOwn: false, url: "https://beta.fr/essai", observedKeywords: 1, topKeyword: "essai gratuit crm", topPosition: 2, firstObservedAt: "2026-11-16", lastObservedAt: "2026-11-16", evidenceIds: ["r6"] },
  ],
  contentGap: [
    { norm: "audit dpe", topic: "audit dpe", intent: null, competitorCoverage: [{ domain: "beta.fr", url: "https://beta.fr/dpe", position: 1, lastObservedAt: "2026-11-15" }], ownCoverage: null, gapType: "topic-missing", briefStatus: "none", evidenceIds: ["r4"] },
    { norm: "essai gratuit crm", topic: "essai gratuit crm", intent: null, competitorCoverage: [{ domain: "beta.fr", url: "https://beta.fr/essai", position: 2, lastObservedAt: "2026-11-16" }], ownCoverage: { url: null, position: 9, lastObservedAt: "2026-11-16" }, gapType: "page-unconfirmed", briefStatus: "none", evidenceIds: ["r5", "r6"] },
  ],
  cannibalisation: [
    { norm: "crm pme", topic: "crm pme", urls: [{ url: "https://acme.fr/crm", position: 4, lastObservedAt: "2026-11-05", evidenceIds: ["r1"] }, { url: "https://acme.fr/guide-crm", position: 8, lastObservedAt: "2026-11-10", evidenceIds: ["r2"] }], status: "candidate" },
  ],
  unknownReason: null, confidence: "medium",
  summary: { observations: 6, pages: 4, gapTopics: 2, cannibalisation: 1 },
  note: "Vue pages de contenu calculée en local à partir des observations importées d’une seule cohorte appariée : une page n’est jamais jugée, seulement observée.",
  ...over,
} as Record<string, any>);

it.each(["fr", "en"])("opens the top pages view with observed pages, gaps only on observed topics and candidates never verdicts, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/top-pages": topAnswer(),
  });
  const box = await openPanelView(api, document, member);
  const topBox = bySummary(box, lang === "fr" ? "Pages de contenu (toppages-v1)" : "Top pages (toppages-v1)")!;
  expect(topBox.textContent).toContain(lang === "fr" ? "une page n’est jamais jugée" : "a page is never judged");
  const viewBox = bySummary(topBox, lang === "fr" ? "Vue pages de contenu" : "Top pages view")!;
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue pages de contenu" : "Open the top pages view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("toppages-v1"));
  // observed pages: URL, observed keywords, top keyword, freshness, evidence — never judged
  const table = viewBox.querySelector("table")!;
  expect(table.textContent).toContain("https://acme.fr/crm");
  expect(table.textContent).toContain("logiciel crm");
  expect(table.textContent).toContain("2026-11-05 → 2026-11-12"); // first → last observation
  expect(table.textContent).toContain(lang === "fr" ? "(nous)" : "(us)");
  expect(box.textContent).toContain("https://beta.fr/dpe");
  // content gaps: only observed topics, coverage kept verbatim, never guessed
  expect(box.textContent).toContain(lang === "fr" ? "Écarts de contenu (sujets observés seulement, jamais devinés)" : "Content gaps (observed topics only, never guessed)");
  expect(box.textContent).toContain(lang === "fr" ? "audit dpe (sujet manquant)" : "audit dpe (topic missing)");
  expect(box.textContent).toContain(lang === "fr" ? "essai gratuit crm (page non confirmée)" : "essai gratuit crm (page unconfirmed)");
  expect(box.textContent).toContain(lang === "fr" ? "aucune observation propre" : "no own observation");
  expect(box.textContent).toContain(lang === "fr" ? "aucun brief n’est créé depuis cette vue" : "no brief is created from this view");
  // cannibalisation: a candidate with its URLs and evidence, never a verdict
  expect(box.textContent).toContain(lang === "fr" ? "Candidats de cannibalisation (jamais des verdicts)" : "Cannibalisation candidates (never verdicts)");
  expect(box.textContent).toContain("crm pme");
  expect(box.textContent).toContain(lang === "fr" ? "jamais un verdict : sa confirmation ou son rejet appartient à un relecteur" : "never a verdict: confirming or rejecting it belongs to a reviewer");
  expect(box.textContent).toContain((lang === "fr" ? "Confiance" : "Confidence") + " : medium");
  expect(box.textContent).toContain(lang === "fr" ? "moyenne uniquement si chaque domaine déclaré a une page observée" : "medium only when every declared domain has an observed page");
  expect(box.textContent).toContain(lang === "fr" ? "aucune heuristique de longueur ou de lisibilité" : "no length or readability heuristic");
});

it.each(["fr", "en"])("refuses an unmatched top pages cohort, then reuses the observed cohort, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/top-pages": [
      { refused: true, incompatibilities: ["fenêtre : 2026-12-01 → 2026-12-31 ≠ 2026-11-01 → 2026-11-30"], observedCohort: cohort, note: "Cohortes non appariées." },
      topAnswer(),
    ],
  });
  const box = await openPanelView(api, document, member);
  const topBox = bySummary(box, lang === "fr" ? "Pages de contenu (toppages-v1)" : "Top pages (toppages-v1)")!;
  const viewBox = bySummary(topBox, lang === "fr" ? "Vue pages de contenu" : "Top pages view")!;
  const inputs = [...viewBox.querySelectorAll("input")] as HTMLInputElement[];
  inputs[2].value = "2026-12-01"; inputs[3].value = "2026-12-31"; // a window with no retained import
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue pages de contenu" : "Open the top pages view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain(lang === "fr" ? "Vue refusée : cohortes non appariées" : "View refused: unmatched cohorts"));
  expect(box.textContent).toContain("fenêtre : 2026-12-01 → 2026-12-31 ≠ 2026-11-01 → 2026-11-30");
  buttonByText(box, lang === "fr" ? "Utiliser la cohorte observée" : "Use the observed cohort")!.click();
  await vi.waitFor(() => expect(calls.filter((c) => c.path === "/competitor-research/top-pages")).toHaveLength(2));
  const reused = calls.filter((c) => c.path === "/competitor-research/top-pages")[1];
  expect(reused.body).toMatchObject({ windowStart: "2026-11-01", windowEnd: "2026-11-30" }); // the observed cohort, reused in one click
  await vi.waitFor(() => expect(box.textContent).toContain("toppages-v1"));
});

it.each(["fr", "en"])("keeps the top pages view Unknown without any import, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/top-pages": topAnswer({
      cohort: null, observedCohorts: [],
      pages: [], contentGap: [], cannibalisation: [],
      unknownReason: "aucune observation importée pour cette cohorte : les pages dirigeant la visibilité restent Unknown, jamais zéro, jamais devinées",
      confidence: "low", summary: { observations: 0, pages: 0, gapTopics: 0, cannibalisation: 0 },
    }),
  });
  const box = await openPanelView(api, document, member);
  const topBox = bySummary(box, lang === "fr" ? "Pages de contenu (toppages-v1)" : "Top pages (toppages-v1)")!;
  const viewBox = bySummary(topBox, lang === "fr" ? "Vue pages de contenu" : "Top pages view")!;
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue pages de contenu" : "Open the top pages view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("toppages-v1"));
  expect(box.textContent).toContain(lang === "fr" ? "Pages de contenu : Inconnu" : "Top pages : Unknown");
  expect(box.textContent).toContain("jamais zéro, jamais devinées"); // no observation: Unknown, never zero (the exact CR-15 reason)
  expect(box.textContent).toContain((lang === "fr" ? "Confiance" : "Confidence") + " : low");
});
/* ---- display & creative intelligence screens (CR-18) ---- */

const displayAnswer = (over: Record<string, unknown> = {}) => ({
  panel: { id: "p1", version: 2, ownDomain: "acme.fr", competitors: ["beta.fr"] },
  computationId: "d1", panelId: "p1", panelVersion: 2, metricVersion: "display-v1",
  creatives: [
    {
      domain: "beta.fr", isOwn: false, headline: "Audit DPE en 48 h", body: "Intervention partout en France", cta: "Demander un devis",
      format: "display", platform: "Meta", thumbnailUrl: "https://cdn.beta.fr/dpe.png", landingPage: "https://beta.fr/dpe",
      firstSeenAt: "2026-11-05", lastSeenAt: "2026-11-25", sightings: 2, method: "manual-url", source: "Bibliothèque d’annonces Meta",
      claims: [
        { claimId: "cm1", creativeId: "cv1", claimText: "48 heures ouvrées", label: "claim", coveringFact: { factId: "fc1", factText: "Nos rapports sont remis sous 48 heures ouvrées", source: "Page tarifs, 2026-10-01" }, review: "covered" },
        { claimId: "cm2", creativeId: "cv1", claimText: "Résultat garanti en 48 heures", label: "claim", coveringFact: null, review: "for-review" },
      ],
      evidenceId: "cv1",
    },
    {
      domain: "acme.fr", isOwn: true, headline: "CRM pour PME", body: null, cta: null,
      format: "social", platform: "LinkedIn", thumbnailUrl: null, landingPage: null,
      firstSeenAt: "2026-11-10", lastSeenAt: "2026-11-10", sightings: 1, method: "manual-file", source: "Capture exportée manuellement",
      claims: [], evidenceId: "cv2",
    },
  ],
  confirmedFacts: [{ factId: "fc1", factText: "Nos rapports sont remis sous 48 heures ouvrées", source: "Page tarifs, 2026-10-01" }],
  claimsCovered: 1, claimsForReview: 1,
  unknownReason: null, confidence: "medium",
  summary: { creatives: 2, claims: 2, facts: 1, claimsCovered: 1, claimsForReview: 1 },
  note: "Vue créatifs calculée en local à partir des imports déclenchés par vous.",
  ...over,
} as Record<string, any>);

it.each(["fr", "en"])("hides the display screens and shows the operator instruction while the flag is off, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: false, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
  });
  const box = await openPanelView(api, document, member);
  const displayBox = bySummary(box, lang === "fr" ? "Créatifs display & social (display-v1)" : "Display & social creatives (display-v1)")!;
  // the same Phase 2 flag gates the creatives display: no screens at all while off
  expect(displayBox.textContent).toContain("COMPETITOR_ADS_V1=true");
  expect(bySummary(displayBox, lang === "fr" ? "Importer un créatif" : "Import a creative")).toBeUndefined();
  expect(bySummary(displayBox, lang === "fr" ? "Vue créatifs" : "Creatives view")).toBeUndefined();
});

it.each(["fr", "en"])("imports a creative with verbatim claims, declares a confirmed fact, then shows the honest view, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/display/creatives/import": { added: 1, duplicates: [], claimsAdded: 2, claimsDuplicates: 0, sightings: [], total: 1, note: "Import de créatifs autorisé, borné et déclenché par vous." },
    "/competitor-research/display/facts/import": { added: 1, duplicates: [], total: 1, note: "Faits confirmés déclarés par vous, verbatim avec leur source." },
    "/competitor-research/display": displayAnswer(),
  });
  const box = await openPanelView(api, document, member);
  const displayBox = bySummary(box, lang === "fr" ? "Créatifs display & social (display-v1)" : "Display & social creatives (display-v1)")!;
  expect(displayBox.textContent).toContain(lang === "fr" ? "jamais accusée automatiquement" : "never auto-accused");
  // creative import: every field is explicit, the thumbnail is an operator import, claims travel verbatim
  const importBox = bySummary(displayBox, lang === "fr" ? "Importer un créatif" : "Import a creative")!;
  const selects = [...importBox.querySelectorAll("select")] as HTMLSelectElement[];
  const inputs = [...importBox.querySelectorAll("input")] as HTMLInputElement[];
  const textarea = importBox.querySelector("textarea")!;
  selects[0].value = "beta.fr";
  selects[1].value = "display";
  selects[2].value = "manual-url";
  inputs[0].value = "Audit DPE en 48 h";
  inputs[1].value = "Intervention partout en France";
  inputs[2].value = "Demander un devis";
  inputs[3].value = "Meta";
  inputs[4].value = "https://cdn.beta.fr/dpe.png";
  inputs[5].value = "https://beta.fr/dpe";
  inputs[6].value = "2026-11-05";
  inputs[7].value = "2026-11-20";
  inputs[8].value = "Bibliothèque d’annonces Meta";
  textarea.value = "48 heures ouvrées\nRésultat garanti en 48 heures";
  buttonByText(importBox, lang === "fr" ? "Importer le créatif" : "Import the creative")!.click();
  await vi.waitFor(() => expect(importBox.textContent).toContain(lang === "fr" ? "1 créatif(s) ajouté(s), 2 affirmation(s) ajoutée(s), 1 créatif(s) conservé(s)." : "1 creative(s) added, 2 claim(s) added, 1 creative(s) retained."));
  const creativeCall = calls.find((c) => c.path === "/competitor-research/display/creatives/import")!;
  expect(creativeCall.body.rows[0]).toMatchObject({
    domain: "beta.fr", headline: "Audit DPE en 48 h", format: "display", method: "manual-url",
    thumbnailUrl: "https://cdn.beta.fr/dpe.png", landingPage: "https://beta.fr/dpe",
    firstSeen: "2026-11-05", lastSeen: "2026-11-20",
    claims: ["48 heures ouvrées", "Résultat garanti en 48 heures"], // verbatim, one per line, never verified here
  });
  // confirmed fact: the operator-declared comparison reference, always with its source
  const factsBox = bySummary(displayBox, lang === "fr" ? "Déclarer un fait confirmé" : "Declare a confirmed fact")!;
  const factInputs = [...factsBox.querySelectorAll("input")] as HTMLInputElement[];
  factInputs[0].value = "Nos rapports sont remis sous 48 heures ouvrées";
  factInputs[1].value = "Page tarifs, 2026-10-01";
  buttonByText(factsBox, lang === "fr" ? "Déclarer le fait" : "Declare the fact")!.click();
  await vi.waitFor(() => expect(factsBox.textContent).toContain(lang === "fr" ? "1 fait(s) confirmé(s) ajouté(s), 1 fait(s) conservé(s)." : "1 confirmed fact(s) added, 1 fact(s) retained."));
  // the view: verbatim cards, labelled claims, deterministic comparison to the declared facts
  const viewBox = bySummary(displayBox, lang === "fr" ? "Vue créatifs" : "Creatives view")!;
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue créatifs" : "Open the creatives view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("display-v1"));
  expect(box.textContent).toContain("« Audit DPE en 48 h »"); // verbatim, never rewritten
  expect(box.textContent).toContain("https://cdn.beta.fr/dpe.png"); // the explicitly imported thumbnail
  expect(box.textContent).toContain("2026-11-05 → 2026-11-25 · 2 ×"); // the dated sighting history
  expect(box.textContent).toContain(lang === "fr" ? "affirmation dans un créatif, pas un fait vérifié" : "claim in a creative, not a verified fact");
  expect(box.textContent).toContain(lang === "fr" ? "couverte par un fait confirmé : « Nos rapports sont remis sous 48 heures ouvrées » (Page tarifs, 2026-10-01)" : "covered by a confirmed fact : « Nos rapports sont remis sous 48 heures ouvrées » (Page tarifs, 2026-10-01)");
  expect(box.textContent).toContain(lang === "fr" ? "aucun fait confirmé ne la couvre : signalée pour relecture, jamais accusée automatiquement" : "no confirmed fact covers it: flagged for review, never auto-accused");
  expect(box.textContent).toContain("Résultat garanti en 48 heures");
  expect(box.textContent).toContain(lang === "fr" ? "CRM pour PME" : "CRM pour PME");
  expect(box.textContent).toContain(lang === "fr" ? "(nous)" : "(us)");
  expect(box.textContent).toContain(lang === "fr" ? "aucune accusation automatique n’existe dans ce module" : "no automatic accusation exists in this module");
  expect(box.textContent).toContain((lang === "fr" ? "Confiance" : "Confidence") + " : medium");
  expect(box.textContent).toContain(lang === "fr" ? "moyenne uniquement si chaque domaine déclaré a un créatif importé" : "medium only when every declared domain has an imported creative");
});

it.each(["fr", "en"])("keeps the creatives view Unknown without any import, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/display": displayAnswer({
      creatives: [], confirmedFacts: [], claimsCovered: 0, claimsForReview: 0,
      unknownReason: "aucun créatif importé : les créatifs display, vidéo et social des concurrents restent Unknown, jamais devinées, jamais inventées",
      confidence: "low", summary: { creatives: 0, claims: 0, facts: 0, claimsCovered: 0, claimsForReview: 0 },
    }),
  });
  const box = await openPanelView(api, document, member);
  const displayBox = bySummary(box, lang === "fr" ? "Créatifs display & social (display-v1)" : "Display & social creatives (display-v1)")!;
  const viewBox = bySummary(displayBox, lang === "fr" ? "Vue créatifs" : "Creatives view")!;
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue créatifs" : "Open the creatives view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("display-v1"));
  expect(box.textContent).toContain(lang === "fr" ? "Créatifs : Inconnu" : "Creatives : Unknown");
  expect(box.textContent).toContain("jamais devinées, jamais inventées"); // no import: Unknown, never zero
  expect(box.textContent).toContain((lang === "fr" ? "Confiance" : "Confidence") + " : low");
});

/* ---- AI visibility competitor screens (CR-20) ---- */

const aiVisibilityAnswer = (over: Record<string, unknown> = {}) => ({
  panel: { id: "p1", version: 2, ownDomain: "acme.fr", competitors: ["beta.fr"] },
  computationId: "av1", panelId: "p1", panelVersion: 2, metricVersion: "aivisibility-v1", judgeVersion: "answer-judge-v1",
  promptPool: [
    { promptId: "pr1", text: "Quel est le meilleur CRM pour PME ?", intent: "comparison", locale: "fr-FR", cohortId: "ac-11111111-2222", cohortStatus: "approved", source: "template-bank", status: "tracked" },
    { promptId: "pr2", text: "CRM pas cher pour une petite entreprise", intent: "comparison", locale: "fr-FR", cohortId: "ac-11111111-2222", cohortStatus: "approved", source: "manual", status: "tracked" },
  ],
  mentions: [
    { mentionId: "m1", answerId: "an1", promptId: "pr1", promptText: "Quel est le meilleur CRM pour PME ?", engine: "openai", observedAt: "2026-12-10", brand: "acme.fr", isOwn: true, claimVerbatim: "Acme CRM est un CRM fiable pour les PME", citationUrl: "https://acme.fr/crm", citationHost: "acme.fr", hostClass: "own", humanReview: "confirmed", reviewedBy: "u1", reviewedAt: "2026-12-11", reviewFacts: ["fc1"], sentiment: "positive", confidence: "medium", evidenceId: "m1" },
    { mentionId: "m2", answerId: "an2", promptId: "pr2", promptText: "CRM pas cher pour une petite entreprise", engine: "mistral", observedAt: "2026-12-10", brand: "beta.fr", isOwn: false, claimVerbatim: "Beta est un choix coûteux pour les PME", citationUrl: null, citationHost: null, hostClass: null, humanReview: "confirmed", reviewedBy: "u1", reviewedAt: "2026-12-11", reviewFacts: [], sentiment: "negative", confidence: "low", evidenceId: "m2" },
    { mentionId: "m3", answerId: "an3", promptId: "pr1", promptText: "Quel est le meilleur CRM pour PME ?", engine: "openai", observedAt: "2026-12-09", brand: "beta.fr", isOwn: false, claimVerbatim: "Beta, mention en attente", citationUrl: "https://beta.fr/offre", citationHost: "beta.fr", hostClass: "competitor", humanReview: "pending", reviewedBy: null, reviewedAt: null, reviewFacts: [], sentiment: "mixed", confidence: "low", evidenceId: "m3" },
  ],
  sov: {
    formula: "SoV = mentions validées de la marque / mentions validées totales du panneau", totalValidated: 2,
    brands: [
      { brand: "acme.fr", sov: { value: 0.5, numerator: 1, denominator: 2 } },
      { brand: "beta.fr", sov: { value: 0.5, numerator: 1, denominator: 2 } },
    ],
  },
  sovByEngine: [
    { engine: "mistral", validated: 1, sampleConfidence: { level: "low", responses: 1, minimumMedium: 30, minimumHigh: 100 }, brands: [{ brand: "acme.fr", sov: { value: 0, numerator: 0, denominator: 1 } }, { brand: "beta.fr", sov: { value: 1, numerator: 1, denominator: 1 } }] },
    { engine: "openai", validated: 1, sampleConfidence: { level: "low", responses: 2, minimumMedium: 30, minimumHigh: 100 }, brands: [{ brand: "acme.fr", sov: { value: 1, numerator: 1, denominator: 1 } }, { brand: "beta.fr", sov: { value: 0, numerator: 0, denominator: 1 } }] },
  ],
  citationGap: {
    hosts: [{ host: "acme.fr", class: "own", validatedMentions: 1 }],
    ownHosts: ["acme.fr"], competitorHosts: [], thirdPartyHosts: [],
    mentionsWithoutCitation: [{ mentionId: "m2", brand: "beta.fr", claimVerbatim: "Beta est un choix coûteux pour les PME" }],
  },
  comparison: [
    { brand: "acme.fr", isOwn: true, sov: { value: 0.5, numerator: 1, denominator: 2 }, citationRate: { value: 1, numerator: 1, denominator: 1 }, recommendationProminence: { value: 0.98, numerator: 98, denominator: 100 }, sentiment: { positive: 1, negative: 0, mixed: 0, unknown: 0, net: 1 }, validatedMentions: 1 },
    { brand: "beta.fr", isOwn: false, sov: { value: 0.5, numerator: 1, denominator: 2 }, citationRate: { value: 0, numerator: 0, denominator: 1 }, recommendationProminence: { value: null, numerator: 0, denominator: 0 }, sentiment: { positive: 0, negative: 1, mixed: 0, unknown: 0, net: -1 }, validatedMentions: 1 },
  ],
  budget: [{ cohortId: "ac-11111111-2222", status: "approved", budgetPerDay: 5, used: 0 }],
  unknownReason: null, confidence: "low",
  summary: { cohorts: 1, prompts: 2, answers: 3, mentions: 3, validated: 2, pending: 1, rejected: 0 },
  note: "Vue de visibilité IA calculée en local à partir des réponses importées.",
  ...over,
} as Record<string, any>);

it.each(["fr", "en"])("hides the AI visibility screens and shows the operator instruction while the flag is off, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: true, aiEnabled: false, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
  });
  const box = await openPanelView(api, document, member);
  const aiBox = bySummary(box, lang === "fr" ? "Visibilité IA concurrente (aivisibility-v1)" : "AI visibility competitor (aivisibility-v1)")!;
  // the Phase 3 flag gates the whole module: no AI screens at all while off
  expect(aiBox.textContent).toContain("COMPETITOR_AI_V1=true");
  expect(bySummary(aiBox, lang === "fr" ? "Créer une cohorte de prompts" : "Create a prompt cohort")).toBeUndefined();
  expect(bySummary(aiBox, lang === "fr" ? "Importer une réponse IA" : "Import an AI answer")).toBeUndefined();
  expect(bySummary(aiBox, lang === "fr" ? "Vue visibilité IA" : "AI visibility view")).toBeUndefined();
});

it.each(["fr", "en"])("creates a prompt cohort, adds prompts, then opens the honest validated-only view, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: false, aiEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/ai-visibility/cohort/create": { cohort: { cohortId: "ac-11111111-2222", status: "hypothesis", budgetPerDay: 0, prompts: [{ promptId: "pr1", text: "Quel est le meilleur CRM pour PME ?" }, { promptId: "pr2", text: "CRM pas cher pour une petite entreprise" }] }, duplicates: [], note: "Chaque prompt issu de la banque de modèles est étiqueté Hypothèse." },
    "/competitor-research/ai-visibility/cohort/prompts/add": { added: [{ promptId: "pr3", text: "Comparatif CRM PME 2026" }], duplicates: [], cohort: { cohortId: "ac-11111111-2222" }, note: "Ajout borné, doublons jamais fusionnés." },
    "/competitor-research/ai-visibility": aiVisibilityAnswer(),
  });
  const box = await openPanelView(api, document, member);
  const aiBox = bySummary(box, lang === "fr" ? "Visibilité IA concurrente (aivisibility-v1)" : "AI visibility competitor (aivisibility-v1)")!;
  expect(aiBox.textContent).toContain(lang === "fr" ? "aucun moteur n’est appelé, aucun scraping" : "no engine is called, no scraping");
  // a member never sees the administrator approval screens
  expect(bySummary(aiBox, lang === "fr" ? "Approuver ou archiver une cohorte (administrateur)" : "Approve or archive a cohort (administrator)")).toBeUndefined();
  // cohort creation: offer-bound, prompts typed here are the operator's own words
  const cohortBox = bySummary(aiBox, lang === "fr" ? "Créer une cohorte de prompts" : "Create a prompt cohort")!;
  const inputs = [...cohortBox.querySelectorAll("input")] as HTMLInputElement[];
  const textarea = cohortBox.querySelector("textarea")!;
  inputs[0].value = "CRM pour PME";
  inputs[1].value = "fr-FR";
  inputs[2].value = "comparison";
  inputs[3].value = "Qui est cité quand les acheteurs demandent un CRM ?";
  textarea.value = "Quel est le meilleur CRM pour PME ?\nCRM pas cher pour une petite entreprise";
  buttonByText(cohortBox, lang === "fr" ? "Créer la cohorte" : "Create the cohort")!.click();
  await vi.waitFor(() => expect(cohortBox.textContent).toContain("ac-11111111-2222"));
  expect(cohortBox.textContent).toContain(lang === "fr" ? "2 prompt(s), doublons signalés avec le prompt conservé, jamais fusionnés." : "2 prompt(s), duplicates reported with the kept prompt, never merged.");
  const createCall = calls.find((call) => call.path === "/competitor-research/ai-visibility/cohort/create")!;
  expect(createCall.body).toMatchObject({
    panelId: "p1", offer: "CRM pour PME", locale: "fr-FR", intent: "comparison",
    measurementObjective: "Qui est cité quand les acheteurs demandent un CRM ?",
    prompts: ["Quel est le meilleur CRM pour PME ?", "CRM pas cher pour une petite entreprise"], // the operator's own words, never a hypothesis
  });
  // prompt additions to one cohort: bounded, duplicates never merged
  const addBox = bySummary(aiBox, lang === "fr" ? "Ajouter des prompts à une cohorte" : "Add prompts to a cohort")!;
  const addInputs = [...addBox.querySelectorAll("input")] as HTMLInputElement[];
  const addTextarea = addBox.querySelector("textarea")!;
  addInputs[0].value = "ac-11111111-2222";
  addTextarea.value = "Comparatif CRM PME 2026";
  buttonByText(addBox, lang === "fr" ? "Ajouter les prompts" : "Add the prompts")!.click();
  await vi.waitFor(() => expect(addBox.textContent).toContain(lang === "fr" ? "1 prompt(s) ajouté(s)" : "1 prompt(s) added"));
  expect(calls.find((call) => call.path === "/competitor-research/ai-visibility/cohort/prompts/add")!.body).toMatchObject({ panelId: "p1", cohortId: "ac-11111111-2222", prompts: ["Comparatif CRM PME 2026"] });
  // the deterministic view: prompt pool labelled by origin, validated-only SoV, citation gaps, local judge
  const viewBox = bySummary(aiBox, lang === "fr" ? "Vue visibilité IA" : "AI visibility view")!;
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue visibilité IA" : "Open the AI visibility view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("answer-judge-v1"));
  expect(box.textContent).toContain(lang === "fr" ? "Réservoir de prompts (étiquetés par origine)" : "Prompt pool (labelled by origin)");
  expect(box.textContent).toContain("Quel est le meilleur CRM pour PME ?"); // verbatim, never rewritten
  expect(box.textContent).toContain(lang === "fr" ? "il ne devient suivi que lorsqu’une réponse conservée le référence" : "it only becomes tracked when a retained answer references it");
  // mentions: verbatim claims, engine label, human review, judge heuristics
  expect(box.textContent).toContain("Acme CRM est un CRM fiable pour les PME");
  expect(box.textContent).toContain(lang === "fr" ? "en attente de relecture" : "pending review");
  expect(box.textContent).toContain(lang === "fr" ? "confirmée" : "confirmed");
  expect(box.textContent).toContain("https://acme.fr/crm");
  expect(box.textContent).toContain(lang === "fr" ? "Une mention rejetée ne compte nulle part" : "A rejected mention counts nowhere");
  expect(box.textContent).toContain(lang === "fr" ? "aucune (un écart signalé, jamais une citation inventée)" : "none (a reported gap, never an invented citation)");
  // Share of Voice: validated mentions only, formula and denominator always shown
  expect(box.textContent).toContain("SoV = mentions validées de la marque / mentions validées totales du panneau");
  expect(box.textContent).toContain(lang === "fr" ? "mentions validées totales du panneau" : "panel total validated mentions");
  expect(box.textContent).toContain("1 / 2 = 50%");
  // per engine, never pooled: each engine keeps its own denominator
  expect(box.textContent).toContain(lang === "fr" ? "Par moteur (jamais mis en commun)" : "Per engine (never pooled)");
  expect(box.textContent).toContain(lang === "fr" ? "Les moteurs et les origines ne sont jamais mis en commun" : "Engines and origins are never pooled");
  // citation gap: classified hosts, the citation-less mention stays a reported gap
  expect(box.textContent).toContain(lang === "fr" ? "Écarts de citation (hôtes classés)" : "Citation gap (classified hosts)");
  expect(box.textContent).toContain(lang === "fr" ? "hôte propre" : "own host");
  expect(box.textContent).toContain("Beta est un choix coûteux pour les PME");
  // comparison: explicit numerators and denominators, local judge, never verdicts
  expect(box.textContent).toContain(lang === "fr" ? "Comparaison (juge local answer-judge-v1, jamais un verdict)" : "Comparison (local judge answer-judge-v1, never a verdict)");
  expect(box.textContent).toContain(lang === "fr" ? "jamais des verdicts" : "never verdicts");
  // declared budgets: never consumed, no API collection exists
  expect(box.textContent).toContain(lang === "fr" ? "Budgets déclarés (jamais consommés ici)" : "Declared budgets (never consumed here)");
  expect(box.textContent).toContain(lang === "fr" ? "budget par jour" : "budget per day");
  expect(box.textContent).toContain(lang === "fr" ? "Aucune collecte API n’existe dans ce module" : "No API collection exists in this module");
  expect(box.textContent).toContain((lang === "fr" ? "Confiance" : "Confidence") + " : low");
  expect(box.textContent).toContain(lang === "fr" ? "moyenne uniquement sur un échantillon validé suffisant où chaque domaine déclaré est mentionné" : "medium only on a sufficient validated sample where every declared domain is mentioned");
});

it.each(["fr", "en"])("reviews a pending mention with its named facts, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: false, aiEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/ai-visibility": aiVisibilityAnswer(),
    "/competitor-research/ai-visibility/mention/review": { mention: { mentionId: "m3", humanReview: "rejected", reviewFacts: ["fc1"] }, note: "Un faux positif ne reste jamais." },
  });
  const box = await openPanelView(api, document, member);
  const aiBox = bySummary(box, lang === "fr" ? "Visibilité IA concurrente (aivisibility-v1)" : "AI visibility competitor (aivisibility-v1)")!;
  const viewBox = bySummary(aiBox, lang === "fr" ? "Vue visibilité IA" : "AI visibility view")!;
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue visibilité IA" : "Open the AI visibility view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("answer-judge-v1"));
  // the pending mention carries its own review controls; the named facts travel with the review
  const factsInput = ([...viewBox.querySelectorAll("table input")] as HTMLInputElement[])[0];
  factsInput.value = "fc1";
  buttonByText(viewBox, lang === "fr" ? "Rejeter" : "Reject")!.click();
  await vi.waitFor(() => expect(calls.filter((call) => call.path === "/competitor-research/ai-visibility/mention/review")).toHaveLength(1));
  expect(calls.find((call) => call.path === "/competitor-research/ai-visibility/mention/review")!.body).toMatchObject({ panelId: "p1", mentionId: "m3", decision: "reject", reviewFacts: ["fc1"] });
  // the view is rerun after the review: only the current retained evidence is ever shown
  await vi.waitFor(() => expect(calls.filter((call) => call.path === "/competitor-research/ai-visibility")).toHaveLength(2));
});

it.each(["fr", "en"])("keeps the AI visibility view Unknown without any import, in %s", async lang => {
  const { document } = dom(lang);
  const { api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: false, aiEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/ai-visibility": aiVisibilityAnswer({
      promptPool: [], mentions: [],
      sov: { formula: "SoV = mentions validées de la marque / mentions validées totales du panneau", totalValidated: 0, brands: [{ brand: "acme.fr", sov: { value: null, numerator: 0, denominator: 0 } }, { brand: "beta.fr", sov: { value: null, numerator: 0, denominator: 0 } }] },
      sovByEngine: [],
      citationGap: { hosts: [], ownHosts: [], competitorHosts: [], thirdPartyHosts: [], mentionsWithoutCitation: [] },
      comparison: [],
      budget: [{ cohortId: "ac-11111111-2222", status: "hypothesis", budgetPerDay: 0, used: 0 }],
      unknownReason: "aucune réponse IA importée : la visibilité IA des concurrents reste Unknown, jamais devinée, jamais inventée",
      confidence: "low",
      summary: { cohorts: 1, prompts: 0, answers: 0, mentions: 0, validated: 0, pending: 0, rejected: 0 },
    }),
  });
  const box = await openPanelView(api, document, member);
  const aiBox = bySummary(box, lang === "fr" ? "Visibilité IA concurrente (aivisibility-v1)" : "AI visibility competitor (aivisibility-v1)")!;
  const viewBox = bySummary(aiBox, lang === "fr" ? "Vue visibilité IA" : "AI visibility view")!;
  buttonByText(viewBox, lang === "fr" ? "Ouvrir la vue visibilité IA" : "Open the AI visibility view")!.click();
  await vi.waitFor(() => expect(box.textContent).toContain("answer-judge-v1"));
  expect(box.textContent).toContain(lang === "fr" ? "Visibilité IA : Inconnu" : "AI visibility : Unknown");
  expect(box.textContent).toContain("jamais devinée, jamais inventée"); // the exact CR-19 reason
  expect(box.textContent).toContain((lang === "fr" ? "Confiance" : "Confidence") + " : low");
});

it.each(["fr", "en"])("lets an administrator approve a cohort with its declared budget or archive it, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: false, aiEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/ai-visibility/cohort/approve": { cohort: { cohortId: "ac-11111111-2222", status: "approved", budgetPerDay: 5 }, note: "Le budget est déclaratif : aucune collecte n’existe." },
    "/competitor-research/ai-visibility/cohort/archive": { cohort: { cohortId: "ac-11111111-2222", status: "archived", budgetPerDay: 5 }, note: "Archivage doux : les preuves restent consultables." },
    "/competitor-research/ai-visibility": aiVisibilityAnswer(),
  });
  const box = await openPanelView(api, document, admin);
  const aiBox = bySummary(box, lang === "fr" ? "Visibilité IA concurrente (aivisibility-v1)" : "AI visibility competitor (aivisibility-v1)")!;
  const adminBox = bySummary(aiBox, lang === "fr" ? "Approuver ou archiver une cohorte (administrateur)" : "Approve or archive a cohort (administrator)")!;
  const adminInputs = [...adminBox.querySelectorAll("input")] as HTMLInputElement[];
  adminInputs[0].value = "ac-11111111-2222";
  adminInputs[1].value = "5";
  buttonByText(adminBox, lang === "fr" ? "Approuver la cohorte" : "Approve the cohort")!.click();
  await vi.waitFor(() => expect(adminBox.textContent).toContain(lang === "fr" ? "approuvée" : "approved"));
  expect(calls.find((call) => call.path === "/competitor-research/ai-visibility/cohort/approve")!.body).toMatchObject({ panelId: "p1", cohortId: "ac-11111111-2222", budgetPerDay: 5 }); // the declared per-day budget
  buttonByText(adminBox, lang === "fr" ? "Archiver la cohorte" : "Archive the cohort")!.click();
  await vi.waitFor(() => expect(adminBox.textContent).toContain(lang === "fr" ? "archivée" : "archived"));
  expect(calls.find((call) => call.path === "/competitor-research/ai-visibility/cohort/archive")!.body).toMatchObject({ panelId: "p1", cohortId: "ac-11111111-2222" });
});


/* ---------------- evidence-grounded assistant console UI (CR-29, spec §6) ---------------- */

const assistantAnswerRow = (over: Record<string, unknown> = {}) => ({
  answerId: "an-11111111-aaaa", panelId: "p1", panelVersion: 2, questionKind: "explain-gap", target: "gap:comp-1",
  questionVerbatim: null,
  summary: "L’écart gap-v1 porte sur 3 mots-clés : 1 manquants, 1 faibles, 1 forts.",
  evidence: [{ evidenceId: "obs-1", date: "2026-11-05T00:00:00.000Z", method: "serp-import" }],
  hypotheses: [{ label: "Hypothèse", text: "Le contenu propre est absent du top 10 pour ce mot-clé." }],
  actions: [{ text: "Créer une page pour « crm pour pme »", evidenceIds: ["obs-1"], owner: "member", priority: "high", status: "proposed" }],
  unknowns: [{ reason: "Échantillon insuffisant : la confiance reste low, jamais gonflée." }],
  confidence: "low", helpful: null, metricVersion: "assistant-answer-v1", computedAt: "2026-12-18T09:00:00.000Z",
  ...over,
}) as Record<string, any>;

const assistantCorrectionRow = {
  correctionId: "co-1", panelId: "p1", answerId: "an-11111111-aaaa",
  claim: "Le mot-clé est fort", correction: "Il est partagé", reason: "Relecture du panneau",
  correctedBy: "member", correctedAt: "2026-12-18T10:00:00.000Z",
};

it.each(["fr", "en"])("keeps the assistant screens hidden while the flag is off, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: false, aiEnabled: true, assistantEnabled: false, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
  });
  const box = await openPanelView(api, document, member);
  expect(box.textContent).toContain("COMPETITOR_ASSISTANT_V1"); // the honest operator instruction, never a half-enabled interface
  expect(bySummary(box, lang === "fr" ? "Poser une question structurée" : "Ask a structured question")).toBeUndefined(); // no assistant screens at all while off
  expect(calls.every((call) => !call.path.startsWith("/competitor-research/assistant/"))).toBe(true); // no assistant route is ever called while off
});

it.each(["fr", "en"])("asks a structured question behind the flag and renders the evidence card, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: false, aiEnabled: false, assistantEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/assistant/ask": { answer: assistantAnswerRow({ questionVerbatim: "Explique-moi ce tableau d’écart" }), corrections: [], metricVersion: "assistant-answer-v1", note: "Copilote déterministe et local." },
  });
  const box = await openPanelView(api, document, member);
  const assistantBox = bySummary(box, lang === "fr" ? "Assistant fondé sur les preuves (assistant-answer-v1)" : "Evidence-grounded assistant (assistant-answer-v1)")!;
  const askBox = bySummary(assistantBox, lang === "fr" ? "Poser une question structurée" : "Ask a structured question")!;
  const askInputs = [...askBox.querySelectorAll("input")] as HTMLInputElement[];
  askInputs[0].value = "Explique-moi ce tableau d’écart"; // the free-text question: kept verbatim, never parsed
  buttonByText(askBox, lang === "fr" ? "Poser la question" : "Ask the question")!.click();
  await vi.waitFor(() => expect(askBox.textContent).toContain("1 manquants"));
  expect(askBox.textContent).toContain("obs-1"); // every claim cites its retained evidence
  expect(askBox.textContent).toContain("serp-import"); // the evidence method is shown, never invented
  expect(askBox.textContent).toContain("Explique-moi ce tableau d’écart"); // verbatim, never parsed
  expect(askBox.textContent).toContain(lang === "fr" ? "jamais interprétée" : "never parsed");
  expect(askBox.textContent).toContain(lang === "fr" ? "Hypothèse" : "Labelled hypotheses"); // labelled hypothesis, never a measurement (the engine keeps French labels)
  expect(askBox.textContent).toContain(lang === "fr" ? "proposée, jamais exécutée depuis GTM Growth" : "proposed, never executed from GTM Growth");
  expect(askBox.textContent).toContain(lang === "fr" ? "jamais gonflée" : "never inflated"); // the Unknown keeps its reason
  expect(askBox.textContent).toContain((lang === "fr" ? "Confiance" : "Confidence") + " : low");
  expect(askBox.textContent).toContain(lang === "fr" ? "en attente de votre relecture" : "pending your review");
  expect(askBox.textContent).toContain("Copilote déterministe et local."); // the honest note travels with the answer
  expect(calls.find((call) => call.path === "/competitor-research/assistant/ask")!.body).toMatchObject({ panelId: "p1", questionKind: "explain-gap", questionVerbatim: "Explique-moi ce tableau d’écart" });
});

it.each(["fr", "en"])("confirms an answer and records a correction with its mandatory reason, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: false, aiEnabled: false, assistantEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/assistant/ask": { answer: assistantAnswerRow(), corrections: [], metricVersion: "assistant-answer-v1", note: "note" },
    "/competitor-research/assistant/feedback": { answer: assistantAnswerRow({ helpful: "confirmed" }), corrections: [], metricVersion: "assistant-answer-v1", note: "note" },
    "/competitor-research/assistant/correct": { correction: assistantCorrectionRow, answer: assistantAnswerRow({ helpful: "corrected" }), corrections: [assistantCorrectionRow], metricVersion: "assistant-answer-v1", note: "note" },
  });
  const box = await openPanelView(api, document, member);
  const assistantBox = bySummary(box, lang === "fr" ? "Assistant fondé sur les preuves (assistant-answer-v1)" : "Evidence-grounded assistant (assistant-answer-v1)")!;
  const askBox = bySummary(assistantBox, lang === "fr" ? "Poser une question structurée" : "Ask a structured question")!;
  buttonByText(askBox, lang === "fr" ? "Poser la question" : "Ask the question")!.click();
  await vi.waitFor(() => expect(askBox.textContent).toContain("1 manquants"));
  buttonByText(askBox, lang === "fr" ? "Confirmer cette réponse" : "Confirm this answer")!.click();
  await vi.waitFor(() => expect(askBox.textContent).toContain(lang === "fr" ? "confirmée" : "confirmed"));
  expect(calls.find((call) => call.path === "/competitor-research/assistant/feedback")!.body).toMatchObject({ answerId: "an-11111111-aaaa", helpful: "confirmed" });
  // the correction names its claim, its replacement and its mandatory reason
  const cardInputs = [...askBox.querySelectorAll("input")] as HTMLInputElement[]; // verbatim, computation, limit, topic, claim, correction, reason
  cardInputs[4].value = "Le mot-clé est fort";
  cardInputs[5].value = "Il est partagé";
  cardInputs[6].value = "Relecture du panneau";
  buttonByText(askBox, lang === "fr" ? "Enregistrer la correction" : "Save the correction")!.click();
  await vi.waitFor(() => expect(askBox.textContent).toContain(lang === "fr" ? "corrigée" : "corrected"));
  expect(askBox.textContent).toContain("Relecture du panneau"); // the mandatory reason travels with the correction
  expect(askBox.textContent).toContain(lang === "fr" ? "jamais réécrite en silence" : "never silently rewritten");
  expect(calls.find((call) => call.path === "/competitor-research/assistant/correct")!.body).toMatchObject({ answerId: "an-11111111-aaaa", claim: "Le mot-clé est fort", correction: "Il est partagé", reason: "Relecture du panneau" });
});

it.each(["fr", "en"])("sends only the fields of the selected question kind, never the others, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: false, aiEnabled: false, assistantEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/assistant/ask": { answer: assistantAnswerRow(), corrections: [], metricVersion: "assistant-answer-v1", note: "note" },
  });
  const box = await openPanelView(api, document, member);
  const assistantBox = bySummary(box, lang === "fr" ? "Assistant fondé sur les preuves (assistant-answer-v1)" : "Evidence-grounded assistant (assistant-answer-v1)")!;
  const askBox = bySummary(assistantBox, lang === "fr" ? "Poser une question structurée" : "Ask a structured question")!;
  const askButton = lang === "fr" ? "Poser la question" : "Ask the question";
  const askCalls = () => calls.filter((call) => call.path === "/competitor-research/assistant/ask");
  const selects = [...askBox.querySelectorAll("select")] as HTMLSelectElement[];
  const inputs = [...askBox.querySelectorAll("input")] as HTMLInputElement[];
  selects[0].value = "compare-ai-sov";
  buttonByText(askBox, askButton)!.click();
  await vi.waitFor(() => expect(askCalls().length).toBe(1));
  expect(askCalls()[0].body).toMatchObject({ panelId: "p1", questionKind: "compare-ai-sov", competitorDomain: "beta.fr" });
  expect(askCalls()[0].body).not.toHaveProperty("intent");
  expect(askCalls()[0].body).not.toHaveProperty("limit");
  expect(askCalls()[0].body).not.toHaveProperty("topic");
  expect(askCalls()[0].body).not.toHaveProperty("keywordSetId");
  selects[0].value = "prioritise";
  buttonByText(askBox, askButton)!.click();
  await vi.waitFor(() => expect(askCalls().length).toBe(2));
  expect(askCalls()[1].body).toMatchObject({ questionKind: "prioritise", intent: "transactional", limit: 5 });
  expect(askCalls()[1].body).not.toHaveProperty("competitorDomain");
  expect(askCalls()[1].body).not.toHaveProperty("topic");
  selects[0].value = "draft-brief";
  inputs[3].value = "Facturation CRM"; // the brief topic
  buttonByText(askBox, askButton)!.click();
  await vi.waitFor(() => expect(askCalls().length).toBe(3));
  expect(askCalls()[2].body).toMatchObject({ questionKind: "draft-brief", topic: "Facturation CRM" });
  expect(askCalls()[2].body).not.toHaveProperty("intent");
  expect(askCalls()[2].body).not.toHaveProperty("limit");
  expect(askCalls()[2].body).not.toHaveProperty("competitorDomain");
  selects[0].value = "audit-tracking";
  buttonByText(askBox, askButton)!.click();
  await vi.waitFor(() => expect(askCalls().length).toBe(4));
  expect(askCalls()[3].body).toMatchObject({ questionKind: "audit-tracking", keywordSetId: "s1" });
  expect(askCalls()[3].body).not.toHaveProperty("topic");
  expect(askCalls()[3].body).not.toHaveProperty("competitorDomain");
});

it.each(["fr", "en"])("opens the assistant review queue with retained answers and corrections, in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/competitor-research/panel/list": { panels: [panel], note: "note" },
    "/competitor-research/panel/get": { panel, cohorts: [], computations: [], adsEnabled: false, aiEnabled: false, assistantEnabled: true, note: "note" },
    "/keyword-sets/list": { sets: [{ id: "s1", name: "Offre", keywords: 2 }] },
    "/competitor-research/assistant/queue": { answers: [assistantAnswerRow()], corrections: [assistantCorrectionRow], metricVersion: "assistant-answer-v1", note: "note" },
  });
  const box = await openPanelView(api, document, member);
  const assistantBox = bySummary(box, lang === "fr" ? "Assistant fondé sur les preuves (assistant-answer-v1)" : "Evidence-grounded assistant (assistant-answer-v1)")!;
  const queueBox = bySummary(assistantBox, lang === "fr" ? "File de revue de l’assistant" : "Assistant review queue")!;
  buttonByText(queueBox, lang === "fr" ? "Ouvrir la file de revue" : "Open the review queue")!.click();
  await vi.waitFor(() => expect(queueBox.textContent).toContain(lang === "fr" ? "1 réponse(s) conservée(s), 1 correction(s) conservée(s)" : "1 retained answer(s), 1 retained correction(s)"));
  expect(queueBox.textContent).toContain("an-11111"); // the retained answer identifier
  expect(queueBox.textContent).toContain(lang === "fr" ? "Expliquer l’écart" : "Explain the gap");
  expect(queueBox.textContent).toContain(lang === "fr" ? "en attente" : "pending"); // the review state is shown, never guessed
  expect(queueBox.textContent).toContain("Relecture du panneau"); // the correction keeps its mandatory reason
  expect(calls.find((call) => call.path === "/competitor-research/assistant/queue")!.body).toMatchObject({ panelId: "p1" });
});
