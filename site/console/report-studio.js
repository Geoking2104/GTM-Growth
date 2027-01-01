import {renderAgencyShares} from "./agency-shares.js";
import {renderRecurringReports} from "./recurring-reports.js";
import {el} from "./render.js";
import {LANG} from "./i18n.js";
const L=(fr,en)=>LANG==="fr"?fr:en;
const options=[["keywords","Requêtes SEO","SEO queries"],["ranks","Positions","Rank history"],["audits","Audits techniques","Technical audits"],["geo","Préparation GEO","GEO readiness"],["technical","Santé technique SEO","Technical SEO health"],["competitors","Positions concurrentes","Competitor rankings"],["social","SNS · Réseaux sociaux (28 jours complets)","SNS · Social media (28 complete days)"],["engines","Moteurs IA · Dernier panel","AI engines · Latest panel"]];
export function renderReportStudio({api,state}){
 const root=el("section","app-strip report-studio"),status=el("p","c-note"),out=el("div"),admin=state.me?.role==="tenant-admin";
 status.setAttribute("role","status");root.append(el("h3","","Report Studio"),el("p","c-note",L("Rapports versionnés à partir des preuves locales. Aucune collecte ni publication automatique.","Versioned reports from retained local evidence. No automatic collection or publication.")),status);
 const btn=(label,fn)=>{const b=el("button","btn btn-small",label);b.type="button";b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};return b;};
 const field=(parent,label,input)=>{const f=el("label","decision-field",label);f.append(input);parent.append(f);return input;};
 const input=(parent,label,initial="",type="text")=>{const x=el("input");x.type=type;x.value=initial;return field(parent,label,x);};
 const template=el("select"),report=el("select"),revision=el("select");
 let data={templates:[],reports:[]},selected=null;
 const editor=el("div"),generation=el("div"),history=el("div");
 root.append(editor,generation,history,out);
 field(editor,L("Modèle existant","Existing template"),template);
 const name=input(editor,L("Nom du modèle","Template name")),brand=input(editor,L("Marque blanche (facultatif)","White label name (optional)")),color=input(editor,L("Couleur","Accent"),"#6935dc","color"),language=field(editor,L("Langue","Language"),el("select"));
 for(const value of ["fr","en"]){const o=el("option","",value);o.value=value;language.append(o);}
 language.value=LANG==="fr"?"fr":"en";
 const checks=options.map(([id,fr,en])=>{const c=el("input");c.type="checkbox";c.checked=!["social","engines","competitors"].includes(id);field(editor,L(fr,en),c);return [id,c];});
 function fillTemplate(){const t=data.templates.find(t=>t.id===template.value);name.value=t?.name??"";brand.value=t?.brand?.name??"";color.value=t?.brand?.accentColor??"#6935dc";language.value=t?.language??(LANG==="fr"?"fr":"en");for(const [id,c] of checks)c.checked=t?t.modules.includes(id):!["social","engines","competitors"].includes(id);}
 editor.append(el("p","c-note",L("Les modules SNS, concurrence et IA utilisent les données enregistrées dans cet espace. Toute personne ayant accès à la version verra les indicateurs sélectionnés.","SNS, competitor and AI modules use this workspace’s saved data. Anyone with access to the revision can see the selected metrics.")));
 template.onchange=fillTemplate;
 if(admin)editor.append(btn(L("Enregistrer le modèle","Save template"),async()=>{const t=data.templates.find(t=>t.id===template.value);const saved=await api("/decision/report-studio/template",{id:t?.id,revision:t?.revision??0,template:{name:name.value,language:language.value,modules:checks.filter(([,c])=>c.checked).map(([id])=>id),brand:brand.value.trim()?{name:brand.value.trim(),accentColor:color.value}:null}});await refresh(saved.id);status.textContent=L("Modèle enregistré.","Template saved.");}));
 const title=input(generation,L("Titre du rapport","Report title")),summary=field(generation,L("Synthèse déclarée (facultative)","Declared summary (optional)"),el("textarea"));
 const source=field(generation,L("Source SEO","SEO source"),el("select")),property=field(generation,L("Propriété","Property"),el("select"));
 for(const v of ["gsc","bing"]){const o=el("option","",v);o.value=v;source.append(o);}
 const fillProperties=()=>{property.replaceChildren();for(const v of (source.value==="gsc"?state.me?.tenant?.gscProperties:state.me?.tenant?.bingSites)||[]){const o=el("option","",v);o.value=v;property.append(o);}};source.onchange=fillProperties;fillProperties();
 const audit=field(generation,L("Audit technique vérifié (pour le module santé technique)","Verified technical audit (for technical health module)"),el("select"));
 const fillAudits=async()=>{const old=audit.value;const d=await api("/decision/site-audit/list",{});audit.replaceChildren();const blank=el("option","",L("Sélectionner un audit","Select an audit"));blank.value="";audit.append(blank);for(const j of d.jobs??[]){const o=el("option","",j.start+" · "+j.createdAt+" · "+j.processed+"/"+(j.processed+j.pending));o.value=j.id;audit.append(o);}if((d.jobs??[]).some(j=>j.id===old))audit.value=old;};
 if(admin)generation.append(btn(L("Actualiser les audits","Refresh audits"),fillAudits));
 const actions=field(generation,L("Actions TSV : canal, titre, responsable, début AAAA-MM-JJ, fin, critère de recette (une par ligne)","Action TSV: channel, title, owner, start YYYY-MM-DD, end, acceptance criterion (one per line)"),el("textarea"));actions.rows=4;
 generation.append(el("p","c-note","SEO · GEO · Competitors · AI · CRM · Social · Email · SMS · Analytics"));
 function payload(){const t=data.templates.find(t=>t.id===template.value);if(!t)throw Error(L("Choisissez un modèle.","Choose a template."));const rows=actions.value.split(/\r?\n/).filter(v=>v.trim()).map(line=>{const p=line.split("\t");if(p.length!==6)throw Error(L("Six colonnes TSV requises.","Six TSV columns required."));const [channel,title,owner,start,end,criterion]=p;return {channel,title,owner,start,end,criterion};});return {templateId:t.id,templateRevision:t.revision,title:title.value,summary:summary.value,source:source.value,property:property.value||undefined,auditId:audit.value||undefined,actions:rows,confirmed:true};}
 async function generate(append){if(!confirm(L("Créer un instantané local ?","Create a local snapshot?")))return;const r=append?data.reports.find(x=>x.id===report.value):null;if(append&&!r)throw Error(L("Choisissez un rapport.","Choose a report."));const d=await api("/decision/report-studio/generate",{...payload(),id:r?.id,previous:r?Math.max(...r.revisions.map(v=>v.revision)):0});await refresh(template.value,d.id,d.revision.revision);await read();}
 if(admin)generation.append(btn(L("Créer le rapport","Create report"),()=>generate(false)),btn(L("Nouvelle version du rapport sélectionné","New version of selected report"),()=>generate(true)));
 field(history,L("Rapport","Report"),report);field(history,L("Version","Version"),revision);
 function versions(v){const r=data.reports.find(r=>r.id===report.value);revision.replaceChildren();for(const item of r?.revisions||[]){const o=el("option","",item.revision+" · "+item.createdAt);o.value=String(item.revision);revision.append(o);}revision.value=String(v??r?.revisions.at(-1)?.revision??"");}
 report.onchange=()=>{versions();selected=null;out.replaceChildren();};revision.onchange=()=>{selected=null;out.replaceChildren();};
 async function refresh(tid=template.value,rid=report.value,v){data=await api("/decision/report-studio/list",{});template.replaceChildren();const blank=el("option","",L("Nouveau modèle","New template"));blank.value="";template.append(blank);for(const t of data.templates){const o=el("option","",t.name);o.value=t.id;template.append(o);}template.value=tid||"";fillTemplate();report.replaceChildren();for(const r of data.reports){const o=el("option","",r.revisions.at(-1).title);o.value=r.id;report.append(o);}if(rid&&data.reports.some(r=>r.id===rid))report.value=rid;versions(v);}
 const ref=()=>{if(!report.value||!revision.value)throw Error(L("Choisissez un rapport.","Choose a report."));return {id:report.value,revision:Number(revision.value)};};
 async function read(){selected=await api("/decision/report-studio/read",ref());out.replaceChildren(el("h3","",selected.title),el("p","c-note",selected.createdAt+" · v"+selected.revision),el("p","",selected.summary||"—"));
  for(const s of selected.sections){out.append(el("h4","",s.module+" · "+s.rows.length+"/"+s.totalRows),el("p","c-note",s.scope+" · "+s.status),el("p","c-note",s.note));for(const row of s.rows.slice(0,10))out.append(el("p","c-note",row.join(" · ")));}
  if(selected.actions.length){out.append(el("h4","",L("Plan d’action proposé","Proposed action plan")));for(const a of selected.actions)out.append(el("p","",a.channel+" · "+a.title+" · "+a.owner+" · "+a.start+" — "+a.end+" · "+a.criterion));}
 }
 history.append(btn(L("Lire la version","Read revision"),read));
 history.append(btn(L("Copier les actions pour mon IA","Copy actions for my AI"),async()=>{
  const text=(await api("/decision/report-studio/actions",ref())).text;
  try{await navigator.clipboard.writeText(text);status.textContent=L("Actions copiées.","Actions copied.");}
  catch{const area=el("textarea");area.readOnly=true;area.rows=14;area.value=text;area.setAttribute("aria-label",L("Actions à copier","Actions to copy"));out.replaceChildren(area);area.select();}
 }));
 for(const format of ["html","md","pdf"])history.append(btn(format.toUpperCase(),async()=>{const args={...ref(),format};const d=await api("/decision/report-studio/export",args,format==="pdf"?{binary:true}:{});const blob=format==="pdf"?d:new Blob([d.content],{type:format==="html"?"text/html":"text/markdown"});const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="gtm-growth-report-v"+args.revision+"."+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}));
 if(admin)history.append(btn(L("Supprimer le rapport","Delete report"),async()=>{if(confirm(L("Supprimer toutes les versions ?","Delete all revisions?"))){await api("/decision/report-studio/delete",{id:ref().id,confirmed:true});selected=null;out.replaceChildren();await refresh();}}));
 if(admin)root.append(renderAgencyShares({api,getReportRef:ref}));
 root.append(renderRecurringReports({api}));
 if(!admin){editor.hidden=true;generation.hidden=true;}
 void refresh().catch(e=>{status.textContent=e.message;});if(admin)void fillAudits().catch(()=>{});return root;
}
