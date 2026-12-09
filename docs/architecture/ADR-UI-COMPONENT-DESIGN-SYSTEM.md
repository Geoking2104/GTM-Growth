# UI component design system and incremental Vue/Nuxt migration (ADR, 2026-12-09)

**Status:** Implemented (U02.03). The framework-agnostic component design system ships as `site/console/design-system.js`: reusable cards, tables, charts, evidence indicators, state badges, dialogs, notifications and approvals with a FR/EN locale dictionary, all reusing the console's existing visual classes so the Nuxt UI visual direction is unchanged. The guided setup already consumes its notification primitive (`dsNotice`). The incremental Vue/Nuxt evaluation below concludes that a full rewrite is **not** a prerequisite for any roadmap item: migration, if ever started, proceeds view-by-view behind the existing hash router.

## 1. Context

- The console is a no-build static ES module app (`site/console/*.js`) served as-is; every view is a DOM factory (`render.js` `el`, `metrics`, `table`; `visuals.js` `gauge`, `visibilityChart`, `metricIcon`…).
- The visual direction is the Nuxt UI look already materialised by CSS tokens (`site/brand.css`) and shared classes (`c-*`, `v-*`, `btn`, `wizard-*`, `audience-card`, `decision-*`), tested by `tests/console-brand-tokens.test.ts` and `tests/console-brand-ui.test.ts`.
- Spec U02.03 requires reusable cards, charts, evidence indicators, states, tables, dialogs, notifications, approvals and a locale dictionary, with an ADR evaluating an incremental Vue/Nuxt migration and **no full rewrite prerequisite**.
- The console sits behind Keycloak authentication; SEO/SSR is not a console requirement. The public marketing pages are separate static HTML and out of scope here.

## 2. Decision

1. **Adopt a single design-system module as the component contract.** `site/console/design-system.js` re-exports the shared primitives (tables, metrics, gauges, trend charts, icons, source badges) and adds the missing ones: `dsCard`, `dsEvidence`, `dsStateBadge`, `dsDialog`, `dsNotice`, `dsApproval`, plus the `DS_TEXT`/`dsText` locale dictionary. Components are pure DOM factories: no framework import, no lifecycle, no build step.
2. **Align with the existing visual direction by reusing its classes**, not by introducing a second skin: cards reuse `audience-card`, dialogs reuse `wizard-overlay`/`wizard-panel`, states reuse `decision-badge`, notices reuse `c-note`/`c-error`. Brand tokens stay the single source of color truth.
3. **Evaluate Vue/Nuxt as an incremental island option, never as a rewrite prerequisite.**

| Option | What it means | Assessment |
|---|---|---|
| A. Stay on the ES module design system (status quo+) | Components remain DOM factories; views compose them | Zero build tooling, zero bundle cost, testable with the existing vitest+linkedom suite. Chosen baseline. |
| B. Incremental Vue islands | A view mounts a Vue app into one panel while routing, auth and data stay in `app.js` | Feasible later: components map 1:1 to Vue functional components; mount per view behind a flag; requires adding a build step or an ESM build of Vue. Reversible per view. |
| C. Full Nuxt rewrite | Rebuild the console as a Nuxt app | Rejected for now: no SEO need behind auth, large migration surface (30+ tool views), high regression risk against the evidence rules, and no roadmap requirement that needs it. |

## 3. Incremental migration plan (if ever started)

1. Keep `design-system.js` as the contract; a Vue island must render the same classes and tokens (verified by the same tests).
2. Migrate one low-risk view end-to-end (e.g. a decision hub) behind a feature flag, keeping the hash router, Keycloak session and evidence-first rules unchanged.
3. Measure: bundle cost, test continuity, accessibility parity (keyboard/focus/reduced motion per U02.05).
4. Only then consider a second view; a full Nuxt migration would remain a deliberate later decision, never a hidden dependency of a feature tranche.

## 4. Consequences

- Any roadmap item (U02.04 contextual explanations, U02.05 accessibility acceptance) can be delivered with the current stack; none requires the rewrite.
- New UI code should import from `design-system.js` instead of re-implementing cards, notices or dialogs; `visuals.js`/`render.js` remain the lower-level layers the module wraps.
- The design system inherits the evidence rules: missing observations stay missing (`dsEvidence` shows the reason, `dsStateBadge` keeps unknown states explicit), approvals are never automatic (`dsApproval` requires an explicit action).
- Tests: `tests/design-system.test.ts` locks the component contracts, the FR/EN dictionary parity, the reused visual classes and this ADR's no-rewrite conclusion.
