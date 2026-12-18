# Competitor Research Studio — Marketing Guide

[Documentation hub](../README.md) · [Technical counterpart](../technical/COMPETITOR-RESEARCH.md) · [Capability register](../journey/CAPABILITIES.md)

The Competitor Research Studio answers the questions a team actually asks
about its competitors — *who are they, what do they rank on, where do their
links come from, are we gaining or losing, what do they run in ads, what do
AI engines say about them* — from evidence your team imports and controls.
It never scrapes, never guesses and never invents a number: every figure is an
observation with its source, its date and its denominator, and an absence is
reported as **Unknown**, never as a zero. Implemented in source (CR-01..CR-29);
activation requires the feature flags below and a deployment.

## What a team gets

| Question | Screen |
| --- | --- |
| Who are our competitors, honestly declared? | Declared panels: your domain plus at most four explicit competitors, versioned, never inferred |
| Where do they stand overall? | Atlas: per-domain overview where every KPI shows its denominator and window — no Authority Score, competitor traffic never shown as Measured |
| Which keywords do they hold that we do not? | Keyword gap: five gap types inside one matched cohort, with a transparent opportunity hypothesis and no invented volume |
| Where do their links come from? | Backlink analytics and backlink gap from imported samples, with the confirmed-editorial / host-graph distinction and a CRM prospect draft that requires a public proof |
| Are we gaining or losing? | Position tracking on strictly comparable windows, with five alert kinds (3+ warning, 10+ critical, new top-3 entry, competitor declared page change, AI SoV drop behind a flag on validated mentions) and before/after evidence, never a causal claim |
| How big is the market? | Traffic and market: your traffic can be Measured (GA4/GSC), competitor traffic stays Estimated with its method, market size is only ever imported |
| What do they run in search ads? | Ad copies kept verbatim, observed paid keywords, spend only imported with its source and range |
| What do they sell on Shopping? | PLA product and offer cards with prices always "observed on [date] via [source]", never a current price |
| What creatives do they run? | Display, video and social creatives from manual imports only, with claims labelled "claim in a creative, not a verified fact" and flagged for review, never auto-accused |
| Which pages drive their visibility? | Top pages and content gaps on observed topics only; a page is observed, never judged; cannibalisation candidates are never verdicts |
| Who do AI engines mention and cite? | AI visibility: imported answers, human-validated mentions, a Share of Voice that counts confirmed mentions only, per engine, never pooled |
| Which question should we ask next, and where should we act? | Evidence-grounded assistant: five structured questions answered from the panel's retained evidence, every claim citing its evidence, hypotheses labelled, proposed actions never executed, corrections with their mandatory reason — behind `COMPETITOR_ASSISTANT_V1`, off by default |

## What it honestly does not do

- It does not collect anything by itself: every import is bounded, authorized
  and triggered by your team; nothing is fetched before an operator asks.
- It does not judge quality: word counts, readability scores and authority
  scores are absent by design; a page or a creative is observed, never judged.
- It does not decide: a cannibalisation candidate, an unsupported creative
  claim and an AI mention all belong to a human reviewer — the tool reports,
  never accuses, and a rejected mention counts nowhere.
- It does not publish: no brief is created from a view, no outreach is sent
  from a prospect draft, nothing leaves the studio without a human approval.

## Activation and flags

The studio ships behind three fail-closed flags, all **off by default**:
`COMPETITOR_ADS_V1` (ads, PLA and display creatives), `COMPETITOR_AI_V1`
(AI visibility, with a declared per-day budget that defaults to **0** — no API
collection exists in the module) and `COMPETITOR_ASSISTANT_V1` (the
evidence-grounded assistant: no model call exists in the module). Turning a
flag off hides the whole module,
never a half-enabled interface. Ask your operator or see the
[technical guide](../technical/COMPETITOR-RESEARCH.md) for routes, quotas and
limits.

## Who it serves

- **A marketing team** compares declared competitors on matched cohorts before
  a content or media decision, and keeps every hypothesis (gap, opportunity)
  visibly separate from every measurement (position, tracking).
- **An agency** repeats an evidence review per client with isolated tenants and
  named reviewers, and shares retained computations that stay reproducible.
- **A website owner** starts with one panel, one keyword set and one import —
  and sees exactly what is observed, what is Unknown, and why.

This is a source increment, not a production activation or customer validation
receipt; see the [capability register](../journey/CAPABILITIES.md) for the
current reviewed status.
