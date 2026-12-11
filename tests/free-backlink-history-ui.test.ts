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
  vi.stubGlobal("confirm", () => true);
  return { document };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const historyAnswer = () => ({
  method: "backlink-history-v1",
  provenance: "tenant-import",
  coverage: "submitted-edges-only",
  thirdPartyCostUsd: 0,
  matchedCohorts: 1,
  cohorts: [{
    cohort: "c-tenant-export",
    source: "tenant-export",
    snapshots: 2,
    dates: [
      { date: "2026-12-01", uniqueEdges: 3 },
      { date: "2026-12-08", uniqueEdges: 2 },
    ],
    ownReferringHosts: [
      { date: "2026-12-01", hosts: 2 },
      { date: "2026-12-08", hosts: 1 },
    ],
    hosts: [{
      host: "publisher.com",
      linksToOwn: true,
      competitors: [],
      observed: 2,
      omitted: 0,
      points: [
        { date: "2026-12-01", present: true, ownEdges: 1, rivalEdges: 0, pageEvidence: 1, confirmedEditorial: 0, kind: "page-evidence", pairs: [{ sampleId: "a".repeat(64), sourceUrl: "https://publisher.com/guide", targetUrl: "https://acme.fr/", confirmed: false }] },
        { date: "2026-12-08", present: true, ownEdges: 1, rivalEdges: 0, pageEvidence: 1, confirmedEditorial: 0, kind: "page-evidence", pairs: [{ sampleId: "b".repeat(64), sourceUrl: "https://publisher.com/guide", targetUrl: "https://acme.fr/", confirmed: false }] },
      ],
    }],
    hostCount: 1,
    gaps: [{
      domain: "blog.com",
      competitors: ["rival.fr"],
      firstSeen: "2026-12-01",
      lastSeen: "2026-12-08",
      samples: 2,
      evidence: [{ from: "blog.com", to: "rival.fr", sourceUrl: "https://blog.com/a", targetUrl: "https://rival.fr/x" }],
      status: "own-link-not-in-sample",
    }],
    gapCount: 1,
  }],
  verifications: [],
  drafts: [{
    id: "d".repeat(64),
    domain: "blog.com",
    status: "draft",
    createdAt: "2026-12-02T09:00:00.000Z",
    competitors: ["rival.fr"],
    firstSeen: "2026-12-01",
    lastSeen: "2026-12-08",
    rationale: "Prospect backlink : blog.com a des liens vers rival.fr ; aucune prospection automatisée ; fiche locale uniquement.",
  }],
  note: "Comparaison uniquement entre échantillons de même méthode. Une arête de graphe d'hôtes n'est pas un lien éditorial confirmé.",
  limits: ["Not an exhaustive backlink index"],
});

const byText = (root: ParentNode, tag: string, text: string) =>
  [...root.querySelectorAll(tag)].find((node) => node.textContent === text) as HTMLButtonElement | undefined;

it.each(["fr", "en"] as const)("renders the history with edge kinds and gaps kept honest in %s", async lang => {
  const { document } = dom(lang);
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-backlink-history") return Promise.resolve(JSON.parse(JSON.stringify(historyAnswer())));
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderBacklinkHistory } = await import("../site/console/free-backlinks.js");
  const panel = renderBacklinkHistory({ api, state: { me: { role: "tenant-admin" } } });
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", lang === "fr" ? "Lire l’historique" : "Read history")!.click();
  await flush();
  expect(calls).toEqual([{ path: "/decision/free-backlink-history", body: {} }]);
  expect(panel.textContent).toContain("backlink-history-v1");
  expect(panel.textContent).toContain((lang === "fr" ? "Méthode : " : "Method: ") + "tenant-export");
  expect(panel.textContent).toContain("2026-12-01 (3) · 2026-12-08 (2)");
  expect(panel.textContent).toContain(lang === "fr" ? "paire d’URL (preuve page)" : "URL pair (page evidence)");
  expect(panel.textContent).toContain(lang === "fr" ? "arête de graphe d’hôtes n'est pas un lien éditorial confirmé" : "not a confirmed editorial link");
  expect(panel.textContent).toContain("blog.com");
  expect(panel.textContent).toContain(lang === "fr" ? "Écarts à vérifier (prospects)" : "Gaps to review (prospects)");
  expect(panel.textContent).toContain(lang === "fr" ? "pas une preuve d’absence" : "not proof of absence");
  expect(panel.textContent).toContain(lang === "fr" ? "Brouillons prospect CRM (locaux, sans prospection automatisée)" : "CRM prospect drafts (local, no automated outreach)");
  expect(panel.textContent).toContain("fiche locale uniquement");
});

it("sends only the selected filters", async () => {
  const { document } = dom("fr");
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-backlink-history") return Promise.resolve(historyAnswer());
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderBacklinkHistory } = await import("../site/console/free-backlinks.js");
  const panel = renderBacklinkHistory({ api, state: { me: { role: "tenant-admin" } } });
  document.body.append(panel);
  const source = panel.querySelector("select")! as HTMLSelectElement;
  // linkedom exposes a getter-only value on select elements, so the filter is set as an own property.
  Object.defineProperty(source, "value", { value: "common-crawl-graph", configurable: true });
  const host = [...panel.querySelectorAll("input")].find(i => i.placeholder === "Hôte référent")! as HTMLInputElement;
  host.value = "press.com";
  byText(panel, "button", "Lire l’historique")!.click();
  await flush();
  expect(calls[0].body).toEqual({ source: "common-crawl-graph", host: "press.com" });
});

it("records a bounded verification only after an explicit confirmation", async () => {
  const { document } = dom("fr");
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-backlink-history") return Promise.resolve(historyAnswer());
    if (path === "/decision/free-backlink-history/verify") return Promise.resolve({ id: "v".repeat(64), reused: false });
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderBacklinkHistory } = await import("../site/console/free-backlinks.js");
  const panel = renderBacklinkHistory({ api, state: { me: { role: "tenant-admin" } } });
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", "Lire l’historique")!.click();
  await flush();
  const verify = byText(panel, "button", "Confirmer le lien éditorial (vérification bornée)")!;
  verify.click();
  await flush();
  expect(calls[1]).toEqual({
    path: "/decision/free-backlink-history/verify",
    body: { confirmed: true, sampleId: "a".repeat(64), sourceUrl: "https://publisher.com/guide", targetUrl: "https://acme.fr/" },
  });
  expect(panel.textContent).toContain("Lien confirmé (vérification bornée enregistrée).");
});

it("creates a local CRM prospect draft without any outreach call", async () => {
  const { document } = dom("fr");
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-backlink-history") return Promise.resolve(historyAnswer());
    if (path === "/decision/free-backlink-history/prospect-draft") return Promise.resolve({ draftId: "d".repeat(64), status: "draft", reused: false });
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderBacklinkHistory } = await import("../site/console/free-backlinks.js");
  const panel = renderBacklinkHistory({ api, state: { me: { role: "tenant-admin" } } });
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", "Lire l’historique")!.click();
  await flush();
  byText(panel, "button", "Créer un brouillon prospect CRM")!.click();
  await flush();
  expect(calls[1]).toEqual({ path: "/decision/free-backlink-history/prospect-draft", body: { confirmed: true, domain: "blog.com" } });
  expect(panel.textContent).toContain("Brouillon créé : ");
  expect(calls.filter(c => c.path.includes("prospect-record") || c.path.includes("/crm/"))).toHaveLength(0);
});

it("hides verification and draft actions from non-admin members", async () => {
  const { document } = dom("fr");
  const api = (path: string) => {
    if (path === "/decision/free-backlink-history") return Promise.resolve(historyAnswer());
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderBacklinkHistory } = await import("../site/console/free-backlinks.js");
  const panel = renderBacklinkHistory({ api, state: { me: { role: "member" } } });
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", "Lire l’historique")!.click();
  await flush();
  expect(byText(panel, "button", "Confirmer le lien éditorial (vérification bornée)")).toBeUndefined();
  expect(byText(panel, "button", "Créer un brouillon prospect CRM")).toBeUndefined();
  expect(panel.textContent).toContain("publisher.com");
});
