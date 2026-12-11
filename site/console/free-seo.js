import { renderFreeBacklinks, renderBacklinkHistory } from "./free-backlinks.js";
import { renderFreePrompts } from "./free-prompts.js";
import { renderRankHistory, renderCompetitorRankHistory, renderTrendHeatmap } from "./free-rank-history.js";
import { renderCompetitorMonitor } from "./free-competitor-monitor.js";
import { renderSiteAuditPro } from "./site-audit-pro.js";
import { el } from "./render.js";
import { LANG } from "./i18n.js";
const L=(fr,en)=>LANG==="fr"?fr:en;
const fields=[["business","Activité","Business"],["goal","Objectif","Goal"],["positioning","Positionnement","Positioning"],["audience","Public cible","Audience"],["writingPreferences","Charte éditoriale","Writing preferences"],["competitors","Domaines concurrents (un par ligne)","Competitor domains (one per line)"],["keyPages","Pages stratégiques (une URL par ligne)","Key pages (one URL per line)"]];
const list=v=>v.split("\n").map(x=>x.trim()).filter(Boolean);
export function renderFreeSeo({api,state}) {
  const root=el("section","free-seo-panel"), memory=el("details","decision-details"), output=el("div"), message=el("p","c-note");
  message.setAttribute("role","status");
  root.append(el("h3","",L("Intelligence SEO sans API payante","SEO intelligence without paid APIs")),
    el("p","c-note",L("À partir des preuves Search Console ou Bing déjà collectées ci-dessous. Les volumes de marché, CPC et difficultés non mesurés restent inconnus.","Uses Search Console or Bing evidence already collected below. Unmeasured market volumes, CPC and difficulty remain unknown.")),memory);
  memory.append(el("summary","",L("Mémoire métier partagée","Shared business memory")));
  const form=el("form","decision-form"), formStatus=el("p","c-note"), inputs={};
  formStatus.setAttribute("role","status"); let revision=0, editable=false;
  for(const [key,fr,en] of fields){const label=el("label","decision-field",L(fr,en)), input=el("textarea");input.rows=2;input.disabled=true;input.maxLength=key==="keyPages"||key==="competitors"?12000:4000;inputs[key]=input;label.append(input);form.append(label);}
  const save=el("button","btn btn-small",L("Enregistrer","Save"));save.type="submit";save.disabled=true;form.append(save,formStatus);memory.append(form);
  function loadMemory(){return api("/decision/growth-memory",{}).then(d=>{revision=d.revision;editable=d.editable;for(const [key] of fields){const val=d.memory[key];inputs[key].value=Array.isArray(val)?val.join("\n"):val;inputs[key].disabled=!d.editable;}save.disabled=!d.editable;}).catch(e=>{formStatus.textContent=e.message;});}
  form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{const data=Object.fromEntries(fields.map(([key])=>[key,["competitors","keyPages"].includes(key)?list(inputs[key].value):inputs[key].value]));const d=await api("/decision/growth-memory/save",{revision,memory:data});revision=d.revision;formStatus.textContent=L("Enregistré","Saved");}catch(err){formStatus.textContent=err.message;}finally{save.disabled=!editable;}};
  let loaded=false;memory.ontoggle=()=>{if(memory.open&&!loaded){loaded=true;void loadMemory();}};
  const source=el("select"), scope=el("select"), seed=el("input"), period=el("select"), search=el("button","btn btn-small",L("Explorer les preuves","Explore evidence"));
  seed.type="search";seed.placeholder=L("Filtrer par sujet","Filter by topic");seed.maxLength=200;
  for(const [v,t] of [["gsc","Google Search Console"],["bing","Bing Webmaster"]]){const o=el("option","",t);o.value=v;source.append(o);}
  function fillScopes(){scope.replaceChildren();const tenant=state.me?.tenant||{};for(const v of (source.value==="gsc"?tenant.gscProperties:tenant.bingSites)||[]){const o=el("option","",v);o.value=v;scope.append(o);}}
  function resetPeriod(){period.replaceChildren(el("option","",L("Dernière période","Latest period")));period.firstChild.value="";} resetPeriod();source.onchange=()=>{fillScopes();resetPeriod();};scope.onchange=resetPeriod;fillScopes();search.type="button";
  for(const [label,control] of [[L("Source","Source"),source],[L("Propriété","Property"),scope],[L("Sujet","Topic"),seed],[L("Période","Period"),period]]){const field=el("label","decision-field",label);field.append(control);root.append(field);}
  root.append(search,message,output);
  search.onclick=async()=>{search.disabled=true;output.replaceChildren();try{
    const d=await api("/decision/free-keywords",{source:source.value,scope:scope.value||undefined,seed:seed.value,period:period.value||undefined});
    message.textContent=d.sourceStatus!=="available"?L("Connectez la source ou collectez les preuves dans cette page, puis relancez.","Connect the source or collect evidence on this page, then retry."):d.period+" · "+d.rows.length+" "+L("requêtes observées (échantillon)","observed queries (sample)");
    resetPeriod();for(const p of d.periods||[]){const o=el("option","",p);o.value=p;period.append(o);}period.value=d.period||"";
    if(d.clusters?.length){const groups=el("details","decision-details");groups.append(el("summary","",L("Groupes lexicaux et pages cibles","Lexical clusters and target pages")+" ("+d.clusters.length+")"));for(const g of d.clusters){groups.append(el("strong","",g.label),el("p","c-note",g.queries.join(" · ")),el("p","c-note",g.pages.join(" · ")||L("Aucune page observée","No observed page")));}output.append(groups);}
    for(const row of d.rows){const item=el("article","free-seo-observation");item.append(el("strong","",row.query),el("p","c-note",L("Meilleure position observée par page : ","Best observed page position: ")+(row.bestObservedPagePosition??"—")));if(row.multiplePages)item.append(el("p","c-note",L("Plusieurs pages : cannibalisation à vérifier, non démontrée.","Multiple pages: review potential cannibalization, not proof.")));for(const o of row.observations)item.append(el("p","c-note",(o.page||"—")+" · "+L("Clics ","Clicks ")+(o.clicks??"—")+" · "+L("Impressions ","Impressions ")+(o.impressions??"—")));output.append(item);}
  }catch(e){message.textContent=e.message;}finally{search.disabled=false;}};
  root.append(renderRankImport(api,state),renderRankHistory(api),renderCompetitorRankHistory(api),renderTrendHeatmap(api),renderCompetitorMonitor({api,state}),renderFreeBacklinks({api,state}),renderBacklinkHistory({api,state}),renderFreePrompts({api,state}),renderSiteAuditPro({api,state}));
  return root;
}

function renderRankImport(api,state){
 const root=el("details","decision-details free-rank-panel"), form=el("form","decision-form"), result=el("div"), status=el("p","c-note");
 root.append(el("summary","",L("Analyse concurrentielle sur relevé importé","Competitor analysis from imported observations")),el("p","c-note",L("Saisissez un relevé autorisé, même date, moteur, marché, langue et appareil. Déclarez les concurrents dans la mémoire projet. Une absence dans l’import ne prouve pas une absence de classement.","Supply an authorised sample for one date, engine, market, language and device. Register competitors in project memory. Absence from the import is not proof of no ranking.")),form,status,result);
 status.setAttribute("role","status");
 const add=(name,input)=>{const label=el("label","decision-field",name);label.append(input);form.append(label);return input;};
 const select=(name,values)=>{const s=el("select");for(const v of values){const o=el("option","",v);o.value=v;s.append(o);}return add(name,s);};
 const date=add(L("Date du relevé","Observation date"),el("input"));date.type="date";date.required=true;
 const engine=select(L("Moteur","Engine"),["google","bing","other"]);
 const market=add(L("Marché / localisation","Market / location"),el("input"));market.required=true;market.maxLength=80;
 const language=add(L("Langue","Language"),el("input"));language.required=true;language.value=LANG;
 const device=select(L("Appareil","Device"),["desktop","mobile"]);
 const depth=add(L("Profondeur du relevé","Sample depth"),el("input"));depth.type="number";depth.min="1";depth.max="100";depth.required=true;
 const input=add(L("Lignes TSV sans en-tête : domaine, requête, URL, position","TSV rows without header: domain, query, URL, position"),el("textarea"));input.rows=5;input.required=true;input.maxLength=500000;
 const consent=add(L("Je suis autorisé à utiliser ces données","I am authorised to use these data"),el("input"));consent.type="checkbox";consent.required=true;
 const run=el("button","btn btn-small",L("Comparer localement","Compare locally"));run.type="submit";form.append(run);
 form.onsubmit=async e=>{e.preventDefault();run.disabled=true;result.replaceChildren();try{
   const rows=input.value.trim().split(/\r?\n/).filter(Boolean).map(line=>{const parts=line.split("\t");if(parts.length!==4)throw new Error(L("Chaque ligne doit avoir quatre colonnes séparées par une tabulation.","Each row must contain four tab-separated columns."));const [domain,query,page,position]=parts;return {domain,query,page,position:Number(position)};});
   const sample={observedOn:date.value,engine:engine.value,market:market.value,language:language.value,device:device.value,depth:Number(depth.value),authorised:consent.checked,rows};
   const d=await api("/decision/free-rank-comparison",sample);
   if(state.me?.role==="tenant-admin"){const save=el("button","btn btn-small",L("Conserver ce relevé","Keep this sample"));save.type="button";save.onclick=async()=>{if(!confirm(L("Conserver ce relevé dans l’espace client ?","Keep this sample in the workspace?")))return;save.disabled=true;try{await api("/decision/free-rank-history/save",{confirmed:true,sample});status.textContent=L("Relevé enregistré.","Sample saved.");}catch(err){status.textContent=err.message;save.disabled=false;}};result.append(save);}
   status.textContent=d.observedOn+" · "+d.importedObservations+" "+L("observations importées · coût API : 0","imported observations · API cost: 0");
   for(const row of d.rows){const box=el("article","free-seo-observation");box.append(el("strong","",row.query),el("p","c-note",row.own?row.own.domain+" #"+row.own.position+" · "+row.own.page:L("Site propre absent de l’échantillon","Own site missing from sample")));for(const rival of row.competitors)box.append(el("p","c-note",rival.domain+" #"+rival.position+" · "+rival.page));if(row.gap==="competitor-ahead")box.append(el("p","c-note",L("Concurrent devant dans le relevé","Competitor ahead in sample")));result.append(box);}
 }catch(err){status.textContent=err.message;}finally{run.disabled=false;}};
 return root;
}
