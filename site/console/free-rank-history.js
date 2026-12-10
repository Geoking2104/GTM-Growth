import {el} from "./render.js";
import {LANG} from "./i18n.js";
const L=(fr,en)=>LANG==="fr"?fr:en;
export function renderRankHistory(api){
 const root=el("details","decision-details free-history-panel"),cohort=el("select"),message=el("p","c-note"),output=el("div");
 const refresh=el("button","btn btn-small",L("Lire l’historique","Read history"));refresh.type="button";message.setAttribute("role","status");
 root.append(el("summary","",L("Historique des positions importées","Imported rank history")),el("p","c-note",L("Comparaison uniquement entre relevés de même périmètre. Une absence reste inconnue.","Comparison only within the same sample scope. Missing observations stay unknown.")),cohort,refresh,message,output);
 refresh.onclick=async()=>{refresh.disabled=true;output.replaceChildren();try{const d=await api("/decision/free-rank-history",{cohort:cohort.value||undefined});cohort.replaceChildren();for(const c of d.cohorts){const o=el("option","",[c.engine,c.market,c.language,c.device,c.depth].join(" · "));o.value=c.id;cohort.append(o);}cohort.value=d.selected||"";
 message.textContent=d.dates.length+" "+L("relevés · échantillons importés","samples · imported observations");
 for(const row of d.rows){const box=el("article","free-seo-observation");box.append(el("strong","",row.query),el("p","c-note",row.points.map(p=>p.date+": "+(p.position??"—")).join(" · ")),el("p","c-note",L("Évolution (places gagnées) : ","Change (positions gained): ")+(row.delta??"—")));output.append(box);}
 }catch(err){message.textContent=err.message;}finally{refresh.disabled=false;}};
 cohort.onchange=()=>refresh.click();return root;
}
/** G01.04 — Competitor rank and positioning history over the same saved
 * samples. Comparisons stay within one matched cohort (engine, market,
 * language, device, depth); an omitted row is never proof of absence. */
export function renderCompetitorRankHistory(api){
 const root=el("details","decision-details free-competitor-history-panel"),message=el("p","c-note"),output=el("div");
 const engine=el("input");engine.size=12;engine.placeholder=L("Moteur","Engine");
 const market=el("input");market.size=12;market.placeholder=L("Marché","Market");
 const locale=el("input");locale.size=12;locale.placeholder=L("Langue","Locale");
 const device=el("input");device.size=12;device.placeholder=L("Appareil","Device");
 const depth=el("input");depth.size=8;depth.placeholder=L("Profondeur","Depth");
 const compare=el("button","btn btn-small",L("Comparer les cohortes","Compare cohorts"));compare.type="button";message.setAttribute("role","status");
 root.append(el("summary","",L("Historique des positions concurrentes (relevés importés)","Competitor position history (imported samples)")),
  el("p","c-note",L("Comparaison uniquement entre relevés de même cohorte (moteur, marché, langue, appareil, profondeur). Une ligne omise n'est pas une preuve d'absence.","Comparison only between samples of the same cohort (engine, market, language, device, depth). An omitted row is not proof of absence.")),
  engine,market,locale,device,depth,compare,message,output);
 const pointText=(p)=>p.present?p.date+": "+p.position+(p.page?" ("+p.page+")":""):p.date+": "+L("absent du relevé","absent from sample");
 compare.onclick=async()=>{compare.disabled=true;output.replaceChildren();
  try{
   const body={};
   for(const [key,input] of [["engine",engine],["market",market],["locale",locale],["device",device]]){const value=input.value.trim();if(value)body[key]=value;}
   const depthValue=depth.value.trim();if(depthValue)body.depth=Number(depthValue);
   const d=await api("/decision/free-rank-history/competitors",body);
   if(d.note)output.append(el("p","c-note",d.note));
   if(!d.cohorts.length){message.textContent=L("Aucun relevé comparable pour ces filtres.","No comparable sample for these filters.");return;}
   message.textContent=d.matchedCohorts+" "+L("cohorte(s) appariée(s)","matched cohort(s)");
   for(const cohort of d.cohorts){
    const dims=[cohort.dimensions.engine,cohort.dimensions.market,cohort.dimensions.locale,cohort.dimensions.device,cohort.dimensions.depth].join(" · ");
    const box=el("article","free-seo-observation");
    box.append(el("strong","",dims),el("p","c-note",cohort.snapshots+" "+L("relevé(s) · méthode","sample(s) · method")+" "+d.method+" · "+L("import locataire · lignes soumises uniquement","tenant import · submitted rows only")+" · "+L("coût tiers : ","third-party cost: ")+d.thirdPartyCostUsd+" $"));
    for(const date of cohort.dates)box.append(el("p","c-note",date.date+" : "+date.rows+" "+L("requête(s) dans le relevé","quer(y|ies) in the sample")));
    for(const row of cohort.queries){
     box.append(el("strong","",row.query));
     box.append(el("p","c-note",L("Propre domaine : ","Own domain: ")+row.own.map((p)=>p.date+": "+(p.position??"—")+(p.page?" ("+p.page+")":"")).join(" · ")));
     for(const rival of row.competitors)box.append(el("p","c-note",rival.domain+" : "+rival.points.map(pointText).join(" · ")+" · "+L("Évolution (places gagnées) : ","Change (positions gained): ")+(rival.delta===null?"—":(rival.delta>0?"+"+rival.delta:String(rival.delta)))+" · "+rival.observed+" "+L("observation(s)","observation(s)")+" · "+rival.omitted+" "+L("ligne(s) omise(s) (absence ≠ preuve)","omitted row(s) (absence is not proof)")));
    }
    output.append(box);
   }
  }catch(err){message.textContent=err.message;}finally{compare.disabled=false;}};
 return root;
}
