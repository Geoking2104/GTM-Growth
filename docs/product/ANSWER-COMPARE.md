# Answer Comparisons (G03.05)

Product specification of the answer comparisons: the fifth slice of the
**G03 — AI visibility and citation intelligence** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G03.05 — Market, language, engine and matched-period comparisons.** Do
> not pool incompatible cohorts or imply globally representative AI search.

## What it is

A **versioned comparison engine** (`answer-compare-v1`), computed on demand
from the tenant's stored datasets. It compares two **measured segments**
across the four axes the spec names — market, language, engine and matched
periods — and every metric value is the versioned G03.03 definition
(`answer-metrics-v1` under the `answer-judge-v1` judge) with its explicit
numerator and denominator. Nothing is re-derived, nothing is invented.

A **segment** is an exact measurement context — engine, mode, language and
market, each an exact value or explicitly unspecified — over an explicit UTC
day window (1 to 366 days, `to` inclusive). An observation joins a segment
only on **strict equality** on all four dimensions: a specified dimension
never pools an unspecified one, and the unspecified bucket is its own,
honestly labeled segment.

## Matched-comparison discipline

The two sides differ on the **declared axis only**; every violation is an
explicit, ordered refusal — incompatible cohorts are never pooled anyway.

| Comparison | Axis (must differ) | Held equal | Windows |
|---|---|---|---|
| `market` | market (two declared markets) | engine, mode, language | identical |
| `language` | language (two declared languages) | engine, mode, market | identical |
| `engine` | engine (two declared engines) | mode, language, market | identical |
| `period` | none — one identical context | engine, mode, language, market | equal length, sequential, non-overlapping |

Refusals, in order: undeclared or identical axis; non-appariés held
dimensions; unmatched windows (identical for axis comparisons; equal length
and forward chronology for period comparisons); **different brand panels**
(the same panel signature across every contributing dataset — share of
voice is panel-relative); a brand absent from the panel; an empty segment on
either side (never an implied zero). A small sample stays what it is: each
side carries the versioned G03.03 **sample-confidence** level.

Deltas within `1e-9` are reported as `flat`, never a fake direction, and
`delta` is null whenever either denominator is zero.

## What these results never mean

The comparison describes **the measured segments only** — the exact
contexts, windows and panels requested. It never pools what was not
measured together, and it never implies a **globally representative AI
search**: an unmeasured market, language or engine is absent, not average.
This note ships with every route response.

## Console routes

All routes are tenant-scoped (`needsUrl: false`), read-only (no
`adminOnly`): comparisons are computed views, nothing is persisted.

| Route | Effect |
|---|---|
| `/answer-compare/contexts` | The honest inventory of observed measurement contexts (counts, first/last observation timestamps), deduplicated by observation id — the UI builds valid segments from this, never guesses one |
| `/answer-compare/compare` | One matched comparison: `{ kind, metric, brand, base, target }` with each side `{ engine?, mode?, language?, market?, from, to }` |

Metrics: `mentionRate`, `citationRate`, `shareOfVoice`,
`recommendationProminence`, `sentiment` (net sentiment with its explicit
numerator and denominator).

## Implementation

- `src/console/answer-compare.ts` — pure, deterministic: fail-closed
  segment-context and window parsing (market ISO two-letter, language
  BCP-47, mode among the four measurement modes), the observed-context
  inventory, strict segment resolution with observation-id dedup, and the
  ordered matched-comparison refusals. No storage, no network.
- `src/console/answer-compare-routes.ts` — the console routes over the
  tenant's stored datasets; every response carries the versioned note.
- Tests: `tests/answer-compare.test.ts` (pure helpers, exact metric values),
  `tests/answer-compare-routes.test.ts` (routes, refusals and tenant
  isolation).

## What comes next (G03.06)

Brand factual accuracy review and product-grounded content opportunity —
measuring whether what engines say about the brand is factually right, and
where product-grounded content could make it righter. This slice
deliberately ships comparisons only: no accuracy judgment is enabled here.
