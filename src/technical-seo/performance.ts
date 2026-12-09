import {HtmlDoc} from "../geo/html.js";
import {verifySnapshotEnvelope,type SnapshotEnvelope} from "../geo/proof/snapshot.js";
/** These measurements concern an observed document download, not a browser or CWV. */
export type DocumentMeasurement={decodedHtmlBytes:number;fetchElapsedMs:number|null;observedAt:string};
export function documentMeasurement(html:string,elapsedMs:number,observedAt:string):DocumentMeasurement{
 return {decodedHtmlBytes:Buffer.byteLength(html),fetchElapsedMs:Number.isFinite(elapsedMs)&&elapsedMs>=0?Math.round(elapsedMs):null,observedAt};
}
/** Bounded manifest analysis, no browser/network or asset contents in output.
 * Captured byte counts are decoded UTF-8 bytes, not compressed transfer size. */
export async function snapshotPerformance(envelope:SnapshotEnvelope){
 await verifySnapshotEnvelope(envelope);
 const response=envelope.snapshot.resources[0]?.response,available=response?.status===200&&response.url===envelope.snapshot.url;
 const scripts=envelope.snapshot.scriptAssets??[];
 const observed=scripts.filter(s=>s.response?.status===200);
 let images:number|null=null,stylesheets:number|null=null;
 if(available&&response&&Buffer.byteLength(response.body)<=1024*1024){
  try{const d=HtmlDoc.parse(response.body);images=d.all("img").length;stylesheets=d.all("link").filter(n=>(n.attrs.rel??"").toLowerCase().split(/\s+/).includes("stylesheet")).length;}catch{/* unknown */}
 }
 return {method:"offline-manifest-1",snapshotHash:envelope.snapshotHash,capturedAt:envelope.capturedAt,
  documentBytes:available&&response?Buffer.byteLength(response.body):null,capturedScriptBytes:observed.length?observed.reduce((n,s)=>n+Buffer.byteLength(s.response!.body),0):null,
  scriptCoverage:{observed:observed.length,listed:scripts.length,skipped:envelope.snapshot.skippedScripts?.length??0},
  declaredImages:images,declaredStylesheets:stylesheets,fieldCWV:null,labCWV:null,scope:"captured-manifest-only"};
}
