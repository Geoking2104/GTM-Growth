import { afterEach, describe, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";
import { readFileSync } from "node:fs";

function setupDom(lang = "fr") {
  const { document, window } = parseHTML(`<!doctype html><html lang="${lang}"><body></body></html>`);
  const store = new Map<string, string>();
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", window);
  vi.stubGlobal("Node", window.Node);
  vi.stubGlobal("location", { search: `?lang=${lang}`, pathname: "/console/", hash: "#journey_clv" });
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
  window.confirm = () => true;
  return { document, window };
}

function createMockApi() {
  const calls: Array<{ route: string; body: Record<string, unknown> }> = [];
  let campStatus: "draft" | "tested" | "executed" = "draft";

  const api = vi.fn(async (route: string, body: Record<string, unknown> = {}) => {
    calls.push({ route, body });
    if (route === "/journey-events/source-list") {
      return { sources: [{ id: "src-web", channel: "web", label: "Main Site <img src=x onerror=alert(1)>", authorizedBy: "geoffroy@kayroslab.com", authorizedAt: "2026-12-01T08:00:00Z", note: "Primary", eventCount: 2 }] };
    }
    if (route === "/journey-events/list") {
      return {
        events: [
          { id: "ev-1", sourceId: "src-web", kind: "purchase", contactKey: "ck-alice", pageUrl: "https://example.com/checkout", occurredAt: "2026-12-10T10:00:00Z", consentRef: "cmp-optin-01", dedupKey: "ord-1", amount: { currency: "EUR", minorUnits: 12000 }, detail: "Order 1" },
          { id: "ev-2", sourceId: "src-web", kind: "landing", contactKey: null, pageUrl: "https://example.com/", occurredAt: "2026-12-11T10:00:00Z", consentRef: "cmp-optin-02", dedupKey: null, amount: null, detail: "" },
        ],
      };
    }
    if (route === "/journey-events/summary") {
      return { summary: { version: 1, sources: 1, events: 2, byKind: { acquisition: 0, landing: 1, content: 0, form: 0, call: 0, purchase: 1, retention: 0 } } };
    }
    if (route === "/journey-identity/contact-list") {
      return { contacts: [{ id: "contact-alice", label: "Alice Martin", note: "VIP", declaredBy: "geoffroy@kayroslab.com", declaredAt: "2026-12-05T09:00:00Z", linkCount: 1 }] };
    }
    if (route === "/journey-identity/resolve") {
      return { resolution: { anonymous: false, conflict: false, contactId: "contact-alice", basis: "purchase-order", evidence: "ord-1", declaredAt: "2026-12-10T10:00:00Z", candidates: [] } };
    }
    if (route === "/journey-identity/timeline") {
      return { timeline: { version: 1, contactKey: body.contactKey, identity: { anonymous: false, conflict: false, contactId: "contact-alice", basis: "purchase-order", evidence: "ord-1", declaredAt: "2026-12-10T10:00:00Z", candidates: [] }, eventsTotal: 1, firstSeen: "2026-12-10T10:00:00Z", lastSeen: "2026-12-10T10:00:00Z", sessions: [{ index: 0, sourceId: "src-web", startAt: "2026-12-10T10:00:00Z", endAt: "2026-12-10T10:00:00Z", eventIds: ["ev-1"], kinds: ["purchase"] }], stages: { discovery: { count: 0, eventIds: [] }, interest: { count: 0, eventIds: [] }, consideration: { count: 0, eventIds: [] }, conversion: { count: 1, eventIds: ["ev-1"] }, retention: { count: 0, eventIds: [] } } } };
    }
    if (route === "/journey-adapters/list") {
      return { adapters: [{ id: "shopify", kind: "commerce", label: "Shopify", sourceChannel: "ecommerce", pagination: "cursor", pageSize: 50, maxCallsPerRun: 10, maxRetries: 2, scopes: ["read_orders"], operations: ["orders"], writes: "off", recordKinds: { order: "purchase" } }] };
    }
    if (route === "/journey-adapters/qualification-list") {
      return { qualifications: [{ id: "qual-1", adapterId: "shopify", status: "qualified", evidence: "Read-only verified", note: "" }] };
    }
    if (route === "/journey-adapters/connection-list") {
      return { connections: [{ id: "conn-shop-1", adapterId: "shopify", sourceId: "src-web", credentialRef: "vault://shop", authorizedBy: "geoffroy@kayroslab.com", authorizedAt: "2026-12-02T08:00:00Z", revokedAt: null, note: "" }] };
    }
    if (route === "/journey-segments/rule-list") {
      return { rules: [{ id: "seg-buyers", kind: "lifecycle", label: "Active buyers", basis: "Observed purchase >= 1", conditions: [{ type: "kindCount", kind: "purchase", min: 1 }], note: "" }] };
    }
    if (route === "/journey-segments/evaluate") {
      return { report: { version: 1, evaluatedAt: "2026-12-20T00:00:00Z", contacts: [{ contactKey: "ck-alice" }], coverage: { eventsWithoutContactKey: 1 }, segments: [{ id: "seg-buyers", kind: "lifecycle", label: "Active buyers", members: ["ck-alice"] }] } };
    }
    if (route === "/journey-revenue/policy-list") {
      return { policies: [{ id: "pol-1", label: "Purchase source", model: "purchase-source", note: "" }] };
    }
    if (route === "/journey-revenue/adjustment-list") {
      return { adjustments: [{ id: "adj-1", kind: "refund", purchaseEventId: "ev-1", currency: "EUR", minorUnits: 2000, note: "Partial" }] };
    }
    if (route === "/journey-revenue/report") {
      return {
        report: {
          version: 1,
          evaluatedAt: "2026-12-20T00:00:00Z",
          window: body.window,
          policy: { id: "pol-1", model: "purchase-source", label: "Purchase source" },
          totalsByCurrency: [
            { currency: "EUR", purchases: 1, grossMinorUnits: 12000, refunds: 1, refundMinorUnits: 2000, cancellations: 0, cancellationMinorUnits: 0, netMinorUnits: 10000 },
            { currency: "USD", purchases: 1, grossMinorUnits: 5000, refunds: 0, refundMinorUnits: 0, cancellations: 0, cancellationMinorUnits: 0, netMinorUnits: 5000 },
          ],
          bySource: [{ sourceId: "src-web", label: "Main Site", purchases: 2, netByCurrency: [{ currency: "EUR", netMinorUnits: 10000 }, { currency: "USD", netMinorUnits: 5000 }] }],
        },
        note: "Revenue computed",
      };
    }
    if (route === "/journey-clv/cohort-list") {
      return { cohorts: [{ id: "coh-q4", label: "Q4 Cohort", horizonDays: 90, contactKeys: ["ck-alice"], note: "" }] };
    }
    if (route === "/journey-clv/report") {
      return {
        report: {
          version: 1,
          evaluatedAt: "2026-12-20T00:00:00Z",
          cohort: { id: "coh-q4", label: "Q4 Cohort", horizonDays: 90, contacts: 1 },
          contacts: [
            { contactKey: "ck-alice", firstSeen: "2026-12-10T10:00:00Z", horizonEnd: "2027-03-10T10:00:00Z", horizonComplete: false, observedEvents: 1, purchases: 1, purchasesWithoutAmount: 0, repeatPurchases: 0, actualNetByCurrency: [{ currency: "EUR", minorUnits: 10000 }], modeledNetByCurrency: [{ currency: "EUR", minorUnits: 18500 }], retained: null },
          ],
        },
        note: "CLV computed",
      };
    }
    if (route === "/journey-campaigns/control-list") {
      return { controls: [{ id: "ctrl-1", type: "unsubscribe", contactKey: "ck-bob", reason: "Opt-out", note: "" }] };
    }
    if (route === "/journey-campaigns/draft-list") {
      return { campaigns: [{ id: "camp-1", label: "Q4 Reactivation", connectionId: "conn-shop-1", adapterId: "shopify", segmentRuleId: "seg-buyers", subject: "Your Q4 summary", body: "Hello", consentRef: "cmp-optin-01", maxRecipients: 100, status: campStatus, note: "" }] };
    }
    if (route === "/journey-campaigns/test") {
      campStatus = "tested";
      return { preview: { version: 1, campaignId: "camp-1", audience: { segmentContacts: ["ck-alice"], withConsent: ["ck-alice"], withoutConsent: [], unsubscribed: [], suppressed: [], eligible: ["ck-alice"], recipients: ["ck-alice"], truncated: false } }, note: "Tested" };
    }
    if (route === "/journey-campaigns/execute") {
      campStatus = "executed";
      return { execution: { version: 1, campaignId: "camp-1", executedBy: "geoffroy@kayroslab.com", executedAt: "2026-12-20T12:00:00Z", consentRef: "cmp-optin-01", audience: { recipients: ["ck-alice"] } }, note: "Executed" };
    }
    if (route === "/journey-campaigns/execution-list") {
      return { executions: [] };
    }
    if (route === "/journey-events/event-import") {
      return { added: ["ev-new"], duplicates: [], note: "Imported" };
    }
    return { ok: true, note: "Saved" };
  });

  return { api, calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("Journey, CLV & Lifecycle Campaigns Studio UI (G05.01–G05.07)", () => {
  it.each(["fr", "en"] as const)("renders all 7 G05 tabs, honesty banner, and safe CSP-compliant DOM in %s", async (lang) => {
    setupDom(lang);
    const { renderJourneyClvStudio } = await import("../site/console/journey-clv-studio.js");
    const { api } = createMockApi();
    const root = await renderJourneyClvStudio({
      api,
      state: { me: { role: "tenant-admin", email: "geoffroy@kayroslab.com" } },
      lang,
    });

    const html = root.outerHTML;
    expect(html).not.toMatch(/\sstyle=/i);
    expect(html).not.toMatch(/<style[\s>]/i);
    expect(html).not.toMatch(/\sonclick=/i);
    expect(root.querySelector("img")).toBeNull();
    const tabs = [...root.querySelectorAll('[role="tab"]')];
    expect(tabs).toHaveLength(7);
    for (const code of ["G05.01", "G05.02", "G05.03", "G05.04", "G05.05", "G05.06", "G05.07"]) {
      expect(root.textContent).toContain(code);
    }
    expect(root.textContent).toContain(lang === "fr" ? "jamais additionnées entre elles" : "never summed across each other");
  });

  it("enforces read-only mode for non-admin members while keeping inspectors available", async () => {
    setupDom("en");
    const { renderJourneyClvStudio } = await import("../site/console/journey-clv-studio.js");
    const { api } = createMockApi();
    const root = await renderJourneyClvStudio({
      api,
      state: { me: { role: "member", email: "viewer@example.com" } },
      lang: "en",
    });

    expect(root.textContent).toContain("Read-only mode");
    expect(root.querySelectorAll("form")).toHaveLength(0);
    // Switch to Identity tab: read-only inspector form IS available
    (root.querySelector("#jclv-tab-identity") as HTMLButtonElement).click();
    expect(root.textContent).toContain("Identity resolution & timeline");
    expect(root.querySelectorAll("form")).toHaveLength(1);
  });

  it("runs currency-aware revenue report, observed vs modeled CLV report, and test-before-execute campaign flow", async () => {
    setupDom("en");
    const { renderJourneyClvStudio } = await import("../site/console/journey-clv-studio.js");
    const { api, calls } = createMockApi();
    const root = await renderJourneyClvStudio({
      api,
      state: { me: { role: "tenant-admin", email: "geoffroy@kayroslab.com" } },
      lang: "en",
    });

    // 1. Revenue report (EUR + USD separately)
    (root.querySelector("#jclv-tab-revenue") as HTMLButtonElement).click();
    const revForm = [...root.querySelectorAll("form")].find((f) => f.textContent?.includes("Compute revenue report"));
    expect(revForm).toBeTruthy();
    revForm!.dispatchEvent(new window.Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/journey-revenue/report")).toBe(true));
    expect(root.textContent).toContain("EUR");
    expect(root.textContent).toContain("USD");

    // 2. CLV report (actual vs modeled strictly separated)
    (root.querySelector("#jclv-tab-clv") as HTMLButtonElement).click();
    const clvForm = [...root.querySelectorAll("form")].find((f) => f.textContent?.includes("Compute CLV"));
    expect(clvForm).toBeTruthy();
    clvForm!.dispatchEvent(new window.Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/journey-clv/report")).toBe(true));
    expect(root.textContent).toContain("ck-alice");
    expect(root.textContent).toContain("100.00");
    expect(root.textContent).toContain("185.00");

    // 3. Campaigns: test preview first, then supervised execute
    (root.querySelector("#jclv-tab-campaigns") as HTMLButtonElement).click();
    const testBtn = [...root.querySelectorAll("button")].find((b) => b.textContent === "Test (audience preview)");
    expect(testBtn).toBeTruthy();
    expect([...root.querySelectorAll("button")].find((b) => b.textContent === "Supervised execute")).toBeUndefined();
    testBtn!.click();
    let execBtn: HTMLButtonElement | undefined;
    await vi.waitFor(() => {
      execBtn = [...root.querySelectorAll("button")].find((b) => b.textContent === "Supervised execute") as HTMLButtonElement | undefined;
      expect(execBtn).toBeTruthy();
    });
    execBtn!.click();
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/journey-campaigns/execute")).toBe(true));
  });

  it("handles API load errors cleanly", async () => {
    setupDom("fr");
    const { renderJourneyClvStudio } = await import("../site/console/journey-clv-studio.js");
    const failingApi = vi.fn(async () => {
      throw new Error("503 backend unavailable");
    });
    const root = await renderJourneyClvStudio({
      api: failingApi,
      state: { me: { role: "tenant-admin", email: "geoffroy@kayroslab.com" } },
      lang: "fr",
    });
    expect(root.textContent).toContain("503 backend unavailable");
  });

  it("enforces blue #2563eb equal-height CTA styles in external journey-clv.css", () => {
    const css = readFileSync("site/console/journey-clv.css", "utf8");
    expect(css).toContain("background: #2563eb;");
    expect(css).toContain("color: #ffffff;");
    expect(css).toContain("min-height: 38px;");
  });
});
