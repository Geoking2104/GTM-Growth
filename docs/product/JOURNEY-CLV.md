# Journey CLV (G05.06)

Product specification of customer lifetime value, repeat purchase and
retention analytics over the **G05 — Customer journey, CRM, commerce
and attribution** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G05.06 — Customer lifetime value, repeat purchase and retention
> analytics.** Defined cohort and horizon, actual versus modeled value
> separated; missing data remains unknown.

## What it is

A **versioned CLV report** (`journey-clv-v1`) computed only from the
tenant's own authorized journey events (G05.01). A cohort is an explicit
declared list of contact keys with an explicit horizon in days — never
an inferred cohort and never a silent default. The value actually
observed and the value modeled to the horizon are **two separate
fields**, never merged and never confused, and missing data stays
unknown rather than becoming zero. Nothing is fetched, sent or
published from this module.

## Declared cohort and horizon

A cohort is declared by an administrator (idempotent per id, corrected
in place, really deletable) with:

- an explicit `id` and `label`;
- an explicit `horizonDays` (1 to 3650);
- an explicit list of `contactKeys` (1 to 500, deduplicated, sorted).

There is **no default cohort and no default horizon**: the report names
the cohort it evaluates, and a deleted cohort is evaluated nowhere.

## Actual versus modeled value

For each contact of the cohort:

- **Actual value** is the net purchase value observed once the horizon
  has fully elapsed. Before that, it stays **unknown**, never a partial
  guess.
- **Modeled value** is a separate projection to the full horizon from
  the observed purchase rate (`observed-rate-extrapolation`). With no
  observed purchase, or no elapsed day, it stays **unknown**, never
  zero.

The two values are reported in two different structures
(`actual` and `modeled`), each with its own coverage counters, and are
never added together into a single number.

## Repeat purchase and retention

On the same cohort and the same horizon:

- **repeat purchase** counts the contacts with more than one purchase
  and the number of repeat purchases;
- **retention** counts the contacts observed again after their first
  event inside the horizon.

Both are reported explicitly, with the horizon always shown.

## Missing data remains unknown

- a contact key with no stored event stays unknown, not zero;
- a horizon that has not yet elapsed keeps the actual value unknown;
- a purchase without its amount is unknown value, never zero;
- the report always shows the sources and the coverage (events with and
  without a contact key, purchases without an amount).

## Console routes

| Route | Role |
|---|---|
| `/journey-clv/cohort-save` | Declare or correct a cohort and its horizon (administrators) |
| `/journey-clv/cohort-list` | The tenant's cohorts |
| `/journey-clv/cohort-delete` | Really delete a cohort (administrators) |
| `/journey-clv/report` | The live CLV report over a named cohort |

## Implementation

- `src/console/journey-clv.ts` — pure, deterministic: fail-closed
  cohort and horizon validation, per-contact actual and modeled values
  kept separate, repeat purchase and retention on the declared cohort,
  and coverage with unknowns explicit. No storage, no network, no
  sending.
- `src/console/journey-clv-store.ts` — durable, tenant-scoped storage
  in the shared operations sqlite store: one bounded table (100
  cohorts per tenant), idempotent per id, deletable.
- `src/console/journey-clv-routes.ts` — the console routes over the
  tenant's cohorts and events; every response carries the versioned
  note.
- Tests: `tests/journey-clv.test.ts` (pure validation, separation of
  actual and modeled, repeat purchase, retention, currencies,
  unknowns), `tests/journey-clv-routes.test.ts` (routes, idempotency,
  deletion, end-to-end report, tenant isolation).

## What comes next (G05.07)

Lifecycle campaign drafts and supervised execution through authorized
adapters — consent, unsubscribe and suppression controls, test-mode
first, no autonomous bulk outreach.
