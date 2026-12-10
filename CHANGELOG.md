# Changelog

## [Unreleased]

### Added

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
  gateway mode

... [Content truncated]
