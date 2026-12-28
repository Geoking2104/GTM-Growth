/* C02.01 — Agency distribution panel inside the Portfolio view:
   project templates (tenant-scoped, versioned), client invitations and
   branding shortcuts, and the approval / collaboration history. */
import { el } from "./render.js";
import { LANG } from "./i18n.js";

const L = (fr, en) => (LANG === "fr" ? fr : en);
const KINDS = () => ({ audit: L("Audit", "Audit"), content: L("Contenu", "Content"), local: L("Local", "Local"), reporting: L("Reporting", "Reporting"), onboarding: L("Intégration client", "Client onboarding") });

const ACTIONS = () => ({ "agency-template-saved": L("Modèle de projet enregistré", "Project template saved"), "agency-template-deleted": L("Modèle de projet supprimé", "Project template deleted"), "studio-template-saved": L("Modèle de rapport enregistré", "Report template saved"), "studio-report-generated": L("Rapport généré", "Report generated"), "studio-report-deleted": L("Rapport supprimé", "Report deleted"), "agency-share-created": L("Partage agence créé", "Agency share created"), "agency-share-revoked": L("Partage agence révoqué", "Agency share revoked") });
const actionLabel = (action) => ACTIONS()[action] || action.replace(/-/g, " ");
function when(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString(LANG === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
}

export function renderAgencyDistribution({ me, api }) {
  const root = el("section", "agency-dist");
  root.append(el("h2", "", L("Distribution agence", "Agency distribution")));
  const tenant = me?.tenant;
  if (!tenant) { root.append(el("p", "c-note", L("Sélectionnez un espace client pour gérer ses modèles et son historique.", "Select a client workspace to manage its templates and history."))); return root; }
  root.append(el("p", "c-note", L(`Espace actif : ${tenant.branding?.displayName || tenant.name}. Les modèles, invitations et historiques restent limités à cet espace ; changez d’espace pour un autre client.`, `Active workspace: ${tenant.branding?.displayName || tenant.name}. Templates, invitations and history stay limited to this workspace; switch workspace for another client.`)));

  const brand = el("section", "agency-card");
  brand.append(el("h3", "", L("Marque blanche", "White label")));
  const b = tenant.branding || {};
  brand.append(el("p", "c-note", L(`Nom affiché : ${b.displayName || "—"} · Couleur principale : ${b.primaryColor || "—"} · Logo : ${b.logoUrl ? "configuré" : "non configuré"}`, `Display name: ${b.displayName || "—"} · Primary colour: ${b.primaryColor || "—"} · Logo: ${b.logoUrl ? "configured" : "not configured"}`)));
  const settings = el("a", "btn btn-small agency-cta", L("Modifier la marque dans les paramètres", "Edit branding in settings"));
  settings.href = "#tracking/settings";
  brand.append(settings);

  const invites = el("section", "agency-card");
  invites.append(el("h3", "", L("Invitations clients et collaboration", "Client invitations and collaboration")));
  invites.append(el("p", "c-note", L("Invitez un collaborateur ou un client sur cet espace. L’adresse doit appartenir à un domaine e-mail de l’espace ; l’invitation est envoyée par Keycloak.", "Invite a collaborator or a client to this workspace. The address must belong to a workspace e-mail domain; the invitation is sent by Keycloak.")));
  const access = el("a", "btn btn-small agency-cta", L("Gérer les accès", "Manage access"));
  access.href = "#tracking/access";
  invites.append(access);

  const templates = el("section", "agency-card agency-wide");
  templates.append(el("h3", "", L("Modèles de projet", "Project templates")));
  const tStatus = el("p", "c-note"); tStatus.setAttribute("role", "status");
  const tList = el("div", "agency-templates");
  templates.append(tStatus, tList);

  async function loadTemplates() {
    tList.replaceChildren();
    try {
      const data = await api("/decision/agency/templates/list", {});
      if (!data.templates.length) tList.append(el("p", "c-note", L("Aucun modèle enregistré.", "No saved template.")));
      for (const t of data.templates) {
        const card = el("article", "agency-template");
        card.append(el("strong", "", t.name), el("span", "decision-badge", `${KINDS()[t.kind] || t.kind} · ${t.language.toUpperCase()} · v${t.revision}`));
        if (t.description) card.append(el("p", "", t.description));
        if (t.steps.length) { const ol = el("ol"); for (const step of t.steps) ol.append(el("li", "", step)); card.append(ol); }
        card.append(el("p", "c-note", L(`Mis à jour le ${when(t.updatedAt)}`, `Updated ${when(t.updatedAt)}`)));
        if (data.editable) {
          const row = el("div", "agency-actions");
          const edit = el("button", "btn btn-small agency-cta", L("Modifier", "Edit")); edit.type = "button"; edit.onclick = () => fill(t);
          const del = el("button", "btn btn-small agency-cta", L("Supprimer", "Delete")); del.type = "button";
          del.onclick = async () => { del.disabled = true; try { await api("/decision/agency/templates/delete", { id: t.id, revision: t.revision }); tStatus.textContent = L("Modèle supprimé.", "Template deleted."); await loadTemplates(); } catch (e) { tStatus.textContent = e.message; del.disabled = false; } };
          row.append(edit, del); card.append(row);
        }
        tList.append(card);
      }
      if (data.editable) templates.append(form);
    } catch (e) { tStatus.textContent = e.message; }
  }

  const form = el("form", "c-form agency-form");
  let editing = null;
  const field = (label, input) => { const l = el("label", "c-field"); l.append(el("span", "", label), input); return l; };
  const name = el("input"); name.required = true; name.maxLength = 120;
  const kind = el("select"); for (const [v, label] of Object.entries(KINDS())) { const o = el("option", "", label); o.value = v; kind.append(o); }
  const language = el("select"); for (const [v, label] of [["fr", "Français"], ["en", "English"]]) { const o = el("option", "", label); o.value = v; language.append(o); }
  const description = el("textarea"); description.maxLength = 1000; description.rows = 2;
  const steps = el("textarea"); steps.rows = 4;
  const save = el("button", "btn btn-small agency-cta", L("Enregistrer le modèle", "Save template")); save.type = "submit"; save.classList.add("agency-submit");
  form.append(field(L("Nom du modèle", "Template name"), name), field(L("Type", "Kind"), kind), field(L("Langue", "Language"), language), field(L("Description", "Description"), description), field(L("Étapes (une par ligne, 20 maximum)", "Steps (one per line, 20 max)"), steps), save);
  function fill(t) { editing = t; name.value = t.name; kind.value = t.kind; language.value = t.language; description.value = t.description; steps.value = t.steps.join("\n"); name.focus(); }
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!form.reportValidity() || save.disabled) return;
    save.disabled = true;
    try {
      await api("/decision/agency/templates/save", { ...(editing ? { id: editing.id } : {}), revision: editing ? editing.revision : 0, name: name.value.trim(), kind: kind.value, language: language.value, description: description.value.trim(), steps: steps.value.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 20) });
      editing = null; form.reset(); tStatus.textContent = L("Modèle enregistré.", "Template saved."); await loadTemplates();
    } catch (e) { tStatus.textContent = e.message; } finally { save.disabled = false; }
  };

  const history = el("section", "agency-card agency-wide");
  history.append(el("h3", "", L("Historique des approbations", "Approval history")));
  const hStatus = el("p", "c-note"); hStatus.setAttribute("role", "status");
  history.append(hStatus);
  async function loadHistory() {
    try {
      const data = await api("/decision/agency/approvals/history", {});
      if (!data.reviews.length) history.append(el("p", "c-note", L("Aucune approbation enregistrée pour cet espace.", "No approval recorded for this workspace.")));
      else {
        const wrap = el("div", "agency-table-wrap");
        const table = el("table", "agency-table");
        const head = el("tr");
        for (const h of [L("Demande", "Request"), L("Statut", "Status"), L("Proposée par", "Proposed by"), L("Proposée le", "Proposed on"), L("Décidée par", "Decided by"), L("Décidée le", "Decided on"), L("Commentaire", "Comment")]) head.append(el("th", "", h));
        const thead = el("thead"); thead.append(head); table.append(thead);
        const tbody = el("tbody");
        const labels = { proposed: L("Proposée", "Proposed"), approved: L("Approuvée", "Approved"), rejected: L("Rejetée", "Rejected"), executing: L("En exécution", "Executing"), completed: L("Terminée", "Completed"), uncertain: L("Incertaine", "Uncertain") };
        for (const r of data.reviews) {
          const tr = el("tr");
          for (const v of [r.title, labels[r.status] || r.status, r.proposedBy, when(r.proposedAt), r.decidedBy || "—", when(r.decidedAt), r.comment || "—"]) tr.append(el("td", "", String(v ?? "—")));
          tbody.append(tr);
        }
        table.append(tbody); wrap.append(table); history.append(wrap);
        history.append(el("p", "c-note", L(`${data.reviews.length} / ${data.total} demande(s) affichée(s).`, `${data.reviews.length} / ${data.total} request(s) shown.`)));
      }
      history.append(el("h4", "", L("Journal de collaboration", "Collaboration log")));
      if (!data.collaboration.length) history.append(el("p", "c-note", L("Aucune action de collaboration enregistrée.", "No collaboration action recorded.")));
      else { const ul = el("ul"); for (const e of data.collaboration) ul.append(el("li", "", `${when(e.at)} · ${actionLabel(e.action)} · ${e.actor}`)); history.append(ul); }
    } catch (e) { hStatus.textContent = e.message; }
  }

  const grid = el("div", "agency-grid");
  grid.append(brand, invites);
  root.append(grid, templates, history);
  void loadTemplates(); void loadHistory();
  return root;
}
