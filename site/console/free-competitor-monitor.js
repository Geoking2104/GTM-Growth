/** G01.07 — Competitor content/offer change monitoring. One bounded,
 * user-triggered, authorized fetch per run; the competitor's robots.txt is
 * respected for our declared bot; the cadence is user-controlled; alerts are
 * deduplicated before/after diff evidence; a fetch failure is never a change,
 * and no market volume, CPC or difficulty is ever invented. */
import {el} from "./render.js";
import {LANG} from "./i18n.js";
const L=(fr,en)=>LANG==="fr"?fr:en;
export function renderCompetitorMonitor({api,state}){
 const isAdmin=state?.me?.role==="tenant-admin";
 const root=el("details","decision-details free-competitor-monitor-panel"),message=el("p","c-note"),output=el("div");
 const read=el("button","btn btn-small",L("Lire la surveillance","Read monitoring"));
 read.type="button";message.setAttribute("role","status");
 root.append(el("summary","",L("Surveillance des contenus et offres concurrents","Competitor content and offer monitoring")),
  el("p","c-note",L("Vérification ponctuelle, bornée et autorisée d’une page concurrente déclarée : robots.txt respecté pour notre agent déclaré, cadence fixée par l’utilisateur, aucun crawl autonome en arrière-plan. Les alertes ne reposent que sur le contenu observé avant/après.","One bounded, user-triggered, authorized check of a declared competitor page: robots.txt respected for our declared agent, user-controlled cadence, no autonomous background crawling. Alerts rely only on observed before/after content.")),
  read,message,output);
 const kindLabel=(kind)=>kind==="title-changed"?L("titre","title"):kind==="description-changed"?L("description","description"):kind==="heading-changed"?L("titres","headings"):L("offres","offers");
 const evidenceText=(c)=>{
  if(c.kind==="title-changed"||c.kind==="description-changed")return (c.before??"—")+" → "+(c.after??"—");
  return L("ajouté : ","added: ")+((c.added||[]).join(" | ")||"—")+" · "+L("retiré : ","removed: ")+((c.removed||[]).join(" | ")||"—");};
 const checkNow=async(domain,page,button)=>{
  if(!confirm(L("Lancer une vérification unique et autorisée de cette page concurrente ?","Run one single authorized check of this competitor page?")))return;
  button.disabled=true;
  try{
   const d=await api("/decision/free-competitor-monitor/run",{confirmed:true,authorised:true,domain,page});
   if(d.status==="observed"){
    output.append(el("p","c-note",d.page+" · "+L("observé le ","observed ")+d.observedAt+" · http "+d.httpStatus+" · "+L("robots : ","robots: ")+d.robots.status+(d.firstObservation?" · "+L("première observation (référence de base)","first observation (baseline)"):"")+" · "+L("coût tiers : ","third-party cost: ")+d.thirdPartyCostUsd+" $"));
    if(d.changed)for(let i=0;i<d.diff.length;i++)output.append(el("p","c-note",kindLabel(d.diff[i].kind)+L(" : ",": ")+evidenceText(d.diff[i])+(d.alerts?.[i]?" · "+d.alerts[i].occurrences+" "+L("occurrence(s) (alerte dédupliquée)","occurrence(s) (deduplicated alert)"):"")));
    else output.append(el("p","c-note",L("Aucun changement observé (contenu identique au dernier relevé).","No observed change (content identical to the last observation).")));
   }
   else if(d.status==="not-due")output.append(el("p","c-note",L("Déjà vérifiée dans la fenêtre choisie : prochaine éligibilité le ","Already checked within the chosen window: next eligible on ")+d.nextEligibleAt+" ("+L("cadence ","cadence ")+d.cadenceDays+" "+L("jour(s), dernière observation le ","day(s), last observation on ")+d.lastObservedAt+")"));
   else if(d.status==="robots-blocked")output.append(el("p","c-note",L("robots.txt bloque notre agent déclaré : aucun fetch effectué, aucune alerte.","robots.txt blocks our declared agent: no fetch performed, no alert.")));
   else if(d.status==="robots-unreachable")output.append(el("p","c-note",L("robots.txt inaccessible (erreur serveur ou redirection) : aucun fetch effectué, aucune alerte.","robots.txt unreachable (server error or redirect): no fetch performed, no alert.")));
   else output.append(el("p","c-note",L("Échec de récupération","Fetch failure")+" ("+(d.reason??"—")+") : "+L("jamais interprété comme un changement, aucune alerte.","never interpreted as a change, no alert.")));
   if(d.note)output.append(el("p","c-note",d.note));
  }catch(err){output.append(el("p","c-note",err.message));}finally{button.disabled=false;}};
 read.onclick=async()=>{read.disabled=true;output.replaceChildren();
  try{
   const d=await api("/decision/free-competitor-monitor",{});
   if(!d.monitors.length){message.textContent=L("Aucune surveillance configurée. Déclarez un concurrent dans la mémoire projet puis configurez-la ici.","No monitoring configured. Register a competitor in project memory, then configure it here.");return;}
   message.textContent=d.method+" · "+d.monitors.length+" "+L("domaine(s) surveillé(s) · ","monitored domain(s) · ")+d.alertCount+" "+L("alerte(s) dédupliquée(s) · coût tiers : ","deduplicated alert(s) · third-party cost: ")+d.thirdPartyCostUsd+" $";
   if(d.note)output.append(el("p","c-note",d.note));
   for(const m of d.monitors){
    const box=el("article","free-seo-observation");
    box.append(el("strong","",m.domain),el("p","c-note",L("Cadence : ","Cadence: ")+m.cadenceDays+" "+L("jour(s) · mise à jour le ","day(s) · updated on ")+m.updatedAt));
    for(const p of m.pages)box.append(el("p","c-note",p.url+" · "+L("dernière observation : ","last observation: ")+(p.lastObservedAt??"—")+" · http "+(p.httpStatus??"—")+" · "+L("robots : ","robots: ")+(p.robotsStatus??"—")+" · "+(p.due?L("à vérifier","due for a check"):L("prochaine éligibilité le ","next eligible on ")+(p.nextEligibleAt??"—"))));
    if(isAdmin){
     for(const p of m.pages){const run=el("button","btn btn-small",L("Vérifier maintenant","Check now"));run.type="button";run.onclick=()=>checkNow(m.domain,p.url,run);box.append(run);}
     const del=el("button","btn btn-small",L("Supprimer la surveillance","Delete monitoring"));del.type="button";
     del.onclick=async()=>{if(!confirm(L("Supprimer la surveillance de ce domaine ? Les preuves déjà observées restent conservées.","Delete the monitoring for this domain? Already observed evidence is kept.")))return;del.disabled=true;
      try{await api("/decision/free-competitor-monitor/delete",{confirmed:true,domain:m.domain});read.click();}catch(err){message.textContent=err.message;del.disabled=false;}};
     box.append(del);}
    output.append(box);}
   if(d.alerts?.length){
    const groups=el("details","decision-details");
    groups.append(el("summary","",L("Alertes dédupliquées (contenu observé avant/après)","Deduplicated alerts (observed before/after content)")+" ("+d.alerts.length+")"));
    for(const a of d.alerts)groups.append(el("p","c-note",a.domain+" · "+a.page+" · "+kindLabel(a.kind)+L(" : ",": ")+evidenceText(a)+" · "+a.occurrences+" "+L("occurrence(s) · première le ","occurrence(s) · first seen ")+a.firstSeenAt+" · "+L("dernière le ","last seen ")+a.lastSeenAt));
    output.append(groups);}
  }catch(err){message.textContent=err.message;}finally{read.disabled=false;}};
 if(isAdmin){
  const box=el("details","decision-details free-monitor-config"),status=el("p","c-note");
  const domain=el("input");domain.maxLength=253;domain.placeholder=L("Domaine concurrent (déclaré dans la mémoire projet)","Competitor domain (registered in project memory)");
  const cadence=el("input");cadence.type="number";cadence.min="1";cadence.max="90";cadence.value="7";
  const pages=el("textarea");pages.rows=3;pages.maxLength=6144;pages.placeholder=L("Pages https exactes (une URL par ligne, 1 à 3)","Exact https pages (one URL per line, 1 to 3)");
  const save=el("button","btn btn-small",L("Configurer la surveillance","Configure monitoring"));save.type="button";
  box.append(el("summary","",L("Configurer la surveillance (admin)","Configure monitoring (admin)")),el("p","c-note",L("Domaines concurrents déjà déclarés dans la mémoire projet uniquement, pages https exactes sur le domaine, cadence de 1 à 90 jours contrôlée par vous.","Only competitor domains already registered in project memory, exact https pages on the domain, a 1 to 90 day cadence controlled by you.")),domain,cadence,pages,save,status);
  root.append(box);
  save.onclick=async()=>{save.disabled=true;status.textContent="";
   try{
    const d=await api("/decision/free-competitor-monitor/configure",{confirmed:true,domain:domain.value.trim(),cadenceDays:Number(cadence.value),pages:pages.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)});
    status.textContent=L("Surveillance configurée : ","Monitoring configured: ")+d.domain+" · "+d.cadenceDays+" "+L("jour(s) · ","day(s) · ")+d.pages.length+" "+L("page(s).","page(s).");
   }catch(err){status.textContent=err.message;}finally{save.disabled=false;}};}
 return root;
}
