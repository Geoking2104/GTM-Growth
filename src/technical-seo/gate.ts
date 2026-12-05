import {TECHNICAL_RULE_VERSION,technicalRules,type TechnicalFinding} from "./rules.js";
export type TechnicalPage={url:string;outcome:string;technical?:TechnicalFinding[];linksCapped?:boolean};
export type TechnicalSample={method:string;scope:string;createdAt:string;queue:string[];pages:TechnicalPage[];capped:boolean};
export const TECHNICAL_METHOD="verified-static-crawl-v2/"+TECHNICAL_RULE_VERSION;
/** Gates only on an explicitly selected comparable sample. Intentional noindex etc. require user-selected criteria. */
export function evaluateTechnicalGate(previous:TechnicalSample,current:TechnicalSample,required:string[],minimumCoverage=80){
 const rules=technicalRules(),ids=new Set(rules.map(r=>r.id));
 if(!required.length||required.some(id=>!ids.has(id))||!Number.isFinite(minimumCoverage)||minimumCoverage<0||minimumCoverage>100)throw Error("INVALID_TECHNICAL_GATE");
 if(previous.method!==TECHNICAL_METHOD||current.method!==TECHNICAL_METHOD||previous.scope!==current.scope||previous.createdAt>=current.createdAt||previous.queue.length||current.queue.length)return {status:"not-comparable" as const,coverage:null,findings:[]};
 const findings:{url:string;id:string;reason:"required-failure"|"unmeasured"|"regression"|"missing-page"}[]=[];
 let expected=0,measured=0;
 const prior=new Map(previous.pages.map(p=>[p.url,p]));
 const next=new Map(current.pages.map(p=>[p.url,p]));
 // Both sets are considered: a vanished/failed page is never counted as a fix.
 const urls=[...new Set([...prior.keys(),...next.keys()])].sort();
 for(const url of urls){
  const a=prior.get(url),b=next.get(url);
  if(!a||!b||a.outcome!=="html"||b.outcome!=="html"){expected+=required.length;findings.push({url,id:"page",reason:"missing-page"});continue;}
  for(const id of required){
   const old=a.technical?.find(f=>f.id===id),now=b.technical?.find(f=>f.id===id);
   if(old?.status==="not-applicable"&&now?.status==="not-applicable")continue;
   expected++;
   if(!old||!now||old.status==="unknown"||now.status==="unknown"||old.status==="not-applicable"||now.status==="not-applicable"){findings.push({url,id,reason:"unmeasured"});continue;}
   measured++;
   if(now.status==="fail")findings.push({url,id,reason:old.status==="pass"?"regression":"required-failure"});
  }
 }
 const coverage=expected?Math.round(measured/expected*100):null;
 // A capped crawl is a bounded sample, not a complete site release gate.
 const status=coverage===null||coverage<minimumCoverage||findings.length||previous.capped||current.capped||previous.pages.some(p=>p.linksCapped)||current.pages.some(p=>p.linksCapped)?"blocked":"passed";
 return {status,coverage,findings,scope:"matched-sample-only"};
}
