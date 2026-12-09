import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const file = (path: string): string => readFileSync(join(process.cwd(), "site", path), "utf8");

describe("U01.06 — cloud conversion and re-entry", () => {
  const billing = file("console/billing.js");

  it("packages the free self-hosted offer beside cloud plans", () => {
    expect(billing).toContain("Open Source · auto-hébergé");
    expect(billing).toContain("Open Source · self-hosted");
    expect(billing).toContain('fr ? "0 €" : "€0"');
    expect(billing).toContain("https://github.com/Geoking2104/GTM-Growth/blob/main/README.md");
    expect(billing).toContain("cards.append(openCard);");
  });

  it("keeps saved progress and a free exit path, without coercion (spec §3.1, §3.10)", () => {
    expect(billing).toContain("Le moteur open source reste gratuit");
    expect(billing).toContain("The open-source engine stays free");
    expect(billing).toContain("Votre progression (audits, sources connectées, scénarios) reste enregistrée");
    expect(billing).toContain("Your progress (audits, connected sources, scenarios) stays saved");
    expect(billing).toContain("auto-héberger à tout moment");
    expect(billing).toContain("self-host at any time");
  });

  it("keeps checkout gated behind operator approval", () => {
    expect(billing).toContain("status.checkoutEnabled && status.enrolled && admin && termsUrl && status.termsVersion && status.limitsVersion");
    expect(billing).toContain("checkoutAvailable && !status.plan && !pendingReturn");
    expect(billing).toContain("Subscriptions are not yet open");
    expect(billing).toContain("Les souscriptions ne sont pas encore ouvertes");
  });
});
