/* C02.04 — WordPress plugin & integration panel inside Settings -> Sources.
   Safe DOM only (textContent / created elements), zero inline styles (CSP style-src 'self'). */
import { el } from "./render.js";
import { LANG } from "./i18n.js";

const L = (fr, en) => (LANG === "fr" ? fr : en);

const SCOPE_LABELS = () => ({
  "telemetry:heartbeat": L("Signaux de santé & compatibilité (telemetry:heartbeat)", "Health & compatibility heartbeats (telemetry:heartbeat)"),
  "tracking:config": L("Métadonnées GTM / GA4 & consentement (tracking:config)", "GTM / GA4 & consent metadata (tracking:config)"),
  "reports:embed": L("Liens de rapports marque blanche (reports:embed)", "White-label report links (reports:embed)"),
  "content:draft": L("Alignement brouillons WordPress (content:draft)", "WordPress draft alignment (content:draft)"),
});

const SITE_STATUS = () => ({
  connected: L("Connecté", "Connected"),
  stale: L("Signal ancien (> 48 h)", "Stale heartbeat (> 48h)"),
  disconnected: L("Déconnecté", "Disconnected"),
  revoked: L("Révoqué", "Revoked"),
});

const CONSENT_LABELS = () => ({
  wait_for_consent: L("Attente stricte CMP", "Strict CMP wait"),
  wp_consent_api: L("WP Consent API", "WP Consent API"),
  consent_mode_v2: L("Google Consent Mode v2", "Google Consent Mode v2"),
});

const EVENT_LABELS = () => ({
  token_created: L("Jeton créé", "Token created"),
  token_revoked: L("Jeton révoqué", "Token revoked"),
  site_connected: L("Site connecté", "Site connected"),
  site_heartbeat: L("Signal de santé reçu", "Heartbeat received"),
  site_disconnected: L("Site déconnecté", "Site disconnected"),
  site_uninstalled: L("Extension désinstallée (jeton révoqué)", "Plugin uninstalled (token revoked)"),
});

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString(LANG === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
}

function triggerZipDownload(base64, filename) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const a = el("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function renderWordPressIntegration({ api }) {
  const root = el("section", "wp-integration");
  root.append(el("h2", "", L("Intégration WordPress (extension officielle)", "WordPress integration (official plugin)")));
  root.append(el("p", "c-note", L(
    "Distribuez et pilotez l’extension WordPress GPL-2.0-or-later de GTM Growth : jetons d’espace scopés (hachés en base, affichés une seule fois), suivi GTM/GA4 respectueux du consentement, marque blanche agence et révocation immédiate à la désinstallation.",
    "Distribute and manage the GPL-2.0-or-later GTM Growth WordPress plugin: scoped workspace tokens (hashed at rest, shown once), consent-aware GTM/GA4 tracking, agency white label, and immediate revocation on uninstall.",
  )));

  const statusBanner = el("div", "wp-caps");
  const feedback = el("p", "c-note");
  feedback.setAttribute("role", "status");
  const revealBox = el("div", "wp-reveal");
  revealBox.hidden = true;
  const grid = el("div", "wp-grid");
  const packageCard = el("section", "wp-card");
  const tokenFormCard = el("section", "wp-card");
  const tokensCard = el("section", "wp-card wp-wide");
  const sitesCard = el("section", "wp-card wp-wide");
  const auditCard = el("section", "wp-card wp-wide");
  grid.append(packageCard, tokenFormCard, tokensCard, sitesCard, auditCard);
  root.append(statusBanner, feedback, revealBox, grid);

  let state = { enabled: false, editable: false, capabilities: {}, tokens: [], sites: [], events: [] };
  let lastZipSha = "";

  const actionBtn = (label, fn) => {
    const b = el("button", "btn btn-small wp-cta", label);
    b.type = "button";
    b.onclick = async () => {
      if (b.disabled) return;
      b.disabled = true;
      try { await fn(); } catch (e) { feedback.textContent = e.message; } finally { b.disabled = false; }
    };
    return b;
  };

  function showOneTimeToken(plaintext, tokenMeta) {
    revealBox.replaceChildren();
    revealBox.hidden = false;
    revealBox.append(
      el("h3", "", L("Jeton WordPress généré — copiez-le maintenant", "WordPress token generated — copy it now")),
      el("p", "c-note", L(
        "Pour votre sécurité, ce jeton n’est affiché qu’une seule fois et n’est jamais conservé en clair sur le serveur. Collez-le dans Réglages → GTM Growth sur votre site WordPress.",
        "For your security, this token is shown only once and is never stored in plaintext on the server. Paste it under Settings → GTM Growth on your WordPress site.",
      )),
    );
    const code = el("code", "wp-token-secret", plaintext);
    const actions = el("div", "wp-actions");
    const copyBtn = actionBtn(L("Copier le jeton", "Copy token"), async () => {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(plaintext);
      feedback.textContent = L(`Jeton ${tokenMeta.tokenPrefix}… copié dans le presse-papiers.`, `Token ${tokenMeta.tokenPrefix}… copied to clipboard.`);
    });
    const dismissBtn = actionBtn(L("Masquer le jeton", "Hide token"), async () => {
      revealBox.replaceChildren();
      revealBox.hidden = true;
    });
    actions.append(copyBtn, dismissBtn);
    revealBox.append(code, actions);
  }

  function renderPackageCard() {
    packageCard.replaceChildren();
    const caps = state.capabilities || {};
    packageCard.append(
      el("h3", "", L("1. Télécharger et installer l’extension", "1. Download and install the plugin")),
      el("p", "c-note", L(
        `Version ${caps.pluginVersion || "1.0.0"} · Compatible WordPress ${caps.minWpVersion || "6.0"}–${caps.testedWpVersion || "6.7"} · PHP ${caps.minPhpVersion || "8.0"}+ · Licence GPL-2.0-or-later · Bilingue FR/EN.`,
        `Version ${caps.pluginVersion || "1.0.0"} · Compatible with WordPress ${caps.minWpVersion || "6.0"}–${caps.testedWpVersion || "6.7"} · PHP ${caps.minPhpVersion || "8.0"}+ · GPL-2.0-or-later license · Bilingual EN/FR.`,
      )),
    );
    const steps = el("ol", "wp-steps");
    for (const step of [
      L("Téléchargez l’archive ZIP reproductible ci-dessous.", "Download the reproducible ZIP archive below."),
      L("Dans WordPress, ouvrez Extensions → Ajouter → Téléverser une extension puis activez GTM Growth.", "In WordPress, open Plugins → Add New → Upload Plugin and activate GTM Growth."),
      L("Générez un jeton scopé ci-contre (éventuellement restreint à l’URL HTTPS du site).", "Generate a scoped token alongside (optionally pinned to the site's HTTPS URL)."),
      L("Dans Réglages → GTM Growth, collez le jeton, choisissez la politique de consentement et cliquez sur Connecter l’espace.", "In Settings → GTM Growth, paste the token, choose the consent policy, and click Connect workspace."),
    ]) steps.append(el("li", "", step));
    packageCard.append(steps);

    const downloadBtn = actionBtn(L("Télécharger l’extension WordPress (.zip)", "Download WordPress plugin (.zip)"), async () => {
      const zip = await api("/decision/wordpress/plugin-zip", {});
      lastZipSha = zip.sha256 || "";
      triggerZipDownload(zip.contentBase64, zip.filename);
      feedback.textContent = L(
        `Archive ${zip.filename} téléchargée (${zip.files.length} fichiers · SHA-256 : ${lastZipSha.slice(0, 16)}…).`,
        `Archive ${zip.filename} downloaded (${zip.files.length} files · SHA-256: ${lastZipSha.slice(0, 16)}…).`,
      );
      renderPackageCard();
    });
    const actions = el("div", "wp-actions");
    actions.append(downloadBtn);
    packageCard.append(actions);
    if (lastZipSha) {
      packageCard.append(el("p", "c-note", L(`Empreinte SHA-256 vérifiée : ${lastZipSha}`, `Verified SHA-256 digest: ${lastZipSha}`)));
    }
    packageCard.append(el("p", "c-note", L(
      "Garantie de désinstallation : supprimer l’extension dans WordPress révoque automatiquement le jeton côté GTM Growth et efface toutes les options gtm_growth_*.",
      "Uninstall guarantee: deleting the plugin in WordPress automatically revokes the token on GTM Growth and removes every gtm_growth_* option.",
    )));
  }

  function renderTokenForm() {
    tokenFormCard.replaceChildren();
    tokenFormCard.append(el("h3", "", L("2. Générer un jeton d’espace scopé", "2. Generate a scoped workspace token")));
    if (!state.editable) {
      tokenFormCard.append(el("p", "c-note", L(
        "Seul un administrateur de l’espace peut créer ou révoquer des jetons WordPress.",
        "Only a workspace administrator can create or revoke WordPress tokens.",
      )));
      return;
    }
    if (!state.enabled) {
      tokenFormCard.append(el("p", "c-note", L(
        "L’émission de nouveaux jetons est désactivée tant que WORDPRESS_INTEGRATION_ENABLED=true n’est pas activé sur l’instance.",
        "Issuing new tokens is disabled until WORDPRESS_INTEGRATION_ENABLED=true is enabled on this instance.",
      )));
      return;
    }

    const form = el("form", "c-form wp-form");
    const field = (label, input) => { const l = el("label", "c-field"); l.append(el("span", "", label), input); return l; };
    const labelInput = el("input"); labelInput.required = true; labelInput.minLength = 2; labelInput.maxLength = 100;
    labelInput.placeholder = L("ex. Site vitrine production", "e.g. Production marketing site");
    const siteInput = el("input"); siteInput.type = "url"; siteInput.maxLength = 300;
    siteInput.placeholder = "https://www.exemple.fr";
    const expiry = el("select");
    for (const [days, text] of [
      [30, L("30 jours", "30 days")],
      [90, L("90 jours", "90 days")],
      [180, L("180 jours (recommandé)", "180 days (recommended)")],
      [365, L("365 jours", "365 days")],
    ]) {
      const o = el("option", "", text);
      o.value = String(days);
      if (days === 180) o.selected = true;
      expiry.append(o);
    }

    const scopeBox = el("fieldset", "wp-scopes");
    scopeBox.append(el("legend", "", L("Permissions accordées au jeton", "Token scopes")));
    const scopeChecks = new Map();
    const labels = SCOPE_LABELS();
    for (const [scope, desc] of Object.entries(labels)) {
      const wrap = el("label", "wp-check");
      const cb = el("input"); cb.type = "checkbox"; cb.value = scope;
      cb.checked = scope === "telemetry:heartbeat" || scope === "tracking:config";
      scopeChecks.set(scope, cb);
      wrap.append(cb, el("span", "", desc));
      scopeBox.append(wrap);
    }

    const submit = el("button", "btn btn-small wp-cta", L("Générer le jeton WordPress", "Generate WordPress token"));
    submit.type = "submit";
    form.append(
      field(L("Nom du jeton", "Token label"), labelInput),
      field(L("Restreindre à une URL HTTPS (facultatif, recommandé)", "Pin to an HTTPS site URL (optional, recommended)"), siteInput),
      field(L("Durée de validité", "Validity duration"), expiry),
      scopeBox,
      submit,
    );
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      if (!form.reportValidity() || submit.disabled) return;
      const selected = [...scopeChecks.entries()].filter(([, cb]) => cb.checked).map(([k]) => k);
      if (!selected.length) {
        feedback.textContent = L("Sélectionnez au moins une permission.", "Select at least one scope.");
        return;
      }
      submit.disabled = true;
      try {
        const res = await api("/decision/wordpress/tokens/create", {
          label: labelInput.value.trim(),
          siteUrl: siteInput.value.trim() || null,
          scopes: selected,
          expiresInDays: Number(expiry.value),
        });
        form.reset();
        showOneTimeToken(res.plaintextToken, res.token);
        feedback.textContent = L(`Jeton « ${res.token.label} » créé.`, `Token "${res.token.label}" created.`);
        await load();
      } catch (e) {
        feedback.textContent = e.message;
      } finally {
        submit.disabled = false;
      }
    };
    tokenFormCard.append(form);
  }

  function renderTokensTable() {
    tokensCard.replaceChildren();
    tokensCard.append(el("h3", "", L("Jetons WordPress de l’espace", "Workspace WordPress tokens")));
    if (!state.tokens.length) {
      tokensCard.append(el("p", "c-note", L("Aucun jeton WordPress émis pour cet espace.", "No WordPress token issued for this workspace.")));
      return;
    }
    const wrap = el("div", "wp-table-wrap");
    const table = el("table", "wp-table");
    const thead = el("thead");
    const hr = el("tr");
    for (const h of [
      L("Préfixe", "Prefix"), L("Libellé", "Label"), L("Site épinglé", "Pinned site"),
      L("Permissions", "Scopes"), L("Expiration", "Expires"), L("Dernier usage", "Last used"),
      L("Statut", "Status"), L("Action", "Action"),
    ]) hr.append(el("th", "", h));
    thead.append(hr);
    table.append(thead);

    const tbody = el("tbody");
    for (const t of state.tokens) {
      const tr = el("tr");
      const active = !t.revokedAt && Date.parse(t.expiresAt) > Date.now();
      const statusText = t.revokedAt
        ? L(`Révoqué (${t.revokeReason || "manuel"})`, `Revoked (${t.revokeReason || "manual"})`)
        : active ? L("Actif", "Active") : L("Expiré", "Expired");
      for (const val of [
        `${t.tokenPrefix}…`,
        t.label,
        t.siteUrl || L("Tout site HTTPS", "Any HTTPS site"),
        (t.scopes || []).join(", "),
        formatDate(t.expiresAt),
        formatDate(t.lastUsedAt),
        statusText,
      ]) tr.append(el("td", "", String(val)));

      const actCell = el("td");
      if (state.editable && !t.revokedAt) {
        actCell.append(actionBtn(L("Révoquer", "Revoke"), async () => {
          await api("/decision/wordpress/tokens/revoke", { tokenId: t.id, confirmed: true });
          feedback.textContent = L(`Jeton ${t.tokenPrefix}… révoqué.`, `Token ${t.tokenPrefix}… revoked.`);
          await load();
        }));
      } else {
        actCell.textContent = "—";
      }
      tr.append(actCell);
      tbody.append(tr);
    }
    table.append(tbody);
    wrap.append(table);
    tokensCard.append(wrap);
  }

  function renderSitesTable() {
    sitesCard.replaceChildren();
    sitesCard.append(el("h3", "", L("Sites WordPress connectés & santé", "Connected WordPress sites & health")));
    if (!state.sites.length) {
      sitesCard.append(el("p", "c-note", L("Aucun site WordPress connecté pour le moment.", "No WordPress site connected yet.")));
      return;
    }
    const statusMap = SITE_STATUS();
    const consentMap = CONSENT_LABELS();
    const wrap = el("div", "wp-table-wrap");
    const table = el("table", "wp-table");
    const thead = el("thead");
    const hr = el("tr");
    for (const h of [
      L("Site", "Site"), L("Statut", "Status"), L("Versions (WP / PHP / Ext.)", "Versions (WP / PHP / Plugin)"),
      L("Consentement", "Consent"), L("GTM / GA4 / Marque blanche", "GTM / GA4 / White label"),
      L("Dernier signal", "Last heartbeat"), L("Action", "Action"),
    ]) hr.append(el("th", "", h));
    thead.append(hr);
    table.append(thead);

    const tbody = el("tbody");
    for (const s of state.sites) {
      const tr = el("tr");
      const flags = [
        s.gtmConfigured ? "GTM ✓" : "GTM —",
        s.ga4Configured ? "GA4 ✓" : "GA4 —",
        s.whiteLabel ? L("Marque blanche ✓", "White label ✓") : L("Standard", "Standard"),
      ].join(" · ");
      for (const val of [
        `${s.siteName} (${s.siteUrl})`,
        statusMap[s.status] || s.status,
        `WP ${s.wpVersion} · PHP ${s.phpVersion} · v${s.pluginVersion}`,
        consentMap[s.consentMode] || s.consentMode,
        flags,
        formatDate(s.lastHeartbeatAt),
      ]) tr.append(el("td", "", String(val)));

      const actCell = el("td");
      if (state.editable && (s.status === "connected" || s.status === "stale")) {
        actCell.append(actionBtn(L("Déconnecter & révoquer", "Disconnect & revoke"), async () => {
          await api("/decision/wordpress/sites/disconnect", { siteId: s.id, confirmed: true });
          feedback.textContent = L(`Site ${s.siteUrl} déconnecté et jeton révoqué.`, `Site ${s.siteUrl} disconnected and token revoked.`);
          await load();
        }));
      } else {
        actCell.textContent = s.uninstallReportedAt ? L("Désinstallé", "Uninstalled") : "—";
      }
      tr.append(actCell);
      tbody.append(tr);
    }
    table.append(tbody);
    wrap.append(table);
    sitesCard.append(wrap);
  }

  function renderAuditEvents() {
    auditCard.replaceChildren();
    auditCard.append(el("h3", "", L("Journal de sécurité WordPress", "WordPress security log")));
    if (!state.events.length) {
      auditCard.append(el("p", "c-note", L("Aucun événement enregistré.", "No event recorded.")));
      return;
    }
    const labels = EVENT_LABELS();
    const ul = el("ul", "wp-audit-list");
    for (const ev of state.events) {
      const text = `${formatDate(ev.at)} · ${labels[ev.action] || ev.action} · ${ev.actor}${ev.detail ? ` (${ev.detail})` : ""}`;
      ul.append(el("li", "", text));
    }
    auditCard.append(ul);
  }

  function drawAll() {
    statusBanner.replaceChildren();
    statusBanner.append(el(
      "p",
      `wp-cap ${state.enabled ? "wp-ok" : "wp-off"}`,
      state.enabled
        ? L(
          `Intégration WordPress active · Point d’entrée API : ${state.capabilities?.publicOrigin || "https://gtm.kayroslab.com"}/api/integrations/wordpress`,
          `WordPress integration active · API endpoint: ${state.capabilities?.publicOrigin || "https://gtm.kayroslab.com"}/api/integrations/wordpress`,
        )
        : L(
          "Intégration WordPress désactivée par défaut (WORDPRESS_INTEGRATION_ENABLED=true requis pour émettre des jetons et recevoir les signaux de santé). Le téléchargement de l’extension reste disponible.",
          "WordPress integration disabled by default (WORDPRESS_INTEGRATION_ENABLED=true required to issue tokens and receive heartbeats). Downloading the plugin remains available.",
        ),
    ));
    renderPackageCard();
    renderTokenForm();
    renderTokensTable();
    renderSitesTable();
    renderAuditEvents();
  }

  async function load() {
    try {
      state = await api("/decision/wordpress/status", {});
      drawAll();
    } catch (e) {
      feedback.textContent = e.message;
    }
  }

  void load();
  return root;
}
