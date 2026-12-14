# Journey Adapters (G05.03)

Product specification of the journey connector adapters: the third slice
of the **G05 — Customer journey, CRM, commerce and attribution** group in
the [GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G05.03 — Qualify Shopify and PrestaShop; add WooCommerce, HubSpot and
> Pipedrive adapters sequentially.** Real authorized sandbox or consenting
> pilot; pagination, idempotency, rate limits, retries, mapping, revocation
> and deletion.

## What it is

A **versioned adapter registry** (`journey-adapters-v1`): five declared
read contracts — **Shopify, PrestaShop, WooCommerce** (commerce) and
**HubSpot, Pipedrive** (CRM) — each with its pagination model, page size,
scopes, read operations, internal call budget, retry bound and an
**explicit record mapping** into the
[G05.01 journey event schema](JOURNEY-EVENTS.md). This module performs
**no network I/O at all**: a connector worker reads the provider and
presents records here, fail-closed. External writes are **off by
default** and no route performs any.

## Qualification before expansion

A real import requires the adapter to be **qualified by a real authorized
sandbox or a consenting pilot**, evidenced in writing: a qualification
record (`pending`, `qualified` or `refused`) carries the required
evidence, kept and auditable. **Pending is never qualified** — the five
adapters ship declared, and each becomes importable only through its
own evidenced qualification. The latest declared qualification of an
adapter decides, deterministically.

## Connections, credentials, revocation, deletion

A connection binds one adapter to one **declared authorized G05.01 event
source** (a commerce adapter feeds an `ecommerce` source, a CRM adapter
a `crm` source — an incoherent channel is refused). Credentials are
**never stored here**: the connection keeps only an opaque
operator-side reference (ex. a vault path). **Revocation is durable and
dated** — a revoked connection can never import again. **Deleting a
connection is a real, tested deletion**: the connection row, its
credential reference and every import run of that connection are
removed.

## Bounded, idempotent import runs

One import run carries a caller-supplied page of external records:

- **pagination**: the run declares its page cursor (opaque, bounded) and
  the number of provider pages it consumed; the run's page is bounded by
  the adapter's declared page size, and the returned `nextCursor` is
  derived only from the provided records (the last mapped external id
  for cursor adapters, `null` for page adapters — never invented);
- **rate limits**: pages are bounded by the adapter's declared
  `maxCallsPerRun` budget — an over-budget run is a refusal, never a
  silent clamp;
- **retries**: the run's `retryCount` is bounded by the adapter's
  declared `maxRetries`;
- **idempotency**: runs are idempotent per id (a re-run corrects in
  place), adapter events carry the dedup key `<adapter>:<external id>`,
  and a duplicate is **reported, never merged**;
- **mapping**: each external record type maps explicitly to one journey
  event kind (ex. order → purchase, subscription → retention, deal_won →
  purchase), the record's **consent reference is required** (the adapter
  never invents one), its amount is only ever a purchase fact, its
  timestamp is dated by its source and its page, when present, belongs
  to the tenant's own site.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are
`adminOnly`, reads are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/journey-adapters/list` | The five declared adapter contracts |
| `/journey-adapters/qualification-save` | Declare or correct one adapter qualification |
| `/journey-adapters/qualification-list` | The tenant's qualification records |
| `/journey-adapters/connection-save` | Declare or correct an authorized connection |
| `/journey-adapters/connection-list` | The tenant's connections |
| `/journey-adapters/connection-revoke` | Durably revoke a connection (no further import) |
| `/journey-adapters/connection-delete` | Really delete a connection and its runs |
| `/journey-adapters/import-run` | Import one bounded page, idempotent per run id |

## Implementation

- `src/console/journey-adapters.ts` — pure, deterministic: the five
  adapter contracts, fail-closed qualification/connection validation
  (real sandbox evidence required, credential reference only),
  bounded run planning (pages, retries, page size), explicit record
  mapping into the shared journey event schema, deterministic resume
  cursor. No storage, no network, no sending.
- `src/console/journey-adapters-store.ts` — durable, tenant-scoped
  storage in the shared operations sqlite store: three bounded tables
  (50 qualifications, 100 connections, 2000 runs per tenant), idempotent
  per id; connection deletion removes the runs too.
- `src/console/journey-adapters-routes.ts` — the console routes over
  the tenant's qualifications, connections and runs; every response
  carries the versioned note.
- Tests: `tests/journey-adapters.test.ts` (pure validation, bounds,
  mapping, determinism), `tests/journey-adapters-routes.test.ts`
  (guards, qualified import, duplicates, revocation, deletion, tenant
  isolation).

## What comes next (G05.04)

Lead qualification, lifecycle segments, pipeline and customer cohorts —
explicit rules and user-editable segments, never inferred sensitive
traits.
