# Journey Revenue (G05.05)

Product specification of currency-aware revenue analytics and the
attribution policy over the **G05 — Customer journey, CRM, commerce
and attribution** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G05.05 — Revenue analytics and attribution policy.** Currency-aware
> totals, refunds/cancellations, date windows, unassigned traffic and
> truncation explicit; GA4 join only if implemented and proven.

## What it is

A **versioned revenue report** (`journey-revenue-v1`) computed only
from the tenant's own authorized journey events (G05.01): purchase
totals **per currency, never summed across currencies**, explicit
declared refunds and cancellations, an explicit evaluation window, and
a declared attribution policy. Nothing is fetched, sent or published
from this module.

## Currency-aware totals

Every total is a per-currency row: purchases, gross, refunds,
cancellations and net in minor units. There is **no cross-currency
sum and no exchange-rate invention**: a currency with no purchase
says zero, never an estimate. An empty journey reports zeroed
structures, not unknowns.

## Refunds and cancellations

A refund or a cancellation is an **explicit declared adjustment over
one purchase event**: the currency must match, a refund never exceeds
the purchase amount, a cancellation reprises it exactly, and the sum
of the adjustments of one purchase never exceeds its amount. Adjustments
are idempotent per id (corrected in place) and really deletable.

## Date windows and truncation

The window (`from`, `to` ISO UTC) is **declared per report, never a
silent default**, and never future-dated. Purchases outside the window
are counted as out-of-window, not dropped. When the stored history
starts after the window start the report says the window **may be
truncated** and shows the oldest stored event. An adjustment whose
purchase is gone or out of the window is reported as **not applied**,
never silently subtracted or dropped.

## Attribution policy and unassigned traffic

The policy is declared by an administrator (idempotent per id) with
one of three explicit models:

| Model | Meaning |
|---|---|
| `purchase-source` | The source of the purchase event itself |
| `contact-first-source` | The first source observed for the contact key |
| `contact-last-source` | The last source observed strictly before the purchase |

The active policy is the latest declared one, or the exact id the
caller names — never an invented default. A purchase that cannot be
attributed (no contact key, no prior event, an out-of-scope source) is
**unassigned traffic, reported explicitly**, never guessed.

## GA4 join

**No GA4 join is performed here.** A join happens only when implemented
and proven; the report says `ga4Join.performed: false` so the absence
is explicit, never silently assumed.

## Console routes

| Route | Role |
|---|---|
| `/journey-revenue/policy-save` | Declare or correct an attribution policy (administrators) |
| `/journey-revenue/policy-list` | The tenant's policies |
| `/journey-revenue/adjustment-save` | Declare or correct a refund/cancellation over a purchase (administrators) |
| `/journey-revenue/adjustment-list` | The tenant's adjustments |
| `/journey-revenue/adjustment-delete` | Really delete an adjustment (administrators) |
| `/journey-revenue/report` | The live revenue report over an explicit window |

## Implementation

- `src/console/journey-revenue.ts` — pure, deterministic: fail-closed
  policy, adjustment and window validation (model whitelist, currency
  match, refund/cancellation bounds, aggregate bound, no future
  window), per-currency totals, attribution per the declared model with
  unassigned traffic explicit, and coverage (out-of-window purchases,
  non-applied adjustments, truncation, sources). No storage, no
  network, no sending, no GA4 join.
- `src/console/journey-revenue-store.ts` — durable, tenant-scoped
  storage in the shared operations sqlite store: two bounded tables
  (20 policies, 2000 adjustments per tenant), idempotent per id,
  deletable.
- `src/console/journey-revenue-routes.ts` — the console routes over
  the tenant's policies, adjustments and events; every response
  carries the versioned note.
- Tests: `tests/journey-revenue.test.ts` (pure validation, currency
  awareness, windows, truncation, attribution models, coverage),
  `tests/journey-revenue-routes.test.ts` (routes, idempotency,
  deletion, end-to-end report, tenant isolation).

## What comes next (G05.06)

Customer lifetime value, repeat purchase and retention analytics —
defined cohort and horizon, actual versus modeled value separated.
