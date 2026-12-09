import { z } from "zod";
import { tokens } from "./keywords.js";
import { decisionPrincipal, ownedPage } from "./decision-context.js";
import { readDecision } from "./decision-store.js";
import type { HandlerContext } from "./util.js";

/** Bounded complete-link lexical clustering. Never represents semantic similarity as observed SERP overlap. */
export interface TopicTerm { query:string; pages:string[]; intentHypothesis:string|null }
const similarity=(a:Set<string>,b:Set<string>)=>{
  const union=new Set([...a,...b]).size;
  return union ? [...a].filter(v=>b.has(v)).length/union : 0;
};
export function clusterTopics(terms:TopicTerm[], threshold=0.5) {
  const groups:Array<{terms:TopicTerm[]; tokenSets:Set<string>[]}>=[];
  for(const term of [...terms].sort((a,b)=>a.query.localeCompare(b.query)).slice(0,500)){
    const set=new Set(tokens(term.query));
    const group=groups.find(g=>g.terms.every((other,i)=>
      (!term.intentHypothesis||!other.intentHypothesis||term.intentHypothesis===other.intentHypothesis)
      &&similarity(set,g.tokenSets[i])>=threshold));
    if(group){group.terms.push(term);group.tokenSets.push(set);}
    else groups.push({terms:[term],tokenSets:[set]});
  }
  return groups.map(g=>{
    const pages=[...new Set(g.terms.flatMap(t=>t.pages))].sort();
    return {label:g.terms[0].query,queries:g.terms.map(t=>t.query),pages,
      mapping:pages.length===1?"review-existing-page":pages.length>1?"review-multiple-pages":"no-observed-page",
      method:"complete-link-token-overlap-v1"};
  }).sort((a,b)=>b.queries.length-a.queries.length||a.label.localeCompare(b.label));
}
const hostSchema=z.string().trim().toLowerCase().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v);return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;});
const importSchema=z.object({
  observedOn:day, engine:z.enum(["google","bing","other"]), market:z.string().trim().min(2).max(80),
  language:z.string().trim().min(2).max(35), device:z.enum(["desktop","mobile"]),
  depth:z.number().int().min(1).max(100),
  authorised:z.literal(true),
  rows:z.array(z.object({domain:hostSchema,query:z.string().trim().min(1).max(200),
    page:z.string().url().max(2048),position:z.number().int().min(1).max(100)}).strict()).min(1).max(1000)
}).strict();
/** No remote calls; the user supplies a single comparable dated SERP sample. */
export function compareImportedRanks(ctx:HandlerContext) {
  const {tenant}=decisionPrincipal(ctx), input=importSchema.parse(ctx.body);
  const own=new Set(tenant.domains.map(d=>d.toLowerCase()));
  const rivals=new Set((readDecision(tenant.id).growthMemory?.memory.competitors??[]).filter(d=>!own.has(d)));
  const byQuery=new Map<string,Map<string,{page:string;position:number}>>();
  const seen=new Set<string>();
  for(const row of input.rows){
    const url=new URL(row.page);
    if(!["https:","http:"].includes(url.protocol)||url.username||url.password||url.hostname!==row.domain||row.position>input.depth)throw new Error("INVALID_RANK_OBSERVATION");
    if(own.has(row.domain)) ownedPage(ctx,url.href);
    else if(!rivals.has(row.domain))throw new Error("UNREGISTERED_COMPETITOR");
    const q=row.query.normalize("NFC").toLowerCase(), key=JSON.stringify([q,row.domain,url.href,row.position]);
    if(seen.has(key))continue;seen.add(key);
    const ranks=byQuery.get(q)??new Map<string,{page:string;position:number}>();
    const current=ranks.get(row.domain);
    if(!current||row.position<current.position)ranks.set(row.domain,{page:url.href,position:row.position});
    byQuery.set(q,ranks);
  }
  const queries=[...byQuery].map(([query,ranks])=>{
    const ownRows=[...ranks].filter(([domain])=>own.has(domain)).map(([domain,rank])=>({domain,...rank})).sort((a,b)=>a.position-b.position);
    const competitors=[...ranks].filter(([domain])=>rivals.has(domain)).map(([domain,rank])=>({domain,...rank})).sort((a,b)=>a.position-b.position);
    return {query,own:ownRows[0]??null,competitors,
      gap:!ownRows.length&&competitors.length?"own-not-in-import":ownRows.length&&competitors.some(r=>r.position<ownRows[0].position)?"competitor-ahead":"no-gap-observed"};
  }).sort((a,b)=>a.query.localeCompare(b.query));
  return {provenance:"tenant-import",observedOn:input.observedOn,engine:input.engine,market:input.market,language:input.language,device:input.device,depth:input.depth,
    rows:queries,thirdPartyCostUsd:0,coverage:"submitted-rows-only",importedObservations:seen.size};
}
