/* Self-serve workspace creation for a signed-in account without a tenant.
   The server keeps GET /console/me at 403 for such accounts; this panel only
   adds the creation flow when the server reports it is enabled. */
import { el } from "./render.js";
import { LANG } from "./i18n.js";
import { API_BASE } from "./config.js";

const L = (fr, en) => (LANG === "fr" ? fr : en);
const ROOT = API_BASE.replace(/\/console$/, "");

async function call(path, token, body) {
  const res = await fetch(`${ROOT}/onboarding${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
    signal: AbortSignal.timeout(60000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const error = new Error(data.error || `HTTP ${res.status}`); error.status = res.status; error.code = data.code; throw error; }
  return data;
}

function mailto(me) {
  const mail = el("a", "btn btn-small onb-cta", L("Demander l’activation de mon espace", "Request my workspace activation"));
  mail.href = `mailto:contact@kayroslab.com?subject=${encodeURIComponent(L("Activation de mon espace GTM Growth", "GTM Growth workspace activation"))}&body=${encodeURIComponent(`${me?.username ?? ""} <${me?.email ?? ""}>`)}`;
  return mail;
}

async function plansBlock() {
  const box = el("section", "onb-plans");
  box.append(el("h3", "", L("Offres disponibles", "Available plans")));
  try {
    const res = await fetch(`${ROOT}/billing/plans`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const grid = el("div", "onb-plan-grid");
    const open = el("article", "onb-plan");
    open.append(el("strong", "", "Open Source"), el("p", "onb-price", L("0 € · auto-hébergé", "€0 · self-hosted")), el("p", "c-note", L("Code ouvert, sans abonnement.", "Open code, no subscription.")));
    grid.append(open);
    for (const plan of data.plans || []) {
      const card = el("article", "onb-plan");
      const cents = plan.chargeCents ?? plan.testChargeCents ?? plan.pilotPriceCents;
      const price = Number.isSafeInteger(cents) ? (cents / 100).toLocaleString(LANG === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency: "EUR" }) : "—";
      const tax = plan.priceIncludesTax === true ? L("TTC", "incl. tax") : plan.priceIncludesTax === false ? L("HT", "excl. tax") : L("fiscalité à confirmer", "tax to be confirmed");
      card.append(el("strong", "", plan.key === "agency" ? L("Cloud Agence", "Cloud Agency") : plan.key === "solo" ? "Cloud Solo" : (plan.name || plan.key)), el("p", "onb-price", `${price} ${L("par mois", "per month")} · ${tax}`));
      if (plan.limits) card.append(el("p", "c-note", L(`${plan.limits.monthlyOperations} opérations par mois · ${plan.limits.maxDomains} domaine(s)`, `${plan.limits.monthlyOperations} operations per month · ${plan.limits.maxDomains} domain(s)`)));
      else if (plan.chargeCents == null) card.append(el("p", "c-note", L("Tarif pilote indicatif, non contractuel.", "Indicative pilot price, not contractual.")));
      grid.append(card);
    }
    box.append(grid);
    const closed = data.mode === "disabled" || data.checkoutEnabled === false;
    box.append(el("p", "c-note", closed
      ? L("Souscriptions fermées pour le moment : la création de votre espace ne déclenche aucun paiement. L’abonnement se choisit ensuite dans Paramètres → Abonnement & Accès.", "Subscriptions are closed for now: creating your workspace triggers no payment. You choose a subscription later in Settings → Subscription & Access.")
      : L(`Mode de facturation : ${data.mode === "test" ? "test (aucun paiement réel)" : "production"}. L’abonnement se choisit après la création de l’espace, dans Paramètres → Abonnement & Accès.`, `Billing mode: ${data.mode === "test" ? "test (no real payment)" : "live"}. You choose a subscription after creating the workspace, in Settings → Subscription & Access.`)));
  } catch {
    box.append(el("p", "c-note", L("Les offres ne sont pas disponibles pour le moment.", "Plans are unavailable right now.")));
  }
  return box;
}

/** Build the pending-workspace panel. Keeps the existing welcome copy and mailto fallback. */
export async function renderSelfServeOnboarding({ me, getToken, relogin }) {
  const welcome = el("div", "c-note onb-panel");
  welcome.setAttribute("role", "status");
  welcome.append(
    el("p", "", L("Votre compte est créé. Bienvenue !", "Your account is created. Welcome!")),
    el("p", "", L(
      "Votre espace de travail n’est pas encore rattaché à ce compte. Demandez son activation depuis l’e-mail utilisé à l’inscription, puis reconnectez-vous : votre audit et vos domaines seront en attente ici.",
      "Your workspace is not attached to this account yet. Request its activation from the e-mail used at sign-up, then sign in again: your audit and domains will be waiting here.")),
  );
  const actions = el("div", "onb-actions");
  actions.append(mailto(me));
  const back = el("a", "", L("Retour au site", "Back to the website"));
  back.href = "/?lang=" + LANG;
  actions.append(back);
  welcome.append(actions);

  let state = null;
  try { state = await call("/workspace", await getToken()); } catch { state = null; }
  if (!state) return welcome;

  const panel = el("section", "onb-selfserve");
  panel.append(el("h3", "", L("Créer mon espace en libre-service", "Create my workspace myself")));
  const status = el("p", "c-note");
  status.setAttribute("role", "status");

  const reconnect = () => {
    status.textContent = L("Votre espace est créé. Reconnectez-vous pour y accéder : la session actuelle ne contient pas encore vos nouveaux droits.", "Your workspace is created. Sign in again to access it: the current session does not carry your new permissions yet.");
    const again = el("button", "btn btn-small onb-cta", L("Se reconnecter", "Sign in again"));
    again.type = "button";
    again.onclick = () => relogin();
    panel.append(again);
  };

  if (state.reauthenticate || state.workspace?.status === "ready") {
    panel.append(status);
    reconnect();
  } else if (!state.enabled) {
    status.textContent = state.reason === "provisioner_unconfigured"
      ? L("La création en libre-service est indisponible : le service d’identité n’est pas configuré sur ce serveur. Utilisez la demande d’activation par e-mail.", "Self-serve creation is unavailable: the identity service is not configured on this server. Use the activation request by e-mail.")
      : L("La création en libre-service n’est pas activée sur ce serveur. Utilisez la demande d’activation par e-mail.", "Self-serve creation is not enabled on this server. Use the activation request by e-mail.");
    panel.append(status);
  } else {
    if (state.workspace?.status === "failed" || state.workspace?.status === "creating") status.textContent = L("Une création précédente n’a pas abouti. Réessayez : le même espace sera repris, sans doublon.", "A previous creation did not finish. Try again: the same workspace is resumed, without duplicates.");
    const form = el("form", "c-form onb-form");
    const nameLabel = el("label", "c-field");
    nameLabel.append(el("span", "", L("Nom de l’espace (entreprise ou agence)", "Workspace name (company or agency)")));
    const name = el("input"); name.type = "text"; name.required = true; name.minLength = 2; name.maxLength = 80; name.autocomplete = "organization";
    nameLabel.append(name);
    const typeLabel = el("label", "c-field");
    typeLabel.append(el("span", "", L("Type d’usage", "Usage type")));
    const type = el("select");
    for (const [value, label] of [["company", L("Entreprise", "Company")], ["agency", L("Agence", "Agency")]]) { const option = el("option", "", label); option.value = value; type.append(option); }
    typeLabel.append(type);
    const submit = el("button", "btn btn-small onb-cta", L("Créer mon espace", "Create my workspace"));
    submit.type = "submit";
    form.append(nameLabel, typeLabel, submit);
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (!form.reportValidity() || submit.disabled) return;
      submit.disabled = true;
      status.textContent = L("Création en cours…", "Creating…");
      try {
        await call("/workspace", await getToken(), { name: name.value.trim(), usageType: type.value });
        form.remove();
        reconnect();
      } catch (error) {
        status.textContent = error.message;
        submit.disabled = false;
      }
    };
    panel.append(form, status, el("p", "c-note", L("Aucun domaine n’est autorisé automatiquement et aucun paiement n’est déclenché. Votre adresse e-mail doit être vérifiée. Vous ajouterez vos sites ensuite dans les paramètres de l’espace.", "No domain is authorized automatically and no payment is triggered. Your e-mail address must be verified. You add your websites afterwards in the workspace settings.")));
  }
  welcome.append(panel, await plansBlock());
  return welcome;
}
