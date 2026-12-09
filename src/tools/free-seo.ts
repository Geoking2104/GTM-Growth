import { z } from "zod";
import type { ToolDefinition } from "./index.js";
import { strict } from "./schema.js";
import { success, fail } from "./response.js";
import { currentMcpAuth, hasScope, MCP_READ_SCOPES } from "../mcp/context.js";
import { projectMemory, freeKeywordResearch } from "../console/free-seo.js";
import { rankHistory } from "../console/free-rank-history.js";
import { promptResearch } from "../console/free-prompt-research.js";
import { siteAuditList,siteTechnicalRules,siteTechnicalFindings,siteTechnicalGate } from "../console/site-audit-pro.js";
import type { HandlerContext } from "../console/util.js";

/** Only an OAuth user with an explicit, current tenant membership may read private research.
 * No static token, unscoped stdio, platform enumeration or agent impersonation. */
function context(body: Record<string,unknown>): HandlerContext {
 const auth=currentMcpAuth(),tenant=auth?.tenant;
 if(auth?.mode!=="oauth"||!tenant||auth.platformAdmin||!hasScope(auth,MCP_READ_SCOPES)||!auth.sub||auth.sub.startsWith("service-account-"))throw Error("FREE_SEO_MEMBER_OAUTH_REQUIRED");
 const member=auth.memberships.find(m=>m.id===tenant.id);
 if(!member)throw Error("FREE_SEO_MEMBER_OAUTH_REQUIRED");
 return {url:"",body,user:{sub:auth.sub},tenancy:{tenant,role:member.role,memberships:auth.memberships,platformAdmin:false}} as HandlerContext;
}
function read(fn:(ctx:HandlerContext)=>unknown){return async (args:Record<string,unknown>)=>{try{return success(fn(context(args)));}catch(e){return fail(e);}};}
export const freeSeoTools:ToolDefinition[]=[
 {name:"free_seo.technical_rules",description:"Read the independent technical SEO rule registry and bilingual fixes; member OAuth only.",schema:strict({}),handler:read(siteTechnicalRules)},
 {name:"free_seo.technical_findings",description:"Read paged retained technical evidence for a verified site audit. Unknown is not a pass. Member OAuth only.",schema:strict({id:z.string().uuid(),offset:z.number().int().min(0).max(100).optional(),limit:z.number().int().min(1).max(20).optional()}),handler:read(siteTechnicalFindings)},
 {name:"free_seo.technical_gate",description:"Evaluate required technical rules over two comparable retained samples, no external writes. Member OAuth only.",schema:strict({previous:z.string().uuid(),current:z.string().uuid(),required:z.array(z.string().max(80)).min(1).max(64),minimumCoverage:z.number().min(0).max(100).optional()}),handler:read(siteTechnicalGate)},
 {name:"free_seo.project_memory",description:"Read the selected member workspace business memory. OAuth only; no external calls or writes.",schema:strict({}),handler:read(projectMemory)},
 {name:"free_seo.keywords",description:"Explore retained first-party query/page evidence and lexical clusters. Unknown market volume, CPC and difficulty remain null. OAuth member only.",schema:strict({source:z.enum(["gsc","bing"]).optional(),scope:z.string().max(2048).optional(),period:z.string().max(100).optional(),seed:z.string().max(200).optional()}),handler:read(freeKeywordResearch)},
 {name:"free_seo.rank_history",description:"Read comparable imported rank samples, grouped by market, engine, language, device and depth. OAuth member only.",schema:strict({cohort:z.string().length(64).optional()}),handler:read(rankHistory)},
 {name:"free_seo.prompt_hypotheses",description:"Generate deterministic buyer-question hypotheses from retained authorised search evidence or user topics. No AI demand estimates or collection. OAuth member only.",schema:strict({language:z.enum(["fr","en"]),brandId:z.string().max(100).optional(),seeds:z.array(z.string().trim().min(2).max(200)).max(20).optional()}),handler:read(promptResearch)},
 {name:"free_seo.site_audits",description:"List retained verified-domain static crawl jobs with progress. OAuth member only; does not launch a crawl.",schema:strict({}),handler:read(siteAuditList)},
];
