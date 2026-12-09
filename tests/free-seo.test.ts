import { afterEach,beforeEach,expect,it,vi } from "vitest";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { analyseKeywords, freeKeywordResearch, projectMemory, saveProjectMemory } from "../src/console/free-seo.js";
import { changeDecision,closeDecisionStores,type IntentEvidence } from "../src/console/decision-store.js";
import type { HandlerContext } from "../src/console/util.js";
let dir:string;
beforeEach(()=>{dir=mkdtempSync(path.join(tmpdir(),"free-seo-"));vi.stubEnv("DECISION_PATH",path.join(dir,"decision.db"));});
afterEach(()=>{closeDecisionStores();rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();});
const ctx=(id="acme",role="tenant-admin",body={})=>({url:"",body,user:{sub:"user"},tenancy:{tenant:{id,status:"active",domains:["example.com"],gscProperties:["sc-domain:example.com"],bingSites:[]},memberships:[{id,role}],role}} as unknown as HandlerContext);
const memory={business:"Shop",goal:"Sales",positioning:"",audience:"",writingPreferences:"",competitors:["other.com"],keyPages:["https://example.com/shop"]};
const row=(patch:Partial<IntentEvidence>={}):IntentEvidence=>({id:"1",source:"gsc",query:"prix chaussures",page:"https://example.com/shop",clicks:0,impressions:50,ctr:0,position:5,observedAt:"2026-12-01",period:"2026-11-01 → 2026-11-28",sourceScope:"sc-domain:example.com",...patch});
it("persists isolated memory with revision checks and denies non-admin writes",()=>{
 expect(projectMemory(ctx()).revision).toBe(0);
 expect(saveProjectMemory(ctx("acme","tenant-admin",{revision:0,memory})).revision).toBe(1);
 expect(projectMemory(ctx()).memory.goal).toBe("Sales");
 expect(projectMemory(ctx("other")).memory.goal).toBe("");
 expect(()=>saveProjectMemory(ctx("acme","tenant-admin",{revision:0,memory}))).toThrow("DECISION_CHANGED");
 expect(()=>saveProjectMemory(ctx("acme","tenant-user",{revision:1,memory}))).toThrow("DECISION_ACCESS");
 expect(()=>saveProjectMemory(ctx("acme","tenant-admin",{revision:1,memory:{...memory,keyPages:["https://foreign.com"]}}))).toThrow();
});
it("keeps observations separate, preserves zero and unknown, and flags multiple pages without claiming cannibalization",()=>{
 const [result]=analyseKeywords([row(),row({id:"2",page:"https://example.com/other",impressions:null,position:null})],"chaussures");
 expect(result).toMatchObject({multiplePages:true,bestObservedPagePosition:5,marketVolume:null,keywordDifficulty:null,cpc:null,intentHypothesis:"transactional"});
 expect(result.observations[0].clicks).toBe(0);
 expect(result.observations[1].impressions).toBeNull();
});
it("reads only selected tenant, source, scope and period without contacting external services",()=>{
 changeDecision("acme",s=>{s.evidence=[row(),row({id:"2",period:"2026-10-01 → 2026-10-28"}),row({id:"3",page:"https://foreign.com"}),row({id:"4",sourceScope:"sc-domain:foreign.com"})];});
 const result=freeKeywordResearch(ctx());expect(result.rows[0].observations).toHaveLength(1);
 expect(result.thirdPartyCostUsd).toBe(0);expect(freeKeywordResearch(ctx("other")).rows).toEqual([]);
 expect(()=>freeKeywordResearch(ctx("acme","tenant-admin",{scope:"sc-domain:foreign.com"}))).toThrow("DECISION_ACCESS");
});
