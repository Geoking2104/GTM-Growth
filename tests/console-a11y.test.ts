import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";

const read = (file: string) => readFileSync(file, "utf8");

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); vi.doUnmock("../site/console/auth.js"); });

it("documents the keyboard, focus and reduced-motion contract (U02.05)", () => {
  const app = read("site/console/app.js");
  const html = read("site/console/index.html");
  const css = read("site/console/shell.css");
  const i18n = read("site/console/i18n.js");
  // In-place navigation: the panel is the explicit keyboard focus target.
  expect(app).toContain('panel.id = "c-panel"');
  expect(app).toContain('panel.setAttribute("tabindex", "-1")');
  expect(app).toContain("function focusPanel()");
  // Focus moves to the panel on every exit path of show(), after the first paint.
  expect((app.match(/focusPanel\(\)/g) ?? []).length).toBeGreaterThanOrEqual(5);
  // Keyboard: palette arrows, Enter, Esc; Esc also closes the navigation drawer.
  expect(app).toContain("e.key === 'ArrowDown'");
  expect(app).toContain("e.key === 'ArrowUp'");
  expect(app).toContain("$('.app-side').classList.remove('is-nav-open')");
  // Skip link, main landmark and live area announcement.
  expect(html).toContain('class="skip-link"');
  expect(html).toContain('data-i18n="skipToContent"');
  expect(html).toContain('href="#c-panel"');
  expect(html).toMatch(/<main class="app-main">/);
  expect(html).toContain('id="c-crumb" aria-live="polite"');
  // Bilingual dictionary entry with FR/EN parity.
  expect(i18n).toContain('skipToContent: "Aller au contenu principal"');
  expect(i18n).toContain('skipToContent: "Skip to main content"');
  // Consistent visual behavior: visible keyboard focus, reduced motion, breakpoints.
  expect(css).toMatch(/:is\(a, button, select, input, textarea, summary\):focus-visible/);
  expect(css).toContain("prefers-reduced-motion: reduce");
  expect(css).toContain(".skip-link");
  for (const bp of ["max-width: 900px", "max-width: 720px", "max-width: 640px"]) expect(css).toContain(bp);
});

it.each(["fr", "en"])("navigates every area without a page reload and keeps keyboard targets in %s", async lang => {
  const { document, window } = parseHTML(readFileSync("site/console/index.html", "utf8"));
  Object.defineProperty(window.HTMLSelectElement.prototype, "value", {
    configurable: true,
    get() { return [...this.options].find(o => o.selected)?.value || ""; },
    set(value: string) { for (const option of this.options) option.selected = option.value === value; },
  });
  const memory = new Map<string, string>();
  const storage = { getItem: (key: string) => key.startsWith("gtm-console-wizard") ? "1" : memory.get(key) || "", setItem: (key: string, value: string) => memory.set(key, value), removeItem: (key: string) => memory.delete(key) };
  const location = { pathname: "/console/", search: `?lang=${lang}`, hash: "#geo", hostname: "localhost", href: `http://localhost/console/?lang=${lang}#geo`, reload: vi.fn(), replace: vi.fn() };
  vi.stubGlobal("document", document); vi.stubGlobal("window", window); vi.stubGlobal("Node", window.Node);
  vi.stubGlobal("location", location); vi.stubGlobal("history", { replaceState: (_a: unknown, _b: string, hash: string) => { location.hash = hash; } });
  vi.stubGlobal("localStorage", storage); vi.stubGlobal("sessionStorage", storage);
  vi.stubGlobal("FormData", class {
    constructor(private form: HTMLFormElement) {}
    *[Symbol.iterator]() { for (const input of this.form.querySelectorAll<HTMLInputElement>("[name]")) yield [input.name, input.value]; }
  });
  vi.doMock("../site/console/auth.js", () => ({ handleRedirect: async () => ({}), accessToken: async () => "fixture-only", currentTenant: () => null, setTenant: vi.fn(), accountConsoleUrl: () => "#tracking", login: vi.fn(), logout: vi.fn() }));
  const tenant = { id: "acme", name: "Acme", domains: ["example.com"], gscProperties: [], ga4Properties: [], bingSites: [], gtmContainers: [], clarityProjects: [] };
  const fetcher = vi.fn(async (url: string, options?: { headers?: Record<string, string> }) => {
    const json = (value: unknown, ok = true, status = 200) => ({ ok, status, json: async () => value });
    if (url.endsWith("/me")) return json({ tenant: options?.headers?.["X-Tenant"] === "acme" ? tenant : null, platformAdmin: true, memberships: [{ id: "acme", role: "tenant-admin" }] });
    if (url.endsWith("/reports")) return json({ reports: [] });
    if (url.endsWith("/datasets")) return json({ datasets: [] });
    if (url.endsWith("/competition/state")) return json({ panels: {}, actions: [] });
    if (url.endsWith("/visibility/prompts")) return json({ prompts: [], engines: [] });
    if (url.endsWith("/visibility/runs")) return json({ runs: [] });
    if (url.endsWith("/rank/keywords")) return json({ board: [] });
    if (url.endsWith("/ops/alerts")) return json({ alerts: [] });
    if (url.endsWith("/platform/tenants")) return json({ tenants: [] });
    if (url.endsWith("/ai-tracker/status")) return json({ enabled: true, engines: [] });
    if (url.endsWith("/ai-tracker/brands")) return json({ brands: [] });
    if (url.endsWith("/ai-tracker/prompts")) return json({ prompts: [] });
    if (url.endsWith("/ai-tracker/runs")) return json({ runs: [], nextCursor: null });
    if (url.endsWith("/ai-tracker/opportunities")) return json({ opportunities: [] });
    if (url.endsWith("/ai-tracker/engine-settings")) return json({ engines: [] });
    if (url.endsWith("/tracking/status")) return json({ serviceAccount: {}, gsc: {}, ga4: {}, bing: {}, gtm: {} });
    if (url.endsWith("/geo/llms")) return json({ validation: { checks: [] }, drift: { error: "Fixture: no sitemap" } });
    return json({ error: "Fixture: source unavailable" }, false, 503);
  });
  vi.stubGlobal("fetch", fetcher);
  await import("../site/console/app.js");
  await vi.waitFor(() => expect(document.querySelector(".c-out .c-raw")).toBeTruthy());
  // The panel is mounted with an explicit keyboard focus target and the skip
  // link points to it, translated for the active language.
  const panel = document.querySelector("#c-panel")!;
  expect(panel.getAttribute("role")).toBe("tabpanel");
  expect(panel.getAttribute("tabindex")).toBe("-1");
  const skip = document.querySelector<HTMLAnchorElement>(".skip-link")!;
  expect(skip.getAttribute("href")).toBe("#c-panel");
  expect(skip.textContent).toBe(lang === "fr" ? "Aller au contenu principal" : "Skip to main content");
  expect(document.querySelector("#c-crumb")?.getAttribute("aria-live")).toBe("polite");
  expect(document.querySelector("main.app-main")).toBeTruthy();
  // Hash navigation renders in place: the area changes, the page never reloads.
  const nav = [...document.querySelectorAll<HTMLAnchorElement>(".app-nav a")];
  expect(nav.length).toBe(9);
  for (const link of nav) {
    link.click();
    // Wait for the area render to settle (no loading placeholder), like the
    // navigation suite: a fire-and-forget render still in flight when the
    // harness removes the DOM globals would surface as an unhandled error.
    await vi.waitFor(() => {
      expect(document.querySelector("[role=tabpanel]")?.textContent?.length, link.hash).toBeGreaterThan(25);
      expect(document.querySelector("[role=tabpanel]")?.querySelector(".c-loading")).toBeNull();
    });
  }
  location.hash = "#settings/agents";
  window.dispatchEvent(new window.Event("hashchange"));
  await vi.waitFor(() => expect(document.querySelector("#c-crumb")?.textContent).toBe(lang === "fr" ? "Sources & Espace" : "Sources & Workspace"));
  // Let the settings area render settle before the test ends, for the same
  // reason as the loop above: pending renders must not outlive the stubs.
  await vi.waitFor(() => expect(document.querySelector("[role=tabpanel] .c-loading")).toBeNull());
  expect(location.reload).not.toHaveBeenCalled();
  // Esc closes the navigation drawer and hands the state back to the toggle.
  const side = document.querySelector(".app-side")!;
  const toggle = document.querySelector("#c-nav-toggle")!;
  side.classList.add("is-nav-open");
  toggle.setAttribute("aria-expanded", "true");
  const escape = new window.Event("keydown");
  Object.defineProperty(escape, "key", { value: "Escape" });
  document.dispatchEvent(escape);
  expect(side.classList.contains("is-nav-open")).toBe(false);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
}, 30000);
