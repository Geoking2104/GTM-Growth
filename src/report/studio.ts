import {z} from "zod";
import {randomUUID} from "node:crypto";
import {decisionPrincipal,fingerprint} from "../console/decision-context.js";
import {readDecision,changeDecision,logDecision} from "../console/decision-store.js";
import {freeKeywordResearch} from "../console/free-seo.js";
import {rankHistory} from "../console/free-rank-history.js";
import {siteAuditList} from "../console/site-audit-pro.js";
import {parseBrand,type WhiteLabelBrand} from "../report-access/brand.js";
import type {ConsoleRoute,HandlerContext} from "../console/util.js";
import {renderStudio} from "./studio-export.js";

const modules=z.enum(["keywords","ranks","audits","geo"]);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v);return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;});
const action=z.object({title:z.string().trim().min(1).max(200),channel:z.enum(["SEO","GEO","AI","CRM","Social","Email","SMS","Analytics"]),owner:z.string().trim().min(1).max(100),start:day,end:day,criterion:z.string().trim().min(1).max(300)}).strict().refine(a=>a.end>=a.start,{message:"End must be on or after start"});
const templateInput=z.object({name:z.string().trim().min(1).max(100),language:z.enum(["fr","en"]),modules:z.array(modules).min(1).max(4).refine(m=>new Set(m).size===m.length),brand:z.unknown().optional()}).strict();
type TemplateFields=z.infer<typeof templateInput>;
export type StudioTemplate=Omit<TemplateFields,"brand">&{id:string;revision:number;brand:WhiteLabelBrand|null};
export type StudioSection={module:z.infer<typeof modules>;scope:string;status:"available"|"unavailable";columns:string[];rows:string[][];totalRows:number;note:string};
export type StudioRevision={revision:number;createdAt:string;template:StudioTemplate;title:string;summary:string;actions:z.infer<typeof action>[];sections:StudioSection[];scopeFingerprint:string};
export type StudioReport={id:string;revisions:StudioRevision[]};
const id=z.string().uuid();
const reportRef=z.object({id,revision:z.number().int().positive()}).strict();
const scope=(ctx:HandlerContext)=>{const {tenant}=decisionPrincipal(ctx);return fingerprint([tenant.domains.slice().sort(),tenant.gscProperties.slice().sort(),(tenant.bingSites??[]).slice().sort()]);};
const val=(x:unknown)=>x===null||x===undefined?"—":String(x);
const section=(module:StudioSection["module"],scope:string,columns:string[],rows:string[][],note:string):StudioSection=>({module,scope,status:rows.length?"available":"unavailable",columns,rows:rows.slice(0,100),totalRows:rows.length,note});
const copy=(v:unknown)=>String(v??"").slice(0,2000);
export function saveStudioTemplate(ctx:HandlerContext){
 const {tenant,actor}=decisionPrincipal(ctx,true);
 const input=z.object({id:id.optional(),revision:z.number().int().nonnegative(),template:templateInput}).strict().parse(ctx.body);
 const brand=input.template.brand===undefined||input.template.brand===null?null:parseBrand(input.template.brand);
 if(input.template.brand!=null&&!brand)throw Error("INVALID_REPORT_BRAND");
 return changeDecision(tenant.id,s=>{
  const list=s.studioTemplates??[],existing=list.find(t=>t.id===input.id);
  if(input.id&&(!existing||existing.revision!==input.revision)||!input.id&&input.revision!==0)throw Error("DECISION_CHANGED");
  if(!existing&&list.length>=20)throw Error("REPORT_TEMPLATE_CAPACITY");
  const t:StudioTemplate={...input.template,id:existing?.id??randomUUID(),revision:input.revision+1,brand};
  s.studioTemplates=[...list.filter(v=>v.id!==t.id),t];logDecision(s,actor,"studio-template-saved",t.id);return t;
 });
}
function collect(ctx:HandlerContext,t:StudioTemplate,source:"gsc"|"bing",property:string|undefined,period:string|undefined,cohort:string|undefined):StudioSection[]{
 const {tenant}=decisionPrincipal(ctx),fr=t.language==="fr",L=(a:string,b:string)=>fr?a:b;
 return t.modules.map(m=>{
  if(m==="keywords"){
   const d=freeKeywordResearch({...ctx,body:{source,scope:property,period}});
   return section(m,[d.source,d.scope,d.period].filter(Boolean).join(" · "),[L("Requête","Query"),"URL",L("Clics","Clicks"),"Impressions",L("Position moyenne","Average position"),L("Observé","Observed")],d.rows.flatMap(r=>r.observations.map(o=>[copy(r.query),copy(o.page),val(o.clicks),val(o.impressions),val(o.position),val(o.observedAt)])),L("Échantillon requête-page ; impressions non additionnées, aucun volume de marché estimé.","Query-page sample; impressions are not summed, no estimated market volume."));
  }
  if(m==="ranks"){
   const d=rankHistory({...ctx,body:{cohort}}),c=d.cohorts.find(x=>x.id===d.selected);
   return section(m,c?[c.engine,c.market,c.language,c.device,c.depth].join(" · "):"",[L("Requête","Query"),...d.dates,L("Places gagnées","Places gained")],d.rows.map(r=>[copy(r.query),...r.points.map(p=>val(p.position)),val(r.delta)]),L("Relevés importés comparables ; absence = inconnue.","Comparable imported samples; missing means unknown."));
  }
  if(m==="audits"){
   const rows=siteAuditList({...ctx,body:{}});
   return section(m,L("Domaines vérifiés","Verified domains"),["URL",L("Créé","Created"),L("Traitées","Processed"),L("Restantes","Pending")],rows.map(r=>[r.start,r.createdAt,val(r.processed),val(r.pending)]),L("Progression du crawl statique ; pas une mesure de conformité globale.","Static crawl progress; not a global compliance measure."));
  }
  const rows=(readDecision(tenant.id).overviews??[]).filter(r=>{try{const u=new URL(r.url);return tenant.domains.some(d=>u.hostname===d||u.hostname.endsWith("."+d));}catch{return false;}});
  return section(m,L("Instantanés de diagnostic autorisés","Authorised diagnosis snapshots"),["URL",L("Date","Date"),L("Préparation GEO","GEO readiness")],rows.map(r=>[copy(r.url),copy(r.at),val(r.score)]),L("Score historique du diagnostic ; pas une mesure de visibilité IA ni un score GEO v2 publié.","Historical diagnosis score; not AI visibility or a published GEO v2 score."));
 });
}
export function generateStudioReport(ctx:HandlerContext){
 const {tenant,actor}=decisionPrincipal(ctx,true);
 const i=z.object({id:id.optional(),previous:z.number().int().nonnegative(),templateId:id,templateRevision:z.number().int().positive(),title:z.string().trim().min(1).max(150),summary:z.string().trim().max(2000),actions:z.array(action).max(20),source:z.enum(["gsc","bing"]).default("gsc"),property:z.string().max(2048).optional(),period:z.string().max(100).optional(),cohort:z.string().length(64).optional(),confirmed:z.literal(true)}).strict().parse(ctx.body);
 const s=readDecision(tenant.id),t=s.studioTemplates?.find(v=>v.id===i.templateId);
 if(!t||t.revision!==i.templateRevision)throw Error("DECISION_CHANGED");
 const sections=collect(ctx,t,i.source,i.property,i.period,i.cohort),scopeFingerprint=scope(ctx);
 return changeDecision(tenant.id,state=>{
  if(state.studioTemplates?.find(v=>v.id===t.id)?.revision!==t.revision)throw Error("DECISION_CHANGED");
  const reports=state.studioReports??[],existing=reports.find(r=>r.id===i.id);
  if(i.id&&(!existing||existing.revisions.at(-1)?.revision!==i.previous)||!i.id&&i.previous!==0)throw Error("DECISION_CHANGED");
  if(!existing&&reports.length>=10||existing&&existing.revisions.length>=5)throw Error("REPORT_HISTORY_CAPACITY");
  const revision:StudioRevision={revision:i.previous+1,createdAt:new Date().toISOString(),template:t,title:i.title,summary:i.summary,actions:i.actions,sections,scopeFingerprint};
  const report:StudioReport={id:existing?.id??randomUUID(),revisions:[...(existing?.revisions??[]),revision]};
  state.studioReports=[...reports.filter(r=>r.id!==report.id),report];logDecision(state,actor,"studio-report-generated",report.id);
  return {id:report.id,revision};
 });
}
export function studioList(ctx:HandlerContext){
 const {tenant,admin}=decisionPrincipal(ctx),s=readDecision(tenant.id),fp=scope(ctx);
 return {editable:admin,templates:s.studioTemplates??[],reports:(s.studioReports??[]).map(r=>({id:r.id,revisions:r.revisions.filter(v=>v.scopeFingerprint===fp).map(v=>({revision:v.revision,title:v.title,createdAt:v.createdAt,language:v.template.language}))})).filter(r=>r.revisions.length)};
}
export function studioRead(ctx:HandlerContext){
 const {tenant}=decisionPrincipal(ctx),i=reportRef.parse(ctx.body);
 const r=readDecision(tenant.id).studioReports?.find(r=>r.id===i.id)?.revisions.find(v=>v.revision===i.revision);
 if(!r||r.scopeFingerprint!==scope(ctx))throw Error("REPORT_NOT_FOUND");
 // Audit grants may have been revoked; do not serve historical verified-domain details unless still authorised.
 if(r.sections.some(s=>s.module==="audits"&&s.rows.length)){
  const allowed=new Set(siteAuditList({...ctx,body:{}}).map(a=>a.start));
  if(r.sections.some(s=>s.module==="audits"&&s.rows.some(row=>!allowed.has(row[0]))))throw Error("REPORT_SOURCE_SCOPE_CHANGED");
 }
 return r;
}
export function deleteStudioReport(ctx:HandlerContext){
 const {tenant,actor}=decisionPrincipal(ctx,true),i=z.object({id,confirmed:z.literal(true)}).strict().parse(ctx.body);
 return changeDecision(tenant.id,s=>{s.studioReports=(s.studioReports??[]).filter(r=>r.id!==i.id);logDecision(s,actor,"studio-report-deleted",i.id);return {ok:true};});
}
export const studioRoutes:ConsoleRoute[]=[
 {path:"/decision/report-studio/list",needsUrl:false,handler:async ctx=>studioList(ctx)},
 {path:"/decision/report-studio/template",needsUrl:false,adminOnly:true,handler:async ctx=>saveStudioTemplate(ctx)},
 {path:"/decision/report-studio/generate",needsUrl:false,adminOnly:true,handler:async ctx=>generateStudioReport(ctx)},
 {path:"/decision/report-studio/read",needsUrl:false,handler:async ctx=>studioRead(ctx)},
 {path:"/decision/report-studio/delete",needsUrl:false,adminOnly:true,handler:async ctx=>deleteStudioReport(ctx)},
 {path:"/decision/report-studio/export",needsUrl:false,handler:async ctx=>{const i=reportRef.extend({format:z.enum(["html","md","pdf"])}).parse(ctx.body);return renderStudio(studioRead({...ctx,body:{id:i.id,revision:i.revision}}),i.format);}}
];
