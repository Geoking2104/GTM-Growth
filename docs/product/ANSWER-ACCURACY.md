# Brand Factual Accuracy (G03.06)

Product specification of the brand factual accuracy review: the sixth slice
of the **G03 — AI visibility and citation intelligence** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G03.06 — Brand factual accuracy review and product-grounded content
> opportunity.** Compare claims with confirmed product facts; false
> positives can be corrected; editorial brief requires approval.

## What it is

A **versioned review workflow** (`answer-accuracy-v1`) over what measured
answers say about a brand, compared only with the tenant's own **confirmed
product facts**. A fact is declared and confirmed by the user — a slug id, a
brand, a bounded fact text (10 to 500 characters) and its **public product
source URL** — never inferred, never invented. A **claim** is a verbatim
brand-mention sentence, extracted deterministically under the versioned
G03.03 judge (`answer-judge-v1`), per measurement origin (engine, mode):
a claim is exactly a mention the judge counts, nothing else.

The user reviews each claim as `consistent`, `contradicted` or
`unverifiable` against named confirmed facts: the first two verdicts name
at least one fact, an `unverifiable` verdict names none — there is nothing
confirmed to compare with. A review is **idempotent per claim key**, so a
false positive can always be corrected, and the corrected review replaces
the old one, never duplicates it.

## Accuracy metrics and opportunities

Accuracy is computed **per measurement origin** — never pooled — and every
number is explicit: `consistent / (consistent + contradicted)` with its
numerator and denominator. An empty sample is an explicit `null`, never a
zero; `unverifiable` reviews never inflate the denominator, and unreviewed
claims never count as accurate.

Content opportunities are **evidence-backed only**:

| Type | Evidence |
|---|---|
| `contradicted-claim` | a claim the user reviewed as contradicted, with its verbatim sentence, prompt and origin — a claim no longer measurable yields nothing |
| `unrepresented-fact` | a confirmed fact neither referenced by a consistent review nor lexically observed in any measured claim, with its `measuredClaims` count — an honest absence of measurement, never a proof of absence |

Candidate facts are suggested by **lexical overlap only**, within the
claim's brand — a labeled suggestion to help the review, never a verdict.

## Editorial briefs

An editorial brief exists **only as a draft** until an explicit approval
decides it. A draft is fail-closed and evidence-gated: a
`contradicted-claim` brief must reference claims currently contradicted in
the live opportunities; an `unrepresented-fact` brief must reference facts
currently unrepresented. The brief keeps the **verbatim claims and
confirmed facts** it was built from. A decided brief (approved or rejected)
can never be re-decided or overwritten — create a new one — and deleting a
fact referenced by a review or a brief is refused: the evidence chain
stays intact.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are
`adminOnly`, reads are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/answer-accuracy/fact-save` | Declare or correct a confirmed product fact (idempotent per id) |
| `/answer-accuracy/fact-list` | List the tenant's confirmed facts, optionally per brand |
| `/answer-accuracy/fact-delete` | Delete a fact — refused while a review or brief references it |
| `/answer-accuracy/claims` | Verbatim claims of a dataset (per brand, engine, mode), each with candidate facts and its current review |
| `/answer-accuracy/review-save` | Save or correct a claim review (idempotent per claim key) |
| `/answer-accuracy/metrics` | Per-origin versioned accuracy metrics with explicit numerators and denominators |
| `/answer-accuracy/opportunities` | Evidence-backed opportunities only: contradicted claims and unrepresented facts |
| `/answer-accuracy/brief-draft` | Create or re-draft an editorial brief, gated on live evidence |
| `/answer-accuracy/brief-approve` | Explicitly approve a draft — the only transition to `approved` |
| `/answer-accuracy/brief-reject` | Explicitly reject a draft |
| `/answer-accuracy/brief-list` | List briefs, optionally per brand and status |

## Implementation

- `src/console/answer-accuracy.ts` — pure, deterministic: fail-closed fact,
  review and brief validation, judge-parity claim extraction, per-origin
  metrics, lexical candidate facts, evidence-backed opportunities. No
  storage, no network.
- `src/console/answer-accuracy-store.ts` — durable, tenant-scoped storage in
  the shared operations sqlite store: bounded retention (200 facts, 500
  reviews, 100 briefs per tenant), idempotent upserts, decided-brief and
  referenced-fact protection.
- `src/console/answer-accuracy-routes.ts` — the console routes over the
  tenant's stored datasets and facts; every response carries the versioned
  note.
- Tests: `tests/answer-accuracy.test.ts` (pure helpers, exact metric
  values), `tests/answer-accuracy-routes.test.ts` (routes, evidence gates,
  approval flow and tenant isolation).

## What comes next (G03.07)

Authorized crawler-log monitoring and editorial impact timeline — observing
crawler activity on published content and reading the measured impact of
approved briefs over time, from authorized logs only.
