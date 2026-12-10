import {createHash,randomBytes,randomUUID,timingSafeEqual} from "node:crypto";
import {z} from "zod";
import type {Express,Request,Response} from "express";
import {decisionPrincipal} from "../console/decision-context.js";
import {changeDecision,readDecision,logDecision} from "../console/decision-store.js";
import {validTenantId,type TenantStore} from "../tenants/store.js";
import type {ConsoleRoute,HandlerContext} from "../console/util.js";
import {readStudioForTenant,studioRead} from "./studio.js";
import {renderStudio} from "./studio-export.js";
import {reportSnapshot,snapshotPresentation,SNAPSHOT_MODEL_VERSION} from "./snapshot.js";

export type AgencyShare={id:string;reportId:string;revision:number;digest:string;createdAt:string;expiresAt:string;revokedAt:string|null;label:string};
const enabled=()=>process.env.AGENCY_SHARE_ENABLED==="true";
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const hash=(token:string)=>createHash("sha256").update(token).digest("hex");
const id=z.string().uuid();
const active=(s:AgencyShare,now:number)=>s.revokedAt===null&&Date.parse(s.expiresAt)>now;
const metadata=(s:AgencyShare)=>({id:s.id,reportId:s.reportId,revision:s.revision,label:s.label,createdAt:s.createdAt,expiresAt:s.expiresAt,revokedAt:s.revokedAt});
const unavailable=()=>Error("AGENCY_SHARE_UNAVAILABLE");
export function createAgencyShare(ctx:HandlerContext,now=Date.now()){
 const {tenant,actor}=decisionPrincipal(ctx,true);
 if(!enabled())throw unavailable();
 const i=z.object({id,revision:z.number().int().positive(),label:z.string().trim().min(1).max(100),days:z.number().int().min(1).max(30),confirmed:z.literal(true)}).strict().parse(ctx.body);
 studioRead({...ctx,body:{id:i.id,revision:i.revision}});
 const token=randomBytes(32).toString("base64url"),share:AgencyShare={id:randomUUID(),reportId:i.id,revision:i.revision,digest:hash(token),label:i.label,createdAt:new Date(now).toISOString(),expiresAt:new Date(now+i.days*86400000).toISOString(),revokedAt:null};
 return changeDecision(tenant.id,s=>{
   if(!s.studioReports?.some(r=>r.id===share.reportId&&r.revisions.some(v=>v.revision===share.revision)))throw unavailable();
   const retained=(s.agencyShares??[]).filter(v=>active(v,now));
   if(retained.length>=50)throw Error("AGENCY_SHARE_CAPACITY");
   s.agencyShares=[...retained,share];logDecision(s,actor,"agency-share-created",share.id);
   // Returned once only; secret never enters the database or audit log.
   return {...metadata(share),tenantId:tenant.id,token};
 });
}
export function listAgencyShares(ctx:HandlerContext,now=Date.now()){
 const {tenant,admin}=decisionPrincipal(ctx);
 return {enabled:enabled(),editable:admin,shares:admin?(readDecision(tenant.id).agencyShares??[]).map(s=>({...metadata(s),active:active(s,now)&&enabled()})):[]};
}
export function revokeAgencyShare(ctx:HandlerContext,now=Date.now()){
 const {tenant,actor}=decisionPrincipal(ctx,true),i=z.object({id,confirmed:z.literal(true)}).strict().parse(ctx.body);
 return changeDecision(tenant.id,s=>{const share=s.agencyShares?.find(v=>v.id===i.id);if(!share)throw unavailable();
  if(!share.revokedAt){share.revokedAt=new Date(now).toISOString();logDecision(s,actor,"agency-share-revoked",share.id);}return {ok:true};});
}
/** Capability authentication: no workspace principal is fabricated. Only the exact immutable report revision is readable. */
export function readAgencyShare(store:Pick<TenantStore,"get">,tenantId:unknown,token:unknown,now=Date.now()){
 if(!enabled()||typeof tenantId!=="string"||!validTenantId(tenantId)||typeof token!=="string"||!tokenPattern.test(token))throw unavailable();
 const tenant=store.get(tenantId);if(!tenant||tenant.status!=="active")throw unavailable();
 const digest=Buffer.from(hash(token),"hex");
 const share=(readDecision(tenantId).agencyShares??[]).find(v=>active(v,now)&&timingSafeEqual(Buffer.from(v.digest,"hex"),digest));
 if(!share)throw unavailable();
 try{return {reportId:share.reportId,revision:readStudioForTenant(tenant,share.reportId,share.revision)};}catch{throw unavailable();}
}
export const agencyShareRoutes:ConsoleRoute[]=[
 {path:"/decision/agency-shares/list",needsUrl:false,handler:async ctx=>listAgencyShares(ctx)},
 {path:"/decision/agency-shares/create",needsUrl:false,adminOnly:true,handler:async ctx=>createAgencyShare(ctx)},
 {path:"/decision/agency-shares/revoke",needsUrl:false,adminOnly:true,handler:async ctx=>revokeAgencyShare(ctx)}
];
/** Standalone recipient route, unrelated to console membership/SSO. Secret is in Authorization, never URL. */
export function mountAgencyShareApi(app:Express,store:Pick<TenantStore,"get">){
 const hits=new Map<string,{start:number;count:number}>();let globalStart=0,globalCount=0,pdfInFlight=0;
 app.post("/api/agency/share/read",async(req:Request,res:Response)=>{
  res.setHeader("Cache-Control","private, no-store, max-age=0");
  res.setHeader("Referrer-Policy","no-referrer");res.setHeader("X-Content-Type-Options","nosniff");
  const now=Date.now(),key=req.ip??"unknown";
  if(now-globalStart>=60000){globalStart=now;globalCount=0;hits.clear();}
  const bucket=hits.get(key)??{start:now,count:0};
  if(globalCount>=240||bucket.count>=60||hits.size>=4096&&!hits.has(key))return res.status(429).json({error:"agency_share_rate_limit"});
  globalCount++;bucket.count++;hits.set(key,bucket);
  let rendering=false;
  try{
   const i=z.object({tenantId:z.string().max(40),format:z.enum(["view","html","md","pdf"]).default("view")}).strict().parse(req.body);
   const auth=req.get("Authorization")??"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
   const report=readAgencyShare(store,i.tenantId,token,now);
   // U04.01 — the client portal and every export derive from the same canonical snapshot.
   const snapshot=()=>reportSnapshot(report.reportId,report.revision);
   if(i.format==="view"){
    // Expose the snapshot presentation only, never the internal report ID, scope digest or other workspace data.
    return res.json({modelVersion:SNAPSHOT_MODEL_VERSION,snapshot:snapshotPresentation(snapshot())});
   }
   if(i.format==="pdf"){
    if(pdfInFlight>=2)return res.status(429).json({error:"agency_share_busy"});
    pdfInFlight++;rendering=true;
   }
   const result=await renderStudio(snapshot(),i.format);
   // Revocation or scope changes during asynchronous generation also refuse delivery.
   readAgencyShare(store,i.tenantId,token);
   if(Buffer.isBuffer(result))return res.type("application/pdf").setHeader("Content-Disposition","attachment; filename=gtm-growth-report.pdf").send(result);
   return res.json(result);
  }catch{return res.status(404).json({error:"agency_share_unavailable"});}
  finally{if(rendering)pdfInFlight--;}
 });
}
