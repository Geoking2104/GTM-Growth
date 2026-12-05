import {expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {tools,handleToolCall} from "../src/tools/index.js";
import {runWithMcpAuth,type McpAuthContext} from "../src/mcp/context.js";
const slugs=["seo-project-setup","seo-coach","keyword-research","keyword-clustering","competitive-landscape","competitor-analysis","link-prospecting","seo-audit","ai-prompt-research","ai-visibility-audit","geo-readiness","aeo-content-writer","ai-crawler-analysis","local-seo","ga4-analytics","gtm-tracking-audit","campaign-strategist","social-growth","seo-report","crm-journey","ecommerce-growth","growth-orchestrator","accessibility-audit","website-security-audit","seo-release-regression","international-seo","mobile-first-audit","javascript-seo-audit","web-performance-audit","image-seo-audit","internal-link-optimization","eeat-trust-audit","html-validation-audit","custom-audit-rules"];
it("has 34 standalone skills with real documented tool contracts",()=>{
 const names=new Set(tools.map(t=>t.name));
 for(const slug of slugs){
   const text=readFileSync(new URL("../skills/"+slug+"/SKILL.md",import.meta.url),"utf8");
   expect(text).toContain("name: "+slug);
   for(const [,name] of text.matchAll(/^- `([a-z0-9_.]+)`$/gm))expect(names.has(name),slug+": "+name).toBe(true);
 }
});
it("refuses private SEO tool calls without explicit member OAuth",async()=>{
 const args={};
 expect((await handleToolCall("free_seo.project_memory",args)).isError).toBe(true);
 const auth={mode:"static",sub:"operator",scopes:["mcp:read"],tenant:null,role:"operator",platformAdmin:true,memberships:[]} as McpAuthContext;
 expect((await runWithMcpAuth(auth,()=>handleToolCall("free_seo.project_memory",args))).isError).toBe(true);
});
