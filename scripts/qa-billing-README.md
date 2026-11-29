# Offline billing browser fixture

This harness renders the repository's real [billing UI](../site/console/billing.js) against synthetic, in-memory responses. It does not load merchant credentials, send email, call Mollie, debit money or grant application access. It is not Mollie Test/Live acceptance.

## Interactive inspection

```bash
node scripts/qa-billing.mjs --serve
```

The server listens only on `127.0.0.1:4173`. Open:

```text
http://127.0.0.1:4173/billing-fixture?lang=fr&state=checkout
```

Use `lang=en|fr` and one of these `state` values:

| State | Synthetic UI to inspect |
| --- | --- |
| `checkout` | Customer type, separate unchecked terms/recurrence, optional immediate consumer start, prices/limits and incomplete review handling |
| `active` | Original consumer identity, plan change, inline cancellation confirmation, separate withdrawal form and receipt downloads |
| `confirmation_pending` | Recorded payment with read-only access, uncertain contractual-email state and no new checkout |
| `disabled` | Closed subscriptions and public catalogue fallback after simulated status unavailability |

The fixture header, state links and simulated call log are QA controls, not product UI. All examples use a synthetic workspace, fixed dates and `camille@example.test`. Reloading or changing state resets the in-memory records. The log includes request bodies so the reviewer can check the accepted plan, versions, amounts and explicit choices. Downloadable receipts are visibly marked as QA data, not real contracts or invoices.

**Interactive checkout intentionally stops at the redirect guard.** After valid acceptance, the simulated `/checkout` returns a local relative URL. The product rejects it because payment handoff requires HTTPS Mollie. The displayed invalid-link error is expected in `--serve`; no external checkout opens. Select `active` to inspect post-payment controls. This interactive path does not claim to exercise successful redirection.

External links are intercepted in the fixture, and a restrictive content policy prevents external resource/API loads. No provider fetch is implemented. The `confirmation_pending` sample represents a Live-only application state, but the surrounding offline warning remains visible and no Live configuration is loaded.

Stop the server with Ctrl+C. The browser and server must share a permitted loopback environment; execution sandboxes can isolate `127.0.0.1` between commands. Do not expose this fixture as a public or production service.

## Automated CI mode

```bash
node scripts/qa-billing.mjs
```

Without `--serve`, the existing workflow runs a separate server on an available loopback port and launches the repository's Playwright Chromium installation. `BILLING_QA_OUTPUT_DIR` selects the screenshot/result directory; the default is `../qa-billing` relative to the repository.

The matrix covers English and French at 390 px and 1440 px for all four states. It checks:

- No checkout without a customer type and both independent acceptances; all choices initially unchecked, keyboard acceptance and reset of the optional early-start choice when customer type changes.
- The exact reviewed checkout payload, including amount/currency/tax/version/customer type; no second checkout.
- Plan-change acceptance, inline cancellation review without a mutation merely from opening it, explicit confirmation and the resulting receipt.
- Separate withdrawal requiring name, verified synthetic email and explicit confirmation, without substituting the ordinary cancellation endpoint or claiming a refund.
- Confirmation-pending/disabled states without a new order form, mobile overflow and browser exceptions.

The automated response uses this single synthetic URL:

```text
https://www.mollie.com/checkout/offline-gtm-growth-fixture
```

Playwright explicitly intercepts that exact navigation and fulfills it with local inert HTML **before network dispatch**. Other external requests are blocked and fail the run. No network fallback to Mollie is allowed. Successful interception proves the browser handoff to a permitted URL only; provider payment behavior remains simulated.

The run writes screenshots and `offline-results.json`, labelled as offline evidence. A browser fixture pass cannot complete the [real-provider acceptance matrix](../docs/billing/MOLLIE-SUBSCRIPTIONS-IMPLEMENTATION.md#real-provider-acceptance-matrix). Record actual provider Test/Live acceptance separately.

**Review status, 29 November 2026:** the 16-case CI browser matrix passed on revision `34fee2316594ef689e4b0e3f6554239ba6d90cdb`, with zero provider requests. The JSON and screenshots were retrieved; representative FR/EN mobile/desktop captures were visually reviewed. See the [dated evidence](../docs/billing/QA-2026-11-29.md) for the run and artifact, and [PR #140](https://github.com/Geoking2104/GTM-Growth/pull/140) for later revisions. The interactive server's isolated loopback was not reachable locally, so the browser evidence comes from CI. Neither actual Mollie payments nor SMTP delivery were exercised.
