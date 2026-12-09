# GEO audit rubric crosswalk

The website’s public audit and the default `geo_audit` MCP tool both collect the 42 controls of GEO v2.1.0 from a single reading of the audited URL. The authenticated overview exposes the same ledger as `geoV2`. Compare individual controls only when the URL, grid version, method, scope and evidence are comparable. The public ledger exposes observed outcomes and missing evidence. Its score is withheld under the owner-consent policy. An unknown control has no earned score.

The historical connector used eight different category budgets. Its successful audit emitted **41 weighted rows and up to six additional, zero-point diagnostics**, depending on the evidence. A reading with 43 rows therefore has 41 weighted rows and two triggered diagnostics. Identifying those two requires that reading’s original evidence. The live compatibility call `geo_audit({url, rubricVersion:"v1"})` returns the legacy breakdown as v1.1, with the shared title rule. Existing stored v1.0 reports keep their original scores and title-presence predicate. The private overview keeps the versioned legacy `geo` object for existing clients.

| Budget | Legacy points | Current budget | v2 points |
|---|---:|---|---:|
| Robots | 18 | Robots | 14 |
| llms.txt | 18 | llms.txt | 14 |
| Schema | 16 | JSON-LD | 14 |
| Meta | 14 | Meta | 10 |
| Content | 12 | Content | 18 |
| Brand & entity | 10 | Brand | 10 |
| Signals | 6 | — | — |
| AI discovery | 6 | Discovery | 8 |
| — | — | Rendering | 12 |

Rows in this budget table enumerate each grid. The control-level table below identifies overlaps. A dash means the legacy item has no directly scored equivalent. The v2 checks require their own evidence. Adding, subtracting or scaling legacy points cannot yield a v2 score.

| Legacy check | Maximum v1 points | Related v2 controls | What the v2 check measures |
|---|---:|---|---|
| `robots.found` | 5 | R01 | Availability of the robots resource. |
| `robots.citation_bots` | 13 | R02, R03, R05 | Effective permission on the audited path, indexing conflicts, and explicit control versus wildcard/default access. |
| `llms.found` | 5 | L01 | Availability of llms.txt. |
| `llms.h1` | 2 | L02 | Both the heading and an identity statement are required. |
| `llms.blockquote` | 1 | L02, L03 | Identification and substance of the summary. |
| `llms.sections` | 2 | L04, L06 | Sections contribute to navigable structure and deep documentation. |
| `llms.links` | 2 | L04, L06 | Markdown links must parse successfully for L04. |
| `llms.depth` | 2 | L05, L06 | Current depth requires strictly more than 1,000 words. L06 also checks structure. |
| `llms.depth_high` | 2 | L05, L06 | Both current controls use the explicit depth threshold. |
| `llms.full` | 2 | — | A companion file alone earns no v2 points. |
| `schema.any_valid` | 2 | J01 | At least one object and no JSON-LD parse errors. |
| `schema.richness` | 3 | J02–J06 | The generic type/property count is replaced by checks on entities, identifiers, relationships, relevance and agreement with the page. |
| `schema.website` | 2 | J04, J05 | Site/page relationships and suitability for the page type. |
| `schema.organization` | 3 | J02, J05 | Business entity and page-appropriate declarations. |
| `schema.faq` | 3 | J05, C02 | Page-specific markup and verifiable question/answer passages. |
| `schema.article` | 3 | J05, C07, B05 | Editorial markup, freshness and author evidence each require separate observations. |
| `meta.title` | 5 | M01 | Shared current target of 20–60 characters inclusive after trimming. Legacy v1.0 required presence only. |
| `meta.description` | 2 | M02 | A nonempty description. |
| `meta.canonical` | 3 | M03 | The canonical must match the normalized audited URL. |
| `meta.og` | 4 | M04 | Open Graph title, description and image are all required. |
| `content.h1` | 2 | C01, C03 | A usable introductory heading and extractable hierarchy. |
| `content.word_count` | 2 | — | The page-wide word-count threshold has no standalone v2 score. |
| `content.heading_hierarchy` | 2 | C03 | Heading structure on the observed page. |
| `content.lists_or_tables` | 2 | C06 | Useful entries and self-contained text, beyond tag presence. |
| `content.front_loading` | 2 | C01 | The new introduction check does not require a number in the first 30% of copy. |
| `content.numbers` | 1 | C04 | Independently checkable sources for factual claims. A number count cannot establish that. |
| `content.links` | 1 | C05 | Evidence of relevance and reachability of references. A link count cannot establish that. |
| `signals.lang` | 3 | — | The HTML language remains an SEO observation outside v2 scoring. |
| `signals.rss` | 2 | — | Feed presence is outside v2 scoring. |
| `signals.freshness` | 1 | C07 | Structured and visible updated dates must agree. |
| `brand.name_coherence` | 2 | B01 | Consistency of the named entity across sources on the page. |
| `brand.desc_coherence` | 1 | J06 | v2 compares observed structured names/headlines with visible copy. It does not award a point for repeating the meta description. |
| `brand.kg_readiness` | 3 | B03, B04 | Declared profile consistency and independent external verification are checked separately. |
| `brand.about_link` | 1 | B02 | Company and contact evidence are evaluated together. |
| `brand.contact_info` | 1 | B02 | Contact data alone does not cover the full B02 predicate. |
| `brand.geo_identity` | 1 | — | Geographic hints and hreflang have no independently scored v2 equivalent. |
| `brand.topic_authority` | 1 | B05 | Verified attribution/expertise replaces the old FAQ-depth or article-date proxy. |
| `ai_discovery.well_known` | 2 | D01 | Availability contributes to the endpoint evidence. |
| `ai_discovery.summary` | 2 | D01 | The summary must be accessible and valid. |
| `ai_discovery.faq` | 1 | D01, D03 | Endpoint status and actual crosslinked entrypoints. |
| `ai_discovery.service` | 1 | D01, D03 | Endpoint status and actual crosslinked entrypoints. |
| `content.image_alt` | 0, conditional | — | Alt coverage remains in the SEO findings outside v2 scoring. |
| `robots.crawl_delay` | 0, conditional | — | A slow crawl delay remains a diagnostic and does not prove a path restriction. |
| `schema.visible_match` | 0, conditional | J06 | A measured consistency check when parsed entity fields are available. |
| `schema.parse_errors` | 0, conditional | J01 | Parse errors now influence an evidence-backed control. |
| `meta.x_robots_noindex` | 0, conditional | R03, M05 | Page-level blocking and consistency with the applicable indexing policy. |
| `meta.noai` | 0, conditional | — | This historic opt-out warning alone provides no evidence of crawler blocking. |

R04 adds verified sitemap declaration and accessibility. C08 adds contextual internal linking. D02 needs the owner’s declared important URLs. P01–P04 require authorized browser evidence. None can be reconstructed from the legacy point total. Citability (12 methods), content-risk analysis (including hidden text and keyword stuffing), and engine-specific readiness are separate connector modules outside the public read and its 42-control score.

## Measurement changes in v2.1.0

- M01 now applies the audit title target of 20–60 characters inclusive across new readings.
- R02 reports the source of effective permission for each citation bot on the audited path. R05 flags reliance on wildcard or default rules and differences between explicit and wildcard policies. A restricted path, an inherited permission and an unresolved pattern each retain their own evidence.
- B03 preserves the observed profile URLs and their anchor/JSON-LD provenance. A review identifies missing matching declarations, missing anchors, multiple URLs for a platform, or absence of recognized profiles.
- Stored v2.0.0 findings are displayed with their original version and evidence. Repeating a reading under v2.1.0 establishes a new baseline.
