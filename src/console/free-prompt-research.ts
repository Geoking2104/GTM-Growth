import { z } from "zod";
import { decisionPrincipal, ownedPage } from "./decision-context.js";
import { readDecision } from "./decision-store.js";
import { getBrand, listBrands, listPrompts, insertPrompt } from "../ai-tracker/store.js";
import { validatePromptText } from "../ai-tracker/prompt-validation.js";
import { randomUUID } from "node:crypto";
import type { ConsoleRoute, HandlerContext } from "./util.js";

const language=z.enum(["fr","en"]);
const seedSchema=z.string().trim().min(2).max(200);
const request=z.object({language,brandId:z.string().max(100).optional(),seeds:z.array(seedSchema).max(20).default([])}).strict();
type Candidate={text:string;source:"user-seed"|"search-query";sourceRef:string|null;kind:"hypothesis";hash:string;stage:string;tracked:boolean};
const patterns={
 fr:[["discovery","Quelles solutions existent pour %s ?"],["comparison","Quels critères comparer pour %s ?"],["decision","Quels points vérifier avant de choisir une solution pour %s ?"]],
 en:[["discovery","What solutions are available for %s?"],["comparison","What criteria should I compare for %s?"],["decision","What should I check before choosing a solution for %s?"]]
} as const;
/** Templates are free, reproducible, and are not measurements of demand on AI engines. */
export function buildPromptCandidates(seeds:Array<{text:string;source:Candidate["source"];sourceRef:string|null}>,lang:"fr"|"en",tracked:Set<string>=new Set()){
 const result=new Map<string,Candidate>();
 for(const seed of seeds.slice(0,30)){
   if(!validatePromptText(seed.text).ok||seed.text.length>200)continue;
   const cleaned=seed.text.replace(/[?!.]+$/,"").trim();
   if(cleaned.length<2)continue;
   for(const [stage,pattern] of patterns[lang]){
     const text=pattern.replace("%s",()=>cleaned), validation=validatePromptText(text);
     if(validation.ok&&!result.has(validation.hash)) result.set(validation.hash,{text,source:seed.source,sourceRef:seed.sourceRef,kind:"hypothesis",hash:validation.hash,stage,tracked:tracked.has(validation.hash)});
   }
 }
 return [...result.values()];
}
export function promptResearch(ctx:HandlerContext){
 const {tenant}=decisionPrincipal(ctx),input=request.parse(ctx.body);
 if(input.brandId&&!getBrand(tenant.id,input.brandId))throw Error("UNKNOWN_TRACKER_BRAND");
 const tracked=new Set(input.brandId?listPrompts(tenant.id,input.brandId).map(p=>p.promptHash):[]);
 const evidence=readDecision(tenant.id).evidence.filter(e=>e.source==="gsc"?tenant.gscProperties.includes(e.sourceScope):e.source==="bing"?(tenant.bingSites??[]).includes(e.sourceScope):false).filter(e=>{
   if(!e.page)return true;try{ownedPage(ctx,e.page);return true;}catch{return false;}
 }).sort((a,b)=>b.observedAt.localeCompare(a.observedAt));
 const seen=new Set<string>(),seeds:Array<{text:string;source:Candidate["source"];sourceRef:string|null}>=input.seeds.map(text=>({text,source:"user-seed",sourceRef:null}));
 for(const row of evidence){if(seeds.length>=30)break;const key=row.query.toLowerCase();if(seen.has(key)||!validatePromptText(row.query).ok||row.query.length>200)continue;seen.add(key);seeds.push({text:row.query,source:"search-query",sourceRef:row.id});}
 return {candidates:buildPromptCandidates(seeds,input.language,tracked),method:"local-question-templates-v1",aiDemand:null,thirdPartyCostUsd:0,brands:listBrands(tenant.id).map(b=>({id:b.brandId,name:b.name}))};
}
export function savePromptDraft(ctx:HandlerContext){
 const {tenant,actor}=decisionPrincipal(ctx,true);
 const input=z.object({brandId:z.string().min(1).max(100),language,text:z.string().max(500),confirmed:z.literal(true)}).strict().parse(ctx.body);
 if(!getBrand(tenant.id,input.brandId))throw Error("UNKNOWN_TRACKER_BRAND");
 const validation=validatePromptText(input.text);if(!validation.ok)throw Error(validation.reason);
 const existing=listPrompts(tenant.id,input.brandId).find(p=>p.promptHash===validation.hash);
 if(existing)return {promptId:existing.promptId,reused:true,active:existing.active,engines:existing.engines};
 const promptId=randomUUID();
 const saved=insertPrompt(tenant.id,{brandId:input.brandId,promptId,promptText:input.text.trim(),promptHash:validation.hash,tags:["research-draft"],locale:input.language==="fr"?"fr-FR":"en",engines:[],active:false,createdAt:new Date().toISOString(),createdBy:actor,source:"local-hypothesis-draft"});
 if(saved.reused){const found=listPrompts(tenant.id,input.brandId).find(p=>p.promptHash===validation.hash);if(!found)throw Error("PROMPT_DRAFT_CONFLICT");return {promptId:found.promptId,reused:true,active:found.active,engines:found.engines};}
 return {promptId,reused:false,active:false,engines:[]};
}
export const freePromptRoutes:ConsoleRoute[]=[
 {path:"/decision/free-prompts",needsUrl:false,handler:async ctx=>promptResearch(ctx)},
 {path:"/decision/free-prompts/draft",needsUrl:false,adminOnly:true,handler:async ctx=>savePromptDraft(ctx)}
];
