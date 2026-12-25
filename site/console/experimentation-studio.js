/**
 * Growth Experimentation Studio (G06.01–G06.04)
 *
 * Exposes all four backend slices cleanly in the console without omitting fields:
 * - G06.01: Experiment drafts, baseline availability check, explicit approval with rationale.
 * - G06.02: Versioned interventions linked to Action Center + durable receipt declaration.
 * - G06.03: Measurement designs (before/after, holdout, A/B), sample size calculation,
 *           confounders, and observed results with uncertainty bounds (never a causal claim).
 * - G06.04: Structured decisions (retain / revise / stop / roll-back) & Project Memory.
 *
 * CSP-compliant: zero inline styles, zero inline event handlers, safe DOM via textContent.
 */
import { LANG } from "./i18n.js";

const EXPERIMENT_TEMPLATES = [
  { id: "product-page-content", fr: "Contenu page produit", en: "Product page content" },
  { id: "schema-ctr", fr: "Données structurées & CTR", en: "Schema & CTR" },
  { id: "comparison-ai-mentions", fr: "Comparatifs & mentions IA", en: "Comparisons & AI mentions" },
  { id: "cta-conversion", fr: "Conversion CTA", en: "CTA conversion" },
  { id: "gbp-calls", fr: "Appels fiche Google Business", en: "Google Business Profile calls" },
  { id: "internal-linking", fr: "Maillage interne", en: "Internal linking" },
  { id: "campaign-leads", fr: "Leads de campagne", en: "Campaign leads" },
  { id: "onboarding-activation", fr: "Activation onboarding", en: "Onboarding activation" },
  { id: "content-refresh", fr: "Mise à jour de contenu", en: "Content refresh" },
];

const MEASUREMENT_DESIGNS = [
  { id: "before-after", fr: "Avant / Après", en: "Before / After" },
  { id: "holdout", fr: "Groupe témoin (Holdout)", en: "Holdout" },
  { id: "ab", fr: "Test A/B", en: "A/B Test" },
];

const DECISION_TYPES = [
  { id: "retain", fr: "Conserver (Retain)", en: "Retain" },
  { id: "revise", fr: "Réviser (Revise)", en: "Revise" },
  { id: "stop", fr: "Arrêter (Stop)", en: "Stop" },
  { id: "roll-back", fr: "Annuler / Roll back", en: "Roll back" },
];

const COPY = {
  fr: {
    eyebrow: "Studio d’expérimentation de croissance · G06",
    title: "Expériences de croissance",
    subtitle: "Déclarez l’hypothèse, vérifiez la disponibilité des données, liez une intervention versionnée, cadrez le plan de mesure et enregistrez la décision dans la mémoire projet.",
    honestyTag: "Méthode rigoureuse",
    honestyText: "Une observation n’est jamais une conclusion causale. Chaque expérience reste explicite sur sa fenêtre, ses facteurs de confusion et son intervalle d’incertitude.",
    readOnly: "Mode lecture seule : vous pouvez inspecter toutes les expériences, disponibilités, interventions, mesures et la mémoire projet. Un rôle administrateur d’espace (tenant-admin) est requis pour créer, approuver ou modifier.",
    refresh: "Actualiser",
    newExperiment: "Nouvelle expérience",
    kpiExperiments: "Expériences",
    kpiInterventions: "Interventions",
    kpiPlans: "Plans de mesure",
    kpiDecisions: "Décisions & mémoire",
    approvedCount: (a, d) => `${a} approuvée(s) · ${d} brouillon(s)`,
    interventionsMeta: (p, r) => `${p} paire(s) · ${r} avec reçu durable`,
    plansMeta: (ok, res) => `${ok} taille suffisante · ${res} résultat(s)`,
    decisionsMeta: (b) => `Retain ${b.retain || 0} · Revise ${b.revise || 0} · Stop ${b.stop || 0} · Roll back ${b["roll-back"] || 0}`,
    railTitle: "Portefeuille d’expériences",
    searchLabel: "Filtrer les expériences",
    searchPlaceholder: "Rechercher par ID, nom, KPI, propriétaire…",
    filterAll: "Toutes",
    filterDraft: "Brouillons",
    filterApproved: "Approuvées",
    noExperiments: "Aucune expérience ne correspond à ce filtre. Créez un brouillon pour démarrer.",
    statusDraft: "Brouillon",
    statusApproved: "Approuvée",
    slice01: "G06.01 · Brouillon & approbation",
    slice02: "G06.02 · Interventions Action Center",
    slice03: "G06.03 · Plan de mesure & observations",
    slice04: "G06.04 · Décision & mémoire projet",
    selectOrCreate: "Sélectionnez une expérience dans la liste ou créez un nouveau brouillon.",
    editDraft: "Modifier le brouillon",
    cancelEdit: "Annuler",
    checkAvailability: "Vérifier la disponibilité",
    deleteExperiment: "Supprimer",
    confirmDeleteExp: (id) => `Supprimer l’expérience « ${id} » ?`,
    confirmDeleteItem: (id) => `Supprimer l’enregistrement « ${id} » ?`,
    draftResetNote: "Enregistrer une modification sur une expérience déjà approuvée la repasse en brouillon et efface son approbation précédente.",
    saveDraft: "Enregistrer le brouillon",
    approveTitle: "Approuver l’expérience",
    approveHint: "L’approbation exige une justification écrite et recalcule la disponibilité des événements dans la fenêtre. Elle est refusée si aucun événement de référence n’est disponible.",
    approvalRationale: "Justification d’approbation (obligatoire)",
    approveBtn: "Approuver l’expérience",
    approvedByLine: (by, at) => `Approuvée par ${by || "—"} le ${at || "—"}`,
    availabilityTitle: "Disponibilité des données de référence",
    availableYes: "Disponible",
    availableNo: "Indisponible",
    eventsInWindow: "Événements dans la fenêtre",
    kindsPresent: "Types présents",
    eventRange: "Plage observée",
    none: "Aucun",
    fieldId: "Identifiant (ID)",
    fieldTemplate: "Modèle d’expérience",
    fieldLabel: "Libellé",
    fieldObjective: "Objectif",
    fieldHypothesis: "Hypothèse",
    fieldIntervention: "Intervention prévue",
    fieldBaseline: "Référence (Baseline)",
    fieldKpi: "KPI principal",
    fieldOwner: "Propriétaire",
    fieldBudget: "Budget (unités mineures, ex. centimes)",
    fieldCurrency: "Devise (ISO 4217)",
    fieldWindowStart: "Début de fenêtre",
    fieldWindowEnd: "Fin de fenêtre",
    fieldNote: "Note (optionnelle)",
    fieldCreated: "Créée par / le",
    fieldApprovalRationale: "Justification d’approbation",
    minorUnits: (n) => `${n} unités mineures`,
    interventionsNeedApproval: "Approuvez d’abord l’expérience avant de lier une intervention versionnée depuis le Centre d’actions.",
    noInterventions: "Aucune intervention versionnée déclarée pour cette expérience.",
    addIntervention: "Lier une intervention versionnée",
    saveIntervention: "Enregistrer l’intervention",
    fieldActionId: "ID d’action (Centre d’actions, act-…)",
    fieldChange: "Changement appliqué",
    fieldCohort: "Cohorte ciblée",
    fieldReviewedBy: "Relu par",
    fieldReceipt: "Reçu durable (optionnel au départ)",
    declareReceipt: "Déclarer le reçu",
    receiptPlaceholder: "Référence immuable du reçu (ex. deploy-2026-12-25)",
    receiptDurableHint: "Déclaré une seule fois par version (immuable).",
    receiptMissing: "Aucun reçu déclaré",
    versionLabel: (v) => `v${v}`,
    planNeedApproval: "Approuvez d’abord l’expérience pour déclarer un plan de mesure.",
    noPlans: "Aucun plan de mesure déclaré pour cette expérience.",
    addPlan: "Déclarer un plan de mesure",
    savePlan: "Enregistrer le plan",
    fieldDesign: "Protocole de mesure",
    fieldExposureSplit: "Répartition d’exposition (% traité, 1–99)",
    exposureDisabledHint: "Non applicable au protocole Avant / Après (omis automatiquement).",
    fieldBaselineRate: "Taux de référence (0 < p < 1, ex. 0.05)",
    fieldMdeRate: "Effet minimum détectable (MDE, ex. 0.01)",
    fieldSampleSize: "Taille d’échantillon prévue",
    fieldConfounders: "Facteurs de confusion déclarés (un par ligne, min. 1)",
    samplePreview: (perGroup, total, ok) => `Estimation (α=0,05, puissance 80 %) : ${perGroup} / groupe · ${total} au total (${ok ? "échantillon suffisant" : "échantillon insuffisant"})`,
    sampleAdequate: "Taille suffisante",
    sampleInsufficient: "Taille insuffisante",
    requiredLabel: (perGroup, total) => `Requis : ${perGroup} / groupe (${total} au total)`,
    confoundersTitle: "Facteurs de confusion",
    resultsTitle: "Résultats observés",
    resultsHonesty: "Une observation, jamais une conclusion causale.",
    noResults: "Aucun résultat observé enregistré pour ce plan.",
    addResult: "Enregistrer un résultat observé",
    saveResult: "Enregistrer l’observation",
    fieldObserved: "Valeur observée",
    fieldCiLower: "Borne inférieure (IC)",
    fieldCiUpper: "Borne supérieure (IC)",
    decisionNeedPlan: "Approuvez l’expérience et déclarez au moins un plan de mesure avant d’enregistrer une décision.",
    noDecisions: "Aucune décision enregistrée pour cette expérience.",
    addDecision: "Déclarer une décision",
    saveDecision: "Enregistrer la décision",
    fieldPlanId: "Plan de mesure lié",
    fieldDecision: "Décision",
    fieldRationale: "Justification écrite (obligatoire)",
    fieldLearning: "Apprentissage pour la mémoire projet (obligatoire)",
    memoryTitle: "Mémoire projet (G06.04)",
    memoryScopeExp: "Cette expérience",
    memoryScopeAll: "Tout l’espace",
    noMemory: "Aucun apprentissage enregistré dans la mémoire projet pour ce périmètre.",
    loading: "Chargement du studio d’expérimentation…",
    savedOk: (msg) => msg || "Enregistré.",
    deletedOk: (id) => `Supprimé : ${id}.`,
    loadError: (msg) => `Impossible de charger le studio d’expérimentation : ${msg}`,
    actionError: (msg) => `Erreur : ${msg}`,
    validationMissing: "Veuillez renseigner tous les champs obligatoires avec des valeurs valides.",
  },
  en: {
    eyebrow: "Growth Experimentation Studio · G06",
    title: "Growth experiments",
    subtitle: "Declare the hypothesis, verify baseline availability, link a versioned intervention, specify the measurement design, and record the decision in Project Memory.",
    honestyTag: "Explicit discipline",
    honestyText: "An observation is never a causal conclusion. Every experiment stays explicit about its window, declared confounders, and uncertainty bounds.",
    readOnly: "Read-only mode: you can inspect all experiments, availability checks, interventions, measurement plans/results, and Project Memory. A tenant-admin role is required to create, approve, or modify records.",
    refresh: "Refresh",
    newExperiment: "New experiment",
    kpiExperiments: "Experiments",
    kpiInterventions: "Interventions",
    kpiPlans: "Measurement plans",
    kpiDecisions: "Decisions & memory",
    approvedCount: (a, d) => `${a} approved · ${d} draft(s)`,
    interventionsMeta: (p, r) => `${p} pair(s) · ${r} with durable receipt`,
    plansMeta: (ok, res) => `${ok} adequate sample · ${res} result(s)`,
    decisionsMeta: (b) => `Retain ${b.retain || 0} · Revise ${b.revise || 0} · Stop ${b.stop || 0} · Roll back ${b["roll-back"] || 0}`,
    railTitle: "Experiment portfolio",
    searchLabel: "Filter experiments",
    searchPlaceholder: "Search by ID, label, KPI, owner…",
    filterAll: "All",
    filterDraft: "Drafts",
    filterApproved: "Approved",
    noExperiments: "No experiment matches this filter. Create a draft to get started.",
    statusDraft: "Draft",
    statusApproved: "Approved",
    slice01: "G06.01 · Draft & approval",
    slice02: "G06.02 · Action Center interventions",
    slice03: "G06.03 · Measurement design & observations",
    slice04: "G06.04 · Decision & Project Memory",
    selectOrCreate: "Select an experiment from the list or create a new draft.",
    editDraft: "Edit draft",
    cancelEdit: "Cancel",
    checkAvailability: "Check availability",
    deleteExperiment: "Delete",
    confirmDeleteExp: (id) => `Delete experiment "${id}"?`,
    confirmDeleteItem: (id) => `Delete record "${id}"?`,
    draftResetNote: "Saving changes to an already approved experiment resets its status to draft and clears the previous approval.",
    saveDraft: "Save draft",
    approveTitle: "Approve experiment",
    approveHint: "Approval requires a written rationale and recomputes baseline event availability in the window. It is refused if no baseline events are available.",
    approvalRationale: "Approval rationale (required)",
    approveBtn: "Approve experiment",
    approvedByLine: (by, at) => `Approved by ${by || "—"} on ${at || "—"}`,
    availabilityTitle: "Baseline data availability",
    availableYes: "Available",
    availableNo: "Unavailable",
    eventsInWindow: "Events in window",
    kindsPresent: "Kinds present",
    eventRange: "Observed range",
    none: "None",
    fieldId: "Identifier (ID)",
    fieldTemplate: "Experiment template",
    fieldLabel: "Label",
    fieldObjective: "Objective",
    fieldHypothesis: "Hypothesis",
    fieldIntervention: "Planned intervention",
    fieldBaseline: "Baseline",
    fieldKpi: "Primary KPI",
    fieldOwner: "Owner",
    fieldBudget: "Budget (minor units, e.g. cents)",
    fieldCurrency: "Currency (ISO 4217)",
    fieldWindowStart: "Window start",
    fieldWindowEnd: "Window end",
    fieldNote: "Note (optional)",
    fieldCreated: "Created by / at",
    fieldApprovalRationale: "Approval rationale",
    minorUnits: (n) => `${n} minor units`,
    interventionsNeedApproval: "Approve the experiment first before linking a versioned intervention from Action Center.",
    noInterventions: "No versioned intervention declared for this experiment yet.",
    addIntervention: "Link versioned intervention",
    saveIntervention: "Save intervention",
    fieldActionId: "Action Center ID (act-…)",
    fieldChange: "Applied change",
    fieldCohort: "Target cohort",
    fieldReviewedBy: "Reviewed by",
    fieldReceipt: "Durable receipt (optional initially)",
    declareReceipt: "Declare receipt",
    receiptPlaceholder: "Immutable receipt reference (e.g. deploy-2026-12-25)",
    receiptDurableHint: "Declared once per version (durable, never replaced).",
    receiptMissing: "No receipt declared",
    versionLabel: (v) => `v${v}`,
    planNeedApproval: "Approve the experiment first to declare a measurement design.",
    noPlans: "No measurement plan declared for this experiment yet.",
    addPlan: "Declare measurement plan",
    savePlan: "Save plan",
    fieldDesign: "Measurement design",
    fieldExposureSplit: "Exposure split (% treated, 1–99)",
    exposureDisabledHint: "Not applicable to before/after design (omitted automatically).",
    fieldBaselineRate: "Baseline rate (0 < p < 1, e.g. 0.05)",
    fieldMdeRate: "Minimum detectable effect (MDE, e.g. 0.01)",
    fieldSampleSize: "Planned sample size",
    fieldConfounders: "Declared confounders (one per line, min. 1)",
    samplePreview: (perGroup, total, ok) => `Estimate (α=0.05, 80% power): ${perGroup} / group · ${total} total (${ok ? "adequate sample" : "insufficient sample"})`,
    sampleAdequate: "Adequate sample",
    sampleInsufficient: "Insufficient sample",
    requiredLabel: (perGroup, total) => `Required: ${perGroup} / group (${total} total)`,
    confoundersTitle: "Declared confounders",
    resultsTitle: "Observed results",
    resultsHonesty: "An observation, never a causal conclusion.",
    noResults: "No observed result recorded for this plan yet.",
    addResult: "Record observed result",
    saveResult: "Save observation",
    fieldObserved: "Observed value",
    fieldCiLower: "Lower bound (CI)",
    fieldCiUpper: "Upper bound (CI)",
    decisionNeedPlan: "Approve the experiment and declare at least one measurement plan before recording a decision.",
    noDecisions: "No decision recorded for this experiment yet.",
    addDecision: "Declare decision",
    saveDecision: "Save decision",
    fieldPlanId: "Linked measurement plan",
    fieldDecision: "Decision",
    fieldRationale: "Written rationale (required)",
    fieldLearning: "Learning for Project Memory (required)",
    memoryTitle: "Project Memory (G06.04)",
    memoryScopeExp: "This experiment",
    memoryScopeAll: "Entire workspace",
    noMemory: "No learning recorded in Project Memory for this scope yet.",
    loading: "Loading Experimentation Studio…",
    savedOk: (msg) => msg || "Saved.",
    deletedOk: (id) => `Deleted: ${id}.`,
    loadError: (msg) => `Could not load Experimentation Studio: ${msg}`,
    actionError: (msg) => `Error: ${msg}`,
    validationMissing: "Please complete all required fields with valid values.",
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

function formatBudget(minorUnits, currency, lang) {
  if (!Number.isFinite(Number(minorUnits))) return "—";
  const amount = Number(minorUnits) / 100;
  const code = (currency || "EUR").toUpperCase();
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

function estimateRequiredSample(baselineRate, mdeRate) {
  const p1 = Number(baselineRate);
  const mde = Number(mdeRate);
  if (!Number.isFinite(p1) || !Number.isFinite(mde) || p1 <= 0 || p1 >= 1 || mde === 0) return null;
  const p2 = p1 + mde;
  if (p2 <= 0 || p2 >= 1) return null;
  const pbar = (p1 + p2) / 2;
  const zAlpha = 1.959963984540054;
  const zBeta = 0.8416212335729143;
  const num = (zAlpha * Math.sqrt(2 * pbar * (1 - pbar)) + zBeta * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) ** 2;
  const perGroup = Math.ceil(num / (mde * mde));
  return { perGroup, total: perGroup * 2 };
}

function templateLabel(id, lang) {
  const match = EXPERIMENT_TEMPLATES.find((t) => t.id === id);
  return match ? match[lang] : id || "—";
}

function designLabel(id, lang) {
  const match = MEASUREMENT_DESIGNS.find((d) => d.id === id);
  return match ? match[lang] : id || "—";
}

function decisionLabel(id, lang) {
  const match = DECISION_TYPES.find((d) => d.id === id);
  return match ? match[lang] : id || "—";
}

function decisionBadgeClass(id) {
  if (id === "retain") return "exp-badge exp-badge-ok";
  if (id === "revise") return "exp-badge exp-badge-info";
  if (id === "stop") return "exp-badge exp-badge-warn";
  return "exp-badge exp-badge-stop";
}

function makeField(id, labelText, inputEl, full = false, hint = null) {
  inputEl.id = id;
  return el(
    "div",
    { class: full ? "exp-field is-full" : "exp-field" },
    el("label", { for: id }, labelText),
    inputEl,
    hint ? el("p", { class: "exp-hint" }, hint) : null,
  );
}

export async function renderExperimentationStudio({ api, state, lang = LANG }) {
  const l = lang === "en" ? "en" : "fr";
  const t = COPY[l];
  const isAdmin = state?.me?.role === "tenant-admin";

  const root = el("section", { class: "exp-studio", "aria-label": t.title });
  const statusBar = el("div", { class: "exp-status", role: "status", "aria-live": "polite", hidden: true });

  const ui = {
    experiments: [],
    interventions: [],
    interventionSummary: { interventions: 0, pairs: 0, withReceipt: 0 },
    plans: [],
    planSummary: { plans: 0, adequatePlans: 0, results: 0 },
    resultsByPlan: new Map(),
    decisions: [],
    decisionSummary: { decisions: 0, byDecision: {} },
    memoryEntries: [],
    actions: [],
    selectedId: null,
    filterStatus: "all",
    search: "",
    editingDraft: false,
    creatingNew: false,
    memoryScope: "experiment",
    availabilityOverride: new Map(),
  };

  function setStatus(message, tone = "info") {
    statusBar.textContent = message;
    statusBar.className = `exp-status${tone === "ok" ? " is-ok" : tone === "err" ? " is-err" : ""}`;
    statusBar.hidden = !message;
  }

  async function loadResultsForExperiment(experimentId) {
    const expPlans = ui.plans.filter((p) => p.experimentId === experimentId);
    await Promise.all(
      expPlans.map(async (plan) => {
        try {
          const data = await api("/experiment-measurements/result-list", { planId: plan.id });
          ui.resultsByPlan.set(plan.id, Array.isArray(data?.results) ? data.results : []);
        } catch {
          ui.resultsByPlan.set(plan.id, []);
        }
      }),
    );
  }

  async function loadMemory() {
    try {
      const payload = ui.memoryScope === "experiment" && ui.selectedId ? { experimentId: ui.selectedId } : {};
      const data = await api("/experiment-decisions/memory", payload);
      ui.memoryEntries = Array.isArray(data?.memory?.entries) ? data.memory.entries : [];
    } catch {
      ui.memoryEntries = [];
    }
  }

  async function loadAll() {
    const [expRes, intRes, planRes, decRes, actionsRes] = await Promise.all([
      api("/experiments/draft-list", {}),
      api("/experiment-interventions/list", {}),
      api("/experiment-measurements/plan-list", {}),
      api("/experiment-decisions/list", {}),
      api("/actions/unified", {}).catch(() => ({ actions: [] })),
    ]);

    ui.experiments = Array.isArray(expRes?.experiments) ? expRes.experiments : [];
    ui.interventions = Array.isArray(intRes?.interventions) ? intRes.interventions : [];
    ui.interventionSummary = intRes?.summary || { interventions: ui.interventions.length, pairs: 0, withReceipt: 0 };
    ui.plans = Array.isArray(planRes?.plans) ? planRes.plans : [];
    ui.planSummary = planRes?.summary || { plans: ui.plans.length, adequatePlans: 0, results: 0 };
    ui.decisions = Array.isArray(decRes?.decisions) ? decRes.decisions : [];
    ui.decisionSummary = decRes?.summary || { decisions: ui.decisions.length, byDecision: {} };
    ui.actions = Array.isArray(actionsRes?.actions) ? actionsRes.actions : [];

    if (!ui.creatingNew) {
      const exists = ui.experiments.some((e) => e.id === ui.selectedId);
      if (!exists) ui.selectedId = ui.experiments[0]?.id || null;
    }

    if (ui.selectedId) {
      await loadResultsForExperiment(ui.selectedId);
    }
    await loadMemory();
  }

  function filteredExperiments() {
    const q = ui.search.trim().toLowerCase();
    return ui.experiments.filter((exp) => {
      if (ui.filterStatus !== "all" && exp.status !== ui.filterStatus) return false;
      if (!q) return true;
      return [exp.id, exp.label, exp.kpi, exp.owner, exp.templateId, exp.objective]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }

  function renderDraftForm(existing) {
    const isEdit = Boolean(existing);
    const idInput = el("input", { type: "text", name: "id", value: existing?.id || "", required: true, placeholder: "exp-product-cta-01" });
    const templateSelect = el(
      "select",
      { name: "templateId", required: true },
      ...EXPERIMENT_TEMPLATES.map((tpl) =>
        el("option", { value: tpl.id, selected: (existing?.templateId || EXPERIMENT_TEMPLATES[0].id) === tpl.id }, tpl[l]),
      ),
    );
    const labelInput = el("input", { type: "text", name: "label", value: existing?.label || "", required: true });
    const objectiveInput = el("textarea", { name: "objective", required: true }, existing?.objective || "");
    const hypothesisInput = el("textarea", { name: "hypothesis", required: true }, existing?.hypothesis || "");
    const interventionInput = el("textarea", { name: "intervention", required: true }, existing?.intervention || "");
    const baselineInput = el("textarea", { name: "baseline", required: true }, existing?.baseline || "");
    const kpiInput = el("input", { type: "text", name: "kpi", value: existing?.kpi || "", required: true, placeholder: "checkout_conversion_rate" });
    const ownerInput = el("input", { type: "text", name: "owner", value: existing?.owner || state?.me?.email || "", required: true });
    const budgetInput = el("input", { type: "number", name: "budget", min: "0", step: "1", value: existing?.budget != null ? String(existing.budget) : "0", required: true });
    const currencyInput = el("input", { type: "text", name: "budgetCurrency", maxlength: "3", value: existing?.budgetCurrency || "EUR", required: true });
    const startInput = el("input", { type: "date", name: "windowStart", value: existing?.windowStart || "", required: true });
    const endInput = el("input", { type: "date", name: "windowEnd", value: existing?.windowEnd || "", required: true });
    const noteInput = el("input", { type: "text", name: "note", value: existing?.note || "" });

    const form = el(
      "form",
      {
        class: "exp-form",
        onSubmit: async (ev) => {
          ev.preventDefault();
          const payload = {
            id: idInput.value.trim(),
            templateId: templateSelect.value,
            label: labelInput.value.trim(),
            objective: objectiveInput.value.trim(),
            hypothesis: hypothesisInput.value.trim(),
            intervention: interventionInput.value.trim(),
            baseline: baselineInput.value.trim(),
            kpi: kpiInput.value.trim(),
            owner: ownerInput.value.trim(),
            budget: Number(budgetInput.value),
            budgetCurrency: currencyInput.value.trim().toUpperCase(),
            windowStart: startInput.value.trim(),
            windowEnd: endInput.value.trim(),
            ...(noteInput.value.trim() ? { note: noteInput.value.trim() } : {}),
          };
          if (!payload.id || !payload.label || !payload.objective || !payload.hypothesis || !payload.kpi || !payload.windowStart || !payload.windowEnd) {
            setStatus(t.validationMissing, "err");
            return;
          }
          try {
            const res = await api("/experiments/draft-save", payload);
            ui.selectedId = res?.experiment?.id || payload.id;
            ui.creatingNew = false;
            ui.editingDraft = false;
            await loadAll();
            setStatus(t.savedOk(res?.note), "ok");
            draw();
          } catch (err) {
            setStatus(t.actionError(err?.message || String(err)), "err");
          }
        },
      },
      isEdit && existing?.status === "approved" ? el("p", { class: "exp-hint" }, t.draftResetNote) : null,
      el(
        "div",
        { class: "exp-form-grid" },
        makeField("exp-f-id", t.fieldId, idInput),
        makeField("exp-f-tpl", t.fieldTemplate, templateSelect),
        makeField("exp-f-label", t.fieldLabel, labelInput, true),
        makeField("exp-f-obj", t.fieldObjective, objectiveInput, true),
        makeField("exp-f-hyp", t.fieldHypothesis, hypothesisInput, true),
        makeField("exp-f-int", t.fieldIntervention, interventionInput, true),
        makeField("exp-f-base", t.fieldBaseline, baselineInput, true),
        makeField("exp-f-kpi", t.fieldKpi, kpiInput),
        makeField("exp-f-owner", t.fieldOwner, ownerInput),
        makeField("exp-f-budget", t.fieldBudget, budgetInput),
        makeField("exp-f-curr", t.fieldCurrency, currencyInput),
        makeField("exp-f-start", t.fieldWindowStart, startInput),
        makeField("exp-f-end", t.fieldWindowEnd, endInput),
        makeField("exp-f-note", t.fieldNote, noteInput, true),
      ),
      el(
        "div",
        { class: "exp-btn-row" },
        el("button", { type: "submit", class: "exp-btn-primary" }, t.saveDraft),
        el(
          "button",
          {
            type: "button",
            class: "exp-btn-secondary",
            onClick: () => {
              ui.creatingNew = false;
              ui.editingDraft = false;
              draw();
            },
          },
          t.cancelEdit,
        ),
      ),
    );
    return form;
  }

  function renderSlice01(selected) {
    const card = el(
      "section",
      { class: "exp-card", "aria-labelledby": "exp-s01-title" },
      el(
        "div",
        { class: "exp-card-head" },
        el("h3", { id: "exp-s01-title", class: "exp-card-title" }, selected && !ui.creatingNew ? selected.label : t.newExperiment),
        el("span", { class: "exp-slice-tag" }, t.slice01),
      ),
    );

    if (ui.creatingNew && isAdmin) {
      card.append(renderDraftForm(null));
      return card;
    }

    if (!selected) {
      card.append(el("p", { class: "exp-empty" }, t.selectOrCreate));
      return card;
    }

    const avail = ui.availabilityOverride.get(selected.id) || selected.availability;

    const actionsRow = el(
      "div",
      { class: "exp-btn-row" },
      el(
        "button",
        {
          type: "button",
          class: "exp-btn-secondary",
          onClick: async () => {
            try {
              const res = await api("/experiments/availability-check", { id: selected.id });
              if (res?.availability) ui.availabilityOverride.set(selected.id, res.availability);
              setStatus(t.savedOk(res?.note), "ok");
              draw();
            } catch (err) {
              setStatus(t.actionError(err?.message || String(err)), "err");
            }
          },
        },
        t.checkAvailability,
      ),
      isAdmin
        ? el(
            "button",
            {
              type: "button",
              class: "exp-btn-secondary",
              onClick: () => {
                ui.editingDraft = !ui.editingDraft;
                draw();
              },
            },
            ui.editingDraft ? t.cancelEdit : t.editDraft,
          )
        : null,
      isAdmin
        ? el(
            "button",
            {
              type: "button",
              class: "exp-btn-danger",
              onClick: async () => {
                if (typeof window.confirm === "function" && !window.confirm(t.confirmDeleteExp(selected.id))) return;
                try {
                  await api("/experiments/draft-delete", { id: selected.id });
                  ui.selectedId = null;
                  ui.editingDraft = false;
                  await loadAll();
                  setStatus(t.deletedOk(selected.id), "ok");
                  draw();
                } catch (err) {
                  setStatus(t.actionError(err?.message || String(err)), "err");
                }
              },
            },
            t.deleteExperiment,
          )
        : null,
    );

    const dl = el(
      "div",
      { class: "exp-detail-grid" },
      el("div", { class: "exp-dl-item" }, el("span", { class: "exp-dl-label" }, t.fieldId), el("span", { class: "exp-dl-value" }, selected.id)),
      el("div", { class: "exp-dl-item" }, el("span", { class: "exp-dl-label" }, t.fieldTemplate), el("span", { class: "exp-dl-value" }, templateLabel(selected.templateId, l))),
      el("div", { class: "exp-dl-item" }, el("span", { class: "exp-dl-label" }, t.fieldKpi), el("span", { class: "exp-dl-value" }, selected.kpi)),
      el("div", { class: "exp-dl-item" }, el("span", { class: "exp-dl-label" }, t.fieldOwner), el("span", { class: "exp-dl-value" }, selected.owner)),
      el(
        "div",
        { class: "exp-dl-item" },
        el("span", { class: "exp-dl-label" }, t.fieldBudget),
        el("span", { class: "exp-dl-value" }, `${formatBudget(selected.budget, selected.budgetCurrency, l)} (${t.minorUnits(selected.budget)} · ${selected.budgetCurrency})`),
      ),
      el("div", { class: "exp-dl-item" }, el("span", { class: "exp-dl-label" }, `${t.fieldWindowStart} → ${t.fieldWindowEnd}`), el("span", { class: "exp-dl-value" }, `${selected.windowStart} → ${selected.windowEnd}`)),
      el("div", { class: "exp-dl-item is-full" }, el("span", { class: "exp-dl-label" }, t.fieldObjective), el("span", { class: "exp-dl-value" }, selected.objective)),
      el("div", { class: "exp-dl-item is-full" }, el("span", { class: "exp-dl-label" }, t.fieldHypothesis), el("span", { class: "exp-dl-value" }, selected.hypothesis)),
      el("div", { class: "exp-dl-item is-full" }, el("span", { class: "exp-dl-label" }, t.fieldIntervention), el("span", { class: "exp-dl-value" }, selected.intervention)),
      el("div", { class: "exp-dl-item is-full" }, el("span", { class: "exp-dl-label" }, t.fieldBaseline), el("span", { class: "exp-dl-value" }, selected.baseline)),
      selected.note ? el("div", { class: "exp-dl-item is-full" }, el("span", { class: "exp-dl-label" }, t.fieldNote), el("span", { class: "exp-dl-value" }, selected.note)) : null,
      el("div", { class: "exp-dl-item" }, el("span", { class: "exp-dl-label" }, t.fieldCreated), el("span", { class: "exp-dl-value" }, `${selected.createdBy || "—"} · ${selected.createdAt || "—"}`)),
      selected.status === "approved"
        ? el(
            "div",
            { class: "exp-dl-item" },
            el("span", { class: "exp-dl-label" }, t.fieldApprovalRationale),
            el("span", { class: "exp-dl-value" }, `${selected.approvalRationale || "—"} (${t.approvedByLine(selected.approvedBy, selected.approvedAt)})`),
          )
        : null,
    );

    card.append(actionsRow, dl);

    if (avail) {
      card.append(
        el(
          "div",
          { class: "exp-availability-box" },
          el(
            "div",
            { class: "exp-record-head" },
            el("strong", {}, t.availabilityTitle),
            el("span", { class: avail.available ? "exp-badge exp-badge-ok" : "exp-badge exp-badge-err" }, avail.available ? t.availableYes : t.availableNo),
          ),
          el(
            "div",
            { class: "exp-meta-row" },
            el("span", {}, `${t.eventsInWindow} : ${avail.eventsInWindow}`),
            el("span", {}, `${t.kindsPresent} : ${avail.kindsPresent?.length ? avail.kindsPresent.join(", ") : t.none}`),
            el("span", {}, `${t.eventRange} : ${avail.firstEventAt || "—"} → ${avail.lastEventAt || "—"}`),
          ),
        ),
      );
    }

    if (ui.editingDraft && isAdmin) {
      card.append(renderDraftForm(selected));
    }

    if (isAdmin && selected.status === "draft") {
      const rationaleInput = el("textarea", { name: "approvalRationale", required: true });
      card.append(
        el(
          "form",
          {
            class: "exp-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              const approvalRationale = rationaleInput.value.trim();
              if (!approvalRationale) {
                setStatus(t.validationMissing, "err");
                return;
              }
              try {
                const res = await api("/experiments/approve", { id: selected.id, approvalRationale });
                await loadAll();
                setStatus(t.savedOk(res?.note), "ok");
                draw();
              } catch (err) {
                setStatus(t.actionError(err?.message || String(err)), "err");
              }
            },
          },
          el("strong", {}, t.approveTitle),
          el("p", { class: "exp-hint" }, t.approveHint),
          makeField("exp-f-rationale", t.approvalRationale, rationaleInput, true),
          el("div", { class: "exp-btn-row" }, el("button", { type: "submit", class: "exp-btn-primary" }, t.approveBtn)),
        ),
      );
    }

    return card;
  }

  function renderSlice02(selected) {
    const items = selected ? ui.interventions.filter((i) => i.experimentId === selected.id) : [];
    const card = el(
      "section",
      { class: "exp-card", "aria-labelledby": "exp-s02-title" },
      el(
        "div",
        { class: "exp-card-head" },
        el("h3", { id: "exp-s02-title", class: "exp-card-title" }, t.kpiInterventions),
        el("span", { class: "exp-slice-tag" }, t.slice02),
      ),
    );

    if (!selected) {
      card.append(el("p", { class: "exp-empty" }, t.selectOrCreate));
      return card;
    }

    if (items.length === 0) {
      card.append(el("p", { class: "exp-empty" }, t.noInterventions));
    } else {
      const list = el("div", { class: "exp-records" });
      for (const item of items) {
        const rec = el(
          "article",
          { class: "exp-record" },
          el(
            "div",
            { class: "exp-record-head" },
            el("span", { class: "exp-record-title" }, `${item.id} · ${t.versionLabel(item.version)}`),
            el(
              "div",
              { class: "exp-meta-row" },
              el("span", { class: "exp-badge exp-badge-info" }, item.actionId),
              el("span", { class: item.receipt ? "exp-badge exp-badge-ok" : "exp-badge exp-badge-warn" }, item.receipt ? item.receipt : t.receiptMissing),
            ),
          ),
          el("div", { class: "exp-meta-row" }, el("span", {}, `${t.fieldChange} : ${item.change}`)),
          el(
            "div",
            { class: "exp-meta-row" },
            el("span", {}, `${t.fieldCohort} : ${item.cohort}`),
            el("span", {}, `${t.fieldReviewedBy} : ${item.reviewedBy}`),
            el("span", {}, `Plan : ${item.planId}`),
            item.receiptDeclaredAt ? el("span", {}, `Reçu : ${item.receiptDeclaredAt}`) : null,
            item.note ? el("span", {}, `${t.fieldNote} : ${item.note}`) : null,
          ),
        );

        if (isAdmin && !item.receipt) {
          const receiptInput = el("input", { type: "text", placeholder: t.receiptPlaceholder, "aria-label": t.declareReceipt, required: true });
          rec.append(
            el(
              "form",
              {
                class: "exp-inline-form",
                onSubmit: async (ev) => {
                  ev.preventDefault();
                  const receipt = receiptInput.value.trim();
                  if (!receipt) return;
                  try {
                    const res = await api("/experiment-interventions/receipt", { id: item.id, receipt });
                    await loadAll();
                    setStatus(t.savedOk(res?.note), "ok");
                    draw();
                  } catch (err) {
                    setStatus(t.actionError(err?.message || String(err)), "err");
                  }
                },
              },
              receiptInput,
              el("button", { type: "submit", class: "exp-btn-primary" }, t.declareReceipt),
            ),
            el("p", { class: "exp-hint" }, t.receiptDurableHint),
          );
        }

        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "exp-btn-row" },
              el(
                "button",
                {
                  type: "button",
                  class: "exp-btn-danger",
                  onClick: async () => {
                    if (typeof window.confirm === "function" && !window.confirm(t.confirmDeleteItem(item.id))) return;
                    try {
                      await api("/experiment-interventions/delete", { id: item.id });
                      await loadAll();
                      setStatus(t.deletedOk(item.id), "ok");
                      draw();
                    } catch (err) {
                      setStatus(t.actionError(err?.message || String(err)), "err");
                    }
                  },
                },
                t.deleteExperiment,
              ),
            ),
          );
        }

        list.append(rec);
      }
      card.append(list);
    }

    if (isAdmin) {
      if (selected.status !== "approved") {
        card.append(el("p", { class: "exp-hint" }, t.interventionsNeedApproval));
      } else {
        const datalistId = "exp-actions-datalist";
        const datalist = el(
          "datalist",
          { id: datalistId },
          ...ui.actions.filter((a) => a?.id && !a.conflict).map((a) => el("option", { value: a.id }, a.title || a.id)),
        );
        const idInput = el("input", { type: "text", name: "id", required: true, placeholder: "int-01" });
        const actionInput = el("input", { type: "text", name: "actionId", list: datalistId, required: true, placeholder: "act-0123456789abcdef" });
        const changeInput = el("textarea", { name: "change", required: true });
        const cohortInput = el("input", { type: "text", name: "cohort", required: true, placeholder: "FR organic visitors" });
        const reviewedInput = el("input", { type: "text", name: "reviewedBy", value: state?.me?.email || "", required: true });
        const receiptInput = el("input", { type: "text", name: "receipt" });
        const noteInput = el("input", { type: "text", name: "note" });

        card.append(
          datalist,
          el(
            "form",
            {
              class: "exp-form",
              onSubmit: async (ev) => {
                ev.preventDefault();
                const payload = {
                  id: idInput.value.trim(),
                  experimentId: selected.id,
                  actionId: actionInput.value.trim(),
                  change: changeInput.value.trim(),
                  cohort: cohortInput.value.trim(),
                  reviewedBy: reviewedInput.value.trim(),
                  ...(receiptInput.value.trim() ? { receipt: receiptInput.value.trim() } : {}),
                  ...(noteInput.value.trim() ? { note: noteInput.value.trim() } : {}),
                };
                if (!payload.id || !payload.actionId || !payload.change || !payload.cohort || !payload.reviewedBy) {
                  setStatus(t.validationMissing, "err");
                  return;
                }
                try {
                  const res = await api("/experiment-interventions/save", payload);
                  await loadAll();
                  setStatus(t.savedOk(res?.note), "ok");
                  draw();
                } catch (err) {
                  setStatus(t.actionError(err?.message || String(err)), "err");
                }
              },
            },
            el("strong", {}, t.addIntervention),
            el(
              "div",
              { class: "exp-form-grid" },
              makeField("exp-int-id", t.fieldId, idInput),
              makeField("exp-int-act", t.fieldActionId, actionInput),
              makeField("exp-int-change", t.fieldChange, changeInput, true),
              makeField("exp-int-cohort", t.fieldCohort, cohortInput),
              makeField("exp-int-rev", t.fieldReviewedBy, reviewedInput),
              makeField("exp-int-rec", t.fieldReceipt, receiptInput),
              makeField("exp-int-note", t.fieldNote, noteInput),
            ),
            el("div", { class: "exp-btn-row" }, el("button", { type: "submit", class: "exp-btn-primary" }, t.saveIntervention)),
          ),
        );
      }
    }

    return card;
  }

  function renderSlice03(selected) {
    const expPlans = selected ? ui.plans.filter((p) => p.experimentId === selected.id) : [];
    const card = el(
      "section",
      { class: "exp-card", "aria-labelledby": "exp-s03-title" },
      el(
        "div",
        { class: "exp-card-head" },
        el("h3", { id: "exp-s03-title", class: "exp-card-title" }, t.kpiPlans),
        el("span", { class: "exp-slice-tag" }, t.slice03),
      ),
    );

    if (!selected) {
      card.append(el("p", { class: "exp-empty" }, t.selectOrCreate));
      return card;
    }

    if (expPlans.length === 0) {
      card.append(el("p", { class: "exp-empty" }, t.noPlans));
    } else {
      const list = el("div", { class: "exp-records" });
      for (const plan of expPlans) {
        const results = ui.resultsByPlan.get(plan.id) || [];
        const rec = el(
          "article",
          { class: "exp-record" },
          el(
            "div",
            { class: "exp-record-head" },
            el("span", { class: "exp-record-title" }, `${plan.id} · ${designLabel(plan.design, l)}`),
            el(
              "div",
              { class: "exp-meta-row" },
              el("span", { class: "exp-badge exp-badge-info" }, plan.kpi),
              el(
                "span",
                { class: plan.sampleSizeAdequate ? "exp-badge exp-badge-ok" : "exp-badge exp-badge-warn" },
                plan.sampleSizeAdequate ? t.sampleAdequate : t.sampleInsufficient,
              ),
            ),
          ),
          el(
            "div",
            { class: "exp-meta-row" },
            plan.exposureSplit != null ? el("span", {}, `${t.fieldExposureSplit} : ${plan.exposureSplit}%`) : null,
            el("span", {}, `Baseline : ${plan.baselineRate}`),
            el("span", {}, `MDE : ${plan.mdeRate}`),
            el("span", {}, `${t.fieldSampleSize} : ${plan.sampleSize}`),
            el("span", {}, t.requiredLabel(plan.requiredPerGroup, plan.requiredTotal)),
            plan.note ? el("span", {}, `${t.fieldNote} : ${plan.note}`) : null,
          ),
          el(
            "div",
            {},
            el("span", { class: "exp-dl-label" }, t.confoundersTitle),
            el("ul", { class: "exp-confounders" }, ...(plan.confounders || []).map((c) => el("li", {}, c))),
          ),
        );

        const resultsBox = el(
          "div",
          { class: "exp-results-box" },
          el(
            "div",
            { class: "exp-record-head" },
            el("strong", {}, t.resultsTitle),
            el("span", { class: "exp-badge exp-badge-info" }, t.resultsHonesty),
          ),
        );

        if (results.length === 0) {
          resultsBox.append(el("p", { class: "exp-hint" }, t.noResults));
        } else {
          for (const res of results) {
            resultsBox.append(
              el(
                "div",
                { class: "exp-meta-row" },
                el("strong", {}, res.id),
                el("span", {}, `${t.fieldObserved} : ${res.observed}`),
                el("span", {}, `IC : [${res.ciLower} ; ${res.ciUpper}]`),
                el("span", {}, `${res.windowStart} → ${res.windowEnd}`),
                res.note ? el("span", {}, res.note) : null,
              ),
            );
          }
        }

        if (isAdmin) {
          const resId = el("input", { type: "text", required: true, placeholder: "res-01" });
          const resObs = el("input", { type: "number", step: "any", required: true, placeholder: "0.062" });
          const resLow = el("input", { type: "number", step: "any", required: true, placeholder: "0.054" });
          const resHigh = el("input", { type: "number", step: "any", required: true, placeholder: "0.070" });
          const resStart = el("input", { type: "date", value: selected.windowStart, required: true });
          const resEnd = el("input", { type: "date", value: selected.windowEnd, required: true });
          const resNote = el("input", { type: "text" });

          resultsBox.append(
            el(
              "form",
              {
                class: "exp-form",
                onSubmit: async (ev) => {
                  ev.preventDefault();
                  const payload = {
                    id: resId.value.trim(),
                    planId: plan.id,
                    observed: Number(resObs.value),
                    ciLower: Number(resLow.value),
                    ciUpper: Number(resHigh.value),
                    windowStart: resStart.value.trim(),
                    windowEnd: resEnd.value.trim(),
                    ...(resNote.value.trim() ? { note: resNote.value.trim() } : {}),
                  };
                  try {
                    const out = await api("/experiment-measurements/result-save", payload);
                    await loadAll();
                    setStatus(t.savedOk(out?.note), "ok");
                    draw();
                  } catch (err) {
                    setStatus(t.actionError(err?.message || String(err)), "err");
                  }
                },
              },
              el("strong", {}, t.addResult),
              el(
                "div",
                { class: "exp-form-grid" },
                makeField(`exp-res-id-${plan.id}`, t.fieldId, resId),
                makeField(`exp-res-obs-${plan.id}`, t.fieldObserved, resObs),
                makeField(`exp-res-low-${plan.id}`, t.fieldCiLower, resLow),
                makeField(`exp-res-high-${plan.id}`, t.fieldCiUpper, resHigh),
                makeField(`exp-res-start-${plan.id}`, t.fieldWindowStart, resStart),
                makeField(`exp-res-end-${plan.id}`, t.fieldWindowEnd, resEnd),
                makeField(`exp-res-note-${plan.id}`, t.fieldNote, resNote, true),
              ),
              el("div", { class: "exp-btn-row" }, el("button", { type: "submit", class: "exp-btn-primary" }, t.saveResult)),
            ),
          );
        }

        rec.append(resultsBox);

        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "exp-btn-row" },
              el(
                "button",
                {
                  type: "button",
                  class: "exp-btn-danger",
                  onClick: async () => {
                    if (typeof window.confirm === "function" && !window.confirm(t.confirmDeleteItem(plan.id))) return;
                    try {
                      await api("/experiment-measurements/plan-delete", { id: plan.id });
                      await loadAll();
                      setStatus(t.deletedOk(plan.id), "ok");
                      draw();
                    } catch (err) {
                      setStatus(t.actionError(err?.message || String(err)), "err");
                    }
                  },
                },
                t.deleteExperiment,
              ),
            ),
          );
        }

        list.append(rec);
      }
      card.append(list);
    }

    if (isAdmin) {
      if (selected.status !== "approved") {
        card.append(el("p", { class: "exp-hint" }, t.planNeedApproval));
      } else {
        const idInput = el("input", { type: "text", required: true, placeholder: "plan-ab-01" });
        const designSelect = el(
          "select",
          { required: true },
          ...MEASUREMENT_DESIGNS.map((d, idx) => el("option", { value: d.id, selected: idx === 0 }, d[l])),
        );
        const splitInput = el("input", { type: "number", min: "1", max: "99", step: "1", value: "50", disabled: true });
        const baseInput = el("input", { type: "number", step: "any", required: true, placeholder: "0.05" });
        const mdeInput = el("input", { type: "number", step: "any", required: true, placeholder: "0.01" });
        const sampleInput = el("input", { type: "number", min: "1", step: "1", required: true, placeholder: "16000" });
        const confInput = el("textarea", { required: true, placeholder: "Seasonality\nPaid campaign overlap" });
        const noteInput = el("input", { type: "text" });
        const previewNote = el("p", { class: "exp-hint" });

        const updatePreview = () => {
          const isBeforeAfter = designSelect.value === "before-after";
          splitInput.disabled = isBeforeAfter;
          splitInput.required = !isBeforeAfter;
          const est = estimateRequiredSample(baseInput.value, mdeInput.value);
          const planned = Number(sampleInput.value);
          previewNote.textContent = est ? t.samplePreview(est.perGroup, est.total, Number.isFinite(planned) && planned >= est.total) : "";
        };

        designSelect.addEventListener("change", updatePreview);
        baseInput.addEventListener("input", updatePreview);
        mdeInput.addEventListener("input", updatePreview);
        sampleInput.addEventListener("input", updatePreview);

        card.append(
          el(
            "form",
            {
              class: "exp-form",
              onSubmit: async (ev) => {
                ev.preventDefault();
                const confounders = confInput.value
                  .split(/\r?\n|,/)
                  .map((s) => s.trim())
                  .filter(Boolean);
                const payload = {
                  id: idInput.value.trim(),
                  experimentId: selected.id,
                  design: designSelect.value,
                  ...(designSelect.value !== "before-after" ? { exposureSplit: Number(splitInput.value) } : {}),
                  baselineRate: Number(baseInput.value),
                  mdeRate: Number(mdeInput.value),
                  sampleSize: Number(sampleInput.value),
                  confounders,
                  ...(noteInput.value.trim() ? { note: noteInput.value.trim() } : {}),
                };
                if (!payload.id || confounders.length === 0) {
                  setStatus(t.validationMissing, "err");
                  return;
                }
                try {
                  const res = await api("/experiment-measurements/plan-save", payload);
                  await loadAll();
                  setStatus(t.savedOk(res?.note), "ok");
                  draw();
                } catch (err) {
                  setStatus(t.actionError(err?.message || String(err)), "err");
                }
              },
            },
            el("strong", {}, t.addPlan),
            el(
              "div",
              { class: "exp-form-grid" },
              makeField("exp-plan-id", t.fieldId, idInput),
              makeField("exp-plan-design", t.fieldDesign, designSelect),
              makeField("exp-plan-split", t.fieldExposureSplit, splitInput, false, t.exposureDisabledHint),
              makeField("exp-plan-base", t.fieldBaselineRate, baseInput),
              makeField("exp-plan-mde", t.fieldMdeRate, mdeInput),
              makeField("exp-plan-sample", t.fieldSampleSize, sampleInput),
              makeField("exp-plan-conf", t.fieldConfounders, confInput, true),
              makeField("exp-plan-note", t.fieldNote, noteInput, true),
            ),
            previewNote,
            el("div", { class: "exp-btn-row" }, el("button", { type: "submit", class: "exp-btn-primary" }, t.savePlan)),
          ),
        );
      }
    }

    return card;
  }

  function renderSlice04(selected) {
    const expPlans = selected ? ui.plans.filter((p) => p.experimentId === selected.id) : [];
    const expDecisions = selected ? ui.decisions.filter((d) => d.experimentId === selected.id) : [];
    const card = el(
      "section",
      { class: "exp-card", "aria-labelledby": "exp-s04-title" },
      el(
        "div",
        { class: "exp-card-head" },
        el("h3", { id: "exp-s04-title", class: "exp-card-title" }, t.kpiDecisions),
        el("span", { class: "exp-slice-tag" }, t.slice04),
      ),
    );

    if (!selected) {
      card.append(el("p", { class: "exp-empty" }, t.selectOrCreate));
      return card;
    }

    if (expDecisions.length === 0) {
      card.append(el("p", { class: "exp-empty" }, t.noDecisions));
    } else {
      const list = el("div", { class: "exp-records" });
      for (const dec of expDecisions) {
        const rec = el(
          "article",
          { class: "exp-record" },
          el(
            "div",
            { class: "exp-record-head" },
            el("span", { class: "exp-record-title" }, `${dec.id} · ${dec.planId}`),
            el("span", { class: decisionBadgeClass(dec.decision) }, decisionLabel(dec.decision, l)),
          ),
          el("div", { class: "exp-meta-row" }, el("span", {}, `${t.fieldRationale} : ${dec.rationale}`)),
          el("div", { class: "exp-meta-row" }, el("span", {}, `${t.fieldLearning} : ${dec.learning}`)),
          el("div", { class: "exp-meta-row" }, el("span", {}, `${dec.decidedBy || "—"} · ${dec.decidedAt || "—"}`)),
        );
        if (isAdmin) {
          rec.append(
            el(
              "div",
              { class: "exp-btn-row" },
              el(
                "button",
                {
                  type: "button",
                  class: "exp-btn-danger",
                  onClick: async () => {
                    if (typeof window.confirm === "function" && !window.confirm(t.confirmDeleteItem(dec.id))) return;
                    try {
                      await api("/experiment-decisions/delete", { id: dec.id });
                      await loadAll();
                      setStatus(t.deletedOk(dec.id), "ok");
                      draw();
                    } catch (err) {
                      setStatus(t.actionError(err?.message || String(err)), "err");
                    }
                  },
                },
                t.deleteExperiment,
              ),
            ),
          );
        }
        list.append(rec);
      }
      card.append(list);
    }

    if (isAdmin) {
      if (selected.status !== "approved" || expPlans.length === 0) {
        card.append(el("p", { class: "exp-hint" }, t.decisionNeedPlan));
      } else {
        const idInput = el("input", { type: "text", required: true, placeholder: "dec-01" });
        const planSelect = el("select", { required: true }, ...expPlans.map((p) => el("option", { value: p.id }, `${p.id} (${designLabel(p.design, l)})`)));
        const decisionSelect = el("select", { required: true }, ...DECISION_TYPES.map((d) => el("option", { value: d.id }, d[l])));
        const rationaleInput = el("textarea", { required: true });
        const learningInput = el("textarea", { required: true });

        card.append(
          el(
            "form",
            {
              class: "exp-form",
              onSubmit: async (ev) => {
                ev.preventDefault();
                const payload = {
                  id: idInput.value.trim(),
                  experimentId: selected.id,
                  planId: planSelect.value,
                  decision: decisionSelect.value,
                  rationale: rationaleInput.value.trim(),
                  learning: learningInput.value.trim(),
                };
                if (!payload.id || !payload.rationale || !payload.learning) {
                  setStatus(t.validationMissing, "err");
                  return;
                }
                try {
                  const res = await api("/experiment-decisions/save", payload);
                  await loadAll();
                  setStatus(t.savedOk(res?.note), "ok");
                  draw();
                } catch (err) {
                  setStatus(t.actionError(err?.message || String(err)), "err");
                }
              },
            },
            el("strong", {}, t.addDecision),
            el(
              "div",
              { class: "exp-form-grid" },
              makeField("exp-dec-id", t.fieldId, idInput),
              makeField("exp-dec-plan", t.fieldPlanId, planSelect),
              makeField("exp-dec-type", t.fieldDecision, decisionSelect, true),
              makeField("exp-dec-rat", t.fieldRationale, rationaleInput, true),
              makeField("exp-dec-learn", t.fieldLearning, learningInput, true),
            ),
            el("div", { class: "exp-btn-row" }, el("button", { type: "submit", class: "exp-btn-primary" }, t.saveDecision)),
          ),
        );
      }
    }

    // Project Memory panel
    const memoryHead = el(
      "div",
      { class: "exp-card-head" },
      el("strong", {}, t.memoryTitle),
      el(
        "div",
        { class: "exp-filter-pills" },
        el(
          "button",
          {
            type: "button",
            class: "exp-pill-btn",
            "aria-pressed": ui.memoryScope === "experiment" ? "true" : "false",
            onClick: async () => {
              ui.memoryScope = "experiment";
              await loadMemory();
              draw();
            },
          },
          t.memoryScopeExp,
        ),
        el(
          "button",
          {
            type: "button",
            class: "exp-pill-btn",
            "aria-pressed": ui.memoryScope === "all" ? "true" : "false",
            onClick: async () => {
              ui.memoryScope = "all";
              await loadMemory();
              draw();
            },
          },
          t.memoryScopeAll,
        ),
      ),
    );

    card.append(memoryHead);
    if (ui.memoryEntries.length === 0) {
      card.append(el("p", { class: "exp-empty" }, t.noMemory));
    } else {
      card.append(
        el(
          "ul",
          { class: "exp-memory-list" },
          ...ui.memoryEntries.map((entry) =>
            el(
              "li",
              { class: "exp-memory-item" },
              el(
                "div",
                { class: "exp-record-head" },
                el("strong", {}, `${entry.experimentId} · ${entry.planId}`),
                el("span", { class: decisionBadgeClass(entry.decision) }, decisionLabel(entry.decision, l)),
              ),
              el("span", { class: "exp-dl-value" }, entry.learning),
              el("span", { class: "exp-hint" }, `${entry.id} · ${entry.decidedAt || "—"}`),
            ),
          ),
        ),
      );
    }

    return card;
  }

  function draw() {
    root.textContent = "";

    const approvedCount = ui.experiments.filter((e) => e.status === "approved").length;
    const draftCount = ui.experiments.length - approvedCount;
    const selected = ui.experiments.find((e) => e.id === ui.selectedId) || null;
    const visibleList = filteredExperiments();

    const header = el(
      "header",
      { class: "exp-header" },
      el(
        "div",
        { class: "exp-header-main" },
        el("p", { class: "exp-eyebrow" }, t.eyebrow),
        el("h2", { class: "exp-title" }, t.title),
        el("p", { class: "exp-subtitle" }, t.subtitle),
      ),
      el(
        "div",
        { class: "exp-header-actions" },
        el(
          "button",
          {
            type: "button",
            class: "exp-btn-secondary",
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
        isAdmin
          ? el(
              "button",
              {
                type: "button",
                class: "exp-btn-primary",
                onClick: () => {
                  ui.creatingNew = true;
                  ui.editingDraft = false;
                  draw();
                },
              },
              t.newExperiment,
            )
          : null,
      ),
    );

    const honesty = el(
      "div",
      { class: "exp-honesty", role: "note" },
      el("span", { class: "exp-honesty-tag" }, t.honestyTag),
      el("span", {}, t.honestyText),
    );

    const kpis = el(
      "div",
      { class: "exp-kpis" },
      el(
        "div",
        { class: "exp-kpi" },
        el("span", { class: "exp-kpi-label" }, t.kpiExperiments),
        el("span", { class: "exp-kpi-value" }, String(ui.experiments.length)),
        el("span", { class: "exp-kpi-meta" }, t.approvedCount(approvedCount, draftCount)),
      ),
      el(
        "div",
        { class: "exp-kpi" },
        el("span", { class: "exp-kpi-label" }, t.kpiInterventions),
        el("span", { class: "exp-kpi-value" }, String(ui.interventionSummary.interventions ?? ui.interventions.length)),
        el("span", { class: "exp-kpi-meta" }, t.interventionsMeta(ui.interventionSummary.pairs ?? 0, ui.interventionSummary.withReceipt ?? 0)),
      ),
      el(
        "div",
        { class: "exp-kpi" },
        el("span", { class: "exp-kpi-label" }, t.kpiPlans),
        el("span", { class: "exp-kpi-value" }, String(ui.planSummary.plans ?? ui.plans.length)),
        el("span", { class: "exp-kpi-meta" }, t.plansMeta(ui.planSummary.adequatePlans ?? 0, ui.planSummary.results ?? 0)),
      ),
      el(
        "div",
        { class: "exp-kpi" },
        el("span", { class: "exp-kpi-label" }, t.kpiDecisions),
        el("span", { class: "exp-kpi-value" }, String(ui.decisionSummary.decisions ?? ui.decisions.length)),
        el("span", { class: "exp-kpi-meta" }, t.decisionsMeta(ui.decisionSummary.byDecision || {})),
      ),
    );

    const searchInput = el("input", {
      type: "search",
      id: "exp-search-input",
      value: ui.search,
      placeholder: t.searchPlaceholder,
      "aria-label": t.searchLabel,
      onInput: (ev) => {
        ui.search = ev.target.value;
        draw();
        const nextInput = root.querySelector("#exp-search-input");
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange?.(ui.search.length, ui.search.length);
        }
      },
    });

    const rail = el(
      "aside",
      { class: "exp-rail", "aria-label": t.railTitle },
      el("div", { class: "exp-rail-head" }, el("h3", { class: "exp-card-title" }, t.railTitle)),
      el(
        "div",
        { class: "exp-filters" },
        el("div", { class: "exp-field" }, searchInput),
        el(
          "div",
          { class: "exp-filter-pills" },
          ...[
            ["all", t.filterAll],
            ["draft", t.filterDraft],
            ["approved", t.filterApproved],
          ].map(([key, label]) =>
            el(
              "button",
              {
                type: "button",
                class: "exp-pill-btn",
                "aria-pressed": ui.filterStatus === key ? "true" : "false",
                onClick: () => {
                  ui.filterStatus = key;
                  draw();
                },
              },
              label,
            ),
          ),
        ),
      ),
      visibleList.length === 0
        ? el("p", { class: "exp-empty" }, t.noExperiments)
        : el(
            "ul",
            { class: "exp-list" },
            ...visibleList.map((exp) =>
              el(
                "li",
                {},
                el(
                  "button",
                  {
                    type: "button",
                    class: `exp-list-item${!ui.creatingNew && exp.id === ui.selectedId ? " is-selected" : ""}`,
                    "aria-current": !ui.creatingNew && exp.id === ui.selectedId ? "true" : null,
                    onClick: async () => {
                      ui.selectedId = exp.id;
                      ui.creatingNew = false;
                      ui.editingDraft = false;
                      await loadResultsForExperiment(exp.id);
                      await loadMemory();
                      draw();
                    },
                  },
                  el(
                    "span",
                    { class: "exp-item-top" },
                    el("span", { class: "exp-item-name" }, exp.label),
                    el(
                      "span",
                      { class: exp.status === "approved" ? "exp-badge exp-badge-approved" : "exp-badge exp-badge-draft" },
                      exp.status === "approved" ? t.statusApproved : t.statusDraft,
                    ),
                  ),
                  el(
                    "span",
                    { class: "exp-item-meta" },
                    el("span", {}, exp.kpi),
                    el("span", {}, formatBudget(exp.budget, exp.budgetCurrency, l)),
                    el("span", {}, `${exp.windowStart} → ${exp.windowEnd}`),
                  ),
                ),
              ),
            ),
          ),
    );

    const workspace = el(
      "div",
      { class: "exp-workspace" },
      renderSlice01(selected),
      renderSlice02(selected),
      renderSlice03(selected),
      renderSlice04(selected),
    );

    root.append(
      ...[
        header,
        honesty,
        !isAdmin ? el("div", { class: "exp-readonly-banner", role: "note" }, t.readOnly) : null,
        statusBar,
        kpis,
        el("div", { class: "exp-layout" }, rail, workspace),
      ].filter(Boolean),
    );
  }

  root.append(el("p", { class: "exp-empty" }, t.loading));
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
