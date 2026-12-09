import {el} from "./render.js";
import {LANG} from "./i18n.js";
const L=(fr,en)=>LANG==="fr"?fr:en;
const allowed=["none","id","class","name","itemprop","role","type","rel"];
export function customRuleEditor({editable}){
 const root=el("details","decision-details custom-rule-editor"),list=el("div"),rows=[];let serial=0;
 root.append(el("summary","",L("Contrôles personnalisés (facultatifs)","Custom checks (optional)")),el("p","c-note",L("12 contrôles littéraux maximum, figés à la création. Aucun secret ni expression exécutable. Hors score SEO.","Up to 12 literal checks, frozen at creation. No secrets or executable expressions. Separate from SEO score.")),list);
 function add(){
  if(!editable||rows.length>=12)return;
  const item=el("fieldset","free-seo-observation"),row={item};
  item.append(el("legend","",L("Règle","Rule")+" "+(rows.length+1)));
  function field(key,label,value,type="text"){
   const labelNode=el("label","decision-field",label),x=el("input");x.type=type;x.value=value;x.disabled=!editable;x.name="custom-"+key;labelNode.append(x);item.append(labelNode);row[key]=x;return x;
  }
  function select(key,label,values){const l=el("label","decision-field",label),s=el("select");s.name="custom-"+key;for(const value of values){const o=el("option","",value);o.value=value;s.append(o);}l.append(s);item.append(l);row[key]=s;return s;}
  const id=field("id",L("Identifiant","Identifier"),"rule-"+(++serial));id.maxLength=40;id.pattern="[a-z][a-z0-9-]{0,39}";id.required=true;
  const path=field("pathPrefix",L("Préfixe de page","Page prefix"),"/");path.maxLength=200;path.required=true;
  const tag=field("tag",L("Balise HTML","HTML tag"),"meta");tag.maxLength=40;tag.pattern="[a-z][a-z0-9-]{0,39}";tag.required=true;
  const attribute=select("attribute",L("Attribut","Attribute"),allowed);
  const av=field("attributeValue",L("Valeur littérale de l’attribut","Literal attribute value"),"");av.maxLength=100;av.disabled=true;
  attribute.onchange=()=>{av.disabled=attribute.value==="none";av.required=!av.disabled;if(av.disabled)av.value="";};
  const text=field("text",L("Texte littéral (facultatif)","Literal text (optional)"),"");text.maxLength=200;
  select("expect",L("Attendu","Expected"),["present","absent"]);
  const required=field("required",L("Obligatoire pour la recette","Required for acceptance"),"","checkbox");required.checked=true;
  const remove=el("button","btn btn-small",L("Retirer","Remove"));remove.type="button";remove.onclick=()=>{rows.splice(rows.indexOf(row),1);item.remove();addButton.disabled=false;};item.append(remove);rows.push(row);list.append(item);addButton.disabled=rows.length>=12;
 }
 const addButton=el("button","btn btn-small",L("Ajouter un contrôle","Add check"));addButton.type="button";addButton.disabled=!editable;addButton.onclick=add;root.append(addButton);
 return {root,values:()=>rows.map(r=>({id:r.id.value,pathPrefix:r.pathPrefix.value,tag:r.tag.value,attribute:r.attribute.value,attributeValue:r.attribute.value==="none"?"":r.attributeValue.value,text:r.text.value,expect:r.expect.value,required:r.required.checked}))};
}
