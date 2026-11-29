# Mollie activation and final quotas

Use the maintained billing runbooks: [English](../billing/MOLLIE-SUBSCRIPTIONS-IMPLEMENTATION.md), [français](../billing/MOLLIE-SUBSCRIPTIONS-OPERATIONS-FR.md), and the [customer guide EN/FR](../billing/CUSTOMER-GUIDE.md). The [legal readiness record](CLOUD-LEGAL-REQUIREMENTS.md) lists the merchant, terms, customer-category, withdrawal and invoicing facts that must be resolved before paid sales.

**Selected future billing entity: KayrosLab.** It will carry payments and accounting once its pending Kbis is received. Complete its definitive legal identity, fiscal/accounting setup and terms after receipt, then align and qualify the KayrosLab Mollie account/profile before Live. The entity selection does not need to be reopened; registration and payment readiness are not yet established by that decision.

## Four separate levels of evidence

| Level | What it establishes | What it does not establish |
| --- | --- | --- |
| Source and offline tests | Server validation, ledger/access behavior, simulated FR/EN checkout and cancellation | A real Mollie request, merchant approval, webhook delivery or bank settlement |
| Read-only provider connection | Profile/mode match and available methods | Successful initial payment, mandate, renewal, cancellation or invoice |
| Actual GTM Mollie Test acceptance | End-to-end Test lifecycle on the dedicated profile, with recorded evidence | Live method approval, live debit or settlement |
| Live acceptance | Only the specific authorized transaction and lifecycle actually observed | Permanent availability or completion of unrelated commercial/legal requirements |

**Observation, 29 November 2026:** the Mollie dashboard displayed an online GTM profile and payments enabled. Application integration and subscription acceptance were not verified by that observation; no transaction was performed. Keep identifiers and private dashboard evidence outside the public repository.

## Activation sequence

1. Complete KayrosLab's legal record from the received Kbis, validate the fiscal/accounting setup, customer audience and final terms, and align its Mollie account/profile. Review [Cloud legal requirements](CLOUD-LEGAL-REQUIREMENTS.md); a draft legal page or a merchant dashboard badge does not complete that work.
2. Configure the dedicated GTM Test key/profile, versioned terms, explicit quota values and enrolled test workspace. Do not reuse openDPE keys, customer records or endpoints.
3. Run repository checks and the local browser fixture. The CI job “Mollie · Offline subscription UX” has no provider credentials and is **not** the real Test acceptance gate.
4. Execute and record the [provider acceptance matrix](../billing/MOLLIE-SUBSCRIPTIONS-IMPLEMENTATION.md#real-provider-acceptance-matrix) against Mollie Test. Include delayed webhooks, server return verification, duplicate attempts, recurring setup, plan changes, cancellation, applicable withdrawal and delivery/receipt failures.
5. Finalize gross prices, tax presentation, quotas, published EN/FR terms, durable customer confirmations, accounting, backup/restore, monitoring and the exact deployed revision. Numeric configuration defaults are not an approved chargeable offer.
6. Switch Live only when the implemented startup gates and the actual merchant/commercial/operational requirements are satisfied. Keep new checkouts closed otherwise. Any actual debit requires the payer's explicit authorization.

The production configuration reference is [`.env.production.example`](../../deploy/kayroslab-vps/.env.production.example). Never commit keys or print resolved environment values. The exact gates are implemented in [`config.ts`](../../src/billing/config.ts); boolean flags attest operator decisions and cannot verify them by themselves.

## Quotas and partner costs

`BILLING_LIMITS_JSON` defines `{version, solo, agency}`, with positive integer `monthlyOperations` and `maxDomains` for each plan. `BILLING_CLOUD_TENANTS` enrolls workspaces explicitly. Quotas apply per UTC calendar month; subscription anniversary dates are separate. Non-enrolled self-hosted operation stays outside Cloud billing enforcement. Consult [`access.ts`](../../src/billing/access.ts) for retained reads/exports/protective actions.

Partner-data calls report costs separately. For enrolled workspaces with a billing account, successful partner calls can record provider-reported cost into `billing_usage` as `partner-data-usd-micros`. This is measurement, **not invoicing or automatic customer overage**. Unknown/invalid costs are not invented, and a metering failure does not break a provider answer.

## Incident switch

Set `BILLING_CHECKOUT_ENABLED=false` to stop new checkouts. Keep the active billing mode, webhook, persistent ledger and reconciliation running for committed/in-flight payments. Do not bulk-cancel subscriptions, erase billing records or issue automatic refunds as a technical rollback. Follow the [recovery runbook](../billing/MOLLIE-SUBSCRIPTIONS-IMPLEMENTATION.md#6-access-quotas-and-incident-handling).
