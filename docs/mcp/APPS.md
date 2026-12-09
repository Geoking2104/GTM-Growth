# MCP Apps (read-only pilot)

GTM Growth advertises seven HTML UI resources via the existing MCP server. The protocol is the open MCP Apps extension (SEP-1865, 2026-01-26): https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx . No SDK dependency is added. Hosts that do not render MCP Apps still receive the original tool's text result.

| Existing tool | View |
| --- | --- |
| free_seo.keywords | Observed keyword/page table with filter and pagination |
| free_seo.rank_history | Comparable imported positions, query selection and time series with gaps |
| free_seo.prompt_hypotheses | Labelled local hypotheses |
| free_seo.site_audits | Retained verified-domain crawl progress |
| geo_audit | Readiness score, categories and evidence checks |
| get_traffic_overview | GA4 totals and daily sessions |
| ai_tracker.get_visibility | Sampled metrics separated by collection mode |

The tool result keeps its original text and adds a bounded structured display projection (up to 500 table rows; original output remains unchanged). The static HTML has no tenant data, no CDN, external network requests, host tool calls, writes or credential access. The host passes only the authorised tool result through the MCP Apps lifecycle. Existing auth and provider prerequisites are unchanged; no new paid calls, automatic refresh or collection. Private free SEO tools still require explicit member OAuth. Rank charts do not interpolate missing observations. GEO readiness is not visibility; mixed-mode AI trends are intentionally not charted.

The widget uses a minimal local JSON-RPC handshake with its parent and supports local filters, pagination, rank query selection, theme/locale and teardown. This is a compatibility pilot: the tests exercise registration, projections and denial of unauthenticated private reads using the existing MCP SDK. Live acceptance in each MCP Apps host (including ChatGPT and Claude where the extension is enabled) remains required. No marketplace submission or production deployment is claimed.
