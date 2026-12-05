import PDFDocument from "pdfkit";
import {readableOn} from "../report-access/brand.js";
import type {StudioRevision} from "./studio.js";

const escape=(s:unknown)=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const md=(s:unknown)=>String(s??"").replace(/[\r\n]/g," ").replace(/[\\|<>&*_#\[\]~]/g,"\\$&");
const names={keywords:["Requêtes SEO","SEO queries"],ranks:["Positions","Rank history"],audits:["Audits techniques","Technical audits"],geo:["Préparation GEO","GEO readiness"],technical:["Santé technique SEO","Technical SEO health"]};
const labels=(r:StudioRevision)=>{const fr=r.template.language==="fr";return {fr,L:(a:string,b:string)=>fr?a:b};};
const gantt=(r:StudioRevision)=>{if(!r.actions.length)return [];const dates=r.actions.flatMap(a=>[Date.parse(a.start),Date.parse(a.end)]),min=Math.min(...dates),max=Math.max(...dates)+86400000;return r.actions.map(a=>({a,left:100*(Date.parse(a.start)-min)/(max-min),width:100*(Date.parse(a.end)+86400000-Date.parse(a.start))/(max-min)}));};
export function studioHtml(r:StudioRevision){
 const {fr,L}=labels(r),brand=r.template.brand?.name??"GTM Growth",accent=r.template.brand?.accentColor??"#6935DC";
 const sections=r.sections.map(s=>"<section><h2>"+escape(names[s.module][fr?0:1])+"</h2><p>"+escape(s.scope)+" · "+escape(s.status)+" · "+s.rows.length+"/"+s.totalRows+"</p><p>"+escape(s.note)+"</p><table><thead><tr>"+s.columns.map(c=>"<th>"+escape(c)+"</th>").join("")+"</tr></thead><tbody>"+s.rows.map(row=>"<tr>"+row.map(c=>"<td>"+escape(c)+"</td>").join("")+"</tr>").join("")+"</tbody></table></section>").join("");
 const plan=gantt(r).map(({a,left,width})=>"<div class='task'><strong>"+escape(a.channel+" · "+a.title)+"</strong><p>"+escape(a.owner+" · "+a.start+" — "+a.end+" · "+a.criterion)+"</p><div class='track'><span style='margin-left:"+left.toFixed(3)+"%;width:"+width.toFixed(3)+"%'></span></div></div>").join("");
 return '<!doctype html><html lang="'+r.template.language+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+escape(r.title)+'</title><style>body{font:14px system-ui;color:#262144;max-width:1000px;margin:auto;padding:24px}header{background:'+accent+';color:'+readableOn(accent)+';padding:22px;border-radius:12px}section{margin:24px 0;overflow:auto}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:7px;border-bottom:1px solid #dedbe7;overflow-wrap:anywhere}th{background:#f4f1fa}.track{background:#eee;height:14px;border-radius:6px}.track span{display:block;background:'+accent+';height:14px;border-radius:6px}.task{break-inside:avoid;margin:12px 0}p{white-space:pre-wrap;overflow-wrap:anywhere}@media print{body{padding:0}thead{display:table-header-group}tr{break-inside:avoid}}</style></head><body><header><strong>'+escape(brand)+'</strong><p>'+escape(r.template.brand?.tagline??"")+'</p><h1>'+escape(r.title)+'</h1><p>v'+r.revision+' · '+escape(r.createdAt)+'</p></header><h2>'+L("Synthèse déclarée","Declared summary")+'</h2><p>'+escape(r.summary||"—")+'</p>'+sections+'<section><h2>'+L("Plan d’action proposé","Proposed action plan")+'</h2>'+plan+'</section></body></html>';
}
export function studioMarkdown(r:StudioRevision){
 const {fr,L}=labels(r),out=["# "+md(r.title),md(r.template.brand?.name??"GTM Growth")+" · v"+r.revision+" · "+r.createdAt,"## "+L("Synthèse déclarée","Declared summary"),md(r.summary||"—")];
 for(const s of r.sections){out.push("## "+names[s.module][fr?0:1],md(s.scope)+" · "+s.status+" · "+s.rows.length+"/"+s.totalRows,md(s.note),["| "+s.columns.map(md).join(" | ")+" |","| "+s.columns.map(()=>"---").join(" | ")+" |",...s.rows.map(row=>"| "+row.map(md).join(" | ")+" |")].join("\n"));}
 out.push("## "+L("Plan d’action proposé","Proposed action plan"),...r.actions.map(a=>"- "+md(a.channel+" · "+a.title+" · "+a.owner+" · "+a.start+" — "+a.end+" · "+a.criterion)));
 return out.join("\n\n")+"\n";
}
export async function studioPdf(r:StudioRevision):Promise<Buffer>{
 const {fr,L}=labels(r),accent=r.template.brand?.accentColor??"#6935DC",doc=new PDFDocument({size:"A4",margin:42,bufferPages:true}),chunks:Buffer[]=[];
 const done=new Promise<Buffer>((resolve,reject)=>{doc.on("data",c=>chunks.push(Buffer.from(c)));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject);});
 const safe=(v:unknown)=>String(v??"").replace(/[→–—]/g,"-");
 const heading=(t:string)=>{if(doc.y>700)doc.addPage();doc.moveDown(.6).fillColor("#262144").font("Helvetica-Bold").fontSize(15).text(safe(t));};
 const line=(t:string)=>{doc.fillColor("#262144").font("Helvetica").fontSize(9).text(safe(t),{lineGap:2});};
 doc.rect(0,0,doc.page.width,115).fill(accent);doc.fillColor(readableOn(accent)).font("Helvetica-Bold").fontSize(18).text(safe(r.template.brand?.name??"GTM Growth"),42,35);doc.fontSize(10).text(safe(r.template.brand?.tagline??""),42,68);doc.y=135;
 heading(r.title);line("v"+r.revision+" · "+r.createdAt);heading(L("Synthèse déclarée","Declared summary"));line(r.summary||"-");
 for(const s of r.sections){heading(names[s.module][fr?0:1]);line(s.scope+" · "+s.status+" · "+s.rows.length+"/"+s.totalRows);line(s.note);for(const row of s.rows){doc.moveDown(.3);line(row.map((v,i)=>s.columns[i]+": "+v).join(" | "));}}
 heading(L("Plan d’action proposé","Proposed action plan"));
 for(const {a,left,width} of gantt(r)){if(doc.y>690)doc.addPage();line(a.channel+" · "+a.title);line(a.owner+" · "+a.start+" - "+a.end+" · "+a.criterion);if(doc.y>735)doc.addPage();const y=doc.y,w=doc.page.width-84;doc.rect(42,y,w,8).fill("#E3DCF5");doc.rect(42+w*left/100,y,w*width/100,8).fill(accent);doc.y=y+18;}
 doc.end();return done;
}
export function renderStudio(r:StudioRevision,format:"html"|"md"|"pdf"){
 if(format==="pdf")return studioPdf(r);
 return {format,content:format==="html"?studioHtml(r):studioMarkdown(r)};
}
