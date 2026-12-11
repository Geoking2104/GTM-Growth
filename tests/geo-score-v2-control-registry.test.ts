import { describe, expect, it } from "vitest";
import { CONTROL_QUALIFICATION_VERSION, controlRegistry, qualifyControls, validateControlRegistry } from "../src/geo/score/v2/control-registry.js";
import { GEO_V2_CONTROLS, approvedV2Grid } from "../src/geo/score/v2/approved-grid.js";
import { CATEGORY_WEIGHTS, validateGrid } from "../src/geo/score/v2/rubric.js";
import { technicalRules } from "../src/technical-seo/rules.js";
import type { ApplicabilityFacts } from "../src/geo/score/v2/applicability.js";

const ALL_FACTS: ApplicabilityFacts = {
  verified_domain: true, html_available: true, robots_available: true,
  llms_available: true, schema_available: true, rendered_dom_available: true,
  site_is_local: false, site_is_ecommerce: false, site_is_saas: false, site_is_publisher: false,
  url_is_https: true, images_available: true, forms_available: true, iframes_available: true,
  hreflang_available: true, alternate_pages_available: true, articles_available: true,
  jsonld_scripts_available: true, declared_resources_available: true, link_graph_available: true,
};

type Report = ReturnType<typeof qualifyControls>;
const statusOf = (report: Report, surface: "geo-v2" | "technical-seo", id: string) =>
  report.qualifications.find((q) => q.surface === surface && q.id === id)?.status;
const entryOf = (surface: "geo-v2" | "technical-seo", id: string) =>
  controlRegistry().find((entry) => entry.surface === surface && entry.id === id)!;

describe("G02.01 control qualification registry", () => {
  it("binds exactly the 42 GEO v2 and 64 technical SEO controls with no drift", () => {
    expect(() => validateControlRegistry()).not.toThrow();
    const registry = controlRegistry();
    expect(registry).toHaveLength(106);
    const geoIds = registry.filter((e) => e.surface === "geo-v2").map((e) => e.id).sort();
    const technicalIds = registry.filter((e) => e.surface === "technical-seo").map((e) => e.id).sort();
    expect(geoIds).toEqual(GEO_V2_CONTROLS.map((c) => c.id).sort());
    expect(technicalIds).toEqual(technicalRules().map((r) => r.id).sort());
    const report = qualifyControls(ALL_FACTS);
    expect(report.version).toBe(CONTROL_QUALIFICATION_VERSION);
    expect(report.version).toBe("control-qualification-1");
    expect(report.sources).toEqual({ geoGrid: "v2.0.0", technicalRules: "technical-static-4" });
    expect(report.counts).toEqual({ geo: 42, technical: 64 });
  });

  it("leaves the approved GEO v2 grid and its weights strictly unchanged", () => {
    const grid = approvedV2Grid();
    expect(() => validateGrid(grid)).not.toThrow();
    expect(grid.controls).toHaveLength(42);
    expect(grid.version).toBe("v2.0.0");
    expect(CATEGORY_WEIGHTS).toEqual({
      robots: 14, llms: 14, jsonld: 14, meta: 10,
      content: 18, brand: 10, discovery: 8, rendering: 12,
    });
    expect(Object.values(CATEGORY_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
    // the registry qualifies, it never redefines a control or its points
    const registry = controlRegistry();
    for (const control of GEO_V2_CONTROLS) {
      const entry = entryOf("geo-v2", control.id);
      expect(entry.category).toBe(control.category);
      expect(entry.sourceVersion).toBe("v2.0.0");
      expect(entry.rule).not.toHaveProperty("maxPoints");
    }
  });

  it("quotes the PR #146 reconciled criteria instead of redefining them", () => {
    expect(entryOf("geo-v2", "M01").reconciliation).toContain("PR #146");
    expect(entryOf("geo-v2", "M01").reconciliation).toContain("20-60");
    expect(entryOf("geo-v2", "R02").reconciliation).toContain("explicit");
    expect(entryOf("geo-v2", "R02").reconciliation).toContain("generic *");
    expect(entryOf("geo-v2", "R05").reconciliation).toContain("fallback");
    expect(entryOf("geo-v2", "B03").reconciliation).toContain("three criteria");
    expect(entryOf("technical-seo", "core.title.single").reconciliation).toContain("20-60");
    expect(entryOf("technical-seo", "core.title.single").reconciliation).toContain("independent");
  });

  it("qualifies every control as applicable under complete facts, deterministically", () => {
    const a = qualifyControls(ALL_FACTS);
    const b = qualifyControls(ALL_FACTS);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.summary).toEqual({ applicable: 106, notApplicable: 0, unknown: 0 });
    expect(a.qualifications.every((q) => q.status === "applicable")).toBe(true);
  });

  it("turns missing facts into unknown, never into a failure or an exemption", () => {
    const empty = qualifyControls({});
    expect(empty.summary).toEqual({ applicable: 0, notApplicable: 0, unknown: 106 });
    expect(empty.qualifications.every((q) => q.status === "unknown")).toBe(true);
    const htmlOnly = qualifyControls({ html_available: true });
    expect(htmlOnly.summary).toEqual({ applicable: 56, notApplicable: 0, unknown: 50 });
    for (const id of ["R01", "L01", "J01", "M01", "C01", "B01", "D01", "D03"]) {
      expect(statusOf(htmlOnly, "geo-v2", id)).toBe("applicable");
    }
    for (const id of ["R02", "L02", "J02", "D02", "P01"]) {
      expect(statusOf(htmlOnly, "geo-v2", id)).toBe("unknown");
    }
    expect(statusOf(htmlOnly, "technical-seo", "core.title.single")).toBe("applicable");
    expect(statusOf(htmlOnly, "technical-seo", "security.hsts")).toBe("unknown");
  });

  it("keeps artifact accessibility measured while artifact analysis is not applicable without the artifact", () => {
    const report = qualifyControls({ ...ALL_FACTS, robots_available: false, llms_available: false, schema_available: false });
    expect(statusOf(report, "geo-v2", "R01")).toBe("applicable");
    for (const id of ["R02", "R03", "R04", "R05", "D02"]) expect(statusOf(report, "geo-v2", id)).toBe("not_applicable");
    expect(statusOf(report, "geo-v2", "L01")).toBe("applicable");
    for (let i = 2; i <= 6; i++) expect(statusOf(report, "geo-v2", "L0" + i)).toBe("not_applicable");
    expect(statusOf(report, "geo-v2", "J01")).toBe("applicable");
    for (let i = 2; i <= 6; i++) expect(statusOf(report, "geo-v2", "J0" + i)).toBe("not_applicable");
  });

  it("reconciles technical not-applicable qualification with the static engine semantics", () => {
    const httpPage = qualifyControls({ html_available: true, url_is_https: false });
    expect(statusOf(httpPage, "technical-seo", "security.https")).toBe("applicable");
    expect(statusOf(httpPage, "technical-seo", "security.hsts")).toBe("not_applicable");

    const noImages = qualifyControls({ html_available: true, images_available: false });
    for (const id of ["a11y.image.alt", "images.dimensions", "images.alt-length", "images.responsive-hints", "images.loading-value", "images.src-declaration", "images.format-review"]) {
      expect(statusOf(noImages, "technical-seo", id)).toBe("not_applicable");
    }

    const noForms = qualifyControls({ html_available: true, forms_available: false, iframes_available: false, articles_available: false, jsonld_scripts_available: false, declared_resources_available: false });
    expect(statusOf(noForms, "technical-seo", "a11y.form.label")).toBe("not_applicable");
    expect(statusOf(noForms, "technical-seo", "a11y.iframe.title")).toBe("not_applicable");
    expect(statusOf(noForms, "technical-seo", "trust.author-signal")).toBe("not_applicable");
    expect(statusOf(noForms, "technical-seo", "trust.date-signal")).toBe("not_applicable");
    expect(statusOf(noForms, "technical-seo", "html.jsonld.syntax")).toBe("not_applicable");
    expect(statusOf(noForms, "technical-seo", "performance.resource-duplicates")).toBe("not_applicable");

    const noAlternates = qualifyControls({ html_available: true, hreflang_available: false });
    for (const id of ["international.hreflang.format", "international.hreflang.conflicts", "international.hreflang.self",
      "international.hreflang.reciprocity", "international.hreflang.target-indexability", "international.hreflang.target-canonical", "international.hreflang.target-language"]) {
      expect(statusOf(noAlternates, "technical-seo", id)).toBe("not_applicable");
    }
    const alternatesNotFetched = qualifyControls({ html_available: true, hreflang_available: true, alternate_pages_available: false });
    expect(statusOf(alternatesNotFetched, "technical-seo", "international.hreflang.format")).toBe("applicable");
    expect(statusOf(alternatesNotFetched, "technical-seo", "international.hreflang.self")).toBe("applicable");
    for (const id of ["international.hreflang.reciprocity", "international.hreflang.target-indexability", "international.hreflang.target-canonical", "international.hreflang.target-language"]) {
      expect(statusOf(alternatesNotFetched, "technical-seo", id)).toBe("not_applicable");
    }

    const singlePage = qualifyControls({ html_available: true, link_graph_available: false });
    for (const id of ["links.incoming", "links.depth", "links.outgoing", "links.anchor-text", "links.nofollow"]) {
      expect(statusOf(singlePage, "technical-seo", id)).toBe("not_applicable");
    }
  });

  it("requires domain verification and a recorded render for rendering-dependent controls", () => {
    const unverified = qualifyControls({ html_available: true, rendered_dom_available: true });
    for (let i = 1; i <= 4; i++) expect(statusOf(unverified, "geo-v2", "P0" + i)).toBe("unknown");
    const unrendered = qualifyControls({ verified_domain: true, html_available: true });
    for (let i = 1; i <= 4; i++) expect(statusOf(unrendered, "geo-v2", "P0" + i)).toBe("unknown");
    for (const id of ["a11y.contrast", "a11y.keyboard", "rendering.mobile-parity", "rendering.dom-parity", "performance.local-cwv"]) {
      expect(statusOf(unrendered, "technical-seo", id)).toBe("unknown");
    }
    const ready = qualifyControls({ verified_domain: true, html_available: true, rendered_dom_available: true });
    for (let i = 1; i <= 4; i++) expect(statusOf(ready, "geo-v2", "P0" + i)).toBe("applicable");
    for (const id of ["a11y.contrast", "a11y.keyboard", "rendering.mobile-parity", "rendering.dom-parity", "performance.local-cwv"]) {
      expect(statusOf(ready, "technical-seo", id)).toBe("applicable");
    }
  });

  it("retains the exact deciding facts as evidence with a complete summary", () => {
    const report = qualifyControls({ html_available: true, url_is_https: false });
    const hsts = report.qualifications.find((q) => q.surface === "technical-seo" && q.id === "security.hsts")!;
    expect(hsts.status).toBe("not_applicable");
    expect(hsts.evidence).toEqual([
      { fact: "html_available", required: true, observed: true },
      { fact: "url_is_https", required: true, observed: false },
    ]);
    const p01 = report.qualifications.find((q) => q.surface === "geo-v2" && q.id === "P01")!;
    expect(p01.status).toBe("unknown");
    expect(p01.evidence.map((e) => [e.fact, e.observed])).toEqual([
      ["verified_domain", null], ["html_available", true], ["rendered_dom_available", null],
    ]);
    expect(report.summary.applicable + report.summary.notApplicable + report.summary.unknown).toBe(106);
  });

  it("rejects registry drift loudly", () => {
    const broken = controlRegistry().slice(1);
    expect(() => validateControlRegistry(broken)).toThrow("must match");
    const duplicated = [...controlRegistry(), controlRegistry()[0]];
    expect(() => validateControlRegistry(duplicated)).toThrow("Duplicate");
  });
});
