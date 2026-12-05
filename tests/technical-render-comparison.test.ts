import {expect,it} from "vitest";
import {captureAuditSnapshot} from "../src/geo/proof/snapshot.js";
import {canonicalJson,sha256} from "../src/geo/score/v2/calculate.js";
import {compareTechnicalRenders} from "../src/technical-seo/render-comparison.js";
import type {RenderEvidence} from "../src/render/offline.js";
const url="https://example.com/";
const html='<html><head><title>Product</title></head><body><main>Offer</main><a href="/detail?token=private">Details</a></body></html>';
async function fixture(){return captureAuditSnapshot(url,async u=>({url:u,status:u===url?200:404,ok:u===url,headers:{"content-type":"text/html"},body:u===url?html:""}),"2026-12-01T00:00:00Z");}
async function evidence(hash:string,renderedHtml=html):Promise<RenderEvidence>{return {snapshotHash:hash,status:"measured",reason:null,renderedHtml,renderedHtmlHash:await sha256(canonicalJson(renderedHtml)),initialTextLength:0,renderedTextLength:0,blockedRequests:[]};}
it("compares raw, desktop and mobile, but exposes only bounded field names",async()=>{
 const snapshot=await fixture(),d=await evidence(snapshot.snapshotHash),m=await evidence(snapshot.snapshotHash,html.replace("Product","Other"));
 const result=await compareTechnicalRenders(snapshot,d,m);
 expect(result.comparisons[0].finding.status).toBe("pass");expect(result.comparisons[1].differentFields).toEqual(["title"]);
 expect(JSON.stringify(result)).not.toContain("private");
});
it("rejects tampered results and marks incomplete resource capture unknown",async()=>{
 const snapshot=await fixture(),d=await evidence(snapshot.snapshotHash),m=await evidence(snapshot.snapshotHash);
 expect((await compareTechnicalRenders(snapshot,d,{...m,blockedRequests:["https://example.com/x"]})).comparisons[1].finding.status).toBe("unknown");
 await expect(compareTechnicalRenders(snapshot,d,{...m,renderedHtml:"tampered"})).rejects.toThrow("hash mismatch");
});
