import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {clusterTopics,compareImportedRanks} from "../src/console/free-seo-analysis.js";
import {changeDecision,closeDecisionStores} from "../src/console/decision-store.js";
import type {HandlerContext} from "../src/console/util.js";
let dir:string;
beforeEach(()=>{dir=mkdtempSync(path.join(tmpdir(),"free-ranks-"));vi.stubEnv("DECISION_PATH",path.join(dir,"decision.db"));changeDecision("acme",s=>{s.growthMemory={revision:1,updatedAt:"2026-12-01",memory:{business:"",goal:"",positioning:"",audience:"",writingPreferences:"",competitors:["rival.com"],keyPages:[]}};});});
afterEach(()=>{closeDecisionStores();rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();});
const ctx=(body:Record<string,unknown>,id="acme")=>({url:"",body,user:{sub:"user"},tenancy:{tenant:{id,status:"active",domains:["example.com"]},memberships:[{id,role:"tenant-user"}]}} as unknown as HandlerContext);
const observation={domain:"example.com",query:"chaussures cuir",page:"https://example.com/shoes",position:5};
const rival={domain:"rival.com",query:"chaussures cuir",page:"https://rival.com/shoes",position:2};
const input={observedOn:"2026-12-01",engine:"google",market:"FR",language:"fr",device:"mobile",depth:20,authorised:true,rows:[observation,rival]};
it("clusters related terms with a single target and separates incompatible intents",()=>{
 const groups=clusterTopics([{query:"chaussures cuir",pages:["https://example.com/shoes"],intentHypothesis:null},{query:"chaussures cuir homme",pages:["https://example.com/shoes"],intentHypothesis:null},{query:"prix chaussures cuir",pages:[],intentHypothesis:"transactional"},{query:"comment chaussures cuir",pages:[],intentHypothesis:"informational"}]);
 expect(groups.some(g=>g.queries.length>=2)).toBe(true);
 expect(groups.every(g=>!(g.queries.includes("prix chaussures cuir")&&g.queries.includes("comment chaussures cuir")))).toBe(true);
});
it("compares supplied ranks, deduplicates and never treats absent rows as no ranking",()=>{
 const result=compareImportedRanks(ctx({...input,rows:[...input.rows,rival,{...rival,query:"autre"}]}));
 expect(result.importedObservations).toBe(3);
 expect(result.rows.find(r=>r.query===observation.query)?.gap).toBe("competitor-ahead");
 expect(result.rows.find(r=>r.query==="autre")).toMatchObject({own:null,gap:"own-not-in-import"});
 expect(result.thirdPartyCostUsd).toBe(0);
});
it("rejects foreign tenants, inconsistent URLs, unapproved imports and invalid dates or depth",()=>{
 expect(()=>compareImportedRanks(ctx(input,"other"))).toThrow("UNREGISTERED_COMPETITOR");
 expect(()=>compareImportedRanks(ctx({...input,rows:[{...rival,page:"https://foreign.com"}]}))).toThrow("INVALID_RANK_OBSERVATION");
 expect(()=>compareImportedRanks(ctx({...input,authorised:false}))).toThrow();
 expect(()=>compareImportedRanks(ctx({...input,observedOn:"2026-02-31"}))).toThrow();
 expect(()=>compareImportedRanks(ctx({...input,depth:1}))).toThrow("INVALID_RANK_OBSERVATION");
});
