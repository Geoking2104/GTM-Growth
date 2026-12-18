---
name: competitor-backlink
description: "Backlink sample and backlink gap analysis for a declared Competitor Research Studio panel, from imported samples only. Confirmed-editorial and host-graph links kept distinct; CRM prospect drafts require a public proof."
license: Apache-2.0
compatibility: "GTM Growth MCP for the read-only competitor_* tools; bilingual console screens and retained samples as the fallback."
metadata:
  source: https://github.com/Geoking2104/GTM-Growth
  version: "0.25.0"
  display_name: Competitor Backlink
---

# Competitor backlink gap

## Required inputs

Confirm the selected workspace and the declared panel: the own verified domain plus at most four explicit competitors, declared by a tenant administrator. Backlink edges must already be imported through the bounded operator import (2000 per run, 50000 retained per tenant); nothing is fetched or crawled. Discover live MCP contracts before using them; private tools require a selected OAuth member workspace and fail closed otherwise. Never invent credentials or bypass a missing permission.

## Tools

- `competitor_panel_list`
- `competitor_backlink_gap`

## Workflow

Read the declared panel, then the deterministic `backlink-gap-v1` computation over the imported samples. The comparison only ever lives inside one matched cohort and stays sample-based, never a census. Keep the editorial quality distinction verbatim: a confirmed editorial link scores 1.0, a host-graph edge scores 0.5, and a host-graph edge is never a confirmed editorial link. Report duplicates with the kept evidence, never merged. A CRM prospect draft is only a draft: it requires a public proof, and approving, revoking or ignoring it belongs to a named human through the explicit console actions. The evidence-grounded assistant (`assistant-answer-v1`, behind the fail-closed `COMPETITOR_ASSISTANT_V1` flag) can explain the gap from the same retained evidence; its operator corrections carry a mandatory reason.

## Deliverable

The backlink gap inside the matched cohort with the sample coverage, the confirmed-editorial / host-graph distinction, the evidence identifiers, the duplicates reported, the unknowns with their reasons and the prospect drafts left for human review. Include the metric version and the observation dates. Respond in the user's language. No scraping, no paid third-party API, no invented figure, no automated outreach, no external write without the existing human approval.
