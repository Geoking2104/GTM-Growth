# Social Listening (G04.05)

Product specification of the social listening and performance analysis:
the fifth slice of the **G04 — Content and cross-channel activation**
group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G04.05 — Social listening and performance analysis from authorized
> exports/APIs; social content and campaign preparation.** Platform terms,
> account permissions, source freshness and review before publishing; no
> autonomous unsolicited contact.

## What it is

A **versioned listening workspace** (`social-listening-v1`) over the
tenant's authorized social accounts. Social content and campaign
preparation stay in the existing social module with their approval and
publication flow; what this slice adds is the **listening side**: declared
authorized sources, dated mention imports and explicit performance
analysis — observed facts only, never an invented metric.

## Authorized sources, platform terms, account permissions

A **listening source** is declared by the user: an id, a platform
(linkedin, x, instagram, facebook, tiktok, youtube), the account handle,
the declared permission level (owner, admin or export) and an **explicit
acceptation of the platform terms** — a source without it is never saved.
Sources are idempotent per id: saving again corrects in place, and no
connector is contacted from here.

## Dated mentions, source freshness

A **mention** is a dated observation imported from one source: an excerpt,
its author, an optional public URL and keyword, and the engagement metrics
the export actually carried — likes, comments, shares, views, each an
integer or absent (null, never an invented zero). A **future observation is
an explicit refusal**: a mention is dated by its source observation, never
by now. Imports arrive in bounded batches (1 to 200) and are
**all-or-nothing**: one invalid observation refuses the whole batch, never
a silent partial import; re-importing the same mention id corrects in
place, never duplicates. The **freshness** of each source stays explicit:
current within the versioned 45-day threshold, stale beyond it, unknown
when nothing was imported.

## Measured performance analysis

Over an explicit dated window (≤ 366 days), per authorized source: the
mention count is factual, and each engagement total **sums only what was
actually observed** — an unobserved metric stays null, never an invented
zero, and no rate, score or sentiment is ever computed. The summary
reports versioned counters only.

## No autonomous unsolicited contact

Nothing in this module posts, messages, follows or contacts anyone. No
outreach exists here, no publishing, no connector call: analysis is read
and write of the tenant's own declared observations, and every response
carries the versioned note stating it.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are `adminOnly`,
reads are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/social-listening/source-save` | Declare or correct an authorized listening source (terms explicitly accepted) |
| `/social-listening/source-list` | The sources with their mention counts and explicit freshness |
| `/social-listening/mention-import` | Import a bounded, all-or-nothing batch of dated mentions |
| `/social-listening/performance` | Measured aggregates per source over an explicit dated window |
| `/social-listening/summary` | Versioned counters: sources and mentions |

## Implementation

- `src/console/social-listening.ts` — pure, deterministic: fail-closed
  source and mention validation (platform terms strictly accepted, future
  observations refused, bounded integer metrics kept null when absent),
  batch validation, explicit freshness with the versioned threshold,
  windowed aggregates over observed values only, versioned counters. No
  storage, no network, no publishing, no contact.
- `src/console/social-listening-store.ts` — durable, tenant-scoped storage
  in the shared operations sqlite store: two bounded tables (100 sources,
  5000 mentions per tenant), idempotent per id.
- `src/console/social-listening-routes.ts` — the console routes over the
  tenant's sources and mentions; every response carries the versioned note.
- Tests: `tests/social-listening.test.ts` (pure validation, freshness,
  windowed aggregates), `tests/social-listening-routes.test.ts` (routes,
  idempotency, batch discipline, tenant isolation).

## What comes next (G04.06)

Digital PR and citation prospecting linked to CRM — evidence-backed
candidates, relevance and rationale, explicit confirmation, anti-spam
policy and revocation.
