# Connector Acceptance (G09.04)

Product specification of the per-adapter acceptance evidence: the fourth
and last slice of the **G09 — Connector platform** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md),
closing the acceptance rule over the [journey adapters](JOURNEY-ADAPTERS.md)
of G05.03 and the [connector SDK](CONNECTOR-SDK.md),
[admin](CONNECTOR-ADMIN.md) and [local path](CONNECTOR-LOCAL.md) of
G09.01–G09.03.

> **G09.04 — Acceptance per adapter: real authorized sandbox or
> consenting pilot, fixtures, negative permission tests; external
> writes off by default.**

## What it is

A **versioned acceptance record** (`connector-acceptance-v1`) per
adapter: the written evidence of a **real authorized sandbox or a
consenting pilot** (never a simulated or presumed one), one **fixture**
page of records mapped in full through the adapter's own contract into
the journey event schema, the **six negative permission checks** each
recorded as an explicit refusal, and a write policy that must stay
`off` — external writes remain disabled by default and are never
executed from here. This module performs no network I/O at all.

Recording an acceptance requires the adapter to be **qualified** first,
through the G05.03 qualification routes: the qualification is where the
real authorized sandbox or consenting pilot is evidenced in writing.

## The closed list of negative permission checks

Every acceptance must record all six, each as `refused` — a passed or
missing check voids the acceptance, fail-closed:

| Check | The refused behavior |
|---|---|
| `unqualified-import` | An import without a qualified adapter is refused |
| `revoked-connection` | An import through a durably revoked connection is refused |
| `unknown-record-type` | A record type outside the adapter contract is refused |
| `over-budget-page` | A page over the declared budget is refused, never clamped |
| `future-dated-record` | A record dated in the future is refused |
| `external-write` | An external write is refused — writes stay off by default |

## Fixtures, validated in full

The fixture is a bounded page of records (1 to 200), mapped against a
synthetic acceptance source of the adapter's own channel: it never
touches the tenant's stores. An unknown record type, an out-of-bounds
page, a duplicate dedup key inside the fixture, a missing consent
reference or a future-dated record is a refusal — never a silent
partial fixture. The mapped ids, dedup keys and covered event kinds are
kept as the fixture evidence.

## Panels and coverage, computed never presumed

One panel per declared adapter (all five): the latest qualification,
the latest recorded acceptance, and a **computed verdict** — `accepted`
only when the adapter is qualified, the acceptance covers every
negative check as a refusal and its write policy is off; otherwise
`qualified-pending`, or `unqualified` without a qualification. A
drifted or incomplete stored record stays pending, never presumed
accepted. The coverage summarizes the verdicts across the whole set and
reports `externalWritesOff` honestly.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); recording and deleting
an acceptance are `adminOnly`, the list and the panels are not. Every
response carries the versioned note.

| Route | Effect |
|---|---|
| `/connector-acceptance/save` | Record one acceptance per adapter (idempotent per id, qualified adapter required) |
| `/connector-acceptance/list` | The tenant's recorded acceptances |
| `/connector-acceptance/delete` | Really delete an acceptance record |
| `/connector-acceptance/panels` | The per-adapter panels and the coverage verdict |

Deleting an acceptance is real: the adapter's panel verdict returns to
`qualified-pending` (or `unqualified`), never a guessed default.

## Implementation

- `src/console/connector-acceptance.ts` — pure, deterministic: fail-closed
  acceptance validation (kind, written evidence, mapped fixture, the six
  refused negative checks, the off write policy), the latest acceptance
  per adapter, the computed panels and coverage. No storage, no
  network, no invented state.
- `src/console/connector-acceptance-store.ts` — durable, tenant-scoped
  storage in the shared operations sqlite store: one bounded table
  (acceptances), idempotent per id, real deletions.
- `src/console/connector-acceptance-routes.ts` — the console routes;
  every response carries the versioned note.
- Tests: `tests/connector-acceptance.test.ts` (validation per kind,
  fail-closed fixtures and checks, deterministic latest, honest panels
  and coverage including drifted records),
  `tests/connector-acceptance-routes.test.ts` (guards, idempotency and
  real deletion, panels through the real qualification flow, tenant
  isolation).
