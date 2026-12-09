import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {createSiteAudit,stepSiteAudit,siteAuditList,compareSiteAudits,robotsPermit} from "../src/console/site-audit-pro.js";
import {closeDecisionStores} from "../src/console/decision-store.js";
import type {HandlerContext} from "../src/console/util.js";
let dir:string,now:number;
beforeEach(()=>{dir=mkdtempSync(path.join(tmpdir(),"site-pro-"));vi.stubEnv("DECISION_PATH",path.join(dir,"decision.db"));now=Date.parse("2026-12-01");});
afterEach(()=>{closeDecisionStores();rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();});
const ctx=(body:Record<string,unknown>,id="acme",role="tenant-admin")=>({url:"",body,user:{sub:"user"},tenancy:{tenant:{id,status:"active",domains:["example.com"]},memberships:[{id,role}]}} as unknown as HandlerContext);
const io=()=>({now:()=>now,verify:vi.fn(),fetch:vi.fn(async(url:string)=>({url,status:url.endsWith("robots.txt")?404:200,ok:true,headers:{"content-type":"text/html"},body:'<title>Title</title><h1>Home</h1><a href="/page">Page</a><a href="https://foreign.com/">Other</a><a href="/secret?token=1">Secret</a>'}))});
it("persists a bounded frontier, resumes one page at a time and excludes unowned/query URLs",async()=>{
 const dep=io(),job=createSiteAudit(ctx({start:"https://example.com/",seeds:["https://example.com/orphan"],maxPages:3,confirmed:true}),dep);
 const first=await stepSiteAudit(ctx({id:job.id}),dep);expect(first.pending).toBe(2);expect(first.edges).toEqual([{from:"https://example.com/",to:"https://example.com/page"}]);
 await expect(stepSiteAudit(ctx({id:job.id}),dep)).rejects.toThrow("AUDIT_BUSY_OR_COOLDOWN");now+=3000;
 const next=await stepSiteAudit(ctx({id:job.id}),dep);expect(next.orphanCandidates).toEqual(["https://example.com/orphan"]);
 now+=3000;expect((await stepSiteAudit(ctx({id:job.id}),dep)).complete).toBe(true);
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
