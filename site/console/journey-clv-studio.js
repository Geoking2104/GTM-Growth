/**
 * Growth Journey, CLV & Lifecycle Campaigns Studio (G05.01–G05.07)
 *
 * Exposes all seven backend G05 slices in one structured console workspace:
 * - G05.01: Authorized sources & journey events (source-dated, consentRef, duplicates reported).
 * - G05.02: Lawful identity resolution, conflict detection, timeline & contact erasure.
 * - G05.03: Commerce & CRM adapters (Shopify, PrestaShop, WooCommerce, HubSpot, Pipedrive).
 * - G05.04: Editable lifecycle segments, qualification rules & live evaluation.
 * - G05.05: Currency-aware revenue analytics, attribution policies & refunds/cancellations.
 * - G05.06: Customer cohorts & CLV (observed vs modeled strictly separated).
 * - G05.07: Versioned lifecycle campaigns, unsubscribe/suppression controls, test & supervised execute.
 *
 * Strict CSP: external stylesheet only, zero inline styles, zero innerHTML, safe textContent DOM.
 */
import { LANG } from "./i18n.js";

const SOURCE_CHANNELS = ["web", "form", "call", "ecommerce", "crm", "import"];
const EVENT_KINDS = ["acquisition", "landing", "content", "form", "call", "purchase", "retention"];
const IDENTITY_BASES = ["account-login", "purchase-order", "form-submission", "crm-record", "operator-declared"];
const JOURNEY_STAGES = ["discovery", "interest", "consideration", "conversion", "retention"];
const ADAPTER_QUAL_STATUSES = ["pending", "qualified", "refused"];
const SEGMENT_KINDS = ["qualification", "lifecycle", "pipeline", "cohort"];
const CONDITION_TYPES = ["kindCount", "purchaseTotal", "resolvedIdentity", "anonymousContact", "lastSeenWithinDays", "firstSeenWithinDays"];
const ATTRIBUTION_MODELS = ["purchase-source", "contact-first-source", "contact-last-source"];
const ADJUSTMENT_KINDS = ["refund", "cancellation"];
const CONTROL_TYPES = ["unsubscribe", "suppression"];

const TABS = [
  { id: "events", code: "G05.01", fr: "Événements & Sources", en: "Events & Sources" },
  { id: "identity", code: "G05.02", fr: "Identités & Chronologie", en: "Identity & Timeline" },
  { id: "adapters", code: "G05.03", fr: "Connecteurs CRM / Shop", en: "Commerce & CRM Adapters" },
  { id: "segments", code: "G05.04", fr: "Segments & Qualification", en: "Segments & Qualification" },
  { id: "revenue", code: "G05.05", fr: "Revenus & Attribution", en: "Revenue & Attribution" },
  { id: "clv", code: "G05.06", fr: "Cohortes & CLV", en: "Cohorts & CLV" },
  { id: "campaigns", code: "G05.07", fr: "Campagnes cycle de vie", en: "Lifecycle Campaigns" },
];

const COPY = {
  fr: {
    eyebrow: "Parcours, CLV & Campagnes · G05",
    title: "Parcours client, revenus, CLV et campagnes supervisées",
    subtitle: "Suivez les événements autorisés par source, la résolution d’identité explicite, les connecteurs commerce/CRM, les segments, les revenus par devise, la CLV observée vs modélisée et les campagnes de cycle de vie.",
    honestyTag: "Données explicites",
    honestyText: "Les doublons sont signalés sans fusion, les conflits d’identité ne sont jamais fusionnés, les devises ne sont jamais additionnées entre elles, la CLV observée reste séparée de la CLV modélisée, et aucun envoi autonome de masse n’existe.",
    readOnly: "Mode lecture seule : vous pouvez inspecter toutes les données, chronologies, évaluations et rapports. Un rôle administrateur d’espace (tenant-admin) est requis pour créer, importer, révoquer, effacer ou exécuter.",
    refresh: "Actualiser",
    loading: "Chargement du studio Parcours & CLV…",
    kpiEvents: "Événements & Sources",
    kpiEventsMeta: (s, p) => `${s} source(s) · ${p} achat(s)`,
    kpiIdentity: "Contacts & Segments",
    kpiIdentityMeta: (r, l) => `${r} règle(s) segment · ${l} lien(s) actifs`,
    kpiRevenue: "Revenus & CLV",
    kpiRevenueMeta: (p, a, c) => `${p} politique(s) · ${a} ajustement(s) · ${c} cohorte(s)`,
    kpiCampaigns: "Campagnes cycle de vie",
    kpiCampaignsMeta: (ctrl, ex) => `${ctrl} contrôle(s) · ${ex} exécution(s)`,
    tabListLabel: "Sections du studio Parcours et CLV",
    // G05.01
    sourcesTitle: "Sources d’événements autorisées",
    addSource: "Déclarer une source",
    saveSource: "Enregistrer la source",
    eventsTitle: "Journal des événements de parcours",
    importEvent: "Importer un événement (lot)",
    saveEvent: "Importer l’événement",
    filterAll: "Tous",
    noSources: "Aucune source autorisée déclarée.",
    noEvents: "Aucun événement observé pour ce filtre.",
    fieldId: "Identifiant (ID)",
    fieldChannel: "Canal",
    fieldLabel: "Libellé",
    fieldNote: "Note (optionnelle)",
    fieldSourceId: "Source autorisée",
    fieldKind: "Type d’événement",
    fieldContactKey: "Clé de contact (optionnelle)",
    fieldPageUrl: "URL de page (périmètre client)",
    fieldOccurredAt: "Horodatage source (ISO 8601)",
    fieldConsentRef: "Référence de consentement (obligatoire)",
    fieldDedupKey: "Clé de déduplication (optionnelle)",
    fieldCurrency: "Devise (ISO 4217)",
    fieldMinorUnits: "Montant (unités mineures, ex. centimes)",
    fieldDetail: "Détail (optionnel)",
    importResult: (a, d) => `Importé : ${a} ajouté(s), ${d} doublon(s) signalé(s) sans fusion.`,
    anonymous: "Anonyme",
    // G05.02
    contactsTitle: "Contacts déclarés",
    addContact: "Déclarer un contact",
    saveContact: "Enregistrer le contact",
    eraseContact: "Effacer le contact (RGPD)",
    confirmErase: (id) => `Effacer définitivement le contact « ${id} », ses liens d’identité et purger l’identité de ses événements ?`,
    erasedOk: (c, l, e) => `Contact ${c} effacé : ${l} lien(s) supprimé(s), ${e} événement(s) anonymisé(s).`,
    linksTitle: "Liens d’identité explicites & révocation",
    addLink: "Déclarer un lien d’identité",
    saveLink: "Enregistrer le lien",
    revokeLink: "Révoquer un lien",
    revokeLinkBtn: "Révoquer",
    fieldContactId: "ID Contact",
    fieldBasis: "Base juridique / justificatif",
    fieldEvidence: "Preuve / référence",
    fieldLinkId: "ID du lien à révoquer",
    inspectorTitle: "Résolution d’identité & chronologie",
    inspectBtn: "Résoudre & afficher la chronologie",
    inspectorHint: "Saisissez une clé de contact (ex. ck-alice) pour inspecter la résolution (anonyme, résolue ou conflit) et la chronologie par étapes.",
    resolutionAnonymous: "Anonyme (aucun lien actif)",
    resolutionConflict: "CONFLIT — liens contradictoires jamais fusionnés",
    resolutionResolved: "Identité résolue",
    sessionsLabel: "Sessions observées",
    stagesLabel: "Étapes du parcours",
    noContacts: "Aucun contact déclaré.",
    // G05.03
    adaptersTitle: "Catalogue de connecteurs Commerce & CRM",
    qualsTitle: "Qualifications de connecteurs",
    addQual: "Enregistrer une qualification",
    saveQual: "Enregistrer la qualification",
    connsTitle: "Connexions autorisées",
    addConn: "Autoriser une connexion",
    saveConn: "Enregistrer la connexion",
    revokeBtn: "Révoquer",
    deleteBtn: "Supprimer",
    importRunTitle: "Exécuter un import borné (records JSON)",
    runImportBtn: "Lancer l’import borné",
    fieldAdapterId: "Connecteur",
    fieldStatus: "Statut",
    fieldCredentialRef: "Référence secret / credential (optionnelle)",
    fieldConnId: "Connexion",
    fieldPages: "Pages",
    fieldPageCursor: "Curseur de page (optionnel)",
    fieldRetryCount: "Tentatives (retries)",
    fieldRecordsJson: "Enregistrements JSON (tableau)",
    noQuals: "Aucune qualification enregistrée.",
    noConns: "Aucune connexion autorisée.",
    // G05.04
    rulesTitle: "Règles de segmentation & qualification",
    addRule: "Déclarer une règle de segment",
    saveRule: "Enregistrer la règle",
    evalTitle: "Évaluation en direct des segments",
    evalBtn: "Réévaluer maintenant",
    evalHonesty: "Évaluation uniquement sur faits observés (liste blanche fermée) — aucun trait sensible inféré.",
    fieldRuleKind: "Catégorie de règle",
    fieldCondType: "Type de condition",
    fieldMin: "Minimum / seuil",
    fieldDays: "Fenêtre (jours)",
    noRules: "Aucune règle de segment déclarée.",
    noEval: "Aucune évaluation disponible.",
    coverageLine: (tot, unk) => `${tot} contact(s) évalué(s) · ${unk} événement(s) sans clé de contact`,
    // G05.05
    policiesTitle: "Politiques d’attribution",
    addPolicy: "Déclarer une politique",
    savePolicy: "Enregistrer la politique",
    adjustmentsTitle: "Ajustements explicites (remboursements & annulations)",
    addAdjustment: "Déclarer un ajustement",
    saveAdjustment: "Enregistrer l’ajustement",
    revenueReportTitle: "Rapport de revenus par devise",
    runRevenueBtn: "Calculer le rapport revenus",
    revenueHonesty: "Les montants sont agrégés strictement par devise et jamais additionnés entre devises différentes. Aucune jointure GA4 non prouvée.",
    fieldModel: "Modèle d’attribution",
    fieldAdjKind: "Type d’ajustement",
    fieldPurchaseId: "ID événement d’achat",
    fieldWindowFrom: "Début de fenêtre (ISO / date)",
    fieldWindowTo: "Fin de fenêtre (ISO / date)",
    fieldPolicyId: "Politique d’attribution (optionnelle)",
    noPolicies: "Aucune politique d’attribution déclarée.",
    noAdjustments: "Aucun remboursement ni annulation déclaré.",
    noRevenueReport: "Déclarez une politique d’attribution puis lancez le calcul pour afficher les totaux par devise et par source.",
    colCurrency: "Devise",
    colPurchases: "Achats",
    colGross: "Brut",
    colRefunds: "Remboursements",
    colCancellations: "Annulations",
    colNet: "Net",
    // G05.06
    cohortsTitle: "Cohortes CLV déclarées",
    addCohort: "Déclarer une cohorte CLV",
    saveCohort: "Enregistrer la cohorte",
    clvReportTitle: "Rapport CLV (Observé vs Modélisé)",
    runClvBtn: "Calculer la CLV",
    clvHonesty: "La valeur nette observée (actual) et la valeur modélisée à l’horizon (modeled) restent strictement séparées ; les données manquantes restent inconnues (« — »), jamais zéro par défaut.",
    fieldHorizonDays: "Horizon (jours)",
    fieldContactKeys: "Clés de contact (une par ligne ou séparées par virgule)",
    fieldCohortId: "Cohorte à évaluer",
    noCohorts: "Aucune cohorte CLV déclarée.",
    noClvReport: "Sélectionnez une cohorte et lancez le calcul CLV.",
    colContact: "Contact",
    colHorizon: "Horizon complet",
    colActual: "Net observé",
    colModeled: "Net modélisé",
    colRepeat: "Réachats",
    colRetained: "Retenu",
    yes: "Oui",
    no: "Non",
    unknown: "—",
    // G05.07
    controlsTitle: "Contrôles de désinscription & suppression",
    addControl: "Déclarer un contrôle",
    saveControl: "Enregistrer le contrôle",
    campaignsTitle: "Brouillons & campagnes de cycle de vie",
    addCampaign: "Créer un brouillon de campagne",
    saveCampaign: "Enregistrer le brouillon",
    executionsTitle: "Journal des exécutions supervisées",
    campaignHonesty: "Le mode test est obligatoire avant toute exécution supervisée. Les désinscriptions et suppressions sont appliquées avant sélection ; aucun envoi autonome de masse n’existe.",
    testBtn: "Tester (aperçu audience)",
    executeBtn: "Exécution supervisée",
    fieldControlType: "Type de contrôle",
    fieldReason: "Motif",
    fieldSegmentRuleId: "Règle de segment cible",
    fieldSubject: "Objet",
    fieldBody: "Corps du message",
    fieldMaxRecipients: "Plafond destinataires (1–1000)",
    noControls: "Aucun contrôle de désinscription ou suppression.",
    noCampaigns: "Aucune campagne de cycle de vie déclarée.",
    noExecutions: "Aucune exécution supervisée enregistrée.",
    savedOk: (msg) => msg || "Enregistré.",
    deletedOk: (id) => `Supprimé : ${id}.`,
    loadError: (msg) => `Impossible de charger le studio Parcours & CLV : ${msg}`,
    actionError: (msg) => `Erreur : ${msg}`,
    invalidJson: "Le champ JSON des enregistrements doit contenir un tableau JSON valide.",
  },
  en: {
    eyebrow: "Journeys, CLV & Campaigns · G05",
    title: "Customer journeys, revenue, CLV and supervised campaigns",
    subtitle: "Inspect authorized journey events, explicit identity resolution, commerce/CRM adapters, editable segments, currency-aware revenue, observed vs modeled CLV, and supervised lifecycle campaigns.",
    honestyTag: "Explicit discipline",
    honestyText: "Duplicates are reported never merged, identity conflicts are never auto-merged, currencies are never summed across each other, observed CLV stays separate from modeled CLV, and no autonomous bulk send exists.",
    readOnly: "Read-only mode: you can inspect all records, timelines, segment evaluations, and reports. A tenant-admin role is required to create, import, revoke, erase, or execute.",
    refresh: "Refresh",
    loading: "Loading Journey & CLV Studio…",
    kpiEvents: "Events & Sources",
    kpiEventsMeta: (s, p) => `${s} source(s) · ${p} purchase(s)`,
    kpiIdentity: "Contacts & Segments",
    kpiIdentityMeta: (r, l) => `${r} segment rule(s) · ${l} active link(s)`,
    kpiRevenue: "Revenue & CLV",
    kpiRevenueMeta: (p, a, c) => `${p} policy(ies) · ${a} adjustment(s) · ${c} cohort(s)`,
    kpiCampaigns: "Lifecycle Campaigns",
    kpiCampaignsMeta: (ctrl, ex) => `${ctrl} control(s) · ${ex} execution(s)`,
    tabListLabel: "Journey and CLV studio sections",
    // G05.01
    sourcesTitle: "Authorized event sources",
    addSource: "Declare a source",
    saveSource: "Save source",
    eventsTitle: "Journey events log",
    importEvent: "Import event batch",
    saveEvent: "Import event",
    filterAll: "All",
    noSources: "No authorized source declared yet.",
    noEvents: "No observed event matches this filter.",
    fieldId: "Identifier (ID)",
    fieldChannel: "Channel",
    fieldLabel: "Label",
    fieldNote: "Note (optional)",
    fieldSourceId: "Authorized source",
    fieldKind: "Event kind",
    fieldContactKey: "Contact key (optional)",
    fieldPageUrl: "Page URL (tenant scope)",
    fieldOccurredAt: "Source timestamp (ISO 8601)",
    fieldConsentRef: "Consent reference (required)",
    fieldDedupKey: "Dedup key (optional)",
    fieldCurrency: "Currency (ISO 4217)",
    fieldMinorUnits: "Amount (minor units, e.g. cents)",
    fieldDetail: "Detail (optional)",
    importResult: (a, d) => `Imported: ${a} added, ${d} duplicate(s) reported without merging.`,
    anonymous: "Anonymous",
    // G05.02
    contactsTitle: "Declared contacts",
    addContact: "Declare a contact",
    saveContact: "Save contact",
    eraseContact: "Erase contact (GDPR)",
    confirmErase: (id) => `Permanently erase contact "${id}", its identity links, and scrub identity from its events?`,
    erasedOk: (c, l, e) => `Contact ${c} erased: ${l} link(s) removed, ${e} event(s) scrubbed.`,
    linksTitle: "Explicit identity links & revocation",
    addLink: "Declare an identity link",
    saveLink: "Save link",
    revokeLink: "Revoke a link",
    revokeLinkBtn: "Revoke",
    fieldContactId: "Contact ID",
    fieldBasis: "Documented basis",
    fieldEvidence: "Evidence / reference",
    fieldLinkId: "Link ID to revoke",
    inspectorTitle: "Identity resolution & timeline",
    inspectBtn: "Resolve & load timeline",
    inspectorHint: "Enter any contact key (e.g. ck-alice) to inspect lawful resolution (anonymous, resolved, or conflict) and stage timeline.",
    resolutionAnonymous: "Anonymous (no active link)",
    resolutionConflict: "CONFLICT — contradictory links never auto-merged",
    resolutionResolved: "Identity resolved",
    sessionsLabel: "Observed sessions",
    stagesLabel: "Journey stages",
    noContacts: "No contact declared yet.",
    // G05.03
    adaptersTitle: "Commerce & CRM adapter catalog",
    qualsTitle: "Adapter qualifications",
    addQual: "Record a qualification",
    saveQual: "Save qualification",
    connsTitle: "Authorized connections",
    addConn: "Authorize a connection",
    saveConn: "Save connection",
    revokeBtn: "Revoke",
    deleteBtn: "Delete",
    importRunTitle: "Run bounded import (JSON records)",
    runImportBtn: "Run bounded import",
    fieldAdapterId: "Adapter",
    fieldStatus: "Status",
    fieldCredentialRef: "Credential reference (optional)",
    fieldConnId: "Connection",
    fieldPages: "Pages",
    fieldPageCursor: "Page cursor (optional)",
    fieldRetryCount: "Retry count",
    fieldRecordsJson: "Records JSON (array)",
    noQuals: "No qualification recorded yet.",
    noConns: "No authorized connection yet.",
    // G05.04
    rulesTitle: "Segmentation & qualification rules",
    addRule: "Declare a segment rule",
    saveRule: "Save rule",
    evalTitle: "Live segment evaluation",
    evalBtn: "Re-evaluate now",
    evalHonesty: "Evaluated strictly on observed facts (closed whitelist) — no sensitive trait is ever inferred.",
    fieldRuleKind: "Rule kind",
    fieldCondType: "Condition type",
    fieldMin: "Minimum / threshold",
    fieldDays: "Window (days)",
    noRules: "No segment rule declared yet.",
    noEval: "No evaluation available yet.",
    coverageLine: (tot, unk) => `${tot} contact(s) evaluated · ${unk} event(s) without a contact key`,
    // G05.05
    policiesTitle: "Attribution policies",
    addPolicy: "Declare a policy",
    savePolicy: "Save policy",
    adjustmentsTitle: "Explicit adjustments (refunds & cancellations)",
    addAdjustment: "Declare an adjustment",
    saveAdjustment: "Save adjustment",
    revenueReportTitle: "Currency-aware revenue report",
    runRevenueBtn: "Compute revenue report",
    revenueHonesty: "Totals are summed strictly per currency and never across currencies. No unproven GA4 join is performed.",
    fieldModel: "Attribution model",
    fieldAdjKind: "Adjustment kind",
    fieldPurchaseId: "Purchase event ID",
    fieldWindowFrom: "Window start (ISO / date)",
    fieldWindowTo: "Window end (ISO / date)",
    fieldPolicyId: "Attribution policy (optional)",
    noPolicies: "No attribution policy declared yet.",
    noAdjustments: "No refund or cancellation declared yet.",
    noRevenueReport: "Declare an attribution policy and run the report to inspect per-currency and per-source totals.",
    colCurrency: "Currency",
    colPurchases: "Purchases",
    colGross: "Gross",
    colRefunds: "Refunds",
    colCancellations: "Cancellations",
    colNet: "Net",
    // G05.06
    cohortsTitle: "Declared CLV cohorts",
    addCohort: "Declare a CLV cohort",
    saveCohort: "Save cohort",
    clvReportTitle: "CLV report (Observed vs Modeled)",
    runClvBtn: "Compute CLV",
    clvHonesty: "Observed net value (actual) and horizon-modeled value (modeled) remain strictly separated; missing data stays unknown ('—'), never zero by default.",
    fieldHorizonDays: "Horizon (days)",
    fieldContactKeys: "Contact keys (one per line or comma-separated)",
    fieldCohortId: "Cohort to evaluate",
    noCohorts: "No CLV cohort declared yet.",
    noClvReport: "Select a cohort and compute the CLV report.",
    colContact: "Contact",
    colHorizon: "Horizon complete",
    colActual: "Actual net",
    colModeled: "Modeled net",
    colRepeat: "Repeat purchases",
    colRetained: "Retained",
    yes: "Yes",
    no: "No",
    unknown: "—",
    // G05.07
    controlsTitle: "Unsubscribe & suppression controls",
    addControl: "Declare a control",
    saveControl: "Save control",
    campaignsTitle: "Lifecycle campaign drafts & runs",
    addCampaign: "Create campaign draft",
    saveCampaign: "Save draft",
    executionsTitle: "Supervised execution log",
    campaignHonesty: "Test mode is required before supervised execution. Unsubscribes and suppressions are enforced before selection; no autonomous bulk send exists.",
    testBtn: "Test (audience preview)",
    executeBtn: "Supervised execute",
    fieldControlType: "Control type",
    fieldReason: "Reason",
    fieldSegmentRuleId: "Target segment rule",
    fieldSubject: "Subject",
    fieldBody: "Message body",
    fieldMaxRecipients: "Max recipients (1–1000)",
    noControls: "No unsubscribe or suppression control declared.",
    noCampaigns: "No lifecycle campaign declared yet.",
    noExecutions: "No supervised execution recorded yet.",
    savedOk: (msg) => msg || "Saved.",
    deletedOk: (id) => `Deleted: ${id}.`,
    loadError: (msg) => `Could not load Journey & CLV Studio: ${msg}`,
    actionError: (msg) => `Error: ${msg}`,
    invalidJson: "Records JSON must contain a valid JSON array.",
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
    { class: full ? "jclv-field is-full" : "jclv-field" },
    el("label", { for: id }, labelText),
    inputEl,
    hint ? el("p", { class: "jclv-hint" }, hint) : null,
  );
}

function formatMoney(minorUnits, currency, lang) {
  if (minorUnits == null || !Number.isFinite(Number(minorUnits))) return "—";
  const amount = Number(minorUnits) / 100;
  const code = String(currency || "EUR").toUpperCase();
  try {
    return new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${code}`;
  }
}

function formatCurrencyList(list, lang, emptyLabel) {
  if (!Array.isArray(list) || list.length === 0) return emptyLabel;
  return list.map((item) => formatMoney(item.minorUnits ?? item.netMinorUnits, item.currency, lang)).join(" · ");
}

export async function renderJourneyClvStudio({ api, state, lang = LANG, initialTab = "events" }) {
  const l = lang === "en" ? "en" : "fr";
  const t = COPY[l];
  const isAdmin = state?.me?.role === "tenant-admin";

  const root = el("section", { class: "jclv-studio", "aria-label": t.title });
  const statusBar = el("div", { class: "jclv-status", role: "status", "aria-live": "polite", hidden: true });

  const ui = {
    activeTab: TABS.some((x) => x.id === initialTab) ? initialTab : "events",
    eventFilterKind: "",
    // G05.01
    sources: [],
    events: [],
    eventSummary: { sources: 0, events: 0, byKind: {} },
    // G05.02
    contacts: [],
    inspectedKey: "",
    resolution: null,
    timeline: null,
    // G05.03
    adapters: [],
    qualifications: [],
    connections: [],
    // G05.04
    rules: [],
    segmentReport: null,
    // G05.05
    policies: [],
    adjustments: [],
    revenueReport: null,
    revWindowFrom: "2026-12-01",
    revWindowTo: "2026-12-31",
    revPolicyId: "",
    // G05.06
    cohorts: [],
    selectedCohortId: "",
    clvReport: null,
    // G05.07
    controls: [],
    campaigns: [],
    executions: [],
    campaignPreviews: new Map(),
  };

  function setStatus(message, tone = "info") {
    statusBar.textContent = message;
    statusBar.className = `jclv-status${tone === "ok" ? " is-ok" : tone === "err" ? " is-err" : ""}`;
    statusBar.hidden = !message;
  }

  async function loadAll() {
    const [
      srcRes, evRes, sumRes,
      contactRes,
      adapRes, qualRes, connRes,
      ruleRes, segEvalRes,
      polRes, adjRes,
      cohortRes,
      ctrlRes, campRes, execRes,
    ] = await Promise.all([
      api("/journey-events/source-list", {}),
      api("/journey-events/list", ui.eventFilterKind ? { kind: ui.eventFilterKind } : {}),
      api("/journey-events/summary", {}),
      api("/journey-identity/contact-list", {}),
      api("/journey-adapters/list", {}),
      api("/journey-adapters/qualification-list", {}),
      api("/journey-adapters/connection-list", {}),
      api("/journey-segments/rule-list", {}),
      api("/journey-segments/evaluate", {}).catch(() => ({ report: null })),
      api("/journey-revenue/policy-list", {}),
      api("/journey-revenue/adjustment-list", {}),
      api("/journey-clv/cohort-list", {}),
      api("/journey-campaigns/control-list", {}),
      api("/journey-campaigns/draft-list", {}),
      api("/journey-campaigns/execution-list", {}),
    ]);

    ui.sources = Array.isArray(srcRes?.sources) ? srcRes.sources : [];
    ui.events = Array.isArray(evRes?.events) ? evRes.events : [];
    ui.eventSummary = sumRes?.summary || { sources: ui.sources.length, events: ui.events.length, byKind: {} };
    ui.contacts = Array.isArray(contactRes?.contacts) ? contactRes.contacts : [];
    ui.adapters = Array.isArray(adapRes?.adapters) ? adapRes.adapters : [];
    ui.qualifications = Array.isArray(qualRes?.qualifications) ? qualRes.qualifications : [];
    ui.connections = Array.isArray(connRes?.connections) ? connRes.connections : [];
    ui.rules = Array.isArray(ruleRes?.rules) ? ruleRes.rules : [];
    ui.segmentReport = segEvalRes?.report || null;
    ui.policies = Array.isArray(polRes?.policies) ? polRes.policies : [];
    ui.adjustments = Array.isArray(adjRes?.adjustments) ? adjRes.adjustments : [];
    ui.cohorts = Array.isArray(cohortRes?.cohorts) ? cohortRes.cohorts : [];
    ui.controls = Array.isArray(ctrlRes?.controls) ? ctrlRes.controls : [];
    ui.campaigns = Array.isArray(campRes?.campaigns) ? campRes.campaigns : [];
    ui.executions = Array.isArray(execRes?.executions) ? execRes.executions : [];

    if (!ui.selectedCohortId && ui.cohorts[0]?.id) {
      ui.selectedCohortId = ui.cohorts[0].id;
    }
    if (!ui.revPolicyId && ui.policies[0]?.id) {
      ui.revPolicyId = ui.policies[0].id;
    }
  }

  // ---------- G05.01: Events & Sources ----------
  function renderEventsTab() {
    const sourcesCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, t.sourcesTitle), el("span", { class: "jclv-slice-tag" }, "G05.01")),
    );

    if (ui.sources.length === 0) {
      sourcesCard.append(el("p", { class: "jclv-empty" }, t.noSources));
    } else {
      const list = el("div", { class: "jclv-records" });
      for (const s of ui.sources) {
        list.append(
          el(
            "article",
            { class: "jclv-record" },
            el(
              "div",
              { class: "jclv-record-head" },
              el("span", { class: "jclv-record-title" }, `${s.label} (${s.id})`),
              el("span", { class: "jclv-badge jclv-badge-info" }, s.channel),
            ),
            el(
              "div",
              { class: "jclv-meta-row" },
              el("span", {}, `${s.eventCount ?? 0} event(s)`),
              el("span", {}, `${s.authorizedBy || "—"} · ${s.authorizedAt || "—"}`),
              s.note ? el("span", {}, s.note) : null,
            ),
          ),
        );
      }
      sourcesCard.append(list);
    }

    if (isAdmin) {
      const idIn = el("input", { type: "text", required: true, placeholder: "src-web-main" });
      const chIn = el("select", { required: true }, ...SOURCE_CHANNELS.map((c, idx) => el("option", { value: c, selected: idx === 0 }, c)));
      const lblIn = el("input", { type: "text", required: true, placeholder: "Site web principal" });
      const noteIn = el("input", { type: "text" });
      sourcesCard.append(
        el(
          "form",
          {
            class: "jclv-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              try {
                const res = await api("/journey-events/source-save", {
                  id: idIn.value.trim(),
                  channel: chIn.value,
                  label: lblIn.value.trim(),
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
          el("strong", {}, t.addSource),
          el(
            "div",
            { class: "jclv-form-grid" },
            makeField("jclv-src-id", t.fieldId, idIn),
            makeField("jclv-src-ch", t.fieldChannel, chIn),
            makeField("jclv-src-lbl", t.fieldLabel, lblIn, true),
            makeField("jclv-src-note", t.fieldNote, noteIn, true),
          ),
          el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.saveSource)),
        ),
      );
    }

    const eventsCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, t.eventsTitle), el("span", { class: "jclv-slice-tag" }, "G05.01")),
      el(
        "div",
        { class: "jclv-pills" },
        ...[
          ["", t.filterAll],
          ...EVENT_KINDS.map((k) => [k, `${k} (${ui.eventSummary?.byKind?.[k] ?? 0})`]),
        ].map(([k, lbl]) =>
          el(
            "button",
            {
              type: "button",
              class: "jclv-pill-btn",
              "aria-pressed": ui.eventFilterKind === k ? "true" : "false",
              onClick: async () => {
                ui.eventFilterKind = k;
                const res = await api("/journey-events/list", k ? { kind: k } : {});
                ui.events = Array.isArray(res?.events) ? res.events : [];
                draw();
              },
            },
            lbl,
          ),
        ),
      ),
    );

    if (ui.events.length === 0) {
      eventsCard.append(el("p", { class: "jclv-empty" }, t.noEvents));
    } else {
      const tbody = el("tbody");
      for (const ev of ui.events) {
        tbody.append(
          el(
            "tr",
            {},
            el("td", {}, ev.id),
            el("td", {}, el("span", { class: "jclv-badge jclv-badge-info" }, ev.kind)),
            el("td", {}, ev.sourceId),
            el("td", {}, ev.contactKey || t.anonymous),
            el("td", {}, ev.occurredAt),
            el("td", {}, ev.consentRef),
            el("td", {}, ev.amount ? formatMoney(ev.amount.minorUnits, ev.amount.currency, l) : "—"),
          ),
        );
      }
      eventsCard.append(
        el(
          "div",
          { class: "jclv-table-wrap" },
          el(
            "table",
            { class: "jclv-table" },
            el(
              "thead",
              {},
              el(
                "tr",
                {},
                el("th", {}, "ID"),
                el("th", {}, l === "fr" ? "Type" : "Kind"),
                el("th", {}, "Source"),
                el("th", {}, "Contact"),
                el("th", {}, l === "fr" ? "Date" : "Timestamp"),
                el("th", {}, l === "fr" ? "Consent." : "Consent"),
                el("th", {}, t.colGross),
              ),
            ),
            tbody,
          ),
        ),
      );
    }

    if (isAdmin && ui.sources.length > 0) {
      const srcSel = el("select", { required: true }, ...ui.sources.map((s, idx) => el("option", { value: s.id, selected: idx === 0 }, `${s.label} (${s.id})`)));
      const evId = el("input", { type: "text", required: true, placeholder: "ev-001" });
      const kindSel = el("select", { required: true }, ...EVENT_KINDS.map((k, idx) => el("option", { value: k, selected: idx === 0 }, k)));
      const ckIn = el("input", { type: "text", placeholder: "ck-alice" });
      const urlIn = el("input", { type: "url", placeholder: "https://example.com/pricing" });
      const atIn = el("input", { type: "text", required: true, value: new Date().toISOString() });
      const consentIn = el("input", { type: "text", required: true, placeholder: "cmp-2026-optin-01" });
      const dedupIn = el("input", { type: "text", placeholder: "order-98765" });
      const curIn = el("input", { type: "text", maxlength: "3", placeholder: "EUR" });
      const amtIn = el("input", { type: "number", min: "0", step: "1", placeholder: "12000" });
      const detIn = el("input", { type: "text" });

      eventsCard.append(
        el(
          "form",
          {
            class: "jclv-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              const record = {
                id: evId.value.trim(),
                kind: kindSel.value,
                occurredAt: atIn.value.trim(),
                consentRef: consentIn.value.trim(),
                ...(ckIn.value.trim() ? { contactKey: ckIn.value.trim() } : {}),
                ...(urlIn.value.trim() ? { pageUrl: urlIn.value.trim() } : {}),
                ...(dedupIn.value.trim() ? { dedupKey: dedupIn.value.trim() } : {}),
                ...(curIn.value.trim() && amtIn.value !== "" ? { amount: { currency: curIn.value.trim().toUpperCase(), minorUnits: Number(amtIn.value) } } : {}),
                ...(detIn.value.trim() ? { detail: detIn.value.trim() } : {}),
              };
              try {
                const res = await api("/journey-events/event-import", { sourceId: srcSel.value, events: [record] });
                await loadAll();
                setStatus(t.importResult(res?.added?.length ?? 0, res?.duplicates?.length ?? 0), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.importEvent),
          el(
            "div",
            { class: "jclv-form-grid" },
            makeField("jclv-ev-src", t.fieldSourceId, srcSel),
            makeField("jclv-ev-id", t.fieldId, evId),
            makeField("jclv-ev-kind", t.fieldKind, kindSel),
            makeField("jclv-ev-ck", t.fieldContactKey, ckIn),
            makeField("jclv-ev-url", t.fieldPageUrl, urlIn, true),
            makeField("jclv-ev-at", t.fieldOccurredAt, atIn),
            makeField("jclv-ev-consent", t.fieldConsentRef, consentIn),
            makeField("jclv-ev-dedup", t.fieldDedupKey, dedupIn),
            makeField("jclv-ev-cur", t.fieldCurrency, curIn),
            makeField("jclv-ev-amt", t.fieldMinorUnits, amtIn),
            makeField("jclv-ev-det", t.fieldDetail, detIn, true),
          ),
          el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.saveEvent)),
        ),
      );
    }

    return el("div", { class: "jclv-panel" }, el("div", { class: "jclv-grid-2" }, sourcesCard, eventsCard));
  }

  // ---------- G05.02: Identity & Timeline ----------
  function renderIdentityTab() {
    const contactsCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, t.contactsTitle), el("span", { class: "jclv-slice-tag" }, "G05.02")),
    );

    if (ui.contacts.length === 0) {
      contactsCard.append(el("p", { class: "jclv-empty" }, t.noContacts));
    } else {
      const list = el("div", { class: "jclv-records" });
      for (const c of ui.contacts) {
        const rec = el(
          "article",
          { class: "jclv-record" },
          el(
            "div",
            { class: "jclv-record-head" },
            el("span", { class: "jclv-record-title" }, `${c.label} (${c.id})`),
            el("span", { class: "jclv-badge jclv-badge-info" }, `${c.linkCount ?? 0} link(s)`),
          ),
          el("div", { class: "jclv-meta-row" }, el("span", {}, `${c.declaredBy || "—"} · ${c.declaredAt || "—"}`), c.note ? el("span", {}, c.note) : null),
        );
        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "jclv-btn-row" },
              el(
                "button",
                {
                  type: "button",
                  class: "jclv-btn-danger",
                  onClick: async () => {
                    if (typeof window.confirm === "function" && !window.confirm(t.confirmErase(c.id))) return;
                    try {
                      const res = await api("/journey-identity/contact-erase", { contactId: c.id });
                      await loadAll();
                      setStatus(t.erasedOk(res?.erased?.contact || c.id, res?.erased?.links ?? 0, res?.erased?.eventsScrubbed ?? 0), "ok");
                      draw();
                    } catch (err) {
                      setStatus(t.actionError(err?.message || String(err)), "err");
                    }
                  },
                },
                t.eraseContact,
              ),
            ),
          );
        }
        list.append(rec);
      }
      contactsCard.append(list);
    }

    if (isAdmin) {
      const cId = el("input", { type: "text", required: true, placeholder: "contact-alice" });
      const cLbl = el("input", { type: "text", required: true, placeholder: "Alice Martin" });
      const cNote = el("input", { type: "text" });
      contactsCard.append(
        el(
          "form",
          {
            class: "jclv-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              try {
                const res = await api("/journey-identity/contact-save", {
                  id: cId.value.trim(),
                  label: cLbl.value.trim(),
                  ...(cNote.value.trim() ? { note: cNote.value.trim() } : {}),
                });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.addContact),
          el("div", { class: "jclv-form-grid" }, makeField("jclv-c-id", t.fieldId, cId), makeField("jclv-c-lbl", t.fieldLabel, cLbl), makeField("jclv-c-note", t.fieldNote, cNote, true)),
          el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.saveContact)),
        ),
      );
    }

    const inspectCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, t.inspectorTitle), el("span", { class: "jclv-slice-tag" }, "G05.02")),
      el("p", { class: "jclv-hint" }, t.inspectorHint),
    );

    const keyIn = el("input", { type: "text", required: true, value: ui.inspectedKey, placeholder: "ck-alice" });
    inspectCard.append(
      el(
        "form",
        {
          class: "jclv-form",
          onSubmit: async (ev) => {
            ev.preventDefault();
            const contactKey = keyIn.value.trim();
            if (!contactKey) return;
            ui.inspectedKey = contactKey;
            try {
              const [resOut, tlOut] = await Promise.all([
                api("/journey-identity/resolve", { contactKey }),
                api("/journey-identity/timeline", { contactKey }),
              ]);
              ui.resolution = resOut?.resolution || null;
              ui.timeline = tlOut?.timeline || null;
              setStatus("", "info");
              draw();
            } catch (err) {
              setStatus(t.actionError(err?.message || String(err)), "err");
            }
          },
        },
        makeField("jclv-inspect-key", t.fieldContactKey, keyIn, true),
        el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.inspectBtn)),
      ),
    );

    if (ui.resolution || ui.timeline) {
      const r = ui.resolution || ui.timeline?.identity;
      const badgeClass = r?.conflict ? "jclv-badge jclv-badge-err" : r?.anonymous ? "jclv-badge jclv-badge-neutral" : "jclv-badge jclv-badge-ok";
      const badgeText = r?.conflict ? t.resolutionConflict : r?.anonymous ? t.resolutionAnonymous : `${t.resolutionResolved}: ${r?.contactId}`;
      const box = el(
        "div",
        { class: "jclv-result-box" },
        el("div", { class: "jclv-record-head" }, el("strong", {}, ui.inspectedKey), el("span", { class: badgeClass }, badgeText)),
        r?.basis ? el("div", { class: "jclv-meta-row" }, el("span", {}, `${t.fieldBasis}: ${r.basis}`), el("span", {}, `${t.fieldEvidence}: ${r.evidence || "—"}`)) : null,
      );
      if (ui.timeline) {
        box.append(
          el("div", { class: "jclv-meta-row" }, el("span", {}, `${ui.timeline.eventsTotal} event(s)`), el("span", {}, `${ui.timeline.firstSeen || "—"} → ${ui.timeline.lastSeen || "—"}`)),
          el(
            "div",
            { class: "jclv-pills" },
            ...JOURNEY_STAGES.map((st) => el("span", { class: "jclv-badge jclv-badge-info" }, `${st}: ${ui.timeline.stages?.[st]?.count ?? 0}`)),
          ),
          el("span", { class: "jclv-hint" }, `${t.sessionsLabel}: ${ui.timeline.sessions?.length ?? 0}`),
        );
      }
      inspectCard.append(box);
    }

    if (isAdmin) {
      const lId = el("input", { type: "text", required: true, placeholder: "link-01" });
      const lContact = el("select", { required: true }, ...ui.contacts.map((c, idx) => el("option", { value: c.id, selected: idx === 0 }, `${c.label} (${c.id})`)));
      const lKey = el("input", { type: "text", required: true, placeholder: "ck-alice" });
      const lBasis = el("select", { required: true }, ...IDENTITY_BASES.map((b, idx) => el("option", { value: b, selected: idx === 0 }, b)));
      const lEv = el("input", { type: "text", required: true, placeholder: "order-98765 / login-session" });

      const revId = el("input", { type: "text", required: true, placeholder: "link-01" });

      inspectCard.append(
        ui.contacts.length > 0
          ? el(
              "form",
              {
                class: "jclv-form",
                onSubmit: async (ev) => {
                  ev.preventDefault();
                  try {
                    const res = await api("/journey-identity/link-save", {
                      id: lId.value.trim(),
                      contactId: lContact.value,
                      contactKey: lKey.value.trim(),
                      basis: lBasis.value,
                      evidence: lEv.value.trim(),
                    });
                    await loadAll();
                    setStatus(t.savedOk(res?.note), "ok");
                    draw();
                  } catch (err) {
                    setStatus(t.actionError(err?.message || String(err)), "err");
                  }
                },
              },
              el("strong", {}, t.addLink),
              el(
                "div",
                { class: "jclv-form-grid" },
                makeField("jclv-l-id", t.fieldId, lId),
                makeField("jclv-l-cid", t.fieldContactId, lContact),
                makeField("jclv-l-key", t.fieldContactKey, lKey),
                makeField("jclv-l-basis", t.fieldBasis, lBasis),
                makeField("jclv-l-ev", t.fieldEvidence, lEv, true),
              ),
              el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.saveLink)),
            )
          : null,
        el(
          "form",
          {
            class: "jclv-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              try {
                const res = await api("/journey-identity/link-revoke", { id: revId.value.trim() });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.revokeLink),
          makeField("jclv-rev-id", t.fieldLinkId, revId, true),
          el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-danger" }, t.revokeLinkBtn)),
        ),
      );
    }

    return el("div", { class: "jclv-panel" }, el("div", { class: "jclv-grid-2" }, contactsCard, inspectCard));
  }

  // ---------- G05.03: Commerce & CRM Adapters ----------
  function renderAdaptersTab() {
    const catalogCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, t.adaptersTitle), el("span", { class: "jclv-slice-tag" }, "G05.03")),
    );

    const adapList = el("div", { class: "jclv-records" });
    for (const a of ui.adapters) {
      adapList.append(
        el(
          "article",
          { class: "jclv-record" },
          el("div", { class: "jclv-record-head" }, el("span", { class: "jclv-record-title" }, `${a.label} (${a.id})`), el("span", { class: "jclv-badge jclv-badge-info" }, `${a.kind} · writes: ${a.writes}`)),
          el(
            "div",
            { class: "jclv-meta-row" },
            el("span", {}, `pagination: ${a.pagination} (${a.pageSize})`),
            el("span", {}, `maxCalls: ${a.maxCallsPerRun}`),
            el("span", {}, `scopes: ${(a.scopes || []).join(", ")}`),
          ),
        ),
      );
    }
    catalogCard.append(adapList);

    const opsCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, `${t.qualsTitle} & ${t.connsTitle}`), el("span", { class: "jclv-slice-tag" }, "G05.03")),
    );

    if (ui.qualifications.length === 0) {
      opsCard.append(el("p", { class: "jclv-empty" }, t.noQuals));
    } else {
      const qList = el("div", { class: "jclv-records" });
      for (const q of ui.qualifications) {
        const cls = q.status === "qualified" ? "jclv-badge jclv-badge-ok" : q.status === "refused" ? "jclv-badge jclv-badge-err" : "jclv-badge jclv-badge-warn";
        qList.append(
          el(
            "article",
            { class: "jclv-record" },
            el("div", { class: "jclv-record-head" }, el("span", { class: "jclv-record-title" }, `${q.id} · ${q.adapterId}`), el("span", { class: cls }, q.status)),
            el("div", { class: "jclv-meta-row" }, el("span", {}, q.evidence), q.note ? el("span", {}, q.note) : null),
          ),
        );
      }
      opsCard.append(qList);
    }

    if (ui.connections.length === 0) {
      opsCard.append(el("p", { class: "jclv-empty" }, t.noConns));
    } else {
      const cList = el("div", { class: "jclv-records" });
      for (const conn of ui.connections) {
        const rec = el(
          "article",
          { class: "jclv-record" },
          el(
            "div",
            { class: "jclv-record-head" },
            el("span", { class: "jclv-record-title" }, `${conn.id} · ${conn.adapterId} → ${conn.sourceId}`),
            el("span", { class: conn.revokedAt ? "jclv-badge jclv-badge-err" : "jclv-badge jclv-badge-ok" }, conn.revokedAt ? `revoked (${conn.revokedAt})` : "active"),
          ),
          el("div", { class: "jclv-meta-row" }, el("span", {}, `${conn.authorizedBy || "—"} · ${conn.authorizedAt || "—"}`), conn.note ? el("span", {}, conn.note) : null),
        );
        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "jclv-btn-row" },
              !conn.revokedAt
                ? el(
                    "button",
                    {
                      type: "button",
                      class: "jclv-btn-secondary",
                      onClick: async () => {
                        try {
                          const res = await api("/journey-adapters/connection-revoke", { id: conn.id });
                          await loadAll();
                          setStatus(t.savedOk(res?.note), "ok");
                          draw();
                        } catch (err) {
                          setStatus(t.actionError(err?.message || String(err)), "err");
                        }
                      },
                    },
                    t.revokeBtn,
                  )
                : null,
              el(
                "button",
                {
                  type: "button",
                  class: "jclv-btn-danger",
                  onClick: async () => {
                    try {
                      await api("/journey-adapters/connection-delete", { id: conn.id });
                      await loadAll();
                      setStatus(t.deletedOk(conn.id), "ok");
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
        cList.append(rec);
      }
      opsCard.append(cList);
    }

    if (isAdmin && ui.adapters.length > 0) {
      const qId = el("input", { type: "text", required: true, placeholder: "qual-shopify-01" });
      const qAdap = el("select", { required: true }, ...ui.adapters.map((a, idx) => el("option", { value: a.id, selected: idx === 0 }, a.label)));
      const qStat = el("select", { required: true }, ...ADAPTER_QUAL_STATUSES.map((s, idx) => el("option", { value: s, selected: idx === 1 }, s)));
      const qEv = el("input", { type: "text", required: true, placeholder: "Read-only token verified" });
      const qNote = el("input", { type: "text" });

      opsCard.append(
        el(
          "form",
          {
            class: "jclv-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              try {
                const res = await api("/journey-adapters/qualification-save", {
                  id: qId.value.trim(),
                  adapterId: qAdap.value,
                  status: qStat.value,
                  evidence: qEv.value.trim(),
                  ...(qNote.value.trim() ? { note: qNote.value.trim() } : {}),
                });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.addQual),
          el("div", { class: "jclv-form-grid" }, makeField("jclv-q-id", t.fieldId, qId), makeField("jclv-q-ad", t.fieldAdapterId, qAdap), makeField("jclv-q-st", t.fieldStatus, qStat), makeField("jclv-q-ev", t.fieldEvidence, qEv), makeField("jclv-q-note", t.fieldNote, qNote, true)),
          el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.saveQual)),
        ),
      );

      if (ui.sources.length > 0) {
        const cnId = el("input", { type: "text", required: true, placeholder: "conn-shopify-01" });
        const cnAdap = el("select", { required: true }, ...ui.adapters.map((a, idx) => el("option", { value: a.id, selected: idx === 0 }, a.label)));
        const cnSrc = el("select", { required: true }, ...ui.sources.map((s, idx) => el("option", { value: s.id, selected: idx === 0 }, `${s.label} (${s.id})`)));
        const cnCred = el("input", { type: "text", placeholder: "vault://shopify-ro" });
        const cnNote = el("input", { type: "text" });
        opsCard.append(
          el(
            "form",
            {
              class: "jclv-form",
              onSubmit: async (ev) => {
                ev.preventDefault();
                try {
                  const res = await api("/journey-adapters/connection-save", {
                    id: cnId.value.trim(),
                    adapterId: cnAdap.value,
                    sourceId: cnSrc.value,
                    ...(cnCred.value.trim() ? { credentialRef: cnCred.value.trim() } : {}),
                    ...(cnNote.value.trim() ? { note: cnNote.value.trim() } : {}),
                  });
                  await loadAll();
                  setStatus(t.savedOk(res?.note), "ok");
                  draw();
                } catch (err) {
                  setStatus(t.actionError(err?.message || String(err)), "err");
                }
              },
            },
            el("strong", {}, t.addConn),
            el("div", { class: "jclv-form-grid" }, makeField("jclv-cn-id", t.fieldId, cnId), makeField("jclv-cn-ad", t.fieldAdapterId, cnAdap), makeField("jclv-cn-src", t.fieldSourceId, cnSrc), makeField("jclv-cn-cred", t.fieldCredentialRef, cnCred), makeField("jclv-cn-note", t.fieldNote, cnNote, true)),
            el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.saveConn)),
          ),
        );
      }

      if (ui.connections.length > 0) {
        const runId = el("input", { type: "text", required: true, placeholder: "run-01" });
        const runConn = el("select", { required: true }, ...ui.connections.map((c, idx) => el("option", { value: c.id, selected: idx === 0 }, `${c.id} (${c.adapterId})`)));
        const runPages = el("input", { type: "number", min: "1", step: "1", value: "1", required: true });
        const runCursor = el("input", { type: "text" });
        const runRetries = el("input", { type: "number", min: "0", step: "1", value: "0" });
        const runRecs = el("textarea", { required: true, placeholder: '[{"externalId":"ord-1","type":"order","occurredAt":"2026-12-10T10:00:00Z","consentRef":"cmp-1"}]' });
        opsCard.append(
          el(
            "form",
            {
              class: "jclv-form",
              onSubmit: async (ev) => {
                ev.preventDefault();
                let records;
                try {
                  records = JSON.parse(runRecs.value);
                  if (!Array.isArray(records)) throw new Error("not array");
                } catch {
                  setStatus(t.invalidJson, "err");
                  return;
                }
                try {
                  const res = await api("/journey-adapters/import-run", {
                    id: runId.value.trim(),
                    connectionId: runConn.value,
                    pages: Number(runPages.value),
                    ...(runCursor.value.trim() ? { pageCursor: runCursor.value.trim() } : {}),
                    retryCount: Number(runRetries.value || 0),
                    records,
                  });
                  await loadAll();
                  setStatus(t.importResult(res?.added?.length ?? 0, res?.duplicates?.length ?? 0), "ok");
                  draw();
                } catch (err) {
                  setStatus(t.actionError(err?.message || String(err)), "err");
                }
              },
            },
            el("strong", {}, t.importRunTitle),
            el("div", { class: "jclv-form-grid" }, makeField("jclv-rn-id", t.fieldId, runId), makeField("jclv-rn-cn", t.fieldConnId, runConn), makeField("jclv-rn-pg", t.fieldPages, runPages), makeField("jclv-rn-cur", t.fieldPageCursor, runCursor), makeField("jclv-rn-ret", t.fieldRetryCount, runRetries), makeField("jclv-rn-rec", t.fieldRecordsJson, runRecs, true)),
            el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.runImportBtn)),
          ),
        );
      }
    }

    return el("div", { class: "jclv-panel" }, el("div", { class: "jclv-grid-2" }, catalogCard, opsCard));
  }

  // ---------- G05.04: Segments & Qualification ----------
  function renderSegmentsTab() {
    const rulesCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, t.rulesTitle), el("span", { class: "jclv-slice-tag" }, "G05.04")),
    );

    if (ui.rules.length === 0) {
      rulesCard.append(el("p", { class: "jclv-empty" }, t.noRules));
    } else {
      const list = el("div", { class: "jclv-records" });
      for (const r of ui.rules) {
        const rec = el(
          "article",
          { class: "jclv-record" },
          el("div", { class: "jclv-record-head" }, el("span", { class: "jclv-record-title" }, `${r.label} (${r.id})`), el("span", { class: "jclv-badge jclv-badge-info" }, r.kind)),
          el("div", { class: "jclv-meta-row" }, el("span", {}, `${t.fieldBasis}: ${r.basis}`), el("span", {}, `${(r.conditions || []).length} condition(s)`)),
        );
        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "jclv-btn-row" },
              el(
                "button",
                {
                  type: "button",
                  class: "jclv-btn-danger",
                  onClick: async () => {
                    try {
                      await api("/journey-segments/rule-delete", { id: r.id });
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
        list.append(rec);
      }
      rulesCard.append(list);
    }

    if (isAdmin) {
      const rId = el("input", { type: "text", required: true, placeholder: "seg-repeat-buyers" });
      const rKind = el("select", { required: true }, ...SEGMENT_KINDS.map((k, idx) => el("option", { value: k, selected: idx === 0 }, k)));
      const rLbl = el("input", { type: "text", required: true, placeholder: "Acheteurs récurrents" });
      const rBasis = el("input", { type: "text", required: true, placeholder: "Achats observés >= 2" });
      const cType = el("select", { required: true }, ...CONDITION_TYPES.map((ct, idx) => el("option", { value: ct, selected: idx === 0 }, ct)));
      const cEvKind = el("select", {}, ...EVENT_KINDS.map((k, idx) => el("option", { value: k, selected: k === "purchase" || idx === 0 }, k)));
      const cMin = el("input", { type: "number", min: "1", step: "1", value: "1" });
      const cCur = el("input", { type: "text", maxlength: "3", value: "EUR" });
      const cMinor = el("input", { type: "number", min: "1", step: "1", value: "10000" });
      const cDays = el("input", { type: "number", min: "1", step: "1", value: "30" });
      const rNote = el("input", { type: "text" });

      rulesCard.append(
        el(
          "form",
          {
            class: "jclv-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              const type = cType.value;
              const cond =
                type === "kindCount"
                  ? { type, kind: cEvKind.value, min: Number(cMin.value) }
                  : type === "purchaseTotal"
                    ? { type, currency: cCur.value.trim().toUpperCase(), minorUnits: Number(cMinor.value) }
                    : type === "lastSeenWithinDays" || type === "firstSeenWithinDays"
                      ? { type, days: Number(cDays.value) }
                      : { type };
              try {
                const res = await api("/journey-segments/rule-save", {
                  id: rId.value.trim(),
                  kind: rKind.value,
                  label: rLbl.value.trim(),
                  basis: rBasis.value.trim(),
                  conditions: [cond],
                  ...(rNote.value.trim() ? { note: rNote.value.trim() } : {}),
                });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.addRule),
          el(
            "div",
            { class: "jclv-form-grid" },
            makeField("jclv-rg-id", t.fieldId, rId),
            makeField("jclv-rg-kind", t.fieldRuleKind, rKind),
            makeField("jclv-rg-lbl", t.fieldLabel, rLbl, true),
            makeField("jclv-rg-basis", t.fieldBasis, rBasis, true),
            makeField("jclv-rg-ctype", t.fieldCondType, cType),
            makeField("jclv-rg-evk", t.fieldKind, cEvKind),
            makeField("jclv-rg-min", t.fieldMin, cMin),
            makeField("jclv-rg-days", t.fieldDays, cDays),
            makeField("jclv-rg-cur", t.fieldCurrency, cCur),
            makeField("jclv-rg-minor", t.fieldMinorUnits, cMinor),
            makeField("jclv-rg-note", t.fieldNote, rNote, true),
          ),
          el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.saveRule)),
        ),
      );
    }

    const evalCard = el(
      "section",
      { class: "jclv-card" },
      el(
        "div",
        { class: "jclv-card-head" },
        el("h3", { class: "jclv-card-title" }, t.evalTitle),
        el(
          "button",
          {
            type: "button",
            class: "jclv-btn-primary",
            onClick: async () => {
              try {
                const res = await api("/journey-segments/evaluate", {});
                ui.segmentReport = res?.report || null;
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          t.evalBtn,
        ),
      ),
      el("p", { class: "jclv-hint" }, t.evalHonesty),
    );

    if (!ui.segmentReport) {
      evalCard.append(el("p", { class: "jclv-empty" }, t.noEval));
    } else {
      const rep = ui.segmentReport;
      evalCard.append(
        el("p", { class: "jclv-hint" }, t.coverageLine(rep.contacts?.length ?? 0, rep.coverage?.eventsWithoutContactKey ?? 0)),
      );
      const list = el("div", { class: "jclv-records" });
      for (const seg of rep.segments || []) {
        list.append(
          el(
            "article",
            { class: "jclv-record" },
            el("div", { class: "jclv-record-head" }, el("span", { class: "jclv-record-title" }, `${seg.label} (${seg.id})`), el("span", { class: "jclv-badge jclv-badge-ok" }, `${seg.members?.length ?? 0} member(s)`)),
            el("div", { class: "jclv-meta-row" }, el("span", {}, seg.members?.length ? seg.members.join(", ") : "—")),
          ),
        );
      }
      evalCard.append(list);
    }

    return el("div", { class: "jclv-panel" }, el("div", { class: "jclv-grid-2" }, rulesCard, evalCard));
  }

  // ---------- G05.05: Revenue & Attribution ----------
  function renderRevenueTab() {
    const configCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, `${t.policiesTitle} & ${t.adjustmentsTitle}`), el("span", { class: "jclv-slice-tag" }, "G05.05")),
    );

    if (ui.policies.length === 0) {
      configCard.append(el("p", { class: "jclv-empty" }, t.noPolicies));
    } else {
      const pList = el("div", { class: "jclv-records" });
      for (const p of ui.policies) {
        pList.append(
          el(
            "article",
            { class: "jclv-record" },
            el("div", { class: "jclv-record-head" }, el("span", { class: "jclv-record-title" }, `${p.label} (${p.id})`), el("span", { class: "jclv-badge jclv-badge-info" }, p.model)),
            p.note ? el("div", { class: "jclv-meta-row" }, el("span", {}, p.note)) : null,
          ),
        );
      }
      configCard.append(pList);
    }

    if (ui.adjustments.length === 0) {
      configCard.append(el("p", { class: "jclv-empty" }, t.noAdjustments));
    } else {
      const aList = el("div", { class: "jclv-records" });
      for (const adj of ui.adjustments) {
        const rec = el(
          "article",
          { class: "jclv-record" },
          el("div", { class: "jclv-record-head" }, el("span", { class: "jclv-record-title" }, `${adj.id} · ${adj.purchaseEventId}`), el("span", { class: "jclv-badge jclv-badge-warn" }, `${adj.kind} · ${formatMoney(adj.minorUnits, adj.currency, l)}`)),
          adj.note ? el("div", { class: "jclv-meta-row" }, el("span", {}, adj.note)) : null,
        );
        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "jclv-btn-row" },
              el(
                "button",
                {
                  type: "button",
                  class: "jclv-btn-danger",
                  onClick: async () => {
                    try {
                      await api("/journey-revenue/adjustment-delete", { id: adj.id });
                      await loadAll();
                      setStatus(t.deletedOk(adj.id), "ok");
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
      configCard.append(aList);
    }

    if (isAdmin) {
      const pId = el("input", { type: "text", required: true, placeholder: "pol-first-touch" });
      const pLbl = el("input", { type: "text", required: true, placeholder: "Première source contact" });
      const pMod = el("select", { required: true }, ...ATTRIBUTION_MODELS.map((m, idx) => el("option", { value: m, selected: idx === 0 }, m)));
      const pNote = el("input", { type: "text" });
      configCard.append(
        el(
          "form",
          {
            class: "jclv-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              try {
                const res = await api("/journey-revenue/policy-save", {
                  id: pId.value.trim(),
                  label: pLbl.value.trim(),
                  model: pMod.value,
                  ...(pNote.value.trim() ? { note: pNote.value.trim() } : {}),
                });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.addPolicy),
          el("div", { class: "jclv-form-grid" }, makeField("jclv-pol-id", t.fieldId, pId), makeField("jclv-pol-mod", t.fieldModel, pMod), makeField("jclv-pol-lbl", t.fieldLabel, pLbl, true), makeField("jclv-pol-note", t.fieldNote, pNote, true)),
          el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.savePolicy)),
        ),
      );

      const aId = el("input", { type: "text", required: true, placeholder: "adj-ref-01" });
      const aKind = el("select", { required: true }, ...ADJUSTMENT_KINDS.map((k, idx) => el("option", { value: k, selected: idx === 0 }, k)));
      const aEv = el("input", { type: "text", required: true, placeholder: "ev-purchase-01" });
      const aCur = el("input", { type: "text", maxlength: "3", value: "EUR", required: true });
      const aMin = el("input", { type: "number", min: "1", step: "1", required: true, placeholder: "2500" });
      const aNote = el("input", { type: "text" });
      configCard.append(
        el(
          "form",
          {
            class: "jclv-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              try {
                const res = await api("/journey-revenue/adjustment-save", {
                  id: aId.value.trim(),
                  kind: aKind.value,
                  purchaseEventId: aEv.value.trim(),
                  currency: aCur.value.trim().toUpperCase(),
                  minorUnits: Number(aMin.value),
                  ...(aNote.value.trim() ? { note: aNote.value.trim() } : {}),
                });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.addAdjustment),
          el("div", { class: "jclv-form-grid" }, makeField("jclv-adj-id", t.fieldId, aId), makeField("jclv-adj-kind", t.fieldAdjKind, aKind), makeField("jclv-adj-ev", t.fieldPurchaseId, aEv), makeField("jclv-adj-cur", t.fieldCurrency, aCur), makeField("jclv-adj-min", t.fieldMinorUnits, aMin), makeField("jclv-adj-note", t.fieldNote, aNote)),
          el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.saveAdjustment)),
        ),
      );
    }

    const reportCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, t.revenueReportTitle), el("span", { class: "jclv-slice-tag" }, "G05.05")),
      el("p", { class: "jclv-hint" }, t.revenueHonesty),
    );

    const fromIn = el("input", { type: "date", value: ui.revWindowFrom, required: true });
    const toIn = el("input", { type: "date", value: ui.revWindowTo, required: true });
    const polSel = el(
      "select",
      {},
      el("option", { value: "" }, "Latest policy"),
      ...ui.policies.map((p) => el("option", { value: p.id, selected: p.id === ui.revPolicyId }, `${p.label} (${p.model})`)),
    );

    reportCard.append(
      el(
        "form",
        {
          class: "jclv-form",
          onSubmit: async (ev) => {
            ev.preventDefault();
            ui.revWindowFrom = fromIn.value;
            ui.revWindowTo = toIn.value;
            ui.revPolicyId = polSel.value;
            try {
              const res = await api("/journey-revenue/report", {
                window: { from: `${ui.revWindowFrom}T00:00:00.000Z`, to: `${ui.revWindowTo}T23:59:59.999Z` },
                ...(ui.revPolicyId ? { policyId: ui.revPolicyId } : {}),
              });
              ui.revenueReport = res?.report || null;
              setStatus(t.savedOk(res?.note), "ok");
              draw();
            } catch (err) {
              setStatus(t.actionError(err?.message || String(err)), "err");
            }
          },
        },
        el("div", { class: "jclv-form-grid" }, makeField("jclv-rev-from", t.fieldWindowFrom, fromIn), makeField("jclv-rev-to", t.fieldWindowTo, toIn), makeField("jclv-rev-pol", t.fieldPolicyId, polSel, true)),
        el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.runRevenueBtn)),
      ),
    );

    if (!ui.revenueReport) {
      reportCard.append(el("p", { class: "jclv-empty" }, t.noRevenueReport));
    } else {
      const rep = ui.revenueReport;
      const tbody = el("tbody");
      for (const row of rep.totalsByCurrency || []) {
        tbody.append(
          el(
            "tr",
            {},
            el("td", {}, row.currency),
            el("td", {}, String(row.purchases)),
            el("td", {}, formatMoney(row.grossMinorUnits, row.currency, l)),
            el("td", {}, `${row.refunds} (${formatMoney(row.refundMinorUnits, row.currency, l)})`),
            el("td", {}, `${row.cancellations} (${formatMoney(row.cancellationMinorUnits, row.currency, l)})`),
            el("td", {}, el("strong", {}, formatMoney(row.netMinorUnits, row.currency, l))),
          ),
        );
      }
      reportCard.append(
        el(
          "div",
          { class: "jclv-table-wrap" },
          el(
            "table",
            { class: "jclv-table" },
            el("thead", {}, el("tr", {}, el("th", {}, t.colCurrency), el("th", {}, t.colPurchases), el("th", {}, t.colGross), el("th", {}, t.colRefunds), el("th", {}, t.colCancellations), el("th", {}, t.colNet))),
            tbody,
          ),
        ),
      );
      if (Array.isArray(rep.bySource) && rep.bySource.length > 0) {
        const sList = el("div", { class: "jclv-records" });
        for (const src of rep.bySource) {
          sList.append(
            el(
              "article",
              { class: "jclv-record" },
              el("div", { class: "jclv-record-head" }, el("span", { class: "jclv-record-title" }, `${src.label} (${src.sourceId})`), el("span", { class: "jclv-badge jclv-badge-info" }, `${src.purchases} purchase(s)`)),
              el("div", { class: "jclv-meta-row" }, el("span", {}, formatCurrencyList(src.netByCurrency, l, "—"))),
            ),
          );
        }
        reportCard.append(sList);
      }
    }

    return el("div", { class: "jclv-panel" }, el("div", { class: "jclv-grid-2" }, configCard, reportCard));
  }

  // ---------- G05.06: Cohorts & CLV ----------
  function renderClvTab() {
    const cohortsCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, t.cohortsTitle), el("span", { class: "jclv-slice-tag" }, "G05.06")),
    );

    if (ui.cohorts.length === 0) {
      cohortsCard.append(el("p", { class: "jclv-empty" }, t.noCohorts));
    } else {
      const list = el("div", { class: "jclv-records" });
      for (const coh of ui.cohorts) {
        const rec = el(
          "article",
          { class: "jclv-record" },
          el("div", { class: "jclv-record-head" }, el("span", { class: "jclv-record-title" }, `${coh.label} (${coh.id})`), el("span", { class: "jclv-badge jclv-badge-info" }, `${coh.horizonDays}d · ${(coh.contactKeys || []).length} contact(s)`)),
          coh.note ? el("div", { class: "jclv-meta-row" }, el("span", {}, coh.note)) : null,
        );
        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "jclv-btn-row" },
              el(
                "button",
                {
                  type: "button",
                  class: "jclv-btn-danger",
                  onClick: async () => {
                    try {
                      await api("/journey-clv/cohort-delete", { id: coh.id });
                      await loadAll();
                      setStatus(t.deletedOk(coh.id), "ok");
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
      cohortsCard.append(list);
    }

    if (isAdmin) {
      const cId = el("input", { type: "text", required: true, placeholder: "coh-q4-2026" });
      const cLbl = el("input", { type: "text", required: true, placeholder: "Cohorte T4 2026" });
      const cHor = el("input", { type: "number", min: "1", max: "3650", step: "1", value: "90", required: true });
      const cKeys = el("textarea", { required: true, placeholder: "ck-alice\nck-bob" });
      const cNote = el("input", { type: "text" });
      cohortsCard.append(
        el(
          "form",
          {
            class: "jclv-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              const contactKeys = cKeys.value.split(/\r?\n|,/).map((s) => s.trim()).filter(Boolean);
              try {
                const res = await api("/journey-clv/cohort-save", {
                  id: cId.value.trim(),
                  label: cLbl.value.trim(),
                  horizonDays: Number(cHor.value),
                  contactKeys,
                  ...(cNote.value.trim() ? { note: cNote.value.trim() } : {}),
                });
                ui.selectedCohortId = res?.cohort?.id || cId.value.trim();
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.addCohort),
          el("div", { class: "jclv-form-grid" }, makeField("jclv-coh-id", t.fieldId, cId), makeField("jclv-coh-hor", t.fieldHorizonDays, cHor), makeField("jclv-coh-lbl", t.fieldLabel, cLbl, true), makeField("jclv-coh-keys", t.fieldContactKeys, cKeys, true), makeField("jclv-coh-note", t.fieldNote, cNote, true)),
          el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.saveCohort)),
        ),
      );
    }

    const reportCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, t.clvReportTitle), el("span", { class: "jclv-slice-tag" }, "G05.06")),
      el("p", { class: "jclv-hint" }, t.clvHonesty),
    );

    if (ui.cohorts.length > 0) {
      const cohSel = el("select", { required: true }, ...ui.cohorts.map((c) => el("option", { value: c.id, selected: c.id === ui.selectedCohortId }, `${c.label} (${c.horizonDays}d)`)));
      reportCard.append(
        el(
          "form",
          {
            class: "jclv-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              ui.selectedCohortId = cohSel.value;
              try {
                const res = await api("/journey-clv/report", { cohortId: ui.selectedCohortId });
                ui.clvReport = res?.report || null;
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          makeField("jclv-clv-sel", t.fieldCohortId, cohSel, true),
          el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.runClvBtn)),
        ),
      );
    }

    if (!ui.clvReport) {
      reportCard.append(el("p", { class: "jclv-empty" }, t.noClvReport));
    } else {
      const tbody = el("tbody");
      for (const c of ui.clvReport.contacts || []) {
        tbody.append(
          el(
            "tr",
            {},
            el("td", {}, c.contactKey),
            el("td", {}, c.horizonComplete ? t.yes : t.no),
            el("td", {}, formatCurrencyList(c.actualNetByCurrency, l, t.unknown)),
            el("td", {}, formatCurrencyList(c.modeledNetByCurrency, l, t.unknown)),
            el("td", {}, String(c.repeatPurchases ?? 0)),
            el("td", {}, c.retained === true ? t.yes : c.retained === false ? t.no : t.unknown),
          ),
        );
      }
      reportCard.append(
        el(
          "div",
          { class: "jclv-table-wrap" },
          el(
            "table",
            { class: "jclv-table" },
            el("thead", {}, el("tr", {}, el("th", {}, t.colContact), el("th", {}, t.colHorizon), el("th", {}, t.colActual), el("th", {}, t.colModeled), el("th", {}, t.colRepeat), el("th", {}, t.colRetained))),
            tbody,
          ),
        ),
      );
    }

    return el("div", { class: "jclv-panel" }, el("div", { class: "jclv-grid-2" }, cohortsCard, reportCard));
  }

  // ---------- G05.07: Lifecycle Campaigns ----------
  function renderCampaignsTab() {
    const controlsCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, t.controlsTitle), el("span", { class: "jclv-slice-tag" }, "G05.07")),
    );

    if (ui.controls.length === 0) {
      controlsCard.append(el("p", { class: "jclv-empty" }, t.noControls));
    } else {
      const list = el("div", { class: "jclv-records" });
      for (const ctrl of ui.controls) {
        const rec = el(
          "article",
          { class: "jclv-record" },
          el("div", { class: "jclv-record-head" }, el("span", { class: "jclv-record-title" }, `${ctrl.contactKey} (${ctrl.id})`), el("span", { class: "jclv-badge jclv-badge-err" }, ctrl.type)),
          el("div", { class: "jclv-meta-row" }, el("span", {}, ctrl.reason), ctrl.note ? el("span", {}, ctrl.note) : null),
        );
        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "jclv-btn-row" },
              el(
                "button",
                {
                  type: "button",
                  class: "jclv-btn-danger",
                  onClick: async () => {
                    try {
                      await api("/journey-campaigns/control-delete", { id: ctrl.id });
                      await loadAll();
                      setStatus(t.deletedOk(ctrl.id), "ok");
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
      controlsCard.append(list);
    }

    if (isAdmin) {
      const ctId = el("input", { type: "text", required: true, placeholder: "ctrl-01" });
      const ctType = el("select", { required: true }, ...CONTROL_TYPES.map((ct, idx) => el("option", { value: ct, selected: idx === 0 }, ct)));
      const ctKey = el("input", { type: "text", required: true, placeholder: "ck-bob" });
      const ctReas = el("input", { type: "text", required: true, placeholder: "Opt-out link clicked" });
      const ctNote = el("input", { type: "text" });
      controlsCard.append(
        el(
          "form",
          {
            class: "jclv-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              try {
                const res = await api("/journey-campaigns/control-save", {
                  id: ctId.value.trim(),
                  type: ctType.value,
                  contactKey: ctKey.value.trim(),
                  reason: ctReas.value.trim(),
                  ...(ctNote.value.trim() ? { note: ctNote.value.trim() } : {}),
                });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.addControl),
          el("div", { class: "jclv-form-grid" }, makeField("jclv-ct-id", t.fieldId, ctId), makeField("jclv-ct-type", t.fieldControlType, ctType), makeField("jclv-ct-key", t.fieldContactKey, ctKey), makeField("jclv-ct-reas", t.fieldReason, ctReas), makeField("jclv-ct-note", t.fieldNote, ctNote, true)),
          el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.saveControl)),
        ),
      );
    }

    const campaignsCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, t.campaignsTitle), el("span", { class: "jclv-slice-tag" }, "G05.07")),
      el("p", { class: "jclv-hint" }, t.campaignHonesty),
    );

    if (ui.campaigns.length === 0) {
      campaignsCard.append(el("p", { class: "jclv-empty" }, t.noCampaigns));
    } else {
      const list = el("div", { class: "jclv-records" });
      for (const camp of ui.campaigns) {
        const badgeCls = camp.status === "executed" ? "jclv-badge jclv-badge-ok" : camp.status === "tested" ? "jclv-badge jclv-badge-info" : "jclv-badge jclv-badge-warn";
        const preview = ui.campaignPreviews.get(camp.id);
        const rec = el(
          "article",
          { class: "jclv-record" },
          el("div", { class: "jclv-record-head" }, el("span", { class: "jclv-record-title" }, `${camp.label} (${camp.id})`), el("span", { class: badgeCls }, camp.status)),
          el("div", { class: "jclv-meta-row" }, el("span", {}, `Segment: ${camp.segmentRuleId}`), el("span", {}, `Conn: ${camp.connectionId}`), el("span", {}, `Consent: ${camp.consentRef}`), el("span", {}, `Max: ${camp.maxRecipients}`)),
          el("div", { class: "jclv-meta-row" }, el("strong", {}, camp.subject)),
        );
        if (preview?.audience) {
          const aud = preview.audience;
          rec.append(
            el(
              "div",
              { class: "jclv-result-box" },
              el("strong", {}, "Test preview"),
              el(
                "div",
                { class: "jclv-meta-row" },
                el("span", {}, `segment: ${aud.segmentContacts.length}`),
                el("span", {}, `withConsent: ${aud.withConsent.length}`),
                el("span", {}, `unsubscribed: ${aud.unsubscribed.length}`),
                el("span", {}, `suppressed: ${aud.suppressed.length}`),
                el("span", {}, `recipients: ${aud.recipients.length}${aud.truncated ? " (truncated)" : ""}`),
              ),
            ),
          );
        }
        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "jclv-btn-row" },
              camp.status !== "executed"
                ? el(
                    "button",
                    {
                      type: "button",
                      class: "jclv-btn-secondary",
                      onClick: async () => {
                        try {
                          const res = await api("/journey-campaigns/test", { campaignId: camp.id });
                          if (res?.preview) ui.campaignPreviews.set(camp.id, res.preview);
                          await loadAll();
                          setStatus(t.savedOk(res?.note), "ok");
                          draw();
                        } catch (err) {
                          setStatus(t.actionError(err?.message || String(err)), "err");
                        }
                      },
                    },
                    t.testBtn,
                  )
                : null,
              camp.status === "tested"
                ? el(
                    "button",
                    {
                      type: "button",
                      class: "jclv-btn-primary",
                      onClick: async () => {
                        try {
                          const res = await api("/journey-campaigns/execute", { campaignId: camp.id });
                          await loadAll();
                          setStatus(t.savedOk(res?.note), "ok");
                          draw();
                        } catch (err) {
                          setStatus(t.actionError(err?.message || String(err)), "err");
                        }
                      },
                    },
                    t.executeBtn,
                  )
                : null,
              el(
                "button",
                {
                  type: "button",
                  class: "jclv-btn-danger",
                  onClick: async () => {
                    try {
                      await api("/journey-campaigns/draft-delete", { id: camp.id });
                      await loadAll();
                      setStatus(t.deletedOk(camp.id), "ok");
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
      campaignsCard.append(list);
    }

    if (isAdmin && ui.connections.length > 0 && ui.rules.length > 0) {
      const dId = el("input", { type: "text", required: true, placeholder: "camp-reactivation-01" });
      const dLbl = el("input", { type: "text", required: true, placeholder: "Relance clients Q4" });
      const dConn = el("select", { required: true }, ...ui.connections.map((c, idx) => el("option", { value: c.id, selected: idx === 0 }, `${c.id} (${c.adapterId})`)));
      const dSeg = el("select", { required: true }, ...ui.rules.map((r, idx) => el("option", { value: r.id, selected: idx === 0 }, `${r.label} (${r.id})`)));
      const dSubj = el("input", { type: "text", required: true, placeholder: "Votre bilan personnalisé" });
      const dBody = el("textarea", { required: true });
      const dCons = el("input", { type: "text", required: true, placeholder: "cmp-2026-optin-01" });
      const dMax = el("input", { type: "number", min: "1", max: "1000", step: "1", value: "100", required: true });
      const dNote = el("input", { type: "text" });
      campaignsCard.append(
        el(
          "form",
          {
            class: "jclv-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              try {
                const res = await api("/journey-campaigns/draft-save", {
                  id: dId.value.trim(),
                  label: dLbl.value.trim(),
                  connectionId: dConn.value,
                  segmentRuleId: dSeg.value,
                  subject: dSubj.value.trim(),
                  body: dBody.value.trim(),
                  consentRef: dCons.value.trim(),
                  maxRecipients: Number(dMax.value),
                  ...(dNote.value.trim() ? { note: dNote.value.trim() } : {}),
                });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.addCampaign),
          el("div", { class: "jclv-form-grid" }, makeField("jclv-cp-id", t.fieldId, dId), makeField("jclv-cp-lbl", t.fieldLabel, dLbl), makeField("jclv-cp-cn", t.fieldConnId, dConn), makeField("jclv-cp-seg", t.fieldSegmentRuleId, dSeg), makeField("jclv-cp-cons", t.fieldConsentRef, dCons), makeField("jclv-cp-max", t.fieldMaxRecipients, dMax), makeField("jclv-cp-subj", t.fieldSubject, dSubj, true), makeField("jclv-cp-body", t.fieldBody, dBody, true), makeField("jclv-cp-note", t.fieldNote, dNote, true)),
          el("div", { class: "jclv-btn-row" }, el("button", { type: "submit", class: "jclv-btn-primary" }, t.saveCampaign)),
        ),
      );
    }

    const execCard = el(
      "section",
      { class: "jclv-card" },
      el("div", { class: "jclv-card-head" }, el("h3", { class: "jclv-card-title" }, t.executionsTitle), el("span", { class: "jclv-slice-tag" }, "G05.07")),
    );
    if (ui.executions.length === 0) {
      execCard.append(el("p", { class: "jclv-empty" }, t.noExecutions));
    } else {
      const list = el("div", { class: "jclv-records" });
      for (const ex of ui.executions) {
        list.append(
          el(
            "article",
            { class: "jclv-record" },
            el("div", { class: "jclv-record-head" }, el("span", { class: "jclv-record-title" }, `${ex.campaignId} · ${ex.executedAt}`), el("span", { class: "jclv-badge jclv-badge-ok" }, `${ex.audience?.recipients?.length ?? 0} recipient(s)`)),
            el("div", { class: "jclv-meta-row" }, el("span", {}, `by ${ex.executedBy}`), el("span", {}, `consent: ${ex.consentRef}`)),
          ),
        );
      }
      execCard.append(list);
    }

    return el("div", { class: "jclv-panel" }, el("div", { class: "jclv-grid-2" }, controlsCard, campaignsCard), execCard);
  }

  function renderActiveTabPanel() {
    let content;
    if (ui.activeTab === "identity") content = renderIdentityTab();
    else if (ui.activeTab === "adapters") content = renderAdaptersTab();
    else if (ui.activeTab === "segments") content = renderSegmentsTab();
    else if (ui.activeTab === "revenue") content = renderRevenueTab();
    else if (ui.activeTab === "clv") content = renderClvTab();
    else if (ui.activeTab === "campaigns") content = renderCampaignsTab();
    else content = renderEventsTab();

    return el("div", { role: "tabpanel", id: `jclv-panel-${ui.activeTab}`, "aria-labelledby": `jclv-tab-${ui.activeTab}` }, content);
  }

  function draw() {
    root.textContent = "";

    const activeLinks = ui.contacts.reduce((sum, c) => sum + Number(c.linkCount || 0), 0);

    const header = el(
      "header",
      { class: "jclv-header" },
      el("div", { class: "jclv-header-main" }, el("p", { class: "jclv-eyebrow" }, t.eyebrow), el("h2", { class: "jclv-title" }, t.title), el("p", { class: "jclv-subtitle" }, t.subtitle)),
      el(
        "div",
        { class: "jclv-header-actions" },
        el(
          "button",
          {
            type: "button",
            class: "jclv-btn-primary",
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

    const honesty = el("div", { class: "jclv-honesty", role: "note" }, el("span", { class: "jclv-honesty-tag" }, t.honestyTag), el("span", {}, t.honestyText));

    const kpis = el(
      "div",
      { class: "jclv-kpis" },
      el("div", { class: "jclv-kpi" }, el("span", { class: "jclv-kpi-label" }, t.kpiEvents), el("span", { class: "jclv-kpi-value" }, String(ui.eventSummary?.events ?? ui.events.length)), el("span", { class: "jclv-kpi-meta" }, t.kpiEventsMeta(ui.eventSummary?.sources ?? ui.sources.length, ui.eventSummary?.byKind?.purchase ?? 0))),
      el("div", { class: "jclv-kpi" }, el("span", { class: "jclv-kpi-label" }, t.kpiIdentity), el("span", { class: "jclv-kpi-value" }, String(ui.contacts.length)), el("span", { class: "jclv-kpi-meta" }, t.kpiIdentityMeta(ui.rules.length, activeLinks))),
      el("div", { class: "jclv-kpi" }, el("span", { class: "jclv-kpi-label" }, t.kpiRevenue), el("span", { class: "jclv-kpi-value" }, String(ui.cohorts.length)), el("span", { class: "jclv-kpi-meta" }, t.kpiRevenueMeta(ui.policies.length, ui.adjustments.length, ui.cohorts.length))),
      el("div", { class: "jclv-kpi" }, el("span", { class: "jclv-kpi-label" }, t.kpiCampaigns), el("span", { class: "jclv-kpi-value" }, String(ui.campaigns.length)), el("span", { class: "jclv-kpi-meta" }, t.kpiCampaignsMeta(ui.controls.length, ui.executions.length))),
    );

    const tablist = el(
      "div",
      { class: "jclv-tabs", role: "tablist", "aria-label": t.tabListLabel },
      ...TABS.map((tab, idx) =>
        el(
          "button",
          {
            type: "button",
            role: "tab",
            id: `jclv-tab-${tab.id}`,
            class: "jclv-tab",
            "aria-selected": ui.activeTab === tab.id ? "true" : "false",
            "aria-controls": `jclv-panel-${tab.id}`,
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
              root.querySelector(`#jclv-tab-${ui.activeTab}`)?.focus();
            },
          },
          `${tab.code} · ${tab[l]}`,
        ),
      ),
    );

    appendAll(root, [
      header,
      honesty,
      !isAdmin ? el("div", { class: "jclv-readonly", role: "note" }, t.readOnly) : null,
      statusBar,
      kpis,
      tablist,
      renderActiveTabPanel(),
    ]);
  }

  root.append(el("p", { class: "jclv-empty" }, t.loading));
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
