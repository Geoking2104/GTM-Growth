import {expect,it} from "vitest";
import {extractLinkEvidence,linkGraph,resolveLinkFindings} from "../src/technical-seo/link-graph.js";
import {assessTechnicalPage} from "../src/technical-seo/rules.js";
import {documentMeasurement,snapshotPerformance} from "../src/technical-seo/performance.js";
import {captureAuditSnapshot} from "../src/geo/proof/snapshot.js";
const a="https://example.com/",b=a+"page",c=a+"seed";
const page=(url:string,html:string)=>{const e=extractLinkEvidence(html,url)!;return {url,outcome:"html",links:e.targets,linksCapped:!e.complete,linkEvidence:e,technical:assessTechnicalPage(url,html,{})};};
it("computes depth from actual observed links, not supplied seeds",()=>{
 const pages=[page(a,'<a href="/page">Page</a>'),page(b,'<a href="/">Home</a>'),page(c,'<a href="/page">Click here</a>')];
 const sample={start:a,seeds:[c],queue:[],capped:false,pages},g=linkGraph(sample);
 expect(g.rows.find(r=>r.url===b)).toMatchObject({depth:1,incoming:2});
 expect(g.rows.find(r=>r.url===c)).toMatchObject({depth:null,seedOnly:true,orphanCandidate:true});
 expect(resolveLinkFindings(sample)[2].technical.find(f=>f.id==="links.incoming")?.status).toBe("fail");
 expect(resolveLinkFindings({...sample,capped:true})[2].technical.find(f=>f.id==="links.incoming")?.status).toBe("unknown");
});
it("respects same-origin base, excludes query secrets and counts anchor hints",()=>{
 const e=extractLinkEvidence('<base href="/docs/"><a href="x" rel="nofollow">Read more</a><a href="/x?secret=hidden">X</a><a href="https://other.com/">X</a>',a)!;
 expect(e.targets).toEqual([a+"docs/x"]);expect(e.complete).toBe(false);expect(e.genericAnchors).toBe(1);expect(e.noFollowAnchors).toBe(1);expect(JSON.stringify(e)).not.toContain("hidden");
 expect(extractLinkEvidence('<base href="https://other.com/"><a href="x">X</a>',a)).toBeNull();
});
it("measures decoded markup only and exposes local static hints",()=>{
 const d=documentMeasurement("é",14.4,"2026-12-01");expect(d).toMatchObject({decodedHtmlBytes:2,fetchElapsedMs:14});
 const f=assessTechnicalPage(a,'<html><head><script src="/x.js"></script><script src="/x.js"></script></head><body><img width="900" src="/photo.bmp" loading="wrong"></body></html>',{});
 for(const id of ["performance.head-script","performance.resource-duplicates","images.responsive-hints","images.format-review","images.loading-value"])expect(f.find(r=>r.id===id)?.status).toBe("fail");
 expect(f.find(r=>r.id==="performance.local-cwv")?.status).toBe("unknown");
});
it("summarises only captured manifest bytes, not field or lab CWV",async()=>{
 const html='<html><head><script src="/app.js"></script></head><body><img src="/x.png"></body></html>';
 const e=await captureAuditSnapshot(a,async url=>({url,status:url===a||url===a+"app.js"?200:404,ok:url===a||url===a+"app.js",headers:{"content-type":"text/html"},body:url===a?html:url===a+"app.js"?"é":""}),"2026-12-01T00:00:00Z");
 const m=await snapshotPerformance(e);expect(m).toMatchObject({documentBytes:Buffer.byteLength(html),capturedScriptBytes:2,declaredImages:1,fieldCWV:null,labCWV:null});
});
