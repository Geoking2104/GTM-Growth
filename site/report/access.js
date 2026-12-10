import { renderFreeReport360 } from "../console/report360.js";

const params = new URLSearchParams(window.location.search);
const lang = params.get("lang") === "en" ? "en" : "fr";
const id = /^[0-9a-f-]{36}$/.test(params.get("id") || "") ? params.get("id") : "";
const unsubscribeParam = /^[0-9a-f]{64}\.[0-9a-f]{64}$/.test(params.get("unsubscribe") || "") ? params.get("unsubscribe") : "";
const API = "/api/report-access";
const L = (fr, en) => lang === "fr" ? fr : en;

const copy = {
  "report-brand-label": L("Rapport personnel", "Personal report"),
  "report-back": L("Retour au site", "Back to website"),
  "report-eyebrow": L("RAPPORT GTM GROWTH", "GTM GROWTH REPORT"),
  "report-title": L("Accédez à votre rapport 360°", "Access your 360° report"),
  "report-subtitle": L("Un code à usage unique protège votre rapport. Retrouvez-le dans l'e-mail reçu après votre demande.", "Your report is protected by a single-use code. Check the email you received after requesting it."),
  "report-gate-title": L("Vérifiez votre adresse e-mail", "Verify your email address"),
  "report-email-label": L("Adresse e-mail", "Email address"),
  "report-code-label": L("Code à six chiffres", "Six-digit code"),
  "report-verify": L("Vérifier et ouvrir le rapport", "Verify and open report"),
  "report-code-hint": L("Le code expire après 15 minutes. Il n'est pas inclus dans le lien e-mail.", "The code expires in 15 minutes and is not included in the email link."),
  "report-resend": L("Renvoyer un nouveau code", "Send a new code"),
  "report-ready-label": L("RAPPORT DÉBLOQUÉ", "REPORT UNLOCKED"),
  "report-ready-title": L("Votre rapport est prêt", "Your report is ready"),
  "report-ready-desc": L("Consultez-le ici ou conservez les fichiers.", "Read it here or download a copy."),
  "report-download-pdf": L("Télécharger le PDF", "Download PDF"),
  "report-download-md": L("Télécharger le Markdown", "Download Markdown"),
  "report-unsubscribe-title": L("Interrompre les suivis planifiés", "Stop scheduled follow-ups"),
  "report-unsubscribe-desc": L("Vous pouvez arrêter définitivement les rapports de suivi planifiés (J+14 et J+28) pour votre adresse. La désinscription est immédiate et définitive.", "You can permanently stop the scheduled follow-up reports (J+14 and J+28) for your address. The unsubscribe is immediate and permanent."),
  "report-unsubscribe-confirm": L("Ne plus recevoir ces suivis", "Stop receiving these follow-ups"),
  "report-followups-title": L("Suivis planifiés", "Scheduled follow-ups"),
  "report-followups-unsubscribe": L("Ne plus recevoir ces suivis", "Stop receiving these follow-ups"),
};

document.documentElement.lang = lang;
document.title = L("GTM Growth - Rapport 360°", "GTM Growth - 360° report");
for (const [key, value] of Object.entries(copy)) { const n = document.getElementById(key); if (n) n.textContent = value; }
for (const a of document.querySelectorAll(".report-languages a")) {
  a.href = `/report/?${new URLSearchParams({ ...(id ? { id } : {}), lang: a.dataset.lang })}`;
  a.setAttribute("aria-current", a.dataset.lang === lang ? "page" : "false");
}
document.getElementById("report-back").href = lang === "fr" ? "/fr/" : "/";

const form = document.getElementById("report-code-form");
const feedback = document.getElementById("report-feedback");
const emailInput = document.getElementById("report-email");
const codeInput = document.getElementById("report-code");
const gate = document.getElementById("report-gate");
const ready = document.getElementById("report-ready");
const button = document.getElementById("report-verify");
try { emailInput.value = sessionStorage.getItem("gtm-report-email") || ""; } catch { /* Optional. */ }

async function loadReport() {
  const response = await fetch(`${API}/report?id=${encodeURIComponent(id)}`, { credentials: "same-origin", cache: "no-store" });
  if (!response.ok) return false;
  const payload = await response.json();
  const report = renderFreeReport360(payload.report360, lang);
  if (!report) return false;
  const content = document.getElementById("c-public-read");
  content.replaceChildren(report);
  if (payload.visibilityEvidence?.length) {
    const section = document.createElement('section'), heading = document.createElement('h2');
    heading.textContent = L('Preuves de visibilité IA partagées', 'Shared AI visibility evidence');
    const scope = document.createElement('p');
    scope.textContent = L('Consultez ces preuves dans le rapport en ligne.', 'View this evidence in the online report.');
    section.append(heading, scope);
    for (const item of payload.visibilityEvidence) {
      const entry = document.createElement('article'), source = document.createElement('h3');
      source.textContent = `${item.source} · ${item.observedAt.slice(0, 10)}`;
      entry.append(source);
      if (item.excerpt) {
        const text = document.createElement('p'); text.textContent = item.excerpt; entry.append(text);
      }
      const list = document.createElement('ul');
      for (const url of item.citations) {
        if (!/^https?:\/\//i.test(url)) continue;
        const line = document.createElement('li'), link = document.createElement('a');
        link.href = url; link.textContent = url; link.rel = 'noopener noreferrer'; link.target = '_blank';
        line.append(link); list.append(line);
      }
      if (list.childElementCount) entry.append(list);
      section.append(entry);
    }
    content.append(section);
  }
  const uri = `${API}/download?id=${encodeURIComponent(id)}`;
  document.getElementById("report-download-pdf").href = `${uri}&format=pdf`;
  document.getElementById("report-download-md").href = `${uri}&format=md`;
  gate.hidden = true; ready.hidden = false;
  void loadFollowUpPlan();
  return true;
}

/** U04.07 — the recipient's durable plan: milestones, dates, dispatch state
 * and the source-freshness disclosure, followed by a self-service
 * unsubscribe that withdraws the address durably. */
async function loadFollowUpPlan() {
  const section = document.getElementById("report-followups");
  if (!id) return;
  try {
    const response = await fetch(`${API}/follow-ups?id=${encodeURIComponent(id)}`, { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) return;
    const payload = await response.json();
    if (!payload.followUps?.length) return;
    const note = document.getElementById("report-followups-note");
    note.textContent = L(
      "Chaque suivi remesure la même page à la date indiquée ; chaque donnée porte la date de sa propre observation.",
      "Each follow-up re-measures the same page on the date shown; every data point carries its own observation date.");
    const list = document.getElementById("report-followups-list");
    list.replaceChildren();
    const states = { pending: L("planifié", "scheduled"), sent: L("envoyé", "sent"), failed: L("échec après relances", "failed after retries") };
    for (const item of payload.followUps) {
      const line = document.createElement("li");
      const when = new Date(item.dueAt).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { year: "numeric", month: "long", day: "numeric" });
      line.textContent = `${item.milestone.replace("J", "J+")} · ${when} · ${states[item.status] ?? item.status}`;
      list.append(line);
    }
    const button = document.getElementById("report-followups-unsubscribe");
    if (payload.subscribed && payload.unsubscribeToken) {
      button.hidden = false;
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          const done = await fetch(`${API}/follow-ups/unsubscribe`, {
            method: "POST", credentials: "same-origin",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ token: payload.unsubscribeToken }),
            signal: AbortSignal.timeout(15_000),
          });
          if (done.ok) {
            button.hidden = true;
            note.textContent = L("Désinscription enregistrée : aucun suivi ne sera plus envoyé à votre adresse.",
              "Unsubscribe recorded: no follow-up will ever be sent to your address again.");
          } else { button.disabled = false; }
        } catch { button.disabled = false; }
      }, { once: true });
    }
    section.hidden = false;
  } catch { /* The plan stays hidden when unavailable. */ }
}

/** U04.07 — deep link from a scheduled mail: one click withdraws the
 * recipient durably, no session or code needed (the token is self-contained). */
async function runUnsubscribeLink() {
  const section = document.getElementById("report-unsubscribe");
  const confirm = document.getElementById("report-unsubscribe-confirm");
  const feedback = document.getElementById("report-unsubscribe-feedback");
  gate.hidden = true;
  section.hidden = false;
  if (!unsubscribeParam) {
    feedback.textContent = L("Lien de désinscription incomplet ou invalide.", "Incomplete or invalid unsubscribe link.");
    confirm.disabled = true;
    return;
  }
  confirm.addEventListener("click", async () => {
    confirm.disabled = true;
    feedback.textContent = L("Enregistrement de votre désinscription…", "Recording your unsubscribe…");
    try {
      const response = await fetch(`${API}/follow-ups/unsubscribe`, {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ token: unsubscribeParam }),
        signal: AbortSignal.timeout(15_000),
      });
      if (response.ok) {
        confirm.hidden = true;
        feedback.textContent = L("Désinscription enregistrée : aucun suivi ne sera plus envoyé à votre adresse.",
          "Unsubscribe recorded: no follow-up will ever be sent to your address again.");
      } else {
        confirm.disabled = false;
        feedback.textContent = response.status === 400
          ? L("Lien de désinscription invalide ou expiré.", "Invalid or expired unsubscribe link.")
          : L("Service momentanément indisponible. Réessayez.", "Service temporarily unavailable. Please retry.");
      }
    } catch {
      confirm.disabled = false;
      feedback.textContent = L("Service momentanément indisponible. Réessayez.", "Service temporarily unavailable. Please retry.");
    }
  }, { once: true });
}

form.addEventListener("submit", async event => {
  event.preventDefault(); if (!form.reportValidity() || !id) return;
  button.disabled = true;
  feedback.textContent = L("Vérification en cours…", "Verifying your code…");
  try {
    const response = await fetch(`${API}/verify`, {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ id, email: emailInput.value.trim(), code: codeInput.value.trim() }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) { feedback.textContent = L("Code incorrect, expiré ou déjà utilisé. Demandez un nouveau rapport si besoin.", "The code is invalid, expired or already used. Request another report if needed."); return; }
    codeInput.value = "";
    if (!await loadReport()) feedback.textContent = L("Votre session a expiré. Demandez un nouveau code.", "Your session expired. Request a new code.");
  } catch { feedback.textContent = L("Service momentanément indisponible. Réessayez.", "Service temporarily unavailable. Please retry."); }
  finally { button.disabled = false; }
});

const resendButton = document.getElementById("report-resend");
resendButton?.addEventListener("click", async () => {
  if (!id) return;
  resendButton.disabled = true;
  feedback.textContent = L("Envoi d'un nouveau code…", "Sending a new code…");
  try {
    const response = await fetch(`${API}/resend`, {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ id, email: emailInput.value.trim() }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      feedback.textContent = response.status === 404
        ? L("Aucun rapport actif pour cette adresse. Lancez une analyse et demandez un nouveau rapport.", "No active report for this address. Run an analysis and request a new report.")
        : L("Envoi impossible pour le moment. Réessayez plus tard.", "Cannot send right now. Please try again later.");
      return;
    }
    feedback.textContent = L("Un nouveau code a été envoyé. Il expire dans 15 minutes.", "A new code was sent. It expires in 15 minutes.");
  } catch { feedback.textContent = L("Service momentanément indisponible. Réessayez.", "Service temporarily unavailable. Please retry."); }
  finally { resendButton.disabled = false; }
});
if (!id) {
  feedback.textContent = L("Lien incomplet. Lancez une analyse gratuite et demandez un nouveau rapport.", "Incomplete link. Run a free analysis and request a new report.");
  button.disabled = true;
} else void loadReport().catch(() => { /* Email/code form remains available. */ });
if (unsubscribeParam || params.has("unsubscribe")) void runUnsubscribeLink();
