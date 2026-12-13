# Editorial Lifecycle (G04.01)

Product specification of the editorial inventory and lifecycle: the first
slice of the **G04 — Content and cross-channel activation** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G04.01 — Editorial inventory and lifecycle: gap → brief → draft →
> review → publication → verification → refresh.** All stages linked to
> evidence, product facts, target pages, action and owner.

## What it is

A **versioned editorial inventory** (`editorial-lifecycle-v1`): a
tenant-scoped list of content items, each carried through the explicit
lifecycle the spec names — gap → brief → draft → review → publication →
verification → refresh. Every stage of every item is linked to evidence
only: named confirmed product facts (G03.06 fact ids), a target page, an
explicit next action and a declared owner. Nothing is inferred, nothing is
skipped, and no stage is ever a silent default.

## The lifecycle stages

Seven ordered stages, and each one states its requirements explicitly:

- at **every** stage: at least one confirmed product fact, a target page
  (`http(s)`), an explicit action and a declared owner — a violation is an
  explicit refusal, never a default;
- the **brief → draft → review** stages are anchored on an **approved
  G03.06 brief**, verified live in its store — a draft, rejected or unknown
  brief never anchors a stage;
- the **publication → verification → refresh** stages are anchored on a
  **declared G03.07 publication**, verified live in its store.

Transitions move **one adjacent stage forward at a time**: skips, returns
and standstills are explicit refusals, and only a refresh may re-run in
place. An item never changes stage through a silent save — stage moves
happen through the transition route only, and a correction in place keeps
the audit trail (`stageHistory`) intact.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are `adminOnly`,
reads are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/editorial-lifecycle/item-save` | Create or correct an item at its current stage, with live verification of its brief/publication links |
| `/editorial-lifecycle/item-list` | List the inventory, optionally filtered by brand and stage |
| `/editorial-lifecycle/item-transition` | Move an item to the next adjacent stage, after checking the target stage's requirements |
| `/editorial-lifecycle/summary` | Versioned counts per stage, in the explicit stage order — never a completion rate |
| `/editorial-lifecycle/item-delete` | Delete an inventory item |

## Implementation

- `src/console/editorial-lifecycle.ts` — pure, deterministic: fail-closed
  item validation, explicit per-stage requirements, adjacent-forward-only
  transitions with an audit trail, and the versioned per-stage summary. No
  storage, no network, no inference.
- `src/console/editorial-lifecycle-store.ts` — durable, tenant-scoped
  storage in the shared operations sqlite store: bounded retention (200
  items per tenant), idempotent per item id.
- `src/console/editorial-lifecycle-routes.ts` — the console routes; stage
  links (approved brief, declared publication) are verified live in their
  stores before any write.
- Tests: `tests/editorial-lifecycle.test.ts` (pure helpers, stage
  requirements, refusals), `tests/editorial-lifecycle-routes.test.ts`
  (routes, transitions, link discipline, tenant isolation).

## What comes next (G04.02)

Reuse AEO writer to prepare FAQs, comparison pages, product content,
structured data and internal links — with sources and unsupported claims
flagged, the draft remaining editable and approved before publication.
