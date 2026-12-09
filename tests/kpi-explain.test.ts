import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

beforeEach(() => {
  const { document, window } = parseHTML('<html lang="en"><body></body></html>');
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", window);
  vi.stubGlobal("Node", window.Node);
  vi.stubGlobal("location", { search: "?lang=en" });
  vi.stubGlobal("localStorage", { getItem: () => "en", setItem: vi.fn() });
});
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

const fieldsOf = (box: Element) =>
  Object.fromEntries([...box.querySelectorAll("dd")].map((dd) => [dd.dataset.field, dd.textContent]));

it("documents every cockpit KPI with FR/EN parity (spec §6 U02.04)", async () => {
  const { KPI_EXPLAIN } = await import("../site/console/kpi-explanations.js");
  expect(Object.keys(KPI_EXPLAIN).sort()).toEqual([
    "ai_visibility", "indexing_alerts", "local_presence",
    "organic_search", "revenue_customers", "workspace_goal",
  ]);
  for (const [key, raw] of Object.entries(KPI_EXPLAIN)) {
    const entry = raw as Record<string, Record<string, unknown>>;
    expect(Object.keys(entry.fr).sort(), key).toEqual(Object.keys(entry.en).sort());
    for (const lang of ["fr", "en"]) {
      const t = entry[lang] as Record<string, { label?: string; href?: string }[] | { label?: string; href?: string } | string>;
      expect(String(t.source).length, `${key}.${lang}.source`).toBeGreaterThan(3);
      expect(String(t.denominator).length, `${key}.${lang}.denominator`).toBeGreaterThan(3);
      expect(String(t.method).length, `${key}.${lang}.method`).toBeGreaterThan(3);
      for (const rel of (t.relationships as { label?: string; href?: string }[]) ?? []) {
        expect(rel.label?.length, `${key}.${lang}.rel`).toBeGreaterThan(2);
        expect(rel.href?.startsWith("#"), `${key}.${lang}.rel.href`).toBe(true);
      }
      const next = t.nextAction as { label?: string; href?: string };
      expect(next.label?.length, `${key}.${lang}.next`).toBeGreaterThan(2);
      expect(next.href?.startsWith("#"), `${key}.${lang}.next.href`).toBe(true);
    }
  }
});

it("renders every acceptance field explicitly, never inventing values", async () => {
  const { dsExplain } = await import("../site/console/design-system.js");
  const box = dsExplain({
    source: "Search Console", observedAt: "2026-12-08", scope: "sc-domain:example.com",
    denominator: "Sum of clicks", method: "API sum", missing: "No data for this period.",
    relationships: [{ label: "AI visibility", href: "#ai_visibility" }],
    nextAction: { label: "Check the connection", href: "#tracking/status" },
  });
  expect(box.tagName).toBe("DETAILS");
  expect(box.querySelector("summary")?.textContent).toBe("Why this number?");
  const fields = fieldsOf(box);
  expect(fields.source).toBe("Search Console");
  expect(fields.observedAt).toBe("2026-12-08");
  expect(fields.scope).toBe("sc-domain:example.com");
  expect(fields.denominator).toBe("Sum of clicks");
  expect(fields.method).toBe("API sum");
  expect(fields.missingEvidence).toBe("No data for this period.");
  expect(fields.relationships).toContain("AI visibility");
  expect(fields.nextAction).toBe("Check the connection");
  expect(box.querySelector("dd a")?.getAttribute("href")).toBe("#ai_visibility");
  // An unknown field stays explicitly unavailable instead of being fabricated.
  const empty = fieldsOf(dsExplain({}));
  for (const key of ["source", "observedAt", "scope", "denominator", "method", "missingEvidence", "nextAction"]) {
    expect(empty[key], key).toContain("Not available");
  }
  expect(empty.relationships).toContain("No direct relationship");
});

it("merges the registry with the live context and stays honest on unknown KPIs", async () => {
  const { kpiExplain } = await import("../site/console/kpi-explanations.js");
  const fields = fieldsOf(kpiExplain("organic_search", {
    observedAt: "Observed window: 28 last days",
    scope: "sc-domain:example.com",
    missing: "None: the displayed value is a real observation.",
  }));
  expect(fields.source).toBe("Search Console (Google API).");
  expect(fields.denominator).toContain("Search Console");
  expect(fields.method).toContain("no estimate");
  expect(fields.observedAt).toBe("Observed window: 28 last days");
  expect(fields.scope).toBe("sc-domain:example.com");
  expect(fields.missingEvidence).toContain("real observation");
  expect(fields.relationships).toContain("AI visibility");
  expect(fields.nextAction).toBe("Check the connection");
  // An unregistered KPI gets no invented explanation.
  const unknown = fieldsOf(kpiExplain("does_not_exist"));
  expect(unknown.source).toContain("Not available");
  expect(unknown.method).toContain("Not available");
});

it("attaches an explanation to every cockpit tile and its CTA, bilingually", () => {
  const cockpit = read("site/console/cockpit.js");
  expect(cockpit).toContain('import { kpiExplain } from "./kpi-explanations.js";');
  for (const key of ["organic_search", "ai_visibility", "local_presence", "revenue_customers", "workspace_goal", "indexing_alerts"]) {
    expect(cockpit).toContain(`kpiExplain("${key}"`);
  }
  // The live connector tiles update their missing-evidence line after the read.
  expect(cockpit).toContain('[data-field="missingEvidence"]');
  // The CTA target of retile() stays the tile button, never an explanation link.
  expect(cockpit).toContain('card.querySelector("a.btn")');
  // Bilingual honest missing statements.
  expect(cockpit).toContain("Aucune : la valeur affichée est une observation réelle.");
  expect(cockpit).toContain("None: the displayed value is a real observation.");
});

it("keeps every explanation route inside the existing console map", async () => {
  const { KPI_EXPLAIN } = await import("../site/console/kpi-explanations.js");
  const routes = new Set(["#gsc", "#tracking/status", "#ai_visibility", "#local_seo/network", "#commerce", "#crm", "#settings/sources", "#indexnow/readiness"]);
  for (const entry of Object.values(KPI_EXPLAIN) as Record<string, Record<string, any>>[]) {
    for (const lang of ["fr", "en"]) {
      for (const rel of entry[lang].relationships ?? []) expect(routes.has(rel.href), rel.href).toBe(true);
      expect(routes.has(entry[lang].nextAction.href), entry[lang].nextAction.href).toBe(true);
    }
  }
});
