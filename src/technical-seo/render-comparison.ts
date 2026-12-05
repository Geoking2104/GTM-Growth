import type {Browser} from "playwright-core";
import {HtmlDoc} from "../geo/html.js";
import {canonicalJson,sha256} from "../geo/score/v2/calculate.js";
import {verifySnapshotEnvelope,type SnapshotEnvelope} from "../geo/proof/snapshot.js";
import {renderOfflineSnapshot,type RenderEvidence} from "../render/offline.js";
import {snapshotPerformance} from "./performance.js";
import type {TechnicalFinding} from "./rules.js";
export const RENDER_METHOD="technical-offline-render-1";
const desktop={width:1366,height:768},mobile={width:390,height:844};
const ids=["rendering.dom-parity","rendering.mobile-parity"];
type Fields={title:string|null;canonical:string|null;description:string|null;robots:string|null;text:string;links:string[];schema:string[]};
function fields(html:string,url:string):Fields|null{
 if(Buffer.byteLength(html)>1024*1024)return null;
 try{
  const d=HtmlDoc.parse(html);
  const links=new Set<string>();for(const a of d.all("a")){try{if(!a.attrs.href)continue;const u=new URL(a.attrs.href,url);if(/^https?:$/.test(u.protocol)&&!u.username&&!u.password){u.hash="";links.add(u.href);}}catch{/* malformed URL */}}
  if(links.size>2000)return null;
  const schema=d.all("script").filter(n=>(n.attrs.type??"").toLowerCase()==="application/ld+json").map(n=>d.textOf(n));
  if(schema.length>100)return null;
  const can=d.linkByRel("canonical")?.attrs.href;let canonical:string|null=null;
  if(can)try{canonical=new URL(can,url).href;}catch{return null;}
  return {title:d.title(),canonical,description:d.metaByName("description")?.attrs.content??null,robots:d.metaByName("robots")?.attrs.content??null,text:d.bodyText().replace(/\s+/g," ").trim(),links:[...links].sort(),schema:schema.map(s=>{try{return canonicalJson(JSON.parse(s));}catch{return s;}}).sort()};
 }catch{return null;}
}
async function validated(e:RenderEvidence,envelope:SnapshotEnvelope){
 if(e.snapshotHash!==envelope.snapshotHash)throw Error("Snapshot hash mismatch");
 if(e.status!=="measured"||e.blockedRequests.length||!e.renderedHtml||!e.renderedHtmlHash)return null;
 if(await sha256(canonicalJson(e.renderedHtml))!==e.renderedHtmlHash)throw Error("Rendered HTML hash mismatch");
 return fields(e.renderedHtml,envelope.snapshot.url);
}
const keys=["title","canonical","description","robots","text","links","schema"] as const;
function compare(a:Fields|null,b:Fields|null,id:string):{finding:TechnicalFinding;differentFields:string[]}{
 if(!a||!b)return {finding:{id,status:"unknown"},differentFields:[]};
 const differentFields=keys.filter(k=>canonicalJson(a[k])!==canonicalJson(b[k]));
 return {finding:{id,status:differentFields.length?"fail":"pass",count:differentFields.length},differentFields:[...differentFields]};
}
/** Standalone offline evidence only. No raw HTML, query strings, screenshots or scripts in output.
 * Snapshot hashes establish consistency, not origin authentication. Never accept this as trusted tenant evidence from HTTP clients. */
export async function compareTechnicalRenders(envelope:SnapshotEnvelope,desktopEvidence:RenderEvidence,mobileEvidence:RenderEvidence){
 await verifySnapshotEnvelope(envelope);
 const source=envelope.snapshot.resources[0]?.response;
 const raw=source&&source.url===envelope.snapshot.url&&source.status===200?fields(source.body,envelope.snapshot.url):null;
 const d=await validated(desktopEvidence,envelope),m=await validated(mobileEvidence,envelope);
 const comparisons=[compare(raw,d,ids[0]),compare(d,m,ids[1])];
 return {method:RENDER_METHOD,snapshotHash:envelope.snapshotHash,capturedAt:envelope.capturedAt,viewports:{desktop,mobile},comparisons,manifest:await snapshotPerformance(envelope),scope:"offline-snapshot-only",limits:["DOM differences are review signals, not proof of search exclusion","Missing resources invalidate a comparison","No live performance, computed accessibility or indexing measurement"]};
}
export async function renderTechnicalSnapshot(envelope:SnapshotEnvelope,browser:Browser){
 await verifySnapshotEnvelope(envelope);
 // Separate contexts and fixed viewports; existing offline interception is reused.
 const d=await renderOfflineSnapshot(envelope,browser,8000,desktop);
 const m=await renderOfflineSnapshot(envelope,browser,8000,mobile);
 return compareTechnicalRenders(envelope,d,m);
}
