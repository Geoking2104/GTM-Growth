# Open PR disposition register — T02.02

Disposition register for the **12 open pull requests** as of 2026-12-09, from
[`docs/product/GTM-GROWTH-MASTER-SPECIFICATION.md`](../product/GTM-GROWTH-MASTER-SPECIFICATION.md)
(T02.02 and the PR disposition table). Each PR needs a **documented disposition
against current main** before merge or closure; no silent feature loss, no blind
merge. Proposed dispositions are pre-filled from the specification and posted as
a comment on each PR; the owner confirms or corrects them before action.

Status legend: `proposed` (awaiting owner decision), `accepted`, `superseded`,
`merged`, `closed`.

| PR | Subject | Proposed disposition | Status |
| --- | --- | --- | --- |
| [#160](https://github.com/Geoking2104/GTM-Growth/pull/160) | P0: continuous external availability monitoring | Qualify under T01.07 (uptime/readiness probes) tracked by #159; verify probe set covers EN/FR, API, identity, report access and forum before merge | **closed (superseded)** 2026-12-09 — requirements extracted into #165 |
| [#157](https://github.com/Geoking2104/GTM-Growth/pull/157) | Bound shared VPS memory and audit concurrency | Qualify as T01.03: rebase on current main, CI, representative concurrent workload and OOM tests; no merge/deploy until guarded acceptance | **accepted** — branch refreshed on main, CI qualification in progress |
| [#149](https://github.com/Geoking2104/GTM-Growth/pull/149) | MCP tool geo_report_pdf (client-ready GEO PDF) | Reuse the canonical report renderer (U04.01 single immutable snapshot); do not land a second rendering path | **accepted** — branch refreshed; OOM/workload gate remains |
| [#148](https://github.com/Geoking2104/GTM-Growth/pull/148) | Clarify the production release workflow | Reconcile with merged #155 and the single authoritative OVH release workflow (T01.05); close as superseded if fully covered | **accepted** — merge conflict with main; rebase/re-implement under U04 (#166) |
| [#146](https://github.com/Geoking2104/GTM-Growth/pull/146) | GEO : règle de titre partagée 20-60, preuve R02, critères B0 | Compare against the current engine and deterministic controls; extract regression tests (G02.01); merge only what still applies | **accepted** — branch refreshed; regression-test extraction next |
| [#145](https://github.com/Geoking2104/GTM-Growth/pull/145) | Rapport 360° : synthèse exécutive, chantiers, double jauge, export imprimable | Consolidate into U04 (executive first page, grouped workstreams); reconcile with #143 and merged #152 | **closed (superseded)** 2026-12-09 — release workflow merged via #155; branch conflicts with main |
| [#143](https://github.com/Geoking2104/GTM-Growth/pull/143) | Rapports d'audit FR/EN, cadre GEO unifié et espace client | Reconcile with #145 and merged #152 under U04; extract still-uncovered client-portal requirements into the U03/U04 tracking issue | **accepted** — merge conflict with main; port onto the current report pipeline (#166) |
| [#140](https://github.com/Geoking2104/GTM-Growth/pull/140) | Billing agreements, reconciliation and legal documentation | Qualify as C01: reconcile with the current usage-ledger implementation, no duplicate payment logic (C01.01) | **accepted** — merge conflict with main; rebase required (#166) |
| [#135](https://github.com/Geoking2104/GTM-Growth/pull/135) | Guide upgrade VPS OVH 8 Go + checklist déploiement forum | Refresh against the verified host state (T01.04 headroom target ≥ 1.5 GiB); then merge as docs | **accepted** — branch refreshed; usage-ledger reconciliation next (#167) |
| [#45](https://github.com/Geoking2104/GTM-Growth/pull/45) | Contextual customer journey | Extract uncovered requirements into U01/U02 or supersede by the current journey implementation; do not merge a stale branch blindly | **accepted** — branch refreshed; host-state verification pending (#159) |
| [#25](https://github.com/Geoking2104/GTM-Growth/pull/25) | Manual read-only VPS diagnostics | Reconcile with the current workflow and access rules (T01.01); supersede if #158 checks cover it | **accepted** — kept open: main covers log reading only; host-level read-only diagnostics serve T01.01/T01.02; branch refreshed |
| [#1](https://github.com/Geoking2104/GTM-Growth/pull/1) | Codex/nontechnical onboarding | Extract uncovered requirements into U01 (progressive onboarding); supersede the branch | **closed (superseded)** 2026-12-09 — requirements extracted into #165; journey implemented via #161 |

## Already merged (for reference)

| PR | Outcome |
| --- | --- |
| #161 | Audit → account conversion (U01.03/U01.04 handoff), squash-merged 2026-12-09 |
| #158 | P0 fail-closed production availability checks, merged |
| #152 | Technical SEO health, merged (referenced by #145/#143) |
| #155 | Production workflow, merged (referenced by #148) |

## Rules

1. A disposition is only **accepted** once verified against current main
   (rebase or diff review) and the applicable tracking issue.
2. Merging a PR never authorizes deployment; the production release gate
   (spec §9.4) applies separately.
3. Closing as superseded requires the replacement to be identified and linked.
