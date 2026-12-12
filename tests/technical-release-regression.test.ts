import {expect,it} from "vitest";
import {assessTechnicalPage} from "../src/technical-seo/rules.js";
import {TECHNICAL_METHOD} from "../src/technical-seo/gate.js";
import {evaluateReleaseRegression,sampleIncompatibilities,pageCohort,type RegressionSample} from "../src/technical-seo/regression.js";

const url="https://example.com/",start="https://example.com/";
const okHtml='<!doctype html><html lang="en"><head><title>Page</title><meta name="description" content="Description"><link rel="canonical" href="/"><meta charset="utf-8"></head><body><main><img alt="" width="50" height="50" src="/image"><label for="q">Query</label><input id="q"><button>Go</button></main></body></html>';
const failingHtml=okHtml.replace("<title>Page</title>","");
const checks=(body=okHtml)=>assessTechnicalPage(url,body,{"content-type":"text/html"});
const htmlPage=(body=okHtml)=>({url,outcome:"html" as const,technical:checks(body)});
const sample=(at:string,pages=[htmlPage()],extra:Partial<RegressionSample>={}):RegressionSample=>({method:TECHNICAL_METHOD,scope:"s",createdAt:at,queue:[],capped:false,start,pages,...extra});

it("lists explicit incompatibilities instead of opaque refusals",()=>{
 const a=sample("2026-12-01"),b=sample("2026-12-02");
 expect(sampleIncompatibilities(a,b)).toEqual([]);
 expect(evaluateReleaseRegression(a,sample("2026-12-02",[htmlPage()],{method:"legacy-crawl-v1"}),["core.title.single"]).incompatibilities).toEqual(["current-method"]);
 expect(evaluateReleaseRegression(sample("2026-12-01",[htmlPage()],{method:"legacy-crawl-v1"}),b,["core.title.single"]).incompatibilities).toEqual(["previous-method"]);
 expect(evaluateReleaseRegression(a,sample("2026-12-02",[htmlPage()],{method:"verified-static-crawl-v2/technical-static-4"}),["core.title.single"]).incompatibilities).toEqual(["current-control-version"]);
 expect(evaluateReleaseRegression(a,sample("2026-12-02",[htmlPage()],{start:"https://other.example/"}),["core.title.single"]).incompatibilities).toEqual(["domain"]);
 expect(evaluateReleaseRegression(a,sample("2026-12-01"),["core.title.single"]).incompatibilities).toEqual(["order"]);
 expect(evaluateReleaseRegression(a,sample("2026-12-02",[htmlPage()],{queue:["https://example.com/x"]}),["core.title.single"]).incompatibilities).toEqual(["unsettled-queue"]);
 expect(evaluateReleaseRegression(a,b,["core.title.single"]).incompatibilities).toEqual([]);
});
it("requires the exact same page cohort on both sides",()=>{
 const wide=[htmlPage(),{url:url+"gone",outcome:"html" as const,technical:checks()}];
 const added=evaluateReleaseRegression(sample("2026-12-01"),sample("2026-12-02",wide),["core.title.single"]);
 expect(added.status).toBe("not-comparable");
 expect(added.incompatibilities).toEqual(["page-cohort"]);
 expect(added.cohort.addedInCurrent).toEqual([url+"gone"]);
 expect(added.cohort.missingFromCurrent).toEqual([]);
 const dropped=evaluateReleaseRegression(sample("2026-12-01",wide),sample("2026-12-02"),["core.title.single"]);
 expect(dropped.incompatibilities).toEqual(["page-cohort"]);
 expect(dropped.cohort.missingFromCurrent).toEqual([url+"gone"]);
 expect(dropped.cohort.addedInCurrent).toEqual([]);
 expect(pageCohort(sample("2026-12-01"),sample("2026-12-02")).identical).toBe(true);
});
it("scores a comparable pair and reports per-rule before/after transitions",()=>{
 const ok=evaluateReleaseRegression(sample("2026-12-01"),sample("2026-12-02"),["core.title.single"]);
 expect(ok.status).toBe("passed");
 expect(ok.matched).toBe(1);
 expect(ok.coverage).toBe(100);
 expect(ok.rules[0]).toEqual({id:"core.title.single",fixed:0,regressed:0,stillFailing:0,stillPassing:1,unmeasured:0,notApplicable:0});
 const fixed=evaluateReleaseRegression(sample("2026-12-01",[htmlPage(failingHtml)]),sample("2026-12-02"),["core.title.single"]);
 expect(fixed.status).toBe("passed");
 expect(fixed.rules[0].fixed).toBe(1);
 const regressed=evaluateReleaseRegression(sample("2026-12-01"),sample("2026-12-02",[htmlPage(failingHtml)]),["core.title.single"]);
 expect(regressed.status).toBe("blocked");
 expect(regressed.findings).toContainEqual({url,id:"core.title.single",reason:"regression"});
 expect(regressed.rules[0].regressed).toBe(1);
 const stillFailing=evaluateReleaseRegression(sample("2026-12-01",[htmlPage(failingHtml)]),sample("2026-12-02",[htmlPage(failingHtml)]),["core.title.single"]);
 expect(stillFailing.status).toBe("blocked");
 expect(stillFailing.rules[0].stillFailing).toBe(1);
});
it("keeps unmeasured rules unknown and never scores a failed page as passing",()=>{
 const a=sample("2026-12-01"),b=sample("2026-12-02");
 const unknown=evaluateReleaseRegression(a,b,["a11y.contrast"]);
 expect(unknown.status).toBe("blocked");
 expect(unknown.coverage).toBe(0);
 expect(unknown.findings).toContainEqual({url,id:"a11y.contrast",reason:"unmeasured"});
 expect(unknown.rules[0].unmeasured).toBe(1);
 const mixed=evaluateReleaseRegression(a,b,["core.title.single","a11y.contrast"]);
 expect(mixed.coverage).toBe(50);
 // A page that failed to download after the release stays in the cohort, blocks and is never a fix.
 const failed=evaluateReleaseRegression(a,sample("2026-12-02",[{url,outcome:"unavailable" as const}]),["core.title.single"]);
 expect(failed.status).toBe("blocked");
 expect(failed.matched).toBe(0);
 expect(failed.findings).toEqual([{url,id:"page",reason:"missing-page"}]);
 expect(failed.rules[0].stillPassing).toBe(0);
 expect(failed.rules[0].fixed).toBe(0);
 // A capped or link-capped sample is a bounded sample and can never pass.
 expect(evaluateReleaseRegression(a,sample("2026-12-02",[htmlPage()],{capped:true}),["core.title.single"]).status).toBe("blocked");
 expect(evaluateReleaseRegression(a,sample("2026-12-02",[{...htmlPage(),linksCapped:true}]),["core.title.single"]).status).toBe("blocked");
});
it("validates required rules and coverage bounds",()=>{
 const a=sample("2026-12-01"),b=sample("2026-12-02");
 expect(()=>evaluateReleaseRegression(a,b,[])).toThrow("INVALID_RELEASE_REGRESSION");
 expect(()=>evaluateReleaseRegression(a,b,["nope.rule"])).toThrow("INVALID_RELEASE_REGRESSION");
 expect(()=>evaluateReleaseRegression(a,b,["core.title.single"],101)).toThrow("INVALID_RELEASE_REGRESSION");
});
