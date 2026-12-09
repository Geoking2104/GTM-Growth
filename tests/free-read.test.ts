import { describe, expect, it } from "vitest";
import { runFreeRead } from "../src/freeread/index.js";
import { findTagIds } from "../src/freeread/analytics.js";
import type { FetchResult, Fetcher } from "../src/geo/http.js";

const HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Acme analytics for B2B teams</title>
  <meta name="description" content="Acme measures what search and AI assistants do with your pages, with evidence for every number in the report.">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="https://acme.com/">
  <meta property="og:title" content="Acme">
  <meta property="og:image" content="https://acme.com/og.png">
  <meta name="google-site-verification" content="abc123">
  <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Acme","sameAs":["https://www.linkedin.com/company/acme"]}</script>
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-ABC123XYZ"></script>
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('consent','default',{ad_storage:'denied'})</script>
</head>
<body>
  <h1>Acme</h1>
  <h2>What we measure</h2>
  <p>We measure sessions, clicks and citations across five engines.</p>
  <h2>How it works</h2>
  <ul><li>Read the page</li><li>Score the signals</li><li>Rank the fixes</li></ul>
  <a href="/pricing">Pricing</a>
  <a href="https://developers.google.com/search">Google docs</a>
  <img src="/hero.png" alt="Dashboard">
  <img src="/icon.png">
</body>
</html>`;

const ROBOTS = "User-agent: *\nAllow: /\n\nSitemap: https://acme.com/sitemap.xml\n";
const SITEMAP = `<?xml version="1.0"?><urlset><url><loc>https://acme.com/</loc><lastmod>2026-10-30</lastmod></url><url><loc>https://acme.com/pricing</loc><lastmod>2026-10-29</lastmod></url></urlset>`;

function fakeFetcher(): Fetcher {
  return async (url: string): Promise<FetchResult> => {
    const respond = (body: string, status = 200): FetchResult => ({
      url,
      status,
      ok: status < 400,
      headers: { "content-type": "text/html" },
      body,
    });
    if (url.endsWith("/robots.txt")) return respond(ROBOTS);
    if (url.endsWith("/sitemap.xml")) return respond(SITEMAP);
    if (url.includes("/sitemap_index.xml")) return respond("not found", 404);
    if (url.includes("/llms.txt")) return respond("not found", 404);
    if (url.includes("/ai/") || url.includes("/.well-known/ai.txt")) return respond("not found", 404);
    return respond(HTML);
  };
}

describe("free read", () => {
  it("includes the 360° contract in the actual free-read response without private data claims", async () => {
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: fakeFetcher() });
    expect(result.report360).toMatchObject({ schemaVersion: 1, method: "geo-v2-public-evidence", scope: "single_public_url", comparison: null });
    expect(result.report360.sourceUrl).toBe("https://acme.com/");
    expect(result.report360.pillars.map(p => p.id)).toEqual(["seo", "geo", "ai", "crm", "social"]);
    expect(result.report360.pillars.find(p => p.id === "ai")?.score).toBeNull();
    expect(result.report360.pillars.find(p => p.id === "crm")?.score).toBeNull();
    expect(result.report360.actions.some(a => a.kind === "next_step" && a.proof !== null)).toBe(false);
    expect(result.report360.actions.some(a => a.kind === "observed_fix" && a.proof?.observedAt === result.evidence.observedAt)).toBe(true);
  });

  it("delivers 42 distinct GEO v2 controls, safe visual metadata and zero publishable score points", async () => {
    const requests: string[] = [];
    const base = fakeFetcher();
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: (url, options) => {
      requests.push(url);
      return base(url, options);
    } });
    expect(result.geoV2.controls).toHaveLength(42);
    expect(new Set(result.geoV2.controls.map(control => control.controlId)).size).toBe(42);
    expect(result.geoV2.score).toBeNull();
    expect(result.geoV2.controls.find(control => control.controlId === "M01")).toMatchObject({ status: "measured", outcome: "pass" });
    expect(result.geoV2.controls.find(control => control.controlId === "P02")).toMatchObject({ status: "unknown", outcome: "unknown", proof: null });
    expect(result.report360.geoV2).toEqual(result.geoV2);
    expect(JSON.stringify(result.geoV2)).not.toMatch(/"earned"|"scoreRange"|"measuredPoints"|"maxPoints"/);
    expect(result.report360.pillars.find(p => p.id === "geo")?.score).toBeNull();
    expect(result.report360.actions.filter(a => a.pillar === "geo" && a.kind === "observed_fix")
      .every(a => a.checkId && a.proof?.sourceUrl.startsWith("https://"))).toBe(true);
    expect(result.report360.sourcePreview).toMatchObject({ title: "Acme analytics for B2B teams", heading: "Acme", screenshotUrl: null });
    expect(result.report360.sourcePreview?.headingCounts).toEqual({ h2: 2, h3: 0 });
    expect(requests.filter(url => url === "https://acme.com/")).toHaveLength(1);
    expect(requests.filter(url => url === "https://acme.com/robots.txt")).toHaveLength(1);
    expect(requests.filter(url => url === "https://acme.com/sitemap.xml")).toHaveLength(1);
  });

  it("records source values, fetch statuses and sitemap examples for the four public proofs", async () => {
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: fakeFetcher() });
    expect(result.evidence.title).toMatchObject({ value: "Acme analytics for B2B teams", characters: 28, present: true });
    expect(result.evidence.canonicals[0].value).toBe("https://acme.com/");
    expect(result.evidence.directives).toContainEqual({ agent: "robots", value: "index, follow", truncated: false });
    expect(result.evidence.robots.declarations).toEqual(["https://acme.com/sitemap.xml"]);
    expect(result.evidence.sitemaps[0]).toMatchObject({ status: 200, document: { kind: "urlset", count: 2, examples: ["https://acme.com/", "https://acme.com/pricing"] } });
    expect(result.evidence.sitemaps[1]).toMatchObject({ requestedUrl: "https://acme.com/sitemap_index.xml", status: 404, document: null });
    expect(Number.isFinite(Date.parse(result.evidence.observedAt))).toBe(true);
  });

  it("distinguishes timeout from absence and rejects an HTML soft 404 as a sitemap", async () => {
    const base = fakeFetcher();
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: async (url, init) => {
      if (url.endsWith("/sitemap_index.xml")) throw new Error("timeout");
      if (url.endsWith("/sitemap.xml")) return { url, status: 200, ok: true, headers: {}, body: "<html><h1>Not found</h1></html>" };
      return base(url, init);
    } });
    expect(result.evidence.sitemaps.map(item => [item.status, item.document])).toEqual([[200, null], [null, null]]);
    expect(result.sitemapMap).toBeNull();
  });

  it.each(['<meta name="robots" content="noindex, follow">', '<meta name="googlebot" content="none">'])("does not call a page indexable when HTML contains %s", async tag => {
    const base = fakeFetcher();
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: async (url, init) => {
      const response = await base(url, init);
      return url === "https://acme.com/" ? { ...response, body: response.body.replace('<meta name="robots" content="index, follow">', tag) } : response;
    } });
    expect(result.tables.find(table => table.id === "gsc.readiness")?.rows.find(row => row.label === "Indexability")).toMatchObject({ status: "fail", value: "noindex directive found" });
  });

  it("returns the GEO score and the fixes that move it", async () => {
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: fakeFetcher() });
    expect(result.score).toBeGreaterThan(0);
    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.topFixes.length).toBeLessThanOrEqual(3);
    expect(result.headline.find((row) => row.label === "GEO v1 legacy (deprecated)")?.value).toMatch(/^\d+\/100$/);
    expect(result.opportunities.length).toBeGreaterThan(result.topFixes.length);
    expect(result.opportunities.length).toBeLessThanOrEqual(12);
    expect(result.opportunities.every((entry) => entry.checkId && entry.action && entry.evidence)).toBe(true);
    expect(result.checksSummary.total).toBeGreaterThan(0);
    expect(result.checksSummary.passed + result.checksSummary.toImprove).toBe(result.checksSummary.total);
  });

  it("exposes bounded, observed page headings for hypothetical buyer questions", async () => {
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: fakeFetcher() });
    expect(result.pageSignals).toEqual({
      title: "Acme analytics for B2B teams",
      description: "Acme measures what search and AI assistants do with your pages, with evidence for every number in the report.",
      htmlLang: "en",
      h1: ["Acme"],
      h2: ["What we measure", "How it works"],
      h2Count: 2, h3Count: 0,
      h3: [],
      headingCounts: { h2: 2, h3: 0 },
    });
  });

  it("reports only outbound social identities actually present in the measured HTML/schema", async () => {
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: fakeFetcher() });
    expect(result.socialProfiles).toEqual([
      { platform: "LinkedIn", url: "https://www.linkedin.com/company/acme", source: "schema" },
    ]);
    expect(JSON.stringify(result.socialProfiles)).not.toMatch(/backlink|inbound/i);
  });

  it("includes the SEO tables", async () => {
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: fakeFetcher() });
    const ids = result.tables.map((table) => table.id);
    expect(ids).toContain("seo.meta");
    expect(ids).toContain("seo.content");
    expect(ids).toContain("seo.technical");
    const meta = result.tables.find((table) => table.id === "seo.meta")!;
    expect(meta.sample).toBeFalsy();
    expect(meta.rows.find((row) => row.label === "Title")?.status).toBe("pass");
    expect(meta.rows.find((row) => row.label === "Canonical")?.status).toBe("pass");
  });

  it("returns sitemap-only map metrics", async () => {
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: fakeFetcher() });
    expect(result.sitemapMap?.nodeCount).toBe(2);
    expect(result.sitemapMap?.metrics.lastmodCoveragePercent).toBe(100);
    expect(result.sitemapMap?.nodes.map((node) => node.url)).toContain("https://acme.com/pricing");
  });

  it("reads the GA4 and Search Console signals without a Google account", async () => {
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: fakeFetcher() });
    const ga4 = result.tables.find((table) => table.id === "ga4.readiness")!;
    const gsc = result.tables.find((table) => table.id === "gsc.readiness")!;
    expect(ga4.rows.find((row) => row.label === "GA4 measurement IDs")?.value).toBe("G-ABC123XYZ");
    expect(ga4.rows.find((row) => row.label === "Consent mode")?.status).toBe("pass");
    expect(gsc.rows.find((row) => row.label === "Sitemap")?.value).toContain("2 URL");
    expect(gsc.rows.find((row) => row.label === "Indexability")?.status).toBe("pass");
  });

  it("marks traffic reports as sample unless a property is connected", async () => {
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: fakeFetcher() });
    const traffic = result.tables.filter((table) => table.id.endsWith(".traffic"));
    expect(traffic).toHaveLength(2);
    for (const table of traffic) {
      expect(table.sample).toBe(true);
      expect(table.connected).toBe(false);
      expect(table.subtitle).toContain("sample");
    }
  });

  it("flags a connected property as live", async () => {
    const result = await runFreeRead({
      url: "https://acme.com/",
      fetcher: fakeFetcher(),
      traffic: {
        connected: true,
        ga4: { period: "Last 28 days", rows: [{ label: "Sessions", value: "1,204" }] },
        gsc: { period: "Last 28 days", rows: [{ label: "Clicks", value: "88" }] },
      },
    });
    const ga4 = result.tables.find((table) => table.id === "ga4.traffic")!;
    expect(ga4.sample).toBe(false);
    expect(ga4.connected).toBe(true);
    expect(ga4.rows[0].value).toBe("1,204");
  });

  it("states its limits", async () => {
    const result = await runFreeRead({ url: "https://acme.com/", fetcher: fakeFetcher() });
    expect(result.limitations.join(" ")).toContain("sample data");
  });

  it("detects the tag identifiers in the delivered HTML", () => {
    const ids = findTagIds(HTML + "<script>gtag('config','G-SECOND123')</script>");
    expect(ids.ga4).toEqual(["G-ABC123XYZ", "G-SECOND123"]);
    expect(ids.gtm).toEqual([]);
  });
});
