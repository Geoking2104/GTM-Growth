import type { HandlerContext } from "../console/util.js";
import type { StudioSection } from "./studio.js";
import { decisionPrincipal } from "../console/decision-context.js";
import { socialPrincipal } from "../console/social.js";
import { analyticsReport } from "../social/service.js";
import { readState } from "../social/store.js";
import { latestDataset } from "../console/ai-visibility-store.js";
import { summarize, type Dataset } from "../console/ai-visibility.js";
import { tenantOwnsUrl } from "../tenants/store.js";
import { listCompetitorPanels, listPanelCohorts, listPanelObservations } from "../console/competitor-research-store.js";
import { latestObservations } from "../console/competitor-research.js";

type Extra = "social" | "competitors" | "engines";
const value = (n: number | null) => n == null ? "—" : String(n);
const pct = (n: number | null) => n == null ? "—" : n.toFixed(1) + "%";
const host = (url?:string) => {
  try {return new URL(url ?? "").hostname.toLowerCase().replace(/^www\./,"");}
  catch {return "";}
};

// Only retained evidence. No provider calls, raw answers, IDs, captions or credentials.
export function collectChannel(ctx: HandlerContext, module: Extra, fr: boolean): StudioSection {
  const {tenant} = decisionPrincipal(ctx,true);
  const L = (a:string,b:string) => fr ? a : b;
  const section = (scope:string, columns:string[], rows:string[][], note:string):StudioSection =>
    ({module,scope,columns,rows:rows.slice(0,100),totalRows:rows.length,status:rows.length?"available":"unavailable",note});
  if (module === "social") {
    const now=Date.now(), day=(n:number)=>new Date(now-86400000*n).toISOString().slice(0,10);
    const from=day(28),to=day(1);
    const result=analyticsReport(socialPrincipal(ctx),{from,to});
    const posts = new Map(readState(tenant.id).posts.map(p=>[p.id,p]));
    const platform=(postId:string,accountId:string)=>{
      const post=posts.get(postId);
      if(!post || !tenantOwnsUrl(tenant,post.productUrl))return;
      return post.variants.find(v=>v.accountId===accountId)?.platform;
    };
    const rows:string[][]=[];
    for (const r of result.rows) {
      const network=platform(r.postId,r.accountId);
      if(!network)continue;
      rows.push([r.date, network,r.kind,
        [r.impressions,r.reach,r.clicks].map(value).join(" / "),
        [r.likes,r.comments,r.shares,r.saves].map(value).join(" / "),
        pct(r.ctr)+" / "+pct(r.engagementRate),value(r.ga4Sessions)+" / "+value(r.ga4Conversions)]);
    }
    for (const p of result.providerMetrics) {
      const network=platform(p.postId,p.accountId);
      if(!network || p.error)continue;
      for(const m of p.series)for(const d of m.data){
        if(!/^-?\d+(?:\.\d+)?$/.test(d.total))continue;
        rows.push([d.date.slice(0,10),network,"Postiz · "+m.label.slice(0,60)+" = "+d.total.slice(0,24),"—","—","—","—"]);
      }
    }
    return section(from+" – "+to+" UTC",
      ["Date",L("Réseau","Network"),L("Source / série","Source / series"),L("Impressions / portée / clics","Impressions / reach / clicks"),
      L("J’aime / commentaires / partages / sauvegardes","Likes / comments / shares / saves"),
      "CTR / Engagement",L("Sessions / conversions GA4","GA4 sessions / conversions")],
      rows.sort((a,b)=>b[0].localeCompare(a[0])),
      L("28 jours complets. Une ligne par relevé ou point fournisseur. CTR et interactions rapportés aux impressions. Les audiences ne se cumulent pas. — = inconnu.",
      "28 complete days. One row per observation or provider point. Clicks and interactions divided by impressions. Audiences are not additive. — = unknown."));
  }
  if(module==="competitors"){
    const rows:string[][]=[];
    for(const panel of listCompetitorPanels(tenant.id)){
      if(panel.status!=="active" || !tenantOwnsUrl(tenant,"https://"+panel.ownDomain))continue;
      const cohort=listPanelCohorts(tenant.id,panel.id).at(-1)?.cohort;
      if(!cohort)continue;
      const domains=new Set([panel.ownDomain,...panel.competitors.map(c=>c.domain)]);
      const scope=[panel.ownDomain,cohort.engine,cohort.market,cohort.locale,cohort.device,cohort.depth,cohort.windowStart,cohort.windowEnd].join(" · ");
      for(const r of latestObservations(listPanelObservations(tenant.id,panel.id,cohort)).values()){
        if(domains.has(r.domain)) rows.push([scope,r.keyword,r.domain,value(r.position),r.observedAt,r.method]);
      }
    }
    return section(L("Dernière période par panel actif","Latest window per active panel"),
      [L("Domaine et périmètre","Domain and scope"),L("Requête","Query"),L("Domaine observé","Observed domain"),"Position","Date",L("Méthode","Method")],
      rows,L("Comparer uniquement les lignes de même requête et de même périmètre. — = position inconnue.","Compare only the same query within one scope. — = unknown position."));
  }
  const data=latestDataset<Dataset>(tenant.id);
  const rows:string[][]=[];
  if(data)for(const source of new Set(data.observations.map(r=>r.source))){
    const group=summarize(data,source);
    const dates=group.responses.map(r=>r.observedAt.slice(0,10)).sort();
    const eligible=group.responses.filter(r=>r.citationMetadata==="available" && Array.isArray(r.citations));
    for(const brand of data.brands){
      const metric=group.counts.find(r=>r.brand===brand.name)!;
      const domain=host(brand.website);
      const cited=eligible.filter(r=>r.citations?.some(u=>host(u)===domain || host(u).endsWith("."+domain))).length;
      rows.push([source,brand.name,dates[0]+" – "+dates.at(-1),metric.count+" / "+group.total,
        pct(group.presenceDenominator?100*metric.count/group.presenceDenominator:null),
        domain && eligible.length?cited+" / "+eligible.length:"—",
        [group.provenance.imported,group.provenance.collected,group.provenance.unverified].join(" / ")]);
    }
  }
  return section(data?.createdAt??L("Aucun panel","No panel"),
    [L("Moteur / source","Engine / source"),L("Marque","Brand"),L("Période","Period"),L("Mentions / réponses","Mentions / answers"),
      L("Part de voix","Share of voice"),L("Citations / vérifiables","Citations / eligible"),L("Import / collecte / incertain","Imported / collected / unverified")],
    rows,L("Dernier panel enregistré. Mentions non rejetées, une par marque et réponse. Les citations exigent un domaine et des liens vérifiables.","Latest saved panel. Non-rejected mentions, once per brand per answer. Citations require a domain and verifiable links."));
}
