=== GTM Growth ===
Contributors: kayroslab
Tags: analytics, google tag manager, ga4, seo, consent, white-label
Requires at least: 6.0
Tested up to: 6.7
Requires PHP: 8.0
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Connect WordPress to a GTM Growth workspace with scoped authorization, consent-aware GTM/GA4 tracking, white-label display, and clean uninstall revocation.

== Description ==

GTM Growth for WordPress links a WordPress site to a GTM Growth workspace without storing user credentials or granting broad administrative access.

Key features:

* **Scoped workspace tokens**: generate a dedicated token in the GTM Growth console, optionally pinned to your site URL, with explicit permissions and instant revocation.
* **Consent-aware GTM & GA4**: initializes Google Consent Mode v2 defaults to denied (`ad_storage`, `analytics_storage`, `ad_user_data`, `ad_personalization`) and supports strict wait-for-consent or WP Consent API integration.
* **Health & compatibility heartbeat**: reports WordPress, PHP, and plugin versions plus boolean GTM/GA4 and consent mode flags — zero visitor PII.
* **White-label display**: agencies can replace the GTM Growth label with their own brand name in the WordPress admin screen, dashboard widget, and `[gtm_growth_report]` shortcode.
* **Clean uninstall & revocation**: disconnecting or deleting the plugin notifies GTM Growth to revoke the token and deletes every `gtm_growth_*` option, transient, and scheduled hook.

== Installation ==

1. Download `gtm-growth-wordpress-1.0.0.zip` from your GTM Growth console (**Sources & Workspace → Connections & Status**).
2. In WordPress, go to **Plugins → Add New → Upload Plugin**, select the ZIP archive, and activate **GTM Growth**.
3. In the GTM Growth console, generate a scoped workspace token (copied once).
4. In WordPress, open **Settings → GTM Growth**, paste the token, and click **Connect workspace**.

== Frequently Asked Questions ==

= Does this plugin publish posts or modify content automatically? =
No. The plugin never publishes posts, never creates users, and never injects unvalidated arbitrary scripts.

= What happens when I uninstall the plugin? =
`uninstall.php` sends a revocation notice to GTM Growth so the workspace token is immediately invalidated, and removes all local `gtm_growth_*` options, transients, and cron hooks.

= Is French supported? =
Yes. The plugin ships with complete `fr_FR` translation files (`languages/gtm-growth-fr_FR.po` and `.mo`).

== Changelog ==

= 1.0.0 =
* Initial GPL-2.0-or-later release for GTM Growth C02.04.
* Scoped token connection, health heartbeat, consent-aware GTM/GA4 loader, white-label display, dashboard widget, shortcode, and uninstall revocation.
