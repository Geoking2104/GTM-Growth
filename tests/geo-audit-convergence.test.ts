import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { runGeoAudit } from "../src/geo/audit.js";
import { geoTools } from "../src/tools/geo.js";
import { runFreeRead } from "../src/freeread/index.js";
import { fetchPublicPage } from "../src/http/public-fetch.js";
import type { Fetcher } from "../src/geo/http.js";

vi.mock("../src/http/public-fetch.js", () => ({ fetchPublicPage: vi.fn() }));

const url = "https://example.org/store/";
const robots = "User-agent: *\nAllow: /\nCrawl-delay: 12";
function fixture(title: string, robotsText = robots): Fetcher {
  const html = `<html><head><title>${title}</title><meta name="robots" content="noai">
    <script type="application/ld+json">{"@type":"Organization","name":"Unmatched"}</script>
    <script type="application/ld+json">{bad</script></head><body><h1>Real heading</h1>
    ${"<h2>Subheading</h2>".repeat(10)}<h3>Detail</h3><img src="photo.png">
    <a href="https://www.facebook.com/brand">Facebook</a>
    <a href="https://instagram.com/brand">Instagram</a></body></html>`;
  return async target => {
    const isRobots = new URL(target).pathname === "/robots.txt", ok = target === url || isRobots;
    return { url: target, ok, status: ok ? 200 : 404, body: isRobots ? robotsText : ok ? html : "", headers: { "x-robots-tag":"noindex" } };
  };
}
const tool = geoTools.find(item => item.name === "geo_audit")!;
describe("shared GEO audit contract", () => {
  it.each([7, 19, 20, 60, 61])("agrees on title length %i across SEO, current legacy and current GEO", async length => {
    const fetcher = fixture("A".repeat(length)), pass = length >= 20 && length <= 60;
    const read = await runFreeRead({ url, fetcher });
    const row = read.tables.find(t => t.id === "seo.meta")!.rows.find(r => r.label === "Title")!;
    expect(row.status === "pass").toBe(pass);
    expect(read.geoV2.controls.find(c => c.controlId === "M01")?.outcome).toBe(pass ? "pass" : "review");
    const audit = await runGeoAudit({ url, fetcher });
    expect(audit.checks.find(c => c.id === "meta.title")?.status === "pass").toBe(pass);
  });

  it("returns the same canonical ledger from the actual MCP handler, preserves all counts and offers explicit legacy compatibility", async () => {
    const fetcher = fixture("Short");
    vi.mocked(fetchPublicPage).mockImplementation(fetcher);
    const read = await runFreeRead({url,fetcher});
    const result = JSON.parse((await tool.handler({ url })).content[0].text);
    expect(result.geoV2).toEqual(read.geoV2);
    expect(result.rubricVersion).toBe("v2.1.0");
    expect(result.geoV2.controls).toHaveLength(42);
    expect(result.geoV2.score).toBeNull();
    expect(result.projectedScore).toBeUndefined();
    expect(read.report360.sourcePreview).toMatchObject({heading:"Real heading",h2Count:10,h3Count:1});
    expect(read.report360.sourcePreview?.subheadings).toHaveLength(4);

    const legacy = JSON.parse((await tool.handler({ url, rubricVersion:"v1" })).content[0].text);
    const audit = await runGeoAudit({url,fetcher});
    expect(legacy).toMatchObject({rubricVersion:"v1.1",score:audit.score});
    expect(legacy.checks).toHaveLength(47);
    const doc = readFileSync("docs/mcp/GEO-RUBRIC-CROSSWALK.md", "utf8");
    const documented = [...doc.matchAll(/^\| `([^\s`]+\.[^\s`]+)` \|/gm)].map(row => row[1]);
    expect(documented.sort()).toEqual(audit.checks.map(row => row.id).sort());
    expect(audit.checks.filter(row => row.max > 0)).toHaveLength(41);
    const historic = await runGeoAudit({ url, fetcher, historicalV1: true });
    expect(historic.checks.find(c => c.id === "meta.title")?.status).toBe("pass");
    expect(audit.checks.find(c => c.id === "meta.title")?.status).toBe("partial");
  });

  it("attributes robots and discovery evidence to the final origin after a redirect", async () => {
    const entry = "https://old.example.org/old-page";
    const urls: string[] = [], source = fixture("Descriptive page title");
    const read = await runFreeRead({ url: entry, fetcher: async (target, options) => {
      urls.push(target);
      return source(target === entry ? url : target, options);
    } });
    expect(urls.filter(target => target.startsWith("https://old.example.org/"))).toEqual([entry]);
    expect(read.geoV2.controls.find(c => c.controlId === "R02")?.proof?.url).toBe("https://example.org/robots.txt");
    expect(read.report360.sourceUrl).toBe(url);
  });

  it("separates path access from named bot control and explains precisely which profile evidence is missing", async () => {
    const read = await runFreeRead({url,fetcher:fixture("Corthay")});
    const control = (id: string) => read.geoV2.controls.find(c => c.controlId === id)!;
    expect(control("R02")).toMatchObject({outcome:"pass",proof:{robots:{path:"/store/",decisions:expect.arrayContaining([{bot:"OAI-SearchBot",source:"wildcard",allowed:true}])}}});
    expect(control("R05").outcome).toBe("review");
    expect(control("R05").proof?.value).toContain("No named policy");
    expect(control("B03")).toMatchObject({outcome:"review",proof:{social:{missingSameAs:["facebook","instagram"],missingAnchor:[],conflictingPlatforms:[]}}});
    const explicit = "User-agent: *\nAllow: /\nUser-agent: OAI-SearchBot\nDisallow: /store";
    const denied = await runFreeRead({url,fetcher:fixture("Corthay",explicit)});
    expect(denied.geoV2.controls.find(c => c.controlId === "R02")).toMatchObject({outcome:"review",proof:{robots:{decisions:expect.arrayContaining([{bot:"OAI-SearchBot",source:"explicit",allowed:false}])}}});
  });
});
