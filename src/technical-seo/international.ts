import {HtmlDoc} from "../geo/html.js";
import type {TechnicalFinding} from "./rules.js";

export type InternationalEvidence={language:string|null;alternates:{language:string;url:string|null}[];complete:boolean;canonical:string|null;canonicalDeclared:boolean;noindex:boolean};
const maxAlternates=32;
function language(value:string):string|null{
 if(value.toLowerCase()==="x-default")return "x-default";
 try{return Intl.getCanonicalLocales(value)[0]?.toLowerCase()??null;}catch{return null;}
}
function safeTarget(raw:string,origin:string,base:string):string|null{
 try{const u=new URL(raw,base);return u.origin===origin&&u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash&&u.href.length<=2048?u.href:null;}catch{return null;}
}
/** Retain only exact-origin, query-free URLs; no additional fetches. */
export function extractInternationalEvidence(html:string,url:string,headers:Record<string,string>):InternationalEvidence|null{
 if(Buffer.byteLength(html)>1024*1024)return null;
 try{
  const doc=HtmlDoc.parse(html),origin=new URL(url).origin;
  const links=doc.all("link"),baseTag=doc.first("base")?.attrs.href;
  const base=baseTag?safeTarget(baseTag,origin,url):url;
  const alternates=links.filter(n=>(n.attrs.rel??"").toLowerCase().split(/\s+/).includes("alternate")&&Object.hasOwn(n.attrs,"hreflang"));
  const canonicals=links.filter(n=>(n.attrs.rel??"").toLowerCase().split(/\s+/).includes("canonical"));
  return {language:language(doc.htmlLang()??""),alternates:alternates.slice(0,maxAlternates).map(n=>({language:language(n.attrs.hreflang??"")??"invalid",url:base&&/^https:\/\//i.test(n.attrs.href??"")?safeTarget(n.attrs.href,origin,base):null})),complete:alternates.length<=maxAlternates&&!!base,canonical:base&&canonicals.length===1&&canonicals[0].attrs.href?safeTarget(canonicals[0].attrs.href,origin,base):null,canonicalDeclared:canonicals.length>0,noindex:doc.all("meta").some(n=>["robots","googlebot","bingbot"].includes((n.attrs.name??"").toLowerCase())&&/\bnoindex\b/i.test(n.attrs.content??""))||Object.entries(headers).some(([k,v])=>k.toLowerCase()==="x-robots-tag"&&/\bnoindex\b/i.test(v))};
 }catch{return null;}
}
type Page={url:string;outcome:string;international?:InternationalEvidence|null};
const ids=["international.hreflang.conflicts","international.hreflang.self","international.hreflang.reciprocity","international.hreflang.target-indexability","international.hreflang.target-canonical","international.hreflang.target-language"] as const;
export function internationalFindings(page:Page,pages:Page[]):TechnicalFinding[]{
 const evidence=page.international;
 const f=(id:string,status:TechnicalFinding["status"],count?:number):TechnicalFinding=>({id,status,...(count===undefined?{}:{count})});
 if(page.outcome!=="html"||!evidence||!evidence.complete)return ids.map(id=>f(id,"unknown"));
 const rows=evidence.alternates;
 if(!rows.length)return ids.map(id=>f(id,"not-applicable"));
 const valid=rows.filter(r=>r.language!=="invalid");
 // A missing/unobserved target must not become a failed reciprocity check.
 const unknownTargets=valid.some(r=>!r.url)||valid.length!==rows.length;
 const byLang=new Map<string,Set<string>>();
 for(const r of valid){if(!r.url)continue;const s=byLang.get(r.language)??new Set<string>();s.add(r.url);byLang.set(r.language,s);}
 const conflict=[...byLang.values()].filter(s=>s.size>1).length;
 const self=valid.some(r=>r.url===page.url&&r.language!=="x-default");
 const results:TechnicalFinding[]=[f(ids[0],conflict?"fail":unknownTargets?"unknown":"pass",conflict),f(ids[1],self?"pass":unknownTargets?"unknown":"fail")];
 const byUrl=new Map(pages.map(p=>[p.url,p]));
 const targets=valid.filter(r=>r.url!==page.url);
 for(const id of ids.slice(2)){
  if(!targets.length){results.push(f(id,unknownTargets?"unknown":"not-applicable"));continue;}
  let failures=0,unmeasured=unknownTargets;
  for(const row of targets){
   const target=row.url?byUrl.get(row.url):undefined,e=target?.international;
   if(!target||target.outcome!=="html"||!e?.complete){unmeasured=true;continue;}
   if(id===ids[2]){
    // Require a return URL, not a guessed language match.
    if(!e.alternates.some(a=>a.url===page.url&&a.language!=="invalid"&&a.language!=="x-default")){
     if(e.alternates.some(a=>!a.url||a.language==="invalid"))unmeasured=true;else failures++;
    }
   }else if(id===ids[3]){if(e.noindex)failures++;}
   else if(id===ids[4]){if(!e.canonicalDeclared||!e.canonical)unmeasured=true;else if(e.canonical!==target.url)failures++;}
   else if(id===ids[5]){
    if(row.language==="x-default"){unmeasured=true;continue;}
    if(!e.language||e.language==="x-default"){unmeasured=true;continue;}
    // Compare primary language only; region/script accuracy needs human review.
    if(row.language.split("-")[0]!==e.language.split("-")[0])failures++;
   }
  }
  results.push(f(id,failures?"fail":unmeasured?"unknown":"pass",failures));
 }
 return results;
}
export function resolveInternationalFindings<T extends Page&{technical?:TechnicalFinding[]}>(pages:T[]):T[]{
 return pages.map(p=>{if(!p.technical)return p;const current=new Map(internationalFindings(p,pages).map(f=>[f.id,f]));return {...p,technical:p.technical.map(f=>current.get(f.id)??f)};});
}
