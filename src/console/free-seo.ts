import { z } from "zod";
import { decisionPrincipal, ownedPage } from "./decision-context.js";
import { changeDecision, readDecision, logDecision, type IntentEvidence } from "./decision-store.js";
import { clusterTopics, compareImportedRanks } from "./free-seo-analysis.js";
import { freeBacklinkRoutes } from "./free-backlinks.js";
import { freeBacklinkHistoryRoutes } from "./free-backlink-history.js";
import { freePromptRoutes } from "./free-prompt-research.js";
import { freeRankHistoryRoutes } from "./free-rank-history.js";
import { competitorRankHistoryRoutes } from "./competitor-rank-history.js";
import { freeTrendHeatmapRoutes } from "./free-trend-heatmap.js";
import { freeCompetitorMonitorRoutes } from "./free-competitor-monitor.js";
import { siteAuditProRoutes } from "./site-audit-pro.js";
import { tokens } from "./keywords.js";
import type { ConsoleRoute, HandlerContext } from "./util.js";

/** Local analysis only. No HTTP, paid provider, credentials or inferred search volume. */
const textField = z.string().trim().max(4000);
const memorySchema = z.object({
  business: textField, goal: textField, positioning: textField, audience: textField,
  writingPreferences: textField,
  competitors: z.array(z.string().trim().min(1).max(253)).max(30),
  keyPages: z.array(z.string().url().max(2048)).max(50),
}).strict();
export type GrowthMemory = z.infer<typeof memorySchema>;
const emptyMemory = (): GrowthMemory => ({business:"",goal:"",positioning:"",audience:"",writingPreferences:"",competitors:[],keyPages:[]});
const inputSchema = z.object({revision:z.number().int().nonnegative(), memory:memorySchema}).strict();
export function projectMemory(ctx: HandlerContext) {
  const who = decisionPrincipal(ctx), state = readDecision(who.tenant.id);
  const saved = state.growthMemory;
  const memory = saved?.memory ?? emptyMemory();
  return { revision: saved?.revision ?? 0, memory: {...memory, keyPages: memory.keyPages.filter(url => {
    try { ownedPage(ctx,url); return true; } catch { return false; }
  })}, updatedAt: saved?.updatedAt ?? null, editable: who.admin };
}
export function saveProjectMemory(ctx: HandlerContext) {
  const who = decisionPrincipal(ctx,true), input = inputSchema.parse(ctx.body);
  const keyPages = [...new Set(input.memory.keyPages.map(url => ownedPage(ctx,url)))];
  const competitors = [...new Set(input.memory.competitors.map(v => v.toLowerCase()))];
  for (const host of competitors) if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(host)) throw new Error("INVALID_COMPETITOR_DOMAIN");
  return changeDecision(who.tenant.id,s => {
    if ((s.growthMemory?.revision ?? 0) !== input.revision) throw new Error("DECISION_CHANGED");
    const updatedAt = new Date().toISOString();
    s.growthMemory = {revision:input.revision+1,memory:{...input.memory,competitors,keyPages},updatedAt};
    logDecision(s,who.actor,"growth-memory-saved",String(s.growthMemory.revision));
    return {...s.growthMemory,editable:true};
  });
}
const researchSchema = z.object({seed:z.string().trim().max(200).default(""), source:z.enum(["gsc","bing"]).default("gsc"), scope:z.string().max(2048).optional(),period:z.string().max(100).optional()}).strict();
const metric = (n: number | null) => typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
export function analyseKeywords(evidence: IntentEvidence[], seed = "") {
  const needle = tokens(seed);
  const groups = new Map<string, IntentEvidence[]>();
  for (const row of evidence) {
    if (!row.query.trim() || (needle.length && !needle.every(t => tokens(row.query).includes(t)))) continue;
    const key = row.query.trim().toLowerCase();
    const group = groups.get(key) ?? [];
    group.push(row); groups.set(key,group);
  }
  return [...groups.values()].map(group => {
    const pages = [...new Set(group.map(row => row.page).filter((page): page is string => !!page))];
    const observations = group.map(row => ({id:row.id,page:row.page,clicks:metric(row.clicks),impressions:metric(row.impressions),position:metric(row.position),observedAt:row.observedAt}));
    // Do not sum query/page impressions: multiple pages can appear on one SERP.
    const best = observations.reduce<number | null>((v,row) => row.position === null || row.position < 1 ? v : v === null ? row.position : Math.min(v,row.position),null);
    const query = group[0].query;
    const intent = /\b(prix|tarif|acheter|devis|price|buy|quote)\b/i.test(query) ? "transactional" : /\b(comparatif|avis|versus|vs|best|meilleur|review)\b/i.test(query) ? "commercial" : /\b(comment|pourquoi|how|why|what|guide)\b/i.test(query) ? "informational" : null;
    return {query,pages,observations,bestObservedPagePosition:best,multiplePages:pages.length>1,intentHypothesis:intent,marketVolume:null,keywordDifficulty:null,cpc:null};
  }).sort((a,b)=>(a.bestObservedPagePosition??Infinity)-(b.bestObservedPagePosition??Infinity)||a.query.localeCompare(b.query));
}
export function freeKeywordResearch(ctx: HandlerContext) {
  const who = decisionPrincipal(ctx), input = researchSchema.parse(ctx.body);
  const allowed = input.source === "gsc" ? who.tenant.gscProperties : who.tenant.bingSites ?? [];
  if (input.scope && !allowed.includes(input.scope)) throw new Error("DECISION_ACCESS");
  const scope = input.scope ?? allowed[0] ?? null;
  const rows = readDecision(who.tenant.id).evidence.filter(e => e.source===input.source && e.sourceScope===scope).filter(e=>{
    if (!e.page) return true;
    try { ownedPage(ctx,e.page); return true; } catch { return false; }
  });
  const periods = [...new Set(rows.map(r=>r.period))].sort().reverse();
  const period = input.period ?? periods[0] ?? null;
  const researchRows=analyseKeywords(rows.filter(r=>r.period===period),input.seed);
  return {source:input.source,scope,period,periods,sourceStatus:!scope?"not-configured":!rows.length?"no-retained-evidence":"available",
    rows:researchRows, clusters:clusterTopics(researchRows), coverage:"retained-query-page-sample", thirdPartyCostUsd:0,
    limits:["Not market-wide demand","Multiple pages are a review signal, not proven cannibalization","Intent is a lexical hypothesis"]};
}
export const freeSeoRoutes: ConsoleRoute[] = [
  ...freeBacklinkRoutes,
  ...freeBacklinkHistoryRoutes,
  ...siteAuditProRoutes,
  ...freePromptRoutes,
  ...freeRankHistoryRoutes,
  ...competitorRankHistoryRoutes,
  ...freeTrendHeatmapRoutes,
  ...freeCompetitorMonitorRoutes,
  {path:"/decision/growth-memory",needsUrl:false,handler:async ctx=>projectMemory(ctx)},
  {path:"/decision/growth-memory/save",needsUrl:false,adminOnly:true,handler:async ctx=>saveProjectMemory(ctx)},
  {path:"/decision/free-rank-comparison",needsUrl:false,handler:async ctx=>compareImportedRanks(ctx)},
  {path:"/decision/free-keywords",needsUrl:false,handler:async ctx=>freeKeywordResearch(ctx)},
];
