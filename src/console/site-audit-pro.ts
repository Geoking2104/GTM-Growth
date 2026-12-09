import { z } from "zod";
import { randomUUID } from "node:crypto";
import { decisionPrincipal, ownedPage, fingerprint } from "./decision-context.js";
import { readDecision, changeDecision, logDecision } from "./decision-store.js";
import { analysePage } from "./crawler.js";
import { assessTechnicalPage,technicalRules,technicalCoverage,unknownTechnicalFindings,type TechnicalFinding } from "../technical-seo/rules.js";
import { extractInternationalEvidence,resolveInternationalFindings,type InternationalEvidence } from "../technical-seo/international.js";
import { extractLinkEvidence,linkGraph,resolveLinkFindings,type LinkEvidence } from "../technical-seo/link-graph.js";
import { documentMeasurement,type DocumentMeasurement } from "../technical-seo/performance.js";
import {customRulesSchema,customFindings,customAcceptance,type CustomRule,type CustomFinding} from "../technical-seo/custom.js";
import { evaluateTechnicalGate,TECHNICAL_METHOD } from "../technical-seo/gate.js";
import { DomainVerificationRegistry } from "../geo/rendering/domain-registry.js";
import { authorizeVerifiedAuditTarget } from "../geo/rendering/verified-domain.js";
import { createPublicFetcher } from "../http/public-fetch.js";
import { parseRobots } from "../geo/robots.js";
import type { Fetcher } from "../geo/http.js";
import type { ConsoleRoute, HandlerContext } from "./util.js";

const METHOD=TECHNICAL_METHOD, MAX_LINKS=100, MAX_JOBS=5;
type Page={url:string;status:number|null;outcome:"html"|"blocked"|"unavailable"|"non-html";issues:string[];links:string[];observedAt:string;linksCapped:boolean;technical?:TechnicalFinding[];international?:InternationalEvidence|null;linkEvidence?:LinkEvidence|null;document?:DocumentMeasurement;custom?:CustomFinding[]};
export type SiteAuditJob={id:string;start:string;seeds:string[];maxPages:number;method:string;scope:string;createdAt:string;queue:string[];pages:Page[];capped:boolean;lease:{token:string;until:number}|null;nextAt:number;customRules?:CustomRule[]};
const verify=(tenant:string,url:string)=>{
 const registry=new DomainVerificationRegistry();
 try{const grant=registry.activeGrant(tenant,new URL(url).hostname);if(!grant)throw Error("AUDIT_DOMAIN_VERIFICATION_REQUIRED");authorizeVerifiedAuditTarget(url,grant);}finally{registry.close();}
};
const secureFetcher=createPublicFetcher({followRedirects:false});
type Deps={verify:(tenant:string,url:string)=>void;fetch:Fetcher;now:()=>number};
const defaults:Deps={verify,fetch:secureFetcher,now:Date.now};
const urlInput=z.string().url().max(2048);
const idInput=z.object({id:z.string().uuid()}).strict();
function clean(raw:string,origin?:string){
 const u=new URL(raw);u.hash="";
 if(u.protocol!=="https:"||u.port||u.username||u.password||u.search||u.href.length>2048||(origin&&u.origin!==origin))throw Error("AUDIT_EXACT_HOST_QUERY_FREE_HTTPS");
 return u.href;
}
function eligible(ctx:HandlerContext,url:string,dep:Deps){
 const {tenant}=decisionPrincipal(ctx);ownedPage(ctx,url);dep.verify(tenant.id,url);
}
/** Deliberately conservative robots policy: do not override disallows, complex patterns or delays. */
export function robotsPermit(body:string,url:string){
 if(Buffer.byteLength(body)>500*1024||/<html[\s>]/i.test(body))return false;
 const groups=parseRobots(body),path=new URL(url).pathname;
 const selected=Object.entries(groups).filter(([agent])=>agent==="*"||"gtm-growth".includes(agent.toLowerCase()));
 // Deny on any applicable disallow; ignoring narrower Allows is intentionally restrictive.
 for(const [,rules] of selected){
   if(rules.crawlDelay!==null&&rules.crawlDelay>1)return false;
   for(const rule of rules.disallow)if(rule&&(rule.includes("*")||rule.includes("$")||rule.includes("%")||path.startsWith(rule)||decodeSafe(path).startsWith(rule)))return false;
 }
 return true;
}
function decodeSafe(path:string){try{return decodeURIComponent(path);}catch{return path;}}
export function createSiteAudit(ctx:HandlerContext,dep:Deps=defaults){
 const {tenant,actor}=decisionPrincipal(ctx,true);
 const input=z.object({start:urlInput,seeds:z.array(urlInput).max(100).default([]),maxPages:z.number().int().min(1).max(100).default(30),customRules:customRulesSchema.default([]),confirmed:z.literal(true)}).strict().parse(ctx.body);
 const start=clean(input.start),origin=new URL(start).origin;eligible(ctx,start,dep);
 const seeds=[...new Set(input.seeds.map(v=>{const url=clean(v,origin);ownedPage(ctx,url);return url;}))].filter(v=>v!==start).sort();
 if(seeds.length+1>input.maxPages)throw Error("AUDIT_SEEDS_EXCEED_BUDGET");
 const job:SiteAuditJob={id:randomUUID(),start,seeds,maxPages:input.maxPages,method:METHOD,scope:fingerprint([METHOD,start,seeds,input.maxPages,input.customRules]),customRules:input.customRules,createdAt:new Date(dep.now()).toISOString(),queue:[start,...seeds],pages:[],capped:false,lease:null,nextAt:0};
 return changeDecision(tenant.id,s=>{const jobs=s.siteAuditJobs??[];if(jobs.length>=MAX_JOBS)throw Error("AUDIT_HISTORY_CAPACITY");s.siteAuditJobs=[...jobs,job];logDecision(s,actor,"site-audit-created",job.id);return summarizeSiteAudit(job);});
}
export function evaluatedPages(job:SiteAuditJob){return job.method===TECHNICAL_METHOD?resolveLinkFindings({...job,pages:resolveInternationalFindings(job.pages)}):job.pages;}
export function summarizeSiteAudit(job:SiteAuditJob){
 const evaluated=evaluatedPages(job);
 const internal=new Map<string,number>();
 for(const page of job.pages.filter(p=>p.outcome==="html"))for(const target of page.links)if(target!==page.url)internal.set(target,(internal.get(target)??0)+1);
 const incomplete=job.queue.length>0||job.capped||job.pages.some(p=>p.outcome!=="html"||p.linksCapped);
 return {id:job.id,start:job.start,method:job.method,scope:job.scope,createdAt:job.createdAt,maxPages:job.maxPages,processed:job.pages.length,pending:job.queue.length,complete:!job.queue.length,partial:incomplete,capped:job.capped,nextAt:job.nextAt,
  pages:evaluated.map(p=>{const {international:_international,linkEvidence:_linkEvidence,...safe}=p;return {...safe,incomingObserved:internal.get(p.url)??0};}),
  edges:job.pages.flatMap(p=>p.links.map(target=>({from:p.url,to:target}))),
  orphanCandidates:job.seeds.filter(url=>job.pages.some(p=>p.url===url&&p.outcome==="html")&&!internal.has(url)),
  coverage:"observed-html-links-only",customAcceptance:customAcceptance(job.customRules??[],job.pages,incomplete),linkGraph:job.method===TECHNICAL_METHOD?linkGraph(job):null,technical:job.method===TECHNICAL_METHOD?technicalCoverage(evaluated.flatMap(p=>p.technical??unknownTechnicalFindings())):null};
}
function find(ctx:HandlerContext,id:string,dep:Deps){
 const {tenant}=decisionPrincipal(ctx),job=(readDecision(tenant.id).siteAuditJobs??[]).find(j=>j.id===id);
 if(!job)throw Error("AUDIT_JOB_NOT_FOUND");eligible(ctx,job.start,dep);return job;
}
export async function stepSiteAudit(ctx:HandlerContext,dep:Deps=defaults){
 const {tenant,actor}=decisionPrincipal(ctx,true),{id}=idInput.parse(ctx.body);find(ctx,id,dep);
 const token=randomUUID();
 const claim=changeDecision(tenant.id,s=>{
   const job=s.siteAuditJobs?.find(j=>j.id===id);if(!job)throw Error("AUDIT_JOB_NOT_FOUND");
   if(!job.queue.length)return null;
   // At most one crawl request per tenant, including other jobs. Expired leases can be reclaimed.
   if((s.siteAuditJobs??[]).some(j=>j.lease&&j.lease.until>dep.now())||(s.siteAuditJobs??[]).some(j=>j.nextAt>dep.now()))throw Error("AUDIT_BUSY_OR_COOLDOWN");
   job.lease={token,until:dep.now()+60000};return {url:job.queue[0],start:job.start,method:job.method,customRules:job.customRules??[]};
 });
 if(!claim)return summarizeSiteAudit(find(ctx,id,dep));
 const at=new Date(dep.now()).toISOString();
 let result:Page={url:claim.url,status:null,outcome:"unavailable",issues:[],links:[],observedAt:at,linksCapped:false,custom:customFindings(claim.customRules,claim.url,null),...(claim.method===TECHNICAL_METHOD?{technical:unknownTechnicalFindings()}: {})};
 try{
   eligible(ctx,claim.url,dep);
   const robots=await dep.fetch(new URL("/robots.txt",claim.start).href,{timeoutMs:5000,accept:"text/plain"});
   if(!(robots.status===404||robots.status===410||robots.status===200&&robotsPermit(robots.body,claim.url)))result={...result,outcome:"blocked"};
   else{
     eligible(ctx,claim.url,dep);
     const started=performance.now();
     const response=await dep.fetch(claim.url,{timeoutMs:8000,accept:"text/html,application/xhtml+xml"});
     const elapsed=performance.now()-started;
     result.status=response.status;
     if(response.url!==claim.url)throw Error("AUDIT_REDIRECT_NOT_FOLLOWED");
     if(response.status===200&&/text\/html|application\/xhtml\+xml/i.test(response.headers["content-type"]??"")){
       const analysed=analysePage(response.body,claim.url),links=new Set<string>();
       for(const raw of analysed.links){try{const u=clean(new URL(raw,claim.url).href,new URL(claim.start).origin);if(u!==claim.url)links.add(u);}catch{/* outside crawl scope */}}
       const linkEvidence=claim.method===TECHNICAL_METHOD?extractLinkEvidence(response.body,claim.url):null;
       result={...result,outcome:"html",custom:customFindings(claim.customRules,claim.url,response.body),issues:[...new Set(analysed.issues.map(i=>i.code))].slice(0,40),links:claim.method===TECHNICAL_METHOD?(linkEvidence?.targets??[]):[...links].sort().slice(0,MAX_LINKS),linksCapped:claim.method===TECHNICAL_METHOD?!linkEvidence?.complete:links.size>MAX_LINKS,...(claim.method===TECHNICAL_METHOD?{technical:assessTechnicalPage(claim.url,response.body,response.headers),international:extractInternationalEvidence(response.body,claim.url,response.headers),linkEvidence,document:documentMeasurement(response.body,elapsed,at)}:{})};
     }else if(response.status===200)result.outcome="non-html";
     else if(response.status===401||response.status===403||response.status===429)result.outcome="blocked";
   }
 }catch{/* Failed or unverified fetch remains unknown, never a resolved issue. */}
 // A revoked grant must not expose or commit results after the fetch.
 eligible(ctx,claim.url,dep);
 return changeDecision(tenant.id,s=>{
   const job=s.siteAuditJobs?.find(j=>j.id===id);if(!job||job.lease?.token!==token||job.lease.until<=dep.now())throw Error("DECISION_CHANGED");
   job.queue.shift();job.pages.push(result);job.lease=null;job.nextAt=dep.now()+2000;
   const known=new Set([...job.queue,...job.pages.map(p=>p.url)]);
   for(const link of result.links){if(known.has(link))continue;if(known.size>=job.maxPages){job.capped=true;continue;}known.add(link);job.queue.push(link);}
   logDecision(s,actor,"site-audit-page",job.id);return summarizeSiteAudit(job);
 });
}
export function siteAuditList(ctx:HandlerContext,dep:Deps=defaults){
 const {tenant}=decisionPrincipal(ctx);z.object({}).strict().parse(ctx.body);
 return (readDecision(tenant.id).siteAuditJobs??[]).flatMap(j=>{try{eligible(ctx,j.start,dep);return [{id:j.id,start:j.start,createdAt:j.createdAt,processed:j.pages.length,pending:j.queue.length}];}catch{return [];}});
}
export function compareSiteAudits(ctx:HandlerContext,dep:Deps=defaults){
 const input=z.object({previous:z.string().uuid(),current:z.string().uuid()}).strict().parse(ctx.body),a=find(ctx,input.previous,dep),b=find(ctx,input.current,dep);
 if(a.scope!==b.scope||a.createdAt>=b.createdAt||a.queue.length||b.queue.length)return {status:"not-comparable",changes:[]};
 const changes=a.pages.flatMap(old=>{const now=b.pages.find(p=>p.url===old.url);if(old.outcome!=="html"||now?.outcome!=="html")return [];
 return [{url:old.url,resolved:old.issues.filter(i=>!now.issues.includes(i)),newIssues:now.issues.filter(i=>!old.issues.includes(i))}];});
 return {status:"compared-matched-html-pages",matched:changes.length,previousPages:a.pages.length,currentPages:b.pages.length,changes};
}
export function deleteSiteAudit(ctx:HandlerContext){
 const {tenant,actor}=decisionPrincipal(ctx,true),{id}=z.object({id:z.string().uuid(),confirmed:z.literal(true)}).strict().parse(ctx.body);
 return changeDecision(tenant.id,s=>{const job=s.siteAuditJobs?.find(j=>j.id===id);if(job?.lease&&job.lease.until>Date.now())throw Error("AUDIT_BUSY_OR_COOLDOWN");s.siteAuditJobs=(s.siteAuditJobs??[]).filter(j=>j.id!==id);logDecision(s,actor,"site-audit-deleted",id);return {ok:true};});
}
/** A report may only retain evidence from an exact, currently verified member audit. */
export function technicalReportSample(ctx:HandlerContext,auditId:string){
 const job=find(ctx,idInput.parse({id:auditId}).id,defaults);
 return {id:job.id,start:job.start,method:job.method,createdAt:job.createdAt,summary:summarizeSiteAudit(job)};
}
export function siteTechnicalRules(ctx:HandlerContext){decisionPrincipal(ctx);z.object({}).strict().parse(ctx.body);return {method:TECHNICAL_METHOD,rules:technicalRules()};}
export function siteTechnicalFindings(ctx:HandlerContext,dep:Deps=defaults){
 const input=z.object({id:z.string().uuid(),offset:z.number().int().min(0).max(100).default(0),limit:z.number().int().min(1).max(20).default(10)}).strict().parse(ctx.body),job=find(ctx,input.id,dep);
 return {id:job.id,method:job.method,total:job.pages.length,offset:input.offset,technical:summarizeSiteAudit(job).technical,linkGraph:job.method===TECHNICAL_METHOD?linkGraph(job):null,pages:evaluatedPages(job).slice(input.offset,input.offset+input.limit).map(p=>({url:p.url,outcome:p.outcome,observedAt:p.observedAt,document:p.document??null,custom:p.custom??null,findings:p.technical??null}))};
}
export function siteTechnicalGate(ctx:HandlerContext,dep:Deps=defaults){
 const i=z.object({previous:z.string().uuid(),current:z.string().uuid(),required:z.array(z.string().max(80)).min(1).max(64).refine(a=>new Set(a).size===a.length),minimumCoverage:z.number().min(0).max(100).default(80)}).strict().parse(ctx.body);
 const previous=find(ctx,i.previous,dep),current=find(ctx,i.current,dep);
 const result=evaluateTechnicalGate({...previous,pages:evaluatedPages(previous)},{...current,pages:evaluatedPages(current)},i.required,i.minimumCoverage);
 const custom=customAcceptance(current.customRules??[],current.pages,current.capped||current.queue.length>0||current.pages.some(p=>p.outcome!=="html"||p.linksCapped));
 return {...result,status:result.status==="passed"&&custom.status==="blocked"?"blocked":result.status,custom};
}
export const siteAuditProRoutes:ConsoleRoute[]=[
 {path:"/decision/site-audit/rules",needsUrl:false,handler:async ctx=>siteTechnicalRules(ctx)},
 {path:"/decision/site-audit/findings",needsUrl:false,handler:async ctx=>siteTechnicalFindings(ctx)},
 {path:"/decision/site-audit/gate",needsUrl:false,handler:async ctx=>siteTechnicalGate(ctx)},
 {path:"/decision/site-audit/create",needsUrl:false,adminOnly:true,handler:async ctx=>createSiteAudit(ctx)},
 {path:"/decision/site-audit/step",needsUrl:false,adminOnly:true,handler:ctx=>stepSiteAudit(ctx)},
 {path:"/decision/site-audit/list",needsUrl:false,handler:async ctx=>({jobs:siteAuditList(ctx)})},
 {path:"/decision/site-audit/read",needsUrl:false,handler:async ctx=>summarizeSiteAudit(find(ctx,idInput.parse(ctx.body).id,defaults))},
 {path:"/decision/site-audit/compare",needsUrl:false,handler:async ctx=>compareSiteAudits(ctx)},
 {path:"/decision/site-audit/delete",needsUrl:false,adminOnly:true,handler:async ctx=>deleteSiteAudit(ctx)}
];
