# GTM Growth — Master Technical, Product & Growth Specification

> **Vision:** The open-source Growth Operating System: turn verified evidence into coordinated actions and measurable business outcomes.

| Document control | Value |
|---|---|
| Version | 1.0 — proposed for review |
| Date | 8 December 2026 |
| Repository | [Geoking2104/GTM-Growth](https://github.com/Geoking2104/GTM-Growth) |
| Baseline | [`68c625207c0bee0a8431fe55407c7df161529771`](https://github.com/Geoking2104/GTM-Growth/commit/68c625207c0bee0a8431fe55407c7df161529771) |
| Product | [gtm.kayroslab.com](https://gtm.kayroslab.com/) |
| License | Apache-2.0; self-hosting remains free and unlimited |
| Languages | English reference specification; product, public website and core reports EN/FR |
| Proposed repository destination | `docs/product/GTM-GROWTH-MASTER-SPECIFICATION.md` |
| Status | Draft; no implementation, merge, production deployment or commercial activation authorized by this document alone |

## Table of contents

1. [Executive mandate](#1-executive-mandate)
2. [Baseline and evidence](#2-baseline-and-evidence)
3. [Binding product and engineering principles](#3-binding-product-and-engineering-principles)
4. [Target architecture and data contracts](#4-target-architecture-and-data-contracts)
5. [Technical workstreams](#5-technical-workstreams)
6. [Customer experience workstreams](#6-customer-experience-workstreams)
7. [Growth functionality workstreams](#7-growth-functionality-workstreams)
8. [Commercialization and distribution](#8-commercialization-and-distribution)
9. [Quality, security and operational acceptance](#9-quality-security-and-operational-acceptance)
10. [Roadmap and dependency gates](#10-roadmap-and-dependency-gates)
11. [Measurement and commercial hypotheses](#11-measurement-and-commercial-hypotheses)
12. [GitHub execution model and decision register](#12-github-execution-model-and-decision-register)
13. [Source references and limitations](#13-source-references-and-limitations)

## 1. Executive mandate

GTM Growth shall evolve from an audit-centric tool into a continuous growth workspace. Its differentiation is not the size of a proprietary search index but its ability to combine authorized first-party data, local research, explainable recommendations, supervised execution and measurable outcomes across SEO, GEO/AEO, AI visibility, local search, content, social, commerce and CRM.

The immediate priority is stabilization and consolidation, not unrestricted feature expansion. Existing capabilities must be connected and qualified before new modules duplicate them.

### 1.1 Product objectives

- **Technical:** restore dependable production releases, simplify repository ownership, strengthen security, consolidate data and connector contracts, and isolate resource-intensive work.
- **Customer:** deliver useful evidence without compulsory registration, simplify onboarding, provide a decision-oriented dashboard and one actionable backlog, and support business owners, growth professionals and agencies.
- **Growth:** connect demand, visibility, content, campaigns, customer events and revenue; enable controlled experiments, ROI scenarios and governed agents.
- **Commercial:** retain Apache-2.0 self-hosting; validate managed Cloud Solo and Agency offers, report sharing and agency-led distribution.

### 1.2 Continuous growth loop

```mermaid
flowchart LR
  A[Discover: SEO, GEO, AI, local] --> B[Understand: intent and competition]
  B --> C[Prepare and activate: content and campaigns]
  C --> D[Measure: acquisition, CRM, revenue]
  D --> E[Learn and optimize]
  E --> A
```

This is an evolution of the existing five-stage journey (Diagnose → Understand → Prepare → Measure → Coordinate). Preserve existing routes and handoff vocabulary during migration; do not create an incompatible second lifecycle. Activation always passes through the applicable permission and approval policies.

### 1.3 Scope and non-goals

In scope: repository, website, console, CLI, MCP, PAP, workers, reporting, client portal, integrations, infrastructure and managed cloud operations. Out of scope for the initial release: a full rewrite, a proprietary global keyword/backlink index, autonomous external publication or outreach, mandatory paid market-data APIs, guaranteed rankings/revenue, blanket deployment to unrelated KayrosLab services, and new paid tiers without approval.

## 2. Baseline and evidence

The following inventory describes the audited source revision and historical workflow observations, not current live availability.

| Indicator | Audited baseline |
|---|---:|
| Tracked files | 1,104 |
| Backend source files | 313 |
| Site and console files | 258 |
| Test files | 183 |
| Deployment files | 100 |
| Documentation files | 85 |
| Skill-directory files | 52 |
| Other tracked files | 113 |
| Branches (two API pages) | 157 |
| Open PRs | 11 |
| Recorded Actions runs | 940 |
| GitHub reported repo size | 12,965 KB (approx. 13 MB) |
| Documented MCP contracts | 108 (README count; regenerate to verify) |
| Specialist skills | 34 (catalogue; other docs inconsistent) |
| GEO v2 controls | 42 |
| Technical SEO controls | 64 |
| Package version | 0.23.0 |
| Runtime and manager | Node.js >=24; pnpm 11.25.0 |

### 2.1 Release and infrastructure observations

| Evidence | Status at audit | Consequence |
|---|---|---|
| [PR #156](https://github.com/Geoking2104/GTM-Growth/pull/156) | Merged 5 Dec | Static technical SEO health increment in source |
| [Main CI](https://github.com/Geoking2104/GTM-Growth/actions/runs/47585174873) | Passed 5 Dec | Source validation only |
| [Prebuilt OVH deploy](https://github.com/Geoking2104/GTM-Growth/actions/runs/47585174882) | Failed during transfer/install; build passed; external checks skipped | No verified deployment of baseline |
| [VPS diagnostics](https://github.com/Geoking2104/GTM-Growth/actions/runs/47633820041) | 6 Dec; host SSH diagnostic succeeded, external probes reported timeouts | Intermittent connectivity and low memory headroom; workflow success is not endpoint success |
| [Scoped storage cleanup](https://github.com/Geoking2104/GTM-Growth/actions/runs/47790223074) | Passed 7 Dec | Does not establish memory or deployment recovery |
| [Memory intervention](https://github.com/Geoking2104/GTM-Growth/actions/runs/47851104242) | Failed 7 Dec; empty SSH host key after four probes | Remote stabilization not demonstrated; do not bypass pinned identity |
| [PR #157](https://github.com/Geoking2104/GTM-Growth/pull/157) | Open; candidate CI passed | Qualify before merge/deploy |

Historical 6 Dec host snapshot: 7.6 GiB total RAM, 7.0 GiB used, 589 MiB available, no swap. GTM Growth shares the host with other services including Keycloak, Redis, PostgreSQL, TimesFM, Umami, n8n and Plausible. Memory pressure is real, but causation of SSH or network failures is not proven. Current runtime availability and deployed SHA require fresh independent verification.

### 2.2 Existing capabilities to reuse

| Domain | Source-level foundations | Qualification / gap |
|---|---|---|
| Public audit | Single-page audit, GEO v2, 360° reports, durable audit pilot | Verify live release, report access, OTP and fair-use limits |
| Technical SEO | 64 static checks, offline rendered comparisons | Durable multipage jobs and verified-domain renderer |
| Research | Project memory, first-party query/page evidence, lexical clusters | Semantic research, saved sets, mapping and trend analysis |
| Competition | Dated rank imports, Common Crawl host graph samples | Verified links, comparable histories, no invented market volume |
| AI visibility | Imports, native tracker, optional API/scraper collection | Qualified providers, sampling controls, citation and editorial impact |
| Content | AEO writer, corrective drafts, Apply Mode WordPress slice | Unified lifecycle; controlled execution and rollback |
| Campaigns | JointJS Campaign Studio, schedules and approvals | Shared backlog and measured results |
| Local/social | GBP and social preparation foundations | Live authorized connectors, performance and listening |
| CRM/commerce | Timelines, Shopify/PrestaShop connectors, attribution | Real CRM adapters, WooCommerce, identity and currency semantics |
| Reports/agency | Report Studio, Portfolio, versioned share links | Canonical cross-format snapshot and recipient-level access |
| Agents | PAP, MCP, skills, seven MCP Apps in source | Real-host acceptance, scoped orchestration and security |
| Billing | Usage ledger and subscription foundations | Complete reconciliation, legal and entitlement acceptance |

## 3. Binding product and engineering principles

These constraints preserve existing project decisions; changes require an explicit architecture decision record (ADR).

1. **Open source/local first.** New research, report and agent workflows must run self-hosted without mandatory paid third-party APIs, proprietary SaaS or paid-provider fallback. Optional authorized first-party sources and existing commercial integrations remain separately configured, subject to quotas and terms. No mandatory new credit-billing dependencies. Compute and provider usage may cost money.
2. **Evidence first.** Null/unknown is not zero; distinguish observed, imported, collected, inferred and estimated data. Every metric exposes source, date, scope, denominator and method. No claim of production availability without verified release evidence.
3. **Human control.** External changes, publication, outreach and sensitive operations require scoped authorization and applicable human approval. Preserve existing explicitly governed low-risk catalog semantics; no broadened privileges by default.
4. **Tenant isolation.** Derive workspace and member identity server-side. Separate operator-only MCP surfaces from customer-authorized MCP/PAP tools. Deny by default; never trust a caller-supplied tenant ID alone.
5. **Verified domains.** Privileged multipage/rendered audits only on verified domains; existing DNS TXT/HTTPS-file policy, egress guards, resource limits and owner consent remain in force.
6. **No bypasses.** Honor provider terms, robots policies as applicable, rate limits and authorization; no CAPTCHA or access-control circumvention. Native AI scrapers remain off by default and governed by versioned tenant consent and operator flags.
7. **Privacy by design.** Collect minimal data, respect consent and purpose, preserve retention/export/erasure and revocation. No arbitrary identity stitching or unapproved data transfer.
8. **Bilingual and accessible.** EN reference strings and FR translations; no untranslated navigation; accessible keyboard, focus, contrast and reduced-motion behavior.
9. **Compatibility.** Maintain stable CLI/MCP interfaces, public URLs and self-hosted deployments; migrate incrementally with compatibility adapters and tests.
10. **Commercial separation.** Self-hosted license remains free; cloud pricing, quotas, legal terms and payment activation are separately approved. No fabricated testimonials or customer metrics.

## 4. Target architecture and data contracts

### 4.1 Architecture

```mermaid
flowchart TD
  UI[Website / Console / Client portal / CLI / MCP] --> GW[Identity and API gateway]
  GW --> CORE[Modular TypeScript growth core]
  CORE --> R[Research and visibility]
  CORE --> C[Content and campaigns]
  CORE --> M[CRM and measurement]
  CORE --> P[Reporting and actions]
  CORE --> Q[Durable queue / outbox]
  CORE --> DB[(Tenant evidence storage)]
  Q --> W[Isolated bounded workers]
  W --> X[Authorized external connectors]
  W --> DB
  P --> GOV[Approval / verification / audit ledger]
```

Retain the existing TypeScript/Node/Express core. Separate public traffic, customer API, workers, identity and integrations by workload and permission boundaries. Gradually consolidate cloud transactions on PostgreSQL application schemas (never Keycloak internal tables); retain SQLite for appropriate lightweight self-hosted workflows, subject to a tested migration strategy. Use Redis/BullMQ or existing durable queues with idempotent jobs, leases, bounded concurrency, recovery, cancellation and retention. Artifacts must have tenant-scoped access, immutable revision IDs and expiry policies. Consider object storage only where volume warrants it.

### 4.2 Logical contracts (proposed; map to existing schemas before adding tables)

| Contract | Minimum fields and invariants |
|---|---|
| `Workspace / Project` | tenant ID, membership, verified domains, objectives, products, audience, markets, competitors, locale, policy revision |
| `EvidenceObservation` | immutable ID, tenant, source/provenance, subject, method version, observation time, ingestion time, scope, cohort, value, units, numerator/denominator, confidence/limitations, artifact reference |
| `Finding` | control ID/version, applicable/not applicable/unknown status, evidence IDs, severity, explanation, recommended remedy |
| `GrowthAction` | tenant/project, evidence and finding links, channel, objective, owner, effort, estimated impact and confidence, dependency IDs, approval requirements, target resource/version, deadline, status, verification and outcome |
| `Campaign / Experiment` | objective, hypothesis, audience/channel, baseline and metric definition, budget/currency, owners, action IDs, intervention, measurement window, decision |
| `ConnectorConnection` | provider, tenant/member authorization, granted scopes, encrypted credential reference, consent version, health, freshness, quotas, last sync, revocation |
| `Job` | idempotency key, tenant, type, resource budget, attempts, lease, status, timestamps, failure class, safe replay |
| `ReportSnapshot` | immutable revision, tenant, locale, template version, observations, findings, action plan, branding, redaction policy, rendering version |
| `Approval / Execution` | request and reviewed change digest, target precondition, approver, expiry, one-time consumption, execution receipt, readback, rollback status |
| `AttributionEvent` | authorized source ID, timestamp, event type, identity basis, consent reference, channel, value/currency, attribution model/version, uncertainty |

### 4.3 State models

- Capability: `planned → implemented → tested → deployed → customer_validated`; configuration and blocking conditions are separate attributes.
- Action: `proposed → reviewed → approved → scheduled → executing → verification_pending → verified`; allow `rejected`, `failed`, `cancelled`, `uncertain`, `rolled_back` with explicit reason. Manual tasks may be marked completed, but verification remains distinct.
- Job: `queued → running → completed`, with `retry_wait`, `failed`, `cancelled`, `expired`; retry only idempotent operations or reconcile first.
- Connector: `not_connected → authorization_pending → connected → degraded / expired / revoked`; no stale values presented as fresh.

### 4.4 Metric and API semantics

All UI, PDF, CLI and MCP consumers shall use shared calculation functions. Return null for unavailable observations and explicit applicability/coverage fields. Use versioned API contracts, structured errors, pagination and server-side authorization. Never sum different currencies without an explicit exchange-rate policy; report truncation and exclusions. Track comparable samples separately from unmatched cohorts.

## 5. Technical workstreams

Priority definitions: **P0** release/commercial safety blocker; **P1** core customer value or engineering maturity; **P2** expansion after foundation; **P3** optional later. IDs are proposed GitHub epic/task identifiers, not created issues.

### T01 — Production infrastructure and operations (P0)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| T01.01 | Re-establish SSH and HTTPS through pinned identity, diagnose network, firewall, CPU, disk, inode, pressure and OOM conditions separately | Repeated authenticated read-only diagnostic; external DNS/TCP/TLS/HTTP checks; explicit status per endpoint |
| T01.02 | Attribute RAM/CPU/PSS by service and ownership; review unrelated workloads with owners | Resource inventory and peak/load history, no secrets exposed |
| T01.03 | Review PR #157 (768 MiB GTM cap, 512 MiB V8 old-space, 2 GiB Keycloak cap, serial public audits) | Rebase/CI, representative concurrent workload and OOM tests; adjust values if needed; no merge/deploy until guarded acceptance |
| T01.04 | Establish normal-load headroom target ≥1.5 GiB; evaluate safe swap only with disk/security approval; isolate heavy crawlers/LLMs and experimental services | Recorded headroom, latency and pressure during baseline and peak; no degradation of other hosted services |
| T01.05 | Consolidate deterministic off-host image builds and a single authoritative OVH release workflow; serialize deploys | Immutable SHA/image digest; staged health checks, bounded transfer and explicit failure reason |
| T01.06 | Scope Docker retention to approved unused build artifacts; preserve rollback images, volumes, data and unrelated apps | Dry-run inventory, reclaimed-space record, post-cleanup service checks |
| T01.07 | External uptime and readiness monitoring for EN/FR, API, identity, report access and forum | Synthetic checks and alert routing; measured status page; no success claim on skipped probes |
| T01.08 | Encrypted backups, retention, off-host copy, migration preflight and restore drills | Restore in isolated environment; measured RPO/RTO proposed then approved; monthly restore check |
| T01.09 | Release rollback and incident runbook | Known-good rollback image/config; schema compatibility plan; escalation and shared-host impact documented |

**Dependencies:** host access and owner approval for shared-infrastructure changes. Do not bypass identity checking or restart unrelated services. Exit P0 only when verified deployment and recovery acceptance succeed.

### T02 — Repository hygiene and PR reconciliation (P0/P1)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| T02.01 | Inventory 157 branches: active, merged, superseded, abandoned, release/protected; compare unique commits and open references | Reviewed manifest; preserve unmerged work, protected/release refs and open PR heads; delete only approved redundant refs |
| T02.02 | Resolve 11 open PRs using current main, tests and scope ownership | Each disposition documented; no silent feature loss |
| T02.03 | Deduplicate canonical brand assets, fonts and engine icons; generate package-specific copies where needed | Reference audit, deterministic build, identical visual output, preserved notices |
| T02.04 | Review `COMMIT_MSG.txt`, stale screenshots, duplicate PNG/WebP and obsolete files | Remove only unreferenced artifacts; retain generated outputs required by deployment; link/build checks pass |
| T02.05 | Pin vendored JointJS and preserve notices; verify deterministic vendor generation | Vendor integrity check, reproducible assets, license inventory |
| T02.06 | Separate current contracts, ADRs, historical specs and archived prototypes | Documentation hub and redirects/links remain valid; no historical spec masquerades as implementation |
| T02.07 | Split oversized console modules along responsibilities; extract typed state, shared UI and API clients | Equivalent functionality, route compatibility, reduced duplication, test coverage |
| T02.08 | Maintain pnpm-only workflow, frozen lockfile and Node runtime contract | No competing lockfile or npm install path in supported release workflow; reproducible CI |

#### Open PR disposition register (verify again before acting)

| PR | Subject | Disposition proposed |
|---|---|---|
| [#157](https://github.com/Geoking2104/GTM-Growth/pull/157) | Shared VPS memory/concurrency | Qualify as T01.03; do not blindly merge/deploy |
| [#148](https://github.com/Geoking2104/GTM-Growth/pull/148) | Production workflow | Reconcile with merged #155 |
| [#146](https://github.com/Geoking2104/GTM-Growth/pull/146) | GEO scoring/title/headings corrections | Compare current engine and deterministic controls; regression tests |
| [#145](https://github.com/Geoking2104/GTM-Growth/pull/145) | Executive report, dual gauges, workstreams | Consolidate into U04 |
| [#149](https://github.com/Geoking2104/GTM-Growth/pull/149) | MCP GEO PDF | Reuse canonical report renderer |
| [#143](https://github.com/Geoking2104/GTM-Growth/pull/143) | FR/EN reports, GEO, client workspace | Reconcile with #145 and merged #152 |
| [#140](https://github.com/Geoking2104/GTM-Growth/pull/140) | Billing and legal | Qualify as C01 |
| [#135](https://github.com/Geoking2104/GTM-Growth/pull/135) | VPS upgrade/forum documentation | Refresh against verified host state |
| [#45](https://github.com/Geoking2104/GTM-Growth/pull/45) | Contextual customer journey | Extract uncovered requirements or supersede |
| [#25](https://github.com/Geoking2104/GTM-Growth/pull/25) | Read-only VPS diagnostics | Reconcile current workflow and access rules |
| [#1](https://github.com/Geoking2104/GTM-Growth/pull/1) | Nontechnical onboarding | Extract uncovered requirements into U01 |

#### Proposed long-term layout (not a mandatory first-release migration)

```text
apps/{website,console,api,worker,client-portal}/
packages/{core,evidence,scoring,connectors,reporting,ui,i18n,mcp,cli}/
skills/  integrations/  deploy/  tests/  scripts/  .github/
docs/{getting-started,architecture,product,api,operations,trust,archive}/
```

Adopt boundaries incrementally; preserve existing `src/`, `site/` and package entry points until migration compatibility is proven. Avoid mass file moves that obscure review history.

### T03 — Security, architecture and quality (P0/P1)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| T03.01 | Audit private API, console, MCP and PAP server-derived identity and role checks | Negative cross-tenant/IDOR tests for every private route; role revocation takes effect |
| T03.02 | Secrets scanning, encrypted credential references, rotation and log redaction | CI scan, rotation drill, no secrets in output, public JS or history; incident procedure |
| T03.03 | Harden public fetch/render and queue boundaries | SSRF, DNS rebinding, redirect, private IP, malicious HTML, oversized response, resource starvation and isolation tests |
| T03.04 | Protect agents against prompt injection and untrusted retrieved content | Tool scopes independent of model output; test exfiltration, unauthorized writes, cross-tenant retrieval and manipulated approvals |
| T03.05 | Dependency and license audits, SBOM, signed release image/provenance, pinned workflow dependencies | Reproducible scan artifacts; zero unaccepted critical issues; verified image signature |
| T03.06 | Transactional migrations and data lifecycle | Forward/rollback or recovery plan, export, erasure, retention and sharing revocation tests |
| T03.07 | Central API contracts and connector SDK | Versioned schemas, stable errors, retries, pagination, quotas, rate limits, test adapters and deprecation policy |
| T03.08 | Observability | Request and job correlation IDs, queue depth/age, resource and error metrics, redacted structured logs, actionable alerts |
| T03.09 | Re-test historical currency, truncation, attribution and general MCP findings | Test against current main; close resolved findings with evidence, fix confirmed ones |
| T03.10 | Browser and load acceptance; performance and accessibility budgets | Representative core journeys EN/FR, desktop/mobile/tablet, keyboard/manual checks and recorded baseline/peak thresholds |

### T04 — Repository and product presentation (P1)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| T04.01 | Generate/validate one capability manifest with lifecycle, flags, prerequisites, owner and test/release evidence | README, docs and console no longer disagree on skills, MCP tools or live status |
| T04.02 | Refresh README and `package.json` positioning: Growth Operating System, not solely GA/GEO MCP | Clear scope, five-minute quick start, license, real current screenshots, EN/FR links, self-host/cloud distinction |
| T04.03 | Maintain changelog, versioned release notes, public roadmap, contribution/issue/PR templates, security disclosure and support links | CI link and manifest checks; release notes identify exact commit and verified environment |
| T04.04 | Provide user and developer tracks; local install and demo walkthrough | Fresh installation tested from documentation without paid provider; sample content clearly labeled; no fabricated outcomes |

README opening proposal: **GTM Growth — The open-source Growth Operating System. Understand where customers discover you, improve visibility across search and AI, turn insights into marketing actions, and measure what drives growth.**

## 6. Customer experience workstreams

### U01 — Acquisition and progressive onboarding (P1)

Personas: business owner (simple mode: priorities, local, leads); growth manager (professional mode: intelligence, campaigns, conversion); agency (portfolio mode: client reports, approvals and collaboration). All use the same tenant-scoped workspace and underlying permissions.

| ID | Requirement | Acceptance evidence |
|---|---|---|
| U01.01 | Public URL → useful diagnosis with three prioritized findings, evidence and limitations; no compulsory account | Anonymous audit works on supported public URL; bounded cost and abuse protection; actionable outcome even without connectors |
| U01.02 | Complete report delivery by verified email when required | OTP expiry, rate limits, replay protection, exact-snapshot download and resend; no forced marketing consent |
| U01.03 | Convert audit to growth project without re-entering known information | User reviews website, goal, offer, audience, market and competitors; preserves consent and evidence lineage |
| U01.04 | Progressive connector onboarding | Show specific reason, permissions, source requirements, fallback/import option and CTA for each disconnected module |
| U01.05 | First action and guided value | Coach chooses a supported action based on goal and actual evidence; user can complete or defer; no irrelevant mandatory connections |
| U01.06 | Cloud conversion and re-entry | Clear service packaging and billing readiness; saved progress; user can continue self-hosted or free path without coercion |

### U02 — Growth Command Center and design system (P1)

The default view answers: What works? Where are opportunities? What should I do next? What changed after previous actions?

| ID | Requirement | Acceptance evidence |
|---|---|---|
| U02.01 | Decision cockpit with organic search, AI visibility, local presence, revenue impact, goals, alerts and prioritized next actions | Actual observations only; unavailable metrics show reason and connection CTA |
| U02.02 | Simplify navigation into Overview, Intelligence, Visibility, Content, Campaigns, Customers, Performance, Reports, Settings | Route map preserves legacy deep links; persona view reduces irrelevant complexity; command palette/global search |
| U02.03 | Component design system aligned with existing Nuxt UI visual direction; evaluate incremental Vue/Nuxt migration in ADR | Reusable cards, charts, evidence indicators, states, tables, dialogs, notifications, approvals and locale dictionary; no full rewrite prerequisite |
| U02.04 | Contextual explanation for every KPI and CTA | Source, observation time, scope, denominator, method, missing evidence, relationships and next action accessible |
| U02.05 | Navigation loads without refresh; consistent visual and accessibility behavior | Browser acceptance in EN/FR at representative breakpoints; keyboard/focus/reduced motion; every left-nav destination has content or actionable state |

Metric vocabulary: GEO readiness is technical/content preparation, not AI visibility; evidence coverage is supported applicable checks; technical SEO health is assessed control results; AI mention/citation rates are sample-specific; organic visibility is observed search performance; conversion is defined event completion; revenue contribution is model-dependent attribution. Never collapse these into an unlabeled single score.

### U03 — Unified Action Center (P1)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| U03.01 | Map audit findings, coach proposals, Campaign Studio, Apply Mode and PAP to one versioned action model | Same action ID across screens and exports; dedupe, provenance and owner retained |
| U03.02 | Prioritize by estimated impact, effort, confidence, dependencies and deadline | Unknown estimates explicit; sort/filter by channel, role and state; manual override recorded |
| U03.03 | Action views: backlog, kanban, table, multichannel Gantt and dependencies | Dates, keyholders, blockers and status consistent; progress based on state, not fabricated completion |
| U03.04 | Supervised execution lifecycle with approval and verification | Reviewed digest, drift detection, single-use approval, receipts, readback and rollback where supported |
| U03.05 | Close loop with comparable before/after observations and follow-up | Verification distinguishes completion from success; preserve uncertainty, results and next action |

### U04 — Canonical Report Studio and client portal (P1)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| U04.01 | Single immutable snapshot for HTML, PDF, Markdown, MCP and client portal | Matching findings, figures, locale, revision and references across exports; fixtures compare normalized values |
| U04.02 | Executive first page: status of 42 GEO controls, top three priorities, grouped corrections, missing sources and what access unlocks | Executive reader can identify main action without specialist detail |
| U04.03 | Separate evidence coverage and compliance among evidenced applicable controls; show unknown/N/A and denominators | No misleading 100% compliance when evidence incomplete or corrections exist; test zero denominator |
| U04.04 | Paginated contents, grouped workstreams, evidence screenshots, competitive context, channel Gantt, owners and measurement plan | Layout and pagination checked; no clipped tables; PDF retains at least equivalent evidence/figures to HTML subject to explicit privacy exclusions |
| U04.05 | Consistent GTM branding, illustrations and EN/FR; optional agency brand | Visual acceptance, accessible HTML, controlled customer branding and safe images |
| U04.06 | Verified email report access, client portfolio, expiring/revocable share links and recipient-specific authentication | Exact revision, scope, expiry, revocation and no cross-tenant access; external sharing off by default |
| U04.07 | Scheduled reports and follow-ups | Durable opt-in schedule, timezone, retries, unsubscribing and source-freshness disclosures; no uncontrolled sending |

Dependencies: T01/T03 for live acceptance, U03 for shared action plan, reconciliation of PRs #143/#145/#149 and #152.

## 7. Growth functionality workstreams

### G01 — Market and search intelligence (P1)

Reuse Project Memory, Keyword Explorer, local rank snapshots and the Common Crawl extractor. Avoid a new mandatory data vendor or a second parallel research store.

| ID | Requirement | Acceptance evidence |
|---|---|---|
| G01.01 | Saved keyword sets and authorized seed expansion from site content, first-party queries and imports | Source lineage, duplicate handling, project scope and user-editable sets |
| G01.02 | Semantic clustering and intent segmentation (discovery, comparison, transactional, navigational); optional local embeddings with license review | Deterministic/versioned clustering or reproducible model configuration; hypotheses not measured demand |
| G01.03 | Topic/entity graph, query-to-page mapping, content gap and cannibalization candidates | Graph edges backed by observations or labeled inference; reviewer can correct mappings |
| G01.04 | Competitor rank and positioning history, filters for engine, market, locale, device and depth | Compare matched cohorts; omitted rows not proof of absence; retain time and method |
| G01.05 | Backlink history, bounded authorized verification, gap analysis and CRM prospect drafts | Distinguish host-graph edge from confirmed editorial link; no autonomous outreach |
| G01.06 | Trend detection, geographic/offer segmentation and opportunity heatmaps | Minimum sample disclosure, comparable windows, no invented volume/CPC/difficulty |
| G01.07 | Competitor content/offer change monitoring | Authorized bounded fetch, diff evidence, alert deduplication and user-controlled cadence |

### G02 — Continuous technical SEO and GEO (P1)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| G02.01 | Qualify all 42 GEO v2 and 64 technical SEO controls against a versioned registry | Applicable/N/A/unknown rules deterministic; PR #146 reconciled; exact evidence retained; original approved GEO weights remain unchanged unless separately approved |
| G02.02 | Site Audit Pro durable multipage jobs; sitemap indexes, persisted frontier, leases, cancellation and tenant quotas | Restart/retry without loss or duplicate processing; bounded default of existing pilot until load qualification |
| G02.03 | Isolated Playwright desktop/mobile rendering for verified domains | DNS/HTTPS owner verification; egress restrictions; resource caps; raw/rendered/mobile evidence stored separately |
| G02.04 | Internal link graph, potential orphan detection, hreflang, images, accessibility, passive security and document performance | Clearly distinguish static checks and browser measurements; no orphan claim beyond sample scope |
| G02.05 | Comparable release-regression and before/after audits | Same domain, page cohort, method and control version or explicit incompatibility; failed pages not scored as passing |
| G02.06 | Remediation draft workflows for robots, metadata, schema, llms.txt and CMS content | Preview, permission, scoped target, drift guard, readback and rollback acceptance; no direct publication without authorization |

### G03 — AI visibility and citation intelligence (P1)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| G03.01 | Prompt portfolio linked to offers, questions, locale, intent and objective | User can edit cohorts; prompts from templates or local generation labeled hypotheses |
| G03.02 | Native engine connector qualification and scheduled collection | Per-engine authorization, quota/cost budgets, retries, stable cohort metadata; no mandatory paid API or terms bypass |
| G03.03 | Answer history with mention rate, citation rate, share of voice, recommendation prominence and sentiment | Versioned metric definitions, denominators, judge version and sample confidence; engine/API/consumer origin distinct |
| G03.04 | Citation-source and gap graph; citation gain/loss and source quality review | Actual cited URL and timestamp retained; classify own, competitor and third-party sources without invented citations |
| G03.05 | Market, language, engine and matched-period comparisons | Do not pool incompatible cohorts or imply globally representative AI search |
| G03.06 | Brand factual accuracy review and product-grounded content opportunity | Compare claims with confirmed product facts; false positives can be corrected; editorial brief requires approval |
| G03.07 | Authorized crawler-log monitoring and editorial impact timeline | Bot identity evidence, date and access scope; compare post-publication observations without causal overclaim |

Potential engine integrations: OpenAI, Claude, Mistral, Grok, Gemini, Perplexity and local models, subject to authorization, actual access, terms and operator configuration. Existing imports remain valid. Consumer scrapers remain disabled by default, with versioned consent and worker-side rechecking. A local judge/model is optional and its resource usage must not destabilize the VPS.

### G04 — Content and cross-channel activation (P1/P2)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| G04.01 | Editorial inventory and lifecycle: gap → brief → draft → review → publication → verification → refresh | All stages linked to evidence, product facts, target pages, action and owner |
| G04.02 | Reuse AEO writer to prepare FAQs, comparison pages, product content, structured data and internal links | Sources and unsupported claims flagged; draft remains editable and approved before publication |
| G04.03 | Campaign Studio integrated with U03: visual JointJS graph, Gantt, budgets, dependencies and channel-specific actions | One durable action state; no conflicting duplicate records; owner/role assignment and approval flow |
| G04.04 | Local multi-location workspace: GBP profiles, performance, listing health and supervised updates | Verify ownership, per-location scopes and current data; no fabricated local rank grid |
| G04.05 | Social listening and performance analysis from authorized exports/APIs; social content and campaign preparation | Platform terms, account permissions, source freshness and review before publishing; no autonomous unsolicited contact |
| G04.06 | Digital PR and citation prospecting linked to CRM | Evidence-backed candidate, relevance and rationale; explicit confirmation; anti-spam policy and revocation |

### G05 — Customer journey, CRM, commerce and attribution (P1)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| G05.01 | Shared event schema for acquisition, landing, content, form, call, purchase and retention events | Authorized event source, consent reference, deduplication and source timestamp; no unrelated cross-site tracking |
| G05.02 | Session/contact timeline and lawful identity resolution | Anonymous stays anonymous absent documented basis; identity conflicts and erasure tested |
| G05.03 | Qualify Shopify and PrestaShop; add WooCommerce, HubSpot and Pipedrive adapters sequentially | Real authorized sandbox or consenting pilot; pagination, idempotency, rate limits, retries, mapping, revocation and deletion |
| G05.04 | Lead qualification, lifecycle segments, pipeline and customer cohorts | Explicit rules and user-editable segments; not inferred sensitive traits; source and coverage shown |
| G05.05 | Revenue analytics and attribution policy | Currency-aware totals, refunds/cancellations, date windows, unassigned traffic and truncation explicit; GA4 join only if implemented and proven |
| G05.06 | Customer lifetime value, repeat purchase and retention analytics | Defined cohort and horizon, actual versus modeled value separated; missing data remains unknown |
| G05.07 | Lifecycle campaign drafts and supervised execution through authorized adapters | Consent, unsubscribe and suppression controls; test-mode first; no autonomous bulk outreach |

Journey view: Discovery (Google/AI/social/local) → Interest (pages/products) → Consideration (comparison/reviews) → Conversion (forms/calls/purchases) → Retention (repeat purchase/advocacy). This is a conceptual model; actual transitions require observed evidence. Attribution is not proof of causation.

### G06 — Growth Experimentation Studio (P2)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| G06.01 | Create experiment with business objective, hypothesis, intervention, baseline, KPI, owner, budget and measurement window | Required fields validated; data availability check and user approval |
| G06.02 | Link to Action Center and Campaign Studio with versioned intervention | Reviewed change, timestamp, affected cohort and execution receipt |
| G06.03 | Measure outcome using a defined before/after, holdout or A/B design where feasible | Show sample sizes, windows, confounders and uncertainty; no causal claim from simple time comparison |
| G06.04 | Retain, revise, stop or roll back; add learning to Project Memory | Decision and rationale recorded; subsequent recommendations refer to result |

Initial experiment templates: product-page content and organic traffic; schema and CTR; comparison content and AI mentions/citations; CTA and conversion; GBP and calls/directions; internal linking and indexing; campaign and qualified leads; onboarding and activation; content refresh and traffic/conversion.

### G07 — Growth ROI Studio (P2)

Provide a public scenario calculator and authenticated data-backed mode. Inputs must identify source, currency, time period and whether observed or assumed. Support editable traffic, uplift, conversion, average order value (or lead-to-sale equivalent), contribution margin, recurring costs, one-time costs and adoption ramp. Offer conservative/base/optimistic scenarios; default to no guaranteed improvement.

For a simple constant monthly ecommerce scenario:

```text
incremental_visits = baseline_monthly_visits × traffic_uplift_fraction
incremental_conversions = incremental_visits × conversion_rate
incremental_revenue = incremental_conversions × average_order_value
incremental_contribution = incremental_revenue × contribution_margin
net_contribution = incremental_contribution − growth_cost
ROI = net_contribution / growth_cost   (undefined if cost = 0)
```

For month t, cumulative net contribution is the sum of monthly net contributions less any one-time cost; payback is the first month cumulative net is nonnegative after an initial investment, if reached within the horizon. Model baseline and intervention separately if conversion rate also changes; do not double count uplift. Do not mix currencies. No projected results represented as measured performance.

| ID | Requirement | Acceptance evidence |
|---|---|---|
| G07.01 | Editable scenario inputs, validation and accessible interactive chart | Recalculate instantly; zero-cost, zero-traffic, negative margin/net, rounding and ramp cases tested |
| G07.02 | Import validated GA4/CRM/commerce data with clear provenance | User can override assumptions without altering source; unsupported metrics remain missing |
| G07.03 | Display incremental conversions, revenue, contribution, ROI and cumulative investment/payback | Chart and tables share calculation contract; monthly and annual periods labeled |
| G07.04 | Save versioned scenarios, compare assumptions and export to reports | Immutable scenario revision, reproducible numbers and disclaimer |

Illustrative fixture: 10,000 visits/month, +20% traffic, 2% conversion, €150 average order, 40% margin, €500 monthly growth cost → 40 additional conversions, €6,000 incremental revenue, €2,400 contribution, €1,900 net contribution, 380% ROI. Assumes immediate sustained uplift, unchanged conversion/order/margin and no additional unentered costs. This is not a forecast of GTM Growth's performance.

### G08 — Governed AI Growth Orchestration (P2)

Reuse the existing 34 specialist skills, 108 documented MCP contracts, PAP and member-scoped authorization. Do not create a second agent framework. Proposed specialist roles: SEO, AI visibility, market, content, CRM, campaigns, local, data and revenue.

```mermaid
flowchart TD
  O[Growth orchestrator: objectives and policy] --> S[Specialist skills and scoped MCP tools]
  S --> E[Evidence and proposed actions]
  E --> A{Authorized and approved?}
  A -->|No| R[Review or reject]
  A -->|Yes| X[Bounded execution]
  X --> V[Readback and verification]
  V --> L[Project learning]
  L --> O
```

| ID | Requirement | Acceptance evidence |
|---|---|---|
| G08.01 | Plan tasks and dependencies using objectives, budget and current evidence | Repeatable plan format, no unsupported performance claims, bounded fan-out |
| G08.02 | Scope access per tool, tenant, member and operation; preserve PAP revocation | Cross-tenant, prompt-injection, secret-exfiltration and revoked-scope tests |
| G08.03 | Enforce propose/review/approve and execution receipts via shared Action Center | Cannot bypass gate via another interface; stale/different payload rejected; no unrestricted publishing |
| G08.04 | Budget, concurrency and provider controls; local/import fallback | Job limits enforced, provider costs disclosed; no mandatory paid model |
| G08.05 | Real MCP host and skill acceptance | Install individually or together without overwriting existing skills; seven MCP Apps have text fallback; verify compatible hosts rather than assume |
| G08.06 | Weekly digest, change detection and recommendations with sources | Opt-in schedule; freshness and failed sources disclosed; pause/revoke and alert dedupe |

### G09 — Connector platform (P1/P2)

Build a connector SDK and reusable admin UI under T03.07 rather than provider-specific plumbing repeated across modules. Each adapter declares read/write operations, authorization scopes, data mapping, pagination/cursor, quotas/costs, retry/idempotency, credential handling, retention and disconnect behavior. New functionality must have an import/local path without a mandatory paid provider.

| Group | Proposed order (qualification before expansion) |
|---|---|
| P1 Search/analytics | GSC, Bing, GA4, GTM; then Matomo, Umami, Plausible |
| P1 CMS/commerce | WordPress, Shopify, PrestaShop, WooCommerce |
| P1 CRM | HubSpot, Pipedrive |
| P1 Local | GBP, OpenStreetMap-compatible authorized sources |
| P1 AI | Qualify existing native providers/imports; additional engines and local models as permitted |
| P2 Automation/comms | n8n, Node-RED, Slack, Teams, email |
| P2 Social | LinkedIn, YouTube, Instagram, Reddit, TikTok, X |
| P2 Advertising/data | Google Ads, Meta Ads, LinkedIn Ads; PostgreSQL, CSV/JSON, BigQuery |
| P3 Enterprise | Salesforce and additional enterprise adapters based on customer demand |

Provider access is not presumed. Acceptance requires a real authorized sandbox or consenting pilot where applicable, plus fixtures and negative permission tests. Avoid external writes by default.

## 8. Commercialization and distribution

### C01 — Managed cloud billing (P0 before live sales)

Retain current pilot hypotheses, subject to validation of quotas, terms, VAT and legal identity. Self-hosted Apache-2.0 features must not require subscription entitlements.

| Offer | Proposed price | Proposed value |
|---|---:|---|
| Open Source | €0 | Self-hosted, CLI/MCP, local workflows and community |
| Cloud Solo | €39/month | Managed workspace, monitoring, coach, reports |
| Cloud Agency | €149/month | Managed portfolio, client collaboration, branding, agency workflows |

| ID | Requirement | Acceptance evidence |
|---|---|---|
| C01.01 | Reconcile PR #140 with current billing implementation and usage ledger | No duplicate payment or subscription logic; current contract documented |
| C01.02 | Separate GTM Growth merchant profile and test/live credentials; verify KayrosLab legal entity, Kbis and merchant approval before activation | Correct legal seller, approved site profile, HT/TTC treatment, published CGV/privacy/cancellation and validated customer acceptance |
| C01.03 | Test hosted checkout, first payment, recurring mandate, renewal, failed payment, grace, cancel and refund | Full sandbox lifecycle with idempotent verified API/webhook reconciliation and no double entitlement |
| C01.04 | Server-side plan/entitlement policy, limits, usage and billing portal | No client-side trust; clear limits and downgrade/export behavior; subscription off by default |
| C01.05 | Production activation checklist and support procedure | Explicit owner approval after T01/T03, live merchant verification and test evidence; no unapproved real charges |

Do not reuse openDPE API keys or payment backend. Do not silently charge partner data costs. Final invoice currency and price tax treatment are explicit commercial decisions.

### C02 — Agency-led product distribution (P1)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| C02.01 | Multi-client portfolio with project templates, client invitations, branding, collaboration and approval history | Tenant membership and per-client permissions; client can view only their authorized scope |
| C02.02 | Versioned white-label report delivery and recurring reports | U04 acceptance; revocation, secure sharing and source caveats |
| C02.03 | Pilot with consenting agencies, consultants, ecommerce specialists or fractional marketing directors | Document first-audit to completed-action experience and qualitative feedback; real numbers only |
| C02.04 | WordPress plugin or integration distribution | Secure installation, scoped authorization, clear permissions, version compatibility and uninstall/revoke |

### C03 — Product-led growth and community (P2)

| ID | Requirement | Acceptance evidence |
|---|---|---|
| C03.01 | Free public audits and shareable reports as acquisition paths | U01/U04 acceptance; source attribution and consent controls |
| C03.02 | Optional embeddable public audit widget with partner attribution | Isolation, abuse limits, no cross-site tracking without authorization; operator opt-in |
| C03.03 | Open-source skills and MCP discovery, user/dev documentation and bilingual educational resources | Installation and public content acceptance; no exaggerated capability claims |
| C03.04 | Discourse community with bilingual knowledge base, troubleshooting, ideas and verified GitHub links | Forum availability and moderation procedure; consent before republishing third-party/user content |
| C03.05 | Referral invitations, weekly digest and customer feedback | Traceable opt-in, unsubscribe/revoke, no spam, privacy-respecting analytics |
| C03.06 | Industry benchmark reports using eligible aggregates | Consent and anonymization/minimum cohort review; methodology, coverage and limitations |

### C04 — Competitive positioning (P2)

Maintain a date-stamped competitive capability matrix. Semrush-style search/market intelligence and Profound-style AI search/marketing intelligence are reference categories, not claims of feature parity. Evaluate data coverage, cost, activation, evidence and customer outcomes; verify current competitor claims/prices against official sources separately before publishing commercial comparisons. GTM Growth differentiates through open-source ownership, local-first evidence, cross-channel action orchestration and supervised execution. Do not claim equivalent proprietary data depth.

## 9. Quality, security and operational acceptance

### 9.1 Mandatory test matrix

| Test level | Required coverage |
|---|---|
| Unit | Control applicability, scoring, metrics, currencies, source provenance, ROI calculations, unknown/N/A semantics |
| Contract | Versioned API/MCP/CLI schemas, connector contracts, locale dictionaries, report snapshot parity |
| Integration | Database migrations, durable jobs, idempotency, OAuth/Keycloak, billing sandbox, authorized providers, report OTP |
| Security | Tenant isolation, revoked scopes, SSRF, DNS rebinding, egress, XSS, CSRF, secrets, prompt injection, approval replay and drift |
| Browser | Public EN/FR audit, mobile/desktop/tablet, no-refresh navigation, onboarding, dashboard, action approval, report access, billing test |
| Accessibility | Keyboard, focus, semantic labels, contrast, screen-reader review and reduced motion; automated checks are not complete conformance proof |
| Load | Representative audit concurrency, queue recovery, cold/warm latency, RAM pressure, disk headroom and shared-host non-regression |
| Recovery | Backup restoration, failed job retry, release rollback, connector revocation and partial outage states |
| Documentation | Link checks, generated capability counts, install instructions, current release evidence, migration notes and licenses |

### 9.2 Evidence and scoring checks

- Retain the approved 8-group GEO v2 weights (14/14/14/10/18/10/8/12) and deterministic 42-control applicability unless a separately approved scoring revision changes them.
- Coverage = evidenced applicable controls / applicable controls, when denominator is defined; unknown applicability and excluded N/A must be reported separately. Compliance among evidenced controls uses the relevant evidenced denominator and the declared scoring/control methodology. Display weighted score only with its method and limitations; do not silently substitute a simple count for the approved score.
- Source absence is not zero; readiness is not visibility; hypothetical questions are not demand; host graph samples are not a full backlink index; API answers are not consumer UI observations; association is not causal revenue attribution.
- Compare comparable methods, scopes and dates; a failed collection does not erase the last valid observation or mark a result as passing.

### 9.3 Definition of done for every feature

- [ ] Requirement IDs and acceptance evidence linked to PR; scope and exclusions documented.
- [ ] Current implementation reviewed; reuse existing contracts; no competing module without ADR.
- [ ] Tests pass: frozen pnpm install, build, typecheck, lint, test, docs/site checks, relevant integration and browser suites.
- [ ] Permissions, consent, data retention and feature flags tested, including failure states.
- [ ] EN/FR, responsive and accessibility acceptance completed where UI applies.
- [ ] Source status distinguished from deployed status and customer validation.
- [ ] README/capability manifest/changelog updated consistently; operational instructions and rollback documented.
- [ ] No credential or customer data exposed in fixtures, screenshots, logs or artifacts.
- [ ] Reviewer/owner approval required according to release and security policy.

### 9.4 Production release gate

1. Refresh baseline SHA and open PR register; verify CI and dependency/supply-chain checks.
2. Build immutable release artifact off-host; record image digest and commit; verify signature where available or required by policy.
3. Preflight pinned SSH identity, available storage, RAM, current containers, backup and rollback target; abort on unsafe conditions.
4. Install only intended application release; no unrelated service restart or destructive volume/cache cleanup.
5. Verify live SHA, EN/FR homepage, readiness, identity, public audit, report flow and any changed optional module through independent probes.
6. Record exact timestamps, workflow/run, SHA, image, test results and skipped/failed checks; do not mark deployed on build-only success.
7. Roll back or enter documented incident procedure if essential verification fails; preserve evidence.
8. Enable optional features and live payment separately, with explicit policy and owner approval.

## 10. Roadmap and dependency gates

Indicative 90-day planning horizon from approved kickoff, **not a delivery promise**. Parallel tracks require sufficient engineering/QA capacity; no assumed staffing. Critical path overrides dates.

```mermaid
gantt
  title Indicative 90-day roadmap (relative planning days)
  dateFormat X
  axisFormat %s
  section Foundation
  Infrastructure T01          :crit, t01, 0, 14
  Repo cleanup T02             :t02, 3, 21
  Security and release T03     :t03, 5, 30
  section Customer
  Onboarding and UX U01-U02    :u01, 10, 35
  Actions and reports U03-U04  :u03, 15, 40
  section Intelligence
  SEO and research G01-G02     :g01, 25, 55
  AI intelligence G03          :g03, 25, 60
  CRM and attribution G05      :g05, 35, 75
  Agent orchestration G08      :g08, 40, 80
  section Commercial
  Billing C01                  :c01, 15, 40
  Agency pilot C02             :c02, 40, 90
  Experimentation and ROI      :g06, 60, 90
```

The table below is authoritative if a Markdown renderer does not support Mermaid relative dates. Dates represent relative day ranges, not absolute calendar dates.

| Phase | Indicative days | Work | Exit gate |
|---|---|---|---|
| 1 — Stabilize | 1–14 (cleanup may extend to 21) | T01, urgent T02/T03, PR reconciliation, T04 manifest | Verified SSH/HTTPS, resource baseline, tested backup, exact live release, decisions on open PRs |
| 2 — Activate | 10–35 (reports/billing may extend to 40) | U01–U04, T04, C01 test | Real anonymous-to-workspace-to-action journey; bilingual report parity; billing sandbox lifecycle |
| 3 — Intelligence | 25–60 | G01–G04, G09 priority adapters | Comparable search/AI/crawl evidence and actionable content/local workflows |
| 4 — Close growth loop | 35–80 (experiments/ROI may extend to 90) | G05–G08 | Authorized CRM and commerce, reliable attribution, scenario calculator, approved agent/experiment actions |
| 5 — Commercialize | 40–90 | C01 live gate if eligible, C02–C04 | Client pilot, secure portal, measured onboarding and feedback; no live billing absent legal/technical gate |

### 10.1 Dependencies and critical path

| Workstream | Depends on |
|---|---|
| T01 | Host access, approved shared-host interventions |
| T02/T04 | Current main inventory; branch/PR review |
| T03 | Identity/data contracts; T01 for live acceptance |
| U01/U02 | T03; actual public audit and source readiness |
| U03 | T03; shared Action/Approval contracts |
| U04 | U03; T01/T03; report PR reconciliation |
| G01/G02/G03 | T03; existing registries and research storage; T01 for workers |
| G04 | U03, G01–G03 as required, authorized adapters |
| G05 | T03, G09, consent and metric contracts |
| G06/G07 | U03, G05 when using live data; editable hypotheses allowed offline |
| G08 | T03, U03, G09; scoped PAP/MCP acceptance |
| C01 | T01/T03 and legal/merchant prerequisites; sandbox before live |
| C02/C03 | U01/U04, T01; C01 if paid pilot |
| C04 | Current competitor source verification |

### 10.2 Delivery sequencing decision

Freeze unrelated feature expansion until P0 infrastructure, PR dispositions and identity/billing safety gates are resolved. Isolated local development and tests can continue where they do not depend on production. Do not equate parallel calendar ranges with permission to deploy prematurely.

## 11. Measurement and commercial hypotheses

### 11.1 Technical targets (proposed, not measured SLAs)

| KPI | Initial target | Measurement |
|---|---:|---|
| Public availability | 99.9% | Independent eligible probe successes / all scheduled probes; define exclusions |
| Eligible deployment success | ≥95% | Verified releases / eligible attempts, include failed verification |
| Cross-tenant authorization tests | 100% pass | Required negative test suite |
| Unresolved critical vulnerabilities | 0 unaccepted | Dated scans and exception review |
| Backup restoration | Monthly | Recorded isolated restore |
| Normal-load available RAM | ≥1.5 GiB | Host monitoring and agreed load profile |
| Core frontend journey tests | 100% pass | Required browser acceptance matrix |
| EN/FR core parity | 100% | Capability and translation tests |

### 11.2 Product targets (initial hypotheses)

| KPI | Target | Definition / denominator |
|---|---:|---|
| Time to first useful diagnosis | <2 minutes | From eligible audit submit to useful result; record percentiles and failures |
| Audit completion | ≥90% | Completed eligible audits / eligible submissions |
| Report-to-workspace conversion | ≥15% | Report recipients creating workspace / eligible unique report recipients in defined window |
| First action activation | ≥30% | New eligible workspaces with first completed action / new eligible workspaces in defined window |
| Weekly return | ≥40% | Eligible activated workspaces returning in defined weekly cohort |
| Free-to-paid conversion | 3–5% | Paying eligible cloud customers / eligible free cohort within agreed window |
| Monthly customer churn | <5% | Lost paid customers / paid customers at start of month |

**North-star metric:** weekly verified growth actions completed per active customer workspace. Count unique verified action IDs in period divided by active eligible workspaces. Define active, verification standard and manual-task handling before measurement; track quality and outcomes alongside volume to avoid incentivizing trivial actions. No real product telemetry was retrieved in the audit.

### 11.3 Commercial scenario model (not a forecast)

```text
MRR = solo_subscribers × 39 EUR + agency_subscribers × 149 EUR
ARR_run_rate = 12 × MRR
monthly_operating_balance = MRR − entered_monthly_operating_costs
agency_revenue_share = agency_subscribers × 149 / MRR (undefined if MRR = 0)
```

Illustrative case: 100 Solo + 25 Agency → €7,625 MRR and €91,500 annualized run rate; with €1,500 assumed monthly operating costs → €6,125 before unentered costs, taxes, VAT effects, churn and acquisition costs. Agency share ≈49%. These are editable scenario inputs, not customer counts or a financial forecast. Build a more complete model incorporating hosting, support, compute, payment fees, CAC, churn, VAT and gross margin before commercial commitments.

## 12. GitHub execution model and decision register

### 12.1 Epic register

| Order | Epic IDs | Proposed owner role | Priority |
|---:|---|---|---|
| 1 | T01 | Infrastructure / release engineering | P0 |
| 2 | T02, T04 | Maintainer / documentation | P0/P1 |
| 3 | T03 | Architecture, security and QA | P0/P1 |
| 4 | U01, U02 | Product, UX and frontend | P1 |
| 5 | U03, U04 | Core product and reporting | P1 |
| 6 | C01, C02 | Billing, commercial and legal | P0 before live sales / P1 |
| 7 | G01, G02, G03, G04 | Search, AI and growth intelligence | P1/P2 |
| 8 | G05, G09 | Data and integrations | P1/P2 |
| 9 | G06, G07 | Growth measurement | P2 |
| 10 | G08, C03, C04 | Agents and product-led growth | P2 |

Roles are proposed, not assigned to named people. The project owner approves architecture, scope, merge/deploy and commercial activation; accountable roles should be confirmed at kickoff.

### 12.2 Issue and PR convention

Each epic is a GitHub tracking issue with child tasks matching requirement IDs. Before creating issues, search existing open issues and PRs and link or reuse them. Suggested labels: `priority:P0`, `priority:P1`, `priority:P2`, `area:infra`, `area:security`, `area:ux`, `area:reporting`, `area:growth`, `area:billing`, `needs:acceptance`, `blocked`, `docs`.

```markdown
## Requirement
[GTM-Growth T01.01] Title

## Current evidence
Baseline SHA, file/contract, incident or PR links.

## Scope / non-goals
What changes and what must remain unchanged.

## Dependencies and owner
Required approvals, prerequisites, accountable role.

## Acceptance criteria
- [ ] Given ... when ... then ...
- [ ] Negative / failure case ...
- [ ] EN/FR / accessibility / data isolation as applicable ...

## Implementation and tests
Files, migrations, commands, fixtures and actual result links.

## Release and rollback
Feature flag, deployment gate, migration and restoration procedure.

## Status evidence
Implemented / tested / deployed / customer-validated (independent receipts).
```

PRs should be small reviewable slices, avoid overlapping concurrent migrations, link requirement IDs and preserve human approval on production. Merge only after required checks and owner authorization under project policy. Never report deployment merely because a PR was merged.

### 12.3 Decisions requiring explicit approval

| ADR | Decision | Recommendation | Status |
|---|---|---|---|
| ADR-01 | Host resources, isolation and memory caps | Qualify PR #157 and diagnose before any resource or reboot intervention | Proposed |
| ADR-02 | Repository layout | Incremental boundaries, no wholesale moves | Proposed |
| ADR-03 | Frontend migration | Evaluate Vue/Nuxt typed components with a small compatibility pilot | Proposed |
| ADR-04 | Cloud database topology | PostgreSQL application schemas, SQLite self-host path; migration proof | Proposed |
| ADR-05 | Source and approval contracts | Shared evidence/action/approval models; preserve current rules | Proposed |
| ADR-06 | Product navigation and personas | Decision cockpit, progressive views, compatibility routes | Proposed |
| ADR-07 | Cloud service plans and legal seller | Retain €39/€149 hypotheses; confirm limits, tax and entity before live | Pending commercial approval |
| ADR-08 | Provider expansion | Local-first, no mandatory paid APIs; review actual access/terms | Preserve existing binding principle |
| ADR-09 | KPI targets and staffing | Confirm denominators, SLO feasibility, team capacity and roadmap sequencing | Proposed |

### 12.4 Initial implementation checklist

- [ ] Re-read latest `main`, PR states and workflow records; capture exact baseline.
- [ ] Execute read-only infrastructure diagnostics using authorized access; confirm endpoint results and memory/storage state.
- [ ] Review PR #157 and identify safe qualification path; do not assume past failed interventions completed.
- [ ] Consolidate the 11 open PR dispositions and branch hygiene manifest; protect unique unmerged work.
- [ ] Establish capability manifest, release evidence record and canonical documentation path.
- [ ] Reconcile report and GEO PRs; prioritize audit → report → project → first action user journey.
- [ ] Complete identity, billing and operational safety acceptance before commercialization.
- [ ] Create or reuse GitHub epics and tasks; schedule subsequent growth modules by dependency gates.

## 13. Source references and limitations

Primary repository evidence (baseline at audit date):

- [Repository](https://github.com/Geoking2104/GTM-Growth) and [baseline commit](https://github.com/Geoking2104/GTM-Growth/commit/68c625207c0bee0a8431fe55407c7df161529771)
- [README](https://github.com/Geoking2104/GTM-Growth/blob/68c625207c0bee0a8431fe55407c7df161529771/README.md), [package.json](https://github.com/Geoking2104/GTM-Growth/blob/68c625207c0bee0a8431fe55407c7df161529771/package.json), [skills catalogue](https://github.com/Geoking2104/GTM-Growth/blob/main/skills/README.md)
- [Capability register](https://github.com/Geoking2104/GTM-Growth/blob/main/docs/journey/CAPABILITIES.md) and [existing repository audit](https://github.com/Geoking2104/GTM-Growth/blob/main/docs/maintenance/REPOSITORY-AUDIT.md)
- [Local-first SEO roadmap](https://github.com/Geoking2104/GTM-Growth/blob/main/docs/product/OPEN-SOURCE-SEO-ROADMAP.md), [Technical SEO health](https://github.com/Geoking2104/GTM-Growth/blob/main/docs/technical/TECHNICAL-SEO-HEALTH.md), [Site Audit Pro](https://github.com/Geoking2104/GTM-Growth/blob/main/docs/technical/SITE-AUDIT-PRO.md)
- [Native AI tracker](https://github.com/Geoking2104/GTM-Growth/blob/main/docs/product/AI-TRACKER-NATIVE.md), [Campaign Studio](https://github.com/Geoking2104/GTM-Growth/blob/main/docs/product/CAMPAIGN-STUDIO.md), [Report Studio](https://github.com/Geoking2104/GTM-Growth/blob/main/docs/product/REPORT-STUDIO.md), [Agency Client Portal](https://github.com/Geoking2104/GTM-Growth/blob/main/docs/product/AGENCY-CLIENT-PORTAL.md)
- [Mollie go-live runbook](https://github.com/Geoking2104/GTM-Growth/blob/main/docs/billing/MOLLIE-SUBSCRIPTIONS-GO-LIVE.md) (historical specification; reconcile with current code)
- Exact workflow and PR evidence linked in Sections 2 and 5.

The source audit inspected the recursive file inventory, selected files and documentation, open PR metadata, CI/workflow history and selected diagnostic logs. It was not a complete line-by-line code/security review. No fresh suite, production deployment, authenticated browser acceptance, current customer telemetry, merchant verification or real-provider qualification was performed as part of this document. Live availability and the current deployed SHA remain unverified. Competitive comparisons are strategic reference points; current vendor feature and price claims need independent verification before marketing use. All proposed targets, relative phases, architectural changes, commercial scenarios and feature additions require review; qualitative maturity impressions from the prior audit are not treated as measured acceptance scores.

This specification is intended to become the consolidated development reference once accepted. It does not silently supersede binding existing contracts or authorize changes to source, infrastructure or external accounts.
