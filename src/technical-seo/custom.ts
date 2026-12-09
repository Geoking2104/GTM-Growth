import {z} from "zod";
import {HtmlDoc} from "../geo/html.js";
export const customRuleSchema=z.object({
 id:z.string().regex(/^[a-z][a-z0-9-]{0,39}$/),
 pathPrefix:z.string().max(200).regex(/^\/[a-zA-Z0-9/_\-.]*$/).default("/"),
 tag:z.string().regex(/^[a-z][a-z0-9-]{0,39}$/),
 attribute:z.enum(["none","id","class","name","itemprop","role","type","rel"]).default("none"),
 attributeValue:z.string().max(100).default(""),
 text:z.string().max(200).default(""),
 expect:z.enum(["present","absent"]),
 required:z.boolean().default(false)
}).strict().refine(r=>r.attribute==="none"?!r.attributeValue:!!r.attributeValue,{message:"Attribute value required only when attribute selected"});
export const customRulesSchema=z.array(customRuleSchema).max(12).refine(a=>new Set(a.map(r=>r.id)).size===a.length,{message:"Duplicate custom rule IDs"});
export type CustomRule=z.infer<typeof customRuleSchema>;
export type CustomFinding={id:string;status:"pass"|"fail"|"unknown"|"not-applicable";matches?:number};
const scope=(r:CustomRule,url:string)=>{const p=new URL(url).pathname;return r.pathPrefix==="/"||p===r.pathPrefix||p.startsWith(r.pathPrefix.endsWith("/")?r.pathPrefix:r.pathPrefix+"/");};
/** No arbitrary CSS/regex, JavaScript, extraction, network calls or raw excerpts. */
export function customFindings(rules:CustomRule[],url:string,html:string|null):CustomFinding[]{
 if(!rules.length)return [];
 let doc:HtmlDoc|null=null;
 if(html!==null&&Buffer.byteLength(html)<=1024*1024)try{doc=HtmlDoc.parse(html);}catch{/* unknown */}
 return rules.map(r=>{
  if(!scope(r,url))return {id:r.id,status:"not-applicable"};
  if(!doc)return {id:r.id,status:"unknown"};
  try{
   const nodes=doc.all(r.tag);if(nodes.length>10000)return {id:r.id,status:"unknown"};
   const matches=nodes.filter(n=>(r.attribute==="none"||(r.attribute==="class"||r.attribute==="rel"?(n.attrs[r.attribute]??"").split(/\s+/).includes(r.attributeValue):n.attrs[r.attribute]===r.attributeValue))&&(!r.text||doc!.textOf(n).includes(r.text))).length;
   return {id:r.id,status:(r.expect==="present"?matches>0:matches===0)?"pass":"fail",matches};
  }catch{return {id:r.id,status:"unknown"};}
 });
}
export function customAcceptance(rules:CustomRule[],pages:{url:string;custom?:CustomFinding[]}[],partial:boolean){
 const required=rules.filter(r=>r.required);
 const results=required.map(r=>{
  const selected=pages.filter(p=>scope(r,p.url));
  const failures=selected.filter(p=>p.custom?.find(f=>f.id===r.id)?.status!=="pass");
  return {id:r.id,checked:selected.length,failedOrUnknown:failures.length,status:!selected.length||failures.length||partial?"blocked":"passed"};
 });
 return {status:!required.length?"not-configured":results.some(r=>r.status==="blocked")?"blocked":"passed",results};
}
