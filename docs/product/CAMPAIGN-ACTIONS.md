# Campaign Actions (G04.03)

Product specification of the integrated campaign actions backlog: the third
slice of the **G04 — Content and campaign operations** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md),
integrating the Campaign Studio (graphs, Gantt, budgets, dependencies,
channel actions) with the unified action registry (U03).

> **G04.03 — Campaign Studio integrated with U03 (#166): JointJS graph,
> Gantt, budgets, dependencies, channel actions.** One durable action state;
> no conflicting duplicate records; owner/role assignment and approval flow.

## What it is

A **versioned shared backlog** (`campaign-integration-v1`) over the tenant's
Campaign Studio plans: every plan node maps onto the U03.01 unified action
model — one deterministic `act-…` ID per campaign action, deduped with
retained provenance and owner — and each action carries **one durable
state**: its approval record (or the explicit absence of one) and its
conflict flag. Every screen shows the same identity and the same state.

## Conflicting duplicates, flagged never merged

The same logical work duplicated in two plans carries two distinct unified
IDs (the deterministic ID binds to the plan). The integration detects the
duplicate on the logical key — normalized title and channel — and **flags
it as a conflict**: each record keeps its own plan, owner, status and
dates, the fields that diverge between the records are listed explicitly
(`divergent`), and an identical duplicate is still flagged (with an empty
divergence list — the duplicate is reported, nothing is deduplicated away).
Nothing is ever merged silently, and a conflicting action **cannot be
approved** until the duplicate is resolved in the plans themselves.

## Owner assignment and approval flow

Approving a campaign action is an explicit, durable, administrator-only
gesture. It requires a **declared owner or responsible role in the plan**
(an action without one is refused, never auto-assigned), the absence of
any conflict flag, and a tenant administrator principal. The approval
snapshots the approved title, channel, plan and owner together with the
approver, the ISO timestamp and a bounded note — idempotent per unified
action ID: approving again corrects the record in place, never duplicates
it. A state is **ready** only when it is approved and conflict-free; the
summary reports versioned counters only, never a completion rate.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are `adminOnly`,
reads are not. Every response carries the versioned note.

| Route | Effect |
|---|---|
| `/campaign-actions/list` | The shared backlog: one durable state per unified campaign action |
| `/campaign-actions/conflicts` | The conflicting duplicates across plans, with their divergent fields |
| `/campaign-actions/approve` | Approve one action (owner required, conflict-free, administrator) |
| `/campaign-actions/summary` | Versioned counters: actions, approved, conflicting, ready |
| `/campaign-actions/approval-delete` | Withdraw an approval record |

## Implementation

- `src/actions/campaign-integration.ts` — pure, deterministic: plan-node
  mapping onto the unified action model, conflict detection on the logical
  key, fail-closed approval validation, one durable state per action and
  versioned counters. No storage, no network, no merge.
- `src/console/campaign-approvals-store.ts` — durable, tenant-scoped
  storage in the shared operations sqlite store: idempotent per unified
  action ID, bounded retention (200 approvals per tenant).
- `src/console/campaign-actions-routes.ts` — the console routes over the
  tenant's plans (scenarios store) and approval records; every response
  carries the versioned note.
- Tests: `tests/campaign-integration.test.ts` (pure mapping, conflict
  detection, approval validation), `tests/campaign-actions-routes.test.ts`
  (routes, idempotency, conflict discipline, tenant isolation).

## What comes next (G04.04)

Local multi-location workspace — GBP profiles, performance, listing
health, supervised updates.
