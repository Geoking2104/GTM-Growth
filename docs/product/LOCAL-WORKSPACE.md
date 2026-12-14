# Local Workspace (G04.04)

Product specification of the local multi-location workspace: the fourth
slice of the **G04 — Content and cross-channel activation** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G04.04 — Local multi-location workspace: GBP profiles, performance,
> listing health and supervised updates.** Verify ownership, per-location
> scopes and current data; no fabricated local rank grid.

## What it is

A **versioned multi-location workspace** (`local-workspace-v1`) over the
tenant's Google Business Profile locations. Every screen and export shows
one durable record per location, per import and per update — verified,
dated and supervised, never pooled and never invented.

## Verified profiles, per-location scopes

A **location profile** is declared by the user: slug id, name, website,
optional GBP place id, optional E.164 phone, primary and additional
categories, country and languages. The website is the **verified
per-location scope**: a profile is saved only if its website belongs to a
domain the tenant actually owns (checked live, fail-closed) — a foreign
domain is an explicit refusal, never a saved profile. Profiles are
idempotent per id: saving again corrects in place.

## Dated performance, current data

A **performance import** is a dated, user-declared extract of an
authorized source (`gbp-export` or `manual-import`) for one location: an
explicit period (≤ 366 days) and bounded integer metrics — views, searches,
calls, directions, interactions, bookings. An absent metric stays **null**,
never an invented zero, and an import without a single observed metric is
an explicit refusal. The workspace's "current data" is the latest import
by period end (then id), and the **listing health** reports it explicitly:
`current` within the versioned freshness threshold (45 days), `stale`
beyond it, `unknown` when no import exists. Health is computed from
declared data only — a missing phone, place id or category is reported
missing, and there is deliberately no invented grade or score. **No local
rank grid is fabricated**: the workspace never produces rank values; local
ranks only ever exist as dated authorized imports in the local SEO
evidence module.

## Supervised updates

A **supervised update** is proposed on one verified location, for an
explicit field (name, description, hours, categories, phone): proposed,
then explicitly **approved** or **withdrawn** by a tenant administrator.
Approval is **single-use**: an approved update never approves again, a
withdrawn one is final, and a decided update never rewrites silently —
corrections go through a new proposal. The approval records the accepted
change with its approver; **nothing is ever published to any provider from
here**.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are `adminOnly`,
reads are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/local-workspace/location-save` | Declare or correct a location profile, verified against a tenant-owned website |
| `/local-workspace/location-list` | The workspace: one state per location (profile, latest performance, health, updates) |
| `/local-workspace/performance-import` | Import a dated performance extract for one verified location |
| `/local-workspace/health` | Explicit listing health per location, never a score |
| `/local-workspace/update-propose` | Propose a supervised update on one location |
| `/local-workspace/update-approve` | Approve a proposal (single-use, administrator) |
| `/local-workspace/update-withdraw` | Withdraw a proposal or approved update |
| `/local-workspace/summary` | Versioned counters: locations, imports, proposed/approved/withdrawn updates |

## Implementation

- `src/console/local-workspace.ts` — pure, deterministic: fail-closed
  profile, performance and update validation, latest-import selection,
  explicit listing health with the versioned freshness threshold, single-use
  approval, versioned counters. No storage, no network, no publishing.
- `src/console/local-workspace-store.ts` — durable, tenant-scoped storage
  in the shared operations sqlite store: three bounded tables (200
  locations, 500 performance imports, 500 updates per tenant), idempotent
  per id.
- `src/console/local-workspace-routes.ts` — the console routes over the
  tenant's locations, imports and updates, with the live ownership check;
  every response carries the versioned note.
- Tests: `tests/local-workspace.test.ts` (pure validation, health,
  supervised updates), `tests/local-workspace-routes.test.ts` (routes,
  ownership verification, idempotency, tenant isolation).

## What comes next (G05.01)

Shared event schema for acquisition, landing, content, form, call, purchase
and retention events — authorized event source, consent reference,
deduplication and source timestamp.
