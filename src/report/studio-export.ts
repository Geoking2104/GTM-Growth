/** U04.01 — Every export renders the canonical immutable ReportSnapshot
 * (src/report/snapshot.ts): the same findings, figures, action plan, locale,
 * revision and references land in the HTML, the PDF and the Markdown, and
 * each export carries the snapshot digest so any two renderings of one
 * revision can be compared. Nothing is recomputed here. */
import PDFDocument from "pdfkit";
import { readableOn } from "../report-access/brand.js";
import type { ReportSnapshot } from "./snapshot.js";

const escape=(s:unknown)=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const md=(s:unknown)=>String(s??"").replace(/[\r\n]/g," ").replace(/[\\|<>&*_#\[\]~]/g,"\\$&");
const names={keywords:["Requêtes SEO","SEO queries"],ranks:["Positions","Rank history"],audits:["Audits techniques","Technical audits"],geo:["Préparation GEO","GEO readiness"],technical:["Santé technique SEO","Technical SEO health"]};
const labels=(s:ReportSnapshot)=>{const fr=s.locale==="fr";return {fr,L:(a:string,b:string)=>fr?a:b};};
const gantt=(s:ReportSnapshot)=>{if(!s.actionPlan.length)return[];const dates=s.actionPlan.flatMap(a=>[Date.parse(a.start),Date.parse(a.end)]),min=Math.min(...dates),max=Math.max(...dates)+86400000;return s.actionPlan.map(a=>({a,left:100*(Date.parse(a.start)-min)/(max-min),width:100*(Date.parse(a.end)+86400000-Date.parse(a.start))/(max-min)}));};
/** The identity line every export carries: revision, creation time and the
 * snapshot digest — the cross-surface comparison anchor (U04.01). */
const identity=(s:ReportSnapshot)=>({revision:s.revision,createdAt:s.createdAt,digest:s.contentDigest.slice(0,12)});
export function studioHtml(s:ReportSnapshot){
 const {fr,L}=labels(s),brand=s.branding?.name??"GTM Growth",accent=s.branding?.accentColor??"#6935DC",v=identity(s);
 const sections=s.findings.map(section=>"<section><h2>"+escape(names[section.module][fr?0:1])+"</h2><p>"+escape(section.scope)+" · "+escape(section.status)+" · "+section.rows.length+"/"+section.totalRows+"</p><p>"+escape(section.note)+"</p><table><thead><tr>"+section.columns.map(c=>"<th>"+escape(c)+"</th>").join("")+"</tr></thead><tbody>"+section.rows.map(row=>"<tr>"+row.map(c=>"<td>"+escape(c)+"</td>").join("")+"</tr>").join("")+"</tbody></table></section>").join("");
 const plan=gantt(s).map(({a,left,width})=>"<div class='task'><strong>"+escape(a.channel+" · "+a.title)+"</strong><p>"+escape(a.owner+" · "+a.start+" — "+a.end+" · "+a.criterion)+"</p><div class='track'><span style='margin-left:"+left.toFixed(3)+"%;width:"+width.toFixed(3)+"%'></span></div></div>").join("");
 return '<!doctype html><html lang="'+s.locale+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+escape(s.title)+'</title><style>body{font:14px system-ui;color:#262144;max-width:1000px;margin:auto;padding:24px}header{background:'+accent+';color:'+readableOn(accent)+';padding:22px;border-radius:12px}section{margin:24px 0;overflow:auto}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:7px;border-bottom:1px solid #dedbe7;overflow-wrap:anywhere}th{background:#f4f1fa}.track{background:#eee;height:14px;border-radius:6px}.track span{display:block;background:'+accent+';height:14px;border-radius:6px}.task{break-inside:avoid;margin:12px 0}p{white-space:pre-wrap;overflow-wrap:anywhere}@media print{body{padding:0}thead{display:table-header-group}tr{break-inside:avoid}}</style></head><body><header><strong>'+escape(brand)+'</strong><p>'+escape(s.branding?.tagline??"")+'</p><h1>'+escape(s.title)+'</h1><p>v'+v.revision+' · '+escape(v.createdAt)+' · digest '+escape(v.digest)+'</p></header><h2>'+L("Synthèse déclarée","Declared summary")+'</h2><p>'+escape(s.summary||"—")+'</p>'+sections+'<section><h2>'+L("Plan d’action proposé","Proposed action plan")+'</h2>'+plan+'</section></body></html>';
}
export function studioMarkdown(s:ReportSnapshot){
 const {fr,L}=labels(s),v=identity(s),out=["# "+md(s.title),md(s.branding?.name??"GTM Growth")+" · v"+v.revision+" · "+v.createdAt+" · digest "+v.digest,"## "+L("Synthèse déclarée","Declared summary"),md(s.summary||"—")];
 for(const section of s.findings){out.push("## "+names[section.module][fr?0:1],md(section.scope)+" · "+section.status+" · "+section.rows.length+"/"+section.totalRows,md(section.note),["| "+section.columns.map(md).join(" | ")+" |","| "+section.columns.map(()=>"---").join(" | ")+" |",...section.rows.map(row=>"| "+row.map(md).join(" | ")+" |")].join("\n"));}
 out.push("## "+L("Plan d’action proposé","Proposed action plan"),...s.actionPlan.map(a=>"- "+md(a.channel+" · "+a.title+" · "+a.owner+" · "+a.start+" — "+a.end+" · "+a.criterion)));
 return out.join("\n\n")+"\n";
}
export async function studioPdf(s:ReportSnapshot):Promise<Buffer>{
 const {fr,L}=labels(s),accent=s.branding?.accentColor??"#6935DC",v=identity(s),doc=new PDFDocument({size:"A4",margin:42,bufferPages:true}),chunks:Buffer[]=[];
 const done=new Promise<Buffer>((resolve,reject)=>{doc.on("data",c=>chunks.push(Buffer.from(c)));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject);});
 const safe=(value:unknown)=>String(value??"").replace(/[→–—]/g,"-");
 const heading=(t:string)=>{if(doc.y>700)doc.addPage();doc.moveDown(.6).fillColor("#262144").font("Helvetica-Bold").fontSize(15).text(safe(t));};
 const line=(t:string)=>{doc.fillColor("#262144").font("Helvetica").fontSize(9).text(safe(t),{lineGap:2});};
 doc.rect(0,0,doc.page.width,115).fill(accent);doc.fillColor(readableOn(accent)).font("Helvetica-Bold").fontSize(18).text(safe(s.branding?.name??"GTM Growth"),42,35);doc.fontSize(10).text(safe(s.branding?.tagline??""),42,68);doc.y=135;
 heading(s.title);line("v"+v.revision+" · "+v.createdAt+" · digest "+v.digest);heading(L("Synthèse déclarée","Declared summary"));line(s.summary||"-");
 for(const section of s.findings){heading(names[section.module][fr?0:1]);line(section.scope+" · "+section.status+" · "+section.rows.length+"/"+section.totalRows);line(section.note);for(const row of section.rows){doc.moveDown(.3);line(row.map((cell,i)=>section.columns[i]+": "+cell).join(" | "));}}
 heading(L("Plan d’action proposé","Proposed action plan"));
 for(const {a,left,width} of gantt(s)){if(doc.y>690)doc.addPage();line(a.channel+" · "+a.title);line(a.owner+" · "+a.start+" - "+a.end+" · "+a.criterion);if(doc.y>735)doc.addPage();const y=doc.y,w=doc.page.width-84;doc.rect(42,y,w,8).fill("#E3DCF5");doc.rect(42+w*left/100,y,w*width/100,8).fill(accent);doc.y=y+18;}
 doc.end();return done;
}
export function renderStudio(s:ReportSnapshot,format:"html"|"md"|"pdf"){
 if(format==="pdf")return studioPdf(s);
 return {format,content:format==="html"?studioHtml(s):studioMarkdown(s)};
}
