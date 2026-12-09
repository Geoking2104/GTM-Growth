/** Purely synthetic billing state and browser mounting for the offline QA fixture. */
export const FAKE_CHECKOUT_URL = 'https://www.mollie.com/checkout/offline-gtm-growth-fixture';
export const FIXTURE_ATTEMPT_ID = '02ce1a13-8116-4d45-911b-a1dc1ac4fa11';
export const FIXTURE_STATES = ['checkout', 'active', 'confirmation_pending', 'disabled'];
const STAMP = '2026-11-29T12:00:00.000Z';
const RECEIPT_IDS = {
  contract: 'aaca0e11-99d8-438e-b1bb-995b503c6e11',
  cancellation: 'aaca0e11-99d8-438e-b1bb-995b503c6e12',
  withdrawal: 'aaca0e11-99d8-438e-b1bb-995b503c6e13',
  plan_change: 'aaca0e11-99d8-438e-b1bb-995b503c6e14',
};
const clone = value => structuredClone(value);
const failure = (status, message) => Object.assign(new Error(message), { status });

export function createFixtureSession({ state = 'checkout', automated = false, onRecord = async () => {} } = {}) {
  if (!FIXTURE_STATES.includes(state)) throw new Error('Unknown offline billing state');
  const calls = [];
  const status = {
    mode: state === 'disabled' ? 'disabled' : state === 'confirmation_pending' ? 'live' : 'test',
    tenantId: 'offline-qa-workspace', enrolled: state !== 'disabled', checkoutEnabled: state !== 'disabled',
    audience: 'consumers_and_business', termsVersion: 'offline-terms-v1', limitsVersion: 'offline-limits-v1',
    termsUrls: { en: 'https://fixture.invalid/privacy.html#cloud-terms', fr: 'https://fixture.invalid/fr/confidentialite.html#cloud-terms' },
    withdrawalUrls: { en: 'https://fixture.invalid/privacy.html#withdrawal', fr: 'https://fixture.invalid/fr/confidentialite.html#withdrawal' },
    seller: null, legalApproved: false, receiptDeliveryReady: false,
    contractConclusion: 'verified_first_payment', consumerDeferredStartDays: 14,
    consumerDeferredStartRule: 'after_withdrawal_deadline', consumerCalendarCountry: 'FR', consumerCalendarTimeZone: 'Europe/Paris',
    plans: [
      { key: 'solo', name: 'Cloud Solo', chargeCents: null, testChargeCents: state === 'disabled' ? null : 3900, pilotPriceCents: 3900, priceIncludesTax: null, limits: { monthlyOperations: 100, maxDomains: 1 } },
      { key: 'agency', name: 'Cloud Agency', chargeCents: null, testChargeCents: state === 'disabled' ? null : 14900, pilotPriceCents: 14900, priceIncludesTax: null, limits: { monthlyOperations: 500, maxDomains: 5 } },
    ],
    status: 'free', plan: null, cloudAccess: 'read_only', confirmationPending: false,
    paidUntil: null, nextPaymentDate: null, serviceStartsAt: null, contractConcludedAt: null,
    withdrawalDeadlineAt: null, contractReference: null, withdrawalRecipientEmail: 'camille@example.test',
    customerType: null, immediateServiceRequested: null, cancelRequested: false, cancellationConfirmedAt: null,
    pendingPlan: null, pendingPlanStatus: null, latestAttempt: null, withdrawal: null,
    receipts: [], limits: null, usagePeriod: '2026-11', usage: [],
  };
  const addReceipt = (kind, deliveryStatus = 'sent') => {
    if (!status.receipts.some(receipt => receipt.kind === kind)) status.receipts.unshift({ id: RECEIPT_IDS[kind], kind, createdAt: STAMP, deliveryStatus });
  };
  if (state === 'active' || state === 'confirmation_pending') {
    Object.assign(status, {
      plan: 'solo', status: state === 'active' ? 'active' : 'confirmation_pending',
      cloudAccess: state === 'active' ? 'paid' : 'read_only', confirmationPending: state === 'confirmation_pending',
      paidUntil: '2026-12-29T12:00:00.000Z', nextPaymentDate: state === 'active' ? '2026-12-29' : null,
      serviceStartsAt: STAMP, contractConcludedAt: STAMP, withdrawalDeadlineAt: '2026-12-14T22:59:59.999Z',
      contractReference: FIXTURE_ATTEMPT_ID, customerType: 'consumer', immediateServiceRequested: true,
      limits: clone(status.plans[0].limits), latestAttempt: { id: FIXTURE_ATTEMPT_ID, status: 'paid', plan: 'solo' },
      usage: [{ period: '2026-11', metric: 'operations', quantity: 24 }],
    });
    addReceipt('contract', state === 'active' ? 'sent' : 'uncertain');
  }
  const record = async (route, body) => {
    const entry = { sequence: calls.length + 1, simulated: true, route, ...(body === undefined ? {} : { body: clone(body) }) };
    calls.push(entry); await onRecord(entry, clone(calls));
  };
  const requireOffer = body => {
    const plan = status.plans.find(item => item.key === body?.planKey);
    if (!plan || body.acceptedTerms !== true || body.acceptedRecurring !== true || !['business', 'consumer'].includes(body.customerType) ||
      !['fr', 'en'].includes(body.locale) || typeof body.immediateServiceRequested !== 'boolean' || body.currency !== 'EUR' ||
      body.amountCents !== plan.testChargeCents || body.priceIncludesTax !== plan.priceIncludesTax ||
      body.termsVersion !== status.termsVersion || body.limitsVersion !== status.limitsVersion) {
      throw failure(409, 'Offline fixture: incomplete or stale reviewed offer');
    }
  };
  const request = async (route, body) => {
    await record(route, body);
    if (route === '/status') {
      if (status.mode === 'disabled') throw failure(503, 'Offline fixture: billing disabled');
      return clone(status);
    }
    if (route === '/plans') return clone(status);
    if (route === '/checkout') {
      if (!status.checkoutEnabled || status.plan) throw failure(409, 'Offline fixture: checkout unavailable');
      requireOffer(body);
      status.latestAttempt = { id: FIXTURE_ATTEMPT_ID, status: 'open', plan: body.planKey };
      // Interactive --serve deliberately exercises safeCheckoutUrl's rejection.
      // The automated runner alone intercepts the exact HTTPS URL before any network dispatch.
      return { attemptId: FIXTURE_ATTEMPT_ID, checkoutUrl: automated ? FAKE_CHECKOUT_URL : '/checkout-fixture?offline=1' };
    }
    if (route === '/refresh') {
      if (body?.attemptId !== FIXTURE_ATTEMPT_ID) throw failure(404, 'Offline fixture: attempt not found');
      return clone(status);
    }
    if (route === '/change-plan') {
      requireOffer(body);
      status.pendingPlan = body.planKey; status.pendingPlanStatus = 'scheduled'; addReceipt('plan_change');
      return clone(status);
    }
    if (route === '/cancel') {
      if (body?.confirm !== 'CANCEL_SUBSCRIPTION') throw failure(400, 'Offline fixture: explicit cancellation required');
      status.status = 'canceled'; status.cancelRequested = true; status.cancellationConfirmedAt = STAMP; status.nextPaymentDate = null;
      status.pendingPlan = null; status.pendingPlanStatus = null; addReceipt('cancellation');
      return clone(status);
    }
    if (route === '/withdraw') {
      if (body?.confirm !== 'CONFIRM_WITHDRAWAL' || String(body.fullName || '').trim().length < 2 ||
        body.confirmationEmail !== status.withdrawalRecipientEmail || !['en', 'fr'].includes(body.locale)) {
        throw failure(400, 'Offline fixture: name, verified email and withdrawal confirmation required');
      }
      status.withdrawal ||= { id: 'offline-withdrawal-1', requestedAt: STAMP, receiptId: RECEIPT_IDS.withdrawal };
      status.status = 'review_required'; status.cloudAccess = 'read_only'; status.cancelRequested = true; status.cancellationConfirmedAt = STAMP; status.nextPaymentDate = null;
      addReceipt('withdrawal');
      return { status: clone(status), withdrawal: clone(status.withdrawal), receipt: { id: RECEIPT_IDS.withdrawal, deliveryStatus: 'sent' }, refundStatus: 'not_processed' };
    }
    if (route === '/connection') return { providerReady: false, simulated: true };
    throw failure(404, `Offline fixture: unsupported route ${route}`);
  };
  const receiptText = async id => {
    await record(`/receipts/${id}`);
    const receipt = status.receipts.find(item => item.id === id);
    if (!receipt) throw failure(404, 'Offline fixture: receipt not found');
    return `OFFLINE QA FIXTURE — NOT A CONTRACT, PAYMENT OR TAX INVOICE\nType: ${receipt.kind}\nReference: ${receipt.id}\nSynthetic email state: ${receipt.deliveryStatus}\nNo email was sent and no provider was contacted.\n`;
  };
  return { request, receiptText, record, calls, getStatus: () => clone(status) };
}

export async function mountBillingFixture({ automated = false } = {}) {
  const params = new URLSearchParams(location.search), lang = params.get('lang') === 'fr' ? 'fr' : 'en';
  const state = FIXTURE_STATES.includes(params.get('state')) ? params.get('state') : 'checkout';
  document.documentElement.lang = lang; document.body.dataset.fixtureState = state;
  localStorage.setItem('gtm-console-lang', lang);
  const fr = lang === 'fr', text = (f, e) => fr ? f : e;
  document.title = text('Facturation — simulation locale', 'Billing — offline fixture');
  document.querySelector('#fixture-title').textContent = text('Facturation · simulation locale', 'Billing · offline fixture');
  document.querySelector('#fixture-warning').textContent = text(
    'FIXTURE HORS LIGNE — données fictives. Aucun paiement, email, appel Mollie ou droit réel. Les chiffres et statuts ne sont pas des preuves de production.',
    'OFFLINE FIXTURE — synthetic data. No payment, email, Mollie call or real access. Amounts and states are not production evidence.');
  document.querySelector('#fixture-handoff').textContent = automated ? text(
    'Exécution CI : la redirection HTTPS fictive est interceptée et remplacée avant toute requête externe.',
    'CI run: the fake HTTPS redirect is intercepted and fulfilled before any external request.') : text(
    'Mode interactif : la souscription valide les accords puis reçoit volontairement un lien local refusé par la protection de redirection. Aucun départ vers Mollie. Utilisez l’état « active » pour examiner la suite du parcours.',
    'Interactive mode: subscription validates the agreements, then deliberately returns a local link rejected by the redirect guard. No navigation to Mollie. Select “active” to inspect the subsequent journey.');
  const nav = document.querySelector('#fixture-controls');
  for (const nextLang of ['en', 'fr']) for (const nextState of FIXTURE_STATES) {
    const link = document.createElement('a'); link.href = `/billing-fixture?lang=${nextLang}&state=${nextState}`;
    link.textContent = `${nextLang.toUpperCase()} · ${nextState}`;
    if (nextLang === lang && nextState === state) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
  const log = document.querySelector('#fixture-log');
  document.querySelector('#fixture-log-title').textContent = text('Journal des appels simulés', 'Simulated call log');
  const session = createFixtureSession({ state, automated, onRecord: async (entry, calls) => {
    log.textContent = JSON.stringify(calls, null, 2);
    if (typeof window.__qaRecord === 'function') await window.__qaRecord(entry);
  } });
  window.billingCalls = session.calls;
  window.billingFixture = { state, automated, getStatus: session.getStatus, simulated: true };
  // Prevent external legal links in the real UI from leaving the offline harness.
  document.addEventListener('click', event => {
    const anchor = event.target.closest?.('a[href]');
    if (anchor && new URL(anchor.href, location.href).origin !== location.origin) {
      event.preventDefault(); void session.record('/fixture/blocked-external-link', { href: anchor.href });
      document.querySelector('#fixture-link-notice').textContent = text('Lien externe désactivé dans cette simulation locale.', 'External link disabled in this offline fixture.');
    }
  }, true);
  const { renderBilling } = await import('/console/billing.js');
  const downloadReceipt = async id => {
    const content = await session.receiptText(id), url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `offline-billing-${id}.txt`;
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  document.querySelector('#billing-mount').append(await renderBilling({
    me: { role: 'tenant-admin', email: 'camille@example.test', email_verified: true },
    request: session.request, fr, downloadReceipt,
    onCheckoutPrepared: id => { window.billingPreparedAttempt = id; },
  }));
  document.body.dataset.fixtureReady = 'true';
}
