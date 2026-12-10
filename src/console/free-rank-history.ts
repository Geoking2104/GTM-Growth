import { z } from "zod";
import { decisionPrincipal, fingerprint } from "./decision-context.js";
import { changeDecision, readDecision, logDecision } from "./decision-store.js";
import { compareImportedRanks } from "./free-seo-analysis.js";
import type { ConsoleRoute, HandlerContext } from "./util.js";

type Comparison=ReturnType<typeof compareImportedRanks>;
export type RankHistorySnapshot={id:string;cohort:string;scope:string;storedAt:string;sample:Comparison};
/** Stable scope digest over the tenant's domains plus the declared competitor
 * list, so a saved sample can only ever be read back within the same scope. */
export function scopeOfTenant(tenant:{domains:string[]},competitors:string[]){
 return fingerprint([tenant.domains.map(d=>d.toLowerCase()).sort(),[...competitors].sort()]);
}
function scopeOf(ctx:HandlerContext){
 const {tenant}=decisionPrincipal(ctx);
 return scopeOfTenant(tenant,readDecision(tenant.id).growthMemory?.memory.competitors??[]);
}
export function cohortOf(sample:Comparison){return fingerprint([sample.engine,sample.market,sample.language,sample.device,sample.depth]);}
export function saveRankSnapshot(ctx:HandlerContext){
 const {tenant,actor}=decisionPrincipal(ctx,true);
 const {sample}=z.object({confirmed:z.literal(true),sample:z.record(z.unknown())}).strict().parse(ctx.body);
 const comparison=compareImportedRanks({...ctx,body:sample});
 if(comparison.rows.length>300)throw Error("RANK_HISTORY_MAX_300_QUERIES");
 const scope=scopeOf(ctx),cohort=cohortOf(comparison),id=fingerprint([scope,cohort,comparison.observedOn]);
 return changeDecision(tenant.id,s=>{
   const snapshots=s.freeRankHistory??[];
   const existing=snapshots.find(v=>v.id===id);
   if(existing){
     if(fingerprint(existing.sample)!==fingerprint(comparison))throw Error("DECISION_CHANGED");
     return {id,reused:true};
   }
   if(snapshots.length>=20)throw Error("RANK_HISTORY_CAPACITY");
   snapshots.push({id,scope,cohort,storedAt:new Date().toISOString(),sample:comparison});
   s.freeRankHistory=snapshots;logDecision(s,actor,"rank-sample-saved",id);return {id,reused:false};
 });
}
export function rankHistory(ctx:HandlerContext){
 const {tenant}=decisionPrincipal(ctx),scope=scopeOf(ctx);
 const input=z.object({cohort:z.string().length(64).optional()}).strict().parse(ctx.body);
 const all=(readDecision(tenant.id).freeRankHistory??[]).filter(s=>s.scope===scope);
 const cohorts=[...new Map(all.map(s=>[s.cohort,{id:s.cohort,engine:s.sample.engine,market:s.sample.market,language:s.sample.language,device:s.sample.device,depth:s.sample.depth}])).values()];
 const selected=input.cohort??cohorts[0]?.id;
 const snapshots=all.filter(s=>s.cohort===selected).sort((a,b)=>a.sample.observedOn.localeCompare(b.sample.observedOn));
 const queries=[...new Set(snapshots.flatMap(s=>s.sample.rows.map(r=>r.query)))].sort();
 const rows=queries.map(query=>{
   const points=snapshots.map(s=>{const row=s.sample.rows.find(r=>r.query===query);return {date:s.sample.observedOn,position:row?.own?.position??null,page:row?.own?.page??null,domain:row?.own?.domain??null};});
   const previous=points.at(-2),latest=points.at(-1);
   const delta=previous&&latest&&previous.position!==null&&latest.position!==null&&previous.domain===latest.domain?previous.position-latest.position:null;
   return {query,points,delta};
 });
 return {cohorts,selected:selected??null,dates:snapshots.map(s=>s.sample.observedOn),rows,coverage:"submitted-rows-only",thirdPartyCostUsd:0};
}
export function deleteRankSnapshot(ctx:HandlerContext){
 const {tenant,actor}=decisionPrincipal(ctx,true),{id}=z.object({id:z.string().length(64),confirmed:z.literal(true)}).strict().parse(ctx.body);
 return changeDecision(tenant.id,s=>{s.freeRankHistory=(s.freeRankHistory??[]).filter(v=>v.id!==id);logDecision(s,actor,"rank-sample-deleted",id);return {ok:true};});
}
export const freeRankHistoryRoutes:ConsoleRoute[]=[
 {path:"/decision/free-rank-history",needsUrl:false,handler:async ctx=>rankHistory(ctx)},
 {path:"/decision/free-rank-history/save",needsUrl:false,adminOnly:true,handler:async ctx=>saveRankSnapshot(ctx)},
 {path:"/decision/free-rank-history/delete",needsUrl:false,adminOnly:true,handler:async ctx=>deleteRankSnapshot(ctx)}
];
