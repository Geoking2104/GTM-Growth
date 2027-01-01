import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (rel: string) => fs.readFileSync(path.resolve(rel), "utf8");

describe("WordPress integration UI & plugin static contract (C02.04)", () => {
  it("complies with strict CSP (style-src 'self') and safe DOM rules", () => {
    const js = read("site/console/wordpress-integration.js");
    expect(js).not.toMatch(/\.innerHTML\s*=/);
    expect(js).not.toMatch(/\.style\./);
    expect(js).not.toMatch(/style\s*=/i);
    expect(js).not.toMatch(/insertAdjacentHTML/);
  });

  it("uses solid blue #2563eb CTA buttons with white text and equal heights", () => {
    const css = read("site/console/wordpress-integration.css");
    expect(css).toContain("#2563eb");
    expect(css).toContain("color:#fff");
    expect(css).toContain("background-image:none");
    expect(css).toContain("min-height:40px");

    const wpCss = read("integrations/wordpress/gtm-growth/assets/admin.css");
    expect(wpCss).toContain("#2563eb");
    expect(wpCss).toContain("color: #fff");
    expect(wpCss).toContain("min-height: 40px");
  });

  it("wires the panel into Settings -> Sources and console index.html without changing nav areas", () => {
    const app = read("site/console/app.js");
    const html = read("site/console/index.html");
    expect(app).toContain('import { renderWordPressIntegration } from "./wordpress-integration.js"');
    expect(app).toContain("area === 'settings' && view.id === 'sources'");
    expect(app).toContain("renderWordPressIntegration");
    expect(html).toContain('href="wordpress-integration.css"');
  });

  it("maintains FR/EN parity in console panel and WordPress plugin translation files", () => {
    const js = read("site/console/wordpress-integration.js");
    const calls = [...js.matchAll(/\bL\(\s*(["'`])([\s\S]*?)\1\s*,\s*(["'`])([\s\S]*?)\3\s*,?\s*\)/g)];
    expect(calls.length).toBeGreaterThan(40);
    for (const m of calls) {
      expect(m[2].trim().length).toBeGreaterThan(0);
      expect(m[4].trim().length).toBeGreaterThan(0);
    }

    const pot = read("integrations/wordpress/gtm-growth/languages/gtm-growth.pot");
    const po = read("integrations/wordpress/gtm-growth/languages/gtm-growth-fr_FR.po");
    const potIds = [...pot.matchAll(/^msgid "(.+)"$/gm)].map((m) => m[1]);
    expect(potIds.length).toBeGreaterThan(40);
    for (const id of potIds) {
      expect(po).toContain(`msgid "${id}"`);
    }
    const emptyTranslations = [...po.matchAll(/^msgid "(.+)"\nmsgstr ""$/gm)];
    expect(emptyTranslations).toHaveLength(0);

    const mo = fs.readFileSync(path.resolve("integrations/wordpress/gtm-growth/languages/gtm-growth-fr_FR.mo"));
    expect(mo.readUInt32LE(0)).toBe(0x950412de);
  });

  it("meets WordPress plugin security, GPL license, capability, nonce, and uninstall requirements", () => {
    const phpFiles = [
      "integrations/wordpress/gtm-growth/gtm-growth.php",
      "integrations/wordpress/gtm-growth/includes/class-gtm-growth-api.php",
      "integrations/wordpress/gtm-growth/includes/class-gtm-growth-frontend.php",
      "integrations/wordpress/gtm-growth/includes/class-gtm-growth-admin.php",
      "integrations/wordpress/gtm-growth/uninstall.php",
    ];
    for (const file of phpFiles) {
      const src = read(file);
      expect(src).toMatch(/defined\(\s*'(?:ABSPATH|WP_UNINSTALL_PLUGIN)'\s*\)/);
      expect(src).not.toMatch(/style\s*=\s*"/i);
    }

    const main = read("integrations/wordpress/gtm-growth/gtm-growth.php");
    expect(main).toContain("GPL-2.0-or-later");
    expect(main).toContain("Text Domain:       gtm-growth");
    expect(main).toContain("Requires at least: 6.0");
    expect(main).toContain("Requires PHP:      8.0");

    const admin = read("integrations/wordpress/gtm-growth/includes/class-gtm-growth-admin.php");
    expect(admin).toContain("current_user_can( 'manage_options' )");
    expect(admin).toContain("wp_nonce_field(");
    expect(admin).toContain("check_admin_referer(");
    expect(admin).toContain("esc_html__(");
    expect(admin).toContain("esc_attr(");
    expect(admin).toContain("esc_url(");

    const uninstall = read("integrations/wordpress/gtm-growth/uninstall.php");
    expect(uninstall).toContain("WP_UNINSTALL_PLUGIN");
    expect(uninstall).toContain("disconnect( true )");
    expect(uninstall).toContain("delete_option( GTM_GROWTH_OPTION_KEY )");
    expect(uninstall).toContain("delete_option( GTM_GROWTH_TOKEN_OPTION )");
    expect(uninstall).toContain("delete_option( GTM_GROWTH_STATUS_OPTION )");
  });
});
