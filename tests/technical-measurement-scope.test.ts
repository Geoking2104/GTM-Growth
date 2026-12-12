import {expect,it} from "vitest";
import {TECHNICAL_RULE_VERSION,assessTechnicalPage,technicalMeasurements,technicalRules,unknownTechnicalFindings} from "../src/technical-seo/rules.js";
import {linkGraph,orphanReport} from "../src/technical-seo/link-graph.js";
import {documentMeasurement,documentPerformanceSummary} from "../src/technical-seo/performance.js";

it("classifies every check explicitly as static, browser, instrument or manual measurement",()=>{
 const rules=technicalRules();
 expect(rules).toHaveLength(64);
 expect(TECHNICAL_RULE_VERSION).toBe("technical-static-5");
 expect(new Set(rules.map((r: {measurement: string})=>r.measurement))).toEqual(new Set(["static","browser","instrument","manual"]));
 expect(rules.filter((r: {measurement: string})=>r.measurement==="static")).toHaveLength(55);
 expect(rules.filter((r: {measurement: string})=>r.measurement==="browser").map((r: {id: string})=>r.id))
  .toEqual(["a11y.contrast","a11y.keyboard","rendering.mobile-parity","rendering.dom-parity","performance.local-cwv"]);
 expect(rules.filter((r: {measurement: string})=>r.measurement==="instrument").map((r: {id: string})=>r.id))
  .toEqual(["security.tls-expiry","security.cookies"]);
 expect(rules.filter((r: {measurement: string})=>r.measurement==="manual").map((r: {id: string})=>r.id))
  .toEqual(["trust.editorial-review","html.full-validation"]);
});
it("keeps browser, instrument and manual controls unknown in a static crawl",()=>{
 const result=assessTechnicalPage("https://example.com/",`<!doctype html><html lang="en"><head><title>Page</title></head><body><main><p>Content</p></main></body></html>`,{});
 for(const rule of technicalRules())if(rule.measurement!=="static")expect(result.find(f=>f.id===rule.id)?.status).toBe("unknown");
 expect(result.find(f=>f.id==="core.title.single")?.status).toBe("pass");
});
it("splits sample coverage by measurement class without hiding unmeasured controls",()=>{
 const split=technicalMeasurements(unknownTechnicalFindings());
 expect(split.scope).toBe("static-crawl-cannot-measure-browser-controls");
 expect(split.static).toEqual({total:55,measured:0,unknown:55,notApplicable:0});
 expect(split.browser).toEqual({total:5,measured:0,unknown:5,notApplicable:0});
 expect(split.instrument).toEqual({total:2,measured:0,unknown:2,notApplicable:0});
 expect(split.manual).toEqual({total:2,measured:0,unknown:2,notApplicable:0});
 const html=assessTechnicalPage("https://example.com/","<!doctype html><html><head><title>Page</title></head><body><main></main></body></html>",{});
 const measured=technicalMeasurements([html[0]!,...html.filter(f=>f.id==="a11y.contrast"||f.id==="a11y.keyboard"||f.id==="a11y.image.alt")]);
 expect(measured.static.measured).toBe(1);
 expect(measured.browser.unknown).toBe(2);
});
it("scopes potential orphans to the observed sample, never beyond it",()=>{
 const a="https://example.com/",b=a+"page",c=a+"seed";
 const evidence=(targets:string[])=>({targets,complete:true,anchors:targets.length,genericAnchors:0,noFollowAnchors:0});
 const pages=[
  {url:a,outcome:"html",links:[b],linksCapped:false,linkEvidence:evidence([b])},
  {url:b,outcome:"html",links:[],linksCapped:false,linkEvidence:evidence([])},
  {url:c,outcome:"html",links:[],linksCapped:false,linkEvidence:evidence([])},
 ];
 const settled=linkGraph({start:a,seeds:[c],queue:[],capped:false,pages});
 const report=orphanReport(settled);
 expect(report.scope).toBe("potential-orphans-within-observed-sample");
 expect(report.candidates).toEqual([c]);
 expect(report.provisional).toBe(false);
 expect(report.sampleComplete).toBe(true);
 expect(report.limits.join(" ")).toContain("not an orphan");
 expect(orphanReport(linkGraph({start:a,seeds:[c],queue:[a+"pending"],capped:false,pages})).provisional).toBe(true);
 expect(orphanReport(linkGraph({start:a,seeds:[c],queue:[],capped:true,pages})).provisional).toBe(true);
 expect(orphanReport(linkGraph({start:a,seeds:[c],queue:[],capped:false,pages:pages.map(p=>({...p,linkEvidence:{...p.linkEvidence!,complete:false}}))})).provisional).toBe(true);
 const nonHtml=linkGraph({start:a,seeds:[c],queue:[],capped:false,pages:[pages[0]!,pages[1]!,{...pages[2]!,outcome:"blocked"}]});
 expect(orphanReport(nonHtml).candidates).toEqual([]);
});
it("summarises document performance as downloads only, never CWV",()=>{
 const at="2026-12-01T00:00:00Z";
 const pages=[
  {outcome:"html",document:documentMeasurement("<html>1234567</html>",10,at)},
  {outcome:"html",document:documentMeasurement("<html>123</html>",null,at)},
  {outcome:"blocked"},
 ];
 const summary=documentPerformanceSummary(pages);
 expect(summary.scope).toBe("document-download-only");
 expect(summary.measuredPages).toBe(2);
 expect(summary.htmlBytes).toEqual({median:18,max:20});
 expect(summary.fetchMs).toEqual({median:10,max:10});
 expect(summary.limits.join(" ")).toContain("not a browser");
 expect(JSON.stringify(summary)).not.toContain("<html>");
 expect(documentPerformanceSummary([])).toMatchObject({measuredPages:0,htmlBytes:{median:null,max:null},fetchMs:{median:null,max:null}});
});
