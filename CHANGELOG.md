# Changelog

## [Unreleased]

### Added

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

### Fixed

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
