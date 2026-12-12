import { z } from "zod";
import { randomUUID } from "node:crypto";
import { decisionPrincipal, ownedPage, fingerprint } from "./decision-context.js";
import { readDecision, changeDecision, logDecision, type DecisionState } from "./decision-store.js";
import { analysePage } from "./crawler.js";
import { assessTechnicalPage,technicalRules,technicalCoverage,technicalMeasurements,unknownTechnicalFindings,type TechnicalFinding } from "../technical-seo/rules.js";
import { extractInternationalEvidence,resolveInternationalFindings,type InternationalEvidence } from "../technical-seo/international.js";
import { extractLinkEvidence,linkGraph,orphanReport,resolveLinkFindings,type LinkEvidence } from "../technical-seo/link-graph.js";
import { documentMeasurement,documentPerformanceSummary,type DocumentMeasurement } from "../technical-seo/performance.js";
import {customRulesSchema,customFindings,customAcceptance,type CustomRule,type CustomFinding} from "../technical-seo/custom.js";
import { evaluateTechnicalGate,TECHNICAL_METHOD } from "../technical-seo/gate.js";
import { evaluateReleaseRegression,sampleIncompatibilities,pageCohort,type RegressionSample } from "../technical-seo/regression.js";
import { DomainVerificationRegistry } from "../geo/rendering/domain-registry.js";
import { authorizeVerifiedAuditTarget } from "../geo/rendering/verified-domain.js";
import { createPublicFetcher } from "../http/public-fetch.js";
import { parseRobots } from "../geo/robots.js";
import type { Fetcher } from "../geo/http.js";
import type { ConsoleRoute, HandlerContext } from "./util.js";

const METHOD=TECHNICAL_METHOD, MAX_LINKS=100;
/** G02.02 — bounded defaults of the existing pilot until load qualification. */
export const SITE_AUDIT_LIMITS={maxJobs:5,maxActiveJobs:3,maxPagesPerJob:100,maxBatchPages:5,pageLeaseMs:60_000,pageCooldownMs:2_000,pageAttempts:2,maxSitemapFiles:10,maxSitemapDepth:3,sitemapBytes:256*1024,sitemapLocLimit:1_000} as const;
type Page={url:string;status:number|null;outcome:"html"|"blocked"|"unavailable"|"non-html";issues:string[];links:string[];observedAt:string;linksCapped:boolean;technical?:TechnicalFinding[];international?:InternationalEvidence|null;linkEvidence?:LinkEvidence|null;document?:DocumentMeasurement;custom?:CustomFinding[]};
/** G02.02 — one persisted frontier entry per URL ever enqueued; the entry, not the
 * process, carries the crawl position, so a restart loses nothing and a retried
 * page is committed exactly once. */
export type FrontierEntry={url:string;kind:"page"|"sitemap";state:"pending"|"active"|"done";attempts:number;depth:number};
/** Evidence of one sitemap (index) fetch; counts are parsed locs before scope and budget bounds. */
export type SitemapFetch={url:string;depth:number;status:"expanded"|"blocked"|"unavailable"|"non-sitemap";urls:number;childSitemaps:number;observedAt:string;truncated?:boolean};
export type SiteAuditJob={id:string;start:string;seeds:string[];maxPages:number;method:string;scope:string;createdAt:string;frontier:FrontierEntry[];pages:Page[];sitemaps:SitemapFetch[];capped:boolean;lease:{token:string;until:number}|null;nextAt:number;cancelled:boolean;customRules?:CustomRule[]};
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
/** A URL whose path ends in .xml is fetched as a sitemap or sitemap index, never as an HTML page. */
const kindOf=(url:string):FrontierEntry["kind"]=>new URL(url).pathname.toLowerCase().endsWith(".xml")?"sitemap":"page";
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
/** Bounded, deterministic sitemap parsing: index vs urlset root, capped loc extraction, no entities fetched. */
export type SitemapRoot="index"|"urlset"|"unknown";
export function parseSitemap(body:string):{root:SitemapRoot;locs:string[]}{
 if(Buffer.byteLength(body)>SITE_AUDIT_LIMITS.sitemapBytes)return {root:"unknown",locs:[]};
 const root:SitemapRoot=/<sitemapindex[\s>]/i.test(body)?"index":/<urlset[\s>]/i.test(body)?"urlset":"unknown";
 if(root==="unknown")return {root,locs:[]};
 const locs=[...body.matchAll(/<loc>\s*([^<>\s]{1,2048})\s*<\/loc>/gi)].map(m=>m[1]).slice(0,SITE_AUDIT_LIMITS.sitemapLocLimit);
 return {root,locs};
}
/** Migrates pilot jobs (queue array) to the persisted per-entry frontier without losing or duplicating work. */
export function normalizeSiteAuditJob(raw:unknown):SiteAuditJob{
 const job=raw as SiteAuditJob&{queue?:unknown};
 if(Array.isArray(job.frontier)){job.cancelled=job.cancelled===true;job.sitemaps=Array.isArray(job.sitemaps)?job.sitemaps:[];return job;}
 const queue=Array.isArray(job.queue)?job.queue as string[]:[],pages=Array.isArray(job.pages)?job.pages:[];
 const entry=(url:string,state:FrontierEntry["state"]):FrontierEntry=>({url,kind:kindOf(url),state,attempts:0,depth:kindOf(url)==="sitemap"?1:0});
 job.frontier=[...queue.map(url=>entry(url,"pending")),...pages.map(p=>entry(p.url,"done"))];
 job.sitemaps=[];job.cancelled=false;delete job.queue;
 return job;
}
/** URLs still owed by the frontier: pending or in-flight under a lease. */
export function unsettledUrls(job:SiteAuditJob):string[]{return job.frontier.filter(e=>e.state!=="done").map(e=>e.url);}
export function createSiteAudit(ctx:HandlerContext,dep:Deps=defaults){
 const {tenant,actor}=decisionPrincipal(ctx,true);
 const input=z.object({start:urlInput,seeds:z.array(urlInput).max(100).default([]),maxPages:z.number().int().min(1).max(SITE_AUDIT_LIMITS.maxPagesPerJob).default(30),customRules:customRulesSchema.default([]),confirmed:z.literal(true)}).strict().parse(ctx.body);
 const start=clean(input.start),origin=new URL(start).origin;eligible(ctx,start,dep);
 const seeds=[...new Set(input.seeds.map(v=>{const url=clean(v,origin);ownedPage(ctx,url);return url;}))].filter(v=>v!==start).sort();
 const kinds=seeds.map(url=>kindOf(url));
 if(kinds.filter(k=>k==="page").length+1>input.maxPages)throw Error("AUDIT_SEEDS_EXCEED_BUDGET");
 if(kinds.filter(k=>k==="sitemap").length>SITE_AUDIT_LIMITS.maxSitemapFiles)throw Error("AUDIT_SITEMAP_BUDGET");
 const job:SiteAuditJob={id:randomUUID(),start,seeds,maxPages:input.maxPages,method:METHOD,scope:fingerprint([METHOD,start,seeds,input.maxPages,input.customRules]),customRules:input.customRules,createdAt:new Date(dep.now()).toISOString(),
  frontier:[{url:start,kind:"page",state:"pending",attempts:0,depth:0},...seeds.map((url,i)=>({url,kind:kinds[i]!,state:"pending" as const,attempts:0,depth:kinds[i]==="sitemap"?1:0}))],
  pages:[],sitemaps:[],capped:false,lease:null,nextAt:0,cancelled:false};
 return changeDecision(tenant.id,s=>{const jobs=(s.siteAuditJobs??[]).map(normalizeSiteAuditJob);
  if(jobs.length>=SITE_AUDIT_LIMITS.maxJobs)throw Error("AUDIT_HISTORY_CAPACITY");
  if(jobs.filter(j=>!j.cancelled&&unsettledUrls(j).length).length>=SITE_AUDIT_LIMITS.maxActiveJobs)throw Error("AUDIT_ACTIVE_JOBS_QUOTA");
  s.siteAuditJobs=[...jobs,job];logDecision(s,actor,"site-audit-created",job.id);return summarizeSiteAudit(job);});
}
export function evaluatedPages(job:SiteAuditJob){return job.method===TECHNICAL_METHOD?resolveLinkFindings({...job,queue:unsettledUrls(job),pages:resolveInternationalFindings(job.pages)}):job.pages;}
/** G02.05 — regression samples carry the audited start URL so domain comparability is explicit. */
const asRegressionSample=(j:SiteAuditJob):RegressionSample=>({method:j.method,scope:j.scope,createdAt:j.createdAt,queue:unsettledUrls(j),pages:evaluatedPages(j),capped:j.capped,start:j.start});
export function summarizeSiteAudit(raw:unknown){
 const job=normalizeSiteAuditJob(raw);
 const evaluated=evaluatedPages(job);
 const internal=new Map<string,number>();
 for(const page of job.pages.filter(p=>p.outcome==="html"))for(const target of page.links)if(target!==page.url)internal.set(target,(internal.get(target)??0)+1);
 const unsettled=job.frontier.filter(e=>e.state!=="done");
 const incomplete=unsettled.length>0||job.capped||job.cancelled||job.pages.some(p=>p.outcome!=="html"||p.linksCapped);
 const graph=job.method===TECHNICAL_METHOD?linkGraph({...job,queue:unsettled.map(e=>e.url)}):null;
 const findings=job.method===TECHNICAL_METHOD?evaluated.flatMap(p=>p.technical??unknownTechnicalFindings()):[];
 return {id:job.id,start:job.start,method:job.method,scope:job.scope,createdAt:job.createdAt,maxPages:job.maxPages,processed:job.pages.length,pending:job.frontier.filter(e=>e.state==="pending").length,active:job.frontier.filter(e=>e.state==="active").length,complete:!unsettled.length,partial:incomplete,capped:job.capped,cancelled:job.cancelled,nextAt:job.nextAt,
  pages:evaluated.map(p=>{const {international:_international,linkEvidence:_linkEvidence,...safe}=p;return {...safe,incomingObserved:internal.get(p.url)??0};}),
  edges:job.pages.flatMap(p=>p.links.map(target=>({from:p.url,to:target}))),
  orphanCandidates:job.seeds.filter(url=>job.pages.some(p=>p.url===url&&p.outcome==="html")&&!internal.has(url)),
  /** G02.04 — potential orphans stay sample-scoped; never an orphan claim beyond the observed sample. */
  orphanDetection:graph?orphanReport(graph):null,
  coverage:"observed-html-links-only",customAcceptance:customAcceptance(job.customRules??[],job.pages,incomplete),
  sitemaps:{files:job.sitemaps.length,expanded:job.sitemaps.filter(s=>s.status==="expanded").length,urls:job.sitemaps.reduce((n,s)=>n+s.urls,0)},
  /** G02.04 — document downloads only; browser and field CWV stay explicitly out of scope. */
  documentPerformance:job.method===TECHNICAL_METHOD?documentPerformanceSummary(job.pages):null,
  linkGraph:graph,
  technical:job.method===TECHNICAL_METHOD?{...technicalCoverage(findings),measurements:technicalMeasurements(findings)}:null};
}
function find(ctx:HandlerContext,id:string,dep:Deps){
 const {tenant}=decisionPrincipal(ctx);
 const raw=(readDecision(tenant.id).siteAuditJobs??[]).find(j=>j.id===id);
 if(!raw)throw Error("AUDIT_JOB_NOT_FOUND");
 const job=normalizeSiteAuditJob(raw);
 eligible(ctx,job.start,dep);return job;
}
type ClaimTarget={url:string;kind:"page"|"sitemap";depth:number};
type ClaimInfo={start:string;method:string;customRules:CustomRule[];claims:ClaimTarget[]};
type EntryCommit={kind:"page";page:Page}|{kind:"sitemap";record:SitemapFetch;locs:string[];root:SitemapRoot};
/** Expired-lease reconciliation: bounded retries, then the page is recorded as unavailable, never lost. */
function reclaimEntries(job:SiteAuditJob,s:DecisionState,actor:string,now:number){
 for(const entry of job.frontier){
  if(entry.state!=="active")continue;
  if(entry.attempts>=SITE_AUDIT_LIMITS.pageAttempts){
   entry.state="done";
   const at=new Date(now).toISOString();
   if(entry.kind==="page")job.pages.push({url:entry.url,status:null,outcome:"unavailable",issues:[],links:[],observedAt:at,linksCapped:false});
   else job.sitemaps.push({url:entry.url,depth:entry.depth,status:"unavailable",urls:0,childSitemaps:0,observedAt:at});
  }else entry.state="pending";
 }
 job.lease=null;
 logDecision(s,actor,"site-audit-reclaim",job.id);
}
/** Exactly-once commit per frontier entry: the lease token and the entry state must both match, so a restarted
 * worker can never commit twice and a reclaimed page is never lost. */
function commitEntry(tenant:string,actor:string,id:string,token:string,target:ClaimTarget,payload:EntryCommit,dep:Deps){
 return changeDecision(tenant,s=>{
  const job=(s.siteAuditJobs??[]).map(normalizeSiteAuditJob).find(j=>j.id===id);
  if(!job)throw Error("DECISION_CHANGED");
  if(job.cancelled)throw Error("AUDIT_CANCELLED");
  if(!job.lease||job.lease.token!==token||job.lease.until<=dep.now())throw Error("DECISION_CHANGED");
  const entry=job.frontier.find(e=>e.url===target.url);
  if(!entry||entry.state!=="active")throw Error("DECISION_CHANGED");
  entry.state="done";
  const known=new Set(job.frontier.map(e=>e.url));
  const pageBudget=()=>job.frontier.filter(e=>e.kind==="page").length>=job.maxPages;
  const sitemapBudget=()=>job.frontier.filter(e=>e.kind==="sitemap").length>=SITE_AUDIT_LIMITS.maxSitemapFiles;
  if(payload.kind==="page"){
   job.pages.push(payload.page);
   for(const link of payload.page.links){
    if(known.has(link))continue;
    const kind=kindOf(link);
    if(kind==="page"&&pageBudget()){job.capped=true;continue;}
    if(kind==="sitemap"&&sitemapBudget())continue;
    known.add(link);job.frontier.push({url:link,kind,state:"pending",attempts:0,depth:kind==="sitemap"?1:0});
   }
  }else{
   let truncated=false;
   for(const loc of payload.locs){
    let url:string;try{url=clean(loc,new URL(job.start).origin);}catch{continue;}
    if(known.has(url))continue;
    if(payload.root==="index"){
     if(target.depth+1>SITE_AUDIT_LIMITS.maxSitemapDepth){truncated=true;continue;}
     if(sitemapBudget()){truncated=true;continue;}
     known.add(url);job.frontier.push({url,kind:"sitemap",state:"pending",attempts:0,depth:target.depth+1});
    }else{
     if(pageBudget()){job.capped=true;truncated=true;continue;}
     known.add(url);job.frontier.push({url,kind:"page",state:"pending",attempts:0,depth:0});
    }
   }
   payload.record.truncated=truncated;
   job.sitemaps.push(payload.record);
  }
  logDecision(s,actor,payload.kind==="sitemap"?"site-audit-sitemap":"site-audit-page",job.id);
  return true;
 });
}
async function processPage(ctx:HandlerContext,claim:ClaimInfo,target:ClaimTarget,dep:Deps):Promise<EntryCommit>{
 const at=new Date(dep.now()).toISOString();
 let result:Page={url:target.url,status:null,outcome:"unavailable",issues:[],links:[],observedAt:at,linksCapped:false,custom:customFindings(claim.customRules,target.url,null),...(claim.method===TECHNICAL_METHOD?{technical:unknownTechnicalFindings()}: {})};
 try{
   eligible(ctx,target.url,dep);
   const robots=await dep.fetch(new URL("/robots.txt",claim.start).href,{timeoutMs:5000,accept:"text/plain"});
   if(!(robots.status===404||robots.status===410||robots.status===200&&robotsPermit(robots.body,target.url)))result={...result,outcome:"blocked"};
   else{
     eligible(ctx,target.url,dep);
     const started=performance.now();
     const response=await dep.fetch(target.url,{timeoutMs:8000,accept:"text/html,application/xhtml+xml"});
     const elapsed=performance.now()-started;
     result.status=response.status;
     if(response.url!==target.url)throw Error("AUDIT_REDIRECT_NOT_FOLLOWED");
     if(response.status===200&&/text\/html|application\/xhtml\+xml/i.test(response.headers["content-type"]??"")){
       const analysed=analysePage(response.body,target.url),links=new Set<string>();
       for(const raw of analysed.links){try{const u=clean(new URL(raw,target.url).href,new URL(claim.start).origin);if(u!==target.url)links.add(u);}catch{/* outside crawl scope */}}
       const linkEvidence=claim.method===TECHNICAL_METHOD?extractLinkEvidence(response.body,target.url):null;
       result={...result,outcome:"html",custom:customFindings(claim.customRules,target.url,response.body),issues:[...new Set(analysed.issues.map(i=>i.code))].slice(0,40),links:claim.method===TECHNICAL_METHOD?(linkEvidence?.targets??[]):[...links].sort().slice(0,MAX_LINKS),linksCapped:claim.method===TECHNICAL_METHOD?!linkEvidence?.complete:links.size>MAX_LINKS,...(claim.method===TECHNICAL_METHOD?{technical:assessTechnicalPage(target.url,response.body,response.headers),international:extractInternationalEvidence(response.body,target.url,response.headers),linkEvidence,document:documentMeasurement(response.body,elapsed,at)}:{})};
     }else if(response.status===200)result.outcome="non-html";
     else if(response.status===401||response.status===403||response.status===429)result.outcome="blocked";
   }
 }catch{/* Failed or unverified fetch remains unknown, never a resolved issue. */}
 // A revoked grant must not expose or commit results after the fetch.
 eligible(ctx,target.url,dep);
 return {kind:"page",page:result};
}
async function processSitemap(ctx:HandlerContext,claim:ClaimInfo,target:ClaimTarget,dep:Deps):Promise<EntryCommit>{
 const at=new Date(dep.now()).toISOString();
 let record:SitemapFetch={url:target.url,depth:target.depth,status:"unavailable",urls:0,childSitemaps:0,observedAt:at};
 let parsed:{root:SitemapRoot;locs:string[]}|null=null;
 try{
   eligible(ctx,target.url,dep);
   const robots=await dep.fetch(new URL("/robots.txt",claim.start).href,{timeoutMs:5000,accept:"text/plain"});
   if(!(robots.status===404||robots.status===410||robots.status===200&&robotsPermit(robots.body,target.url)))record.status="blocked";
   else{
     eligible(ctx,target.url,dep);
     const response=await dep.fetch(target.url,{timeoutMs:8000,accept:"application/xml,text/xml"});
     if(response.url!==target.url)throw Error("AUDIT_REDIRECT_NOT_FOLLOWED");
     if(response.status===200){
       const sitemap=parseSitemap(response.body);
       if(sitemap.root==="unknown")record.status="non-sitemap";
       else{record.status="expanded";parsed=sitemap;record.urls=sitemap.root==="urlset"?sitemap.locs.length:0;record.childSitemaps=sitemap.root==="index"?sitemap.locs.length:0;}
     }else if(response.status===401||response.status===403||response.status===429)record.status="blocked";
   }
 }catch{/* An unreadable sitemap is reported, never silently retried. */}
 eligible(ctx,target.url,dep);
 return {kind:"sitemap",record,locs:parsed?.locs??[],root:parsed?.root??"unknown"};
}
/** Durable multipage step: claims a bounded batch under one tenant-wide lease, processes it one entry at a
 * time and commits each entry exactly once, so restarts lose nothing and never process a page twice. */
export async function stepSiteAudit(ctx:HandlerContext,dep:Deps=defaults){
 const {tenant,actor}=decisionPrincipal(ctx,true);
 const input=z.object({id:z.string().uuid(),pages:z.number().int().min(1).max(SITE_AUDIT_LIMITS.maxBatchPages).default(1)}).strict().parse(ctx.body);
 find(ctx,input.id,dep);
 const token=randomUUID();
 const claim=changeDecision(tenant.id,s=>{
   const job=(s.siteAuditJobs??[]).map(normalizeSiteAuditJob).find(j=>j.id===input.id);
   if(!job)throw Error("AUDIT_JOB_NOT_FOUND");
   if(job.cancelled)throw Error("AUDIT_CANCELLED");
   if((s.siteAuditJobs??[]).some(j=>j.lease&&j.lease.until>dep.now())||(s.siteAuditJobs??[]).some(j=>j.nextAt>dep.now()))throw Error("AUDIT_BUSY_OR_COOLDOWN");
   if(job.frontier.some(e=>e.state==="active")&&(!job.lease||job.lease.until<=dep.now()))reclaimEntries(job,s,actor,dep.now());
   const candidates=job.frontier.filter(e=>e.state==="pending").slice(0,input.pages);
   if(!candidates.length)return null;
   for(const entry of candidates){entry.state="active";entry.attempts+=1;}
   job.lease={token,until:dep.now()+SITE_AUDIT_LIMITS.pageLeaseMs};
   return {start:job.start,method:job.method,customRules:job.customRules??[],claims:candidates.map(e=>({url:e.url,kind:e.kind,depth:e.depth}))};
 });
 if(!claim)return summarizeSiteAudit(find(ctx,input.id,dep));
 for(const target of claim.claims){
   const payload=await (target.kind==="sitemap"?processSitemap(ctx,claim,target,dep):processPage(ctx,claim,target,dep));
   commitEntry(tenant.id,actor,input.id,token,target,payload,dep);
 }
 return changeDecision(tenant.id,s=>{
   const job=(s.siteAuditJobs??[]).map(normalizeSiteAuditJob).find(j=>j.id===input.id);
   if(!job)throw Error("DECISION_CHANGED");
   if(job.lease?.token===token){job.lease=null;job.nextAt=dep.now()+SITE_AUDIT_LIMITS.pageCooldownMs*claim.claims.length;}
   return summarizeSiteAudit(job);
 });
}
export function siteAuditList(ctx:HandlerContext,dep:Deps=defaults){
 const {tenant}=decisionPrincipal(ctx);z.object({}).strict().parse(ctx.body);
 return (readDecision(tenant.id).siteAuditJobs??[]).flatMap(j=>{try{const job=normalizeSiteAuditJob(j);eligible(ctx,job.start,dep);return [{id:job.id,start:job.start,createdAt:job.createdAt,processed:job.pages.length,pending:job.frontier.filter(e=>e.state==="pending").length,cancelled:job.cancelled}];}catch{return[];}});
}
export function cancelSiteAudit(ctx:HandlerContext){
 const {tenant,actor}=decisionPrincipal(ctx,true),{id}=z.object({id:z.string().uuid(),confirmed:z.literal(true)}).strict().parse(ctx.body);
 return changeDecision(tenant.id,s=>{
   const jobs=(s.siteAuditJobs??[]).map(normalizeSiteAuditJob),job=jobs.find(j=>j.id===id);
   if(!job)throw Error("AUDIT_JOB_NOT_FOUND");
   if(!job.cancelled){
     job.cancelled=true;
     // In-flight entries return to pending; a late commit is refused by the cancelled guard.
     for(const entry of job.frontier)if(entry.state==="active")entry.state="pending";
     logDecision(s,actor,"site-audit-cancelled",id);
   }
   s.siteAuditJobs=jobs;return summarizeSiteAudit(job);
 });
}
export function compareSiteAudits(ctx:HandlerContext,dep:Deps=defaults){
 const input=z.object({previous:z.string().uuid(),current:z.string().uuid()}).strict().parse(ctx.body),a=find(ctx,input.previous,dep),b=find(ctx,input.current,dep);
 /** G02.05 — an opaque refusal is never acceptable: state every incompatibility explicitly. */
 const incompatibilities=[...(a.scope!==b.scope?["scope"]:[]),...(a.createdAt>=b.createdAt?["order"]:[]),...(a.cancelled?["previous-cancelled"]:[]),...(b.cancelled?["current-cancelled"]:[]),...(unsettledUrls(a).length||unsettledUrls(b).length?["unsettled-queue"]:[])];
 if(incompatibilities.length)return {status:"not-comparable",incompatibilities,changes:[]};
 const cohort=pageCohort(asRegressionSample(a),asRegressionSample(b));
 const changes=a.pages.flatMap(old=>{const now=b.pages.find(p=>p.url===old.url);if(old.outcome!=="html"||now?.outcome!=="html")return [];
 return [{url:old.url,resolved:old.issues.filter(i=>!now.issues.includes(i)),newIssues:now.issues.filter(i=>!old.issues.includes(i))}];});
 /** Failed or vanished pages are listed explicitly, never silently resolved. */
 return {status:"compared-matched-html-pages",matched:changes.length,previousPages:a.pages.length,currentPages:b.pages.length,cohort:{matched:cohort.matched.length,failedPrevious:cohort.failedPrevious,failedCurrent:cohort.failedCurrent,missingFromCurrent:cohort.missingFromCurrent,addedInCurrent:cohort.addedInCurrent},changes};
}
export function deleteSiteAudit(ctx:HandlerContext){
 const {tenant,actor}=decisionPrincipal(ctx,true),{id}=z.object({id:z.string().uuid(),confirmed:z.literal(true)}).strict().parse(ctx.body);
 return changeDecision(tenant.id,s=>{const jobs=(s.siteAuditJobs??[]).map(normalizeSiteAuditJob),job=jobs.find(j=>j.id===id);if(job?.lease&&job.lease.until>Date.now())throw Error("AUDIT_BUSY_OR_COOLDOWN");s.siteAuditJobs=jobs.filter(j=>j.id!==id);logDecision(s,actor,"site-audit-deleted",id);return {ok:true};});
}
/** A report may only retain evidence from an exact, currently verified member audit. */
export function technicalReportSample(ctx:HandlerContext,auditId:string){
 const job=find(ctx,idInput.parse({id:auditId}).id,defaults);
 return {id:job.id,start:job.start,method:job.method,createdAt:job.createdAt,summary:summarizeSiteAudit(job)};
}
export function siteTechnicalRules(ctx:HandlerContext){decisionPrincipal(ctx);z.object({}).strict().parse(ctx.body);return {method:TECHNICAL_METHOD,rules:technicalRules()};}
export function siteTechnicalFindings(ctx:HandlerContext,dep:Deps=defaults){
 const input=z.object({id:z.string().uuid(),offset:z.number().int().min(0).max(100).default(0),limit:z.number().int().min(1).max(20).default(10)}).strict().parse(ctx.body),job=find(ctx,input.id,dep);
 return {id:job.id,method:job.method,total:job.pages.length,offset:input.offset,technical:summarizeSiteAudit(job).technical,linkGraph:job.method===TECHNICAL_METHOD?linkGraph({...job,queue:unsettledUrls(job)}):null,pages:evaluatedPages(job).slice(input.offset,input.offset+input.limit).map(p=>({url:p.url,outcome:p.outcome,observedAt:p.observedAt,document:p.document??null,custom:p.custom??null,findings:p.technical??null}))};
}
export function siteTechnicalGate(ctx:HandlerContext,dep:Deps=defaults){
 const i=z.object({previous:z.string().uuid(),current:z.string().uuid(),required:z.array(z.string().max(80)).min(1).max(64).refine(a=>new Set(a).size===a.length),minimumCoverage:z.number().min(0).max(100).default(80)}).strict().parse(ctx.body);
 const previous=find(ctx,i.previous,dep),current=find(ctx,i.current,dep);
 if(previous.cancelled||current.cancelled)return {status:"not-comparable",incompatibilities:[...(previous.cancelled?["previous-cancelled"]:[]),...(current.cancelled?["current-cancelled"]:[])],coverage:null,findings:[],custom:customAcceptance(current.customRules??[],current.pages,true)};
 const a=asRegressionSample(previous),b=asRegressionSample(current);
 const result=evaluateTechnicalGate(a,b,i.required,i.minimumCoverage);
 /** G02.05 — explicit incompatibility: never an opaque refusal. */
 const incompatibilities=result.status==="not-comparable"?[...sampleIncompatibilities(a,b),...(previous.scope!==current.scope?["scope"]:[])]:[];
 const custom=customAcceptance(current.customRules??[],current.pages,current.capped||unsettledUrls(current).length>0||current.pages.some(p=>p.outcome!=="html"||p.linksCapped));
 return {...result,incompatibilities,status:result.status==="passed"&&custom.status==="blocked"?"blocked":result.status,custom};
}
/** G02.05 — strict before/after release regression: same verified domain, exact page
 * cohort, method and control version, or the pair is explicitly incompatible. A page
 * that failed, was blocked or vanished after the release is reported and blocks; it is
 * never scored as passing or as a fix. */
export function siteReleaseRegression(ctx:HandlerContext,dep:Deps=defaults){
 const i=z.object({previous:z.string().uuid(),current:z.string().uuid(),required:z.array(z.string().max(80)).min(1).max(64).refine(v=>new Set(v).size===v.length),minimumCoverage:z.number().min(0).max(100).default(80)}).strict().parse(ctx.body);
 const previous=find(ctx,i.previous,dep),current=find(ctx,i.current,dep);
 const cancelled=[...(previous.cancelled?["previous-cancelled"]:[]),...(current.cancelled?["current-cancelled"]:[])];
 if(cancelled.length)return {status:"not-comparable",incompatibilities:cancelled,cohort:null,matched:0,coverage:null,findings:[],rules:[],custom:customAcceptance(current.customRules??[],current.pages,true)};
 const result=evaluateReleaseRegression(asRegressionSample(previous),asRegressionSample(current),i.required,i.minimumCoverage);
 const incomplete=current.capped||unsettledUrls(current).length>0||current.pages.some(p=>p.outcome!=="html"||p.linksCapped);
 const custom=customAcceptance(current.customRules??[],current.pages,incomplete);
 return {...result,status:result.status==="passed"&&custom.status==="blocked"?"blocked":result.status,custom};
}
export const siteAuditProRoutes:ConsoleRoute[]=[
 {path:"/decision/site-audit/rules",needsUrl:false,handler:async ctx=>siteTechnicalRules(ctx)},
 {path:"/decision/site-audit/findings",needsUrl:false,handler:async ctx=>siteTechnicalFindings(ctx)},
 {path:"/decision/site-audit/gate",needsUrl:false,handler:async ctx=>siteTechnicalGate(ctx)},
 {path:"/decision/site-audit/regression",needsUrl:false,handler:async ctx=>siteReleaseRegression(ctx)},
 {path:"/decision/site-audit/create",needsUrl:false,adminOnly:true,handler:async ctx=>createSiteAudit(ctx)},
 {path:"/decision/site-audit/step",needsUrl:false,adminOnly:true,handler:ctx=>stepSiteAudit(ctx)},
 {path:"/decision/site-audit/cancel",needsUrl:false,adminOnly:true,handler:async ctx=>cancelSiteAudit(ctx)},
 {path:"/decision/site-audit/list",needsUrl:false,handler:async ctx=>({jobs:siteAuditList(ctx)})},
 {path:"/decision/site-audit/read",needsUrl:false,handler:async ctx=>summarizeSiteAudit(find(ctx,idInput.parse(ctx.body).id,defaults))},
 {path:"/decision/site-audit/compare",needsUrl:false,handler:async ctx=>compareSiteAudits(ctx)},
 {path:"/decision/site-audit/delete",needsUrl:false,adminOnly:true,handler:async ctx=>deleteSiteAudit(ctx)}
];
