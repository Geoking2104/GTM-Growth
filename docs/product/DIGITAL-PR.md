# Digital PR (G04.06)

Product specification of the digital PR and citation prospecting
pipeline: the sixth slice of the **G04 — Content and cross-channel
activation** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G04.06 — Digital PR and citation prospecting linked to CRM.**
> Evidence-backed candidate, relevance and rationale; explicit
> confirmation; anti-spam policy and revocation.

## What it is

A **versioned PR pipeline** (`digital-pr-v1`) over the tenant's citation
and press opportunities. Each **prospect** is an evidence-backed
candidate: a public page that proves the opportunity, the declared CRM
contact it is linked to, and the user-written relevance and rationale.
Each **pitch** is a prepared outreach draft that exists only after an
explicit confirmation — at most one per prospect, ever — and revocation
is durable. Nothing is ever sent from this module.

## Evidence-backed prospects, linked to CRM

A prospect is declared by the user: an id, the outlet name, a **public
HTTP(S) evidence URL** (the page that proves the opportunity — a private
protocol or credentials-carrying URL is an explicit refusal), the
**CRM contact key** the prospect is linked to (a prospect without a CRM
link is never saved), and the written **relevance** and **rationale**.
Prospects are idempotent per id: saving again corrects in place —
unless the prospect was revoked, because a revoked prospect can never
be re-registered.

## Explicit confirmation, anti-spam cadence

A pitch carries a channel (email, form or dm), a subject, the draft
message and an optional note, and it is saved **only with an explicit
confirmation** — strictly `confirmed: true`, never a truthy string, and
an unconfirmed pitch is never recorded. The anti-spam policy is
versioned and simple: **one prospect receives at most one pitch, ever**.
A second pitch against the same prospect is an explicit refusal, and a
withdrawn pitch does not free the slot. The cadence is per prospect,
never global. Re-confirming the same pitch id corrects it in place.

## Durable revocation, withdrawal

A prospect can be **revoked at any time**, with or without a declared
reason; the revocation keeps its trace (who, when, why) and is durable:
a revoked prospect never receives a pitch again, cannot be re-registered,
and cannot be re-revoked. A confirmed pitch can be **withdrawn**: the
draft is retired and traced (who, when), the anti-spam slot stays
consumed, and a withdrawn pitch is never re-withdrawn. The summary
reports versioned counters only — never a rate, never a score.

## No autonomous unsolicited outreach

Nothing in this module sends, messages, follows or contacts anyone. No
outreach exists here, no publishing, no connector call: the pipeline
validates, stores and traces the tenant's own declared prospects and
confirmed drafts, and every response carries the versioned note stating
that no unsolicited prospecting is ever sent from here.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are `adminOnly`,
reads are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/digital-pr/prospect-save` | Declare or correct an evidence-backed prospect linked to CRM |
| `/digital-pr/prospect-revoke` | Revoke a prospect durably, with an explicit trace |
| `/digital-pr/prospect-list` | The prospects with their pitch counts and revocation status |
| `/digital-pr/pitch-save` | Save an explicitly confirmed pitch draft (one per prospect, ever) |
| `/digital-pr/pitch-withdraw` | Withdraw a pitch durably, without freeing the anti-spam slot |
| `/digital-pr/summary` | Versioned counters: prospects, pitches, withdrawals |

## Implementation

- `src/console/digital-pr.ts` — pure, deterministic: fail-closed prospect
  validation (public evidence, CRM link required, written relevance and
  rationale), explicit-confirmation pitch validation with the
  versioned anti-spam cadence, durable revocation and withdrawal,
  versioned counters. No storage, no network, no sending, no contact.
- `src/console/digital-pr-store.ts` — durable, tenant-scoped storage in
  the shared operations sqlite store: two bounded tables (1000
  prospects, 1000 pitches per tenant), idempotent per id.
- `src/console/digital-pr-routes.ts` — the console routes over the
  tenant's pipeline; every response carries the versioned note.
- Tests: `tests/digital-pr.test.ts` (pure validation, cadence,
  revocation, withdrawal, determinism), `tests/digital-pr-routes.test.ts`
  (routes, idempotency, anti-spam, tenant isolation).

## What comes next (G01 group)

Saved keyword sets and authorized seed expansion (G01.01) — the
remaining group of the intelligence plane, with source lineage and
user-editable sets.
