# Crawler Impact (G03.07)

Product specification of the authorized crawler-log monitoring and editorial
impact timeline: the seventh slice of the **G03 — AI visibility and citation
intelligence** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G03.07 — Authorized crawler-log monitoring and editorial impact
> timeline.** Bot identity evidence, date and access scope; compare
> post-publication observations without causal overclaim.

## What it is

A **versioned monitoring and comparison workflow** (`crawler-impact-v1`)
over first-party evidence only. Nothing crawls on its own here: the tenant
imports excerpts of its **own authorized server logs**, and every entry
keeps its bot identity evidence complete — the **verbatim user-agent
string**, a user-declared bot label, the access date and the accessed URL.
An access is an observed access, never a proof of indexing.

## Observed crawler activity

Per declared bot, over an explicit UTC day window (inclusive both ends):
access counts, distinct URLs, active days and first/last access. Entries
are idempotent per exact evidence tuple — re-importing the same authorized
log line never duplicates the access. No rate is invented, and a bot absent
from the window is simply absent.

## The editorial impact timeline

A **publication event** is declared by the user: a slug id, a brand, the
target URL, the publication timestamp and an optional note — optionally
linked to an **approved G03.06 brief** (a draft or unknown brief never
anchors a publication). The timeline then compares the measured answer
observations **before and after** the publication:

- two explicit, **equal-length, non-overlapping** UTC day windows (the
  before window ends the day before the publication day; the after window
  starts on the publication day, 1 to 366 days each);
- one measurement origin per timeline (engine, mode) — never pooled;
- each side carries the versioned G03.03 metric definitions
  (`answer-metrics-v1` under the `answer-judge-v1` judge) with their
  explicit numerators and denominators, plus its sample confidence;
- the reported **difference** is a measured difference between two windows,
  with an explicit direction (`up`, `down`, `flat`) or null — **never a
  causal claim**: the publication is not asserted to have caused anything.

Refusals, explicit and ordered: an invalid window, a brand absent from the
dataset, or **an empty side** — no measured observation before or after the
publication within the declared window is a refusal, never an implied zero.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are `adminOnly`,
reads are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/crawler-impact/log-import` | Import a bounded batch of authorized log lines (idempotent per evidence tuple) |
| `/crawler-impact/activity` | Observed activity per declared bot over an explicit day window |
| `/crawler-impact/publication-save` | Declare or correct a publication event, linked only to an approved brief |
| `/crawler-impact/publication-list` | List publications, optionally per brand |
| `/crawler-impact/publication-delete` | Delete a publication declaration |
| `/crawler-impact/timeline` | The measured before/after comparison around a publication, without causal overclaim |

## Implementation

- `src/console/crawler-impact.ts` — pure, deterministic: fail-closed log
  entry and publication validation, evidence-tuple dedup keys, per-bot
  activity aggregates, and the impact timeline over equal-length windows
  with versioned per-side metrics and a measured-only difference. No
  storage, no network, no crawling.
- `src/console/crawler-impact-store.ts` — durable, tenant-scoped storage in
  the shared operations sqlite store: bounded retention (5000 log entries,
  100 publications per tenant), idempotent inserts.
- `src/console/crawler-impact-routes.ts` — the console routes over the
  tenant's stored logs, publications and datasets; every response carries
  the versioned note.
- Tests: `tests/crawler-impact.test.ts` (pure helpers, exact metric
  values and refusals), `tests/crawler-impact-routes.test.ts` (routes,
  idempotency, brief-link discipline, tenant isolation).

## What comes next (G04.01)

Editorial inventory and lifecycle — gap → brief → draft → review →
publication → verification → refresh, with all stages linked to evidence,
product facts, target pages, action and owner.
