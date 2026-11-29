import { CloudAccess, subscriptionAccess } from "./access.js";
import { createHash } from "node:crypto";
import type { TokenClaims } from "../console/auth.js";
import type { TenantContext } from "../tenants/context.js";
import { billingCatalog, billingPublicContract, planPrice, PILOT_PLANS, type BillingConfig } from "./config.js";
import type { MollieGateway, MolliePayment } from "./mollie.js";
import { BillingConflict, BillingStore, type BillingAccount, type BillingAttempt, type BillingSubscription } from "./store.js";
import { consentSnapshot, type BillingConsentSnapshot } from "./consent.js";
import { cancellationReceipt, contractReceipt, planChangeReceipt, withdrawalReceipt, type BillingReceiptSender } from "./receipts.js";
import { parisCalendarDate } from "./consumer-calendar.js";

export class BillingRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

const secureKey = (parts: string[]) => createHash("sha256").update(parts.join(":"), "utf8").digest("hex").slice(0, 36);
const validEmail = (value: unknown): value is string => typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
const isoDate = (value: string) => value.slice(0, 10);
const centsOf = (value: string): number => {
  if (!/^\d+\.\d{2}$/.test(value)) throw new BillingConflict("Invalid Mollie amount");
  const cents = Number(value.replace(".", ""));
  if (!Number.isSafeInteger(cents)) throw new BillingConflict("Invalid Mollie amount");
  return cents;
};


export class BillingService {
  private checkoutInFlight = new Map<string, Promise<{ attemptId: string; checkoutUrl: string; reused: boolean }>>();
  readonly access: CloudAccess;
  constructor(readonly config: BillingConfig, readonly store: BillingStore, private mollie: MollieGateway, private receiptSender?: BillingReceiptSender) { this.access = new CloudAccess(config, store); }

  /** Read-only provider verification; never creates a customer, payment or subscription. */
  async connection() {
    const [profile, first, recurring] = await Promise.all([this.mollie.getProfile(), this.mollie.listMethods("first"), this.mollie.listMethods("recurring")]);
    // Bank-based first payments create a SEPA mandate, so merely having cards
    // enabled for renewals is insufficient to offer Bancontact/Pay by Bank.
    const mandateMethod: Record<string, string> = { creditcard: "creditcard", paypal: "paypal", belfius: "directdebit", bancontact: "directdebit", eps: "directdebit", ideal: "directdebit", kbc: "directdebit", paybybank: "directdebit" };
    const recurringIds = new Set(recurring.map(m => m.id));
    const allowedFirstMethods = first.map(m => m.id).filter(id => recurringIds.has(mandateMethod[id]));
    return { mode: this.config.mode, profileMatches: profile.id === this.config.profileId,
      profileStatus: profile.status ?? "unknown", firstMethods: first.map(m => m.id), recurringMethods: recurring.map(m => m.id),
      allowedFirstMethods,
      providerReady: profile.id === this.config.profileId && allowedFirstMethods.length > 0 && (this.config.mode !== "live" || profile.status === "verified"),
      checkoutEnabled: this.config.checkoutEnabled, checkedAt: new Date().toISOString(),
      note: "Provider connectivity only; webhook delivery and completed payment lifecycle must be tested separately." };
  }

  publicPlans() {
    return {
      mode: this.config.mode, checkoutEnabled: this.config.checkoutEnabled,
      pricesApproved: this.config.pricesApproved, termsVersion: this.config.termsVersion || null,
      termsUrls: this.config.termsUrls, limitsVersion: this.config.limits?.version ?? null,
      ...billingPublicContract(this.config),
      plans: billingCatalog(this.config), openSourceFree: true,
    };
  }

  private tenantId(context: TenantContext): string {
    if (!context.tenant || context.tenant.status !== "active") throw new BillingRequestError(403, "Sélectionnez un espace client actif.");
    return context.tenant.id;
  }
  private admin(context: TenantContext): string {
    const id = this.tenantId(context);
    if (!context.platformAdmin && context.role !== "tenant-admin") throw new BillingRequestError(403, "Réservé à l'administrateur de l'organisation.");
    return id;
  }
  private assertMode() {
    if (this.config.mode === "disabled") throw new BillingRequestError(503, "La facturation Cloud n'est pas activée.");
  }
  private assertCheckout() {
    this.assertMode();
    if (!this.config.checkoutEnabled) throw new BillingRequestError(503, "Les nouveaux abonnements ne sont pas encore ouverts.");
    if (this.config.mode === "live" && !this.receiptSender) throw new BillingRequestError(503, "Les confirmations contractuelles ne sont pas configurées.");
  }

  /** Status never accepts a tenant ID from the request body. */
  status(context: TenantContext, user?: TokenClaims) {
    const tenantId = this.tenantId(context);
    const account = this.store.account(tenantId, this.config.mode);
    const sub = account && this.store.subscription(account.id);
    const attempt = account && this.store.recentAttempts(account.id)[0];
    const withdrawal = account && this.store.withdrawal(account.id);
    const receipts = account ? this.store.receipts(account.id) : [];
    const original = sub?.first_attempt_id ? this.store.consent("checkout", sub.first_attempt_id) : undefined;
    const accepted = original ? JSON.parse(original.snapshot_json) as BillingConsentSnapshot : null;
    const confirmationPending = this.config.mode === "live" && Boolean(sub?.contract_concluded_at) && !sub?.contract_receipt_confirmed_at;
    return {
      ...this.publicPlans(), tenantId, plan: sub?.plan_key ?? null,
      status: confirmationPending && sub?.status !== "review_required" ? "confirmation_pending" : sub?.status ?? attempt?.status ?? "free", cloudAccess: subscriptionAccess(sub, this.config.graceDays),
      confirmationPending, customerType: accepted?.customerType ?? null, immediateServiceRequested: accepted?.immediateServiceRequested ?? null,
      withdrawalRecipientEmail: (context.platformAdmin || context.role === "tenant-admin") && user?.email_verified === true && validEmail(user.email) ? user.email : null,
      contractReference: sub?.first_attempt_id ?? null,
      enrolled: this.access.enrolled(tenantId), limits: sub ? this.config.limits?.[sub.plan_key] ?? null : null,
      usagePeriod: new Date().toISOString().slice(0, 7),
      paidUntil: sub?.paid_until ?? null, nextPaymentDate: sub?.next_payment_date ?? null,
      serviceStartsAt: sub?.service_starts_at ?? null, contractConcludedAt: sub?.contract_concluded_at ?? null,
      withdrawalDeadlineAt: sub?.withdrawal_deadline_at ?? null,
      cancelRequested: Boolean(sub?.cancel_requested), pendingPlan: sub?.pending_plan_key ?? null,
      cancellationConfirmedAt: sub?.cancellation_confirmed_at ?? null,
      pendingPlanStatus: sub?.pending_plan_key ? (sub.pending_plan_confirmed_at ? "scheduled" : "pending_confirmation") : null,
      withdrawal: withdrawal ? { id: withdrawal.id, requestedAt: withdrawal.requested_at, receiptId: receipts.find(r => r.kind === "withdrawal" && r.reference === withdrawal.id)?.id ?? null } : null,
      receipts: receipts.map(r => ({ id: r.id, kind: r.kind, createdAt: r.created_at, deliveryStatus: r.delivery_status })),
      latestAttempt: attempt ? { id: attempt.id, status: attempt.status, plan: attempt.plan_key } : null,
      usage: account ? this.store.usage(account.id) : [],
    };
  }

  async checkout(context: TenantContext, user: TokenClaims, body: Record<string, unknown>) {
    this.assertCheckout();
    const tenantId = this.admin(context);
    if (!this.access.enrolled(tenantId)) throw new BillingRequestError(403, "This workspace is not enrolled in Cloud billing.");
    if (user.email_verified !== true || !validEmail(user.email) || !user.sub) throw new BillingRequestError(403, "Une identité et une adresse email vérifiées sont requises.");
    const key = body.planKey;
    if (key !== "solo" && key !== "agency") throw new BillingRequestError(400, "Formule inconnue.");
    const accepted = consentSnapshot(this.config, key, body);
    if (!accepted) throw new BillingRequestError(400, "Confirmez séparément les conditions, le renouvellement et l'offre en vigueur.");
    const connection = await this.connection();
    if (!connection.providerReady) throw new BillingRequestError(503, "The GTM Mollie profile or recurring methods are not ready.");
    const price = planPrice(this.config, key);
    let prepared: ReturnType<BillingStore["prepareCheckout"]>;
    try { prepared = this.store.prepareCheckout({ tenantId, mode: this.config.mode, plan: key, cents: price.cents, actor: user.sub, termsVersion: this.config.termsVersion, limitsVersion: this.config.limits?.version, consent: { email: user.email, snapshot: accepted } }); }
    catch (error) { if (error instanceof BillingConflict) throw new BillingRequestError(409, error.message); throw error; }
    const { attempt } = prepared;
    if (attempt.checkout_url) return { attemptId: attempt.id, checkoutUrl: attempt.checkout_url, reused: true };
    const inFlight = this.checkoutInFlight.get(attempt.id);
    if (inFlight) return inFlight.then((value) => ({ ...value, reused: true }));
    const operation = this.startCheckoutPayment(context, user, attempt, prepared.account.id, connection.allowedFirstMethods, accepted.locale);
    this.checkoutInFlight.set(attempt.id, operation);
    try { return await operation; }
    finally { this.checkoutInFlight.delete(attempt.id); }
  }

  /** Only the authenticated workspace's stored attempt may be reconciled after
   * returning from Checkout. Browser query parameters never constitute payment proof. */
  async refresh(context: TenantContext, _user: TokenClaims, body: Record<string, unknown>) {
    this.assertMode();
    const account = this.store.account(this.admin(context), this.config.mode);
    const attempt = typeof body.attemptId === "string" ? this.store.attempt(body.attemptId) : undefined;
    if (!account || !attempt || attempt.account_id !== account.id || attempt.mode !== this.config.mode) throw new BillingRequestError(404, "Tentative de paiement introuvable dans cet espace.");
    if (attempt.mollie_payment_id) await this.processPayment(attempt.mollie_payment_id);
    return this.status(context, _user);
  }

  receipt(context: TenantContext, id: string) {
    const account = this.store.account(this.admin(context), this.config.mode);
    const receipt = this.store.receipt(id);
    if (!account || !receipt || receipt.account_id !== account.id) throw new BillingRequestError(404, "Reçu introuvable dans cet espace.");
    return receipt;
  }

  /** A persisted request and acknowledgement are distinct from a refund. No
   * refund or eligibility decision is inferred from the customer declaration. */
  async withdraw(context: TenantContext, user: TokenClaims, body: Record<string, unknown>) {
    this.assertMode();
    const account = this.store.account(this.admin(context), this.config.mode);
    const sub = account && this.store.subscription(account.id);
    if (!account || !sub || !sub.contract_concluded_at) throw new BillingRequestError(404, "Aucun contrat confirmé dans cet espace.");
    if (!user.sub || user.email_verified !== true || !validEmail(user.email)) throw new BillingRequestError(403, "Adresse de confirmation vérifiée requise.");
    if (body.confirm !== "CONFIRM_WITHDRAWAL" || body.confirmationEmail !== user.email || typeof body.fullName !== "string" || body.fullName.trim().length < 2 || body.fullName.length > 160 ||
      /[\r\n\x00-\x1f]/.test(body.fullName) || (body.locale !== "fr" && body.locale !== "en")) throw new BillingRequestError(400, "Vérifiez votre nom et confirmez la rétractation.");
    const request = this.store.requestWithdrawal(account.id, user.sub, user.email, body.fullName.trim(), body.locale, {
      contractReference: sub.first_attempt_id, tenantId: account.tenant_id, mode: account.mode,
      contractConcludedAt: sub.contract_concluded_at, serviceStartsAt: sub.service_starts_at,
      sellerEmail: this.config.seller?.contactEmail ?? null,
    });
    const receipt = this.store.saveReceipt(account.id, "withdrawal", request.id, request.actor_email, request.locale, withdrawalReceipt(request));
    try { await this.cancel(context, user, { confirm: "CANCEL_SUBSCRIPTION" }); }
    catch { this.store.event(account.id, "withdrawal_cancellation_pending", request.id); }
    await this.deliverReceipt(receipt.id);
    return { status: this.status(context, user), withdrawal: { id: request.id, requestedAt: request.requested_at },
      receipt: { id: receipt.id, deliveryStatus: this.store.receipt(receipt.id)!.delivery_status }, refundStatus: "not_processed" };
  }

  private ensureContractReceipt(accountId: string) {
    const sub = this.store.subscription(accountId);
    if (!sub?.first_attempt_id || !sub.contract_concluded_at) return;
    const accepted = this.store.consent("checkout", sub.first_attempt_id);
    if (!accepted) return;
    const snapshot = JSON.parse(accepted.snapshot_json) as { locale: "fr" | "en" };
    this.store.saveReceipt(accountId, "contract", sub.first_attempt_id, accepted.actor_email, snapshot.locale, contractReceipt(accepted, sub));
  }

  private ensureCancellationReceipt(accountId: string) {
    const sub = this.store.subscription(accountId);
    if (!sub?.cancellation_confirmed_at || !sub.first_attempt_id || this.store.withdrawal(accountId)) return;
    const accepted = this.store.consent("checkout", sub.first_attempt_id);
    if (!accepted) return;
    const snapshot = JSON.parse(accepted.snapshot_json) as BillingConsentSnapshot;
    this.store.saveReceipt(accountId, "cancellation", sub.first_attempt_id, accepted.actor_email, snapshot.locale, cancellationReceipt(sub, snapshot.locale));
  }

  private async deliverReceipt(id: string) {
    if (!this.receiptSender || !this.store.claimReceipt(id)) return;
    try { await this.receiptSender(this.store.receipt(id)!); this.store.finishReceipt(id, true); }
    catch { this.store.finishReceipt(id, false); }
  }
  async deliverPendingReceipts() {
    for (const receipt of this.store.pendingReceipts()) {
      await this.deliverReceipt(receipt.id);
      if (receipt.kind === "contract" && this.store.receipt(receipt.id)?.delivery_status === "sent") {
        try { await this.ensureSubscription(receipt.account_id); }
        catch { this.store.subscriptionError(receipt.account_id, "Recurring setup pending after confirmation delivery"); }
      }
    }
  }

  private async startCheckoutPayment(context: TenantContext, user: TokenClaims, attempt: BillingAttempt, accountId: string, methods: string[], locale: "fr" | "en") {
    // Mollie's idempotency cache is only one hour. Beyond it, require reconciliation
    // rather than risk creating an extra customer/payment after an unknown timeout.
    if (Date.now() - Date.parse(attempt.created_at) > 50 * 60_000) throw new BillingRequestError(409, "Checkout à rapprocher avant une nouvelle tentative. Contactez le support.");
    let account = this.store.accountById(accountId)!;
    if (!account.mollie_customer_id) {
      const customer = await this.mollie.createCustomer({ name: context.tenant!.name, email: user.email! }, account.customer_key);
      if (!/^cst_[A-Za-z0-9]+$/.test(customer.id)) throw new BillingConflict("Invalid Mollie customer");
      this.store.setCustomer(account.id, customer.id);
      account = this.store.accountById(account.id)!;
    }
    const redirectUrl = new URL(this.config.returnUrl);
    redirectUrl.searchParams.set("billingAttempt", attempt.id);
    redirectUrl.searchParams.set("tenant", attempt.tenant_id);
    redirectUrl.searchParams.set("lang", locale);
    redirectUrl.hash = "billing";
    const remote = await this.mollie.createPayment({
      amount: { currency: "EUR", value: (attempt.amount_cents / 100).toFixed(2) }, description: `${PILOT_PLANS[attempt.plan_key].name} — premier mois`,
      customerId: account.mollie_customer_id, sequenceType: "first",
      method: methods, locale: locale === "fr" ? "fr_FR" : "en_US",
      redirectUrl: redirectUrl.toString(), webhookUrl: this.config.webhookUrl,
      metadata: { application: "gtm-growth", accountId: account.id, tenantId: attempt.tenant_id, attemptId: attempt.id, planKey: attempt.plan_key },
    }, attempt.id);
    this.assertRemote(remote, account, attempt.amount_cents);
    if (!/^tr_[A-Za-z0-9]+$/.test(remote.id) || remote.metadata?.attemptId !== attempt.id || remote.subscriptionId) throw new BillingConflict("Invalid first payment");
    const checkoutUrl = remote._links?.checkout?.href;
    if (!checkoutUrl || !this.safeMollieUrl(checkoutUrl)) throw new BillingConflict("Invalid Mollie checkout URL");
    this.store.setCheckoutPayment(attempt.id, remote.id, checkoutUrl);
    return { attemptId: attempt.id, checkoutUrl, reused: false };
  }

  private safeMollieUrl(raw: string) {
    try { const u = new URL(raw); return u.protocol === "https:" && !u.username && !u.password && !u.port && (u.hostname === "mollie.com" || u.hostname.endsWith(".mollie.com")); }
    catch { return false; }
  }
  private assertRemote(payment: MolliePayment, account: BillingAccount, cents: number) {
    if (payment.profileId !== this.config.profileId || payment.mode !== this.config.mode || payment.customerId !== account.mollie_customer_id ||
        payment.amount?.currency !== "EUR" || centsOf(payment.amount.value) !== cents) throw new BillingConflict("Mollie payment/profile mismatch");
  }

  /** The classic webhook only supplies a payment ID. Always GET the full payment. */
  async processPayment(paymentId: string): Promise<{ applied: boolean; kind: string }> {
    this.assertMode();
    if (!/^tr_[A-Za-z0-9]{1,96}$/.test(paymentId)) throw new BillingRequestError(400, "Identifiant de paiement invalide.");
    const payment = await this.mollie.getPayment(paymentId);
    if (payment.id !== paymentId || payment.mode !== this.config.mode || payment.profileId !== this.config.profileId || payment.amount?.currency !== "EUR") {
      throw new BillingConflict("Foreign Mollie payment");
    }
    let account: BillingAccount | undefined;
    let attempt: BillingAttempt | undefined;
    let sub: BillingSubscription | undefined;
    let kind: "first" | "renewal";
    if (payment.subscriptionId) {
      kind = "renewal";
      sub = this.store.subscriptionByRemote(payment.subscriptionId);
      account = sub && this.store.accountById(sub.account_id);
      if (!sub || !account || sub.mode !== this.config.mode || sub.mollie_subscription_id !== payment.subscriptionId) throw new BillingConflict("Unknown GTM subscription");
      const cents = centsOf(payment.amount.value);
      const recorded = this.store.payment(payment.id);
      if (recorded ? cents !== recorded.amount_cents : cents !== sub.amount_cents && cents !== sub.pending_amount_cents) throw new BillingConflict("Renewal amount mismatch");
      if (!recorded && cents !== sub.amount_cents && cents === sub.pending_amount_cents && !sub.pending_plan_confirmed_at) throw new BillingConflict("Plan change must be reconciled before applying its renewal");
      const meta = payment.metadata ?? {};
      if (meta.application && (meta.application !== "gtm-growth" || meta.accountId !== account.id)) throw new BillingConflict("Renewal metadata mismatch");
    } else {
      kind = "first";
      const meta = payment.metadata ?? {};
      if (meta.application !== "gtm-growth" || typeof meta.attemptId !== "string" || typeof meta.accountId !== "string") throw new BillingConflict("Unrecognized first payment");
      attempt = this.store.attempt(meta.attemptId);
      account = attempt && this.store.accountById(attempt.account_id);
      if (!attempt || !account || account.id !== meta.accountId || meta.tenantId !== account.tenant_id ||
          meta.planKey !== attempt.plan_key || attempt.mode !== this.config.mode) throw new BillingConflict("First payment correlation mismatch");
      if (centsOf(payment.amount.value) !== attempt.amount_cents) throw new BillingConflict("First payment amount mismatch");
    }
    if (!account || !payment.customerId || account.mollie_customer_id !== payment.customerId) throw new BillingConflict("Customer mismatch");
    const positiveReversal = (amount: MolliePayment["amountRefunded"]) => {
      if (!amount) return false;
      if (amount.currency !== "EUR") throw new BillingConflict("Reversal currency mismatch");
      return centsOf(amount.value) > 0;
    };
    const reversal = positiveReversal(payment.amountChargedBack) ? "charged_back" : positiveReversal(payment.amountRefunded) ? "refunded" : null;
    const result = this.store.recordVerifiedPayment({ accountId: account.id, attemptId: attempt?.id,
      paymentId: payment.id, subscriptionId: payment.subscriptionId, status: reversal ?? payment.status,
      cents: centsOf(payment.amount.value), currency: "EUR", paidAt: payment.paidAt, createdAt: payment.createdAt, kind });
    this.ensureContractReceipt(account.id);
    for (const receipt of this.store.receipts(account.id)) if (receipt.delivery_status === "pending") await this.deliverReceipt(receipt.id);
    if (result.setupPending) {
      try { await this.ensureSubscription(account.id); }
      catch (error) { this.store.subscriptionError(account.id, `Setup pending: ${(error as Error).name}`); }
    }
    return { applied: result.applied, kind };
  }

  /** First month was charged already. Recurring debits start at the next due date. */
  async ensureSubscription(accountId: string): Promise<void> {
    const sub = this.store.subscription(accountId);
    const account = this.store.accountById(accountId);
    if (!sub || !account || !account.mollie_customer_id || !sub.paid_until || sub.mollie_subscription_id) return;
    if (this.config.mode === "live" && !sub.contract_receipt_confirmed_at) return;
    const prior = await this.mollie.listSubscriptions(account.mollie_customer_id);
    const matched = prior.filter((s) => s.metadata?.application === "gtm-growth" && s.metadata?.accountId === accountId &&
      s.metadata?.createKey === sub.create_key);
    if (matched.length > 1) throw new BillingConflict("Duplicate remote subscriptions; manual intervention required");
    let remote = matched[0];
    if (!remote) {
      if (this.store.subscription(accountId)?.cancel_requested) { this.store.setCanceled(accountId); this.ensureCancellationReceipt(accountId); return; }
      if (this.store.subscription(accountId)?.status === "review_required") return;
      if (sub.setup_requested_at && Date.now() - Date.parse(sub.setup_requested_at) > 50 * 60_000) {
        throw new BillingConflict("Unknown setup older than Mollie idempotency window; manual review required");
      }
      const mandates = await this.mollie.listMandates(account.mollie_customer_id);
      if (!mandates.some((m) => m.status === "valid" || m.status === "pending")) throw new BillingConflict("Recurring mandate unavailable");
      // Re-check after the awaited provider call: a refund or withdrawal can
      // arrive while the mandate lookup is in flight.
      const current = this.store.subscription(accountId);
      if (!current || current.cancel_requested || current.status === "review_required") return;
      this.store.markSetupRequested(accountId);
      remote = await this.mollie.createSubscription(account.mollie_customer_id, {
        amount: { currency: "EUR", value: (sub.amount_cents / 100).toFixed(2) },
        interval: "1 month", startDate: sub.period_timezone === "Europe/Paris" ? parisCalendarDate(sub.paid_until) : isoDate(sub.paid_until),
        description: `${PILOT_PLANS[sub.plan_key].name} — abonnement mensuel`,
        webhookUrl: this.config.webhookUrl,
        metadata: { application: "gtm-growth", accountId, tenantId: sub.tenant_id, planKey: sub.plan_key, createKey: sub.create_key },
      }, sub.create_key);
    }
    if (remote.customerId !== account.mollie_customer_id || remote.mode !== this.config.mode ||
      remote.amount.currency !== "EUR" || centsOf(remote.amount.value) !== sub.amount_cents) throw new BillingConflict("Remote subscription mismatch");
    if (!/^sub_[A-Za-z0-9]+$/.test(remote.id) || !["active", "pending", "canceled"].includes(remote.status)) throw new BillingConflict("Unexpected remote subscription status");
    this.store.setRemoteSubscription(accountId, remote.id, remote.nextPaymentDate ?? null);
    // A concurrent cancellation may have arrived during remote creation.
    if (this.store.subscription(accountId)?.cancel_requested || this.store.subscription(accountId)?.status === "review_required" || remote.status === "canceled") {
      if (remote.status !== "canceled") {
        const canceled = await this.mollie.cancelSubscription(account.mollie_customer_id, remote.id);
        if (canceled.status !== "canceled") throw new BillingConflict("Cancellation not confirmed by Mollie");
      }
      this.store.setCanceled(accountId);
      this.ensureCancellationReceipt(accountId);
    }
  }

  async cancel(context: TenantContext, user: TokenClaims, body: Record<string, unknown>) {
    this.assertMode();
    const account = this.store.account(this.admin(context), this.config.mode);
    const sub = account && this.store.subscription(account.id);
    if (!account || !sub) throw new BillingRequestError(404, "Aucun abonnement à résilier.");
    if (body.confirm !== "CANCEL_SUBSCRIPTION") throw new BillingRequestError(400, "Confirmation de résiliation requise.");
    if (sub.status === "canceled" && sub.cancel_requested) { this.ensureCancellationReceipt(account.id); return this.status(context, user); }
    if (!sub.cancel_requested) this.store.requestCancel(account.id, user.sub ?? "unknown");
    if (sub.mollie_subscription_id && account.mollie_customer_id) {
      const current = await this.mollie.getSubscription(account.mollie_customer_id, sub.mollie_subscription_id);
      if (current.id !== sub.mollie_subscription_id || current.customerId !== account.mollie_customer_id || current.mode !== this.config.mode) throw new BillingConflict("Remote subscription mismatch");
      const remote = current.status === "canceled" ? current : await this.mollie.cancelSubscription(account.mollie_customer_id, sub.mollie_subscription_id);
      if (remote.status !== "canceled") throw new BillingConflict("Cancellation not confirmed by Mollie");
    }
    this.store.setCanceled(account.id, user.sub);
    this.ensureCancellationReceipt(account.id);
    for (const receipt of this.store.receipts(account.id)) if (receipt.kind === "cancellation") await this.deliverReceipt(receipt.id);
    return this.status(context, user);
  }

  async changePlan(context: TenantContext, user: TokenClaims, body: Record<string, unknown>) {
    this.assertMode();
    const account = this.store.account(this.admin(context), this.config.mode);
    const sub = account && this.store.subscription(account.id);
    if (!account || !sub || !sub.mollie_subscription_id || !account.mollie_customer_id || sub.cancel_requested || sub.status !== "active") {
      throw new BillingRequestError(409, "Aucun abonnement actif modifiable.");
    }
    const plan = body.planKey;
    if (plan !== "solo" && plan !== "agency") throw new BillingRequestError(400, "Formule inconnue.");
    if (!user.sub || user.email_verified !== true || !validEmail(user.email)) throw new BillingRequestError(403, "Identité vérifiée requise.");
    const accepted = consentSnapshot(this.config, plan, body);
    if (!accepted) throw new BillingRequestError(400, "Confirm the current price, terms and limits separately.");
    const originalConsent = sub.first_attempt_id ? this.store.consent("checkout", sub.first_attempt_id) : undefined;
    const original = originalConsent ? JSON.parse(originalConsent.snapshot_json) as BillingConsentSnapshot : undefined;
    if (!original || accepted.customerType !== original.customerType || accepted.immediateServiceRequested !== original.immediateServiceRequested) {
      throw new BillingRequestError(409, "Un changement de formule ne change pas la qualité du client ni la demande initiale de démarrage.");
    }
    if (plan === sub.plan_key && !sub.pending_plan_key) return this.status(context, user);
    if (sub.pending_plan_key && sub.pending_plan_key !== plan) throw new BillingRequestError(409, "Un changement de formule est déjà planifié.");
    const cents = planPrice(this.config, plan).cents;
    this.store.schedulePlan(account.id, plan, cents, user.sub, { email: user.email, snapshot: accepted });
    await this.updatePendingPlan(account.id);
    return this.status(context, user);
  }

  private async updatePendingPlan(accountId: string) {
    const sub = this.store.subscription(accountId);
    const account = this.store.accountById(accountId);
    if (!sub?.pending_plan_key || !sub.mollie_subscription_id || !account?.mollie_customer_id) return;
    const accepted = sub.pending_consent_id ? this.store.consentById(sub.pending_consent_id) : undefined;
    if (accepted) {
      const snapshot = JSON.parse(accepted.snapshot_json) as BillingConsentSnapshot;
      const receipt = this.store.saveReceipt(accountId, "plan_change", accepted.id, accepted.actor_email, snapshot.locale, planChangeReceipt(accepted, sub));
      await this.deliverReceipt(receipt.id);
      if (this.config.mode === "live" && this.store.receipt(receipt.id)?.delivery_status !== "sent") return;
    } else if (this.config.mode === "live") throw new BillingConflict("Missing plan-change contractual confirmation");
    const remote = await this.mollie.updateSubscription(account.mollie_customer_id, sub.mollie_subscription_id, {
      amount: { currency: "EUR", value: (sub.pending_amount_cents! / 100).toFixed(2) },
      description: `${PILOT_PLANS[sub.pending_plan_key].name} — abonnement mensuel`,
      metadata: { application: "gtm-growth", accountId, tenantId: sub.tenant_id, planKey: sub.pending_plan_key, createKey: sub.create_key },
    }, secureKey([sub.create_key, sub.pending_plan_key, String(sub.pending_amount_cents)]));
    if (remote.id !== sub.mollie_subscription_id || remote.mode !== this.config.mode || remote.amount.currency !== "EUR" || centsOf(remote.amount.value) !== sub.pending_amount_cents || remote.customerId !== account.mollie_customer_id) {
      throw new BillingConflict("Plan update not confirmed by Mollie");
    }
    this.store.event(accountId, "plan_change_scheduled", sub.pending_plan_key);
    this.store.confirmPendingPlan(accountId, sub.pending_consent_id);
  }

  /** Safe to call repeatedly; unknown renewal IDs are found via subscriptionId. */
  async reconcile(): Promise<{ accounts: number; payments: number; errors: number }> {
    this.assertMode();
    const accounts = this.store.allAccounts(this.config.mode);
    const result = { accounts: 0, payments: 0, errors: 0 };
    for (const account of accounts) {
      result.accounts++;
      try {
        for (const attempt of this.store.recentAttempts(account.id)) {
          if (attempt.mollie_payment_id) {
            await this.processPayment(attempt.mollie_payment_id); result.payments++;
          }
        }
        let sub = this.store.subscription(account.id);
        if (sub && !sub.mollie_subscription_id && (sub.status === "setup_pending" || sub.cancel_requested)) await this.ensureSubscription(account.id);
        sub = this.store.subscription(account.id);
        if (sub?.mollie_subscription_id && account.mollie_customer_id) {
          const remote = await this.mollie.getSubscription(account.mollie_customer_id, sub.mollie_subscription_id);
          if (remote.customerId !== account.mollie_customer_id || remote.mode !== this.config.mode) throw new BillingConflict("Remote subscription mismatch");
          this.store.setNextPaymentDate(account.id, ["active", "pending"].includes(remote.status) ? remote.nextPaymentDate ?? null : null);
          if (sub.cancel_requested && remote.status !== "canceled") {
            const canceled = await this.mollie.cancelSubscription(account.mollie_customer_id, sub.mollie_subscription_id);
            if (canceled.status !== "canceled") throw new BillingConflict("Cancellation not confirmed by Mollie");
            this.store.setCanceled(account.id);
          } else if (remote.status === "canceled" && sub.status !== "canceled") this.store.setCanceled(account.id);
          this.ensureCancellationReceipt(account.id);
          if (!sub.cancel_requested && sub.pending_plan_key && remote.status !== "canceled") await this.updatePendingPlan(account.id);
          for (const payment of (await this.mollie.listSubscriptionPayments(account.mollie_customer_id, sub.mollie_subscription_id)).sort((a, b) => (a.createdAt ?? a.paidAt ?? "").localeCompare(b.createdAt ?? b.paidAt ?? ""))) {
            await this.processPayment(payment.id); result.payments++;
          }
        }
      } catch (error) {
        result.errors++;
        this.store.event(account.id, "reconcile_failed", null, null, (error as Error).name);
      }
    }
    await this.deliverPendingReceipts();
    return result;
  }
}
