/**
 * Social, PR & Local Studio (G04.04–G04.06)
 *
 * Exposes the three backend slices cleanly in the console:
 * - G04.04: Local multi-location workspace — verified GBP profiles, dated performance
 *   imports, explicit listing health and supervised updates (propose / approve / withdraw).
 * - G04.05: Social listening — authorized sources with platform terms accepted, dated
 *   all-or-nothing mention imports, explicit freshness and windowed measured performance.
 * - G04.06: Digital PR & citation prospecting — evidence-backed prospects linked to CRM,
 *   explicitly confirmed pitch drafts (one per prospect, ever), durable revocation and withdrawal.
 *
 * Strict CSP: external stylesheet only, zero inline styles, zero innerHTML, safe textContent DOM.
 */
import { LANG } from "./i18n.js";

const TABS = [
  { id: "listening", code: "G04.05", fr: "Écoute sociale & Performances", en: "Social Listening & Performance" },
  { id: "pr", code: "G04.06", fr: "RP, Influenceurs & Presse", en: "PR, Influencers & Press" },
  { id: "local", code: "G04.04", fr: "Espace multi-établissements", en: "Multi-location Workspace" },
];

const LISTENING_PLATFORMS = ["linkedin", "x", "instagram", "facebook", "tiktok", "youtube"];
const LISTENING_PERMISSIONS = ["owner", "admin", "export"];
const PR_CHANNELS = ["email", "form", "dm"];
const PERF_SOURCES = ["gbp-export", "manual-import"];
const UPDATE_FIELDS = ["name", "description", "hours", "categories", "phone"];
const PERF_METRICS = ["views", "searches", "calls", "directions", "interactions", "bookings"];
const MENTION_METRICS = ["likes", "comments", "shares", "views"];

const COPY = {
  fr: {
    eyebrow: "Social, RP & Local · G04.04–G04.06",
    title: "Écoute sociale, relations presse et espace multi-établissements",
    subtitle: "Déclarez vos sources d’écoute autorisées, importez des mentions datées, analysez les performances observées, prospectez la presse à partir de preuves publiques liées au CRM et pilotez vos fiches GBP avec des mises à jour supervisées.",
    honestyTag: "Garde-fous explicites",
    honestyText: "Rien n’est publié, envoyé ni contacté depuis ce studio. Une source d’écoute exige l’acceptation explicite des conditions de la plateforme, une observation future est refusée, une métrique absente reste « non observé » (jamais un zéro inventé), un pitch exige une confirmation explicite (un seul par prospect, pour toujours), et aucune grille de rang local n’est fabriquée.",
    readOnly: "Mode lecture seule : vous pouvez consulter les sources, performances, prospects, établissements et leur santé. Un rôle tenant-admin est requis pour déclarer, importer, confirmer, révoquer, approuver ou retirer.",
    refresh: "Actualiser",
    loading: "Chargement du studio Social, RP & Local…",
    tabListLabel: "Sections du studio Social, RP & Local",
    notObserved: "non observé",
    none: "—",
    kpiListening: "Écoute sociale (G04.05)",
    kpiListeningValue: (s, m) => `${s} source(s)`,
    kpiListeningMeta: (m) => `${m} mention(s) importée(s)`,
    kpiPr: "Prospection RP (G04.06)",
    kpiPrValue: (a, p) => `${a}/${p} actif(s)`,
    kpiPrMeta: (r, pi, w) => `${r} révoqué(s) · ${pi} pitch(s) · ${w} retiré(s)`,
    kpiLocal: "Établissements (G04.04)",
    kpiLocalValue: (n) => `${n} établissement(s)`,
    kpiLocalMeta: (i, p, a) => `${i} import(s) · ${p} proposé(s) · ${a} approuvé(s)`,
    savedOk: (note) => `Enregistré.${note ? ` ${note}` : ""}`,
    loadError: (msg) => `Impossible de charger le studio Social, RP & Local : ${msg}`,
    actionError: (msg) => `Erreur : ${msg}`,
    invalidJson: "JSON invalide : un tableau de mentions est requis.",
    invalidNumber: "Chaque métrique doit être un entier positif, ou vide si non observée.",
    termsRequired: "Cochez l’acceptation explicite des conditions de la plateforme.",
    confirmRequired: "Cochez la confirmation explicite du pitch.",
    // G04.05
    sourcesTitle: "Sources d’écoute autorisées",
    noSources: "Aucune source d’écoute déclarée.",
    addSource: "Déclarer une source d’écoute",
    saveSource: "Enregistrer la source",
    mentionsCount: (n) => `${n} mention(s)`,
    freshness: { current: "à jour", stale: "périmée (> 45 j)", unknown: "inconnue (aucun import)" },
    latestObserved: "Dernière observation",
    authorizedBy: "Autorisée par",
    permissionLabel: { owner: "propriétaire", admin: "admin", export: "export" },
    termsAccepted: "conditions acceptées",
    fieldTerms: "J’accepte explicitement les conditions de la plateforme pour cette source.",
    fieldPlatform: "Plateforme",
    fieldAccount: "Compte autorisé",
    fieldPermission: "Niveau d’autorisation",
    importTitle: "Importer un lot de mentions datées",
    importHint: "Lot tout-ou-rien (1 à 200) : une observation invalide ou future refuse tout le lot. Réimporter le même identifiant corrige sur place.",
    fieldMentionsJson: "Mentions (tableau JSON)",
    importBtn: "Importer les mentions",
    importedOk: (n, note) => `${n} mention(s) importée(s).${note ? ` ${note}` : ""}`,
    perfTitle: "Performances mesurées par source",
    perfHint: "Fenêtre datée explicite (366 jours au maximum). Les totaux n’additionnent que les métriques réellement observées.",
    fieldFrom: "Début (AAAA-MM-JJ)",
    fieldTo: "Fin (AAAA-MM-JJ)",
    perfBtn: "Calculer les performances",
    perfWindow: (f, t2) => `Fenêtre ${f} → ${t2}`,
    colSource: "Source",
    colPlatform: "Plateforme",
    colFreshness: "Fraîcheur",
    colMentions: "Mentions",
    likes: "J’aime",
    comments: "Commentaires",
    shares: "Partages",
    views: "Vues",
    noPerf: "Aucune source à analyser.",
    perfResultsTitle: "Résultats mesurés par source",
    // G04.06
    prospectsTitle: "Prospects RP & citations (adossés à une preuve)",
    noProspects: "Aucun prospect RP déclaré.",
    addProspect: "Déclarer un prospect RP",
    saveProspect: "Enregistrer le prospect",
    fieldOutlet: "Média / sortie",
    fieldEvidence: "URL publique de la preuve",
    fieldCrm: "Clé du contact CRM lié",
    fieldRelevance: "Pertinence",
    fieldRationale: "Justification",
    evidenceLink: "Preuve publique",
    crmLink: "Contact CRM",
    pitchCount: (n) => `${n} pitch`,
    statusActive: "actif",
    statusRevoked: "révoqué",
    revokeBtn: "Révoquer",
    revokeReasonPh: "Motif de révocation (optionnel)",
    revokedTrace: (by, at, reason) => `Révoqué par ${by} le ${at}${reason ? ` — ${reason}` : ""}`,
    revokedDurable: "Révocation durable : ce prospect ne peut plus recevoir de pitch ni être réenregistré.",
    pitchTitle: "Pitchs confirmés (brouillons, jamais envoyés)",
    pitchHint: "Un pitch n’est enregistré qu’après confirmation explicite, au maximum un par prospect, même retiré. Le backend ne fournit pas de liste des pitchs : ceux confirmés ou retirés pendant cette session sont affichés ici ; un identifiant connu peut être retiré ci-dessous.",
    addPitch: "Confirmer un brouillon de pitch",
    savePitch: "Confirmer et enregistrer le pitch",
    fieldProspect: "Prospect lié",
    fieldChannel: "Canal",
    channelLabel: { email: "e-mail", form: "formulaire", dm: "message privé" },
    fieldSubject: "Objet",
    fieldMessage: "Message",
    fieldConfirm: "Je confirme explicitement ce brouillon de pitch (il ne sera pas envoyé depuis ici).",
    noActiveProspects: "Aucun prospect actif : déclarez d’abord un prospect.",
    noSessionPitches: "Aucun pitch confirmé ou retiré pendant cette session.",
    statusConfirmed: "confirmé",
    statusWithdrawn: "retiré",
    withdrawBtn: "Retirer",
    confirmedBy: (by, at) => `Confirmé par ${by} le ${at}`,
    withdrawnBy: (by, at) => `Retiré par ${by} le ${at}`,
    withdrawById: "Retirer un pitch par identifiant",
    fieldPitchId: "Identifiant du pitch",
    // G04.04
    locationsTitle: "Profils GBP vérifiés par établissement",
    noLocations: "Aucun établissement déclaré.",
    addLocation: "Déclarer un profil d’établissement",
    saveLocation: "Enregistrer le profil",
    locationHint: "Le site doit appartenir à un domaine vérifié du tenant, sinon le profil est refusé.",
    fieldSlug: "Identifiant (slug minuscule)",
    fieldName: "Nom",
    fieldWebsite: "Site web détenu",
    fieldPlaceId: "Identifiant de lieu GBP (optionnel)",
    fieldPhone: "Téléphone E.164 (optionnel)",
    fieldPrimaryCat: "Catégorie principale",
    fieldAddCats: "Catégories complémentaires (virgules, 10 max)",
    addCatsLabel: "Catégories complémentaires",
    fieldCountry: "Pays (ISO alpha-2)",
    fieldLanguages: "Langues (virgules)",
    latestPerf: "Dernière performance",
    period: (a, b) => `${a} → ${b}`,
    sourceLabel: { "gbp-export": "export GBP", "manual-import": "import manuel" },
    healthTitle: "Santé explicite des listings",
    healthHint: "Calculée uniquement à partir des données déclarées : une valeur manquante est signalée manquante, jamais notée ni inventée.",
    checkLabel: { phone: "Téléphone", "place-id": "Identifiant de lieu", "additional-categories": "Catégories complémentaires", "performance-freshness": "Fraîcheur des performances" },
    healthStatus: { ok: "ok", missing: "manquant", current: "à jour", stale: "périmé", unknown: "inconnu" },
    healthDetail: {
      phone: "Aucun téléphone déclaré.",
      "place-id": "Aucun identifiant de lieu GBP déclaré.",
      "additional-categories": "Aucune catégorie complémentaire déclarée.",
      "performance-freshness": "Aucun import de performance déclaré.",
    },
    addCatsDetail: (n) => `${n} catégorie(s) complémentaire(s).`,
    freshCurrent: (d) => `Données observées jusqu’au ${d}.`,
    freshStale: (d) => `Dernières données au ${d} : un import rafraîchi est requis.`,
    perfImportTitle: "Importer une performance datée",
    perfImportHint: "Extrait daté d’une source autorisée, période ≤ 366 jours, au moins une métrique observée.",
    fieldLocation: "Établissement",
    fieldPerfSource: "Source de l’import",
    fieldPeriodStart: "Début de période",
    fieldPeriodEnd: "Fin de période",
    searches: "Recherches",
    calls: "Appels",
    directions: "Itinéraires",
    interactions: "Interactions",
    bookings: "Réservations",
    importPerfBtn: "Importer la performance",
    updatesTitle: "Mises à jour supervisées",
    updatesHint: "Proposée, puis approuvée (usage unique) ou retirée par un administrateur. Rien n’est publié vers un fournisseur.",
    noUpdates: "Aucune mise à jour supervisée.",
    proposeUpdate: "Proposer une mise à jour",
    proposeBtn: "Proposer",
    fieldUpdateField: "Champ",
    fieldValue: "Nouvelle valeur",
    updateFieldLabel: { name: "nom", description: "description", hours: "horaires", categories: "catégories", phone: "téléphone" },
    updateStatus: { proposed: "proposée", approved: "approuvée", withdrawn: "retirée" },
    approveBtn: "Approuver",
    proposedBy: (by, at) => `Proposée par ${by} le ${at}`,
    approvedBy: (by, at) => `Approuvée par ${by} le ${at}`,
    fieldId: "Identifiant (ID)",
    fieldNote: "Note (optionnelle)",
  },
  en: {
    eyebrow: "Social, PR & Local · G04.04–G04.06",
    title: "Social listening, press relations and multi-location workspace",
    subtitle: "Declare your authorized listening sources, import dated mentions, analyse observed performance, prospect the press from public evidence linked to CRM and manage your GBP listings with supervised updates.",
    honestyTag: "Explicit guardrails",
    honestyText: "Nothing is published, sent or contacted from this studio. A listening source requires explicit acceptance of the platform terms, a future observation is refused, an absent metric stays “not observed” (never an invented zero), a pitch requires explicit confirmation (one per prospect, ever), and no local rank grid is fabricated.",
    readOnly: "Read-only mode: you can inspect sources, performance, prospects, locations and their health. A tenant-admin role is required to declare, import, confirm, revoke, approve or withdraw.",
    refresh: "Refresh",
    loading: "Loading the Social, PR & Local studio…",
    tabListLabel: "Social, PR & Local studio sections",
    notObserved: "not observed",
    none: "—",
    kpiListening: "Social listening (G04.05)",
    kpiListeningValue: (s) => `${s} source(s)`,
    kpiListeningMeta: (m) => `${m} imported mention(s)`,
    kpiPr: "PR prospecting (G04.06)",
    kpiPrValue: (a, p) => `${a}/${p} active`,
    kpiPrMeta: (r, pi, w) => `${r} revoked · ${pi} pitch(es) · ${w} withdrawn`,
    kpiLocal: "Locations (G04.04)",
    kpiLocalValue: (n) => `${n} location(s)`,
    kpiLocalMeta: (i, p, a) => `${i} import(s) · ${p} proposed · ${a} approved`,
    savedOk: (note) => `Saved.${note ? ` ${note}` : ""}`,
    loadError: (msg) => `Could not load the Social, PR & Local studio: ${msg}`,
    actionError: (msg) => `Error: ${msg}`,
    invalidJson: "Invalid JSON: an array of mentions is required.",
    invalidNumber: "Each metric must be a non-negative integer, or empty when not observed.",
    termsRequired: "Tick the explicit acceptance of the platform terms.",
    confirmRequired: "Tick the explicit confirmation of the pitch.",
    sourcesTitle: "Authorized listening sources",
    noSources: "No listening source declared.",
    addSource: "Declare a listening source",
    saveSource: "Save source",
    mentionsCount: (n) => `${n} mention(s)`,
    freshness: { current: "current", stale: "stale (> 45 d)", unknown: "unknown (no import)" },
    latestObserved: "Latest observation",
    authorizedBy: "Authorized by",
    permissionLabel: { owner: "owner", admin: "admin", export: "export" },
    termsAccepted: "terms accepted",
    fieldTerms: "I explicitly accept the platform terms for this source.",
    fieldPlatform: "Platform",
    fieldAccount: "Authorized account",
    fieldPermission: "Permission level",
    importTitle: "Import a batch of dated mentions",
    importHint: "All-or-nothing batch (1 to 200): one invalid or future observation refuses the whole batch. Re-importing the same id corrects in place.",
    fieldMentionsJson: "Mentions (JSON array)",
    importBtn: "Import mentions",
    importedOk: (n, note) => `${n} mention(s) imported.${note ? ` ${note}` : ""}`,
    perfTitle: "Measured performance per source",
    perfHint: "Explicit dated window (366 days maximum). Totals sum only the metrics actually observed.",
    fieldFrom: "From (YYYY-MM-DD)",
    fieldTo: "To (YYYY-MM-DD)",
    perfBtn: "Compute performance",
    perfWindow: (f, t2) => `Window ${f} → ${t2}`,
    colSource: "Source",
    colPlatform: "Platform",
    colFreshness: "Freshness",
    colMentions: "Mentions",
    likes: "Likes",
    comments: "Comments",
    shares: "Shares",
    views: "Views",
    noPerf: "No source to analyse.",
    perfResultsTitle: "Measured results per source",
    prospectsTitle: "PR & citation prospects (evidence-backed)",
    noProspects: "No PR prospect declared.",
    addProspect: "Declare a PR prospect",
    saveProspect: "Save prospect",
    fieldOutlet: "Outlet",
    fieldEvidence: "Public evidence URL",
    fieldCrm: "Linked CRM contact key",
    fieldRelevance: "Relevance",
    fieldRationale: "Rationale",
    evidenceLink: "Public evidence",
    crmLink: "CRM contact",
    pitchCount: (n) => `${n} pitch`,
    statusActive: "active",
    statusRevoked: "revoked",
    revokeBtn: "Revoke",
    revokeReasonPh: "Revocation reason (optional)",
    revokedTrace: (by, at, reason) => `Revoked by ${by} on ${at}${reason ? ` — ${reason}` : ""}`,
    revokedDurable: "Durable revocation: this prospect can no longer receive a pitch or be re-registered.",
    pitchTitle: "Confirmed pitches (drafts, never sent)",
    pitchHint: "A pitch is saved only after explicit confirmation, at most one per prospect, even if withdrawn. The backend exposes no pitch list: pitches confirmed or withdrawn during this session are shown here; a known id can be withdrawn below.",
    addPitch: "Confirm a pitch draft",
    savePitch: "Confirm and save pitch",
    fieldProspect: "Linked prospect",
    fieldChannel: "Channel",
    channelLabel: { email: "email", form: "form", dm: "direct message" },
    fieldSubject: "Subject",
    fieldMessage: "Message",
    fieldConfirm: "I explicitly confirm this pitch draft (it will not be sent from here).",
    noActiveProspects: "No active prospect: declare a prospect first.",
    noSessionPitches: "No pitch confirmed or withdrawn during this session.",
    statusConfirmed: "confirmed",
    statusWithdrawn: "withdrawn",
    withdrawBtn: "Withdraw",
    confirmedBy: (by, at) => `Confirmed by ${by} on ${at}`,
    withdrawnBy: (by, at) => `Withdrawn by ${by} on ${at}`,
    withdrawById: "Withdraw a pitch by id",
    fieldPitchId: "Pitch id",
    locationsTitle: "Verified GBP profiles per location",
    noLocations: "No location declared.",
    addLocation: "Declare a location profile",
    saveLocation: "Save profile",
    locationHint: "The website must belong to a verified domain of the tenant, otherwise the profile is refused.",
    fieldSlug: "Id (lowercase slug)",
    fieldName: "Name",
    fieldWebsite: "Owned website",
    fieldPlaceId: "GBP place id (optional)",
    fieldPhone: "E.164 phone (optional)",
    fieldPrimaryCat: "Primary category",
    fieldAddCats: "Additional categories (commas, 10 max)",
    addCatsLabel: "Additional categories",
    fieldCountry: "Country (ISO alpha-2)",
    fieldLanguages: "Languages (commas)",
    latestPerf: "Latest performance",
    period: (a, b) => `${a} → ${b}`,
    sourceLabel: { "gbp-export": "GBP export", "manual-import": "manual import" },
    healthTitle: "Explicit listing health",
    healthHint: "Computed from declared data only: a missing value is reported missing, never graded or invented.",
    checkLabel: { phone: "Phone", "place-id": "Place id", "additional-categories": "Additional categories", "performance-freshness": "Performance freshness" },
    healthStatus: { ok: "ok", missing: "missing", current: "current", stale: "stale", unknown: "unknown" },
    healthDetail: {
      phone: "No phone declared.",
      "place-id": "No GBP place id declared.",
      "additional-categories": "No additional category declared.",
      "performance-freshness": "No performance import declared.",
    },
    addCatsDetail: (n) => `${n} additional categor${n === 1 ? "y" : "ies"}.`,
    freshCurrent: (d) => `Data observed up to ${d}.`,
    freshStale: (d) => `Latest data on ${d}: a refreshed import is required.`,
    perfImportTitle: "Import dated performance",
    perfImportHint: "Dated extract from an authorized source, period ≤ 366 days, at least one observed metric.",
    fieldLocation: "Location",
    fieldPerfSource: "Import source",
    fieldPeriodStart: "Period start",
    fieldPeriodEnd: "Period end",
    searches: "Searches",
    calls: "Calls",
    directions: "Directions",
    interactions: "Interactions",
    bookings: "Bookings",
    importPerfBtn: "Import performance",
    updatesTitle: "Supervised updates",
    updatesHint: "Proposed, then approved (single-use) or withdrawn by an administrator. Nothing is published to any provider.",
    noUpdates: "No supervised update.",
    proposeUpdate: "Propose an update",
    proposeBtn: "Propose",
    fieldUpdateField: "Field",
    fieldValue: "New value",
    updateFieldLabel: { name: "name", description: "description", hours: "hours", categories: "categories", phone: "phone" },
    updateStatus: { proposed: "proposed", approved: "approved", withdrawn: "withdrawn" },
    approveBtn: "Approve",
    proposedBy: (by, at) => `Proposed by ${by} on ${at}`,
    approvedBy: (by, at) => `Approved by ${by} on ${at}`,
    fieldId: "Id",
    fieldNote: "Note (optional)",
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
    else if (k === "checked") node.checked = Boolean(v);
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
  return el("div", { class: full ? "spl-field is-full" : "spl-field" }, el("label", { for: id }, labelText), inputEl, hint ? el("p", { class: "spl-hint" }, hint) : null);
}

function checkRow(id, labelText) {
  const input = el("input", { type: "checkbox", id });
  return { input, row: el("label", { class: "spl-check-row", for: id }, input, el("span", {}, labelText)) };
}

function splitCsv(value) {
  return String(value || "").split(",").map((s) => s.trim()).filter(Boolean);
}

function selectOf(values, labelFn = (v) => v) {
  return el("select", { required: true }, ...values.map((v, idx) => el("option", { value: v, selected: idx === 0 }, labelFn(v))));
}

function dayOffset(days) {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

function fmtDate(value, lang) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.valueOf())) return String(value);
  return d.toLocaleString(lang === "en" ? "en-GB" : "fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
}

function safeHref(url) {
  try {
    const parsed = new URL(String(url));
    return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
}

export async function renderSocialPrLocalStudio({ api, state, lang = LANG, initialTab = "listening" }) {
  const l = lang === "en" ? "en" : "fr";
  const t = COPY[l];
  const isAdmin = state?.me?.role === "tenant-admin" || state?.me?.platformAdmin === true;

  const root = el("section", { class: "spl-studio", "aria-label": t.title });
  const statusBar = el("div", { class: "spl-status", role: "status", "aria-live": "polite", hidden: true });

  const ui = {
    activeTab: TABS.some((x) => x.id === initialTab) ? initialTab : "listening",
    // G04.05
    sources: [],
    listeningSummary: { sources: 0, mentions: 0 },
    perfFrom: dayOffset(30),
    perfTo: dayOffset(0),
    performance: null,
    perfError: null,
    // G04.06
    prospects: [],
    prSummary: { prospects: 0, activeProspects: 0, revokedProspects: 0, pitches: 0, withdrawnPitches: 0 },
    sessionPitches: [],
    // G04.04
    locations: [],
    health: [],
    localSummary: { locations: 0, performanceImports: 0, updatesProposed: 0, updatesApproved: 0, updatesWithdrawn: 0 },
  };

  function setStatus(message, tone = "info") {
    statusBar.textContent = message;
    statusBar.className = `spl-status${tone === "ok" ? " is-ok" : tone === "err" ? " is-err" : ""}`;
    statusBar.hidden = !message;
  }

  const metricText = (v) => (v === null || v === undefined ? t.notObserved : String(v));

  function readMetric(input) {
    const raw = String(input.value ?? "").trim();
    if (raw === "") return null;
    const n = Number(raw);
    if (!Number.isSafeInteger(n) || n < 0) throw new Error(t.invalidNumber);
    return n;
  }

  async function loadPerformance() {
    try {
      const res = await api("/social-listening/performance", { from: ui.perfFrom, to: ui.perfTo });
      ui.performance = Array.isArray(res?.platforms) ? res.platforms : [];
      ui.perfError = null;
    } catch (err) {
      ui.performance = null;
      ui.perfError = err?.message || String(err);
    }
  }

  async function loadAll() {
    const [srcRes, sumRes, prospRes, prSumRes, locRes, healthRes, locSumRes] = await Promise.all([
      api("/social-listening/source-list", {}),
      api("/social-listening/summary", {}),
      api("/digital-pr/prospect-list", {}),
      api("/digital-pr/summary", {}),
      api("/local-workspace/location-list", {}),
      api("/local-workspace/health", {}),
      api("/local-workspace/summary", {}),
    ]);
    ui.sources = Array.isArray(srcRes?.sources) ? srcRes.sources : [];
    ui.listeningSummary = sumRes?.summary || { sources: ui.sources.length, mentions: 0 };
    ui.prospects = Array.isArray(prospRes?.prospects) ? prospRes.prospects : [];
    ui.prSummary = prSumRes?.summary || ui.prSummary;
    ui.locations = Array.isArray(locRes?.locations) ? locRes.locations : [];
    ui.health = Array.isArray(healthRes?.health) ? healthRes.health : [];
    ui.localSummary = locSumRes?.summary || ui.localSummary;
    await loadPerformance();
  }

  async function run(action, okMessage) {
    try {
      const res = await action();
      await loadAll();
      setStatus(typeof okMessage === "function" ? okMessage(res) : okMessage, "ok");
      draw();
      return res;
    } catch (err) {
      setStatus(t.actionError(err?.message || String(err)), "err");
      return null;
    }
  }

  function card(title, code) {
    return el("section", { class: "spl-card" }, el("div", { class: "spl-card-head" }, el("h3", { class: "spl-card-title" }, title), el("span", { class: "spl-slice-tag" }, code)));
  }

  function freshnessBadge(status) {
    const cls = status === "current" ? "spl-badge-ok" : status === "stale" ? "spl-badge-warn" : "spl-badge-neutral";
    return el("span", { class: `spl-badge ${cls}` }, t.freshness[status] || status || t.none);
  }

  // ---------- G04.05: Social listening ----------
  function renderListeningTab() {
    const sourcesCard = card(t.sourcesTitle, "G04.05");
    if (ui.sources.length === 0) {
      sourcesCard.append(el("p", { class: "spl-empty" }, t.noSources));
    } else {
      const list = el("div", { class: "spl-records" });
      for (const s of ui.sources) {
        list.append(
          el(
            "article",
            { class: "spl-record" },
            el(
              "div",
              { class: "spl-record-head" },
              el("span", { class: "spl-record-title" }, `${s.account} (${s.id})`),
              el("div", { class: "spl-meta-row" }, el("span", { class: "spl-badge spl-badge-info" }, s.platform), freshnessBadge(s.freshness?.status)),
            ),
            el(
              "div",
              { class: "spl-meta-row" },
              el("span", {}, t.mentionsCount(s.mentionCount ?? 0)),
              el("span", {}, `${t.fieldPermission}: ${t.permissionLabel[s.permission] || s.permission}`),
              s.termsAccepted === true ? el("span", { class: "spl-badge spl-badge-ok" }, t.termsAccepted) : null,
              el("span", {}, `${t.latestObserved}: ${s.freshness?.latestObservedAt ? fmtDate(s.freshness.latestObservedAt, l) : t.none}`),
            ),
            el("div", { class: "spl-meta-row" }, el("span", {}, `${t.authorizedBy}: ${s.authorizedBy || t.none} · ${fmtDate(s.authorizedAt, l)}`)),
            s.note ? el("p", { class: "spl-text" }, s.note) : null,
          ),
        );
      }
      sourcesCard.append(list);
    }

    if (isAdmin) {
      const sId = el("input", { type: "text", required: true, placeholder: "src-linkedin-kayros" });
      const sPlat = selectOf(LISTENING_PLATFORMS);
      const sAcc = el("input", { type: "text", required: true, placeholder: "kayroslab" });
      const sPerm = selectOf(LISTENING_PERMISSIONS, (p) => t.permissionLabel[p]);
      const sNote = el("input", { type: "text" });
      const terms = checkRow("spl-s-terms", t.fieldTerms);
      sourcesCard.append(
        el(
          "form",
          {
            class: "spl-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              if (!terms.input.checked) {
                setStatus(t.termsRequired, "err");
                return;
              }
              await run(
                () => api("/social-listening/source-save", {
                  id: sId.value.trim(),
                  platform: sPlat.value,
                  account: sAcc.value.trim(),
                  permission: sPerm.value,
                  termsAccepted: true,
                  ...(sNote.value.trim() ? { note: sNote.value.trim() } : {}),
                }),
                (res) => t.savedOk(res?.note),
              );
            },
          },
          el("strong", {}, t.addSource),
          el("div", { class: "spl-form-grid" }, makeField("spl-s-id", t.fieldId, sId), makeField("spl-s-plat", t.fieldPlatform, sPlat), makeField("spl-s-acc", t.fieldAccount, sAcc), makeField("spl-s-perm", t.fieldPermission, sPerm), makeField("spl-s-note", t.fieldNote, sNote, true)),
          terms.row,
          el("div", { class: "spl-btn-row" }, el("button", { type: "submit", class: "spl-btn-primary" }, t.saveSource)),
        ),
      );
    }

    const rightCard = card(t.perfTitle, "G04.05");
    rightCard.append(el("p", { class: "spl-hint" }, t.perfHint));
    const fromIn = el("input", { type: "date", required: true, value: ui.perfFrom });
    const toIn = el("input", { type: "date", required: true, value: ui.perfTo });
    rightCard.append(
      el(
        "form",
        {
          class: "spl-form",
          onSubmit: async (ev) => {
            ev.preventDefault();
            ui.perfFrom = fromIn.value;
            ui.perfTo = toIn.value;
            await loadPerformance();
            setStatus(ui.perfError ? t.actionError(ui.perfError) : "", ui.perfError ? "err" : "info");
            draw();
          },
        },
        el("div", { class: "spl-form-grid" }, makeField("spl-p-from", t.fieldFrom, fromIn), makeField("spl-p-to", t.fieldTo, toIn)),
        el("div", { class: "spl-btn-row" }, el("button", { type: "submit", class: "spl-btn-primary" }, t.perfBtn)),
      ),
    );
    if (ui.perfError) {
      rightCard.append(el("p", { class: "spl-empty" }, t.actionError(ui.perfError)));
    } else if (!ui.performance || ui.performance.length === 0) {
      rightCard.append(el("p", { class: "spl-empty" }, t.noPerf));
    } else {
      const first = ui.performance[0]?.performance?.window;
      const table = el(
        "table",
        { class: "spl-table" },
        el("thead", {}, el("tr", {}, ...[t.colSource, t.colPlatform, t.colFreshness, t.colMentions, t.likes, t.comments, t.shares, t.views].map((h) => el("th", { scope: "col" }, h)))),
        el(
          "tbody",
          {},
          ...ui.performance.map((p) => {
            const perf = p.performance || {};
            return el(
              "tr",
              {},
              el("td", {}, `${p.account || ""} (${p.sourceId})`),
              el("td", {}, p.platform),
              el("td", {}, freshnessBadge(p.freshness?.status)),
              el("td", {}, String(perf.mentions ?? 0)),
              ...MENTION_METRICS.map((m) => el("td", {}, metricText(perf[m]))),
            );
          }),
        ),
      );
      rightCard.append(el("div", { class: "spl-result-box" }, first ? el("strong", {}, t.perfWindow(first.from, first.to)) : null, el("div", { class: "spl-table-wrap" }, table)));
    }

    if (isAdmin && ui.sources.length > 0) {
      const iSrc = el("select", { required: true }, ...ui.sources.map((s, idx) => el("option", { value: s.id, selected: idx === 0 }, `${s.account} · ${s.platform} (${s.id})`)));
      const iJson = el("textarea", { required: true, class: "spl-json" }, JSON.stringify([{ id: "mention-001", platform: ui.sources[0].platform, author: "@auteur", excerpt: "Extrait observé…", url: "https://example.com/post/1", keyword: "kayros", observedAt: "2026-12-20T10:00:00.000Z", metrics: { likes: 12, comments: 3, shares: null, views: 480 } }], null, 2));
      rightCard.append(
        el(
          "form",
          {
            class: "spl-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              let mentions;
              try {
                mentions = JSON.parse(iJson.value);
                if (!Array.isArray(mentions)) throw new Error("not array");
              } catch {
                setStatus(t.invalidJson, "err");
                return;
              }
              await run(() => api("/social-listening/mention-import", { sourceId: iSrc.value, mentions }), (res) => t.importedOk(res?.imported ?? 0, res?.note));
            },
          },
          el("strong", {}, t.importTitle),
          el("p", { class: "spl-hint" }, t.importHint),
          el("div", { class: "spl-form-grid" }, makeField("spl-i-src", t.colSource, iSrc, true), makeField("spl-i-json", t.fieldMentionsJson, iJson, true)),
          el("div", { class: "spl-btn-row" }, el("button", { type: "submit", class: "spl-btn-primary" }, t.importBtn)),
        ),
      );
    }

    // Sources and import on the left, window picker on the right; measured results span the full width below so no column is clipped.
    const forms = [...rightCard.querySelectorAll(":scope > form")];
    const mentionForm = forms[1] || null;
    if (mentionForm) { mentionForm.remove(); sourcesCard.append(mentionForm); }
    const results = [...rightCard.children].filter((c) => c.classList.contains("spl-result-box") || c.classList.contains("spl-empty"));
    const wide = el("section", { class: "spl-card" }, el("div", { class: "spl-card-head" }, el("h3", { class: "spl-card-title" }, t.perfResultsTitle), el("span", { class: "spl-slice-tag" }, "G04.05")));
    wide.append(...results);
    return el("div", { class: "spl-panel" }, wide, el("div", { class: "spl-grid-2" }, sourcesCard, rightCard));
  }

  // ---------- G04.06: Digital PR ----------
  function rememberPitch(pitch) {
    if (!pitch?.id) return;
    ui.sessionPitches = [pitch, ...ui.sessionPitches.filter((p) => p.id !== pitch.id)];
  }

  function renderPrTab() {
    const prospectsCard = card(t.prospectsTitle, "G04.06");
    if (ui.prospects.length === 0) {
      prospectsCard.append(el("p", { class: "spl-empty" }, t.noProspects));
    } else {
      const list = el("div", { class: "spl-records" });
      for (const p of ui.prospects) {
        const revoked = p.status === "revoked";
        const href = safeHref(p.evidenceUrl);
        const reason = el("input", { type: "text", class: "spl-inline-input", placeholder: t.revokeReasonPh, "aria-label": t.revokeReasonPh });
        list.append(
          el(
            "article",
            { class: "spl-record" },
            el(
              "div",
              { class: "spl-record-head" },
              el("span", { class: "spl-record-title" }, `${p.outlet} (${p.id})`),
              el("div", { class: "spl-meta-row" }, el("span", { class: revoked ? "spl-badge spl-badge-err" : "spl-badge spl-badge-ok" }, revoked ? t.statusRevoked : t.statusActive), el("span", { class: "spl-badge spl-badge-neutral" }, t.pitchCount(p.pitchCount ?? 0))),
            ),
            el("div", { class: "spl-meta-row" }, el("span", {}, `${t.evidenceLink}: `), href ? el("a", { class: "spl-link", href, target: "_blank", rel: "noopener noreferrer" }, href) : el("span", {}, p.evidenceUrl || t.none), el("span", {}, `${t.crmLink}: ${p.crmContactKey || t.none}`)),
            el("p", { class: "spl-text" }, el("strong", {}, `${t.fieldRelevance}: `), p.relevance || t.none),
            el("p", { class: "spl-text" }, el("strong", {}, `${t.fieldRationale}: `), p.rationale || t.none),
            revoked ? el("p", { class: "spl-text" }, t.revokedTrace(p.revokedBy || t.none, fmtDate(p.revokedAt, l), p.revocationReason), " ", t.revokedDurable) : null,
            isAdmin && !revoked
              ? el(
                  "div",
                  { class: "spl-btn-row" },
                  reason,
                  el(
                    "button",
                    {
                      type: "button",
                      class: "spl-btn-danger",
                      onClick: () => run(() => api("/digital-pr/prospect-revoke", { id: p.id, ...(reason.value.trim() ? { reason: reason.value.trim() } : {}) }), (res) => t.savedOk(res?.note)),
                    },
                    t.revokeBtn,
                  ),
                )
              : null,
          ),
        );
      }
      prospectsCard.append(list);
    }

    if (isAdmin) {
      const pId = el("input", { type: "text", required: true, placeholder: "prsp-techrd" });
      const pOut = el("input", { type: "text", required: true, placeholder: "TechRD Magazine" });
      const pEv = el("input", { type: "url", required: true, placeholder: "https://techrd.example/articles/ai-crm" });
      const pCrm = el("input", { type: "text", required: true, placeholder: "contact-42" });
      const pRel = el("textarea", { required: true });
      const pRat = el("textarea", { required: true });
      prospectsCard.append(
        el(
          "form",
          {
            class: "spl-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              await run(
                () => api("/digital-pr/prospect-save", { id: pId.value.trim(), outlet: pOut.value.trim(), evidenceUrl: pEv.value.trim(), crmContactKey: pCrm.value.trim(), relevance: pRel.value.trim(), rationale: pRat.value.trim() }),
                (res) => t.savedOk(res?.note),
              );
            },
          },
          el("strong", {}, t.addProspect),
          el("div", { class: "spl-form-grid" }, makeField("spl-pr-id", t.fieldId, pId), makeField("spl-pr-out", t.fieldOutlet, pOut), makeField("spl-pr-ev", t.fieldEvidence, pEv), makeField("spl-pr-crm", t.fieldCrm, pCrm), makeField("spl-pr-rel", t.fieldRelevance, pRel, true), makeField("spl-pr-rat", t.fieldRationale, pRat, true)),
          el("div", { class: "spl-btn-row" }, el("button", { type: "submit", class: "spl-btn-primary" }, t.saveProspect)),
        ),
      );
    }

    const pitchCard = card(t.pitchTitle, "G04.06");
    pitchCard.append(el("p", { class: "spl-hint" }, t.pitchHint));
    if (ui.sessionPitches.length === 0) {
      pitchCard.append(el("p", { class: "spl-empty" }, t.noSessionPitches));
    } else {
      const list = el("div", { class: "spl-records" });
      for (const p of ui.sessionPitches) {
        const withdrawn = p.status === "withdrawn";
        list.append(
          el(
            "article",
            { class: "spl-record" },
            el(
              "div",
              { class: "spl-record-head" },
              el("span", { class: "spl-record-title" }, `${p.subject} (${p.id})`),
              el("div", { class: "spl-meta-row" }, el("span", { class: "spl-badge spl-badge-info" }, t.channelLabel[p.channel] || p.channel), el("span", { class: withdrawn ? "spl-badge spl-badge-neutral" : "spl-badge spl-badge-ok" }, withdrawn ? t.statusWithdrawn : t.statusConfirmed)),
            ),
            el("div", { class: "spl-meta-row" }, el("span", {}, `${t.fieldProspect}: ${p.prospectId}`), el("span", {}, t.confirmedBy(p.confirmedBy || t.none, fmtDate(p.confirmedAt, l))), withdrawn ? el("span", {}, t.withdrawnBy(p.withdrawnBy || t.none, fmtDate(p.withdrawnAt, l))) : null),
            el("p", { class: "spl-text" }, p.message || ""),
            p.note ? el("p", { class: "spl-hint" }, p.note) : null,
            isAdmin && !withdrawn
              ? el("div", { class: "spl-btn-row" }, el("button", { type: "button", class: "spl-btn-danger", onClick: () => run(async () => { const res = await api("/digital-pr/pitch-withdraw", { id: p.id }); rememberPitch(res?.pitch); return res; }, (res) => t.savedOk(res?.note)) }, t.withdrawBtn))
              : null,
          ),
        );
      }
      pitchCard.append(list);
    }

    const active = ui.prospects.filter((p) => p.status !== "revoked");
    if (isAdmin) {
      if (active.length === 0) {
        pitchCard.append(el("p", { class: "spl-empty" }, t.noActiveProspects));
      } else {
        const hId = el("input", { type: "text", required: true, placeholder: "pitch-techrd-01" });
        const hPr = el("select", { required: true }, ...active.map((p, idx) => el("option", { value: p.id, selected: idx === 0 }, `${p.outlet} (${p.id})${p.pitchCount ? ` · ${t.pitchCount(p.pitchCount)}` : ""}`)));
        const hCh = selectOf(PR_CHANNELS, (c) => t.channelLabel[c]);
        const hSub = el("input", { type: "text", required: true });
        const hMsg = el("textarea", { required: true });
        const hNote = el("input", { type: "text" });
        const confirm = checkRow("spl-h-confirm", t.fieldConfirm);
        pitchCard.append(
          el(
            "form",
            {
              class: "spl-form",
              onSubmit: async (ev) => {
                ev.preventDefault();
                if (!confirm.input.checked) {
                  setStatus(t.confirmRequired, "err");
                  return;
                }
                await run(
                  async () => {
                    const res = await api("/digital-pr/pitch-save", { id: hId.value.trim(), prospectId: hPr.value, channel: hCh.value, subject: hSub.value.trim(), message: hMsg.value.trim(), confirmed: true, ...(hNote.value.trim() ? { note: hNote.value.trim() } : {}) });
                    rememberPitch(res?.pitch);
                    return res;
                  },
                  (res) => t.savedOk(res?.note),
                );
              },
            },
            el("strong", {}, t.addPitch),
            el("div", { class: "spl-form-grid" }, makeField("spl-h-id", t.fieldId, hId), makeField("spl-h-pr", t.fieldProspect, hPr), makeField("spl-h-ch", t.fieldChannel, hCh), makeField("spl-h-sub", t.fieldSubject, hSub), makeField("spl-h-msg", t.fieldMessage, hMsg, true), makeField("spl-h-note", t.fieldNote, hNote, true)),
            confirm.row,
            el("div", { class: "spl-btn-row" }, el("button", { type: "submit", class: "spl-btn-primary" }, t.savePitch)),
          ),
        );
      }

      const wId = el("input", { type: "text", required: true, placeholder: "pitch-techrd-01" });
      pitchCard.append(
        el(
          "form",
          {
            class: "spl-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              await run(async () => { const res = await api("/digital-pr/pitch-withdraw", { id: wId.value.trim() }); rememberPitch(res?.pitch); return res; }, (res) => t.savedOk(res?.note));
            },
          },
          el("strong", {}, t.withdrawById),
          el("div", { class: "spl-form-grid" }, makeField("spl-w-id", t.fieldPitchId, wId)),
          el("div", { class: "spl-btn-row" }, el("button", { type: "submit", class: "spl-btn-danger" }, t.withdrawBtn)),
        ),
      );
    }

    return el("div", { class: "spl-panel" }, el("div", { class: "spl-grid-2" }, prospectsCard, pitchCard));
  }

  // ---------- G04.04: Local workspace ----------
  function healthDetail(check) {
    if (l === "fr") return check.detail;
    if (check.status === "missing" || check.status === "unknown") return t.healthDetail[check.id] || check.detail;
    if (check.id === "additional-categories") {
      const n = Number.parseInt(check.detail, 10);
      return Number.isFinite(n) ? t.addCatsDetail(n) : check.detail;
    }
    if (check.id === "performance-freshness") {
      const m = /(\d{4}-\d{2}-\d{2})/.exec(check.detail || "");
      if (m) return check.status === "stale" ? t.freshStale(m[1]) : t.freshCurrent(m[1]);
    }
    return check.detail;
  }

  function healthBadge(status) {
    const cls = status === "ok" || status === "current" ? "spl-badge-ok" : status === "missing" || status === "stale" ? "spl-badge-warn" : "spl-badge-neutral";
    return el("span", { class: `spl-badge ${cls}` }, t.healthStatus[status] || status);
  }

  function renderLocalTab() {
    const locCard = card(t.locationsTitle, "G04.04");
    if (ui.locations.length === 0) {
      locCard.append(el("p", { class: "spl-empty" }, t.noLocations));
    } else {
      const list = el("div", { class: "spl-records" });
      for (const loc of ui.locations) {
        const lp = loc.latestPerformance;
        list.append(
          el(
            "article",
            { class: "spl-record" },
            el(
              "div",
              { class: "spl-record-head" },
              el("span", { class: "spl-record-title" }, `${loc.name} (${loc.id})`),
              el("div", { class: "spl-meta-row" }, el("span", { class: "spl-badge spl-badge-info" }, loc.country), el("span", { class: "spl-badge spl-badge-neutral" }, loc.primaryCategory)),
            ),
            el("div", { class: "spl-meta-row" }, el("span", {}, `${t.fieldWebsite}: ${loc.website}`), el("span", {}, `${t.checkLabel.phone}: ${loc.phone || t.healthStatus.missing}`), el("span", {}, `GBP: ${loc.placeId || t.healthStatus.missing}`)),
            el("div", { class: "spl-meta-row" }, el("span", {}, `${t.fieldLanguages}: ${(loc.languages || []).join(", ") || t.none}`), loc.additionalCategories?.length ? el("span", {}, `${t.addCatsLabel}: ${loc.additionalCategories.join(", ")}`) : null),
            lp
              ? el(
                  "div",
                  { class: "spl-meta-row" },
                  el("strong", {}, `${t.latestPerf}:`),
                  el("span", {}, `${t.period(lp.periodStart, lp.periodEnd)} · ${t.sourceLabel[lp.source] || lp.source}`),
                  ...PERF_METRICS.map((m) => el("span", {}, `${m === "views" ? t.views : t[m]}: ${metricText(lp.metrics?.[m])}`)),
                )
              : el("div", { class: "spl-meta-row" }, el("strong", {}, `${t.latestPerf}:`), el("span", {}, t.healthDetail["performance-freshness"])),
            loc.note ? el("p", { class: "spl-text" }, loc.note) : null,
          ),
        );
      }
      locCard.append(list);
    }

    if (isAdmin) {
      const lId = el("input", { type: "text", required: true, placeholder: "kayros-paris" });
      const lName = el("input", { type: "text", required: true });
      const lWeb = el("input", { type: "url", required: true, placeholder: "https://gtm.kayroslab.com/" });
      const lPlace = el("input", { type: "text" });
      const lPhone = el("input", { type: "text", placeholder: "+33123456789" });
      const lCat = el("input", { type: "text", required: true });
      const lAdd = el("input", { type: "text" });
      const lCountry = el("input", { type: "text", required: true, placeholder: "FR", maxlength: "2" });
      const lLangs = el("input", { type: "text", required: true, placeholder: "fr, en" });
      const lNote = el("input", { type: "text" });
      locCard.append(
        el(
          "form",
          {
            class: "spl-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              await run(
                () => api("/local-workspace/location-save", {
                  id: lId.value.trim(),
                  name: lName.value.trim(),
                  website: lWeb.value.trim(),
                  ...(lPlace.value.trim() ? { placeId: lPlace.value.trim() } : {}),
                  ...(lPhone.value.trim() ? { phone: lPhone.value.trim() } : {}),
                  primaryCategory: lCat.value.trim(),
                  additionalCategories: splitCsv(lAdd.value),
                  country: lCountry.value.trim().toUpperCase(),
                  languages: splitCsv(lLangs.value),
                  ...(lNote.value.trim() ? { note: lNote.value.trim() } : {}),
                }),
                (res) => t.savedOk(res?.note),
              );
            },
          },
          el("strong", {}, t.addLocation),
          el("p", { class: "spl-hint" }, t.locationHint),
          el("div", { class: "spl-form-grid" }, makeField("spl-l-id", t.fieldSlug, lId), makeField("spl-l-name", t.fieldName, lName), makeField("spl-l-web", t.fieldWebsite, lWeb), makeField("spl-l-place", t.fieldPlaceId, lPlace), makeField("spl-l-phone", t.fieldPhone, lPhone), makeField("spl-l-cat", t.fieldPrimaryCat, lCat), makeField("spl-l-add", t.fieldAddCats, lAdd), makeField("spl-l-country", t.fieldCountry, lCountry), makeField("spl-l-langs", t.fieldLanguages, lLangs), makeField("spl-l-note", t.fieldNote, lNote)),
          el("div", { class: "spl-btn-row" }, el("button", { type: "submit", class: "spl-btn-primary" }, t.saveLocation)),
        ),
      );
    }

    const right = el("div", { class: "spl-panel" });
    const healthCard = card(t.healthTitle, "G04.04");
    healthCard.append(el("p", { class: "spl-hint" }, t.healthHint));
    if (ui.health.length === 0) {
      healthCard.append(el("p", { class: "spl-empty" }, t.noLocations));
    } else {
      const list = el("div", { class: "spl-records" });
      for (const h of ui.health) {
        const loc = ui.locations.find((x) => x.id === h.locationId);
        list.append(
          el(
            "article",
            { class: "spl-record" },
            el("div", { class: "spl-record-head" }, el("span", { class: "spl-record-title" }, loc ? `${loc.name} (${h.locationId})` : h.locationId)),
            el(
              "div",
              { class: "spl-records" },
              ...(h.checks || []).map((c) => el("div", { class: "spl-meta-row" }, el("span", { class: "spl-badge spl-badge-info" }, t.checkLabel[c.id] || c.id), healthBadge(c.status), el("span", {}, healthDetail(c)))),
            ),
          ),
        );
      }
      healthCard.append(list);
    }

    if (isAdmin && ui.locations.length > 0) {
      const fId = el("input", { type: "text", required: true, placeholder: "perf-paris-2026-12" });
      const fLoc = el("select", { required: true }, ...ui.locations.map((x, idx) => el("option", { value: x.id, selected: idx === 0 }, `${x.name} (${x.id})`)));
      const fSrc = selectOf(PERF_SOURCES, (s) => t.sourceLabel[s]);
      const fStart = el("input", { type: "date", required: true, value: dayOffset(31) });
      const fEnd = el("input", { type: "date", required: true, value: dayOffset(1) });
      const metricInputs = Object.fromEntries(PERF_METRICS.map((m) => [m, el("input", { type: "number", min: "0", step: "1" })]));
      const metricLabel = { views: t.views, searches: t.searches, calls: t.calls, directions: t.directions, interactions: t.interactions, bookings: t.bookings };
      healthCard.append(
        el(
          "form",
          {
            class: "spl-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              let metrics;
              try {
                metrics = Object.fromEntries(PERF_METRICS.map((m) => [m, readMetric(metricInputs[m])]));
              } catch (err) {
                setStatus(err.message, "err");
                return;
              }
              await run(() => api("/local-workspace/performance-import", { id: fId.value.trim(), locationId: fLoc.value, source: fSrc.value, periodStart: fStart.value, periodEnd: fEnd.value, metrics }), (res) => t.savedOk(res?.note));
            },
          },
          el("strong", {}, t.perfImportTitle),
          el("p", { class: "spl-hint" }, t.perfImportHint),
          el(
            "div",
            { class: "spl-form-grid" },
            makeField("spl-f-id", t.fieldId, fId),
            makeField("spl-f-loc", t.fieldLocation, fLoc),
            makeField("spl-f-src", t.fieldPerfSource, fSrc),
            makeField("spl-f-start", t.fieldPeriodStart, fStart),
            makeField("spl-f-end", t.fieldPeriodEnd, fEnd),
            ...PERF_METRICS.map((m) => makeField(`spl-f-${m}`, metricLabel[m], metricInputs[m])),
          ),
          el("div", { class: "spl-btn-row" }, el("button", { type: "submit", class: "spl-btn-primary" }, t.importPerfBtn)),
        ),
      );
    }
    right.append(healthCard);

    const updCard = card(t.updatesTitle, "G04.04");
    updCard.append(el("p", { class: "spl-hint" }, t.updatesHint));
    const updates = ui.locations.flatMap((loc) => (Array.isArray(loc.updates) ? loc.updates : []));
    if (updates.length === 0) {
      updCard.append(el("p", { class: "spl-empty" }, t.noUpdates));
    } else {
      const list = el("div", { class: "spl-records" });
      for (const u of updates) {
        const cls = u.status === "approved" ? "spl-badge-ok" : u.status === "withdrawn" ? "spl-badge-neutral" : "spl-badge-warn";
        list.append(
          el(
            "article",
            { class: "spl-record" },
            el(
              "div",
              { class: "spl-record-head" },
              el("span", { class: "spl-record-title" }, `${u.locationId} · ${t.updateFieldLabel[u.field] || u.field} (${u.id})`),
              el("span", { class: `spl-badge ${cls}` }, t.updateStatus[u.status] || u.status),
            ),
            el("p", { class: "spl-text" }, u.value),
            el("div", { class: "spl-meta-row" }, el("span", {}, t.proposedBy(u.proposedBy || t.none, fmtDate(u.proposedAt, l))), u.approvedAt ? el("span", {}, t.approvedBy(u.approvedBy || t.none, fmtDate(u.approvedAt, l))) : null),
            u.note ? el("p", { class: "spl-hint" }, u.note) : null,
            isAdmin && u.status !== "withdrawn"
              ? el(
                  "div",
                  { class: "spl-btn-row" },
                  u.status === "proposed" ? el("button", { type: "button", class: "spl-btn-primary", onClick: () => run(() => api("/local-workspace/update-approve", { id: u.id }), (res) => t.savedOk(res?.note)) }, t.approveBtn) : null,
                  el("button", { type: "button", class: "spl-btn-danger", onClick: () => run(() => api("/local-workspace/update-withdraw", { id: u.id }), (res) => t.savedOk(res?.note)) }, t.withdrawBtn),
                )
              : null,
          ),
        );
      }
      updCard.append(list);
    }

    if (isAdmin && ui.locations.length > 0) {
      const uId = el("input", { type: "text", required: true, placeholder: "upd-paris-hours-01" });
      const uLoc = el("select", { required: true }, ...ui.locations.map((x, idx) => el("option", { value: x.id, selected: idx === 0 }, `${x.name} (${x.id})`)));
      const uField = selectOf(UPDATE_FIELDS, (f) => t.updateFieldLabel[f]);
      const uVal = el("textarea", { required: true });
      const uNote = el("input", { type: "text" });
      updCard.append(
        el(
          "form",
          {
            class: "spl-form",
            onSubmit: async (ev) => {
              ev.preventDefault();
              await run(() => api("/local-workspace/update-propose", { id: uId.value.trim(), locationId: uLoc.value, field: uField.value, value: uVal.value.trim(), ...(uNote.value.trim() ? { note: uNote.value.trim() } : {}) }), (res) => t.savedOk(res?.note));
            },
          },
          el("strong", {}, t.proposeUpdate),
          el("div", { class: "spl-form-grid" }, makeField("spl-u-id", t.fieldId, uId), makeField("spl-u-loc", t.fieldLocation, uLoc), makeField("spl-u-field", t.fieldUpdateField, uField), makeField("spl-u-note", t.fieldNote, uNote), makeField("spl-u-val", t.fieldValue, uVal, true)),
          el("div", { class: "spl-btn-row" }, el("button", { type: "submit", class: "spl-btn-primary" }, t.proposeBtn)),
        ),
      );
    }
    right.append(updCard);

    return el("div", { class: "spl-panel" }, el("div", { class: "spl-grid-2" }, locCard, right));
  }

  function renderActivePanel() {
    let content;
    if (ui.activeTab === "pr") content = renderPrTab();
    else if (ui.activeTab === "local") content = renderLocalTab();
    else content = renderListeningTab();
    return el("div", { role: "tabpanel", id: `spl-panel-${ui.activeTab}`, "aria-labelledby": `spl-tab-${ui.activeTab}` }, content);
  }

  function draw() {
    root.textContent = "";
    const header = el(
      "header",
      { class: "spl-header" },
      el("div", { class: "spl-header-main" }, el("p", { class: "spl-eyebrow" }, t.eyebrow), el("h2", { class: "spl-title" }, t.title), el("p", { class: "spl-subtitle" }, t.subtitle)),
      el(
        "div",
        { class: "spl-header-actions" },
        el(
          "button",
          {
            type: "button",
            class: "spl-btn-primary",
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
    const honesty = el("div", { class: "spl-honesty", role: "note" }, el("span", { class: "spl-honesty-tag" }, t.honestyTag), el("span", {}, t.honestyText));
    const ls = ui.listeningSummary;
    const ps = ui.prSummary;
    const ws = ui.localSummary;
    const kpis = el(
      "div",
      { class: "spl-kpis" },
      el("div", { class: "spl-kpi" }, el("span", { class: "spl-kpi-label" }, t.kpiListening), el("span", { class: "spl-kpi-value" }, t.kpiListeningValue(ls.sources ?? ui.sources.length)), el("span", { class: "spl-kpi-meta" }, t.kpiListeningMeta(ls.mentions ?? 0))),
      el("div", { class: "spl-kpi" }, el("span", { class: "spl-kpi-label" }, t.kpiPr), el("span", { class: "spl-kpi-value" }, t.kpiPrValue(ps.activeProspects ?? 0, ps.prospects ?? 0)), el("span", { class: "spl-kpi-meta" }, t.kpiPrMeta(ps.revokedProspects ?? 0, ps.pitches ?? 0, ps.withdrawnPitches ?? 0))),
      el("div", { class: "spl-kpi" }, el("span", { class: "spl-kpi-label" }, t.kpiLocal), el("span", { class: "spl-kpi-value" }, t.kpiLocalValue(ws.locations ?? ui.locations.length)), el("span", { class: "spl-kpi-meta" }, t.kpiLocalMeta(ws.performanceImports ?? 0, ws.updatesProposed ?? 0, ws.updatesApproved ?? 0))),
    );
    const tablist = el(
      "div",
      { class: "spl-tabs", role: "tablist", "aria-label": t.tabListLabel },
      ...TABS.map((tab, idx) =>
        el(
          "button",
          {
            type: "button",
            role: "tab",
            id: `spl-tab-${tab.id}`,
            class: "spl-tab",
            "aria-selected": ui.activeTab === tab.id ? "true" : "false",
            "aria-controls": `spl-panel-${tab.id}`,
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
              root.querySelector(`#spl-tab-${ui.activeTab}`)?.focus();
            },
          },
          `${tab.code} · ${tab[l]}`,
        ),
      ),
    );
    appendAll(root, [header, honesty, !isAdmin ? el("div", { class: "spl-readonly", role: "note" }, t.readOnly) : null, statusBar, kpis, tablist, renderActivePanel()]);
  }

  root.append(el("p", { class: "spl-empty" }, t.loading));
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
