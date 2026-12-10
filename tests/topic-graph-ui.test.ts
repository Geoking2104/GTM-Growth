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

const graphAnswer = (lang: "fr" | "en") => ({
  set: { id: "s1", name: "Offre CRM", keywords: 3 },
  method: "topic-graph-cooccurrence-v1",
  clusterMethod: "complete-link-jaccard-v1",
  intentRulesVersion: "intent-rules-fr-en-v1",
  threshold: 0.5,
  observed: { provided: true, rows: 2, property: "sc-domain:acme.fr", period: { start: "2026-11-12", end: "2026-12-10" } },
  totals: { nodes: 5, edges: 3 },
  nodes: [{ token: "crm", keywords: 3 }, { token: "pme", keywords: 2 }],
  edges: [{ a: "crm", b: "pme", weight: 3, basis: "observed-query" }],
  clusters: [
    {
      label: "CRM pour PME", intent: "uncertain",
      keywords: [
        {
          keyword: "CRM pour PME", intent: "uncertain",
          mappings: [
            { page: "https://acme.fr/crm", basis: "observed", impressions: 120, clicks: 5, position: 8.2, via: [] },
            { page: "https://acme.fr/crm-pme", basis: "observed", impressions: 40, clicks: 1, position: 15, via: [] },
          ],
        },
        { keyword: "logiciel CRM PME", intent: "uncertain", mappings: [{ page: "https://acme.fr/crm", basis: "inferred-cluster", impressions: 0, clicks: 0, position: null, via: ["CRM pour PME"] }] },
      ],
    },
    { label: "meilleur CRM comparatif", intent: "comparison", keywords: [{ keyword: "meilleur CRM comparatif", intent: "comparison", mappings: [] }] },
  ],
  gaps: [{ label: "meilleur CRM comparatif", intent: "comparison", keywords: ["meilleur CRM comparatif"], evidence: "observed-absent" }],
  cannibalisation: [{
    label: "CRM pour PME", intent: "uncertain",
    pages: [
      { page: "https://acme.fr/crm", keywords: 1, impressions: 120, clicks: 5 },
      { page: "https://acme.fr/crm-pme", keywords: 1, impressions: 40, clicks: 1 },
    ],
  }],
  corrections: [],
  note: lang === "fr" ? "note serveur" : "server note",
});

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

const graphBlockOf = (box: ParentNode) =>
  [...box.querySelectorAll("details")].find((node) => node.textContent!.includes("/keyword-sets/graph"))!;

it.each(["fr", "en"] as const)("builds the topic graph with labeled bases and reviewer corrections in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith({
    "/keyword-sets/items": { set: { ...set, items: [item, { ...item, keyword: "logiciel CRM PME" }, { ...item, keyword: "meilleur CRM comparatif", source: "manual" }] } },
    "/keyword-sets/graph": graphAnswer(lang),
    "/keyword-sets/map/pin": { pinned: true, corrections: [{ norm: "crm pour pme", page: "https://acme.fr/crm", kind: "pin" }] },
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
  const graphBlock = graphBlockOf(box);
  graphBlock.open = true;
  // the optional first-party property travels with the analysis call
  const propertyInput = [...graphBlock.querySelectorAll("input")].find((input) => (input as HTMLInputElement).type !== "checkbox") as HTMLInputElement;
  propertyInput.value = "sc-domain:acme.fr";
  byText(graphBlock, "button", lang === "fr" ? "Construire le graphe" : "Build the graph")!.click();
  await flush();
  expect(calls.find((call) => call.path === "/keyword-sets/graph")).toMatchObject({ body: { id: "s1", property: "sc-domain:acme.fr", days: 28 } });
  expect(graphBlock.textContent).toContain("topic-graph-cooccurrence-v1");
  expect(graphBlock.textContent).toContain("complete-link-jaccard-v1");
  expect(graphBlock.textContent).toContain(lang === "fr" ? "requête observée" : "observed query");
  expect(graphBlock.textContent).toContain("crm ↔ pme — 3");
  expect(graphBlock.textContent).toContain(lang === "fr"
    ? "CRM pour PME → https://acme.fr/crm (observée, 120 impressions)"
    : "CRM pour PME → https://acme.fr/crm (observed, 120 impressions)");
  expect(graphBlock.textContent).toContain(lang === "fr" ? "inférée (cluster)" : "inferred (cluster)");
  expect(graphBlock.textContent).toContain(lang === "fr" ? "aucune page observée ni épinglée" : "no observed or pinned page");
  expect(graphBlock.textContent).toContain(lang === "fr" ? "2 pages observées" : "2 observed pages");
  expect(graphBlock.textContent).toContain("https://acme.fr/crm-pme (40 impressions)");
  // the reviewer correction re-runs the same deterministic analysis
  byText(graphBlock, "button", lang === "fr" ? "Épingler" : "Pin")!.click();
  await flush();
  expect(calls.find((call) => call.path === "/keyword-sets/map/pin")).toMatchObject({ body: { id: "s1", keyword: "CRM pour PME", page: "https://acme.fr/crm" } });
  expect(calls.filter((call) => call.path === "/keyword-sets/graph")).toHaveLength(2);
});

it.each(["fr", "en"] as const)("marks gaps unverified when no observation is provided in %s", async lang => {
  const { document } = dom(lang);
  const unverified = graphAnswer(lang);
  unverified.observed = { provided: false, rows: 0 };
  unverified.gaps = [{ label: "meilleur CRM comparatif", intent: "comparison", keywords: ["meilleur CRM comparatif"], evidence: "none-provided" }];
  unverified.cannibalisation = [];
  const { calls, api } = apiWith({
    "/keyword-sets/items": { set: { ...set, items: [item] } },
    "/keyword-sets/graph": unverified,
  });
  const { renderKeywordSets } = await import("../site/console/keyword-sets.js");
  const box = renderKeywordSets({ api, me: admin });
  document.body.append(box);
  await flush();
  byText(box, "button", lang === "fr"
    ? "Offre CRM (acme.fr) — 3 mot(s)-clé (2 contenu du site · 1 saisie manuelle)"
    : "Offre CRM (acme.fr) — 3 keyword(s) (2 site content · 1 manual entry)")!.click();
  await flush();
  const graphBlock = graphBlockOf(box);
  graphBlock.open = true;
  byText(graphBlock, "button", lang === "fr" ? "Construire le graphe" : "Build the graph")!.click();
  await flush();
  expect(calls.find((call) => call.path === "/keyword-sets/graph")).toMatchObject({ body: { id: "s1", days: 28 } });
  expect(calls.find((call) => call.path === "/keyword-sets/graph")!.body).not.toHaveProperty("property");
  expect(graphBlock.textContent).toContain(lang === "fr"
    ? "Aucune observation propriétaire fournie : les carences sont non vérifiées."
    : "No first-party observations provided: gaps are unverified.");
  expect(graphBlock.textContent).toContain(lang === "fr"
    ? "non vérifiée : aucune observation fournie"
    : "unverified: no observation provided");
});

it("keeps the read-only graph available to a member without any write button", async () => {
  const { document } = dom("fr");
  const unverified = graphAnswer("fr");
  unverified.observed = { provided: false, rows: 0 };
  unverified.gaps = [{ label: "meilleur CRM comparatif", intent: "comparison", keywords: ["meilleur CRM comparatif"], evidence: "none-provided" }];
  unverified.cannibalisation = [];
  const { calls, api } = apiWith({
    "/keyword-sets/items": { set: { ...set, items: [item] } },
    "/keyword-sets/graph": unverified,
  });
  const { renderKeywordSets } = await import("../site/console/keyword-sets.js");
  const box = renderKeywordSets({ api, me: member });
  document.body.append(box);
  await flush();
  byText(box, "button", "Offre CRM (acme.fr) — 3 mot(s)-clé (2 contenu du site · 1 saisie manuelle)")!.click();
  await flush();
  const graphBlock = graphBlockOf(box);
  graphBlock.open = true;
  const build = byText(graphBlock, "button", "Construire le graphe")!;
  expect(build.disabled).toBeFalsy();
  build.click();
  await flush();
  expect(calls.find((call) => call.path === "/keyword-sets/graph")).toMatchObject({ body: { id: "s1" } });
  expect(graphBlock.textContent).toContain("topic-graph-cooccurrence-v1");
  expect([...graphBlock.querySelectorAll("button")].some((button) => button.textContent === "Épingler" || button.textContent === "Écarter")).toBe(false);
  expect(calls.filter((call) => call.path !== "/keyword-sets/list" && call.path !== "/keyword-sets/items" && call.path !== "/keyword-sets/graph")).toHaveLength(0);
});
