---
name: competitor-gap
description: "Keyword gap analysis for a declared Competitor Research Studio panel, from operator-imported rank observations only. Deterministic gap types and a labelled opportunity hypothesis; no invented volume."
license: Apache-2.0
compatibility: "GTM Growth MCP for the read-only competitor_* tools; bilingual console screens and retained computations as the fallback."
metadata:
  source: https://github.com/Geoking2104/GTM-Growth
  version: "0.25.0"
  display_name: Competitor Gap
---

# Competitor keyword gap

## Required inputs

Confirm the selected workspace and the declared panel: the own verified domain plus at most four explicit competitors, declared by a tenant administrator, never inferred from traffic. Confirm one matched cohort: engine, market, locale, device, depth and an equal window on both sides. Rank observations must already be imported through the bounded operator import; nothing is scraped or fetched. Discover live MCP contracts before using them; private tools require a selected OAuth member workspace and fail closed otherwise. Never invent credentials or bypass a missing permission.

## Tools

- `competitor_panel_list`
- `competitor_keyword_gap`

## Workflow

Read the declared panel, then the deterministic `gap-v1` computation. A comparison only ever lives inside one matched cohort: a mismatched cohort is refused fail-closed with its incompatibilities listed verbatim, never merged into one view. Treat the opportunity score (GapWeight × IntentWeight × Feasibility) as a labelled hypothesis: an unknown intent keeps the score Unknown, never guessed, and no volume, CPC or difficulty is ever invented or used. A side under the disclosed sample minimum is returned flagged `insufficient_sample` with low confidence, never dropped or inflated. A retained computation keeps its panel version, metric version, cohort and evidence; a panel change creates a new version and never rewrites it. The evidence-grounded assistant (`assistant-answer-v1`, behind the fail-closed `COMPETITOR_ASSISTANT_V1` flag) can explain the gap or prioritise keywords from the same retained evidence; its operator corrections carry a mandatory reason.

## Deliverable

The five gap types inside the matched cohort, with the opportunity hypothesis labelled separately from every measurement. Include the panel version, the metric version, the cohort definition, the evidence identifiers, the sample coverage, the unknowns with their reasons and the next editorial actions owned by a named human. Respond in the user's language. No scraping, no paid third-party API, no invented figure, no automated outreach, no publication from this skill.
