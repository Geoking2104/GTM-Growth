# Engine Connectors (G03.02)

Product specification of the native engine connectors: the second slice of the
**G03 — AI visibility and citation intelligence** group in the
[GTM Growth master specification](GTM-GROWTH-MASTER-SPECIFICATION.md).

> **G03.02 — Native engine connector qualification and scheduled
> collection.** Per-engine authorization, quota/cost budgets, retries, stable
> cohort metadata; no mandatory paid API or terms bypass.

## What it is

The authorized, budgeted collection step announced by the
[prompt portfolio](PROMPT-PORTFOLIO.md) (G03.01). A **connector** is the
explicit, per-tenant qualification of one engine's **official API** for
scheduled collection of prompt cohorts. The versioned registry
(`engine-connectors-v1`) declares three engines:

| Engine | Official API endpoint |
|---|---|
| `claude` | `https://api.anthropic.com/v1/messages` |
| `mistral` | `https://api.mistral.ai/v1/conversations` |
| `grok` | `https://api.x.ai/v1/responses` |

Every qualification carries a **terms basis** recorded structurally:
`basis: "official-api"`, the endpoint, `consumerUiScraping: false`.
Consumer-UI scraping does not exist in this path — not as a fallback, not as a
mode, not behind a flag. A qualification is required before anything can be
scheduled or run, and it can be revoked at any time.

## Qualification: explicit budgets and retries

Qualifying an engine is fail-closed and explicit. Nothing defaults silently to
a dangerous value:

| Field | Bound |
|---|---|
| `maxCallsPerRun` | 1–5 prompts per run (the bounded window) |
| `maxCallsPerDay` | 1–4800 engine calls per UTC day, attempts included |
| `estimateUsdMicros` | declared cost estimate per call, 1–2×10⁹ micros USD |
| `maxDailyUsdMicros` | daily cost ceiling, must cover at least one estimated call |
| `maxAttempts` | 1–3 total attempts per prompt (1 = never retried) |
| `backoffMs` | 1000–60000 ms, multiplied by the attempt number |

## Authorization and budgets

A run is **deny-by-default**. In order: the engine must be qualified for the
tenant, a credential must be configured (the tenant's server key or a sealed
AI account, resolved through the existing G01 connections), the brands to
measure must be declared (1–5), and **both** daily budgets must cover the
attempt. The budget ledger counts **every attempted call and its estimated
cost** per UTC day — successes and failures alike — and is re-checked before
each retry. An exhausted budget refuses execution; it is never bypassed, never
reset by a retry, and the run record states which budget blocked it.

## Scheduled collection

A schedule binds one cohort, one engine, one interval (1–168 hours) and the
declared brands. Each run:

1. plans a **bounded window** of the cohort (`maxCallsPerRun` prompts, ordered
   by insertion then normalized text, rotating with a cursor so successive
   runs cover the whole cohort without ever repeating a prompt inside one
   run);
2. collects through the engine's official API with the resolved credential;
3. retries only the failed prompts, within the bounded policy, backoff
   included, the budget re-checked first;
4. publishes the successful answers as a dataset through the existing
   visibility pipeline (`provenance: "collected"`, one import per run), and
   records a run in the tenant history (50 runs kept).

Every plan and run record carries the **stable cohort metadata** snapshot
(cohort id and name, offer, locale, intent, objective), so answer history
(G03.03) can compare runs over time without re-deriving anything.

## Run states

| State | Meaning |
|---|---|
| `completed` | every planned prompt answered and published |
| `partial` | some prompts answered |
| `failed` | attempts made, nothing answered (or the budget stopped the retries) |
| `blocked` | nothing attempted: qualification, credential, brands or budget refused |
| `publication-error` | answers collected but the dataset was refused |

A blocked run never calls the engine, and a schedule on a deleted cohort never
throws the scheduler pass: it becomes an error detail and its next run stays
planned.

## Optionality

No connector is mandatory. The platform stays fully usable through imports and
local analysis with **zero qualified connectors**: the portfolio, imports,
dashboards and audits never require an engine call, a paid API key or a
third-party account. Every qualification, schedule and run answer repeats this
and the terms basis in its `note`.

## Console routes

All routes are tenant-scoped (`needsUrl: false`); writes are `adminOnly`.

| Route | Kind | Effect |
|---|---|---|
| `/engine-connectors/registry` | read | Versioned registry with qualification state per engine |
| `/engine-connectors/qualify` | write | Qualifies one engine with declared budgets and retries |
| `/engine-connectors/revoke` | write | Revokes one engine's qualification |
| `/engine-connectors/schedules` | read | Schedules with their next due time (null when paused) |
| `/engine-connectors/schedule` | write | Schedules one cohort on one engine (requires qualification) |
| `/engine-connectors/schedule/pause` | write | Pauses or resumes a schedule |
| `/engine-connectors/schedule/delete` | write | Deletes a schedule |
| `/engine-connectors/run` | write | Runs one collection now (ad hoc or on schedule) |
| `/engine-connectors/runs` | read | Run history with stable cohort metadata |

The operations scheduler (`ops-scheduler`) runs every enabled, due schedule
once per pass, per tenant; failures become error details, never crashes.

## Bounds and guarantees

- One qualification per (tenant, engine), one schedule per
  (tenant, cohort, engine); everything is isolated per tenant.
- The budget ledger is durable per UTC day; attempts are always counted and a
  budget never silently resets.
- Prompt texts are sent verbatim; the collector contract rejects duplicate or
  oversized prompts before any call.
- Credentials are never stored by this slice: the runner resolves them through
  the existing sealed-account store or the server environment key.

## Implementation

- `src/console/cohort-collection.ts` — pure, deterministic helpers: registry,
  qualification bounds, run planning and rotation, authorization, retries,
  due times, ledger days. No storage, no network.
- `src/console/cohort-schedule-store.ts` — durable sqlite storage in the
  shared operations store: qualifications, schedules, budget ledger, run
  history (50 kept, stable cohort metadata snapshot per record).
- `src/console/cohort-schedule.ts` — the collection runner, the scheduler
  pass and the console routes.
- Tests: `tests/cohort-collection.test.ts` (pure helpers),
  `tests/cohort-schedule.test.ts` (store, runner and routes, including
  fail-closed authorization, budget accounting, rotation and tenant
  isolation).

## What comes next (G03.03)

Answer history with mention rate, citation rate, share of voice,
recommendation prominence and sentiment — versioned metric definitions,
denominators, judge version and sample confidence; engine, API and consumer
origins stay distinct. The connectors deliberately ship alone: collection
exists and is bounded, and no metric definition is enabled by this slice.
