# Growth ROI Studio (G07.01)

Product specification of the growth ROI layer: the first slice of the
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

## No projected performance

A computed scenario is a projection of declared assumptions, never a
measurement: the note carried by every response states that no
projected result is ever represented as measured performance. What the
layer does with real observed results belongs to the G06 measurement
chain, and importing validated GA4/CRM/commerce data with clear
provenance belongs to the next G07 slices.
