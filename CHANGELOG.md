# Changelog

## [Unreleased]

### Added

- Report Studio: social, competitive and AI evidence in the private client
  dashboards (PR #292): a private dashboard template selects retained social
  observations, rank cohorts and AI answers — the existing templates and the
  public free report stay separate — a dashboard review exports a revision as
  PDF, HTML or Markdown with the closing actions copied by channel, and the
  existing Cloud subscription, quota and workspace checks are kept. New
  coverage tests private reports, subscription checks, missing values and
  tenant boundaries. No customer data or client PDF is committed, nothing
  contacts a model, and production deployment is separate.

## [0.26.0] - 2026-12-18

### Added

- Competitor Research Studio: evidence-grounded assistant backend (CR-28):
  the deterministic, local copilot of the studio (spec §6) lands behind the
  fail-closed `COMPETITOR_ASSISTANT_V1` flag (default off): no model call
  exists in this module, an answer is always computed from the retained
  evidence of the panel. Five structured questions (`explain-gap`,
  `prioritise`, `compare-ai-sov`, `draft-brief`, `audit-tracking`) are
  versioned `assistant-answer-v1`: every claim carries its evidence
  identifier with its retained date and method, hypotheses are labelled and
  never measurements, proposed actions are never executed from GTM Growth,
  and an absent observation keeps its reason in the Unknowns, never a zero,
  never silence. The free-text question is kept verbatim for the audit trail
  and never parsed: only the structured kind selects the computation. While
  `COMPETITOR_AI_V1` is off the AI SoV comparison reads no AI data at all
  and answers Unknown with the reason, never a proof of absence; behind the
  flag the comparison stays per engine over human-validated mentions only,
  never pooled, with explicit numerators and denominators. A brief is
  drafted from confirmed facts only: a topic without a supporting fact stays
  Unsupported, never invented, and nothing is ever published from here. The
  tracking audit names the confounders checklist and the sample sizes
  against the declared minimum, never a causal claim. Operator corrections
  (`/assistant/correct`) are retained with their mandatory reason, the
  original answer is kept for the audit and the corrections travel with the
  panel's next answers; confirmation (`/assistant/feedback`) and the review
  queue (`/assistant/queue`) complete the loop. Two tenant-scoped tables
  retain the bounded answer and correction history.
- Competitor Research Studio: assistant console UI (CR-29): the
  evidence-grounded copilot screens, rendered only when
  `assistantEnabled` is on (fail-closed `COMPETITOR_ASSISTANT_V1`, never a
  half-enabled interface): a structured-question form where only the
  question kind selects the deterministic computation and the free-text
  question is kept verbatim and never parsed, and kind-specific fields
  (retained gap computation, declared intent and bounded limit, declared
  competitor for the AI SoV comparison, brief topic, declared keyword set
  for the tracking audit) sent only for their own kind. The answer card
  shows the summary, the cited evidence with its retained date and
  method, the labelled hypotheses, the proposed actions (priority shown,
  never executed from GTM Growth), the Unknowns with their reasons, the
  confidence with explicit counters and the review state, a confirm
  button, and a correction form whose reason is mandatory — the original
  answer is retained for the audit and the panel corrections travel with
  the next answers. The review queue lists the retained answers and
  corrections of the panel, most recent first, never silently rewritten.
  While the flag is off the screens show the operator instruction only,
  in FR and EN.
- Competitor Research Studio: operator skills and assistant documentation
  (CR-30): three new specialist skills — `competitor-gap` (matched-cohort
  keyword gap with the labelled opportunity hypothesis, no invented volume),
  `competitor-backlink` (sample-based backlink gap with the
  confirmed-editorial / host-graph distinction and proof-backed CRM prospect
  drafts left to human review) and `competitor-ai-visibility` (per-engine
  Share of Voice over human-validated mentions, never pooled, behind the
  fail-closed `COMPETITOR_AI_V1` flag) — each installable individually, with
  its read-only `competitor_*` MCP reads and its evidence contract; the
  skills README now lists 37 workflows. A new AI Assistant guide
  (`docs/technical/AI-ASSISTANT.md`) documents the guardrails (no model
  call, the verbatim question never parsed, every claim citing its retained
  evidence, hypotheses labelled, proposed actions never executed), the five
  question kinds, the four assistant routes, the correction flow with its
  mandatory reason and the bounded review queue (200 retained answers and
  500 retained corrections per tenant). The studio technical and marketing
  guides now reference CR-01..CR-29 and document `COMPETITOR_ASSISTANT_V1`,
  the assistant routes and the bounded retention, and the dated capability
  register increment records the assistant and the skills as source
  increments, never as production activation receipts.

## [0.25.0] - 2026-12-17

### Added

- Competitor Research Studio: position tracking alerts completion (CR-24):
  the two alert kinds of the position tracking module missing from
  `position-tracking-v1` are implemented, and the definition is honestly
  re-versioned `position-tracking-v2` (same rows, new alert outputs; tracking
  computations are computed on demand, none retained, none rewritten). A
  **competitor content change** alert fires when a competitor's declared page
  for a tracked keyword changed between the two strictly comparable windows
  (same keyword, domain, cohort, method, equal-length windows): the alert
  names the two operator-imported pages (before → after URL) with the pair's
  before/after observation evidence — a change under the same URL is
  unobservable from imports and never guessed, a null declared page never
  invents one, and the own domain never raises this alert. An **AI SoV drop**
  alert fires only behind the fail-closed `COMPETITOR_AI_V1` flag (default
  off): the own Share of Voice over human-validated mentions only
  (panel-level formula, SoV = own validated mentions / all validated mentions
  of the window) is computed for each compared window from answers observed
  inside it; a measured decrease carries explicit before/after numerators and
  denominators and the validated mention evidence — a rejected mention counts
  nowhere immediately. No validated mention in a window means no alert, never
  a claim that the Share of Voice did not drop: the response discloses its
  `aiSov` coverage (enabled, reason, before/after rationals) so the console
  can say so, and while the flag is off no AI data is read at all. Alert
  counts carry the two new kinds and the tracking note states the honest
  limits of both alerts.
- Competitor Research Studio: position tracking alerts console UI (CR-25):
  the five alert kinds of `position-tracking-v2` are rendered in the
  console in FR and EN: a competitor content change alert names the
  declared URL change (before → after) of the competitor's tracked page,
  and the panel-level AI SoV drop alert shows its explicit before/after
  numerators and denominators over validated mentions, each kind with its
  own comparability and confounder notes and a suggested action draft
  never executed from GTM Growth. The no-alert message honestly covers the
  five kinds, the response's `aiSov` coverage is rendered verbatim
  (included only behind `COMPETITOR_AI_V1`, with the window reason when a
  window has no validated mention, or the disabled-flag reason while the
  flag is off), and the section header names `position-tracking-v2`.
- Competitor Research Studio: documentation update and CHANGELOG repair (CR-26):
  the technical guide documents `position-tracking-v2` and its five alert
  kinds (3+ warning, 10+ critical, new-competitor-top-3, competitor content
  change on a declared URL change only — a change under the same URL is
  unobservable and never guessed — and the panel-level AI SoV drop over
  validated mentions behind `COMPETITOR_AI_V1`, with explicit numerators
  and denominators), and the marketing guide extends the position tracking
  answer with the five alert kinds; both guides now reference CR-01..CR-25.
  A historical CHANGELOG block-transfer defect is repaired in the 0.24.0
  section: the CR-05 and CR-06 entry bodies are restored under their own
  headings — the CR-05 body had drifted under the CR-06 heading and was
  truncated mid-sentence — and the truncated sentence is completed (the
  read-only `competitor_position_tracking` tool exposes the tracking to
  the competition MCP, tenant-scoped).
- Competitor Research Studio: capability register (CR-27): the dated
  capability register (`docs/journey/CAPABILITIES.md`) gains its
  **17 December 2026 (Europe/Paris)** position tracking alerts completion
  increment: the position tracking module honestly re-versions to
  `position-tracking-v2` and completes its five alert kinds (3+ warning,
  10+ critical, new-competitor-top-3, competitor content change on a
  declared URL change only — a change under the same URL is
  unobservable and never guessed — and the panel-level AI SoV drop over
  human-validated mentions behind `COMPETITOR_AI_V1`, with explicit
  numerators and denominators, never a proof of absence), with the
  bilingual console rendering, the guides and the CHANGELOG repair
  recorded as source increments (PRs #282..#285); this is not a
  production activation receipt. Documentation only: no route, engine,
  screen or store change in this increment.

## [0.24.0] - 2026-12-17

### Added

- Competitor Research Studio: explicit panels, authorized imports and the
  deterministic keyword gap (CR-01, foundation of the Competitor Research
  Studio): a tenant administrator declares a competitor panel — their own
  verified domain plus at most four explicit competitors, never inferred from
  traffic — and every panel change creates a new panel version, so retained
  results keep the panel they were computed with; archiving is a soft delete
  that keeps the evidence and the audit trail. Rank observations only enter
  through a bounded, user-triggered, authorized import (at most 1000
  observations per run, one matched cohort per run, panel domains only,
  duplicates reported with the kept evidence and never merged, no scraping,
  no autonomous fetch): nothing is fetched before the operator asks. The
  keyword gap (versioned `gap-v1`) is computed locally and deterministically
  from the retained observations of one matched cohort (engine, market,
  locale, device, depth, equal window): same inputs, same rows, same evidence
  identifiers, and a re-run of the same panel version, cohort and keyword-set
  definition always reproduces the same answer. A missing observation stays
  "no observation in the cohort" — never a zero position, never a proof of
  absence. A mismatched cohort is refused with the incompatibilities listed,
  never merged into one chart, and a side under the disclosed sample minimum
  (default 30 observations per domain) is returned flagged
  `insufficient_sample` with low confidence instead of being dropped or
  inflated. The opportunity score is a transparent, labelled hypothesis
  (`GapWeight x IntentWeight x Feasibility`, feasibility is a hypothesis,
  never a measurement) and an unknown intent keeps the score Unknown — it is
  never guessed; no search volume, CPC or difficulty is ever invented or
  used. Two read-only tools (`competitor_panel_list`,
  `competitor_keyword_gap`) expose the panels and the gap to the
  tenant-scoped competition MCP.
- Competitor Research Studio: console UI (CR-02): the studio screens of the
  foundation built in CR-01, as a "Recherche concurrentielle" tab of the
  Competition section, reachable from the Intelligence area palette. The
  panel picker lists the declared panels with their version and never
  offers an inferred competitor; panel creation, competitor
  add/remove and archiving are administrator writes, each creating a new
  panel version. The authorized import is an explicit form: one matched
  cohort (engine, market, locale, device, depth, equal window), a declared
  method and provider, documented one-observation-per-line parsing, and a
  bounded batch; duplicates come back listed with the kept evidence,
  never merged, and the import result stays on screen after the reload.
  The keyword gap screen refuses a mismatched cohort with a refusal card
  listing the incompatibilities and a call-to-action to reuse the observed
  cohort — never a merged chart; a cohort without import answers Unknown.
  The gap table shows every position as an observation or an explicit
  "no observation" (never a zero), sorts by keyword, own position, gap
  type or opportunity, opens per-row evidence drawers (evidence IDs,
  observed URL, domains without observation), and lets the operator
  declare the intent and feasibility of each keyword: an unknown intent
  keeps the opportunity Unknown — it is never guessed — and declaring one
  recomputes the transparent `GapWeight x IntentWeight x Feasibility`
  hypothesis, with no volume, CPC or difficulty anywhere. Retained
  computations are listed with their panel version, metric version and
  cohort, and open read-only with the same evidence. Labels are FR/EN,
  badges pair colour and text, and the table is keyboard navigable with
  ARIA labels.
- Competitor Research Studio: backlink gap (CR-03): authorized backlink
  sample imports and the deterministic, versioned backlink gap
  (`backlink-gap-v1`). Backlink edges only enter through a bounded,
  user-triggered import (at most 2000 edges per run, one method cohort per
  run, panel domains only as targets, duplicates reported with the kept
  edge and never merged, no scraping, no autonomous fetch), and a
  host-graph edge never becomes a confirmed editorial link: the
  distinction is stored on every edge and shown everywhere. The gap is
  computed locally and deterministically from the retained edges of one
  method cohort (same inputs, same rows, same identifiers) and every row
  carries the observed edge counts per side, its anchors, the public
  proof page of the first competitor edge and its evidence identifiers —
  the absence of a link in the sample is never a proof of absence. The
  gap score is the transparent, shown formula "number of competitors
  linking (0-4) x relevance (0-1, manual) x editorial quality (1.0
  confirmed, 0.5 host-graph)": an undeclared relevance keeps the score
  Unknown — it is never guessed — and no authority score is ever
  computed or invented. A side under the disclosed sample minimum
  (default 30 observed edges per domain) is returned flagged
  `insufficient_sample` with low confidence, never dropped or inflated,
  and a method cohort without import answers Unknown or is refused with
  the observed cohorts listed, never merged. CRM prospect drafts are
  evidence-first: a member can draft a prospect only from the public
  proof page of an imported edge proving a declared competitor earns the
  link — no prospect without evidence, at most one active draft per
  prospect — with explicit relevance and rationale; approval and durable
  revocation (with reason, full trace) are administrator writes, and
  nothing is ever sent from GTM Growth: no contact is created, no
  outreach, no email. A read-only tool (`competitor_backlink_gap`)
  exposes the gap to the tenant-scoped competition MCP.
- Competitor Research Studio: backlink gap console UI (CR-04): the studio
  screens of the backlink gap built in CR-03, in the panel view of the
  "Recherche concurrentielle" tab. The authorized import is an explicit
  form with documented one-edge-per-line parsing (`source URL; target
  URL; anchor; follow; first seen; last seen; method cohort`): the anchor
  and the follow flag may stay unknown, the last seen date is optional,
  and every line of a batch must carry the same method cohort — one
  cohort per batch, refused before any call otherwise; duplicates come
  back listed with the kept edge, never merged. The gap screen selects
  one observed method cohort (empty = the latest), shows the transparent
  formula "number of competitors linking (0-4) x relevance (0-1, manual)
  x editorial quality (1.0 confirmed, 0.5 host-graph)" and renders the
  sortable table: referring domain, links to you, links per competitor,
  gap score, editorial quality with the host-graph vs confirmed
  distinction, prospect status, and evidence drawers (edge IDs, anchors,
  public proof page). An undeclared relevance keeps the score Unknown —
  it is never guessed — and the per-row manual relevance (0-1) recomputes
  the gap with the declared map; an unmatched method cohort is a refusal
  card listing the observed cohorts with a call-to-action to reuse one,
  never a merged chart; a cohort without import answers Unknown. CRM
  prospects are evidence-first in the row: the draft form is prefilled
  with the row's public proof page and refuses an empty relevance or
  rationale; approval and durable revocation (reason required) are
  administrator-only writes, members can ignore with a reason, and
  nothing is ever sent from GTM Growth. Retained backlink computations
  are listed with their method cohort and open read-only with the same
  evidence. Labels are FR/EN, badges pair colour and text, and the table
  is keyboard navigable with ARIA labels.
- Competitor Research Studio: position tracking vs competitors (CR-05):
  the deterministic, versioned position tracking
  (`position-tracking-v1`) of a declared keyword set across two strictly
  comparable windows, from retained authorized imports only. A change is
  computed only on a strictly comparable pair — same keyword, same
  domain, same cohort (engine, market, locale, device, depth), same
  observation method, windows of the same length, previous window
  ending before the current one starts — and everything else stays
  Unknown with its reason (no observation in a window, unobserved
  position, method mismatch), never a zero and never a proof of
  absence. The previous window is either declared or auto-selected as
  the latest observed strictly comparable one (returned in the
  response, never guessed); a mismatched request is a refusal listing
  the incompatibilities and the observed cohorts, never a merged chart.
  Own drops of 3+ positions raise a warning and 10+ a critical alert,
  and a competitor entering the top 3 from outside it raises a
  new-competitor-top-3 alert; every alert carries its before/after
  positions and evidence identifiers, and the note declares the
  possible confounders (method and depth of the import, competition,
  seasonality, product launches) — a measured difference is never a
  causal claim. Matched pairs per domain are disclosed as the
  denominator of every change, sides under the disclosed sample minimum
  are flagged instead of dropped, and no scheduling exists: every
  comparison is operator-triggered. The response also lists the
  position history of every tracked keyword across the strictly
  comparable observed windows (same engine, market, locale, device,
  depth, same window length, ending at or before the current one),
  chronological with the current window last: the chart data behind the
  per-keyword history, equal windows only, never merged across cohorts.
  A read-only tool
  (`competitor_position_tracking`) exposes the tracking to the
  competition MCP (read-only, tenant-scoped).
- Competitor Research Studio: position tracking console UI (CR-06):
  the studio screens of the position tracking built in CR-05, in the
  panel view of the competition research tab: a cohort window
  selector, a measured-change table where a positive difference is a
  position lost and an unmatched pair stays Unknown with its reason
  (never a zero), an equal-window history per keyword (never merged
  into one chart), alerts on strictly comparable pairs carrying their
  before/after positions and evidence identifiers with suggested
  action drafts (never auto-executed), and a refusal on an
  incomparable previous window listing the incompatibilities with a
  one-click reuse of an observed window.
- Competitor Research Studio: competitor atlas / domain overview (CR-07):
  the deterministic, versioned atlas (`atlas-v1`) of the panel: observed,
  shared and missing keywords per domain in one matched cohort with the
  denominator and window disclosed on every KPI, referring domains from the
  retained backlink sample of one method cohort with its coverage, the top 5
  opportunities summed from the latest retained keyword-gap computation
  (never recomputed, formula visible), and the observed-keywords trend across
  equal comparable windows only, chronological, never merged across cohorts.
  There is no Authority Score (an imported third-party score would be shown
  as Imported with its source, never computed by GTM Growth), competitor
  traffic is never presented as Measured (Unknown without a declared import,
  never estimated) and the AI share of voice stays Unknown until validated
  mentions exist (phase 3). A side without a retained cohort or sample stays
  Unknown with its reason, never a zero and never a proof of absence, and a
  mismatched explicit window is a refusal listing the incompatibilities and
  the observed cohort, never a merged chart. Read-only route
  `/competitor-research/atlas` (member) and tool `competitor_atlas` on the
  tenant-scoped competition MCP.
- Competitor Research Studio: competitor atlas console UI (CR-08): the studio
  screens of the atlas built in CR-07, as the first block of the panel view:
  per-domain KPI cards carrying their denominator and window, the equal-window
  trend (never merged into one chart), the top 5 opportunities summed from the
  retained keyword gap with the formula visible, the AI share of voice and
  competitor traffic kept Unknown with their reasons, evidence drawers per
  card, no Authority Score (a third-party imported score would be shown as
  Imported, never computed by GTM Growth), a refusal card on an unmatched
  window with a one-click reuse of the observed cohort, and the empty state
  inviting to declare a competitor without ever auto-fetching.
- Competitor Research Studio: traffic and market backend (CR-09): a
  versioned (`traffic-market-v1`) deterministic traffic and market view per
  panel. Traffic exists only imported by the operator: the own domain alone
  can be Measured (GA4, GSC or a manual reading, point value), a competitor is
  only ever Estimated with its method and source — a measured competitor
  record is refused, never stored, and an estimate is always a range, never a
  point. A side without a record stays Unknown with its reason, never zero.
  Different windows are signalled (`comparableWindows`) and never merged into
  one chart; medium confidence requires every declared side to have one
  record in one identical window. Market players come from the declared panel
  only; keyword and backlink shares are observed shares of the matched cohort
  and the retained backlink sample, each with its denominator; the overlap is
  an observed recoupement of keyword sets and referring domains, never an
  audience overlap. A market size exists only imported with its source and
  observation date (range, never computed, never invented). Duplicates
  (domain, period, nature) are reported with the kept record, never merged.
  An unmatched window is refused with the incompatibilities listed and the
  observed cohort offered, never pooled. Everything is exposed to the
  tenant-scoped competition MCP (`competitor_traffic_get`) and to member-level
  console routes; nothing is fetched before an operator-triggered import.
- Competitor Research Studio: traffic and market console UI (CR-10): the
  studio screens of the CR-09 backend, as a panel-view block: a one-row
  operator-triggered traffic record import (the own domain alone can be
  Measured with a point; a competitor only Estimated with a range, its method
  and its source, never a point — the backend refusal is displayed verbatim,
  nothing is smoothed), a market-size import (a range with its source and
  observation date, never computed), and the `traffic-market-v1` view: per
  domain cards carrying their kind, window, point or range, method, source,
  confidence, sample and evidence record, channels as imported, Unknown with
  its reason when no record exists (never zero), a signal (never a merge) on
  different traffic windows, the observed market card with declared panel
  players only, keyword and backlink shares each with their denominator, the
  imported market size with its source and date or Unknown (never invented),
  the observed overlap of keyword sets and referring domains labelled as
  observed recoupement, never an audience, and the medium-confidence rule
  spelled out. A mismatched explicit window is a refusal card listing the
  incompatibilities with a one-click reuse of the observed cohort; nothing is
  auto-fetched, every view and every import is triggered by the operator.
  FR/EN parity, CSP-safe styling, member-level screens over member-level
  routes.
- Competitor Research Studio: advertising research backend (CR-11): a
  versioned (`ads-v1`) deterministic advertising research module behind the
  fail-closed `COMPETITOR_ADS_V1` flag (off by default, a missing or mistyped
  value never enables it): a bounded operator-triggered paid observation
  import (SERP ad sighting, Google Ads read-only export or manual ad library
  reading — no scraping, no autonomous collection) of paid keywords per panel
  domain with their ad-block position (1-10), landing page and copy, where
  ad copies are stored verbatim with their method and their sighting dates and
  are never rewritten — a copy seen again only gains a dated sighting, its
  text never moves — and duplicates (keyword, domain, date) are reported with
  the kept observation, never merged; an imported spend range per domain
  (a range with its source, period and currency, or a refusal — spend is
  never estimated by GTM Growth, without an import it stays Unknown); and the
  `ads-v1` view: paid keywords with their first/last seen dates and latest
  observed position, a position change only on matched equal windows of the
  same length (previous auto-selected or explicit, an explicit previous window
  without import is a refusal, never zero-filled), the verbatim ad copy
  gallery with its sighting history, the competitors tab with observed paid
  keyword overlap (shared and unique, null when the own side has no paid
  observation, never a zero overlap), the landing pages tab with observed
  keyword and copy counts, imported spend ranges or null, and Unknown with
  its reason when nothing was imported (never zero). An unmatched requested
  window is refused with the incompatibilities listed and the observed cohort
  offered. Everything is exposed to the tenant-scoped competition MCP
  (`competitor_ads_get`) and to member-level console routes; nothing is
  fetched before an operator-triggered import.
- Competitor Research Studio: advertising console UI (CR-12): the studio
  screens of the CR-11 backend, as a panel-view block gated by the same
  fail-closed `COMPETITOR_ADS_V1` flag — the flag gates the display too: while
  it is off the block shows only the operator instruction, never a
  half-enabled interface. With the flag on: a one-row operator-triggered paid
  observation import (matched cohort declared with the observation, paid
  position 1-10, landing page, method — SERP ad sighting, Google Ads
  read-only export or manual ad library reading — and optional verbatim copy
  fields headline/description/display URL), where copies are reported as dated
  sightings whose text never moves and duplicates (keyword, domain, date) are
  listed with the kept observation; a spend import (range with its source,
  period and currency, or the backend refusal verbatim — spend is never
  estimated); and the `ads-v1` view: the paid keywords table with first/last
  seen and the position change only on matched equal windows (signed gain,
  "—" for an unmatched pair: never zero, never a proof), the verbatim ad copy
  gallery with sighting counts and dates, the competitors tab with the
  observed paid keyword overlap labelled as a recoupement observé with its
  denominator (never an audience) and the imported spend or Unknown — jamais
  estimée, the observed landing pages with their keyword and copy counts, and
  Unknown with its reason when nothing was imported. A mismatched window is a
  refusal card listing the incompatibilities with a one-click reuse of the
  observed cohort; nothing is auto-fetched, every view and every import is
  triggered by the operator. FR/EN parity, CSP-safe styling, member-level
  screens over member-level routes.
- Competitor Research Studio: PLA / shopping research backend (CR-13): a
  versioned (`pla-v1`) deterministic PLA module behind the same Phase 2
  `COMPETITOR_ADS_V1` flag (ads + PLA ship together): a bounded
  operator-triggered PLA import (SERP shopping sighting, PLA export or manual
  product feed reading — no scraping, no autonomous collection) of observed
  products or offers per panel domain, where every row requires its
  observation date and its source: a price is always « observed le [date] via
  [source] », never a current price, never silently refreshed. The price is
  stored as the observed range (a point is a range with equal bounds) with
  its currency; for a service business without physical products the same
  engine maps offers (`mode: offer`), the mapping is explicit, never guessed.
  PLA copies are stored verbatim with their method and sighting dates and are
  never rewritten — a copy seen again only gains a dated sighting — and
  duplicates (product, domain, date, price) are reported with the kept
  observation, never merged. The `pla-v1` view: PLA positions (product, domain,
  observed price range, currency, category, landing page, copy, first/last
  seen and the latest sighting with its date and source), the PLA competitors
  tab (observed product count, observed price range across observed products,
  observed product overlap shared and unique with its denominator, null when
  the own side has no PLA observation — never a zero overlap, never an
  audience), the verbatim PLA copy gallery with its sighting history, and
  Unknown with its reason when nothing was imported (never zero). Everything
  is exposed to the tenant-scoped competition MCP (`competitor_pla_get`) and
  to member-level console routes; nothing is fetched before an
  operator-triggered import.
- Competitor Research Studio: PLA / shopping research screens (CR-14): the
  member-level console UI of the `pla-v1` module behind the same Phase 2
  `COMPETITOR_ADS_V1` flag — the flag gates the display too, so no PLA screen
  exists while it is off, only the operator instruction, never a half-enabled
  interface. The bounded operator-triggered PLA import screen (one honest
  dated row per run: product or offer, panel domain, explicit product/offer
  mode — the offer mapping for a service business is declared by the operator,
  never guessed — observed price range with its currency, observation date and
  mandatory source, optional landing page, category and verbatim PLA copy)
  reports the added observations, the verbatim copies with their dated
  sightings (the text never changes), and the duplicates with the kept
  observation, never merged. The PLA view screen shows the observed positions
  where every price is always « observé le [date] via [source] », never a
  current price, never silently refreshed; the explicit Produit/Offre mode
  column, the verbatim PLA copy gallery with its sighting history and method,
  the competitors tab with the observed product overlap and its denominator
  (Unknown, never a zero overlap, when the own domain has no PLA observation,
  and no invented price range without an observation), the confidence label
  (medium only when every declared domain has a PLA observation) and Unknown
  with its reason when nothing was imported. FR/EN parity, CSP-safe styling,
  member-level screens over member-level routes; nothing is auto-fetched,
  every view and every import is triggered by the operator.
- Competitor Research Studio: top pages / content gap backend (CR-15): a
  versioned (`toppages-v1`) deterministic content module (spec 5.10, Phase 2)
  computed from the retained rank observations of one matched cohort — the
  latest retained cohort is the only honest default and a requested window
  without an import is a refusal card listing the incompatibilities with a
  one-click observed cohort, never merged. Top pages: one row per observed
  (domain, URL) pair with its distinct observed keywords, its best-observed
  top keyword (a null position stays an observation outside the declared
  depth, never a zero), its first and last observation dates (freshness) and
  its evidence — a page is only ever an observed URL, never judged: no word
  count, no readability heuristic, never a quality proof. Content gap topics
  exist only where a competitor is observed without an own observation at all
  (`topic-missing`) or without a retained own page URL
  (`page-unconfirmed`): never guessed, never invented, with the observed
  competitor coverage kept verbatim (a null URL stays null), the intent never
  inferred here (null) and no brief ever created from the view
  (`briefStatus: none`, honestly). Cannibalisation candidates exist only on
  multiple own URLs observed for one topic: a candidate is an observation set
  with its evidence, never a verdict — confirming or rejecting it belongs to a
  reviewer. Without an observation the view answers Unknown, never zero;
  confidence is medium only when every declared domain has a retained observed
  page. Exposed on the member-level route
  `/competitor-research/top-pages` and to the tenant-scoped competition MCP
  (`competitor_top_pages_get`); nothing is fetched before an
  operator-triggered import.
- Competitor Research Studio: top pages / content gap screens (CR-16): the
  member-level console UI of the `toppages-v1` module (CR-15 backend
  unchanged), inside the competitor research panel detail. The top pages view
  carries its own cohort controls and opens only on the operator click; the
  latest retained cohort is the honest default and a requested window without
  an import is a refusal card listing the incompatibilities verbatim with a
  one-click observed cohort reuse, never merged into one chart. Observed
  pages render one row per observed (domain, URL) pair — own domain marked,
  observed keyword count, best-observed top keyword, best position, first →
  last observation dates (freshness) and evidence ids — and a page is only
  ever an observed URL, never judged: no word count, no readability heuristic,
  never a quality proof, “—” is an absence, never a zero. Content gaps render
  only for observed topics (`sujet manquant` / `page non confirmée`) with the
  competitor coverage kept verbatim, the own coverage honestly reported
  (`aucune observation propre` when absent), the intent never inferred and no
  brief ever created from this view. Cannibalisation candidates render with
  their observed URLs and evidence and are never verdicts — confirming or
  rejecting a candidate belongs to a reviewer. Without an import the view
  answers Unknown, never zero; confidence is medium only when every declared
  domain has an observed page, otherwise low. FR/EN parity on every label,
  CSP-safe styling (no inline style attributes on app content), member-level
  screens over member-level routes.
- Competitor Research Studio: display & creative intelligence backend (CR-17): a
  versioned (`display-v1`) deterministic creative module (spec 5.9, Phase 2)
  computed from operator imports only — manual file, explicitly imported URL or
  operator API; nothing is ever auto-downloaded from an ad network and no
  creative is ever guessed. Creatives (display, video, social) are retained
  verbatim (headline, body, CTA, format, platform, explicit thumbnail import,
  landing page, first/last seen, source): a re-import with new dates gains a
  dated sighting, the text never moves; the exact same row twice is a reported
  duplicate with the kept creative, never merged. Claims are imported verbatim
  and linked to their creative, always labelled "claim in a creative, not a
  verified fact": the engine never verifies a claim. The comparison to the
  operator-declared confirmed facts (verbatim, always with their source,
  duplicates reported never merged) is deterministic — a claim is covered when
  a confirmed fact contains it, otherwise it is flagged for review, never
  auto-accused. No spend, no impressions, no reach is ever estimated. Without
  an import the view answers Unknown, never zero; confidence is medium only
  when every declared domain has an imported creative. Exposed on the
  member-level routes `/competitor-research/display/creatives/import`,
  `/competitor-research/display/facts/import` and `/competitor-research/display`,
  fail-closed behind the `COMPETITOR_ADS_V1` flag (no MCP tool: the spec keeps
  display console-only); nothing is fetched before an operator-triggered
  import.
- Competitor Research Studio: display & creative intelligence screens (CR-18): the
  member-level console UI of the `display-v1` module (CR-17 backend
  unchanged), inside the competitor research panel detail after the PLA block,
  gated by the same fail-closed `COMPETITOR_ADS_V1` flag: while off, no screen
  at all, only the operator instruction, never a half-enabled interface. The
  creative import carries explicit fields only (domain, verbatim headline,
  body, CTA, format, platform, thumbnail as an explicitly imported https URL
  — never fetched by GTM Growth — landing page, first/last seen, method
  manual-file/manual-url/operator-api, required source, verbatim claims one
  per line), reports dated sightings, duplicates with the kept creative and
  the sighting history without ever rewriting a word. The confirmed-facts
  declaration keeps the operator-declared comparison reference verbatim with
  its source. The view renders verbatim creative cards with their sighting
  history and source, every claim labelled “claim in a creative, not a
  verified fact”, the deterministic comparison to the declared facts (covered
  with its fact reference, otherwise flagged for review, never auto-accused,
  with an explicit “no automatic accusation exists in this module” line), the
  declared facts card, the covered/flagged claim counts and the confidence
  line (medium only when every declared domain has an imported creative).
  Without an import the view answers Unknown, never zero. FR/EN parity on
  every label, CSP-safe styling, member-level screens over member-level
  routes.
- Competitor Research Studio: AI visibility competitor backend (CR-19):
  prompt cohorts bound to a panel (declared offer, locale, intent and
  measurement objective; template-bank and local-generator prompts labelled
  Hypothesis by origin, manual prompts the operator's own words; a prompt only
  becomes tracked when a retained answer references it), administrator
  approval that declares the per-day API call budget (default 0: no API
  collection exists in this module, no engine is called, no scraping), an
  operator-triggered import of AI answers only (Meteoria, Peec AI, Qwairy,
  Profound export or manual record; origin always "imported", an "api" origin
  refused fail-closed, engines carried as labels never calls), verbatim
  mentions with operator-declared brand aliases that all start pending human
  review (confirm/reject correctable per claim, each review names its
  confirmed sourced facts, a false positive never stays), and the
  deterministic `aivisibility-v1` view judged by the versioned local judge
  `answer-judge-v1`: Share of Voice counts confirmed mentions only with its
  formula and denominator always shown, per-engine breakdown with engines and
  origins never pooled, citation gap with own/competitor/third-party host
  classification where a mention without a covering citation is a reported
  gap never an invented citation, competitor comparison (SoV, citation rate,
  recommendation prominence, sentiment) with explicit numerators and
  denominators and sample confidence, Unknown without an import, never zero.
  Member-level routes behind the fail-closed COMPETITOR_AI_V1 flag (budget
  default 0), read-only `competitor_ai_visibility_get` competition MCP tool.
- Competitor Research Studio: AI visibility competitor screens (CR-20): the
  member-level console UI of the `aivisibility-v1` module (CR-19 backend
  unchanged, Phase 3 flag `COMPETITOR_AI_V1`, budget default 0), inside the
  panel detail after the top pages block. The flag gates the whole module: no
  AI screens at all while off, only the operator instruction, never a
  half-enabled interface (`aiEnabled` now travels with the panel read). Flag
  on: prompt cohort creation bound to the declared offer, locale, intent and
  measurement objective (a prompt typed in the console is the operator’s own
  wording, never a labelled hypothesis), bounded prompt additions to an
  existing cohort with duplicates reported and never merged, an
  administrator-only approval that declares the per-day budget and archive,
  and a bounded operator-triggered AI answer import (Meteoria, Peec AI,
  Qwairy, Profound export or manual record; origin always imported, an api
  origin refused fail-closed; the answer, its cited URLs and its verbatim
  mention with operator-declared brand aliases travel unchanged, a missing
  mention citation stays an absent citation). The deterministic view renders
  the prompt pool labelled by origin (a template-bank or local-generator
  prompt only becomes tracked when a retained answer references it), the
  mentions table with engine label, observed date, citation or reported gap,
  host classification, human review (each pending mention carries its own
  confirm/reject controls with its named confirmed facts, correctable per
  claim, a rejected mention counts nowhere) and the local judge’s labelled
  sentiment and confidence heuristics, the Share of Voice over validated
  mentions only with the formula and the denominator always shown, the
  per-engine breakdown where engines and origins are never pooled, the
  citation gap with own/competitor/third-party hosts and the validated
  mentions without a covering citation (a reported gap, never an invented
  citation), the competitor comparison with explicit numerators and
  denominators, the declared budgets (never consumed: no API collection
  exists in this module) and the Unknown card without an import, never zero.
  FR/EN parity on every label, member-level screens, admin-only approval and
  archive controls, CSP-safe styling.
- Growth ROI Studio: saved versioned scenarios, compared assumptions
  and reproducible reports (G07.04): a versioned
  (`roi-scenario-revisions-v1`) immutable revision per saved scenario —
  never modified after the fact, a change is a new revision of the
  same declared scenario, never a rewrite of the recorded one. Saving
  is a tenant administrator's write of a fully validated, signed
  data-backed scenario (the public calculator stays anonymous and
  saves nothing); reading, comparing and exporting require a current
  membership, and a service account is always refused. The comparison
  reports the declared differences between two revisions of the same
  scenario — value, provenance and observed or assumed label, changed
  or unchanged — never a winner and never a silent reconciliation. The
  exported report reproduces the numbers from the immutable revision
  (the same shared contract, the same labeled monthly and annual
  tables) and carries the disclaimer: a projection of declared
  assumptions is never a measured performance and no improvement is
  ever guaranteed. Retention is bounded per tenant, and nothing is ever
  fetched, executed or measured from the store.
- Growth ROI Studio: labeled monthly and annual display of the
  computed scenario and set (G07.03): a versioned (`roi-display-v1`)
  display built from the shared calculation contract — the monthly and
  the annual tables carry the computed figures unchanged, never
  recomputed, never invented. Every row is labeled with its period,
  monthly or annual, and bounded by the declared horizon; the annual
  rows aggregate the monthly rows over twelve-month years and add up
  to them exactly. The cumulative investment follows the declared
  costs (the recurring monthly cost and the one-time cost paid in the
  first month), the return on investment stays undefined at zero cost
  and the payback month is only ever the computed one, never
  extrapolated. A set answers with one labeled display per named
  scenario — conservative, base and optimistic — never a winner and
  never a ranking; a computation that is not the scenario's own is
  refused, never silently displayed. Nothing is stored: saving
  versioned scenarios and sets is G07.04, and no projected result is
  ever represented as measured performance.
- Growth ROI Studio: conservative, base and optimistic scenario sets
  (G07.02): a versioned (`roi-scenarios-v1`) set of exactly the three
  named scenarios — conservative, base and optimistic, never a missing
  or invented one — each validated against the declared monthly
  contract, sharing one currency (never mixed) and one declared
  horizon across the whole set. The summary reports the facts per
  label (return on investment, payback month, net contribution),
  never a winner and never a ranking; the zero-cost case reports the
  return on investment as undefined, the zero-traffic case reports the
  declared monthly loss and the negative-margin case stays negative,
  never clamped. The rounding is deterministic so the monthly tables
  and the totals add up exactly in every scenario, the adoption ramp
  applies to each of them, and nothing is stored: saving versioned
  scenario sets is G07.04. The public set route accepts only assumed
  inputs; an observed value requires the authenticated data-backed
  set route, signed by a human member of the tenant.
- Growth ROI Studio: public scenario calculator and authenticated
  data-backed mode with editable inputs (G07.01): a versioned
  (`roi-scenarios-v1`) scenario contract — every editable input
  (baseline visits, traffic uplift, conversion rate, average order
  value, contribution margin, recurring and one-time costs) declares
  its written provenance and whether it is observed or assumed, in one
  currency per scenario, never mixed. The computation follows the
  declared monthly ecommerce contract of the specification
  (incremental visits scaled by the declared adoption ramp,
  conversions, revenue, contribution, net contribution, cumulative
  net less the one-time cost, and the payback month — reported only
  when reached inside the horizon, never extrapolated), with the
  return on investment undefined at zero cost, never invented. The
  public route accepts only assumed inputs and works with no tenancy
  and no identity; an observed value requires the authenticated
  data-backed route of a workspace member, signed by that member.
  Nothing is stored: saving versioned scenarios is G07.04, and no
  projected result is ever represented as measured performance.
- Experiments: retain, revise, stop or roll back with learning in
  Project Memory (G06.04): a versioned (`experiment-decisions-v1`)
  decision per outcome — retain, revise, stop or roll-back, declared
  explicitly with its written rationale and the learning recorded in
  the project memory so that subsequent recommendations refer to a
  recorded result. A decision is only taken by an administrator on an
  approved experiment, against one of its declared measurement plans
  (the plan that carried the measured result, never an invented one);
  no decision is ever taken silently, no learning is ever invented and
  no projected result is ever represented as measured performance. The
  project memory is readable, optionally scoped to one experiment; an
  experiment with no recorded decision says zero, never unknown.
  Saving and deletion are administrator-only; a service account is
  refused.
- Experiments: measurement designs before/after, holdout or A/B with
  sample sizes, confounders and uncertainty (G06.03): a versioned
  (`experiment-measurement-v1`) plan per measurement — the design declared
  explicitly (a holdout or A/B with its exposure split, a before/after
  with none, an incoherent split refused), the required sample size
  computed with the two-proportion normal approximation (two-sided 5 %,
  80 % power, equal groups) and reported next to the declared one, never
  guessed, the confounders declared, and the KPI taken from the
  experiment, never from the client. An observed result is reported
  exactly as declared with its uncertainty bounds, inside the
  experiment's declared measurement window — the interval must bracket
  the observed value — and is an observation, never a conclusion: no
  simple time comparison is ever presented as proof of causality and no
  projected result is ever represented as measured performance. Plans,
  results and deletion are administrator-only; a service account is
  refused.
- Experiments: versioned interventions linked to the unified Action
  Center (G06.02): a versioned (`experiment-interventions-v1`) record
  per intervention — the reviewed change, its timestamp, the declared
  affected cohort and the action's execution receipt reported exactly
  as declared, never invented. An intervention only links an approved
  experiment to one existing unified campaign action (the linked plan
  is read from the action itself, never from the client), so there is
  one durable action state and no bypass: an unknown or conflicting
  (duplicated across plans) action is refused. Every save of one
  (experiment, action) pair is a new version — a corrected change is a
  new version, never a silent overwrite — and the execution receipt is
  durable: once declared on a version, a second declaration is refused.
  Linking, receipts and deletion are administrator-only; a service
  account is refused.
- Experiments: growth experiment drafts with objective, hypothesis,
  intervention, baseline, KPI, owner, budget and measurement window
  (G06.01): a versioned (`experiments-v1`) workspace where an experiment
  starts from a declared template, never a silent default — required
  fields validated fail-closed (a real calendar window of at most a
  year, a bounded budget in minor units with an explicit currency), the
  baseline data availability computed from the tenant's own dated
  journey events and reported (exact counts, kinds present, first and
  last observations; an empty window says zero and unavailable, never
  unknown), and an explicit administrator approval with a written
  rationale on a freshly recomputed availability check before anything
  can be measured — one approval per draft, a correction resets the
  experiment to draft and drops the previous approval, and no causal
  claim is ever made from a simple time comparison.
- Connector acceptance: per-adapter acceptance evidence (G09.04):
  a versioned (`connector-acceptance-v1`) record per adapter — the
  written justification of a real authorized sandbox or a consenting
  pilot (a qualified adapter required first), one fixture page mapped
  in full through the adapter's own contract into the journey event
  schema, the six negative permission checks each recorded as an
  explicit refusal (a passed or missing check voids the acceptance)
  and a write policy that must stay off, external writes remaining
  disabled by default and never executed — with one computed panel
  per adapter and a coverage verdict that never presumes acceptance.
- Connector local path: an import/local path for every
  adapter-declared functionality without a mandatory paid provider
  (G09.03): a versioned (`connector-local-v1`) local path per adapter —
  the same record types and the same mapping into the journey event
  schema, imported from the operator's own bounded local page with no
  connection, no qualification, no credential and no provider,
  idempotent per external id (`local:externalId`), duplicates reported
  never merged, at a declared cost of zero never estimated — plus a
  computed parity audit over the declared connector contracts that
  reports every uncovered mapping kind honestly, never presumed.
- Connector admin: a reusable admin view over the declared
  connector contracts (G09.02): a versioned (`connector-admin-v1`)
  panel per connector, built only from the tenant's own stores —
  connections with their durable revocation state, the latest declared
  qualification, the health of the observed imports (runs, mapped
  records, reported duplicates), the freshness of the last import
  against a threshold declared per connector (current, stale or
  unknown, never guessed) and the day's calls against the declared
  quota, reported explicitly and never clamped.
- Connector SDK: each adapter's connector contract declared
  explicitly (G09.01): a versioned (`connector-sdk-v1`) workspace where a
  connector narrows its adapter's declared bounds — read and write
  operations (writes declared, never executed), scopes, mapping into
  the journey event schema, pagination and cursor, quotas and costs,
  retry and idempotency (the proven adapter:externalId scheme), opaque
  operator-side credential references (never a stored secret),
  retention and disconnect behavior — and every over-budget run or
  quota breach is an explicit refusal, never a silent clamp.
- Journey campaigns: lifecycle campaign drafts and supervised
  execution through authorized adapters (G05.07): a versioned
  (`journey-campaigns-v1`) workspace over the G05.01 journey events.
  Every draft targets a declared lifecycle segment rule, a qualified
  non-revoked adapter connection and an explicit consent reference;
  the audience is reduced step by step — consent, unsubscribe,
  suppression, recipient bound — with every exclusion reported; test
  mode always comes first, execution is supervised by an
  administrator, and nothing is ever sent from there — no autonomous
  bulk outreach exists.
- Journey CLV: customer lifetime value, repeat purchase and retention
  analytics (G05.06): a versioned (`journey-clv-v1`) report over the
  G05.01 journey events. The cohort and the horizon are declared
  explicitly (never a silent default), the value actually observed and
  the value modeled to the horizon stay separated, missing data (an
  absent contact, an unelapsed horizon, a purchase without its amount)
  remains unknown instead of zero, and the sources and coverage are
  always shown.
- Journey revenue analytics: currency-aware totals, refunds and
  cancellations, date windows, attribution policy (G05.05): a versioned
  (`journey-revenue-v1`) revenue report over the G05.01 journey events.
  Every total is summed per currency and never across currencies; refunds
  and cancellations are explicit declared adjustments bounded by the
  purchase they reference (a refund never exceeds it, a cancellation
  reprises it exactly, and their sum never does); the evaluation window is
  declared per report and never future-dated; the attribution policy is
  declared (purchase-source, contact-first-source or contact-last-source)
  and never a silent default, with unattributable purchases reported as
  unassigned traffic instead of guessed; truncation is shown (a window
  starting before the stored history, an adjustment whose purchase is gone
  or out of the window is not applied, never dropped); and no GA4 join is
  performed — a join happens only when implemented and proven.
- Journey segment rules: lead qualification, lifecycle segments, pipeline
  and customer cohorts (G05.04): a versioned (`journey-segments-v1`) explicit
  rule registry over the G05.01 journey events and G05.02 identity links.
  Every rule is user-editable — saved idempotently per id, corrected in
  place, really deletable — with an explicit basis and conditions from a
  closed whitelist of observed facts only (event-kind counts, purchase
  totals per currency, identity resolution, recency windows), so no
  sensitive trait is ever inferred; evaluation reports members per rule,
  at most one lifecycle and one pipeline stage per contact (latest
  declared wins, null when none), and always shows the sources and the
  coverage, counting events without a contact key instead of silently
  dropping them.
- Journey connector adapters: Shopify, PrestaShop, WooCommerce, HubSpot and
  Pipedrive (G05.03): a versioned (`journey-adapters-v1`) adapter registry over
  the G05.01 journey event schema. Each adapter is a declared read contract —
  pagination model, page size, scopes, read operations, an internal call
  budget and retry bound, and an explicit record-to-kind mapping (order or
  deal_won → purchase, subscription → retention, checkout or contact_form →
  form, lead → acquisition, call → call) — and this module performs no network
  I/O at all. A real import requires an adapter qualified by a real authorized
  sandbox or a consenting pilot, evidenced in writing (pending is never
  qualified, each adapter qualifies on its own); a connection binds the
  adapter to a declared authorized event source of the matching channel and
  keeps only an opaque operator-side credential reference — never the secret.
  Import runs are bounded fail-closed: pages are capped by the declared call
  budget and page size (an over-budget run is a refusal, never a silent
  clamp), retries are capped by the declared bound, runs are idempotent per
  id, adapter events carry the dedup key `<adapter>:<external id>` and
  duplicates are reported, never merged; the resume cursor is derived only
  from provided records. Revocation is durable and dated (no further import
  ever), and connection deletion is a real, tested deletion that removes the
  connection, its credential reference and every import run. External writes
  are off by default, and no route ever fetches, sends or publishes anything.
- Contact timeline and lawful identity resolution (G05.02): a versioned
  (`journey-identity-v1`) identity layer over the G05.01 journey events. A
  contact identity is never stitched heuristically: every binding is an
  explicit identity link with a documented basis (account-login,
  purchase-order, form-submission, crm-record or operator-declared) and a
  required written evidence. Anonymous contact keys stay anonymous absent
  such a link; contradictory links are reported as a conflict with every
  candidate listed, the identity stays unresolved and nothing is ever
  auto-merged — an operator resolves it by revoking the wrong link.
  Revocation is durable and dated, and falls back to anonymous. Erasing a
  contact is a real, tested erasure: the contact row and every link of the
  contact are deleted (never a soft-delete flag) and the identity is
  scrubbed from the events bound by its still-active keys — the events keep
  their other facts with no identity left behind. The session/contact
  timeline is assembled only from the tenant's own observed events,
  sessionized on source and 30-minute gaps, with all five journey stages
  (discovery, interest, consideration, conversion, retention) always
  present: an absent stage says zero, never unknown, and attribution is
  never treated as proof of causation.
- Shared journey event schema (G05.01): a versioned (`journey-events-v1`) event
  schema for the customer journey — acquisition, landing, content, form, call,
  purchase and retention events. Every event comes from a declared authorized
  source (web, form, call, ecommerce, crm or import; idempotent per id), carries
  an explicit consent reference (an event without it is never recorded) and is
  dated by its source in ISO UTC — a future timestamp is an explicit refusal.
  The event page, when present, is a public HTTP(S) URL of the tenant's own
  site (a foreign or credentials-carrying URL is refused), an absent identity
  stays absent, and amounts are purchase facts only: a 3-letter currency and a
  non-negative integer in minor units, never an invented value. Imports arrive
  in bounded all-or-nothing batches (1 to 200) with intra-batch deduplication
  refused; across imports the same event id corrects in place and the same
  (source, dedup key) pair is reported as a duplicate, never merged. Versioned
  per-kind counters only, bounded retention (100 sources, 20000 events per
  tenant), and no unrelated cross-site tracking: nothing is ever fetched, sent
  or published from this module.
- Digital PR and citation prospecting linked to CRM (G04.06): a versioned (`digital-pr-v1`)
  pipeline over the tenant's press and citation opportunities. Every prospect is an
  evidence-backed candidate: a public HTTP(S) proof page, the declared CRM contact it
  is linked to (a prospect without a CRM link is never saved) and the written relevance
  and rationale. A pitch draft exists only after an explicit confirmation (strictly
  `confirmed: true`), the anti-spam cadence allows at most one pitch per prospect —
  ever — and a withdrawn pitch keeps the slot consumed. Revocation is durable and
  traced (who, when, why): a revoked prospect never receives a pitch again and cannot
  be re-registered. Versioned counters only, bounded retention (1000 prospects,
  1000 pitches per tenant), and no autonomous unsolicited outreach: nothing is ever
  sent from this module.
- Social listening and performance analysis (G04.05): a versioned (`social-listening-v1`) workspace
  over the tenant's authorized social accounts. A listening source is a declared account
  (linkedin, x, instagram, facebook, tiktok or youtube) with the platform terms explicitly
  accepted and a declared permission level (owner, admin or export) — a source without
  the explicit acceptance is never saved. Every mention is a dated observation imported
  from that source only: a future timestamp is an explicit refusal, absent engagement
  metrics (likes, comments, shares, views) stay null — never invented zeros — and
  imports arrive in bounded all-or-nothing batches (1 to 200), idempotent per id. The
  freshness of each source stays explicit (current within the versioned 45-day
  threshold, stale beyond, unknown when empty) and performance analysis aggregates only
  what was observed within an explicit dated window (≤ 366 days) — no sentiment, no rate,
  no invented metric. Bounded retention (100 sources, 5000 mentions per tenant),
  versioned counters only, and no autonomous unsolicited contact: nothing posts,
  messages or publishes from this module.
- Local multi-location workspace (G04.04): a versioned (`local-workspace-v1`) workspace over
  the tenant's Google Business Profile locations — every profile is verified live against
  a website the tenant owns (a foreign domain is an explicit refusal, never a saved
  profile), and the website is the per-location scope: performance, health and updates
  attach to it and are never pooled across locations. Every performance record is a
  dated authorized import (`gbp-export` or `manual-import`, ≤ 366 days) whose absent
  metrics stay null — never invented zeros — and an import without a single observed
  metric is a refusal; the current data is the latest import by period end, and listing
  health reports it explicitly (current within the versioned 45-day threshold, stale
  beyond, unknown when absent) with missing values reported missing — no invented
  grade or score, and no fabricated local rank grid. A supervised update (name,
  description, hours, categories, phone) is proposed on a verified location, then
  explicitly approved or withdrawn by a tenant administrator — approval is single-use,
  a decided update never rewrites silently, and nothing is published to any provider
  from here. Bounded retention (200 locations, 500 imports, 500 updates per tenant),
  idempotent per id, versioned counters only, never a rate.
- Campaign actions backlog (G04.03): a versioned (`campaign-integration-v1`) integration of
  the Campaign Studio with the unified action registry (U03) — every plan node maps to
  one durable action state carrying its approval record and its conflict flag. The same
  logical work duplicated in two plans is flagged as a conflicting duplicate, never
  silently merged, and it blocks approval until the duplicate is resolved in the plans;
  an identical duplicate is still flagged, with an empty divergence list. Approving
  requires a declared owner or responsible role in the plan and a tenant administrator;
  the approval snapshots the title, channel, plan and owner with the approver and a
  bounded note, idempotent per unified action ID, with bounded retention (200 per
  tenant). The summary reports versioned counters only, never a completion rate.
- AEO-content preparation (G04.02): a versioned (`aeo-content-v1`)
  preparation reusing the AEO Writer's open-source generators to prepare
  FAQs, comparison pages, product content, structured data and internal
  links from a prompt the stored visibility panel actually observed — a
  prompt the panel never observed is an explicit refusal, never an invented
  FAQ. The only supported claims are the named confirmed product facts
  (G03.06), kept verbatim with their source pages as the draft's sources
  and internal links (one link per evidence page), and every generated
  question no fact supports is flagged unsupported with a null answer —
  never an invented one; the schema.org FAQPage structured data carries
  supported answers only. A draft stays editable while it is a draft
  (corrected in place, idempotently per id), and an explicit approval
  freezes it — an approved draft is never overwritten, and nothing is
  published from here.
- Editorial inventory and lifecycle (G04.01): a versioned
  (`editorial-lifecycle-v1`) inventory of content items carried through the
  explicit stages gap → brief → draft → review → publication → verification
  → refresh, one adjacent transition at a time — skips, returns and
  standstills are explicit refusals, and only a refresh may re-run in place.
  Every stage of every item stays linked to evidence only: named confirmed
  product facts (G03.06), a target page, an explicit action and a declared
  owner; the brief-to-review stages anchor only on an approved G03.06 brief
  and the publication-to-refresh stages only on a declared G03.07
  publication, both verified live in their stores — never inferred, never a
  silent default. A stage moves only through an explicit transition, a
  correction in place keeps the audit trail intact, and the per-stage
  summary is a versioned count, never a completion rate.
- Authorized crawler-log monitoring and editorial impact timeline
  (G03.07): a versioned (`crawler-impact-v1`) monitoring of AI crawler
  activity from the tenant's own authorized server-log imports only — each
  entry keeps its verbatim bot identity evidence (user-agent string,
  declared bot label, access date, accessed URL), entries are idempotent per
  exact evidence tuple, and an observed access is never a proof of
  indexing. A declared publication event, linked only to an approved
  G03.06 brief, anchors the editorial impact timeline: the measured answer
  observations before and after it, over explicit equal-length,
  non-overlapping UTC day windows and one measurement origin, with the
  versioned G03.03 metric definitions and their explicit numerators and
  denominators per side — and the reported difference is a measured
  difference between two windows, never a causal claim; an empty side is an
  explicit refusal, never an implied zero.
- Brand factual accuracy review and product-grounded content opportunities
  (G03.06): a versioned (`answer-accuracy-v1`) review of what measured
  answers say about a brand, compared only with the tenant's own confirmed,
  sourced product facts. A claim is a verbatim brand-mention sentence under
  the `answer-judge-v1` judge, extracted per measurement origin; the user
  reviews it as consistent, contradicted or unverifiable against named
  confirmed facts, idempotently per claim — a false positive can always be
  corrected. Accuracy metrics carry explicit numerators and denominators and
  are computed per origin, never pooled. Content opportunities are
  evidence-backed only — a contradicted claim, or a confirmed fact not
  observed in the measured answers (an honest absence of measurement, never
  a proof of absence) — and an editorial brief exists only as a draft until
  an explicit approval, grounded on verbatim claims and confirmed facts
  only.
- Answer comparisons across market, language, engine and matched periods
  (G03.05): a versioned (`answer-compare-v1`) matched-comparison engine over
  the tenant's stored datasets. Each side is an exact measurement context
  (engine, mode, language, market — a specified dimension never pools an
  unspecified one) over an explicit 1–366-day window; the sides differ on
  the declared axis only, share one brand panel and matched windows, and
  every incompatibility is an explicit, ordered refusal — incompatible
  cohorts are never pooled. Metric values are the versioned G03.03
  definitions with their explicit numerators and denominators, and the
  results describe the measured segments only, never globally
  representative AI search.
- Citation graph with source reviews (G03.04): a versioned
  (`citation-graph-v1`) citation-source and gap graph built on demand from
  stored datasets. Only actual cited URLs and their observation timestamps
  are retained — never an invented citation. Hosts are classified
  structurally: own comes from the tenant's declared domains (subdomains
  included, the own status can never be declared in a review), competitor
  only from an explicit user review, everything else is third-party; a
  quality label (authoritative, mixed, low-quality) exists only where a
  user reviewed the host. A brand mention without a covering citation span
  is a reported gap — found by the versioned G03.03 judge, bounded at 50
  reported gaps with the honest total — never a fabricated citation. One
  inventory per measurement origin, never pooled; citation gain/loss
  between two datasets follows matched-comparison discipline — same brand
  panel, forward chronology, one origin each — and every refusal is
  stated. Source reviews are tenant-scoped, idempotent per host (the same
  host updates in place) and bounded (500 kept per tenant); five
  tenant-scoped `/citation-graph/*` and `/citation-review/*` console
  routes expose it, writes administrator-only.
- Answer history with versioned metrics (G03.03): durable, tenant-scoped
  history of answer metrics recorded per dataset, per measurement origin and
  per brand, with everything versioned — the metric definitions
  (`answer-metrics-v1`) and the deterministic local judge
  (`answer-judge-v1`). Five metrics with explicit denominators, never bare
  percentages: mention rate (responses mentioning the brand over responses),
  citation rate (citation-backed mentions over mentions — a mention is
  backed only when a citation span covers the brand's first occurrence,
  never a bare URL list), share of voice (brand mention pairs over all
  response×brand mention pairs), recommendation prominence (mean earliness
  of the brand's first occurrence) and sentiment (positive/negative/mixed/
  unknown counts with a net score; ambiguous and multi-brand sentences are
  skipped exactly like the G01 heuristic, now versioned). A zero
  denominator yields a null value, never a guessed rate. Sample confidence
  is versioned and honest: insufficient below one response, low below ten,
  medium below thirty, high from thirty — a small cohort run is reported as
  a small sample. Origins stay distinct: metrics are computed per
  (engine, mode) measurement context and never pooled across engines,
  across API/consumer modes, or with measurement-less imports; the trend
  endpoint refuses to mix origins and states the refusal. Cohort runs
  (G03.02) record their history at publication time with the stable cohort
  metadata snapshot; any dataset can be recorded through the console, and
  recording is idempotent — the same dataset, origin and brand always
  update the same entry. Four tenant-scoped `/answer-history/*` console
  routes (record is administrator-only, writes gated) expose recording,
  listing, per-dataset entries and same-origin trends; retention is
  bounded (200 entries per tenant, most recent kept). The judge stays a
  local, unvalidated heuristic: no model call, no network, nothing
  invented.

- Native engine connector qualification and scheduled collection (G03.02): a
  versioned registry (`engine-connectors-v1`) declares three engines (Claude,
  Mistral, Grok) with their official API endpoints only, and every
  qualification records its terms basis structurally (`official-api`,
  `consumerUiScraping: false` — consumer-UI scraping does not exist in this
  path). Qualifying an engine is fail-closed with explicit bounds: 1–5 calls
  per run, 1–4800 calls per UTC day, a declared cost estimate per call under
  a daily cost ceiling that must cover at least one call, 1–3 attempts with
  1000–60000 ms linear backoff. Scheduled collection is deny-by-default in
  order: qualified engine, configured credential (existing sealed AI account
  or server key), declared brands (1–5), then both daily budgets; the budget
  ledger counts every attempted call and its estimated cost per UTC day,
  re-checked before each retry, and an exhausted budget refuses execution,
  never bypassed or reset. Each run plans a bounded rotating window of the
  cohort's prompts (never the same prompt twice in one run), retries only the
  failed prompts within the policy, publishes the successful answers through
  the existing visibility pipeline (`provenance: "collected"`), and records
  a run with the stable cohort metadata snapshot (50 kept per tenant). Run
  states are explicit: completed, partial, failed, blocked (nothing
  attempted: qualification, credential, brands or budget refused) and
  publication-error. Nine tenant-scoped `/engine-connectors/*` console routes
  (writes administrator-only) expose the registry, qualifications,
  schedules, runs and history; the operations scheduler runs every enabled,
  due schedule once per pass, and a schedule on a deleted cohort becomes an
  error detail, never a crash. No connector is mandatory: the platform stays
  fully usable through imports and local analysis with zero qualified
  connectors, and every answer repeats the terms basis and that no paid API
  is required.

- Prompt portfolio linked to offers, questions, locale, intent and objective
  (G03.01): tenant-scoped prompt cohorts in the shared operations store bind a
  user-declared offer (the request's own words, else verbatim the tenant's
  growth-profile offer, never guessed), buyer questions, a validated locale, a
  search intent from the reviewed G01.02 vocabulary and a measurement
  objective (visibility, recommendation, comparison, explanation, local).
  The user edits cohorts end to end through administrator routes: declared
  fields, questions and prompts — add, edit, remove, delete. Prompts come
  from three origins with a structural, caller-proof label: a versioned
  template bank (`prompt-templates-v1`, one deterministic template per
  objective and language, same cohort same prompts, questions that cannot fit
  are skipped never re-meaning), bounded local generation
  (`prompt-variants-v1`, at most four deterministic paraphrase stems per
  question, no model, no network) — both always labeled hypotheses — and the
  user's own manual prompts, never labeled. Identity is the normalized text;
  duplicates are refused structurally, the first entry wins and later
  duplicates are reported, never merged. The portfolio collects nothing: no
  engine is called, no prompt is run, and every answer repeats that collection
  is the separate authorized, budgeted step of G03.02. Bounds: 20 cohorts,
  50 questions and 200 prompts per cohort, per write 50 questions or 100
  prompts; cohorts are isolated per tenant.

- Remediation draft workflows for robots, metadata, schema, llms.txt and CMS
  content (G02.06): a new `remediation-draft-v1` contract and read-only
  `/apply/remediation` console route turn each domain into a bounded,
  fail-closed dry-run plan. Every draft carries a unified before/after diff
  over one scoped target (the exact `/robots.txt` or `/llms.txt` origin file,
  the title/description block or JSON-LD script of one exact HTTPS page, or a
  bounded WordPress REST post), observed and proposed SHA-256 hashes, a
  15-minute validity window, manual review notes (explicitly blocked robots
  bots are reported, never overridden; proposed title and description lengths
  are checked against the report rule) and explicit drift-guard evidence:
  llms.txt drafts regenerate from the discovered sitemap and list the stale
  and never-linked pages, while every other domain pins the observed content
  hash for the compare-and-swap check the execution engine already enforces.
  Holding a draft never authorizes a write: the permission policy is
  deny-by-default (tenant, authenticated actor, editor role or higher, and a
  currently verified exact-host domain grant), the response always states
  `directPublication: "never without separate authorization"`, and the
  readback (`verified`/`to_verify`/`uncertain`) and rollback
  (`already-restored`/`restorable`/`conflict`) acceptance verdicts mirror the
  Apply Mode engine, which stays the only publication path with its scoped
  adapter, encrypted pre-write backup, post-write readback and
  second-approval rollback. The CMS-content draft is the unified view of an
  existing verified `apply-post-v1` proposal.

- Comparable release-regression and before/after audits (G02.05): a new strict
  regression endpoint (`/decision/site-audit/regression`) scores a before/after
  pair only when both samples share the same verified domain, the exact same
  page cohort (identical URL sets — an added or missing page is an explicit
  `page-cohort` incompatibility), the same measurement method and the same
  control (rule catalogue) version, and both crawls are settled and not
  cancelled. Every refusal lists machine-readable incompatibilities
  (`previous-method`, `current-method`, `previous-control-version`,
  `current-control-version`, `domain`, `order`, `unsettled-queue`,
  `page-cohort`, `previous-cancelled`, `current-cancelled`, `scope`) instead of
  failing silently. A page that failed, was blocked or is no longer HTML after
  the release stays in the cohort as a `missing-page` finding and blocks the
  audit — it is never scored as passing, resolved or as a fix. Per required
  rule the audit reports fixed, regressed, still-failing, still-passing,
  unmeasured and not-applicable counts, so unmeasured (browser, instrument or
  manual) rules can never pass on static evidence alone, and a capped or
  link-capped sample never passes. The issue-level comparison and the
  technical gate now return their explicit incompatibility reasons and cohort
  evidence too; the gate's own decision semantics are unchanged.

- Explicit measurement classes, sample-scoped orphan detection and document
  performance summaries (G02.04): the technical SEO catalogue
  (technical-static-5) now classifies every one of its 64 rule contracts by
  measurement provenance — 55 static (measured from the fetched document and
  response headers), 5 browser (computed contrast, keyboard/focus, raw and
  desktop/mobile render parity, local browser performance), 2 instrument (TLS
  certificate expiry, cookie attributes) and 2 manual (full standards
  validation, verified editorial review). The class is part of the versioned
  rule metadata and of every sample summary (`technical.measurements`), so a
  static crawl can never present browser, instrument or manual observations as
  measured — they stay unknown and are counted separately instead of diluting
  the coverage number. Potential orphan detection is explicitly bounded to the
  observed sample: `orphanDetection` lists observed HTML pages other than the
  entry point with zero observed inbound links, stays provisional while any
  frontier entry is unsettled, the crawl is capped, a page was not fetched as
  HTML or a query-string destination was excluded from the crawl, and its fixed
  limits state that a candidate is never an orphan claim. Each sample summary
  also gains `documentPerformance` (median and maximum decoded HTML bytes and
  one fetch timing per page, scope `document-download-only`): crawl-download
  observations, never browser, lab or field Core Web Vitals, with a missing
  timing never counted as zero. Per-page findings, link-graph semantics and
  the release gate are unchanged; older samples retain their original method
  and are not comparable under the new catalogue version.

- Isolated desktop/mobile verified-domain rendering (G02.03): the one-shot
  GEO renderer now runs three bounded Playwright passes over the same
  fail-closed egress proxy — raw without JavaScript, desktop (1366×768) and
  mobile (390×844, touch), matching the offline render comparison viewports —
  with the exact-verified-host route policy, final-URL re-authorization and
  per-phase bounds (512-character titles, five-million-character body text,
  five-MiB rendered documents) on every pass. The resulting evidence record
  (geo-v2-render-v2, method geo-isolated-render-2) exposes bounded fields
  only — per-phase status, final URL, title, body text length, blocked request
  count, HTML hash and raw→desktop / desktop→mobile title/text deltas, never
  full HTML — and is appended to a dedicated append-only render evidence store
  (src/geo/rendering/render-evidence-store.ts) on its own Compose volume,
  separate from the production data volume and never read by production
  scoring, with deterministic shape validation and bounded retention (twenty
  runs per tenant and hostname by default). Domain verification, egress
  restrictions and container resource caps are unchanged.
- Durable multipage Site Audit Pro jobs (G02.02): the crawl frontier is now
  persisted entry by entry (pending/active/done) in the decision store, so a
  restart or retry loses nothing and never processes a page twice. A step
  claims a bounded batch (at most five entries per call, one-page default kept
  until load qualification) under one tenant-wide lease, commits each entry
  exactly once under its lease token, reconciles expired leases with at most
  two claim attempts per entry and refuses stale duplicate commits. Sitemap
  URLs and sitemap indexes (.xml) expand recursively within explicit bounds
  (ten files per job, depth three, 256 KB per file, one thousand parsed
  locations), administrators can cancel a running audit with late commits
  discarded, and tenant quotas stay bounded: five retained jobs, three active
  jobs and one hundred pages per job.
- Versioned control qualification registry (G02.01): every one of the 42
  approved GEO v2 controls and 64 technical SEO checks is now qualified
  against a versioned registry (src/geo/score/v2/control-registry.ts,
  version control-qualification-1) with a deterministic three-valued rule —
  applicable, not_applicable or unknown — over the closed-world fact
  vocabulary of the existing applicability engine, extended with ten new
  facts (url_is_https, images/forms/iframes availability, declared hreflang
  alternates and fetched alternate pages, articles, JSON-LD scripts,
  declared script/stylesheet resources, link graph). The artifact pattern is
  explicit: accessibility controls (R01, L01, J01) stay applicable when an
  artifact is missing (a measured failure, never an exemption) while the
  analysis controls over that artifact (R02-R05, D02, L02-L06, J02-J06)
  are not applicable without it; technical not-applicable qualification
  reconciles with the static engine's own not-applicable semantics (HSTS on
  plain HTTP, images, forms, iframes, articles, JSON-LD scripts, declared
  resources, hreflang alternates and the multi-page link graph); rendering
  controls (P01-P04, computed contrast, keyboard, render parity, local
  browser performance) require a verified domain and a recorded render
  (G02.03). PR #146's reconciled criteria (shared 20-60 title rule, R02
  explicit vs generic * allowance, R05 fallback bots, B03 named criteria)
  are quoted in the registry, never redefined, and the original approved
  GEO v2 grid (v2.0.0, 42 controls / 100 points) and technical catalogue
  (technical-static-4) remain the single sources of truth: the registry
  validates loudly against both so any future control forces an explicit
  qualification decision. Missing facts stay unknown — never a failure nor
  an awarded point — and every qualification retains the exact deciding
  facts as evidence (tests/geo-score-v2-control-registry.test.ts).
- Competitor content/offer change monitoring (G01.07): registered competitor
  domains (project memory) can now be watched on one to three exact https
  pages with a user-controlled 1..90 day cadence
  (src/console/free-competitor-monitor.ts, method competitor-monitor-v1,
  declared bot GTMGrowthGEO). Every check is one bounded, user-triggered and
  explicitly authorized fetch of a single page (10 s timeout, 2 MB cap,
  redirects must stay on the monitored domain): the competitor's robots.txt
  is fetched first and evaluated for our declared agent with RFC 9309
  longest-match semantics — a blocked path is never fetched, an unreachable
  robots.txt (server error or off-domain redirect) is treated conservatively
  and the page is not fetched either, while a missing (4xx) robots.txt
  leaves the path allowed. A snapshot only keeps the observed page content
  (title, meta description, headings, offer fragments around observed
  prices or promo keywords) and alerts are structured before/after diff
  evidence deduplicated by change fingerprint with an occurrence counter;
  a fetch failure (http status, non-HTML, off-host redirect, network
  error) is never turned into a snapshot, an alert or a content change, and
  no market volume, CPC or difficulty is ever invented. The cadence is
  enforced per page with the next eligible date disclosed, no run happens
  without explicit confirmation and authorization, there is no autonomous
  background crawling, and the bounded snapshot (60) and alert (200)
  capacities evict oldest-first with the eviction disclosed. Routes:
  read-only /api/console/decision/free-competitor-monitor (members, strict
  domain/page filters, unknown fields rejected), plus /configure, /run and
  /delete for admins (tests/free-competitor-monitor.test.ts,
  tests/free-competitor-monitor-ui.test.ts,
  site/console/free-competitor-monitor.js).
- Trend detection, geographic/offer segmentation and opportunity heatmaps
  (G01.06): the dated SERP samples already kept by the imported rank history
  (G01.04) are now compared over time without any second research store
  (src/console/free-trend-heatmap.ts, method trend-heatmap-v1). The read-only
  /api/console/decision/free-rank-trends route (members included) accepts the
  same strict engine/market/locale/device/depth filters plus a window size
  (1..6): trends are computed only between two equal-size windows inside one
  matched cohort — never across cohorts — and every window keeps its
  observation dates with per-date sample sizes. Keywords are segmented by
  the versioned G01.02 intent table (intent-rules-fr-en-v1) as the offer
  dimension and by market and locale as the geographic dimension; segments
  tally one disclosed contribution per matched cohort so incompatible
  cohorts are never blended. The opportunity heatmap (heatmap-rules-v1,
  market x locale x intent) grades cells only from observed positions and
  trend tallies: a level other than insufficient-sample is claimed solely
  with at least 3 compared queries, and `priority` additionally requires
  more improving than declining queries with at least half of the compared
  queries beyond position 10 in the recent window. A query missing from a
  window stays non-compared (absence is never proof of absence) and no
  search volume, CPC or keyword difficulty is invented or estimated
  anywhere in the answer.
- Backlink history, bounded authorized verification, gap analysis and CRM
  prospect drafts (G01.05): the authorized link samples analysed by the free
  backlinks panel can now be kept as dated snapshots
  (src/console/free-backlink-history.ts) and compared over time. The
  read-only /api/console/decision/free-backlink-history route (members
  included) groups the saved samples into matched method cohorts — a
  tenant-export sample is never compared with a common-crawl-graph sample —
  and accepts strict source and referring-host filters (unknown fields
  rejected). Every host series keeps one point per observation date with its
  own-directed and competitor-directed edge counts, and the evidence kind of
  the own links: `host-graph-edge`, `page-evidence`, or
  `confirmed-editorial` only when a recorded bounded authorized
  verification covers the observed page pair. Verifications
  (/decision/free-backlink-history/verify, admins, explicit confirmation)
  are human attestations bounded to one page pair of a saved sample with
  page evidence: a host-graph edge can never be confirmed as an editorial
  link, and only pairs whose target is the tenant's own domain qualify.
  Omitted dates are reported as omissions, never as proof of absence, and
  the gap analysis lists only hosts that link to a registered competitor in
  the submitted samples without any own-directed link there
  (status `own-link-not-in-sample`, first/last observation dates and sample
  counts kept). CRM prospect drafts are local decision-store records built
  from that gap evidence (bounded capacity, idempotent, explicit
  confirmation) and can be materialized once into the existing native CRM
  contact record; no email, no remote write and no autonomous outreach.
  Versioned method `backlink-history-v1`, provenance `tenant-import`,
  coverage `submitted-edges-only`, third-party cost 0 USD; no second
  research store and no new data vendor (tests/free-backlink-history.test.ts,
  tests/free-backlink-history-ui.test.ts, site/console/free-backlinks.js).
- Competitor rank and positioning history over matched cohorts (G01.04): the
  dated SERP snapshots already stored by the free rank history are now
  compared across their recorded dimensions. The read-only
  /api/console/decision/free-rank-history/competitors route (members
  included) accepts strict engine, market, locale, device and depth filters
  (depth 1–100, unknown fields rejected) and groups the stored snapshots
  into matched cohorts — snapshots are only compared when their engine,
  market, language, device, depth and competitor scope fingerprint agree, so
  a rank change is never read across differing samples
  (src/console/competitor-rank-history.ts). For every query the report keeps
  the own-domain series (position and page per date, null when the query is
  absent from a sample) and one series per competitor whose points state
  present or absent per date; an omitted row is reported as an omission with
  its dates and never as a position or a proof of absence, the change is
  computed only between the first and last present points (null otherwise),
  and every date carries its sample size. Time and method travel with every
  answer: versioned method `competitor-rank-history-v1`, provenance
  `tenant-import`, coverage `submitted-rows-only` and third-party cost
  0 USD. No second store and no new provider: the analysis re-runs on
  demand over the same stored snapshots, and free-rank-history.ts now
  exposes the tenant scope and cohort fingerprints it reuses. A
  "Competitor position history (imported samples)" panel in the Free SEO
  tool renders the comparable cohorts with their dimensions, per-date
  sample sizes, own and competitor points, omissions and per-competitor
  changes (site/console/free-rank-history.js, free-seo.js).
- Topic/entity graph, query-to-page mappings, content gaps and cannibalisation
  candidates over saved keyword sets (G01.03): every saved set can now be
  analysed locally into a deterministic, versioned co-occurrence graph
  (`topic-graph-cooccurrence-v1`, reusing the complete-link Jaccard clusters
  of G01.02) whose edges state their basis — corpus co-occurrence or distinct
  observed query. Every keyword carries query-to-page mappings labelled
  `observed` (first-party Search Console query/page rows for an authorised
  property and declared window), `inferred-cluster` (labelled inference via
  the other keywords of the same cluster, only when nothing is observed) or
  `pinned` (reviewer correction). Clusters with no observed or pinned page
  are reported as candidate content gaps with an explicit evidence label
  (`none-provided` when no first-party observation exists, so the gap stays
  unverified); clusters with two or more observed pages are reported as
  cannibalisation candidates, never verdicts. A reviewer can pin a page,
  dismiss a page (which also unpins it) or reset a keyword's corrections
  (administrator-only writes, bounded, tenant-scoped, last correction wins),
  and the analysis re-runs as-is over the same saved set
  (src/console/topic-graph.ts, keyword-sets-store.ts, keyword-sets.ts).
  New console routes /api/console/keyword-sets/graph (read, members included)
  and /api/console/keyword-sets/map/{pin,dismiss,reset}. A "Topic graph and
  mappings (hypotheses)" panel in the Keywords tool shows the topics, edges,
  per-cluster mappings with their basis and impressions, gap candidates and
  cannibalisation candidates (site/console/keyword-sets.js).
- Semantic clustering and intent segmentation over saved keyword sets (G01.02):
  every saved set can now be analysed locally into deterministic, versioned
  clusters (complete-link Jaccard on the same stopword-aware tokens as the
  Keyword Explorer, `complete-link-jaccard-v1`, threshold 0.1–0.9, default
  0.5) and every keyword receives an intent hypothesis — navigational,
  transactional, comparison, discovery or uncertain — from a fixed,
  versioned bilingual signal table (`intent-rules-fr-en-v1`) that reports
  every matched signal so a reviewer can see why
  (src/console/keyword-clusters.ts). The analysis is read-only, recomputed
  on demand from the saved set (no second research store, no embedding
  model, no external provider) and every keyword appears in exactly one
  cluster; results are hypotheses to review, never a measurement of demand,
  and the method and rule version travel with every answer. New read-only
  console route /api/console/keyword-sets/clusters (members included, no
  write) and a "Clusters and intents (hypotheses)" panel in the Keywords
  tool showing, per cluster, the intent histogram, the dominant intent and
  per-keyword signals (site/console/keyword-sets.js).
- Saved keyword sets and authorised seed expansion (G01.01): durable
  tenant-scoped keyword research sets with per-keyword source lineage. Every
  keyword remembers the authorised source that produced it — the tenant's own
  site content (bounded public fetch of tenant-owned pages, deterministic
  title/headings/meta phrases, no invention), first-party Search Console
  queries for an authorised property (observed impressions for a declared
  window, never a volume estimate), a labelled import or manual entry
  (src/console/keyword-sets-store.ts, src/console/keyword-sets.ts). Duplicate
  handling is structural: the normalised keyword is the primary key inside a
  set, the first lineage wins and later duplicates are reported with their
  existing source, never merged. Sets are user-editable (create, rename,
  add, remove keyword, delete) and bounded (20 sets, 1000 keywords per set,
  200 per call, 5 pages per seed fetch); site scope is checked against the
  tenant's domains and properties before any fetch or query. New console
  routes /api/console/keyword-sets/{list,create,rename,delete,items,add,
  remove-keyword,seeds/site,seeds/search-console} (writes administrator-only)
  and a "Saved keyword sets" tab in the Keywords tool showing the lineage of
  every keyword (site/console/keyword-sets.js).
- Timezone-resolved, durable scheduled reports with self-service unsubscribe
  (U04.07): every J+14/J+28 follow-up schedule is now resolved in one
  explicit IANA timezone (`timezone` on the invitation, default UTC keeps the
  historical day boundary; each milestone falls due at local midnight of the
  observed date in that zone, stored on the durable row). Every scheduled
  mail carries the source-freshness disclosure (each data point carries its
  own observation date, nothing is published live) and a one-click
  self-service unsubscribe link whose token is an HMAC-bound pseudonymous
  digest — no address in the URL, nothing enumerable (src/report-access/
  follow-ups.ts). One verified click withdraws the recipient durably:
  pending rows stop immediately, no later invitation re-schedules follow-ups
  for a withdrawn address, and the withdrawal row is kept (no expiry). New
  POST /api/report-access/follow-ups/unsubscribe route (same-origin, generic
  errors); the verified-session plan now discloses the timezone, each
  milestone's first-observation date, the withdrawal state and the
  unsubscribe token; the recipient page shows the plan with a bilingual
  unsubscribe card reachable directly from the mail link, and the SMTP
  follow-up sender sets the List-Unsubscribe header. Sending stays bounded:
  agency opt-in and REPORT_FOLLOW_UPS_ENABLED stay required, retries stay
  capped at three attempts and 20 dispatches per pass.
- Verified recipient access and client portfolio for agency share links
  (U04.06): every new share is bound to one recipient email address —
  validated, normalised, and stored only as a SHA-256 digest, so the raw
  address never enters the decision store, the audit log or any export. The
  capability link still identifies the share but no longer grants reads by
  itself: the recipient verifies the share's email address with a one-time
  6-digit code (15-minute TTL, max 5 attempts, bounded to 6 challenges per
  recipient per day, mailed through the strict-TLS report SMTP sender —
  `createAgencyShareCodeSender`) and receives a 60-minute session kept in
  memory only, bound to the exact tenant, recipient digest and pinned
  revision (src/report/agency-share-access.ts). Wrong addresses, revoked,
  expired and unknown shares are all one generic unavailable, so nothing is
  enumerable. New standalone routes: /api/agency/share/challenge, /verify
  and /portfolio under the existing per-IP rate limit; the read route now
  authenticates either a legacy bearer link (shares created before the
  recipient binding keep the pilot behaviour until they expire or are
  revoked) or a verified session by share ID. Once verified, the
  recipient's portfolio lists every active share addressed to the same
  email for that tenant and opens any of them without a second link; no
  cross-tenant access and no shares addressed to anyone else. Every read
  is re-checked before and after asynchronous rendering (revocation,
  expiry, tenant suspension, scope change, report deletion, feature
  disable). External sharing stays off by default: AGENCY_SHARE_ENABLED
  must still be set explicitly, and recipient verification additionally
  requires the report SMTP settings — without a configured sender,
  challenges fail closed and recipient-bound shares stay unreadable. The
  client portal renders the bilingual verification form (email + one-time
  code) and the recipient's shared-reports navigation, with the token and
  session in memory only. No new dependency.

- Consistent GTM Growth branding on every Report Studio surface (U04.05):
  one shared house identity (`defaultBrand`, `resolveBrand` in
  src/report-access/brand.ts — name "GTM Growth", accent #6935dc, and a
  tagline with EN/FR parity) that every export resolves when a revision
  carries no agency brand, each field of the optional agency brand falling
  back per field (never a half-branded export, never an invented mix).
  The HTML, PDF and Markdown exports and the client portal carry the same
  resolved identity and the growth mark — an inline SVG illustration in
  the HTML header, the same mark drawn as vectors on the PDF cover band
  (brand text width-constrained so it never slides under the mark); the
  portal renders the mark and tagline from the shared defaults. Safe
  images only: no external, embedded or data-URI image ever enters an
  export. Accessible HTML: the contents navigation is labelled, column
  headers are scoped, findings tables are captioned (visually hidden
  captions), the Gantt track is aria-hidden and the table-of-contents
  links use an AA-checked accent ink (`accentInk`: an accent lighter than
  a conservative WCAG AA threshold falls back to the report ink). Agency
  brands stay controlled: validated at the template boundary, escaped in
  every export, and the house identity never leaks into a branded report.
  Snapshot render version bumps to 5 (the export presentation gained the
  resolved branding, the growth mark and the accessible markup; the model
  is unchanged).

- Paginated contents for Report Studio reports (U04.04): the canonical
  snapshot (CONTENTS_MODEL_VERSION 1, SNAPSHOT_MODEL_VERSION 4) gains a
  contents structure every export paginates from — an ordered table of
  contents (anchors in HTML and Markdown, page numbers in the PDF), the
  declared action plan grouped into workstreams (per channel, with unique
  owners and the group window), the retained evidence per findings section
  (the pinned audit reference, or the explicit absence of one; never a
  fabricated screenshot — an authentic Playwright capture requires a
  verified domain and owner approval), the competitive context (explicitly
  not measured in this revision, with what a declared competitor set and
  comparable observations would unlock), the channel Gantt (one bar per
  declared action on the plan's own date scale) and the measurement plan
  (declared criteria with owner and window; before/after outcomes stay
  reconciled separately, never claimed here). The PDF numbers every page,
  starts each block on its own page and fills the table of contents with
  the page each block starts on; rows are guarded so no table is clipped.
  The HTML gains a table of contents nav, per-section anchors and print
  pagination rules (break before each major section, rows never split,
  section overflow visible in print). The Markdown adds the contents list
  and the new blocks as plain lines — never a pipe line, so the U04.01
  fixtures still parse every pipe line back into exactly the findings rows.
  The client portal renders the snapshot's own table of contents (minus
  the Gantt entry, whose chart lives in the HTML/PDF exports) and the new
  sections; a legacy share view keeps the flat declared plan. Snapshot
  render version bumps to 4 (the export layout gained the paginated
  structure).

- Evidence coverage separated from compliance in Report Studio reports
  (U04.03): the executive first page (U04.02) gains an evidence block
  (EVIDENCE_MODEL_VERSION 1, SNAPSHOT_MODEL_VERSION 3) that keeps the two
  figures apart, per control universe — the 42 approved GEO v2 controls
  (fully unevidenced in a studio snapshot: coverage 0/42, compliance
  unknown) and the technical audit, whose section now carries structured
  pass/fail/unknown/N-A counts (additive on the stored revision; legacy
  revisions are reported as unavailable, never recomputed). Compliance is
  computed only among evidenced applicable controls, exactly matching
  technicalCoverage: applicable = pass + fail + unknown (N/A excluded),
  measured = pass + fail; coverage is the evidenced share of applicable
  controls, compliance the pass share of measured controls. Every export
  (HTML, PDF, Markdown) and the client portal show each percentage with
  its explicit denominator plus the unknown and N/A counts; a zero
  denominator leaves the percentage unknown — rendered as unknown, never
  0 or 100 — so an incomplete audit can never read as full compliance, and
  a 100% compliance over incomplete coverage is explicitly scoped to the
  evidenced controls. The Markdown evidence lines add no table, so the
  U04.01 fixtures still parse every pipe line back into exactly the
  findings rows (the technical fixture now uses the empty-cell-safe
  parse). Snapshot render version bumps to 3 (the export layout gained
  the evidence block).

- Executive first page for Report Studio reports (U04.02): the canonical
  snapshot (SNAPSHOT_MODEL_VERSION 2) now carries an executive page
  (src/report/executive.ts, EXECUTIVE_MODEL_VERSION 1) — a pure,
  localized projection of the pinned revision, so every surface leads
  with the same executive view. It reports the status of the 42
  approved GEO v2 controls (versioned grid, per-category controls and
  points, explicit unknowns — a studio snapshot carries no per-control
  evidence, and unknown is not a failure), the top three priorities
  (the declared plan in start order, so the main action is the first
  declared action, never a computed guess), technical corrections
  grouped by control with failures and unknowns kept distinct, and the
  missing sources with what access unlocks per module. An empty plan is
  reported as "no main action" instead of an invented one. The HTML,
  PDF and Markdown exports render the executive page first — before
  the declared summary and the specialist tables — and the Markdown
  executive block adds no table, so the U04.01 fixtures still parse
  every pipe line back into exactly the findings rows; the client
  portal renders the same executive section from the snapshot
  presentation, and the MCP snapshot tool and the console snapshot
  route return it with the digest. The rendering contract version
  bumps to 2 (the export layout now leads with the executive page).

- Canonical immutable report snapshot (U04.01): one stored Report Studio
  revision is now the single source every surface derives from. The new
  snapshot contract (src/report/snapshot.ts, SNAPSHOT_MODEL_VERSION 1)
  projects the spec §4.2 fields — immutable revision, tenant scope
  fingerprint, locale, template version, findings (the observation
  sections), normalized figures, action plan, branding, a declared
  verbatim redaction policy, a rendering version and a sha256 content
  digest — and every export carries the identity line (revision,
  creation time, digest) so any two renderings of one revision can be
  compared. The HTML, PDF and Markdown renderers consume the snapshot
  directly; the client portal (agency share view) returns the snapshot
  presentation — same findings, figures, locale, revision, references
  and digest, without workspace-internal fields; a new MCP read tool
  (report_studio.snapshot, member OAuth only) returns the same snapshot
  and refuses anonymous callers and other tenants; and the new console
  route /decision/report-studio/snapshot exposes it to workspace
  members. Fixtures compare normalized values across surfaces: the
  Markdown table parses back into exactly the snapshot findings rows,
  and the digest is identical across the snapshot route, the MCP tool
  and the portal presentation. A pinned revision never rewrites:
  regenerating the report leaves the old snapshot and its digest intact.

- Before/after observations closing the supervised loop (U03.05): a metric
  snapshot ("before") attaches to the supervised cycle while the execution
  has not started — an observed value with its metric, scope, unit and
  improvement direction — and one "after" observation closes the loop once
  the receipt is completed. The comparison is computed only when the
  metric, the scope and the unit are comparable, and its vocabulary is
  honest: improved, regressed, unchanged or inconclusive — never
  "success", because the receipt already says whether the execution
  completed, and verification stays distinct from the observed effect. A
  non-comparable observation keeps an explicit uncertainty (required, so
  it can never be dropped silently) and a follow-up next action can be
  recorded with its actor and time. Every step is journaled in the
  decision audit log (/actions/unified/outcome, OUTCOME_MODEL_VERSION 1,
  tenant-admin only, one step per request); the registry response carries
  the current outcome of every mapped action, and the actions panel shows
  a Before/after column plus the admin observation form (FR/EN); members
  read the outcomes and never record one.

- Supervised execution lifecycle for unified actions (U03.04): every mapped
  action can be walked through the spec §4.3 state model one honest step at
  a time — review records the exact change payload as a digest with the
  target and its observed precondition; approve grants a single-use
  approval with an expiry; start consumes that approval exactly once and
  refuses any drift (changed payload or changed precondition) with nothing
  executed; complete records the receipt outcome (a succeeded receipt only
  moves to verification_pending — completion is never verification);
  verify records the readback and keeps a non-matching observation
  uncertain with its explicit reason; reject, cancel and rollback carry
  explicit reasons, and a rollback is declared performed or not supported
  by the target. Every step is journaled (record history and the decision
  audit log), a terminal cycle never mutates (a new review opens the next
  numbered cycle), and the lifecycle route supervises mapped actions only,
  tenant-admin only (/actions/unified/lifecycle, LIFECYCLE_MODEL_VERSION 1,
  one step per request). The registry response now carries the current
  cycle summary of every mapped action, and the actions panel shows a
  Cycle column plus the admin lifecycle form (FR/EN); members read the
  summaries and never drive a cycle.

- Read-only action views over the unified registry (U03.03): backlog, kanban,
  multichannel Gantt and dependencies, requested on /actions/unified with
  includeViews and projected from the same ranked array the registry table
  shows, so an action keeps one identity, one owner, one status and one
  planned window across every view by construction. Campaign nodes carry
  their planned window (startDate/endDate, null stays an explicit unknown
  and survives dedupe); the backlog partitions ready actions from
  still-blocked ones in rank order, the kanban builds one column per native
  status in the documented workflow order (never an invented label), the
  Gantt places bars only from a real planned window day-indexed on the
  observed one (undated or inverted windows are listed, never placed) and
  the dependency view resolves one edge per open dependency whose blocker
  is in the view (outside blockers are listed with their unified ID).
  Progress counts native finished states only — never a fabricated
  completion. The actions panel gains a view selector (registry table,
  backlog, kanban, Gantt, dependencies, FR/EN) that re-renders from the
  cached read without refetching.

- Honest prioritization of the unified action registry (U03.02): every
  unified action now carries estimated impact (1-10), effort in hours,
  confidence (0-1), deadline, open dependencies and one rank per view.
  Estimates come from the source records (campaign effort hours and end
  dates) merged field by field with the tenant's recorded manual
  overrides; an estimate no source provides stays explicitly
  "Inconnu"/"Unknown" (a zero effort is the schema default, never a real
  estimate), dependencies are the campaign scheduling edges whose source
  is not done yet, and the score (impact × confidence ÷ effort) is only
  computed when impact, effort and confidence are all known — unknown
  scores rank last, never hidden. The registry route filters by channel,
  role (owner) and state and sorts by priority or deadline; the new
  /actions/unified/estimates route (tenant-admin only) records a manual
  override with its actor, time and reason in the decision store and its
  audit log, and a null field clears the estimate back to its derived
  value. The actions panel shows the priority columns, the filters and
  the admin estimate form.

- One versioned unified action model (U03.01): audit findings, coach
  proposals, Campaign Studio actions, Apply Mode diffs and pre-approved
  (PAP) operations all map onto the same record with a deterministic ID, so
  every screen and every export shows the same action identity; dedupe keeps
  every provenance source, the owner and the latest version. A read-only
  /actions/unified registry route exposes the mapping, and the actions panel
  shows a FR/EN unified registry table (ID, origins, action, state, owner).
  The model maps and links only: it never proposes, approves or executes.
- Consistent navigation and accessibility behaviour (U02.05): console
  navigation stays in place (no page reload — the panel is re-rendered and
  becomes the explicit keyboard focus target after the first paint), a
  translated skip link jumps straight to the main content, the active area is
  announced through a polite live region, the ⌘K palette is keyboard-driven
  (↓/↑ move through the results, Enter opens, Esc closes) and Esc closes the
  navigation drawer, while the shell gains a single visible keyboard focus
  style, a global prefers-reduced-motion rule and the main landmark.
- Contextual explanation for every cockpit KPI and CTA (U02.04): each tile of
  the decision cockpit gains a "Why this number?" disclosure documenting its
  source, observation time, scope, denominator, method, missing evidence,
  relationships and next action, through a new dsExplain design-system
  primitive and a FR/EN kpi-explanations.js registry; a field without a real
  value stays explicitly "not available" (never invented), and the live
  connector tiles (local presence, revenue) update their missing-evidence
  line once the read completes.
- Component design system and Vue/Nuxt migration ADR (U02.03): a
  framework-agnostic design-system module (site/console/design-system.js)
  documents the reusable component families (cards, charts, evidence
  indicators, states, tables, dialogs, notifications, approvals and a FR/EN
  locale dictionary) on top of the existing visual classes, so the Nuxt UI
  visual direction stays identical; the onboarding wizard now uses the shared
  notification factory, and ADR-UI-COMPONENT-DESIGN-SYSTEM.md concludes that
  an incremental Vue/Nuxt island migration is possible later with no full
  rewrite prerequisite.
- Nine-area decision navigation (U02.02): the console primary navigation is
  reorganised into Overview, Intelligence, Visibility, Content, Campaigns,
  Customers, Performance, Reports and Settings; every legacy deep link keeps
  working (the retired five-area routes redirect into the new map and stay in
  the handoff whitelist), a persona selector reduces nav complexity without
  ever hiding a route, and the ⌘K command palette now searches areas, decision
  views, their items and all legacy tools in FR/EN.
- Growth project at workspace level (U01.03): the guided setup gains a
  "Your project" step (goal, offer, audience, market) saved through
  /tenant/settings as tenant.growthProfile, with the same fields permanently
  editable in Settings → Sources; the declared goal feeds the decision
  cockpit tile and guides the coach when no personal goal exists. Fields stay
  optional and blank stays blank: nothing is guessed, and continuing without
  saving is always allowed (evidence rule, consent preserved).
- Report code resend (U01.02): the email-gated report page can re-issue a
  bounded fresh code (three per invitation) for the same saved snapshot, bound
  to the original recipient and without re-reading the page; a failed SMTP
  send restores the previous code. Covers the full acceptance: OTP expiry,
  rate limits, replay protection, exact-snapshot download and resend.
- Decision cockpit on the console home (U02.01): six observed dimensions
  (organic search, AI visibility, local presence, revenue and customers,
  workspace goal, indexing alerts) each show their real source and period; a
  missing metric keeps its reason and a connection CTA instead of a zero
  (evidence rule, spec §3.2).
- Cloud packaging clarity (U01.06): the billing view presents the €0
  self-hosted Open Source package beside cloud plans, states that workspace
  progress stays saved with or without a subscription, and keeps checkout
  gated behind operator approval (no coercion toward paid plans).
- Progressive connector onboarding (U01.04): the Tracking status view now lists
  every capability module (Search Console, GA4, Bing, GTM, AI engines, market,
  CRM, social, commerce, local presence) with the specific reason it is missing,
  requested permissions, source prerequisites, a local/import fallback and a
  direct CTA. Connection states are only claimed when the tracking status
  payload proves them; other modules show "to verify" (evidence rule, spec §3.2).
- Audit-to-account conversion: Keycloak self-registration enabled on the shared
  realm (`registrationAllowed`), a "Create my account" OIDC (PKCE) sign-up flow
  reusing the audited e-mail, an end-of-report account CTA with graceful
  fallback, and a landing "create my workspace" deep link.
- New accounts without a workspace are welcomed and guided instead of a dead
  end: `GET /api/console/me` returns an empty tenant context (all data routes
  keep the default deny), and tenant admins can attach an audited domain to
  their workspace in one click.

- Release candidate: exact-audit technical report section with coverage, findings and custom acceptance; shared HTML/PDF/Markdown revision export and live source checks. Visual bounded rule editor; bilingual homepage updated to 34 skills and 108 MCP contracts. Markdown table formatting corrected.

- Technical SEO v4: 13 trust/HTML rule contracts, 12 optional bounded custom literal checks per audit, independent custom acceptance, final three specialist workflows (34 total). Fix the Site Audit Pro console syntax regression; no new dependencies.

- Technical SEO v3: 15 additional static/graph rules, decoded document bytes and full fetch elapsed time, captured script manifest analysis, image hints, observed inbound links and click depth, three specialist skills. No additional resource fetches or fabricated CWV.

- International SEO: six same-origin observed hreflang graph checks, explicit unknowns for missing targets, versioned crawl method, three new specialist workflows. Operator-only offline desktop/mobile and raw/rendered DOM comparison using the existing sandboxed snapshot renderer; no production browser launch or trusted ingestion.

- Independent Technical SEO health: 30 versioned static/unknown rule outcomes, measured coverage, bilingual rule fixes, three read-only member MCP tools, three specialist skills and required-rule comparison of retained verified-domain audits. No changes to the GEO v2 score, no new dependencies.

- Local-first SEO intelligence: shared project memory, retained query/page evidence, lexical clusters, dated competitor rank imports and comparable rank history.
- Backlink sample analysis, bounded local Common Crawl host-graph extraction and confirmed CRM prospect creation.
- FR/EN AI prompt hypotheses and inactive tracker drafts; persistent verified-host static Site Audit Pro with observed internal links, orphan candidates and matched-sample comparisons.
- 22 specialist Agent Skills, safe installer, five OAuth member-scoped MCP tools and seven read-only MCP Apps with textual fallback.
- Versioned Report Studio with four evidence modules, text/colour branding, proposed action schedules and local HTML/PDF/Markdown exports.
- Agency Client Portal with exact-revision, expiring/revocable report links, disabled by default. No recipient-specific identity claim or live cross-origin embedding.
- PR #152 passed all eight CI jobs; source validation is not a production deployment receipt. No new paid API or mandatory proprietary dependency introduced.

- On-entry bilingual GTM coach, goal-based next actions, illustrated customer
  journey and distinct colours for the five console areas.
- Contextual explanations for cards, fields, charts, columns and actions, showing
  origin, related workflows, effects and freshness without reading field values.
- Bounded live operations and GA4 realtime reads, with visibility/offline pause,
  stale-scope protection and explicit last-successful-read timestamps.
- Strict-CSP console-coach browser QA in FR/EN on desktop and mobile.

- Campaign Studio: evidence-backed, editable JointJS scenarios with synchronized
  graph, schedule and table views; dates, responsible roles, channel actions,
  dependencies, locks, checklists, budgets and sourced KPIs in FR/EN.
- Tenant-scoped durable drafts, optimistic version checks, immutable revisions,
  discussion, dependency rescheduling previews, reviewable restoration and exports.
- Local guided plans and explicit BYOK AI proposals through OpenAI, Claude,
  Mistral and Grok, with server validation, preserved human work and bounded usage.
- Pinned local JointJS assets, reproducible vendor validation and strict-CSP
  browser QA against the real planning handlers with synthetic data.

- Native AI tracker module (`ai-tracker`): dedicated SQLite storage
  (`ai_brands`, `ai_prompts`, `ai_runs`, `ai_mentions`, `ai_opportunities`,
  `ai_engine_state`, `ai_engine_settings`), official-API collectors for OpenAI,
  Anthropic, Gemini, Mistral and Perplexity (mode `api-approximation`), a native
  Playwright scraper per engine (mode `consumer-ui` — no stealth, no CAPTCHA
  bypass, clean stop on verification), a local Ollama judge (deterministic
  whole-word filter then strict JSON, version stored per judgement), metrics
  computed at read time (visibility, share of voice, sentiment, position,
  citations; `consumer-ui` and `api-approximation` series never mixed),
  readable opportunity rules (never concluding from a single run; GEO draft
  only after human validation), an idempotent worker (one run per day per
  prompt and engine, automatic pause after two consecutive failures) and MCP
  tools `ai_tracker.*` (reads plus `create_prompt` behind
  `AI_TRACKER_ENABLED` and an explicit confirmation). Fail-closed everywhere;
  raw answers are never truncated or deleted; prompts are validated server
  side against PII, secrets and injection.
- Bilingual console front `#ai_tracker` (Impact > Visibility) with five tabs:
  Board (per-mode visibility, share of voice, sentiment, engine health and the
  standing sampled-trend warning), Prompts (admin creation bounded to 500
  characters, pause/reactivate), Runs (cursor pagination, full raw answer,
  judgements by judge version), Opportunities (admin scan, GEO draft after
  validation, dismiss) and Engines (per-engine health and scraper activation
  behind the disclaimer). Integrated with the existing console patterns
  (`render.js` helpers, `L(fr,en)` i18n, `tab-icons.js`, existing CSS classes).
- Tenant-gated scraper activation with a versioned GTM Growth disclaimer:
  scrapers (`chatgpt`, `gemini`, `perplexity`, `bing-ai-mode`,
  `google-ai-mode`) are off by default for every tenant; a tenant admin
  activates one only after accepting the current disclaimer version
  (`GTM_TRACKER_DISCLAIMER_VERSION`), recorded per tenant and engine in
  `ai_engine_settings` (`accepted_by`, `disclaimer_accepted_at`,
  `disclaimer_version`). The server refuses activation without
  `disclaimerAccepted` or with an outdated version, the worker re-checks the
  current consent before each collection, and
  `AI_TRACKER_SCRAPER_<ENGINE>_ENABLED=false` locks an engine on a deployment
  even after acceptance. Official APIs and manual import remain available
  without the disclaimer.

- Release v0.24.0: the Competitor Research Studio is this release's headline.
  Release readiness aligns the package version, the `gtm-growth` agent skill
  (`skills/gtm-growth/SKILL.md`), `skills/gtm-growth/VERSION.txt` and the
  capability register release review on 0.24.0, verified by
  `scripts/check-release.mjs`. Source availability only: publication and
  runtime activation remain separate evidence.

### Fixed

- CLV report route test: the modeled value extrapolates the
  observed purchase rate at the evaluation instant, so the end-to-end
  report test now pins one fixed instant (2026-12-14T12:00:00Z) with
  fake timers — otherwise its expectation drifted with the calendar
  and failed every CI run from 15 December 2026 onward.
- Restore a green test suite (composite CI job): the member actions panel
  now reads the unified registry (/actions/unified) alongside the catalog and
  the ledger, and the read-only gesture test expects that third read; static
  i18n lookups (skip link, login labels) read the data-i18n attribute instead
  of dataset so they translate in every DOM environment; the design-system
  reuse test asserts the v-source badge is reused from visuals.js through
  sourceBadge instead of a literal class copy; and the console accessibility
  suite waits for each navigation render to settle (no loading placeholder)
  so fire-and-forget renders never outlive the stubbed DOM globals.
- Replace the generic automatic setup modal with the nonblocking coach welcome;
  retain the setup wizard for explicit onboarding requests.
- Replace the static "Live" date with the time of a successful response, and
  retain source-specific observation dates and reporting delays.

- Serve the unchanged local JointJS bundle as `joint.js`, using standard
  JavaScript MIME handling so Campaign Studio loads on existing Nginx hosts
  without a live proxy configuration change.
- Include Claude and Grok in the seven-engine readiness table and use the xAI
  provider mark for Grok. Missing evidence remains unknown.
- Marketing site: redraw the Experimentation Studio and Growth ROI
  Studio illustrative screens on the site’s own graphic identity. The
  localized SVG screens embed the site Inter webfont as an inline data
  URI, because an SVG loaded as an image cannot use the page stylesheet
  fonts and previously fell back to system fonts, which misaligned the
  labels; they follow the console-mock window, sidebar and badge tokens
  of the site stylesheets; both screens share the same navigation list
  with the active entry matching the shown module; the three experiment
  columns, the three scenario cards and the two analysis panels keep
  equal heights; and every string is measured against its container in
  both languages so no field, pill or note overflows its card. Demo
  data, per-language honesty notes and the declared experiment and
  scenario figures are unchanged.

### Documentation

- Competitor Research Studio: documentation (CR-21): the Marketing Guide
  (`docs/marketing/COMPETITOR-RESEARCH.md`) and the Technical Guide
  (`docs/technical/COMPETITOR-RESEARCH.md`), both indexed from their README
  hubs. The marketing guide answers the twelve competitor questions with the
  screen they live on, states what the studio honestly does not do (no
  autonomous collection, no quality judgement, no decision, no publishing),
  explains the fail-closed activation flags (`COMPETITOR_ADS_V1`,
  `COMPETITOR_AI_V1`, both default off, the AI budget default 0) and the
  audiences it serves, and keeps the source-increment-not-activation
  distinction explicit. The technical guide carries the source map, the
  versioned-and-deterministic computation contract, the panels/cohorts/refusals
  model, the ten metric versions with the answer judge (`gap-v1`,
  `backlink-gap-v1`, `position-tracking-v1`, `atlas-v1`, `traffic-market-v1`,
  `ads-v1`, `pla-v1`, `toppages-v1`, `display-v1`, `aivisibility-v1` judged by
  `answer-judge-v1`), the console route table (member-level writes, reads and
  administrator-only panel and prompt-cohort controls), the nine read-only
  `competitor_*` MCP tools, the fail-closed flag table and the import quotas
  and limits (per-run and retained, duplicates never merged, append-only with
  soft deletes), plus the explicit limits section (no scraping, no invented
  figure, verbatim never rewritten, human review authoritative, nothing
  publishes from the module). Documentation only: no route, engine, screen or
  store change in this increment.
- Competitor Research Studio: capability register (CR-22): the dated
  capability register (`docs/journey/CAPABILITIES.md`) gains its
  **17 December 2026 (Europe/Paris)** increment: the Competitor Research
  Studio is recorded as implemented in source (CR-01..CR-21, PRs #258..#278)
  with declared panels, bounded operator-triggered imports, deterministic
  versioned metrics across the twelve screens, fail-closed matched-cohort
  refusals, Unknown-never-zero, human review authoritative over
  cannibalisation candidates, creative claim comparisons and AI mention
  validations, the nine read-only `competitor_*` MCP reads, the fail-closed
  `COMPETITOR_ADS_V1` and `COMPETITOR_AI_V1` flags (default off, AI budget
  default 0, no API collection in the module) and the no-scraping /
  no-invented-figure / no-publishing limits, linking the marketing and
  technical guides for quotas and limits. Explicitly not a production
  activation receipt; no version bump and no release review in this
  increment (the Phase 4 v0.24.0 release remains a separate decision).
- Document the Growth Experimentation Studio (G06) and the Growth ROI
  Studio (G07) in the README: both module narratives join the local-first
  capability story, the capability table lists the two studios with their
  honest-measurement contracts, the Measure stage names them, and a new
  Screens section embeds the bilingual illustrative screens served from
  site/assets/screens/ alongside the GEO board. The illustrations carry
  demo data and state their limits: uncertainty bounds are part of the
  experiment record, and a projection of declared assumptions is never a
  measured performance. The documentation hub and the site guide list the
  two product contracts and the new localized screen assets.
- Marketing site: the local-first capability grid presents the two new
  studios (Experimentation Studio, Growth ROI Studio) with links to their
  documented contracts, followed by two localized illustrative screens in
  the growth-intelligence section, in English and in French, regenerated
  through the shared landing renderer. The site contract check now expects
  the eight capability cards and normalises the localized screen
  filenames for the EN/FR structural comparison.

## [0.23.0] - 2026-11-19

### Added

- `gtm-growth doctor` checks the Node runtime, installed dependencies, S
QLite
  binding and optional PostgreSQL and Redis connectivity without emitting credentials.
- Release readiness checks align the CLI, agent skill, changelog and capability register.
  CI installs the actual packaged CLI in a clean directory and exercises its exit codes.

### Changed

- Migrate the repository and standalone Eve integration to pinned pnpm lockfiles.
- Dispatch CLI subcommands through `gtm-growth`. Keep the MCP server entry point
  for existing installations using `gtm-growth` with server flags or no arguments.
- Use exit status 1 for a failed audit gate and 2 for an audit that cannot run.

Release reference is available after the signed tag exists. [v0.23.0](https://github.com/Geoking2104/GTM-Growth/releases/tag/v0.23.0)

### OVH production deployment evidence (24 November 2026)

- Record the observed production deployment in the capability register's dated
  release-evidence section: OVH
  [run #61](https://github.com/Geoking2104/GTM-Growth/actions/runs/45451046004)
  on `main` (workflow_dispatch, `DEPLOY` confirmation, production review
  approved) completed successfully, fast-forwarding the production host from
  `e4d3718` (run #60, 20 November) to `73e9730`, 17 commits, with Docker
  rebuild and app/Keycloak readiness checks.
- Post-deploy public checks on gtm.kayroslab.com: `/health` 200, the EN homepage
  at the root and the FR homepage at `/fr/` serve the refreshed trust band and
  plan badges, console public-read pages and EN/FR reading guides return 200.
- Correct the stale public-read register row ("implemented in feature branch;
  not yet merged/deployed") to the observed deployed state, keeping
  authenticated client sessions, the optional GEO v2 renderer service, Apply
  Mode writers and live billing explicitly unverified.

### Third-party consultation refresh: professional README and commercial landing

- The project README is rewritten for external review: at-a-glance fact table,
  a five-stage capability map covering every shipped mod
ule, the four
  interfaces (bilingual console, public CLI, 100 documented MCP tool
  contracts, opt-in PAP agents), the enforced honesty rules, the OVH
  deployment kit, the reading tracks and an explicit status split between
  implemented, fail-closed-by-default and not-yet-implemented. The preserved
  legacy anchors are retained.
- The bilingual landing gains a commercial trust band before the plans
  (open source and self-hosted, proof on every figure, console/CLI/MCP
  interfaces, documented GDPR posture with the trust pack on GitHub) and each
  plan card now carries a positioning badge (self-hosted, popular,
  multi-client, custom) with hover elevation; the pricing lede is sharper
  while the pilot honesty contract stays verbatim (39/149, HT/TTC, Mollie not
  yet active, three contact CTAs).
- Site contracts unchanged and revalidated: shared layout with 324 dictionary
  keys per locale, 8 FAQ entries, 6 Ops stages, 3 roadmap phases, 7 toolkit
  levers, generated parity check and the structural EN/FR equality.

### Trust pack: partner-cost metering (R10, second increment)

- The partner-reported cost of every successful market-data call (volumes,
  SERP, local grid, backlink overview, link gap) is metered into the billing
  usage ledger: metric `partner-data-usd-micros`, integer micro-USD
  accumulated per account and UTC month, wired through
  `CloudAccess.meterPartnerCost` from the console composition root only when
  billing is configured. Measurement only: tenants are never billed from it,
  and the pricing decision stays a human one.
- Fail-honest bounds: a non-enrolled tenant, a tenant without a billing
  account, or an unknown/invalid cost is never metered; the partner-free
  disavow export meters nothing; a metering failure is swallowed so the
  partner answer always wins over the measurement.
- The Mollie activation runbook's partner-cost item is closed: the metering is
  delivered, visible through the billing usage surfaces, and nothing about it
  is i
nvoiced.

### Trust pack: GDPR, DPA, hosting, security, status, Mollie runbooks (R10, first increment)

- New trust documentation set (`docs/trust/`): GDPR posture with a per-module
  data map, retention and sub-processor list; the customer DPA template;
  the OVH hosting page (isolation, TLS, secrets, backups); the public
  security-page content with the responsible-disclosure policy; the
  status-page policy (components, incident posting, measured-availability-only
  claims); and the Mollie activation runbook with the final-quota gates.
- The runbook documents the fail-closed activation the code already enforces
  (`src/billing/config.ts`): test→live gates (owner approval, prices approved,
  tax-inclusive amounts, terms URLs, `BILLING_LIMITS_JSON` quotas,
  reconciliation token). Live activation, TLS/SMTP enablement and publishing
  the security/status pages stay explicit operator acts.
- Honest scope: partner-cost metering into the billing ledger is stated as
  the remaining R10 code item, not claimed as delivered by this increment.

### Answer-grounded AEO Writer (R8)

- New answer-grounded content scoring: a tenant-supplied content (page or
  draft, text or HTML, 40..20000 chars) is scored against the prompts of the
  tenant's stored AI-visibility panel (imported or collected answers, R1/R2),
  with strict intent-term coverage per prompt (covered/partial/absent,
  evidence sentence returned, prompts without usable terms stay unevaluated)
  on top of the existing citability audit; combined score 0.6×coverage +
  0.4×citability, unevaluated (null, never zero) without usable prompts.
- Local AEO-Writer drafts: for the uncovered prompts (bounded to 5), three
  title proposals and a full outline with FAQ via the open-source generators;
  every draft carries its review note, nothing is published.
- Routes `/aeo-writer/score` and `/aeo-writer/drafts` (active tenant, members
  can read; no network call, nothing stored) and a bilingual Operations panel
  (`#ops/writer`)
 with provenance line, per-prompt table (missing terms and
  evidence), citability strengths/gaps and drafts under review notes.

### Pre-approved action catalog (R11, third increment: console panel)

- Bilingual Operations tab `#ops/actions` (own symbol): every member reads the
  catalog version, the three eligible actions with their titles and summaries
  in the reader's language, the explicit never-eligible list and the standing
  governance note; only tenant administrators act.
- Admin gestures per ledger state: propose (select of the three catalog
  entries plus a strict-terms JSON textarea, malformed terms refused locally
  without any call), one-click execution (`approve: true`) on proposed/approved
  operations with the ambiguity/stale-claim notes rendered verbatim, cancel,
  and the resolved block for `reconciling` (verified outcome plus the
  external-verification detail).
- Every gesture refreshes the tenant ledger from the routes and renders the
  audit trail of the last console act (operation id, event, actor, detail,
  timestamp); a refused gesture surfaces the French error and leaves the
  recorded state untouched. Members see the ledger without any gesture button.
- New linkedom UI suite covers FR/EN wording, the propose flow and its local
  JSON refusal, the stale-claim note, the resolve flow, member read-only
  gating and the refused-gesture error path. With this increment R11 has no
  remaining code item.

### Pre-approved action catalog (R11, second increment)

- PAP L2 propose surface behind `PAP_OPERATIONS_ENABLED` (fail-closed, off by
  default): the `gtm:operations:propose` scope and
  `POST /api/poppy/operations/propose` let a delegated agent *propose* a
  catalog operation for the exact token tenant; approval and execution stay
  human console acts. The proposal runs the same strict entry rules
  (`normaliseTerms`), IndexNow proposals must target a tenant-owned domain,
  and the operation is journalled in both audit trails with the actor
  
`agent:<client_id>` in the governed ledger (origin `pap`).
- Honesty in advertising is enforced in code: while the flag is off the
  propose scope is refused at consent, absent from `/.well-known/poppy.json`,
  the OAuth protected-resource metadata and the OpenAPI facade, and the route
  answers 503. Consent now accepts up to six scopes (five reads + propose).
- Stable MCP tool contracts: docs/mcp/TOOLS.md documents all 100 server tools
  (GA4, GTM read/audit/write, Search Console, sGTM, Measurement Protocol
  secrets, Indexing API, IndexNow, CrUX/PageSpeed, commerce, GEO suite, PAP
  discovery, custom events) with their read/write classification,
  confirmation gates and bounds, generated from the tool sources so the two
  cannot drift.

### Pre-approved action catalog (R11, first increment)

- Versioned catalog of three pre-approved actions (`indexnow.submit`, bounded
  HTTPS submissions to the exact tenant host; `draft.generate`, pure local
  titles/meta/outline drafting; `report.dispatch`, dispatch of an already-due
  J+14/J+28 follow-up through the existing pipeline), with explicit
  exclusions that are never eligible (`apply.robots-meta`, `wordpress.publish`,
  `gbp.write`, `crm.write`, `social.publish`); every other write keeps its
  human confirmation.
- Governed ledger (`ACTIONS_DB_PATH`, SQLite `0600`) with strict entry rules
  (terms text identical to the catalog, proposition expiring after 72 h) and
  exit rules (approval tied to the exact digest of the approved terms,
  execution claims are atomic under an immediate transaction, replays return
  the existing state without re-running, ambiguous results become
  `reconciling` and never auto-retry, external reconciliation on verified
  results only, stale claims beyond 15 minutes become `reconciling`, cancel
  only from `proposed`/`approved`).
- Per-execution audit trail (`action_events`, latest first, capped 200 per
  operation) including stale-claim and reconciliation events.
- One-click execution gestur
e: `/actions/execute` accepts
  `{operationId, approve:true}` and executes an already-approved operation
  atomically; operations are also resolvable from a verified external result
  through `/actions/resolve`.
- Console routes (`/actions/catalog`, `/actions/operations`, propose/approve/
  execute/cancel/resolve), IndexNow submissions gated on the exact tenant host,
  `TenantAccessError` outside the tenant, admin-only governance routes.
- Refactor: the J+14/J+28 dispatch loop and the env-gated scheduler runtime
  now share the exported `dispatchOneFollowUp` and `reportFollowUpsRuntime`
  helpers so the catalog dispatcher and the ops scheduler stay one pipeline
  (no behaviour change; existing tests unchanged).

### Backlink intelligence (R5)

- Domain netlinking overview on the operator's partner bridge: backlinks and
  referring-domain counts plus a bounded referring-domain list (1..50 shown,
  default 20) for any normalised tenant-supplied domain (scheme tolerated,
  `www.` stripped, strict hostname rules). Unknown counts stay `null`, never
  zero; the answer keeps the full partner provenance (`partner-api`,
  observation date, locale, partner cost). Tenant-admin only, like every
  partner call; call costs stay with the operator.
- Link gap versus up to five named competitors: the bridge lists the domains
  citing a declared competitor without citing the tenant domain, capped at 50
  and sorted by competitor coverage; only declared competitors appear in the
  citation columns. The tenant domain as its own competitor is refused.
- Google disavow export from a tenant-supplied selection: pure text
  generation, ≤200 validated domains, deduplicated, French header carrying
  the `sélection client` provenance and the manual-review warning. No partner
  call, nothing stored, works with the bridge off; the Search Console import
  stays a manual operator act, and the file is never pushed anywhere.
- The bilingual Operations market panel gains the backlink overview, the li
nk
  gap and the disavow boxes: every partner answer keeps its provenance line,
  member accounts stay gated, and the disavow export remains available to
  tenant administrators even while the bridge is off.

### AI-crawler analytics and access drafts (R6)

- AI-crawler log analytics: tenant-supplied server/CDN access logs (nginx
  combined, bounded to 5,000 lines / 512 KB) are parsed to report GPTBot,
  ClaudeBot, PerplexityBot, OAI-SearchBot and the other registered AI crawlers
  per site section. Longest-token classification against the platform registry,
  served/error splits, covered period and ignored-line counts; every answer
  carries the tenant-supplied provenance and its parse date, sections not
  crawled in the period stay unknown, never zero. Nothing is stored: the
  analysis is free and stateless; no partner call.
- Inside Apply Mode, a dry-run policy draft builds the per-crawler robots
  choices (allow/disallow per registry token): explicit `User-agent` groups are
  appended without ever rewriting existing rules (kept and reported for manual
  review; a specific group is proposed in append-only mode when only the
  generic `*` group covers the crawler), plus a bounded llms.txt skeleton whose
  descriptions stay to be filled by the operator — no description is invented.
  The drafts are text-only: `writesEnabled: false`, no writer is wired, the
  existing read-only robots-ai preview is unchanged.
- A bilingual "AI crawlers" Operations tab surfaces both: the coverage tables
  with their provenance line, and the per-crawler choice form with the draft
  diffs and the standing dry-run note. Both actions are tenant-admin only.

### Partner market-data console panel (R4 follow-up)

- A bilingual FR/EN "Market data" panel in Operations surfaces the bridge: search
  volumes, Google SERP positions and a GBP local rank grid in the same tab. The
  status line shows whether the operator enabled the bridge and its locale
  allowlist; when it is off, the partner butt
ons stay disabled and the panel
  states that no data is invented in the meantime.
- Partner calls remain tenant-admin only and every answer renders its origin
  (`provenance partner-api`), observation date, locale, device and the
  partner-reported cost. Unknown values render "—", never zero; grid points
  beyond the depth stay "not found", never padded.
- Linkedom UI tests cover the disabled/enabled states, the admin gate, the
  three bounded partner requests and the provenance line in both languages.

### Partner market-data bridge (R4)

- Operator-configured partner API (DataForSEO-compatible) for keyword search
  volumes, Google SERP positions and GBP local rank grids. Google.fr first:
  other locales are enabled through `MARKET_DATA_LOCALES` only, and a locale
  outside the operator allowlist is refused, never silently sampled.
- Fail-closed behind `MARKET_DATA_ENABLED=true` plus complete credentials:
  without it, partner calls degrade with an explicit French error and the
  platform invents no data. The operator owns the partner keys and the call
  costs; nothing is billed to tenants.
- Every answer carries `provider: "market-data"`, `provenance: "partner-api"`,
  the locale, the device, the observation date and the partner-reported cost,
  so a partner figure is never mistaken for a measurement made by this
  platform. Unknown values stay `null`, never zero; local ranks beyond the
  grid depth are `not-found`, never padded.
- Tenant-supplied requests are bounded before any partner call: at most 20
  keywords of 200 characters per volumes call, one keyword per SERP call with
  a clamped depth, and a latitude-compensated local grid capped at 7×7 points
  with validated centre coordinates.
- Console routes: `/market/status` for every console member (retained,
  quota-free), tenant-admin-only `/market/volumes`, `/market/serp` and
  `/market/local-grid`, which consume request quota like other metered reads.
  No console panel ships in this slice.

### Public imp
act timeline panel (R9)

- The public read page now renders the impact trajectory of the requestor's
  own snapshots right after the report invitation, authorised by the run
  token of the audit job. A timeline renders one block per consecutive
  snapshot pair: both observation dates, the interval in days, the
  deterministic confidence chip and its machine-checkable reasons, and the
  seven outcome counters plus the resolved/new/unchanged action counts. The
  counters stay per step; nothing is ever summed across steps, scopes or
  clients, and points and scores remain withheld.
- `insufficient_observations` renders the observation count recorded for the
  requestor; `scope_mismatch` renders the refusal note only. The J+14/J+28
  client follow-ups of the latest observation are displayed with their due or
  upcoming status and the standing bilingual suggestion, and the timeline
  and follow-up notes are displayed verbatim. Without a run token, or when
  the timeline API is unavailable, the panel disappears without breaking the
  read.

### Visibility evidence, durable collections, matched-cohort comparison and editorial impact

- Answer evidence now records an explicit measurement context — engine, model,
  mode (`api`, `consumer`, `tracker`, `manual`), language and market — next to
  a declared and an effective provenance and a collection-verified flag, and
  citation metadata is tracked as available or missing. Re-imported tracker
  exports reuse the stored dataset by fingerprint instead of duplicating
  panels, and per-tenant dataset capacity is enforced by the store.
- Panels that share a brand signature can be compared across collection
  periods through matched-cohort observations (`matched-cohorts-v1`): each
  side keeps its scope (source, dates, prompt groups), observations are
  matched by cohort key, cohorts without a comparable pair are excluded and
  reported, and the comparison exports to CSV with injection-safe cells.
- Scheduled visibility collections 
run durably: a PostgreSQL job store and a
  Redis queue claim and run per-tenant collection jobs with the tenant's own
  AI account, bounded by dataset capacity and explicit job states (queued,
  claimed, calling, succeeded, failed, provider rate limit, quota, panel or
  account unavailable). The legacy in-process ops scheduler stands down when
  `VISIBILITY_JOBS_ENABLED=true`, the queue is opt-in and off by default, and
  the console exposes a bilingual schedule console with per-job histories.
- Editorial decisions pin verified AI evidence: an answer pin records the
  dataset, dataset scope and snapshot date it was read from, drafts are
  checked against the editorial quality gates with optimistic revision
  checks, WordPress publication remains double-verified against the approved
  revision, and J+14/J+28 client follow-ups are planned from the verified
  impact reads of the pinned scope.

### Citation gaps in the visibility panel (R2)

- The citation-source gap analysis delivered with the observation model is
  now surfaced in the console panel: a "Citation gaps" section renders next
  to the cited-domains list for every reader, from the read-only
  `/ai-visibility/citation-gaps` route. It displays the panel-scope note, the
  observation and mention totals (observations, with citations, citations,
  prompts mentioning the brand, prompts mentioning the brand with an
  own-site citation) without summing shares, per-category bars (own site
  always shown — the benchmark's own-zero is a finding, not an absence —
  plus competitor, Reddit, YouTube, LinkedIn, Wikipedia, other web), the
  top cited hosts with a clickable example link (`noopener noreferrer`),
  and one evidence row per answer that mentions the brand without an
  own-site citation, with the stored proof and the cited URLs.
- A brand without a declared website keeps unknown evidence honest: the
  section shows the standing "declare the brand website" note, renders no
  gap row and shows `—` instead of a ze
ro share. If the view fails, the
  report still renders unchanged.

### Visibility panel: tracker import and share-of-voice UI (R1)

- The visibility panel now exposes the normalised tracker imports in the
  console itself: tenant administrators open "Import a tracker export",
  choose the provider (Meteoria, Peec AI, Qwairy, Profound) and format, paste
  the exported CSV/JSON contents and declare the brands. The same
  review-then-commit discipline as the JSON import applies — nothing is
  stored before a successful preview, any edit re-disables the commit, and
  the preview feedback lists the recognised count, engines, ignored columns
  and normalised dates with the standing measurement warning. The stored
  dataset becomes the panel's selected dataset.
- A "Share of voice per engine" section renders alongside the report for
  every reader of the panel (not only administrators): one bar per engine
  for the active brand, an all-engines row, and `null` shares rendered as
  an explicit `—`. The section keeps the measured scope note (proportions
  of the stored panel only, not engine market share, not consumer
  sessions) and disappears without breaking the report when the view is
  unavailable.

### Normalised tracker imports and share-of-voice views (R1)

- Datasets the tenant already owns from a dedicated AI-visibility tracker can
  now be imported without any re-typing: CSV or JSON exports from **Meteoria,
  Peec AI, Qwairy or Profound** are mapped onto the canonical observation
  model through two console routes, `import-tracker-preview` and
  `import-tracker`. The tenant declares the brand (name, aliases) in the
  request; the export never re-declares what counts as the tenant's own
  brand, so the declaration stays explicit and tenant-verified.
- The mapping is strict and bilingual (English and French export headers):
  documented field aliases per canonical column (prompt, answer, date,
  engine, citations), an RFC-4180 CSV parser (quotes, escaped quotes,
  e
mbedded line breaks, CRLF, UTF-8 BOM) and accepted date forms (ISO,
  ISO date, French `DD/MM/YYYY`). One malformed row refuses the whole
  import with its spreadsheet row number; unknown columns are reported
  (`ignoredColumns`), never silently repurposed; partial dates are counted
  (`normalisedDates`) so the preview shows exactly what was normalised.
  Imports stay bounded (5 MB text, 1000 answers) and tagged provenance
  `imported`; no provider call, no sampling, no invented data.
- New read-only route `share-of-voice`: per-engine proportions over one
  stored panel. For each engine (and overall): responses, mention counts per
  brand, share of voice (mentions within that engine's own mention total),
  visibility (mentions over responses) and sentiment per brand. An engine
  without mentions reports `null`, never a silent zero, and the response
  carries the standing note: this is not engine market share and not
  consumer sessions.
- Mentions are counted at most once per response and per brand, and mentions
  rejected through human review stay excluded from every share.

### Scheduled J+14/J+28 white-label client follow-ups

- Follow-up sending is now possible, but only through an explicit double
  opt-in: the agency chooses `followUp: "auto"` on a single invitation
  (strictly validated; `none` remains the default and anything else is
  rejected as `invalid_follow_up`), and the operator sets
  `REPORT_FOLLOW_UPS_ENABLED=true` on top of the existing report-access and
  SMTP configuration. Without both, nothing is scheduled or sent.
- The recipient address is stored AES-256-GCM sealed under an HKDF-derived
  key bound to the report-access secret (purpose-separated from codes and
  sessions); it is never kept in clear and never logged or surfaced through
  any API.
- The ops scheduler drains due follow-ups once per pass (bounded batch, after
  tenant jobs): it re-measures the exact same URL with the same public
  method, refuses a snapshot from another page (`sco
pe_mismatch`), renders
  the fresh snapshot as one branded PDF through the existing A4 pipeline and
  sends the bilingual (fr/en) white-label email with the PDF attached over
  strict TLS. The fresh snapshot is kept on the row as dispatch evidence.
- Failures are bounded and legible: each milestone retries at most three
  times, then stays terminal `failed` with its last error; the plan is unique
  per (recipient, page, milestone) so a repeated identical invitation never
  doubles a send; rows are kept 90 days, beyond the 7-day invitation window.
- `GET /api/report-access/follow-ups` shows the verified recipient their own
  plan (milestones, due dates, pending/sent state, attempts) — and nothing
  else: no address, no cross-recipient data, no summed metrics. The scheduled
  reports keep the same anti-summing contract as the first report: one
  scope, one snapshot, no totals.

### Impact timeline, J+14/J+28 follow-ups and white-label client exports

- Added the per-scope impact timeline: `GET /api/audits/:id/timeline` builds,
  at read time and per requestor only, the consecutive pairwise comparisons of
  the requestor's own completed snapshots of that URL (bounded to the last 12
  retained observations). Every step carries its observation dates, grid
  versions, measured-coverage fractions and an `explicit confidence`
  (`high`/`medium`/`low`) with machine-checkable reasons: steps downgrade when
  the grid version changed, the observation window is under one day or over a
  year, or measured coverage is partial; a non-comparable pair stays visible
  with its guard reason instead of being dropped.
- Reminders are surfaces, not actions: each timeline response carries the
  J+14 and J+28 follow-up dates computed from the latest observation (UTC
  calendar days, `upcoming`/`due`), each with a bilingual
  (fr/en) suggested action — re-run the same URL with the same method, then
  send the white-label client report in the client's language. Nothing is
  emailed or schedul
ed automatically.
- Impact counters are never summed: the timeline reports per-step outcome
  counters only; no totals across steps, scopes or clients are computed, and
  points and scores remain withheld. A snapshot from another page refuses the
  whole timeline (`scope_mismatch`).
- Added per-client white-label branding to the email-verified report exports:
  `POST /api/report-access/invite` accepts one strictly validated brand
  (`name`, optional `tagline`, optional `accentColor`; no URLs, no unknown
  keys, bounded strings) persisted with the invitation, and the existing
  A4 PDF/Markdown pipeline renders it — branded header band with
  luminance-checked ink, branded metadata and download filename — in the
  invitation's language. The export stays one snapshot per report in one
  language; aggregated or multi-client metrics are refused at runtime.
  Existing invitations keep the house GTM Growth identity (additive
  `brand` column).

### Double-approved WordPress writer with verified execution and rollback

- Completed the persisted Apply Mode execution pipeline (ADR §3): `apply_attempts`
  and `apply_rollback_approvals` tables with a partial unique index holding at
  most one active attempt per tenant target, idempotency keys, HTTP status and
  written/verified digests, plus per-proposal hash-chained journal events for
  every state transition.
- Added the execution engine: on a backing-up drift check (observed digest must
  equal the reviewed proposal), an encrypted pre-write snapshot, an atomically
  consumed single-use approval, and a target-scoped attempt lock; the scoped
  writer is only invoked after the lock is held. A lost adapter ACK lands in
  `uncertain` and keeps the lock; a failing or mismatching re-inspection lands
  in `to_verify`; only a matching post-write digest yields `verified`.
- Added the rollback path: a second explicit re-approvable approval with a 5
  minute TTL, single-use consumption, snapshot retention checks and a
  drift-safe resto
re that never clobbers a target which moved on (the attempt
  ends `failed` and the encrypted snapshot is preserved); an already-restored
  target closes idempotently without a second write.
- Added the WordPress REST writer adapter (`title`+`content` only, never
  `status`/`slug`, JSON bodies bounded, errors bounded, credentials never in
  logs) and opt-in console mutation routes (`/apply/wordpress-post`, `/approve`,
  `/execute`, `/rollback`, `/attempt`) served by per-tenant `WP_*` environment
  credentials hostname-bound to the registered target. The default export is
  fail-closed: every mutating route refuses until the server opts in.
- Tests cover the full write→verify→rollback lifecycle, drift rejection without
  consuming the approval, lost-ACK uncertainty with the kept lock, `to_verify`
  on tampered writes, snapshot-preserving rollback failures, target locks
  across proposals, route fail-closure, and the wire contract of the writer
  on the real SQLite registry.

### Before/after public audit comparisons

- Completed audits served by `GET /api/audits/:id` now carry an additive
  `comparison` computed at read time from the requestor's own earlier
  completed snapshot of the same URL (same owner digest in the PostgreSQL
  ledger); it is never persisted in the snapshot and cross-requestor pairing
  is impossible by construction.
- Comparisons require the same method, scope and observed source URL;
  otherwise the answer is `not_comparable` with an explicit reason
  (`no_previous_snapshot`, `method_mismatch`, `scope_mismatch`).
- Matching snapshots expose outcome counters (improved, regressed, unchanged,
  newly observed/unavailable/applicability), the changed controls with their
  previous and current public outcomes, plan evolution by stable action id,
  and both observation dates.
- Public outcomes only (`pass`, `review`, `unknown`, `not_applicable`): earned
  points and scores remain withheld and the stored `report360.comparison`
  contract stays `null`. 
Tests cover the pure classifier plus requestor, URL
  and pending-state isolation on the real PostgreSQL ledger.

### Isolated GEO renderer and fail-closed HTTPS egress gateway

- Added the verified-domain rendering pilot (PR #29): a one-shot Playwright
  renderer that authorises the target and every in-page request against the
  tenant-domain grant read-only, an HTTPS CONNECT egress gateway admitting only
  the verified hostname on 443 at public IPv4 addresses (DNS answers resolved
  and inspected before connecting), and a trusted verification transport that
  pins public IPv4 addresses, forbids redirects and bounds responses for the
  operator CLI.
- Added the isolated deployment topology: internal Docker bridge with isolated
  gateway mode, one-connection egress service, resource-capped read-only
  containers and the Playwright seccomp profile, plus an offline Chromium
  sandbox smoke and a CI network-boundary assertion that host, direct-internet
  and cloud-metadata egress stay blocked. No production deployment, public API
  route or queue consumer is part of this merge.
- Closed PR #30 as superseded after a full audit against current `main`: the
  42-control scoring contracts and llms evidence enrichment already exist
  byte-identical on main, and the free-read/site integration it proposed was
  replaced by the newer public coverage model; the mapping is recorded in the
  pull request.

### AI observation provenance and citation gaps

- Added observation provenance to stored AI-answer panels: `imported`
  (tenant-reviewed import) or `collected` (explicit bounded provider API run),
  with pre-existing datasets summarized as `unverified` instead of being
  silently relabeled. Re-importing stored observations preserves their origin.
- Added citation gap analysis for one stored panel: every cited URL is
  classified (own declared website, other tracked brands, Reddit, YouTube,
  LinkedIn, Wikipedia, web) with citation counts, cited prompts and share of
  citations, top cited hosts, and a bounded list of prompts that mention the
  brand while citing other sources. Exposed as the read-only
  `/ai-visibility/citation-gaps` console route with the same dataset, source
  and brand filters as the report.
- Evidence rules kept explicit: a brand without a declared website leaves the
  own-source gap unknown (never zero), and a response without citations is
  absent evidence, not a gap. No provider call, market sampling or engine
  market-share estimate is added; the console panel UI is outside this
  increment. Specification:
  `docs/specs/AI-VISIBILITY-OBSERVATION-MODEL-v1-2026-11-18.md`.

### Reliable public audit pilot

- Added transactional PostgreSQL admission/outbox, a dedicated BullMQ/Redis queue,
  bounded separate workers, stable request IDs, retries and stale-write fencing.
- Added resumable EN/FR browser progress and reuse of the exact server snapshot
  for email-code reports. Invitation quotas now reserve before reads/SMTP and
  successful request replays reuse the existing invitation.
- Added protected Prometheus monitoring, dependency/worker readiness, isolated
  OVH services and real PostgreSQL/Redis integration CI. Updated core images and
  CI to maintained Node 24. Remaining module-store migration and live provider
  activation are outside this increment; see the audit pipeline runbook.

### Free report 360° (base merged; production qualification pending)

- Added a versioned, evidence-led public `report360` payload with five distinct
  SEO/GEO/AI/CRM/Social pillars, explicit `null` for unmeasured scores, dated
  source proofs, suggested owners/effort/change risk and conditional connection
  steps. No new target fetch or customer credentials.
- Added the bilingual executive view, filterable action plan, three-step guides,
  source excerpts (not screenshots) and A4 browser Print/Save as PDF layout.
  Preserved the current free-read diagnostics, local SEO, journey and sign-in.
- Added an opt-in saved-snapshot workflow: request a one-time report access code
  by TLS SMTP, return to `/report/`, enter email and code, then unlock the
  bilingual HTML report and direct server-generated A4 PDF/Markdown exports.
  Session cookies are HttpOnly, Secure and SameSite Strict; OTPs are HMAC-peppered,
  single-use, short-lived and attempt/rate-limited. The database persists on the
  app data volume; mail delivery remains disabled until SMTP is configured.
- Documented scope and release gates in
  [the free-report plan](docs/product/FREE-REPORT-360.md); historical comparison,
  real AI citations and private CRM signals are still out of scope.

### Documentation and journey integration

- Reorganised the README into a short entry point, a documentation hub, equally detailed marketing/technical tracks and a shared five-stage customer journey. Added six Mermaid diagrams, an evidence/KPI guide, integration map, operations guide and prioritised repository audit.
- Centralised source/activation/release status and corrected unsupported deployment-success claims against GitHub Actions. Preserved specialist guide paths and explicitly labelled historical/planned scope.
- Aligned EN/FR journey catalog copy with actual Product/Service extraction and explicit context confirmation. Removed superseded heading-match/manual-outline claims from current guides.
- Documented existing commerce aggregation/attribution limitations and the general MCP operator trust boundary; runtime behavior is unchanged.
- Added a local Markdown path/anchor check to the package and CI.


### Added

- Journey-led FR/EN website: five stages, four starting paths and a searchable catalog of 31 functions, each with benefits, outputs, prerequisites and a real console destination. Detailed examples remain expandable and linkable.
- Shared console purpose/next-action guidance and allowlisted feature destinations preserved across sign-in without changing workspace permissions. The landing read now highlights up to three evidence-backed fixes and continues to the free customer-question explorer.
- Clear availability for optional Slack, disabled Gemini collection, preview-only Apply Mode, future GEO v2 and inactive Cloud billing; pilot CTAs now lead to contact rather than an unsupported billing route.

- Contextual FR/EN data assistant in the public scan, onboarding and every authenticated console section; personal role, goal, audience, lifecycle stage and optional 28-day target. Guided answers use tenant-scoped sources with explicit periods and missing-data states, without model credentials.
- Optional Eve Slack agent with five curated read-only tools, exact workspace/channel/user bindings, signed tenant bridge, durable replay protection and tenant-preserving console links. Live Slack installation and credentials remain separate from the OVH core release.
- **E-commerce connectors (Shopify & PrestaShop)**: store-scoped idempotent ingestion, sealed credentials, signed webhooks, catalogue/order sync and four read-only MCP tools. Current CRM integration adds a durable commerce delivery outbox and store-scoped customer pseudonyms. The current [capability register](docs/journey/CAPABILITIES.md) and [measurement limitations](docs/marketing/MEASUREMENT.md) supersede the original summary's complete-GA4-join and missing-referrer claims. A pseudonymous customer key is not anonymous data; CRM labels/notes/source references remain retained content.
- **CRM**: native contacts or a client server plugin; exact scoped identity assertions, source-labelled immutable events, clickable FR/EN timelines, explicit roles, collection pause/erasure and Shopify/PrestaShop order observations. Named vendor adapters and live credentials remain separate setup.
- **Social**: product-grounded campaigns/variants, independent reviews, explicit scheduling, Postiz dispatch/readback, sourced observations, creator vetting and manually sent reviewed outreach. Optional ZenML worker/provider activation is separate.

- LOC-01–24 deterministic evidence rules; operator-configured tenant-specific GBP profile/review reads; durable private Node-RED jobs; supervised phone/URL publication with separate approval, conflict checks and readback. FR/EN console, tests and activation guide included. Live Google access and publication remain opt-in.
- Offline-first global/local SEO workspace: tenant-scoped registry previews, CSV/JSON imports, exact local access grants, deterministic rank metrics and comparisons, durable manual actions with independent approval, and scoped JSON exports.
- Free FR/EN local presence planner for physical, service-area and web-only businesses. The public free planner introduces no paid provider or external publication. See `docs/product/GLOBAL-LOCAL-SEO.md` for remaining specification scope.
- FR/EN regression coverage, locale-aware console number formatting and repaired console text encoding.

- **Richer brand profile in guided onboarding**: `/api/console/onboarding/profile` now prefers the JSON-LD `name` (source shown in the wizard: “name read from structured data”), falls back to `og:site_name`, then `title`; description falls back meta description → og:description → schema; and surfaces `lang` and detected schema types as hints in the wizard. No LLM, no paid API — pure HTML reading.
- **Keycloak multi-tenant for GTM Growth clients**:
  - Keycloak 26 Organizations, one per client, in the shared realm `gtm-growth`, with an optional dedicated realm `tenant-<id>`.
  - Tenant resolved from the token (`organization` claim plus `/tenants/<id>/<role>` groups, or the issuer for dedicated realms).
  - Strict API scoping of domains, GSC properties, leads and PDF reports.
  - Roles `tenant-admin`, `tenant-user` and `platform-admin`.
  - Provisioning through the Keycloak Admin REST API (`npm run tenant:provision`, `POST /api/platform/tenants`), with organization, groups, redirect URI, optional IdP (Google, Microsoft Entra, OIDC, SAML) and an invite email for the first admin (password and TOTP).
  - Public discovery `GET /api/tenants/discover` by email domain, subdomain `<client>.gtm.kayroslab.com` or `?tenant=`.
  - `gtm-growth` Keycloak theme, "Mon compte" link to the account console, tenant switcher and branding in the console.
  - Isolation tests.

- **Live console `/console/` with Keycloak SSO**: OIDC Authorization Code + PKCE (realm `gtm-growth`, public client `gtm-console`, role `console-user`); `/api/console/*` validates bearer tokens via JWKS. Keycloak 26 (production mode, Postgres) added to the VPS compose with realm import and an `auth.kayroslab.com` Nginx vhost.
- **Phase 1**: Sitemap (map, GEO audit, builder), GEO (citability, llms.txt validate/generate/drift, AI robots, schema), Performance (PageSpeed, CrUX, page weight).
- **Phase 2**: Search (queries, trends, pages losing clicks, URL inspection), keyword opportunity score and clustering from GSC, calculators (CTR, traffic value, ROI, budget), PDF export.
- **Phase 3**: technical audit crawler (canonical, Hn, redirects, broken links, duplicates), SERP preview, title/meta/outline generators (templates or self-hosted Ollama). No paid APIs.

## 0.22.0 — 2026-11-04

### Added

- **GeoSuite toolkit ports (MIT)**: poppy_check and poppy_generate for /.well-known/poppy.json (Personal Agent Protocol draft 0.3, including the RFC 9728 / RFC 8414 chain), and geo_sitemap_build to crawl a site and emit a sitemap.xml. CLI: poppy-check, poppy-generate, sitemap-build. Credited to Matteo Perino and GeoSuite.
- **Analysis console** on the landing page: five tabs (Overview, GEO, Search, IndexNow, Tracking) combining the audit, citability, IndexNow and tracking signals in one surface, with the sample rows labelled.
- **Toolkit section** mapping the five GeoSuite tools to what runs here.

### Changed

- IndexNow has no dedicated section or nav entry: it is a card in Solutions, with the key generator inline.
- Tool count 93 → 96.

## 0.21.0 — 2026-11-04

### Changed

- **Rename to gtm-growth, everywhere**: package name and both binaries, MCP server id, skill directory (`skills/google-growth` → `skills/gtm-growth`), Grok plugin directory, Worker name (`gtm-growth-api`), install paths, and all 129 identifier occurrences across 28 files. The prose brand was already **GTM Growth**; this closes the remaining gap so no `google-growth` string survives in the repository.
- README rewritten around the current surface: a "What's new" table, a full **IndexNow & Bing** explainer (protocol, four steps, key-file rules, response codes, what ships, operating rules), the IndexNow tool table and an IndexNow rollout workflow.

### Fixed

- **The six IndexNow tools were never registered in the MCP registry.** `indexnow_keygen`, `indexnow_verify`, `indexnow_submit`, `indexnow_readiness`, `indexnow_explain` and `analysis_board` existed, were documented and worked in the CLI, but `src/tools/index.ts` never imported them — MCP clients saw 87 tools instead of 93. Registration added, and `tests/tool-registry.test.ts` now fails if a documented tool is missing from the registry.

### Notes

- Renaming the Worker creates a **new** Cloudflare Worker on the next deploy; the previous `google-growth-api` stays orphaned until it is deleted.
- MCP clients that stored the server under the key `google-growth` must be updated to `gtm-growth` (see `docs/CLAUDE_SETUP.md`, `docs/CODEX_SETUP.md`, `.mcp.json`).

## 0.20.0 — 2026-11-04

### Added

- **IndexNow (Bing, Yandex, Seznam, Naver)**: `src/indexnow/client.ts` generates keys inside the protocol grammar, builds the key file and its headers, verifies that the published file contains the key, and submits up to 10 000 URLs in one POST. Every documented status (200, 202, 400, 403, 422, 429) is translated into a meaning and a fix.
- **IndexNow readiness panel** — 0–100 outside the GEO rubric: key grammar (10), key file published (35), file contains the key (10), Bing verification (10), Bingbot allowed (15), sitemap declared (10), HTTPS (10).
- **`analysis_board`** — one payload combining GEO, citability, platform readiness and IndexNow, with a ranked action list. IndexNow blockers rank above GEO points because a blocked crawler or a missing key file makes every other indexation fix worthless. Deterministic ordering, impact = the check's own weight.
- MCP tools: `indexnow_keygen`, `indexnow_verify`, `indexnow_submit` (requires `confirm=true`), `indexnow_readiness`, `indexnow_explain`, `analysis_board`.
- CLI: `indexnow-keygen`, `indexnow-verify` (exit 1 on a bad key file, so it works in CI), `indexnow-submit`, `analysis-board`.
- Landing page: an **IndexNow section with a browser-side key generator** — key, file name, URL, content, `.txt` download and the exact `curl` — run locally, nothing sent anywhere.
- `docs/INDEXNOW.md`: the four-step architecture, the data flow into the board, the customisation paths and the operating rules.

### Changed

- Nav gains an **IndexNow** entry on both language pages; the free-read FAQ sentence about "never fetching the page" now describes the two layers accurately.

### Notes

- A 200 from IndexNow means *received*, never *indexed* — the tool says so in every response.
- Google does not participate in IndexNow; the board never implies otherwise.

## 0.19.0 — 2026-11-03

### Added

- **Cloudflare Worker** (`src/worker/index.ts`, `wrangler.toml`): the same two public routes as the Node server — `POST /api/free-read`, `POST /api/lead`, `GET /health` — from the same shared modules. 96 KiB bundle, no Node built-in in the graph.
- `docs/WORKER.md`: deploy, KV bindings, CORS allowlist, rate-limit rule, guard table and the differences from the Node server.
- `npm run site:api -- <url>`: writes the `gg-api` meta tag in both language pages, so pointing the site at a deployed Worker is one command.
- `tests/worker.test.ts` (13 tests): private-host guard, CORS echo, rate windows, 201/400/202 paths, oversized bodies, free-read tables, metadata-address refusal.

### Changed

- `src/geo/http.ts` and `src/geo/robots.ts` are Buffer-free (`TextEncoder`/`TextDecoder`), so the audit runs unchanged on `workerd`.
- Lead validation moved to `src/leads/validate.ts` (no `node:` imports); `store.ts` keeps the filesystem append and re-exports for existing callers.
- `npm run typecheck` now checks two projects: the Node build and `tsconfig.worker.json`.

### Fixed

- The Worker no longer 500s when the local runtime exposes `caches` without a usable `default` cache; caching is strictly optional and failures are logged.

## 0.18.0 — 2026-11-03

### Added

- **Contact form without a mail client**: `POST /api/lead` validates, normalises and appends the request to JSONL (`LEADS_PATH`), with an optional webhook forward. The page posts in-place and only shows “sent” after a 2xx; a failed post is queued on the device (`localStorage`) and flushed on the next visit. Honeypot, 1.2 s minimum, 5 posts/min per IP.
- **Enriched free read**: `POST /api/free-read` returns the GEO score, the three fixes that move it most, three SEO tables (metadata, content structure, links/media/structured data), a GA4 measurement-readiness table and a Search Console indexation table — all measured on the fetched HTML, `robots.txt` and sitemap.
- **Traffic report previews**: GA4 and GSC performance tables ship with `sample: true` and a visible badge until a property is connected; the same code path serves measured rows.
- `geo-free-read` and `leads` CLI commands; `docs/PUBLIC_API.md` documents both routes, the guards and the environment.
- Free-read page: seven data tables rendered from the API payload, `gg-api` / `gg-form` meta switches so a static deploy can still send the form.

### Security

- The public read refuses non-`http(s)`, credentials in the URL, and any host resolving to a private, loopback, link-local or metadata address (IPv4 and IPv6, `::ffff:` mapped included); 12 s timeout, capped bodies, per-IP token buckets and a 10-minute response cache.

### Changed

- Free plan now advertises the SEO, GA4 and Search Console tables; the hero hint no longer claims the read only inspects the URL.
- `site/app.js` lost its `mailto` fallback entirely; `scripts/check-site.mjs` fails the build if one comes back.
- Lead form wired to Formspree (`gg-form` meta) so the published static site sends requests without a mail client; form-backend error payloads are surfaced instead of a bare status code.

## 0.17.0 — 2026-11-02

### Added

- `geo-report` CLI — a client-ready A4 PDF generated with pdfkit, no headless browser: cover with the brand mark, score and projection, executive summary, colour-coded category bars, five-platform table, the 12 citability methods, the ordered action plan and a method/limits page
- PDF **dashboard page**: score trajectory (cumulative points, one step per fix), category bars, five-engine radar, citability grid and a band ladder — vector, and every value read from the audit
- PDF **entity-graph page**: present and missing schema nodes, the exact `sameAs` block to paste, and a four-step path to a resolved entity
- Colour language shared by HTML and PDF: green at 80+, amber at 60+, red below; pictograms drawn as vectors (search, bars, layers, list, shield, spark, check, alert, target, bot) so no icon font is shipped
- HTML sample report: six data-driven SVG figures regenerated from the audit snapshot with `npm run figures` (trajectory, radar, category bars, citability, band ladder, entity graph), a download band and a download link on both landing pages
- Sample PDF at `site/reports/opendpe.pdf` (9 pages, ~43 kB), linked from the HTML report, the landing pages and `llms.txt`
- `tests/pdf.test.ts` (multi-page `%PDF`, with and without platform/citability data) and `tests/charts.test.ts` (the trajectory reaches `score + recoverablePoints` exactly; band colours follow the published thresholds)

### Changed

- New brand mark across the site, favicon, sample report and PDF cover: PNG at 512/128/64 px, white tile on dark surfaces, embedded in the PDF cover
- README, `docs/GEO.md` and the GEO skill document the PDF deliverable, its charts and `geo-report`

## 0.16.0 — 2026-11-02

### Added

- `geo_platform_readiness` — per-engine readiness for Google AI Overviews, ChatGPT, Perplexity, Gemini and Microsoft Copilot, derived from the same audit evidence; each platform returns a 0–100 score, a band, its signals and the main gap. CLI: `geo-platforms`
- `projectedScore` and `recoverablePoints` on every audit result and in the compact summary — an audit now states what the page would score if every failing check were fixed (capped at 100)
- Full sample report at `/reports/opendpe.html` with the raw JSON snapshot beside it, produced by `scripts/collect-sample.mjs` from a live audit of www.opendpe.net (71/100, projected 100)
- Proof section on both homepages with repository numbers (87 tools, 103 tests, 11 GEO checks, 22 GTM tools, 5 platforms, Apache-2.0)
- npm packaging: `files` whitelist, `prepublishOnly` (build + tests), public publish config, 0.16.0 tarball validated with `npm pack --dry-run` (228 kB, 316 files).

### Notes

- Publishing to npm requires the owner's registry credentials; until then `npx` instructions point at the repository build.
- Site copy and docs now say 87 tools / 11 GEO checks.

## 0.15.0 — 2026-11-01

### Added

- French version of the landing page at `/fr/`: translated copy, French metadata, JSON-LD and FAQ, its own canonical URL
- Real `hreflang` pair (en / fr / x-default) on both pages, plus a header language switch that works without JavaScript
- `site/i18n.js` — dictionary for the strings the browser generates (10 URL checks, verdicts, validation errors, lead-form messages); `app.js` selects it from `<html lang>` and `preview.js` accepts it as an argument
- `sitemap.xml` lists both URLs with `xhtml:link` alternates; `llms.txt` links the French page
- `scripts/check-site.mjs` now validates the language pair, hreflang links and `/fr/` relative assets; `tests/site.test.ts` covers the French dictionary

### Changed

- Site docs explain the two-page structure and how to add a language

## 0.14.0 — 2026-11-01

### Added

- Static landing page in `site/`, published to GitHub Pages by `.github/workflows/pages.yml`: hero, URL-first free read, six solution cards, GTM measurement section, plans, lead form, FAQ and JSON-LD
- Free read: 10 URL-shape checks computed in the browser (`site/preview.js`), with copy that states plainly it never fetches the page
- Lead capture in two modes: JSON POST to a configurable endpoint, or a prefilled `mailto:` fallback — no backend is bundled
- The site ships its own `robots.txt`, `sitemap.xml` and `llms.txt`
- `scripts/check-site.mjs` (hooks, JSON-LD, canonical, sitemap, local assets) and `tests/site.test.ts` (7 tests); CI now runs the site check

### Changed

- README links the site, its docs index and the project layout

## 0.13.0 — 2026-11-01

### Added

- `geo_citability` — a second 0–100 score over 12 content methods (statistics, quotations, lists/tables, question headings, answer-first, paragraph and sentence length, outbound citations, authorship, freshness, FAQ depth, entity clarity), each with its own evidence
- `geo_crawler_access` — per-bot matrix grouped by training / search / user tier, with wildcard-only access and blocked citation bots called out
- `geo_llms_drift` — compares the deployed `/llms.txt` with the sitemap (stale links, missing pages, share of links that resolve); `geo-drift` exits 1 when links are stale so it can gate a deploy
- `geo_content_risks` — defensive scan for hidden text, LLM instructions in copy or comments, invisible Unicode, CTA overload, thin copy and keyword stuffing
- `geo_positioning` — on-page competitive positioning against 1–5 URLs: shared vocabulary, themes unique to you, themes only competitors use, overlap score (public copy only)
- CLI: `geo-citability`, `geo-crawlers`, `geo-drift`, `geo-risks`, `geo-positioning`

### Changed

- README, `docs/GEO.md`, `docs/CLI.md` and the skill references now document the ten GEO tools
- `tests/geo-extras.test.ts` covers the five additions (12 tests)

## 0.12.0 — 2026-11-01

### Added

- `gtm_audit_installation` — page-level audit of a GTM deployment: container id, loader in `<head>`, `<noscript>` fallback, dataLayer order, duplicate containers and the consent default (advisory). Returns each check with its evidence and a 0–100 score over the required checks; no Google credentials needed
- `gtm_generate_snippet` — deployable `<head>` loader and `<noscript>` body fallback for a container id, with optional dataLayer initialization and default consent state; rejects ids that are not `GTM-XXXXXXX`
- `docs/GTM_IMPLEMENTATION.md` — the supplied installation guide, with every step mapped to the tool that verifies it
- `tests/gtm-installation.test.ts` — 16 fixture-based tests (missing noscript, loader in body, dataLayer order, duplicate containers, snippet generation, unreachable page)

### Changed

- README documents the installation check workflow and the two new tools

## 0.11.0 — 2026-11-01

### Added

- GTM reverse lookups: `find_tags_by_trigger` (what a trigger fires or blocks), `find_tags_using_variable` (tags referencing a variable, with an `unused` flag), `detect_duplicate_tags` (same GA4 event fired twice, or several configuration tags sharing a Measurement ID) and `get_built_in_variables`
- `src/utils/gtm-helpers.ts` — pure matching logic for variable references, trigger lookups and duplicate detection, covered by `tests/gtm.test.ts`

### Changed

- `docs/GTM_INTEGRATION.md` now reflects Phase 2 as implemented: all Must **and** Should tools are shipped, and the remaining edge cases are named explicitly
- GTM tool surface is 20 tools; the four new ones map to GTM-15, GTM-16, GTM-19 and GTM-20 in the spec

## 0.10.0 — 2026-10-30

### Added

- GEO / AEO capability: `geo_audit` scores a URL 0–100 across 8 categories (robots.txt 18, llms.txt 18, schema 16, meta 14, content 12, brand & entity 10, signals 6, AI discovery 6) and returns per-check evidence plus fixes ordered by recoverable points
- `geo_audit_sitemap` samples up to 25 sitemap pages and reports the site average, weakest pages and the checks failing across the site
- Generators: `geo_generate_llms_txt`, `geo_generate_schema` (website/organization/faq/article/product/localbusiness) and `geo_generate_robots` (append-only; blocked bots are reported, never overridden)
- CLI: `geo-audit`, `geo-sitemap`, `geo-llms`, `geo-schema`, `geo-robots`
- `npm run demo:geo` — offline before/after demo (9 → 96) used by the README example
- `docs/GEO.md` and `skills/gtm-growth/references/geo.md`

### Fixed

- `npm run typecheck` and `npm run build` exit 0 again: the googleapis type drift in CrUX, PageSpeed and Search Console is resolved. The Search Analytics REST docs name the request field `type`, while the generated schema still ships the deprecated `searchType` alias — the request body is typed with both
- CI runs lint, tests and an offline GEO smoke (`scripts/smoke-geo.mjs`) in addition to typecheck and build, matching what the README documents

### Notes

- All GEO tools are read-only: they fetch the same public URLs an AI crawler reads and compute locally, so no write flag or `confirm=true` is required
- The rubric is adapted from the open-source geo-optimizer-skill model (MIT). It is an independent TypeScript implementation inside this server, not a fork, and ships the published v1 rubric (the 20-point Google AI readiness category of v2 is not implemented)
- No LLM provider is called, so the audit measures readiness and never claims an engine cites the site
- `package.json` now matches the skill version (it was still 0.8.0 while the skill was 0.9.0)

## 0.9.0 — 2026-10-21

### Added

- Detailed cross-channel dashboard workflow with period-over-period KPI scorecards, data-confidence checks, 10+ watch points, and exactly three short-, medium-, and long-term priorities
- LLM evidence-to-hypothesis analysis sequence and safe formulas for scenario-based impact estimates
- Dashboard example template and clearer distinction between measured outcomes, hypotheses, and forecasts

### Notes

- This release updates the agent skill and its packaging metadata; the MCP server tools and API surface are unchanged

## 0.7.0 — 2026-10-16

### Added

- Search Console tools: sites, sitemaps, Search Analytics, URL inspection, gated sitemap submit
- Google Indexing API tools (read metadata, gated URL_UPDATED / URL_DELETED)
- PageSpeed Insights and Chrome UX Report (CrUX) tools
- Marketer-oriented skill workflows (briefing, SEO & performance audit)
- Claude Code and Codex install guides, plus `scripts/install-skill.sh`
- CLI commands: `list-search-sites`, `search-overview`, `top-queries`, `inspect-url`, `pagespeed`, `crux`

### Changed

- README, GROK_SETUP, DEPLOYMENT, and PRESENTATION cover the new domains
- `.env.example`, `.mcp.json`, `.grok/config.toml`, and `docker-compose.yml` document the new env vars
- Package version aligned with the skill at `0.7.0`

### Notes

- Writes stay disabled unless the matching env flag is `true` and the tool receives `confirm=true`
- Indexing API is officially intended for job postings and livestream structured data






