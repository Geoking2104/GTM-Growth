# Competitor Research Studio — Technical Guide

[Documentation hub](../README.md) · [Marketing counterpart](../marketing/COMPETITOR-RESEARCH.md) · [Capability register](../journey/CAPABILITIES.md)

The Competitor Research Studio answers twelve explicit competitor questions
(panels, atlas, keyword gap, backlinks and backlink gap, position tracking,
traffic and market, ads, PLA, display creatives, top pages / content gap, AI
visibility) from **operator-imported evidence only**. Nothing is fetched,
scraped or guessed: a value without an observation stays `Unknown` with its
reason, never a zero and never a proof of absence. This guide maps the module
to its source, configuration, routes, quotas and limits. Implemented in source
across CR-01..CR-29; it is not a production activation receipt. The
[evidence-grounded assistant](AI-ASSISTANT.md) answers the next question from
the same retained evidence, behind `COMPETITOR_ASSISTANT_V1`.

## Source map

| Area | Files |
| --- | --- |
| Engines (pure, deterministic) | `src/console/competitor-research.ts` |
| SQLite store, validation, quotas | `src/console/competitor-research-store.ts` |
| Bilingual console UI | `site/console/competitor-research.js` |
| Backend / routes / engine tests | `tests/competitor-research.test.ts` |
| Console UI tests (linkedom, FR/EN) | `tests/competitor-research-ui.test.ts` |

Every metric is **versioned and deterministic**: the same panel version, the
same matched cohort and the same definition always produce byte-identical rows
with the same evidence identifiers. Retained computations keep the panel
version, metric version, cohort and evidence they were computed with; a panel
change creates a new panel version and never rewrites a retained result.

## Panels, cohorts and refusals

- A **panel** is declared by a tenant administrator: the own verified domain
  plus at most **4 explicit competitors** — never inferred from traffic. Every
  change creates a new panel version; archiving is a soft delete that keeps the
  evidence and the audit trail. At most **20 panels per tenant**.
- A **matched cohort** is one engine, market, locale, device, depth and an
  equal window. A comparison only ever lives inside one matched cohort; a
  mismatched cohort is **refused fail-closed** with the incompatibilities
  listed verbatim (engine, market, locale, device, depth, window), never
  merged into one chart. The latest retained cohort is the only default.
- A side under the disclosed sample minimum (**30 observations per domain** by
  default) is returned flagged `insufficient_sample` with low confidence —
  data still returned, never dropped or inflated.

## Metric versions

`gap-v1` (keyword gap, opportunity = GapWeight × IntentWeight × Feasibility, a
labelled hypothesis; an unknown intent keeps the score Unknown, never guessed;
no volume, CPC or difficulty is ever invented or used) ·
`backlink-gap-v1` (sample-based, editorial quality 1.0 confirmed / 0.5
host-graph, a host-graph edge is never a confirmed editorial link) ·
`position-tracking-v2` (strictly comparable pairs only, equal-length windows,
a drop is a measured difference with before/after evidence, never a causal
claim; five alert kinds: 3+ warning, 10+ critical, new-competitor-top-3,
competitor content change on a declared URL change only — a change under the
same URL is unobservable and never guessed — and a panel-level AI SoV drop
over human-validated mentions only, behind `COMPETITOR_AI_V1`, with explicit
numerators and denominators; same rows as v1, honestly re-versioned for the
new alert outputs) · `atlas-v1` (per-domain overview, every KPI shows its denominator and
window; no Authority Score; competitor traffic never presented as Measured) ·
`traffic-market-v1` (own traffic can be imported as Measured from GA4/GSC or a
manual reading, competitor traffic only as Estimated with method and source;
market size only imported, never computed) · `ads-v1` (paid keywords observed,
copies verbatim, spend only imported with source and range, never estimated) ·
`pla-v1` (product and offer modes, prices always "observed on [date] via
[source]", never a current price) · `toppages-v1` (observed pages, content
gaps only on observed topics, cannibalisation candidates never verdicts) ·
`display-v1` (manual creative imports only, claims verbatim labelled "claim in
a creative, not a verified fact", flagged for review, never auto-accused) ·
`aivisibility-v1` judged by `answer-judge-v1` (Share of Voice over
human-validated mentions only, engines and origins never pooled, citation
gaps never invented, prominence and sentiment are labelled heuristics, never
verdicts). The evidence-grounded assistant answers as `assistant-answer-v1`
from these retained computations; see the [assistant guide](AI-ASSISTANT.md).

## Console routes (member-level unless noted)

| Route | Purpose |
| --- | --- |
| `/competitor-research/panel/list` / `panel/get` | Read panels; `panel/get` carries `adsEnabled` and `aiEnabled` flag states |
| `/competitor-research/panel/create` / `add-competitor` / `remove-competitor` / `archive` | Administrator writes, each creating a new panel version |
| `/competitor-research/observations/import` | Bounded rank observation import, one matched cohort per run |
| `/competitor-research/keyword-gap` / `gap/history` / `gap/get` | Deterministic gap, retained computations (read-only) |
| `/competitor-research/backlinks/import` / `backlink-gap` / `backlink-gap/prospects*` | Backlink sample import, gap, CRM prospect draft / approve / revoke / ignore |
| `/competitor-research/position-tracking` | Comparable-pair position tracking (five alert kinds, honest `aiSov` coverage) |
| `/competitor-research/atlas` | Domain overview |
| `/competitor-research/traffic/import` / `market-size/import` / `traffic-market` | Traffic records, market size, traffic and market view |
| `/competitor-research/ads/import` / `ads/spend/import` / `ads` | Ad observations, imported spend, ads view (flag) |
| `/competitor-research/pla/import` / `pla` | PLA observations and view (flag) |
| `/competitor-research/display/creatives/import` / `display/facts/import` / `display` | Creative imports, confirmed facts, creatives view (flag) |
| `/competitor-research/top-pages` | Top pages / content gap view |
| `/competitor-research/ai-visibility/*` | Prompt cohorts (create, prompts/add, admin approve/archive), answers import, mention review, view (flag) |
| `/competitor-research/assistant/ask` / `feedback` / `correct` / `queue` | Evidence-grounded assistant: structured question, confirmation, correction with a mandatory reason, review queue (flag) |

## MCP tools (read-only, tenant-scoped competition MCP)

`competitor_panel_list` · `competitor_keyword_gap` · `competitor_backlink_gap`
· `competitor_position_tracking` · `competitor_traffic_get` ·
`competitor_ads_get` · `competitor_pla_get` · `competitor_top_pages_get` ·
`competitor_ai_visibility_get`

## Feature flags (fail-closed, default off)

| Flag | Gates | Default |
| --- | --- | --- |
| `COMPETITOR_ADS_V1` | Ads, PLA and display creatives: routes, MCP tools and the console screens | off |
| `COMPETITOR_AI_V1` | AI visibility: routes, MCP tool and the console screens; the declared per-day API budget defaults to **0** | off |
| `COMPETITOR_ASSISTANT_V1` | Evidence-grounded assistant: the four assistant routes and the console screens; no model call exists in the module | off |

While a flag is off, every gated route refuses with the operator instruction
and the console shows no screen for the module — never a half-enabled
interface. No API collection exists anywhere in the AI module: the budget is
declarative, `used` stays 0, no engine is called, nothing is scraped.

## Import quotas and limits

| Import | Per run | Retained |
| --- | --- | --- |
| Rank observations | 1000 | 20000 per tenant |
| Backlink edges | 2000 | 50000 |
| Traffic records | 200 | 5000 |
| Market sizes | — | 100 |
| Ad observations | 200 | 5000 (copies 5000, spends 100) |
| PLA observations | 200 | 5000 (copies 5000) |
| Creatives | 200 | 2000 (claims 5000, confirmed facts 500) |
| AI answers | 200 | 5000 (mentions 10000) |
| AI prompt cohorts | — | 20 per panel, 200 prompts per cohort, 100 per batch |
| Assistant answers | computed, never imported | 200 per tenant |
| Assistant corrections | — | 500 per tenant |

Duplicates are always reported with the kept evidence, never merged. All
writes are append-only with `computed_at` and metric versions; soft deletes
keep the audit trail.

## Limits (explicit)

- No scraping, no autonomous collection, no automatic asset download: every
  import is bounded, authorized and operator-triggered; the creative
  thumbnail is only ever an explicitly imported URL.
- No invented figure: spend, market size, volume, prices, shares without a
  denominator, traffic presented as Measured for a competitor — none of these
  exist; an absent observation is `Unknown` with its reason.
- Verbatim is never rewritten: ad copies, PLA copies, creative claims, AI
  answers and mentions keep their exact imported text with their evidence.
- Human review is authoritative: cannibalisation candidates, creative claim
  comparisons and AI mentions are observations for a reviewer — confirmations
  and rejections belong to humans, and a rejected AI mention counts nowhere.
- Nothing publishes from this module: no brief is created from the top pages
  view, no outreach is sent from a CRM prospect, no draft is approved here.

See the [capability register](../journey/CAPABILITIES.md) for the
source/activation/release distinction, the [assistant guide](AI-ASSISTANT.md)
for the copilot's guardrails and correction flow, and the CHANGELOG entries
CR-01..CR-29 for the per-increment acceptance evidence.
