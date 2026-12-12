# Citation Graph (G03.04)

Product specification of the citation graph: the fourth slice of the
**G03 — AI visibility and citation intelligence** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G03.04 — Citation-source and gap graph; citation gain/loss and source
> quality review.** Actual cited URL and timestamp retained; classify own,
> competitor and third-party sources without invented citations.

## What it is

A **versioned citation graph** (`citation-graph-v1`), computed on demand
from stored datasets. Every node is a cited **host** with the **actual cited
URLs** (a bounded distinct sample, with `urlsTotal` keeping the honest
count), the citation count and the **first/last observation timestamps**.
Only what engines actually cited is retained: nothing is invented, ever.

| Classification | Where it comes from | Can it be declared in a review? |
|---|---|---|
| own | The tenant's declared domains, incl. subdomains — structural | No, refused |
| competitor | An explicit user review — never an inference | Yes |
| third-party | Everything else | No (default) |

A **quality label** (`authoritative`, `mixed`, `low-quality`) exists only
when a user reviewed the host; an unreviewed source carries `null`, never a
guessed quality.

## Gaps, not invented citations

A brand mention without a **covering citation span** is reported as a
**gap** — the observation, its prompt and timestamp — and never backed by an
invented citation. The mention judge is the versioned G03.03 judge
(`answer-judge-v1`), so a gap here is exactly a citation-less mention there.
Gaps are computed only when a brand is requested, bounded at 50 reported
gaps with the honest `gapsTotal`.

## Origins stay distinct

One inventory **per measurement origin** — `(engine, mode)`, never pooled —
exactly like the G03.03 history. An engine filter narrows to one origin; a
filter matching nothing returns an empty graph, not a mixed one. Each
inventory carries the dataset's **brand-panel signature**, and bounded
output stays honest: at most 100 hosts per inventory with `hostsTotal` and
`truncated` telling the truth.

## Citation gain/loss

`/citation-graph/gain-loss` compares two datasets under strict
**matched-comparison discipline**, stating every refusal instead of
pooling anyway:

- **same brand panel** (same signature) — different panels are refused;
- **forward chronology** — a reversed order is refused;
- **one origin each** — several origins without an explicit engine/mode
  filter are refused; different origins are never pooled;
- **no observation for the requested origin** — refused, nothing to compare.

Gained and lost citations are the **exact URL sets** of the matching origin
on each side (not the bounded node samples), each with its host and
classification, sorted deterministically.

## Source reviews

A review declares, for one host: a **competitor classification**, a
**quality label** and/or a **note** (≤ 500 chars) — at least one, never an
empty gesture, and the `own` classification is refused (it is structural:
tenant domains at graph time). Reviews are tenant-scoped, idempotent per
host (the same host updates in place), bounded at 500 kept per tenant, and
an ISO review timestamp is always stored.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are `adminOnly`.

| Route | Kind | Effect |
|---|---|---|
| `/citation-graph/build` | read | Inventories (one per origin) for one dataset |
| `/citation-graph/gain-loss` | read | Matched-comparison gain/loss between two datasets |
| `/citation-review/save` | write | Upsert one host's review (idempotent) |
| `/citation-review/list` | read | The tenant's reviews |
| `/citation-review/delete` | write | Delete one host's review |

## Implementation

- `src/console/citation-graph.ts` — pure, deterministic helpers: host
  normalization, structural classification, fail-closed review validation,
  per-origin inventories with gaps via the G03.03 judge, the brand-panel
  signature and the gain/loss discipline. No storage, no network.
- `src/console/source-review-store.ts` — durable sqlite storage in the
  shared operations store, idempotent per host, bounded retention.
- `src/console/citation-insights.ts` — the console routes; own hosts come
  from the tenant's declared domains, reviews from the store.
- Tests: `tests/citation-graph.test.ts` (pure helpers),
  `tests/citation-insights.test.ts` (routes, reviews and tenant isolation).

## What comes next (G03.05)

Market, language, engine and matched-period comparisons — incompatible
cohorts are never pooled and no comparison implies a globally representative
AI search. The graph deliberately ships alone: sources are classified and
reviewed, and no cross-market comparison is enabled by this slice.
