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
const admin = { platformAdmin: true };
const member = { role: "member" };

const set = {
  id: "s1", name: "Offre CRM", site: "acme.fr",
  createdAt: "2026-12-01T10:00:00.000Z", updatedAt: "2026-12-02T10:00:00.000Z",
};
const item = { keyword: "CRM pour PME", norm: "crm pour pme", source: "site-content", sourceRef: "https://acme.fr", addedAt: "2026-12-02T10:00:00.000Z" };
const clustersAnswer = {
  set: { id: "s1", name: "Offre CRM", keywords: 3 },
  method: "complete-link-jaccard-v1",
  threshold: 0.5,
  intentRulesVersion: "intent-rules-fr-en-v1",
  clusters: [
    {
      label: "CRM pour PME", dominantIntent: "uncertain",
      intents: { uncertain: 2 },
      keywords: [
        { keyword: "CRM pour PME", source: "site-content", intent: "uncertain", signals: [] },
        { keyword: "logiciel CRM PME", source: "manual", intent: "uncertain", signals: [] },
      ],
    },
    {
      label: "meilleur CRM comparatif", dominantIntent: "comparison",
      intents: { comparison: 1 },
      keywords: [{ keyword: "meilleur CRM comparatif", source: "manual", intent: "comparison", signals: ["comparatif", "meilleur"] }],
    },
  ],
  note: "note serveur",
};

const apiWith = (answers: Record<string, unknown>) => {
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    const answer = path === "/keyword-sets/list" ? { sets: [{ ...set, keywords: 3, sources: { "site-content": 2, manual: 1 } }] } : answers[path];
    if (answer === undefined) throw new Error(`Unexpected call ${path}`);
    return Promise.resolve(JSON.parse(JSON.stringify(answer)));
  };
  return { calls, api };
};

const byText = (root: ParentNode, tag: string, text: string) =>
  [...root.querySelectorAll(tag)].find((node) => node.textContent === text) as HTMLButtonElement | undefined;

it.each(["fr", "en"])("analyzes the open set into versioned clusters with intent hypotheses in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/keyword-sets/items": { set: { ...set, items: [item, { ...item, keyword: "logiciel CRM PME" }, { ...item, keyword: "meilleur CRM comparatif", source: "manual" }] } },
    "/keyword-sets/clusters": clustersAnswer,
  });
  const { renderKeywordSets } = await import("../site/console/keyword-sets.js");
  const box = renderKeywordSets({ api, me: admin });
  document.body.append(box);
  await flush();
  const setButton = lang === "fr"
    ? "Offre CRM (acme.fr) — 3 mot(s)-clé (2 contenu du site · 1 saisie manuelle)"
    : "Offre CRM (acme.fr) — 3 keyword(s) (2 site content · 1 manual entry)";
  byText(box, "button", setButton)!.click();
  await flush();
  const clusterBlock = [...box.querySelectorAll("details")].find((node) => node.textContent!.includes("/keyword-sets/clusters"))!;
  clusterBlock.open = true;
  byText(clusterBlock, "button", lang === "fr" ? "Analyser les clusters" : "Analyze clusters")!.click();
  await flush();
  expect(calls.find((call) => call.path === "/keyword-sets/clusters")).toMatchObject({ body: { id: "s1" } });
  expect(clusterBlock.textContent).toContain("complete-link-jaccard-v1");
  expect(clusterBlock.textContent).toContain("intent-rules-fr-en-v1");
  expect(clusterBlock.textContent).toContain(lang === "fr" ? "seuil 0.5" : "threshold 0.5");
  expect(clusterBlock.textContent).toContain("CRM pour PME — 2");
  expect(clusterBlock.textContent).toContain(lang === "fr" ? "indéterminé" : "uncertain");
  expect(clusterBlock.textContent).toContain("meilleur CRM comparatif — 1");
  expect(clusterBlock.textContent).toContain(lang === "fr" ? "1 comparaison" : "1 comparison");
  expect(clusterBlock.textContent).toContain("(comparatif, meilleur)");
  expect(clusterBlock.textContent).toContain(lang === "fr" ? "pas une mesure de la demande" : "not a measurement of demand");
  // deterministic re-run: same answer, no write call
  byText(clusterBlock, "button", lang === "fr" ? "Analyser les clusters" : "Analyze clusters")!.click();
  await flush();
  expect(calls.filter((call) => call.path === "/keyword-sets/clusters")).toHaveLength(2);
  expect(calls.some((call) => /\/(add|delete|remove-keyword|create|rename)$/.test(call.path))).toBe(false);
});

it("keeps the read-only analysis available to a member without any write call", async () => {
  const { document } = dom("fr");
  const { calls, api } = apiWith({
    "/keyword-sets/items": { set: { ...set, items: [item] } },
    "/keyword-sets/clusters": {
      set: { id: "s1", name: "Offre CRM", keywords: 1 },
      method: "complete-link-jaccard-v1",
      threshold: 0.5,
      intentRulesVersion: "intent-rules-fr-en-v1",
      clusters: [{ label: "CRM pour PME", dominantIntent: "uncertain", intents: { uncertain: 1 }, keywords: [{ keyword: "CRM pour PME", source: "site-content", intent: "uncertain", signals: [] }] }],
      note: "note serveur",
    },
  });
  const { renderKeywordSets } = await import("../site/console/keyword-sets.js");
  const box = renderKeywordSets({ api, me: member });
  document.body.append(box);
  await flush();
  // The shared apiWith fixture always answers the same list summary (3 keywords, 2 sources).
  byText(box, "button", "Offre CRM (acme.fr) — 3 mot(s)-clé (2 contenu du site · 1 saisie manuelle)")!.click();
  await flush();
  const clusterBlock = [...box.querySelectorAll("details")].find((node) => node.textContent!.includes("/keyword-sets/clusters"))!;
  const analyze = byText(clusterBlock, "button", "Analyser les clusters")!;
  expect(analyze.disabled).toBeFalsy();
  analyze.click();
  await flush();
  expect(calls.find((call) => call.path === "/keyword-sets/clusters")).toMatchObject({ body: { id: "s1" } });
  expect(calls.filter((call) => call.path !== "/keyword-sets/list" && call.path !== "/keyword-sets/items" && call.path !== "/keyword-sets/clusters")).toHaveLength(0);
});
