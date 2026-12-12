import {HtmlDoc} from "../geo/html.js";
import type {TechnicalFinding} from "./rules.js";
export type LinkEvidence={targets:string[];complete:boolean;anchors:number;genericAnchors:number;noFollowAnchors:number};
const MAX_LINKS=100;
const generic=/^(click here|read more|learn more|here|more|cliquez ici|ici|en savoir plus|lire la suite|voir plus)$/i;
function clean(raw:string,base:string,origin:string){
 try{const u=new URL(raw,base);u.hash="";return u.origin===origin&&u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&u.href.length<=2048?u.href:null;}catch{return null;}
}
/** Local parse only. Never retain anchor text, query strings or off-origin URLs. */
export function extractLinkEvidence(html:string,url:string):LinkEvidence|null{
 if(Buffer.byteLength(html)>1024*1024)return null;
 try{
  const doc=HtmlDoc.parse(html),origin=new URL(url).origin,baseTag=doc.first("base")?.attrs.href;
  const base=baseTag?clean(baseTag,url,origin):url;
  if(!base)return null;
  const anchors=doc.all("a");if(anchors.length>10000)return null;
  const targets=new Set<string>();let count=0,genericAnchors=0,noFollowAnchors=0,complete=true;
  for(const a of anchors){
   const raw=a.attrs.href?.trim();if(!raw||raw.startsWith("#"))continue;
   const dest=clean(raw,base,origin);
   if(!dest){
    // Query-bearing same-origin links are deliberately excluded from the crawl.
    try{const u=new URL(raw,base);if(u.origin===origin&&u.search)complete=false;}catch{ /* not a navigable URL */ }
    continue;
   }
   if(dest===url)continue;
   count++;
   const text=doc.textOf(a).trim()||a.attrs["aria-label"]?.trim()||"";
   if(generic.test(text))genericAnchors++;
   if((a.attrs.rel??"").toLowerCase().split(/\s+/).includes("nofollow"))noFollowAnchors++;
   if(targets.size<MAX_LINKS||targets.has(dest))targets.add(dest);else complete=false;
  }
  return {targets:[...targets].sort(),complete,anchors:count,genericAnchors,noFollowAnchors};
 }catch{return null;}
}
type Page={url:string;outcome:string;links:string[];linksCapped:boolean;linkEvidence?:LinkEvidence|null;technical?:TechnicalFinding[]};
type Sample={start:string;seeds:string[];queue:string[];capped:boolean;pages:Page[]};
const ids=["links.incoming","links.depth","links.outgoing","links.anchor-text","links.nofollow"] as const;
/** BFS follows observed links from the entry point, not the crawler's seed queue.
 * All numbers describe this bounded sample; an unvisited URL is not a broken link. */
export function linkGraph(sample:Sample){
 const pages=sample.pages,html=pages.filter(p=>p.outcome==="html"),byUrl=new Map(html.map(p=>[p.url,p]));
 const inbound=new Map<string,Set<string>>();
 for(const p of html)for(const to of p.links)if(to!==p.url){const set=inbound.get(to)??new Set<string>();set.add(p.url);inbound.set(to,set);}
 const depth=new Map<string,number>(),queue:string[]=[];
 if(byUrl.has(sample.start)){depth.set(sample.start,0);queue.push(sample.start);}
 for(let n=0;n<queue.length;n++){const from=queue[n],d=depth.get(from)!;for(const to of byUrl.get(from)?.links??[])if(byUrl.has(to)&&!depth.has(to)){depth.set(to,d+1);queue.push(to);}}
 const complete=!sample.capped&&!sample.queue.length&&pages.every(p=>p.outcome==="html"&&!p.linksCapped&&p.linkEvidence?.complete===true);
 return {scope:"observed-exact-origin-html-links",complete,observedPages:html.length,reachablePages:depth.size,rows:pages.map(p=>({url:p.url,depth:depth.get(p.url)??null,incoming:inbound.get(p.url)?.size??0,outgoing:p.outcome==="html"?p.links.length:null,seedOnly:sample.seeds.includes(p.url)&&!depth.has(p.url),orphanCandidate:p.outcome==="html"&&p.url!==sample.start&&!inbound.has(p.url),genericAnchors:p.linkEvidence?.genericAnchors??null,noFollowAnchors:p.linkEvidence?.noFollowAnchors??null}))};
}
/** G02.04 — potential orphans, explicitly bounded to the observed sample: a candidate is
 * never an orphan claim, and an incomplete sample keeps the report provisional. */
export type OrphanReport={candidates:string[];provisional:boolean;sampleComplete:boolean;scope:"potential-orphans-within-observed-sample";limits:string[]};
export const ORPHAN_REPORT_LIMITS=["A candidate is not an orphan: pages outside the crawl budget, still pending, blocked or not fetched as HTML may link to it","Coverage is observed exact-origin HTML links only; query-string destinations are excluded from the crawl"];
export function orphanReport(graph:ReturnType<typeof linkGraph>):OrphanReport{
 return {candidates:graph.rows.filter(r=>r.orphanCandidate).map(r=>r.url).sort(),provisional:!graph.complete,sampleComplete:graph.complete,scope:"potential-orphans-within-observed-sample",limits:ORPHAN_REPORT_LIMITS};
}
export function resolveLinkFindings<T extends Page>(sample:Omit<Sample,"pages">&{pages:T[]}):T[]{
 const graph=linkGraph(sample),byUrl=new Map(graph.rows.map(r=>[r.url,r]));
 return sample.pages.map(p=>{
  if(!p.technical)return p;
  const row=byUrl.get(p.url)!,e=p.linkEvidence;
  const f=(id:string,status:TechnicalFinding["status"],count?:number):TechnicalFinding=>({id,status,...(count===undefined?{}:{count})});
  const findings=p.outcome!=="html"||!e?ids.map(id=>f(id,"unknown")):[
   f(ids[0],p.url===sample.start?"not-applicable":row.incoming>0?"pass":graph.complete?"fail":"unknown",row.incoming),
   f(ids[1],row.depth===null?"unknown":row.depth<=3?"pass":graph.complete?"fail":"unknown",row.depth??undefined),
   f(ids[2],p.links.length>0?"pass":e.complete?"fail":"unknown",p.links.length),
   f(ids[3],e.anchors===0?"not-applicable":e.genericAnchors>0?"fail":e.complete?"pass":"unknown",e.genericAnchors),
   f(ids[4],e.anchors===0?"not-applicable":e.noFollowAnchors>0?"fail":e.complete?"pass":"unknown",e.noFollowAnchors),
  ];
  const map=new Map(findings.map(f=>[f.id,f]));return {...p,technical:p.technical.map(v=>map.get(v.id)??v)};
 });
}
