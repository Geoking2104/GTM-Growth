/** Offline billing browser QA. --serve starts only a loopback fixture, never a browser. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import express from 'express';
import { FAKE_CHECKOUT_URL, FIXTURE_ATTEMPT_ID, FIXTURE_STATES } from './qa-billing-fixture.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serve = process.argv.includes('--serve');
if (process.argv.some(argument => argument.startsWith('--') && argument !== '--serve')) throw new Error('Usage: node scripts/qa-billing.mjs [--serve]');
const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  next();
});
app.get('/', (_req, res) => res.redirect('/billing-fixture?lang=en&state=checkout'));
app.get('/billing-fixture', (_req, res) => res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline billing fixture</title>
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/brand.css"><link rel="stylesheet" href="/console/shell.css"><link rel="stylesheet" href="/console/billing.css">
<style>body{margin:0}main{box-sizing:border-box;padding:20px;max-width:1140px;margin:auto}.fixture-panel{padding:18px;border:2px solid #a16207;border-radius:12px;background:#fffbeb;color:#422006;margin-bottom:22px;overflow-wrap:anywhere}.fixture-panel h1{font-size:1.35rem}.fixture-controls{display:flex;flex-wrap:wrap;gap:8px}.fixture-controls a{padding:7px 10px;border:1px solid #a16207;border-radius:7px;color:inherit;text-decoration:underline}.fixture-controls [aria-current]{background:#fde68a;font-weight:700}.fixture-log{margin-top:26px;padding:18px;border:1px solid #64748b;border-radius:12px;min-width:0}.fixture-log pre{max-height:420px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}.fixture-log h2{font-size:1.15rem}</style>
<script type="module" src="/__billing-fixture/bootstrap.mjs"></script></head>
<body class="console-page"><main><header class="fixture-panel"><h1 id="fixture-title">Billing · offline fixture</h1><p id="fixture-warning">OFFLINE FIXTURE — no real payment.</p><p id="fixture-handoff"></p><nav id="fixture-controls" class="fixture-controls" aria-label="Offline fixture states"></nav><p id="fixture-link-notice" role="status"></p></header><div id="billing-mount"></div><section class="fixture-log"><h2 id="fixture-log-title">Simulated call log</h2><pre id="fixture-log" aria-live="polite">[]</pre></section></main></body></html>`));
app.get('/__billing-fixture/bootstrap.mjs', (_req, res) => res.type('text/javascript').send(`import { mountBillingFixture } from '/__billing-fixture/runtime.mjs';\nmountBillingFixture({automated:${!serve}}).catch(error=>{document.body.dataset.fixtureError=error.message;console.error(error);});\n`));
app.get('/__billing-fixture/runtime.mjs', (_req, res) => res.type('text/javascript').sendFile(path.join(repo, 'scripts/qa-billing-fixture.mjs')));
app.get('/checkout-fixture', (_req, res) => res.type('text').send('OFFLINE QA ONLY. No payment or provider request.'));
app.use(express.static(path.join(repo, 'site')));
const server = await new Promise((resolve, reject) => {
  const instance = app.listen(serve ? 4173 : 0, '127.0.0.1', () => resolve(instance));
  instance.once('error', reject);
});
const base = `http://127.0.0.1:${server.address().port}`;
const closeServer = () => new Promise(resolve => server.close(resolve));

if (serve) {
  console.log(JSON.stringify({ mode: 'offline-fixture-only', url: `${base}/billing-fixture?lang=fr&state=checkout`, states: FIXTURE_STATES, providerTraffic: false, browserLaunched: false }));
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void closeServer().then(() => process.exit(0)); });
} else {
  const output = path.resolve(process.env.BILLING_QA_OUTPUT_DIR || path.join(repo, '../qa-billing'));
  let browser;
  try {
    await fs.mkdir(output, { recursive: true });
    const { chromium } = await import('playwright-core');
    browser = await chromium.launch({ headless: true });
    const results = [];
    for (const lang of ['en', 'fr']) for (const width of [390, 1440]) for (const state of FIXTURE_STATES) {
      const context = await browser.newContext({ viewport: { width, height: 1000 }, serviceWorkers: 'block' });
      const page = await context.newPage(), calls = [], errors = [], externalBlocked = [], interceptions = [];
      await page.exposeFunction('__qaRecord', entry => { calls.push(entry); });
      page.on('pageerror', error => errors.push(error.message));
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.href === FAKE_CHECKOUT_URL) {
          interceptions.push(url.href);
          await route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>Offline Mollie handoff</title><body><h1 data-qa-mollie-intercepted>OFFLINE CHECKOUT INTERCEPTION</h1><p>No payment or provider request occurred. Playwright fulfilled this exact HTTPS navigation locally.</p></body></html>' });
        } else if (url.origin === base) await route.continue();
        else { externalBlocked.push(url.href); await route.abort('blockedbyclient'); }
      });
      const count = route => calls.filter(call => call.route === route).length;
      const save = suffix => page.screenshot({ path: path.join(output, `${lang}-${width}-${suffix}.png`), fullPage: true });
      const checkLayout = async () => {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= width + 2, `Horizontal overflow: ${lang}/${width}/${state}`);
        assert.deepEqual(errors, [], `Browser errors: ${lang}/${width}/${state}`);
      };
      try {
        await page.goto(`${base}/billing-fixture?lang=${lang}&state=${state}`);
        await page.waitForFunction(() => document.body.dataset.fixtureReady === 'true' || document.body.dataset.fixtureError);
        assert.equal(await page.getAttribute('body', 'data-fixture-error'), null, 'Fixture did not mount');
        const fr = lang === 'fr';
        if (state === 'checkout') {
          const form = page.locator('.c-billing-order').first(), terms = form.locator('[name="acceptedTerms"]'), recurring = form.locator('[name="acceptedRecurring"]'), customer = form.locator('[name="customerType"]'), early = form.locator('[name="immediateServiceRequested"]');
          const submit = form.getByRole('button', { name: fr ? 'Souscrire avec obligation de paiement' : 'Subscribe with obligation to pay' });
          assert.equal(await terms.isChecked(), false); assert.equal(await recurring.isChecked(), false); assert.equal(await early.isChecked(), false); assert.equal(await customer.inputValue(), '');
          await submit.click(); assert.equal(count('/checkout'), 0, 'Empty offer created a checkout');
          await terms.check(); await recurring.check(); await submit.click(); assert.equal(count('/checkout'), 0, 'Customer type was not required');
          await customer.selectOption('consumer'); assert.equal(await form.locator('.c-billing-start').isVisible(), true);
          await early.check(); await customer.selectOption('business'); assert.equal(await early.isChecked(), false, 'Customer type change retained an earlier-start request');
          await customer.selectOption(width === 390 ? 'consumer' : 'business');
          await recurring.uncheck(); await submit.click(); assert.equal(count('/checkout'), 0, 'Recurring acceptance was not required');
          await recurring.check(); await terms.uncheck(); await submit.click(); assert.equal(count('/checkout'), 0, 'Terms acceptance was not required');
          await terms.focus(); await page.keyboard.press('Space'); assert.equal(await terms.isChecked(), true, 'Keyboard acceptance failed');
          await checkLayout(); await save('checkout-review');
          await Promise.all([page.waitForURL(FAKE_CHECKOUT_URL), submit.click()]);
          await page.locator('[data-qa-mollie-intercepted]').waitFor();
          assert.equal(count('/checkout'), 1, 'Multiple checkout requests');
          const reviewed = calls.find(call => call.route === '/checkout').body;
          assert.deepEqual(reviewed, { planKey: 'solo', amountCents: 3900, currency: 'EUR', priceIncludesTax: null, termsVersion: 'offline-terms-v1', limitsVersion: 'offline-limits-v1', acceptedTerms: true, acceptedRecurring: true, locale: lang, customerType: width === 390 ? 'consumer' : 'business', immediateServiceRequested: false });
          assert.deepEqual(interceptions, [FAKE_CHECKOUT_URL], 'HTTPS handoff was not locally intercepted');
          await save('checkout-intercepted');
        } else if (state === 'active') {
          const change = page.locator('details').filter({ has: page.locator('.c-billing-order') });
          await change.locator('summary').click();
          const form = change.locator('.c-billing-order');
          await form.locator('[name="acceptedTerms"]').check(); await form.locator('[name="acceptedRecurring"]').check();
          await form.getByRole('button', { name: fr ? 'Confirmer la nouvelle formule payante' : 'Confirm the new paid plan' }).click();
          await page.waitForFunction(() => window.billingFixture.getStatus().pendingPlan === 'agency');
          await page.locator('.c-billing-feedback').filter({ hasText: fr ? 'Changement enregistré' : 'Plan change saved' }).waitFor();
          assert.equal(count('/change-plan'), 1); assert.equal(calls.find(call => call.route === '/change-plan').body.customerType, 'consumer');
          assert.equal(count('/cancel'), 0);
          await page.locator('summary').filter({ hasText: fr ? /^Résilier mon abonnement$/ : /^Cancel my subscription$/ }).click();
          assert.equal(count('/cancel'), 0, 'Opening cancellation sent a request');
          await checkLayout(); await save('cancellation-review');
          await page.getByRole('button', { name: fr ? 'Confirmer la résiliation' : 'Confirm cancellation', exact: true }).click();
          await page.waitForFunction(() => window.billingFixture.getStatus().status === 'canceled');
          await page.getByText(fr ? 'Confirmation de résiliation' : 'Cancellation confirmation', { exact: false }).first().waitFor();
          assert.equal(count('/cancel'), 1); assert.deepEqual(calls.find(call => call.route === '/cancel').body, { confirm: 'CANCEL_SUBSCRIPTION' });
          await save('canceled');
          await page.locator('#billing-withdrawal summary').click();
          const withdrawal = page.locator('#billing-withdrawal form'), confirm = withdrawal.getByRole('button', { name: fr ? 'Confirmer ma rétractation' : 'Confirm my withdrawal', exact: true });
          await confirm.click(); assert.equal(count('/withdraw'), 0, 'Empty withdrawal was sent');
          await withdrawal.locator('[name="fullName"]').fill('Camille Offline Test');
          await confirm.click(); assert.equal(count('/withdraw'), 0, 'Unconfirmed withdrawal was sent');
          await withdrawal.locator('[name="confirmWithdrawal"]').check(); await confirm.click();
          await page.waitForFunction(() => window.billingFixture.getStatus().withdrawal !== null);
          await page.locator('.c-billing-feedback').filter({ hasText: fr ? /Aucun remboursement n.est confirmé/ : /No refund is confirmed/ }).waitFor();
          assert.equal(count('/withdraw'), 1); assert.equal(count('/cancel'), 1, 'Withdrawal used ordinary cancellation');
          assert.deepEqual(calls.find(call => call.route === '/withdraw').body, { confirm: 'CONFIRM_WITHDRAWAL', fullName: 'Camille Offline Test', confirmationEmail: 'camille@example.test', locale: lang });
          await checkLayout(); await save('withdrawal-received');
        } else if (state === 'confirmation_pending') {
          await page.getByText(fr ? 'Confirmation contractuelle en attente' : 'Contract confirmation pending', { exact: false }).waitFor();
          assert.equal(await page.locator('.c-billing-order').count(), 0, 'Pending confirmation offered another purchase');
          assert.equal((await page.evaluate(() => window.billingFixture.getStatus())).cloudAccess, 'read_only');
          await checkLayout(); await save('confirmation-pending');
        } else {
          await page.getByText(fr ? 'Souscriptions fermées' : 'Subscriptions closed', { exact: true }).waitFor();
          assert.equal(await page.locator('.c-billing-order').count(), 0, 'Disabled billing exposed checkout');
          assert.ok(calls.some(call => call.route === '/plans'), 'Disabled status did not use public catalogue fallback');
          await checkLayout(); await save('disabled');
        }
        assert.deepEqual(errors, []); assert.deepEqual(externalBlocked, [], 'Unexpected external requests were blocked');
        const result = { lang, width, state, passed: true, simulated: true, providerRequests: 0, interceptedCheckout: interceptions.length, calls };
        results.push(result); console.log(JSON.stringify({ lang, width, state, passed: true, providerRequests: 0 }));
      } finally { await context.close(); }
    }
    await fs.writeFile(path.join(output, 'offline-results.json'), JSON.stringify({ evidence: 'offline browser fixture only; not Mollie Test/Live acceptance', results }, null, 2));
  } finally { if (browser) await browser.close(); await closeServer(); }
}
