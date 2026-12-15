# Experiments (G06.01, G06.02)

Product specification of the growth experiment layer: the first slices of
the **G06 — Growth Experimentation Studio** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md),
built over the journey events (G05.01) of the tenant's own workspace.

> **G06.01 — Experiment drafts with objective, hypothesis, intervention,
> baseline, KPI, owner, budget and measurement window.** Required fields
> validated fail-closed; baseline data availability checked and reported,
> never presumed; explicit user approval before activation; no causal claim
> from a simple time comparison.
>
> **G06.02 — Versioned interventions linked to the unified Action
> Center.** One existing unified action per intervention, with the reviewed
> change, its timestamp, the affected cohort and a durable execution
> receipt; one durable action state, no parallel state, no bypass.

## What it is

A **versioned experiment workspace** (`experiments-v1`) where a tenant
administrator declares a growth experiment before anything runs: the
business **objective**, the **hypothesis** to test, the **intervention**
planned, the declared **baseline**, the **KPI** to observe, the **owner**
accountable, the **budget** (minor units and currency, never invented) and
a real-calendar **measurement window** (one year at most). An experiment
starts from one of the specification's declared templates — never a silent
default — and nothing is ever measured, fetched or executed from this
module.

## Availability reported, never presumed

The baseline data availability is computed from the tenant's own dated
journey events inside the declared window: the exact event count, the kinds
actually present, the first and last observed timestamps. An empty window
says **zero and unavailable**, never unknown — and approval is refused
until dated events cover the declared window.

## Explicit approval before activation

An experiment is a **draft** until an administrator approves it with a
written rationale, on an availability check recomputed at approval time —
a stale or incoherent window is refused. One approval per draft: approving
twice is refused, and correcting a draft resets it to `draft` and drops the
previous approval, so a corrected experiment is never silently considered
already approved. Drafts, corrections and deletion are
administrator-only; a service account is refused.

## Versioned interventions (G06.02)

An approved experiment is linked to **one existing unified action** of the
Action Center through a **versioned intervention**
(`experiment-interventions-v1`): the **reviewed change**, its timestamp,
the declared **affected cohort** and the action's **execution receipt**,
reported exactly as declared and never invented. One durable action state:
the intervention only links an action that already exists among the
tenant's own Campaign Studio plans — the linked plan is read from the
action itself, never from the client — so there is no parallel action
state and no bypass; an unknown or conflicting (duplicated across plans)
action is refused.

Every save of one (experiment, action) pair is a **new version**: a
corrected change is a new version, never a silent overwrite of the
reviewed history. The execution receipt is **durable**: once declared on a
version, a second declaration is refused, and a receipt is never invented
or replaced. Linking, receipts and deletion are administrator-only; a
service account is refused.

## No causal claim

This layer records what was declared, what data was available, what was
approved and what was reported as executed. It never compares two time
periods and presents the difference as proof: measurement designs
(before/after, holdout, A/B with sample sizes, confounders and
uncertainty) arrive with G06.03, and no projected result is ever
represented as measured performance.
