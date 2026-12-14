# Connector SDK (G09.01)

Product specification of the connector SDK: the first slice of the
**G09 — Connector platform** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md),
built over the [journey adapters](JOURNEY-ADAPTERS.md) declared in G05.03.

> **G09.01 — Connector SDK: each adapter declares read/write operations,
> scopes, mapping, pagination/cursor, quotas/costs, retry/idempotency,
> credentials, retention, disconnect.**

## What it is

A **versioned connector contract workspace** (`connector-sdk-v1`): each
tenant declares, per connector, an explicit contract narrowed from its
adapter's own declared bounds — never broadened. A declaration carries
the read operations, the declared write operations, the authorization
scopes, the record mapping into the
[G05.01 journey event schema](JOURNEY-EVENTS.md), the pagination and
cursor strategy, the page size, the per-run call budget, the daily call
quota, the monthly cost budget, the retry bound, the idempotency scheme,
the credential handling, the retention window and the disconnect
behavior. A declaration is a **contract, not a connection**: this module
performs no network I/O at all, and no connector worker is started from
here.

## Narrowed, never broadened

Every bound is validated fail-closed against the adapter's declared
contract: a read operation, a scope or a mapping entry outside the
adapter's own offer is a refusal; the page size, per-run budget and retry
bound may narrow the adapter's maxima, never exceed them; the pagination
strategy is the adapter's own. The daily call quota is at least the
per-run budget, so a declared quota is always honest.

## Quotas, costs, retries, idempotency

A run plan is bounded by the declaration's own budget, and an
over-budget plan is a **refusal, never a silent clamp**. The quota
verdict checks the requested calls against the daily call quota and the
month's cost units against the monthly cost budget: every breach is an
explicit, listed refusal. The only accepted idempotency scheme is the
proven one — `adapter:externalId`, exactly the G05.03 mapping's dedup
key — and the SDK derives it deterministically, never inventing
another.

## Credentials, retention, disconnect

Credentials are never stored here: the only accepted credential
handling is an **opaque operator-side reference** (`operatorRef`), and
anything else is a refusal. The retention window is declared per
connector (days), and the disconnect behavior is declared explicitly —
**purge** (the connector's imports are deleted for good) or **retain**
(they stay with their provenance). In both behaviors the opaque
credential reference is dropped and the declaration remains for
traceability.

## Write operations stay declared, never executed

External writes stay off by default. A declaration may declare write
operations under a `draft` policy — an explicit list for a future
supervised write worker — but nothing is ever executed from this module:
the SDK declares contracts, it never calls a provider.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); declaring and deleting
a contract are `adminOnly`, the contract views and quota verdicts are
not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/connector-sdk/declaration-save` | Save or correct a connector contract (idempotent per id) |
| `/connector-sdk/declaration-list` | The tenant's declared connector contracts |
| `/connector-sdk/declaration-delete` | Really delete a declaration |
| `/connector-sdk/contract` | The effective contract and the disconnect plan |
| `/connector-sdk/quota-check` | An explicit quota verdict for a requested run |

## Implementation

- `src/console/connector-sdk.ts` — pure, deterministic: fail-closed
  declaration validation narrowed from the G05.03 adapter contract, the
  effective contract view, bounded run plans, explicit quota verdicts,
  disconnect plans and the proven idempotency key. No storage, no
  network, no credential.
- `src/console/connector-sdk-store.ts` — durable, tenant-scoped storage
  in the shared operations sqlite store: one bounded table
  (declarations), idempotent per id, real deletions.
- `src/console/connector-sdk-routes.ts` — the console routes over the
  tenant's own declarations; every response carries the versioned note.
- Tests: `tests/connector-sdk.test.ts` (validation, narrowing, contract
  view, run plans, quota verdicts, disconnect plans, idempotency
  consistency with G05.03), `tests/connector-sdk-routes.test.ts`
  (guards, idempotency and real deletion, contract and quota verdicts,
  tenant isolation).

## What comes next (G09.02)

Reusable admin UI for connections, health, freshness, quotas and
revocation.
