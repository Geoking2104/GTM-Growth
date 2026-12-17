/** Tenant-scoped, read-only competition MCP; separate from the legacy shared MCP. */
import express from "express";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { TenantStore } from "../tenants/store.js";
import { oidcConfigFromEnv, requireOidc } from "./auth.js";
import { withTrust, tenancyMiddleware, type ConsoleOptions } from "./api.js";
import { aiVisibilityRoutes } from "./ai-visibility.js";
import { competitionRoutes } from "./competition.js";
import { competitorResearchRoutes } from "./competitor-research.js";
import { fail, success } from "../tools/response.js";
import type { TenantContext } from "../tenants/context.js";
import type { TokenClaims } from "./auth.js";

const definitions = [
  { name: "competition_list_datasets", description: "List datasets accessible to the authenticated tenant.", path: "/ai-visibility/datasets", schema: z.object({}).strict() },
  { name: "competition_report", description: "Read a tenant competition report with evidence and optional filters.", path: "/competition/report", schema: z.object({ datasetId: z.string().min(1).max(100), source: z.string().max(100).optional(), brand: z.string().max(100).optional(), groupId: z.string().max(100).optional(), from: z.string().max(10).optional(), to: z.string().max(10).optional() }).strict() },
  { name: "competition_comparison", description: "Compare two closed UTC windows by dates or completed action over matched AI visibility cohorts.", path: "/competition/comparison", schema: z.object({ datasetId: z.string().min(1).max(100), source: z.string().max(100).optional(), brand: z.string().max(100).optional(), groupId: z.string().max(100).optional(), from: z.string().length(10).optional(), to: z.string().length(10).optional(), actionId: z.string().min(1).max(100).optional(), prompt: z.string().min(1).max(2000).optional(), includeHistory: z.boolean().optional() }).strict() },
  { name: "competition_discovery", description: "List unverified candidate names with excerpts from a tenant dataset.", path: "/competition/discovery", schema: z.object({ datasetId: z.string().min(1).max(100) }).strict() },
  { name: "competition_alert", description: "Read the tenant's configured visibility alert.", path: "/competition/alert", schema: z.object({}).strict() },
  { name: "competitor_panel_list", description: "List the tenant's competitor panels with their version and status. Competitors are declared, never inferred.", path: "/competitor-research/panel/list", schema: z.object({}).strict() },
  { name: "competitor_backlink_gap", description: "Compute the deterministic, versioned backlink gap (backlink-gap-v1) for a panel and one method cohort, from retained authorized backlink imports only.", path: "/competitor-research/backlink-gap", schema: z.object({ panelId: z.string().min(1).max(100), methodCohort: z.string().min(1).max(60).optional(), sampleMinimum: z.number().int().min(5).max(500).optional() }).strict() },
  { name: "competitor_keyword_gap", description: "Compute the deterministic, versioned keyword gap (gap-v1) for a panel and one matched cohort, from retained authorized imports only.", path: "/competitor-research/keyword-gap", schema: z.object({ panelId: z.string().min(1).max(100), keywordSetId: z.string().min(1).max(100), engine: z.enum(["google", "bing"]).optional(), market: z.string().max(20).optional(), locale: z.string().max(20).optional(), device: z.enum(["desktop", "mobile", "all"]).optional(), depth: z.number().int().optional(), windowStart: z.string().max(10).optional(), windowEnd: z.string().max(10).optional(), sampleMinimum: z.number().int().min(5).max(500).optional() }).strict() },
  { name: "competitor_position_tracking", description: "Compute the deterministic, versioned position tracking vs competitors (position-tracking-v1) for a panel, one declared keyword set and two strictly comparable equal windows, from retained authorized imports only.", path: "/competitor-research/position-tracking", schema: z.object({ panelId: z.string().min(1).max(100), keywordSetId: z.string().min(1).max(100), windowStart: z.string().max(10).optional(), windowEnd: z.string().max(10).optional(), previousWindowStart: z.string().max(10).optional(), previousWindowEnd: z.string().max(10).optional(), sampleMinimum: z.number().int().min(5).max(500).optional() }).strict() },
  { name: "competitor_atlas", description: "Read the deterministic, versioned competitor atlas / domain overview (atlas-v1) for a panel: observed, shared and missing keywords per domain in one matched cohort, referring domains from the retained backlink sample, the top 5 opportunities of the latest retained keyword-gap computation, and the equal-window trend. No Authority Score, no traffic estimate: an unobserved side stays Unknown.", path: "/competitor-research/atlas", schema: z.object({ panelId: z.string().min(1).max(100), methodCohort: z.string().min(1).max(60).optional(), engine: z.enum(["google", "bing"]).optional(), market: z.string().max(20).optional(), locale: z.string().max(20).optional(), device: z.enum(["desktop", "mobile", "all"]).optional(), depth: z.number().int().optional(), windowStart: z.string().max(10).optional(), windowEnd: z.string().max(10).optional(), sampleMinimum: z.number().int().min(5).max(500).optional() }).strict() },
  { name: "competitor_traffic_get", description: "Read the deterministic, versioned traffic and market view (traffic-market-v1) for a panel: own traffic is measured (point value only), competitor traffic is always estimated with a range and never a point, comparable windows are required for a medium confidence, keyword and backlink shares are observed overlaps only with their denominators, and the market size is imported, never computed.", path: "/competitor-research/traffic-market", schema: z.object({ panelId: z.string().min(1).max(100), methodCohort: z.string().min(1).max(60).optional(), engine: z.enum(["google", "bing"]).optional(), market: z.string().max(20).optional(), locale: z.string().max(20).optional(), device: z.enum(["desktop", "mobile", "all"]).optional(), depth: z.number().int().optional(), windowStart: z.string().max(10).optional(), windowEnd: z.string().max(10).optional() }).strict() },
  { name: "competitor_ads_get", description: "Read the deterministic, versioned advertising research view (ads-v1) for a panel: paid keywords observed in one ad window, verbatim ad copies with their sighting history (never rewritten), observed paid keyword overlap between panel domains, observed landing pages and imported spend ranges. Spend is never estimated; a position change only exists on matched equal windows; without an import a side stays Unknown. Requires the COMPETITOR_ADS_V1 flag on the server.", path: "/competitor-research/ads", schema: z.object({ panelId: z.string().min(1).max(100), windowStart: z.string().max(10).optional(), windowEnd: z.string().max(10).optional(), previousWindowStart: z.string().max(10).optional(), previousWindowEnd: z.string().max(10).optional() }).strict() },
  { name: "competitor_pla_get", description: "Read the deterministic, versioned PLA / shopping research view (pla-v1) for a panel: observed product (or offer) positions with their observed prices — always \"Observed on [date] via [source]\", never a current price — the observed product overlap between panel domains and the verbatim PLA copy gallery. For a service business the module maps offers explicitly. Without an import a side stays Unknown; the price range is only ever observed. Requires the COMPETITOR_ADS_V1 flag on the server.", path: "/competitor-research/pla", schema: z.object({ panelId: z.string().min(1).max(100) }).strict() },
  { name: "competitor_top_pages_get", description: "Read the deterministic, versioned top pages / content gap view (toppages-v1) for a panel: observed pages per domain with their observed keywords, top keyword and freshness in one matched cohort, content gap topics only where a competitor is observed without an own observation (never guessed, no intent inferred, no brief created), and cannibalisation candidates only on multiple own URLs observed for one topic (a candidate, never a verdict). A page is observed, never judged: no heuristic is computed. Without an import a side stays Unknown.", path: "/competitor-research/top-pages", schema: z.object({ panelId: z.string().min(1).max(100), engine: z.enum(["google", "bing"]).optional(), market: z.string().max(20).optional(), locale: z.string().max(20).optional(), device: z.enum(["desktop", "mobile", "all"]).optional(), depth: z.number().int().optional(), windowStart: z.string().max(10).optional(), windowEnd: z.string().max(10).optional() }).strict() },
  { name: "competitor_ai_visibility_get", description: "Read the deterministic, versioned AI visibility competitor view (aivisibility-v1, judged by answer-judge-v1) for a panel: the prompt pool with hypothesis/tracked statuses, verbatim mentions with their human review, Share of Voice over validated mentions only with its formula and denominator, per-engine breakdown (engines and origins never pooled), citation gap with own/competitor/third-party host classification where a mention without a covering citation is a reported gap never an invented citation, and the competitor comparison with explicit numerators and denominators. No engine is called, no scraping: answers are imported only. Requires the COMPETITOR_AI_V1 flag on the server.", path: "/competitor-research/ai-visibility", schema: z.object({ panelId: z.string().min(1).max(100) }).strict() },
];
/** Read-only tool contracts of the tenant-scoped competition MCP; every tool is
 * backed by a non-admin console route and carries the studio's honesty rules. */
export const competitionMcpDefinitions = definitions;
export function buildCompetitionMcpRouter(options: ConsoleOptions = {}): express.Router {
  const router = express.Router(), store = options.store ?? new TenantStore();
  const config = withTrust(options.config === undefined ? oidcConfigFromEnv() : options.config, store);
  router.use(requireOidc(config, options.jwksLoader));
  // An explicit tenant is required even for users with a single membership.
  router.use((req, res, next) => { if (!req.header("X-Tenant")) return res.status(400).json({ error: "X-Tenant required" }); return next(); });
  router.use(tenancyMiddleware(config, store));
  router.post("/", async (req, res) => {
    const { tenancy, user } = res.locals as { tenancy?: TenantContext; user?: TokenClaims };
    if (!tenancy?.tenant || tenancy.tenant.status !== "active") return res.status(403).json({ error: "Active tenant required" });
    const server = new Server({ name: "gtm-growth-competition", version: "1.0.0" }, { capabilities: { tools: {} } });
    server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: definitions.map((d) => ({ name: d.name, description: d.description, inputSchema: zodToJsonSchema(d.schema) })) }));
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const definition = definitions.find((d) => d.name === request.params.name); if (!definition) return fail("Unknown tool");
      const parsed = definition.schema.safeParse(request.params.arguments ?? {}); if (!parsed.success) return fail("Invalid arguments");
      const route = [...aiVisibilityRoutes, ...competitionRoutes, ...competitorResearchRoutes()].find((r) => r.path === definition.path);
      if (!route || route.adminOnly) return fail("Tool unavailable");
      try { options.cloud?.authorize(tenancy.tenant!.id, route.path); return success(await route.handler({ url: "", body: parsed.data, tenancy, user })); } catch { return fail("Unable to access requested data"); }
    });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => { void transport.close(); void server.close(); });
    try { await server.connect(transport); await transport.handleRequest(req, res, req.body); }
    catch { if (!res.headersSent) res.status(500).json({ error: "MCP request failed" }); }
  });
  router.all("/", (_req, res) => res.status(405).json({ error: "Use POST" }));
  return router;
}
