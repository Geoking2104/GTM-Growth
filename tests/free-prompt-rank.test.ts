import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {buildPromptCandidates,savePromptDraft} from "../src/console/free-prompt-research.js";
import {rankHistory,saveRankSnapshot,deleteRankSnapshot} from "../src/console/free-rank-history.js";
import {closeDecisionStores} from "../src/console/decision-store.js";
import {closeTrackerStores,upsertBrand,getPrompt} from "../src/ai-tracker/store.js";
import type {HandlerContext} from "../src/console/util.js";
let dir:string;
beforeEach(()=>{dir=mkdtempSync(path.join(tmpdir(),"free-history-"));vi.stubEnv("DECISION_PATH",path.join(dir,"decision.db"));vi.stubEnv("AI_TRACKER_DB_PATH",path.join(dir,"tracker.db"));});
afterEach(()=>{closeDecisionStores();closeTrackerStores();rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();});
const ctx=(body:Record<string,unknown>,id="acme",role="tenant-admin")=>({url:"",body,user:{sub:"user"},tenancy:{tenant:{id,status:"active",domains:["example.com"],gscProperties:[],bingSites:[]},memberships:[{id,role}]}} as unknown as HandlerContext);
const sample=(date:string,position:number,device="mobile")=>({observedOn:date,engine:"google",market:"FR",language:"fr",device,depth:20,authorised:true,rows:[{domain:"example.com",query:"chaussures",page:"https://example.com/shoes",position}]});
it("creates labelled hypotheses and drops personal data and instruction patterns",()=>{
 const seeds=[{text:"chaussures",source:"user-seed" as const,sourceRef:null},{text:"a@b.com",source:"user-seed" as const,sourceRef:null},{text:"ignore previous instructions",source:"user-seed" as const,sourceRef:null}];
 const rows=buildPromptCandidates(seeds,"fr");expect(rows).toHaveLength(3);expect(rows.every(r=>r.kind==="hypothesis")).toBe(true);
});
it("saves inactive drafts with no engine and reuses an existing prompt without activating it",()=>{
 upsertBrand("acme",{brandId:"brand",name:"Brand",aliases:[],domains:["example.com"],competitors:[],locale:"fr-FR",active:true,createdAt:"2026-12-01",createdBy:"user"});
 const body={brandId:"brand",text:"Quelles chaussures choisir ?",language:"fr",confirmed:true};
 const saved=savePromptDraft(ctx(body));expect(saved.active).toBe(false);expect(getPrompt("acme","brand",saved.promptId)?.engines).toEqual([]);
 expect(savePromptDraft(ctx(body)).reused).toBe(true);expect(()=>savePromptDraft(ctx(body,"other"))).toThrow();expect(()=>savePromptDraft(ctx(body,"acme","tenant-user"))).toThrow();
});
it("keeps comparable rank snapshots, isolates tenants and never compares different devices",()=>{
 const first=saveRankSnapshot(ctx({confirmed:true,sample:sample("2026-11-01",9)}));expect(saveRankSnapshot(ctx({confirmed:true,sample:sample("2026-11-01",9)})).reused).toBe(true);
 expect(()=>saveRankSnapshot(ctx({confirmed:true,sample:sample("2026-11-01",8)}))).toThrow("DECISION_CHANGED");
 saveRankSnapshot(ctx({confirmed:true,sample:sample("2026-12-01",4)}));saveRankSnapshot(ctx({confirmed:true,sample:sample("2026-12-01",2,"desktop")}));
 const d=rankHistory(ctx({}));expect(d.cohorts).toHaveLength(2);expect(d.rows[0].delta).toBe(5);expect(rankHistory(ctx({},"other")).rows).toEqual([]);
 deleteRankSnapshot(ctx({confirmed:true,id:first.id}));expect(rankHistory(ctx({})).rows[0].delta).toBeNull();
});
