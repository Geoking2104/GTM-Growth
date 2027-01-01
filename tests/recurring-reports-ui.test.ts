import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("recurring reports console UI", () => {
  it("uses safe DOM and no inline styles", () => {
    const js = read("site/console/recurring-reports.js");
    expect(js).not.toMatch(/\.style\b/);
    expect(js).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML/);
    expect(js).toContain("DOMParser");
    expect(js).not.toContain("srcdoc");
  });
  it("pairs every FR/EN label", () => {
    const src = read("site/console/recurring-reports.js");
    const unpaired = [...src.matchAll(/\bL\(/g)].filter((m) => src[m.index! - 2] !== "=").filter((m) => {
      let depth = 0, quote = "", comma = false;
      for (let i = m.index! + 1; i < src.length; i++) {
        const c = src[i];
        if (quote) { if (c === "\\") i++; else if (c === quote) quote = ""; continue; }
        if (c === '"' || c === "'" || c === "`") { quote = c; continue; }
        if ("([{".includes(c)) depth++;
        else if (")]}".includes(c)) { depth--; if (depth === 0) return !comma; }
        else if (c === "," && depth === 1) comma = true;
      }
      return true;
    });
    expect(unpaired.map((m) => src.slice(m.index!, m.index! + 60))).toEqual([]);
  });
  it("is wired into Report Studio with blue equal-height CTAs", () => {
    expect(read("site/console/report-studio.js")).toContain("renderRecurringReports({api})");
    expect(read("site/console/index.html")).toContain("recurring-reports.css");
    const css = read("site/console/recurring-reports.css");
    expect(css).toContain("#2563eb");
    expect(css).toContain("min-height:40px");
  });
});
