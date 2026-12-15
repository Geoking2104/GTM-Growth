# Experiments (G06.01, G06.02, G06.03, G06.04)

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
>
> **G06.03 — Measurement with before/after, holdout or A/B designs.** The
> design is declared explicitly, with its exposure split where it needs one;
> the required sample size is computed and reported, never guessed; the
> confounders are declared; the observed result carries its uncertainty
> bounds, and no projected result is ever represented as measured.
>
> **G06.04 — Retain, revise, stop or roll back, with the learning
> recorded in the project memory.** A decision is declared explicitly
> with its written rationale, only on an approved experiment against
> one of its declared measurement plans; the learning is recorded so
> that subsequent recommendations refer to a recorded result; no
> decision is ever taken silently and no learning is ever invented.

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

## Measurement designs (G06.03)

An approved experiment is measured through a **declared design**
(`experiment-measurement-v1`): **before/after**, **holdout** or **A/B** —
never an invented one. A holdout or A/B declares its **exposure split**
(the percentage of the cohort exposed, 1 to 99); a before/after declares
none, and an incoherent split is refused, never ignored.

The **required sample size** is computed with the standard two-proportion
normal approximation (two-sided 5 %, 80 % power, equal groups) from the
declared baseline rate and minimum detectable effect, and reported next to
the declared sample size with the method itself — never guessed. At least
one **confounder** must be declared: what else could explain the movement.
The KPI always comes from the experiment, never from the client.

An observed **result** is reported exactly as declared with its
**uncertainty bounds**, inside the experiment’s declared measurement
window: the interval must bracket the observed value, a window outside the
experiment’s is refused, and a result is an observation, never a
conclusion. Plans, results and deletion are administrator-only; a service
account is refused.

## Decisions and Project Memory (G06.04)

An approved experiment, once measured, ends in a **declared decision**
(`experiment-decisions-v1`): **retain**, **revise**, **stop** or
**roll back** — never a silent default, and never without its written
**rationale**. A decision is only taken by an administrator, on an
approved experiment, against one of its declared measurement plans: the
plan that carried the measured result, never an invented one.

The **learning** of each decision is recorded in the tenant's **project
memory**, so that subsequent recommendations refer to a recorded
result — the experiment, the plan, the outcome and what it taught. The
memory is readable, optionally scoped to one experiment; an experiment
with no recorded decision says zero, never unknown. Saving and deletion
are administrator-only; a service account is refused.

## No causal claim

This layer records what was declared, what data was available, what was
approved and what was reported as executed. It never compares two time
periods and presents the difference as proof: the G06.03 measurement
designs declare how something is observed — sample sizes, confounders,
uncertainty bounds — the G06.04 decisions record what was decided, why,
and what was learned, and no projected result is ever represented as
measured performance.
