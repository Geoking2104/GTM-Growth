# Journey Campaigns (G05.07)

Product specification of the lifecycle campaign layer: the seventh slice of
the **G05 — Journey and revenue analytics** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md),
built over the journey events (G05.01), identity (G05.02), adapters
(G05.03), segments (G05.04), revenue (G05.05) and CLV (G05.06) layers.

> **G05.07 — Lifecycle campaign drafts and supervised execution through
> authorized adapters.** Consent, unsubscribe and suppression controls;
> test-mode first; no autonomous bulk outreach.

## What it is

A **versioned campaign workspace** (`journey-campaigns-v1`) where a tenant
administrator prepares lifecycle campaign drafts and walks each one through
an explicit supervised flow: **draft → tested → executed**. A draft always
targets a declared **lifecycle segment rule** (G05.04), an **authorized
adapter connection** (G05.03, qualified and non-revoked) and an explicit
**consent reference** carried by the observed events. Nothing is ever sent
from this module: no network I/O, no adapter call, no delivery. The
execution is a durable record of what an administrator approved and of the
audience the campaign would have reached — never an outbound send.

## The audience, reduced never guessed

The audience of one campaign is built in explicit steps, each reported:

1. **Segment contacts** — the contacts whose current lifecycle stage is the
   declared rule, evaluated over the tenant's own imported events.
2. **Consent** — only contacts with an observed event carrying the
   campaign's consent reference; the others are reported
   `withoutConsent`, never included.
3. **Unsubscribe controls** — declared unsubscribes are respected and
   reported, after consent.
4. **Suppression controls** — declared suppressions are respected and
   reported, after unsubscribe.
5. **Recipient bound** — the declared `maxRecipients` caps the recipients
   and any truncation is flagged (`truncated: true`), never silently
   exceeded.

## Test mode first, supervised execution

A campaign cannot be executed from `draft`: the test mode must run first
and build the preview the administrator inspects. Execution is
**administrator-only** (a service account is refused), it sees exactly the
audience the test mode previewed, and it stores one durable execution
record per campaign. Executing again is refused until the draft is
corrected — and correcting a draft resets it to `draft` and removes its
previous execution, so a corrected campaign is never silently considered
already executed. Deleting a campaign is real and removes its execution
too.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes and the
test/execute gestures are `adminOnly`, the lists are not. Every response
carries the versioned note.

| Route | Effect |
|---|---|
| `/journey-campaigns/draft-save` | Save or correct a draft (idempotent per id; resets to draft) |
| `/journey-campaigns/draft-list` | The tenant's campaigns with their status |
| `/journey-campaigns/draft-delete` | Really delete a campaign and its execution |
| `/journey-campaigns/control-save` | Declare an unsubscribe or suppression control |
| `/journey-campaigns/control-list` | The tenant's controls |
| `/journey-campaigns/control-delete` | Really delete a control |
| `/journey-campaigns/test` | Build the preview, mark the campaign tested |
| `/journey-campaigns/execute` | Supervised execution record (tested only, administrator) |
| `/journey-campaigns/execution-list` | The tenant's execution records |

## Implementation

- `src/console/journey-campaigns.ts` — pure, deterministic: control and
  campaign validation (fail-closed, no silent default), authorized-adapter
  resolution (qualified, non-revoked connections only), audience building
  over the G05.04 segment report with consent and controls, preview and
  execution builders. No storage, no network, no send.
- `src/console/journey-campaigns-store.ts` — durable, tenant-scoped
  storage in the shared operations sqlite store: three bounded tables
  (campaigns, controls, executions), idempotent per id, real deletions.
- `src/console/journey-campaigns-routes.ts` — the console routes over the
  tenant's own stores; every response carries the versioned note.
- Tests: `tests/journey-campaigns.test.ts` (validation, adapter
  resolution, audience discipline, truncation, preview/execution
  consistency), `tests/journey-campaigns-routes.test.ts` (guards,
  idempotency, the supervised test-then-execute flow, tenant isolation).

## What comes next (G05.08)

The next slice of the G05 group, per the master specification.
