/** Read-only MCP Apps: translate existing successful tool responses into bounded
 * display data. Text results stay exactly as returned by the tool. */
type Cell=string|number|null;
type Row={cells:Cell[];points?:Array<{label:string;value:number|null}>};
export type AppData={kind:string;scope:string;notice:string;columns:string[];rows:Row[];rowCount:number;cards?:Array<{label:string;value:Cell}>;chart?:{label:string;rank?:boolean;points:Array<{label:string;value:number|null}>}};
export const APP_TOOLS={
 "free_seo.keywords":"keywords",
 "free_seo.rank_history":"ranks",
 "free_seo.prompt_hypotheses":"prompts",
 "free_seo.site_audits":"audits",
 "geo_audit":"geo",
 "get_traffic_overview":"traffic",
 "ai_tracker.get_visibility":"visibility"
} as const;
export type AppKind=typeof APP_TOOLS[keyof typeof APP_TOOLS];
export const APP_MIME="text/html;profile=mcp-app";
export const appUri=(kind:AppKind)=>"ui://gtm-growth/"+kind+"/v1.html";
export function appKind(name:string):AppKind|undefined{return Object.prototype.hasOwnProperty.call(APP_TOOLS,name)?APP_TOOLS[name as keyof typeof APP_TOOLS]:undefined;}
export function appToolMeta(name:string){const kind=appKind(name);return kind?{ui:{resourceUri:appUri(kind),visibility:["model"]}}:undefined;}
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const arr=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const str=(v:unknown):string=>typeof v==="string"?v.slice(0,2000):"";
const num=(v:unknown):number|null=>typeof v==="number"&&Number.isFinite(v)?v:typeof v==="string"&&/^-?\d+(?:\.\d+)?$/.test(v)&&Number.isFinite(Number(v))?Number(v):null;
const text=(v:unknown):Cell=>typeof v==="string"?str(v):typeof v==="number"?num(v):null;
const join=(v:unknown[])=>v.map(str).filter(Boolean).join(" · ").slice(0,2000);
const series=(v:unknown,label:string,value:string)=>arr(v).slice(0,100).map(p=>({label:str(obj(p)[label]),value:num(obj(p)[value])}));
const mk=(kind:AppKind,scope:string,notice:string,columns:string[],rows:Row[],cards?:AppData["cards"],chart?:AppData["chart"]):AppData=>({kind,scope,notice,columns,rows:rows.slice(0,500),rowCount:rows.length,...(cards?{cards}:{}),...(chart?{chart}:{})});
export function projectAppData(kind:AppKind,raw:unknown):AppData|undefined{
 if(!raw||typeof raw!=="object")return;
 const d=obj(raw);
 switch(kind){
 case "keywords":{
   const rows=arr(d.rows).flatMap(item=>{const r=obj(item);return arr(r.observations).map(o=>{const p=obj(o);return {cells:[str(r.query),text(p.page),num(p.clicks),num(p.impressions),num(p.position),text(p.observedAt),r.multiplePages===true?"Review / À vérifier":"—"]};});});
   return mk(kind,join([d.source,d.scope,d.period,d.sourceStatus]),"Observed query/page sample, not market volume. / Échantillon requête-page, pas le volume du marché.",["Query / Requête","Page","Clicks / Clics","Impressions","Avg. position / Position moy.","Observed / Observé","Multiple pages"],rows);
 }
 case "ranks":{
   const cohort=arr(d.cohorts).map(obj).find(c=>c.id===d.selected);
   const rows=arr(d.rows).map(item=>{const r=obj(item),points=series(r.points,"date","position");return {cells:[str(r.query),points[points.length-1]?.value??null,num(r.delta)],points};});
   return mk(kind,cohort?join([cohort.engine,cohort.market,cohort.language,cohort.device])+ " · depth "+String(num(cohort.depth)??"—"):"","Imported comparable samples; missing positions are unknown. / Relevés importés comparables ; positions manquantes inconnues.",["Query / Requête","Last rank / Position","Places gained / Gain"],rows);
 }
 case "prompts":return mk(kind,str(d.method),"Local hypotheses, not measured AI demand. / Hypothèses locales, pas une mesure de demande IA.",["Question","Stage / Étape","Source","Tracked / Suivi"],arr(d.candidates).map(item=>{const r=obj(item);return {cells:[str(r.text),text(r.stage),text(r.source),r.tracked===true?"Yes / Oui":"No / Non"]};}));
 case "audits":return mk(kind,"Verified domains / Domaines vérifiés","Persisted static crawl progress, not a site-wide score. / Progression du crawl statique, pas un score global.",["Start / Départ","Created / Créé","Processed / Traitées","Pending / Restantes"],arr(raw).map(item=>{const r=obj(item);return {cells:[text(r.start),text(r.createdAt),num(r.processed),num(r.pending)]};}));
 case "geo":{
   if(d.error)return mk(kind,str(d.url),"Audit unavailable or incomplete / Audit indisponible ou incomplet",[],[],[]);
   const rows=arr(d.checks).map(item=>{const r=obj(item);return {cells:[text(r.id),text(r.status),text(r.points),typeof r.evidence==="string"?str(r.evidence):JSON.stringify(r.evidence??null).slice(0,2000)]};});
   const cards:Array<{label:string;value:Cell}>=[{label:"Readiness / Préparation",value:num(d.score)},{label:"Band / Niveau",value:text(d.band)}];
   for(const [k,v] of Object.entries(obj(d.scoreBreakdown)))cards.push({label:k,value:num(v)});
   return mk(kind,str(d.finalUrl||d.url),"Technical readiness, not measured AI visibility. / Préparation technique, pas une mesure de visibilité IA.",["Control / Contrôle","Status / Statut","Points","Evidence / Preuve"],rows,cards);
 }
 case "traffic":{
   const totals=obj(d.totals),daily=arr(d.daily);
   return mk(kind,join([obj(d.period).startDate,obj(d.period).endDate]),"Authorised GA4 results; not causal attribution. / Données GA4 autorisées, pas une attribution causale.",["Date","Sessions","Users / Utilisateurs","Views / Vues"],daily.map(item=>{const r=obj(item);return {cells:[text(r.date),num(r.sessions),num(r.activeUsers),num(r.screenPageViews)]};}),[{label:"Sessions",value:num(totals.sessions)},{label:"Users / Utilisateurs",value:num(totals.activeUsers)},{label:"Views / Vues",value:num(totals.screenPageViews)}],{label:"Sessions",points:series(daily,"date","sessions")});
 }
 case "visibility":{
   const rows=Object.entries(obj(d.byMode)).flatMap(([mode,m])=>["visibility","shareOfVoice","sentiment","position"].map(metric=>{const s=obj(obj(m)[metric]);return {cells:[mode,metric,num(s.value),num(s.runCount)]};}));
   return mk(kind,join([d.brandId,obj(d.window).from,obj(d.window).to]),"Sampled metrics per collection mode; no merged trend. / Mesures échantillonnées par mode de collecte ; pas de tendance fusionnée.",["Collection mode / Mode","Metric / Indicateur","Value / Valeur","Sample / Échantillon"],rows);
 }
 }
}
/** Do not alter error results or legacy text. Resource contains no customer data. */
export function attachAppData(name:string,result:unknown){
 const kind=appKind(name),r=obj(result);
 if(!kind||r.isError===true)return result;
 const first=obj(arr(r.content)[0]);if(first.type!=="text"||typeof first.text!=="string")return result;
 try{const data=projectAppData(kind,JSON.parse(first.text));return data?{...r,structuredContent:{gtmApp:data}}:result;}catch{return result;}
}
