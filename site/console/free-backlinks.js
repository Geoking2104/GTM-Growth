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
   if(state.me?.role==="tenant-admin"){const keep=el("button","btn btn-small",L("Conserver cet échantillon","Keep this sample"));keep.type="button";keep.onclick=async()=>{if(!confirm(L("Conserver cet échantillon dans l’espace client ?","Keep this sample in the workspace?")))return;keep.disabled=true;try{await api("/decision/free-backlink-history/save",{confirmed:true,sample});keep.replaceWith(el("p","c-note",L("Échantillon conservé dans l’historique.","Sample kept in history.")));}catch(err){message.textContent=err.message;keep.disabled=false;}};message.after(keep);}
   out.append(el("p","c-note",L("Hôtes référents observés : ","Observed referring hosts: ")+d.ownReferringHosts+" · "+L("Paires d’URL observées : ","Observed URL pairs: ")+d.ownPageLinkPairs),el("h4","",L("Prospects à vérifier","Prospects to review")));
   for(const p of d.prospects){const box=el("article","free-seo-observation");box.append(el("strong","",p.domain),el("p","c-note",L("Liens vers : ","Links to: ")+p.competitors.join(", ")),el("p","c-note",L("Aucun lien vers votre site dans cet échantillon (pas une preuve d’absence).","No link to your site in this sample (not proof of absence).")));for(const proof of p.evidence)box.append(el("p","c-note",(proof.sourceUrl||proof.from)+" → "+(proof.targetUrl||proof.to)));
     if(state.me?.role==="tenant-admin"){const add=el("button","btn btn-small",L("Créer une fiche prospect CRM","Create CRM prospect record"));add.type="button";add.onclick=async()=>{if(!confirm(L("Créer uniquement une fiche locale, sans prise de contact ?","Create a local record only, without contacting anyone?")))return;add.disabled=true;try{const r=await api("/decision/free-backlinks/prospect",{sample,domain:p.domain,confirmed:true});box.append(el("p","c-note",L("Fiche créée : ","Record created: ")+r.profileId));}catch(err){message.textContent=err.message;add.disabled=false;}};box.append(add);}out.append(box);}
   if(!d.prospects.length)out.append(el("p","c-note",L("Aucun prospect identifié dans ce relevé.","No prospect identified in this sample.")));
 }catch(err){message.textContent=err.message;}finally{run.disabled=false;}};
 return root;
}
/** G01.05 — Backlink history, bounded authorized verification, gap analysis
 * and CRM prospect drafts over the saved authorized samples. A host-graph
 * edge is never shown as a confirmed editorial link: only a bounded
 * verification recorded on an observed URL pair confirms one, and CRM
 * drafts stay local records with no automated outreach. */
export function renderBacklinkHistory({api,state}){
 const root=el("details","decision-details free-backlink-history-panel"),message=el("p","c-note"),out=el("div");
 const source=el("select");
 for(const [v,t] of [["",L("Toutes méthodes","Any method")],["tenant-export",L("Export autorisé","Authorised export")],["common-crawl-graph","Common Crawl Web Graph"]]){const opt=el("option","",t);opt.value=v;source.append(opt);}
 const host=el("input");host.size=24;host.placeholder=L("Hôte référent","Referring host");
 const read=el("button","btn btn-small",L("Lire l’historique","Read history"));read.type="button";
 message.setAttribute("role","status");
 root.append(el("summary","",L("Historique des backlinks, vérifications et écarts (échantillons conservés)","Backlink history, verifications and gaps (saved samples)")),
  el("p","c-note",L("Comparaison uniquement entre échantillons de même méthode (export autorisé ou graphe Common Crawl). Une arête de graphe d’hôtes n’est pas un lien éditorial confirmé : seule une vérification bornée enregistrée sur une paire d’URL observée confirme un lien. Un hôte absent n’est pas une preuve d’absence.","Comparison only between samples of the same method (authorised export or Common Crawl graph). A host-graph edge is not a confirmed editorial link: only a bounded verification recorded on an observed URL pair confirms one. An absent host is not proof of absence.")),
  source,host,read,message,out);
 const kindLabel=(k)=>k==="confirmed-editorial"?L("lien éditorial confirmé (vérification bornée)","confirmed editorial link (bounded verification)"):k==="page-evidence"?L("paire d’URL (preuve page)","URL pair (page evidence)"):k==="host-graph-edge"?L("arête de graphe d’hôtes","host-graph edge"):L("absent de l’échantillon","absent from sample");
 read.onclick=async()=>{read.disabled=true;out.replaceChildren();try{
   const body={};if(source.value)body.source=source.value;if(host.value.trim())body.host=host.value.trim();
   const d=await api("/decision/free-backlink-history",body);
   message.textContent=d.matchedCohorts+" "+L("cohorte(s) de méthode appariée(s)","matched method cohort(s)")+" · "+d.verifications.length+" "+L("vérification(s) enregistrée(s)","recorded verification(s)");
   out.append(el("p","c-note",d.note));
   for(const c of d.cohorts){
     const box=el("article","free-seo-observation");
     box.append(el("h4","",L("Méthode : ","Method: ")+c.source+" · "+c.snapshots+" "+L("échantillon(s) : ","sample(s): ")+c.dates.map(x=>x.date+" ("+x.uniqueEdges+")").join(" · ")));
     box.append(el("p","c-note",c.snapshots+" "+L("échantillon(s) · méthode","sample(s) · method")+" "+d.method+" · "+L("import locataire · arêtes soumises uniquement","tenant import · submitted edges only")+" · "+L("coût tiers : ","third-party cost: ")+d.thirdPartyCostUsd+" $"));
     for(const h of c.hosts){
       const item=el("div","free-seo-observation");
       item.append(el("strong","",h.host),el("p","c-note",(h.linksToOwn?L("Liens vers le site propre observés","Own-directed links observed"):L("Aucun lien vers le site propre dans les échantillons (pas une preuve d’absence)","No own-directed link in the samples (not proof of absence)"))+(h.competitors.length?" · "+L("liens vers : ","links to: ")+h.competitors.join(", "):"")));
       item.append(el("p","c-note",h.points.map(p=>p.date+": "+(p.ownEdges?p.ownEdges+"× "+kindLabel(p.kind):p.rivalEdges?L("liens concurrents uniquement","rival-directed links only"):kindLabel(null))).join(" · ")));
       if(state.me?.role==="tenant-admin"){
         const seen=new Set();
         for(const p of h.points)for(const pair of p.pairs){
           const key=pair.sourceUrl+" "+pair.targetUrl;if(seen.has(key))continue;seen.add(key);if(pair.confirmed)continue;
           const verify=el("button","btn btn-small",L("Confirmer le lien éditorial (vérification bornée)","Confirm editorial link (bounded verification)"));verify.type="button";
           verify.onclick=async()=>{if(!confirm(L("Confirmez avoir vérifié vous-même cette paire d’URL lors d’une consultation autorisée et bornée ? Aucune vérification automatisée.","Confirm you checked this URL pair yourself during an authorized, bounded visit? No automated verification.")))return;verify.disabled=true;try{await api("/decision/free-backlink-history/verify",{confirmed:true,sampleId:pair.sampleId,sourceUrl:pair.sourceUrl,targetUrl:pair.targetUrl});verify.replaceWith(el("p","c-note",L("Lien confirmé (vérification bornée enregistrée).","Link confirmed (bounded verification recorded).")));}catch(err){message.textContent=err.message;verify.disabled=false;}};
           item.append(verify);
         }
       }
       box.append(item);
     }
     box.append(el("h4","",L("Écarts à vérifier (prospects)","Gaps to review (prospects)")+" ("+c.gapCount+")"));
     for(const g of c.gaps){
       const item=el("div","free-seo-observation");
       item.append(el("strong","",g.domain),el("p","c-note",L("Liens vers : ","Links to: ")+g.competitors.join(", ")+" · "+g.firstSeen+" → "+g.lastSeen+" · "+g.samples+" "+L("échantillon(s)","sample(s)")));
       for(const proof of g.evidence)item.append(el("p","c-note",(proof.sourceUrl||proof.from)+" → "+(proof.targetUrl||proof.to)));
       if(state.me?.role==="tenant-admin"){
         const draft=el("button","btn btn-small",L("Créer un brouillon prospect CRM","Create CRM prospect draft"));draft.type="button";
         draft.onclick=async()=>{if(!confirm(L("Créer uniquement un brouillon local, sans prise de contact ?","Create a local draft only, without contacting anyone?")))return;draft.disabled=true;try{const r=await api("/decision/free-backlink-history/prospect-draft",{confirmed:true,domain:g.domain});draft.replaceWith(el("p","c-note",L("Brouillon créé : ","Draft created: ")+r.draftId));}catch(err){message.textContent=err.message;draft.disabled=false;}};
         item.append(draft);
       }
       box.append(item);
     }
     out.append(box);
   }
   if(d.drafts.length){const list=el("article","free-seo-observation");list.append(el("h4","",L("Brouillons prospect CRM (locaux, sans prospection automatisée)","CRM prospect drafts (local, no automated outreach)")));for(const dr of d.drafts)list.append(el("p","c-note",dr.domain+" · "+dr.status+(dr.profileId?" · CRM: "+dr.profileId:"")+" · "+dr.rationale));out.append(list);}
   if(!d.cohorts.length)message.textContent=L("Aucun échantillon conservé comparable pour ces filtres.","No comparable saved sample for these filters.");
 }catch(err){message.textContent=err.message;}finally{read.disabled=false;}};
 return root;
}
