# Journey Segments (G05.04)

Product specification of the explicit segment rules: lead
qualification, lifecycle segments, pipeline stages and customer cohorts
over the **G05 — Customer journey, CRM, commerce and attribution**
group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G05.04 — Lead qualification, lifecycle segments, pipeline and
> customer cohorts.** Explicit rules and user-editable segments; not
> inferred sensitive traits; source and coverage shown.

## What it is

A **versioned rule registry** (`journey-segments-v1`): every segment
rule is **explicit and user-editable** — declared by an administrator,
corrected in place, deletable — and evaluation reads only the tenant's
own authorized journey events (G05.01) and explicit identity links
(G05.02). Nothing is fetched, sent or published from this module.

## Explicit, user-editable rules

A rule is an id, a family (qualification, lifecycle, pipeline or
cohort), a label, an **explicit basis** (what the rule means, in
words), at least one condition and an optional note. Saving is
idempotent per id, so a rule is corrected in place; deleting is real,
and a deleted rule evaluates nowhere, immediately. All conditions must
hold (an explicit AND, never a hidden or), and the report lists rules
in id order, so it never depends on storage retrieval order.

## No inferred sensitive traits

The condition whitelist is **closed over observed facts only**:

| Condition | Meaning |
|---|---|
| `kindCount` | At least N events of one observed kind |
| `purchaseTotal` | Purchase totals in one currency reach a threshold (never summed across currencies, never converted) |
| `resolvedIdentity` | The contact key is bound to a contact by an active identity link |
| `anonymousContact` | The contact key has no active identity link |
| `lastSeenWithinDays` | Last sighting within a recency window |
| `firstSeenWithinDays` | First sighting within a window |

There is deliberately no condition on a demographic, an interest or
any other inferred trait — an unknown condition type is an explicit
refusal, never a silent default. An anonymous contact stays anonymous
(a `resolvedIdentity` requirement is never satisfied without a link),
and an **identity conflict is never merged**: it satisfies neither the
resolved nor the anonymous condition.

## Lifecycle, pipeline, cohorts

Every matching rule lists its members. A contact gets **at most one
lifecycle stage and one pipeline stage**: the latest declared matching
rule of each family wins, and `null` when none matches — no invented
stage. Cohort rules group contacts the same way (for example everyone
first seen within a window), with the same explicit conditions.

## Source and coverage shown

Every evaluation reports what fed it: the **sources** (with labels and
event counts), the total events, how many carried a contact key and how
many **without a contact key** could not be evaluated. An event without
a contact key is counted in coverage, never silently dropped and never
assigned to a segment.

## Console routes

| Route | Role |
|---|---|
| `/journey-segments/rule-save` | Declare or correct a segment rule (administrators) |
| `/journey-segments/rule-list` | The tenant's rules |
| `/journey-segments/rule-delete` | Really delete a rule (administrators) |
| `/journey-segments/evaluate` | The live segment report: members, stages, sources, coverage |

## Implementation

- `src/console/journey-segments.ts` — pure, deterministic: fail-closed
  rule validation (closed condition whitelist, explicit basis
  required), per-contact observed stats (identity resolution, per-kind
  counts, per-currency purchase totals, first/last sighting), condition
  evaluation, and the report (members per rule, one lifecycle and one
  pipeline stage at most, sources and coverage). No storage, no
  network, no sending.
- `src/console/journey-segments-store.ts` — durable, tenant-scoped
  storage in the shared operations sqlite store: one bounded table
  (100 rules per tenant), idempotent per id, deletable.
- `src/console/journey-segments-routes.ts` — the console routes over
  the tenant's rules and the live evaluation of its own events,
  sources and identity links; every response carries the versioned
  note.
- Tests: `tests/journey-segments.test.ts` (pure validation, closed
  whitelist, stats, conflicts, determinism, coverage),
  `tests/journey-segments-routes.test.ts` (routes, idempotency,
  deletion, end-to-end evaluation, tenant isolation).

## What comes next (G05.05)

Revenue analytics and attribution policy — currency-aware totals,
refunds and cancellations, explicit unassigned traffic.
