import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const file = (path: string): string => readFileSync(join(process.cwd(), "site", path), "utf8");

describe("U01.04 — progressive connector onboarding", () => {
  const guide = file("console/connector-guide.js");

  it("exposes one guide module per console capability area", () => {
    for (const id of ["gsc", "ga4", "bing", "gtm", "ai", "market", "crm", "social", "ecommerce", "local"]) {
      expect(guide).toContain(`id: "${id}"`);
    }
  });

  it("documents reason, permissions, prerequisites, fallback and CTA for every module", () => {
    expect((guide.match(/value: \[/g) ?? []).length).toBe(10);
    expect((guide.match(/permissions: \[/g) ?? []).length).toBe(10);
    expect((guide.match(/requirements: \[/g) ?? []).length).toBe(10);
    expect((guide.match(/fallback: \[/g) ?? []).length).toBe(10);
    expect((guide.match(/cta: \[/g) ?? []).length).toBe(10);
    // Bilingual pairs resolved at render time (FR/EN parity, spec §3.8).
    expect(guide).toContain("const L = (fr, en) => (LANG === \"fr\" ? fr : en);");
    expect(guide).toContain("Open AI visibility");
    expect(guide).toContain("Local presence (GBP)");
  });

  it("claims a connection state only when the tracking status proves it", () => {
    // Evidence rule (spec §3.2): only Search Console, GA4 and Bing derive a
    // connected/disconnected state from the status payload; everything else
    // stays "to verify" and never claims disconnection.
    expect(guide).toContain("d.gsc.hasAccess === true ? \"connected\" : \"disconnected\"");
    expect(guide).toContain("d.ga4.hasAccess === true ? \"connected\" : \"disconnected\"");
    expect(guide).toContain("d.bing.keyConfigured && d.bing.sites?.length ? \"connected\" : \"disconnected\"");
    const unknown = (guide.match(/status: \(\) => "unknown"/g) ?? []).length;
    expect(unknown).toBe(7);
    expect(guide).toContain('["à vérifier", "to verify"]');
  });

  it("links each CTA to an existing console route", () => {
    const routes = [...guide.matchAll(/cta: \["(#[a-z_/-]+)"/g)].map(m => m[1]);
    expect(routes).toEqual([
      "#tracking/settings", "#tracking/settings", "#tracking/settings", "#gtm",
      "#ai", "#market", "#crm", "#social", "#ecommerce", "#local_seo/network",
    ]);
    const app = file("console/app.js");
    for (const route of ["#gtm", "#ai", "#market", "#crm", "#social", "#ecommerce"]) {
      expect(app).toContain(`id: "${route.slice(1)}"`);
    }
    expect(file("console/local-dashboard-entry.js")).toContain("#local_seo/network");
  });

  it("is mounted by the Tracking status view with a local/import fallback (no mandatory provider)", () => {
    const analytics = file("console/analytics.js");
    expect(analytics).toContain("import { renderConnectorGuide } from \"./connector-guide.js\";");
    expect(analytics).toContain("out.push(renderConnectorGuide(d, state));");
    expect(guide).toContain("aucune clé payante obligatoire");
    expect(guide).toContain("No mandatory paid third-party data");
  });
});
