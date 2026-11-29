# Cloud subscriptions — operator runbook

[Customer guide EN/FR](CUSTOMER-GUIDE.md) · [Version française](MOLLIE-SUBSCRIPTIONS-OPERATIONS-FR.md) · [OVH deployment](../../deploy/kayroslab-vps/README.md)

**Reference review: 29 November 2026.** This guide describes repository behavior and the evidence required to operate it. It is not a report of a successful production payment. Billing ships disabled.

**Commercial entity decision:** KayrosLab will handle payments and accounting once its Kbis is received. The Kbis is pending; do not present registration, final seller details or Live approval as completed. On receipt, complete the legal identity from the document, validate fiscal/accounting arrangements and final terms, then align and qualify the Mollie account/profile for KayrosLab. Actual application Test/Live acceptance remains a separate requirement. The entity choice is settled; the remaining work is documentary, fiscal, provider and operational qualification.

The [9 November design](MOLLIE-SUBSCRIPTIONS-GO-LIVE.md) is retained as history. Its proposed components and statuses do not override current source code.

## 1. Offer and availability

| Product | Price reference | What may be promised |
| --- | --- | --- |
| Self-hosted GTM Growth, Apache-2.0 | Free software | No Mollie subscription is required; operators fund their own hosting and optional providers |
| Cloud Solo | €39/month pilot hypothesis | The server-configured gross amount, limits and terms must be approved before a live sale |
| Cloud Agency | €149/month pilot hypothesis | Same requirement; no unspecified unlimited support, domains or collections |

No automatic tax calculation or fiscal invoice engine is implemented. Live mode only accepts explicitly configured gross prices with `BILLING_PRICE_INCLUDES_TAX=true`. This flag records a pricing decision; it does not calculate VAT, establish an exemption or generate a compliant invoice. Maintain a separate verified invoicing/receipt process. Partner API cost metering is not customer invoicing. Optional customer-owned model/API accounts may incur their provider's charges.

A paid plan does not activate an unconfigured connector, approve a publication or prove domain ownership. Consult the [capability register](../journey/CAPABILITIES.md) before selling a feature.

## 2. Customer journey and server boundaries

1. **Select a workspace and plan.** The customer signs in through Keycloak and selects an active workspace. Checkout requires an enrolled workspace, a permitted administrator and a verified email. The public plan endpoint is informative; it does not grant access.
2. **Review the order.** The console shows the plan, monthly amount and currency, tax presentation, limits, recurrence and applicable terms. The customer explicitly accepts the current terms and recurring payment. Neither acceptance is preselected. The privacy notice explains processing; it is not a blanket marketing or data-processing consent.
3. **Create the hosted checkout.** The browser submits the reviewed offer values and versions. The server validates them against its own catalogue, records consent evidence and creates or reuses the tenant's pending attempt. It never accepts a browser-supplied price as the authoritative charge.
4. **Pay at Mollie.** The server creates a GTM customer and a `sequenceType: first` payment. Card/bank payment details are entered at Mollie. GTM stores correlation identifiers and ledger state, not card details.
5. **Return and verify.** A redirect or a `billingAttempt` URL parameter is not a payment confirmation. The authenticated refresh path resolves the attempt inside the selected tenant; the server retrieves the payment from Mollie. A webhook independently triggers the same validation. Only verified `paid` state can credit a service period.
6. **Start service and set up recurrence.** `contractConcludedAt` records the first successful server processing of a verified first payment; it is immutable and separate from Mollie's earlier `paid_at`. A consumer who does not request immediate service starts after the recorded withdrawal deadline, using the French pilot calendar described below. The first payment funds a full calendar month from `serviceStartsAt`. Other accepted start choices use the server's conclusion timestamp. Live paid operations and recurring setup also require accepted dispatch of the contractual confirmation. The recurring subscription's first due date follows the initial service period, after the mandate check. A setup error retains the recorded payment and requires reconciliation; it must not cause a second initial debit. These timing rules must match the final published terms.
7. **Manage the subscription.** The console reads the authoritative ledger status. Plan changes require renewed review and acceptance, take effect at the next verified renewal and have no automatic immediate proration. Cancellation stops future renewals when confirmed by Mollie and preserves the already-paid period. Withdrawal is a separate customer request and must follow the published policy and processing receipt.

### HTTP contract

| Method | Path | Boundary |
| --- | --- | --- |
| GET | `/api/billing/plans` | Public catalogue, mode, availability and version metadata; available even when disabled |
| GET | `/api/billing/status` | Authenticated member of the selected active tenant; authoritative plan/access/dates/usage |
| GET | `/api/billing/connection` | Platform administrator; read-only provider profile/method checks |
| GET | `/api/billing/receipts/:id` | Authorized administrator of the owning tenant; immutable text receipt, downloaded with `no-store` |
| POST | `/api/billing/checkout` | Tenant administration and verified email; exact current offer plus explicit acceptance |
| POST | `/api/billing/refresh` | Authorized administrator, tenant-owned attempt; provider readback, never an independent new charge |
| POST | `/api/billing/change-plan` | Administrator; exact reviewed target offer, future renewal only |
| POST | `/api/billing/cancel` | Administrator; explicit cancellation confirmation |
| POST | `/api/billing/withdraw` | Administrator with verified identity; separate withdrawal request and acknowledgment, no automatic refund |
| POST | `/api/billing/mollie/webhook` | Public URL-encoded `id=tr_...`; status and tenant are retrieved/correlated server-side |
| POST | `/api/billing/reconcile` | Separate operator bearer token; no customer/browser access |

The checkout/change-plan payload includes `planKey`, `amountCents`, `currency: "EUR"`, `priceIncludesTax`, `termsVersion`, `limitsVersion`, `acceptedTerms: true`, `acceptedRecurring: true`, `locale: "en" | "fr"`, `customerType: "business" | "consumer"` and the boolean `immediateServiceRequested`. A business-only deployment rejects a consumer checkout. `amountCents` and versions prove what was reviewed; they do not override the server catalogue. Use [`service.ts`](../../src/billing/service.ts) and [`api.ts`](../../src/billing/api.ts) for the exact current validation.

Refresh receives `{attemptId}` and can only process that tenant's persisted payment. Cancellation receives `{confirm: "CANCEL_SUBSCRIPTION"}`. Withdrawal receives `{confirm: "CONFIRM_WITHDRAWAL", fullName, confirmationEmail, locale: "en" | "fr"}`; `confirmationEmail` must match the authenticated verified email. Status exposes the authorized administrator's `withdrawalRecipientEmail` and the `contractReference` for the review. Withdrawal returns the persisted request, receipt status and `refundStatus: "not_processed"`. Repeating it reuses its stored acknowledgment rather than creating a new claim or refund.

All mutations enforce authenticated tenant scope and allowed browser origin. A tenant ID supplied in a request body grants no authority. Test records cannot unlock Live access.

Public contract metadata exposes `consumerDeferredStartRule: "after_withdrawal_deadline"`, `consumerCalendarCountry: "FR"` and `consumerCalendarTimeZone: "Europe/Paris"`. The status response includes `contractConcludedAt`, `serviceStartsAt`, `withdrawalDeadlineAt`, `confirmationPending` and the originally accepted customer/start choices. `cancellationConfirmedAt` distinguishes the provider's confirmed outcome from `cancelRequested`. `pendingPlanStatus` is `pending_confirmation`, `scheduled` or `null`; displaying a pending plan alone must not imply provider scheduling is complete.

## 3. Consent evidence and privacy

The dedicated billing SQLite ledger records the actor's OIDC subject and verified email, tenant/account, mode, action, timestamp and accepted offer. The consent snapshot binds the plan, cent amount, EUR currency, tax presentation, selected terms URL/version **and full text**, limits/version, seller, locale, customer type, service-start choice, configured additional non-working dates and explicit acceptance values. Initial checkout and plan-change acceptance have their own records. Retrying an unchanged pending operation must not rewrite the original acceptance or create another debit. Existing records are not retroactively supplied with invented customer acceptance.

Changing a price, tax presentation, terms version or quota version requires a fresh customer review. Reconcile an older pending attempt before starting a replacement; do not silently attach new terms to an existing payment. The operator provides the exact published EN/FR terms text in `BILLING_TERMS_SNAPSHOT_JSON`; the code preserves the selected text but does not prove that it matches the live page. Review and archive that correspondence for each version.

### Durable receipts and withdrawal handling

Four receipt types are retained as immutable text and downloadable by authorized administrators of the owning workspace, including when paid operations are unavailable. They are contractual records, **not fiscal invoices**.

| Type | What the receipt confirms |
| --- | --- |
| `contract` | The first verified payment, accepted offer and full terms snapshot, service dates and renewal agreement |
| `plan_change` | The accepted request, target price/limits/full terms and requested future effective date; provider scheduling and the paid renewal remain separate steps |
| `cancellation` | Confirmed stopping of recurrence and the recorded end-of-service date; it does not confirm a refund |
| `withdrawal` | Receipt of the separate request, reference, name, verified email, contract reference and recorded time; it does not confirm eligibility or a refund |

Cancellation confirmation is created after the provider's cancellation outcome is established, including by reconciliation. A withdrawal has its own acknowledgment and suppresses the redundant ordinary cancellation receipt. A plan-change receipt uses that change's accepted snapshot; it does not rewrite the original contract.

The billing SMTP sender sends the receipt in the email body and as a `.txt` attachment. A one-minute delivery timer runs when reconciliation is enabled. Delivery states are `pending`, `sending`, `sent` and `uncertain`: `sent` means the SMTP server accepted the message, not that a customer read it or that inbox delivery was independently confirmed. An error or ambiguous dispatch is held for operator review rather than blindly resent. A process stopped while `sending` also requires review. The downloadable receipt remains available independently of mail delivery.

**Live service waits for the contractual confirmation.** Until the `contract` receipt reaches `sent`, the first paid period stays recorded, paid operations remain unavailable and the recurring subscription is not created. Status exposes `confirmationPending` and normally displays `confirmation_pending`; an independent `review_required` state retains precedence. Downloading the receipt alone does not release this barrier. After accepted SMTP dispatch, setup can resume, while any future service-start date still applies. Investigate an uncertain dispatch without creating another first payment or inventing successful delivery.

In Live, the pending plan's price is not sent to Mollie until its `plan_change` receipt is `sent`. A requested change, accepted message and remotely scheduled change are separate states; the new plan becomes effective only through the corresponding verified paid renewal. Monitor pending changes and delivery failures together. A missing change consent is a conflict requiring operator review.

Withdrawal immediately records the request, places the subscription in `review_required` and requests cancellation of recurrence. If provider cancellation fails, reconciliation must confirm its eventual outcome. The implementation does not decide eligibility or a refundable amount and does not issue a refund. The seller must review the request, applicable dates/service and final terms, carry out the decided financial action and communicate its outcome. Do not treat a downloaded acknowledgment or an SMTP acceptance as a refund confirmation.

### French pilot calendar and its limits

The implemented [consumer calendar](../../src/billing/consumer-calendar.ts) uses the conclusion date in `Europe/Paris`, excludes that day and computes the end of the fourteenth following day. If that last day is a Saturday, Sunday, French national holiday or configured additional non-working date, it advances to the next available working day. Deferred service starts at midnight Paris time on the following day; `withdrawalDeadlineAt` is the immediately preceding instant. A full first service month follows the stored start. The code handles the Paris timezone change independently of UTC quota periods.

Consumer service-period month calculations and Mollie's initial `startDate` use the Paris calendar. Monthly usage quotas still use UTC calendar months. Qualify month-end recurring anchors and timezone transitions against the actual provider in Test; the local calendar calculation does not prove Mollie's complete scheduling behavior. Its verified `nextPaymentDate` is the reference for the displayed upcoming charge.

This is the configured **French pilot**, not an international eligibility engine. Validate the actual customer territory and any additional local/non-working dates before enabling consumers in Live, and preserve those dates in the accepted snapshot. `BILLING_CONSUMER_CALENDAR_APPROVED=true` records that validation; the flag does not perform it. The request endpoint does not automatically reject a declaration after its recorded deadline. The operator still examines applicable extensions, information supplied, service actually provided and refund handling, using the [legal readiness record](../trust/CLOUD-LEGAL-REQUIREMENTS.md). An immediate-service request does not automatically waive withdrawal rights.

Keep access to the ledger and backups restricted. Do not add full card data, raw bearer tokens, complete payment links, customer documents or unnecessary browser/IP metadata to logs or QA screenshots. Keep billing evidence under the approved retention and erasure policy; this implementation does not provide an automatic legal-retention schedule or a complete data-subject request workflow. The [legal readiness record](../trust/CLOUD-LEGAL-REQUIREMENTS.md) owns the remaining commercial/legal requirements. The [DPA](../trust/DPA.md) is a review template, not an automatically signed agreement.

## 4. Configuration

The examples in [`.env.example`](../../.env.example) and the [OVH environment template](../../deploy/kayroslab-vps/.env.production.example) contain names and disabled defaults only. Never commit production values.

| Setting | Meaning / prerequisite |
| --- | --- |
| `BILLING_MODE` | `disabled`, `test` or `live`; match the dedicated GTM key prefix |
| `BILLING_CHECKOUT_ENABLED` | Opens new checkouts; `false` is also the incident stop switch |
| `BILLING_PUBLIC_ORIGIN` | HTTPS GTM origin, no path/query/fragment |
| `MOLLIE_GTM_API_KEY`, `MOLLIE_GTM_PROFILE_ID` | Dedicated GTM profile; keep openDPE keys/customer records separate |
| `MOLLIE_GTM_WEBHOOK_URL` | Same origin, exactly `/api/billing/mollie/webhook` |
| `MOLLIE_GTM_RETURN_URL` | Same origin under `/console/`; production example includes `?checkout=return#billing` |
| `BILLING_DATA_PATH` | Durable billing database, `/data/billing.sqlite3` in the OVH example |
| `BILLING_CLOUD_TENANTS` | Explicit workspace IDs enrolled in Cloud billing; an empty list preserves existing non-enrolled access |
| `BILLING_LIMITS_JSON` | Approved `version`, with positive integer `monthlyOperations` and `maxDomains` for both `solo` and `agency` |
| `BILLING_TERMS_VERSION`, `BILLING_TERMS_URL_EN`, `BILLING_TERMS_URL_FR` | Current published, versioned terms on the GTM HTTPS origin in both languages |
| `BILLING_TERMS_SNAPSHOT_JSON` | JSON `{en, fr}` containing the complete approved terms text, each at most 100,000 characters; must correspond to the published version |
| `BILLING_SELLER_JSON` | Confirmed `legalName`, `registeredAddress`, `registrationId`, `contactEmail`; configured public seller facts, no credentials |
| `BILLING_AUDIENCE` | Explicit `business_only` or `consumers_and_business`; do not select a category merely to bypass requirements |
| `BILLING_LEGAL_APPROVED` | Records completion of the commercial/legal review; no automatic legal verification |
| `BILLING_WITHDRAWAL_URL_EN`, `BILLING_WITHDRAWAL_URL_FR` | Same-origin HTTPS withdrawal instructions; required for a consumer-enabled Live deployment |
| `BILLING_CONSUMER_CALENDAR_APPROVED` | Required before consumer-enabled Live; confirms review of the French pilot calendar against the actual territory and audience |
| `BILLING_CONSUMER_NON_WORKING_DATES_JSON` | JSON array of additional `YYYY-MM-DD` non-working dates, up to 1,500 entries; qualify local dates separately from built-in French national holidays |
| `BILLING_SMTP_HOST`, `BILLING_SMTP_PORT`, `BILLING_SMTP_USER`, `BILLING_SMTP_PASSWORD`, `BILLING_SMTP_FROM` | Dedicated billing receipt delivery, complete settings required; port 465 implicit TLS or 587 STARTTLS; credentials server-side only |
| `BILLING_RECEIPT_DELIVERY_APPROVED` | Records a qualified actual receipt-delivery process before Live; a nonempty SMTP configuration alone is insufficient |
| `BILLING_SOLO_AMOUNT_CENTS`, `BILLING_AGENCY_AMOUNT_CENTS` | Exact approved gross charge amounts; explicit values required in Live |
| `BILLING_PRICE_INCLUDES_TAX`, `BILLING_PRICES_APPROVED`, `BILLING_LIVE_APPROVED` | Fiscal presentation and release gates; flags do not prove legal/merchant readiness |
| `BILLING_GRACE_DAYS` | Grace after a failed renewal, default 7 days, allowed range 0–30 |
| `BILLING_RECONCILE_ENABLED`, `BILLING_RECONCILE_TOKEN` | Daily application reconciliation and separate manual operator token |

Published terms routes for this revision are `/privacy.html#cloud-terms` and `/fr/confidentialite.html#cloud-terms`. Their preparation/readiness status must be resolved before treating them as approved live sale terms. Customer withdrawal information is a separate `#withdrawal` section.

### Disabled, Test and Live

- **Disabled:** public plan metadata remains readable; protected billing routes return unavailable. Keep `BILLING_CHECKOUT_ENABLED=false`. Do not configure enrolled tenants with disabled billing: startup rejects that inconsistent access policy.
- **Test:** configure the GTM `test_` key/profile, approved test workspace membership, versioned limits and terms before checkout. Use Mollie's test method/status choices only. Test values and simulated debits are not revenue or proof of Live method approval.
- **Live:** startup requires a GTM `live_` key/profile, explicit approved gross amounts, tax-inclusive flag, terms URLs/version/full text in both languages, versioned limits, enrolled workspaces, reconciliation and the price/live approval gates. It also requires the configured seller, explicit audience, legal approval, complete billing SMTP and receipt-delivery approval; a consumer-enabled audience additionally requires both withdrawal URLs and calendar approval. Read-only provider verification must find the matching verified profile and compatible initial/recurring methods. The service refuses Live checkout without an actual receipt sender. Merchant identity, taxes, legal text, audience, calendar and delivery must be confirmed outside the code. Leave Live closed while any of these facts is unresolved.

`/connection` only reads the provider profile and payment methods. A green result does not prove public webhook delivery, a completed payment, a working mandate, bank settlement or invoice delivery.

## 5. OVH release and recovery

Follow the existing [OVH runbook](../../deploy/kayroslab-vps/README.md) and [release sequence](../technical/OPERATIONS.md#release-sequence). The GTM service has its own `/opt/gtm-growth` checkout, Compose project, loopback port `4300` and persistent `gtm_growth_data` volume. Keep one API instance for this pilot. There are still process-local locks/timers as well as SQLite state; do not infer supported multi-replica deployment from atomic quota writes.

1. Back up the billing ledger consistently using the SQLite backup API or after pausing writers; test restoration with the tenant registry and required application keys. A live raw file copy is not a backup procedure.
2. Set values in the protected `deploy/kayroslab-vps/.env.local`. Compose passes that file into the GTM service. Inspect only the required non-secret readiness fields; do not publish resolved Compose configuration or the process environment.
3. Verify HTTPS and Nginx forwarding of the public webhook to GTM without a Keycloak login screen. Authentication remains required for customer APIs. Existing openDPE/KayrosLab services keep their configuration and payment credentials.
4. Release the reviewed revision through the existing deployment mechanism. Record the actual deployed SHA and run identifiers; a merge is not a deployment.
5. Verify health, FR/EN plan and legal pages, signed-in tenant selection, return handling and the real Test acceptance matrix below. Check unrelated services before/after a shared-VPS operation.
6. Enable new Live checkouts only after the actual merchant/commercial/legal acceptance is recorded. A live debit requires the payer's explicit authorization; local fixtures and Test payments do not supply it.

Reconciliation can run through the application's daily timer (`BILLING_RECONCILE_ENABLED=true`) or a controlled scheduler POST to the operator endpoint. Set and protect a dedicated token for manual/scheduled recovery. Monitor `errors`, `confirmation_pending`, `setup_pending`, `review_required`, pending plan changes, uncertain/stuck receipt delivery, old pending attempts and unconfirmed cancellation requests; a timer existing in source does not establish production monitoring. Reconciliation re-reads and repairs existing records; it does not initiate a new first payment.

## 6. Access, quotas and incident handling

| Observed state | Customer access / operator response |
| --- | --- |
| Initial payment `open`, `pending`, `authorized` or unknown | No new paid rights; refresh/reconcile the same attempt |
| Live payment verified, contract confirmation awaiting SMTP acceptance | `confirmation_pending` and read-only paid operations; recorded payment retained, no recurring setup; inspect delivery without charging again |
| Verified payment with a future `serviceStartsAt` | Recorded paid period; new paid operations unavailable until the agreed start, retained reads/protective actions available |
| Verified paid first month; recurring setup pending | Paid period retained; access also requires the Live confirmation and service-start conditions; inspect mandate/setup and reconcile without another initial debit |
| Active and inside `paidUntil` | Paid Cloud operations within configured limits |
| Renewal failed | `past_due`; access through the paid period, then configured grace, then retained read/export/protective actions |
| Cancellation recorded and remotely confirmed | No future subscription renewal; paid period preserved, then retained access |
| Refund, chargeback or ambiguous older renewal | `review_required`; operator review of money and access, no improvised extension/refund |
| Monthly quota exhausted | HTTP 429, no automatic monetary overage |
| Too many configured domains | HTTP 409; adjust within the plan's approved limit |
| No paid/grace access in an enrolled workspace | HTTP 402; billing and explicitly retained reads/protective actions remain available |

Monthly usage limits reset on **UTC calendar months**, independently of subscription anniversary dates. Accepted operations consume a unit even when a provider later fails. Automatic analyses, workers and agent requests can consume units; retries can consume again. There is no automatic paid overage. Stored reports/selected exports, disconnection, revocation and specified reads are retained according to [`access.ts`](../../src/billing/access.ts); this is not a promise that every page remains executable after expiry.

A provider timeout leaves the outcome uncertain. Retry/reconcile the existing identifiers; never delete ledger rows to restart checkout. The implementation holds creation attempts older than 50 minutes for manual review instead of relying indefinitely on the provider's idempotency cache. Re-subscription after an expired canceled subscription requires operator assistance in this pilot.

For rollback, set **`BILLING_CHECKOUT_ENABLED=false`**, while keeping the active mode, webhook, database and reconciliation available for existing payments. Do not switch the whole subsystem to disabled while payments are in flight. Do not bulk-cancel subscriptions or refund automatically because code was rolled back. Preserve migrated data and check compatibility before restoring older code or a database backup.

## 7. Verification and evidence

Run the smallest relevant repository checks for the change, then the required release gates:

```bash
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm exec vitest run tests/billing.test.ts tests/billing-ui.test.ts tests/public-privacy.test.ts
node scripts/qa-billing.mjs
pnpm run docs:check
pnpm run site:check
pnpm run build
```

The browser fixture requires the repository's Playwright Chromium installation. Its screenshots and simulated checkout validate UI behavior only: no merchant credentials and no external payment requests are used. Do not label `qa-billing` or the CI job “Mollie · Offline subscription UX” as a successful Mollie Test transaction. Follow the project's broader CI requirements before release.

For manual inspection, `node scripts/qa-billing.mjs --serve` starts only the fixture server on `127.0.0.1:4173`. Open `/billing-fixture?lang=fr&state=checkout`; `lang=en` and states `active`, `confirmation_pending` and `disabled` are also available, with a visible synthetic call log. Interactive checkout intentionally returns a local URL rejected by the product's redirect guard, so it cannot navigate to Mollie. The automated mode instead intercepts one exact fictitious HTTPS Mollie URL and fulfills it locally before network dispatch; all other external requests are blocked. See the [fixture guide](../../scripts/qa-billing-README.md) for the full matrix, outputs and limitations. Server and browser need a shared permitted loopback environment.

**Review status, 29 November 2026:** the offline browser job passed all 16 FR/EN × 390/1440 px × state scenarios on revision `34fee2316594ef689e4b0e3f6554239ba6d90cdb`, with zero provider requests. Its screenshots and JSON results were retrieved and representative FR/EN mobile/desktop captures were visually reviewed. See the [dated evidence record](QA-2026-11-29.md) for the exact run, artifact and limits; [PR #140](https://github.com/Geoking2104/GTM-Growth/pull/140) records checks on subsequent revisions. The local interactive browser could not reach the isolated loopback server. No real Mollie payment or billing SMTP transaction was performed in this review.

### Real provider acceptance matrix

Record **not run / pass / fail / blocked** for each row. All financial scenarios run on the dedicated GTM **Test** profile first; Live evidence, when separately authorized, has its own record.

| ID | Scenario | Acceptance evidence |
| --- | --- | --- |
| B01 | EN/FR, mobile/desktop, keyboard | Same amount/limits/legal links; accessible review; unchecked acceptances; visible Test label |
| B02 | Missing or stale acceptance | Rejected before customer/payment creation; current offer must be reviewed again |
| B03 | First payment paid | One customer, payment and subscription; one credited month; recurrence starts next month |
| B04 | Browser return before webhook; webhook before return | Same server-verified result; no entitlement from query parameters; replay does not extend twice |
| B05 | Wrong tenant/profile/mode/amount/currency | Rejected without another tenant's data or paid rights |
| B06 | Concurrent click, refresh and uncertain timeout | Reuse one attempt; no second first payment; older ambiguity held for review |
| B07 | Cancel/expire/fail initial payment | No paid rights; correct explanation and safe retry after known terminal state |
| B08 | Paid first month, recurring setup failure | Paid period preserved; access respects confirmation and start gates; repair subscription without charging first month again |
| B09 | Unknown renewal ID and duplicate/out-of-order events | Correlation by verified subscription; one extension; ambiguous older renewals reviewed |
| B10 | Renewal failure and grace expiry | Exact `paidUntil`/grace boundary; reads/export/protective operations retained |
| B11 | Plan change | Fresh reviewed offer and immutable confirmation; Live provider update waits for SMTP acceptance; no immediate proration; new plan after verified renewal |
| B12 | Cancellation, repeated cancellation and provider outage | Durable request, remote confirmation and cancellation receipt, preserved paid period, visible retry state |
| B13 | Withdrawal request when applicable | Separate request/receipt, published processing route, operator handling and no false refund confirmation |
| B14 | Quotas and non-enrolled self-hosting | UTC period, atomic limit, correct 402/409/429, no effect on non-enrolled use |
| B15 | Refund/chargeback, including partial refund | Review state; no unverified automatic refund or entitlement extension |
| B16 | Missing webhook, reconciliation and restore | Provider readback recovers existing records; restored ledger preserves tenant scope/idempotence |
| B17 | Shared VPS and accounting | Other services healthy; real receipt/invoice process checked separately from payment status |
| B18 | Consumer service-start choice and calendar | Both choices recorded; no immediate-start default; immutable server conclusion distinct from provider payment time; Paris deadline/start respect weekends, national/configured holidays and timezone changes; full first service month follows the start |
| B19 | All four receipt types and SMTP failures | Exact accepted terms retained/downloadable; tenant isolation; pending/sending/sent/uncertain shown accurately; Live initial service and recurrence wait for contract confirmation; uncertain delivery does not trigger another payment; actual inbox delivery tested separately |
| B20 | Legal/audience/calendar/delivery gates | Missing seller/audience/full terms/legal or receipt approval blocks Live; consumer Live also requires calendar approval; business-only mode rejects consumer checkout; no credentials in public contract metadata |

For each executed row keep: date/time with timezone, exact commit/deployed revision, environment/mode, test workspace reference, scenario, expected/observed result, redacted payment/subscription correlation, screenshots/log location and reviewer. Keep private customer/provider details in the protected evidence location, not Git. No unexecuted row is “passed” because an adjacent unit test passes.

### Unresolved activation facts

Receipt of KayrosLab's Kbis and completion of its legal/fiscal record; alignment and qualification of its Mollie account/profile; billing audience; final gross prices and fiscal treatment; approved limits and terms in both languages; any applicable immediate-service/withdrawal implementation; invoicing and durable customer confirmations; real Test checkout/mandate/renewal/cancellation; public webhook/reconciliation; backup restore; payer-authorized Live acceptance. This guide does not assert that those checks have occurred.

## Source map

- [Configuration/catalogue](../../src/billing/config.ts), [API](../../src/billing/api.ts), [service](../../src/billing/service.ts).
- [Ledger](../../src/billing/store.ts), [migrations](../../src/billing/migrations.ts), [access/quotas](../../src/billing/access.ts), [Mollie adapter](../../src/billing/mollie.ts).
- [Consent snapshot](../../src/billing/consent.ts), [receipt generation and SMTP](../../src/billing/receipts.ts), [French consumer calendar](../../src/billing/consumer-calendar.ts).
- [Console](../../site/console/billing.js), [unit/API tests](../../tests/billing.test.ts), [UI tests](../../tests/billing-ui.test.ts), [offline browser fixture](../../scripts/qa-billing.mjs).
- Provider references: [recurring payments](https://docs.mollie.com/docs/recurring-payments), [API idempotency](https://docs.mollie.com/reference/api-idempotency), [current profile](https://docs.mollie.com/reference/get-current-profile), [payment methods](https://docs.mollie.com/reference/list-methods).
