/**
 * G02.01 — Versioned control qualification registry.
 *
 * Every one of the 42 approved GEO v2 controls and 64 technical SEO checks is
 * qualified here against a deterministic three-valued rule (applicable /
 * not_applicable / unknown) over the closed-world fact vocabulary of
 * applicability.ts. The registry is data: it never changes a measurement, a
 * threshold or a weight — the approved GEO grid (v2.0.0, 100 points) and the
 * technical catalogue (technical-static-5, measurement classes added by G02.04)
 * stay the single sources of truth,
 * and PR #146's reconciled criteria are quoted, not redefined. A missing fact
 * is never turned into a failure (or an awarded point): it stays unknown.
 */
import { evaluateApplicability } from "./applicability.js";
import type { ApplicabilityFact, ApplicabilityFacts, ApplicabilityRule, ApplicabilityResult } from "./applicability.js";
import { GEO_V2_CONTROLS } from "./approved-grid.js";
import { GRID_VERSION } from "./rubric.js";
import { TECHNICAL_RULE_VERSION, technicalRules } from "../../../technical-seo/rules.js";

/** Version of this qualification registry; bumped when a rule changes. */
export const CONTROL_QUALIFICATION_VERSION = "control-qualification-1";

export type ControlSurface = "geo-v2" | "technical-seo";

export interface RegistryEntry {
  surface: ControlSurface;
  id: string;
  /** Category as versioned by the source registry (GEO category or technical category). */
  category: string;
  /** Version of the source registry this entry was reconciled against. */
  sourceVersion: string;
  /** Deterministic three-valued qualification rule. */
  rule: ApplicabilityRule;
  /** Deterministic statement of what the rule decides on. */
  basis: string;
  /** Reconciliation note quoting an already-approved decision (e.g. PR #146). */
  reconciliation: string | null;
}

export interface QualificationEvidence {
  fact: ApplicabilityFact;
  /** Value the rule requires for this fact. */
  required: boolean;
  /** Exact observed value; null when the fact is unknown/missing. */
  observed: boolean | null;
}

export interface ControlQualification {
  surface: ControlSurface;
  id: string;
  category: string;
  status: ApplicabilityResult;
  basis: string;
  reconciliation: string | null;
  evidence: readonly QualificationEvidence[];
}

export interface ControlQualificationReport {
  version: string;
  sources: { geoGrid: string; technicalRules: string };
  counts: { geo: number; technical: number };
  summary: { applicable: number; notApplicable: number; unknown: number };
  qualifications: readonly ControlQualification[];
}

interface Spec {
  readonly facts: readonly ApplicabilityFact[];
  readonly basis: string;
  readonly reconciliation?: string;
}

const HTML = "html_available";
const GEO_BASE = "meta, content and brand evidence is read from the audited page HTML";

/** PR #146 reconciliation notes: criteria are quoted, never redefined. */
const TITLE_RECONCILIATION =
  "PR #146 reconciled the shared title rule: 20-60 trimmed characters, identical in v2 M01 and the v1 meta.title control; qualification never changes the pass criteria";
const R02_RECONCILIATION =
  "PR #146: the R02 proof separates explicit per-crawler rules from generic * fallback allowance (classifyBot viaWildcard); wildcard-only allowance still passes";
const R05_RECONCILIATION =
  "PR #146: the R05 proof names the bots inheriting from the fallback group when generic and specific rules disagree";
const B03_RECONCILIATION =
  "PR #146: the B03 proof lists the three criteria (at least one outbound profile, one platform per profile, visible anchor plus schema sameAs) with their status";
const TITLE_BOUNDARY_RECONCILIATION =
  "PR #146 boundary: the technical catalogue stays independent and point-free; core.title.single checks title presence, the 20-60 length target belongs to the shared GEO rule";

/** GEO v2 (42): one spec per approved control id. */
const GEO_SPECS: Readonly<Record<string, Spec>> = {
  R01: { facts: [HTML], basis: "robots.txt accessibility is measured on every audited site; a missing robots.txt is a measured failure, never an exemption" },
  R02: { facts: [HTML, "robots_available"], basis: "per-crawler effective rules are resolved from the robots.txt artifact; R01 measures its accessibility", reconciliation: R02_RECONCILIATION },
  R03: { facts: [HTML, "robots_available"], basis: "robots rules and on-page indexing directives are compared; both artifacts are required" },
  R04: { facts: [HTML, "robots_available"], basis: "sitemap declarations are parsed from the robots.txt artifact" },
  R05: { facts: [HTML, "robots_available"], basis: "specific and fallback bot rules are compared within the robots.txt artifact", reconciliation: R05_RECONCILIATION },
  L01: { facts: [HTML], basis: "llms.txt accessibility is measured on every audited site; a missing llms.txt is a measured failure, never an exemption" },
  L02: { facts: [HTML, "llms_available"], basis: "llms.txt identity content is analysed; L01 measures the artifact's accessibility" },
  L03: { facts: [HTML, "llms_available"], basis: "llms.txt summary content is analysed; L01 measures the artifact's accessibility" },
  L04: { facts: [HTML, "llms_available"], basis: "llms.txt structure and links are analysed; L01 measures the artifact's accessibility" },
  L05: { facts: [HTML, "llms_available"], basis: "llms.txt word depth is counted; L01 measures the artifact's accessibility" },
  L06: { facts: [HTML, "llms_available"], basis: "llms.txt deep documentation structure is analysed; L01 measures the artifact's accessibility" },
  J01: { facts: [HTML], basis: "JSON-LD parseability is measured on whatever ld+json scripts the page declares" },
  J02: { facts: [HTML, "schema_available"], basis: "parsed JSON-LD business entities are analysed; J01 measures parseability" },
  J03: { facts: [HTML, "schema_available"], basis: "JSON-LD entity identifiers are compared; J01 measures parseability" },
  J04: { facts: [HTML, "schema_available"], basis: "JSON-LD WebSite/WebPage relationships are validated; J01 measures parseability" },
  J05: { facts: [HTML, "schema_available"], basis: "page-type-appropriate schema is validated; J01 measures parseability" },
  J06: { facts: [HTML, "schema_available"], basis: "visible content is compared with structured data; J01 measures parseability" },
  M01: { facts: [HTML], basis: GEO_BASE, reconciliation: TITLE_RECONCILIATION },
  M02: { facts: [HTML], basis: GEO_BASE },
  M03: { facts: [HTML], basis: GEO_BASE },
  M04: { facts: [HTML], basis: GEO_BASE },
  M05: { facts: [HTML], basis: GEO_BASE },
  C01: { facts: [HTML], basis: GEO_BASE },
  C02: { facts: [HTML], basis: GEO_BASE },
  C03: { facts: [HTML], basis: GEO_BASE },
  C04: { facts: [HTML], basis: GEO_BASE },
  C05: { facts: [HTML], basis: GEO_BASE },
  C06: { facts: [HTML], basis: GEO_BASE },
  C07: { facts: [HTML], basis: GEO_BASE },
  C08: { facts: [HTML], basis: GEO_BASE },
  B01: { facts: [HTML], basis: GEO_BASE },
  B02: { facts: [HTML], basis: GEO_BASE },
  B03: { facts: [HTML], basis: GEO_BASE, reconciliation: B03_RECONCILIATION },
  B04: { facts: [HTML], basis: GEO_BASE },
  B05: { facts: [HTML], basis: GEO_BASE },
  D01: { facts: [HTML], basis: "AI discovery endpoints are probed for the audited site" },
  D02: { facts: [HTML, "robots_available"], basis: "declared key pages are compared against the robots-declared sitemap coverage" },
  D03: { facts: [HTML], basis: "documentation entrypoints are verified by fetch" },
  P01: { facts: ["verified_domain", HTML, "rendered_dom_available"], basis: "isolated rendering (G02.03) requires verified domain ownership plus a recorded render; raw HTML alone cannot answer it" },
  P02: { facts: ["verified_domain", HTML, "rendered_dom_available"], basis: "isolated rendering (G02.03) requires verified domain ownership plus a recorded render; raw HTML alone cannot answer it" },
  P03: { facts: ["verified_domain", HTML, "rendered_dom_available"], basis: "isolated rendering (G02.03) requires verified domain ownership plus a recorded render; raw HTML alone cannot answer it" },
  P04: { facts: ["verified_domain", HTML, "rendered_dom_available"], basis: "isolated rendering (G02.03) requires verified domain ownership plus a recorded render; raw HTML alone cannot answer it" },
};

const STATIC = "static evidence is read from the audited page HTML";

/** Technical SEO (64): one spec per versioned rule id. */
const TECHNICAL_SPECS: Readonly<Record<string, Spec>> = {
  "core.title.single": { facts: [HTML], basis: STATIC, reconciliation: TITLE_BOUNDARY_RECONCILIATION },
  "core.description.single": { facts: [HTML], basis: STATIC },
  "core.canonical.single": { facts: [HTML], basis: STATIC },
  "core.indexing.noindex": { facts: [HTML], basis: STATIC },
  "a11y.document.lang": { facts: [HTML], basis: STATIC },
  "a11y.image.alt": { facts: [HTML, "images_available"], basis: "image alternatives are reviewed only when the audited page declares images; the static rule already returns not-applicable without them" },
  "a11y.id.unique": { facts: [HTML], basis: STATIC },
  "a11y.form.label": { facts: [HTML, "forms_available"], basis: "form labels are reviewed only when the audited page declares form controls; the static rule already returns not-applicable without them" },
  "a11y.button.name": { facts: [HTML], basis: STATIC },
  "a11y.iframe.title": { facts: [HTML, "iframes_available"], basis: "frame titles are reviewed only when the audited page declares frames; the static rule already returns not-applicable without them" },
  "a11y.main.landmark": { facts: [HTML], basis: STATIC },
  "a11y.contrast": { facts: [HTML, "rendered_dom_available"], basis: "computed colour contrast requires an isolated browser render" },
  "a11y.keyboard": { facts: [HTML, "rendered_dom_available"], basis: "keyboard and focus behaviour require an isolated browser render" },
  "security.https": { facts: [HTML], basis: STATIC },
  "security.hsts": { facts: [HTML, "url_is_https"], basis: "HSTS is an HTTPS-deployment property; the static rule already returns not-applicable on plain HTTP" },
  "security.csp": { facts: [HTML], basis: STATIC },
  "security.nosniff": { facts: [HTML], basis: STATIC },
  "security.referrer-policy": { facts: [HTML], basis: STATIC },
  "security.frame-policy": { facts: [HTML], basis: STATIC },
  "security.mixed-resource": { facts: [HTML], basis: STATIC },
  "security.insecure-form": { facts: [HTML], basis: STATIC },
  "security.tls-expiry": { facts: [HTML], basis: "certificate dates are collected by an authorised TLS instrument; the control applies to every audited page" },
  "security.cookies": { facts: [HTML], basis: "cookie attributes are inspected by an authorised instrument; the control applies to every audited page" },
  "html.doctype": { facts: [HTML], basis: STATIC },
  "html.charset": { facts: [HTML], basis: STATIC },
  "images.dimensions": { facts: [HTML, "images_available"], basis: "image dimensions are reviewed only when the audited page declares images; the static rule already returns not-applicable without them" },
  "images.alt-length": { facts: [HTML, "images_available"], basis: "image alternative length is reviewed only when the audited page declares images; the static rule already returns not-applicable without them" },
  "images.responsive-hints": { facts: [HTML, "images_available"], basis: "responsive image hints are reviewed only when the audited page declares images; the static rule already returns not-applicable without them" },
  "images.loading-value": { facts: [HTML, "images_available"], basis: "declared loading values are reviewed only when the audited page declares images; the static rule already returns not-applicable without them" },
  "images.src-declaration": { facts: [HTML, "images_available"], basis: "image source declarations are reviewed only when the audited page declares images; the static rule already returns not-applicable without them" },
  "images.format-review": { facts: [HTML, "images_available"], basis: "declared raster formats are reviewed only when the audited page declares images; the static rule already returns not-applicable without them" },
  "international.hreflang.format": { facts: [HTML, "hreflang_available"], basis: "hreflang declarations are reviewed only when the page declares alternates; the static rule already returns not-applicable without them" },
  "international.hreflang.conflicts": { facts: [HTML, "hreflang_available"], basis: "same-language conflicts are reviewed only when the page declares alternates" },
  "international.hreflang.self": { facts: [HTML, "hreflang_available"], basis: "self-reference is reviewed only when the page declares alternates" },
  "international.hreflang.reciprocity": { facts: [HTML, "hreflang_available", "alternate_pages_available"], basis: "reciprocal links are observed only when the declared alternate pages were themselves fetched" },
  "international.hreflang.target-indexability": { facts: [HTML, "hreflang_available", "alternate_pages_available"], basis: "alternate indexability is observed only when the declared alternate pages were themselves fetched" },
  "international.hreflang.target-canonical": { facts: [HTML, "hreflang_available", "alternate_pages_available"], basis: "alternate canonicals are observed only when the declared alternate pages were themselves fetched" },
  "international.hreflang.target-language": { facts: [HTML, "hreflang_available", "alternate_pages_available"], basis: "alternate primary language is observed only when the declared alternate pages were themselves fetched" },
  "performance.html-budget": { facts: [HTML], basis: STATIC },
  "performance.cache-policy": { facts: [HTML], basis: STATIC },
  "performance.head-script": { facts: [HTML], basis: STATIC },
  "performance.viewport": { facts: [HTML], basis: STATIC },
  "performance.resource-duplicates": { facts: [HTML, "declared_resources_available"], basis: "duplicate script/stylesheet declarations are reviewed only when such URLs are declared; the static rule already returns not-applicable without them" },
  "links.incoming": { facts: [HTML, "link_graph_available"], basis: "observed internal inbound links require a multi-page sample (link graph); a single page cannot answer them" },
  "links.depth": { facts: [HTML, "link_graph_available"], basis: "observed click depth requires a multi-page sample (link graph); a single page cannot answer them" },
  "links.outgoing": { facts: [HTML, "link_graph_available"], basis: "observed internal navigation links require a multi-page sample (link graph); a single page cannot answer them" },
  "links.anchor-text": { facts: [HTML, "link_graph_available"], basis: "observed anchor phrases require a multi-page sample (link graph); a single page cannot answer them" },
  "links.nofollow": { facts: [HTML, "link_graph_available"], basis: "internal nofollow review requires a multi-page sample (link graph); a single page cannot answer them" },
  "trust.author-signal": { facts: [HTML, "articles_available"], basis: "editorial authorship signals are reviewed only on pages with article content; the static rule already returns not-applicable without it" },
  "trust.date-signal": { facts: [HTML, "articles_available"], basis: "editorial date signals are reviewed only on pages with article content; the static rule already returns not-applicable without it" },
  "trust.contact-link": { facts: [HTML], basis: STATIC },
  "trust.about-link": { facts: [HTML], basis: STATIC },
  "trust.privacy-link": { facts: [HTML], basis: STATIC },
  "trust.editorial-review": { facts: [HTML], basis: "manual editorial verification applies to every audited page" },
  "html.head.single": { facts: [HTML], basis: STATIC },
  "html.body.single": { facts: [HTML], basis: STATIC },
  "html.root.single": { facts: [HTML], basis: STATIC },
  "html.title.in-head": { facts: [HTML], basis: STATIC },
  "html.description.in-head": { facts: [HTML], basis: STATIC },
  "html.jsonld.syntax": { facts: [HTML, "jsonld_scripts_available"], basis: "JSON-LD syntax is reviewed only when the page declares ld+json scripts; the static rule already returns not-applicable without them" },
  "html.full-validation": { facts: [HTML], basis: "full standards validation runs an independent validator; the control applies to every audited page" },
  "rendering.mobile-parity": { facts: [HTML, "rendered_dom_available"], basis: "desktop/mobile parity requires an isolated browser render with recorded viewports" },
  "rendering.dom-parity": { facts: [HTML, "rendered_dom_available"], basis: "raw/rendered DOM parity requires an isolated browser render" },
  "performance.local-cwv": { facts: [HTML, "rendered_dom_available"], basis: "local browser performance requires an isolated browser render" },
};

const buildRule = (facts: readonly ApplicabilityFact[]): ApplicabilityRule =>
  facts.length === 1
    ? { op: "fact", name: facts[0], value: true }
    : { op: "all", rules: facts.map((name) => ({ op: "fact", name, value: true })) };

const specEntry = (surface: ControlSurface, id: string, category: string, sourceVersion: string, spec: Spec): RegistryEntry => ({
  surface, id, category, sourceVersion,
  rule: buildRule(spec.facts),
  basis: spec.basis,
  reconciliation: spec.reconciliation ?? null,
});

/** The versioned registry: 42 GEO v2 controls plus 64 technical SEO checks. */
export function controlRegistry(): readonly RegistryEntry[] {
  const geo = GEO_V2_CONTROLS.map((control) => specEntry("geo-v2", control.id, control.category, GRID_VERSION, GEO_SPECS[control.id]));
  const technical = technicalRules().map((rule) => specEntry("technical-seo", rule.id, rule.category, TECHNICAL_RULE_VERSION, TECHNICAL_SPECS[rule.id]));
  return [...geo, ...technical];
}

/** Fails loudly on any drift between the specs, the approved grid and the
 * technical catalogue, and on any rule a missing fact could not answer. */
export function validateControlRegistry(entries: readonly RegistryEntry[] = controlRegistry()): void {
  const geoIds = GEO_V2_CONTROLS.map((control) => control.id).sort();
  const technicalIds = technicalRules().map((rule) => rule.id).sort();
  const specGeoIds = Object.keys(GEO_SPECS).sort();
  const specTechnicalIds = Object.keys(TECHNICAL_SPECS).sort();
  if (JSON.stringify(specGeoIds) !== JSON.stringify(geoIds)) {
    throw new Error("GEO qualification specs must cover exactly the 42 approved controls");
  }
  if (JSON.stringify(specTechnicalIds) !== JSON.stringify(technicalIds)) {
    throw new Error("Technical qualification specs must cover exactly the 64 versioned checks");
  }
  const seen = new Set<string>();
  for (const entry of entries) {
    const key = entry.surface + ":" + entry.id;
    if (seen.has(key)) throw new Error("Duplicate registry entry: " + key);
    seen.add(key);
    if (!entry.sourceVersion || !entry.basis) throw new Error("Incomplete registry entry: " + key);
    try {
      evaluateApplicability(entry.rule, {});
    } catch {
      throw new Error("Unanswerable qualification rule: " + key);
    }
  }
  const entryGeoIds = entries.filter((entry) => entry.surface === "geo-v2").map((entry) => entry.id).sort();
  const entryTechnicalIds = entries.filter((entry) => entry.surface === "technical-seo").map((entry) => entry.id).sort();
  if (JSON.stringify(entryGeoIds) !== JSON.stringify(geoIds) || JSON.stringify(entryTechnicalIds) !== JSON.stringify(technicalIds)) {
    throw new Error("Registry entries must match the 42 GEO and 64 technical control ids");
  }
}

/** Facts a rule references, in deterministic traversal order. */
function factsOfRule(rule: ApplicabilityRule): ApplicabilityFact[] {
  if (rule.op === "fact") return [rule.name];
  if (rule.op === "not") return factsOfRule(rule.rule);
  return rule.rules.flatMap((child) => factsOfRule(child));
}

function evidenceOf(entry: RegistryEntry, facts: ApplicabilityFacts): QualificationEvidence[] {
  const out: QualificationEvidence[] = [];
  for (const fact of factsOfRule(entry.rule)) {
    const observed = facts[fact];
    out.push({ fact, required: true, observed: typeof observed === "boolean" ? observed : null });
  }
  return out;
}

/** Deterministic qualification of every control against the observed facts.
 * Same facts, byte-identical answer; a missing fact stays unknown. */
export function qualifyControls(facts: ApplicabilityFacts): ControlQualificationReport {
  validateControlRegistry();
  const qualifications: ControlQualification[] = controlRegistry().map((entry) => ({
    surface: entry.surface,
    id: entry.id,
    category: entry.category,
    status: evaluateApplicability(entry.rule, facts),
    basis: entry.basis,
    reconciliation: entry.reconciliation,
    evidence: evidenceOf(entry, facts),
  }));
  const summary = { applicable: 0, notApplicable: 0, unknown: 0 };
  for (const qualification of qualifications) {
    if (qualification.status === "applicable") summary.applicable += 1;
    else if (qualification.status === "not_applicable") summary.notApplicable += 1;
    else summary.unknown += 1;
  }
  return {
    version: CONTROL_QUALIFICATION_VERSION,
    sources: { geoGrid: GRID_VERSION, technicalRules: TECHNICAL_RULE_VERSION },
    counts: { geo: 42, technical: 64 },
    summary,
    qualifications,
  };
}
