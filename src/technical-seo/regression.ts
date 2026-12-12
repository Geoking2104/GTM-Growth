import {TECHNICAL_METHOD,type TechnicalSample} from "./gate.js";
import {technicalRules} from "./rules.js";

/** G02.05 — comparable release-regression evidence. A before/after audit may only be
 * scored when both samples share the verified domain, the exact page cohort, the
 * measurement method and the control (rule catalogue) version; anything else is an
 * explicit machine-readable incompatibility, never a silent refusal. A page that
 * failed to download after the release is reported and blocks; it is never a fix. */
export type RegressionSample=TechnicalSample&{start:string};
export type CohortReport={urls:string[];matched:string[];failedPrevious:string[];failedCurrent:string[];missingFromCurrent:string[];addedInCurrent:string[];identical:boolean};
export type RegressionRuleSummary={id:string;fixed:number;regressed:number;stillFailing:number;stillPassing:number;unmeasured:number;notApplicable:number};
export type RegressionFinding={url:string;id:string;reason:"required-failure"|"unmeasured"|"regression"|"missing-page"};
export type ReleaseRegression={status:"not-comparable"|"blocked"|"passed";incompatibilities:string[];cohort:CohortReport;matched:number;coverage:number|null;findings:RegressionFinding[];rules:RegressionRuleSummary[];scope:"same-cohort-release-regression"};
const METHOD_FAMILY=TECHNICAL_METHOD.split("/")[0];
const domainOf=(start:string)=>{try{return new URL(start).hostname;}catch{return null;}};

/** Machine-readable reasons a pair cannot be compared. The control version is part of
 * the method string: same measurement family with a different catalogue version is an
 * explicit control-version incompatibility, not a silent method mismatch. */
export function sampleIncompatibilities(previous:RegressionSample,current:RegressionSample):string[]{
 const reasons:string[]=[];
 for(const [label,sample] of [["previous",previous],["current",current]] as const)
  if(sample.method!==TECHNICAL_METHOD)reasons.push(`${label}-${sample.method.startsWith(METHOD_FAMILY+"/")?"control-version":"method"}`);
 if(domainOf(previous.start)!==domainOf(current.start))reasons.push("domain");
 if(previous.createdAt>=current.createdAt)reasons.push("order");
 if(previous.queue.length||current.queue.length)reasons.push("unsettled-queue");
 return reasons;
}
/** The observed page cohort of a pair: which URLs both sides attempted, which matched
 * as HTML, which failed to download and which exist on only one side. */
export function pageCohort(previous:TechnicalSample,current:TechnicalSample):CohortReport{
 const prior=new Map(previous.pages.map(p=>[p.url,p])),next=new Map(current.pages.map(p=>[p.url,p]));
 const urls=[...new Set([...prior.keys(),...next.keys()])].sort();
 const missingFromCurrent=urls.filter(u=>prior.has(u)&&!next.has(u)),addedInCurrent=urls.filter(u=>!prior.has(u)&&next.has(u));
 return {urls,
  matched:urls.filter(u=>prior.get(u)?.outcome==="html"&&next.get(u)?.outcome==="html"),
  failedPrevious:urls.filter(u=>prior.has(u)&&prior.get(u)?.outcome!=="html"),
  failedCurrent:urls.filter(u=>next.has(u)&&next.get(u)?.outcome!=="html"),
  missingFromCurrent,addedInCurrent,identical:!missingFromCurrent.length&&!addedInCurrent.length};
}
/** Strict before/after release regression. Same domain, exact same page cohort (URL
 * set), same method and control version, settled crawls: otherwise not-comparable with
 * explicit reasons. Failed, blocked or non-HTML pages are missing-page findings and can
 * never be scored as passing or resolved. A capped or link-capped sample never passes. */
export function evaluateReleaseRegression(previous:RegressionSample,current:RegressionSample,required:string[],minimumCoverage=80):ReleaseRegression{
 const rules=technicalRules(),ids=new Set(rules.map(r=>r.id));
 if(!required.length||required.some(id=>!ids.has(id))||!Number.isFinite(minimumCoverage)||minimumCoverage<0||minimumCoverage>100)throw Error("INVALID_RELEASE_REGRESSION");
 const cohort=pageCohort(previous,current);
 const incompatibilities=[...sampleIncompatibilities(previous,current),...cohort.identical?[]:["page-cohort"]];
 if(incompatibilities.length)return {status:"not-comparable",incompatibilities,cohort,matched:0,coverage:null,findings:[],rules:[],scope:"same-cohort-release-regression"};
 const findings:RegressionFinding[]=[];
 const summaries=new Map(required.map(id=>[id,{id,fixed:0,regressed:0,stillFailing:0,stillPassing:0,unmeasured:0,notApplicable:0}]));
 let expected=0,measured=0;
 for(const url of cohort.urls){
  const a=priorPage(previous,url),b=priorPage(current,url);
  if(!a||!b||a.outcome!=="html"||b.outcome!=="html"){expected+=required.length;findings.push({url,id:"page",reason:"missing-page"});continue;}
  for(const id of required){
   const summary=summaries.get(id);
   if(!summary)continue;
   const old=a.technical?.find(f=>f.id===id),now=b.technical?.find(f=>f.id===id);
   if(old?.status==="not-applicable"&&now?.status==="not-applicable"){summary.notApplicable++;continue;}
   expected++;
   if(!old||!now||old.status==="unknown"||now.status==="unknown"||old.status==="not-applicable"||now.status==="not-applicable"){findings.push({url,id,reason:"unmeasured"});summary.unmeasured++;continue;}
   measured++;
   if(old.status==="pass"&&now.status==="pass")summary.stillPassing++;
   else if(old.status==="fail"&&now.status==="fail"){summary.stillFailing++;findings.push({url,id,reason:"required-failure"});}
   else if(old.status==="fail"&&now.status==="pass")summary.fixed++;
   else if(old.status==="pass"&&now.status==="fail"){summary.regressed++;findings.push({url,id,reason:"regression"});}
   else if(now.status==="fail")findings.push({url,id,reason:"required-failure"});
  }
 }
 const coverage=expected?Math.round(measured/expected*100):null;
 // A capped crawl is a bounded sample, never a complete site release regression.
 const bounded=previous.capped||current.capped||previous.pages.some(p=>p.linksCapped)||current.pages.some(p=>p.linksCapped);
 const status=coverage===null||coverage<minimumCoverage||findings.length||bounded?"blocked":"passed";
 return {status,incompatibilities:[],cohort,matched:cohort.matched.length,coverage,findings,rules:[...summaries.values()],scope:"same-cohort-release-regression"};
}
function priorPage(sample:TechnicalSample,url:string){return sample.pages.find(p=>p.url===url);}
