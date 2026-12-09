import {el} from "./render.js";
import {LANG} from "./i18n.js";
const L=(fr,en)=>LANG==="fr"?fr:en;
export function renderFreePrompts({api,state}){
 const root=el("details","decision-details free-prompt-panel"),form=el("form","decision-form"),message=el("p","c-note"),out=el("div");
 root.append(el("summary","",L("AI Prompt Explorer · local","AI Prompt Explorer · local")),el("p","c-note",L("Questions proposées à partir de sujets et de requêtes observées. Ce sont des hypothèses, pas des volumes de recherche IA. Aucun appel de modèle externe.","Questions suggested from topics and observed search queries. These are hypotheses, not AI search volumes. No external model call.")),form,message,out);
 message.setAttribute("role","status");
 const seed=el("textarea");seed.rows=3;seed.maxLength=4000;
 const label=el("label","decision-field",L("Sujets (un par ligne, facultatif)","Topics (one per line, optional)"));label.append(seed);form.append(label);
 const brand=el("select"),blank=el("option","",L("Sans marque sélectionnée","No brand selected"));blank.value="";brand.append(blank);const field=el("label","decision-field",L("Marque du tracker natif","Native tracker brand"));field.append(brand);form.append(field);
 const run=el("button","btn btn-small",L("Proposer des questions","Suggest questions"));run.type="submit";form.append(run);
 form.onsubmit=async e=>{e.preventDefault();run.disabled=true;out.replaceChildren();try{
   const brandId=brand.value;
   const result=await api("/decision/free-prompts",{language:LANG==="fr"?"fr":"en",brandId:brandId||undefined,seeds:seed.value.split("\n").map(v=>v.trim()).filter(Boolean)});
   brand.replaceChildren(blank);for(const b of result.brands){const option=el("option","",b.name);option.value=b.id;brand.append(option);}brand.value=brandId;
   message.textContent=result.candidates.length+" "+L("hypothèses locales · coût API : 0","local hypotheses · API cost: 0");
   for(const row of result.candidates){const item=el("article","free-seo-observation");item.append(el("strong","",row.text),el("p","c-note",row.stage+" · "+(row.source==="search-query"?L("Requête SEO observée, question hypothétique","Observed SEO query, hypothetical question"):L("Sujet utilisateur","User topic"))));
     if(row.tracked)item.append(el("p","c-note",L("Déjà dans le tracker","Already in tracker")));
     else if(state.me?.role==="tenant-admin"){const save=el("button","btn btn-small",L("Enregistrer comme brouillon inactif","Save as inactive draft"));save.type="button";save.onclick=async()=>{if(!brand.value){message.textContent=L("Sélectionnez une marque existante.","Select an existing brand.");return;}if(!confirm(L("Enregistrer sans moteur ni collecte ?","Save without engines or collection?")))return;save.disabled=true;try{const d=await api("/decision/free-prompts/draft",{brandId:brand.value,language:LANG==="fr"?"fr":"en",text:row.text,confirmed:true});item.append(el("p","c-note",d.reused?L("Déjà enregistré, inchangé.","Already saved, unchanged."):L("Brouillon enregistré, aucune collecte.","Draft saved, no collection.")));}catch(err){message.textContent=err.message;save.disabled=false;}};item.append(save);}
     out.append(item);
   }
 }catch(err){message.textContent=err.message;}finally{run.disabled=false;}};
 return root;
}
