# Evidence-Grounded Assistant — Technical Guide

[Documentation hub](../README.md) · [Studio technical guide](COMPETITOR-RESEARCH.md) · [Capability register](../journey/CAPABILITIES.md)

The evidence-grounded assistant of the Competitor Research Studio answers the
question a team actually asks next — *which question should we ask, and where
should we act?* — from the panel's retained evidence only. It is a
deterministic, local copilot (`assistant-answer-v1`), not a model call: no API
key, no scraping and no collection exist in the module, and every claim cites a
retained observation with its identifier, its date and its method. Implemented
in source across CR-28 (engine, store, routes) and CR-29 (bilingual console
screens) behind the fail-closed `COMPETITOR_ASSISTANT_V1` flag, off by default.
This guide is not a production activation receipt.

## Guardrails

- **No model call.** The answer is computed by the deterministic engine from
  the retained evidence of the panel; the same panel version and the same
  computation always produce the same answer.
- **The free-text question is never parsed.** It is kept verbatim for the
  audit trail; only the structured question kind selects the computation.
- **Every claim cites its evidence.** An answer without retained evidence stays
  Unknown with its reason — never a zero, never silence, never a proof of
  absence.
- **Hypotheses are labelled.** A hypothesis is never presented as a
  measurement.
- **Proposed actions are never executed** from GTM Growth, and nothing
  publishes from the module.
- **AI data is read only behind its own flag.** While `COMPETITOR_AI_V1` is
  off, the AI SoV comparison reads no AI data at all and answers Unknown with
  the reason; behind the flag it stays per engine over human-validated
  mentions only, never pooled, with explicit numerators and denominators.
- **Fail-closed flag.** While `COMPETITOR_ASSISTANT_V1` is off, every
  assistant route refuses with the operator instruction and the console shows
  the flag note instead of the screens — never a half-enabled interface.

## The five structured questions

| Kind | Question | Kind-specific inputs |
| --- | --- | --- |
| `explain-gap` | Explain the keyword gap of a retained computation | the retained gap computation |
| `prioritise` | Prioritise keywords by declared intent and a bounded limit | declared intent, bounded limit |
| `compare-ai-sov` | Compare the AI Share of Voice with a declared competitor | the declared competitor domain |
| `draft-brief` | Draft a brief from confirmed facts only | the brief topic |
| `audit-tracking` | Audit the tracking coverage against the declared minimum | the declared keyword set |

Only the selected kind's fields are sent with the question; the verbatim
question always travels. A brief topic without a supporting confirmed fact
stays Unsupported, never invented. The tracking audit names the confounders
checklist and the sample sizes against the declared minimum, never a causal
claim.

## Output contract (`assistant-answer-v1`)

Every answer carries: a bounded summary, the cited evidence (each identifier
with its retained date and method), the labelled hypotheses, the proposed
actions (priority shown, never executed from GTM Growth), the Unknowns with
their reasons, the confidence with explicit counters (evidence, hypotheses,
actions, unknowns) and the review state.

## Console routes (member-level)

| Route | Purpose |
| --- | --- |
| `/competitor-research/assistant/ask` | Ask one structured question; only the selected kind's fields are sent |
| `/competitor-research/assistant/feedback` | Confirm an answer (`helpful: "confirmed"`) |
| `/competitor-research/assistant/correct` | Record a correction: claim, replacement, mandatory reason |
| `/competitor-research/assistant/queue` | The panel's retained answers and corrections, most recent first |

`panel/get` carries `assistantEnabled`; while the flag is off the console
renders the activation note only.

## Correction flow and review queue

An operator correction names its claim, its replacement and its **mandatory
reason**; the original answer is retained for the audit and the panel's
corrections travel with its next answers — the evidence is never silently
rewritten. Confirmation and correction are the only review states, and the
review queue lists the retained history of the panel, most recent first.

## Console screens (FR/EN)

While the flag is on, the console renders: a structured-question form where
only the kind selects the computation and the verbatim question is never
parsed; the answer card (summary, cited evidence with date and method, labelled
hypotheses, proposed actions never executed, Unknowns with their reasons,
confidence with counters, review state); a confirm button; a correction form
whose reason is mandatory; and the review queue. While the flag is off, the
screens show the operator instruction only, in FR and EN.

## Source map and retention

| Area | Files |
| --- | --- |
| Engine and routes (`computeAssistantAnswer`, `assistant-answer-v1`) | `src/console/competitor-research.ts` |
| Store tables, validation, bounded retention | `src/console/competitor-research-store.ts` |
| Bilingual console screens | `site/console/competitor-research.js` |
| Engine and route tests | `tests/competitor-research.test.ts` |
| Console UI tests (linkedom, FR/EN) | `tests/competitor-research-ui.test.ts` |

Two tenant-scoped append-only tables retain the bounded history:
`competitor_assistant_answers` (**200 retained answers per tenant**) and
`competitor_assistant_corrections` (**500 retained corrections per tenant**),
each with its panel and `created_at`; the oldest rows beyond the bound are
deleted, and the retained answers keep their evidence for the audit.

See the [studio technical guide](COMPETITOR-RESEARCH.md) for the panels,
cohorts, metric versions, quotas and limits the assistant reads from, and the
[capability register](../journey/CAPABILITIES.md) for the source/activation
distinction. The CHANGELOG entries CR-28 and CR-29 carry the per-increment
acceptance evidence.
