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
