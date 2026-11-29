import nodemailer from "nodemailer";
import type { BillingMailConfig } from "./config.js";
import type { BillingReceipt, BillingConsent, BillingSubscription, BillingWithdrawal } from "./store.js";
import { plusCalendarMonth } from "./store.js";
import type { BillingConsentSnapshot } from "./consent.js";

export type BillingReceiptSender = (receipt: BillingReceipt) => Promise<void>;

export function createBillingReceiptSender(settings: BillingMailConfig): BillingReceiptSender {
  const transport = nodemailer.createTransport({
    host: settings.host, port: settings.port, secure: settings.port === 465, requireTLS: settings.port !== 465,
    auth: { user: settings.user, pass: settings.password },
    connectionTimeout: 10_000, greetingTimeout: 8_000, socketTimeout: 15_000,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  });
  return async receipt => {
    const fr = receipt.locale === "fr";
    const subject = receipt.kind === "withdrawal"
      ? (fr ? "GTM Growth — réception de votre rétractation" : "GTM Growth — withdrawal request received")
      : receipt.kind === "cancellation"
      ? (fr ? "GTM Growth — confirmation de résiliation" : "GTM Growth — cancellation confirmation")
      : receipt.kind === "plan_change"
      ? (fr ? "GTM Growth — votre changement de formule" : "GTM Growth — your plan change")
      : (fr ? "GTM Growth — confirmation de votre abonnement" : "GTM Growth — subscription confirmation");
    const result = await transport.sendMail({ from: settings.from, to: receipt.recipient, subject, text: receipt.content,
      headers: { "X-Auto-Response-Suppress": "All" },
      attachments: [{ filename: `gtm-growth-${receipt.kind}-${receipt.id}.txt`, content: receipt.content, contentType: "text/plain; charset=utf-8" }] });
    if (result.rejected?.length || !result.accepted?.length) throw new Error("Receipt not accepted by SMTP");
  };
}

export function contractReceipt(consent: BillingConsent, sub: BillingSubscription): string {
  const s = JSON.parse(consent.snapshot_json) as BillingConsentSnapshot;
  const fr = s.locale === "fr";
  const firstPeriodEnd = sub.service_starts_at ? plusCalendarMonth(sub.service_starts_at, sub.period_timezone) : sub.paid_until;
  const lines = fr ? [
    "GTM Growth — confirmation du contrat", `Mode : ${s.mode === "test" ? "TEST — aucun paiement réel" : "production"}`,
    `Référence : ${sub.first_attempt_id}`, `Espace : ${sub.tenant_id}`, `Destinataire : ${consent.actor_email}`,
    `Offre acceptée : ${consent.accepted_at}`, `Paiement initial confirmé / conclusion : ${sub.contract_concluded_at}`,
    `Formule : ${s.planKey}`, `Montant mensuel : ${(s.amountCents / 100).toFixed(2)} EUR (${s.priceIncludesTax === true ? "TTC" : s.priceIncludesTax === false ? "HT" : "fiscalité non validée — test"})`,
    `Début de service : ${sub.service_starts_at}`, `Première période payée jusqu'au : ${firstPeriodEnd}`,
    "Renouvellement mensuel accepté. La résiliation arrête les prochaines échéances et conserve la période déjà payée, hors rétractation/remboursement à examiner.",
    `Démarrage anticipé expressément demandé : ${s.immediateServiceRequested ? "oui" : "non"}. Ce choix n'est pas une renonciation au droit de rétractation.`,
    `Fin du délai de rétractation calculé pour le pilote France : ${sub.withdrawal_deadline_at || "non calculée pour la qualité déclarée"}. Les prolongations légales restent applicables.`,
    `Qualité déclarée : ${s.customerType}.`,
    `Quotas ${s.limitsVersion} : ${s.limits.monthlyOperations} opérations par mois civil UTC ; ${s.limits.maxDomains} domaines. Aucun dépassement monétaire automatique.`,
    `Rétractation : ${s.withdrawalUrl || "voir les conditions et contacter le vendeur"}`,
    `Vendeur : ${s.seller ? `${s.seller.legalName}, ${s.seller.registeredAddress}, ${s.seller.registrationId}, ${s.seller.contactEmail}` : "non configuré — test"}`,
    `Conditions acceptées : ${s.termsVersion} — ${s.termsUrl}`, "", s.termsText || "Conditions non publiées — environnement de test.",
  ] : [
    "GTM Growth — contract confirmation", `Mode: ${s.mode === "test" ? "TEST — no real payment" : "live"}`,
    `Reference: ${sub.first_attempt_id}`, `Workspace: ${sub.tenant_id}`, `Recipient: ${consent.actor_email}`,
    `Offer accepted: ${consent.accepted_at}`, `First payment verified / contract concluded: ${sub.contract_concluded_at}`,
    `Plan: ${s.planKey}`, `Monthly amount: ${(s.amountCents / 100).toFixed(2)} EUR (${s.priceIncludesTax === true ? "tax included" : s.priceIncludesTax === false ? "tax excluded" : "tax treatment unapproved — test"})`,
    `Service starts: ${sub.service_starts_at}`, `First paid period ends: ${firstPeriodEnd}`,
    "Monthly renewal accepted. Cancellation stops future renewals and retains the paid period, subject to withdrawal/refund review.",
    `Early service expressly requested: ${s.immediateServiceRequested ? "yes" : "no"}. This choice does not waive the statutory withdrawal right.`,
    `Withdrawal deadline calculated for the French pilot: ${sub.withdrawal_deadline_at || "not calculated for the declared customer type"}. Statutory extensions remain applicable.`,
    `Declared customer type: ${s.customerType}.`,
    `Limits ${s.limitsVersion}: ${s.limits.monthlyOperations} operations per UTC calendar month; ${s.limits.maxDomains} domains. No automatic monetary overage.`,
    `Withdrawal: ${s.withdrawalUrl || "see the terms and contact the seller"}`,
    `Seller: ${s.seller ? `${s.seller.legalName}, ${s.seller.registeredAddress}, ${s.seller.registrationId}, ${s.seller.contactEmail}` : "unconfigured — test"}`,
    `Accepted terms: ${s.termsVersion} — ${s.termsUrl}`, "", s.termsText || "Unpublished terms — test environment.",
  ];
  return lines.join("\n");
}

export function withdrawalReceipt(request: BillingWithdrawal): string {
  const snapshot = JSON.parse(request.snapshot_json) as Record<string, unknown>;
  return request.locale === "fr" ? [
    "GTM Growth — accusé de réception de rétractation", `Référence de la demande : ${request.id}`,
    `Reçue le : ${request.requested_at}`, `Nom : ${request.full_name}`, `Adresse de confirmation : ${request.actor_email}`,
    `Contrat : ${snapshot.contractReference}`, `Espace : ${snapshot.tenantId}`, `Mode : ${snapshot.mode}`,
    "Votre demande de rétractation est enregistrée. L'arrêt des prélèvements récurrents est demandé ; son exécution est suivie séparément.",
    "Ce reçu confirme la réception de votre demande. Il ne confirme ni un montant remboursable ni un remboursement exécuté. Le vendeur doit traiter votre demande selon les conditions et droits applicables.",
    `Contact vendeur : ${snapshot.sellerEmail || "non configuré — test"}`,
  ].join("\n") : [
    "GTM Growth — withdrawal acknowledgement", `Request reference: ${request.id}`,
    `Received at: ${request.requested_at}`, `Name: ${request.full_name}`, `Confirmation email: ${request.actor_email}`,
    `Contract: ${snapshot.contractReference}`, `Workspace: ${snapshot.tenantId}`, `Mode: ${snapshot.mode}`,
    "Your withdrawal request has been recorded. Stopping recurring charges has been requested; execution is tracked separately.",
    "This receipt confirms receipt of your request. It does not confirm a refundable amount or an executed refund. The seller must process your request under the applicable terms and rights.",
    `Seller contact: ${snapshot.sellerEmail || "unconfigured — test"}`,
  ].join("\n");
}

export function cancellationReceipt(sub: BillingSubscription, locale: "fr" | "en"): string {
  return locale === "fr" ? [
    "GTM Growth — confirmation de résiliation", `Contrat : ${sub.first_attempt_id}`, `Espace : ${sub.tenant_id}`, `Mode : ${sub.mode}`,
    `Arrêt des renouvellements confirmé le : ${sub.cancellation_confirmed_at}`,
    `Date d'effet de la fin de service : ${sub.paid_until || sub.cancellation_confirmed_at}`,
    "Les prochains renouvellements sont arrêtés. La résiliation ne constitue pas une demande de rétractation ni un remboursement.",
    "La période réglée est conservée jusqu'à sa date de fin, sous réserve d'une rétractation ou d'une régularisation de paiement distincte.",
  ].join("\n") : [
    "GTM Growth — cancellation confirmation", `Contract: ${sub.first_attempt_id}`, `Workspace: ${sub.tenant_id}`, `Mode: ${sub.mode}`,
    `Renewals stopped, confirmed at: ${sub.cancellation_confirmed_at}`,
    `Service termination effective at: ${sub.paid_until || sub.cancellation_confirmed_at}`,
    "Future renewals have stopped. Cancellation is separate from withdrawal and does not confirm a refund.",
    "The paid period is retained until its end, subject to a separate withdrawal or payment reconciliation.",
  ].join("\n");
}

export function planChangeReceipt(consent: BillingConsent, sub: BillingSubscription): string {
  const s = JSON.parse(consent.snapshot_json) as BillingConsentSnapshot;
  const fr = s.locale === "fr";
  return (fr ? [
    "GTM Growth — confirmation de demande de changement de formule", `Référence : ${consent.id}`, `Espace : ${sub.tenant_id}`, `Mode : ${s.mode}`,
    `Acceptée le : ${consent.accepted_at}`, `Formule actuelle : ${sub.plan_key}`, `Nouvelle formule demandée : ${s.planKey}`,
    `Nouveau montant mensuel : ${(s.amountCents / 100).toFixed(2)} EUR (${s.priceIncludesTax === true ? "TTC" : s.priceIncludesTax === false ? "HT" : "fiscalité non validée — test"})`,
    `Prise d'effet demandée à la prochaine échéance : ${sub.next_payment_date || sub.paid_until}`,
    "La période en cours n'est pas refacturée. La console indique la confirmation de programmation par le prestataire ; la nouvelle formule est appliquée au renouvellement payé correspondant.",
    `Quotas ${s.limitsVersion} : ${s.limits.monthlyOperations} opérations par mois civil UTC ; ${s.limits.maxDomains} domaines. Aucun dépassement monétaire automatique.`,
    `Conditions et renouvellement mensuel acceptés : ${s.termsVersion} — ${s.termsUrl}`, "", s.termsText || "Conditions non publiées — environnement de test.",
  ] : [
    "GTM Growth — plan-change request confirmation", `Reference: ${consent.id}`, `Workspace: ${sub.tenant_id}`, `Mode: ${s.mode}`,
    `Accepted at: ${consent.accepted_at}`, `Current plan: ${sub.plan_key}`, `Requested new plan: ${s.planKey}`,
    `New monthly amount: ${(s.amountCents / 100).toFixed(2)} EUR (${s.priceIncludesTax === true ? "tax included" : s.priceIncludesTax === false ? "tax excluded" : "tax treatment unapproved — test"})`,
    `Requested effect at next renewal: ${sub.next_payment_date || sub.paid_until}`,
    "The current period is not charged again. The console tracks provider scheduling confirmation; the new plan applies upon its corresponding paid renewal.",
    `Limits ${s.limitsVersion}: ${s.limits.monthlyOperations} operations per UTC calendar month; ${s.limits.maxDomains} domains. No automatic monetary overage.`,
    `Accepted terms and monthly renewal: ${s.termsVersion} — ${s.termsUrl}`, "", s.termsText || "Unpublished terms — test environment.",
  ]).join("\n");
}
