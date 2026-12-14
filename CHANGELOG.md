# Changelog

## [Unreleased]

### Added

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

