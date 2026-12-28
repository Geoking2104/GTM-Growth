import { afterEach, describe, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";
import { readFileSync } from "node:fs";

function setupDom(lang = "fr") {
  const { document, window } = parseHTML(`<!doctype html><html lang="${lang}"><body></body></html>`);
  const store = new Map<string, string>();
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", window);
  vi.stubGlobal("Node", window.Node);
  vi.stubGlobal("location", { search: `?lang=${lang}`, pathname: "/console/", hash: "#social_listening" });
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  Object.defineProperty(window.HTMLSelectElement.prototype, "value", {
    configurable: true,
    get() { return [...this.options].find((o: HTMLOptionElement) => o.selected)?.value || this.options[0]?.value || ""; },
    set(value: string) { for (const option of this.options) option.selected = option.value === value; },
  });
  return { document, window };
}

function createMockApi() {
  const calls: Array<{ route: string; body: Record<string, unknown> }> = [];
  const api = vi.fn(async (route: string, body: Record<string, unknown> = {}) => {
    calls.push({ route, body });
    if (route === "/social-listening/source-list") {
      return { sources: [{ id: "src-li", platform: "linkedin", account: "kayroslab <img src=x onerror=alert(1)>", permission: "admin", termsAccepted: true, authorizedBy: "admin@example.com", authorizedAt: "2026-12-01T10:00:00.000Z", note: "", mentionCount: 3, freshness: { status: "current", latestObservedAt: "2026-12-20T10:00:00.000Z" } }] };
    }
    if (route === "/social-listening/summary") return { summary: { version: 1, sources: 1, mentions: 3 } };
    if (route === "/social-listening/performance") {
      return { platforms: [{ sourceId: "src-li", platform: "linkedin", account: "kayroslab", freshness: { status: "current" }, performance: { window: { from: body.from, to: body.to }, mentions: 3, likes: 42, comments: null, shares: 5, views: 900 } }] };
    }
    if (route === "/social-listening/mention-import") return { imported: 1, note: "imported" };
    if (route === "/digital-pr/prospect-list") {
      return { prospects: [
        { id: "prsp-1", outlet: "TechRD Magazine", evidenceUrl: "https://techrd.example/articles/ai-crm", crmContactKey: "contact-42", relevance: "Covers our category", rationale: "Product news", status: "active", pitchCount: 0 },
        { id: "prsp-2", outlet: "Old Blog", evidenceUrl: "javascript:alert(1)", crmContactKey: "contact-7", relevance: "r", rationale: "r", status: "revoked", revokedBy: "admin@example.com", revokedAt: "2026-12-10T10:00:00.000Z", revocationReason: "opt-out", pitchCount: 1 },
      ] };
    }
    if (route === "/digital-pr/summary") return { summary: { version: 1, prospects: 2, activeProspects: 1, revokedProspects: 1, pitches: 1, withdrawnPitches: 0 } };
    if (route === "/digital-pr/pitch-save") return { pitch: { id: body.id, prospectId: body.prospectId, channel: body.channel, subject: body.subject, message: body.message, note: "", status: "confirmed", confirmedBy: "admin@example.com", confirmedAt: "2026-12-21T10:00:00.000Z", withdrawnAt: null, withdrawnBy: null }, note: "pitch" };
    if (route === "/digital-pr/pitch-withdraw") return { pitch: { id: body.id, prospectId: "prsp-1", channel: "email", subject: "Hello", message: "Draft", status: "withdrawn", confirmedBy: "admin@example.com", confirmedAt: "2026-12-21T10:00:00.000Z", withdrawnBy: "admin@example.com", withdrawnAt: "2026-12-22T10:00:00.000Z" } };
    if (route === "/local-workspace/location-list") {
      return { locations: [{ id: "kayros-paris", name: "Kayros Paris", website: "https://gtm.kayroslab.com/", placeId: null, phone: "+33123456789", primaryCategory: "Software", additionalCategories: [], country: "FR", languages: ["fr", "en"], note: "",
        latestPerformance: { id: "perf-1", locationId: "kayros-paris", source: "gbp-export", periodStart: "2026-11-01", periodEnd: "2026-11-30", metrics: { views: 1200, searches: 300, calls: 12, directions: null, interactions: 80, bookings: null } },
        updates: [
          { id: "upd-1", locationId: "kayros-paris", field: "hours", value: "Mon-Fri 9-18", note: "", proposedBy: "admin@example.com", proposedAt: "2026-12-15T10:00:00.000Z", status: "proposed", approvedBy: null, approvedAt: null },
        ] }] };
    }
    if (route === "/local-workspace/health") {
      return { health: [{ locationId: "kayros-paris", checks: [
        { id: "phone", status: "ok", detail: "+33123456789" },
        { id: "place-id", status: "missing", detail: "Aucun identifiant de lieu GBP déclaré." },
        { id: "additional-categories", status: "missing", detail: "Aucune catégorie complémentaire déclarée." },
        { id: "performance-freshness", status: "current", detail: "Données observées jusqu'au 2026-11-30." },
      ] }] };
    }
    if (route === "/local-workspace/summary") return { summary: { version: 1, locations: 1, performanceImports: 1, updatesProposed: 1, updatesApproved: 0, updatesWithdrawn: 0 } };
    return { ok: true, note: "saved" };
  });
  return { api, calls };
}

const admin = { me: { role: "tenant-admin", email: "admin@example.com" } };
const member = { me: { role: "member", email: "viewer@example.com" } };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("Social, PR & Local Studio UI (G04.04–G04.06)", () => {
  it.each(["fr", "en"] as const)("renders the three G04 slices with CSP-safe DOM in %s", async (lang) => {
    setupDom(lang);
    const { renderSocialPrLocalStudio } = await import("../site/console/social-pr-local-studio.js");
    const { api, calls } = createMockApi();
    const root = await renderSocialPrLocalStudio({ api, state: admin, lang });
    for (const tab of ["listening", "pr", "local"]) {
      (root.querySelector(`#spl-tab-${tab}`) as HTMLButtonElement).click();
      const html = root.outerHTML;
      expect(html).not.toMatch(/\sstyle=/i);
      expect(html).not.toMatch(/<style[\s>]/i);
      expect(html).not.toMatch(/<[a-z][^>]*\son[a-z]+=/i);
      expect(root.querySelector("img")).toBeNull();
    }
    expect([...root.querySelectorAll('[role="tab"]')]).toHaveLength(3);
    for (const code of ["G04.04", "G04.05", "G04.06"]) expect(root.textContent).toContain(code);
    for (const route of ["/social-listening/source-list", "/social-listening/summary", "/social-listening/performance", "/digital-pr/prospect-list", "/digital-pr/summary", "/local-workspace/location-list", "/local-workspace/health", "/local-workspace/summary"]) {
      expect(calls.some((c) => c.route === route)).toBe(true);
    }
    if (lang === "en") {
      expect(root.textContent).toContain("No GBP place id declared.");
      expect(root.textContent).not.toContain("Aucun identifiant");
    }
  });

  it("requires explicit platform terms before saving a source and imports mention batches", async () => {
    setupDom("en");
    const { renderSocialPrLocalStudio } = await import("../site/console/social-pr-local-studio.js");
    const { api, calls } = createMockApi();
    const root = await renderSocialPrLocalStudio({ api, state: admin, lang: "en", initialTab: "listening" });
    expect(root.textContent).toContain("not observed");

    const sourceForm = [...root.querySelectorAll("form")].find((f) => f.textContent?.includes("Save source"))!;
    sourceForm.dispatchEvent(new window.Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(root.textContent).toContain("explicit acceptance"));
    expect(calls.some((c) => c.route === "/social-listening/source-save")).toBe(false);

    (sourceForm.querySelector("#spl-s-terms") as HTMLInputElement).checked = true;
    sourceForm.dispatchEvent(new window.Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/social-listening/source-save" && c.body.termsAccepted === true)).toBe(true));

    await vi.waitFor(() => expect([...root.querySelectorAll("form")].some((f) => f.textContent?.includes("Import mentions"))).toBe(true));
    const importForm = [...root.querySelectorAll("form")].find((f) => f.textContent?.includes("Import mentions"))!;
    importForm.dispatchEvent(new window.Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/social-listening/mention-import" && c.body.sourceId === "src-li" && Array.isArray(c.body.mentions))).toBe(true));
  });

  it("saves PR prospects, confirms pitches only with explicit confirmation and withdraws by id", async () => {
    setupDom("fr");
    const { renderSocialPrLocalStudio } = await import("../site/console/social-pr-local-studio.js");
    const { api, calls } = createMockApi();
    const root = await renderSocialPrLocalStudio({ api, state: admin, lang: "fr", initialTab: "pr" });
    expect(root.textContent).toContain("TechRD Magazine");
    expect(root.textContent).toContain("Révocation durable");
    expect([...root.querySelectorAll("a")].some((a) => (a.getAttribute("href") || "").startsWith("javascript:"))).toBe(false);

    const pitchForm = [...root.querySelectorAll("form")].find((f) => f.textContent?.includes("Confirmer et enregistrer le pitch"))!;
    (pitchForm.querySelector("#spl-h-id") as HTMLInputElement).value = "pitch-1";
    (pitchForm.querySelector("#spl-h-sub") as HTMLInputElement).value = "Hello";
    (pitchForm.querySelector("#spl-h-msg") as HTMLTextAreaElement).value = "Draft";
    pitchForm.dispatchEvent(new window.Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(root.textContent).toContain("confirmation explicite"));
    expect(calls.some((c) => c.route === "/digital-pr/pitch-save")).toBe(false);

    (pitchForm.querySelector("#spl-h-confirm") as HTMLInputElement).checked = true;
    pitchForm.dispatchEvent(new window.Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/digital-pr/pitch-save" && c.body.confirmed === true && c.body.prospectId === "prsp-1")).toBe(true));
    await vi.waitFor(() => expect(root.textContent).toContain("Hello (pitch-1)"));

    const withdrawForm = [...root.querySelectorAll("form")].find((f) => f.textContent?.includes("Retirer un pitch par identifiant"))!;
    (withdrawForm.querySelector("#spl-w-id") as HTMLInputElement).value = "pitch-1";
    withdrawForm.dispatchEvent(new window.Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/digital-pr/pitch-withdraw" && c.body.id === "pitch-1")).toBe(true));
  });

  it("shows explicit listing health and approves supervised updates", async () => {
    setupDom("en");
    const { renderSocialPrLocalStudio } = await import("../site/console/social-pr-local-studio.js");
    const { api, calls } = createMockApi();
    const root = await renderSocialPrLocalStudio({ api, state: admin, lang: "en", initialTab: "local" });
    expect(root.textContent).toContain("Kayros Paris");
    expect(root.textContent).toContain("Mon-Fri 9-18");
    const approve = [...root.querySelectorAll("button")].find((b) => b.textContent === "Approve")!;
    approve.click();
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/local-workspace/update-approve" && c.body.id === "upd-1")).toBe(true));

    const perfForm = [...root.querySelectorAll("form")].find((f) => f.textContent?.includes("Import performance"))!;
    (perfForm.querySelector("#spl-f-id") as HTMLInputElement).value = "perf-2";
    (perfForm.querySelector("#spl-f-views") as HTMLInputElement).value = "50";
    perfForm.dispatchEvent(new window.Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/local-workspace/performance-import" && c.body.locationId === "kayros-paris")).toBe(true));
    const perfCall = calls.find((c) => c.route === "/local-workspace/performance-import")!;
    expect(perfCall.body.metrics).toMatchObject({ views: 50, calls: null });
  });

  it("enforces read-only mode for non-admin members on every tab", async () => {
    setupDom("en");
    const { renderSocialPrLocalStudio } = await import("../site/console/social-pr-local-studio.js");
    const { api } = createMockApi();
    const root = await renderSocialPrLocalStudio({ api, state: member, lang: "en" });
    expect(root.textContent).toContain("Read-only mode");
    // Only the read-only performance window form remains on the listening tab.
    expect(root.querySelectorAll("form")).toHaveLength(1);
    for (const tab of ["pr", "local"]) {
      (root.querySelector(`#spl-tab-${tab}`) as HTMLButtonElement).click();
      expect(root.querySelectorAll("form")).toHaveLength(0);
      expect([...root.querySelectorAll("button")].some((b) => ["Revoke", "Approve", "Withdraw"].includes(b.textContent || ""))).toBe(false);
    }
  });

  it("handles API load errors cleanly", async () => {
    setupDom("fr");
    const { renderSocialPrLocalStudio } = await import("../site/console/social-pr-local-studio.js");
    const root = await renderSocialPrLocalStudio({ api: vi.fn(async () => { throw new Error("503 listening store offline"); }), state: admin, lang: "fr" });
    expect(root.textContent).toContain("503 listening store offline");
  });

  it("wires the studio under campaigns and customers without adding a sidebar area", () => {
    const app = readFileSync("site/console/app.js", "utf8");
    expect(app).toContain("area === 'campaigns' && view.id === 'listening'");
    expect(app).toContain("area === 'campaigns' && view.id === 'pr'");
    expect(app).toContain("area === 'customers' && view.id === 'workspace'");
    const nav = readFileSync("site/console/decision-navigation.js", "utf8");
    expect(nav).toContain("social_listening: ['campaigns','listening']");
    expect(nav).toContain("local_workspace: ['customers','workspace']");
    expect(readFileSync("site/console/index.html", "utf8")).toContain('href="social-pr-local.css"');
  });

  it("enforces blue #2563eb equal-height CTA styles in external social-pr-local.css", () => {
    const css = readFileSync("site/console/social-pr-local.css", "utf8");
    expect(css).toContain("background: #2563eb;");
    expect(css).toContain("color: #ffffff;");
    expect(css).toContain("min-height: 38px;");
  });
});
