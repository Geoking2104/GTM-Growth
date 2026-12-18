---
name: competitor-ai-visibility
description: "AI visibility comparison for a declared Competitor Research Studio panel, from imported answers and human-validated mentions only. Share of Voice per engine over validated mentions, never pooled; behind the fail-closed COMPETITOR_AI_V1 flag."
license: Apache-2.0
compatibility: "GTM Growth MCP for the read-only competitor_* tools; bilingual console screens and retained answers as the fallback."
metadata:
  source: https://github.com/Geoking2104/GTM-Growth
  version: "0.25.0"
  display_name: Competitor AI Visibility
---

# Competitor AI visibility

## Required inputs

Confirm the selected workspace and the declared panel: the own verified domain plus at most four explicit competitors. AI answers must already be imported through the bounded operator import (200 per run, 5000 retained per tenant, 10000 mentions); mentions are human-validated observations, and a rejected mention counts nowhere. The module lives behind the fail-closed `COMPETITOR_AI_V1` flag, off by default: while the flag is off the reads refuse with the operator instruction. The declared per-day collection budget defaults to 0 and no API collection exists in the module. Discover live MCP contracts before using them; private tools require a selected OAuth member workspace and fail closed otherwise. Never invent credentials or bypass a missing permission.

## Tools

- `competitor_panel_list`
- `competitor_ai_visibility_get`

## Workflow

Read the declared panel, then the `aivisibility-v1` view judged by `answer-judge-v1`. Keep the Share of Voice per engine over human-validated mentions only: engines and origins are never pooled, and every share carries its explicit numerator and denominator. Citation gaps are never invented; prominence and sentiment are labelled heuristics, never verdicts. An absent observation stays Unknown with its reason, never a zero, never a proof of absence. The evidence-grounded assistant (`assistant-answer-v1`, behind the fail-closed `COMPETITOR_ASSISTANT_V1` flag) can compare the AI Share of Voice with a declared competitor from the same retained evidence, and reads no AI data at all while `COMPETITOR_AI_V1` is off; its operator corrections carry a mandatory reason.

## Deliverable

The per-engine visibility comparison with the validated mention evidence, the explicit numerators and denominators, the observation dates and methods, the labelled heuristics, the unknowns with their reasons and the review state of every mention. Include the metric version and the flag state. Respond in the user's language. No scraping, no autonomous collection, no invented citation, no model call, no publication from this skill.
