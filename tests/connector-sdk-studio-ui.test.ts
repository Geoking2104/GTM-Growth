import { afterEach, describe, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";
import { readFileSync } from "node:fs";

function setupDom(lang = "fr") {
  const { document, window } = parseHTML(`<!doctype html><html lang="${lang}"><body></body></html>`);
  const store = new Map<string, string>();
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", window);
  vi.stubGlobal("Node", window.Node);
  vi.stubGlobal("location", { search: `?lang=${lang}`, pathname: "/console/", hash: "#connector_sdk" });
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
    if (route === "/connector-sdk/declaration-list") {
      return {
        declarations: [
          {
            id: "decl-shopify-eu",
            adapterId: "shopify",
            label: "Shopify EU <img src=x onerror=alert(1)>",
            readOperations: ["orders"],
            writeOperations: [],
            writes: "off",
            scopes: ["read_orders"],
            mapping: { order: "purchase" },
            pagination: "cursor",
            pageSize: 50,
            maxCallsPerRun: 10,
            maxCallsPerDay: 100,
            maxCostUnitsPerMonth: 0,
            maxRetries: 2,
            disconnectBehavior: "purge",
          },
        ],
      };
    }
    if (route === "/connector-sdk/contract") {
      return {
        contract: { version: 1, declarationId: "decl-shopify-eu", adapterId: "shopify", kind: "commerce", sourceChannel: "ecommerce", label: "Shopify EU", readOperations: ["orders"], writeOperations: [], writes: "off", scopes: ["read_orders"], pagination: "cursor" },
        disconnectPlan: { behavior: "purge", actions: ["Revoke token", "Purge cached cursor"] },
        note: "Contract inspected",
      };
    }
    if (route === "/connector-sdk/quota-check") {
      return {
        verdict: { allowed: false, refusals: ["Daily call limit exceeded (100/day)"], withinDailyCalls: false, withinMonthlyCost: true },
        note: "Quota checked",
      };
    }
    if (route === "/connector-admin/settings-list") {
      return { settings: [{ id: "set-1", declarationId: "decl-shopify-eu", freshnessDays: 7, note: "Weekly check" }] };
    }
    if (route === "/connector-admin/panels") {
      return { panels: [{ version: 1, declarationId: "decl-shopify-eu", adapterId: "shopify", label: "Shopify EU", writes: "off", connections: [], freshness: { status: "fresh", freshnessDays: 7 } }] };
    }
    if (route === "/connector-local/paths") {
      return { paths: [{ version: 1, adapterId: "shopify", kind: "commerce", sourceChannel: "ecommerce", label: "Shopify", recordKinds: { order: "purchase" }, maxRecordsPerRun: 500, costUnits: 0, providerRequired: false }] };
    }
    if (route === "/connector-local/audit") {
      return {
        audits: [{ version: 1, declarationId: "decl-shopify-eu", adapterId: "shopify", label: "Shopify EU", coveredKinds: ["order"], uncoveredKinds: [], parity: true, connectorCostUnitsPerMonth: 0, localCostUnitsPerMonth: 0, providerRequired: false }],
        coverage: { version: 1, audited: 1, covered: 1, missingLocalPath: [], providerRequired: false },
      };
    }
    if (route === "/connector-local/run-list") {
      return { runs: [{ id: "local-run-01", adapterId: "shopify", sourceId: "src-shop", requested: 2, mapped: ["ev-1", "ev-2"], duplicates: [], costUnits: 0, importedBy: "geoffroy@kayroslab.com", importedAt: "2026-12-20T10:00:00Z" }] };
    }
    if (route === "/journey-events/source-list") {
      return { sources: [{ id: "src-shop", channel: "ecommerce", label: "Shopify Store" }] };
    }
    if (route === "/connector-acceptance/list") {
      return {
        acceptances: [
          {
            id: "acc-shop-1",
            adapterId: "shopify",
            kind: "authorized-sandbox",
            evidence: "Partner sandbox verified",
            writes: "off",
            negativeChecks: [{ check: "external-write", verdict: "refused" }],
          },
        ],
      };
    }
    if (route === "/connector-acceptance/panels") {
      return {
        panels: [{ version: 1, adapterId: "shopify", adapterLabel: "Shopify", accepted: true, kind: "authorized-sandbox", evidence: "Partner sandbox verified", qualification: { status: "qualified" } }],
        coverage: { version: 1, adapters: 5, accepted: 1, qualifiedPending: 0, unqualified: ["prestashop", "woocommerce", "hubspot", "pipedrive"], externalWritesOff: true },
      };
    }
    return { ok: true, note: "Saved" };
  });
  return { api, calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("Connector SDK Studio UI (G09.01–G09.04)", () => {
  it.each(["fr", "en"] as const)("renders all 4 G09 tabs, honesty guardrails, and safe CSP-compliant DOM in %s", async (lang) => {
    setupDom(lang);
    const { renderConnectorSdkStudio } = await import("../site/console/connector-sdk-studio.js");
    const { api } = createMockApi();
    const root = await renderConnectorSdkStudio({
      api,
      state: { me: { role: "tenant-admin", email: "geoffroy@kayroslab.com" } },
      lang,
    });

    const html = root.outerHTML;
    expect(html).not.toMatch(/\sstyle=/i);
    expect(html).not.toMatch(/<style[\s>]/i);
    expect(html).not.toMatch(/\sonclick=/i);
    expect(root.querySelector("img")).toBeNull();
    expect([...root.querySelectorAll('[role="tab"]')]).toHaveLength(4);
    for (const code of ["G09.01", "G09.02", "G09.03", "G09.04"]) {
      expect(root.textContent).toContain(code);
    }
    expect(root.textContent).toContain(lang === "fr" ? "refus explicite" : "explicit refusal");
  });

  it("enforces read-only mode for non-admin members while keeping contract & quota inspection usable", async () => {
    setupDom("en");
    const { renderConnectorSdkStudio } = await import("../site/console/connector-sdk-studio.js");
    const { api } = createMockApi();
    const root = await renderConnectorSdkStudio({
      api,
      state: { me: { role: "member", email: "viewer@example.com" } },
      lang: "en",
    });

    expect(root.textContent).toContain("Read-only mode");
    // Only the read-only quota simulator form is rendered, no admin declaration-save form
    expect(root.querySelectorAll("form")).toHaveLength(1);
    expect(root.textContent).toContain("Check quota");
  });

  it("inspects contract/disconnect plan, evaluates explicit quota refusal, and navigates local & acceptance tabs", async () => {
    setupDom("en");
    const { renderConnectorSdkStudio } = await import("../site/console/connector-sdk-studio.js");
    const { api, calls } = createMockApi();
    const root = await renderConnectorSdkStudio({
      api,
      state: { me: { role: "tenant-admin", email: "geoffroy@kayroslab.com" } },
      lang: "en",
    });

    // 1. Inspect contract & disconnect plan
    const inspectBtn = [...root.querySelectorAll("button")].find((b) => b.textContent === "Inspect contract & disconnect");
    expect(inspectBtn).toBeTruthy();
    inspectBtn!.click();
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/connector-sdk/contract")).toBe(true));
    await vi.waitFor(() => expect(root.textContent).toContain("Revoke token"));

    // 2. Run quota check simulator
    const quotaForm = [...root.querySelectorAll("form")].find((f) => f.textContent?.includes("Check quota"));
    expect(quotaForm).toBeTruthy();
    quotaForm!.dispatchEvent(new window.Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/connector-sdk/quota-check")).toBe(true));
    await vi.waitFor(() => expect(root.textContent).toContain("Daily call limit exceeded"));

    // 3. Switch to Local Import tab (G09.03)
    (root.querySelector("#csdk-tab-local") as HTMLButtonElement).click();
    expect(root.textContent).toContain("Full parity · cost 0");
    expect(root.textContent).toContain("local-run-01");

    // 4. Switch to Acceptance tab (G09.04)
    (root.querySelector("#csdk-tab-acceptance") as HTMLButtonElement).click();
    expect(root.textContent).toContain("External writes: OFF");
    expect(root.textContent).toContain("Partner sandbox verified");
  });

  it("handles API load errors cleanly", async () => {
    setupDom("fr");
    const { renderConnectorSdkStudio } = await import("../site/console/connector-sdk-studio.js");
    const failingApi = vi.fn(async () => {
      throw new Error("503 connector store offline");
    });
    const root = await renderConnectorSdkStudio({
      api: failingApi,
      state: { me: { role: "tenant-admin", email: "geoffroy@kayroslab.com" } },
      lang: "fr",
    });
    expect(root.textContent).toContain("503 connector store offline");
  });

  it("enforces blue #2563eb equal-height CTA styles in external connector-sdk.css", () => {
    const css = readFileSync("site/console/connector-sdk.css", "utf8");
    expect(css).toContain("background: #2563eb;");
    expect(css).toContain("color: #ffffff;");
    expect(css).toContain("min-height: 38px;");
  });
});
