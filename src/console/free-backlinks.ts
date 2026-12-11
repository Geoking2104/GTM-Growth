import { z } from "zod";
import { decisionPrincipal, fingerprint } from "./decision-context.js";
import { readDecision } from "./decision-store.js";
import { crmPrincipal } from "./crm.js";
import { createNative } from "../crm/service.js";
import type { ConsoleRoute, HandlerContext } from "./util.js";

const host = z.string().trim().toLowerCase().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v);return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;});
const page = z.string().url().max(2048).refine(v=>{const u=new URL(v);return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password;});
const edge = z.object({from:host,to:host,sourceUrl:page.optional(),targetUrl:page.optional(),anchor:z.string().max(300).optional(),rel:z.string().max(100).optional()}).strict();
const sample = z.object({observedOn:day,source:z.enum(["tenant-export","common-crawl-graph"]),reference:z.string().trim().min(1).max(200),authorised:z.literal(true),edges:z.array(edge).min(1).max(1000)}).strict();
type Sample=z.infer<typeof sample>;
/** Shared strict parsing for one authorized import sample, used by the
 * analysis route and the G01.05 history save route. */
export function parseBacklinkSample(raw: unknown): Sample {
  return sample.parse(raw);
}
function within(h:string,domains:Set<string>){return [...domains].some(d=>h===d||h.endsWith("."+d));}
export function analyseBacklinks(input:Sample,own:Set<string>,rivals:Set<string>){
  const unique=new Map<string,z.infer<typeof edge>>();
  for(const row of input.edges){
    if(!within(row.to,own)&&!within(row.to,rivals))throw new Error("BACKLINK_TARGET_SCOPE");
    if((row.sourceUrl&&new URL(row.sourceUrl).hostname!==row.from)||(row.targetUrl&&new URL(row.targetUrl).hostname!==row.to))throw new Error("BACKLINK_URL_SCOPE");
    if(input.source==="common-crawl-graph"&&(row.sourceUrl||row.targetUrl||row.anchor!==undefined||row.rel!==undefined))throw new Error("BACKLINK_GRAPH_HAS_NO_PAGE_EVIDENCE");
    if(Boolean(row.sourceUrl)!==Boolean(row.targetUrl))throw new Error("BACKLINK_INCOMPLETE_PAGE_PAIR");
    if(row.from===row.to||within(row.from,own)&&within(row.to,own))continue;
    const key=JSON.stringify([row.from,row.to,row.sourceUrl??null,row.targetUrl??null]);
    if(!unique.has(key))unique.set(key,row);
  }
  const rows=[...unique.values()];
  const ownRows=rows.filter(r=>within(r.to,own));
  const sources=new Map<string,{own:boolean;competitors:Set<string>;evidence:typeof rows}>();
  for(const row of rows){
    if(within(row.from,own)||within(row.from,rivals))continue;
    const entry=sources.get(row.from)??{own:false,competitors:new Set<string>(),evidence:[]};
    if(within(row.to,own))entry.own=true;else for(const rival of rivals)if(within(row.to,new Set([rival])))entry.competitors.add(rival);
    entry.evidence.push(row);sources.set(row.from,entry);
  }
  const prospects=[...sources].filter(([,v])=>!v.own&&v.competitors.size>0).map(([domain,v])=>({domain,competitors:[...v.competitors].sort(),evidence:v.evidence.slice(0,10),status:"own-link-not-in-sample" as const})).sort((a,b)=>b.competitors.length-a.competitors.length||a.domain.localeCompare(b.domain));
  return {source:input.source,reference:input.reference,observedOn:input.observedOn,coverage:"submitted-edges-only",thirdPartyCostUsd:0,
    uniqueEdges:rows.length,ownReferringHosts:new Set(ownRows.filter(r=>!within(r.from,own)).map(r=>r.from)).size,
    ownPageLinkPairs:ownRows.filter(r=>r.sourceUrl&&r.targetUrl).length,rows,prospects,
    limits:["Not an exhaustive backlink index","Graph edges can include resource links; not confirmed editorial backlinks","Absence from sample does not prove absence from the web"]};
}
function scoped(ctx:HandlerContext,input:Sample,write=false){
  const who=decisionPrincipal(ctx,write),own=new Set(who.tenant.domains.map(d=>d.toLowerCase()));
  const rivals=new Set((readDecision(who.tenant.id).growthMemory?.memory.competitors??[]).filter(d=>!within(d,own)));
  return analyseBacklinks(input,own,rivals);
}
export function backlinkResearch(ctx:HandlerContext){return scoped(ctx,sample.parse(ctx.body));}
export function createLinkProspect(ctx:HandlerContext){
  const input=z.object({sample,domain:host,confirmed:z.literal(true)}).strict().parse(ctx.body);
  const result=scoped(ctx,input.sample,true);
  if(!result.prospects.some(p=>p.domain===input.domain))throw new Error("BACKLINK_PROSPECT_NOT_IN_SAMPLE");
  // Explicit local CRM action only; no email, remote write or guessed contact data.
  return createNative(crmPrincipal(ctx),"backlink-"+fingerprint(input.domain),{label:("SEO prospect: "+input.domain).slice(0,120),externalUrl:"https://"+input.domain+"/"});
}
export const freeBacklinkRoutes:ConsoleRoute[]=[
  {path:"/decision/free-backlinks",needsUrl:false,handler:async ctx=>backlinkResearch(ctx)},
  {path:"/decision/free-backlinks/prospect",needsUrl:false,adminOnly:true,handler:async ctx=>createLinkProspect(ctx)}
];
