# Open-source SEO expansion — binding design rule

Benchmark: OpenSEO (MIT), GTM Growth (Apache-2.0). New features must work self-hosted with no paid third-party API, no mandatory proprietary SaaS, no freemium dependency, no paid-provider fallback. Do not copy OpenSEO's DataForSEO or credit billing integration. Existing legacy partner paths are not expanded by this increment; keep them off for the new workflows. Existing authorised first-party integrations (Search Console, Bing, GA4, GBP) may optionally supply the user's own data, subject to quota and terms. They are not open-source software and must never be mandatory for local/import-based workflows. Local infrastructure and compute may still cost money. No scraping to bypass access limits, CAPTCHA or terms. Preserve MIT notices if upstream code is ever copied; this increment is original.

## Implementation sequence

1. **Foundation (this PR):** local project memory, explicit tenant-admin writes with revision checks, retained search evidence explorer, separate page observations and lexical intent hypotheses. Reuses decision storage and authorised evidence. Console FR/EN. No new dependencies. MCP exposure, saved keyword sets and offline imports are subsequent work.
2. **Research:** seed expansion from authorised public page headings and user imports; first-party query/page data; locally computed intent and content mapping, deterministic token overlap or locally hosted open-weight embeddings with verified license. Distinguish inferred suggestions from observed demand. No market volume, CPC or difficulty unless a lawful source actually supplies it.
3. **Competition and backlinks:** limited crawl of permitted pages, link evidence and user imports; optionally investigate licensed Common Crawl datasets, with coverage dates and resource budgets. No claim to a complete web index. Link prospects feed CRM drafts; no outreach without review.
4. **Rank/local:** Search Console average positions are not live SERP ranks. Accept user-imported dated snapshots and authorized free sources. No fabricated geo-grid ranks; distinguish local listing data from ranking.
5. **AI prompts:** first-party queries and user-supplied prompts plus local model hypotheses; reuse native tracker/imports, no mandatory paid LLM. No measured AI demand without actual observations.
6. **Site Audit Pro:** reuse isolated Playwright and durable job infrastructure; bounded frontier, partial results, resume, link graph, before/after.
7. **Skills, MCP Apps, reports and agency:** expose scoped local tools; user-visible memory; report templates, widgets, revocable shares; preserve approval gates. Resource budgets and cache replace credit purchases. FR/EN and tenant isolation tests for every increment.

## Acceptance

New dependencies require an OSI-compatible license review and a documented self-hosted path. Every feature must handle absent providers, missing metrics and incomplete samples. Tests must cover membership, stale writes, cross-tenant access, unknown metrics and no external network calls for local calculations. Existing paid integrations are not removed in this PR; deactivation/removal across the old product needs separate migration/production verification.
