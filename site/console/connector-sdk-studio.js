/**
 * Connector SDK Studio (G09.01–G09.04)
 *
 * Exposes all four backend G09 slices cleanly in the console:
 * - G09.01: Connector contract declarations, disconnect plans & explicit quota verdicts.
 * - G09.02: Admin panels, freshness windows & connection health settings.
 * - G09.03: Provider-free zero-cost local import paths, parity audits & bounded local runs.
 * - G09.04: Sandbox/pilot acceptance evidence, 6 negative permission checks & coverage panels.
 *
 * Strict CSP: external stylesheet only, zero inline styles, zero innerHTML, safe textContent DOM.
 */
import { LANG } from "./i18n.js";

const ADAPTER_IDS = ["shopify", "prestashop", "woocommerce", "hubspot", "pipedrive"];
const WRITES_MODES = ["off", "draft"];
const DISCONNECT_BEHAVIORS = ["purge", "retain"];
const ACCEPTANCE_KINDS = ["authorized-sandbox", "consenting-pilot"];
const NEGATIVE_CHECKS = [
  "unqualified-import",
  "revoked-connection",
  "unknown-record-type",
  "over-budget-page",
  "future-dated-record",
  "external-write",
];

const TABS = [
  { id: "sdk", code: "G09.01", fr: "Contrats & Quotas SDK", en: "SDK Contracts & Quotas" },
  { id: "admin", code: "G09.02", fr: "Panneaux Admin & Fraîcheur", en: "Admin Panels & Freshness" },
  { id: "local", code: "G09.03", fr: "Import Local (Coût Zéro)", en: "Zero-Cost Local Import" },
  { id: "acceptance", code: "G09.04", fr: "Acceptation & Preuves", en: "Acceptance & Evidence" },
];

const COPY = {
  fr: {
    eyebrow: "SDK Connecteurs · G09",
    title: "Contrats SDK, quotas, import local et preuves d’acceptation",
    subtitle: "Déclarez les contrats de connecteurs dans leurs bornes, simulez les verdicts de quota explicites, pilotez la fraîcheur admin, utilisez l’import local sans fournisseur et consignez les preuves d’acceptation sandbox/pilote.",
    honestyTag: "Garde-fous explicites",
    honestyText: "Une déclaration est un contrat, jamais une connexion active : aucun secret n’est stocké ici, chaque quota produit un refus explicite (jamais de réduction silencieuse), l’import local est à coût zéro sans fournisseur, et les écritures externes restent désactivées par défaut.",
    readOnly: "Mode lecture seule : vous pouvez consulter les contrats, verdicts de quota, panneaux de fraîcheur, audits locaux et couvertures d’acceptation. Un rôle tenant-admin est requis pour créer, modifier, importer ou supprimer.",
    refresh: "Actualiser",
    loading: "Chargement du studio SDK Connecteurs…",
    tabListLabel: "Sections du studio SDK Connecteurs",
    kpiDecls: "Contrats SDK",
    kpiDeclsMeta: (off) => `${off} en écritures désactivées (off)`,
    kpiPanels: "Panneaux Admin",
    kpiPanelsMeta: (s) => `${s} réglage(s) de fraîcheur`,
    kpiLocal: "Parité Import Local",
    kpiLocalMeta: (cov, tot, runs) => `${cov}/${tot} couvert(s) · ${runs} import(s) · coût 0`,
    kpiAccept: "Acceptation G09.04",
    kpiAcceptMeta: (acc, tot, pend) => `${acc}/${tot} accepté(s) · ${pend} en attente`,
    // G09.01
    declsTitle: "Déclarations de contrats connecteurs",
    addDecl: "Déclarer un contrat SDK",
    saveDecl: "Enregistrer le contrat",
    inspectContract: "Inspecter contrat & déconnexion",
    deleteBtn: "Supprimer",
    noDecls: "Aucune déclaration de contrat SDK enregistrée.",
    contractTitle: "Contrat résolu & plan de déconnexion",
    quotaTitle: "Simulateur de verdict de quota",
    checkQuotaBtn: "Vérifier le quota",
    quotaAllowed: "AUTORISÉ — dans les limites déclarées",
    quotaRefused: "REFUSÉ — dépassement explicite",
    fieldId: "Identifiant (ID)",
    fieldAdapterId: "Adaptateur",
    fieldLabel: "Libellé",
    fieldWrites: "Écritures externes",
    fieldReadOps: "Opérations lecture (virgules)",
    fieldWriteOps: "Opérations écriture (virgules, vide si off)",
    fieldScopes: "Scopes autorisés (virgules)",
    fieldMapping: "Mapping JSON (type → événement)",
    fieldPageSize: "Taille de page",
    fieldMaxRun: "Max appels / run",
    fieldMaxDay: "Max appels / jour",
    fieldMaxCost: "Max unités coût / mois",
    fieldMaxRetries: "Max retries",
    fieldRetention: "Rétention (jours)",
    fieldDisconnect: "Comportement à la déconnexion",
    fieldNote: "Note (optionnelle)",
    fieldDeclId: "Contrat déclaré",
    fieldCallsToday: "Appels déjà effectués aujourd’hui",
    fieldCostMonth: "Unités coût ce mois",
    fieldReqCalls: "Appels demandés",
    // G09.02
    adminPanelsTitle: "Panneaux d’état & fraîcheur par connecteur",
    settingsTitle: "Réglages de fraîcheur admin",
    addSettings: "Déclarer une fenêtre de fraîcheur",
    saveSettings: "Enregistrer le réglage",
    fieldFreshness: "Fraîcheur maximale (jours)",
    noPanels: "Aucun panneau admin (déclarez d’abord un contrat G09.01).",
    noSettings: "Aucun réglage de fraîcheur déclaré.",
    // G09.03
    localPathsTitle: "Chemins d’import local sans fournisseur (coût 0)",
    localAuditTitle: "Audit de parité locale vs connecteurs SDK",
    localRunsTitle: "Exécutions d’import local",
    addLocalRun: "Lancer un import local borné",
    runLocalBtn: "Importer localement (coût 0)",
    fieldSourceId: "Source autorisée (canal compatible)",
    fieldRecordsJson: "Enregistrements JSON (tableau)",
    noAudit: "Aucun contrat SDK à auditer pour la parité locale.",
    noRuns: "Aucune exécution d’import local enregistrée.",
    parityOk: "Parité complète · coût 0",
    parityPartial: "Couverture partielle",
    // G09.04
    acceptPanelsTitle: "Couverture d’acceptation par adaptateur",
    acceptListTitle: "Preuves d’acceptation enregistrées",
    addAccept: "Consigner une preuve d’acceptation",
    saveAccept: "Enregistrer l’acceptation",
    acceptHint: "Exige une qualification G05.03 préalable (`qualified`), une fixture mappée et les 6 contrôles négatifs enregistrés en refus (`refused`).",
    fieldAcceptKind: "Type de validation",
    fieldEvidence: "Preuve écrite (sandbox / pilote)",
    fieldFixtureJson: "Fixture JSON (tableau d’enregistrements)",
    noAccepts: "Aucune preuve d’acceptation enregistrée.",
    writesOffBadge: "Écritures externes : OFF",
    savedOk: (msg) => msg || "Enregistré.",
    deletedOk: (id) => `Supprimé : ${id}.`,
    loadError: (msg) => `Impossible de charger le studio SDK Connecteurs : ${msg}`,
    actionError: (msg) => `Erreur : ${msg}`,
    invalidJson: "JSON invalide dans le champ saisi.",
  },
  en: {
    eyebrow: "Connector SDK · G09",
    title: "SDK contracts, quotas, local import and acceptance evidence",
    subtitle: "Declare bounded connector contracts, simulate explicit quota verdicts, configure admin freshness panels, run provider-free zero-cost local imports, and record sandbox/pilot acceptance evidence.",
    honestyTag: "Explicit guardrails",
    honestyText: "A declaration is a contract, never a live connection: no credential is stored here, every quota check returns an explicit refusal (never a silent clamp), local import is zero-cost without any provider, and external writes stay off by default.",
    readOnly: "Read-only mode: you can inspect contracts, quota verdicts, freshness panels, local parity audits, and acceptance coverage. A tenant-admin role is required to create, update, import, or delete.",
    refresh: "Refresh",
    loading: "Loading Connector SDK Studio…",
    tabListLabel: "Connector SDK studio sections",
    kpiDecls: "SDK Contracts",
    kpiDeclsMeta: (off) => `${off} with external writes off`,
    kpiPanels: "Admin Panels",
    kpiPanelsMeta: (s) => `${s} freshness setting(s)`,
    kpiLocal: "Local Import Parity",
    kpiLocalMeta: (cov, tot, runs) => `${cov}/${tot} covered · ${runs} run(s) · cost 0`,
    kpiAccept: "G09.04 Acceptance",
    kpiAcceptMeta: (acc, tot, pend) => `${acc}/${tot} accepted · ${pend} pending`,
    // G09.01
    declsTitle: "Declared connector contracts",
    addDecl: "Declare an SDK contract",
    saveDecl: "Save contract",
    inspectContract: "Inspect contract & disconnect",
    deleteBtn: "Delete",
    noDecls: "No connector SDK contract declared yet.",
    contractTitle: "Resolved contract & disconnect plan",
    quotaTitle: "Quota verdict simulator",
    checkQuotaBtn: "Check quota",
    quotaAllowed: "ALLOWED — within declared limits",
    quotaRefused: "REFUSED — explicit quota breach",
    fieldId: "Identifier (ID)",
    fieldAdapterId: "Adapter",
    fieldLabel: "Label",
    fieldWrites: "External writes",
    fieldReadOps: "Read operations (comma-separated)",
    fieldWriteOps: "Write operations (comma-separated, empty if off)",
    fieldScopes: "Allowed scopes (comma-separated)",
    fieldMapping: "Mapping JSON (record type → event kind)",
    fieldPageSize: "Page size",
    fieldMaxRun: "Max calls / run",
    fieldMaxDay: "Max calls / day",
    fieldMaxCost: "Max cost units / month",
    fieldMaxRetries: "Max retries",
    fieldRetention: "Retention (days)",
    fieldDisconnect: "Disconnect behavior",
    fieldNote: "Note (optional)",
    fieldDeclId: "Declared contract",
    fieldCallsToday: "Calls already made today",
    fieldCostMonth: "Cost units this month",
    fieldReqCalls: "Requested calls",
    // G09.02
    adminPanelsTitle: "Connector status & freshness panels",
    settingsTitle: "Admin freshness settings",
    addSettings: "Declare a freshness window",
    saveSettings: "Save setting",
    fieldFreshness: "Max freshness (days)",
    noPanels: "No admin panel yet (declare a G09.01 contract first).",
    noSettings: "No freshness setting declared yet.",
    // G09.03
    localPathsTitle: "Provider-free local import paths (cost 0)",
    localAuditTitle: "Local parity audit vs SDK contracts",
    localRunsTitle: "Local import runs",
    addLocalRun: "Run bounded local import",
    runLocalBtn: "Run local import (cost 0)",
    fieldSourceId: "Authorized source (matching channel)",
    fieldRecordsJson: "Records JSON (array)",
    noAudit: "No SDK contract to audit for local parity yet.",
    noRuns: "No local import run recorded yet.",
    parityOk: "Full parity · cost 0",
    parityPartial: "Partial coverage",
    // G09.04
    acceptPanelsTitle: "Acceptance coverage per adapter",
    acceptListTitle: "Recorded acceptance evidence",
    addAccept: "Record acceptance evidence",
    saveAccept: "Save acceptance",
    acceptHint: "Requires prior G05.03 qualification (`qualified`), a mapped fixture, and all 6 negative checks recorded as `refused`.",
    fieldAcceptKind: "Validation kind",
    fieldEvidence: "Written evidence (sandbox / pilot)",
    fieldFixtureJson: "Fixture JSON (array of records)",
    noAccepts: "No acceptance evidence recorded yet.",
    writesOffBadge: "External writes: OFF",
    savedOk: (msg) => msg || "Saved.",
    deletedOk: (id) => `Deleted: ${id}.`,
    loadError: (msg) => `Could not load Connector SDK Studio: ${msg}`,
    actionError: (msg) => `Error: ${msg}`,
    invalidJson: "Invalid JSON in input field.",
  },
};

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "hidden") node.hidden = Boolean(v);
    else if (k === "disabled") node.disabled = Boolean(v);
    else if (k === "required") node.required = Boolean(v);
    else if (k === "selected") node.selected = Boolean(v);
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, String(v));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(typeof child === "string" || typeof child === "number" ? document.createTextNode(String(child)) : child);
  }
  return node;
}

function appendAll(parent, nodes) {
  parent.append(...nodes.filter(Boolean));
}

function makeField(id, labelText, inputEl, full = false, hint = null) {
  inputEl.id = id;
  return el(
    "div",
    { class: full ? "csdk-field is-full" : "csdk-field" },
    el("label", { for: id }, labelText),
    inputEl,
    hint ? el("p", { class: "csdk-hint" }, hint) : null,
  );
}

function splitCsv(value) {
  return String(value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function renderConnectorSdkStudio({ api, state, lang = LANG, initialTab = "sdk" }) {
  const l = lang === "en" ? "en" : "fr";
  const t = COPY[l];
  const isAdmin = state?.me?.role === "tenant-admin";

  const root = el("section", { class: "csdk-studio", "aria-label": t.title });
  const statusBar = el("div", { class: "csdk-status", role: "status", "aria-live": "polite", hidden: true });

  const ui = {
    activeTab: TABS.some((x) => x.id === initialTab) ? initialTab : "sdk",
    // G09.01
    declarations: [],
    inspectedContract: null,
    inspectedDisconnect: null,
    quotaVerdict: null,
    // G09.02
    settings: [],
    adminPanels: [],
    // G09.03
    localPaths: [],
    localAudits: [],
    localCoverage: { audited: 0, covered: 0, missingLocalPath: [] },
    localRuns: [],
    sources: [],
    // G09.04
    acceptances: [],
    acceptancePanels: [],
    acceptanceCoverage: { adapters: 5, accepted: 0, qualifiedPending: 0, unqualified: [], externalWritesOff: true },
  };

  function setStatus(message, tone = "info") {
    statusBar.textContent = message;
    statusBar.className = `csdk-status${tone === "ok" ? " is-ok" : tone === "err" ? " is-err" : ""}`;
    statusBar.hidden = !message;
  }

  async function loadAll() {
    const [
      declRes,
      setRes, admPanRes,
      pathRes, auditRes, runRes, srcRes,
      accRes, accPanRes,
    ] = await Promise.all([
      api("/connector-sdk/declaration-list", {}),
      api("/connector-admin/settings-list", {}),
      api("/connector-admin/panels", {}),
      api("/connector-local/paths", {}),
      api("/connector-local/audit", {}),
      api("/connector-local/run-list", {}),
      api("/journey-events/source-list", {}).catch(() => ({ sources: [] })),
      api("/connector-acceptance/list", {}),
      api("/connector-acceptance/panels", {}),
    ]);

    ui.declarations = Array.isArray(declRes?.declarations) ? declRes.declarations : [];
    ui.settings = Array.isArray(setRes?.settings) ? setRes.settings : [];
    ui.adminPanels = Array.isArray(admPanRes?.panels) ? admPanRes.panels : [];
    ui.localPaths = Array.isArray(pathRes?.paths) ? pathRes.paths : [];
    ui.localAudits = Array.isArray(auditRes?.audits) ? auditRes.audits : [];
    ui.localCoverage = auditRes?.coverage || { audited: ui.localAudits.length, covered: 0, missingLocalPath: [] };
    ui.localRuns = Array.isArray(runRes?.runs) ? runRes.runs : [];
    ui.sources = Array.isArray(srcRes?.sources) ? srcRes.sources : [];
    ui.acceptances = Array.isArray(accRes?.acceptances) ? accRes.acceptances : [];
    ui.acceptancePanels = Array.isArray(accPanRes?.panels) ? accPanRes.panels : [];
    ui.acceptanceCoverage = accPanRes?.coverage || { adapters: 5, accepted: ui.acceptances.length, qualifiedPending: 0, unqualified: [], externalWritesOff: true };
  }

  // ---------- G09.01: Contracts & Quotas ----------
  function renderSdkTab() {
    const declsCard = el(
      "section",
      { class: "csdk-card" },
      el("div", { class: "csdk-card-head" }, el("h3", { class: "csdk-card-title" }, t.declsTitle), el("span", { class: "csdk-slice-tag" }, "G09.01")),
    );

    if (ui.declarations.length === 0) {
      declsCard.append(el("p", { class: "csdk-empty" }, t.noDecls));
    } else {
      const list = el("div", { class: "csdk-records" });
      for (const d of ui.declarations) {
        const rec = el(
          "article",
          { class: "csdk-record" },
          el(
            "div",
            { class: "csdk-record-head" },
            el("span", { class: "csdk-record-title" }, `${d.label} (${d.id})`),
            el(
              "div",
              { class: "csdk-meta-row" },
              el("span", { class: "csdk-badge csdk-badge-info" }, d.adapterId),
              el("span", { class: d.writes === "off" ? "csdk-badge csdk-badge-ok" : "csdk-badge csdk-badge-warn" }, `writes: ${d.writes}`),
            ),
          ),
          el(
            "div",
            { class: "csdk-meta-row" },
            el("span", {}, `pageSize: ${d.pageSize}`),
            el("span", {}, `max/run: ${d.maxCallsPerRun}`),
            el("span", {}, `max/day: ${d.maxCallsPerDay}`),
            el("span", {}, `cost/mo: ${d.maxCostUnitsPerMonth}`),
            el("span", {}, `disconnect: ${d.disconnectBehavior}`),
          ),
          el(
            "div",
            { class: "csdk-btn-row" },
            el(
              "button",
              {
                type: "button",
                class: "csdk-btn-secondary",
                onClick: async () => {
                  try {
                    const res = await api("/connector-sdk/contract", { id: d.id });
                    ui.inspectedContract = res?.contract || null;
                    ui.inspectedDisconnect = res?.disconnectPlan || null;
                    setStatus(t.savedOk(res?.note), "ok");
                    draw();
                  } catch (err) {
                    setStatus(t.actionError(err?.message || String(err)), "err");
                  }
                },
              },
              t.inspectContract,
            ),
            isAdmin
              ? el(
                  "button",
                  {
                    type: "button",
                    class: "csdk-btn-danger",
                    onClick: async () => {
                      try {
                        await api("/connector-sdk/declaration-delete", { id: d.id });
                        await loadAll();
                        setStatus(t.deletedOk(d.id), "ok");
                        draw();
                      } catch (err) {
                        setStatus(t.actionError(err?.message || String(err)), "err");
                      }
                    },
                  },
                  t.deleteBtn,
                )
              : null,
          ),
        );
        list.append(rec);
      }
      declsCard.append(list);
    }

    if (isAdmin) {
      const idIn = el("input", { type: "text", required: true, placeholder: "decl-shopify-eu" });
      const adapIn = el("select", { required: true }, ...ADAPTER_IDS.map((a, idx) => el("option", { value: a, selected: idx === 0 }, a)));
      const lblIn = el("input", { type: "text", required: true, placeholder: "Shopify EU Read-Only" });
      const writesIn = el("select", { required: true }, ...WRITES_MODES.map((w, idx) => el("option", { value: w, selected: idx === 0 }, w)));
      const readIn = el("input", { type: "text", required: true, value: "orders" });
      const writeIn = el("input", { type: "text", placeholder: "" });
      const scopeIn = el("input", { type: "text", required: true, value: "read_orders" });
      const mapIn = el("textarea", { required: true }, '{"order":"purchase"}');
      const pageIn = el("input", { type: "number", min: "1", step: "1", value: "50", required: true });
      const runIn = el("input", { type: "number", min: "1", step: "1", value: "10", required: true });
      const dayIn = el("input", { type: "number", min: "1", step: "1", value: "100", required: true });
      const costIn = el("input", { type: "number", min: "0", step: "1", value: "0", required: true });
      const retIn = el("input", { type: "number", min: "0", step: "1", value: "2", required: true });
      const retentionIn = el("input", { type: "number", min: "1", step: "1", value: "90", required: true });
      const discIn = el("select", { required: true }, ...DISCONNECT_BEHAVIORS.map((b, idx) => el("option", { value: b, selected: idx === 0 }, b)));
      const noteIn = el("input", { type: "text" });

      declsCard.append(
        el(
          "form",
          {
            class: "csdk-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              let mapping;
              try {
                mapping = JSON.parse(mapIn.value);
              } catch {
                setStatus(t.invalidJson, "err");
                return;
              }
              try {
                const res = await api("/connector-sdk/declaration-save", {
                  id: idIn.value.trim(),
                  adapterId: adapIn.value,
                  label: lblIn.value.trim(),
                  writes: writesIn.value,
                  readOperations: splitCsv(readIn.value),
                  writeOperations: splitCsv(writeIn.value),
                  scopes: splitCsv(scopeIn.value),
                  mapping,
                  pageSize: Number(pageIn.value),
                  maxCallsPerRun: Number(runIn.value),
                  maxCallsPerDay: Number(dayIn.value),
                  maxCostUnitsPerMonth: Number(costIn.value),
                  maxRetries: Number(retIn.value),
                  idempotencyKey: "adapter:externalId",
                  credentialHandling: "operatorRef",
                  retentionDays: Number(retentionIn.value),
                  disconnectBehavior: discIn.value,
                  ...(noteIn.value.trim() ? { note: noteIn.value.trim() } : {}),
                });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.addDecl),
          el(
            "div",
            { class: "csdk-form-grid" },
            makeField("csdk-d-id", t.fieldId, idIn),
            makeField("csdk-d-ad", t.fieldAdapterId, adapIn),
            makeField("csdk-d-lbl", t.fieldLabel, lblIn),
            makeField("csdk-d-wr", t.fieldWrites, writesIn),
            makeField("csdk-d-ro", t.fieldReadOps, readIn),
            makeField("csdk-d-wo", t.fieldWriteOps, writeIn),
            makeField("csdk-d-sc", t.fieldScopes, scopeIn, true),
            makeField("csdk-d-mp", t.fieldMapping, mapIn, true),
            makeField("csdk-d-ps", t.fieldPageSize, pageIn),
            makeField("csdk-d-mr", t.fieldMaxRun, runIn),
            makeField("csdk-d-md", t.fieldMaxDay, dayIn),
            makeField("csdk-d-mc", t.fieldMaxCost, costIn),
            makeField("csdk-d-rt", t.fieldMaxRetries, retIn),
            makeField("csdk-d-ret", t.fieldRetention, retentionIn),
            makeField("csdk-d-dc", t.fieldDisconnect, discIn),
            makeField("csdk-d-nt", t.fieldNote, noteIn),
          ),
          el("div", { class: "csdk-btn-row" }, el("button", { type: "submit", class: "csdk-btn-primary" }, t.saveDecl)),
        ),
      );
    }

    const inspectCard = el(
      "section",
      { class: "csdk-card" },
      el("div", { class: "csdk-card-head" }, el("h3", { class: "csdk-card-title" }, lang === "fr" ? "Inspection de contrat & simulateur de quota" : "Contract inspection & quota simulator"), el("span", { class: "csdk-slice-tag" }, "G09.01")),
    );

    if (ui.inspectedContract) {
      const c = ui.inspectedContract;
      inspectCard.append(
        el(
          "div",
          { class: "csdk-result-box" },
          el("div", { class: "csdk-record-head" }, el("strong", {}, `${c.label} (${c.declarationId})`), el("span", { class: "csdk-badge csdk-badge-info" }, `${c.kind} · ${c.pagination}`)),
          el("div", { class: "csdk-meta-row" }, el("span", {}, `scopes: ${(c.scopes || []).join(", ")}`), el("span", {}, `reads: ${(c.readOperations || []).join(", ")}`), el("span", {}, `writes: ${c.writes}`)),
          ui.inspectedDisconnect
            ? el("div", { class: "csdk-meta-row" }, el("strong", {}, `disconnect (${ui.inspectedDisconnect.behavior}):`), el("span", {}, (ui.inspectedDisconnect.actions || []).join(" · ")))
            : null,
        ),
      );
    }

    if (ui.declarations.length > 0) {
      const qDecl = el("select", { required: true }, ...ui.declarations.map((d, idx) => el("option", { value: d.id, selected: idx === 0 }, `${d.label} (${d.id})`)));
      const qToday = el("input", { type: "number", min: "0", step: "1", value: "10", required: true });
      const qCost = el("input", { type: "number", min: "0", step: "1", value: "0", required: true });
      const qReq = el("input", { type: "number", min: "1", step: "1", value: "5", required: true });

      inspectCard.append(
        el(
          "form",
          {
            class: "csdk-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              try {
                const res = await api("/connector-sdk/quota-check", {
                  id: qDecl.value,
                  callsToday: Number(qToday.value),
                  costUnitsThisMonth: Number(qCost.value),
                  requestedCalls: Number(qReq.value),
                });
                ui.quotaVerdict = res?.verdict || null;
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.quotaTitle),
          el("div", { class: "csdk-form-grid" }, makeField("csdk-q-id", t.fieldDeclId, qDecl, true), makeField("csdk-q-td", t.fieldCallsToday, qToday), makeField("csdk-q-cs", t.fieldCostMonth, qCost), makeField("csdk-q-rq", t.fieldReqCalls, qReq)),
          el("div", { class: "csdk-btn-row" }, el("button", { type: "submit", class: "csdk-btn-primary" }, t.checkQuotaBtn)),
        ),
      );
    }

    if (ui.quotaVerdict) {
      const v = ui.quotaVerdict;
      inspectCard.append(
        el(
          "div",
          { class: "csdk-result-box" },
          el("div", { class: "csdk-record-head" }, el("strong", {}, t.quotaTitle), el("span", { class: v.allowed ? "csdk-badge csdk-badge-ok" : "csdk-badge csdk-badge-err" }, v.allowed ? t.quotaAllowed : t.quotaRefused)),
          v.refusals?.length ? el("div", { class: "csdk-meta-row" }, el("span", {}, v.refusals.join(" · "))) : null,
        ),
      );
    }

    return el("div", { class: "csdk-panel" }, el("div", { class: "csdk-grid-2" }, declsCard, inspectCard));
  }

  // ---------- G09.02: Admin Panels & Freshness ----------
  function renderAdminTab() {
    const panelsCard = el(
      "section",
      { class: "csdk-card" },
      el("div", { class: "csdk-card-head" }, el("h3", { class: "csdk-card-title" }, t.adminPanelsTitle), el("span", { class: "csdk-slice-tag" }, "G09.02")),
    );

    if (ui.adminPanels.length === 0) {
      panelsCard.append(el("p", { class: "csdk-empty" }, t.noPanels));
    } else {
      const list = el("div", { class: "csdk-records" });
      for (const pan of ui.adminPanels) {
        const freshCls = pan.freshness?.status === "fresh" ? "csdk-badge csdk-badge-ok" : pan.freshness?.status === "stale" ? "csdk-badge csdk-badge-warn" : "csdk-badge csdk-badge-neutral";
        list.append(
          el(
            "article",
            { class: "csdk-record" },
            el("div", { class: "csdk-record-head" }, el("span", { class: "csdk-record-title" }, `${pan.label} (${pan.declarationId})`), el("span", { class: freshCls }, pan.freshness?.status || "unknown")),
            el(
              "div",
              { class: "csdk-meta-row" },
              el("span", {}, `adapter: ${pan.adapterId}`),
              el("span", {}, `writes: ${pan.writes}`),
              el("span", {}, `connections: ${(pan.connections || []).length}`),
              pan.freshness?.freshnessDays != null ? el("span", {}, `window: ${pan.freshness.freshnessDays}d`) : null,
            ),
          ),
        );
      }
      panelsCard.append(list);
    }

    const settingsCard = el(
      "section",
      { class: "csdk-card" },
      el("div", { class: "csdk-card-head" }, el("h3", { class: "csdk-card-title" }, t.settingsTitle), el("span", { class: "csdk-slice-tag" }, "G09.02")),
    );

    if (ui.settings.length === 0) {
      settingsCard.append(el("p", { class: "csdk-empty" }, t.noSettings));
    } else {
      const list = el("div", { class: "csdk-records" });
      for (const s of ui.settings) {
        const rec = el(
          "article",
          { class: "csdk-record" },
          el("div", { class: "csdk-record-head" }, el("span", { class: "csdk-record-title" }, `${s.id} · ${s.declarationId}`), el("span", { class: "csdk-badge csdk-badge-info" }, `${s.freshnessDays}d`)),
          s.note ? el("div", { class: "csdk-meta-row" }, el("span", {}, s.note)) : null,
        );
        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "csdk-btn-row" },
              el(
                "button",
                {
                  type: "button",
                  class: "csdk-btn-danger",
                  onClick: async () => {
                    try {
                      await api("/connector-admin/settings-delete", { id: s.id });
                      await loadAll();
                      setStatus(t.deletedOk(s.id), "ok");
                      draw();
                    } catch (err) {
                      setStatus(t.actionError(err?.message || String(err)), "err");
                    }
                  },
                },
                t.deleteBtn,
              ),
            ),
          );
        }
        list.append(rec);
      }
      settingsCard.append(list);
    }

    if (isAdmin && ui.declarations.length > 0) {
      const sId = el("input", { type: "text", required: true, placeholder: "set-shopify-fresh" });
      const sDecl = el("select", { required: true }, ...ui.declarations.map((d, idx) => el("option", { value: d.id, selected: idx === 0 }, `${d.label} (${d.id})`)));
      const sDays = el("input", { type: "number", min: "1", max: "365", step: "1", value: "7", required: true });
      const sNote = el("input", { type: "text" });
      settingsCard.append(
        el(
          "form",
          {
            class: "csdk-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              try {
                const res = await api("/connector-admin/settings-save", {
                  id: sId.value.trim(),
                  declarationId: sDecl.value,
                  freshnessDays: Number(sDays.value),
                  ...(sNote.value.trim() ? { note: sNote.value.trim() } : {}),
                });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.addSettings),
          el("div", { class: "csdk-form-grid" }, makeField("csdk-s-id", t.fieldId, sId), makeField("csdk-s-dl", t.fieldDeclId, sDecl), makeField("csdk-s-dy", t.fieldFreshness, sDays), makeField("csdk-s-nt", t.fieldNote, sNote)),
          el("div", { class: "csdk-btn-row" }, el("button", { type: "submit", class: "csdk-btn-primary" }, t.saveSettings)),
        ),
      );
    }

    return el("div", { class: "csdk-panel" }, el("div", { class: "csdk-grid-2" }, panelsCard, settingsCard));
  }

  // ---------- G09.03: Zero-Cost Local Import ----------
  function renderLocalTab() {
    const pathsCard = el(
      "section",
      { class: "csdk-card" },
      el("div", { class: "csdk-card-head" }, el("h3", { class: "csdk-card-title" }, t.localPathsTitle), el("span", { class: "csdk-slice-tag" }, "G09.03")),
    );

    const pList = el("div", { class: "csdk-records" });
    for (const lp of ui.localPaths) {
      pList.append(
        el(
          "article",
          { class: "csdk-record" },
          el("div", { class: "csdk-record-head" }, el("span", { class: "csdk-record-title" }, `${lp.label} (${lp.adapterId})`), el("span", { class: "csdk-badge csdk-badge-ok" }, `cost: ${lp.costUnits} · no provider`)),
          el("div", { class: "csdk-meta-row" }, el("span", {}, `channel: ${lp.sourceChannel}`), el("span", {}, `maxRecords: ${lp.maxRecordsPerRun}`), el("span", {}, `kinds: ${Object.keys(lp.recordKinds || {}).join(", ")}`)),
        ),
      );
    }
    pathsCard.append(pList);

    const auditCard = el(
      "section",
      { class: "csdk-card" },
      el("div", { class: "csdk-card-head" }, el("h3", { class: "csdk-card-title" }, `${t.localAuditTitle} & ${t.localRunsTitle}`), el("span", { class: "csdk-slice-tag" }, "G09.03")),
    );

    if (ui.localAudits.length === 0) {
      auditCard.append(el("p", { class: "csdk-empty" }, t.noAudit));
    } else {
      const aList = el("div", { class: "csdk-records" });
      for (const au of ui.localAudits) {
        aList.append(
          el(
            "article",
            { class: "csdk-record" },
            el("div", { class: "csdk-record-head" }, el("span", { class: "csdk-record-title" }, `${au.label} (${au.declarationId})`), el("span", { class: au.parity ? "csdk-badge csdk-badge-ok" : "csdk-badge csdk-badge-warn" }, au.parity ? t.parityOk : t.parityPartial)),
            el("div", { class: "csdk-meta-row" }, el("span", {}, `covered: ${(au.coveredKinds || []).join(", ") || "—"}`), el("span", {}, `connectorCost: ${au.connectorCostUnitsPerMonth} → localCost: ${au.localCostUnitsPerMonth}`)),
          ),
        );
      }
      auditCard.append(aList);
    }

    if (ui.localRuns.length === 0) {
      auditCard.append(el("p", { class: "csdk-empty" }, t.noRuns));
    } else {
      const rList = el("div", { class: "csdk-records" });
      for (const r of ui.localRuns) {
        const rec = el(
          "article",
          { class: "csdk-record" },
          el("div", { class: "csdk-record-head" }, el("span", { class: "csdk-record-title" }, `${r.id} · ${r.adapterId} → ${r.sourceId}`), el("span", { class: "csdk-badge csdk-badge-ok" }, `${r.mapped?.length ?? 0} mapped · ${r.duplicates?.length ?? 0} dup`)),
          el("div", { class: "csdk-meta-row" }, el("span", {}, `cost: ${r.costUnits}`), el("span", {}, `${r.importedBy || "—"} · ${r.importedAt || "—"}`)),
        );
        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "csdk-btn-row" },
              el(
                "button",
                {
                  type: "button",
                  class: "csdk-btn-danger",
                  onClick: async () => {
                    try {
                      await api("/connector-local/run-delete", { id: r.id });
                      await loadAll();
                      setStatus(t.deletedOk(r.id), "ok");
                      draw();
                    } catch (err) {
                      setStatus(t.actionError(err?.message || String(err)), "err");
                    }
                  },
                },
                t.deleteBtn,
              ),
            ),
          );
        }
        rList.append(rec);
      }
      auditCard.append(rList);
    }

    if (isAdmin && ui.sources.length > 0) {
      const lrId = el("input", { type: "text", required: true, placeholder: "local-run-01" });
      const lrAd = el("select", { required: true }, ...ADAPTER_IDS.map((a, idx) => el("option", { value: a, selected: idx === 0 }, a)));
      const lrSrc = el("select", { required: true }, ...ui.sources.map((s, idx) => el("option", { value: s.id, selected: idx === 0 }, `${s.label} (${s.channel})`)));
      const lrRecs = el("textarea", { required: true }, '[{"externalId":"ord-1","type":"order","occurredAt":"2026-12-10T10:00:00Z","consentRef":"cmp-1"}]');
      auditCard.append(
        el(
          "form",
          {
            class: "csdk-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              let records;
              try {
                records = JSON.parse(lrRecs.value);
                if (!Array.isArray(records)) throw new Error("not array");
              } catch {
                setStatus(t.invalidJson, "err");
                return;
              }
              try {
                const res = await api("/connector-local/import-run", {
                  id: lrId.value.trim(),
                  adapterId: lrAd.value,
                  sourceId: lrSrc.value,
                  records,
                });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.addLocalRun),
          el("div", { class: "csdk-form-grid" }, makeField("csdk-lr-id", t.fieldId, lrId), makeField("csdk-lr-ad", t.fieldAdapterId, lrAd), makeField("csdk-lr-sr", t.fieldSourceId, lrSrc, true), makeField("csdk-lr-rc", t.fieldRecordsJson, lrRecs, true)),
          el("div", { class: "csdk-btn-row" }, el("button", { type: "submit", class: "csdk-btn-primary" }, t.runLocalBtn)),
        ),
      );
    }

    return el("div", { class: "csdk-panel" }, el("div", { class: "csdk-grid-2" }, pathsCard, auditCard));
  }

  // ---------- G09.04: Acceptance & Negative Checks ----------
  function renderAcceptanceTab() {
    const panelsCard = el(
      "section",
      { class: "csdk-card" },
      el(
        "div",
        { class: "csdk-card-head" },
        el("h3", { class: "csdk-card-title" }, t.acceptPanelsTitle),
        el("span", { class: "csdk-badge csdk-badge-ok" }, t.writesOffBadge),
      ),
    );

    const pList = el("div", { class: "csdk-records" });
    for (const p of ui.acceptancePanels) {
      const cls = p.accepted ? "csdk-badge csdk-badge-ok" : p.qualification?.status === "qualified" ? "csdk-badge csdk-badge-warn" : "csdk-badge csdk-badge-neutral";
      const statusText = p.accepted ? `accepted (${p.kind})` : p.qualification?.status || "unqualified";
      pList.append(
        el(
          "article",
          { class: "csdk-record" },
          el("div", { class: "csdk-record-head" }, el("span", { class: "csdk-record-title" }, `${p.adapterLabel || p.adapterId} (${p.adapterId})`), el("span", { class: cls }, statusText)),
          p.evidence ? el("div", { class: "csdk-meta-row" }, el("span", {}, p.evidence)) : null,
        ),
      );
    }
    panelsCard.append(pList);

    const listCard = el(
      "section",
      { class: "csdk-card" },
      el("div", { class: "csdk-card-head" }, el("h3", { class: "csdk-card-title" }, t.acceptListTitle), el("span", { class: "csdk-slice-tag" }, "G09.04")),
      el("p", { class: "csdk-hint" }, t.acceptHint),
    );

    if (ui.acceptances.length === 0) {
      listCard.append(el("p", { class: "csdk-empty" }, t.noAccepts));
    } else {
      const aList = el("div", { class: "csdk-records" });
      for (const acc of ui.acceptances) {
        const rec = el(
          "article",
          { class: "csdk-record" },
          el("div", { class: "csdk-record-head" }, el("span", { class: "csdk-record-title" }, `${acc.id} · ${acc.adapterId}`), el("span", { class: "csdk-badge csdk-badge-ok" }, `${acc.kind} · writes: ${acc.writes}`)),
          el("div", { class: "csdk-meta-row" }, el("span", {}, acc.evidence)),
          el("div", { class: "csdk-checks" }, ...(acc.negativeChecks || []).map((nc) => el("span", { class: "csdk-badge csdk-badge-info" }, `${nc.check}: ${nc.verdict}`))),
        );
        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "csdk-btn-row" },
              el(
                "button",
                {
                  type: "button",
                  class: "csdk-btn-danger",
                  onClick: async () => {
                    try {
                      await api("/connector-acceptance/delete", { id: acc.id });
                      await loadAll();
                      setStatus(t.deletedOk(acc.id), "ok");
                      draw();
                    } catch (err) {
                      setStatus(t.actionError(err?.message || String(err)), "err");
                    }
                  },
                },
                t.deleteBtn,
              ),
            ),
          );
        }
        aList.append(rec);
      }
      listCard.append(aList);
    }

    if (isAdmin) {
      const acId = el("input", { type: "text", required: true, placeholder: "acc-shopify-sandbox" });
      const acAd = el("select", { required: true }, ...ADAPTER_IDS.map((a, idx) => el("option", { value: a, selected: idx === 0 }, a)));
      const acKind = el("select", { required: true }, ...ACCEPTANCE_KINDS.map((k, idx) => el("option", { value: k, selected: idx === 0 }, k)));
      const acEv = el("input", { type: "text", required: true, placeholder: "Authorized Shopify partner sandbox verified" });
      const acFix = el("textarea", { required: true }, '[{"externalId":"sbx-1","type":"order","occurredAt":"2026-12-10T10:00:00Z","consentRef":"cmp-sbx"}]');
      const acNote = el("input", { type: "text" });

      listCard.append(
        el(
          "form",
          {
            class: "csdk-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              let fixtureRecords;
              try {
                fixtureRecords = JSON.parse(acFix.value);
                if (!Array.isArray(fixtureRecords)) throw new Error("not array");
              } catch {
                setStatus(t.invalidJson, "err");
                return;
              }
              try {
                const res = await api("/connector-acceptance/save", {
                  id: acId.value.trim(),
                  adapterId: acAd.value,
                  kind: acKind.value,
                  evidence: acEv.value.trim(),
                  fixtureRecords,
                  negativeChecks: NEGATIVE_CHECKS.map((check) => ({ check, verdict: "refused" })),
                  writes: "off",
                  ...(acNote.value.trim() ? { note: acNote.value.trim() } : {}),
                });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.addAccept),
          el("div", { class: "csdk-form-grid" }, makeField("csdk-a-id", t.fieldId, acId), makeField("csdk-a-ad", t.fieldAdapterId, acAd), makeField("csdk-a-kd", t.fieldAcceptKind, acKind), makeField("csdk-a-ev", t.fieldEvidence, acEv), makeField("csdk-a-fx", t.fieldFixtureJson, acFix, true), makeField("csdk-a-nt", t.fieldNote, acNote, true)),
          el("div", { class: "csdk-btn-row" }, el("button", { type: "submit", class: "csdk-btn-primary" }, t.saveAccept)),
        ),
      );
    }

    return el("div", { class: "csdk-panel" }, el("div", { class: "csdk-grid-2" }, panelsCard, listCard));
  }

  function renderActivePanel() {
    let content;
    if (ui.activeTab === "admin") content = renderAdminTab();
    else if (ui.activeTab === "local") content = renderLocalTab();
    else if (ui.activeTab === "acceptance") content = renderAcceptanceTab();
    else content = renderSdkTab();
    return el("div", { role: "tabpanel", id: `csdk-panel-${ui.activeTab}`, "aria-labelledby": `csdk-tab-${ui.activeTab}` }, content);
  }

  function draw() {
    root.textContent = "";

    const writesOffCount = ui.declarations.filter((d) => d.writes === "off").length;

    const header = el(
      "header",
      { class: "csdk-header" },
      el("div", { class: "csdk-header-main" }, el("p", { class: "csdk-eyebrow" }, t.eyebrow), el("h2", { class: "csdk-title" }, t.title), el("p", { class: "csdk-subtitle" }, t.subtitle)),
      el(
        "div",
        { class: "csdk-header-actions" },
        el(
          "button",
          {
            type: "button",
            class: "csdk-btn-primary",
            onClick: async () => {
              try {
                await loadAll();
                setStatus("", "info");
                draw();
              } catch (err) {
                setStatus(t.loadError(err?.message || String(err)), "err");
              }
            },
          },
          t.refresh,
        ),
      ),
    );

    const honesty = el("div", { class: "csdk-honesty", role: "note" }, el("span", { class: "csdk-honesty-tag" }, t.honestyTag), el("span", {}, t.honestyText));

    const kpis = el(
      "div",
      { class: "csdk-kpis" },
      el("div", { class: "csdk-kpi" }, el("span", { class: "csdk-kpi-label" }, t.kpiDecls), el("span", { class: "csdk-kpi-value" }, String(ui.declarations.length)), el("span", { class: "csdk-kpi-meta" }, t.kpiDeclsMeta(writesOffCount))),
      el("div", { class: "csdk-kpi" }, el("span", { class: "csdk-kpi-label" }, t.kpiPanels), el("span", { class: "csdk-kpi-value" }, String(ui.adminPanels.length)), el("span", { class: "csdk-kpi-meta" }, t.kpiPanelsMeta(ui.settings.length))),
      el("div", { class: "csdk-kpi" }, el("span", { class: "csdk-kpi-label" }, t.kpiLocal), el("span", { class: "csdk-kpi-value" }, `${ui.localCoverage.covered ?? 0}/${ui.localCoverage.audited ?? 0}`), el("span", { class: "csdk-kpi-meta" }, t.kpiLocalMeta(ui.localCoverage.covered ?? 0, ui.localCoverage.audited ?? 0, ui.localRuns.length))),
      el("div", { class: "csdk-kpi" }, el("span", { class: "csdk-kpi-label" }, t.kpiAccept), el("span", { class: "csdk-kpi-value" }, `${ui.acceptanceCoverage.accepted ?? 0}/${ui.acceptanceCoverage.adapters ?? 5}`), el("span", { class: "csdk-kpi-meta" }, t.kpiAcceptMeta(ui.acceptanceCoverage.accepted ?? 0, ui.acceptanceCoverage.adapters ?? 5, ui.acceptanceCoverage.qualifiedPending ?? 0))),
    );

    const tablist = el(
      "div",
      { class: "csdk-tabs", role: "tablist", "aria-label": t.tabListLabel },
      ...TABS.map((tab, idx) =>
        el(
          "button",
          {
            type: "button",
            role: "tab",
            id: `csdk-tab-${tab.id}`,
            class: "csdk-tab",
            "aria-selected": ui.activeTab === tab.id ? "true" : "false",
            "aria-controls": `csdk-panel-${tab.id}`,
            tabindex: ui.activeTab === tab.id ? "0" : "-1",
            onClick: () => {
              ui.activeTab = tab.id;
              draw();
            },
            onKeydown: (ev) => {
              if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
              ev.preventDefault();
              const nextIdx = (idx + (ev.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
              ui.activeTab = TABS[nextIdx].id;
              draw();
              root.querySelector(`#csdk-tab-${ui.activeTab}`)?.focus();
            },
          },
          `${tab.code} · ${tab[l]}`,
        ),
      ),
    );

    appendAll(root, [
      header,
      honesty,
      !isAdmin ? el("div", { class: "csdk-readonly", role: "note" }, t.readOnly) : null,
      statusBar,
      kpis,
      tablist,
      renderActivePanel(),
    ]);
  }

  root.append(el("p", { class: "csdk-empty" }, t.loading));
  try {
    await loadAll();
    draw();
  } catch (err) {
    root.textContent = "";
    setStatus(t.loadError(err?.message || String(err)), "err");
    root.append(statusBar);
  }
  return root;
}
