import { el } from "./render.js";
import { LANG } from "./i18n.js";
const L=(fr,en)=>LANG==="fr"?fr:en;
const fields=[["business","Activité","Business"],["goal","Objectif","Goal"],["positioning","Positionnement","Positioning"],["audience","Public cible","Audience"],["writingPreferences","Charte éditoriale","Writing preferences"],["competitors","Domaines concurrents (un par ligne)","Competitor domains (one per line)"],["keyPages","Pages stratégiques (une URL par ligne)","Key pages (one URL per line)"]];
const list=v=>v.split("\n").map(x=>x.trim()).filter(Boolean);
export function renderFreeSeo({api,state}) {
  const root=el("section","decision-flow"), memory=el("details","decision-details"), output=el("div"), message=el("p","c-note");
  message.setAttribute("role","status");
  root.append(el("h3","",L("Intelligence SEO sans API payante","SEO intelligence without paid APIs")),
    el("p","c-note",L("À partir des preuves Search Console ou Bing déjà collectées ci-dessous. Les volumes de marché, CPC et difficultés non mesurés restent inconnus.","Uses Search Console or Bing evidence already collected below. Unmeasured market volumes, CPC and difficulty remain unknown.")),memory);
  memory.append(el("summary","",L("Mémoire métier partagée","Shared business memory")));
  const form=el("form","decision-form"), formStatus=el("p","c-note"), inputs={};
  formStatus.setAttribute("role","status"); let revision=0;
  for(const [key,fr,en] of fields){const label=el("label","decision-field",L(fr,en)), input=el("textarea");input.rows=2;input.disabled=true;input.maxLength=key==="keyPages"||key==="competitors"?12000:4000;inputs[key]=input;label.append(input);form.append(label);}
  const save=el("button","btn btn-small",L("Enregistrer","Save"));save.type="submit";save.disabled=true;form.append(save,formStatus);memory.append(form);
  function loadMemory(){return api("/decision/growth-memory",{}).then(d=>{revision=d.revision;for(const [key] of fields){const val=d.memory[key];inputs[key].value=Array.isArray(val)?val.join("\n"):val;inputs[key].disabled=!d.editable;}save.disabled=!d.editable;}).catch(e=>{formStatus.textContent=e.message;});}
  form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{const data=Object.fromEntries(fields.map(([key])=>[key,["competitors","keyPages"].includes(key)?list(inputs[key].value):inputs[key].value]));const d=await api("/decision/growth-memory/save",{revision,memory:data});revision=d.revision;formStatus.textContent=L("Enregistré","Saved");}catch(err){formStatus.textContent=err.message;}finally{save.disabled=false;}};
  let loaded=false;memory.ontoggle=()=>{if(memory.open&&!loaded){loaded=true;void loadMemory();}};
  const source=el("select"), scope=el("select"), seed=el("input"), search=el("button","btn btn-small",L("Explorer les preuves","Explore evidence"));
  seed.type="search";seed.placeholder=L("Filtrer par sujet","Filter by topic");seed.maxLength=200;
  for(const [v,t] of [["gsc","Google Search Console"],["bing","Bing Webmaster"]]){const o=el("option","",t);o.value=v;source.append(o);}
  function fillScopes(){scope.replaceChildren();const tenant=state.me?.tenant||{};for(const v of (source.value==="gsc"?tenant.gscProperties:tenant.bingSites)||[]){const o=el("option","",v);o.value=v;scope.append(o);}}
  source.onchange=fillScopes;fillScopes();search.type="button";
  for(const [label,control] of [[L("Source","Source"),source],[L("Propriété","Property"),scope],[L("Sujet","Topic"),seed]]){const field=el("label","decision-field",label);field.append(control);root.append(field);}
  root.append(search,message,output);
  search.onclick=async()=>{search.disabled=true;output.replaceChildren();try{
    const d=await api("/decision/free-keywords",{source:source.value,scope:scope.value||undefined,seed:seed.value});
    message.textContent=d.sourceStatus!=="available"?L("Connectez la source ou collectez les preuves dans cette page, puis relancez.","Connect the source or collect evidence on this page, then retry."):d.period+" · "+d.rows.length+" "+L("requêtes observées (échantillon)","observed queries (sample)");
    for(const row of d.rows){const item=el("article","decision-observation");item.append(el("strong","",row.query),el("p","c-note",L("Meilleure position observée par page : ","Best observed page position: ")+(row.bestObservedPagePosition??"—")));if(row.multiplePages)item.append(el("p","c-note",L("Plusieurs pages : cannibalisation à vérifier, non démontrée.","Multiple pages: review potential cannibalization, not proof.")));for(const o of row.observations)item.append(el("p","c-note",(o.page||"—")+" · "+L("Clics ","Clicks ")+(o.clicks??"—")+" · "+L("Impressions ","Impressions ")+(o.impressions??"—")));output.append(item);}
  }catch(e){message.textContent=e.message;}finally{search.disabled=false;}};
  return root;
}
