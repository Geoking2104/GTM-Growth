/* U02.03 — Component design system. Framework-agnostic DOM factories that
 * reuse the console's existing visual classes (c-*, v-*, btn, wizard-*), so
 * the Nuxt UI visual direction stays identical and a future Vue/Nuxt island
 * can wrap or replace these primitives without a full rewrite (see
 * docs/architecture/ADR-UI-COMPONENT-DESIGN-SYSTEM.md).
 * Components never fabricate evidence: a missing value stays absent. */
import { LANG } from "./i18n.js";
import { el } from "./render.js";
import { metrics, table } from "./render.js";
import { metricIcon, gauge, visibilityChart, sourceBadge } from "./visuals.js";

const L = (fr, en) => LANG === "fr" ? fr : en;

/** Locale dictionary for design-system components (FR/EN, spec U02.03). */
export const DS_TEXT = Object.freeze({
  fr: Object.freeze({
    close: "Fermer", cancel: "Annuler", confirm: "Confirmer",
    approve: "Approuver", reject: "Refuser",
    observedAt: "Observé le", scope: "Périmètre", source: "Source",
    noEvidence: "Aucune preuve disponible.",
    approvalNote: "L’approbation porte sur l’élément affiché ; elle n’est jamais automatique.",
    state_checking: "Vérification en cours", state_not_configured: "À connecter",
    state_restricted: "Accès à vérifier", state_unavailable: "Statut indisponible",
    state_connected: "Connecté", state_unknown: "État inconnu",
    whyThisNumber: "Pourquoi ce chiffre ?", method: "Méthode",
    denominator: "Dénominateur", relationships: "Relations",
    nextAction: "Prochaine action", missingEvidence: "Preuve manquante",
    notAvailable: "Non disponible",
    noRelations: "Aucune relation directe signalée avec un autre indicateur de ce tableau.",
  }),
  en: Object.freeze({
    close: "Close", cancel: "Cancel", confirm: "Confirm",
    approve: "Approve", reject: "Reject",
    observedAt: "Observed on", scope: "Scope", source: "Source",
    noEvidence: "No evidence available.",
    approvalNote: "Approval targets the displayed item; it is never automatic.",
    state_checking: "Checking access", state_not_configured: "Connect source",
    state_restricted: "Check permissions", state_unavailable: "Status unavailable",
    state_connected: "Connected", state_unknown: "Unknown state",
    whyThisNumber: "Why this number?", method: "Method",
    denominator: "Denominator", relationships: "Relationships",
    nextAction: "Next action", missingEvidence: "Missing evidence",
    notAvailable: "Not available",
    noRelations: "No direct relationship reported with another metric on this board.",
  }),
});
export const dsText = (key) => DS_TEXT[LANG]?.[key] ?? DS_TEXT.fr[key] ?? key;

/* ── Cards, tables and charts: the shared import surface over render.js and visuals.js. ── */
export { metrics, table, metricIcon, gauge, visibilityChart, sourceBadge };

/** Generic observation card (same anatomy as the cockpit tiles). */
export function dsCard({ symbol = "overview", title, value = "—", note, ctaLabel, ctaHref, extra = [] } = {}) {
  const card = el("section", "audience-card ds-card");
  const heading = el("h4", "", title);
  heading.prepend(metricIcon(symbol));
  card.append(heading, el("p", "audience-total", value));
  if (note !== undefined) card.append(el("p", "c-note", note));
  for (const node of [extra].flat()) if (node) card.append(node);
  if (ctaLabel && ctaHref) { const link = el("a", "btn btn-small", ctaLabel); link.href = ctaHref; card.append(link); }
  return card;
}

/** Evidence indicator: source, observation time and scope, or the reason they are missing. */
export function dsEvidence({ source, observedAt, scope, note } = {}) {
  const line = el("p", "c-note ds-evidence");
  const stamp = observedAt ? (Number.isNaN(Date.parse(observedAt)) ? String(observedAt) : new Date(observedAt).toLocaleString(LANG === "fr" ? "fr-FR" : "en-GB")) : "";
  const parts = [stamp ? `${dsText("observedAt")} : ${stamp}` : "", scope ? `${dsText("scope")} : ${scope}` : ""].filter(Boolean);
  if (parts.length) line.textContent = parts.join(" · ");
  else line.textContent = note ?? dsText("noEvidence");
  if (source) line.prepend(sourceBadge(source), " ");
  return line;
}

/** Connection or readiness state badge; an unknown state stays explicitly unknown. */
export function dsStateBadge(state) {
  const key = Object.hasOwn(DS_TEXT.fr, `state_${state}`) ? `state_${state}` : "state_unknown";
  const badge = el("span", "decision-badge ds-state", L(DS_TEXT.fr[key], DS_TEXT.en[key]));
  badge.dataset.state = key.slice("state_".length);
  return badge;
}

/** Inline notification. Errors are alerts, informational notes are statuses. */
export function dsNotice({ kind = "info", message } = {}) {
  const error = kind === "error" || kind === "warning";
  const notice = el("p", error ? "c-error ds-notice" : "c-note ds-notice", message ?? "");
  notice.setAttribute("role", error ? "alert" : "status");
  notice.dataset.kind = kind;
  return notice;
}

/** Modal dialog on the wizard visual pattern (overlay + panel, Esc closes,
 * focus returns to the opener). Actions receive the close handle and decide. */
export function dsDialog({ title, body = [], actions = [], onClose } = {}) {
  const overlay = el("div", "wizard-overlay ds-dialog");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  const heading = el("h2", "", title ?? "");
  heading.id = `ds-dialog-title-${(dsDialog.count = (dsDialog.count ?? 0) + 1)}`;
  overlay.setAttribute("aria-labelledby", heading.id);
  const panel = el("div", "wizard-panel");
  panel.append(heading, ...[body].flat().filter(Boolean));
  const foot = el("div", "wizard-actions");
  const close = () => {
    document.removeEventListener("keydown", onKey, true);
    overlay.remove();
    opener?.focus?.();
    onClose?.();
  };
  const onKey = (event) => { if (event.key === "Escape") { event.preventDefault(); close(); } };
  for (const action of actions) {
    const button = el("button", action.kind === "ghost" ? "btn btn-ghost" : "btn btn-small", action.label ?? dsText(action.kind === "ghost" ? "cancel" : "confirm"));
    button.type = "button";
    button.disabled = action.disabled === true;
    button.onclick = () => action.onClick?.(close);
    foot.append(button);
  }
  panel.append(foot);
  overlay.append(panel);
  const opener = document.activeElement;
  document.addEventListener("keydown", onKey, true);
  document.body.append(overlay);
  panel.querySelector("button")?.focus();
  return { overlay, panel, close };
}

/** Approval primitive: explicit evidence, explicit decision, never automatic. */
export function dsApproval({ title, summary = "", evidence = [], approveLabel, rejectLabel, onApprove, onReject, disabled = false, note } = {}) {
  const box = el("section", "audience-card ds-approval");
  box.append(el("h4", "", title ?? ""));
  if (summary) box.append(el("p", "c-note", summary));
  const proof = el("details", "ds-approval-evidence");
  proof.append(el("summary", "", L("Preuves", "Evidence")));
  const items = [evidence].flat().filter(Boolean);
  if (items.length) for (const item of items) proof.append(typeof item === "string" ? el("p", "c-note", item) : item);
  else proof.append(el("p", "c-note", dsText("noEvidence")));
  box.append(proof, el("p", "c-note", note ?? dsText("approvalNote")));
  const actions = el("div", "wizard-actions");
  const approve = el("button", "btn btn-small", approveLabel ?? dsText("approve"));
  approve.type = "button"; approve.disabled = disabled;
  approve.onclick = () => onApprove?.();
  const reject = el("button", "btn btn-ghost", rejectLabel ?? dsText("reject"));
  reject.type = "button"; reject.disabled = disabled;
  reject.onclick = () => onReject?.();
  actions.append(approve, reject);
  box.append(actions);
  return box;
}

/** Contextual KPI explanation (spec U02.04): source, observation time, scope,
 * denominator, method, missing evidence, relationships and next action.
 * A field without a real value stays explicitly unavailable, never invented. */
export function dsExplain({ source, observedAt, scope, denominator, method, missing, relationships = [], nextAction, label } = {}) {
  const box = el("details", "ds-explain");
  box.append(el("summary", "", label ?? dsText("whyThisNumber")));
  const dl = el("dl", "ds-explain-fields");
  const row = (key, value) => {
    const dd = el("dd");
    dd.dataset.field = key;
    if (value instanceof Node) dd.append(value);
    else dd.textContent = value ?? dsText("notAvailable");
    dl.append(el("dt", "", dsText(key)), dd);
  };
  row("source", source);
  row("observedAt", observedAt);
  row("scope", scope);
  row("denominator", denominator);
  row("method", method);
  row("missingEvidence", missing);
  const rel = el("dd");
  rel.dataset.field = "relationships";
  const links = [relationships].flat().filter(Boolean);
  if (!links.length) rel.textContent = dsText("noRelations");
  else for (const [i, r] of links.entries()) {
    if (i) rel.append(" · ");
    if (r instanceof Node) rel.append(r);
    else if (r?.href) { const a = el("a", "", r.label); a.href = r.href; rel.append(a); }
    else rel.append(typeof r === "string" ? r : String(r?.label ?? ""));
  }
  dl.append(el("dt", "", dsText("relationships")), rel);
  const next = el("dd");
  next.dataset.field = "nextAction";
  if (nextAction instanceof Node) next.append(nextAction);
  else if (nextAction?.label) { const a = el("a", "", nextAction.label); a.href = nextAction.href ?? "#"; next.append(a); }
  else next.textContent = dsText("notAvailable");
  dl.append(el("dt", "", dsText("nextAction")), next);
  box.append(dl);
  return box;
}
