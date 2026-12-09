import { afterEach, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";

const attemptId = "02ce1a13-8116-4d45-911b-a1dc1ac4fa11";
const fixture = { mode: "test", enrolled: true, checkoutEnabled: true, audience: "consumers_and_business", termsVersion: "v1", limitsVersion: "q1", termsUrls: { en: "https://gtm.example/terms", fr: "https://gtm.example/fr/terms" }, plans: [{ key: "solo", name: "Cloud Solo", testChargeCents: 3900, chargeCents: null, pilotPriceCents: 3900, priceIncludesTax: null, limits: { monthlyOperations: 10, maxDomains: 1 } }] };
const active = { ...fixture, plan: "solo", customerType: "consumer", immediateServiceRequested: true, status: "active", cloudAccess: "paid", paidUntil: "2026-12-29T12:00:00Z", nextPaymentDate: "2026-12-29", contractConcludedAt: "2026-11-29T12:00:00Z", serviceStartsAt: "2026-11-29T12:00:00Z", cancelRequested: false, plans: [...fixture.plans, { ...fixture.plans[0], key: "agency", testChargeCents: 14900 }] };
afterEach(() => vi.unstubAllGlobals());
function dom() {
  const { document, window } = parseHTML('<html><body></body></html>');
  vi.resetModules(); vi.stubGlobal("localStorage", { getItem: () => "en", setItem() {} });
  vi.stubGlobal("document", document); vi.stubGlobal("window", window); vi.stubGlobal("location", { search: "?lang=en" });
  Object.defineProperty(window, "location", { configurable: true, value: { assign: vi.fn() } });
  return document;
}
const submit = form => form.onsubmit({ preventDefault() {} });
function agree(form, type = "business") {
  if (form.querySelector("select")) form.querySelector(`option[value="${type}"]`).selected = true;
  form.querySelector('[name="acceptedTerms"]').checked = true;
  form.querySelector('[name="acceptedRecurring"]').checked = true;
}

it.each([false, true])("requires separate unchecked agreements and the complete offer (fr=%s)", async fr => {
  const document = dom(), { renderBilling } = await import("../site/console/billing.js");
  const request = vi.fn(async path => path === "/checkout" ? { attemptId, checkoutUrl: "https://www.mollie.com/checkout/test" } : fixture), prepared = vi.fn();
  document.body.append(await renderBilling({ me: { role: "tenant-admin", email: "camille@example.test" }, request, fr, onCheckoutPrepared: prepared }));
  const form = document.querySelector("form")!;
  for (const input of form.querySelectorAll('input[type="checkbox"]')) expect(Boolean(input.checked)).toBe(false);
  expect(document.body.textContent).toContain(fr ? "MODE TEST" : "TEST MODE");
  await submit(form); expect(request).toHaveBeenCalledTimes(1);
  form.querySelector('option[value="business"]').selected = true;
  form.querySelector('[name="acceptedTerms"]').checked = true;
  await submit(form); expect(request).toHaveBeenCalledTimes(1);
  agree(form); await submit(form);
  expect(request).toHaveBeenLastCalledWith("/checkout", { planKey: "solo", amountCents: 3900, currency: "EUR", priceIncludesTax: null, termsVersion: "v1", limitsVersion: "q1", acceptedTerms: true, acceptedRecurring: true, customerType: "business", immediateServiceRequested: false, locale: fr ? "fr" : "en" });
  expect(form.querySelector("a")!.href).toBe(fixture.termsUrls[fr ? "fr" : "en"]);
  expect(prepared).toHaveBeenCalledWith(attemptId);
  expect(window.location.assign).toHaveBeenCalledWith("https://www.mollie.com/checkout/test");
  await submit(form); expect(request.mock.calls.filter(([path]) => path === "/checkout")).toHaveLength(1);
});

it.each([false, true])("keeps immediate service optional for consumers (requested=%s)", async requested => {
  const document = dom(), { renderBilling } = await import("../site/console/billing.js");
  const request = vi.fn(async path => path === "/checkout" ? { attemptId, checkoutUrl: "https://www.mollie.com/checkout/test" } : fixture);
  document.body.append(await renderBilling({ me: { role: "tenant-admin", email: "camille@example.test" }, request, fr: true }));
  const form = document.querySelector("form")!; agree(form, "consumer"); form.querySelector("select").onchange();
  expect(form.querySelector(".c-billing-start").hidden).toBe(false);
  expect(form.textContent).toContain("Je conserve mon droit de rétractation");
  form.querySelector('[name="immediateServiceRequested"]').checked = requested; await submit(form);
  expect(request).toHaveBeenLastCalledWith("/checkout", expect.objectContaining({ customerType: "consumer", immediateServiceRequested: requested }));
});

it("uses the original customer type when accepting a new plan and requires both agreements", async () => {
  const document = dom(), { renderBilling } = await import("../site/console/billing.js");
  const request = vi.fn(async () => active); document.body.append(await renderBilling({ me: { role: "tenant-admin", email: "camille@example.test" }, request, fr: false }));
  const form = document.querySelector(".c-billing-order")!; expect(form.querySelector("select")).toBeNull();
  await submit(form); expect(request).toHaveBeenCalledTimes(1);
  agree(form); await submit(form);
  expect(request).toHaveBeenCalledWith("/change-plan", expect.objectContaining({ planKey: "agency", amountCents: 14900, acceptedTerms: true, acceptedRecurring: true, customerType: "consumer", immediateServiceRequested: true }));
});

it("records withdrawal only after identifying the customer and explicit confirmation", async () => {
  const document = dom(), { renderBilling } = await import("../site/console/billing.js");
  const request = vi.fn(async () => active); document.body.append(await renderBilling({ me: { role: "tenant-admin", email: "camille@example.test" }, request, fr: true }));
  const form = document.querySelector("#billing-withdrawal form")!; await submit(form); expect(request).toHaveBeenCalledTimes(1);
  form.querySelector('[name="fullName"]').value = "Camille Test"; await submit(form); expect(request).toHaveBeenCalledTimes(1);
  form.querySelector('[name="confirmWithdrawal"]').checked = true; await submit(form);
  expect(request).toHaveBeenCalledWith("/withdraw", { confirm: "CONFIRM_WITHDRAWAL", fullName: "Camille Test", confirmationEmail: "camille@example.test", locale: "fr" });
  expect(document.body.textContent).toContain("Aucun remboursement n'est confirmé");
  expect(request.mock.calls.some(([path]) => path === "/cancel")).toBe(false);
});

it("requires an explicit cancellation confirmation and keeps it separate from withdrawal", async () => {
  const document = dom(), { renderBilling } = await import("../site/console/billing.js");
  const request = vi.fn(async () => active); document.body.append(await renderBilling({ me: { role: "tenant-admin", email: "camille@example.test" }, request, fr: false }));
  const cancel = [...document.querySelectorAll("button")].find(button => button.textContent === "Confirm cancellation")!;
  expect(cancel.closest("details")!.hasAttribute("open")).toBe(false); await cancel.onclick();
  expect(request).toHaveBeenCalledWith("/cancel", { confirm: "CANCEL_SUBSCRIPTION" });
  expect(request.mock.calls.some(([path]) => path === "/withdraw")).toBe(false);
});

it("reconciles the return using the server and prevents a new checkout on verification failure", async () => {
  const document = dom(), { renderBilling } = await import("../site/console/billing.js");
  const handled = vi.fn(), request = vi.fn(async path => { if (path === "/refresh") throw new Error("Retry later"); return fixture; });
  document.body.append(await renderBilling({ me: { role: "tenant-admin", email: "camille@example.test" }, request, fr: false, returnAttemptId: attemptId, onReturnHandled: handled }));
  expect(request).toHaveBeenCalledWith("/refresh", { attemptId }); expect(handled).not.toHaveBeenCalled();
  expect(document.querySelector("form")).toBeNull(); expect(document.body.textContent).toContain("do not start a second payment");
  const success = vi.fn(async () => active);
  const result = await renderBilling({ me: { role: "tenant-admin", email: "camille@example.test" }, request: success, fr: false, returnAttemptId: attemptId, onReturnHandled: handled });
  expect(success).toHaveBeenCalledWith("/refresh", { attemptId }); expect(handled).toHaveBeenCalledTimes(1); expect(result.textContent).toContain("Payment return checked");
});

it("fails closed for unauthorized users, unenrolled workspaces and unsafe terms", async () => {
  dom(); const { renderBilling } = await import("../site/console/billing.js");
  const failed = await renderBilling({ me: { role: "tenant-admin", email: "camille@example.test" }, request: async () => { throw Object.assign(new Error("Unauthorized"), { status: 401 }); }, fr: false });
  expect(failed.querySelector("form")).toBeNull();
  for (const [me, value] of [[{ role: "tenant-user" }, active], [{ role: "tenant-admin" }, { ...fixture, enrolled: false }], [{ role: "tenant-admin" }, { ...fixture, termsUrls: { en: "javascript:alert(1)" } }]]) {
    const result = await renderBilling({ me, request: async () => value, fr: false }); expect(result.querySelector("form")).toBeNull();
  }
});

it("offers an authenticated receipt download without overstating email delivery", async () => {
  const document = dom(), { renderBilling } = await import("../site/console/billing.js"), downloadReceipt = vi.fn();
  document.body.append(await renderBilling({ me: { role: "tenant-admin", email: "camille@example.test" }, request: async () => ({ ...active, receipts: [{ id: attemptId, kind: "contract", createdAt: active.contractConcludedAt, deliveryStatus: "uncertain" }] }), downloadReceipt, fr: false }));
  expect(document.body.textContent).toContain("email delivery to be confirmed");
  await document.querySelector('[aria-label="Download — Contract confirmation"]').onclick(); expect(downloadReceipt).toHaveBeenCalledWith(attemptId);
});

it("rejects payment redirects outside HTTPS Mollie and lets the user retry", async () => {
  const document = dom(), { renderBilling, safeCheckoutUrl } = await import("../site/console/billing.js");
  for (const value of ["javascript:alert(1)", "https://mollie.com.evil.example/", "https://mollie.com@evil.example/", "http://mollie.com/", "https://www.mollie.com:444/"]) expect(safeCheckoutUrl(value)).toBeNull();
  const request = vi.fn(async path => path === "/checkout" ? { checkoutUrl: "https://evil.example/" } : fixture);
  document.body.append(await renderBilling({ me: { role: "tenant-admin", email: "camille@example.test" }, request, fr: false }));
  const form = document.querySelector("form")!; agree(form); await submit(form);
  expect(window.location.assign).not.toHaveBeenCalled(); expect(form.textContent).toContain("Invalid payment link"); expect(form.querySelector("fieldset").disabled).toBe(false);
});
