# GTM Growth

<p align="center">
  <img src="assets/logo-128.png" width="72" alt="GTM Growth logo">
</p>

<a id="local-first-growth-intelligence"></a>

**Turn website evidence into a clear growth plan.** GTM Growth is an open-source workspace for SEO, AI visibility (GEO), local presence, social and customer journeys. Start with a free public-page read; connect authorised data when you need deeper analysis.

[**Try the free analysis**](https://gtm.kayroslab.com/console/?lang=en#c-public-read) · [Website](https://gtm.kayroslab.com/) · [Console](https://gtm.kayroslab.com/console/?lang=en) · [Français](README.fr.md)

<a id="at-a-glance"></a><a id="screens"></a>

## See it in action

![Public console: enter a URL to run a free analysis](site/assets/readme/console-free-en.png)

*The public console starts with one URL. No account is needed for the public-page read.*

[View the OpenDPE sample report](https://gtm.kayroslab.com/reports/opendpe.html) · [Download sample PDF](https://gtm.kayroslab.com/reports/opendpe.pdf)

![OpenDPE sample GEO report showing score and report download](site/assets/readme/sample-report-en.png)

*Example snapshot of opendpe.net, dated November 2026 in the report. Scores describe the audited public evidence; the projected score is not a measured result.*

<a id="why-teams-choose-it"></a>

## Start in three steps

1. **Analyse a page.** Open the [free console](https://gtm.kayroslab.com/console/?lang=en#c-public-read), enter a public URL and review the findings.
2. **Choose the next action.** Use the evidence and priorities in the report. Create an account if you want to keep the report and use your authorised workspace.
3. **Connect only what you need.** For GA4, Search Console, GTM or an MCP client, follow the [integration map](docs/technical/INTEGRATION-MAP.md) and [setup guides](docs/README.md#operations-and-integration-runbooks). Access depends on your configuration and permissions.

<a id="what-gtm-growth-does"></a><a id="the-customer-journey"></a>

## The growth loop

![Five stages: diagnose, understand, prepare, measure and coordinate, then repeat](site/assets/readme/journey-en.svg)

| Stage | What you do |
| --- | --- |
| Diagnose | Read a public page and inspect the evidence. |
| Understand | Review observed search data and your declared audience. |
| Prepare | Draft content or proposed fixes for review. |
| Measure | Compare sourced observations over a defined period. |
| Coordinate | Assign the next action and review again. |

<a id="interfaces"></a>

## Connect your tools

![Public pages, authorised sources and local imports feed GTM Growth; console, CLI and MCP clients use the workspace](site/assets/readme/connections-en.svg)

| I want to… | Start here |
| --- | --- |
| Use the web console | [Open the console](https://gtm.kayroslab.com/console/?lang=en#c-public-read) |
| Connect Codex | [Codex setup](docs/CODEX_SETUP.md) |
| Connect Claude Code | [Claude setup](docs/CLAUDE_SETUP.md) |
| Connect Grok | [Grok setup](docs/GROK_SETUP.md) · [Grok Build](docs/GROK_BUILD.md) |
| Inspect MCP tools and app support | [Tool contracts](docs/mcp/TOOLS.md) · [MCP Apps](docs/mcp/APPS.md) |
| Connect Google data | [GTM integration](docs/GTM_INTEGRATION.md) · [CLI reference](docs/CLI.md) |

Local MCP clients use STDIO. Web connectors need an authorised, reachable HTTPS endpoint; see the [OAuth guide](docs/mcp/OAUTH.md) for per-user access. Keep credentials outside the repository.

<a id="deployment-and-optional-services"></a>

## Run locally

Requirements: **Node.js 24+** and **pnpm 11.25.0**. Public audits do not need Google credentials.

```bash
git clone https://github.com/Geoking2104/GTM-Growth.git
cd GTM-Growth
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm run build
node dist/bin.js doctor
node dist/bin.js geo-audit --url https://example.com
```

For a local MCP server, configure your client to run `node /absolute/path/to/GTM-Growth/dist/index.js --transport stdio`. For deployment, use the [OVH runbook](deploy/kayroslab-vps/README.md); the [technical guide](docs/technical/README.md) covers configuration and operations.

<a id="honesty-and-evidence-rules"></a><a id="status-evidence-and-honest-limits"></a><a id="offer-and-pricing"></a>

## What to know before connecting

- **Evidence stays explicit.** Missing data stays unknown. GEO readiness is not measured AI visibility; projections are not observed outcomes.
- **You control changes.** External writes require the relevant configuration and explicit confirmation. Check the [capability register](docs/journey/CAPABILITIES.md) for what is implemented, gated or not yet available.
- **Self-hosting is open source.** Apache-2.0. Hosting and optional provider usage may incur costs. Cloud pilot pricing and availability are described in the [billing guide](docs/billing/CUSTOMER-GUIDE.md).

<a id="choose-your-reading-track"></a><a id="marketing-site-and-how-to-maintain-it"></a><a id="maintain-and-contribute"></a>

## Explore the documentation

[Marketing guide](docs/marketing/README.md) · [Technical guide](docs/technical/README.md) · [Shared journey](docs/journey/README.md) · [Documentation hub](docs/README.md) · [Full project reference](README-REFERENCE.md)

[Contribute](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [License](LICENSE) · [Security and trust](docs/trust/README.md) · [Refresh the visuals](docs/maintenance/README-VISUALS.md)

Built by [Geoking2104](https://github.com/Geoking2104) / **KayrosLAB**.

