# Journey Identity (G05.02)

Product specification of the session/contact timeline and lawful
identity resolution: the second slice of the **G05 — Customer journey,
CRM, commerce and attribution** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G05.02 — Session/contact timeline and lawful identity
> resolution.** Anonymous stays anonymous absent a documented basis;
> identity conflicts and erasure tested.

## What it is

A **versioned identity layer** (`journey-identity-v1`) over the
[G05.01 journey events](JOURNEY-EVENTS.md): canonical contacts,
explicit identity links and the session/contact timeline. A contact
identity is **never stitched heuristically** — every binding is an
explicit link with a documented basis, and an anonymous contact key
**stays anonymous absent such a link**. Nothing is ever fetched, sent
or published from this module.

## Lawful identity resolution

An administrator declares a **contact** (id, label, note) and an
explicit **identity link**: a contact key observed on authorized
events, bound to one contact under one **documented basis** —
`account-login`, `purchase-order`, `form-submission`, `crm-record` or
`operator-declared` — with a **required written evidence** (a link
without it is never recorded). Resolution is deterministic:

- **no active link** → anonymous: the key resolves to nobody, and its
  timeline is still fully shaped;
- **one contact** → resolved, with the basis and evidence of the most
  recent declaration;
- **links to different contacts** → a **reported conflict**: every
  candidate is listed with its basis, the identity stays unresolved
  and **nothing is ever auto-merged**. An operator resolves it by
  revoking the wrong link.

**Revocation** is durable and dated: a revoked link asserts nothing and
the key falls back to anonymous.

## Erasure

Erasing a contact is a **real erasure, tested**: the contact row is
deleted (never a soft-delete flag), every link of the contact is
deleted (revoked or not), and the **identity is scrubbed from the
events** bound by its still-active keys — the events keep their other
facts (kind, date, page, amount, consent reference), with no identity
left behind. A revoked link no longer asserts identity, so its key is
left untouched; an unlinked key is not this contact's to erase.

## Session/contact timeline

The timeline of one contact key is assembled **only from the tenant's
own observed journey events** (G05.01) — no invented transition, no
cross-key merge. Events are grouped into **sessions**: consecutive
events on the same source, split when the source changes or the gap
exceeds 30 minutes. Each event kind feeds exactly one of the five
conceptual journey stages — discovery (acquisition), interest
(landing, content), consideration (form), conversion (call, purchase),
retention (retention) — and **every stage is always present**: an
absent stage says zero, never unknown. Attribution is not proof of
causation: this is an observed timeline, not a causal claim.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are
`adminOnly`, reads are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/journey-identity/contact-save` | Declare or correct a canonical contact |
| `/journey-identity/contact-list` | The contacts with their active link counts |
| `/journey-identity/link-save` | Declare or correct an explicit identity link |
| `/journey-identity/link-revoke` | Durably revoke a link (falls back to anonymous) |
| `/journey-identity/resolve` | Resolve one contact key, conflicts reported |
| `/journey-identity/timeline` | The session/contact timeline of one key |
| `/journey-identity/contact-erase` | Erase a contact, its links and its event identities |

## Implementation

- `src/console/journey-identity.ts` — pure, deterministic: fail-closed
  contact and link validation (documented basis enum, written evidence
  required), deterministic resolution (anonymous, resolved, reported
  conflict — never a merge), sessionization on source and a 30-minute
  gap, five always-present stages, an exact erasure manifest. No
  storage, no network, no sending.
- `src/console/journey-identity-store.ts` — durable, tenant-scoped
  storage in the shared operations sqlite store: two bounded tables
  (500 contacts, 5000 identity links per tenant), idempotent per id;
  erasure deletes rows and scrubs event identities.
- `src/console/journey-identity-routes.ts` — the console routes over
  the tenant's contacts, links and events; every response carries the
  versioned note.
- Tests: `tests/journey-identity.test.ts` (pure validation,
  resolution, conflicts, sessionization, erasure manifest,
  determinism), `tests/journey-identity-routes.test.ts` (routes,
  conflicts, revocation, erasure end-to-end, tenant isolation).

## What comes next (G05.03)

Qualify Shopify and PrestaShop; then WooCommerce, HubSpot and Pipedrive
adapters — real authorized sandbox, pagination, idempotency,
revocation and deletion.
