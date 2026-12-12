import { expect, it } from "vitest";
import { addWeek, buyingPrompts, context, eligible, placementRows, rankPages } from "../site/console/citation-prospects.js";

const prompt = "Meilleur CRM pour PME ?";
const url = "https://press.example/crm";
const row = { id: "first", prompt, source: "ChatGPT", observedAt: "2026-01-01T10:00:00Z",
  citations: [url, url + "?utm_source=chat#top"], provenance: "imported", mentions: [],
  measurement: { mode: "consumer", language: "fr", market: "FR", model: "test" } };
const scope = context(row);
const report = { brand: "Alpha", brands: [{ name: "Alpha", website: "https://www.alpha.example" },
  { name: "Bravo", website: "https://bravo.example" }], responses: [
  row, { ...row, id: "again" }, { ...row, id: "second", prompt: "Bravo alternatives", citations: [url, url + "?item=3"] },
  { ...row, id: "info", prompt: "What is CRM?" }, { ...row, id: "api", prompt: "Alpha vs Bravo", measurement: { mode: "api" } },
] };

it("ranks distinct buying prompts per page and preserves every raw citation for inspection", () => {
  const prompts = buyingPrompts(report.responses);
  expect(prompts).toEqual([prompt, "Bravo alternatives", "Alpha vs Bravo"]);
  const { pages, covered, total } = rankPages(report, scope, prompts);
  expect([covered, total]).toEqual([3, 3]);
  expect(pages.map(p => [p.url, p.prompts.size])).toEqual([[url, 2], [url + "?item=3", 1]]);
  expect(pages[0].evidence).toHaveLength(5);
  expect(pages[0].evidence[1].raw).toBe(row.citations[1]);
  expect(rankPages(report, scope, ["What is CRM?"]).pages[0].prompts.size).toBe(1);
});

it("removes declared sites and subdomains, community pages, homepages and unsafe links", () => {
  const citations = ["https://bravo.example/blog", "https://blog.bravo.example/guide", "https://alpha.example/news",
    "https://old.reddit.com/r/crm", "https://press.example/?utm_campaign=foo", "javascript:alert(1)",
    "https://fake:secret@site.example/foo", "https://notalpha.example/crm"];
  const { pages } = rankPages({ ...report, responses: [{ ...row, citations }] }, scope, [prompt]);
  expect(pages.map(p => p.url)).toEqual(["https://notalpha.example/crm"]);
});

it("requires a manual third-party editorial gap including a named rival", () => {
  const review = { kind: "review", thirdParty: true, absent: true, competitor: "Bravo" };
  expect(eligible(review)).toBe(true);
  for (const change of [{ kind: "excluded" }, { absent: false }, { thirdParty: false }, { competitor: "" }]) {
    expect(eligible({ ...review, ...change })).toBe(false);
  }
});

it("retains matched weekly observations without inferring recommendation or citation from a mention", () => {
  const page = rankPages(report, scope, [prompt]).pages[0];
  const later = { ...row, observedAt: "2026-01-10T12:00:00Z", citations: [], mentions: [{ brand: "Alpha", status: "confirmed" }] };
  const responses = [row, later, { ...later, citationMetadata: "available", mentions: [{ brand: "Alpha", status: "rejected" }] },
    ...["model", "language", "market", "mode", "engine"].map(key => ({ ...later, measurement: { ...row.measurement, [key]: "different" } })),
    { ...later, source: "Other" }, { ...later, provenance: "collected", collectionVerified: true }, { ...later, prompt: "Other" }];
  expect(addWeek("2026-01-03")).toBe("2026-01-10");
  const rows = placementRows({ ...report, responses }, scope, page, "2026-01-03");
  expect(rows.map(r => [r.week, r.mentioned, r.cited])).toEqual([[-1, false, true], [1, true, null], [1, false, false]]);
  expect(placementRows({ ...report, responses }, scope, page, "2025-12-01")).toEqual([]);
});
