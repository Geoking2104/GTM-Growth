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
