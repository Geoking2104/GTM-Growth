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

const cohortAnswer = () => ({
  method: "competitor-rank-history-v1",
  provenance: "tenant-import",
  coverage: "submitted-rows-only",
  thirdPartyCostUsd: 0,
  matchedCohorts: 1,
  cohorts: [{
    cohort: "c1",
    dimensions: { engine: "google", market: "fr", locale: "fr", device: "desktop", depth: 10 },
    snapshots: 3,
    dates: [
      { date: "2026-12-01", rows: 1 },
      { date: "2026-12-08", rows: 1 },
      { date: "2026-12-15", rows: 1 },
    ],
    queries: [{
      query: "crm pour pme",
      own: [
        { date: "2026-12-01", position: 3, page: "https://acme.fr/crm" },
        { date: "2026-12-08", position: 2, page: "https://acme.fr/crm" },
        { date: "2026-12-15", position: 1, page: "https://acme.fr/crm" },
      ],
      competitors: [{
        domain: "rival.fr",
        points: [
          { date: "2026-12-01", present: true, position: 1, page: "https://rival.fr/crm" },
          { date: "2026-12-08", present: false, position: null, page: null },
          { date: "2026-12-15", present: true, position: 4, page: "https://rival.fr/crm" },
        ],
        observed: 2,
        omitted: 1,
        delta: -3,
      }],
    }],
  }],
  note: "Comparaison uniquement entre relevés de même cohorte. Une ligne omise n'est pas une preuve d'absence.",
});

const byText = (root: ParentNode, tag: string, text: string) =>
  [...root.querySelectorAll(tag)].find((node) => node.textContent === text) as HTMLButtonElement | undefined;

it.each(["fr", "en"] as const)("renders the competitor history with omitted rows kept unknown in %s", async lang => {
  const { document } = dom(lang);
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-rank-history/competitors") return Promise.resolve(JSON.parse(JSON.stringify(cohortAnswer())));
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderCompetitorRankHistory } = await import("../site/console/free-rank-history.js");
  const panel = renderCompetitorRankHistory(api);
  document.body.append(panel);
  panel.open = true;
  const inputs = [...panel.querySelectorAll("input")];
  expect(inputs).toHaveLength(5);
  inputs[0].value = "google";
  byText(panel, "button", lang === "fr" ? "Comparer les cohortes" : "Compare cohorts")!.click();
  await flush();
  expect(calls).toHaveLength(1);
  expect(calls[0].body).toEqual({ engine: "google" });
  expect(calls[0].body).not.toHaveProperty("market");
  expect(panel.textContent).toContain("competitor-rank-history-v1");
  expect(panel.textContent).toContain("google · fr · fr · desktop · 10");
  expect(panel.textContent).toContain(lang === "fr" ? "3 relevé(s) · méthode" : "3 sample(s) · method");
  expect(panel.textContent).toContain(lang === "fr" ? "Propre domaine : " : "Own domain: ");
  expect(panel.textContent).toContain("2026-12-01: 3 (https://acme.fr/crm)");
  expect(panel.textContent).toContain(lang === "fr" ? "absent du relevé" : "absent from sample");
  expect(panel.textContent).toContain(lang === "fr" ? "ligne(s) omise(s) (absence ≠ preuve)" : "omitted row(s) (absence is not proof)");
  expect(panel.textContent).toContain(lang === "fr" ? "Évolution (places gagnées) : -3" : "Change (positions gained): -3");
  expect(panel.textContent).toContain(lang === "fr" ? "2 observation(s)" : "2 observation(s)");
  expect(panel.textContent).toContain(lang === "fr" ? "1 ligne(s) omise(s)" : "1 omitted row(s)");
  expect(panel.textContent).toContain("preuve d'absence");
});

it("sends only the filled filters and stays empty-first deterministic", async () => {
  const { document } = dom("fr");
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-rank-history/competitors") return Promise.resolve(JSON.parse(JSON.stringify(cohortAnswer())));
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderCompetitorRankHistory } = await import("../site/console/free-rank-history.js");
  const panel = renderCompetitorRankHistory(api);
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", "Comparer les cohortes")!.click();
  await flush();
  expect(calls[0].body).toEqual({});
  const inputs = [...panel.querySelectorAll("input")];
  inputs[0].value = "google";
  inputs[4].value = "10";
  byText(panel, "button", "Comparer les cohortes")!.click();
  await flush();
  expect(calls[1].body).toEqual({ engine: "google", depth: 10 });
  expect(calls).toHaveLength(2);
});

it("keeps the read-only panel available to a member", async () => {
  const { document } = dom("fr");
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-rank-history/competitors") return Promise.resolve(JSON.parse(JSON.stringify(cohortAnswer())));
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderCompetitorRankHistory } = await import("../site/console/free-rank-history.js");
  const panel = renderCompetitorRankHistory(api);
  document.body.append(panel);
  panel.open = true;
  const compare = byText(panel, "button", "Comparer les cohortes")!;
  expect(compare.disabled).toBeFalsy();
  compare.click();
  await flush();
  expect(calls).toHaveLength(1);
  expect(calls[0].path).toBe("/decision/free-rank-history/competitors");
});

it("explains when no cohort matches the filters", async () => {
  const { document } = dom("fr");
  const api = (path: string) => {
    if (path === "/decision/free-rank-history/competitors") return Promise.resolve({ ...cohortAnswer(), matchedCohorts: 0, cohorts: [] });
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderCompetitorRankHistory } = await import("../site/console/free-rank-history.js");
  const panel = renderCompetitorRankHistory(api);
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", "Comparer les cohortes")!.click();
  await flush();
  expect(panel.textContent).toContain("Aucun relevé comparable pour ces filtres.");
});
