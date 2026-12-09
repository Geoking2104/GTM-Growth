# Branch inventory — T02.01 reviewed manifest

Generated from the GitHub API on **2026-12-09** as Phase 1 deliverable of
[`docs/product/GTM-GROWTH-MASTER-SPECIFICATION.md`](../product/GTM-GROWTH-MASTER-SPECIFICATION.md),
workstream **T02.01**. **160 branches**, none currently protected by
branch-protection rules. This manifest proposes dispositions only;
**no ref is deleted without explicit owner approval** (T02.01:
"delete only approved redundant refs", T02.02 dispositions in
[`PR-DISPOSITIONS.md`](PR-DISPOSITIONS.md)).

## Disposition categories

| Category | Meaning | Action |
| --- | --- | --- |
| `open-PR head` | Head branch of an open pull request | **Preserve** until the PR is merged or closed |
| `recently merged` | Branch whose PR was squash-merged into main | Delete after owner approval (content is on main) |
| `merged / stale candidate` | No open PR; unique commits not yet reviewed | Review unique commits vs main before any decision; delete only after approval |

## Inventory by prefix

### `feat` (82 branches)

| Branch | HEAD | Proposed disposition |
| --- | --- | --- |
| `feat/actions-panel-r11` | `736479f540` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/aeo-writer-r8` | `5dbdcfd980` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/ai-crawler-analytics-r6` | `d8bc9bc633` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/ai-observation-citation-gaps` | `ef20883c80` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/ai-tracker-natif` | `2a807e7d6b` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/ai-visibility-providers` | `671b1cad8e` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/apply-mode-spec-core` | `dff2bfd853` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/apply-wordpress-writer` | `befed79b52` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/audit-before-after` | `cf00ae531c` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/audit-signup-flow` | `f4ffe34393` | `open-PR head` — PR #161 (preserve) |
| `feat/campaign-studio-20261120` | `15ed88bffc` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/clarity-head` | `1b3eb58aae` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/community-french-english` | `32458a1d8f` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/community-welcome-locale` | `9445461024` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/consented-public-analytics` | `6a448c1acc` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/console-coach-20261120` | `dfaae4cbd5` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/console-decision-cockpit` | `fb2410a16a` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/console-decision-workflows` | `52ab790f01` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/console-keycloak-roadmap` | `d206e0402e` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/console-search-analytics` | `9712ef6252` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/console-unified-design` | `15523395a4` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/console-visibility-loop` | `a7fa3c763b` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/console-visual-catalog` | `bf6c54d166` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/consultation-readme-landing` | `b969f7f011` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/crm-customer-timeline` | `c4d78d440a` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/customer-journey-website` | `daf35ef629` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/forum-community-brand-and-categories` | `100486d7e3` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/free-console-recommendations` | `e2eda5900a` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/free-report-360` | `89d03e957c` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/frontend-bilingual-consistency` | `9773a87bcf` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/gbp-retail-dashboard` | `15ed38b776` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/geo-score-v2-core` | `ff6296de70` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/geo-v2-evidence-score-cli` | `e878a1002f` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/geo-v2-isolated-playwright-worker` | `50f5c5a2e7` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/geo-v2-playwright-isolation-pilot` | `09d617183c` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/growth-intelligence-homepage` | `c946ed3b9c` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/gtm-container-mtlj6wsm` | `078c87d6c1` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/hero-ai-logos` | `a88f66b759` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/home-community-link` | `9c413c37d7` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/impact-timeline-whitelabel` | `98de2e3bd1` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/journey-data-agent-slack` | `709c71e5de` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/keycloak-site-theme` | `45a06bf8a7` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/local-seo-workspace` | `be08d141f3` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/market-backlinks-r5` | `ad3bc038fc` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/market-data-bridge-r4` | `554ec0a4a4` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/market-data-panel-r4` | `7a092904b7` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/marketing-feature-cards-with-screens` | `cd927ec9ff` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/mcp-cursor-oauth-discovery` | `92a321c76d` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/mcp-oauth-keycloak` | `b10058272e` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/mollie-cloud-subscriptions` | `86dc3e00a3` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/onboarding-profile-schema` | `230c0938ac` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/onboarding-wizard` | `39d3e4e32e` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/open-source-seo-foundations` | `674040a20b` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/pap-operations-r11` | `dd856d2174` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/pap-read-pilot` | `1e2ff3fd57` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/partner-cost-metering-r10` | `663c43c48d` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/pdf-channel-gantt` | `b33163e9f0` | `open-PR head` — PR #143 (preserve) |
| `feat/preapproved-actions-r11` | `07606a35ca` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/public-read-category-donuts` | `8b1c3455f2` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/r1-tracker-imports` | `033d2c128b` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/r1-visibility-panel` | `390a9c28b0` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/r2-citation-gaps-panel` | `842b37c999` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/r4-market-data-bridge` | `5ba163fc1c` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/r9-impact-timeline-panel` | `2ac12d9dfd` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/reliable-audit-pilot` | `7b2b8b40f4` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/replace-gtm-brand-mark` | `0bb15cc7bb` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/report360-geo-v2-evidence` | `64820d696a` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/report-email-otp-downloads` | `187bb27044` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/restore-onboarding` | `f44792fe9d` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/scheduled-follow-ups` | `ed9b71e5a4` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/seo-journey-free-console` | `f6dc2a39d7` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/sitewide-illustrated-cards` | `676d44e1f9` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/social-toolkit-zenml` | `20713f8e23` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/sync-google-api-key` | `2295ccebf8` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/technical-seo-health` | `c11aad2bc5` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/trust-pack-r10` | `91ca6b4da1` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/visibility-audit-fixes` | `2682b71dee` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/visibility-stack-editorial-impact` | `329185d138` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/visual-free-read-dashboard` | `0de6999bc9` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/visual-growth-homepage` | `8f443a26e5` | `merged / stale candidate` — review unique commits, delete only after approval |
| `feat/vps-memory-budgets` | `32a4c3e1cd` | `open-PR head` — PR #157 (preserve) |
| `feat/website-reading-guides` | `3a152abc48` | `merged / stale candidate` — review unique commits, delete only after approval |

### `fix` (29 branches)

| Branch | HEAD | Proposed disposition |
| --- | --- | --- |
| `fix/billing-journey-consents` | `f1182d0a75` | `open-PR head` — PR #140 (preserve) |
| `fix/brand-contact-fields` | `845c0adaef` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/console-accents-logo-progress` | `d9979ebc11` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/console-brand-navigation` | `257b205449` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/console-login-fallback` | `e74a5e50c4` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/console-login-robust` | `f5d0e20323` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/console-navigation-data-guidance` | `228dd7fd47` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/contextual-customer-journey` | `98bc157c6c` | `open-PR head` — PR #45 (preserve) |
| `fix/donut-csp` | `d88b4a98f1` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/forum-branding-upload-temp` | `56069a85ac` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/forum-openseo-community-guide` | `d132118d44` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/hero-ai-logos-and-step-ctas` | `0a4041d8a9` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/home-sample-audit-copy` | `b61c61bd1f` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/keycloak-brand-continuity` | `a28f3bab1d` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/keycloak-provisioner-description` | `e4b6fe231d` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/landing-en-fr-parity` | `d73be0cf54` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/lead-form-data-volume` | `21f3128730` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/llm-account-connection` | `7f37885443` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/local-dashboard-evidence` | `46484dc5df` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/overview-claude-grok-readiness-20261120` | `6e9891d875` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/p0-continuous-availability` | `02a38ea735` | `open-PR head` — PR #160 (preserve) |
| `fix/p0-production-readiness-probes` | `14844b6c85` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/public-read-fresh-rerun` | `8a6492a454` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/public-read-v2-score` | `319cfa4e11` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/remove-homepage-indexnow-keygen` | `bc88aa029f` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/responsive-audit-search` | `1b0880b5c8` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/studio-javascript-mime-20261120` | `b48060affe` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/v2-jargon-home-exports` | `b770115341` | `merged / stale candidate` — review unique commits, delete only after approval |
| `fix/version-homepage-assets-20261126` | `5dc41c48e9` | `merged / stale candidate` — review unique commits, delete only after approval |

### `ops` (16 branches)

| Branch | HEAD | Proposed disposition |
| --- | --- | --- |
| `ops/enable-report-access` | `b0b9884130` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/forum-dns-validation` | `333c6edfd9` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/forum-dualstack-ingress` | `af96997861` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/forum-first-local-owner` | `6d1613d30b` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/forum-first-login` | `aa8560c390` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/forum-gtm-mail-readiness` | `0f50d698c9` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/forum-id-callback-observation` | `a398f19c8d` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/forum-local-smtp-probe` | `d069b99570` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/forum-provider-connectivity` | `e35c6125bc` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/forum-provider-ipv6` | `3de9399cb7` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/forum-provider-socket` | `04a51afa8b` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/install-gtm-forum` | `cb6a6c9100` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/nginx-mcp-wellknown` | `db36e635a0` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/prebuilt-vps-release` | `2c0f9dee47` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/verify-forum-identity-mail` | `da1fcb4ba9` | `merged / stale candidate` — review unique commits, delete only after approval |
| `ops/vps-infra-diagnostics` | `c23c1674d3` | `merged / stale candidate` — review unique commits, delete only after approval |

### `codex` (14 branches)

| Branch | HEAD | Proposed disposition |
| --- | --- | --- |
| `codex/console-background-platform` | `7a721a8b76` | `merged / stale candidate` — review unique commits, delete only after approval |
| `codex/deployment-cleanup` | `c5bf1f9cd4` | `open-PR head` — PR #148 (preserve) |
| `codex/durable-visibility-collection` | `87b153e321` | `merged / stale candidate` — review unique commits, delete only after approval |
| `codex/gtm-container-discovery` | `21dc8ad8d6` | `merged / stale candidate` — review unique commits, delete only after approval |
| `codex/gtm-growth-render-core` | `153c732363` | `merged / stale candidate` — review unique commits, delete only after approval |
| `codex/gtm-service-account-access` | `8a6b0bf82f` | `merged / stale candidate` — review unique commits, delete only after approval |
| `codex/nontechnical-onboarding` | `234cce280f` | `open-PR head` — PR #1 (preserve) |
| `codex/onboarding-privacy-navigation` | `fef6f5553e` | `merged / stale candidate` — review unique commits, delete only after approval |
| `codex/pnpm-release-foundation` | `8032d150fc` | `merged / stale candidate` — review unique commits, delete only after approval |
| `codex/site-refresh-november` | `d35ff22a3e` | `merged / stale candidate` — review unique commits, delete only after approval |
| `codex/tenant-registry-transactions` | `a5e5c445b0` | `merged / stale candidate` — review unique commits, delete only after approval |
| `codex/visibility-comparable-periods` | `77d7595f83` | `merged / stale candidate` — review unique commits, delete only after approval |
| `codex/visibility-editorial-impact` | `5d04970ad1` | `merged / stale candidate` — review unique commits, delete only after approval |
| `codex/visibility-evidence-coverage` | `4df08152c4` | `merged / stale candidate` — review unique commits, delete only after approval |

### `docs` (7 branches)

| Branch | HEAD | Proposed disposition |
| --- | --- | --- |
| `docs/ai-tracker-changelog-capabilities` | `28090fd9da` | `merged / stale candidate` — review unique commits, delete only after approval |
| `docs/campaign-studio-jointjs-spec-20261120` | `d710a97668` | `merged / stale candidate` — review unique commits, delete only after approval |
| `docs/customer-journey-reading-tracks` | `5f970f9783` | `merged / stale candidate` — review unique commits, delete only after approval |
| `docs/geo-v2-renderer-register` | `b6ba71465b` | `merged / stale candidate` — review unique commits, delete only after approval |
| `docs/native-growth-workspace` | `769b29e374` | `merged / stale candidate` — review unique commits, delete only after approval |
| `docs/ovh-release-evidence-2026-11-24` | `3cdab5044a` | `merged / stale candidate` — review unique commits, delete only after approval |
| `docs/vps-upgrade-8gb` | `7f84f3118c` | `open-PR head` — PR #135 (preserve) |

### `(no prefix)` (5 branches)

| Branch | HEAD | Proposed disposition |
| --- | --- | --- |
| `ecommerce-connectors` | `cad7f60789` | `merged / stale candidate` — review unique commits, delete only after approval |
| `geo-v2-shared-criteria` | `a6eadd536e` | `open-PR head` — PR #146 (preserve) |
| `main` | `1e2634f631` | `release/protected` — default branch |
| `mcp-geo-report-pdf` | `4c94194db4` | `open-PR head` — PR #149 (preserve) |
| `report360-exec-summary-and-chantiers` | `cd0bd6df97` | `open-PR head` — PR #145 (preserve) |

### `chore` (3 branches)

| Branch | HEAD | Proposed disposition |
| --- | --- | --- |
| `chore/manual-production-deploy` | `99e2123551` | `merged / stale candidate` — review unique commits, delete only after approval |
| `chore/vps-mcp-token-escrow` | `8be23ce6e2` | `merged / stale candidate` — review unique commits, delete only after approval |
| `chore/vps-readonly-diagnostics` | `52fea8b740` | `open-PR head` — PR #25 (preserve) |

### `copy` (2 branches)

| Branch | HEAD | Proposed disposition |
| --- | --- | --- |
| `copy/customer-visibility-homepage-20261126` | `eacbc09a6f` | `merged / stale candidate` — review unique commits, delete only after approval |
| `copy/homepage-data-logos-20261126` | `03aee065ee` | `merged / stale candidate` — review unique commits, delete only after approval |

### `design` (1 branches)

| Branch | HEAD | Proposed disposition |
| --- | --- | --- |
| `design/illustrated-feature-catalog-20261126` | `cd5c228635` | `merged / stale candidate` — review unique commits, delete only after approval |

### `ux` (1 branches)

| Branch | HEAD | Proposed disposition |
| --- | --- | --- |
| `ux/autoplay-homepage-carousel-20261126` | `393a27fca3` | `merged / stale candidate` — review unique commits, delete only after approval |

Total: **160 branches** (12 open-PR heads preserved).
