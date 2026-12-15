# Connector Local (G09.03)

Product specification of the local import path: the third slice of the
**G09 — Connector platform** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md),
built over the [journey adapters](JOURNEY-ADAPTERS.md) record mapping of
G05.03 and next to the [connector SDK](CONNECTOR-SDK.md) of G09.01.

> **G09.03 — Every new functionality has an import/local path without a
> mandatory paid provider.**

## What it is

A **versioned local import path** (`connector-local-v1`) for every
adapter-declared functionality: the same record types and the exact same
mapping into the [journey event schema](JOURNEY-EVENTS.md) the connector
path uses, imported from the operator's own local page — **without any
provider**. The local path exists before and without a G09.01
declaration: the provider path is an acceleration, never a dependency.

The path declares, per adapter: the record mapping (copied from the
adapter's own contract, never broadened), the page bound (1 to 200
records, repeated as often as needed), the idempotency scheme
(`local:externalId` — a local import never collides with a provider
import of the same record; both provenances stay visible side by side)
and a **cost of zero, declared and never estimated**. No connection, no
qualification, no credential and no provider is ever required.

## Fail-closed, all-or-nothing

A local page is validated in full before anything is stored: an unknown
record type, an out-of-bounds page, a duplicate dedup key inside one
page, a missing consent reference, a future-dated record or an amount on
a non-purchase event is a refusal — never a silent partial import. The
journey event validation of G05.01 applies unchanged: consent is always
required and never invented, and the tenant scope of every declared page
is checked. Duplicates against earlier events are **reported, never
merged**.

## The parity audit, computed never presumed

For each declared connector contract (G09.01), the audit compares the
declared mapping with the local path's mapping: covered kinds,
uncovered kinds and an honest `parity` verdict. A future declaration
that drifted from its adapter contract is reported through
`missingLocalPath`, never silently absorbed. The audit also carries the
cost comparison: the connector's declared monthly budget against the
local path's declared zero.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); a local import and the
deletion of its run record are `adminOnly`, the paths, audit and run
list are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/connector-local/paths` | The local import path of every adapter, at a declared zero cost |
| `/connector-local/audit` | The parity audit and coverage verdict over the tenant's declared connectors |
| `/connector-local/import-run` | Import the operator's own records page locally, no provider involved |
| `/connector-local/run-list` | The tenant's local import runs |
| `/connector-local/run-delete` | Really delete a run's traceability record |

Deleting a local run is real and removes its traceability record only:
the imported journey events stay, with their local provenance carried by
their dedup key.

## Implementation

- `src/console/connector-local.ts` — pure, deterministic: the local
  path of every adapter, the fail-closed local page mapping into the
  journey event schema, and the parity audit with its coverage verdict.
  No storage, no network, no invented state.
- `src/console/connector-local-store.ts` — durable, tenant-scoped
  storage in the shared operations sqlite store: one bounded table
  (local import runs), idempotent per id, real deletions.
- `src/console/connector-local-routes.ts` — the console routes; every
  response carries the versioned note.
- Tests: `tests/connector-local.test.ts` (local paths without provider,
  local mapping and provenance, fail-closed pages, journey event
  validation inherited, parity audit and honest coverage),
  `tests/connector-local-routes.test.ts` (guards, provider-free import
  with duplicates reported and tenant scope checked, paths and audit,
  tenant isolation, real deletion).

## What comes next (G09.04)

Acceptance per adapter: a real authorized sandbox or consenting pilot,
fixtures, negative permission tests; external writes off by default.
