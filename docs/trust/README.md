# Trust pack (R10): RGPD, DPA, hosting, security and status

This folder carries the trust deliverables of R10. Each page states what is
true for this platform revision — what exists, what the operator configures,
and what stays an explicit human act. KayrosLab is the selected future entity
for payments and accounting once its pending Kbis is received. Final seller
information, fiscal setup, controller/processor roles and applicable customer
agreements must be completed for the actual deployment; these templates do not
establish registration or a signed DPA. The KayrosLab Mollie account/profile
must then be aligned and qualified before Live payments open.

- [GDPR.md](GDPR.md) — data map by module, roles, retention, sub-processors.
- [DPA.md](DPA.md) — the data-processing agreement template to sign with customers.
- [HOSTING.md](HOSTING.md) — OVH hosting: zones, volumes, backups, updates.
- [SECURITY.md](SECURITY.md) — the security page content and disclosure policy.
- [STATUS.md](STATUS.md) — the status page policy and component list.
- [MOLLIE-ACTIVATION.md](MOLLIE-ACTIVATION.md) — the Mollie activation and final-quota runbook (operator acts).
- [CLOUD-LEGAL-REQUIREMENTS.md](CLOUD-LEGAL-REQUIREMENTS.md) — sourced Cloud legal requirements, draft publication status and the merchant/commercial facts still to establish.

The activation of live billing, the TLS/SMTP enablement and the public
publication of the security and status pages are operator acts on the OVH
stack; the software gates stay fail-closed (see `src/billing/config.ts`:
`live` is blocked until legal, tax, price and owner approvals are set).
Partner-data metering is implemented in the billing ledger for enrolled workspaces
with a billing account. It measures provider-reported cost; it does not invoice
customers or establish that live subscription checkout is open. See the
[current billing runbook](../billing/MOLLIE-SUBSCRIPTIONS-IMPLEMENTATION.md).
