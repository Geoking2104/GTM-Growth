# Capability and delivery register

[Documentation hub](../README.md) · [Marketing](../marketing/README.md) · [Technical](../technical/README.md)

Reviewed **15 November 2026 (Asia/Shanghai)** against source revision
[`353e658`](https://github.com/Geoking2104/GTM-Growth/commit/353e65878f8142627430549968ecce31d43cc9a2).
This is a dated register, not a live service monitor. “Implemented” means present
in the reviewed source. It does not mean deployed, connected or accepted by a live customer.

## Status vocabulary

| Status | Meaning |
| --- | --- |
| **Implemented** | Source and a user/API path exist; configuration may still be required |
| **Optional integration** | Separate deployment/provider setup required |
| **Foundation** | Library/contract exists but the complete user workflow is not wired |
| **Blocked / deferred** | User action disabled or end-to-end capability absent |

## Capabilities by journey

Increment of **18 December 2026 (Europe/Paris)**, evidence-grounded assistant
and operator skills (CR-28..CR-30, PRs #288 and #289 for the assistant): the
[Competitor Research Studio](../technical/COMPETITOR-RESEARCH.md) gains its
deterministic, local copilot — no model call exists in the module, an answer
is always computed from the retained evidence of the panel — behind the
fail-closed `COMPETITOR_ASSISTANT_V1` flag (off by default). Five structured
questions (`explain-gap`, `prioritise`, `compare-ai-sov`, `draft-brief`,
`audit-tracking`) are versioned `assistant-answer-v1`: every claim carries its
evidence identifier with its retained date and method, hypotheses are labelled
and never measurements, proposed actions are never executed from GTM Growth,
an absent observation keeps its reason in the Unknowns, never a zero, and the
free-text question is kept verbatim for the audit trail, never parsed — only
the structured kind selects the computation. While `COMPETITOR_AI_V1` is off
the AI SoV comparison reads no AI data at all and answers Unknown with its
reason; a brief is drafted from confirmed facts only; the tracking audit names
its confounders, never a causal claim. Operator corrections
(`/assistant/correct`) are retained with their **mandatory reason**, the
original answer is kept for the audit and the corrections travel with the
panel's next answers, never silently rewritten; confirmation
(`/assistant/feedback`) and the bounded review queue (`/assistant/queue`,
200 retained answers and 500 retained corrections per tenant) complete the
loop. The bilingual console (CR-29) renders the structured-question form, the
evidence card, the correction form and the review queue only while the flag
is on, never a half-enabled interface. Three operator skills
([competitor-gap](../../skills/competitor-gap/SKILL.md),
[competitor-backlink](../../skills/competitor-backlink/SKILL.md),
[competitor-ai-visibility](../../skills/competitor-ai-visibility/SKILL.md)),
each installable individually with its read-only `competitor_*` MCP reads and
its evidence contract, join the specialist skills (37 listed); the
[assistant guide](../technical/AI-ASSISTANT.md) documents the guardrails, the
question kinds, the correction flow and the review queue, and the studio
[technical](../technical/COMPETITOR-RESEARCH.md) and
[marketing](../marketing/COMPETITOR-RESEARCH.md) guides now reference
CR-01..CR-29 with the third flag, the assistant routes and the bounded
retention. Source validation and CI receipts belong to the implementation
PRs; this entry is not a production activation receipt.

Release review **0.26.0** · **2026-12-18**. The Competitor Research Studio
evidence-grounded assistant and operator skills (CR-28..CR-30, PRs #288..#290)
are available in source on top of the studio reviewed in 0.25.0: the
deterministic, local copilot `assistant-answer-v1` behind the fail-closed
`COMPETITOR_ASSISTANT_V1` flag (default off, no model call exists in the
module) with its five structured questions (`explain-gap`, `prioritise`,
`compare-ai-sov`, `draft-brief`, `audit-tracking`) — every claim citing its
retained evidence with its date and method, hypotheses labelled never
measurements, proposed actions never executed from GTM Growth, the free-text
question kept verbatim and never parsed, unknowns with their reasons never
zeros — the bilingual console screens (structured-question form, evidence
card, correction form with its mandatory reason, review queue; bounded
retention of 200 answers and 500 corrections per tenant), three operator
skills (`competitor-gap`, `competitor-backlink`, `competitor-ai-visibility`,
37 listed) with their evidence contracts, and the assistant, studio and
register documentation. Publication and runtime activation require their own
evidence. [Upgrade guide](../UPGRADING.md)

Increment of **17 December 2026 (Europe/Paris)**: the
[Competitor Research Studio](../technical/COMPETITOR-RESEARCH.md) is
implemented in source (CR-01..CR-21, PRs #258..#278): declared panels (own
verified domain plus at most four explicit competitors, versioned, archived
soft, never inferred from traffic), bounded operator-triggered imports and
deterministic, versioned metrics retained with their matched cohort and
evidence. Twelve screens answer the competitor questions a team asks —
atlas, keyword gap, backlinks and backlink gap (with CRM prospect drafts that
require a public proof), position tracking, traffic and market, search ads,
PLA, display creatives, top pages / content gap and AI visibility — each with
its metric version (`gap-v1`, `backlink-gap-v1`, `position-tracking-v1`,
`atlas-v1`, `traffic-market-v1`, `ads-v1`, `pla-v1`, `toppages-v1`,
`display-v1`, `aivisibility-v1` judged by `answer-judge-v1`). A comparison
outside one matched cohort is refused fail-closed; an absent observation
stays Unknown with its reason, never a zero; a page, a creative claim or an
AI mention is observed, never judged; cannibalisation candidates, claim
comparisons and mention validations belong to a named human reviewer. Nine
read-only `competitor_*` MCP reads and bilingual member-level console
screens accompany the studio. Ads, PLA and creatives are gated by the
fail-closed `COMPETITOR_ADS_V1` flag and AI visibility by `COMPETITOR_AI_V1`,
both off by default; the declared AI collection budget defaults to 0 and no
API collection exists in the module. No scraping, no autonomous collection,
no invented figure and no publishing from the module: the [marketing
guide](../marketing/COMPETITOR-RESEARCH.md) and [technical
guide](../technical/COMPETITOR-RESEARCH.md) document the quotas and limits.
Source validation and CI receipts belong to the implementation PRs; this
entry is not a production activation receipt.

Increment of **17 December 2026 (Europe/Paris)**, position tracking alerts
completion (CR-24..CR-26, PRs #282..#284): the position tracking module of
the [Competitor Research
Studio](../technical/COMPETITOR-RESEARCH.md) honestly re-versions to
`position-tracking-v2` and completes the five alert kinds of the studio
contract — 3+ warning, 10+ critical, new-competitor-top-3, **competitor
content change** (fired only when a competitor's declared page for a
tracked keyword changed URL between the two strictly comparable windows,
never for the own domain, never when the declared page is null, naming the
two operator-imported pages with the pair's before/after observation
evidence; a change under the same URL is unobservable from imports and
never guessed) and the panel-level **AI SoV drop** (only behind the
fail-closed `COMPETITOR_AI_V1` flag, only from human-validated mentions
whose answer was observed inside the two compared windows, with explicit
before/after numerators and denominators and the mention evidence; no
validated mention in a window means no alert, never a claim that the
Share of Voice did not drop, and the response discloses its `aiSov`
coverage). The bilingual console renders the five kinds with per-kind
comparability and confounder notes, suggested action drafts never executed
from GTM Growth and the honest `aiSov` coverage note; the marketing and
technical guides document `position-tracking-v2`. Same rows as v1:
tracking stays computed on demand, nothing retained, and the honest
re-version exists only because the alert outputs changed. A historical
CHANGELOG block-transfer defect (the CR-05/CR-06 entry bodies misplaced
and one truncated) was repaired in the same increment. Source validation
and CI receipts belong to the implementation PRs; this entry is not a
production activation receipt.

Increment of **5 December 2026 (Europe/Paris)**: the [local-first research roadmap](../product/OPEN-SOURCE-SEO-ROADMAP.md), [22 specialist skills](../../skills/README.md), [MCP Apps](../mcp/APPS.md), [Report Studio](../product/REPORT-STUDIO.md) and [Agency Client Portal](../product/AGENCY-CLIENT-PORTAL.md) are implemented as initial source increments. Local project memory, retained search evidence, lexical clustering, rank and backlink imports, a Common Crawl sample extractor, confirmed CRM prospects, prompt hypotheses and verified-host static crawl jobs are available without mandatory paid APIs. Seven read-only interactive views and five new member OAuth MCP reads accompany the specialist skills. Report sharing is opt-in. The [PR #152 CI](https://github.com/Geoking2104/GTM-Growth/actions/runs/47573545951) passed all eight jobs; independent production and real-host acceptance remain separate. See linked contracts for limits and remaining work.

Increment of **27 November 2026 (Europe/Paris)**: the
[native AI tracker](../product/AI-TRACKER-NATIVE.md) is implemented in source
(PR #114 backend, PR #115 front): dedicated SQLite storage, official-API
collectors (mode `api-approximation`), a per-engine Playwright scraper
(mode `consumer-ui`), a local Ollama judge versioned per judgement, read-time
metrics, opportunity rules, an idempotent worker, MCP tools `ai_tracker.*` and
the bilingual `#ai_tracker` console section. Scrapers are off by default per
tenant: activation is a tenant-admin act behind a versioned GTM Growth
disclaimer (`GTM_TRACKER_DISCLAIMER_VERSION`) recorded in
`ai_engine_settings`; the worker re-checks the current consent before each
collection and `AI_TRACKER_SCRAPER_<ENGINE>_ENABLED=false` locks an engine on
the deployment. Source validation and CI receipts belong to the implementation
PRs; this entry is not a production activation receipt.

Increment of **20 November 2026 (Europe/Paris)**: [Campaign Studio](../product/CAMPAIGN-STUDIO.md)
is implemented in source: JointJS graph, channel schedule and table; durable
workspace campaigns, evidence snapshots, dates, responsible roles, dependencies,
locks, checklists, budgets, sourced KPIs, comments and version history. Local
rules and explicit configured AI accounts produce reviewable draft changes.
Native module approvals and external execution remain separate. Full directory
assignment, timed automation and realtime coediting are outside this increment.
Source validation and CI receipts belong to the implementation PR; this entry
is not a production activation receipt.

Increment of 18 November 2026: [durable public audit pilot](../technical/AUDIT-PIPELINE.md)
is implemented in source with PostgreSQL admission/outbox, bounded Bu
llMQ workers,
resumable browser progress, snapshot-based invitations and protected metrics.
It does not establish an OVH release, real SMTP acceptance, live Mollie activation
or migration of the remaining module stores. See the exact pipeline tests/runbook.

Increment of 18 November 2026: AI observation **provenance** (`imported` / `collected`,
with pre-existing panels summarized as `unverified`) and **citation gap analysis** are
implemented in source: every stored answer keeps its origin across re-imports, and the
read-only `/ai-visibility/citation-gaps` route classifies the panel's cited URLs (own,
competitor, Reddit, YouTube, LinkedIn, Wikipedia, web) with bounded gap lists. A brand
without a declared website is unknown evidence, never zero; no provider call, market
sampling or console panel UI is added. See the
[observation model specification](../specs/AI-VISIBILITY-OBSERVATION-MODEL-v1-2026-11-18.md).
Not part of the 15 November reviewed revision `353e658`.

Increment of 18 November 2026: the **isolated Playwright renderer** and the
**fail-closed HTTPS egress gateway** for verified-domain GEO v2 audits are merged
(PR #29): the renderer authorises every request against the tenant-domain grant
read-only, and the egress gateway admits only the verified hostname on 443 at
public IPv4 addresses, inside a resource-capped, read-only Docker topology with a
network-boundary CI smoke. No public service, domain-verification route or
production deployment is included. PR #30 was closed as superseded because its
42-control contracts and evidence enrichment already exist on main; the mapping
is recorded in the pull request. Not part of the 15 November reviewed revision
`353e658`.

Increment of 18 November 2026: **before/after public audit comparisons** are
implemented at the audit API level: a completed `GET /api/audits/:id` response
now pairs the requestor's own earlier completed snapshot of the same URL
(matching method and observed page required) and reports outcome-leve
l counters,
changed controls, plan evolution and observation dates. Only public outcomes
are compared; points and scores stay withheld and the stored snapshot contract
is unchanged. Console UI display of the comparison is not part of this
increment. See the [audit pipeline runbook](../technical/AUDIT-PIPELINE.md).

Increment of 18 November 2026: the **first Phase 0.4 execution slice** of Apply
Mode is implemented. A scoped WordPress REST writer updates exactly the
reviewed `title`+`content` of one existing post or page, only after a drift
compare-and-swap, an encrypted pre-write snapshot and the atomic consumption of
a single-use approval under a one-active-attempt target lock. The engine
verifies by re-inspection (`verified`, `to_verify`, or `uncertain` with the lock
kept), and a second explicit approval authorizes a drift-safe rollback that
never clobbers a target that moved on. Console mutation routes are opt-in from the server composition root with
per-tenant `WP_*` environment credentials and fail closed by default; the
`APPLY_*` registry key/database flags are documented in the ADR but their
production server wiring remains a later increment. robots.txt file writers
are still pending the owner's file-connector selection and GTM publication
remains out of scope. Not part of the 15 November reviewed revision
`353e658`.

Increment of 18 November 2026: **per-scope impact timelines and white-label
client exports** are implemented. `GET /api/audits/:id/timeline` compares the
requestor's own consecutive completed snapshots of one URL, pairwise through
the existing public-outcome classifier, with an explicit per-step confidence
(grid version, measured coverage, observation window) — and counters are
never summed across steps, scopes or clients. J+14 and J+28 follow-ups are
surfaced as bilingual suggested dates only; nothing is emailed or scheduled
automatically. Email-verified invitations accept one strictly validated client
brand rendered by the existing A4 PDF/Markd
own pipeline, still one snapshot
per report and one language per client, with no metric aggregation. The
public read page now renders the per-step timeline and the follow-up dates
after the report invitation (run-token authorised); the panel disappears
without breaking the read when the trajectory is unavailable. Not part of the 15 November reviewed
revision `353e658`.

| Stage / capability | Source status | Activation or scope | Evidence / reference |
| --- | --- | --- | --- |
| Diagnose: public read / 360° report | Implemented; deployed on the OVH production instance on 24 November 2026 (see [release evidence](#release-evidence)) | One public page, GEO v1/SEO evidence, five distinct pillars, evidence-linked FR/EN actions and A4 browser print. Private metrics and score gains remain unknown; before/after comparisons exist at the audit API level for public outcomes with matching method and URL | [Free report contract](../product/FREE-REPORT-360.md), [free read](../../src/freeread/index.ts), [public API](../PUBLIC_API.md) |
| Diagnose: GEO, citability, sitemap, performance | Implemented | Authorised URLs; lab/field data and readiness remain distinct | [GEO](../GEO.md), [CLI](../CLI.md) |
| Diagnose: GEO v2 | Foundation; renderer and egress gate merged | 42-control contracts, ownership registry and offline rendering code are on main; the isolated renderer and the fail-closed egress gateway are merged with CI smokes but not deployed as a public service. Verified-domain grants are operator-issued; before/after comparisons are not inferred | [Rubric](../../src/geo/score/v2/rubric.ts), [renderer](../../src/geo/rendering/geo-renderer.ts), [egress gate](../../src/geo/rendering/geo-egress.ts), [deploy guide](../../deploy/geo-renderer/README.md), [pilot ADR](../architecture/GEO-V2-PLAYWRIGHT-PILOT.md) |
| Understand: buyer questions | Implemented | Actual Product/Service context and explicit confirmation; at most two selected comparable offers; unsupported stages stay empty | 
[Current contract](../product/CUSTOMER-JOURNEY-INTEGRATION.md), [model](../../site/console/customer-journey-model.js) |
| Understand: products/pages | Implemented | Bounded public metadata sample or previewed admin JSON import; not an exhaustive crawl | [Console readiness](../product/CONSOLE-READINESS.md), [catalog API](../../src/console/visual-catalog.ts) |
| Understand: search/keywords | Implemented | Authorised GSC property, date range and tracking configuration | [Google adapters](../../src/google/), [keywords](../../src/console/keywords.ts) |
| Prepare: generators/content ops | Implemented | Templates or optional model configuration; approved WordPress creation is draft-only | [Content ops](../../src/console/content-ops.ts), [Ops routes](../../src/console/ops-routes.ts) |
| Prepare: Apply Mode | Preview implemented; first execution slice implemented behind opt-in flags | Robots diff; encrypted snapshot/approval registry; WordPress REST `title`+`content` writer with single-use approval, target lock, verified execution receipt and second-approved rollback. Off by default; no robots.txt file writer or GTM publication | [Apply ADR](../architecture/APPLY-MODE-MVP.md), [execution engine](../../src/apply/execution.ts), [routes](../../src/console/apply-routes.ts) |
| Prepare: Social | Implemented + optional integration | Roles, exact independent approvals, explicit scheduling, Postiz accounts and ZenML worker. Outreach sending remains manual | [Reviewed contract](../product/SOCIAL-TOOLKIT-SPEC-REVIEW.md), [operations](../../deploy/social/README.md) |
| Prepare: IndexNow / Google writes | Implemented | Tool-specific enablement/confirmation; receipt is not indexing proof | [IndexNow](../INDEXNOW.md), [GTM writes](../PHASE3_WRITE.md) |
| Measure: GA4/GSC/GTM | Implemented | Service account, enabled APIs and exact resource access | [Tracking integration](../GTM_INTEGRATION.md), [Google modules](../../src/google/) |
| Measure: AI imports | Implemented | Sourced, dated answe
r dataset and tenant authorisation; normalised CSV/JSON connectors for tracker exports (Meteoria, Peec AI, Qwairy, Profound) with the brand declared by the tenant, fail-closed per row, provenance `imported`; console panel offers preview-then-commit import to administrators | [Provider guide](../product/AI-VISIBILITY-PROVIDERS.md), [connector](../../src/console/ai-tracker-import.ts), [panel](../../site/console/ai-visibility.js) |
| Measure: share-of-voice views | Implemented (19 November 2026 increment; not in the reviewed `353e658` revision) | Per-engine proportions over one stored panel (mentions, share of voice, visibility, sentiment); mentions counted once per response; rejected reviews excluded; `null` not zero (rendered `—` in the panel); no market-share estimation; rendered per engine in the console panel | [Share of voice](../../src/console/ai-share-of-voice.ts), [panel](../../site/console/ai-visibility.js) |
| Measure: native AI tracker | Implemented behind `AI_TRACKER_ENABLED=false` (off by default); scrapers additionally off per tenant and per engine | Native measurement of brand visibility in real AI-engine answers: official-API collectors (mode `api-approximation`) plus an optional per-engine Playwright scraper (mode `consumer-ui`, no stealth, clean stop on verification), local Ollama judge versioned per judgement, metrics computed at read time (visibility, share of voice, sentiment, position, citations; modes never mixed), opportunity rules never concluding from a single run, idempotent worker (one run/day/prompt/engine, automatic pause after two consecutive failures), MCP tools `ai_tracker.*` and the bilingual `#ai_tracker` console section (Board, Prompts, Runs, Opportunities, Engines). Scraper activation is a tenant-admin act behind the versioned GTM Growth disclaimer recorded in `ai_engine_settings`; the worker re-checks the current version before each collection; `AI_TRACKER_SCRAPER_<ENGINE>_ENABLED=false` locks an engine on the deployment; official APIs and manual import remain available without the disclaimer | [Store](../../src/ai-tracker/store.ts), [worker](../../src/ai-tracker/worker.ts), [routes](../../src/console/ai-tracker.ts), [panel](../../site/console/ai-tracker.js), [product doc](../product/AI-TRACKER-NATIVE.md) |
| Measure: evidence coverage and comparable periods | Implemented (visibility stack increment; durable jobs opt-in, see next row) | Observations carry measurement context (engine, model, mode, language, market), declared/effective provenance and a collection-verified flag; tracker imports reuse stored datasets by fingerprint; panels with the same brand signature are compared across periods through matched cohorts (`matched-cohorts-v1`) with excluded cohorts reported, CSV export and console/white-label surfacing | [Comparison](../../src/console/visibility-comparison.ts), [measurement](../../src/console/visibility-measurement.ts), [store](../../src/console/ai-visibility-store.ts) |
| Measure: durable scheduled collections | Implemented behind `VISIBILITY_JOBS_ENABLED=false` (off by default); durable jobs require PostgreSQL and Redis services | Per-tenant scheduled visibility collections on a PostgreSQL job store and Redis queue with the tenant's own AI account, dataset-capacity bounds, explicit job states and a bilingual console schedule view; the legacy i
n-process ops scheduler stands down when enabled | [Jobs](../../src/visibility-jobs/), [runtime](../../src/visibility-jobs/runtime.ts), [schedule view](../../site/console/visibility-schedule.js) |
| Understand: partner market data | Implemented behind `MARKET_DATA_ENABLED=false` (off by default); operator-owned DataForSEO-compatible partner keys, call costs are the operator's, nothing billed to tenants | Google.fr-first keyword volumes, Google SERP positions and GBP local rank grids from the operator's partner bridge: bounded tenant-admin-only calls, locale allowlist (`MARKET_DATA_LOCALES`), 7×7 latitude-compensated grid, provenance `partner-api`, observation dates and partner costs on every answer; unknown stays `null`, not-found beyond depth 20, never zero; quota-free `/market/status`; bilingual Operations panel renders volumes, SERP and the local grid with the provenance line and the disabled-bridge state | [Provider](../../src/market/provider.ts), [routes](../../src/console/market.ts), [panel](../../site/console/market.js), [runbook](../technical/MARKET-DATA.md) |
| Understand: backlink intelligence | Implemented (R5); partner overview/gap calls behind `MARKET_DATA_ENABLED=false`, disavow export free and available with the bridge off | Domain backlink overview (backlinks, referring domains, bounded referrer list) and a link gap versus one to five named competitors (domains citing a competitor without the tenant domain, capped 50, sorted by coverage) through the same operator bridge, each with `partner-api` provenance; strict domain normalisation, unknown stays `null`, never zero; tenant-admin-only partner calls, operator pays. The disavow export is a pure tenant selection (provenance `tenant-selection`): ≤200 validated domains, no partner call, nothing stored, manual Search Console import stays the operator's act | [Provider](../../src/market/provider.ts), [routes](../../src/console/market.ts), [panel](../../site/console/market.js), [runbook](../technical/MARKET
-DATA.md) |
| Understand: AI-crawler analytics | Implemented; self-hosted and free, no partner call | Tenant-supplied server/CDN access logs (nginx combined, bounded) parsed into per-crawler and per-section crawl coverage (GPTBot, ClaudeBot, PerplexityBot, OAI-SearchBot and the registry bots) with served/error splits, covered period and tenant-supplied provenance; sections not crawled stay unknown, never zero; nothing stored. Inside Apply Mode, a dry-run policy draft builds per-crawler robots choices (existing rules never rewritten, append-only specific groups with precedence notes) plus a description-free llms.txt skeleton; text drafts only, no writer wired; bilingual Operations panel, tenant-admin gated | [Logs](../../src/ai-crawlers/logs.ts), [policy drafts](../../src/ai-crawlers/policy.ts), [routes](../../src/console/ai-crawlers.ts), [panel](../../site/console/ai-crawlers.js), [runbook](../technical/AI-CRAWLERS.md) |
| Act: pre-approved action catalog | Implemented (R11 complete: routes, PAP propose, MCP tool docs and bilingual console panel) | Three versioned pre-approved actions (`indexnow.submit` bounded HTTPS submissions to the exact tenant host, `draft.generate` pure local drafting, `report.dispatch` of an already-due J+14/J+28 follow-up) with explicit exclusions never eligible (`apply.robots-meta`, `wordpress.publish`, `gbp.write`, `crm.write`, `social.publish`); governed SQLite ledger (`0600`), strict terms entry with 72 h expiry, approval tied to the exact terms digest, atomic execution claims, replay-safe, ambiguous results become `reconciling` and never auto-retry, external reconciliation only, per-execution audit events (capped 200 per operation); one-click `/actions/execute` `{operationId, approve:true}` gesture, surfaced in the bilingual `#ops/actions` Operations panel where every member reads the catalog and the ledger while tenant admins propose, run the one-click execution, cancel and resolve with the audit trail of each gesture rendered. PAP age
nts may only *propose* catalog operations behind `PAP_OPERATIONS_ENABLED=false` (off by default, fail-closed: unadvertised in consent, discovery and OpenAPI while off), the tenant admin still approves and executes; every write outside the catalog keeps its human confirmation; all 100 MCP tools documented with read/write classification and confirmation gates | [Catalog](../../src/actions/catalog.ts), [ledger](../../src/actions/ledger.ts), [routes](../../src/console/actions.ts), [panel](../../site/console/actions.js), [PAP propose](../../src/poppy/router.ts), [runbook](../technical/ACTIONS.md) |
| Understand: answer-grounded AEO Writer | Implemented (R8); self-hosted and free, no partner call | A tenant-supplied content is scored against the prompts of the stored AI-visibility panel (imported or collected answers): per-prompt intent-term coverage (covered/partial/absent with the evidence sentence; prompts without usable terms stay unevaluated) over the existing citability audit, combined 0.6/0.4 score, unevaluated stays `null`, never zero; local drafts (titles + outline + FAQ, bounded 5, open-source generators) for uncovered prompts with a review note. Bilingual Operations panel, member-visible, nothing stored, nothing published | [Scoring and drafts](../../src/console/aeo-writer.ts), [routes](../../src/console/aeo-writer.ts), [panel](../../site/console/aeo-writer.js), [runbook](../technical/AEO-WRITER.md) |
| Publish: stable MCP tool contracts | Implemented (R11); the MCP server ships with the `gtm-growth` entry point | All 100 server tools (GA4, GTM read/audit/write, Search Console, sGTM, Measurement Protocol secrets, Indexing API, IndexNow, CrUX/PageSpeed, commerce, GEO suite, PAP discovery, GA4 custom events) documented with a versioned name/schema/behaviour contract: read/write classification, `confirm=true` and env-flag gates for every write, bounded batches, `null` never zero, per-check evidence; the page is generated from the tool sources so the reference cann
ot drift from the code | [Tool contracts](../mcp/TOOLS.md), [tools](../../src/tools/), [response envelope](../../src/tools/response.ts) |
| Measure: API collection | Implemented for OpenAI, Claude, Mistral, Grok; Gemini collection blocked | Selected API account, explicit collection/cost confirmation. Consumer chat subscription/login is not API authorisation | [Collectors](../../src/console/ai-visibility-providers.ts), [account guide](../product/AI-VISIBILITY-PROVIDERS.md) |
| Measure: citation gaps | Implemented (18 November 2026 increment, console view 19 November 2026; not in the reviewed `353e658` revision) | One stored/collected panel; provenance kept across re-imports; brand website must be declared, unknown stays unevaluated (`—` in the panel, never zero); rendered as a "Citation gaps" section with per-category bars, top hosts and per-answer evidence rows | [Observation model](../specs/AI-VISIBILITY-OBSERVATION-MODEL-v1-2026-11-18.md), [citations](../../src/console/ai-citations.ts), [panel](../../site/console/ai-visibility.js) |
| Understand: editorial outreach | Local worksheet in AI visibility | Distinct buying prompts per cited page, manual review, draft and weekly placement checks. No email or CRM writes | [Guide](../marketing/CITATION-OUTREACH.md), [panel](../../site/console/citation-outreach.js), [tests](../../tests/citation-prospects.test.ts) |
| Measure: commerce | Implemented; live store qualification required | Shopify custom app / PrestaShop webservice, sealed credentials, sync/webhook; real-time PrestaShop needs an external companion module | [Commerce spec](../specs/ECOMMERCE-CONNECTORS-v1-2026-11-13.md), [current KPI limitations](../marketing/MEASUREMENT.md#known-commerce-limitations-in-this-revision) |
| Report: impact timeline and J+14/J+28 reminders | Implemented (18 November 2026 increment; not in the reviewed `353e658` revision) | One requestor, one public-URL scope; consecutive snapshot pairs with explicit per-step confidence; J+14/J+28 are surfaced dates only, never automatic actions; outcome counters are never summed across steps, scopes or clients; the public read page renders the per-step trajectory and the J+14/J+28 date plan after the report invitation, run-token authorised | [Timeline](../../src/impact/timeline.ts), [follow-ups](../../src/impact/follow-ups
.ts), [panel](../../site/console/impact-timeline.js), [pipeline runbook](../technical/AUDIT-PIPELINE.md) |
| Report: scheduled J+14/J+28 dispatch | Implemented (19 November 2026 increment; not in the reviewed `353e658` revision) | Double opt-in only: per-invitation agency choice (`followUp: "auto"`) plus the operator gate `REPORT_FOLLOW_UPS_ENABLED`; the scheduler re-measures the same URL, refuses another page, and sends one branded bilingual PDF through the A4 pipeline; recipient address sealed AES-256-GCM; three-attempt cap; session-visible plan without any address; no summed metrics | [Scheduled follow-ups](../../src/report-access/follow-ups.ts), [scheduler drain](../../src/console/ops-scheduler.ts), [pipeline runbook](../technical/AUDIT-PIPELINE.md) |
| Report: white-label client export | Implemented (18 November 2026 increment; not in the reviewed `353e658` revision) | One strictly validated brand per email-verified invitation (bounded name/tagline/color); the branded A4 PDF/Markdown export reuses the same saved snapshot: one report, one language, no metric aggregation | [Brand validation](../../src/report-access/brand.ts), [export](../../src/report-access/export.ts) |
| Measure: native CRM / client plugin | Implemented; collection off until enabled | Explicit CRM roles and exact identity proof; server adapter for external CRM/web/social sources. Vendor-specific CRM adapters are not included | [CRM spec](../product/CRM-CUSTOMER-JOURNEY-SPEC.md), [plugin API](../../integrations/crm-plugin/README.md) |
| Coordinate: global/local SEO | Implemented | Registry, exact location grants, declared ranks, 24 LOC controls and audits. Several controls need declared evidence | [Global/local](../product/GLOBAL-LOCAL-SEO.md), [operations](../product/LOCAL-SEO-OPERATIONS.md) |
| Coordinate: GBP dashboard | Implemented; operator setup required | On-demand reviews/performance, partial success; review sample up to 50; transient data | [Retail spec](../product/GBP-RETAIL-SPEC.md), 
[dashboard](../../src/local-seo/dashboard.ts) |
| Coordinate: GBP jobs and writes | Implemented + optional Node-RED | Five queued-job pollers; only phone/website writes after separate approval/readback. WF-04 scheduled performance collection remains pending | [Node-RED](../../deploy/node-red/README.md), [publication](../../src/local-seo/publication.ts) |
| Coordinate: data assistant | Implemented | Guided tenant-authorised reads and preferences; no model key for console answers | [Assistant contract](../product/DATA-AGENT-JOURNEY.md), [service](../../src/data-agent/service.ts) |
| Coordinate: Slack/Eve | Optional integration | Separate Node 26 service, model credentials and exact workspace/channel/user binding; five curated reads including customer journey | [Eve runbook](../../integrations/eve-data-agent/README.md), [bridge](../../src/data-agent/bridge.ts) |
| Cross-cutting: Cloud billing | Implemented, disabled by default | €39 Solo / €149 Agency are hypotheses. Verified payment access, configured quotas and bilingual management exist; live merchant setup and sandbox acceptance remain pending | [Shared website copy](../../site/journey-content.js), [website contract](../product/WEBSITE-CUSTOMER-JOURNEY.md) |
| Trust: compliance documentation and partner-cost metering | Implemented (R10): trust docs delivered, partner-cost metering delivered; page publication and live Mollie activation are explicit operator acts | Public-facing documentation set (`docs/trust/`): GDPR posture with per-module data map, retention and sub-processors; customer DPA template; OVH hosting page; security page with responsible disclosure; status-page policy (measured availability only). Partner-reported market-data costs are metered into the billing usage ledger (`partner-data-usd-micros`, micro-USD per UTC month) for cloud-enrolled tenants with an account only: measurement, never invoicing, unknown or invalid costs never metered, a metering failure never breaks a partner answer. Publishing t
he security/status pages and flipping the Mollie live gates stay operator checklists (`docs/trust/MOLLIE-ACTIVATION.md`) | [Metering](../../src/billing/access.ts), [market wiring](../../src/console/market.ts), [runbooks](../../docs/trust/) |

## Release evidence

GitHub Actions observations retrieved on 15 November 2026 (Asia/Shanghai):

| Evidence | Observed state | What can be concluded |
| --- | --- | --- |
| [CI 43620735464](https://github.com/Geoking2104/GTM-Growth/actions/runs/43620735464), head `353e658` | Completed / success | CI passed for the reviewed main revision |
| [OVH 43522090712](https://github.com/Geoking2104/GTM-Growth/actions/runs/43522090712), dispatch head `83c8720` | Waiting; deploy job waiting; no successful conclusion | The old README claim that this run completed is unsupported by the current Actions record |
| [OVH 43519283364](https://github.com/Geoking2104/GTM-Growth/actions/runs/43519283364), dispatch head `4eb312d` | Completed / success; created 14 November 2026 at 06:26 Asia/Shanghai | Latest successful OVH workflow found in the retrieved manual-run list; not proof that current main or every connector is live |
| [OVH 43270543975](https://github.com/Geoking2104/GTM-Growth/actions/runs/43270543975), dispatch head `5c83519` | Waiting | The earlier README also cited this waiting run as a completed deployment |
| [GEO PR #30](https://github.com/Geoking2104/GTM-Growth/pull/30) | Open / unmerged | Its proposed 42-control integration must not be presented as main-branch delivery |

This documentation pass did not dispatch a deployment or verify live authenticated
customer connections. The workflow performs a source update: identify the actual
deployed SHA from execution evidence, not only its dispatch head. Use the
[release sequence](../technical/OPERATIONS.md#release-sequence) for production acceptance.

Deployment observation recorded on 18 December 2026 (Europe/Paris):

| Evidence | Observed state | What can be concluded |
| --- | --- | --- |
| [Deploy prebuilt GTM Growth release to OVH, run #9](https://github.com/Geoking2104/GTM-Growth/actions/workflows/deploy-prebuilt-vps.yml), manually dispatched on `main` by Geoking2104 | Completed / success on 18 December 2026 (7 m 20 s); the dispatch window — after the 0.26.0 release merge `f2385c50` (12:43 UTC) and before the next main event (13:19 UTC) — fixes the selected head at `f2385c50`; the CI run on `f2385c50` (push event of the release merge) completed / success | `main` at `f2385c50` (release 0.26.0) is the deployed production source revision; the deployed SHA is fixed by the dispatch-window argument, not read from the run log — confirm it from the run's own checkout evidence before citing this row as a live-service proof |
| Public checks on `gtm.kayroslab.com`, 18 December 2026 | `/health` 200 with `{"status":"ok","sessions":0}`; the EN homepage is served; the console asset `console/competitor-research.js` is served (not 404) | The public site is served from the deployed revision and carries the Competitor Research Studio console asset |

This observation did not verify authenticated client sessions, the console
screens behind login, or the three studio flags (all fail-closed and off by
default: `COMPETITOR_ADS_V1`, `COMPETITOR_AI_V1`, `COMPETITOR_ASSISTANT_V1`).
The Report Studio increment merged on `main` at 13:19 UTC (`6340b553`,
PR #292) landed after the dispatch window and is **not** part of the deployed
revision; a subsequent deploy must repeat the checks in the
[release sequence](../technical/OPERATIONS.md#release-sequence).

Deployment observation recorded on 24 November 2026 (Europe/Paris):

| Evidence | Observed state | What can be concluded |
| --- | --- | -
-- |
| [OVH run #61](https://github.com/Geoking2104/GTM-Growth/actions/runs/45451046004), head `73e9730` | Completed / success; workflow_dispatch on `main` with `DEPLOY` confirmation and the production review approved; fast-forward of `/opt/gtm-growth` from `e4d3718` (run #60, 20 November) to `73e9730`, 17 commits; Docker rebuild and app/Keycloak readiness checks passed | `main` through `73e9730` is the deployed production source revision; the dispatch head and the fast-forward checkout are identical in this run |
| Public checks on `gtm.kayroslab.com`, 24 November 2026 | `/health` 200 with `{"status":"ok","sessions":0}`; EN homepage at the root and FR homepage at `/fr/` serve the refreshed trust band and plan badges; `/console/?lang=en` and `/console/?lang=fr` return 200; EN/FR reading guides return 200 | The public site and console pages are served from the deployed revision |

This observation did not verify authenticated client sessions, the optional GEO v2
renderer service, production Apply Mode writers or live billing; Mollie stays
inactive. A subsequent deploy must repeat the checks in the
[release sequence](../technical/OPERATIONS.md#release-sequence).

## Update rule

When a capability changes, update its source status and prerequisites here, then
update the two reading tracks and the relevant contract. Add a dated release row
only from an observed run and deployment evidence. Do not copy “live” labels into
multiple guides; link to this register. Historical specifications describe intent,
not proof of current availability.

## Personal agent access (PAP 1.0)

Read-only facade, delegated Session verification, explicit workspace/resource consent, live Keycloak membership checks, rotating tokens and durable revocation are implemented behind `PAP_ENABLED=false`. The EN/FR console includes Connected agents. Deployed Keycloak qualification, upstream validator results and real-agent production compatibility remain **not verified**. See [scope and acceptance](../PA
P.md) and [runbook](../technical/PAP-RUNBOOK.md). PAP access events are not CRM touchpoints. L2 writes and L3 merchant/customer identity integration are outside this release.
