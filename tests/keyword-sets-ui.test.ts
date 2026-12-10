import { afterEach, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

function dom(lang = "en") {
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
const nonAdmin = { role: "member" };

const set = {
  id: "s1", name: "Offre CRM", site: "acme.fr",
  createdAt: "2026-12-01T10:00:00.000Z", updatedAt: "2026-12-02T10:00:00.000Z",
};
const item = { keyword: "CRM pour PME", norm: "crm pour pme", source: "site-content", sourceRef: "https://acme.fr", addedAt: "2026-12-02T10:00:00.000Z" };

/** Console API fake capturing every call; answers keyed by path, create/delete counted. */
const apiWith = (answers: Record<string, unknown> = {}) => {
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/keyword-sets/list") return Promise.resolve(JSON.parse(JSON.stringify(answers.list ?? { sets: [{ ...set, keywords: 1, sources: { "site-content": 1 } }] })));
    const answer = answers[path];
    if (answer === undefined) throw new Error(`Unexpected call ${path}`);
    return Promise.resolve(JSON.parse(JSON.stringify(answer)));
  };
  return { calls, api };
};

const byText = (root: ParentNode, tag: string, text: string) =>
  [...root.querySelectorAll(tag)].find((node) => node.textContent === text) as HTMLButtonElement | undefined;

it.each(["fr", "en"])("lists saved sets with their lineage summary in %s", async lang => {
  const { document } = dom(lang);
  const { calls, api } = apiWith();
  const { renderKeywordSets } = await import("../site/console/keyword-sets.js");
  const box = renderKeywordSets({ api, me: admin });
  document.body.append(box);
  await flush();
  expect(calls.map((call) => call.path)).toEqual(["/keyword-sets/list"]);
  expect(box.textContent).toContain(lang === "fr" ? "Ensembles de mots-clés sauvegardés" : "Saved keyword sets");
  expect(box.textContent).toContain("Offre CRM");
  expect(box.textContent).toContain(lang === "fr" ? "contenu du site" : "site content");
  expect(box.querySelector("[role=status]")).toBeTruthy();
  expect(box.textContent).toContain(lang === "fr" ? "aucun volume" : "no volume");
});

it("creates a set on an explicit administrator action only", async () => {
  const { document } = dom("fr");
  const { calls, api } = apiWith({ "/keyword-sets/create": { set } });
  const { renderKeywordSets } = await import("../site/console/keyword-sets.js");
  const box = renderKeywordSets({ api, me: admin });
  document.body.append(box);
  await flush();
  const details = box.querySelector("details");
  details!.open = true;
  const inputs = [...details!.querySelectorAll("input")] as Array<HTMLInputElement>;
  inputs[0].value = "Offre CRM";
  inputs[1].value = "acme.fr";
  byText(details!, "button", "Créer l’ensemble")!.click();
  await flush();
  expect(calls.find((call) => call.path === "/keyword-sets/create")).toMatchObject({ body: { name: "Offre CRM", site: "acme.fr" } });
  expect(calls.filter((call) => call.path === "/keyword-sets/list")).toHaveLength(2);
});

it("opens a set, expands site seeds and adds only the checked candidates with lineage", async () => {
  const { document } = dom("fr");
  const seeds = [
    { keyword: "CRM pour PME", ref: "https://acme.fr/crm" },
    { keyword: "Gérez vos contacts commerciaux", ref: "https://acme.fr/crm" },
  ];
  const { calls, api } = apiWith({
    "/keyword-sets/items": { set: { ...set, items: [item] } },
    "/keyword-sets/seeds/site": { seeds, pages: ["https://acme.fr/crm"], note: "note" },
    "/keyword-sets/add": { added: seeds.slice(1), duplicates: [{ keyword: "CRM pour PME", source: "site-content", sourceRef: "https://acme.fr" }], set: { ...set, items: [item] } },
  });
  const { renderKeywordSets } = await import("../site/console/keyword-sets.js");
  const box = renderKeywordSets({ api, me: admin });
  document.body.append(box);
  await flush();
  byText(box, "button", "Offre CRM (acme.fr) — 1 mot(s)-clé (1 contenu du site)")!.click();
  await flush();
  expect(calls.find((call) => call.path === "/keyword-sets/items")).toMatchObject({ body: { id: "s1" } });
  expect(box.textContent).toContain("CRM pour PME — contenu du site · https://acme.fr");
  const blocks = [...box.querySelectorAll("details")] as Array<HTMLDetailsElement>;
  const siteBlock = blocks.find((node) => node.textContent!.includes("/keyword-sets/seeds/site"))!;
  siteBlock.open = true;
  // linkedom does not default a bare input's `type` property to "text", so pick
  // the block's URL field directly instead of filtering by type.
  const siteInput = siteBlock.querySelector("input") as HTMLInputElement;
  siteInput.value = "https://acme.fr/crm";
  byText(siteBlock, "button", "Extraire les graines")!.click();
  await flush();
  const checkboxes = [...siteBlock.querySelectorAll("input[type=checkbox]")] as Array<HTMLInputElement>;
  expect(checkboxes).toHaveLength(2);
  checkboxes[0].checked = false;
  byText(siteBlock, "button", "Ajouter la sélection à l’ensemble")!.click();
  await flush();
  expect(calls.find((call) => call.path === "/keyword-sets/add")).toMatchObject({
    body: {
      id: "s1", source: "site-content",
      entries: [{ keyword: "Gérez vos contacts commerciaux", sourceRef: "https://acme.fr/crm" }],
    },
  });
  expect(box.querySelector("[role=status]")!.textContent).toContain("1 mot(s)-clé déjà présents");
});

it("adds first-party Search Console seeds with the property and period reference", async () => {
  const { document } = dom("en");
  const seeds = [{ keyword: "crm pme", impressions: 120, clicks: 8, position: 7.2, ref: "sc-domain:acme.fr · 2026-11-01 → 2026-11-28" }];
  const { calls, api } = apiWith({
    "/keyword-sets/items": { set: { ...set, items: [] } },
    "/keyword-sets/seeds/search-console": { property: "sc-domain:acme.fr", period: { start: "2026-11-01", end: "2026-11-28" }, sourceRef: "sc-domain:acme.fr · 2026-11-01 → 2026-11-28", seeds, note: "note" },
    "/keyword-sets/add": { added: seeds.map((seed) => ({ ...seed })), duplicates: [], set: { ...set, items: [] } },
  });
  const { renderKeywordSets } = await import("../site/console/keyword-sets.js");
  const box = renderKeywordSets({ api, me: admin });
  document.body.append(box);
  await flush();
  byText(box, "button", "Offre CRM (acme.fr) — 1 keyword(s) (1 site content)")!.click();
  await flush();
  const blocks = [...box.querySelectorAll("details")] as Array<HTMLDetailsElement>;
  const gscBlock = blocks.find((node) => node.textContent!.includes("/keyword-sets/seeds/search-console"))!;
  gscBlock.open = true;
  const inputs = [...gscBlock.querySelectorAll("input")] as Array<HTMLInputElement>;
  inputs[0].value = "sc-domain:acme.fr";
  byText(gscBlock, "button", "Extract seeds")!.click();
  await flush();
  expect(gscBlock.textContent).toContain("crm pme — 120 impressions");
  byText(gscBlock, "button", "Add the selection to the set")!.click();
  await flush();
  expect(calls.find((call) => call.path === "/keyword-sets/add")).toMatchObject({
    body: { id: "s1", source: "search-console", sourceRef: "sc-domain:acme.fr · 2026-11-01 → 2026-11-28", entries: [{ keyword: "crm pme", sourceRef: "sc-domain:acme.fr · 2026-11-01 → 2026-11-28" }] },
  });
});

it("keeps every input disabled for non-administrators and never issues a write", async () => {
  const { document } = dom("fr");
  const { calls, api } = apiWith();
  const { renderKeywordSets } = await import("../site/console/keyword-sets.js");
  const box = renderKeywordSets({ api, me: nonAdmin });
  document.body.append(box);
  await flush();
  const inputs = [...box.querySelectorAll("input"), ...box.querySelectorAll("textarea"), ...box.querySelectorAll("select")] as Array<HTMLInputElement>;
  expect(inputs.length).toBeGreaterThan(0);
  expect(inputs.every((input) => input.disabled)).toBe(true);
  expect([...box.querySelectorAll("button")]).toHaveLength(1); // only the set switch: create, add and delete are administrator actions
  expect(calls.map((call) => call.path)).toEqual(["/keyword-sets/list"]);
});
