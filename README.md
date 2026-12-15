# GTM Growth

**The open-source Growth Operating System.** Understand where customers
discover you, improve visibility across search and AI, turn insights into
marketing actions, and measure what drives growth.

GTM Growth turns public-page evidence and authorised customer data into
reviewed growth actions: SEO, GEO (generative-engine optimisation) and AI
visibility, local presence, social campaigns, commerce and observed CRM
journeys. Start from a free single-page analysis, grow into a connected
bilingual workspace, and keep every external change behind explicit human
approval.

[Website](https://gtm.kayroslab.com/) · [Site français](https://gtm.kayroslab.com/fr/) ·
[Console EN](https://gtm.kayroslab.com/console/?lang=en#c-public-read) ·
[Console FR](https://gtm.kayroslab.com/console/?lang=fr#c-public-read) ·
[GitHub](https://github.com/Geoking2104/GTM-Growth)

## At a glance

| | |
| --- | --- |
| License | Open source, **Apache-2.0**; self-hosting is free and unlimited |
| Languages | Bilingual **FR/EN** console, public site, reports and guides |
| Interfaces | Web console, public CLI (`gtm-growth`), MCP server with **108 documented tool contracts** |
| Journey | One 5-stage loop: **Diagnose → Understand → Prepare → Measure → Coordinate** |
| Public audit | Free single-page read plus the **GEO v2 42-control evidence ledger** and a five-pillar 360° report |
| Catalogue | 34 specialist Agent Skills, 7 interactive MCP Apps, versioned reports and client sharing |
| Evidence rule | Every figure carries its source and date; unknown stays unknown, never zero |
| Data custody | Self-hosted on your infrastructure; no third-party analytics, no external CDN scripts |
| Release | Package **0.23.0**, Node.js 24+, pnpm 11.25.0; latest source increment validated in PR #152 |

## Local-first Growth Intelligence

The independent [Technical SEO health](docs/technical/TECHNICAL-SEO-HEALTH.md) pilot adds 64 versioned checks, static accessibility/security screening, observed hreflang, link graph, document performance and image checks, and comparable-sample release gates. An isolated offline operator worker compares raw/desktop/mobile DOM fields without importing them into production scores. Browser-only observations remain unknown until instrumented; GEO v2 is unchanged. A versioned control qualification registry (G02.01) binds all 42 GEO v2 controls and 64 technical checks to deterministic applicable/not-applicable/unknown rules, keeps the exact deciding facts as evidence and quotes the PR #146 reconciled criteria; the approved GEO weights are untouched. The isolated verified-domain renderer (G02.03) now runs three bounded Playwright passes per job — raw without JavaScript, desktop and mobile — and appends each run's raw/rendered/mobile evidence to a dedicated append-only store that production scoring never reads. Every technical check now carries an explicit versioned measurement class (G02.04): static crawl measurements are never confused with browser, instrument or manual verification, potential orphans stay bounded to the observed sample as provisional candidates rather than claims, and document performance is summarised as download-only, never as browser or field CWV. Release-regression and before/after audits (G02.05) are only scored on strictly comparable pairs — same verified domain, exact page cohort, method and control version — with every refusal listing its explicit incompatibilities, and a page that failed after a release is never scored as passing. Remediation draft workflows (G02.06) turn robots.txt, page metadata, JSON-LD schema, llms.txt and CMS content into bounded dry-run drafts over one scoped target, with explicit drift-guard evidence and a deny-by-default permission policy; a draft never writes and never authorizes a write. The [prompt portfolio](docs/product/PROMPT-PORTFOLIO.md) (G03.01) opens the AI-visibility group: tenant-scoped prompt cohorts link a declared offer, buyer questions, a locale, a search intent and a measurement objective; the user edits cohorts end to end, and every prompt from the versioned template bank or the bounded local generator is labeled a hypothesis — the portfolio collects nothing and calls no engine. The [engine connectors](docs/product/ENGINE-CONNECTORS.md) (G03.02) qualify each engine's official API explicitly per tenant — declared call and cost budgets per UTC day, a bounded retry policy and a structural no-scraping terms basis — then collect bounded rotating windows of a cohort's prompts on a schedule: every attempted call is counted against the budgets, an exhausted budget refuses execution rather than bypassing it, and no connector is mandatory since imports and local analysis stay complete with zero qualified engines. The [answer history](docs/product/ANSWER-HISTORY.md) (G03.03) turns those answers into versioned metrics: mention rate, citation rate, share of voice, recommendation prominence and sentiment, each with its explicit numerator and denominator, computed by a deterministic local judge (`answer-judge-v1`) and stamped with a sample-confidence level — origins (engine, API/consumer mode) are never pooled, a small sample stays low-confidence, and every entry names the metric definitions version. The [citation graph](docs/product/CITATION-GRAPH.md) (G03.04) maps the sources engines actually cite: every cited URL and its observation timestamps are retained verbatim, hosts are classified as own (tenant domains), competitor (an explicit user review, never an inference) or third-party, and a quality label exists only where a user reviewed the host — a mention without a covering citation span is a reported gap, never an invented citation, and citation gain/loss refuses mismatched brand panels, reversed chronology or different origins instead of pooling them.
 The [answer comparisons](docs/product/ANSWER-COMPARE.md) (G03.05) compare those measured segments across market, language, engine and matched periods: each side is an exact measurement context over an explicit day window, the sides differ on the declared axis only, share one brand panel and matched windows, and every incompatibility is an explicit refusal — an unspecified dimension is never pooled with a specified one, and the results describe the measured segments only, never globally representative AI search.
 The [brand factual accuracy review](docs/product/ANSWER-ACCURACY.md) (G03.06) compares verbatim brand-mention claims with the tenant's own confirmed, sourced product facts: each review names its facts and is correctable per claim — a false positive never stays —, accuracy is computed per measurement origin with explicit numerators and denominators, and an editorial brief exists only as a draft until an explicit approval, grounded on verbatim claims and confirmed facts only, never an invented product fact.
 The [crawler impact](docs/product/CRAWLER-IMPACT.md) (G03.07) monitors AI crawler activity only from authorized first-party log imports — each entry keeps its verbatim bot identity evidence (user-agent, declared label, date, accessed URL), and an access is never a proof of indexing — and the editorial impact timeline compares measured observations before and after a declared publication over equal-length windows, with the versioned metric definitions per side and a difference that is measured only, never a causal claim.
 The [editorial lifecycle](docs/product/EDITORIAL-LIFECYCLE.md) (G04.01) carries each content item through the explicit stages gap → brief → draft → review → publication → verification → refresh, one adjacent transition at a time — every stage stays linked to confirmed product facts, a target page, an explicit action and a declared owner, and the brief-to-review stages anchor only on an approved brief while the publication-to-refresh stages anchor only on a declared publication.
 The [AEO content preparation](docs/product/AEO-CONTENT.md) (G04.02) reuses the AEO Writer generators to prepare FAQs, comparison pages, product content, structured data and internal links from a prompt the stored panel actually observed — the only supported claims are the tenant's confirmed product facts kept verbatim with their source pages, every generated question no fact supports is flagged unsupported with a null answer, and the draft stays editable until an explicit approval freezes it; nothing is published from there.
 The [campaign actions backlog](docs/product/CAMPAIGN-ACTIONS.md) (G04.03) integrates the Campaign Studio with the unified action registry: every plan node maps to one durable action state carrying its approval record and its conflict flag, the same logical work duplicated in two plans is flagged as a conflicting duplicate — never silently merged — and blocks approval until resolved in the plans, and approving requires a declared owner in the plan and a tenant administrator; the summary reports versioned counters, never a completion rate.
 The [local workspace](docs/product/LOCAL-WORKSPACE.md) (G04.04) carries the tenant's multi-location Google Business Profile work: every location profile is saved only against a website the tenant actually owns (a foreign domain is an explicit refusal), every performance record is a dated authorized import whose absent metrics stay null, listing health reports missing, stale or current data explicitly without any invented score, and a supervised update (name, description, hours, categories, phone) becomes durable only through a single-use administrator approval — nothing is published from there, and no local rank grid is fabricated.
 The [social listening](docs/product/SOCIAL-LISTENING.md) (G04.05) analyzes the tenant's social presence only from authorized exports: each listening source is a declared account with the platform terms explicitly accepted, each mention is a dated observation whose future timestamps are refused and whose absent engagement metrics stay null, freshness stays explicit (current, stale or unknown against a versioned threshold) and performance aggregates only what was observed within an explicit window — no sentiment or rate is invented, and no autonomous unsolicited contact exists there.
The [digital PR](docs/product/DIGITAL-PR.md) (G04.06) pipelines citation and press prospecting linked to CRM: every prospect is an evidence-backed candidate (a public proof page, a declared CRM contact, written relevance and rationale), every pitch draft exists only after an explicit confirmation and at most one pitch is ever prepared per prospect, revocation is durable with a full trace — nothing is ever sent from there, and no unsolicited outreach exists.
The [journey events](docs/product/JOURNEY-EVENTS.md) (G05.01) carry the shared event schema of the customer journey: acquisition, landing, content, form, call, purchase and retention events each come from a declared authorized source, carry an explicit consent reference, are dated by their source (never in the future) and duplicates are reported, never merged — no event without its consent reference, no amount outside a purchase fact, no unrelated cross-site tracking, and an absent identity stays absent.
The [journey identity](docs/product/JOURNEY-IDENTITY.md) layer (G05.02) resolves contact identities lawfully and assembles the session/contact timeline: every identity link is explicit, justified by a documented basis and traceable, anonymous contact keys stay anonymous absent a documented basis, identity conflicts are reported and never auto-merged, revocation falls back to anonymous, and contact erasure removes the contact, its links and the identity from its events — the timeline is built only from the tenant's own observed events, sessionized on source and 30-minute gaps, with all five journey stages always present and no invented transition.
The [journey adapters](docs/product/JOURNEY-ADAPTERS.md) (G05.03) declare Shopify, PrestaShop, WooCommerce, HubSpot and Pipedrive as bounded read contracts over the journey event schema: a real import requires an adapter qualified by a real authorized sandbox or a consenting pilot (pending is never qualified), pagination, call budgets and retries are refused when exceeded rather than clamped, import runs are idempotent with duplicates reported and never merged, revocation is durable, connection deletion is real and tested, external writes stay off by default and no credential is ever stored here, only an opaque operator-side reference.
The [journey segments](docs/product/JOURNEY-SEGMENTS.md) (G05.04) qualify leads and build lifecycle segments, pipeline stages and customer cohorts from explicit, user-editable rules: every rule is declared by an administrator (idempotent, corrected in place, really deletable) with an explicit basis, conditions come from a closed whitelist of observed facts only — event-kind counts, purchase totals per currency, identity resolution, recency windows — so no sensitive trait is ever inferred, an anonymous contact stays anonymous and an identity conflict is never merged into a resolution-required segment, and the sources and coverage (events without a contact key included) are always shown.
The [journey revenue](docs/product/JOURNEY-REVENUE.md) (G05.05) computes currency-aware revenue analytics over the observed purchases: every total is summed per currency and never across currencies, refunds and cancellations are explicit declared adjustments bounded by the purchase they reference, the evaluation window is declared per report and never future-dated, the attribution policy is declared (purchase-source, contact-first-source or contact-last-source) and never a silent default, unattributable purchases are reported as unassigned traffic instead of guessed, truncation is shown (a window starting before the stored history, an adjustment whose purchase is gone or out of the window is not applied, never dropped), and no GA4 join is performed — a join happens only when implemented and proven.
The [journey CLV](docs/product/JOURNEY-CLV.md) (G05.06) measures customer lifetime value, repeat purchase and retention over a declared cohort and horizon: the value actually observed and the value modeled to the horizon stay separated, missing data (an absent contact, an unelapsed horizon, a purchase without its amount) remains unknown instead of zero, and the sources and coverage are always shown.
The [journey campaigns](docs/product/JOURNEY-CAMPAIGNS.md) (G05.07) prepare lifecycle campaign drafts and supervise their execution through authorized adapters: every draft targets a declared lifecycle segment rule, a qualified non-revoked adapter connection and an explicit consent reference, the audience is reduced step by step (consent, unsubscribe, suppression, recipient bound) with every exclusion reported, test mode always comes before the administrator-only supervised execution and a corrected draft returns to draft, nothing is ever sent from there, and no autonomous bulk outreach exists.
The [growth experiments](docs/product/EXPERIMENTS.md) (G06) turn the observed journeys into a versioned experimentation workspace: an experiment is declared before anything runs — objective, hypothesis, intervention, baseline, KPI, owner, budget and measurement window — and stays a draft until an administrator approves it with a written rationale on a baseline-availability check recomputed at approval time. An approved experiment links to one existing unified action through a versioned intervention, is measured through a declared before/after, holdout or A/B design with its computed sample size, declared confounders and uncertainty bounds, and ends in an explicit retain, revise, stop or roll-back decision whose learning is recorded in the project memory — no causal claim from a simple time comparison, and no projected result is ever represented as measured performance.
The [Growth ROI Studio](docs/product/ROI-STUDIO.md) (G07) projects growth scenarios honestly: the public calculator works on assumed inputs alone, and the authenticated data-backed mode signs observed inputs from the tenant's own recorded data. Conservative, base and optimistic sets share one currency and one horizon, the labeled monthly and annual display follows one shared calculation contract, and saved scenarios are immutable revisions with compared assumptions and reproducible reports — the return on investment stays undefined at zero cost, the payback month is never extrapolated, and a projection of declared assumptions is never a measured performance.
The [connector SDK](docs/product/CONNECTOR-SDK.md) (G09.01) declares each connector's contract explicitly, narrowed from its adapter's own bounds — read operations, declared write operations never executed here, scopes, mapping into the journey event schema, pagination and cursor, quotas and costs, retry and idempotency, opaque operator-side credential references (never a stored secret), retention and disconnect behavior — every over-budget run or quota breach is an explicit refusal never a silent clamp, and nothing is ever fetched or sent from there.
The [connector admin view](docs/product/CONNECTOR-ADMIN.md) (G09.02) builds one reusable panel per declared connector contract from the tenant's own stores only — authorized or durably revoked connections, the latest declared qualification, the health of the observed imports (runs, mapped records, reported duplicates), the freshness of the last import against a threshold declared per connector (current, stale or unknown, never guessed) and the day's calls against the declared quota, reported explicitly and never clamped — and nothing is ever fetched or sent from there.
The [connector local path](docs/product/CONNECTOR-LOCAL.md) (G09.03) keeps an import/local path for every adapter-declared functionality without a mandatory paid provider — the same record types and the same mapping into the journey event schema, imported from the operator's own bounded local page with no connection, no qualification, no credential and no provider, idempotent per external id (local:externalId), duplicates reported never merged, at a declared cost of zero never estimated, and a computed parity audit over the declared connector contracts that reports every gap honestly — nothing is ever fetched or sent from there.
The [connector acceptance](docs/product/CONNECTOR-ACCEPTANCE.md) (G09.04) records the per-adapter acceptance evidence — the written justification of a real authorized sandbox or a consenting pilot (a qualified adapter required first), one fixture page mapped in full through the adapter's own contract, the six negative permission checks each recorded as an explicit refusal (a passed or missing check voids the acceptance) and a write policy that must stay off, external writes remaining disabled by default and never executed — with one computed panel per adapter and a coverage verdict that never presumes acceptance.
**No paid third-party data API or mandatory proprietary SaaS is required for the new research, agent or report workflows.** Use authorised first-party evidence, local imports and local computation. Optional Google/Bing sources are not open-source software; they are optional sources of the customer's own data. Self-hosting, compute and optional provider usage may still incur costs. Existing commercial connectors remain separate, explicitly configured legacy options.

| Capability | What is available in source |
| --- | --- |
| Growth Project Memory | Tenant-scoped objectives, audience, positioning, competitor domains and strategic pages; reviewed administrator changes |
| Keyword Explorer | Retained Search Console/Bing query-page observations; source, scope, period and subject filters; lexical clusters and suggested page mapping |
| Saved Keyword Sets | Durable tenant-scoped keyword sets with per-keyword source lineage; authorised seed expansion from tenant-owned site pages, first-party Search Console queries and labelled imports; structural duplicate refusal, user-editable sets, no invented volume/CPC/difficulty; deterministic versioned clustering and intent segmentation (discovery, comparison, transactional, navigational) as reviewable hypotheses; topic/entity graph, query-to-page mappings with labeled bases, content gaps and cannibalisation candidates, reviewer-correctable |
| Competitor & Rank Intelligence | Authorised dated SERP imports, comparable rank history by engine, market, language, device and depth; competitor rank and positioning history over matched cohorts with engine/market/locale/device/depth filters, omitted rows never treated as proof of absence; trend detection over equal-size windows within one matched cohort, geographic (market/locale) and offer (versioned intent) segmentation and an opportunity heatmap graded only from observed positions with the compared-sample minimum disclosed; competitor content/offer change monitoring of one to three exact declared pages via one authorized bounded fetch per user-triggered run (declared bot, robots.txt respected, user-controlled 1-90 day cadence, deduplicated before/after diff-evidence alerts, fetch failures never treated as content changes, no autonomous background crawling); no invented market volume or live ranking |
| Backlink Intelligence | Deduplicated host/page samples, competitive link gaps, local [Common Crawl extractor](docs/technical/COMMON-CRAWL-LINKS.md) and explicitly confirmed CRM prospect creation; comparable backlink history by method cohort, bounded authorized verification distinguishing host-graph edges from confirmed editorial links, and local CRM prospect drafts with no autonomous outreach |
| AI Prompt Explorer | FR/EN question hypotheses from topics and observed queries; inactive native-tracker drafts, no automatic collection |
| [Site Audit Pro](docs/technical/SITE-AUDIT-PRO.md) | Verified HTTPS domains, durable per-entry crawl frontier with leases and restart-safe reclaim, sitemap indexes, cancellation and tenant quotas, up to 100 pages, observed links, potential orphans and comparable before/after findings |
| [Agent Skills Library](skills/README.md) | 25 standalone workflows, installable individually or together; five member-scoped local-research MCP tools |
| [MCP Apps](docs/mcp/APPS.md) | Seven read-only result views, interactive filters, pagination, rank/traffic charts, original textual fallback |
| [Report Studio](docs/product/REPORT-STUDIO.md) | Reusable FR/EN templates, four retained evidence modules, versioned snapshots, brand name/colour, proposed action schedule and HTML/PDF/Markdown exports |
| [Agency Client Portal](docs/product/AGENCY-CLIENT-PORTAL.md) | Member-based Portfolio; opt-in, expiring and revocable read-only report links pinned to one revision |
| [Experimentation Studio](docs/product/EXPERIMENTS.md) | Declared experiments (objective, hypothesis, intervention, baseline, KPI, owner, budget, window) with explicit approval, before/after, holdout and A/B designs, computed sample sizes, declared confounders and uncertainty bounds; retain, revise, stop or roll back with the learning recorded in the project memory |
| [Growth ROI Studio](docs/product/ROI-STUDIO.md) | Public scenario calculator and authenticated data-backed mode, conservative/base/optimistic sets in one currency and one horizon, labeled monthly and annual display, immutable revisions with compared assumptions and reproducible reports carrying the disclaimer |

**Source status:** the increment was merged in [PR #152](https://github.com/Geoking2104/GTM-Growth/pull/152) after [all eight CI jobs passed](https://github.com/Geoking2104/GTM-Growth/actions/runs/47573545951). These are initial versions, not a claim of live production availability. Imported samples are not a complete web index; lexical clusters are not measured semantic or SERP overlap; Site Audit Pro is static and resumed explicitly. Real-host MCP Apps acceptance, additional report KPIs, richer local automation and recipient-specific authentication remain future work. External sharing is disabled unless the operator enables it.

The [local-first research roadmap](docs/product/OPEN-SOURCE-SEO-ROADMAP.md) records limits, prerequisites and the remaining work.

## Why teams choose it

- **One workspace instead of a tool stack.** Acquisition, content, local,
  social and customer evidence live in the same place, speak the same evidence
  vocabulary and feed the same next-action list.
- **Evidence before opinion.** Every answer names its provenance
  (`partner-api`, `imported`, `collected`, `tenant-selection`), its observation
  date and its scope. Missing data stays explicitly unknown; a readiness score
  is never presented as AI visibility or revenue.
- **Human approval everywhere it matters.** External writes (WordPress
  publication, GBP changes, robots/meta files, CRM, social) always keep their
  confirmation. Only a small governed catalog of low-risk actions
  (IndexNow submission, local draft generation, dispatch of an already-due
  report follow-up) is eligible for reviewed one-click execution, with an
  audit trail per gesture.
- **Fail-closed options.** Partner bridges, scheduled collections, agent
  writes and billing all ship **off by default** and activate only through
  explicit operator configuration and credentials.
- **Yours to run and inspect.** Apache-2.0 code, local-first deployment
  materials for an OVH VPS, GDPR posture with a per-module data map and a
  customer DPA template ready for procurement review (`docs/trust/`).

## What GTM Growth does

The five stages below are the product's spine; every module documents its
stage, output and prerequisites in the [capability register](docs/journey/CAPABILITIES.md).

| Stage | What you get | Modules |
| --- | --- | --- |
| **1. Diagnose** | Free public page read (title, canonicals, robots directives, sitemaps, sources), GEO v2 42-control ledger, five-pillar 360° report (SEO, GEO, AI, CRM, Social), technical and performance audits, optional email-code delivery of the exact public snapshot (HTML, A4 PDF, Markdown) | Free read, GEO v1/v2, 360° report, technical audit, report access |
| **2. Understand** | Project memory, observed query-page data, local lexical clusters, imported competitor ranks and backlinks, buyer-question hypotheses, and authorised crawler logs; optional separately configured legacy market data | Keyword Explorer, Domain Explorer, Backlink Intelligence, AI Prompt Explorer, customer journey |
| **3. Prepare** | Corrective drafts and Apply Mode previews (robots/meta policy, llms.txt skeleton), answer-grounded content scoring and local AEO drafts, visual cross-channel campaign planning, social campaign preparation with product facts | Generators, Apply Mode previews, AEO writer, Campaign Studio, social |
| **4. Measure** | GA4, Search Console and GTM views; AI-answer imports (Meteoria, Peec AI, Qwairy, Profound) and optional API collection (OpenAI, Claude, Mistral, Grok); share-of-voice and citation-gap views; matched-cohort period comparisons; commerce sync (Shopify, PrestaShop) and CRM timelines; declared experiments with computed sample sizes and uncertainty bounds; honest ROI scenario sets with immutable revisions; durable scheduled collections behind an opt-in flag | Analytics, AI visibility, visibility jobs, commerce, CRM, Experimentation Studio, ROI Studio |
| **5. Coordinate** | Unified approvals, product-grounded intent planning, one-dated-record GTM audit, member Portfolio, versioned report templates and action schedules, optional client sharing, specialist skills and a source-citing data assistant | Decision workflows, Report Studio, Agency Client Portal, Agent Skills, data agent |

Any third party can verify each claim: the
[capability register](docs/journey/CAPABILITIES.md) separates implemented
behavior, configuration requirements, incomplete work and release evidence.

## Screens

Bilingual illustrations of the module contracts, served from the same
assets as the website ([English homepage](https://gtm.kayroslab.com/),
[French homepage](https://gtm.kayroslab.com/fr/)). Every screen carries
demo data and states its own limits: no customer result is implied, a
projected improvement is never historical performance, and a scenario
projection is never a measured performance.

| Screen | What it shows |
| --- | --- |
| ![GEO board screen](site/assets/screens/geo-board-en.svg) | Free read and GEO v2 board: measured score, per-category facts and a projected trajectory ([French version](site/assets/screens/geo-board-fr.svg)) |
| ![Experimentation Studio screen](site/assets/screens/experimentation-studio-en.svg) | A declared experiment: approved draft, A/B design with computed sample size, declared confounder, observed result with uncertainty bounds and a recorded decision ([French version](site/assets/screens/experimentation-studio-fr.svg)) |
| ![Growth ROI Studio screen](site/assets/screens/roi-studio-en.svg) | A scenario set with facts per label, payback month inside the declared horizon, immutable revisions and the disclaimer ([French version](site/assets/screens/roi-studio-fr.svg)) |

## Interfaces

- **Bilingual console** (`/console/?lang=fr|en`): five business areas, 30+
  specialist screens, an on-entry GTM coach that proposes the next action from
  your actual sources, contextual **?** explanations for every figure
  (origin, relationships, consequences, freshness).
- **Public CLI** (`gtm-growth`): audits and GEO checks from the command line,
  `gtm-growth doctor` for configuration health.
- **MCP server**: the same engine exposed to MCP clients through
  [108 stable tool contracts](docs/mcp/TOOLS.md) with read/write
  classification, `confirm` gates and env flags on every write; the reference
  is generated from the tool sources, so it cannot drift.
- **Interactive MCP Apps**: seven sandboxed read-only result views, without client-side network calls; the original textual tool response remains available. Host support must be verified.
- **Agent Skills**: 25 independent workflows with a non-overwriting installer. The five private local-research tools require an explicitly selected OAuth member workspace.
- **Personal agents (PAP)**: an opt-in, read-only agent facade with
  per-user, per-workspace authorisation sources, durable revocation, plus a
  propose-only operations surface behind `PAP_OPERATIONS_ENABLED` (off by
  default). Agents can propose governed catalog operations; only the tenant
  administrator approves and executes.

## Honesty and evidence rules

GTM Growth refuses the industry's habitual shortcuts. These rules are enforced
in the code and asserted in CI:

- `null` never becomes zero and unknown is displayed as such.
- No score is invented from missing data; shared or non-consented evidence is
  not published on the public report.
- Readiness (a technical preparation score) is not measured AI visibility; a
  question hypothesis is not observed demand; referrer attribution is not
  causal revenue proof. The
  [measurement guide](docs/marketing/MEASUREMENT.md) states the current limits.
- Partner calls carry their cost and observation date on every answer.
- Talk to the [trust pack](docs/trust/README.md) for the GDPR posture with a
  per-module data map and retention rules, the customer DPA template, the OVH
  hosting page, the security page with responsible disclosure and the
  status-page policy (measured availability only).

## Run locally

```bash
git clone https://github.com/Geoking2104/GTM-Growth.git
cd GTM-Growth
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm run build
node dist/cli.js doctor
node dist/cli.js geo-audit --url https://example.com
```

Node.js 24 or newer and pnpm 11.25.0. The 0.23.0 CLI runs public audits
without Google credentials. For a local MCP client use `pnpm run start:stdio`;
for HTTP development configure access first and use
`HOST=127.0.0.1 pnpm run start:http`. See
[technical setup](docs/technical/README.md#local-setup) and the
[integration map](docs/technical/INTEGRATION-MAP.md).

### Install specialist Agent Skills

```bash
bash scripts/install-specialist-skills.sh codex all
bash scripts/install-specialist-skills.sh claude keyword-research
```

See the [skill catalogue](skills/README.md) for all 34 workflows, prerequisites and outputs. The installer skips existing skills. Use the console where a workflow requires an administrator's confirmation.

## Deployment and optional services

The repository ships a complete, tested OVH VPS deployment kit
([deploy/kayroslab-vps](deploy/kayroslab-vps/README.md)): Compose services,
Keycloak 26.4 with a matching console theme, a strict-CSP site and console,
and an isolated GEO renderer with a fail-closed egress gateway. Optional
services (Node-RED local jobs, ZenML/Postiz social worker, Eve Slack agent,
PostgreSQL/Redis visibility jobs, Mollie billing) install only if you enable
them; installing the core activates none of them. Publishing to production
remains a verified operator act, documented step by step.

## Choose your reading track

| Reader | Start here | Result |
| --- | --- | --- |
| Marketing, growth, agency, head office | [Track 1, Marketing](docs/marketing/README.md) | Customer needs, useful outputs, handoffs, measurement and honest product claims |
| Developer, integrator, operator | [Track 2, Technical](docs/technical/README.md) | Runtime, code map, access boundaries, connector setup, tests and operations |
| Both teams | [Shared customer journey](docs/journey/README.md) | The same five stages, responsibilities and acceptance criteria |
| Looking for a specific guide | [Documentation hub](docs/README.md) | Current guides, detailed contracts, operations and historical material |

Public reading guides: [Marketing](https://gtm.kayroslab.com/guides/marketing/) ·
[Technical](https://gtm.kayroslab.com/guides/technical/) (each available in EN/FR).
The documentation is English-first; the product and the public site are fully
bilingual. A product workflow, a buyer-awareness hypothesis and an observed
contact timeline carry different kinds of evidence:
[how they fit together](docs/journey/README.md#three-journeys-three-kinds-of-evidence).

## The customer journey

| Stage | Customer outcome | First destination |
| --- | --- | --- |
| **1. Diagnose** | Identify a concrete issue on one public page | Free read, GEO, technical audit, performance |
| **2. Understand** | Confirm the offer, audience and questions worth investigating | Products and pages, customer journey, Search Console |
| **3. Prepare** | Review a draft, correction preview or social campaign | Generators, GEO fixes, social, content operations |
| **4. Measure** | Inspect sourced results and documented contact events | GA4/GSC, AI answers, commerce, CRM timeline |
| **5. Coordinate** | Assign the next action and repeat with evidence | Overview, local network, reports, data assistant |

Start without signup by reading a public page. Connect only the sources needed
for the next decision. Review findings before external changes, then remeasure
using the same scope and period. The [journey blueprint](docs/journey/README.md)
contains the visual feedback loop and the handoff contract for each stage.

## Status, evidence and honest limits

The [capability register](docs/journey/CAPABILITIES.md) is the single source
of truth for what is implemented, what ships behind a flag and what is not
built. In short:

- **Implemented in source and CI-validated**: the local-first research and reporting increment above, alongside the existing governed action catalog, AEO writer, AI-crawler analytics, trust documentation and billing usage ledger. Provider-dependent features still require configured access.
- **Ships off by default** (fail-closed, operator-activated): partner bridge
  (`MARKET_DATA_ENABLED`), agent operation proposals
  (`PAP_OPERATIONS_ENABLED`), durable scheduled collections
  (`VISIBILITY_JOBS_ENABLED`, requires PostgreSQL and Redis), scheduled report
  follow-ups (`REPORT_FOLLOW_UPS_ENABLED`; each schedule is resolved in one
  explicit IANA timezone, every scheduled mail discloses its source freshness
  and carries a durable self-service unsubscribe link), external report sharing (`AGENCY_SHARE_ENABLED`; every share is bound
  to one recipient email and reads require a one-time code verification through the report SMTP sender), Apply Mode writes, cloud billing
  (Solo and Agency plans; no live Mollie merchant connection is claimed).
- **Not yet implemented / outside the code**: live deployment of the public
  GEO v2 renderer service, production Apply Mode writers deployment, named
  vendor CRM adapters, autonomous outreach, autonomous multipage crawl workers, externally embedded live client dashboards and recipient-specific SSO.

Never infer a live capability from source availability: check the
[dated release evidence](docs/journey/CAPABILITIES.md#release-evidence) before
making a live-capability claim.

## Offer and pricing

Self-hosted GTM Growth is **free** under Apache-2.0: run it, inspect it, adapt
it. The optional KayrosLAB-hosted cloud pilot proposes **Solo €39/month** and
**Agency €149/month** as pilot hypotheses; checkout, quotas, VAT treatment
(HT/TTC) and terms are configured and announced before any activation, and
partner data costs are metered transparently but never re-billed to tenants.
Optional hosting and model/provider usage can incur costs. The commercial
positioning and claims per audience are maintained in the
[marketing track](docs/marketing/README.md).

The Cloud subscription journey is documented from plan selection and review
through Mollie, server verification, renewal and cancellation. Read the
[customer guide (EN/FR)](docs/billing/CUSTOMER-GUIDE.md) or the operator runbook
([English](docs/billing/MOLLIE-SUBSCRIPTIONS-IMPLEMENTATION.md),
[français](docs/billing/MOLLIE-SUBSCRIPTIONS-OPERATIONS-FR.md)). Local payment
fixtures do not establish merchant approval or successful Mollie Test/Live
payments. The operator must complete the documented commercial, legal, tax
and real-provider acceptance requirements before opening paid Cloud access.

KayrosLab is the selected future entity for payments and accounting once its
Kbis is received. The Kbis is pending. Complete the final legal and fiscal
setup, then align and qualify the Mollie account/profile for KayrosLab before
opening Live payments.

## Marketing site and how to maintain it

The [English homepage](https://gtm.kayroslab.com/) and
[French homepage](https://gtm.kayroslab.com/fr/) lead with a free page
analysis, six original interactive product illustrations (SEO/GEO, AI
visibility, local presence, social, CRM journeys, data-assisted decisions)
and a trust band covering the open-source, evidence-first, bilingual and
compliance posture. Figures on the marketing pages are explicitly fictional
demo data; no customer result is implied.

The site is generated from one shared layout: edit
`site/landing/template.html`, the EN/FR dictionaries (`site/landing/{en,fr}.json`),
`scripts/visual-home-markup.mjs` and `site/visual-home.{css,js}`; then run
`pnpm run site:render` and `pnpm run site:check` before release. The CI
browser QA exercises the six scenes, keyboard controls, reduced motion,
mobile layout, the pricing contract and the free-audit journey in both
languages.

## Maintain and contribute

[Contribution and documentation rules](CONTRIBUTING.md) ·
[Repository audit and integration priorities](docs/maintenance/REPOSITORY-AUDIT.md) ·
[Changelog](CHANGELOG.md) · [License](LICENSE)

Built by [Geoking2104](https://github.com/Geoking2104) / **KayrosLAB**.

<!-- Preserve the former README track anchors for existing links. -->
<a id="track-1--marketing--what-gtm-growth-does-for-you"></a>
Track 1 now lives in the [Marketing guide](docs/marketing/README.md).

<a id="track-2--technical--how-it-works-and-how-to-run-it"></a>
Track 2 now lives in the [Technical guide](docs/technical/README.md).

