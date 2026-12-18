import { afterEach, describe, expect, it, vi } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import express from "express";
import { billingConfigFromEnv, type BillingConfig } from "../src/billing/config.js";
import { CloudAccess, subscriptionAccess } from "../src/billing/access.js";
import { mountConsoleApi } from "../src/console/api.js";
import { mountBillingApi } from "../src/billing/api.js";
import { MollieHttpGateway, type MollieGateway, type MolliePayment, type MollieSubscription, type MollieMandate } from "../src/billing/mollie.js";
import { BillingService } from "../src/billing/service.js";
import { BillingStore, plusCalendarMonth } from "../src/billing/store.js";
import { deferredConsumerDates, parisCalendarDate, plusParisCalendarMonth } from "../src/billing/consumer-calendar.js";
import type { TenantContext } from "../src/tenants/context.js";
import { TenantStore, closeTenantStores } from "../src/tenants/store.js";

const dirs: string[] = [];
const stores: BillingStore[] = [];
afterEach(() => {
  vi.useRealTimers();
  closeTenantStores();
  for (const store of stores.splice(0)) store.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const directory = () => { const dir = mkdtempSync(join(tmpdir(), "gtm-billing-")); dirs.push(dir); return dir; };
const conf = (extra: Partial<BillingConfig> = {}): BillingConfig => ({
  seller: null, audience: null, legalApproved: false, termsText: { en: "Test terms EN", fr: "Conditions de test FR" },
  withdrawalUrls: { en: "", fr: "" }, receiptDeliveryApproved: false, mail: null,
  consumerCalendarApproved: false, consumerNonWorkingDates: [],
  cloudTenants: ["acme", "globex"], limits: { version: "test-v1", solo: { monthlyOperations: 10, maxDomains: 1 }, agency: { monthlyOperations: 100, maxDomains: 5 } }, termsUrls: { en: "", fr: "" },
  mode: "test", checkoutEnabled: true, apiKey: "test_distinct_gtm_key", profileId: "pfl_gtm123",
  publicOrigin: "https://gtm.kayroslab.com", webhookUrl: "https://gtm.kayroslab.com/api/billing/mollie/webhook",
  returnUrl: "https://gtm.kayroslab.com/console/?checkout=return", termsVersion: "pilot-v1",
  amounts: { solo: 3900, agency: 14900 }, priceIncludesTax: null, pricesApproved: false,
  graceDays: 7, dataPath: join(directory(), "billing.sqlite3"), reconcileToken: "secret", reconcileEnabled: false,
  ...extra,
});
const ctx = (id = "acme", role: "tenant-user" | "tenant-admin" = "tenant-admin"): TenantContext => ({
  tenant: { id, name: id, mode: "organization", issuer: "https://auth.test/realms/gtm", domains: [], emailDomains: [],
    gscProperties: [], branding: {}, identityProviders: [], status: "active", createdAt: "" },
  role, platformAdmin: false, memberships: [{ id, role }],
});
const user = { sub: "u1", email: "owner@acme.fr", email_verified: true };
const consent = (planKey: "solo" | "agency" = "solo") => ({ planKey, termsVersion: "pilot-v1", acceptedTerms: true, acceptedRecurring: true,
  amountCents: planKey === "solo" ? 3900 : 14900, currency: "EUR", priceIncludesTax: null, limitsVersion: "test-v1",
  customerType: "business", immediateServiceRequested: true, locale: "fr" });

/** Fully in-memory Mollie test double. Never makes an external request or charges a card. */
class FakeMollie implements MollieGateway {
  private next = 0;
  customers = new Map<string, string>();
  payments = new Map<string, MolliePayment>();
  subscriptions = new Map<string, MollieSubscription>();
  createPaymentCalls = 0;
  createSubscriptionCalls = 0;
  cancelCalls = 0;
  mandates: MollieMandate[] = [{ id: "mdt_1", status: "valid" }];
  rejectSubscription = false;
  private id(prefix: string) { return `${prefix}_${++this.next}`; }

  async getProfile() { return { id: "pfl_gtm123", status: "verified" }; }
  async listMethods() { return [{ id: "creditcard" }]; }
  async createCustomer(body: { name: string; email: string }, key: string) {
    let id = this.customers.get(key);
    if (!id) { id = this.id("cst"); this.customers.set(key, id); }
    return { id };
  }
  async createPayment(body: Record<string, unknown>, key: string) {
    this.createPaymentCalls++;
    const existing = [...this.payments.values()].find((p) => p.metadata?.attemptId === key);
    if (existing) return existing;
    const id = this.id("tr");
    const payment: MolliePayment = { id, status: "open", mode: "test", profileId: "pfl_gtm123",
      customerId: body.customerId as string, amount: body.amount as MolliePayment["amount"],
      metadata: body.metadata as Record<string, unknown>, _links: { checkout: { href: `https://www.mollie.com/checkout/${id}` } } };
    this.payments.set(id, payment);
    return payment;
  }
  async getPayment(id: string) { const payment = this.payments.get(id); if (!payment) throw new Error("not found"); return payment; }
  async listMandates() { return this.mandates; }
  async createSubscription(customerId: string, body: Record<string, unknown>, key: string) {
    this.createSubscriptionCalls++;
    if (this.rejectSubscription) throw new Error("transient timeout");
    const prior = [...this.subscriptions.values()].find((s) => s.metadata?.createKey === key);
    if (prior) return prior;
    const sub: MollieSubscription = { id: this.id("sub"), mode: "test", status: "active", customerId,
      amount: body.amount as MollieSubscription["amount"], startDate: body.startDate as string,
      nextPaymentDate: body.startDate as string, metadata: body.metadata as Record<string, unknown> };
    this.subscriptions.set(sub.id, sub);
    return sub;
  }
  async listSubscriptions(customerId: string) { return [...this.subscriptions.values()].filter((s) => s.customerId === customerId); }
  async getSubscription(customerId: string, id: string) {
    const sub = this.subscriptions.get(id);
    if (!sub || sub.customerId !== customerId) throw new Error("not found");
    return sub;
  }
  async updateSubscription(customerId: string, id: string, body: Record<string, unknown>) {
    const sub = await this.getSubscription(customerId, id);
    Object.assign(sub, { amount: body.amount, metadata: body.metadata });
    return sub;
  }
  async cancelSubscription(customerId: string, id: string) {
    this.cancelCalls++;
    const sub = await this.getSubscription(customerId, id); sub.status = "canceled"; return sub;
  }
  async listSubscriptionPayments(customerId: string, id: string) {
    await this.getSubscription(customerId, id);
    return [...this.payments.values()].filter((p) => p.subscriptionId === id);
  }
  pay(id: string, status = "paid", paidAt = new Date().toISOString()) {
    const payment = this.payments.get(id)!; payment.status = status;
    if (status === "paid") payment.paidAt = paidAt;
    return payment;
  }
  renewal(subscription: MollieSubscription, amount = subscription.amount) {
    const id = this.id("tr");
    const payment: MolliePayment = { id, status: "open", profileId: "pfl_gtm123", mode: "test",
      createdAt: new Date().toISOString(), customerId: subscription.customerId, subscriptionId: subscription.id, amount };
    this.payments.set(id, payment);
    return payment;
  }
}

function harness(extra: Partial<BillingConfig> = {}) {
  const config = conf(extra), store = new BillingStore(config.dataPath), mollie = new FakeMollie();
  stores.push(store);
  return { config, store, mollie, service: new BillingService(config, store, mollie) };
}
async function initial(service: BillingService, mollie: FakeMollie, plan: "solo" | "agency" = "solo") {
  const result = await service.checkout(ctx(), user, consent(plan));
  const remote = [...mollie.payments.values()][0];
  mollie.pay(remote.id);
  await service.processPayment(remote.id);
  return { result, remote };
}

describe("Cloud subscriptions / Mollie (no live charges)", () => {
  it("stores 39 € Solo and 149 € Agence as pilot prices; self-hosted stays free", () => {
    const { service } = harness();
    expect(service.publicPlans()).toMatchObject({ mode: "test", openSourceFree: true, pricesApproved: false });
    expect(service.publicPlans().plans.map((p) => [p.key, p.pilotPriceCents, p.chargeCents]))
      .toEqual([["solo", 3900, null], ["agency", 14900, null]]);
  });
  it.each(["solo", "agency"] as const)("charges one initial test payment and schedules one %s subscription for next month", async (plan) => {
    const { service, store, mollie } = harness();
    const result = await service.checkout(ctx(), user, consent(plan));
    expect(result.checkoutUrl).toMatch(/^https:\/\/www\.mollie\.com\/checkout\//);
    expect(mollie.createPaymentCalls).toBe(1);
    expect(mollie.payments.values().next().value?.amount.value).toBe(plan === "solo" ? "39.00" : "149.00");
    expect(service.status(ctx()).cloudAccess).toBe("read_only");
    const remote = [...mollie.payments.values()][0];
    mollie.pay(remote.id);
    const handled = await service.processPayment(remote.id);
    expect(handled).toEqual({ applied: true, kind: "first" });
    expect(service.status(ctx())).toMatchObject({ plan, status: "active", cloudAccess: "paid" });
    expect(mollie.createSubscriptionCalls).toBe(1);
    expect([...mollie.subscriptions.values()][0].startDate).toBe(service.status(ctx()).paidUntil?.slice(0, 10));
    expect(store.db.prepare("SELECT count(*) AS n FROM billing_payments").get()).toEqual({ n: 1 });
  });
  it("never grants access for failed/canceled/expired initial payments", async () => {
    for (const status of ["failed", "canceled", "expired"]) {
      const { service, mollie } = harness();
      const checkout = await service.checkout(ctx(), user, consent());
      expect(checkout).toBeTruthy();
      mollie.pay([...mollie.payments.keys()][0], status);
      await service.processPayment([...mollie.payments.keys()][0]);
      expect(service.status(ctx()).cloudAccess).toBe("read_only");
      expect(mollie.createSubscriptionCalls).toBe(0);
    }
  });
  it("replays a webhook 100 times without granting another period or subscription", async () => {
    const { service, store, mollie } = harness();
    const { remote } = await initial(service, mollie);
    const first = service.status(ctx()).paidUntil;
    for (let i = 0; i < 100; i++) expect((await service.processPayment(remote.id)).applied).toBe(false);
    expect(service.status(ctx()).paidUntil).toBe(first);
    expect(mollie.createSubscriptionCalls).toBe(1);
    expect(store.db.prepare("SELECT count(*) AS n FROM billing_payments").get()).toEqual({ n: 1 });
  });
  it("serializes duplicate checkout calls and rejects changing plan during checkout", async () => {
    const { service, mollie } = harness();
    const [a, b] = await Promise.all([service.checkout(ctx(), user, consent()), service.checkout(ctx(), user, consent())]);
    expect(a.attemptId).toBe(b.attemptId);
    expect(a.checkoutUrl).toBe(b.checkoutUrl);
    expect(mollie.createPaymentCalls).toBe(1);
    expect(mollie.customers.size).toBe(1);
    await expect(service.checkout(ctx(), user, consent("agency"))).rejects.toMatchObject({ status: 409 });
  });
  it("keeps the paid first period if recurring setup fails and resumes once without a second payment", async () => {
    const { service, mollie } = harness(); mollie.rejectSubscription = true;
    await initial(service, mollie);
    expect(service.status(ctx())).toMatchObject({ status: "setup_pending", cloudAccess: "paid" });
    expect(mollie.createPaymentCalls).toBe(1);
    mollie.rejectSubscription = false;
    expect((await service.reconcile()).errors).toBe(0);
    expect(service.status(ctx()).status).toBe("active");
    expect(mollie.createPaymentCalls).toBe(1);
  });
  it("keeps pending setup without a valid mandate", async () => {
    const { service, mollie } = harness(); mollie.mandates = [];
    await initial(service, mollie);
    expect(service.status(ctx()).status).toBe("setup_pending");
    expect(mollie.subscriptions.size).toBe(0);
  });
  it("correlates previously unseen renewal payments by remote subscription and extends once", async () => {
    const { service, store, mollie } = harness(); await initial(service, mollie);
    const firstUntil = service.status(ctx()).paidUntil!;
    const recurring = mollie.renewal([...mollie.subscriptions.values()][0]);
    mollie.pay(recurring.id);
    expect((await service.processPayment(recurring.id)).kind).toBe("renewal");
    expect(service.status(ctx()).paidUntil).toBe(plusCalendarMonth(firstUntil));
    expect((await service.processPayment(recurring.id)).applied).toBe(false);
    expect(store.payment(recurring.id)?.kind).toBe("renewal");
    expect(service.status(ctx()).paidUntil).toBe(plusCalendarMonth(firstUntil));
  });
  it("clears stale due dates on renewal and refreshes them from Mollie reconciliation", async () => {
    const { service, mollie } = harness(); await initial(service, mollie);
    const sub = [...mollie.subscriptions.values()][0];
    const renewal = mollie.renewal(sub); mollie.pay(renewal.id); await service.processPayment(renewal.id);
    expect(service.status(ctx()).nextPaymentDate).toBeNull();
    sub.nextPaymentDate = "2027-03-15";
    expect((await service.reconcile()).errors).toBe(0);
    expect(service.status(ctx()).nextPaymentDate).toBe("2027-03-15");
  });
  it("reopens the operational ledger after a restart without reapplying a paid webhook", async () => {
    const { config, service, store, mollie } = harness();
    const { remote } = await initial(service, mollie);
    const firstUntil = service.status(ctx()).paidUntil;
    store.close(); stores.splice(stores.indexOf(store), 1);
    const restarted = new BillingStore(config.dataPath); stores.push(restarted);
    const newService = new BillingService(config, restarted, mollie);
    expect((await newService.processPayment(remote.id)).applied).toBe(false);
    expect(newService.status(ctx())).toMatchObject({ status: "active", cloudAccess: "paid", paidUntil: firstUntil });
  });
  it("rejects payments with forged tenant, profile, customer or amount", async () => {
    for (const field of ["tenant", "profile", "customer", "amount"] as const) {
      const { service, mollie } = harness(); await service.checkout(ctx(), user, consent());
      const payment = [...mollie.payments.values()][0]; mollie.pay(payment.id);
      if (field === "tenant") payment.metadata = { ...payment.metadata, tenantId: "globex" };
      if (field === "profile") payment.profileId = "pfl_opendpe";
      if (field === "customer") payment.customerId = "cst_foreign";
      if (field === "amount") payment.amount = { currency: "EUR", value: "1.00" };
      await expect(service.processPayment(payment.id)).rejects.toThrow();
      expect(service.status(ctx()).cloudAccess).toBe("read_only");
    }
  });
  it("allows tenant-user to view only their tenant, while writes require tenant-admin", async () => {
    const { service, mollie } = harness(); await initial(service, mollie);
    expect(service.status(ctx("acme", "tenant-user")).plan).toBe("solo");
    expect(service.status(ctx("globex", "tenant-user")).plan).toBeNull();
    await expect(service.checkout(ctx("globex", "tenant-user"), user, consent())).rejects.toMatchObject({ status: 403 });
    await expect(service.cancel(ctx("acme", "tenant-user"), user, { confirm: "CANCEL_SUBSCRIPTION" })).rejects.toMatchObject({ status: 403 });
  });
  it("cancels recurring collection but preserves paid access until expiry", async () => {
    const { service, mollie } = harness(); await initial(service, mollie);
    const paidUntil = service.status(ctx()).paidUntil;
    await service.changePlan(ctx(), user, consent("agency"));
    await service.cancel(ctx(), user, { confirm: "CANCEL_SUBSCRIPTION" });
    expect(service.status(ctx())).toMatchObject({ status: "canceled", cloudAccess: "paid", cancelRequested: true, pendingPlan: null, nextPaymentDate: null, paidUntil });
    expect(mollie.cancelCalls).toBe(1);
  });
  it("schedules plan change for next renewal, never reprices the already paid period", async () => {
    const { service, mollie } = harness(); await initial(service, mollie);
    const firstUntil = service.status(ctx()).paidUntil;
    await service.changePlan(ctx(), user, consent("agency"));
    expect(service.status(ctx())).toMatchObject({ plan: "solo", pendingPlan: "agency", paidUntil: firstUntil });
    const recurring = mollie.renewal([...mollie.subscriptions.values()][0]); mollie.pay(recurring.id);
    await service.processPayment(recurring.id);
    expect(service.status(ctx())).toMatchObject({ plan: "agency", pendingPlan: null });
  });
  it("marks chargeback/refund for manual review rather than silently retaining active access", async () => {
    const { service, mollie } = harness(); const { remote } = await initial(service, mollie);
    remote.status = "charged_back";
    await service.processPayment(remote.id);
    expect(service.status(ctx())).toMatchObject({ status: "review_required", cloudAccess: "read_only" });
  });
  it("rejects invalid consent, unverified email and arbitrary price parameters", async () => {
    const { service, mollie } = harness();
    await expect(service.checkout(ctx(), { ...user, email_verified: false }, consent())).rejects.toMatchObject({ status: 403 });
    await expect(service.checkout(ctx(), user, { ...consent(), termsVersion: "other" })).rejects.toMatchObject({ status: 400 });
    await expect(service.checkout(ctx(), user, { ...consent(), amount: 1 })).resolves.toHaveProperty("checkoutUrl");
    expect([...mollie.payments.values()][0].amount.value).toBe("39.00");
  });
  it("refuses live configuration without explicit legal, tax, price and owner go-live approvals", () => {
    expect(() => billingConfigFromEnv({ BILLING_MODE: "live", MOLLIE_GTM_API_KEY: "live_abc", MOLLIE_GTM_PROFILE_ID: "pfl_gtm123" })).toThrow(/Live billing blocked/);
    expect(() => billingConfigFromEnv({ BILLING_MODE: "disabled", BILLING_CHECKOUT_ENABLED: "true" })).toThrow();
    expect(billingConfigFromEnv({}).mode).toBe("disabled");
  });
  it("verifies provider connectivity without creating financial objects", async () => {
    const { service, mollie } = harness();
    expect(await service.connection()).toMatchObject({ mode: "test", profileMatches: true, providerReady: true });
    expect(mollie.customers.size + mollie.payments.size + mollie.subscriptions.size).toBe(0);
    mollie.getProfile = async () => ({ id: "pfl_foreign", status: "verified" });
    await expect(service.checkout(ctx(), user, consent())).rejects.toMatchObject({ status: 503 });
    expect(mollie.customers.size).toBe(0);
  });
  it("requires enrollment and consent to current price and quota version", async () => {
    const { service } = harness();
    await expect(service.checkout(ctx("selfhost"), user, consent())).rejects.toMatchObject({ status: 403 });
    await expect(service.checkout(ctx(), user, { ...consent(), amountCents: 1 })).rejects.toMatchObject({ status: 400 });
    await expect(service.checkout(ctx(), user, { ...consent(), limitsVersion: "old" })).rejects.toMatchObject({ status: 400 });
  });
  it("recognizes Mollie refunds while payment status stays paid and keeps review sticky", async () => {
    const { service, mollie, store } = harness(); const { remote } = await initial(service, mollie);
    remote.amountRefunded = { currency: "EUR", value: "1.00" };
    await service.processPayment(remote.id);
    expect(service.status(ctx()).cloudAccess).toBe("read_only");
    await service.cancel(ctx(), user, { confirm: "CANCEL_SUBSCRIPTION" });
    const sub = store.subscription(store.account("acme", "test")!.id)!;
    store.setRemoteSubscription(sub.account_id, sub.mollie_subscription_id!, null);
    expect(service.status(ctx())).toMatchObject({ status: "review_required", cloudAccess: "read_only" });
  });
  it("cancels a subscription created while cancellation was in flight", async () => {
    const { service, mollie } = harness();
    const original = mollie.createSubscription.bind(mollie);
    mollie.createSubscription = async (...args) => {
      const sub = await original(...args);
      await service.cancel(ctx(), user, { confirm: "CANCEL_SUBSCRIPTION" });
      return sub;
    };
    await initial(service, mollie);
    expect([...mollie.subscriptions.values()][0].status).toBe("canceled");
    expect(service.status(ctx()).cancelRequested).toBe(true);
  });
  it("ignores an old failed renewal after a newer successful payment", async () => {
    const { service, mollie } = harness(); await initial(service, mollie);
    const old = mollie.renewal([...mollie.subscriptions.values()][0]); old.createdAt = "2020-01-01T00:00:00.000Z"; old.status = "failed";
    await service.processPayment(old.id);
    expect(service.status(ctx()).status).toBe("active");
  });
  it("requires review for an unseen older paid renewal rather than overextending access", async () => {
    const { service, mollie } = harness(); await initial(service, mollie);
    const paidUntil = service.status(ctx()).paidUntil;
    const old = mollie.renewal([...mollie.subscriptions.values()][0]); mollie.pay(old.id, "paid", "2020-01-01T00:00:00.000Z");
    await service.processPayment(old.id);
    expect(service.status(ctx())).toMatchObject({ status: "review_required", paidUntil, cloudAccess: "read_only" });
  });
  it("enforces persisted quotas, expiration, grace and retained reads without gating self-hosting", async () => {
    const { service, mollie, store, config } = harness();
    const studioPaths=["generate","read","export","actions"].map(action=>"/decision/report-studio/"+action);
    for(const route of studioPaths)expect(()=>service.access.authorize("acme",route)).toThrow("cloud_subscription_required");
    expect(() => service.access.authorize("acme", "/overview")).toThrow("cloud_subscription_required");
    expect(() => service.access.authorize("acme", "/local-seo/export")).not.toThrow();
    for (const route of ["/scenarios/list", "/scenarios/get", "/scenarios/history", "/scenarios/export"]) expect(() => service.access.authorize("acme", route)).not.toThrow();
    expect(() => service.access.authorize("acme", "/scenarios/update-draft", { consume: false })).toThrow("cloud_subscription_required");
    expect(() => service.access.authorize("selfhost", "/overview")).not.toThrow();
    await initial(service, mollie);
    for(const route of studioPaths)expect(()=>service.access.authorize("acme",route,{consume:false})).not.toThrow();
    expect(() => service.access.authorize("acme", "/overview", { domainCount: 2 })).toThrow("cloud_domain_limit");
    const second = new BillingStore(config.dataPath); stores.push(second);
    const otherProcess = new CloudAccess(config, second);
    for (let i=0; i<10; i++) (i%2 ? otherProcess : service.access).authorize("acme", "/overview");
    expect(() => otherProcess.authorize("acme", "/overview")).toThrow("cloud_operation_limit");
    expect(store.usage(store.account("acme", "test")!.id)[0].quantity).toBe(10);
    expect(() => service.access.authorize("acme", "/local-seo/export")).not.toThrow();
    const accountId = store.account("acme", "test")!.id;
    store.db.prepare("UPDATE billing_subscriptions SET status='past_due',paid_until=? WHERE account_id=?").run(new Date(Date.now()-86400000).toISOString(), accountId);
    expect(service.status(ctx()).cloudAccess).toBe("grace");
    store.db.prepare("UPDATE billing_subscriptions SET paid_until=? WHERE account_id=?").run(new Date(Date.now()-8*86400000).toISOString(), accountId);
    expect(() => service.access.authorize("acme", "/agent/query")).toThrow("cloud_subscription_required");
    const live = new CloudAccess({ ...config, mode: "live" }, store);
    expect(() => live.authorize("acme", "/overview")).toThrow("cloud_subscription_required");
  });
  it("rejects enrolled cloud workspaces without configured limits", () => {
    expect(() => billingConfigFromEnv({ BILLING_CLOUD_TENANTS: "acme" })).toThrow(/enrollment/);
  });
  it("computes monthly periods correctly for short months and leap years", () => {
    expect(plusCalendarMonth("2024-01-31T12:00:00.000Z")).toBe("2024-02-29T12:00:00.000Z");
    expect(plusCalendarMonth("2025-01-31T12:00:00.000Z")).toBe("2025-02-28T12:00:00.000Z");
  });
  it("meters partner-reported costs into the billing usage ledger without invoicing anything (R10)", () => {
    const store = new BillingStore(join(directory(), "meter.sqlite3")); stores.push(store);
    const access = new CloudAccess(conf(), store);
    const { account } = store.prepareCheckout({ tenantId: "acme", mode: "test", plan: "solo", cents: 3900, actor: "u1", termsVersion: "pilot-v1" });
    access.meterPartnerCost("acme", 0.012);
    access.meterPartnerCost("acme", 0.003);
    access.meterPartnerCost("acme", 0.0035);
    /* No metered row for an invalid cost, a non-enrolled tenant, or an enrolled tenant without a billing account. */
    access.meterPartnerCost("acme", -5);
    access.meterPartnerCost("acme", Number.NaN);
    access.meterPartnerCost("selfhost", 0.05);
    access.meterPartnerCost("globex", 0.05);
    const meterRow = store.usage(account.id).find((u) => u.metric === "partner-data-usd-micros");
    expect(meterRow?.quantity).toBe(12000 + 3000 + 3500);
    expect(meterRow?.period).toBe(new Date().toISOString().slice(0, 7));
  });
});

describe("billing contractual evidence and lifecycle regressions", () => {
  it("keeps live entry blocked until the seller, terms, receipt delivery and consumer calendar are qualified", () => {
    const env: NodeJS.ProcessEnv = {
      BILLING_MODE: "live", BILLING_CHECKOUT_ENABLED: "true", MOLLIE_GTM_API_KEY: "live_fake_only", MOLLIE_GTM_PROFILE_ID: "pfl_testFixture",
      BILLING_LIVE_APPROVED: "true", BILLING_PRICES_APPROVED: "true", BILLING_PRICE_INCLUDES_TAX: "true",
      BILLING_SOLO_AMOUNT_CENTS: "3900", BILLING_AGENCY_AMOUNT_CENTS: "14900", BILLING_TERMS_VERSION: "test-v1",
      BILLING_TERMS_URL_EN: "https://gtm.kayroslab.com/test-terms", BILLING_TERMS_URL_FR: "https://gtm.kayroslab.com/fr/test-terms",
      BILLING_LIMITS_JSON: JSON.stringify({ version: "test-v1", solo: { monthlyOperations: 10, maxDomains: 1 }, agency: { monthlyOperations: 100, maxDomains: 5 } }),
      BILLING_CLOUD_TENANTS: "acme", BILLING_RECONCILE_ENABLED: "true",
    };
    expect(() => billingConfigFromEnv(env)).toThrow(/Live billing blocked/);
    Object.assign(env, { BILLING_SELLER_JSON: JSON.stringify({ legalName: "TEST ENTITY", registeredAddress: "Test address", registrationId: "TEST-ONLY", contactEmail: "test@example.invalid" }),
      BILLING_AUDIENCE: "consumers_and_business", BILLING_LEGAL_APPROVED: "true", BILLING_TERMS_SNAPSHOT_JSON: JSON.stringify({ en: "Full test terms", fr: "Conditions complètes de test" }),
      BILLING_SMTP_HOST: "smtp.example.invalid", BILLING_SMTP_PORT: "587", BILLING_SMTP_USER: "test", BILLING_SMTP_PASSWORD: "test-password",
      BILLING_SMTP_FROM: "test@example.invalid", BILLING_RECEIPT_DELIVERY_APPROVED: "true",
      BILLING_WITHDRAWAL_URL_EN: "https://gtm.kayroslab.com/console/#billing", BILLING_WITHDRAWAL_URL_FR: "https://gtm.kayroslab.com/console/?lang=fr#billing" });
    expect(() => billingConfigFromEnv(env)).toThrow(/Live billing blocked/);
    env.BILLING_CONSUMER_CALENDAR_APPROVED = "true";
    expect(billingConfigFromEnv(env).mode).toBe("live"); // Configuration only; no API/SMTP request.
    env.BILLING_CONSUMER_NON_WORKING_DATES_JSON = '["2026-02-31"]';
    expect(() => billingConfigFromEnv(env)).toThrow(/non-working dates/);
  });
  it.each([true, false])("gates live service and subscription setup on durable confirmation (SMTP success=%s)", async success => {
    const { config, store, mollie } = harness({ mode: "live", pricesApproved: true, priceIncludesTax: true,
      seller: { legalName: "TEST ENTITY", registeredAddress: "Test address", registrationId: "TEST-ONLY", contactEmail: "test@example.invalid" },
      audience: "business_only", legalApproved: true, receiptDeliveryApproved: true,
      mail: { host: "smtp.example.invalid", port: 587, user: "test", password: "test", from: "test@example.invalid" },
      termsUrls: { en: "https://gtm.kayroslab.com/test-terms", fr: "https://gtm.kayroslab.com/fr/test-terms" },
    });
    const create = mollie.createPayment.bind(mollie), createSub = mollie.createSubscription.bind(mollie);
    mollie.createPayment = async (body, key) => { const payment = await create(body, key); payment.mode = "live"; return payment; };
    mollie.createSubscription = async (customer, body, key) => { const sub = await createSub(customer, body, key); sub.mode = "live"; return sub; };
    const service = new BillingService(config, store, mollie, async () => {
      expect(service.status(ctx()).cloudAccess).toBe("read_only");
      expect(mollie.createSubscriptionCalls).toBe(0);
      if (!success) throw new Error("fake mailer failure");
    });
    await service.checkout(ctx(), user, { ...consent(), priceIncludesTax: true });
    const payment = mollie.pay([...mollie.payments.values()][0].id);
    await service.processPayment(payment.id);
    expect(service.status(ctx()).cloudAccess).toBe(success ? "paid" : "read_only");
    expect(service.status(ctx()).confirmationPending).toBe(!success);
    expect(mollie.createSubscriptionCalls).toBe(success ? 1 : 0);
    expect(service.status(ctx()).receipts[0].deliveryStatus).toBe(success ? "sent" : "uncertain");
  });
  it("confirms cancellation durably with its effective end date and reuses the receipt", async () => {
    const { service, mollie } = harness();
    await initial(service, mollie);
    const end = service.status(ctx()).paidUntil!;
    const remoteCancel = mollie.cancelSubscription.bind(mollie);
    mollie.cancelSubscription = async () => { throw new Error("temporary provider failure"); };
    await expect(service.cancel(ctx(), user, { confirm: "CANCEL_SUBSCRIPTION" })).rejects.toThrow("temporary provider failure");
    expect(service.status(ctx())).toMatchObject({ cancelRequested: true, cancellationConfirmedAt: null });
    expect(service.status(ctx()).receipts.filter(r => r.kind === "cancellation")).toHaveLength(0);
    mollie.cancelSubscription = remoteCancel;
    await service.cancel(ctx(), user, { confirm: "CANCEL_SUBSCRIPTION" });
    await service.cancel(ctx(), user, { confirm: "CANCEL_SUBSCRIPTION" });
    expect(service.status(ctx()).cancellationConfirmedAt).toBeTruthy();
    const receipts = service.status(ctx()).receipts.filter(r => r.kind === "cancellation");
    expect(receipts).toHaveLength(1);
    expect(service.receipt(ctx(), receipts[0].id).content).toContain(`Date d'effet de la fin de service : ${end}`);
    expect(mollie.cancelCalls).toBe(1);
  });
  it("preserves customer type and the initial service choice through plan changes", async () => {
    const { service, mollie } = harness();
    await service.checkout(ctx(), user, { ...consent(), customerType: "consumer", immediateServiceRequested: false });
    const payment = mollie.pay([...mollie.payments.values()][0].id);
    await service.processPayment(payment.id);
    expect(service.status(ctx())).toMatchObject({ customerType: "consumer", immediateServiceRequested: false });
    await expect(service.changePlan(ctx(), user, consent("agency"))).rejects.toMatchObject({ status: 409 });
    await service.changePlan(ctx(), user, { ...consent("agency"), customerType: "consumer", immediateServiceRequested: false });
    const receipt = service.status(ctx()).receipts.find(r => r.kind === "plan_change")!;
    expect(service.receipt(ctx(), receipt.id).content).toContain("149.00 EUR");
    expect(service.status(ctx()).pendingPlanStatus).toBe("scheduled");
  });
  it("requires confirmation of the displayed verified withdrawal destination and hides it from members", async () => {
    const { service, mollie } = harness();
    await initial(service, mollie);
    expect(service.status(ctx(), user).withdrawalRecipientEmail).toBe(user.email);
    expect(service.status(ctx("acme", "tenant-user"), user).withdrawalRecipientEmail).toBeNull();
    await expect(service.withdraw(ctx(), user, { confirm: "CONFIRM_WITHDRAWAL", fullName: "Test Customer", locale: "fr", confirmationEmail: "other@example.invalid" })).rejects.toMatchObject({ status: 400 });
    expect(service.status(ctx()).withdrawal).toBeNull();
  });
  it("uses the first verified server instant for contract conclusion, independently of an older paidAt", async () => {
    const { service, store, mollie } = harness();
    await service.checkout(ctx(), user, consent());
    const payment = mollie.pay([...mollie.payments.values()][0].id, "paid", "2020-01-01T10:00:00.000Z");
    const before = Date.now();
    await service.processPayment(payment.id);
    const concluded = service.status(ctx()).contractConcludedAt!;
    expect(Date.parse(concluded)).toBeGreaterThanOrEqual(before);
    expect(store.payment(payment.id)?.paid_at).toBe("2020-01-01T10:00:00.000Z");
    await service.processPayment(payment.id);
    expect(service.status(ctx()).contractConcludedAt).toBe(concluded);
  });
  it("computes French withdrawal end-of-day, holiday extensions and Paris daylight-saving transitions", () => {
    expect(deferredConsumerDates("2026-11-29T10:00:00+01:00")).toEqual({ withdrawalDeadlineAt: "2026-12-14T22:59:59.999Z", serviceStartsAt: "2026-12-14T23:00:00.000Z" });
    expect(deferredConsumerDates("2026-12-11T10:00:00+01:00").serviceStartsAt).toBe("2026-12-28T23:00:00.000Z");
    // 14th day is Easter Monday, then an additional local non-working Tuesday.
    expect(deferredConsumerDates("2026-03-23T10:00:00+01:00", ["2026-04-07"]).serviceStartsAt).toBe("2026-04-08T22:00:00.000Z");
    expect(deferredConsumerDates("2026-03-15T23:30:00Z").serviceStartsAt).toBe("2026-03-30T22:00:00.000Z");
    expect(plusParisCalendarMonth("2026-09-30T22:00:00Z")).toBe("2026-10-31T23:00:00.000Z");
    expect(plusParisCalendarMonth("2026-01-30T23:00:00Z")).toBe("2026-02-27T23:00:00.000Z");
    expect(plusParisCalendarMonth("2026-03-18T23:00:00Z")).toBe("2026-04-18T22:00:00.000Z");
  });
  it("schedules Mollie on the contractual Paris date after a full consumer month across DST", async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-03-04T10:00:00Z"));
    const { service, mollie } = harness();
    await service.checkout(ctx(), user, { ...consent(), customerType: "consumer", immediateServiceRequested: false });
    const payment = mollie.pay([...mollie.payments.values()][0].id);
    await service.processPayment(payment.id);
    expect(service.status(ctx())).toMatchObject({ serviceStartsAt: "2026-03-18T23:00:00.000Z", paidUntil: "2026-04-18T22:00:00.000Z" });
    expect([...mollie.subscriptions.values()][0].startDate).toBe("2026-04-19");
  });
  it("requires separate terms and renewal acceptance and the exact displayed offer before any provider object", async () => {
    const { service, mollie, store } = harness();
    for (const changed of [{ acceptedTerms: false }, { acceptedRecurring: false }, { currency: "USD" },
      { priceIncludesTax: true }, { customerType: undefined }, { locale: "de" }, { immediateServiceRequested: undefined }]) {
      await expect(service.checkout(ctx(), user, { ...consent(), ...changed })).rejects.toMatchObject({ status: 400 });
    }
    expect(mollie.createPaymentCalls).toBe(0);
    expect(store.allAccounts("test")).toHaveLength(0);
  });
  it("persists the accepted terms, price, tax, quotas, language and service choice with the authenticated actor", async () => {
    const { service, store } = harness();
    const checkout = await service.checkout(ctx(), user, consent());
    const accepted = store.consent("checkout", checkout.attemptId)!;
    expect(accepted).toMatchObject({ actor_sub: user.sub, actor_email: user.email });
    expect(JSON.parse(accepted.snapshot_json)).toMatchObject({ acceptedTerms: true, acceptedRecurring: true,
      amountCents: 3900, currency: "EUR", priceIncludesTax: null, locale: "fr", customerType: "business",
      termsVersion: "pilot-v1", termsText: "Conditions de test FR", limitsVersion: "test-v1",
      limits: { monthlyOperations: 10, maxDomains: 1 }, immediateServiceRequested: true });
  });
  it("never reuses an older checkout after its price or contractual snapshot changes", async () => {
    const { config, service, mollie } = harness();
    await service.checkout(ctx(), user, consent());
    config.amounts.solo = 4100;
    await expect(service.checkout(ctx(), user, { ...consent(), amountCents: 4100 })).rejects.toMatchObject({ status: 409 });
    config.amounts.solo = 3900; config.termsText.fr = "Changed terms under an unchanged version";
    await expect(service.checkout(ctx(), user, consent())).rejects.toMatchObject({ status: 409 });
    expect(mollie.createPaymentCalls).toBe(1);
  });
  it("binds return-page reconciliation and downloadable receipts to the authenticated workspace", async () => {
    const { service, mollie } = harness();
    const checkout = await service.checkout(ctx(), user, consent());
    await expect(service.refresh(ctx("globex"), user, { attemptId: checkout.attemptId })).rejects.toMatchObject({ status: 404 });
    const unpaid = await service.refresh(ctx(), user, { attemptId: checkout.attemptId, status: "paid" });
    expect(unpaid.cloudAccess).toBe("read_only");
    mollie.pay([...mollie.payments.values()][0].id);
    const verified = await service.refresh(ctx(), user, { attemptId: checkout.attemptId });
    expect(verified.cloudAccess).toBe("paid");
    expect(verified.receipts).toHaveLength(1);
    expect(service.receipt(ctx(), verified.receipts[0].id).content).toContain("Conditions de test FR");
    expect(() => service.receipt(ctx("globex"), verified.receipts[0].id)).toThrow(/introuvable/);
  });
  it("keeps an applied paid state when a concurrent provider read returns an earlier open snapshot", async () => {
    const { service, mollie, store } = harness();
    const { remote } = await initial(service, mollie);
    const until = service.status(ctx()).paidUntil;
    remote.status = "open";
    await service.processPayment(remote.id);
    expect(store.payment(remote.id)?.status).toBe("paid");
    expect(store.attemptByPayment(remote.id)?.status).toBe("paid");
    expect(service.status(ctx()).paidUntil).toBe(until);
  });
  it("never grants service or creates a subscription from a stale paid read following an initial refund", async () => {
    const { service, mollie, store } = harness();
    await service.checkout(ctx(), user, consent());
    const remote = mollie.pay([...mollie.payments.values()][0].id);
    remote.amountRefunded = { currency: "EUR", value: "39.00" };
    await service.processPayment(remote.id);
    delete remote.amountRefunded;
    await service.processPayment(remote.id);
    expect(store.payment(remote.id)?.status).toBe("refunded");
    expect(service.status(ctx())).toMatchObject({ status: "review_required", cloudAccess: "read_only", paidUntil: null });
    expect(mollie.createSubscriptionCalls).toBe(0);
  });
  it("does not create recurring charges if a refund arrives during mandate retrieval", async () => {
    const { service, mollie } = harness();
    await service.checkout(ctx(), user, consent());
    const payment = mollie.pay([...mollie.payments.values()][0].id);
    mollie.listMandates = async () => {
      payment.amountRefunded = { currency: "EUR", value: "39.00" };
      await service.processPayment(payment.id);
      return [{ id: "mdt_valid", status: "valid" }];
    };
    await service.processPayment(payment.id);
    expect(mollie.createSubscriptionCalls).toBe(0);
    expect(service.status(ctx()).status).toBe("review_required");
  });
  it("reconciles historical renewal amounts after an upgrade and records the plan-change consent", async () => {
    const { service, store, mollie } = harness();
    await initial(service, mollie);
    const remoteSub = [...mollie.subscriptions.values()][0];
    const old = mollie.renewal(remoteSub);
    mollie.pay(old.id, "paid", plusCalendarMonth(new Date().toISOString()));
    await service.processPayment(old.id);
    await service.changePlan(ctx(), user, consent("agency"));
    const accepted = store.db.prepare("SELECT * FROM billing_consents WHERE action='change_plan'").all() as { snapshot_json: string }[];
    expect(accepted).toHaveLength(1);
    expect(JSON.parse(accepted[0].snapshot_json)).toMatchObject({ planKey: "agency", amountCents: 14900, acceptedTerms: true });
    const renewed = mollie.renewal(remoteSub);
    mollie.pay(renewed.id, "paid", plusCalendarMonth(plusCalendarMonth(new Date().toISOString())));
    await service.processPayment(renewed.id);
    const until = service.status(ctx()).paidUntil;
    await expect(service.processPayment(old.id)).resolves.toMatchObject({ applied: false });
    expect(service.status(ctx()).paidUntil).toBe(until);
    expect((await service.reconcile()).errors).toBe(0);
  });
  it("defers consumer service for 14 days without shortening the first paid month", async () => {
    const { service, store, mollie } = harness();
    await service.checkout(ctx(), user, { ...consent(), customerType: "consumer", immediateServiceRequested: false });
    const paidAt = new Date().toISOString();
    mollie.pay([...mollie.payments.values()][0].id, "paid", paidAt);
    await service.processPayment([...mollie.payments.values()][0].id);
    const status = service.status(ctx());
    const starts = deferredConsumerDates(status.contractConcludedAt!).serviceStartsAt;
    expect(Date.parse(status.contractConcludedAt!)).toBeGreaterThanOrEqual(Date.parse(paidAt));
    expect(status).toMatchObject({ serviceStartsAt: starts,
      paidUntil: plusCalendarMonth(starts), cloudAccess: "read_only" });
    expect([...mollie.subscriptions.values()][0].startDate).toBe(parisCalendarDate(plusCalendarMonth(starts, "Europe/Paris")));
    const account = store.account("acme", "test")!;
    expect(subscriptionAccess(store.subscription(account.id), 7, Date.parse(starts))).toBe("paid");
    expect(service.receipt(ctx(), service.status(ctx()).receipts[0].id).content).toContain("pas une renonciation");
  });
  it("records an idempotent withdrawal separately from cancellation and does not claim a refund", async () => {
    const { service, store, mollie } = harness();
    await initial(service, mollie);
    const body = { confirm: "CONFIRM_WITHDRAWAL", confirmationEmail: user.email, fullName: "Test Customer", locale: "fr" };
    const first = await service.withdraw(ctx(), user, body);
    const second = await service.withdraw(ctx(), user, body);
    expect(first.withdrawal).toEqual(second.withdrawal);
    expect(first.receipt.id).toBe(second.receipt.id);
    expect(first.refundStatus).toBe("not_processed");
    expect(service.status(ctx())).toMatchObject({ cloudAccess: "read_only", cancelRequested: true, status: "review_required" });
    expect(mollie.cancelCalls).toBe(1);
    expect(store.receipts(store.account("acme", "test")!.id)).toHaveLength(2);
    expect(service.receipt(ctx(), first.receipt.id).content).toContain("ne confirme ni un montant remboursable ni un remboursement");
  });
  it("preserves the withdrawal request and receipt when remote cancellation is temporarily unavailable", async () => {
    const { service, mollie } = harness();
    await initial(service, mollie);
    const cancel = mollie.cancelSubscription.bind(mollie);
    mollie.cancelSubscription = async () => { throw new Error("offline"); };
    const result = await service.withdraw(ctx(), user, { confirm: "CONFIRM_WITHDRAWAL", confirmationEmail: user.email, fullName: "Test Customer", locale: "en" });
    expect(result.status.withdrawal?.id).toBe(result.withdrawal.id);
    expect(result.status.cancelRequested).toBe(true);
    expect(service.receipt(ctx(), result.receipt.id).content).toContain("withdrawal acknowledgement");
    mollie.cancelSubscription = cancel;
    expect((await service.reconcile()).errors).toBe(0);
    expect([...mollie.subscriptions.values()][0].status).toBe("canceled");
  });
  it("persists durable receipt delivery evidence without treating uncertain SMTP as successful", async () => {
    const { config, store, mollie } = harness();
    let deliveries = 0;
    const service = new BillingService(config, store, mollie, async () => { deliveries++; throw new Error("SMTP timeout after DATA"); });
    await initial(service, mollie);
    expect(service.status(ctx()).receipts[0].deliveryStatus).toBe("uncertain");
    await service.deliverPendingReceipts();
    expect(deliveries).toBe(1);
    const restarting = new BillingService(config, store, mollie, async () => { deliveries++; });
    await restarting.deliverPendingReceipts();
    expect(deliveries).toBe(1);
  });
  it("sends the exact saved terms once and marks success only after the mailer accepts", async () => {
    const { config, store, mollie } = harness();
    const sent: string[] = [];
    const service = new BillingService(config, store, mollie, async receipt => { sent.push(receipt.content); });
    const { remote } = await initial(service, mollie);
    config.termsText.fr = "A different later contract";
    await service.processPayment(remote.id);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("Conditions de test FR");
    expect(sent[0]).not.toContain("A different later contract");
    expect(service.status(ctx()).receipts[0].deliveryStatus).toBe("sent");
  });
  it("offers only initial methods that can establish an enabled recurring mandate", async () => {
    const { service, mollie } = harness();
    let requested: unknown;
    const create = mollie.createPayment.bind(mollie);
    mollie.listMethods = async (sequence?: "first" | "recurring") => sequence === "first"
      ? [{ id: "creditcard" }, { id: "bancontact" }, { id: "paybybank" }] : [{ id: "creditcard" }];
    mollie.createPayment = async (body, key) => { requested = body; return create(body, key); };
    await service.checkout(ctx(), user, consent());
    expect(requested).toMatchObject({ method: ["creditcard"], locale: "fr_FR", sequenceType: "first" });
    mollie.listMethods = async (sequence?: "first" | "recurring") => sequence === "first" ? [{ id: "bancontact" }] : [{ id: "creditcard" }];
    expect((await service.connection()).providerReady).toBe(false);
  });
  it("waits for a delayed mandate before starting the one-hour subscription creation retry window", async () => {
    const { service, store, mollie } = harness();
    mollie.mandates = [];
    await initial(service, mollie);
    const account = store.account("acme", "test")!;
    store.db.prepare("UPDATE billing_subscriptions SET created_at=? WHERE account_id=?").run("2020-01-01T00:00:00.000Z", account.id);
    expect(store.subscription(account.id)?.setup_requested_at).toBeNull();
    mollie.mandates = [{ id: "mdt_valid", status: "valid" }];
    await service.ensureSubscription(account.id);
    expect(mollie.createSubscriptionCalls).toBe(1);
    expect(store.subscription(account.id)?.setup_requested_at).toBeTruthy();
  });
  it("does not retry an unknown subscription creation beyond the provider idempotency window", async () => {
    const { service, store, mollie } = harness();
    mollie.rejectSubscription = true;
    await initial(service, mollie);
    const account = store.account("acme", "test")!;
    store.db.prepare("UPDATE billing_subscriptions SET setup_requested_at=? WHERE account_id=?").run("2020-01-01T00:00:00.000Z", account.id);
    mollie.rejectSubscription = false;
    await expect(service.ensureSubscription(account.id)).rejects.toThrow(/idempotency/);
    expect(mollie.createSubscriptionCalls).toBe(1);
  });
});

describe("billing HTTP boundary", () => {
  it("paginates Mollie reconciliation data and rejects cross-origin page URLs", async () => {
    const visited: string[] = [];
    const gateway = new MollieHttpGateway("test_dummy", (async (url: string | URL) => {
      visited.push(String(url));
      const page = visited.length;
      return new Response(JSON.stringify({ _embedded: { payments: [{ id: `tr_${page}` }] },
        _links: page === 1 ? { next: { href: "https://api.mollie.com/v2/customers/cst_one/subscriptions/sub_one/payments?from=tr_2&limit=250" } } : {} }), { status: 200 });
    }) as typeof fetch);
    expect((await gateway.listSubscriptionPayments("cst_one", "sub_one")).map((p) => p.id)).toEqual(["tr_1", "tr_2"]);
    expect(visited).toHaveLength(2);
    const malicious = new MollieHttpGateway("test_dummy", (async () =>
      new Response(JSON.stringify({ _embedded: { payments: [] }, _links: { next: { href: "https://evil.invalid/steal" } } }), { status: 200 })) as typeof fetch);
    await expect(malicious.listSubscriptionPayments("cst_one", "sub_one")).rejects.toThrow(/Unsafe Mollie pagination/);
  });
  it("offers read-only plans when disabled and never mounts any payment handler", async () => {
    const app = express(); app.use(express.json());
    mountBillingApi(app, { config: conf({ mode: "disabled", checkoutEnabled: false }) });
    const server = app.listen(0);
    try {
      const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      expect((await (await fetch(`${root}/api/billing/plans`)).json()).checkoutEnabled).toBe(false);
      expect((await fetch(`${root}/api/billing/checkout`, { method: "POST" })).status).toBe(503);
      expect((await fetch(`${root}/api/billing/mollie/webhook`, { method: "POST" })).status).toBe(503);
    } finally { server.close(); }
  });

  it("authenticates tenant-owned routes but permits verified URL-encoded Mollie webhooks", async () => {
    const { config, store, mollie } = harness();
    const dir = directory(), tenants = new TenantStore(join(dir, "tenants.json"));
    tenants.upsert(ctx().tenant!);
    tenants.upsert(ctx("globex").tenant!);
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
    const oidc = { issuer: "https://auth.test/realms/gtm", clientId: "gtm-console", jwksUrl: "https://auth.test/certs" };
    const token = (tenant: string, role: string) => {
      const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
      const header = encode({ alg: "RS256", kid: "k1" });
      const payload = encode({ iss: oidc.issuer, aud: oidc.clientId, sub: "u1", email: user.email,
        email_verified: true, exp: Math.floor(Date.now() / 1000) + 300,
        organization: [tenant], groups: [`/tenants/${tenant}/${role}`] });
      return `${header}.${payload}.${sign("sha256", Buffer.from(`${header}.${payload}`), privateKey).toString("base64url")}`;
    };
    const app = express(); app.use(express.json());
    mountBillingApi(app, { config, store, gateway: mollie, tenantStore: tenants, oidc, jwksLoader: async () => ({ keys: [jwk] }), scheduler: false });
    let dispatched = 0;
    mountConsoleApi(app, { config: oidc, store: tenants, jwksLoader: async () => ({ keys: [jwk] }), cloud: new CloudAccess(config, store), routes: [{ path: "/billing-probe", needsUrl: false, handler: async () => ({ dispatched: ++dispatched }) }] });
    const server = app.listen(0);
    try {
      const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      const protectedCall = () => fetch(`${root}/api/console/billing-probe`, { method: "POST", headers: { Authorization: `Bearer ${token("acme", "tenant-admin")}`, "X-Tenant": "acme", "Content-Type": "application/json" }, body: "{}" });
      expect((await protectedCall()).status).toBe(402); expect(dispatched).toBe(0);
      const call = (route: string, tenant: string, role = "tenant-admin", body?: object, origin = config.publicOrigin) =>
        fetch(`${root}/api/billing${route}`, { method: body ? "POST" : "GET",
          headers: { Authorization: `Bearer ${token(tenant, role)}`, "X-Tenant": tenant,
            "Content-Type": "application/json", Origin: origin },
          body: body ? JSON.stringify(body) : undefined });
      expect((await fetch(`${root}/api/billing/status`)).status).toBe(401);
      expect((await call("/checkout", "acme", "tenant-user", consent())).status).toBe(403);
      expect((await call("/checkout", "acme", "tenant-admin", consent(), "https://evil.invalid")).status).toBe(403);
      expect((await call("/checkout", "acme", "tenant-admin", consent())).status).toBe(200);
      expect((await call("/status", "globex")).status).toBe(200);
      expect((await (await call("/status", "globex")).json()).plan).toBeNull();
      const payment = [...mollie.payments.values()][0]; mollie.pay(payment.id);
      const webhook = await fetch(`${root}/api/billing/mollie/webhook`, { method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `id=${payment.id}` });
      expect(webhook.status).toBe(200);
      expect((await protectedCall()).status).toBe(200); expect(dispatched).toBe(1);
      expect((await call("/connection", "acme")).status).toBe(403);
      expect((await (await call("/status", "acme")).json()).plan).toBe("solo");
      expect((await (await call("/status", "globex")).json()).plan).toBeNull();
      expect((await fetch(`${root}/api/billing/mollie/webhook`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "id=tr_wrong&status=paid" })).status).toBe(400);
    } finally { server.close(); }
  });
});
