import {createHash,randomBytes,randomUUID,timingSafeEqual} from "node:crypto";
import {z} from "zod";
import type {Express,Request,Response} from "express";
import {decisionPrincipal} from "../console/decision-context.js";
import {changeDecision,readDecision,logDecision} from "../console/decision-store.js";
import {validTenantId,type TenantStore} from "../tenants/store.js";
import {normaliseReportEmail} from "../report-access/service.js";
import {createAgencyShareCodeSender,smtpSettings} from "../report-access/mailer.js";
import {AgencyShareAccess,AgencyShareAccessError,type AgencyShareCodeSender} from "./agency-share-access.js";
import type {ConsoleRoute,HandlerContext} from "../console/util.js";
import {readStudioForTenant,studioRead,type StudioRevision} from "./studio.js";
import {renderStudio} from "./studio-export.js";
import {reportSnapshot,snapshotPresentation,SNAPSHOT_MODEL_VERSION} from "./snapshot.js";

/** U04.06 — every share is bound to one recipient email address, stored as a
 * SHA-256 digest only: the raw address never enters the decision store, the
 * audit log or any export. The share token identifies the share; reads
 * additionally require a recipient session obtained by verifying that email
 * with a one-time code (src/report/agency-share-access.ts). */
export type AgencyShare={id:string;reportId:string;revision:number;digest:string;recipientDigest:string;createdAt:string;expiresAt:string;revokedAt:string|null;label:string};
const enabled=()=>process.env.AGENCY_SHARE_ENABLED==="true";
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=(token:string)=>createHash("sha256").update(token).digest("hex");
const id=z.string().uuid();
const active=(s:AgencyShare,now:number)=>s.revokedAt===null&&Date.parse(s.expiresAt)>now;
const metadata=(s:AgencyShare)=>({id:s.id,reportId:s.reportId,revision:s.revision,label:s.label,createdAt:s.createdAt,expiresAt:s.expiresAt,revokedAt:s.revokedAt});
const unavailable=()=>Error("AGENCY_SHARE_UNAVAILABLE");
/** The recipient binding of a stored share; shares created before U04.06
 * carry none and keep the legacy bearer behaviour until they expire or are
 * revoked. */
const recipientOf=(s:AgencyShare)=>s.recipientDigest??null;
/** One resolved share: the exact immutable revision it pins, plus the
 * recipient binding reads must authenticate against. */
export type AgencyShareResolution={shareId:string;label:string;recipientDigest:string|null;reportId:string;revision:StudioRevision};

export function createAgencyShare(ctx:HandlerContext,now=Date.now()){
 const {tenant,actor}=decisionPrincipal(ctx,true);
 if(!enabled())throw unavailable();
 const i=z.object({id,revision:z.number().int().positive(),recipient:z.string().trim().min(3).max(254),label:z.string().trim().min(1).max(100),days:z.number().int().min(1).max(30),confirmed:z.literal(true)}).strict().parse(ctx.body);
 const recipient=normaliseReportEmail(i.recipient);
 if(!recipient)throw Error("AGENCY_SHARE_INVALID_RECIPIENT");
 studioRead({...ctx,body:{id:i.id,revision:i.revision}});
 const token=randomBytes(32).toString("base64url"),share:AgencyShare={id:randomUUID(),reportId:i.id,revision:i.revision,digest:hash(token),recipientDigest:hash(recipient),label:i.label,createdAt:new Date(now).toISOString(),expiresAt:new Date(now+i.days*86400000).toISOString(),revokedAt:null};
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
export function readAgencyShare(store:Pick<TenantStore,"get">,tenantId:unknown,token:unknown,now=Date.now()):AgencyShareResolution{
 if(!enabled()||typeof tenantId!=="string"||!validTenantId(tenantId)||typeof token!=="string"||!tokenPattern.test(token))throw unavailable();
 const tenant=store.get(tenantId);if(!tenant||tenant.status!=="active")throw unavailable();
 const digest=Buffer.from(hash(token),"hex");
 const share=(readDecision(tenantId).agencyShares??[]).find(v=>active(v,now)&&timingSafeEqual(Buffer.from(v.digest,"hex"),digest));
 if(!share)throw unavailable();
 try{return {shareId:share.id,label:share.label,recipientDigest:recipientOf(share),reportId:share.reportId,revision:readStudioForTenant(tenant,share.reportId,share.revision)};}catch{throw unavailable();}
}
/** U04.06 — session-authenticated read by share ID (the recipient portfolio
 * path): the same fail-closed gates as the capability read, plus the
 * recipient binding the caller must be verified for. */
export function readAgencyShareById(store:Pick<TenantStore,"get">,tenantId:unknown,shareId:unknown,now=Date.now()):AgencyShareResolution{
 if(!enabled()||typeof tenantId!=="string"||!validTenantId(tenantId)||typeof shareId!=="string"||!uuidPattern.test(shareId))throw unavailable();
 const tenant=store.get(tenantId);if(!tenant||tenant.status!=="active")throw unavailable();
 const share=(readDecision(tenantId).agencyShares??[]).find(v=>v.id===shareId&&active(v,now));
 if(!share)throw unavailable();
 try{return {shareId:share.id,label:share.label,recipientDigest:recipientOf(share),reportId:share.reportId,revision:readStudioForTenant(tenant,share.reportId,share.revision)};}catch{throw unavailable();}
}
/** U04.06 — the verified recipient's portfolio: every active share addressed
 * to that exact recipient digest for one tenant. Exact revision, label and
 * window only; never the workspace-internal report ID and never another
 * recipient's shares. */
export function listAgencySharesForRecipient(store:Pick<TenantStore,"get">,tenantId:unknown,recipientDigest:string,now=Date.now()){
 if(!enabled()||typeof tenantId!=="string"||!validTenantId(tenantId))return [];
 const tenant=store.get(tenantId);if(!tenant||tenant.status!=="active")return [];
 return (readDecision(tenantId).agencyShares??[]).filter(v=>active(v,now)&&recipientOf(v)===recipientDigest)
  .map(v=>({id:v.id,label:v.label,revision:v.revision,createdAt:v.createdAt,expiresAt:v.expiresAt}));
}
export const agencyShareRoutes:ConsoleRoute[]=[
 {path:"/decision/agency-shares/list",needsUrl:false,handler:async ctx=>listAgencyShares(ctx)},
 {path:"/decision/agency-shares/create",needsUrl:false,adminOnly:true,handler:async ctx=>createAgencyShare(ctx)},
 {path:"/decision/agency-shares/revoke",needsUrl:false,adminOnly:true,handler:async ctx=>revokeAgencyShare(ctx)}
];
/** Standalone recipient route, unrelated to console membership/SSO. Secret is in Authorization, never URL. */
export interface AgencyShareMountOptions { send?: AgencyShareCodeSender }
class VerificationRequired extends Error {}
export function mountAgencyShareApi(app:Express,store:Pick<TenantStore,"get">,options:AgencyShareMountOptions={}){
 const settings=smtpSettings(),send=options.send??(settings?createAgencyShareCodeSender(settings):null),access=new AgencyShareAccess(send);
 const hits=new Map<string,{start:number;count:number}>();let globalStart=0,globalCount=0,pdfInFlight=0;
 const guard=(req:Request):boolean=>{const now=Date.now(),key=req.ip??"unknown";if(now-globalStart>=60000){globalStart=now;globalCount=0;hits.clear();}const bucket=hits.get(key)??{start:now,count:0};if(globalCount>=240||bucket.count>=60||hits.size>=4096&&!hits.has(key))return false;globalCount++;bucket.count++;hits.set(key,bucket);return true;};
 const headers=(res:Response)=>{res.setHeader("Cache-Control","private, no-store, max-age=0");res.setHeader("Referrer-Policy","no-referrer");res.setHeader("X-Content-Type-Options","nosniff");};
 const bearer=(req:Request)=>{const auth=req.get("Authorization")??"";return auth.startsWith("Bearer ")?auth.slice(7):"";};
 const statusOf=(error:unknown)=>error instanceof VerificationRequired?401:error instanceof AgencyShareAccessError?error.status:404;
 const codeOf=(error:unknown)=>error instanceof VerificationRequired?"agency_share_verification_required":error instanceof AgencyShareAccessError?error.code:"agency_share_unavailable";
 // U04.06 — one authorization rule for every read: a legacy bearer share
 // (no recipient binding) reads on its capability token; a recipient-bound
 // share additionally requires a verified session for that tenant and that
 // recipient digest — the capability link alone is never enough.
 const resolve=(body:{tenantId:string;shareId?:string},token:string,now:number):AgencyShareResolution=>{
  if(body.shareId){const found=readAgencyShareById(store,body.tenantId,body.shareId,now);
   if(found.recipientDigest===null||!access.authorised(body.tenantId,found.recipientDigest,token,now))throw unavailable();
   return found;}
  const found=readAgencyShare(store,body.tenantId,token,now);
  if(found.recipientDigest!==null&&!access.authorised(body.tenantId,found.recipientDigest,token,now))throw new VerificationRequired();
  return found;
 };
 app.post("/api/agency/share/read",async(req:Request,res:Response)=>{
  headers(res);
  if(!guard(req))return res.status(429).json({error:"agency_share_rate_limit"});
  let rendering=false;
  try{
   const i=z.object({tenantId:z.string().max(40),format:z.enum(["view","html","md","pdf"]).default("view"),shareId:z.string().uuid().optional()}).strict().parse(req.body);
   const token=bearer(req);
   const report=resolve(i,token,Date.now());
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
   // Revocation, expiry, scope changes and recipient-session expiry during asynchronous generation also refuse delivery.
   resolve(i,token,Date.now());
   if(Buffer.isBuffer(result))return res.type("application/pdf").setHeader("Content-Disposition","attachment; filename=gtm-growth-report.pdf").send(result);
   return res.json(result);
  }catch(error){return res.status(statusOf(error)).json({error:codeOf(error)});}
  finally{if(rendering)pdfInFlight--;}
 });
 // U04.06 — recipient verification: the capability token identifies the
 // share; the one-time code proves the caller controls the recipient
 // address before any session is issued.
 app.post("/api/agency/share/challenge",async(req:Request,res:Response)=>{
  headers(res);
  if(!guard(req))return res.status(429).json({error:"agency_share_rate_limit"});
  try{
   const i=z.object({tenantId:z.string().max(40),email:z.string().max(254)}).strict().parse(req.body);
   const found=readAgencyShare(store,i.tenantId,bearer(req),Date.now());
   if(found.recipientDigest===null)return res.status(400).json({error:"agency_share_no_recipient"});
   const result=await access.challenge({tenantId:i.tenantId,shareId:found.shareId,recipientDigest:found.recipientDigest,label:found.label,locale:found.revision.template.language},i.email);
   return res.json({ok:true,expiresInSeconds:result.expiresInSeconds});
  }catch(error){return res.status(statusOf(error)).json({error:codeOf(error)});}
 });
 app.post("/api/agency/share/verify",async(req:Request,res:Response)=>{
  headers(res);
  if(!guard(req))return res.status(429).json({error:"agency_share_rate_limit"});
  try{
   const i=z.object({tenantId:z.string().max(40),email:z.string().max(254),code:z.string().max(10)}).strict().parse(req.body);
   const found=readAgencyShare(store,i.tenantId,bearer(req),Date.now());
   if(found.recipientDigest===null)return res.status(400).json({error:"agency_share_no_recipient"});
   const result=access.verify({tenantId:i.tenantId,shareId:found.shareId,recipientDigest:found.recipientDigest},i.email,i.code);
   return res.json({ok:true,session:result.session,expiresInSeconds:result.expiresInSeconds,shareId:found.shareId});
  }catch(error){return res.status(statusOf(error)).json({error:codeOf(error)});}
 });
 // U04.06 — the recipient's client portfolio: the active shares addressed
 // to the verified email for one tenant, readable without a second link.
 app.post("/api/agency/share/portfolio",async(req:Request,res:Response)=>{
  headers(res);
  if(!guard(req))return res.status(429).json({error:"agency_share_rate_limit"});
  try{
   const i=z.object({tenantId:z.string().max(40)}).strict().parse(req.body);
   const recipient=access.sessionRecipient(i.tenantId,bearer(req),Date.now());
   if(!recipient)return res.status(404).json({error:"agency_share_unavailable"});
   return res.json({shares:listAgencySharesForRecipient(store,i.tenantId,recipient)});
  }catch(error){return res.status(statusOf(error)).json({error:codeOf(error)});}
 });
}
