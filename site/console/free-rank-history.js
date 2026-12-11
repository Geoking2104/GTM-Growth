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
/** G01.06 — Trend detection, geographic/offer segmentation and opportunity
 * heatmaps over the same saved samples. Trends compare two equal-size
 * windows inside one matched cohort; every cohort, segment and cell
 * discloses its compared sample; no volume, CPC or difficulty is invented. */
export function renderTrendHeatmap(api){
 const root=el("details","decision-details free-trend-heatmap-panel"),message=el("p","c-note"),output=el("div");
 const engine=el("input");engine.size=10;engine.placeholder=L("Moteur","Engine");
 const market=el("input");market.size=10;market.placeholder=L("Marché","Market");
 const locale=el("input");locale.size=10;locale.placeholder=L("Langue","Locale");
 const device=el("input");device.size=10;device.placeholder=L("Appareil","Device");
 const depth=el("input");depth.size=6;depth.placeholder=L("Profondeur","Depth");
 const win=el("input");win.size=4;win.type="number";win.min="1";win.max="6";win.value="1";win.title=L("Relevés par fenêtre comparable","Samples per comparison window");
 const run=el("button","btn btn-small",L("Détecter les tendances","Detect trends"));run.type="button";message.setAttribute("role","status");
 root.append(el("summary","",L("Tendances, segmentations et heatmap des opportunités","Trends, segmentation and opportunity heatmap")),
  el("p","c-note",L("Fenêtres de même taille au sein d’une même cohorte. Échantillon minimal divulgué ; aucune métrique de volume, CPC ou difficulté inventée.","Equal-size windows within one matched cohort. Minimum sample disclosed; no invented volume, CPC or difficulty metric.")),
  engine,market,locale,device,depth,win,run,message,output);
 run.onclick=async()=>{run.disabled=true;output.replaceChildren();
  try{
   const body={window:Number(win.value)||1};
   for(const [key,input] of [["engine",engine],["market",market],["locale",locale],["device",device]]){const value=input.value.trim();if(value)body[key]=value;}
   const depthValue=depth.value.trim();if(depthValue)body.depth=Number(depthValue);
   const d=await api("/decision/free-rank-trends",body);
   for(const note of d.notes||[])output.append(el("p","c-note",note));
   if(!d.cohorts.length){message.textContent=L("Aucun relevé comparable pour ces filtres.","No comparable sample for these filters.");return;}
   message.textContent=d.matchedCohorts+" "+L("cohorte(s) appariée(s) · fenêtre de","matched cohort(s) · window of")+" "+d.windowSize+" "+L("relevé(s) · échantillon minimal :","sample(s) · minimum sample:")+" "+d.minComparedSample;
   for(const cohort of d.cohorts){
    const dims=[cohort.dimensions.engine,cohort.dimensions.market,cohort.dimensions.locale,cohort.dimensions.device,cohort.dimensions.depth].join(" · ");
    const box=el("article","free-seo-observation");
    box.append(el("strong","",dims));
    box.append(el("p","c-note",cohort.snapshots+" "+L("relevé(s) · méthode","sample(s) · method")+" "+d.method+" · "+L("import locataire · lignes soumises uniquement","tenant import · submitted rows only")+" · "+L("coût tiers : ","third-party cost: ")+d.thirdPartyCostUsd+" $"));
    box.append(el("p","c-note",cohort.windowsComparable
     ?L("Fenêtres comparables : ","Comparable windows: ")+cohort.windowA.from+"→"+cohort.windowA.to+" "+L("vs","vs")+" "+cohort.windowB.from+"→"+cohort.windowB.to
     :L("Fenêtres non comparables : ","Windows not comparable: ")+cohort.snapshots+" "+L("relevé(s), il en faut","sample(s), need")+" "+cohort.needsSnapshots));
    for(const date of cohort.dates)box.append(el("p","c-note",date.date+" : "+date.rows+" "+L("requête(s) dans le relevé","quer(y|ies) in the sample")));
    box.append(el("p","c-note",cohort.keywordsCompared+" "+L("requête(s) comparée(s) sur","compared quer(y|ies) out of")+" "+cohort.keywordsTotal+" "+L("observée(s) · statut : ","observed · status: ")+cohort.sampleStatus+(cohort.beyondPageOne?" · "+cohort.beyondPageOne+" "+L("au-delà de la position","beyond position")+" "+(d.pageOneResults??10):"")));
    for(const t of cohort.trends)box.append(el("p","c-note",t.query+" · "+t.intent+" · "+(t.positionA??"—")+"→"+(t.positionB??"—")+" · "+L("évolution : ","change: ")+(t.delta===null?"—":(t.delta>0?"+"+t.delta:String(t.delta)))+" · "+t.status));
    output.append(box);
   }
   if(d.geographicSegments?.length){const groups=el("details","decision-details");groups.append(el("summary","",L("Segmentation géographique (marché · langue)","Geographic segmentation (market · locale)")));
    for(const seg of d.geographicSegments){groups.append(el("strong","",seg.market+" · "+seg.locale),el("p","c-note",seg.keywordsCompared+" "+L("requête(s) comparée(s) · ","compared quer(y|ies) · ")+seg.improving+" "+L("en hausse,","improving,")+" "+seg.declining+" "+L("en baisse,","declining,")+" "+seg.stable+" "+L("stables · statut : ","stable · status: ")+seg.sampleStatus));
     for(const c of seg.cohorts)groups.append(el("p","c-note",L("dont cohorte ","including cohort ")+c.dimensions.engine+" · "+c.dimensions.device+" · "+c.dimensions.depth+" : "+c.keywordsCompared+" "+L("comparée(s)","compared")));
     for(const x of seg.excluded)groups.append(el("p","c-note",L("cohorte exclue (fenêtres non comparables) : ","excluded cohort (windows not comparable): ")+x.dimensions.engine+" · "+x.dimensions.device+" · "+x.snapshots+"/"+x.needsSnapshots));}
    output.append(groups);}
   if(d.offerSegments?.length){const groups=el("details","decision-details");groups.append(el("summary","",L("Segmentation offre (intentions observées)","Offer segmentation (observed intents)")));
    for(const seg of d.offerSegments)groups.append(el("p","c-note",seg.intent+" : "+seg.keywordsCompared+" "+L("requête(s) comparée(s) sur","compared quer(y|ies) out of")+" "+seg.keywordsTotal+" "+L("observée(s) · ","observed · ")+seg.improving+" "+L("en hausse,","improving,")+" "+seg.declining+" "+L("en baisse · statut : ","declining · status: ")+seg.sampleStatus));
    output.append(groups);}
   if(d.heatmap?.length){const groups=el("details","decision-details");groups.append(el("summary","",L("Heatmap des opportunités (marché · langue · intention)","Opportunity heatmap (market · locale · intent)")));
    for(const cell of d.heatmap)groups.append(el("p","c-note",cell.market+" · "+cell.locale+" · "+cell.intent+" : "+cell.keywordsCompared+" "+L("comparée(s) · ","compared · ")+cell.improving+" "+L("en hausse,","improving,")+" "+cell.declining+" "+L("en baisse,","declining,")+" "+cell.beyondPageOne+" "+L("au-delà de la position 10 · niveau : ","beyond position 10 · level: ")+cell.level));
    output.append(groups);}
  }catch(err){message.textContent=err.message;}finally{run.disabled=false;}};
 return root;
}
