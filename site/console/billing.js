/* The self-hosted Apache-2.0 engine remains free; only operated Cloud is billed. */
import { el } from "./render.js";

const when = (value, fr) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString(fr ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }) : "—";
const deadline = (value, fr) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString(fr ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }) : "—";
const safeLink = value => { try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : null; } catch { return null; } };
export function safeCheckoutUrl(value) {
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password && !url.port && (url.hostname === "mollie.com" || url.hostname.endsWith(".mollie.com")) ? url.href : null; }
  catch { return null; }
}

export async function renderBilling({ me, request, fr = true, returnAttemptId = null, onReturnHandled = () => {}, onCheckoutPrepared = () => {}, downloadReceipt, notice = "" }) {
  const root = el("section", "c-billing"), locale = fr ? "fr" : "en";
  const text = (french, english) => fr ? french : english;
  const domainCount = count => `${count} ${text(count === 1 ? "domaine" : "domaines", count === 1 ? "domain" : "domains")}`;
  const admin = Boolean(me?.platformAdmin || me?.role === "tenant-admin");
  root.append(el("h3", "", text("Abonnement Cloud", "Cloud subscription")));
  root.append(el("p", "c-note", text("Le moteur open source reste gratuit. Seul le service Cloud est facturé ; les clés IA tierces restent à votre charge (BYOK).", "The open-source engine stays free. Only the Cloud service is billed; third-party AI keys are supplied and paid for by you (BYOK).")));
  root.append(el("p", "c-note", fr ? "Votre progression (audits, sources connectées, scénarios) reste enregistrée dans cet espace, abonnement ou non. Vous pouvez continuer gratuitement ou vous auto-héberger à tout moment : le moteur open source reste complet et sans limite en auto-hébergement." : "Your progress (audits, connected sources, scenarios) stays saved in this workspace, with or without a subscription. You can continue for free or self-host at any time: the open-source engine stays complete and unlimited when self-hosted."));
  const output = el("p", "c-billing-feedback", notice); output.setAttribute("role", "status"); output.setAttribute("aria-live", "polite"); root.append(output);
  let status, pendingReturn = returnAttemptId;
  try { status = await request("/status"); }
  catch (error) {
    if (error.status !== 503) { output.textContent = text("Statut indisponible. Reconnectez-vous puis réessayez.", "Status unavailable. Sign in again and retry."); return root; }
    try { status = { ...await request("/plans"), checkoutEnabled: false }; }
    catch { output.textContent = text("Facturation indisponible.", "Billing unavailable."); return root; }
  }
  if (pendingReturn && admin && status.mode !== "disabled") {
    try {
      status = await request("/refresh", { attemptId: pendingReturn });
      pendingReturn = null; onReturnHandled();
      output.textContent = text("Retour de paiement vérifié auprès de Mollie. Consultez le statut ci-dessous.", "Payment return checked with Mollie. Review the status below.");
    } catch { output.textContent = text("Le retour de paiement n'a pas pu être confirmé. Actualisez le statut ; ne lancez pas un second paiement.", "The payment return could not be verified. Refresh the status; do not start a second payment."); }
  }
  const rerender = async message => {
    const next = await renderBilling({ me, request, fr, returnAttemptId: pendingReturn, onReturnHandled, onCheckoutPrepared, downloadReceipt, notice: message }); root.replaceWith(next);
    if (message) { const feedback = next.querySelector('[role="status"]'); feedback.tabIndex = -1; feedback.focus(); }
  };
  const labels = fr ? { active: "Actif", canceled: "Résilié", setup_pending: "Activation en cours", past_due: "Renouvellement en retard", review_required: "Vérification requise", paid: "Payé", grace: "Délai de grâce", read_only: "Lecture seule", free: "Sans abonnement", open: "En attente", pending: "En cours", authorized: "Autorisé, confirmation attendue", failed: "Échec", expired: "Expiré", refunded: "Remboursé", charged_back: "Contesté" }
    : { active: "Active", canceled: "Cancelled", setup_pending: "Activation pending", past_due: "Past due", review_required: "Review required", paid: "Paid", grace: "Grace period", read_only: "Read only", free: "No subscription", open: "Open", pending: "Pending", authorized: "Authorized, awaiting confirmation", failed: "Failed", expired: "Expired", refunded: "Refunded", charged_back: "Charged back" };
  const label = value => labels[value] || value || "—";
  labels.confirmation_pending = text("Confirmation contractuelle en attente", "Contract confirmation pending");
  const name = key => key === "solo" ? "Cloud Solo" : text("Cloud Agence", "Cloud Agency");
  const money = cents => Number.isSafeInteger(cents) ? (cents / 100).toLocaleString(fr ? "fr-FR" : "en-GB", { style: "currency", currency: "EUR" }) : "—";
  const amount = plan => plan.testChargeCents ?? plan.chargeCents ?? plan.pilotPriceCents;
  const tax = plan => plan.priceIncludesTax === true ? text("TTC", "including tax") : plan.priceIncludesTax === false ? text("HT", "excluding tax") : text("fiscalité à confirmer", "tax treatment to be confirmed");
  const termsUrl = safeLink(status.termsUrls?.[locale]);
  const checkoutAvailable = status.checkoutEnabled && status.enrolled && admin && termsUrl && status.termsVersion && status.limitsVersion;
  if (status.mode === "disabled" || status.checkoutEnabled === false) root.append(el("span", "decision-badge", text("Souscriptions fermées", "Subscriptions closed")));
  if (status.mode === "test") root.append(el("p", "c-billing-banner", text("MODE TEST — aucun paiement réel. Les accès de test sont séparés des abonnements réels.", "TEST MODE — no real payment. Test access is separate from live subscriptions.")));
  if (status.seller) { const seller = el("div", "c-billing-seller"); seller.append(el("strong", "", `${text("Vendeur", "Seller")} : ${status.seller.legalName}`), el("p", "c-note", `${status.seller.registeredAddress} · ${status.seller.registrationId} · ${status.seller.contactEmail}`)); root.append(seller); }
  const refresh = el("button", "btn btn-small", text("Actualiser le statut", "Refresh status")); refresh.type = "button";
  refresh.onclick = async () => {
    if (refresh.disabled) return; refresh.disabled = true;
    try {
      const attemptId = pendingReturn || status.latestAttempt?.id;
      if (admin && attemptId && status.mode !== "disabled") { await request("/refresh", { attemptId }); pendingReturn = null; onReturnHandled(); }
      await rerender(text("Statut actualisé.", "Status refreshed."));
    } catch (error) { output.textContent = error.message; refresh.disabled = false; }
  }; root.append(refresh);
  if (status.limits) {
    const used = (status.usage || []).find(u => u.period === status.usagePeriod && u.metric === "operations")?.quantity || 0;
    root.append(el("p", "c-note", text(`${used} / ${status.limits.monthlyOperations} opérations · ${status.usagePeriod} (UTC). Maximum ${domainCount(status.limits.maxDomains)}.`, `${used} / ${status.limits.monthlyOperations} operations · ${status.usagePeriod} (UTC). Maximum ${domainCount(status.limits.maxDomains)}.`)));
  }
  root.append(el("p", "c-note", text("Les analyses automatiques et les appels aux agents comptent dans le quota mensuel. Une opération acceptée compte même en cas d'échec du fournisseur. Aucun dépassement facturé.", "Automatic analyses and agent requests count toward the monthly quota. Accepted operations count even if a provider fails. No overage charges.")));
  if (me?.platformAdmin && status.mode !== "disabled") {
    const verify = el("button", "btn btn-small", text("Vérifier la connexion Mollie", "Check Mollie connection")); verify.type = "button";
    verify.onclick = async () => { verify.disabled = true; try { const result = await request("/connection"); output.textContent = result.providerReady ? text("Profil et moyens récurrents accessibles. Les paiements, webhooks et confirmations doivent encore être testés.", "Profile and recurring methods reachable. Payments, webhooks and confirmations still need testing.") : text("Connexion incomplète : vérifiez le profil et les moyens récurrents.", "Connection incomplete: check the profile and recurring methods."); } catch (error) { output.textContent = error.message; } finally { verify.disabled = false; } }; root.append(verify);
  }

  function consentForm(plan, change = false) {
    const form = el("form", "c-form c-billing-order"), fields = el("fieldset"); fields.append(el("legend", "", change ? text("Confirmer le changement de formule", "Confirm the plan change") : text("Récapitulatif de commande", "Order summary")));
    const price = `${money(amount(plan))} ${tax(plan)}`;
    fields.append(el("p", "c-billing-summary", text(`${name(plan.key)} · ${price} par mois.`, `${name(plan.key)} · ${price} per month.`)));
    fields.append(el("p", "c-note", change ? text(`Nouveau tarif à la prochaine échéance : ${when(status.nextPaymentDate || status.paidUntil, fr)}. Aucun débit immédiat pour ce changement.`, `New price from the next renewal: ${when(status.nextPaymentDate || status.paidUntil, fr)}. No immediate charge for this change.`) : text("Premier mois payé sur Mollie. Le contrat est conclu après confirmation du premier paiement. Renouvellement mensuel automatique, résiliable depuis cette page avant la prochaine échéance.", "The first month is paid on Mollie. The contract is concluded when the first payment is confirmed. Monthly automatic renewal; cancel here before the next renewal.")));
    if (plan.limits) fields.append(el("p", "c-note", text(`Inclus : ${plan.limits.monthlyOperations} opérations par mois civil UTC et ${domainCount(plan.limits.maxDomains)}. Pas de report de quota ni de dépassement payant automatique.`, `Includes ${plan.limits.monthlyOperations} operations per UTC calendar month and ${domainCount(plan.limits.maxDomains)}. No quota rollover or automatic paid overage.`)));
    const customerLabel = el("label", "c-billing-customer", text("Je souscris en qualité de", "I am subscribing as")), customer = el("select"); customer.name = "customerType"; customer.required = true;
    for (const [value, title] of [["", text("Choisir…", "Choose…")], ["business", text("Professionnel", "Business")], ...(status.audience !== "business_only" ? [["consumer", text("Particulier", "Consumer")]] : [])]) { const option = el("option", "", title); option.value = value; customer.append(option); }
    customer.querySelector('option[value=""]').selected = true; customerLabel.append(customer);
    const originalType = change && ["business", "consumer"].includes(status.customerType) ? status.customerType : null;
    if (originalType) { customer.querySelector(`option[value="${originalType}"]`).selected = true; customer.disabled = true; fields.append(el("p", "c-note", text(`Qualité de souscription conservée : ${originalType === "business" ? "professionnel" : "particulier"}.`, `Existing customer type retained: ${originalType}.`))); } else {
      const help = el("p", "c-note", status.audience === "business_only" ? text("Cette offre est réservée aux achats effectués pour votre activité professionnelle.", "This offer is for purchases made for your professional activity.") : text("Choisissez « Professionnel » pour votre activité, ou « Particulier » pour un achat hors de votre activité professionnelle.", "Choose Business for your professional activity, or Consumer for a purchase outside your professional activity."));
      help.id = `billing-customer-help-${plan.key}`; customer.setAttribute("aria-describedby", help.id); fields.append(customerLabel, help);
    }
    const checkbox = (field, copy) => { const wrap = el("label", "c-billing-consent"), input = el("input"); input.type = "checkbox"; input.name = field; input.checked = false; input.required = field !== "immediateServiceRequested"; const span = el("span", "", copy); wrap.append(input, span); return { wrap, input, span }; };
    const early = checkbox("immediateServiceRequested", text("Je demande expressément que le service commence après confirmation du paiement et transmission de ma confirmation contractuelle sur support durable, avant la fin du délai de rétractation. Je conserve mon droit de rétractation ; un montant proportionnel au service fourni peut être dû dans les conditions prévues aux CGV.", "I expressly request that the service start after payment is confirmed and my contract confirmation is provided on a durable medium, before the withdrawal period ends. I retain my withdrawal right; a proportionate amount for the service provided may be payable under the terms."));
    const startChoice = el("div", "c-billing-start"); startChoice.hidden = true;
    startChoice.append(el("p", "c-note", text("Sans cette demande facultative, le premier paiement est encaissé maintenant et le service commence après le délai de rétractation. Le premier mois de service et les renouvellements sont décalés en conséquence ; la date est indiquée dans votre confirmation.", "Without this optional request, the first payment is collected now and service begins after the withdrawal period. The first service month and renewals shift accordingly; your confirmation states the start date.")), early.wrap);
    customer.onchange = () => { early.input.checked = false; startChoice.hidden = customer.value !== "consumer" || change; }; if (!change) fields.append(startChoice);
    const terms = checkbox("acceptedTerms", text("J'ai lu et j'accepte les conditions d'abonnement et les limites de l'offre présentées ci-dessus. ", "I have read and accept the subscription terms and the plan limits shown above. "));
    const link = el("a", "", text("Lire les CGV", "Read the subscription terms")); link.href = termsUrl; link.target = "_blank"; link.rel = "noopener noreferrer"; terms.span.append(link);
    const recurring = checkbox("acceptedRecurring", text(`J'accepte le prix de ${price} par mois et le renouvellement automatique avec paiement récurrent jusqu'à résiliation.`, `I accept the price of ${price} per month and automatic renewal with recurring payments until cancellation.`));
    const validation = el("p", "c-error"); validation.setAttribute("role", "alert");
    const submit = el("button", "btn btn-small", change ? text("Confirmer la nouvelle formule payante", "Confirm the new paid plan") : text("Souscrire avec obligation de paiement", "Subscribe with obligation to pay")); submit.type = "submit"; const privacyNotice = el("p", "c-note", text("Traitement des données pour le contrat et le paiement : ", "Data used for the contract and payment: ")), privacyLink = el("a", "", text("notice de confidentialité", "privacy notice")); privacyLink.href = fr ? "/fr/confidentialite.html#privacy" : "/privacy.html#privacy"; privacyNotice.append(privacyLink);
    fields.append(terms.wrap, recurring.wrap, privacyNotice, validation, submit); form.append(fields);
    let busy = false;
    form.onsubmit = async event => {
      event.preventDefault(); if (busy) return;
      if (!customer.value || !terms.input.checked || !recurring.input.checked) { validation.textContent = text("Indiquez votre qualité et confirmez séparément les conditions et le renouvellement.", "Select your customer type and confirm the terms and renewal separately."); return; }
      busy = true; fields.disabled = true; validation.textContent = ""; output.textContent = change ? text("Enregistrement du changement…", "Saving the change…") : text("Préparation du paiement sécurisé…", "Preparing secure payment…");
      try {
        const body = { planKey: plan.key, amountCents: amount(plan), currency: "EUR", priceIncludesTax: plan.priceIncludesTax ?? null, termsVersion: status.termsVersion, limitsVersion: status.limitsVersion, acceptedTerms: true, acceptedRecurring: true, locale, customerType: customer.value, immediateServiceRequested: change ? Boolean(status.immediateServiceRequested) : customer.value === "consumer" && early.input.checked };
        if (change) { await request("/change-plan", body); await rerender(text("Changement enregistré pour le prochain renouvellement.", "Plan change saved for the next renewal.")); }
        else { const result = await request("/checkout", body), url = safeCheckoutUrl(result.checkoutUrl); if (!url) throw new Error(text("Lien de paiement invalide. Contactez le support.", "Invalid payment link. Contact support.")); onCheckoutPrepared(result.attemptId); window.location.assign(url); }
      } catch (error) { validation.textContent = error.message; output.textContent = ""; busy = false; fields.disabled = false; }
    }; return form;
  }

  if (status.plan) {
    const card = el("div", "c-card"); card.append(el("h4", "", `${text("Offre actuelle", "Current plan")} : ${name(status.plan)}`), el("p", "", `${text("Statut", "Status")} : ${label(status.status)} · ${text("Accès", "Access")} : ${label(status.cloudAccess)}`));
    card.append(el("p", "c-note", text(`Début du service : ${when(status.serviceStartsAt, fr)} · Payé jusqu'au ${when(status.paidUntil, fr)} · Prochaine échéance : ${when(status.nextPaymentDate, fr)}.`, `Service starts: ${when(status.serviceStartsAt, fr)} · Paid until ${when(status.paidUntil, fr)} · Next charge: ${when(status.nextPaymentDate, fr)}.`)));
    if (status.serviceStartsAt && Date.parse(status.serviceStartsAt) > Date.now()) card.append(el("p", "c-billing-banner", text("Votre démarrage est différé. Les accès Cloud payants s'ouvriront à la date indiquée après les confirmations nécessaires.", "Your service start is deferred. Paid Cloud access will open on the date shown after the required confirmations.")));
    if (status.pendingPlan) card.append(el("p", "c-note", status.pendingPlanStatus === "pending_confirmation" ? text(`Passage à ${name(status.pendingPlan)} demandé. Sa confirmation est en cours ; le nouveau tarif n'est pas encore programmé.`, `Switch to ${name(status.pendingPlan)} requested. Confirmation is pending; the new price is not scheduled yet.`) : text(`Passage à ${name(status.pendingPlan)} prévu au prochain renouvellement.`, `Switch to ${name(status.pendingPlan)} scheduled for the next renewal.`)));
    if (status.status === "confirmation_pending") card.append(el("p", "c-billing-banner", text("Votre paiement a été vérifié. L'accès reste en attente de la transmission de votre confirmation contractuelle. Contactez le support si ce statut persiste.", "Your payment has been verified. Access is waiting for your contract confirmation to be sent. Contact support if this status persists.")));
    if (status.cancelRequested) card.append(el("p", "c-note", status.cancellationConfirmedAt ? text("Arrêt des renouvellements confirmé. Vérifiez ci-dessus la date de fin d'accès ; le traitement d'une rétractation reste distinct.", "Stopping renewals is confirmed. Check the access end date above; withdrawal is handled separately.") : text("Arrêt des renouvellements demandé, en attente de confirmation. Vous pouvez réessayer ci-dessous ; contactez le support si l'attente persiste.", "Stopping renewals has been requested and is awaiting confirmation. You can retry below; contact support if this persists.")));
    if (status.status === "review_required") card.append(el("p", "c-error", text("Une vérification est nécessaire. Contactez le support avant tout nouveau paiement.", "A review is required. Contact support before making another payment.")));
    if (admin && (!status.cancelRequested || !status.cancellationConfirmedAt) && ["active", "past_due", "setup_pending", "confirmation_pending", "review_required"].includes(status.status)) {
      const retry = Boolean(status.cancelRequested);
      const details = el("details", "c-billing-action"), summary = el("summary", "", retry ? text("Réessayer l'arrêt des renouvellements", "Retry stopping renewals") : text("Résilier mon abonnement", "Cancel my subscription"));
      const explanation = el("p", "c-note", text(`La résiliation arrête les futurs renouvellements. La période déjà payée reste accessible jusqu'au ${when(status.paidUntil, fr)}, sous réserve de remboursement ou de contestation. Elle ne constitue pas une demande de rétractation.`, `Cancellation stops future renewals. The paid period remains available until ${when(status.paidUntil, fr)}, subject to refunds or disputes. This is separate from a withdrawal request.`));
      const cancel = el("button", "btn btn-small", retry ? text("Réessayer la confirmation", "Retry confirmation") : text("Confirmer la résiliation", "Confirm cancellation")); cancel.type = "button";
      cancel.onclick = async () => { if (cancel.disabled) return; cancel.disabled = true; try { await request("/cancel", { confirm: "CANCEL_SUBSCRIPTION" }); await rerender(text("Demande de résiliation enregistrée. Consultez sa confirmation et le statut ci-dessous.", "Cancellation request recorded. Review its confirmation and status below.")); } catch (error) { output.textContent = error.message; cancel.disabled = false; } }; details.append(summary, explanation, cancel); card.append(details);
    }
    if (admin && status.status === "active" && !status.cancelRequested && !status.pendingPlan && checkoutAvailable) { const nextPlan = status.plans.find(plan => plan.key !== status.plan); if (nextPlan) { const details = el("details", "c-billing-action"); details.append(el("summary", "", text(`Passer à ${name(nextPlan.key)}`, `Switch to ${name(nextPlan.key)}`)), consentForm(nextPlan, true)); card.append(details); } }
    root.append(card);
  } else if (status.latestAttempt) root.append(el("p", "c-billing-banner", text(`Paiement : ${label(status.latestAttempt.status)}. Seule la vérification côté serveur peut ouvrir les accès payants.`, `Payment: ${label(status.latestAttempt.status)}. Only server verification can enable paid access.`)));
  else root.append(el("p", "c-note", text("Aucun abonnement Cloud actif.", "No active Cloud subscription.")));

  if (admin && status.contractConcludedAt) {
    const withdrawalEmail = Object.hasOwn(status, "withdrawalRecipientEmail") ? status.withdrawalRecipientEmail : me?.email;
    const withdrawal = el("details", "c-card c-billing-action"); withdrawal.id = "billing-withdrawal"; withdrawal.append(el("summary", "", text("Me rétracter du contrat ici", "Withdraw from the contract here")));
    withdrawal.append(el("p", "c-note", text(`Contrat conclu le ${when(status.contractConcludedAt, fr)}. Cette démarche est distincte de la résiliation. L'enregistrement de la demande ne confirme pas un remboursement ; le vendeur la traite selon les droits et conditions applicables.`, `Contract concluded on ${when(status.contractConcludedAt, fr)}. This process is separate from cancellation. Recording a request does not confirm a refund; the seller handles it under the applicable rights and terms.`)));
    if (status.customerType === "consumer" && status.withdrawalDeadlineAt) withdrawal.append(el("p", "c-note", text(`Fin du délai initial de rétractation : ${deadline(status.withdrawalDeadlineAt, fr)} (heure de Paris). Les éventuelles prolongations légales restent applicables.`, `Initial withdrawal deadline: ${deadline(status.withdrawalDeadlineAt, fr)} (Paris time). Any statutory extensions still apply.`)));
    if (status.contractReference) withdrawal.append(el("p", "c-note", `${text("Référence du contrat", "Contract reference")} : ${status.contractReference}`));
    const withdrawalUrl = safeLink(status.withdrawalUrls?.[locale]); if (withdrawalUrl) { const info = el("a", "", text("Conditions et formulaire type de rétractation", "Withdrawal terms and model form")); info.href = withdrawalUrl; info.target = "_blank"; info.rel = "noopener noreferrer"; withdrawal.append(info); }
    if (status.withdrawal) withdrawal.append(el("p", "c-note", text(`Demande enregistrée le ${when(status.withdrawal.requestedAt, fr)}. L'accusé de réception est disponible ci-dessous.`, `Request recorded on ${when(status.withdrawal.requestedAt, fr)}. Its acknowledgement is available below.`)));
    else {
      const form = el("form", "c-form"), fields = el("fieldset"); fields.append(el("legend", "", text("Vérifier et confirmer ma demande", "Review and confirm my request")));
      const fullName = el("input"); fullName.name = "fullName"; fullName.type = "text"; fullName.autocomplete = "name"; fullName.required = true; fullName.minLength = 2; fullName.maxLength = 160;
      const labelName = el("label", "", text("Nom et prénom", "Full name")); labelName.append(fullName); fields.append(labelName, el("p", "c-note", text(`Adresse de confirmation : ${withdrawalEmail || "adresse indisponible — reconnectez-vous"}. L'accusé sera aussi téléchargeable dans cet espace.`, `Confirmation email: ${withdrawalEmail || "email unavailable — sign in again"}. The acknowledgement will also be downloadable from this workspace.`)));
      const confirmLabel = el("label", "c-billing-consent"), check = el("input"); check.type = "checkbox"; check.name = "confirmWithdrawal"; check.required = true; check.checked = false;
      confirmLabel.append(check, el("span", "", text(`Je confirme vouloir me rétracter du contrat ${name(status.plan)} de cet espace, conclu le ${when(status.contractConcludedAt, fr)}, et recevoir l'accusé à l'adresse ${withdrawalEmail || "de mon compte vérifié"}.`, `I confirm that I wish to withdraw from this workspace's ${name(status.plan)} contract concluded on ${when(status.contractConcludedAt, fr)}, and receive the acknowledgement at ${withdrawalEmail || "my verified account email"}.`)));
      const errorText = el("p", "c-error"); errorText.setAttribute("role", "alert"); const submit = el("button", "btn btn-small", text("Confirmer ma rétractation", "Confirm my withdrawal")); submit.type = "submit"; fields.append(confirmLabel, errorText, submit); form.append(fields);
      let busy = false; form.onsubmit = async event => { event.preventDefault(); if (busy) return; if (!check.checked || fullName.value.trim().length < 2 || !withdrawalEmail) { errorText.textContent = text("Renseignez votre nom et confirmez votre demande avec l'adresse vérifiée de votre compte.", "Enter your full name and confirm your request with your verified account email."); return; } busy = true; fields.disabled = true; try { await request("/withdraw", { confirm: "CONFIRM_WITHDRAWAL", fullName: fullName.value.trim(), confirmationEmail: withdrawalEmail, locale }); await rerender(text("Rétractation enregistrée. Téléchargez votre accusé de réception ci-dessous. Aucun remboursement n'est confirmé à cette étape.", "Withdrawal request recorded. Download your acknowledgement below. No refund is confirmed at this stage.")); } catch (error) { errorText.textContent = error.message; busy = false; fields.disabled = false; } }; withdrawal.append(form);
    } root.append(withdrawal);
  }
  if (admin && status.receipts?.length) {
    const receipts = el("div", "c-card"); receipts.append(el("h4", "", text("Confirmations et accusés de réception", "Confirmations and acknowledgements")));
    const kinds = { contract: text("Confirmation du contrat", "Contract confirmation"), withdrawal: text("Accusé de rétractation", "Withdrawal acknowledgement"), cancellation: text("Confirmation de résiliation", "Cancellation confirmation"), plan_change: text("Confirmation du changement de formule", "Plan change confirmation") }, list = el("ul", "c-billing-receipts");
    for (const receipt of status.receipts) { const item = el("li"), title = kinds[receipt.kind] || text("Confirmation", "Confirmation"); item.append(el("span", "", `${title} · ${when(receipt.createdAt, fr)} · ${receipt.deliveryStatus === "sent" ? text("transmis par e-mail", "submitted by email") : text("envoi e-mail à confirmer", "email delivery to be confirmed")}`)); if (downloadReceipt) { const download = el("button", "btn btn-small", text("Télécharger", "Download")); download.type = "button"; download.setAttribute("aria-label", `${text("Télécharger", "Download")} — ${title}`); download.onclick = async () => { download.disabled = true; try { await downloadReceipt(receipt.id); } catch (error) { output.textContent = error.message; } finally { download.disabled = false; } }; item.append(download); } list.append(item); }
    receipts.append(list, el("p", "c-note", text("Ces documents confirment les démarches contractuelles. Ils ne remplacent pas une facture fiscale ni une preuve de remboursement.", "These documents confirm contractual actions. They are not tax invoices or proof of a refund."))); root.append(receipts);
  }
  const cards = el("div", "c-billing-plans");
  // U01.06 — the €0 self-hosted package sits beside cloud plans so the free
  // path is explicit packaging, not an afterthought (spec §8 C01).
  const openCard = el("div", "c-card");
  openCard.append(el("h4", "", fr ? "Open Source · auto-hébergé" : "Open Source · self-hosted"));
  openCard.append(el("p", "c-billing-price", fr ? "0 €" : "€0"));
  openCard.append(el("p", "c-note", fr ? "Moteur complet Apache-2.0 : CLI, MCP, audits et flux locaux, sans abonnement ni limite d'usage en auto-hébergement." : "Full Apache-2.0 engine: CLI, MCP, audits and local workflows, no subscription and no self-hosted usage limit."));
  const openGuide = el("a", "btn btn-small", fr ? "Guide d'installation" : "Installation guide");
  openGuide.href = "https://github.com/Geoking2104/GTM-Growth/blob/main/README.md";
  openGuide.target = "_blank";
  openGuide.rel = "noopener noreferrer";
  openCard.append(openGuide);
  cards.append(openCard);
  for (const plan of status.plans ?? []) { const card = el("div", "c-card"); card.append(el("h4", "", name(plan.key)), el("p", "c-billing-price", `${money(amount(plan))}/${text("mois", "month")} · ${tax(plan)}`)); if (plan.chargeCents === null && status.mode !== "test") card.append(el("p", "c-note", text("Prix pilote indicatif ; achat indisponible.", "Indicative pilot price; purchase unavailable."))); if (plan.limits) card.append(el("p", "c-note", text(`${plan.limits.monthlyOperations} opérations / mois civil UTC · ${domainCount(plan.limits.maxDomains)} maximum`, `${plan.limits.monthlyOperations} operations / UTC calendar month · ${domainCount(plan.limits.maxDomains)} maximum`))); if (checkoutAvailable && !status.plan && !pendingReturn) card.append(consentForm(plan)); cards.append(card); } root.append(cards);
  if (!status.checkoutEnabled) root.append(el("p", "c-note", text("Les souscriptions ne sont pas encore ouvertes. Le service client confirmera leur disponibilité.", "Subscriptions are not yet open. Customer support will confirm availability.")));
  else if (!status.enrolled) root.append(el("p", "c-note", text("Cet espace n'est pas encore ouvert à la souscription Cloud. Contactez le support.", "This workspace is not yet enabled for Cloud subscriptions. Contact support.")));
  if (!admin) root.append(el("p", "c-note", text("Seul un administrateur de cet espace peut gérer l'abonnement.", "Only a workspace administrator can manage billing.")));
  const privacy = el("p", "c-note", text("Vos données servent à gérer le contrat et ses paiements. ", "Your data is used to manage the contract and its payments. ")), privacyLink = el("a", "", text("Données personnelles et droits", "Personal data and your rights")); privacyLink.href = fr ? "/fr/confidentialite.html#privacy" : "/privacy.html#privacy"; privacy.append(privacyLink); root.append(privacy);
  return root;
}
