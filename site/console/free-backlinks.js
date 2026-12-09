import {el} from "./render.js";
import {LANG} from "./i18n.js";
const L=(fr,en)=>LANG==="fr"?fr:en;
export function renderFreeBacklinks({api,state}){
 const root=el("details","free-backlinks-panel decision-details"),form=el("form","decision-form"),message=el("p","c-note"),out=el("div");
 root.append(el("summary","",L("Backlinks & prospection sans API payante","Backlinks & prospecting without paid APIs")),el("p","c-note",L("Importez un échantillon autorisé de liens. Les concurrents doivent être enregistrés dans la mémoire projet. Une arête Common Crawl n’est pas nécessairement un lien éditorial.","Import an authorised link sample. Competitors must be registered in project memory. A Common Crawl edge is not necessarily an editorial link.")),form,message,out);
 message.setAttribute("role","status");
 const add=(name,input)=>{const label=el("label","decision-field",name);label.append(input);form.append(label);return input;};
 const source=el("select");for(const [v,t] of [["tenant-export",L("Export autorisé","Authorised export")],["common-crawl-graph","Common Crawl Web Graph"]]){const opt=el("option","",t);opt.value=v;source.append(opt);}add(L("Source","Source"),source);
 const day=add(L("Date de l’observation / publication","Observation / release date"),el("input"));day.type="date";day.required=true;
 const reference=add(L("Référence du fichier ou du graphe","File or graph reference"),el("input"));reference.required=true;reference.maxLength=200;
 const rows=add(L("TSV sans en-tête : hôte source, hôte cible, URL source, URL cible, ancre, rel (4 dernières facultatives)","Headerless TSV: source host, target host, source URL, target URL, anchor, rel (last 4 optional)"),el("textarea"));rows.rows=6;rows.required=true;rows.maxLength=500000;
 const consent=add(L("Je suis autorisé à utiliser ces données","I am authorised to use these data"),el("input"));consent.type="checkbox";consent.required=true;
 const run=el("button","btn btn-small",L("Analyser les liens","Analyse links"));run.type="submit";form.append(run);
 form.onsubmit=async e=>{e.preventDefault();run.disabled=true;out.replaceChildren();try{
   const edges=rows.value.split(/\r?\n/).filter(v=>v.trim()).map(line=>{const p=line.split("\t");if(p.length<2||p.length>6)throw Error(L("TSV invalide","Invalid TSV"));return {from:p[0],to:p[1],sourceUrl:p[2]||undefined,targetUrl:p[3]||undefined,anchor:p[4]||undefined,rel:p[5]||undefined};});
   const sample={observedOn:day.value,source:source.value,reference:reference.value,authorised:consent.checked,edges};
   const d=await api("/decision/free-backlinks",sample);
   message.textContent=d.reference+" · "+d.observedOn+" · "+d.uniqueEdges+" "+L("arêtes uniques dans l’échantillon","unique edges in sample");
   out.append(el("p","c-note",L("Hôtes référents observés : ","Observed referring hosts: ")+d.ownReferringHosts+" · "+L("Paires d’URL observées : ","Observed URL pairs: ")+d.ownPageLinkPairs),el("h4","",L("Prospects à vérifier","Prospects to review")));
   for(const p of d.prospects){const box=el("article","free-seo-observation");box.append(el("strong","",p.domain),el("p","c-note",L("Liens vers : ","Links to: ")+p.competitors.join(", ")),el("p","c-note",L("Aucun lien vers votre site dans cet échantillon (pas une preuve d’absence).","No link to your site in this sample (not proof of absence).")));for(const proof of p.evidence)box.append(el("p","c-note",(proof.sourceUrl||proof.from)+" → "+(proof.targetUrl||proof.to)));
     if(state.me?.role==="tenant-admin"){const add=el("button","btn btn-small",L("Créer une fiche prospect CRM","Create CRM prospect record"));add.type="button";add.onclick=async()=>{if(!confirm(L("Créer uniquement une fiche locale, sans prise de contact ?","Create a local record only, without contacting anyone?")))return;add.disabled=true;try{const r=await api("/decision/free-backlinks/prospect",{sample,domain:p.domain,confirmed:true});box.append(el("p","c-note",L("Fiche créée : ","Record created: ")+r.profileId));}catch(err){message.textContent=err.message;add.disabled=false;}};box.append(add);}out.append(box);}
   if(!d.prospects.length)out.append(el("p","c-note",L("Aucun prospect identifié dans ce relevé.","No prospect identified in this sample.")));
 }catch(err){message.textContent=err.message;}finally{run.disabled=false;}};
 return root;
}
