/* C02.02 — Recurring white-label reports panel, appended to Report Studio.
   Safe DOM only (textContent / created elements), no inline styles. */
import { el } from "./render.js";
import { LANG } from "./i18n.js";

const L = (fr, en) => (LANG === "fr" ? fr : en);
const DAYS = () => [L("Lundi", "Monday"), L("Mardi", "Tuesday"), L("Mercredi", "Wednesday"), L("Jeudi", "Thursday"), L("Vendredi", "Friday"), L("Samedi", "Saturday"), L("Dimanche", "Sunday")];
const FREQ = () => ({ weekly: L("Hebdomadaire", "Weekly"), biweekly: L("Toutes les deux semaines", "Every two weeks"), monthly: L("Mensuel", "Monthly") });
const STATUS = () => ({ active: L("Actif", "Active"), paused: L("En pause", "Paused") });
const RUN = () => ({ generated: L("Généré (téléchargement)", "Generated (download)"), delivered: L("Envoyé", "Delivered"), partial: L("Envoi partiel", "Partially delivered"), delivery_unavailable: L("Généré, envoi indisponible", "Generated, delivery unavailable"), failed: L("Échec", "Failed"), skipped: L("Ignoré", "Skipped") });
const TRIGGER = () => ({ schedule: L("Planifié", "Scheduled"), manual: L("Envoi manuel", "Manual send"), retry: L("Nouvelle tentative", "Retry") });
const ERRORS = () => ({ smtp_unconfigured: L("SMTP des rapports non configuré", "Report SMTP not configured"), delivery_failed: L("Échec de l’envoi SMTP", "SMTP delivery failed"), RECURRING_REPORT_NOT_FOUND: L("Rapport source introuvable", "Source report not found") });

function when(value, tz) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  try { return d.toLocaleString(LANG === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short", ...(tz ? { timeZone: tz } : {}) }) ; }
  catch { return d.toLocaleString(LANG === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short" }); }
}

function download(blob, name) {
  const url = URL.createObjectURL(blob), a = el("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function renderRecurringReports({ api }) {
  const root = el("section", "recurring-reports");
  root.append(el("h3", "", L("Rapports récurrents en marque blanche", "Recurring white-label reports")));
  root.append(el("p", "c-note", L("Planifiez la livraison régulière de la dernière version enregistrée d’un rapport du Report Studio. Chaque exécution conserve la version exacte, l’empreinte du contenu et la fraîcheur des sources. Les destinataires peuvent se désinscrire depuis chaque e-mail.", "Schedule regular delivery of the latest saved version of a Report Studio report. Each run keeps the exact version, the content digest and source freshness. Recipients can unsubscribe from every e-mail.")));
  const caps = el("div", "rr-caps");
  const status = el("p", "c-note"); status.setAttribute("role", "status");
  const list = el("div", "rr-list");
  const editor = el("form", "rr-editor");
  const preview = el("div", "rr-preview");
  const history = el("div", "rr-history");
  root.append(caps, status, list, editor, preview, history);

  const button = (label, fn, cls = "btn btn-small rr-cta") => { const b = el("button", cls, label); b.type = "button"; b.onclick = async () => { if (b.disabled) return; b.disabled = true; try { await fn(); } catch (e) { status.textContent = e.message; } finally { b.disabled = false; } }; return b; };
  const field = (label, input) => { const f = el("label", "c-field"); f.append(el("span", "", label), input); return f; };
  const option = (select, value, label) => { const o = el("option", "", label); o.value = value; select.append(o); };

  let data = { editable: false, capabilities: {}, schedules: [], runs: [] };
  let reports = [];
  let editing = null;

  const name = el("input"); name.required = true; name.maxLength = 120;
  const report = el("select"); report.required = true;
  const format = el("select"); option(format, "pdf", "PDF"); option(format, "html", "HTML");
  const frequency = el("select"); for (const [v, l] of Object.entries(FREQ())) option(frequency, v, l);
  const weekday = el("select"); DAYS().forEach((d, i) => option(weekday, String(i + 1), d));
  const dayOfMonth = el("select"); for (let d = 1; d <= 28; d++) option(dayOfMonth, String(d), String(d));
  const time = el("input"); time.type = "time"; time.value = "09:00"; time.required = true;
  const timezone = el("input"); timezone.value = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; timezone.required = true; timezone.maxLength = 64; timezone.setAttribute("list", "rr-timezones");
  const zones = el("datalist"); zones.id = "rr-timezones";
  for (const z of ["Europe/Paris", "UTC", "Asia/Shanghai", "Europe/London", "America/New_York", "America/Los_Angeles"]) option(zones, z, z);
  const recipients = el("textarea"); recipients.rows = 3;
  const whiteLabel = el("input"); whiteLabel.type = "checkbox";
  const brandName = el("input"); brandName.maxLength = 60;
  const tagline = el("input"); tagline.maxLength = 140;
  const accent = el("input"); accent.type = "color"; accent.value = "#2563eb";
  const footer = el("input"); footer.maxLength = 200;
  const weekdayField = field(L("Jour de la semaine", "Day of week"), weekday);
  const dayField = field(L("Jour du mois (1 à 28)", "Day of month (1 to 28)"), dayOfMonth);
  const syncCadence = () => { const monthly = frequency.value === "monthly"; weekdayField.hidden = monthly; dayField.hidden = !monthly; };
  frequency.onchange = syncCadence;
  const wlWrap = el("label", "rr-check"); wlWrap.append(whiteLabel, el("span", "", L("Marque blanche : nom, couleur et pied de page de l’agence, sans identité GTM Growth", "White label: agency name, colour and footer, without GTM Growth identity")));
  const save = el("button", "btn btn-small rr-cta", L("Enregistrer la planification", "Save schedule")); save.type = "submit";
  const cancel = button(L("Annuler la modification", "Cancel editing"), async () => { reset(); });
  const previewBtn = button(L("Prévisualiser le rendu", "Preview rendering"), async () => { await showPreview(); });
  editor.append(
    el("h4", "", L("Nouvelle planification", "New schedule")),
    field(L("Nom de la planification", "Schedule name"), name), field(L("Rapport source (dernière version à chaque exécution)", "Source report (latest version on each run)"), report), field(L("Format", "Format"), format),
    field(L("Fréquence", "Frequency"), frequency), weekdayField, dayField, field(L("Heure locale", "Local time"), time), field(L("Fuseau horaire (IANA)", "Timezone (IANA)"), timezone), zones,
    field(L("Destinataires (un e-mail par ligne, 10 maximum, facultatif)", "Recipients (one e-mail per line, 10 max, optional)"), recipients),
    wlWrap, field(L("Nom de l’agence (marque blanche)", "Agency name (white label)"), brandName), field(L("Accroche (facultatif)", "Tagline (optional)"), tagline), field(L("Couleur d’accent", "Accent colour"), accent), field(L("Pied de page personnalisé (facultatif)", "Custom footer (optional)"), footer),
    el("p", "c-note", L("Le logo distant n’est pas intégré : les exports restent des fichiers autonomes, sans image externe. Sans destinataire, chaque exécution produit un fichier téléchargeable dans l’historique.", "Remote logos are not embedded: exports stay self-contained files without external images. Without recipients, each run produces a file downloadable from the history.")),
  );
  const actions = el("div", "rr-actions"); actions.append(save, previewBtn, cancel); editor.append(actions);

  function reset() {
    editing = null; editor.reset(); timezone.value = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; time.value = "09:00"; accent.value = "#2563eb";
    editor.querySelector("h4").textContent = L("Nouvelle planification", "New schedule"); syncCadence();
  }
  function edit(s) {
    editing = s; name.value = s.name; report.value = s.reportId; format.value = s.format; frequency.value = s.frequency;
    weekday.value = String(s.weekday || 1); dayOfMonth.value = String(s.dayOfMonth || 1); time.value = s.time; timezone.value = s.timezone;
    recipients.value = (s.recipients || []).join("\n"); whiteLabel.checked = s.whiteLabel; brandName.value = s.brand?.name || ""; tagline.value = s.brand?.tagline || ""; accent.value = s.brand?.accentColor || "#2563eb"; footer.value = s.footer || "";
    editor.querySelector("h4").textContent = L(`Modifier « ${s.name} »`, `Edit "${s.name}"`); syncCadence(); name.focus();
  }
  function brandPayload() { return whiteLabel.checked && brandName.value.trim() ? { name: brandName.value.trim(), tagline: tagline.value.trim() || null, accentColor: accent.value } : null; }

  async function showPreview() {
    if (!report.value) throw new Error(L("Choisissez un rapport source.", "Choose a source report."));
    const d = await api("/decision/recurring-reports/preview", { reportId: report.value, format: "html", whiteLabel: whiteLabel.checked, brand: brandPayload(), footer: footer.value.trim() || null });
    // The console CSP (style-src 'self') blocks the export's embedded stylesheet inside
    // an iframe, so the preview is rebuilt as safe DOM styled by recurring-reports.css.
    const doc = new DOMParser().parseFromString(d.content, "text/html");
    const article = el("article", "rr-doc");
    const copy = (node, depth = 0) => {
      if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent);
      if (node.nodeType !== Node.ELEMENT_NODE || ["STYLE", "SCRIPT", "META", "LINK", "SVG"].includes(node.tagName) || node.classList.contains("sr") || depth > 30) return null;
      const tag = ["HEADER", "FOOTER", "SECTION", "NAV", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "CAPTION", "H1", "H2", "H3", "H4", "P", "UL", "OL", "LI", "STRONG", "EM", "SMALL"].includes(node.tagName) ? node.tagName.toLowerCase() : node.tagName === "A" ? "span" : "div";
      const out = el(tag, `rr-doc-${tag}`);
      for (const child of node.childNodes) { const c = copy(child, depth + 1); if (c) out.append(c); }
      return out;
    };
    const body = copy(doc.body);
    if (body) article.append(body);
    article.append(el("p", "c-note", L("Aperçu simplifié dans la console. Le fichier HTML téléchargé conserve la mise en page, les couleurs de la marque et le pied de page.", "Simplified preview in the console. The downloaded HTML file keeps the layout, brand colours and footer.")));
    preview.replaceChildren(el("h4", "", L(`Aperçu · version ${d.revision} · empreinte ${String(d.digest).slice(0, 12)}${d.whiteLabel ? ` · marque blanche ${d.brandName || ""}` : ""}`, `Preview · version ${d.revision} · digest ${String(d.digest).slice(0, 12)}${d.whiteLabel ? ` · white label ${d.brandName || ""}` : ""}`)), article);
    const dl = button(L("Télécharger cet aperçu (HTML)", "Download this preview (HTML)"), async () => download(new Blob([d.content], { type: "text/html" }), `apercu-rapport-v${d.revision}.html`));
    preview.append(dl);
  }

  editor.onsubmit = async (event) => {
    event.preventDefault();
    if (!editor.reportValidity() || save.disabled) return;
    save.disabled = true;
    try {
      await api("/decision/recurring-reports/save", {
        ...(editing ? { id: editing.id } : {}), revision: editing ? editing.revision : 0, name: name.value.trim(), reportId: report.value, format: format.value, frequency: frequency.value,
        timezone: timezone.value.trim(), time: time.value, weekday: frequency.value === "monthly" ? null : Number(weekday.value), dayOfMonth: frequency.value === "monthly" ? Number(dayOfMonth.value) : null,
        recipients: recipients.value.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean), whiteLabel: whiteLabel.checked, brand: brandPayload(), footer: footer.value.trim() || null,
      });
      status.textContent = L("Planification enregistrée.", "Schedule saved."); reset(); await load();
    } catch (e) { status.textContent = e.message; } finally { save.disabled = false; }
  };

  function cadenceText(s) {
    const f = FREQ()[s.frequency] || s.frequency;
    const day = s.frequency === "monthly" ? L(`le ${s.dayOfMonth}`, `on day ${s.dayOfMonth}`) : DAYS()[(s.weekday || 1) - 1];
    return `${f} · ${day} · ${s.time} · ${s.timezone}`;
  }

  function renderList() {
    list.replaceChildren(el("h4", "", L("Planifications", "Schedules")));
    if (!data.schedules.length) { list.append(el("p", "c-note", L("Aucune planification enregistrée.", "No saved schedule."))); return; }
    const grid = el("div", "rr-grid");
    for (const s of data.schedules) {
      const card = el("article", "rr-card");
      card.append(el("strong", "", s.name), el("span", "decision-badge", `${STATUS()[s.status] || s.status} · ${s.format.toUpperCase()}${s.whiteLabel ? L(" · marque blanche", " · white label") : ""}`));
      card.append(el("p", "c-note", cadenceText(s)));
      const src = reports.find((r) => r.id === s.reportId);
      card.append(el("p", "c-note", L(`Rapport source : ${src ? src.title : s.reportId}${s.reportAvailable ? "" : " (introuvable)"}`, `Source report: ${src ? src.title : s.reportId}${s.reportAvailable ? "" : " (not found)"}`)));
      card.append(el("p", "c-note", L(`Prochaine exécution : ${s.status === "active" ? when(s.nextRunAt, s.timezone) : "en pause"} · Dernière : ${when(s.lastRunAt, s.timezone)}`, `Next run: ${s.status === "active" ? when(s.nextRunAt, s.timezone) : "paused"} · Last: ${when(s.lastRunAt, s.timezone)}`)));
      card.append(el("p", "c-note", L(`Destinataires : ${s.recipientCount}${s.unsubscribedCount ? ` · désinscrits : ${s.unsubscribedCount}` : ""}${s.recipients?.length ? ` · ${s.recipients.join(", ")}` : ""}`, `Recipients: ${s.recipientCount}${s.unsubscribedCount ? ` · unsubscribed: ${s.unsubscribedCount}` : ""}${s.recipients?.length ? ` · ${s.recipients.join(", ")}` : ""}`)));
      if (s.whiteLabel) card.append(el("p", "c-note", L(`Marque : ${s.brand?.name || "nom de l’espace"} · couleur ${s.brand?.accentColor || "de l’espace"}${s.footer ? ` · pied de page : ${s.footer}` : ""}`, `Brand: ${s.brand?.name || "workspace name"} · colour ${s.brand?.accentColor || "workspace colour"}${s.footer ? ` · footer: ${s.footer}` : ""}`)));
      if (data.editable) {
        const row = el("div", "rr-actions");
        row.append(button(L("Modifier", "Edit"), async () => edit(s)));
        row.append(s.status === "active"
          ? button(L("Mettre en pause", "Pause"), async () => { await api("/decision/recurring-reports/pause", { id: s.id, revision: s.revision }); status.textContent = L("Planification en pause.", "Schedule paused."); await load(); })
          : button(L("Reprendre", "Resume"), async () => { await api("/decision/recurring-reports/resume", { id: s.id, revision: s.revision }); status.textContent = L("Planification reprise.", "Schedule resumed."); await load(); }));
        row.append(button(L("Envoyer maintenant", "Send now"), async () => {
          if (!confirm(L("Générer maintenant et envoyer aux destinataires non désinscrits ?", "Generate now and send to recipients who have not unsubscribed?"))) return;
          const r = await api("/decision/recurring-reports/send-now", { id: s.id, confirmed: true });
          status.textContent = L(`Exécution : ${RUN()[r.run?.status] || r.run?.status || "—"}`, `Run: ${RUN()[r.run?.status] || r.run?.status || "—"}`); await load();
        }));
        row.append(button(L("Supprimer", "Delete"), async () => {
          if (!confirm(L("Supprimer cette planification et son historique ?", "Delete this schedule and its history?"))) return;
          await api("/decision/recurring-reports/delete", { id: s.id, revision: s.revision, confirmed: true }); status.textContent = L("Planification supprimée.", "Schedule deleted."); if (editing?.id === s.id) reset(); await load();
        }));
        card.append(row);
      }
      grid.append(card);
    }
    list.append(grid);
  }

  function renderHistory() {
    history.replaceChildren(el("h4", "", L("Historique des exécutions", "Run history")));
    if (!data.runs.length) { history.append(el("p", "c-note", L("Aucune exécution pour le moment.", "No runs yet."))); return; }
    const wrap = el("div", "rr-table-wrap"), table = el("table", "rr-table");
    const head = el("tr");
    for (const h of [L("Planification", "Schedule"), L("Déclenchement", "Trigger"), L("Statut", "Status"), L("Début", "Started"), L("Version", "Version"), L("Empreinte", "Digest"), L("Envois", "Deliveries"), L("Fraîcheur des sources", "Source freshness"), L("Détail", "Detail"), L("Fichier", "File")]) head.append(el("th", "", h));
    const thead = el("thead"); thead.append(head); table.append(thead);
    const body = el("tbody");
    for (const r of data.runs) {
      const tr = el("tr");
      const sched = data.schedules.find((s) => s.id === r.scheduleId);
      const fresh = (r.freshness || []).map((f) => `${f.module} ${f.status === "available" ? "✓" : "—"}`).join(", ") || "—";
      const cells = [sched?.name || r.scheduleId.slice(0, 8), `${TRIGGER()[r.trigger] || r.trigger}${r.attempt > 1 ? ` #${r.attempt}` : ""}`, RUN()[r.status] || r.status, when(r.startedAt), r.reportRevision ? `v${r.reportRevision} · ${when(r.sourceRevisionAt)}` : "—", r.digest ? r.digest.slice(0, 12) : "—", L(`${r.delivered}/${r.recipientsTotal} envoyé(s)${r.failed ? `, ${r.failed} échec(s)` : ""}${r.skippedUnsubscribed ? `, ${r.skippedUnsubscribed} désinscrit(s)` : ""}`, `${r.delivered}/${r.recipientsTotal} delivered${r.failed ? `, ${r.failed} failed` : ""}${r.skippedUnsubscribed ? `, ${r.skippedUnsubscribed} unsubscribed` : ""}`), fresh, r.error ? (ERRORS()[r.error] || r.error) : "—"];
      for (const c of cells) tr.append(el("td", "", String(c)));
      const td = el("td");
      if (r.artifactAvailable) td.append(button(L("Télécharger", "Download"), async () => {
        const d = await api("/decision/recurring-reports/download", { id: r.id }, r.format === "pdf" ? { binary: true } : {});
        download(r.format === "pdf" ? d : new Blob([d.content], { type: "text/html" }), `rapport-recurrent-v${r.reportRevision || 1}.${r.format}`);
      }));
      if (data.editable && ["failed", "partial", "delivery_unavailable"].includes(r.status) && r.attempt < 3) td.append(button(L("Réessayer", "Retry"), async () => { const x = await api("/decision/recurring-reports/retry", { id: r.id, confirmed: true }); status.textContent = L(`Nouvelle tentative : ${RUN()[x.run?.status] || "—"}`, `Retry: ${RUN()[x.run?.status] || "—"}`); await load(); }));
      tr.append(td); body.append(tr);
    }
    table.append(body); wrap.append(table); history.append(wrap);
  }

  function renderCaps() {
    const c = data.capabilities || {};
    caps.replaceChildren();
    const item = (ok, yes, no) => { const p = el("p", `rr-cap ${ok ? "rr-ok" : "rr-off"}`, ok ? yes : no); caps.append(p); };
    item(c.schedulerEnabled, L("Envoi planifié activé sur ce serveur.", "Scheduled delivery is enabled on this server."), L("Envoi planifié désactivé sur ce serveur (RECURRING_REPORTS_ENABLED) : les planifications sont enregistrées mais aucune exécution automatique n’a lieu. « Envoyer maintenant » reste disponible.", "Scheduled delivery is disabled on this server (RECURRING_REPORTS_ENABLED): schedules are saved but no automatic run happens. \"Send now\" remains available."));
    item(c.smtpConfigured, L("SMTP des rapports configuré : les rapports peuvent être envoyés par e-mail.", "Report SMTP configured: reports can be delivered by e-mail."), L("SMTP des rapports non configuré : les exécutions génèrent le fichier, téléchargeable ici, sans envoi.", "Report SMTP not configured: runs generate the file, downloadable here, without sending."));
    item(c.recipientStorageReady, L("Stockage chiffré des destinataires prêt.", "Encrypted recipient storage ready."), L("Stockage chiffré des destinataires indisponible : enregistrez la planification sans destinataire.", "Encrypted recipient storage unavailable: save the schedule without recipients."));
    caps.append(el("p", "c-note", c.agencySharingEnabled ? L("Partage sécurisé : les liens agence exigent la vérification de l’e-mail du destinataire et peuvent être révoqués.", "Secure sharing: agency links require recipient e-mail verification and can be revoked.") : L("Partage sécurisé externe désactivé (AGENCY_SHARE_ENABLED) : la livraison passe par e-mail ou téléchargement.", "External secure sharing is disabled (AGENCY_SHARE_ENABLED): delivery uses e-mail or download.")));
  }

  async function load() {
    data = await api("/decision/recurring-reports/list", {});
    try {
      const studio = await api("/decision/report-studio/list", {});
      reports = (studio.reports || []).map((r) => ({ id: r.id, title: r.revisions.at(-1)?.title || r.id }));
    } catch { reports = []; }
    const previous = report.value;
    report.replaceChildren(); option(report, "", L("Choisir un rapport…", "Choose a report…"));
    for (const r of reports) option(report, r.id, r.title);
    if (previous) report.value = previous;
    renderCaps(); renderList(); renderHistory();
    editor.hidden = !data.editable;
  }
  syncCadence();
  void load().catch((e) => { status.textContent = e.message; });
  return root;
}
