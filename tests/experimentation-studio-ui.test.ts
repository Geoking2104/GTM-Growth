import { afterEach, describe, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";
import { readFileSync } from "node:fs";

const sampleDraft = {
  id: "exp-cta-01",
  templateId: "cta-conversion",
  label: "Hero CTA clarity <img src=x onerror=alert(1)>",
  objective: "Increase qualified demo requests on product pages",
  hypothesis: "Explicit pricing + CTA contrast improves demo conversion by +1pp",
  intervention: "Update primary CTA label and contrast on /pricing",
  baseline: "5.0% demo conversion over last 28 days",
  kpi: "demo_conversion_rate",
  owner: "alice@example.com",
  budget: 48000,
  budgetCurrency: "EUR",
  windowStart: "2026-12-01",
  windowEnd: "2026-12-31",
  note: "Q4 priority",
  status: "draft",
  availability: null,
  createdBy: "alice@example.com",
  createdAt: "2026-12-01T10:00:00.000Z",
  approvedBy: null,
  approvedAt: null,
  approvalRationale: null,
};

const sampleApproved = {
  ...sampleDraft,
  id: "exp-ab-02",
  templateId: "product-page-content",
  label: "Product FAQ schema & copy",
  status: "approved",
  availability: {
    version: 1,
    windowStart: "2026-12-01",
    windowEnd: "2026-12-31",
    eventsInWindow: 1420,
    kindsPresent: ["page_view", "demo_request"],
    firstEventAt: "2026-12-01T08:00:00.000Z",
    lastEventAt: "2026-12-24T17:30:00.000Z",
    available: true,
  },
  approvedBy: "geoffroy@example.com",
  approvedAt: "2026-12-02T09:00:00.000Z",
  approvalRationale: "Baseline journey events verified and scope reviewed.",
};

const sampleIntervention = {
  id: "int-01",
  experimentId: "exp-ab-02",
  actionId: "act-0123456789abcdef",
  planId: "plan-1",
  version: 1,
  change: "Added structured FAQ block to top 5 product pages",
  cohort: "FR organic sessions",
  reviewedBy: "geoffroy@example.com",
  reviewedAt: "2026-12-03T10:00:00.000Z",
  receipt: null,
  receiptDeclaredAt: null,
  note: "Deployed via reviewed Action Center item",
  createdBy: "geoffroy@example.com",
  createdAt: "2026-12-03T10:00:00.000Z",
};

const samplePlan = {
  id: "plan-ab-01",
  experimentId: "exp-ab-02",
  design: "ab",
  kpi: "demo_conversion_rate",
  exposureSplit: 50,
  baselineRate: 0.05,
  mdeRate: 0.01,
  sampleSize: 16500,
  requiredPerGroup: 7854,
  requiredTotal: 15708,
  sampleSizeAdequate: true,
  confounders: ["Holiday seasonality", "Paid search campaign launch"],
  note: "95% confidence, 80% power",
  createdBy: "geoffroy@example.com",
  createdAt: "2026-12-03T11:00:00.000Z",
};

const sampleResult = {
  id: "res-01",
  planId: "plan-ab-01",
  observed: 0.062,
  ciLower: 0.055,
  ciUpper: 0.069,
  windowStart: "2026-12-05",
  windowEnd: "2026-12-20",
  note: "Interim observation",
  reportedBy: "geoffroy@example.com",
  reportedAt: "2026-12-21T09:00:00.000Z",
};

const sampleDecision = {
  id: "dec-01",
  experimentId: "exp-ab-02",
  planId: "plan-ab-01",
  decision: "retain",
  rationale: "Observed lift stayed positive across the declared window without regressions.",
  learning: "Concise FAQ blocks above the fold correlate with higher demo intent on FR product pages.",
  decidedBy: "geoffroy@example.com",
  decidedAt: "2026-12-22T12:00:00.000Z",
};

function setupDom(lang = "fr") {
  const { document, window } = parseHTML(`<!doctype html><html lang="${lang}"><body></body></html>`);
  const store = new Map<string, string>();
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", window);
  vi.stubGlobal("Node", window.Node);
  vi.stubGlobal("location", { search: `?lang=${lang}`, pathname: "/console/", hash: "#experiments" });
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
  const api = vi.fn(async (route: string, body: Record<string, unknown> = {}) => {
    calls.push({ route, body });
    if (route === "/experiments/draft-list") return { experiments: [sampleApproved, sampleDraft], note: "ok" };
    if (route === "/experiment-interventions/list") {
      return { interventions: [sampleIntervention], summary: { version: 1, interventions: 1, pairs: 1, withReceipt: 0 }, note: "ok" };
    }
    if (route === "/experiment-measurements/plan-list") {
      return { plans: [samplePlan], summary: { version: 1, plans: 1, byDesign: { ab: 1 }, adequatePlans: 1, results: 1 }, note: "ok" };
    }
    if (route === "/experiment-measurements/result-list") return { results: [sampleResult], note: "ok" };
    if (route === "/experiment-decisions/list") {
      return { decisions: [sampleDecision], summary: { version: 1, decisions: 1, byDecision: { retain: 1 } }, note: "ok" };
    }
    if (route === "/experiment-decisions/memory") {
      return {
        memory: {
          version: 1,
          entries: [{ id: sampleDecision.id, experimentId: sampleDecision.experimentId, planId: sampleDecision.planId, decision: sampleDecision.decision, learning: sampleDecision.learning, decidedAt: sampleDecision.decidedAt }],
        },
        note: "ok",
      };
    }
    if (route === "/actions/unified") return { actions: [{ id: "act-0123456789abcdef", title: "Update FAQ block", conflict: false }] };
    if (route === "/experiments/availability-check") return { availability: sampleApproved.availability, note: "Availability refreshed" };
    if (route === "/experiments/approve") return { experiment: { ...sampleDraft, status: "approved" }, note: "Approved" };
    if (route === "/experiment-interventions/receipt") return { intervention: { ...sampleIntervention, receipt: body.receipt }, note: "Receipt declared" };
    if (route === "/experiment-measurements/plan-save") return { plan: { ...samplePlan, id: body.id }, note: "Plan saved" };
    if (route === "/experiment-measurements/result-save") return { result: { ...sampleResult, id: body.id }, note: "Result saved" };
    if (route === "/experiment-decisions/save") return { decision: { ...sampleDecision, id: body.id }, note: "Decision saved" };
    return { ok: true, note: "Saved" };
  });
  return { api, calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("Growth Experimentation Studio UI (G06.01–G06.04)", () => {
  it.each(["fr", "en"] as const)("renders all 4 G06 slices, honesty banner, and safe DOM without inline styles in %s", async (lang) => {
    setupDom(lang);
    const { renderExperimentationStudio } = await import("../site/console/experimentation-studio.js");
    const { api } = createMockApi();
    const root = await renderExperimentationStudio({
      api,
      state: { me: { role: "tenant-admin", email: "geoffroy@example.com" } },
      lang,
    });

    const html = root.outerHTML;
    // CSP compliance: zero inline styles or event handlers
    expect(html).not.toMatch(/\sstyle=/i);
    expect(html).not.toMatch(/<style[\s>]/i);
    expect(html).not.toMatch(/\sonclick=/i);
    // XSS safety: untrusted label rendered via textContent, never as raw <img> element
    expect(root.querySelector("img")).toBeNull();
    // All 4 slices present
    expect(root.textContent).toContain("G06.01");
    expect(root.textContent).toContain("G06.02");
    expect(root.textContent).toContain("G06.03");
    expect(root.textContent).toContain("G06.04");
    // Honesty banner present
    expect(root.textContent).toContain(lang === "fr" ? "jamais une conclusion causale" : "never a causal conclusion");
    // Sample data across all 4 slices rendered
    expect(root.textContent).toContain("Product FAQ schema & copy");
    expect(root.textContent).toContain("act-0123456789abcdef");
    expect(root.textContent).toContain("Holiday seasonality");
    expect(root.textContent).toContain("0.062");
    expect(root.textContent).toContain("Concise FAQ blocks above the fold");
  });

  it("enforces read-only view for non-admin members while keeping full visibility", async () => {
    setupDom("en");
    const { renderExperimentationStudio } = await import("../site/console/experimentation-studio.js");
    const { api } = createMockApi();
    const root = await renderExperimentationStudio({
      api,
      state: { me: { role: "member", email: "viewer@example.com" } },
      lang: "en",
    });

    expect(root.textContent).toContain("Read-only mode");
    expect(root.querySelectorAll("form")).toHaveLength(0);
    expect(root.textContent).toContain("Product FAQ schema & copy");
    expect(root.textContent).toContain("Concise FAQ blocks above the fold");
  });

  it("submits availability check, receipt declaration, and measurement plan without exposureSplit for before-after", async () => {
    setupDom("en");
    const { renderExperimentationStudio } = await import("../site/console/experimentation-studio.js");
    const { api, calls } = createMockApi();
    const root = await renderExperimentationStudio({
      api,
      state: { me: { role: "tenant-admin", email: "geoffroy@example.com" } },
      lang: "en",
    });

    // 1. Trigger availability check
    const checkBtn = [...root.querySelectorAll("button")].find((b) => b.textContent === "Check availability");
    expect(checkBtn).toBeTruthy();
    checkBtn!.click();
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/experiments/availability-check")).toBe(true));

    // 2. Declare durable receipt on intervention
    const receiptForm = [...root.querySelectorAll("form")].find((f) => f.textContent?.includes("Declare receipt"));
    expect(receiptForm).toBeTruthy();
    const receiptInput = receiptForm!.querySelector("input") as HTMLInputElement;
    receiptInput.value = "deploy-sha-9f8e7d";
    receiptForm!.dispatchEvent(new window.Event("submit", { cancelable: true }));
    await vi.waitFor(() =>
      expect(calls.some((c) => c.route === "/experiment-interventions/receipt" && c.body.receipt === "deploy-sha-9f8e7d")).toBe(true),
    );

    // 3. Submit a before-after measurement plan and verify exposureSplit is omitted
    const planForm = [...root.querySelectorAll("form")].find((f) => f.textContent?.includes("Save plan"));
    expect(planForm).toBeTruthy();
    (planForm!.querySelector("#exp-plan-id") as HTMLInputElement).value = "plan-ba-02";
    (planForm!.querySelector("#exp-plan-base") as HTMLInputElement).value = "0.05";
    (planForm!.querySelector("#exp-plan-mde") as HTMLInputElement).value = "0.01";
    (planForm!.querySelector("#exp-plan-sample") as HTMLInputElement).value = "16000";
    (planForm!.querySelector("#exp-plan-conf") as HTMLTextAreaElement).value = "Seasonality\nPromo banner";
    planForm!.dispatchEvent(new window.Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(calls.some((c) => c.route === "/experiment-measurements/plan-save")).toBe(true));
    const planCall = calls.find((c) => c.route === "/experiment-measurements/plan-save");
    expect(planCall?.body.design).toBe("before-after");
    expect(planCall?.body).not.toHaveProperty("exposureSplit");
    expect(planCall?.body.confounders).toEqual(["Seasonality", "Promo banner"]);
  });

  it("handles API load errors gracefully without crashing", async () => {
    setupDom("fr");
    const { renderExperimentationStudio } = await import("../site/console/experimentation-studio.js");
    const failingApi = vi.fn(async () => {
      throw new Error("503 service unavailable");
    });
    const root = await renderExperimentationStudio({
      api: failingApi,
      state: { me: { role: "tenant-admin", email: "geoffroy@example.com" } },
      lang: "fr",
    });

    expect(root.textContent).toContain("503 service unavailable");
  });

  it("keeps experiments.css free of inline-style patterns and enforces blue #2563eb CTAs", () => {
    const css = readFileSync("site/console/experiments.css", "utf8");
    expect(css).toContain("background: #2563eb;");
    expect(css).toContain("color: #ffffff;");
    expect(css).toContain("min-height: 38px;");
  });
});
