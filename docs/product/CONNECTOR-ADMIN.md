# Connector Admin (G09.02)

Product specification of the reusable connector admin view: the second
slice of the **G09 — Connector platform** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md),
built over the [connector SDK](CONNECTOR-SDK.md) declarations of G09.01
and the [journey adapters](JOURNEY-ADAPTERS.md) of G05.03.

> **G09.02 — Reusable admin UI for connections, health, freshness,
> quotas, revocation.**

## What it is

A **versioned reusable admin panel** (`connector-admin-v1`) per declared
connector contract: one deterministic view that gathers, from the
tenant's own stores only, the state every administrator needs — the
connector's connections and their **durable revocation state**, the
adapter's **latest declared qualification** (pending, qualified or
refused), the **health** of the observed imports (runs, mapped records,
reported duplicates), the **freshness** of the last import against a
declared threshold, and the day's **call usage against the declared
quota**. This module performs no network I/O at all: a panel is built,
never fetched.

## Absent states stay unknown

Nothing is guessed: a connector without a connection, without a
qualification, without a run or without declared settings is shown as
such. The freshness verdict is `current` or `stale` only when a last
import exists **and** a threshold is declared for that connector;
otherwise it stays `unknown` — an honest state, never a silent default.
Deleting a settings record really deletes it, and the connector's
freshness verdict returns to unknown.

## Freshness against a declared threshold

Each connector's freshness threshold (in days, 1 to 90) is declared by an
administrator, idempotently per id and corrected in place. The verdict
compares the last observed import to the threshold: an import exactly at
the threshold is still current, past it the connector is stale. A
threshold declared for one connector never applies to another.

## Quotas are reported, never clamped

The panel counts the calls of the day's observed import runs against the
quota declared in the connector contract (G09.01). An over-quota usage
is reported as `withinDailyCalls: false` with the honest counts — the
quota verdict of the SDK remains the fail-closed gate; the panel never
absorbs or clamps anything. Yesterday's calls never count against
today's quota.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); declaring and deleting
a freshness threshold are `adminOnly`, the settings list and the panels
are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/connector-admin/settings-save` | Declare or correct a connector's freshness threshold (idempotent per id) |
| `/connector-admin/settings-list` | The tenant's declared thresholds |
| `/connector-admin/settings-delete` | Really delete a settings record |
| `/connector-admin/panels` | The reusable admin panels over the tenant's own stores |

## Implementation

- `src/console/connector-admin.ts` — pure, deterministic: fail-closed
  settings validation (declared freshness threshold), and the reusable
  panel builder over the tenant's own declarations, settings,
  connections, qualifications and import runs — connection and
  revocation state, latest qualification, import health, freshness
  verdict, daily call usage. No storage, no network, no invented state.
- `src/console/connector-admin-store.ts` — durable, tenant-scoped
  storage in the shared operations sqlite store: one bounded table
  (settings), idempotent per id, real deletions.
- `src/console/connector-admin-routes.ts` — the console routes; every
  response carries the versioned note.
- Tests: `tests/connector-admin.test.ts` (settings validation, unknown
  states, freshness verdicts and thresholds, durable revocation,
  explicit quota counts, per-connector isolation),
  `tests/connector-admin-routes.test.ts` (guards, idempotency and real
  deletion, panels built through the real G05.03 import flow, tenant
  isolation).

## What comes next (G09.03)

Every new functionality keeps an import/local path without a mandatory
paid provider.
