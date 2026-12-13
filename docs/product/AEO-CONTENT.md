# AEO Content (G04.02)

Product specification of the AEO-content preparation: the second slice of
the **G04 — Content and cross-channel activation** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G04.02 — Reuse AEO writer to prepare FAQs, comparison pages, product
> content, structured data and internal links.** Sources and unsupported
> claims flagged; draft remains editable and approved before publication.

## What it is

A **versioned content preparation** (`aeo-content-v1`) that reuses the
AEO Writer's open-source generators (titles, outline, FAQ questions) over
the tenant's stored visibility panel and confirmed product facts (G03.06)
to prepare the content types the spec names: **FAQs, comparison pages,
product content, structured data and internal links**. Everything is local
and deterministic; nothing is published from here.

## Evidence only

- **An observed prompt only**: a draft answers a question the stored panel
  actually recorded — a prompt the panel never observed is an explicit
  refusal, never an invented FAQ.
- **Named confirmed facts only**: the sole supported claims are the
  confirmed product facts the user names, kept **verbatim** with their
  source pages (the draft's sources and internal links — one link per
  evidence page, verbatim URLs).
- **Unsupported claims flagged**: every generated question no named fact
  supports is flagged unsupported with a **null answer** — never an
  invented one — and the structured data (a schema.org `FAQPage`) carries
  supported answers only; an unsupported question is simply absent from it.

## Editable until approved

A draft **stays editable while it is a draft**: it is corrected in place
(regenerated from its observed prompt and named facts, idempotently per
id). An **explicit approval** decides it — and an approved draft is frozen:
it is never overwritten or edited again; a new draft is created instead.
Approval is the required state before any publication; nothing here
publishes anything.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are `adminOnly`,
reads are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/aeo-content/draft-generate` | Prepare a draft from an observed panel prompt, grounded on named confirmed facts |
| `/aeo-content/draft-save` | Correct a draft in place — refused once approved |
| `/aeo-content/draft-approve` | The explicit approval that freezes the draft |
| `/aeo-content/draft-list` | List drafts, optionally filtered by brand, type and status |
| `/aeo-content/draft-summary` | Versioned counts per content type and status — never a completion rate |
| `/aeo-content/draft-delete` | Delete a draft |

## Implementation

- `src/console/aeo-content.ts` — pure, deterministic: fail-closed draft
  preparation reusing the AEO Writer generators, observed-prompt evidence,
  verbatim fact claims with sources, explicit unsupported-question flags,
  deduplicated internal links, supported-only structured data, the
  one-time approval and the versioned per-type summary.
- `src/console/aeo-content-store.ts` — durable, tenant-scoped storage in
  the shared operations sqlite store: bounded retention (100 drafts per
  tenant), idempotent per draft id, an approved draft never overwritten.
- `src/console/aeo-content-routes.ts` — the console routes over the
  tenant's stored panels and confirmed facts; every response carries the
  versioned note.
- Tests: `tests/aeo-content.test.ts` (pure helpers, flags, refusals),
  `tests/aeo-content-routes.test.ts` (routes, editability, approval
  freeze, tenant isolation).

## What comes next (G04.03)

Campaign Studio integrated with U03: visual JointJS graph, Gantt, budgets,
dependencies and channel-specific actions — one durable action state, no
conflicting duplicate records, owner/role assignment and approval flow.
