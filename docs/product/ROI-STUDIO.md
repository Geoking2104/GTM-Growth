# Growth ROI Studio (G07.01, G07.02, G07.03, G07.04)

Product specification of the growth ROI layer: the four slices of the
**G07 — Growth ROI Studio** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md),
over the tenant's own recorded data.

> **G07.01 — Public scenario calculator and authenticated data-backed
> mode.** Every editable input declares its written provenance, one
> currency per scenario (never mixed) and whether it is observed or
> assumed; the public mode accepts only assumed inputs — an observed
> value requires the authenticated mode backed by the tenant's own
> data; the computation follows the declared monthly contract and no
> projected result is ever represented as measured performance.

> **G07.02 — Conservative, base and optimistic scenario sets.** A set
> declares exactly the three named scenarios, each following the same
> versioned contract, in one currency and one declared horizon shared
> across the whole set — never mixed, never a missing or invented
> scenario. The summary reports the facts per label, never a winner and
> never a ranking, and no projected result is ever represented as
> measured performance.

> **G07.03 — Monthly and annual display of the computed scenario
> and set.** The chart and the tables share the same calculation
> contract: no figure is recomputed or invented in the display. Every
> row is labeled with its period, monthly or annual, the cumulative
> investment follows the declared costs, and no projected result is
> ever represented as measured performance.

> **G07.04 — Saved versioned scenarios, compared assumptions and
> reproducible reports.** A saved scenario is an immutable revision:
> never modified after the fact, a change is a new revision. The
> comparison reports the declared differences between two revisions
> of the same scenario, the report reproduces the numbers from the
> recorded revision and carries the disclaimer — never a winner,
> never a silent reconciliation, and no projected result is ever
> represented as measured performance.

## What it is

A **versioned scenario contract** (`roi-scenarios-v1`) with two
declared modes. The **public calculator** works on assumed inputs
alone, with no tenancy and no identity: a visitor declares their own
hypotheses and the computation answers. The **data-backed mode** is an
authenticated workspace member's calculation, signed by that member,
where observed inputs refer to the tenant's own recorded data — a
service account never declares a scenario. The mode is fixed by the
route, never by the client, and nothing is stored: saving versioned
scenarios is G07.04.

Every editable input — baseline monthly **visits**, **traffic
uplift**, **conversion rate**, **average order value** (or the
lead-to-sale equivalent), **contribution margin** (negative allowed, a
loss-making scenario is a declared scenario), **recurring monthly
cost**, **one-time cost** — carries a written **provenance** (where the
value comes from, never invented) and an **observed or assumed**
label, never defaulted. One three-letter **currency** covers the
whole scenario, never mixed; the period is monthly; the horizon is
declared in months (1 to 36) and the **adoption ramp** (0 to 12 months)
scales the uplift linearly, month by month.

## The declared calculation contract

The computation follows the specification's monthly ecommerce
contract, applied month by month: incremental visits = baseline ×
uplift × ramp, conversions = visits × rate, revenue = conversions ×
order value, contribution = revenue × margin, net = contribution −
recurring cost, cumulative net less the one-time cost in the first
month. The **payback month** is the first month the cumulative net
reaches zero inside the declared horizon — never extrapolated. The
**return on investment** is net ÷ total cost, **undefined at zero
cost**: null, never zero and never invented. Every figure is rounded
deterministically to two decimals so the monthly table and the totals
add up exactly — reproducible numbers, and the contract itself is
carried with every computation.

## Conservative, base and optimistic scenarios (G07.02)

A **scenario set** declares exactly the three named scenarios —
**conservative**, **base** and **optimistic** — never a missing one,
never an invented one. Each scenario of the set is validated on its
own against the declared monthly contract and carries its own
declared inputs; the whole set shares **one currency** (never mixed)
and **one horizon in months** shared by the three scenarios — an
incoherent set is refused, never silently reconciled.

The **set summary** reports the facts per label: the return on
investment, the payback month and the net contribution of each of the
three scenarios, as computed — never a winner, never a ranking and
never a recommendation. The edge cases are computed as declared: at
**zero cost** the return on investment of each scenario is undefined
(null, never zero), at **zero traffic** the set reports the declared
monthly loss with no payback month, and a **negative contribution
margin** keeps every scenario negative, never clamped. The
deterministic rounding applies to each scenario so its monthly table
and its totals add up exactly, and the adoption ramp scales each
scenario month by month. Nothing is stored: saving versioned scenario
sets is G07.04.

## Monthly and annual display (G07.03)

Every calculation answers with its **display**: the monthly table, the
annual table and the headline facts, all carried from the shared
computation (`roi-display-v1`) — the same contract, the same numbers,
the same currency and the same horizon. A computation that is not the
scenario's own is refused, never silently displayed.

Every row is **labeled with its period**, monthly or annual, and
bounded by the declared horizon. The monthly rows carry the computed
figures unchanged — incremental conversions, revenue, contribution
and net contribution — plus the **cumulative investment** of the
declared costs up to each month and the cumulative net. The annual
rows aggregate the monthly rows over twelve-month years: their sums
add up to the monthly sums exactly and their cumulative figures are
the ones of their last month, never extrapolated. The **return on
investment** stays undefined at zero cost and the **payback month**
is only ever the computed one. A set answers with one labeled display
per named scenario — conservative, base and optimistic — never a
winner and never a ranking. Nothing is stored: saving versioned
scenarios and sets is G07.04.

## Saved scenarios, compared assumptions and reports (G07.04)

A member's declared scenario can be **saved as an immutable revision**:
the record is never modified after the fact, and saving again appends
the **next revision of the same declared scenario** — an id already
recorded is refused, never overwritten. A revision carries its
record id, the scenario id that groups the revisions of the same
question, the immutable revision number, the fully validated signed
data-backed scenario and the member who saved it. The **public
calculator stays anonymous and saves nothing**: a saved scenario is an
authenticated workspace member's declaration. Saving is a tenant
administrator's write; reading, comparing and exporting require a
current membership, and a service account is always refused. Retention
is bounded per tenant, and nothing is ever fetched, executed or
measured from the store.

**Comparing assumptions** reports the declared differences between
two revisions of the same scenario: for every compared key — the
currency, the horizon, the ramp and every editable input with its
provenance and its observed or assumed label — the older value, the
newer value and whether the declaration changed. A changed
provenance is a declared difference; the facts are reported as
declared, never a winner, never a recommended direction and never a
silent reconciliation of the two revisions.

**Exporting to reports** answers with a reproducible report of one
immutable revision: the revision header, the declared scenario with
every input's provenance, the headline facts carried from the shared
computation, the labeled monthly and annual tables of G07.03 and the
**disclaimer** — the numbers are reproducible from the recorded
revision, a projection of declared assumptions is never a measured
performance and no improvement is ever guaranteed.

## No projected performance

A computed scenario is a projection of declared assumptions, never a
measurement: the note carried by every response states that no
projected result is ever represented as measured performance. What the
layer does with real observed results belongs to the G06 measurement
chain, and importing validated GA4/CRM/commerce data with clear
provenance belongs to the next G07 slices, as does saving versioned
scenarios and sets.
