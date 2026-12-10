/** U04.01 — Every export renders the canonical immutable ReportSnapshot
 * (src/report/snapshot.ts): the same findings, figures, action plan, locale,
 * revision and references land in the HTML, the PDF and the Markdown, and
 * each export carries the snapshot digest so any two renderings of one
 * revision can be compared. Nothing is recomputed here. U04.02 — every
 * export leads with the snapshot's executive first page (main action, top
 * three priorities, grouped corrections, GEO control statuses, missing
 * sources), before the specialist detail. U04.03 — that page also shows
 * evidence coverage and compliance as separate figures with explicit
 * denominators and unknown/N/A counts; a null percentage renders as
 * unknown, never as 0 or 100. */
import PDFDocument from "pdfkit";
import { readableOn } from "../report-access/brand.js";
import type { ExecutivePage } from "./executive.js";
import type { ExecutivePriority } from "./executive.js";
import type { ReportSnapshot } from "./snapshot.js";

const escape=(s:unknown)=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const md=(s:unknown)=>String(s??"").replace(/[\r\n]/g," ").replace(/[\\|<>&*_#\[\]~]/g,"\\$&");
const names={keywords:["Requêtes SEO","SEO queries"],ranks:["Positions","Rank history"],audits:["Audits techniques","Technical audits"],geo:["Préparation GEO","GEO readiness"],technical:["Santé technique SEO","Technical SEO health"]};
const labels=(s:ReportSnapshot)=>{const fr=s.locale==="fr";return {fr,L:(a:string,b:string)=>fr?a:b};};
const gantt=(s:ReportSnapshot)=>{if(!s.actionPlan.length)return[];const dates=s.actionPlan.flatMap(a=>[Date.parse(a.start),Date.parse(a.end)]),min=Math.min(...dates),max=Math.max(...dates)+86400000;return s.actionPlan.map(a=>({a,left:100*(Date.parse(a.start)-min)/(max-min),width:100*(Date.parse(a.end)+86400000-Date.parse(a.start))/(max-min)}));};
/** The identity line every export carries: revision, creation time and the
 * snapshot digest — the cross-surface comparison anchor (U04.01). */
const identity=(s:ReportSnapshot)=>({revision:s.revision,createdAt:s.createdAt,digest:s.contentDigest.slice(0,12)});
/** U04.02 — executive first page lines, shared by every export. Plain text
 * only: the Markdown export must never add a pipe line outside the findings
 * tables, because fixtures parse those back into the snapshot rows. */
const priorityLine=(p:ExecutivePriority)=>p.channel+" · "+p.title+" · "+p.owner+" · "+p.start+" — "+p.end+" · "+p.criterion;
const correctionLine=(c:ExecutivePage["corrections"][number],fr:boolean)=>{const L=(a:string,b:string)=>fr?a:b;return c.control+" · "+L(c.occurrences+" occurrence(s) : "+c.failures+" échec(s), "+c.unknowns+" inconnu(s)",c.occurrences+" occurrence(s): "+c.failures+" failure(s), "+c.unknowns+" unknown(s)")+(c.action?" — "+c.action:"");};
const geoHeadLine=(g:ExecutivePage["geoControls"],fr:boolean)=>{const L=(a:string,b:string)=>fr?a:b;return L("Contrôles GEO (grille "+g.gridVersion+") : "+g.evidencedControls+" mesurés / "+g.unknownControls+" inconnus · "+g.totalControls+" contrôles · "+g.totalPoints+" points","GEO controls (grid "+g.gridVersion+"): "+g.evidencedControls+" measured / "+g.unknownControls+" unknown · "+g.totalControls+" controls · "+g.totalPoints+" points");};
const geoCategoryLine=(c:ExecutivePage["geoControls"]["categories"][number],fr:boolean)=>{const L=(a:string,b:string)=>fr?a:b;return c.id+" · "+c.controls+" "+L("contrôles","controls")+" · "+c.points+" "+L("points","points")+" · "+L("inconnus","unknown");};
const missingLine=(m:ExecutivePage["missingSources"][number])=>m.module+" — "+m.missing+" "+m.unlocks;
/** U04.03 — one evidence universe as a single line: coverage and compliance
 * stay separate, each with its explicit denominator; a null percentage
 * renders as unknown, so incomplete evidence can never read as full
 * compliance. */
const evidenceSourceLine=(source:ExecutivePage["evidence"]["sources"][number],fr:boolean)=>{
 const L=(a:string,b:string)=>fr?a:b;
 if(source.status!=="computed")return source.label+" — "+source.note;
 const coverage=source.coveragePercent===null?L("inconnue (dénominateur nul)","unknown (zero denominator)"):source.coveragePercent+" % ("+source.measured+"/"+source.applicable+" "+L("mesurés","measured")+")";
 const compliance=source.compliancePercent===null?L("inconnue (aucun contrôle avec preuve)","unknown (no evidenced control)"):source.compliancePercent+" % ("+source.pass+"/"+source.measured+" "+L("réussis","passing")+")";
 return source.label+" — "+L("Couverture des preuves","Evidence coverage")+": "+coverage+" · "+L("Conformité (contrôles avec preuve)","Compliance (evidenced controls)")+": "+compliance+" · "+L("Inconnus","Unknown")+": "+source.unknown+" · "+L("N/A","N/A")+": "+source.notApplicable+" — "+source.note;
};
export function studioHtml(s:ReportSnapshot){
 const {fr,L}=labels(s),brand=s.branding?.name??"GTM Growth",accent=s.branding?.accentColor??"#6935DC",v=identity(s),e=s.executive,geo=e.geoControls;
 const exec="<section class='exec'><h2>"+escape(e.title)+"</h2>"
  +(e.mainAction?"<p><strong>"+escape(L("Action principale","Main action"))+"</strong> : "+escape(priorityLine(e.mainAction))+"</p>":"<p>"+escape(e.mainActionNote)+"</p>")
  +"<h3>"+escape(L("Trois priorités","Top three priorities"))+"</h3>"
  +(e.priorities.length?"<ol>"+e.priorities.map(p=>"<li>"+escape(priorityLine(p))+"</li>").join("")+"</ol>":"<p>"+escape(e.prioritiesNote)+"</p>")
  +"<h3>"+escape(L("Correctifs groupés","Grouped corrections"))+"</h3>"
  +(e.corrections.length?"<ul>"+e.corrections.map(c=>"<li>"+escape(correctionLine(c,fr))+"</li>").join("")+"</ul>":"<p>"+escape(e.correctionsNote)+"</p>")
  +"<h3>"+escape(L("Contrôles GEO","GEO controls"))+"</h3><p>"+escape(geoHeadLine(geo,fr))+"</p><ul>"+geo.categories.map(c=>"<li>"+escape(geoCategoryLine(c,fr))+"</li>").join("")+"</ul><p>"+escape(geo.note)+"</p><p>"+escape(geo.unlock)+"</p>"
  +"<h3>"+escape(L("Couverture des preuves et conformité","Evidence coverage and compliance"))+"</h3><ul>"+e.evidence.sources.map(source=>"<li>"+escape(evidenceSourceLine(source,fr))+"</li>").join("")+"</ul><p>"+escape(e.evidence.note)+"</p>"
  +"<h3>"+escape(L("Sources manquantes","Missing sources"))+"</h3>"
  +(e.missingSources.length?"<ul>"+e.missingSources.map(m=>"<li>"+escape(missingLine(m))+"</li>").join("")+"</ul>":"<p>"+escape(L("Aucune source manquante parmi les modules de cette révision.","No missing source among this revision's modules."))+"</p>")
  +"<p>"+escape(e.note)+"</p></section>";
 const sections=s.findings.map(section=>"<section><h2>"+escape(names[section.module][fr?0:1])+"</h2><p>"+escape(section.scope)+" · "+escape(section.status)+" · "+section.rows.length+"/"+section.totalRows+"</p><p>"+escape(section.note)+"</p><table><thead><tr>"+section.columns.map(c=>"<th>"+escape(c)+"</th>").join("")+"</tr></thead><tbody>"+section.rows.map(row=>"<tr>"+row.map(c=>"<td>"+escape(c)+"</td>").join("")+"</tr>").join("")+"</tbody></table></section>").join("");
 const plan=gantt(s).map(({a,left,width})=>"<div class='task'><strong>"+escape(a.channel+" · "+a.title)+"</strong><p>"+escape(a.owner+" · "+a.start+" — "+a.end+" · "+a.criterion)+"</p><div class='track'><span style='margin-left:"+left.toFixed(3)+"%;width:"+width.toFixed(3)+"%'></span></div></div>").join("");
 return '<!doctype html><html lang="'+s.locale+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+escape(s.title)+'</title><style>body{font:14px system-ui;color:#262144;max-width:1000px;margin:auto;padding:24px}header{background:'+accent+';color:'+readableOn(accent)+';padding:22px;border-radius:12px}section{margin:24px 0;overflow:auto}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:7px;border-bottom:1px solid #dedbe7;overflow-wrap:anywhere}th{background:#f4f1fa}.track{background:#eee;height:14px;border-radius:6px}.track span{display:block;background:'+accent+';height:14px;border-radius:6px}.task{break-inside:avoid;margin:12px 0}.exec{background:#f4f1fa;border:1px solid #dedbe7;border-radius:12px;padding:4px 18px 10px}.exec h3{margin:14px 0 4px}p{white-space:pre-wrap;overflow-wrap:anywhere}@media print{body{padding:0}thead{display:table-header-group}tr{break-inside:avoid}}</style></head><body><header><strong>'+escape(brand)+'</strong><p>'+escape(s.branding?.tagline??"")+'</p><h1>'+escape(s.title)+'</h1><p>v'+v.revision+' · '+escape(v.createdAt)+' · digest '+escape(v.digest)+'</p></header>'+exec+'<h2>'+L("Synthèse déclarée","Declared summary")+'</h2><p>'+escape(s.summary||"—")+'</p>'+sections+'<section><h2>'+L("Plan d’action proposé","Proposed action plan")+'</h2>'+plan+'</section></body></html>';
}
export function studioMarkdown(s:ReportSnapshot){
 const {fr,L}=labels(s),v=identity(s),e=s.executive,geo=e.geoControls;
 // U04.02 — the executive first page leads, as plain lines: never a pipe
 // line, so the findings tables stay the only Markdown tables (U04.01
 // fixtures parse every pipe line back into the snapshot rows).
 const out=["# "+md(s.title),md(s.branding?.name??"GTM Growth")+" · v"+v.revision+" · "+v.createdAt+" · digest "+v.digest,
  "## "+md(e.title),
  e.mainAction?md(L("Action principale","Main action"))+" : "+md(priorityLine(e.mainAction)):md(e.mainActionNote),
  "### "+md(L("Trois priorités","Top three priorities")),
  ...(e.priorities.length?e.priorities.map(p=>p.rank+". "+md(priorityLine(p))):[md(e.prioritiesNote)]),
  "### "+md(L("Correctifs groupés","Grouped corrections")),
  ...(e.corrections.length?e.corrections.map(c=>"- "+md(correctionLine(c,fr))):[md(e.correctionsNote)]),
  "### "+md(L("Contrôles GEO","GEO controls")),md(geoHeadLine(geo,fr)),
  ...geo.categories.map(c=>"- "+md(geoCategoryLine(c,fr))),md(geo.note),md(geo.unlock),
  "### "+md(L("Couverture des preuves et conformité","Evidence coverage and compliance")),
  ...e.evidence.sources.map(source=>"- "+md(evidenceSourceLine(source,fr))),md(e.evidence.note),
  "### "+md(L("Sources manquantes","Missing sources")),
  ...(e.missingSources.length?e.missingSources.map(m=>"- "+md(missingLine(m))):[md(L("Aucune source manquante parmi les modules de cette révision.","No missing source among this revision's modules."))]),
  md(e.note),
  "## "+L("Synthèse déclarée","Declared summary"),md(s.summary||"—")];
 for(const section of s.findings){out.push("## "+names[section.module][fr?0:1],md(section.scope)+" · "+section.status+" · "+section.rows.length+"/"+section.totalRows,md(section.note),["| "+section.columns.map(md).join(" | ")+" |","| "+section.columns.map(()=>"---").join(" | ")+" |",...section.rows.map(row=>"| "+row.map(md).join(" | ")+" |")].join("\n"));}
 out.push("## "+L("Plan d’action proposé","Proposed action plan"),...s.actionPlan.map(a=>"- "+md(a.channel+" · "+a.title+" · "+a.owner+" · "+a.start+" — "+a.end+" · "+a.criterion)));
 return out.join("\n\n")+"\n";
}
export async function studioPdf(s:ReportSnapshot):Promise<Buffer>{
 const {fr,L}=labels(s),accent=s.branding?.accentColor??"#6935DC",v=identity(s),e=s.executive,doc=new PDFDocument({size:"A4",margin:42,bufferPages:true}),chunks:Buffer[]=[];
 const done=new Promise<Buffer>((resolve,reject)=>{doc.on("data",c=>chunks.push(Buffer.from(c)));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject);});
 const safe=(value:unknown)=>String(value??"").replace(/[→–—]/g,"-");
 const heading=(t:string)=>{if(doc.y>700)doc.addPage();doc.moveDown(.6).fillColor("#262144").font("Helvetica-Bold").fontSize(15).text(safe(t));};
 const line=(t:string)=>{doc.fillColor("#262144").font("Helvetica").fontSize(9).text(safe(t),{lineGap:2});};
 doc.rect(0,0,doc.page.width,115).fill(accent);doc.fillColor(readableOn(accent)).font("Helvetica-Bold").fontSize(18).text(safe(s.branding?.name??"GTM Growth"),42,35);doc.fontSize(10).text(safe(s.branding?.tagline??""),42,68);doc.y=135;
 heading(s.title);line("v"+v.revision+" · "+v.createdAt+" · digest "+v.digest);
 // U04.02 — the executive first page leads the PDF before the specialist detail.
 heading(e.title);line(e.mainAction?L("Action principale","Main action")+": "+priorityLine(e.mainAction):e.mainActionNote);
 line(L("Trois priorités","Top three priorities"));for(const p of e.priorities)line(p.rank+". "+priorityLine(p));if(!e.priorities.length)line(e.prioritiesNote);
 line(L("Correctifs groupés","Grouped corrections"));for(const c of e.corrections)line("- "+correctionLine(c,fr));if(!e.corrections.length)line(e.correctionsNote);
 line(L("Contrôles GEO","GEO controls"));const geo=e.geoControls;line(geoHeadLine(geo,fr));for(const c of geo.categories)line("- "+geoCategoryLine(c,fr));line(geo.note);line(geo.unlock);
 line(L("Couverture des preuves et conformité","Evidence coverage and compliance"));for(const source of e.evidence.sources)line("- "+evidenceSourceLine(source,fr));line(e.evidence.note);
 line(L("Sources manquantes","Missing sources"));for(const m of e.missingSources)line("- "+missingLine(m));if(!e.missingSources.length)line(L("Aucune source manquante parmi les modules de cette révision.","No missing source among this revision's modules."));line(e.note);
 heading(L("Synthèse déclarée","Declared summary"));line(s.summary||"-");
 for(const section of s.findings){heading(names[section.module][fr?0:1]);line(section.scope+" · "+section.status+" · "+section.rows.length+"/"+section.totalRows);line(section.note);for(const row of section.rows){doc.moveDown(.3);line(row.map((cell,i)=>section.columns[i]+": "+cell).join(" | "));}}
 heading(L("Plan d’action proposé","Proposed action plan"));
 for(const {a,left,width} of gantt(s)){if(doc.y>690)doc.addPage();line(a.channel+" · "+a.title);line(a.owner+" · "+a.start+" - "+a.end+" · "+a.criterion);if(doc.y>735)doc.addPage();const y=doc.y,w=doc.page.width-84;doc.rect(42,y,w,8).fill("#E3DCF5");doc.rect(42+w*left/100,y,w*width/100,8).fill(accent);doc.y=y+18;}
 doc.end();return done;
}
export function renderStudio(s:ReportSnapshot,format:"html"|"md"|"pdf"){
 if(format==="pdf")return studioPdf(s);
 return {format,content:format==="html"?studioHtml(s):studioMarkdown(s)};
}
