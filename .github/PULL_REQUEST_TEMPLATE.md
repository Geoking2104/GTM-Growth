<!-- Spec §12.2: every PR links requirement IDs and evidence. Keep FR/EN parity where UI text changes. -->

## Requirement

<!-- Requirement ID(s) from docs/product/GTM-GROWTH-MASTER-SPECIFICATION.md or the tracking issue, e.g. U01.03 -->

## Current evidence

<!-- What exists on current main; why this change is needed; links to prior PRs/issues -->

## Scope / non-goals

<!-- What this PR intentionally does not do; deployment prerequisites, flags, operator steps -->

## Definition of done (spec §9.3)

- [ ] Requirement IDs and acceptance evidence linked; scope and exclusions documented
- [ ] Current implementation reviewed; existing contracts reused; no competing module without ADR
- [ ] Tests pass: frozen pnpm install, build, typecheck, lint, test, docs/site checks, relevant integration and browser suites
- [ ] Permissions, consent, data retention and feature flags tested, including failure states
- [ ] EN/FR, responsive and accessibility acceptance completed where UI applies
- [ ] Source status distinguished from deployed status and customer validation
- [ ] README/capability manifest/changelog updated consistently; operational instructions and rollback documented
- [ ] No credential or customer data exposed in fixtures, screenshots, logs or artifacts
