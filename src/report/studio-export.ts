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
 * unknown, never as 0 or 100. U04.04 — every export is a paginated
 * document built from the snapshot's contents structure: a table of
 * contents (anchors in HTML and Markdown, page numbers in the PDF), the
 * action plan grouped into workstreams, the retained evidence with its
 * screenshot policy, the competitive context status, the channel Gantt
 * and the measurement plan with owners; the PDF numbers its pages and
 * starts each block on its own page, and no table row is ever clipped.
 * U04.05 — every export resolves the same brand contract (the house GTM
 * Growth identity or the declared agency brand, per-field fallback), carries
 * the growth mark as an inline vector (no external or embedded image), and
 * renders accessible markup: labelled navigation, scoped column headers,
 * captioned tables and AA-readable accent links. */
import {dashboard,clientActions} from "./dashboard.js";
import PDFDocument from "pdfkit";
import { accentInk, readableOn, resolveBrand } from "../report-access/brand.js";
import { MODULE_LABELS } from "./contents.js";
import type { ContentEntry } from "./contents.js";
import type { EvidenceEntry } from "./contents.js";
import type { ExecutivePage } from "./executive.js";
import type { ReportSnapshot } from "./snapshot.js";

const escape=(s:unknown)=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const md=(s:unknown)=>String(s??"").replace(/[\r\n]/g," ").replace(/[\\|<>&*_#\[\]~]/g,"\\$&");
/** C02.02 — recurring white-label delivery: drop the house growth mark and
 * append the agency's own footer. Absent options keep every existing export byte-identical. */
export interface StudioPresentation { hideHouseMark?: boolean; footer?: string | null }
const escapeFooter=(s:string)=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const labels=(s:ReportSnapshot)=>{const fr=s.locale==="fr";return {fr,L:(a:string,b:string)=>fr?a:b};};
/** One declared plan line, shared by the executive priorities and the
 * workstream actions: channel · title · owner · window · criterion. */
interface PlanLine { channel: string; title: string; owner: string; start: string; end: string; criterion: string }
const planLine=(a:PlanLine)=>a.channel+" · "+a.title+" · "+a.owner+" · "+a.start+" — "+a.end+" · "+a.criterion;
/** The identity line every export carries: revision, creation time and the
 * snapshot digest — the cross-surface comparison anchor (U04.01). */
const identity=(s:ReportSnapshot)=>({revision:s.revision,createdAt:s.createdAt,digest:s.contentDigest.slice(0,12)});
/** U04.05 — the growth mark: one inline SVG illustration drawn with the
 * band ink. Never an external image and never a data URI, so the export
 * stays a single self-contained file that is safe to open. Decorative:
 * aria-hidden and not focusable. */
const growthMark=(ink:string)=>"<svg class='mark' viewBox='0 0 40 40' width='40' height='40' aria-hidden='true' focusable='false'><rect x='1.5' y='1.5' width='37' height='37' rx='8' fill='none' stroke='"+ink+"' stroke-opacity='0.5' stroke-width='1.5'/><rect x='9' y='21' width='5' height='10' rx='1.5' fill='"+ink+"'/><rect x='17' y='15' width='5' height='16' rx='1.5' fill='"+ink+"'/><rect x='25' y='8' width='5' height='23' rx='1.5' fill='"+ink+"'/></svg>";
/** U04.04 — the heading label of one contents entry, so the table of
 * contents and the section headings can never drift apart. */
const entryLabel=(entries:ContentEntry[],id:string)=>entries.find(entry=>entry.id===id)?.label??"";
/** Channel Gantt scale: one bar per declared action, positioned on the
 * plan's own declared date range — never an invented axis. */
const timelineOf=(s:ReportSnapshot,fr:boolean)=>{
 if(!s.actionPlan.length)return null;
 const starts=s.actionPlan.map(a=>Date.parse(a.start)),ends=s.actionPlan.map(a=>Date.parse(a.end));
 const min=Math.min(...starts),maxEnd=Math.max(...ends),max=maxEnd+86400000;
 const day=(t:number)=>new Date(t).toISOString().slice(0,10);
 return {axis:fr?"Axe : du "+day(min)+" au "+day(maxEnd)+" · une barre = une action déclarée, à l'échelle des dates du plan.":"Axis: from "+day(min)+" to "+day(maxEnd)+" · one bar = one declared action, on the plan's own date scale.",
  bars:s.actionPlan.map(a=>({a,left:100*(Date.parse(a.start)-min)/(max-min),width:100*(Date.parse(a.end)+86400000-Date.parse(a.start))/(max-min)}))};
};
/** U04.02 — executive first page lines, shared by every export. Plain text
 * only: the Markdown export must never add a pipe line outside the findings
 * tables, because fixtures parse those back into the snapshot rows. */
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
/** U04.04 — one retained-evidence entry as a single line, shared by every
 * export: the pinned audit reference when there is one, the explicit
 * absence otherwise; never a fabricated screenshot. */
const evidenceEntryLine=(entry:EvidenceEntry,fr:boolean)=>{
 const L=(a:string,b:string)=>fr?a:b;
 return entry.status==="audit-referenced"&&entry.audit?MODULE_LABELS[entry.module][fr?0:1]+" — "+L("audit statique retenu","retained static audit")+": "+entry.audit.method+" · "+entry.audit.start+" · "+entry.audit.id:MODULE_LABELS[entry.module][fr?0:1]+" — "+entry.note;
};
export function studioHtml(s:ReportSnapshot,presentation:StudioPresentation={}){
 const {fr,L}=labels(s),brand=resolveBrand(s.branding,s.locale),accent=brand.accentColor,ink=readableOn(accent),v=identity(s),e=s.executive,geo=e.geoControls,c=s.contents;
 const label=(id:string)=>entryLabel(c.entries,id);
 const overview="<h3>"+L("Tableau de bord","Dashboard")+"</h3><p>"+escape(s.summary)+"</p><p>"+L("Première observation par module · lignes affichées / disponibles","First observation per module · displayed / available rows")+"</p><dl>"+dashboard(s).map(d=>"<dt><strong>"+escape(d.label)+" · "+d.count+"</strong></dt><dd>"+escape(d.detail)+"</dd>").join("")+"</dl>";
 const [actionTitle,...actionLines]=clientActions(s);
 const handoff="<section class='doc' id='client-actions'><h2>"+escape(actionTitle)+"</h2><pre style='white-space:pre-wrap;overflow-wrap:anywhere'>"+escape(actionLines.join("\n"))+"</pre></section>";
 const exec="<section class='exec doc' id='executive'><h2>"+escape(e.title)+"</h2>"+overview
  +(e.mainAction?"<p><strong>"+escape(L("Action principale","Main action"))+"</strong> : "+escape(planLine(e.mainAction))+"</p>":"<p>"+escape(e.mainActionNote)+"</p>")
  +"<h3>"+escape(L("Trois priorités","Top three priorities"))+"</h3>"
  +(e.priorities.length?"<ol>"+e.priorities.map(p=>"<li>"+escape(planLine(p))+"</li>").join("")+"</ol>":"<p>"+escape(e.prioritiesNote)+"</p>")
  +"<h3>"+escape(L("Correctifs groupés","Grouped corrections"))+"</h3>"
  +(e.corrections.length?"<ul>"+e.corrections.map(correction=>"<li>"+escape(correctionLine(correction,fr))+"</li>").join("")+"</ul>":"<p>"+escape(e.correctionsNote)+"</p>")
  +"<h3>"+escape(L("Contrôles GEO","GEO controls"))+"</h3><p>"+escape(geoHeadLine(geo,fr))+"</p><ul>"+geo.categories.map(cat=>"<li>"+escape(geoCategoryLine(cat,fr))+"</li>").join("")+"</ul><p>"+escape(geo.note)+"</p><p>"+escape(geo.unlock)+"</p>"
  +"<h3>"+escape(L("Couverture des preuves et conformité","Evidence coverage and compliance"))+"</h3><ul>"+e.evidence.sources.map(source=>"<li>"+escape(evidenceSourceLine(source,fr))+"</li>").join("")+"</ul><p>"+escape(e.evidence.note)+"</p>"
  +"<h3>"+escape(L("Sources manquantes","Missing sources"))+"</h3>"
  +(e.missingSources.length?"<ul>"+e.missingSources.map(m=>"<li>"+escape(missingLine(m))+"</li>").join("")+"</ul>":"<p>"+escape(L("Aucune source manquante parmi les modules de cette révision.","No missing source among this revision's modules."))+"</p>")
  +"<p>"+escape(e.note)+"</p></section>";
 // U04.04 — the paginated table of contents: one anchor per contents entry,
 // before the executive first page so the reader can navigate the document.
 const toc="<nav class='toc' id='toc' aria-label='"+escape(L("Sommaire","Contents"))+"'><h2>"+escape(L("Sommaire","Contents"))+"</h2><ol>"+c.entries.map(entry=>"<li><a href='#"+escape(entry.id)+"'>"+escape(entry.label)+"</a></li>").join("")+"</ol></nav>";
 const summary="<section class='doc' id='summary'><h2>"+escape(label("summary"))+"</h2><p>"+escape(s.summary||"—")+"</p></section>";
 const sections=s.findings.map(section=>"<section class='doc' id='findings."+section.module+"'><h2>"+escape(MODULE_LABELS[section.module][fr?0:1])+"</h2><p>"+escape(section.scope)+" · "+escape(section.status)+" · "+section.rows.length+"/"+section.totalRows+"</p><p>"+escape(section.note)+"</p><table><caption class='sr'>"+escape(MODULE_LABELS[section.module][fr?0:1]+" · "+section.rows.length+"/"+section.totalRows)+"</caption><thead><tr>"+section.columns.map(col=>"<th scope='col'>"+escape(col)+"</th>").join("")+"</tr></thead><tbody>"+section.rows.map(row=>"<tr>"+row.map(cell=>"<td>"+escape(cell)+"</td>").join("")+"</tr>").join("")+"</tbody></table></section>").join("");
 const workstreams="<section class='doc' id='workstreams'><h2>"+escape(label("workstreams"))+"</h2>"
  +(c.workstreams.length?c.workstreams.map(g=>"<h3>"+escape(g.channel)+"</h3><p>"+escape(L("Propriétaires","Owners")+" : "+g.owners.join(", ")+" · "+g.actions.length+" action(s) · "+g.firstStart+" — "+g.lastEnd)+"</p><ul>"+g.actions.map(a=>"<li>"+escape(planLine(a))+"</li>").join("")+"</ul>").join(""):"<p>"+escape(L("Aucun chantier déclaré dans cette révision.","No declared workstream in this revision."))+"</p>")
  +"</section>";
 const timeline=timelineOf(s,fr);
 const ganttSection="<section class='doc' id='gantt'><h2>"+escape(label("gantt"))+"</h2>"
  +(timeline?"<p>"+escape(timeline.axis)+"</p>"+timeline.bars.map(({a,left,width})=>"<div class='task'><strong>"+escape(a.channel+" · "+a.title)+"</strong><p>"+escape(a.owner+" · "+a.start+" — "+a.end+" · "+a.criterion)+"</p><div class='track' aria-hidden='true'><span style='margin-left:"+left.toFixed(3)+"%;width:"+width.toFixed(3)+"%'></span></div></div>").join(""):"<p>"+escape(L("Aucune action planifiée : aucun Gantt n'est dessiné.","No planned action: no Gantt is drawn."))+"</p>")
  +"</section>";
 const measurement="<section class='doc' id='measurement'><h2>"+escape(label("measurement"))+"</h2>"
  +(c.measurement.entries.length?"<ul>"+c.measurement.entries.map(m=>"<li><strong>"+escape(m.title)+"</strong> · "+escape(L("Propriétaire","Owner")+" : "+m.owner+" · "+m.start+" — "+m.end+" · "+L("Critère de mesure","Measurement criterion")+" : "+m.criterion)+"</li>").join("")+"</ul>":"<p>"+escape(L("Aucune mesure déclarée dans cette révision.","No declared measurement in this revision."))+"</p>")
  +"<p>"+escape(c.measurement.note)+"</p></section>";
 const evidence="<section class='doc' id='evidence'><h2>"+escape(label("evidence"))+"</h2><ul>"+c.evidence.entries.map(entry=>"<li>"+escape(evidenceEntryLine(entry,fr))+"</li>").join("")+"</ul><p>"+escape(c.evidence.screenshotNote)+"</p><p>"+escape(c.evidence.note)+"</p></section>";
 const competitive="<section class='doc' id='competitive'><h2>"+escape(label("competitive"))+"</h2><p>"+escape(L("Statut","Status")+" : "+(c.competitive.status==="observed"?L("observé","observed"):L("non mesuré","not measured")))+"</p><p>"+escape(c.competitive.note)+"</p><p>"+escape(c.competitive.unlock)+"</p></section>";
 return '<!doctype html><html lang="'+s.locale+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+escape(brand.name+" · "+s.title)+'</title><style>body{font:14px system-ui;color:#262144;max-width:1000px;margin:auto;padding:24px}header{background:'+accent+';color:'+ink+';padding:22px;border-radius:12px}.mark{float:right;margin-left:12px}section{margin:24px 0;overflow:auto}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:7px;border-bottom:1px solid #dedbe7;overflow-wrap:anywhere}th{background:#f4f1fa}.track{background:#eee;height:14px;border-radius:6px}.track span{display:block;background:'+accent+';height:14px;border-radius:6px}.task{break-inside:avoid;margin:12px 0}.exec{background:#f4f1fa;border:1px solid #dedbe7;border-radius:12px;padding:4px 18px 10px}.exec h3{margin:14px 0 4px}p{white-space:pre-wrap;overflow-wrap:anywhere}.toc{background:#f4f1fa;border:1px solid #dedbe7;border-radius:12px;padding:4px 18px 10px;margin:24px 0}.toc ol{margin:8px 0}.toc a{color:'+accentInk(accent)+'}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}@media print{body{padding:0}section{overflow:visible}thead{display:table-header-group}tr{break-inside:avoid}section.doc{break-before:page}nav.toc{break-after:avoid}h2,h3{break-after:avoid}}+(presentation.footer?".wl-footer{margin-top:28px;padding-top:12px;border-top:1px solid #dedbe7;color:#4b4566;font-size:12px}":"")+</style></head><body><header>'+(presentation.hideHouseMark?"":growthMark(ink))+"<strong>"+escape(brand.name)+"</strong><p>"+escape(brand.tagline)+"</p><h1>"+escape(s.title)+"</h1><p>v"+v.revision+" · "+escape(v.createdAt)+" · digest "+escape(v.digest)+"</p></header>"+toc+exec+summary+sections+workstreams+ganttSection+measurement+evidence+competitive+handoff+(presentation.footer?"<footer class='wl-footer'><p>"+escapeFooter(presentation.footer)+"</p></footer>":"")+"</body></html>";
}
export function studioMarkdown(s:ReportSnapshot){
 const {fr,L}=labels(s),brand=resolveBrand(s.branding,s.locale),v=identity(s),e=s.executive,geo=e.geoControls,c=s.contents,label=(id:string)=>entryLabel(c.entries,id);
 // U04.02 — the executive first page leads, as plain lines: never a pipe
 // line, so the findings tables stay the only Markdown tables (U04.01
 // fixtures parse every pipe line back into the snapshot rows).
 const out=["# "+md(s.title),md(brand.name)+" — "+md(brand.tagline)+" · v"+v.revision+" · "+v.createdAt+" · digest "+v.digest,
  // U04.04 — the paginated contents: one anchor link per entry, before the
  // executive first page. Plain list lines only — never a pipe line.
  "## "+md(L("Sommaire","Contents")),
  ...c.entries.map(entry=>"- ["+md(entry.label)+"](#"+entry.id+")"),
  "## "+md(e.title), "### "+L("Tableau de bord","Dashboard"),md(s.summary),
  L("Première observation par module · lignes affichées / disponibles","First observation per module · displayed / available rows"),
  ...dashboard(s).map(d=>"- "+md(d.label+" · "+d.count+" · "+d.detail)),
  e.mainAction?md(L("Action principale","Main action"))+" : "+md(planLine(e.mainAction)):md(e.mainActionNote),
  "### "+md(L("Trois priorités","Top three priorities")),
  ...(e.priorities.length?e.priorities.map(p=>p.rank+". "+md(planLine(p))):[md(e.prioritiesNote)]),
  "### "+md(L("Correctifs groupés","Grouped corrections")),
  ...(e.corrections.length?e.corrections.map(correction=>"- "+md(correctionLine(correction,fr))):[md(e.correctionsNote)]),
  "### "+md(L("Contrôles GEO","GEO controls")),md(geoHeadLine(geo,fr)),
  ...geo.categories.map(cat=>"- "+md(geoCategoryLine(cat,fr))),md(geo.note),md(geo.unlock),
  "### "+md(L("Couverture des preuves et conformité","Evidence coverage and compliance")),
  ...e.evidence.sources.map(source=>"- "+md(evidenceSourceLine(source,fr))),md(e.evidence.note),
  "### "+md(L("Sources manquantes","Missing sources")),
  ...(e.missingSources.length?e.missingSources.map(m=>"- "+md(missingLine(m))):[md(L("Aucune source manquante parmi les modules de cette révision.","No missing source among this revision's modules."))]),
  md(e.note),
  "## "+md(label("summary")),md(s.summary||"—")];
 for(const section of s.findings){out.push("## "+MODULE_LABELS[section.module][fr?0:1],md(section.scope)+" · "+section.status+" · "+section.rows.length+"/"+section.totalRows,md(section.note),["| "+section.columns.map(md).join(" | ")+" |","| "+section.columns.map(()=>"---").join(" | ")+" |",...section.rows.map(row=>"| "+row.map(md).join(" | ")+" |")].join("\n"));}
 // U04.04 — the plan blocks every export paginates: grouped workstreams,
 // channel Gantt, measurement plan, retained evidence, competitive context.
 const timeline=timelineOf(s,fr);
 out.push("## "+md(label("workstreams")),
  ...(c.workstreams.length?c.workstreams.flatMap(g=>["### "+md(g.channel),"- "+md(L("Propriétaires","Owners")+" : "+g.owners.join(", ")+" · "+g.actions.length+" action(s) · "+g.firstStart+" — "+g.lastEnd),...g.actions.map(a=>"- "+md(planLine(a)))]):[md(L("Aucun chantier déclaré dans cette révision.","No declared workstream in this revision."))]),  "## "+md(label("gantt")),
  ...(timeline?[md(timeline.axis),...timeline.bars.map(({a})=>"- "+md(planLine(a)))]:[md(L("Aucune action planifiée : aucun Gantt n'est dessiné.","No planned action: no Gantt is drawn."))]),
  "## "+md(label("measurement")),
  ...(c.measurement.entries.length?c.measurement.entries.map(m=>"- "+md(m.title+" · "+L("Propriétaire","Owner")+" : "+m.owner+" · "+m.start+" — "+m.end+" · "+L("Critère de mesure","Measurement criterion")+" : "+m.criterion)):[md(L("Aucune mesure déclarée dans cette révision.","No declared measurement in this revision."))]),
  md(c.measurement.note),
  "## "+md(label("evidence")),
  ...c.evidence.entries.map(entry=>"- "+md(evidenceEntryLine(entry,fr))),
  md(c.evidence.screenshotNote),md(c.evidence.note),
  "## "+md(label("competitive")),
  "- "+md(L("Statut","Status")+" : "+(c.competitive.status==="observed"?L("observé","observed"):L("non mesuré","not measured"))),
  md(c.competitive.note),md(c.competitive.unlock),md(c.note));
 const [title,...tasks]=clientActions(s);
 out.push("## "+md(title),...tasks.map(t=>t.startsWith("- [ ] ")?"- [ ] "+md(t.slice(6)):md(t)));
 return out.join("\n\n")+"\n";
}
export async function studioPdf(s:ReportSnapshot,presentation:StudioPresentation={}):Promise<Buffer>{
 const {fr,L}=labels(s),brand=resolveBrand(s.branding,s.locale),accent=brand.accentColor,ink=readableOn(accent),v=identity(s),e=s.executive,c=s.contents,doc=new PDFDocument({size:"A4",margin:42,bufferPages:true}),chunks:Buffer[]=[];
 const done=new Promise<Buffer>((resolve,reject)=>{doc.on("data",chunk=>chunks.push(Buffer.from(chunk)));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject);});
 const safe=(value:unknown)=>String(value??"").replace(/[→–—]/g,"-");
 const heading=(t:string)=>{if(doc.y>700)doc.addPage();doc.moveDown(.6).fillColor("#262144").font("Helvetica-Bold").fontSize(15).text(safe(t));};
 const line=(t:string)=>{if(doc.y>735)doc.addPage();doc.fillColor("#262144").font("Helvetica").fontSize(9).text(safe(t),{lineGap:2});};
 // U04.04 — each contents block starts on its own page; the cover page
 // carries the identity line and the table of contents, whose page numbers
 // are filled once every block start is known.
 const pages=new Map<string,number>();
 const startBlock=(id:string)=>{doc.addPage();pages.set(id,doc.bufferedPageRange().count-1);};
 doc.rect(0,0,doc.page.width,115).fill(accent);doc.fillColor(ink).font("Helvetica-Bold").fontSize(18).text(safe(brand.name),42,35,{width:doc.page.width-42-42-56});doc.fontSize(10).text(safe(brand.tagline),42,68,{width:doc.page.width-42-42-56});
 // U04.05 — the same growth mark, drawn as vectors inside the cover band;
 // the brand text is width-constrained so it never slides under the mark.
 const markX=doc.page.width-42-40,markY=32;
 if(!presentation.hideHouseMark){
 doc.lineWidth(1.5).strokeColor(ink).roundedRect(markX+1.5,markY+1.5,37,37,8).stroke();
 doc.fillColor(ink);doc.roundedRect(markX+9,markY+21,5,10,1.5).fill();doc.roundedRect(markX+17,markY+15,5,16,1.5).fill();doc.roundedRect(markX+25,markY+8,5,23,1.5).fill();
 }
 doc.x=42;doc.y=135;
 heading(s.title);line("v"+v.revision+" · "+v.createdAt+" · digest "+v.digest);
 heading(L("Sommaire","Contents"));const tocTop=doc.y;
 // U04.02 — the executive first page leads the PDF before the specialist detail.
 startBlock("executive");
 heading(e.title);heading(L("Tableau de bord","Dashboard"));
 line(L("Première observation par module · lignes affichées / disponibles","First observation per module · displayed / available rows"));
 for(const d of dashboard(s)){
   const y=doc.y+6;
   doc.roundedRect(42,y,511,49,6).fill("#F4F1FA");
   doc.font("Helvetica-Bold").fontSize(10).fillColor("#262144").text(safe(d.label+"  "+d.count),52,y+6,{width:490});
   doc.font("Helvetica").fontSize(9).text(safe(d.detail),52,y+21,{width:490});
   doc.x=42;doc.y=y+53;
 }
 if(s.summary){heading(L("Résumé","Summary"));line(s.summary);}
 line(e.mainAction?L("Action principale","Main action")+": "+planLine(e.mainAction):e.mainActionNote);
 line(L("Trois priorités","Top three priorities"));for(const p of e.priorities)line(p.rank+". "+planLine(p));if(!e.priorities.length)line(e.prioritiesNote);
 line(L("Correctifs groupés","Grouped corrections"));for(const correction of e.corrections)line("- "+correctionLine(correction,fr));if(!e.corrections.length)line(e.correctionsNote);
 line(L("Contrôles GEO","GEO controls"));const geo=e.geoControls;line(geoHeadLine(geo,fr));for(const cat of geo.categories)line("- "+geoCategoryLine(cat,fr));line(geo.note);line(geo.unlock);
 line(L("Couverture des preuves et conformité","Evidence coverage and compliance"));for(const source of e.evidence.sources)line("- "+evidenceSourceLine(source,fr));line(e.evidence.note);
 line(L("Sources manquantes","Missing sources"));for(const m of e.missingSources)line("- "+missingLine(m));if(!e.missingSources.length)line(L("Aucune source manquante parmi les modules de cette révision.","No missing source among this revision's modules."));line(e.note);
 startBlock("summary");heading(entryLabel(c.entries,"summary"));line(s.summary||"-");
 for(const section of s.findings){startBlock("findings."+section.module);heading(MODULE_LABELS[section.module][fr?0:1]);line(section.scope+" · "+section.status+" · "+section.rows.length+"/"+section.totalRows);line(section.note);for(const row of section.rows){if(doc.y>720)doc.addPage();doc.moveDown(.3);line(row.map((cell,i)=>section.columns[i]+": "+cell).join(" | "));}}
 startBlock("workstreams");heading(entryLabel(c.entries,"workstreams"));
 if(c.workstreams.length)for(const g of c.workstreams){heading(g.channel);line(L("Propriétaires","Owners")+": "+g.owners.join(", ")+" · "+g.actions.length+" action(s) · "+g.firstStart+" - "+g.lastEnd);for(const a of g.actions)line("- "+planLine(a));}
 else line(L("Aucun chantier déclaré dans cette révision.","No declared workstream in this revision."));
 const timeline=timelineOf(s,fr);
 startBlock("gantt");heading(entryLabel(c.entries,"gantt"));
 if(timeline){line(timeline.axis);for(const {a,left,width} of timeline.bars){if(doc.y>690)doc.addPage();line(a.channel+" · "+a.title);line(a.owner+" · "+a.start+" - "+a.end+" · "+a.criterion);if(doc.y>735)doc.addPage();const y=doc.y,w=doc.page.width-84;doc.rect(42,y,w,8).fill("#E3DCF5");doc.rect(42+w*left/100,y,w*width/100,8).fill(accent);doc.y=y+18;}}
 else line(L("Aucune action planifiée : aucun Gantt n'est dessiné.","No planned action: no Gantt is drawn."));
 startBlock("measurement");heading(entryLabel(c.entries,"measurement"));
 if(c.measurement.entries.length)for(const m of c.measurement.entries)line("- "+m.title+" · "+L("Propriétaire","Owner")+": "+m.owner+" · "+m.start+" - "+m.end+" · "+L("Critère de mesure","Measurement criterion")+": "+m.criterion);
 else line(L("Aucune mesure déclarée dans cette révision.","No declared measurement in this revision."));
 line(c.measurement.note);
 startBlock("evidence");heading(entryLabel(c.entries,"evidence"));
 for(const entry of c.evidence.entries)line("- "+evidenceEntryLine(entry,fr));
 line(c.evidence.screenshotNote);line(c.evidence.note);
 startBlock("competitive");heading(entryLabel(c.entries,"competitive"));
 line(L("Statut","Status")+": "+(c.competitive.status==="observed"?L("observé","observed"):L("non mesuré","not measured")));line(c.competitive.note);line(c.competitive.unlock);line(c.note);
 startBlock("client-actions");
 const [actionTitle,...tasks]=clientActions(s);
 heading(actionTitle);
 for(const t of tasks){if(t.length<22 && !t.startsWith("- [ ] "))heading(t);else line(t);}
 // U04.04 — fill the table of contents with the page each block starts on,
 // then stamp every page with its number. Explicit coordinates only: the
 // cursor guards must never fire while paginating the cover.
 doc.switchToPage(0);
 let y=tocTop;doc.fillColor("#262144").font("Helvetica").fontSize(9);
 for(const entry of c.entries){const page=pages.get(entry.id);doc.text(safe(entry.label),42,y,{width:doc.page.width-140});doc.text(page===undefined?"":String(page+1),42,y,{width:doc.page.width-84,align:"right"});y+=13;}
 doc.text(L("Actions à copier","Copyable actions"),42,y,{width:380});
 doc.text(String(pages.get("client-actions")!+1),42,y,{width:doc.page.width-84,align:"right"});
 const range=doc.bufferedPageRange();
 for(let i=range.start;i<range.start+range.count;i++){doc.switchToPage(i);doc.font("Helvetica").fontSize(8).fillColor("#675e85").text((i+1)+" / "+range.count,42,doc.page.height-54,{width:doc.page.width-84,align:"center"});}
 if(presentation.footer){for(let i=range.start;i<range.start+range.count;i++){doc.switchToPage(i);doc.font("Helvetica").fontSize(8).fillColor("#4b4566").text(safe(presentation.footer),42,doc.page.height-42,{width:doc.page.width-84,align:"center",lineBreak:false,ellipsis:true});}}
 doc.end();return done;
}
export function renderStudio(s:ReportSnapshot,format:"html"|"md"|"pdf",presentation:StudioPresentation={}){
 if(format==="pdf")return studioPdf(s,presentation);
 return {format,content:format==="html"?studioHtml(s,presentation):studioMarkdown(s)};
}
