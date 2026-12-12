# Answer History (G03.03)

Product specification of the answer history: the third slice of the
**G03 — AI visibility and citation intelligence** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G03.03 — Answer history with mention rate, citation rate, share of
> voice, recommendation prominence and sentiment.** Versioned metric
> definitions, denominators, judge version and sample confidence;
> engine/API/consumer origin distinct.

## What it is

A durable, tenant-scoped history of **versioned answer metrics**, recorded
per dataset, per origin and per brand. Every entry names the metric
definitions version (`answer-metrics-v1`) and the local judge version
(`answer-judge-v1`), and every metric carries its **explicit numerator and
denominator** — never a bare percentage, never a guessed zero.

| Metric | Definition | Denominator |
|---|---|---|
| Mention rate | Responses mentioning the brand / responses in the sample | responses |
| Citation rate | Citation-backed mentions / mentions | mentioning responses |
| Share of voice | Brand mention pairs / all mention pairs across the panel | all (response × brand) mention pairs |
| Recommendation prominence | Mean earliness of the brand's first occurrence (1 = answer start) | mentioning responses |
| Sentiment | positive / negative / mixed / unknown counts and a net score | mentioning responses |

A value is `null` when its denominator is zero: an empty sample is reported
as such, never as a zero rate.

## The judge

`answer-judge-v1` is a **deterministic local judge**: the same dataset
always yields the same metrics. It mirrors the G01 lexical heuristic,
versioned explicitly — sentence split, alias patterns with strict word
boundaries, polarity word lists, ambiguous ("pas", "never"…) and
multi-brand sentences skipped for sentiment. A mention is **citation-backed
only when a citation span covers the brand's first occurrence**; a bare URL
list without positional spans is never assumed to back anything. The judge
is a local, unvalidated heuristic: no model call, no network, no invented
metric — and every entry says so.

## Sample confidence

Confidence is versioned with the metrics: **insufficient** (nothing
measured), **low** (< 10 responses), **medium** (10–29), **high** (≥ 30).
A three-answer cohort run stays a low-confidence sample and is reported as
such — small samples are never dressed up as certainty.

## Origins stay distinct

Metrics are computed **per measurement origin** — `(engine, mode)` from the
response measurement context (`api`, `consumer`, `tracker`, `manual`; null
for legacy imports). An engine's API answers are never pooled with another
engine's, with consumer-mode answers, or with measurement-less imports: one
history entry per (dataset, origin, brand), and the trend endpoint refuses
to mix origins, stating the refusal instead of implying a flat trend.

## Recording

- **Cohort runs (G03.02)** record their history as part of publication: the
  entries keep the **stable cohort metadata snapshot** (cohort id and name,
  offer, locale, intent, objective), so later matched-period comparisons
  (G03.05) never re-derive anything.
- **Any dataset** (imports included) can be recorded through the console
  route; recording is **idempotent** — the same dataset, origin and brand
  always update the same entry, never a duplicate.
- Retention is bounded per tenant (200 entries, most recent kept).

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are `adminOnly`.

| Route | Kind | Effect |
|---|---|---|
| `/answer-history/record` | write | Records (or re-records) one dataset's entries |
| `/answer-history/list` | read | Entries, filtered exactly by brand, engine or mode |
| `/answer-history/get` | read | One dataset's entries |
| `/answer-history/trend` | read | Same-origin trend with explicit deltas and refusals |

## Implementation

- `src/console/answer-metrics.ts` — pure, deterministic helpers: the
  versioned judge, the metric definitions with explicit denominators, sample
  confidence, origin grouping, history entries and the same-origin trend.
  No storage, no network.
- `src/console/answer-history-store.ts` — durable sqlite storage in the
  shared operations store, bounded retention per tenant.
- `src/console/answer-history.ts` — recording (idempotent) and the console
  routes; the G03.02 runner records history at publication time.
- Tests: `tests/answer-metrics.test.ts` (pure judge and metrics),
  `tests/answer-history.test.ts` (store, routes, cohort-run hook and tenant
  isolation).

## What comes next (G03.04)

Citation-source and gap graph; citation gain/loss and source quality
review — the actual cited URL and timestamp retained, own/competitor and
third-party sources classified without invented citations. The history
deliberately ships alone: metrics exist and are versioned, and no citation
graph is enabled by this slice.
