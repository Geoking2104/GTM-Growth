# Journey Events (G05.01)

Product specification of the shared journey event schema: the first
slice of the **G05 — Customer journey, CRM, commerce and attribution**
group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G05.01 — Shared event schema for acquisition, landing, content,
> form, call, purchase and retention events.** Authorized event source,
> consent reference, deduplication and source timestamp; no unrelated
> cross-site tracking.

## What it is

A **versioned event schema** (`journey-events-v1`) for the customer
journey: acquisition, landing, content, form, call, purchase and
retention events, each coming from a **declared authorized source**,
each carrying an **explicit consent reference**, each **dated by its
source** (a future timestamp is an explicit refusal), with
**deduplication that reports, never merges**. Nothing is ever fetched,
sent or published from this module.

## Authorized event sources

A source is declared by an administrator: an id, a channel (web, form,
call, ecommerce, crm or import), a label and an optional note —
idempotent per id, never a connector call. An event always names the
source it came from: an event is refused when its declared source does
not match.

## Consent reference, source timestamp

Every event carries a **required consent reference** (an event without
it is never recorded) and an **optional declared contact key** — an
absent identity stays absent, never an invented one. The event's page,
when present, is a public HTTP(S) URL **owned by the tenant's own
site**: a foreign or credentials-carrying URL is an explicit refusal,
so no unrelated cross-site tracking exists here. The source timestamp
is ISO UTC and **never in the future**: an event is dated by its
source, never by now.

## Amounts are purchase facts only

The amount is only ever carried by a purchase event: a 3-letter
currency (ex. EUR) and a non-negative integer in minor units — never
an invented value, never on another kind of event.

## Deduplication, batches

Imports arrive in bounded batches (1 to 200), validated
**all-or-nothing**: one invalid event refuses the whole batch, and a
duplicate deduplication key inside one batch is a client error. Across
imports, the same event id corrects in place, and the same
(source, dedup key) pair is **reported as a duplicate, never merged**.
The summary reports versioned counters per kind — every kind always
present, an empty journey says zero, never a rate.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are
`adminOnly`, reads are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/journey-events/source-save` | Declare or correct an authorized event source |
| `/journey-events/source-list` | The sources with their event counts |
| `/journey-events/event-import` | Import a bounded, all-or-nothing batch of dated events |
| `/journey-events/list` | The tenant's events, optionally filtered by kind |
| `/journey-events/summary` | Versioned counters per event kind |

## Implementation

- `src/console/journey-events.ts` — pure, deterministic: fail-closed
  source and event validation (authorized channel, consent reference
  required, public tenant-owned pages, future timestamps refused,
  purchase-only amounts in minor units), batch validation with
  intra-batch deduplication, versioned per-kind counters. No storage,
  no network, no sending.
- `src/console/journey-events-store.ts` — durable, tenant-scoped
  storage in the shared operations sqlite store: two bounded tables
  (100 sources, 20000 events per tenant), idempotent per id.
- `src/console/journey-events-routes.ts` — the console routes over the
  tenant's sources and events; every response carries the versioned
  note.
- Tests: `tests/journey-events.test.ts` (pure validation, dedup,
  determinism), `tests/journey-events-routes.test.ts` (routes,
  idempotency, duplicate reporting, tenant isolation).

## What comes next (G05.02)

Session/contact timeline and lawful identity resolution — anonymous
stays anonymous absent a documented basis, identity conflicts and
erasure tested.
