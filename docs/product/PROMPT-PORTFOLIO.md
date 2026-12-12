# Prompt Portfolio (G03.01)

Product specification of the prompt portfolio: the first slice of the
**G03 — AI visibility and citation intelligence** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G03.01 — Prompt portfolio linked to offers, questions, locale, intent and
> objective.** Acceptance evidence: the user can edit cohorts; prompts from
> templates or local generation are labeled hypotheses.

## What it is

A durable, tenant-scoped portfolio of **prompt cohorts**. One cohort binds:

| Field | Meaning | Rules |
|---|---|---|
| `name` | Cohort label | 1–120 chars, user-chosen |
| `offer` | The declared offer the cohort is linked to | 1–200 chars, user's own words or the tenant growth-profile offer — **never guessed** |
| `locale` | Language/region the prompts target | BCP-47-lite (`fr`, `fr-FR`, `en-US`…), validated |
| `intent` | Search intent segment | The reviewed G01.02 vocabulary: navigational, transactional, comparison, discovery, uncertain |
| `objective` | What the user wants to learn | visibility, recommendation, comparison, explanation, local |
| `questions` | Buyer questions | ≤ 50 per cohort, 1–300 chars each, structurally deduplicated |
| `prompts` | The prompts themselves | ≤ 200 per cohort, 1–500 chars each, structurally deduplicated |

The user edits cohorts end to end: create, update any declared field, add and
remove questions, add manual prompts, edit prompt texts, remove prompts,
delete the cohort. Every write is administrator-only.

## Prompt origins and the hypothesis label

| Origin | Produced by | `hypothesis` | `originVersion` |
|---|---|---|---|
| `template` | The versioned template bank (`prompt-templates-v1`) | `true` — always | `prompt-templates-v1` |
| `local-generation` | Bounded deterministic paraphrase stems (`prompt-variants-v1`) — no model, no network | `true` — always | `prompt-variants-v1` |
| `manual` | The user's own words | `false` — always | `null` |

The label is **structural**: it is decided by the origin alone inside the
store, and a caller can never flip it in either direction. Templates and
local generation produce candidate prompts to validate — hypotheses, never a
measurement of what engines answer. Every portfolio answer repeats this in its
`note` and carries a `provenance` header with the active template and variant
bank versions.

Determinism: the same cohort always produces the same template prompts and the
same local variants. Bank changes require a version bump, so stored prompts
always name the bank that produced them.

## Deterministic generation, no invention

- One template per (objective, language bank). The French bank serves `fr*`
  locales; every other locale uses the English bank, stated explicitly in the
  result. A template only combines the cohort's own declared inputs: the buyer
  question and the declared offer. A question that cannot fit the 500-char
  bound is skipped, never truncated into a new meaning.
- Local generation applies at most 4 fixed paraphrase stems per question
  (default 2). Identical texts collapse structurally; the first spelling wins
  and later duplicates are reported, never merged silently.
- Nothing here calls an engine, a model or a network. The portfolio is a
  research store; **collection is a separate, authorized and budgeted step**
  (G03.02, native engine connector qualification). No prompt in this store has
  been run anywhere, and the API never implies otherwise.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are `adminOnly`.

| Route | Kind | Effect |
|---|---|---|
| `/prompt-portfolio/list` | read | Summaries with prompt counts per origin and hypothesis counts |
| `/prompt-portfolio/create` | write | Creates a cohort (offer falls back to the declared growth profile) |
| `/prompt-portfolio/get` | read | Full cohort with questions, prompts, provenance, note |
| `/prompt-portfolio/update` | write | Edits any declared field; only provided fields change |
| `/prompt-portfolio/delete` | write | Deletes the cohort and everything it holds |
| `/prompt-portfolio/questions/add` | write | Batch questions, structural dedup, duplicates reported |
| `/prompt-portfolio/questions/remove` | write | Removes one question |
| `/prompt-portfolio/prompts/templates` | write | Builds and stores the versioned template prompts (hypotheses) |
| `/prompt-portfolio/prompts/generate` | write | Builds and stores bounded local variants (hypotheses) |
| `/prompt-portfolio/prompts/manual` | write | Stores the user's own prompts (never hypotheses) |
| `/prompt-portfolio/prompts/edit` | write | Edits one prompt text; identity and edit time are recorded |
| `/prompt-portfolio/prompts/remove` | write | Removes one prompt |

## Bounds and guarantees

- ≤ 20 cohorts, ≤ 50 questions and ≤ 200 prompts per cohort, per tenant; ≤ 50
  questions or ≤ 100 prompts per write.
- Cohorts are isolated per tenant: another tenant never sees, edits or
  deletes them; unknown tenant ids are rejected.
- Identity is the normalized text (NFC, whitespace-collapsed, lowercase); the
  stored spelling is preserved and the first entry's origin always wins.
- Deleting a cohort deletes its questions and prompts; nothing is retained.

## Implementation

- `src/console/prompt-templates.ts` — pure, deterministic helpers: field
  validation, template and variant banks, hypothesis labeling. No storage,
  no network.
- `src/console/prompt-portfolio-store.ts` — durable sqlite storage in the
  shared operations store, mirroring the G01.01 keyword-set store.
- `src/console/prompt-portfolio.ts` — console routes.
- Tests: `tests/prompt-templates.test.ts` (pure helpers),
  `tests/prompt-portfolio.test.ts` (store and routes, including tenant
  isolation and full-flow coverage).

## What comes next (G03.02)

Native engine connector qualification and scheduled collection: per-engine
authorization, quota/cost budgets, retries and stable cohort metadata. The
prompt portfolio deliberately ships first and alone: a portfolio can exist and
be edited without any engine being called, and no collection path is enabled
by this slice.
