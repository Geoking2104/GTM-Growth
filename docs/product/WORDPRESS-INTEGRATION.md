# WordPress integration & plugin distribution (C02.04)

Official GPL-2.0-or-later WordPress plugin (`integrations/wordpress/gtm-growth/`) paired with scoped workspace tokens, site health heartbeats, and console management under **Sources & Workspace → Connections & Status** (`#settings/sources`).

## Console routes (POST, tenant membership required)

| Route | Who | Purpose |
| --- | --- | --- |
| `/api/console/decision/wordpress/status` | member | Returns feature flag state, capabilities (plugin version, WP/PHP compatibility, scopes), workspace tokens (prefix + metadata only), connected sites, and recent security events. |
| `/api/console/decision/wordpress/tokens/create` | admin | Issues a scoped, expirable workspace token (`gtmw_…`), optionally pinned to an HTTPS site URL. Shown once; stored as SHA-256 hash only. |
| `/api/console/decision/wordpress/tokens/revoke` | admin | Immediately revokes a token (`confirmed: true`) and marks linked sites as `revoked`. |
| `/api/console/decision/wordpress/sites/disconnect` | admin | Disconnects a connected site (`confirmed: true`) and revokes its token. |
| `/api/console/decision/wordpress/plugin-zip` | member | Builds and returns the reproducible `gtm-growth-wordpress-1.0.0.zip` archive with its SHA-256 digest. |

## Plugin API routes (POST, scoped Bearer token, rate-limited)

Mounted at `/api/integrations/wordpress` (returns `503 WORDPRESS_INTEGRATION_DISABLED` unless `WORDPRESS_INTEGRATION_ENABLED=true`):

| Route | Required scope | Purpose |
| --- | --- | --- |
| `/api/integrations/wordpress/connect` | valid token | Verifies token + pinned HTTPS origin, registers site, and returns workspace name, granted scopes, and WP/PHP compatibility verdict. |
| `/api/integrations/wordpress/heartbeat` | `telemetry:heartbeat` | Updates WP/PHP/plugin versions, consent mode, and boolean GTM/GA4/white-label flags (zero visitor PII). |
| `/api/integrations/wordpress/disconnect` | valid token | Revokes the calling token and marks the site `disconnected`. |
| `/api/integrations/wordpress/uninstall` | valid token | Called by `uninstall.php`; revokes the calling token, marks the site `disconnected`, and records `uninstallReportedAt`. |

## WordPress plugin features

- **License & compatibility**: GPL-2.0-or-later, WordPress 6.0–6.7, PHP 8.0+, bilingual EN/FR (`languages/gtm-growth.pot`, `gtm-growth-fr_FR.po`, `gtm-growth-fr_FR.mo`).
- **Consent-aware tracking**: initializes Google Consent Mode v2 defaults to denied (`ad_storage`, `analytics_storage`, `ad_user_data`, `ad_personalization`) and supports strict wait-for-CMP-consent (default), WP Consent API (`wp_has_consent('statistics')`), or Consent Mode v2.
- **White-label display**: agencies can replace the GTM Growth label with their agency name in the WordPress admin settings screen, dashboard health widget, and `[gtm_growth_report]` shortcode.
- **Clean uninstall**: `uninstall.php` notifies `/api/integrations/wordpress/uninstall` to revoke the token and deletes all `gtm_growth_*` options, transients, and scheduled cron hooks.
- **Reproducible packaging**: `pnpm run wp:build-zip` builds `dist/gtm-growth-wordpress-1.0.0.zip` with fixed timestamps and sorted entries.

## Configuration

| Variable | Meaning |
| --- | --- |
| `WORDPRESS_INTEGRATION_ENABLED` | `true` enables token issuance and `/api/integrations/wordpress/*` endpoints. Default `false`. |
| `WORDPRESS_INTEGRATION_DB_PATH` | SQLite database file (defaults next to the decision store). |
| `REPORT_PUBLIC_ORIGIN` / `MCP_PUBLIC_ORIGIN` | Public HTTPS origin displayed in console setup instructions (default `https://gtm.kayroslab.com`). |
