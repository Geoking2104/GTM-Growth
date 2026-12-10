const q=id=>document.getElementById(id),status=q("status"),content=q("content"),downloads=q("downloads");
let fr=new URLSearchParams(location.search).get("lang")==="fr",secret=null;
const L=(a,b)=>fr?a:b;
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;}
const match=/^#([a-z0-9-]{1,40})\.([A-Za-z0-9_-]{43})$/.exec(location.hash);
if(match){secret={tenantId:match[1],token:match[2]};history.replaceState(null,"",location.pathname+location.search);}
function unavailable(){secret=null;content.replaceChildren();downloads.replaceChildren();q("title").textContent=L("Rapport indisponible","Report unavailable");q("brand").textContent="GTM Growth";q("tagline").textContent=fr?"Le système d'exploitation de la croissance open-source.":"The open-source Growth Operating System.";q("date").textContent="";status.textContent=L("Lien absent, expiré ou révoqué. Demandez un nouveau lien à votre agence.","Link missing, expired or revoked. Ask your agency for a new link.");}
async function request(format){if(!secret)throw Error("unavailable");const response=await fetch("/api/agency/share/read",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+secret.token},body:JSON.stringify({tenantId:secret.tenantId,format}),cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});if(!response.ok){if(response.status===404)unavailable();throw Error("unavailable");}return format==="pdf"?response.blob():response.json();}
function draw(view){
 // U04.01 — the portal renders the canonical snapshot presentation; the
 // legacy view shape stays readable during a version skew.
 const r=view&&view.snapshot?view.snapshot:view;
 fr=(r.locale||(r.language==="fr"?"fr":"en"))==="fr";
 document.documentElement.lang=fr?"fr":"en";
 q("brand").textContent=r.branding?.name||r.brand?.name||"GTM Growth";
 // U04.05 — the house tagline mirrors defaultBrand() in
 // src/report-access/brand.ts; an agency brand shows only its own fields.
 q("tagline").textContent=r.branding?.tagline||(fr?"Le système d'exploitation de la croissance open-source.":"The open-source Growth Operating System.");
 q("title").textContent=r.title;
 q("date").textContent="v"+r.revision+" · "+r.createdAt+(r.contentDigest?" · digest "+String(r.contentDigest).slice(0,12):"");status.textContent=L("Rapport partagé en lecture seule. La date de chaque observation figure dans le rapport.","Shared read-only report. Observation dates are included in the report.");content.replaceChildren();downloads.replaceChildren();
 // U04.04 — paginated contents: the snapshot's own table of contents
 // navigates the rendered sections; the channel Gantt lives in the HTML and
 // PDF exports, so its entry stays out of the portal navigation.
 const contents=r.contents;
 if(contents&&contents.entries){const nav=el("nav");nav.className="toc";nav.append(el("h2",L("Sommaire","Contents")));const ol=el("ol");for(const entry of contents.entries){if(entry.id==="gantt")continue;const li=el("li");const a=el("a",entry.label);a.href="#"+entry.id;li.append(a);ol.append(li);}nav.append(ol);content.append(nav);}
 const summary=el("section");summary.id="summary";summary.append(el("h2",L("Synthèse déclarée","Declared summary")),el("p",r.summary||"—"));
 // U04.02 — the executive first page leads, so the reader identifies the
 // main action without the specialist detail. Values come pre-localized
 // from the canonical snapshot; only the section labels use the portal L().
 if(r.executive){
  const e=r.executive,section=el("section");section.className="exec";section.id="executive";
  section.append(el("h2",e.title));
  section.append(e.mainAction?el("p",L("Action principale","Main action")+" : "+e.mainAction.channel+" · "+e.mainAction.title+" · "+e.mainAction.owner+" · "+e.mainAction.start+" — "+e.mainAction.end):el("p",e.mainActionNote));
  if(e.priorities.length){const ol=el("ol");for(const p of e.priorities)ol.append(el("li",p.channel+" · "+p.title+" · "+p.owner+" · "+p.start+" — "+p.end));section.append(el("h3",L("Trois priorités","Top three priorities")),ol);}else section.append(el("p",e.prioritiesNote));
  if(e.corrections.length){const ul=el("ul");for(const c of e.corrections)ul.append(el("li",c.control+" · "+c.occurrences+" · "+c.failures+" / "+c.unknowns+(c.action?" · "+c.action:"")));section.append(el("h3",L("Correctifs groupés","Grouped corrections")),ul);}else section.append(el("p",e.correctionsNote));
  const g=e.geoControls,cats=el("ul");for(const c of g.categories)cats.append(el("li",c.id+" · "+c.controls+" · "+c.points));section.append(el("h3",L("Contrôles GEO","GEO controls")),el("p",g.totalControls+" · "+g.totalPoints+" · "+L("mesurés","measured")+" "+g.evidencedControls+" / "+L("inconnus","unknown")+" "+g.unknownControls),cats,el("p",g.note),el("p",g.unlock));
  // U04.03 — evidence coverage and compliance stay separate, each with its
  // explicit denominator; a null percentage renders as unknown, never 0/100.
  if(e.evidence){
   const ul=el("ul");
   for(const s of e.evidence.sources){
    const li=el("li");
    if(s.status==="computed"){
      const coverage=s.coveragePercent===null?L("inconnue (dénominateur nul)","unknown (zero denominator)"):s.coveragePercent+" % ("+s.measured+"/"+s.applicable+" "+L("mesurés","measured")+")";
      const compliance=s.compliancePercent===null?L("inconnue (aucun contrôle avec preuve)","unknown (no evidenced control)"):s.compliancePercent+" % ("+s.pass+"/"+s.measured+" "+L("réussis","passing")+")";
      li.textContent=s.label+" — "+L("Couverture des preuves","Evidence coverage")+": "+coverage+" · "+L("Conformité (contrôles avec preuve)","Compliance (evidenced controls)")+": "+compliance+" · "+L("Inconnus","Unknown")+": "+s.unknown+" · N/A: "+s.notApplicable;
    }else li.textContent=s.label+" — "+s.note;
    ul.append(li);
   }
   section.append(el("h3",L("Couverture des preuves et conformité","Evidence coverage and compliance")),ul,el("p",e.evidence.note));
  }
  if(e.missingSources.length){const ul=el("ul");for(const m of e.missingSources)ul.append(el("li",m.module+" — "+m.missing+" "+m.unlocks));section.append(el("h3",L("Sources manquantes","Missing sources")),ul);}
  content.append(section);
 }
 content.append(summary);
 const names={keywords:L("Requêtes SEO","SEO queries"),ranks:L("Historique des positions","Rank history"),audits:L("Audits techniques","Technical audits"),geo:L("Préparation GEO","GEO readiness"),technical:L("Santé technique SEO","Technical SEO health")};
 for(const s of (r.findings||r.sections||[])){const section=el("section"),wrap=el("div");section.id="findings."+s.module;wrap.className="tablewrap";section.append(el("h2",names[s.module]||s.module),el("p",s.scope+" · "+s.status+" · "+s.rows.length+"/"+s.totalRows),el("p",s.note));const table=el("table"),head=el("thead"),tr=el("tr");for(const col of s.columns){const th=el("th",col);th.scope="col";tr.append(th);}head.append(tr);table.append(head);const body=el("tbody");for(const row of s.rows){const tr=el("tr");for(const cell of row)tr.append(el("td",cell));body.append(tr);}table.append(body);wrap.append(table);section.append(wrap);content.append(section);}
 // U04.04 — grouped workstreams, measurement plan, retained evidence and
 // competitive context come pre-localized from the snapshot contents; a
 // legacy view without contents keeps the flat declared plan.
 if(contents&&contents.entries){
  const find=id=>contents.entries.find(x=>x.id===id);
  const plan=el("section");plan.id="workstreams";plan.append(el("h2",find("workstreams")?find("workstreams").label:L("Plan d’action proposé","Proposed action plan")));
  if(contents.workstreams.length){for(const g of contents.workstreams){plan.append(el("h3",g.channel),el("p",L("Propriétaires : ","Owners: ")+g.owners.join(", ")+" · "+g.actions.length+" action(s) · "+g.firstStart+" — "+g.lastEnd));const ul=el("ul");for(const a of g.actions)ul.append(el("li",a.channel+" · "+a.title+" · "+a.owner+" · "+a.start+" — "+a.end+" · "+a.criterion));plan.append(ul);}}
  else plan.append(el("p",L("Aucun chantier déclaré dans cette révision.","No declared workstream in this revision.")));
  content.append(plan);
  const meas=el("section");meas.id="measurement";meas.append(el("h2",find("measurement")?find("measurement").label:L("Plan de mesure","Measurement plan")));
  if(contents.measurement.entries.length){const ul=el("ul");for(const m of contents.measurement.entries)ul.append(el("li",m.title+" · "+L("Propriétaire : ","Owner: ")+m.owner+" · "+m.start+" — "+m.end+" · "+L("Critère de mesure : ","Measurement criterion: ")+m.criterion));meas.append(ul);}else meas.append(el("p",L("Aucune mesure déclarée dans cette révision.","No declared measurement in this revision.")));
  meas.append(el("p",contents.measurement.note));content.append(meas);
  const ev=el("section");ev.id="evidence";ev.append(el("h2",find("evidence")?find("evidence").label:L("Preuves","Evidence")));
  const eul=el("ul");for(const entry of contents.evidence.entries){const li=el("li");li.textContent=(names[entry.module]||entry.module)+" — "+(entry.status==="audit-referenced"?(fr?"audit statique retenu : ":"retained static audit: ")+entry.audit.method+" · "+entry.audit.start+" · "+entry.audit.id:entry.note);eul.append(li);}
  ev.append(eul,el("p",contents.evidence.screenshotNote),el("p",contents.evidence.note));content.append(ev);
  const comp=el("section");comp.id="competitive";comp.append(el("h2",find("competitive")?find("competitive").label:L("Contexte concurrentiel","Competitive context")),el("p",L("Statut : non mesuré","Status: not measured")),el("p",contents.competitive.note),el("p",contents.competitive.unlock));content.append(comp);
 }else{
  const plan=el("section");plan.append(el("h2",L("Plan d’action proposé","Proposed action plan")));for(const a of (r.actionPlan||r.actions||[])){const row=el("div");row.className="action";row.append(el("strong",a.channel+" · "+a.title),el("p",a.owner+" · "+a.start+" — "+a.end+" · "+a.criterion));plan.append(row);}content.append(plan);
 }
 for(const format of ["html","md","pdf"]){const b=el("button",format.toUpperCase());b.type="button";b.onclick=async()=>{b.disabled=true;try{const d=await request(format),blob=format==="pdf"?d:new Blob([d.content],{type:format==="html"?"text/html":"text/markdown"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="gtm-growth-report-v"+r.revision+"."+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{if(secret)status.textContent=L("Téléchargement indisponible. Réessayez.","Download unavailable. Retry.");}finally{b.disabled=false;}};downloads.append(b);}
 const refresh=el("button",L("Vérifier l’accès","Check access"));refresh.type="button";refresh.onclick=()=>load();downloads.append(refresh);
}
async function load(){try{draw(await request("view"));}catch{if(secret)status.textContent=L("Lecture indisponible. Rouvrez le lien pour réessayer.","Read unavailable. Reopen the link to retry.");else unavailable();}}
if(secret)void load();else unavailable();
