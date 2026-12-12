import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {cancelSiteAudit,compareSiteAudits,createSiteAudit,deleteSiteAudit,parseSitemap,robotsPermit,siteAuditList,stepSiteAudit} from "../src/console/site-audit-pro.js";
import {changeDecision,closeDecisionStores} from "../src/console/decision-store.js";
import {TECHNICAL_METHOD} from "../src/technical-seo/gate.js";
import type {HandlerContext} from "../src/console/util.js";
let dir:string,now:number;
beforeEach(()=>{dir=mkdtempSync(path.join(tmpdir(),"site-pro-"));vi.stubEnv("DECISION_PATH",path.join(dir,"decision.db"));now=Date.parse("2026-12-01");});
afterEach(()=>{closeDecisionStores();rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();});
const ctx=(body:Record<string,unknown>,id="acme",role="tenant-admin")=>({url:"",body,user:{sub:"user"},tenancy:{tenant:{id,status:"active",domains:["example.com"]},memberships:[{id,role}]}} as unknown as HandlerContext);
const io=()=>({now:()=>now,verify:vi.fn(),fetch:vi.fn(async(url:string)=>({url,status:url.endsWith("robots.txt")?404:200,ok:true,headers:{"content-type":"text/html"},body:'<title>Title</title><h1>Home</h1><a href="/page">Page</a><a href="https://foreign.com/">Other</a><a href="/secret?token=1">Secret</a>'}))});
const ioQuiet=()=>({now:()=>now,verify:vi.fn(),fetch:vi.fn(async(url:string)=>({url,status:url.endsWith("robots.txt")?404:200,ok:true,headers:{"content-type":"text/html"},body:'<title>T</title><h1>Home</h1>'}))});
const held=()=>{let release!:()=>void;const promise=new Promise<void>(resolve=>{release=resolve;});return {promise,release};};
it("persists a bounded frontier, resumes one page at a time and excludes unowned/query URLs",async()=>{
 const dep=io(),job=createSiteAudit(ctx({start:"https://example.com/",seeds:["https://example.com/orphan"],maxPages:3,confirmed:true}),dep);
 const first=await stepSiteAudit(ctx({id:job.id}),dep);expect(first.pending).toBe(2);expect(first.edges).toEqual([{from:"https://example.com/",to:"https://example.com/page"}]);
 await expect(stepSiteAudit(ctx({id:job.id}),dep)).rejects.toThrow("AUDIT_BUSY_OR_COOLDOWN");now+=3000;
 const next=await stepSiteAudit(ctx({id:job.id}),dep);expect(next.orphanCandidates).toEqual(["https://example.com/orphan"]);
 expect(next.orphanDetection).toMatchObject({scope:"potential-orphans-within-observed-sample",provisional:true,sampleComplete:false,candidates:["https://example.com/orphan"]});
 now+=3000;const done=await stepSiteAudit(ctx({id:job.id}),dep);expect(done.complete).toBe(true);
 // A query-string destination keeps the observed-link sample deliberately incomplete: still provisional, never an orphan claim.
 expect(done.orphanDetection).toMatchObject({provisional:true,candidates:["https://example.com/orphan"]});
 expect(done.technical.measurements).toMatchObject({browser:{total:15,unknown:15},instrument:{total:6,unknown:6}});
 expect(done.documentPerformance).toMatchObject({measuredPages:3,scope:"document-download-only"});
 expect(siteAuditList(ctx({},"other"),dep)).toEqual([]);expect(dep.fetch.mock.calls.every(([url])=>url.startsWith("https://example.com/"))).toBe(true);
});
it("does not fetch blocked paths and requires verified domains",async()=>{
 const dep=io();dep.verify.mockImplementationOnce(()=>{throw Error("unverified");});expect(()=>createSiteAudit(ctx({start:"https://example.com/",confirmed:true}),dep)).toThrow("unverified");
 const job=createSiteAudit(ctx({start:"https://example.com/",confirmed:true}),dep);
 dep.fetch.mockResolvedValueOnce({url:"https://example.com/robots.txt",status:200,ok:true,headers:{"content-type":"text/plain"},body:"User-agent: *\nDisallow: /"});
 const d=await stepSiteAudit(ctx({id:job.id}),dep);expect(d.pages[0].outcome).toBe("blocked");expect(d.partial).toBe(true);expect(dep.fetch).toHaveBeenCalledTimes(1);
 expect(robotsPermit("User-agent: *\nDisallow: /private*","https://example.com/page")).toBe(false);
});
it("compares only completed equal-scope matched HTML pages",async()=>{
 const dep=io(),input={start:"https://example.com/",maxPages:1,confirmed:true};
 const a=createSiteAudit(ctx(input),dep);await stepSiteAudit(ctx({id:a.id}),dep);now+=3000;
 const b=createSiteAudit(ctx(input),dep);await stepSiteAudit(ctx({id:b.id}),dep);
 expect(compareSiteAudits(ctx({previous:a.id,current:b.id}),dep)).toMatchObject({status:"compared-matched-html-pages",matched:1});
});
it("parses sitemap indexes and urlsets with bounded loc extraction",()=>{
 const index=parseSitemap('<?xml version="1.0"?><sitemapindex><sitemap><loc>https://example.com/a.xml</loc></sitemap></sitemapindex>');
 expect(index.root).toBe("index");expect(index.locs).toEqual(["https://example.com/a.xml"]);
 const urlset=parseSitemap('<urlset><url><loc>https://example.com/1</loc></url><url><loc>https://example.com/2</loc></url></urlset>');
 expect(urlset.root).toBe("urlset");expect(urlset.locs).toEqual(["https://example.com/1","https://example.com/2"]);
 expect(parseSitemap("<html>not a sitemap</html>").root).toBe("unknown");
 expect(parseSitemap("x".repeat(300_000)).root).toBe("unknown");
});
it("expands sitemap indexes into a bounded frontier without duplicates or out-of-scope fetches",async()=>{
 const bodies:Record<string,string>={"https://example.com/sitemap.xml":'<?xml version="1.0"?><sitemapindex><sitemap><loc>https://example.com/pages.xml</loc></sitemap><sitemap><loc>https://foreign.com/x.xml</loc></sitemap></sitemapindex>',
  "https://example.com/pages.xml":'<?xml version="1.0"?><urlset><url><loc>https://example.com/a</loc></url><url><loc>https://example.com/a</loc></url><user><loc>https://example.com/b?x=1</loc></user><url><loc>https://example.com/c</loc></url></urlset>'};
 const dep=io();
 dep.fetch.mockImplementation(async(url:string)=>({url,status:url.endsWith("robots.txt")?404:200,ok:true,headers:{"content-type":url.endsWith(".xml")?"application/xml":"text/html"},body:url.endsWith("robots.txt")?"":bodies[url]??""}));
 const job=createSiteAudit(ctx({start:"https://example.com/",seeds:["https://example.com/sitemap.xml"],maxPages:10,confirmed:true}),dep);
 await stepSiteAudit(ctx({id:job.id}),dep);
 now+=3000;const index=await stepSiteAudit(ctx({id:job.id}),dep);
 expect(index.pending).toBe(1);expect(index.sitemaps).toEqual({files:1,expanded:1,urls:0});
 now+=3000;const urlset=await stepSiteAudit(ctx({id:job.id}),dep);
 expect(urlset.pending).toBe(2);expect(urlset.sitemaps).toEqual({files:2,expanded:2,urls:4});
 now+=3000;await stepSiteAudit(ctx({id:job.id}),dep);
 now+=3000;const done=await stepSiteAudit(ctx({id:job.id}),dep);
 expect(done.complete).toBe(true);expect(done.pages).toHaveLength(3);
 expect([...new Set(done.pages.map(p=>p.url))].sort()).toEqual(["https://example.com/","https://example.com/a","https://example.com/c"]);
 expect(dep.fetch.mock.calls.every(([url]:[string])=>url.startsWith("https://example.com/"))).toBe(true);
});
it("processes bounded multipage batches and paces the cooldown per fetched page",async()=>{
 const dep=io();
 const job=createSiteAudit(ctx({start:"https://example.com/",seeds:["https://example.com/a","https://example.com/b"],maxPages:4,confirmed:true}),dep);
 const before=dep.fetch.mock.calls.length;
 const first=await stepSiteAudit(ctx({id:job.id,pages:3}),dep);
 expect(first.processed).toBe(3);expect(first.pending).toBe(1);expect(first.complete).toBe(false);
 await expect(stepSiteAudit(ctx({id:job.id,pages:1}),dep)).rejects.toThrow("AUDIT_BUSY_OR_COOLDOWN");
 now+=6000;
 const second=await stepSiteAudit(ctx({id:job.id,pages:2}),dep);
 expect(second.processed).toBe(4);expect(second.complete).toBe(true);
 expect(new Set(second.pages.map(p=>p.url)).size).toBe(4);
 expect(dep.fetch.mock.calls.length-before).toBe(8);
});
it("rejects batch sizes beyond the bounded pilot default",async()=>{
 const dep=io();
 const job=createSiteAudit(ctx({start:"https://example.com/",maxPages:2,confirmed:true}),dep);
 await expect(stepSiteAudit(ctx({id:job.id,pages:6}),dep)).rejects.toThrow();
});
it("reclaims an expired lease, retries once and refuses the stale duplicate commit",async()=>{
 const dep=ioQuiet();
 const job=createSiteAudit(ctx({start:"https://example.com/",maxPages:2,confirmed:true}),dep);
 const {promise,release}=held();
 dep.fetch.mockImplementationOnce(async()=>{await promise;});
 const stuck=stepSiteAudit(ctx({id:job.id}),dep);
 now+=70000;
 const retried=await stepSiteAudit(ctx({id:job.id}),dep);
 expect(retried.complete).toBe(true);expect(retried.pages).toHaveLength(1);
 release();
 await expect(stuck).rejects.toThrow("DECISION_CHANGED");
});
it("records an unavailable page after bounded lease attempts instead of looping",async()=>{
 const dep=ioQuiet();
 const job=createSiteAudit(ctx({start:"https://example.com/",maxPages:2,confirmed:true}),dep);
 const first=held(),second=held();
 dep.fetch.mockImplementationOnce(async()=>{await first.promise;});
 const stuck1=stepSiteAudit(ctx({id:job.id}),dep);
 now+=70000;
 dep.fetch.mockImplementationOnce(async()=>{await second.promise;});
 const stuck2=stepSiteAudit(ctx({id:job.id}),dep);
 now+=70000;
 const exhausted=await stepSiteAudit(ctx({id:job.id}),dep);
 expect(exhausted.complete).toBe(true);expect(exhausted.pages).toHaveLength(1);expect(exhausted.pages[0].outcome).toBe("unavailable");
 first.release();await expect(stuck1).rejects.toThrow("DECISION_CHANGED");
 second.release();await expect(stuck2).rejects.toThrow("DECISION_CHANGED");
});
it("cancels a running audit, refuses late commits and blocks further steps",async()=>{
 const dep=ioQuiet();
 const job=createSiteAudit(ctx({start:"https://example.com/",maxPages:2,confirmed:true}),dep);
 const {promise,release}=held();
 dep.fetch.mockImplementationOnce(async()=>{await promise;});
 const stuck=stepSiteAudit(ctx({id:job.id}),dep);
 const cancelled=cancelSiteAudit(ctx({id:job.id,confirmed:true}));
 expect(cancelled.cancelled).toBe(true);expect(cancelled.pending).toBe(1);expect(cancelled.complete).toBe(false);
 release();
 await expect(stuck).rejects.toThrow("AUDIT_CANCELLED");
 await expect(stepSiteAudit(ctx({id:job.id}),dep)).rejects.toThrow("AUDIT_CANCELLED");
 const jobs=siteAuditList(ctx({}),dep);
 expect(jobs).toHaveLength(1);expect(jobs[0].cancelled).toBe(true);
 expect(compareSiteAudits(ctx({previous:job.id,current:job.id}),dep).status).toBe("not-comparable");
 deleteSiteAudit(ctx({id:job.id,confirmed:true}));
 expect(siteAuditList(ctx({}),dep)).toEqual([]);
});
it("enforces tenant quotas: three active jobs and five retained samples",()=>{
 const dep=ioQuiet();
 const mk=()=>createSiteAudit(ctx({start:"https://example.com/",maxPages:1,confirmed:true}),dep);
 const j1=mk(),j2=mk(),j3=mk();
 expect(()=>mk()).toThrow("AUDIT_ACTIVE_JOBS_QUOTA");
 cancelSiteAudit(ctx({id:j2.id,confirmed:true}));
 const j4=mk();
 expect(()=>mk()).toThrow("AUDIT_ACTIVE_JOBS_QUOTA");
 cancelSiteAudit(ctx({id:j1.id,confirmed:true}));cancelSiteAudit(ctx({id:j3.id,confirmed:true}));
 const j5=mk();
 expect(()=>mk()).toThrow("AUDIT_HISTORY_CAPACITY");
 deleteSiteAudit(ctx({id:j2.id,confirmed:true}));
 expect(mk().id).toBeTruthy();
});
it("resumes legacy queue-shaped jobs without loss or duplicate processing",async()=>{
 const dep=ioQuiet();
 const legacy={id:"12345678-1234-4123-8123-123456789abc",start:"https://example.com/",seeds:[],maxPages:5,method:TECHNICAL_METHOD,scope:"legacy-scope",createdAt:new Date(now-10_000).toISOString(),
  queue:["https://example.com/legacy"],pages:[{url:"https://example.com/",status:200,outcome:"html",issues:[],links:["https://example.com/legacy"],observedAt:new Date(now-10_000).toISOString(),linksCapped:false}],capped:false,lease:null,nextAt:0};
 changeDecision("acme",s=>{s.siteAuditJobs=[legacy];});
 const summary=await stepSiteAudit(ctx({id:legacy.id}),dep);
 expect(summary.processed).toBe(2);expect(summary.complete).toBe(true);
 expect(summary.pages.map(p=>p.url).sort()).toEqual(["https://example.com/","https://example.com/legacy"]);
 expect(dep.fetch.mock.calls.map(c=>c[0]).sort()).toEqual(["https://example.com/legacy","https://example.com/robots.txt"]);
});
