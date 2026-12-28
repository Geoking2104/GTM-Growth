import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("self-serve onboarding and agency console UI", () => {
  const files = ["site/console/self-serve-onboarding.js", "site/console/agency-distribution.js"];
  it("uses no inline styles and no unsanitized HTML", () => {
    for (const f of files) {
      const src = read(f);
      expect(src).not.toMatch(/\.style\b/);
      expect(src).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML/);
      expect(src).not.toMatch(/style="/);
    }
    for (const f of ["site/console/self-serve-onboarding.css", "site/console/agency-distribution.css"]) {
      expect(read(f)).toContain("#2563eb");
      expect(read(f)).toContain("color:#fff");
      expect(read(f)).toContain("min-height:40px");
    }
  });
  it("keeps FR and EN strings paired", () => {
    for (const f of files) {
      const src = read(f);
      const calls = src.match(/(?<!= )\bL\(/g) ?? [];
      expect(calls.length).toBeGreaterThan(5);
      const unpaired = [...src.matchAll(/\bL\(/g)].filter((m) => m.index! > 0 && src[m.index! - 2] !== "=").filter((m) => {
        let depth = 0, quote = "", comma = false;
        for (let i = m.index! + 1; i < src.length; i++) {
          const c = src[i];
          if (quote) { if (c === "\\") i++; else if (c === quote) quote = ""; continue; }
          if (c === '"' || c === "'" || c === "`") { quote = c; continue; }
          if (c === "(" || c === "[" || c === "{") depth++;
          else if (c === ")" || c === "]" || c === "}") { depth--; if (depth === 0) return !comma; }
          else if (c === "," && depth === 1) comma = true;
        }
        return true;
      });
      expect(unpaired.map((m) => src.slice(m.index!, m.index! + 60))).toEqual([]);
    }
  });
  it("is wired into the pending-workspace state and the portfolio, and loads its stylesheets", () => {
    const app = read("site/console/app.js");
    expect(app).toContain("renderSelfServeOnboarding");
    expect(app).toContain("renderAgencyDistribution");
    expect(app).toContain("Compte créé · espace en attente");
    expect(app).toContain("rattaché à aucun tenant actif");
    const html = read("site/console/index.html");
    expect(html).toContain("self-serve-onboarding.css");
    expect(html).toContain("agency-distribution.css");
  });
});
