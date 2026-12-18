/* Competitor Research Studio console UI (CR-02): the screens of the explicit
 * competitor panels, the authorized bounded imports and the deterministic
 * keyword gap (`gap-v1`) built in CR-01. The interface never invents what the
 * backend refuses: a competitor is only ever declared by an administrator,
 * never inferred; an import only runs when the operator submits one matched
 * cohort; a mismatched cohort is displayed as a refusal card listing the
 * incompatibilities, never a merged chart; a domain without an observation in
 * the cohort shows "no observation" — never a zero position, never a proof of
 * absence — and an unknown intent keeps the opportunity Unknown until the
 * operator declares it. No volume, CPC or difficulty is ever displayed: the
 * opportunity score is a transparent weighted hypothesis. */
import { el } from "./render.js";
import { LANG } from "./i18n.js";

const L = (fr, en) => LANG === "fr" ? fr : en;
const button = (text, action) => { const b = el("button", "btn btn-small", text); b.type = "button"; b.onclick = action; return b; };
const statusLine = () => { const p = el("p", "c-note"); p.setAttribute("role", "status"); return p; };
const note = (text) => el("p", "c-note", text);
const field = (span, input) => { const wrap = el("label"); wrap.style.display = "block"; wrap.append(el("span", "c-note", span), input); return wrap; };
const dateText = (value) => new Intl.DateTimeFormat(L("fr-FR", "en-GB"), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));

const DEPTHS = [10, 20, 50, 100];
const COMPETITOR_COLOURS = ["#7c3aed", "#ec4899", "#08734c", "#b45309"];
const GAP_LABELS = { missing: ["Manquant", "Missing"], weak: ["Faible", "Weak"], untapped: ["Inexploré", "Untapped"], shared: ["Partagé", "Shared"], strong: ["Fort", "Strong"] };
const GAP_COLOURS = { missing: "#b3261e", weak: "#b45309", untapped: "#7c3aed", shared: "#5f6368", strong: "#08734c" };
const GAP_ORDER = ["missing", "weak", "untapped", "shared", "strong"];
const INTENT_LABELS = { discovery: ["Découverte", "Discovery"], comparison: ["Comparaison", "Comparison"], transactional: ["Transactionnel", "Transactional"], navigational: ["Navigationnel", "Navigational"] };
const FEASIBILITY_LABELS = { asset: ["Actif existant", "Existing asset"], memory: ["Mémoire technique", "Technical memory"], none: ["Aucun", "None"] };
const METHOD_LABELS = { "serp-import": ["Import SERP", "SERP import"], "partner-api": ["API partenaire", "Partner API"], "manual": ["Relevé manuel", "Manual entry"] };
const QUALITY_LABELS = { 1: ["Éditorial confirmé (1.0)", "Confirmed editorial (1.0)"], 0.5: ["Graphe d’hôtes (0.5)", "Host-graph (0.5)"] };
const PROSPECT_LABELS = { none: ["Aucun", "None"], draft: ["Brouillon", "Draft"], approved: ["Approuvé", "Approved"], revoked: ["Révoqué", "Revoked"], ignored: ["Ignoré", "Ignored"] };
const PROSPECT_COLOURS = { none: "#5f6368", draft: "#b45309", approved: "#08734c", revoked: "#b3261e", ignored: "#5f6368" };
const GAP_SCORE_FORMULA = ["Score d’écart = nombre de concurrents liens (0-4) × pertinence (0-1, manuelle) × qualité éditoriale (1.0 confirmé, 0.5 graphe d’hôtes). Une pertinence non renseignée laisse le score inconnu, jamais deviné.", "Gap score = competitors linking (0-4) x relevance (0-1, manual) x editorial quality (1.0 confirmed, 0.5 host-graph). An undeclared relevance keeps the score Unknown, never guessed."];
const AI_COHORT_STATUS_LABELS = { hypothesis: ["hypothèse", "hypothesis"], approved: ["approuvée", "approved"], archived: ["archivée", "archived"] };
const AI_PROMPT_STATUS_LABELS = { hypothesis: ["hypothèse", "hypothesis"], tracked: ["suivi", "tracked"] };
const AI_REVIEW_LABELS = { pending: ["en attente de relecture", "pending review"], confirmed: ["confirmée", "confirmed"], rejected: ["rejetée", "rejected"] };
const AI_HOST_CLASS_LABELS = { own: ["hôte propre", "own host"], competitor: ["hôte concurrent", "competitor host"], "third-party": ["hôte tiers", "third-party host"] };

const ASSISTANT_QUESTION_LABELS = { "explain-gap": ["Expliquer l’écart", "Explain the gap"], "prioritise": ["Prioriser", "Prioritise"], "compare-ai-sov": ["Comparer la SoV IA", "Compare the AI SoV"], "draft-brief": ["Rédiger un brouillon de brief", "Draft a brief"], "audit-tracking": ["Auditer le suivi", "Audit the tracking"] };
const ASSISTANT_HELPFUL_LABELS = { confirmed: ["confirmée", "confirmed"], corrected: ["corrigée", "corrected"] };
const ASSISTANT_PRIORITY_LABELS = { high: ["haute", "high"], medium: ["moyenne", "medium"], low: ["basse", "low"] };

const gapBadge = (type) => {
  const b = el("span", "cr-gap-badge");
  b.style.border = `1px solid ${GAP_COLOURS[type]}`;
  b.style.color = GAP_COLOURS[type];
  b.style.borderRadius = "999px";
  b.style.padding = "0 8px";
  b.style.fontSize = "12px";
  b.style.whiteSpace = "nowrap";
  b.textContent = L(...GAP_LABELS[type]);
  b.setAttribute("aria-label", `${L("Type d’écart", "Gap type")} : ${L(...GAP_LABELS[type])}`);
  return b;
};

const select = (options, value, change, ariaLabel) => {
  const s = el("select");
  for (const [v, label] of options) { const o = el("option", "", label); o.value = v; s.append(o); }
  s.value = value;
  if (ariaLabel) s.setAttribute("aria-label", ariaLabel);
  s.onchange = () => change(s.value);
  return s;
};

const dot = (colour) => {
  const d = el("span");
  d.setAttribute("aria-hidden", "true");
  d.style.display = "inline-block";
  d.style.width = "10px";
  d.style.height = "10px";
  d.style.borderRadius = "50%";
  d.style.background = colour || "#5f6368";
  d.style.marginRight = "6px";
  d.style.verticalAlign = "middle";
  return d;
};

/** One cohort bar (engine, market, locale, device, depth, equal window): a
 * comparison only ever lives inside one matched cohort, so the import and the
 * gap declare exactly the same fields. */
const cohortControls = (panel) => {
  const engine = select([["google", "google"], ["bing", "bing"]], panel?.engine ?? "google", () => {});
  const device = select([["all", "all"], ["desktop", "desktop"], ["mobile", "mobile"]], panel?.device ?? "all", () => {});
  const depth = select(DEPTHS.map((d) => [String(d), `top ${d}`]), "10", () => {});
  const market = el("input"); market.size = 6; market.value = panel?.market ?? "FR";
  const locale = el("input"); locale.size = 8; locale.value = panel?.locale ?? "fr-FR";
  const start = el("input"); start.setAttribute("type", "date");
  const end = el("input"); end.setAttribute("type", "date");
  const box = el("div");
  box.style.display = "flex";
  box.style.flexWrap = "wrap";
  box.style.gap = "8px";
  box.style.alignItems = "flex-end";
  box.append(field(L("Moteur", "Engine"), engine), field(L("Marché", "Market"), market), field(L("Langue", "Locale"), locale), field(L("Appareil", "Device"), device), field(L("Profondeur", "Depth"), depth), field(L("Du", "From"), start), field(L("Au", "To"), end));
  return {
    box,
    values: () => ({ engine: engine.value, market: market.value, locale: locale.value, device: device.value, depth: Number(depth.value), windowStart: start.value, windowEnd: end.value }),
    fill: (cohort) => { engine.value = cohort.engine; market.value = cohort.market; locale.value = cohort.locale; device.value = cohort.device; depth.value = String(cohort.depth); start.value = cohort.windowStart; end.value = cohort.windowEnd; },
  };
};

/** Parse one authorized import from documented lines:
 * `keyword; domain; position; date (YYYY-MM-DD); url (optional)`.
 * An empty position means "observed, outside the declared depth": it stays an
 * observation, never a zero position. The position field may also be omitted
 * entirely (`keyword; domain; date; url`): a third field that is not a number
 * is the date, the position stays unknown, never guessed, never zero. */
export function parseObservations(text) {
  return text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const parts = line.split(";").map((part) => part.trim());
    const [keyword = "", domain = ""] = parts;
    const noPosition = parts.length > 2 && parts[2] !== "" && Number.isNaN(Number(parts[2]));
    const rawPosition = noPosition ? "" : parts[2] ?? "";
    return {
      keyword,
      domain,
      position: rawPosition === "" ? null : Number(rawPosition),
      observedAt: (noPosition ? parts[2] : parts[3]) ?? "",
      url: (noPosition ? parts[3] : parts[4]) || null,
    };
  });
}

/** Parse one authorized backlink sample from documented lines:
 * `source URL; target URL; anchor; follow; first seen (YYYY-MM-DD); last seen (optional); method cohort (e.g. cc-2026-11)`.
 * The anchor and the follow flag may be empty (unknown stays unknown, never
 * guessed), the last seen date is optional and every line must carry the same
 * method cohort: a backlink comparison only ever lives inside one cohort. */
export function parseBacklinkEdges(text) {
  return text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const parts = line.split(";").map((part) => part.trim());
    const [sourceUrl = "", targetUrl = "", anchor = "", follow = "", firstSeen = "", lastSeen = "", methodCohort = ""] = parts;
    return {
      sourceUrl,
      targetUrl,
      anchor: anchor || null,
      follow: follow === "" ? null : /^(true|1|oui|yes)$/i.test(follow) ? true : /^(false|0|non|no)$/i.test(follow) ? false : null,
      firstSeen,
      lastSeen: lastSeen || undefined,
      methodCohort,
    };
  });
}

export function renderCompetitorResearch({ api, me }) {
  const box = el("section", "app-strip competitor-research");
  const admin = me?.platformAdmin || me?.role === "tenant-admin";
  const message = statusLine();
  const panelsBox = el("div");
  const detailBox = el("div");
  let panels = [];
  let keywordSets = [];
  let intents = new Map();
  let feasibility = new Map();
  let sort = { key: "score", dir: -1 };
  let rerunGap = null;
  let backlinkRelevance = new Map();
  let backlinkSort = { key: "score", dir: -1 };
  let backlinkCohorts = [];
  let backlinkImportResult = null;
  let backlinkPanelId = null;
  let trackingSort = { key: "change", dir: -1 };

  const run = async (action, after) => {
    message.textContent = L("En cours…", "Working…");
    try { const data = await action(); message.textContent = ""; after(data); }
    catch (error) { message.textContent = error.message; }
  };

  box.append(
    el("h2", "", L("Studio de recherche concurrentielle", "Competitor research studio")),
    el("p", "c-note", L(
      "Panneaux déclarés par un administrateur, imports autorisés déclenchés par vous, écart calculé dans une seule cohorte appariée. Aucun concurrent n’est deviné, aucun volume n’est inventé.",
      "Panels declared by an administrator, authorized imports triggered by you, gap computed inside one matched cohort. No competitor is ever inferred, no volume is ever invented.",
    )),
    message,
    panelsBox,
    detailBox,
  );

  /* ---- panels: explicit, declared by an administrator ---- */
  const createBlock = () => {
    const block = el("details");
    const summary = el("summary", "", L("Créer un panneau", "Create a panel")); summary.append(el("span", "c-note", " /competitor-research/panel/create"));
    const name = el("input"); name.size = 30; name.placeholder = L("Nom (ex. Offre CRM, marché FR)", "Name (e.g. CRM offer, FR market)");
    const ownDomain = el("input"); ownDomain.size = 30; ownDomain.placeholder = L("Domaine propre (ex. acme.fr)", "Own domain (e.g. acme.com)");
    const market = el("input"); market.size = 6; market.value = "FR";
    const locale = el("input"); locale.size = 8; locale.value = "fr-FR";
    const engine = select([["google", "google"], ["bing", "bing"]], "google", () => {});
    const device = select([["all", "all"], ["desktop", "desktop"], ["mobile", "mobile"]], "all", () => {});
    block.append(summary, field(L("Nom", "Name"), name), field(L("Domaine propre", "Own domain"), ownDomain), field(L("Marché", "Market"), market), field(L("Langue", "Locale"), locale), field(L("Moteur", "Engine"), engine), field(L("Appareil", "Device"), device),
      button(L("Créer le panneau", "Create the panel"), () => run(
        () => api("/competitor-research/panel/create", { name: name.value, ownDomain: ownDomain.value, market: market.value, locale: locale.value, engine: engine.value, device: device.value }),
        () => { name.value = ""; ownDomain.value = ""; load(); },
      )));
    return block;
  };

  const drawPanels = () => {
    panelsBox.replaceChildren();
    if (panels.length) {
      const list = el("ul", "c-list");
      for (const panel of panels) {
        const li = el("li");
        li.append(button(`${panel.name} — ${panel.ownDomain} (v${panel.version}, ${panel.competitors.length} ${L("concurrents", "competitors")})`, () => openPanel(panel.id)));
        list.append(li);
      }
      panelsBox.append(el("h3", "", L("Panneaux de concurrents", "Competitor panels")), list);
    } else {
      panelsBox.append(el("p", "c-note", L("Aucun panneau pour l’instant. Un concurrent n’est jamais deviné : un administrateur le déclare explicitement.", "No panel yet. A competitor is never inferred: an administrator declares it explicitly.")));
    }
    if (admin) panelsBox.append(createBlock());
  };

  const load = () => run(() => api("/competitor-research/panel/list", {}), (data) => { panels = data.panels ?? []; drawPanels(); });

  /* ---- one panel: competitors, cohorts, import, gap, retained computations ---- */
  async function openPanel(id, imported) {
    message.textContent = "";
    detailBox.replaceChildren(note(L("Chargement du panneau…", "Loading the panel…")));
    try {
      const [detail, sets] = await Promise.all([
        api("/competitor-research/panel/get", { id }),
        api("/keyword-sets/list", {}).catch(() => ({ sets: [] })),
      ]);
      keywordSets = sets.sets ?? [];
      drawDetail(detail, imported);
    } catch (error) {
      detailBox.replaceChildren();
      message.textContent = error.message;
    }
  }

  function drawDetail(data, imported) {
    const panel = data.panel;
    const active = panel.status === "active";
    intents = new Map();
    feasibility = new Map();
    sort = { key: "score", dir: -1 };
    backlinkRelevance = new Map();
    backlinkSort = { key: "score", dir: -1 };
    trackingSort = { key: "change", dir: -1 };
    if (backlinkPanelId !== panel.id) { backlinkCohorts = []; backlinkImportResult = null; backlinkPanelId = panel.id; }
    detailBox.replaceChildren();
    const head = el("h3", "", `${panel.name} — ${panel.ownDomain}`);
    head.append(" ", el("span", "c-note", `v${panel.version}`));
    detailBox.append(head, note(data.note));

    /* competitors: declared, never inferred */
    const competitorsBox = el("details");
    competitorsBox.open = true;
    competitorsBox.append(el("summary", "", L("Concurrents déclarés", "Declared competitors")), el("p", "c-note", L("Quatre concurrents maximum, jamais inférés : chaque changement crée une nouvelle version du panneau, les résultats conservés gardent la leur.", "At most four competitors, never inferred: every change creates a new panel version, retained results keep theirs.")));
    if (panel.competitors.length) {
      const list = el("ul", "c-list");
      for (const competitor of panel.competitors) {
        const li = el("li");
        const span = el("span");
        span.append(dot(competitor.colour), el("span", "", `${competitor.domain}${competitor.label ? ` — ${competitor.label}` : ""} (${dateText(competitor.addedAt)})`));
        li.append(span);
        if (admin && active) li.append(" ", button(L("Retirer", "Remove"), () => run(
          () => api("/competitor-research/panel/remove-competitor", { id: panel.id, domain: competitor.domain }),
          (result) => drawDetail({ ...data, panel: result.panel, note: result.note }),
        )));
        list.append(li);
      }
      competitorsBox.append(list);
    } else {
      competitorsBox.append(el("p", "c-note", L("Aucun concurrent déclaré pour l’instant.", "No competitor declared yet.")));
    }
    if (admin && active) {
      const domain = el("input"); domain.size = 24; domain.placeholder = L("Domaine (ex. beta.fr)", "Domain (e.g. beta.com)");
      const label = el("input"); label.size = 18; label.placeholder = L("Libellé (optionnel)", "Label (optional)");
      competitorsBox.append(field(L("Domaine du concurrent", "Competitor domain"), domain), field(L("Libellé", "Label"), label),
        button(L("Ajouter au panneau", "Add to the panel"), () => run(
          () => api("/competitor-research/panel/add-competitor", { id: panel.id, domain: domain.value, label: label.value || undefined, colour: COMPETITOR_COLOURS[panel.competitors.length] ?? null }),
          (result) => drawDetail({ ...data, panel: result.panel, note: result.note }),
        )));
      const reason = el("input"); reason.size = 30; reason.placeholder = L("Raison d’archivage (optionnel)", "Archive reason (optional)");
      competitorsBox.append(field(L("Archiver (suppression douce)", "Archive (soft delete)"), reason),
        button(L("Archiver le panneau", "Archive the panel"), () => run(
          () => api("/competitor-research/panel/archive", { id: panel.id, reason: reason.value || undefined }),
          () => { detailBox.replaceChildren(); load(); },
        )));
    }
    detailBox.append(competitorsBox);

    const computationsBox = drawComputations(data.computations);

    if (!active) {
      detailBox.append(note(panel.archiveReason ? `${L("Panneau archivé", "Panel archived")} : ${panel.archiveReason}` : L("Panneau archivé : les preuves et calculs conservés restent consultables, aucune nouvelle comparaison.", "Panel archived: retained evidence and computations stay readable, no new comparison.")), computationsBox);
      return;
    }

    /* observed cohorts: one comparison only ever lives in one of them */
    const cohortsBox = el("details");
    cohortsBox.open = true;
    cohortsBox.append(el("summary", "", L("Cohortes importées", "Imported cohorts")), el("p", "c-note", L("Une comparaison reste dans une seule cohorte appariée (moteur, marché, langue, appareil, profondeur, fenêtres égales). Une cohorte non appariée est refusée, jamais fusionnée.", "A comparison only lives inside one matched cohort (engine, market, locale, device, depth, equal window). A mismatched cohort is refused, never merged.")));
    if (data.cohorts?.length) {
      const list = el("ul", "c-list");
      for (const cohort of data.cohorts) {
        const li = el("li", "", `${cohort.cohort.engine} · ${cohort.cohort.market} · ${cohort.cohort.locale} · ${cohort.cohort.device} · top ${cohort.cohort.depth} · ${cohort.cohort.windowStart} → ${cohort.cohort.windowEnd} — ${cohort.observations} ${L("observations", "observations")} (${dateText(cohort.lastObservedAt)})`);
        li.append(" ", button(L("Comparer cette cohorte", "Compare this cohort"), () => { gapCohort.fill(cohort.cohort); runGap(); }));
        list.append(li);
      }
      cohortsBox.append(list);
    } else {
      cohortsBox.append(el("p", "c-note", L("Aucun import pour l’instant : rien n’est récupéré avant un import que vous déclenchez.", "No import yet: nothing is fetched before an import you trigger.")));
    }
    detailBox.append(cohortsBox);

    /* authorized import: bounded, operator-triggered, one cohort per run */
    const importBox = el("details");
    importBox.append(el("summary", "", L("Importer des observations", "Import observations")), el("p", "c-note", L("Import autorisé, borné (1000 par lot), déclenché par vous : aucun scraping, aucune collecte autonome. Une observation par ligne : mot-clé ; domaine ; position (1 à 1000, vide = non observé dans la profondeur) ; date (AAAA-MM-JJ) ; URL (optionnelle). La position peut être omise : mot-clé ; domaine ; date ; URL.", "Authorized, bounded import (1000 per run), triggered by you: no scraping, no autonomous collection. One observation per line: keyword; domain; position (1 to 1000, empty = not observed within the depth); date (YYYY-MM-DD); URL (optional). The position may be omitted: keyword; domain; date; URL.")));
    const importCohort = cohortControls(panel);
    if (imported?.cohort) importCohort.fill(imported.cohort);
    const method = select(Object.entries(METHOD_LABELS).map(([v, lab]) => [v, L(...lab)]), "serp-import", () => {});
    const provider = el("input"); provider.size = 18; provider.placeholder = L("Fournisseur (optionnel)", "Provider (optional)");
    const rowsInput = el("textarea"); rowsInput.rows = 6; rowsInput.placeholder = "crm pour pme; acme.fr; 3; 2026-11-10\nlogiciel crm; beta.fr; 1; 2026-11-10; https://beta.fr/crm";
    const importResult = el("div");
    if (imported) importResult.append(drawImportResult(imported));
    importBox.append(importCohort.box, field(L("Méthode", "Method"), method), field(L("Fournisseur", "Provider"), provider), field(L("Observations", "Observations"), rowsInput),
      button(L("Importer le lot", "Import the batch"), () => {
        const parsed = parseObservations(rowsInput.value);
        if (!parsed.length) { message.textContent = L("Au moins une observation est requise.", "At least one observation is required."); return; }
        run(() => api("/competitor-research/observations/import", { panelId: panel.id, ...importCohort.values(), rows: parsed.map((row) => ({ ...row, method: method.value, provider: provider.value || null })) }),
          (result) => openPanel(panel.id, result));
      }), importResult);
    detailBox.append(importBox);

    /* deterministic keyword gap (gap-v1) */
    const gapBox = el("details");
    gapBox.open = true;
    gapBox.append(el("summary", "", L("Écart de mots-clés (gap-v1)", "Keyword gap (gap-v1)")), el("p", "c-note", L("Fenêtres vides = dernière cohorte importée. L’opportunité est une hypothèse pondérée (GapWeight × IntentWeight × Feasibility) : une intention inconnue reste inconnue, elle n’est jamais devinée. Les intentions déclarées sont conservées d’un calcul à l’autre pour un même mot-clé normalisé.", "Empty windows = latest imported cohort. The opportunity is a weighted hypothesis (GapWeight × IntentWeight × Feasibility): an unknown intent stays Unknown, it is never guessed. Declared intents are kept across runs for the same normalized keyword.")));
    const setSelect = select(keywordSets.map((set) => [set.id, `${set.name} (${set.keywords} ${L("mots-clés", "keywords")})`]), keywordSets[0]?.id ?? "", () => {});
    const sampleMinimum = el("input"); sampleMinimum.setAttribute("type", "number"); sampleMinimum.min = "5"; sampleMinimum.max = "500"; sampleMinimum.value = "30"; sampleMinimum.style.width = "70px";
    const gapCohort = cohortControls(panel);
    const gapOutput = el("div");
    gapBox.append(field(L("Ensemble de mots-clés déclaré", "Declared keyword set"), setSelect), field(L("Échantillon minimum par domaine", "Sample minimum per domain"), sampleMinimum), gapCohort.box,
      button(L("Calculer l’écart", "Compute the gap"), () => runGap()), gapOutput);
    if (!keywordSets.length) gapOutput.append(note(L("Aucun ensemble de mots-clés déclaré : créez-en un dans Mots-clés → Ensembles sauvegardés. L’écart compare une demande déclarée, jamais une base inventée.", "No declared keyword set: create one under Keywords → Saved keyword sets. The gap compares a declared demand, never an invented base.")));

    /* ---- backlink gap (backlink-gap-v1): evidence-first, never an authority score ---- */
    const backlinkBox = el("details");
    backlinkBox.open = true;
    backlinkBox.append(el("summary", "", L("Écart de backlinks (backlink-gap-v1)", "Backlink gap (backlink-gap-v1)")), el("p", "c-note", L(
      "Écart calculé en local dans une seule cohorte de méthode, à partir de l’échantillon importé : jamais un score d’autorité, jamais une preuve d’absence. Le prospect CRM exige une preuve publique, rien n’est envoyé depuis GTM Growth.",
      "Gap computed locally inside one method cohort, from the imported sample: never an authority score, never a proof of absence. The CRM prospect requires a public proof page, nothing is ever sent from GTM Growth.",
    )));

    const backlinkImport = el("details");
    backlinkImport.append(el("summary", "", L("Importer un échantillon de backlinks", "Import a backlink sample")), el("p", "c-note", L(
      "Import autorisé, borné (2000 arêtes par lot), une seule cohorte de méthode par lot, déclenché par vous : aucun scraping, aucune collecte autonome. Une arête par ligne : URL source ; URL cible ; ancre (optionnelle) ; follow (true/false, vide = inconnu) ; first seen (AAAA-MM-JJ) ; last seen (optionnel) ; cohorte de méthode (ex. cc-2026-11, identique pour tout le lot). Les doublons (source, cible, ancre) sont signalés avec l’arête conservée, jamais fusionnés. Une arête de graphe d’hôtes n’est pas un lien éditorial confirmé : la distinction est conservée partout.",
      "Authorized, bounded import (2000 edges per batch), one method cohort per batch, triggered by you: no scraping, no autonomous collection. One edge per line: source URL; target URL; anchor (optional); follow (true/false, empty = unknown); first seen (YYYY-MM-DD); last seen (optional); method cohort (e.g. cc-2026-11, the same for the whole batch). Duplicates (source, target, anchor) are reported with the kept edge, never merged. A host-graph edge is not a confirmed editorial link: the distinction is kept everywhere.",
    )));
    const edgeRows = el("textarea");
    edgeRows.rows = 6;
    edgeRows.placeholder = "https://press.example.com/guide; https://beta.fr/crm; meilleur CRM; true; 2026-11-05; 2026-11-20; cc-2026-11";
    const backlinkImportResultBox = el("div");
    if (backlinkImportResult) backlinkImportResultBox.append(drawBacklinkImportResult(backlinkImportResult));
    backlinkImport.append(field(L("Arêtes (une par ligne)", "Edges (one per line)"), edgeRows),
      button(L("Importer le lot de backlinks", "Import the backlink batch"), () => {
        const parsed = parseBacklinkEdges(edgeRows.value);
        if (!parsed.length) { message.textContent = L("Au moins une arête est requise.", "At least one edge is required."); return; }
        const cohorts = [...new Set(parsed.map((row) => row.methodCohort))];
        if (cohorts.length !== 1 || !cohorts[0]) {
          message.textContent = L("Une seule cohorte de méthode par lot : chaque ligne doit porter la même cohorte (ex. cc-2026-11).", "One method cohort per batch: every line must carry the same cohort (e.g. cc-2026-11).");
          return;
        }
        run(() => api("/competitor-research/backlinks/import", { panelId: panel.id, methodCohort: cohorts[0], rows: parsed.map(({ methodCohort, ...row }) => row) }),
          (result) => {
            backlinkImportResult = result;
            if (result.methodCohorts) backlinkCohorts = result.methodCohorts.map((c) => c.methodCohort);
            openPanel(panel.id);
          });
      }), backlinkImportResultBox);
    backlinkBox.append(backlinkImport);

    const backlinkCohortSelect = el("select");
    backlinkCohortSelect.setAttribute("aria-label", L("Cohorte de méthode", "Method cohort"));
    const fillBacklinkCohortOptions = (value) => {
      backlinkCohortSelect.replaceChildren();
      const latest = el("option", "", L("Dernière cohorte observée", "Latest observed cohort"));
      latest.value = "";
      backlinkCohortSelect.append(latest);
      for (const cohort of backlinkCohorts) { const option = el("option", "", cohort); option.value = cohort; backlinkCohortSelect.append(option); }
      backlinkCohortSelect.value = value ?? "";
    };
    fillBacklinkCohortOptions("");
    const backlinkSampleMinimum = el("input");
    backlinkSampleMinimum.setAttribute("type", "number");
    backlinkSampleMinimum.min = "5"; backlinkSampleMinimum.max = "500"; backlinkSampleMinimum.value = "30"; backlinkSampleMinimum.style.width = "70px";
    const backlinkOutput = el("div");
    let backlinkComputationsBox = drawBacklinkComputations([]);
    backlinkBox.append(
      field(L("Cohorte de méthode", "Method cohort"), backlinkCohortSelect),
      field(L("Échantillon minimum par domaine", "Sample minimum per domain"), backlinkSampleMinimum),
      button(L("Calculer l’écart de backlinks", "Compute the backlink gap"), () => runBacklinkGap()),
      backlinkOutput,
      backlinkComputationsBox,
    );

    function runBacklinkGap() {
      run(() => api("/competitor-research/backlink-gap", {
        panelId: panel.id,
        methodCohort: backlinkCohortSelect.value || undefined,
        sampleMinimum: Number(backlinkSampleMinimum.value) || 30,
        relevance: Object.fromEntries(backlinkRelevance),
      }), (result) => {
        if (result.methodCohorts) {
          backlinkCohorts = result.methodCohorts.map((c) => c.methodCohort);
          fillBacklinkCohortOptions(result.methodCohort ?? backlinkCohortSelect.value);
        }
        backlinkOutput.replaceChildren(drawBacklinkGapOutput(result, panel, fillBacklinkCohortOptions, runBacklinkGap));
        const fresh = drawBacklinkComputations(result.computations ?? []);
        backlinkComputationsBox.replaceWith(fresh);
        backlinkComputationsBox = fresh;
      });
    }

    /* ---- competitor atlas (atlas-v1): domain overview, no black-box scores ---- */
    const atlasBox = el("details");
    atlasBox.open = true;
    atlasBox.append(el("summary", "", L("Atlas des concurrents (atlas-v1)", "Competitor atlas (atlas-v1)")), el("p", "c-note", L(
      "Vue d’ensemble par domaine depuis les observations et échantillons importés, dans une seule cohorte appariée et une seule cohorte de méthode : chaque KPI affiche son dénominateur et sa fenêtre. Aucun Authority Score n’est calculé ; le trafic concurrent n’est jamais présenté comme mesuré ; une absence d’observation reste Unknown avec son motif, jamais un zéro, jamais une preuve d’absence.",
      "Domain overview from the imported observations and samples, inside one matched cohort and one method cohort: every KPI shows its denominator and window. No Authority Score is computed; competitor traffic is never presented as Measured; a missing observation stays Unknown with its reason, never a zero, never a proof of absence.",
    )));
    const atlasMethodCohorts = [];
    const atlasMethodSelect = el("select");
    atlasMethodSelect.setAttribute("aria-label", L("Cohorte de méthode", "Method cohort"));
    const fillAtlasMethodOptions = (value) => {
      atlasMethodSelect.replaceChildren();
      const latest = el("option", "", L("Dernière cohorte observée", "Latest observed cohort"));
      latest.value = "";
      atlasMethodSelect.append(latest);
      for (const cohort of atlasMethodCohorts) { const option = el("option", "", cohort); option.value = cohort; atlasMethodSelect.append(option); }
      atlasMethodSelect.value = value ?? "";
    };
    fillAtlasMethodOptions("");
    const atlasCohort = cohortControls(panel);
    const atlasSampleMinimum = el("input");
    atlasSampleMinimum.setAttribute("type", "number");
    atlasSampleMinimum.min = "5"; atlasSampleMinimum.max = "500"; atlasSampleMinimum.value = "30"; atlasSampleMinimum.style.width = "70px";
    const atlasOutput = el("div");
    atlasBox.append(
      field(L("Cohorte de méthode (backlinks)", "Method cohort (backlinks)"), atlasMethodSelect),
      field(L("Échantillon minimum par domaine", "Sample minimum per domain"), atlasSampleMinimum),
      atlasCohort.box,
      button(L("Ouvrir l’atlas", "Open the atlas"), () => runAtlas()),
      atlasOutput,
    );

    function runAtlas() {
      const body = { panelId: panel.id, sampleMinimum: Number(atlasSampleMinimum.value) || 30, ...atlasCohort.values() };
      if (atlasMethodSelect.value) body.methodCohort = atlasMethodSelect.value;
      run(() => api("/competitor-research/atlas", body), (result) => {
        if (result.methodCohorts) {
          atlasMethodCohorts.length = 0;
          for (const cohort of result.methodCohorts) atlasMethodCohorts.push(cohort.methodCohort);
          fillAtlasMethodOptions(result.methodCohort ?? atlasMethodSelect.value);
        }
        atlasOutput.replaceChildren(drawAtlasOutput(result, { fillCohort: (cohort) => atlasCohort.fill(cohort), rerun: runAtlas }));
      });
    }

    /* ---- position tracking (position-tracking-v2): measured differences, never causal claims ---- */
    const trackingBox = el("details");
    trackingBox.open = true;
    trackingBox.append(el("summary", "", L("Suivi de positions (position-tracking-v2)", "Position tracking (position-tracking-v2)")), el("p", "c-note", L(
      "Variations mesurées uniquement sur des paires strictement comparables (même mot-clé, même domaine, même cohorte, même méthode, fenêtres de même longueur) : une paire non appariée reste inconnue avec son motif, jamais un zéro, jamais une preuve d’absence. Une baisse est une différence mesurée avec ses preuves avant/après, jamais une affirmation de causalité. Aucune planification n’est active par défaut : chaque comparaison est déclenchée par vous.",
      "Measured changes only on strictly comparable pairs (same keyword, same domain, same cohort, same method, equal-length windows): an unmatched pair stays Unknown with its reason, never a zero, never a proof of absence. A drop is a measured difference with its before/after evidence, never a causal claim. No schedule is active by default: every comparison is triggered by you.",
    )));
    const trackingSetSelect = select(keywordSets.map((set) => [set.id, `${set.name} (${set.keywords} ${L("mots-clés", "keywords")})`]), keywordSets[0]?.id ?? "", () => {});
    const trackingCohort = cohortControls(panel);
    const trackingSampleMinimum = el("input");
    trackingSampleMinimum.setAttribute("type", "number");
    trackingSampleMinimum.min = "5"; trackingSampleMinimum.max = "500"; trackingSampleMinimum.value = "30"; trackingSampleMinimum.style.width = "70px";
    const previousStart = el("input"); previousStart.setAttribute("type", "date");
    const previousEnd = el("input"); previousEnd.setAttribute("type", "date");
    const previousWindowBox = el("div");
    previousWindowBox.style.display = "flex";
    previousWindowBox.style.gap = "8px";
    previousWindowBox.append(previousStart, previousEnd);
    const trackingOutput = el("div");
    trackingBox.append(
      field(L("Ensemble de mots-clés suivi", "Tracked keyword set"), trackingSetSelect),
      field(L("Échantillon minimum par domaine", "Sample minimum per domain"), trackingSampleMinimum),
      trackingCohort.box,
      field(L("Fenêtre précédente (vide = dernière fenêtre comparable observée)", "Previous window (empty = latest comparable observed window)"), previousWindowBox),
      button(L("Suivre les positions", "Track positions"), () => runTracking()),
      trackingOutput,
    );

    function runTracking() {
      if (!trackingSetSelect.value) { trackingOutput.replaceChildren(note(L("Un ensemble de mots-clés déclaré est requis.", "A declared keyword set is required."))); return; }
      const body = {
        panelId: panel.id, keywordSetId: trackingSetSelect.value,
        sampleMinimum: Number(trackingSampleMinimum.value) || 30,
        ...trackingCohort.values(),
      };
      if (previousStart.value && previousEnd.value) { body.previousWindowStart = previousStart.value; body.previousWindowEnd = previousEnd.value; }
      run(() => api("/competitor-research/position-tracking", body), (result) => {
        trackingOutput.replaceChildren(drawTrackingOutput(result, panel, {
          fillCohort: (cohort) => trackingCohort.fill(cohort),
          fillPrevious: (start, end) => { previousStart.value = start; previousEnd.value = end; },
          rerun: runTracking,
        }));
      });
    }

    /* ---- traffic and market (traffic-market-v1): measured own only, estimated competitors, nothing invented ---- */
    const trafficBox = el("details");
    trafficBox.open = true;
    trafficBox.append(el("summary", "", L("Trafic et marché (traffic-market-v1)", "Traffic and market (traffic-market-v1)")), el("p", "c-note", L(
      "Le domaine propre seul peut être importé comme Mesuré (GA4, GSC ou relevé manuel) ; un concurrent uniquement comme Estimé, avec sa méthode et sa source, toujours en fourchette, jamais en point. Une taille de marché n’existe qu’importée avec sa source et sa date. Les parts sont des parts d’observations avec leur dénominateur, le recoupement est un recoupement observé, jamais une audience réelle. Des fenêtres différentes sont signalées, jamais fusionnées.",
      "Only the own domain can be imported as Measured (GA4, GSC or a manual reading); a competitor only as Estimated, with its method and source, always a range, never a point. A market size only exists imported with its source and date. Shares are observed shares with their denominator, the overlap is an observed overlap, never a real audience. Different windows are signalled, never merged.",
    )));

    /* traffic record import: operator-triggered, one honest row per run */
    const trafficImportBox = el("details");
    trafficImportBox.append(el("summary", "", L("Importer un relevé de trafic", "Import a traffic record")), el("p", "c-note", L(
      "Import autorisé, borné et déclenché par vous : le trafic d’un concurrent n’est jamais mesuré, seul le domaine propre peut l’être. Une estimation exige une fourchette, jamais un point. Les doublons (domaine, période, nature) sont signalés avec le relevé conservé, jamais fusionnés.",
      "Authorized, bounded import triggered by you: a competitor's traffic is never measured, only the own domain can be. An estimate requires a range, never a point. Duplicates (domain, period, kind) are reported with the kept record, never merged.",
    )));
    const trafficDomain = select([[panel.ownDomain, `${panel.ownDomain} (${L("domaine propre", "own domain")})`], ...panel.competitors.map((competitor) => [competitor.domain, `${competitor.domain} (${L("concurrent", "competitor")})`])], panel.ownDomain, () => {});
    const trafficKind = select([["measured", L("Mesuré (domaine propre uniquement)", "Measured (own domain only)")], ["estimated", L("Estimé (fourchette)", "Estimated (range)")]], "measured", () => {});
    const trafficStart = el("input"); trafficStart.setAttribute("type", "date");
    const trafficEnd = el("input"); trafficEnd.setAttribute("type", "date");
    const trafficPeriodBox = el("div"); trafficPeriodBox.style.display = "flex"; trafficPeriodBox.style.gap = "8px"; trafficPeriodBox.append(trafficStart, trafficEnd);
    const trafficLow = el("input"); trafficLow.setAttribute("type", "number"); trafficLow.min = "0"; trafficLow.style.width = "90px";
    const trafficHigh = el("input"); trafficHigh.setAttribute("type", "number"); trafficHigh.min = "0"; trafficHigh.style.width = "90px";
    const trafficRangeBox = el("div"); trafficRangeBox.style.display = "flex"; trafficRangeBox.style.gap = "8px"; trafficRangeBox.append(trafficLow, trafficHigh);
    const trafficPoint = el("input"); trafficPoint.setAttribute("type", "number"); trafficPoint.min = "0"; trafficPoint.style.width = "90px";
    const trafficMethod = el("input"); trafficMethod.size = 18; trafficMethod.placeholder = L("Méthode (ex. panel-tiers)", "Method (e.g. third-party panel)");
    const trafficSample = el("input"); trafficSample.setAttribute("type", "number"); trafficSample.min = "0"; trafficSample.style.width = "90px";
    const trafficSource = select([["ga4", "ga4"], ["gsc", "gsc"], ["manual", L("relevé manuel", "manual reading")], ["import", "import"]], "ga4", () => {});
    const trafficImportResult = el("div");
    trafficImportBox.append(
      field(L("Domaine", "Domain"), trafficDomain),
      field(L("Nature du relevé", "Record kind"), trafficKind),
      field(L("Période (du → au)", "Period (from → to)"), trafficPeriodBox),
      field(L("Fourchette de visites (bas ; haut)", "Visits range (low; high)"), trafficRangeBox),
      field(L("Visites mesurées (point, domaine propre uniquement)", "Measured visits (point, own domain only)"), trafficPoint),
      field(L("Méthode", "Method"), trafficMethod),
      field(L("Taille d’échantillon (optionnel)", "Sample size (optional)"), trafficSample),
      field(L("Source", "Source"), trafficSource),
      button(L("Importer le relevé", "Import the record"), () => {
        const row = {
          domain: trafficDomain.value, kind: trafficKind.value,
          periodStart: trafficStart.value, periodEnd: trafficEnd.value,
          visitsLow: trafficLow.value === "" ? null : Number(trafficLow.value),
          visitsHigh: trafficHigh.value === "" ? null : Number(trafficHigh.value),
          visitsPoint: trafficPoint.value === "" ? null : Number(trafficPoint.value),
          method: trafficMethod.value || undefined,
          sampleSize: trafficSample.value === "" ? null : Number(trafficSample.value),
          source: trafficSource.value,
        };
        run(() => api("/competitor-research/traffic/import", { panelId: panel.id, rows: [row] }),
          (result) => { trafficImportResult.replaceChildren(drawTrafficImportResult(result)); runTraffic(); });
      }),
      trafficImportResult,
    );

    /* market size import: only ever imported, never computed */
    const marketSizeBox = el("details");
    marketSizeBox.append(el("summary", "", L("Importer une taille de marché", "Import a market size")), el("p", "c-note", L(
      "Une taille de marché n’est jamais calculée par GTM Growth : elle existe uniquement importée, en fourchette, avec sa source et sa date d’observation. Sans import, elle reste Unknown.",
      "A market size is never computed by GTM Growth: it only exists imported, as a range, with its source and observation date. Without an import it stays Unknown.",
    )));
    const marketName = el("input"); marketName.size = 18; marketName.placeholder = L("Nom du marché (optionnel)", "Market name (optional)");
    const sizeLow = el("input"); sizeLow.setAttribute("type", "number"); sizeLow.min = "0"; sizeLow.style.width = "110px";
    const sizeHigh = el("input"); sizeHigh.setAttribute("type", "number"); sizeHigh.min = "0"; sizeHigh.style.width = "110px";
    const sizeRangeBox = el("div"); sizeRangeBox.style.display = "flex"; sizeRangeBox.style.gap = "8px"; sizeRangeBox.append(sizeLow, sizeHigh);
    const sizeUnit = el("input"); sizeUnit.size = 10; sizeUnit.value = "visits";
    const sizeSource = el("input"); sizeSource.size = 24; sizeSource.placeholder = L("Source (obligatoire)", "Source (required)");
    const sizeObservedAt = el("input"); sizeObservedAt.setAttribute("type", "date");
    const marketSizeResult = el("div");
    marketSizeBox.append(
      field(L("Nom du marché", "Market name"), marketName),
      field(L("Fourchette (bas ; haut)", "Range (low; high)"), sizeRangeBox),
      field(L("Unité", "Unit"), sizeUnit),
      field(L("Source", "Source"), sizeSource),
      field(L("Date d’observation", "Observation date"), sizeObservedAt),
      button(L("Importer la taille de marché", "Import the market size"), () => {
        run(() => api("/competitor-research/market-size/import", {
          panelId: panel.id,
          marketName: marketName.value || undefined,
          sizeLow: sizeLow.value === "" ? null : Number(sizeLow.value),
          sizeHigh: sizeHigh.value === "" ? null : Number(sizeHigh.value),
          unit: sizeUnit.value || undefined,
          source: sizeSource.value,
          observedAt: sizeObservedAt.value || undefined,
        }), (result) => { marketSizeResult.replaceChildren(drawMarketSizeImportResult(result)); runTraffic(); });
      }),
      marketSizeResult,
    );

    /* the deterministic traffic and market view itself */
    const trafficMethodCohorts = [];
    const trafficMethodSelect = el("select");
    trafficMethodSelect.setAttribute("aria-label", L("Cohorte de méthode", "Method cohort"));
    const fillTrafficMethodOptions = (value) => {
      trafficMethodSelect.replaceChildren();
      const latest = el("option", "", L("Dernière cohorte observée", "Latest observed cohort"));
      latest.value = "";
      trafficMethodSelect.append(latest);
      for (const cohort of trafficMethodCohorts) { const option = el("option", "", cohort); option.value = cohort; trafficMethodSelect.append(option); }
      trafficMethodSelect.value = value ?? "";
    };
    fillTrafficMethodOptions("");
    const trafficCohort = cohortControls(panel);
    const trafficOutput = el("div");
    const trafficViewBox = el("details");
    trafficViewBox.append(el("summary", "", L("Vue trafic et marché", "Traffic and market view")));
    trafficViewBox.append(
      field(L("Cohorte de méthode (backlinks)", "Method cohort (backlinks)"), trafficMethodSelect),
      trafficCohort.box,
      button(L("Ouvrir la vue trafic et marché", "Open the traffic and market view"), () => runTraffic()),
      trafficOutput,
    );

    function runTraffic() {
      const body = { panelId: panel.id, ...trafficCohort.values() };
      if (trafficMethodSelect.value) body.methodCohort = trafficMethodSelect.value;
      run(() => api("/competitor-research/traffic-market", body), (result) => {
        if (result.methodCohorts) {
          trafficMethodCohorts.length = 0;
          for (const cohort of result.methodCohorts) trafficMethodCohorts.push(cohort.methodCohort);
          fillTrafficMethodOptions(result.methodCohort ?? trafficMethodSelect.value);
        }
        trafficOutput.replaceChildren(drawTrafficMarketOutput(result, { fillCohort: (cohort) => trafficCohort.fill(cohort), rerun: runTraffic }));
      });
    }

    trafficBox.append(trafficImportBox, marketSizeBox, trafficViewBox);

    /* ---- advertising research (ads-v1): paid keywords observed, verbatim copies, spend only imported ---- */
    const adsBox = el("details");
    adsBox.open = true;
    adsBox.append(el("summary", "", L("Publicité (ads-v1)", "Advertising (ads-v1)")));
    if (!data.adsEnabled) {
      // The flag gates the display too: no ads screens at all while off, only
      // the operator instruction, never a half-enabled interface.
      adsBox.append(el("p", "c-note", L(
        "Module publicitaire non activé : définissez COMPETITOR_ADS_V1=true sur le serveur pour activer les imports et vues publicitaires. Rien n’est récupéré, aucune donnée publicitaire n’existe avant cela.",
        "Advertising module not enabled: set COMPETITOR_ADS_V1=true on the server to enable the advertising imports and views. Nothing is fetched, no advertising data exists before that.",
      )));
    } else {
      adsBox.append(el("p", "c-note", L(
        "Mots-clés payants observés, copies publicitaires conservées verbatim et jamais réécrites (une copie revue gagne une observation datée), dépense uniquement importée avec sa source et sa fourchette, jamais estimée. Un changement de position n’est comparé que sur des fenêtres appariées de même longueur ; sans observation, tout reste Unknown, jamais zéro.",
        "Observed paid keywords, ad copies kept verbatim and never rewritten (a copy seen again only gains a dated sighting), spend only imported with its source and range, never estimated. A position change is only compared on matched equal windows; without an observation everything stays Unknown, never zero.",
      )));

      /* paid observation import: operator-triggered, one honest row per run */
      const adsImportBox = el("details");
      adsImportBox.append(el("summary", "", L("Importer une observation publicitaire", "Import a paid observation")), el("p", "c-note", L(
        "Import autorisé, borné et déclenché par vous (observation d’annonce SERP datée, export Google Ads en lecture seule ou relevé manuel de bibliothèque d’annonces) : aucun scraping, aucune collecte autonome. Les copies sont conservées verbatim, jamais réécrites ; les doublons (mot-clé, domaine, date) sont signalés avec l’observation conservée, jamais fusionnés.",
        "Authorized, bounded import triggered by you (a dated SERP ad sighting, a Google Ads read-only export or a manual ad library reading): no scraping, no autonomous collection. Copies are kept verbatim, never rewritten; duplicates (keyword, domain, date) are reported with the kept observation, never merged.",
      )));
      const adsCohort = cohortControls(panel);
      const adsKeyword = el("input"); adsKeyword.size = 24; adsKeyword.placeholder = L("Mot-clé (ex. essai crm)", "Keyword (e.g. crm trial)");
      const adsDomain = select([[panel.ownDomain, `${panel.ownDomain} (${L("domaine propre", "own domain")})`], ...panel.competitors.map((competitor) => [competitor.domain, `${competitor.domain} (${L("concurrent", "competitor")})`])], panel.ownDomain, () => {});
      const adsPosition = el("input"); adsPosition.setAttribute("type", "number"); adsPosition.min = "1"; adsPosition.max = "10"; adsPosition.style.width = "70px";
      const adsObservedAt = el("input"); adsObservedAt.setAttribute("type", "date");
      const adsLanding = el("input"); adsLanding.size = 28; adsLanding.placeholder = L("Page de destination (optionnelle)", "Landing page (optional)");
      const adsMethod = select([["serp-ad-import", L("Observation d’annonce SERP", "SERP ad sighting")], ["google-ads-import", L("Export Google Ads (lecture seule)", "Google Ads export (read-only)")], ["manual", L("Relevé manuel de bibliothèque d’annonces", "Manual ad library reading")]], "serp-ad-import", () => {});
      const adsHeadline = el("input"); adsHeadline.size = 30; adsHeadline.placeholder = L("Titre de l’annonce (optionnel, verbatim)", "Ad headline (optional, verbatim)");
      const adsDescription = el("input"); adsDescription.size = 30; adsDescription.placeholder = L("Description de l’annonce (optionnelle, verbatim)", "Ad description (optional, verbatim)");
      const adsDisplayUrl = el("input"); adsDisplayUrl.size = 20; adsDisplayUrl.placeholder = L("URL affichée (optionnelle)", "Display URL (optional)");
      const adsImportResult = el("div");
      adsImportBox.append(
        adsCohort.box,
        field(L("Mot-clé", "Keyword"), adsKeyword),
        field(L("Domaine", "Domain"), adsDomain),
        field(L("Position payante (1-10)", "Paid position (1-10)"), adsPosition),
        field(L("Observée le", "Observed on"), adsObservedAt),
        field(L("Page de destination", "Landing page"), adsLanding),
        field(L("Méthode", "Method"), adsMethod),
        field(L("Titre de l’annonce", "Ad headline"), adsHeadline),
        field(L("Description de l’annonce", "Ad description"), adsDescription),
        field(L("URL affichée", "Display URL"), adsDisplayUrl),
        button(L("Importer l’observation publicitaire", "Import the paid observation"), () => {
          const row = {
            keyword: adsKeyword.value,
            domain: adsDomain.value,
            position: adsPosition.value === "" ? null : Number(adsPosition.value),
            observedAt: adsObservedAt.value,
            method: adsMethod.value,
          };
          if (adsLanding.value) row.landingPage = adsLanding.value;
          if (adsHeadline.value) row.headline = adsHeadline.value;
          if (adsDescription.value) row.description = adsDescription.value;
          if (adsDisplayUrl.value) row.displayUrl = adsDisplayUrl.value;
          run(() => api("/competitor-research/ads/import", { panelId: panel.id, ...adsCohort.values(), rows: [row] }),
            (result) => { adsImportResult.replaceChildren(drawAdsImportResult(result)); runAds(); });
        }),
        adsImportResult,
      );

      /* spend import: only ever imported, never estimated */
      const adsSpendBox = el("details");
      adsSpendBox.append(el("summary", "", L("Importer une dépense publicitaire", "Import an ad spend")), el("p", "c-note", L(
        "La dépense n’est jamais estimée par GTM Growth : elle n’existe qu’importée, en fourchette, avec sa source, sa période et sa devise. Sans import, elle reste Unknown, aucun montant n’est inventé.",
        "Spend is never estimated by GTM Growth: it only exists imported, as a range, with its source, period and currency. Without an import it stays Unknown, no amount is invented.",
      )));
      const adsSpendDomain = select([[panel.ownDomain, `${panel.ownDomain} (${L("domaine propre", "own domain")})`], ...panel.competitors.map((competitor) => [competitor.domain, `${competitor.domain} (${L("concurrent", "competitor")})`])], panel.ownDomain, () => {});
      const adsSpendLow = el("input"); adsSpendLow.setAttribute("type", "number"); adsSpendLow.min = "0"; adsSpendLow.style.width = "90px";
      const adsSpendHigh = el("input"); adsSpendHigh.setAttribute("type", "number"); adsSpendHigh.min = "0"; adsSpendHigh.style.width = "90px";
      const spendRangeBox = el("div"); spendRangeBox.style.display = "flex"; spendRangeBox.style.gap = "8px"; spendRangeBox.append(adsSpendLow, adsSpendHigh);
      const adsCurrency = el("input"); adsCurrency.size = 6; adsCurrency.value = "EUR";
      const adsSpendStart = el("input"); adsSpendStart.setAttribute("type", "date");
      const adsSpendEnd = el("input"); adsSpendEnd.setAttribute("type", "date");
      const spendPeriodBox = el("div"); spendPeriodBox.style.display = "flex"; spendPeriodBox.style.gap = "8px"; spendPeriodBox.append(adsSpendStart, adsSpendEnd);
      const adsSpendSource = el("input"); adsSpendSource.size = 24; adsSpendSource.placeholder = L("Source (obligatoire)", "Source (required)");
      const adsSpendConfidence = select([["low", L("faible", "low")], ["medium", L("moyenne", "medium")], ["high", L("haute", "high")]], "low", () => {});
      const adsSpendResult = el("div");
      adsSpendBox.append(
        field(L("Domaine", "Domain"), adsSpendDomain),
        field(L("Fourchette de dépense (bas ; haut)", "Spend range (low; high)"), spendRangeBox),
        field(L("Devise", "Currency"), adsCurrency),
        field(L("Période (du → au)", "Period (from → to)"), spendPeriodBox),
        field(L("Source", "Source"), adsSpendSource),
        field(L("Confiance", "Confidence"), adsSpendConfidence),
        button(L("Importer la dépense", "Import the spend"), () => {
          run(() => api("/competitor-research/ads/spend/import", {
            panelId: panel.id,
            domain: adsSpendDomain.value,
            spendLow: adsSpendLow.value === "" ? null : Number(adsSpendLow.value),
            spendHigh: adsSpendHigh.value === "" ? null : Number(adsSpendHigh.value),
            currency: adsCurrency.value || undefined,
            periodStart: adsSpendStart.value,
            periodEnd: adsSpendEnd.value,
            source: adsSpendSource.value,
            confidence: adsSpendConfidence.value,
          }), (result) => { adsSpendResult.replaceChildren(drawAdSpendImportResult(result)); runAds(); });
        }),
        adsSpendResult,
      );

      /* the deterministic advertising view itself */
      const adsViewCohort = cohortControls(panel);
      const adsPreviousStart = el("input"); adsPreviousStart.setAttribute("type", "date");
      const adsPreviousEnd = el("input"); adsPreviousEnd.setAttribute("type", "date");
      const adsPreviousBox = el("div"); adsPreviousBox.style.display = "flex"; adsPreviousBox.style.gap = "8px"; adsPreviousBox.append(adsPreviousStart, adsPreviousEnd);
      const adsOutput = el("div");
      const adsViewBox = el("details");
      adsViewBox.append(el("summary", "", L("Vue publicitaire", "Advertising view")));
      adsViewBox.append(
        adsViewCohort.box,
        field(L("Fenêtre précédente (optionnelle, même longueur)", "Previous window (optional, same length)"), adsPreviousBox),
        button(L("Ouvrir la vue publicitaire", "Open the advertising view"), () => runAds()),
        adsOutput,
      );

      function runAds() {
        const body = { panelId: panel.id, ...adsViewCohort.values() };
        if (adsPreviousStart.value && adsPreviousEnd.value) { body.previousWindowStart = adsPreviousStart.value; body.previousWindowEnd = adsPreviousEnd.value; }
        run(() => api("/competitor-research/ads", body), (result) => {
          adsOutput.replaceChildren(drawAdsOutput(result, { fillCohort: (c) => adsViewCohort.fill(c), rerun: runAds }));
        });
      }

      adsBox.append(adsImportBox, adsSpendBox, adsViewBox);
    }

    /* ---- PLA / shopping research (pla-v1): observed product positions, dated prices, verbatim copies, explicit offer mapping ---- */
    const plaBox = el("details");
    plaBox.open = true;
    plaBox.append(el("summary", "", L("PLA / Shopping (pla-v1)", "PLA / Shopping (pla-v1)")));
    if (!data.adsEnabled) {
      // The same Phase 2 flag gates the PLA display: no PLA screens at all
      // while off, only the operator instruction, never a half-enabled
      // interface.
      plaBox.append(el("p", "c-note", L(
        "Module publicitaire non activé : définissez COMPETITOR_ADS_V1=true sur le serveur pour activer les imports et vues PLA (Phase 2 : annonces + PLA). Rien n’est récupéré, aucune donnée PLA n’existe avant cela.",
        "Advertising module not enabled: set COMPETITOR_ADS_V1=true on the server to enable the PLA imports and views (Phase 2: ads + PLA). Nothing is fetched, no PLA data exists before that.",
      )));
    } else {
      plaBox.append(el("p", "c-note", L(
        "Positions produits PLA observées avec des prix toujours « observés le [date] via [source] », jamais des prix actuels, jamais rafraîchis en silence. Pour un service sans produit physique, le module cartographie les offres (mode offre) : le mapping est explicite, jamais deviné. Les copies PLA sont conservées verbatim, jamais réécrites ; le recoupement produit est observé avec son dénominateur, jamais une audience. Sans observation, tout reste Unknown, jamais zéro.",
        "Observed PLA product positions with prices always “observed on [date] via [source]”, never current prices, never silently refreshed. For a service without a physical product the module maps offers (offer mode): the mapping is explicit, never guessed. PLA copies are kept verbatim, never rewritten; the product overlap is observed with its denominator, never an audience. Without an observation everything stays Unknown, never zero.",
      )));

      /* PLA observation import: operator-triggered, one honest dated row per run */
      const plaImportBox = el("details");
      plaImportBox.append(el("summary", "", L("Importer une observation PLA", "Import a PLA observation")), el("p", "c-note", L(
        "Import autorisé, borné et déclenché par vous (observation Shopping SERP datée, export PLA ou relevé manuel de flux produits) : aucun scraping, aucune collecte autonome. Un prix est toujours « observé le [date] via [source] » : la source est obligatoire. Les copies sont conservées verbatim, jamais réécrites ; les doublons (produit, domaine, date, prix) sont signalés avec l’observation conservée, jamais fusionnés.",
        "Authorized, bounded import triggered by you (a dated SERP shopping sighting, a PLA export or a manual product feed reading): no scraping, no autonomous collection. A price is always “observed on [date] via [source]”: the source is required. Copies are kept verbatim, never rewritten; duplicates (product, domain, date, price) are reported with the kept observation, never merged.",
      )));
      const plaDomain = select([[panel.ownDomain, `${panel.ownDomain} (${L("domaine propre", "own domain")})`], ...panel.competitors.map((competitor) => [competitor.domain, `${competitor.domain} (${L("concurrent", "competitor")})`])], panel.ownDomain, () => {});
      const plaProduct = el("input"); plaProduct.size = 28; plaProduct.placeholder = L("Produit ou offre (ex. Pack audit DPE)", "Product or offer (e.g. DPE audit pack)");
      const plaMode = select([["product", L("Produit (Shopping PLA)", "Product (Shopping PLA)")], ["offer", L("Offre (service sans produit physique)", "Offer (service without a physical product)")]], "product", () => {});
      const plaPriceLow = el("input"); plaPriceLow.setAttribute("type", "number"); plaPriceLow.min = "0"; plaPriceLow.style.width = "90px";
      const plaPriceHigh = el("input"); plaPriceHigh.setAttribute("type", "number"); plaPriceHigh.min = "0"; plaPriceHigh.style.width = "90px";
      const plaPriceBox = el("div"); plaPriceBox.style.display = "flex"; plaPriceBox.style.gap = "8px"; plaPriceBox.append(plaPriceLow, plaPriceHigh);
      const plaCurrency = el("input"); plaCurrency.size = 6; plaCurrency.value = "EUR";
      const plaObservedAt = el("input"); plaObservedAt.setAttribute("type", "date");
      const plaSource = el("input"); plaSource.size = 24; plaSource.placeholder = L("Source (obligatoire)", "Source (required)");
      const plaLanding = el("input"); plaLanding.size = 28; plaLanding.placeholder = L("Page de destination (optionnelle)", "Landing page (optional)");
      const plaCategory = el("input"); plaCategory.size = 18; plaCategory.placeholder = L("Catégorie (optionnelle)", "Category (optional)");
      const plaMethod = select([["serp-shopping-import", L("Observation Shopping SERP", "SERP shopping sighting")], ["pla-import", L("Export PLA", "PLA export")], ["product-feed-import", L("Relevé manuel de flux produits", "Manual product feed reading")], ["manual", L("Relevé manuel", "Manual entry")]], "serp-shopping-import", () => {});
      const plaCopyText = el("input"); plaCopyText.size = 30; plaCopyText.placeholder = L("Copie PLA (optionnelle, verbatim)", "PLA copy (optional, verbatim)");
      const plaImportResult = el("div");
      plaImportBox.append(
        field(L("Produit ou offre", "Product or offer"), plaProduct),
        field(L("Domaine", "Domain"), plaDomain),
        field(L("Mode", "Mode"), plaMode),
        field(L("Prix observé (bas ; haut)", "Observed price (low; high)"), plaPriceBox),
        field(L("Devise", "Currency"), plaCurrency),
        field(L("Observé le", "Observed on"), plaObservedAt),
        field(L("Source", "Source"), plaSource),
        field(L("Page de destination", "Landing page"), plaLanding),
        field(L("Catégorie", "Category"), plaCategory),
        field(L("Méthode", "Method"), plaMethod),
        field(L("Copie PLA", "PLA copy"), plaCopyText),
        button(L("Importer l’observation PLA", "Import the PLA observation"), () => {
          const row = {
            product: plaProduct.value,
            domain: plaDomain.value,
            mode: plaMode.value,
            priceLow: plaPriceLow.value === "" ? null : Number(plaPriceLow.value),
            priceHigh: plaPriceHigh.value === "" ? null : Number(plaPriceHigh.value),
            currency: plaCurrency.value || undefined,
            observedAt: plaObservedAt.value,
            method: plaMethod.value,
            source: plaSource.value,
          };
          if (plaLanding.value) row.landingPage = plaLanding.value;
          if (plaCategory.value) row.category = plaCategory.value;
          if (plaCopyText.value) row.copyText = plaCopyText.value;
          run(() => api("/competitor-research/pla/import", { panelId: panel.id, rows: [row] }),
            (result) => { plaImportResult.replaceChildren(drawPlaImportResult(result)); runPla(); });
        }),
        plaImportResult,
      );

      /* the deterministic PLA / shopping view itself: no cohort window, the
       * whole retained observation history, opened by the operator */
      const plaOutput = el("div");
      const plaViewBox = el("details");
      plaViewBox.append(el("summary", "", L("Vue PLA", "PLA view")));
      plaViewBox.append(
        button(L("Ouvrir la vue PLA", "Open the PLA view"), () => runPla()),
        plaOutput,
      );

      function runPla() {
        run(() => api("/competitor-research/pla", { panelId: panel.id }), (result) => {
          plaOutput.replaceChildren(drawPlaOutput(result));
        });
      }

      plaBox.append(plaImportBox, plaViewBox);
    }

    /* ---- display & creative intelligence (display-v1): operator-only imports, verbatim claims labelled, comparison to declared facts ---- */
    const displayBox = el("details");
    displayBox.open = true;
    displayBox.append(el("summary", "", L("Créatifs display & social (display-v1)", "Display & social creatives (display-v1)")));
    if (!data.adsEnabled) {
      // The same Phase 2 flag gates the creatives display: no creative screens
      // at all while off, only the operator instruction, never a
      // half-enabled interface.
      displayBox.append(el("p", "c-note", L(
        "Module publicitaire non activé : définissez COMPETITOR_ADS_V1=true sur le serveur pour activer les imports et vues créatifs (Phase 2 : annonces + PLA + créatifs). Rien n’est récupéré, aucune donnée créative n’existe avant cela.",
        "Advertising module not enabled: set COMPETITOR_ADS_V1=true on the server to enable the creative imports and views (Phase 2: ads + PLA + creatives). Nothing is fetched, no creative data exists before that.",
      )));
    } else {
      displayBox.append(el("p", "c-note", L(
        "Créatifs display, vidéo et social importés manuellement (fichier, URL explicite ou API via l’opérateur) : aucun téléchargement automatique depuis un réseau publicitaire, la vignette n’est jamais récupérée par GTM Growth. Le texte importé est verbatim, jamais réécrit ; les affirmations sont toujours « une affirmation dans un créatif, pas un fait vérifié », et une affirmation sans fait confirmé qui la couvre est signalée pour relecture, jamais accusée automatiquement. Aucune dépense, aucun volume d’impressions, aucune portée n’est estimé. Sans import, tout reste Unknown, jamais zéro.",
        "Display, video and social creatives imported manually (file, explicit URL or operator API): no automatic download from an ad network, the thumbnail is never fetched by GTM Growth. The imported text is verbatim, never rewritten; claims are always “a claim in a creative, not a verified fact”, and a claim without a covering confirmed fact is flagged for review, never auto-accused. No spend, no impressions, no reach is ever estimated. Without an import everything stays Unknown, never zero.",
      )));

      /* creative import: operator-triggered, manual file, explicit URL or operator API only */
      const displayImportBox = el("details");
      displayImportBox.append(el("summary", "", L("Importer un créatif", "Import a creative")), el("p", "c-note", L(
        "Import autorisé, borné et déclenché par vous (fichier manuel, URL importée explicitement ou API via l’opérateur) : aucun scraping, aucune collecte autonome. Le texte est conservé verbatim, jamais réécrit ; une observation datée gagne un sighting ; la même ligne deux fois est un doublon signalé avec le créatif conservé, jamais fusionné. Les affirmations sont importées verbatim, une par ligne : jamais vérifiées ici.",
        "Authorized, bounded import triggered by you (manual file, explicitly imported URL or operator API): no scraping, no autonomous collection. The text is kept verbatim, never rewritten; a dated sighting extends the history; the exact same row twice is a duplicate reported with the kept creative, never merged. Claims are imported verbatim, one per line: never verified here.",
      )));
      const displayDomain = select([[panel.ownDomain, `${panel.ownDomain} (${L("domaine propre", "own domain")})`], ...panel.competitors.map((competitor) => [competitor.domain, `${competitor.domain} (${L("concurrent", "competitor")})`])], panel.ownDomain, () => {});
      const displayHeadline = el("input"); displayHeadline.size = 30; displayHeadline.placeholder = L("Titre verbatim (obligatoire)", "Verbatim headline (required)");
      const displayBody = el("input"); displayBody.size = 30; displayBody.placeholder = L("Corps verbatim (optionnel)", "Verbatim body (optional)");
      const displayCta = el("input"); displayCta.size = 20; displayCta.placeholder = L("CTA verbatim (optionnel)", "Verbatim CTA (optional)");
      const displayFormat = select([["display", L("Display", "Display")], ["video", L("Vidéo", "Video")], ["social", L("Social", "Social")]], "display", () => {});
      const displayPlatform = el("input"); displayPlatform.size = 14; displayPlatform.placeholder = L("Plateforme (optionnelle)", "Platform (optional)");
      const displayThumbnail = el("input"); displayThumbnail.size = 30; displayThumbnail.placeholder = L("Vignette (URL https importée explicitement, optionnelle)", "Thumbnail (explicitly imported https URL, optional)");
      const displayLanding = el("input"); displayLanding.size = 28; displayLanding.placeholder = L("Page de destination (optionnelle)", "Landing page (optional)");
      const displayFirstSeen = el("input"); displayFirstSeen.setAttribute("type", "date");
      const displayLastSeen = el("input"); displayLastSeen.setAttribute("type", "date");
      const displaySeenBox = el("div"); displaySeenBox.style.display = "flex"; displaySeenBox.style.gap = "8px"; displaySeenBox.append(displayFirstSeen, displayLastSeen);
      const displayMethod = select([["manual-file", L("Fichier manuel", "Manual file")], ["manual-url", L("URL importée explicitement", "Explicitly imported URL")], ["operator-api", L("API via l’opérateur", "Operator API")]], "manual-url", () => {});
      const displaySource = el("input"); displaySource.size = 24; displaySource.placeholder = L("Source (obligatoire)", "Source (required)");
      const displayClaims = el("textarea"); displayClaims.rows = 3; displayClaims.placeholder = L("Affirmations verbatim, une par ligne (optionnelles)", "Verbatim claims, one per line (optional)");
      const displayImportResult = el("div");
      displayImportBox.append(
        field(L("Domaine", "Domain"), displayDomain),
        field(L("Titre", "Headline"), displayHeadline),
        field(L("Corps", "Body"), displayBody),
        field(L("CTA", "CTA"), displayCta),
        field(L("Format", "Format"), displayFormat),
        field(L("Plateforme", "Platform"), displayPlatform),
        field(L("Vignette (jamais récupérée par GTM Growth)", "Thumbnail (never fetched by GTM Growth)"), displayThumbnail),
        field(L("Page de destination", "Landing page"), displayLanding),
        field(L("Vue → vu jusqu’au", "First → last seen"), displaySeenBox),
        field(L("Méthode", "Method"), displayMethod),
        field(L("Source", "Source"), displaySource),
        field(L("Affirmations (une par ligne)", "Claims (one per line)"), displayClaims),
        button(L("Importer le créatif", "Import the creative"), () => {
          const row = {
            domain: displayDomain.value,
            headline: displayHeadline.value,
            format: displayFormat.value,
            method: displayMethod.value,
            source: displaySource.value,
            firstSeen: displayFirstSeen.value,
            claims: displayClaims.value.split("\n").map((line) => line.trim()).filter(Boolean),
          };
          if (displayBody.value) row.body = displayBody.value;
          if (displayCta.value) row.cta = displayCta.value;
          if (displayPlatform.value) row.platform = displayPlatform.value;
          if (displayThumbnail.value) row.thumbnailUrl = displayThumbnail.value;
          if (displayLanding.value) row.landingPage = displayLanding.value;
          if (displayLastSeen.value) row.lastSeen = displayLastSeen.value;
          run(() => api("/competitor-research/display/creatives/import", { panelId: panel.id, rows: [row] }),
            (result) => { displayImportResult.replaceChildren(drawDisplayImportResult(result)); runDisplay(); });
        }),
        displayImportResult,
      );

      /* confirmed facts: the operator-declared comparison reference, verbatim with its source */
      const factsImportBox = el("details");
      factsImportBox.append(el("summary", "", L("Déclarer un fait confirmé", "Declare a confirmed fact")), el("p", "c-note", L(
        "Faits confirmés du domaine propre déclarés par vous, verbatim avec leur source : jamais devinés, jamais extraits automatiquement. Ils servent uniquement de référence de comparaison aux affirmations des créatifs ; les doublons sont signalés avec le fait conservé, jamais fusionnés.",
        "Confirmed facts of your own domain declared by you, verbatim with their source: never guessed, never extracted automatically. They only ever serve as the comparison reference of the creative claims; duplicates are reported with the kept fact, never merged.",
      )));
      const factText = el("input"); factText.size = 34; factText.placeholder = L("Fait confirmé verbatim (obligatoire)", "Verbatim confirmed fact (required)");
      const factSource = el("input"); factSource.size = 22; factSource.placeholder = L("Source (obligatoire)", "Source (required)");
      const factsImportResult = el("div");
      factsImportBox.append(
        field(L("Fait confirmé", "Confirmed fact"), factText),
        field(L("Source", "Source"), factSource),
        button(L("Déclarer le fait", "Declare the fact"), () => {
          run(() => api("/competitor-research/display/facts/import", { panelId: panel.id, rows: [{ factText: factText.value, source: factSource.value }] }),
            (result) => { factsImportResult.replaceChildren(drawFactsImportResult(result)); runDisplay(); });
        }),
        factsImportResult,
      );

      /* the deterministic creatives view itself: no cohort window, the whole
       * retained import history, opened by the operator */
      const displayOutput = el("div");
      const displayViewBox = el("details");
      displayViewBox.append(el("summary", "", L("Vue créatifs", "Creatives view")));
      displayViewBox.append(
        button(L("Ouvrir la vue créatifs", "Open the creatives view"), () => runDisplay()),
        displayOutput,
      );

      function runDisplay() {
        run(() => api("/competitor-research/display", { panelId: panel.id }), (result) => {
          displayOutput.replaceChildren(drawDisplayOutput(result));
        });
      }

      displayBox.append(displayImportBox, factsImportBox, displayViewBox);
    }

    /* ---- top pages / content gap (toppages-v1): observed pages, gaps only on observed topics, candidates never verdicts ---- */
    const topPagesBox = el("details");
    topPagesBox.open = true;
    topPagesBox.append(el("summary", "", L("Pages de contenu (toppages-v1)", "Top pages (toppages-v1)")), el("p", "c-note", L(
      "Pages observées par domaine avec leurs mots-clés observés, leur mot-clé principal et leur fraîcheur (dernière observation) : une page n’est jamais jugée, seulement observée (aucune heuristique de longueur ou de lisibilité). Un écart de contenu n’existe que pour un sujet observé chez un concurrent sans observation propre, jamais deviné ; un candidat de cannibalisation n’est jamais un verdict : sa confirmation ou son rejet appartient à un relecteur. Sans observation, tout reste Unknown, jamais zéro.",
      "Pages observed per domain with their observed keywords, their top keyword and their freshness (last observation): a page is never judged, only observed (no length or readability heuristic). A content gap only exists for a topic observed at a competitor without an own observation, never guessed; a cannibalisation candidate is never a verdict: confirming or rejecting it belongs to a reviewer. Without an observation everything stays Unknown, never zero.",
    )));

    /* the deterministic top pages view itself: one matched cohort, opened by the operator */
    const topPagesCohort = cohortControls(panel);
    const topPagesOutput = el("div");
    const topPagesViewBox = el("details");
    topPagesViewBox.append(el("summary", "", L("Vue pages de contenu", "Top pages view")));
    topPagesViewBox.append(
      topPagesCohort.box,
      button(L("Ouvrir la vue pages de contenu", "Open the top pages view"), () => runTopPages()),
      topPagesOutput,
    );

    function runTopPages() {
      run(() => api("/competitor-research/top-pages", { panelId: panel.id, ...topPagesCohort.values() }), (result) => {
        topPagesOutput.replaceChildren(drawTopPagesOutput(result, { fillCohort: (cohort) => topPagesCohort.fill(cohort), rerun: runTopPages }));
      });
    }

    topPagesBox.append(topPagesViewBox);

    /* ---- AI visibility competitor (aivisibility-v1): prompt cohorts, imported answers only, human-reviewed mentions, validated-only share of voice ---- */
    const aiBox = el("details");
    aiBox.open = true;
    aiBox.append(el("summary", "", L("Visibilité IA concurrente (aivisibility-v1)", "AI visibility competitor (aivisibility-v1)")));
    if (!data.aiEnabled) {
      // The Phase 3 flag gates the whole module: no AI screens at all while
      // off, only the operator instruction, never a half-enabled interface.
      aiBox.append(el("p", "c-note", L(
        "Module IA non activé : définissez COMPETITOR_AI_V1=true sur le serveur pour activer les cohortes de prompts et la visibilité IA (Phase 3, budget par défaut 0). Rien n’est collecté, aucune réponse n’existe avant un import que vous déclenchez.",
        "AI module not enabled: set COMPETITOR_AI_V1=true on the server to enable the prompt cohorts and the AI visibility view (Phase 3, budget default 0). Nothing is collected, no answer exists before an import you trigger.",
      )));
    } else {
      aiBox.append(el("p", "c-note", L(
        "Cohortes de prompts liées au panneau (offre déclarée, langue, intention, objectif de mesure), réponses IA importées uniquement (export Meteoria, Peec AI, Qwairy, Profound ou relevé manuel, origine toujours « imported » : aucun moteur n’est appelé, aucun scraping), mentions verbatim qui démarrent en attente de relecture humaine. La part de voix ne compte que les mentions confirmées, par moteur sans jamais mettre en commun les moteurs ni les origines ; une mention sans citation couvrante est un écart signalé, jamais une citation inventée. Sans import, tout reste Unknown, jamais zéro.",
        "Prompt cohorts bound to the panel (declared offer, locale, intent, measurement objective), imported AI answers only (Meteoria, Peec AI, Qwairy, Profound export or manual record, origin always “imported”: no engine is called, no scraping), verbatim mentions that start awaiting human review. The share of voice counts confirmed mentions only, per engine without ever pooling engines or origins; a mention without a covering citation is a reported gap, never an invented citation. Without an import everything stays Unknown, never zero.",
      )));

      /* prompt cohort creation: an offer-bound hypothesis, prompts typed here are the operator's own words */
      const aiCohortBox = el("details");
      aiCohortBox.append(el("summary", "", L("Créer une cohorte de prompts", "Create a prompt cohort")), el("p", "c-note", L(
        "Chaque prompt de la banque de modèles ou du générateur local est étiqueté Hypothèse ; un prompt que vous saisissez ici est votre propre formulation, jamais une hypothèse. Rien n’est collecté : la cohorte reste une hypothèse jusqu’à l’approbation administrateur qui déclare le budget journalier (0 par défaut : aucune collecte API n’existe dans ce module). Les doublons (texte normalisé identique) sont signalés avec le prompt conservé, jamais fusionnés.",
        "Every prompt from the template bank or the local generator is labelled Hypothesis; a prompt you type here is your own wording, never a hypothesis. Nothing is collected: the cohort stays a hypothesis until the administrator approval declares the per-day budget (0 by default: no API collection exists in this module). Duplicates (same normalized text) are reported with the kept prompt, never merged.",
      )));
      const aiOffer = el("input"); aiOffer.size = 24; aiOffer.placeholder = L("Offre déclarée (obligatoire)", "Declared offer (required)");
      const aiLocale = el("input"); aiLocale.size = 10; aiLocale.placeholder = L("Langue (ex. fr-FR, obligatoire)", "Locale (e.g. fr-FR, required)");
      const aiIntent = el("input"); aiIntent.size = 18; aiIntent.placeholder = L("Intention (obligatoire)", "Intent (required)");
      const aiObjective = el("input"); aiObjective.size = 34; aiObjective.placeholder = L("Objectif de mesure (obligatoire)", "Measurement objective (required)");
      const aiPrompts = el("textarea"); aiPrompts.rows = 3; aiPrompts.placeholder = L("Prompts, un par ligne (votre formulation, optionnels)", "Prompts, one per line (your own wording, optional)");
      const aiCohortResult = el("div");
      aiCohortBox.append(
        field(L("Offre déclarée", "Declared offer"), aiOffer),
        field(L("Langue", "Locale"), aiLocale),
        field(L("Intention", "Intent"), aiIntent),
        field(L("Objectif de mesure", "Measurement objective"), aiObjective),
        field(L("Prompts (un par ligne)", "Prompts (one per line)"), aiPrompts),
        button(L("Créer la cohorte", "Create the cohort"), () => {
          run(() => api("/competitor-research/ai-visibility/cohort/create", {
            panelId: panel.id, offer: aiOffer.value, locale: aiLocale.value, intent: aiIntent.value, measurementObjective: aiObjective.value,
            prompts: aiPrompts.value.split("\n").map((line) => line.trim()).filter(Boolean),
          }), (result) => { aiCohortResult.replaceChildren(drawAiCohortResult(result)); runAi(); });
        }),
        aiCohortResult,
      );

      /* prompt additions to one cohort: bounded, duplicates reported, never merged */
      const aiPromptsAddBox = el("details");
      aiPromptsAddBox.append(el("summary", "", L("Ajouter des prompts à une cohorte", "Add prompts to a cohort")), el("p", "c-note", L(
        "Ajout borné à une cohorte existante : le même texte normalisé est un doublon signalé avec le prompt conservé, jamais fusionné. Un prompt ajouté ici est votre propre formulation, jamais une hypothèse.",
        "Bounded addition to an existing cohort: the same normalized text is a duplicate reported with the kept prompt, never merged. A prompt added here is your own wording, never a hypothesis.",
      )));
      const aiAddCohortId = el("input"); aiAddCohortId.size = 24; aiAddCohortId.placeholder = L("Identifiant de cohorte (obligatoire)", "Cohort id (required)");
      const aiAddPrompts = el("textarea"); aiAddPrompts.rows = 3; aiAddPrompts.placeholder = L("Prompts, un par ligne (obligatoires)", "Prompts, one per line (required)");
      const aiPromptsAddResult = el("div");
      aiPromptsAddBox.append(
        field(L("Cohorte", "Cohort"), aiAddCohortId),
        field(L("Prompts (un par ligne)", "Prompts (one per line)"), aiAddPrompts),
        button(L("Ajouter les prompts", "Add the prompts"), () => {
          run(() => api("/competitor-research/ai-visibility/cohort/prompts/add", { panelId: panel.id, cohortId: aiAddCohortId.value, prompts: aiAddPrompts.value.split("\n").map((line) => line.trim()).filter(Boolean) }),
            (result) => { aiPromptsAddResult.replaceChildren(drawAiPromptsAddResult(result)); runAi(); });
        }),
        aiPromptsAddResult,
      );

      /* administrator approval and archive: the budget is declared, never consumed here */
      const aiAdminBox = el("details");
      aiAdminBox.append(el("summary", "", L("Approuver ou archiver une cohorte (administrateur)", "Approve or archive a cohort (administrator)")), el("p", "c-note", L(
        "L’approbation administrateur déclare le budget journalier d’appels API de la cohorte. Aucune collecte API n’existe dans ce module : le budget reste déclaratif, used reste 0, aucun moteur n’est appelé, aucun scraping.",
        "The administrator approval declares the cohort’s per-day API call budget. No API collection exists in this module: the budget stays declared, used stays 0, no engine is called, no scraping.",
      )));
      const aiAdminCohortId = el("input"); aiAdminCohortId.size = 24; aiAdminCohortId.placeholder = L("Identifiant de cohorte", "Cohort id");
      const aiBudget = el("input"); aiBudget.setAttribute("type", "number"); aiBudget.min = "0"; aiBudget.value = "0"; aiBudget.style.width = "90px";
      const aiAdminResult = el("div");
      aiAdminBox.append(
        field(L("Cohorte", "Cohort"), aiAdminCohortId),
        field(L("Budget par jour (appels API, 0 par défaut)", "Budget per day (API calls, 0 by default)"), aiBudget),
        button(L("Approuver la cohorte", "Approve the cohort"), () => {
          run(() => api("/competitor-research/ai-visibility/cohort/approve", { panelId: panel.id, cohortId: aiAdminCohortId.value, budgetPerDay: Number(aiBudget.value) || 0 }),
            (result) => { aiAdminResult.replaceChildren(drawAiCohortStateResult(result)); runAi(); });
        }),
        " ",
        button(L("Archiver la cohorte", "Archive the cohort"), () => {
          run(() => api("/competitor-research/ai-visibility/cohort/archive", { panelId: panel.id, cohortId: aiAdminCohortId.value }),
            (result) => { aiAdminResult.replaceChildren(drawAiCohortStateResult(result)); runAi(); });
        }),
        aiAdminResult,
      );

      /* bounded AI answer import: an operator-triggered export or manual record only, never an API collection */
      const aiImportBox = el("details");
      aiImportBox.append(el("summary", "", L("Importer une réponse IA", "Import an AI answer")), el("p", "c-note", L(
        "Import autorisé, borné et déclenché par vous (export Meteoria, Peec AI, Qwairy, Profound ou relevé manuel) : origine toujours « imported », l’origine « api » est refusée, aucun moteur n’est appelé, aucun scraping, aucune collecte autonome. La réponse et sa mention sont conservées verbatim, jamais réécrites ; une mention sans citation couvrante garde une citation absente (un écart signalé, jamais une citation inventée). Chaque mention démarre en attente de relecture humaine.",
        "Authorized, bounded import triggered by you (Meteoria, Peec AI, Qwairy, Profound export or manual record): origin always “imported”, the “api” origin is refused, no engine is called, no scraping, no autonomous collection. The answer and its mention are kept verbatim, never rewritten; a mention without a covering citation keeps an absent citation (a reported gap, never an invented citation). Every mention starts awaiting human review.",
      )));
      const aiAnswerCohortId = el("input"); aiAnswerCohortId.size = 20; aiAnswerCohortId.placeholder = L("Identifiant de cohorte (obligatoire)", "Cohort id (required)");
      const aiAnswerPromptId = el("input"); aiAnswerPromptId.size = 20; aiAnswerPromptId.placeholder = L("Identifiant de prompt (obligatoire)", "Prompt id (required)");
      const aiEngine = select([["openai", "openai"], ["claude", "claude"], ["mistral", "mistral"], ["grok", "grok"], ["imported", L("importé (export d’outil tiers)", "imported (third-party tool export)")]], "imported", () => {});
      const aiObservedAt = el("input"); aiObservedAt.setAttribute("type", "date");
      const aiCollectionMode = el("input"); aiCollectionMode.size = 22; aiCollectionMode.placeholder = L("Mode de collecte (ex. Export Peec AI, obligatoire)", "Collection mode (e.g. Peec AI export, required)");
      const aiAnswerText = el("textarea"); aiAnswerText.rows = 4; aiAnswerText.placeholder = L("Réponse verbatim (obligatoire, jamais réécrite)", "Verbatim answer (required, never rewritten)");
      const aiCitations = el("textarea"); aiCitations.rows = 2; aiCitations.placeholder = L("URLs citées https, une par ligne (optionnelles)", "Cited https URLs, one per line (optional)");
      const aiMentionBrand = select([[panel.ownDomain, `${panel.ownDomain} (${L("domaine propre", "own domain")})`], ...panel.competitors.map((competitor) => [competitor.domain, `${competitor.domain} (${L("concurrent", "competitor")})`])], panel.ownDomain, () => {});
      const aiMentionClaim = el("input"); aiMentionClaim.size = 34; aiMentionClaim.placeholder = L("Affirmation verbatim de la mention (obligatoire)", "Verbatim claim of the mention (required)");
      const aiMentionCitation = el("input"); aiMentionCitation.size = 28; aiMentionCitation.placeholder = L("URL de citation https (optionnelle, absente = écart signalé)", "Citation https URL (optional, absent = reported gap)");
      const aiMentionAliases = el("input"); aiMentionAliases.size = 28; aiMentionAliases.placeholder = L("Alias de la marque (séparés par des virgules, optionnels)", "Brand aliases (comma-separated, optional)");
      const aiImportResult = el("div");
      aiImportBox.append(
        field(L("Cohorte", "Cohort"), aiAnswerCohortId),
        field(L("Prompt", "Prompt"), aiAnswerPromptId),
        field(L("Moteur (une étiquette, jamais un moteur appelé)", "Engine (a label, never an engine called)"), aiEngine),
        field(L("Observé le", "Observed on"), aiObservedAt),
        field(L("Mode de collecte", "Collection mode"), aiCollectionMode),
        field(L("Réponse verbatim", "Verbatim answer"), aiAnswerText),
        field(L("URLs citées (une par ligne)", "Cited URLs (one per line)"), aiCitations),
        field(L("Marque mentionnée", "Mentioned brand"), aiMentionBrand),
        field(L("Affirmation verbatim", "Verbatim claim"), aiMentionClaim),
        field(L("Citation de la mention", "Citation of the mention"), aiMentionCitation),
        field(L("Alias de la marque", "Brand aliases"), aiMentionAliases),
        button(L("Importer la réponse", "Import the answer"), () => {
          const mention = { brand: aiMentionBrand.value, claimVerbatim: aiMentionClaim.value };
          if (aiMentionCitation.value) mention.citationUrl = aiMentionCitation.value;
          const aliases = aiMentionAliases.value.split(",").map((alias) => alias.trim()).filter((alias) => alias.length >= 3);
          if (aliases.length) mention.brandAliases = aliases;
          const row = { cohortId: aiAnswerCohortId.value, promptId: aiAnswerPromptId.value, engine: aiEngine.value, observedAt: aiObservedAt.value, collectionMode: aiCollectionMode.value, answerText: aiAnswerText.value, mentions: [mention] };
          const citations = aiCitations.value.split("\n").map((line) => line.trim()).filter(Boolean);
          if (citations.length) row.citations = citations;
          run(() => api("/competitor-research/ai-visibility/answers/import", { panelId: panel.id, rows: [row] }),
            (result) => { aiImportResult.replaceChildren(drawAiImportResult(result)); runAi(); });
        }),
        aiImportResult,
      );

      /* the deterministic AI visibility view itself, opened by the operator */
      const aiOutput = el("div");
      const aiViewBox = el("details");
      aiViewBox.append(el("summary", "", L("Vue visibilité IA", "AI visibility view")));
      aiViewBox.append(
        button(L("Ouvrir la vue visibilité IA", "Open the AI visibility view"), () => runAi()),
        aiOutput,
      );

      function runAi() {
        run(() => api("/competitor-research/ai-visibility", { panelId: panel.id }), (result) => {
          aiOutput.replaceChildren(drawAiVisibilityOutput(result, { rerun: runAi }));
        });
      }

      aiBox.append(aiCohortBox, aiPromptsAddBox);
      if (admin) aiBox.append(aiAdminBox);
      aiBox.append(aiImportBox, aiViewBox);
    }

    /* ---- Evidence-grounded assistant (assistant-answer-v1): the deterministic local copilot behind the fail-closed COMPETITOR_ASSISTANT_V1 flag (CR-29) ---- */
    const assistantBox = el("details");
    assistantBox.open = true;
    assistantBox.append(el("summary", "", L("Assistant fondé sur les preuves (assistant-answer-v1)", "Evidence-grounded assistant (assistant-answer-v1)")));
    if (!data.assistantEnabled) {
      // The copilot flag gates the whole module: no assistant screens at all
      // while off, only the operator instruction, never a half-enabled interface.
      assistantBox.append(el("p", "c-note", L(
        "Assistant non activé : définissez COMPETITOR_ASSISTANT_V1=true sur le serveur pour activer le copilote déterministe du studio (désactivé par défaut, aucun appel de modèle). Aucune réponse n’existe avant une question que vous posez.",
        "Assistant not enabled: set COMPETITOR_ASSISTANT_V1=true on the server to enable the studio's deterministic copilot (off by default, no model call). No answer exists before a question you ask.",
      )));
    } else {
      assistantBox.append(el("p", "c-note", L(
        "Copilote déterministe et local : aucun appel de modèle n’existe, chaque réponse est calculée depuis les preuves conservées du panneau. La question libre est conservée verbatim et jamais interprétée ; chaque affirmation porte son identifiant de preuve ; une absence d’observation garde son motif dans les Inconnus, jamais un zéro ; les actions restent proposées, jamais exécutées depuis GTM Growth. La correction exige son motif, la réponse d’origine reste conservée pour l’audit.",
        "Deterministic, local copilot: no model call exists, every answer is computed from the panel's retained evidence. The free-text question is kept verbatim and never parsed; every claim carries its evidence identifier; an absent observation keeps its reason in the Unknowns, never a zero; actions stay proposed, never executed from GTM Growth. A correction requires its reason, the original answer is retained for the audit.",
      )));

      /* ask: only the structured question kind selects the deterministic computation, never the free text */
      const assistantAskBox = el("details");
      assistantAskBox.open = true;
      assistantAskBox.append(el("summary", "", L("Poser une question structurée", "Ask a structured question")));
      const assistantKind = select(Object.entries(ASSISTANT_QUESTION_LABELS).map(([value, label]) => [value, L(...label)]), "explain-gap", () => {}, L("Type de question", "Question kind"));
      const assistantVerbatim = el("input"); assistantVerbatim.size = 34; assistantVerbatim.placeholder = L("Question libre (conservée verbatim, jamais interprétée)", "Free-text question (kept verbatim, never parsed)");
      const assistantComputation = el("input"); assistantComputation.size = 24; assistantComputation.placeholder = L("Calcul conservé (optionnel : sinon le dernier retenu)", "Retained computation (optional: otherwise the latest retained one)");
      const assistantIntent = select(Object.entries(INTENT_LABELS).map(([value, label]) => [value, L(...label)]), "transactional", () => {}, L("Intention (prioriser)", "Intent (prioritise)"));
      const assistantLimit = el("input"); assistantLimit.setAttribute("type", "number"); assistantLimit.min = "1"; assistantLimit.max = "20"; assistantLimit.value = "5"; assistantLimit.style.width = "70px";
      const assistantCompetitor = select(panel.competitors.map((competitor) => [competitor.domain, competitor.domain]), panel.competitors[0]?.domain ?? "", () => {}, L("Concurrent (SoV IA)", "Competitor (AI SoV)"));
      const assistantTopic = el("input"); assistantTopic.size = 24; assistantTopic.placeholder = L("Sujet du brief (obligatoire)", "Brief topic (required)");
      const assistantSet = select(keywordSets.map((set) => [set.id, set.name]), keywordSets[0]?.id ?? "", () => {}, L("Ensemble de mots-clés (audit du suivi)", "Keyword set (tracking audit)"));
      const assistantOutput = el("div");
      const drawAssistant = (result) => assistantOutput.replaceChildren(drawAssistantOutput(result, drawAssistant));
      function runAssistant() {
        const body = { panelId: panel.id, questionKind: assistantKind.value, questionVerbatim: assistantVerbatim.value };
        if (assistantKind.value !== "compare-ai-sov" && assistantKind.value !== "audit-tracking" && assistantComputation.value.trim()) body.computationId = assistantComputation.value.trim();
        if (assistantKind.value === "prioritise") { body.intent = assistantIntent.value; body.limit = Number(assistantLimit.value) || 5; }
        if (assistantKind.value === "compare-ai-sov") body.competitorDomain = assistantCompetitor.value;
        if (assistantKind.value === "draft-brief") body.topic = assistantTopic.value;
        if (assistantKind.value === "audit-tracking") body.keywordSetId = assistantSet.value;
        run(() => api("/competitor-research/assistant/ask", body), drawAssistant);
      }
      assistantAskBox.append(
        el("p", "c-note", L(
          "Seul le type de question structurée sélectionne le calcul déterministe ; la question libre est conservée verbatim pour l’audit, jamais interprétée. Sans calcul conservé, la réponse reste Unknown avec son motif, jamais inventée.",
          "Only the structured question kind selects the deterministic computation; the free-text question is kept verbatim for the audit, never parsed. Without a retained computation the answer stays Unknown with its reason, never invented.",
        )),
        field(L("Type de question", "Question kind"), assistantKind),
        field(L("Question libre", "Free-text question"), assistantVerbatim),
        field(L("Calcul conservé (écart)", "Retained computation (gap)"), assistantComputation),
        field(L("Intention (prioriser)", "Intent (prioritise)"), assistantIntent),
        field(L("Limite (prioriser)", "Limit (prioritise)"), assistantLimit),
        field(L("Concurrent (SoV IA)", "Competitor (AI SoV)"), assistantCompetitor),
        field(L("Sujet (brouillon de brief)", "Topic (brief)"), assistantTopic),
        field(L("Ensemble de mots-clés (audit du suivi)", "Keyword set (tracking audit)"), assistantSet),
        button(L("Poser la question", "Ask the question"), () => runAssistant()),
        assistantOutput,
      );

      /* review queue: retained answers and corrections of the panel, never silently rewritten */
      const assistantQueueBox = el("details");
      assistantQueueBox.append(el("summary", "", L("File de revue de l’assistant", "Assistant review queue")));
      const assistantQueueOutput = el("div");
      assistantQueueBox.append(
        button(L("Ouvrir la file de revue", "Open the review queue"), () => run(() => api("/competitor-research/assistant/queue", { panelId: panel.id }), (result) => { assistantQueueOutput.replaceChildren(drawAssistantQueue(result)); })),
        assistantQueueOutput,
      );

      assistantBox.append(assistantAskBox, assistantQueueBox);
    }

    detailBox.append(atlasBox, gapBox, backlinkBox, trackingBox, trafficBox, adsBox, plaBox, displayBox, topPagesBox, aiBox, assistantBox, computationsBox);


    function runGap() {
      if (!setSelect.value) { gapOutput.replaceChildren(note(L("Un ensemble de mots-clés déclaré est requis.", "A declared keyword set is required."))); return; }
      run(() => api("/competitor-research/keyword-gap", {
        panelId: panel.id, keywordSetId: setSelect.value, sampleMinimum: Number(sampleMinimum.value) || 30,
        ...gapCohort.values(),
        intents: Object.fromEntries(intents), feasibility: Object.fromEntries(feasibility),
      }), (result) => {
        gapOutput.replaceChildren(drawGapOutput(result, panel, gapCohort, runGap));
        if (result.computations) computationsBox.replaceWith(drawComputations(result.computations));
      });
    }
    rerunGap = runGap;
  }

  const drawImportResult = (result) => {
    const wrap = el("div");
    wrap.append(el("p", "c-note", L(`${result.added} observation(s) ajoutée(s), ${result.total} conservée(s) dans cette cohorte.`, `${result.added} observation(s) added, ${result.total} retained in this cohort.`)));
    if (result.duplicates?.length) {
      wrap.append(el("p", "c-note", L("Doublons signalés avec la preuve conservée, jamais fusionnés :", "Duplicates reported with the kept evidence, never merged:")));
      const list = el("ul", "c-list");
      for (const duplicate of result.duplicates) list.append(el("li", "", `${duplicate.keyword} — ${duplicate.domain} — ${duplicate.observedAt} (${L("preuve conservée", "kept evidence")} : ${duplicate.keptObservationId})`));
      wrap.append(list);
    }
    wrap.append(note(result.note));
    return wrap;
  };

  /* ---- gap output: refusal card, unknown card, or the deterministic table ---- */
  const drawGapOutput = (data, panel, gapCohort, rerun) => {
    const output = el("div");
    if (data.refused) {
      const refusal = el("section");
      refusal.append(el("h4", "", L("Comparaison refusée : cohortes non appariées", "Comparison refused: unmatched cohorts")));
      const list = el("ul", "c-list");
      for (const reason of data.incompatibilities ?? []) list.append(el("li", "", reason));
      refusal.append(list, note(L("La comparaison est refusée avec les incompatibilités listées, jamais fusionnée en un graphique.", "The comparison is refused with the incompatibilities listed, never merged into one chart.")));
      if (data.observedCohort && gapCohort) refusal.append(button(L("Utiliser la cohorte observée", "Use the observed cohort"), () => { gapCohort.fill(data.observedCohort); rerun(); }));
      output.append(refusal);
      return output;
    }
    if (data.unknownReason) {
      output.append(note(data.unknownReason));
      if (data.note) output.append(note(data.note));
      return output;
    }
    if (data.computation) {
      output.append(drawGapTable({ rows: data.computation.payload.rows, summary: data.computation.payload.summary, cohort: data.computation.cohort, metricVersion: data.metricVersion, panelVersion: data.computation.panelVersion, note: data.note, editable: false }, null));
      return output;
    }
    output.append(drawGapTable({ rows: data.rows, summary: data.summary, cohort: data.cohort, metricVersion: data.metricVersion, panelVersion: data.panel?.version, note: data.note, editable: true }, panel));
    return output;
  };

  /* ---- the gap table: transparent, sortable, per-keyword declared intents ---- */
  const drawGapTable = (model, panel) => {
    const wrap = el("div");
    const summary = model.summary;
    wrap.append(el("h4", "", `${L("Écart", "Gap")} ${model.metricVersion} · ${model.cohort.engine} · ${model.cohort.market} · ${model.cohort.locale} · ${model.cohort.device} · top ${model.cohort.depth} · ${model.cohort.windowStart} → ${model.cohort.windowEnd} · ${L("panneau v", "panel v")}${model.panelVersion ?? "—"}`));
    const badges = el("p");
    const counts = summary.countsByGapType ?? {};
    for (const type of GAP_ORDER) {
      if (!counts[type]) continue;
      const b = gapBadge(type);
      b.textContent = `${L(...GAP_LABELS[type])} : ${counts[type]}`;
      badges.append(b, " ");
    }
    wrap.append(badges);
    wrap.append(note(`${(summary.samples ?? []).map((s) => `${s.domain} : ${s.observed}`).join(" · ")} — ${L(`échantillon minimum ${summary.sampleMinimum} par domaine`, `sample minimum ${summary.sampleMinimum} per domain`)}`));
    if (summary.insufficientSample) wrap.append(note(L("Échantillon insuffisant : confiance faible, l’écart est affiché mais jamais gonflé.", "Insufficient sample: low confidence, the gap is shown but never inflated.")));
    if (!model.rows.length) { if (model.note) wrap.append(note(model.note)); return wrap; }

    const domains = panel?.competitors?.length ? panel.competitors.map((c) => c.domain) : Object.keys(model.rows[0].competitorPositions ?? {});
    const tableBox = el("div");
    wrap.append(tableBox);
    wrap.append(note(L("« — » = absence d’observation dans la cohorte, jamais un zéro, jamais une preuve d’absence.", "“—” = no observation in the cohort, never a zero, never a proof of absence.")));
    if (model.note) wrap.append(note(model.note));

    const drawTable = () => {
      const table = el("table", "c-table app-table");
      const headRow = el("tr");
      const head = (key, label) => {
        const th = el("th", "", label); th.setAttribute("scope", "col");
        if (model.editable && key) {
          th.setAttribute("aria-sort", sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none");
          th.style.cursor = "pointer";
          th.onclick = () => { sort = { key, dir: sort.key === key ? -sort.dir : key === "keyword" ? 1 : -1 }; drawTable(); };
        }
        headRow.append(th);
      };
      head("keyword", L("Mot-clé", "Keyword"));
      head("own", L("Notre position", "Our position"));
      for (const domain of domains) head(null, domain);
      head("gap", L("Écart", "Gap"));
      if (model.editable) head(null, L("Intention déclarée", "Declared intent"));
      if (model.editable) head(null, L("Faisabilité", "Feasibility"));
      head("score", L("Opportunité (hypothèse)", "Opportunity (hypothesis)"));
      head(null, L("Preuves", "Evidence"));
      table.append(headRow);

      const positionCell = (position) => {
        const td = el("td");
        if (position === null || position === undefined) {
          td.textContent = "—";
          td.setAttribute("aria-label", L("absence d’observation, jamais un zéro", "no observation, never a zero"));
          td.title = L("Absence d’observation dans la cohorte, jamais un zéro.", "No observation in the cohort, never a zero.");
        } else td.textContent = String(position);
        return td;
      };

      const sorted = model.rows.slice().sort((a, b) => {
        if (sort.key === "keyword") return sort.dir * a.norm.localeCompare(b.norm);
        if (sort.key === "own") { const av = a.ownPosition ?? Infinity; const bv = b.ownPosition ?? Infinity; return sort.dir * (av - bv) || a.norm.localeCompare(b.norm); }
        if (sort.key === "gap") return sort.dir * (GAP_ORDER.indexOf(a.gapType) - GAP_ORDER.indexOf(b.gapType)) || a.norm.localeCompare(b.norm);
        const av = a.opportunity.score ?? -1; const bv = b.opportunity.score ?? -1;
        return sort.dir * (av - bv) || a.norm.localeCompare(b.norm);
      });

      for (const row of sorted) {
        const tr = el("tr");
        tr.append(el("td", "", row.keyword), positionCell(row.ownPosition));
        for (const domain of domains) tr.append(positionCell(row.competitorPositions[domain]));
        const gapCell = el("td"); gapCell.append(gapBadge(row.gapType)); tr.append(gapCell);
        if (model.editable) {
          const intentCell = el("td");
          intentCell.append(select(
            [["", L("Inconnue", "Unknown")], ...Object.entries(INTENT_LABELS).map(([v, lab]) => [v, L(...lab)])],
            intents.get(row.norm) ?? "",
            (value) => { if (value) intents.set(row.norm, value); else intents.delete(row.norm); if (rerunGap) rerunGap(); },
            `${L("Intention pour", "Intent for")} ${row.keyword}`,
          ));
          tr.append(intentCell);
          const feasibilityCell = el("td");
          feasibilityCell.append(select(
            Object.entries(FEASIBILITY_LABELS).map(([v, lab]) => [v, L(...lab)]),
            feasibility.get(row.norm) ?? "none",
            (value) => { feasibility.set(row.norm, value); if (rerunGap) rerunGap(); },
            `${L("Faisabilité pour", "Feasibility for")} ${row.keyword}`,
          ));
          tr.append(feasibilityCell);
        } else {
          tr.append(el("td", "", row.intent ? L(...INTENT_LABELS[row.intent]) : L("Inconnue", "Unknown")));
          tr.append(el("td", "", L(...FEASIBILITY_LABELS[row.opportunity.feasibilityBasis])));
        }
        const scoreCell = el("td");
        if (row.opportunity.score === null) {
          scoreCell.textContent = L("Inconnue", "Unknown");
          scoreCell.title = row.opportunity.unknownReason ?? "";
        } else {
          scoreCell.textContent = String(row.opportunity.score);
          scoreCell.title = `GapWeight ${row.opportunity.gapWeight} × IntentWeight ${row.opportunity.intentWeight} × Feasibility ${row.opportunity.feasibilityWeight}`;
        }
        tr.append(scoreCell);
        const evidenceCell = el("td");
        const drawer = el("details");
        drawer.append(el("summary", "", `${L("Preuves", "Evidence")} (${row.evidenceIds.length})`));
        const evidenceList = el("ul", "c-list");
        for (const id of row.evidenceIds) evidenceList.append(el("li", "", id));
        drawer.append(evidenceList);
        if (row.ownUrl) drawer.append(note(row.ownUrl));
        if (row.noObservation.length) drawer.append(note(`${L("Sans observation dans la cohorte", "Without observation in the cohort")} : ${row.noObservation.join(", ")}`));
        if (row.opportunity.unknownReason) drawer.append(note(row.opportunity.unknownReason));
        evidenceCell.append(drawer);
        tr.append(evidenceCell);
        table.append(tr);
      }
      const scroll = el("div", "c-table-wrap"); scroll.append(table);
      tableBox.replaceChildren(scroll);
    };
    drawTable();
    return wrap;
  };

  /* ---- backlink gap output: refusal card, unknown card, or the deterministic table ---- */
  const drawBacklinkImportResult = (result) => {
    const wrap = el("div");
    wrap.append(el("p", "c-note", L(`${result.added} arête(s) ajoutée(s), ${result.total} conservée(s) dans la cohorte ${result.methodCohort}.`, `${result.added} edge(s) added, ${result.total} retained in cohort ${result.methodCohort}.`)));
    if (result.duplicates?.length) {
      wrap.append(el("p", "c-note", L("Doublons signalés avec l’arête conservée, jamais fusionnés :", "Duplicates reported with the kept edge, never merged:")));
      const list = el("ul", "c-list");
      for (const duplicate of result.duplicates) list.append(el("li", "", `${duplicate.sourceUrl} → ${duplicate.targetUrl} — ${duplicate.anchor ?? L("sans ancre", "no anchor")} (${L("arête conservée", "kept edge")} : ${duplicate.keptEdgeId})`));
      wrap.append(list);
    }
    wrap.append(note(result.note));
    return wrap;
  };

  const prospectBadge = (status) => {
    const b = el("span", "cr-gap-badge");
    b.style.border = `1px solid ${PROSPECT_COLOURS[status] ?? "#5f6368"}`;
    b.style.color = PROSPECT_COLOURS[status] ?? "#5f6368";
    b.style.borderRadius = "999px";
    b.style.padding = "0 8px";
    b.style.fontSize = "12px";
    b.style.whiteSpace = "nowrap";
    b.textContent = L(...(PROSPECT_LABELS[status] ?? PROSPECT_LABELS.none));
    b.setAttribute("aria-label", `${L("Statut prospect", "Prospect status")} : ${b.textContent}`);
    return b;
  };

  const drawBacklinkGapOutput = (data, panel, fillCohort, rerun) => {
    const output = el("div");
    if (data.refused) {
      const refusal = el("section");
      refusal.append(el("h4", "", L("Comparaison refusée : cohorte de méthode non appariée", "Comparison refused: unmatched method cohort")));
      const list = el("ul", "c-list");
      list.append(el("li", "", `${L("Cohorte demandée", "Requested cohort")} : ${data.requestedMethodCohort}`));
      for (const cohort of data.observedMethodCohorts ?? []) list.append(el("li", "", `${L("Cohorte observée", "Observed cohort")} : ${cohort}`));
      refusal.append(list, note(L("Aucun échantillon importé pour la cohorte demandée : la comparaison est refusée avec les cohortes observées listées, jamais fusionnée.", "No imported sample for the requested cohort: the comparison is refused with the observed cohorts listed, never merged.")));
      for (const cohort of data.observedMethodCohorts ?? []) {
        refusal.append(button(`${L("Utiliser la cohorte observée", "Use the observed cohort")} ${cohort}`, () => { if (fillCohort) fillCohort(cohort); if (rerun) rerun(); }), " ");
      }
      if (data.note) refusal.append(note(data.note));
      output.append(refusal);
      return output;
    }
    if (data.unknownReason) {
      output.append(note(data.unknownReason));
      if (data.note) output.append(note(data.note));
      return output;
    }
    if (data.computation) {
      const record = data.computation;
      output.append(drawBacklinkGapTable({
        rows: record.payload.rows, summary: record.payload.summary,
        methodCohort: record.methodCohort, metricVersion: record.metricVersion,
        panelVersion: record.panelVersion, note: data.note, editable: false, prospects: [],
      }, null, null));
      return output;
    }
    output.append(drawBacklinkGapTable({
      rows: data.rows, summary: data.summary,
      methodCohort: data.methodCohort, metricVersion: data.metricVersion,
      panelVersion: data.panel?.version, note: data.note, editable: true, prospects: data.prospects ?? [],
    }, panel, rerun));
    return output;
  };

  /* ---- the backlink gap table: transparent formula, manual relevance, evidence-first prospects ---- */
  const drawBacklinkGapTable = (model, panel, rerun) => {
    const wrap = el("div");
    const summary = model.summary;
    wrap.append(el("h4", "", `${L("Écart", "Gap")} ${model.metricVersion} · ${L("cohorte de méthode", "method cohort")} ${model.methodCohort} · ${L("panneau v", "panel v")}${model.panelVersion ?? "—"}`));
    wrap.append(note(`${(summary.edges ?? []).map((s) => `${s.domain} : ${s.edges} ${L("arêtes", "edges")}`).join(" · ")} — ${L(`échantillon minimum ${summary.sampleMinimum} par domaine`, `sample minimum ${summary.sampleMinimum} per domain`)}`));
    if (summary.insufficientSample) wrap.append(note(L("Échantillon insuffisant : confiance faible, l’écart est affiché mais jamais gonflé.", "Insufficient sample: low confidence, the gap is shown but never inflated.")));
    wrap.append(note(L(...GAP_SCORE_FORMULA)));
    if (!model.rows.length) {
      wrap.append(note(L("Aucun domaine référent observé dans cet échantillon.", "No referring domain observed in this sample.")));
      if (model.note) wrap.append(note(model.note));
      return wrap;
    }

    const domains = panel?.competitors?.length ? panel.competitors.map((c) => c.domain) : Object.keys(model.rows[0].linksToCompetitors ?? {});
    const tableBox = el("div");
    wrap.append(tableBox);
    wrap.append(note(L("« — » = absence dans l’échantillon observé, jamais une preuve d’absence.", "“—” = absence in the observed sample, never a proof of absence.")));
    if (model.note) wrap.append(note(model.note));

    const drawTable = () => {
      const table = el("table", "c-table app-table");
      const headRow = el("tr");
      const head = (key, label) => {
        const th = el("th", "", label); th.setAttribute("scope", "col");
        if (model.editable && key) {
          th.setAttribute("aria-sort", backlinkSort.key === key ? (backlinkSort.dir === 1 ? "ascending" : "descending") : "none");
          th.style.cursor = "pointer";
          th.onclick = () => { backlinkSort = { key, dir: backlinkSort.key === key ? -backlinkSort.dir : key === "referring" ? 1 : -1 }; drawTable(); };
        }
        headRow.append(th);
      };
      head("referring", L("Domaine référent", "Referring domain"));
      head("own", L("Liens vers vous", "Links to you"));
      for (const domain of domains) head(`comp:${domain}`, domain);
      head("score", L("Score d’écart", "Gap score"));
      head("quality", L("Qualité éditoriale", "Editorial quality"));
      if (model.editable) head(null, L("Pertinence (0-1, manuelle)", "Relevance (0-1, manual)"));
      head(null, L("Statut prospect", "Prospect status"));
      head(null, L("Preuves et prospect", "Evidence and prospect"));
      table.append(headRow);

      const sorted = model.rows.slice().sort((a, b) => {
        if (backlinkSort.key === "referring") return backlinkSort.dir * a.referringDomain.localeCompare(b.referringDomain);
        if (backlinkSort.key === "own") return backlinkSort.dir * (a.linksToOwn - b.linksToOwn) || a.referringDomain.localeCompare(b.referringDomain);
        if (backlinkSort.key === "quality") return backlinkSort.dir * (a.editorialQuality - b.editorialQuality) || a.referringDomain.localeCompare(b.referringDomain);
        if (typeof backlinkSort.key === "string" && backlinkSort.key.startsWith("comp:")) {
          const domain = backlinkSort.key.slice(5);
          return backlinkSort.dir * ((a.linksToCompetitors[domain] ?? 0) - (b.linksToCompetitors[domain] ?? 0)) || a.referringDomain.localeCompare(b.referringDomain);
        }
        const av = a.gapScore ?? -1; const bv = b.gapScore ?? -1;
        return backlinkSort.dir * (av - bv) || a.referringDomain.localeCompare(b.referringDomain);
      });

      for (const row of sorted) {
        const tr = el("tr");
        tr.append(el("td", "", row.referringDomain), el("td", "", String(row.linksToOwn)));
        for (const domain of domains) tr.append(el("td", "", String(row.linksToCompetitors[domain] ?? 0)));
        const scoreCell = el("td");
        if (row.gapScore === null || row.gapScore === undefined) {
          scoreCell.textContent = L("Inconnue", "Unknown");
          scoreCell.title = L("Pertinence non renseignée : le score reste inconnu, jamais deviné.", "Undeclared relevance: the score stays Unknown, never guessed.");
        } else {
          scoreCell.textContent = String(row.gapScore);
          scoreCell.title = `${row.competitorsLinking} ${L("concurrents liens", "competitors linking")} × ${L("pertinence", "relevance")} ${row.relevance} × ${L("qualité éditoriale", "editorial quality")} ${row.editorialQuality}`;
        }
        tr.append(scoreCell);
        tr.append(el("td", "", L(...(QUALITY_LABELS[row.editorialQuality] ?? QUALITY_LABELS[0.5]))));
        if (model.editable) {
          const relevanceCell = el("td");
          const input = el("input");
          input.setAttribute("type", "number");
          input.min = "0"; input.max = "1"; input.step = "0.1"; input.style.width = "70px";
          input.setAttribute("aria-label", `${L("Pertinence pour", "Relevance for")} ${row.referringDomain}`);
          const declared = backlinkRelevance.get(row.referringDomain);
          input.value = declared !== undefined ? String(declared) : row.relevance !== null && row.relevance !== undefined ? String(row.relevance) : "";
          relevanceCell.append(input, " ", button(L("Recalculer", "Recompute"), () => {
            const value = Number(input.value);
            if (input.value === "" || !Number.isFinite(value) || value < 0 || value > 1) {
              message.textContent = L("Pertinence attendue entre 0 et 1 : elle est manuelle, jamais devinée.", "Relevance must be between 0 and 1: it is manual, never guessed.");
              return;
            }
            backlinkRelevance.set(row.referringDomain, value);
            if (rerun) rerun();
          }));
          tr.append(relevanceCell);
        } else {
          tr.append(el("td", "", row.relevance === null || row.relevance === undefined ? "—" : String(row.relevance)));
        }
        const statusCell = el("td");
        statusCell.append(prospectBadge(row.prospectStatus));
        tr.append(statusCell);
        const evidenceCell = el("td");
        const drawer = el("details");
        drawer.append(el("summary", "", `${L("Preuves", "Evidence")} (${row.evidenceIds.length})`));
        const evidenceList = el("ul", "c-list");
        for (const id of row.evidenceIds) evidenceList.append(el("li", "", id));
        drawer.append(evidenceList);
        if (row.anchors?.length) drawer.append(note(`${L("Ancres", "Anchors")} : ${row.anchors.join(", ")}`));
        if (row.proofPage) drawer.append(note(`${L("Page de preuve", "Proof page")} : ${row.proofPage}`));
        evidenceCell.append(drawer);
        if (model.editable) evidenceCell.append(drawProspectControls(row, model, panel, rerun));
        tr.append(evidenceCell);
        table.append(tr);
      }
      const scroll = el("div", "c-table-wrap"); scroll.append(table);
      tableBox.replaceChildren(scroll);
    };
    drawTable();
    return wrap;
  };

  /* ---- CRM prospect: evidence-first draft, admin approval, durable revocation, reasoned ignore ---- */
  const drawProspectControls = (row, model, panel, rerun) => {
    const box = el("details");
    box.append(el("summary", "", L("Prospect CRM", "CRM prospect")));
    const act = (action, body) => run(() => api(action, body), (result) => {
      if (result.note) box.append(note(result.note));
      if (rerun) rerun();
    });
    if (row.prospectStatus === "none") {
      box.append(note(L("Brouillon avec preuve publique obligatoire : aucun prospect sans preuve d’un lien concurrent importé. Rien n’est envoyé depuis GTM Growth.", "Draft with a mandatory public proof page: no prospect without evidence of an imported competitor link. Nothing is ever sent from GTM Growth.")));
      const proofPage = el("input"); proofPage.size = 34; proofPage.value = row.proofPage ?? "";
      const relevanceText = el("textarea"); relevanceText.rows = 2; relevanceText.placeholder = L("Pourquoi ce domaine est pertinent", "Why this domain is relevant");
      const rationale = el("textarea"); rationale.rows = 2; rationale.placeholder = L("Justification du prospect", "Prospect rationale");
      const crmContact = el("input"); crmContact.size = 24; crmContact.placeholder = L("Contact CRM déclaré (optionnel)", "Declared CRM contact (optional)");
      box.append(
        field(L("Page de preuve (URL source importée)", "Proof page (imported source URL)"), proofPage),
        field(L("Pertinence (texte)", "Relevance (text)"), relevanceText),
        field(L("Justification", "Rationale"), rationale),
        field(L("Contact CRM", "CRM contact"), crmContact),
        button(L("Créer le brouillon prospect", "Create the prospect draft"), () => {
          if (!proofPage.value || !relevanceText.value.trim() || !rationale.value.trim()) {
            message.textContent = L("Page de preuve, pertinence et justification requises : aucun prospect sans preuve.", "Proof page, relevance and rationale are required: no prospect without evidence.");
            return;
          }
          act("/competitor-research/backlink-gap/prospect-draft", {
            panelId: panel.id, methodCohort: model.methodCohort, referringDomain: row.referringDomain,
            proofPage: proofPage.value, relevanceText: relevanceText.value, rationale: rationale.value,
            crmContact: crmContact.value || null,
          });
        }),
      );
      return box;
    }
    const prospect = (model.prospects ?? []).find((p) => p.methodCohort === model.methodCohort && p.referringDomain === row.referringDomain);
    if (!prospect) { box.append(note(L("Prospect introuvable pour cette ligne.", "No prospect found for this row."))); return box; }
    box.append(note(`${L("Statut", "Status")} : ${L(...(PROSPECT_LABELS[row.prospectStatus] ?? PROSPECT_LABELS.none))} · ${L("preuve", "proof")} : ${prospect.proofPage}`));
    if (prospect.reason) box.append(note(`${L("Motif", "Reason")} : ${prospect.reason}`));
    if (row.prospectStatus === "draft" && admin) {
      box.append(" ", button(L("Approuver", "Approve"), () => act("/competitor-research/backlink-gap/prospect-approve", { prospectId: prospect.prospectId })));
    }
    if (admin && (row.prospectStatus === "draft" || row.prospectStatus === "approved")) {
      const revokeReason = el("input"); revokeReason.size = 22; revokeReason.placeholder = L("Motif de révocation (requis)", "Revocation reason (required)");
      box.append(field(L("Révocation durable", "Durable revocation"), revokeReason),
        button(L("Révoquer", "Revoke"), () => {
          if (!revokeReason.value.trim()) { message.textContent = L("Motif de révocation requis : la révocation est durable avec trace complète.", "A revocation reason is required: revocation is durable with a full trace."); return; }
          act("/competitor-research/backlink-gap/prospect-revoke", { prospectId: prospect.prospectId, reason: revokeReason.value });
        }));
    }
    if (row.prospectStatus === "draft" || row.prospectStatus === "approved") {
      const ignoreReason = el("input"); ignoreReason.size = 22; ignoreReason.placeholder = L("Motif d’ignorance (requis)", "Ignore reason (required)");
      box.append(field(L("Ignorer avec motif", "Ignore with reason"), ignoreReason),
        button(L("Ignorer", "Ignore"), () => {
          if (!ignoreReason.value.trim()) { message.textContent = L("Motif d’ignorance requis : la décision reste traçable, jamais silencieuse.", "An ignore reason is required: the decision stays traceable, never silent."); return; }
          act("/competitor-research/backlink-gap/prospect-ignore", { prospectId: prospect.prospectId, reason: ignoreReason.value });
        }));
    }
    return box;
  };

  /* ---- retained backlink computations: versioned, reproducible, read-only ---- */
  const drawBacklinkComputations = (computations) => {
    const wrap = el("details");
    wrap.append(el("summary", "", L("Calculs conservés (backlinks)", "Retained computations (backlinks)")), el("p", "c-note", L("Versionnés et reproductibles : un même panneau, une même cohorte de méthode et une même définition redonnent toujours les mêmes lignes.", "Versioned and reproducible: the same panel, method cohort and definition always produce the same rows.")));
    if (!computations?.length) { wrap.append(note(L("Aucun calcul de backlinks conservé pour l’instant.", "No retained backlink computation yet."))); return wrap; }
    let retainedView = null;
    const list = el("ul", "c-list");
    for (const record of computations) {
      const li = el("li", "", `${record.computationId.slice(0, 8)} — ${L("panneau v", "panel v")}${record.panelVersion} · ${record.metricVersion} · ${record.methodCohort ?? "—"} · ${dateText(record.computedAt)}`);
      li.append(" ", button(L("Consulter", "Open"), () => run(() => api("/competitor-research/gap/get", { computationId: record.computationId }), (data) => {
        const view = el("details");
        view.open = true;
        view.append(el("summary", "", `${L("Calcul conservé", "Retained computation")} ${record.computationId.slice(0, 8)}`), drawBacklinkGapOutput(data, null, null, null));
        if (retainedView?.isConnected) retainedView.replaceWith(view); else wrap.after(view);
        retainedView = view;
      })));
      list.append(li);
    }
    wrap.append(list);
    return wrap;
  };

  /* ---- tracking output: refusal card, unknown card, alerts, or the measured table ---- */
  const ALERT_LABELS = { none: ["—", "—"], warning: ["Alerte : baisse de 3+ positions", "Warning: 3+ position drop"], critical: ["Critique : baisse de 10+ positions", "Critical: 10+ position drop"] };
  const ALERT_COLOURS = { none: "#5f6368", warning: "#b45309", critical: "#b3261e" };

  const trackingAlertBadge = (level) => {
    const b = el("span", "cr-gap-badge");
    b.style.border = `1px solid ${ALERT_COLOURS[level] ?? "#5f6368"}`;
    b.style.color = ALERT_COLOURS[level] ?? "#5f6368";
    b.style.borderRadius = "999px";
    b.style.padding = "0 8px";
    b.style.fontSize = "12px";
    b.style.whiteSpace = "nowrap";
    b.textContent = L(...(ALERT_LABELS[level] ?? ALERT_LABELS.none));
    b.setAttribute("aria-label", `${L("Niveau d’alerte", "Alert level")} : ${b.textContent}`);
    return b;
  };

  const drawTrackingOutput = (data, panel, helpers) => {
    const output = el("div");
    if (data.refused) {
      const refusal = el("section");
      if (data.requestedPreviousCohort) {
        refusal.append(el("h4", "", L("Comparaison refusée : fenêtres non comparables", "Comparison refused: incomparable windows")));
        const list = el("ul", "c-list");
        for (const reason of data.incompatibilities ?? []) list.append(el("li", "", reason));
        refusal.append(list, note(L("Le suivi est refusé avec les incompatibilités listées, jamais fusionné en un graphique. Fenêtres comparables observées :", "The tracking is refused with the incompatibilities listed, never merged into one chart. Observed comparable windows:")));
        for (const cohort of data.observedCohorts ?? []) {
          refusal.append(button(`${L("Comparer avec la fenêtre observée", "Compare with the observed window")} ${cohort.windowStart} → ${cohort.windowEnd}`, () => {
            if (helpers.fillPrevious) helpers.fillPrevious(cohort.windowStart, cohort.windowEnd);
            if (helpers.rerun) helpers.rerun();
          }), " ");
        }
      } else {
        refusal.append(el("h4", "", L("Comparaison refusée : cohortes non appariées", "Comparison refused: unmatched cohorts")));
        const list = el("ul", "c-list");
        for (const reason of data.incompatibilities ?? []) list.append(el("li", "", reason));
        refusal.append(list, note(L("La comparaison est refusée avec les incompatibilités listées, jamais fusionnée en un graphique.", "The comparison is refused with the incompatibilities listed, never merged into one chart.")));
        if (data.observedCohort && helpers.fillCohort) refusal.append(button(L("Utiliser la cohorte observée", "Use the observed cohort"), () => { helpers.fillCohort(data.observedCohort); if (helpers.rerun) helpers.rerun(); }));
      }
      if (data.note) refusal.append(note(data.note));
      output.append(refusal);
      return output;
    }
    if (data.unknownReason) {
      output.append(note(data.unknownReason));
      if (data.note) output.append(note(data.note));
      return output;
    }
    output.append(drawTrackingTable(data, panel));
    output.append(drawTrackingAlerts(data));
    if (data.aiSov) {
      if (data.aiSov.enabled) {
        output.append(note(L("SoV IA incluse : uniquement les mentions validées observées dans les deux fenêtres, derrière le drapeau COMPETITOR_AI_V1 ; une fenêtre sans mention validée ne produit aucune alerte, jamais une preuve d’absence de baisse.", "AI SoV included: only validated mentions observed in both windows, behind the COMPETITOR_AI_V1 flag; a window without validated mentions produces no alert, never a proof that the drop did not happen.")));
        if (data.aiSov.reason) output.append(note(data.aiSov.reason));
      } else {
        output.append(note(`${L("SoV IA non incluse", "AI SoV not included")} : ${data.aiSov.reason ?? ""}`));
      }
    }
    return output;
  };

  /* ---- the tracking table: measured differences on strictly comparable pairs ---- */
  const drawTrackingTable = (data, panel) => {
    const wrap = el("div");
    const cohort = data.cohort;
    const previous = data.previousCohort;
    wrap.append(el("h4", "", `${L("Suivi", "Tracking")} ${data.metricVersion} · ${cohort.engine} · ${cohort.market} · ${cohort.locale} · ${cohort.device} · top ${cohort.depth} · ${cohort.windowStart} → ${cohort.windowEnd} · ${L("fenêtre précédente", "previous window")} ${previous ? `${previous.windowStart} → ${previous.windowEnd}` : L("aucune", "none")} · ${L("panneau v", "panel v")}${data.panel?.version ?? "—"}`));
    wrap.append(note(`${(data.summary.matchedPairs ?? []).map((pair) => `${pair.domain} : ${pair.matched} ${L("paire(s) appariée(s)", "matched pair(s)")}`).join(" · ")} — ${(data.summary.samples ?? []).map((sample) => `${sample.domain} : ${sample.observed}`).join(" · ")} — ${L(`échantillon minimum ${data.summary.sampleMinimum} par domaine`, `sample minimum ${data.summary.sampleMinimum} per domain`)}`));
    if (data.summary.insufficientSample) wrap.append(note(L("Échantillon insuffisant : confiance faible, le suivi est affiché mais jamais gonflé.", "Insufficient sample: low confidence, the tracking is shown but never inflated.")));
    if (!data.rows?.length) { if (data.note) wrap.append(note(data.note)); return wrap; }

    const domains = panel?.competitors?.length ? panel.competitors.map((c) => c.domain) : Object.keys(data.rows[0].competitorPositions ?? {});
    const tableBox = el("div");
    wrap.append(tableBox);
    wrap.append(note(L("« — » = absence d’observation dans la fenêtre, jamais un zéro, jamais une preuve d’absence. Une variation positive est une perte de positions mesurée, jamais une affirmation de causalité.", "“—” = no observation in the window, never a zero, never a proof of absence. A positive change is a measured loss of positions, never a causal claim.")));
    if (data.note) wrap.append(note(data.note));

    const drawTable = () => {
      const table = el("table", "c-table app-table");
      const headRow = el("tr");
      const head = (key, label) => {
        const th = el("th", "", label); th.setAttribute("scope", "col");
        if (key) {
          th.setAttribute("aria-sort", trackingSort.key === key ? (trackingSort.dir === 1 ? "ascending" : "descending") : "none");
          th.style.cursor = "pointer";
          th.onclick = () => { trackingSort = { key, dir: trackingSort.key === key ? -trackingSort.dir : key === "keyword" ? 1 : -1 }; drawTable(); };
        }
        headRow.append(th);
      };
      head("keyword", L("Mot-clé", "Keyword"));
      head("own", L("Notre position", "Our position"));
      head(null, L("Précédente", "Previous"));
      head("change", L("Variation", "Change"));
      for (const domain of domains) head(`comp:${domain}`, domain);
      head("alert", L("Alerte", "Alert"));
      head(null, L("Preuves et historique", "Evidence and history"));
      table.append(headRow);

      const positionCell = (position) => {
        const td = el("td");
        if (position === null || position === undefined) {
          td.textContent = "—";
          td.setAttribute("aria-label", L("absence d’observation, jamais un zéro", "no observation, never a zero"));
        } else td.textContent = String(position);
        return td;
      };

      const ALERT_ORDER = { critical: 0, warning: 1, none: 2 };
      const sorted = data.rows.slice().sort((a, b) => {
        if (trackingSort.key === "keyword") return trackingSort.dir * a.norm.localeCompare(b.norm);
        if (trackingSort.key === "own") { const av = a.ownPosition ?? Infinity; const bv = b.ownPosition ?? Infinity; return trackingSort.dir * (av - bv) || a.norm.localeCompare(b.norm); }
        if (trackingSort.key === "change") { const av = a.ownChange ?? -Infinity; const bv = b.ownChange ?? -Infinity; return trackingSort.dir * (av - bv) || a.norm.localeCompare(b.norm); }
        if (trackingSort.key === "alert") return trackingSort.dir * (ALERT_ORDER[a.alert] - ALERT_ORDER[b.alert]) || a.norm.localeCompare(b.norm);
        if (typeof trackingSort.key === "string" && trackingSort.key.startsWith("comp:")) {
          const domain = trackingSort.key.slice(5);
          const av = (a.competitorPositions[domain] ?? Infinity); const bv = (b.competitorPositions[domain] ?? Infinity);
          return trackingSort.dir * (av - bv) || a.norm.localeCompare(b.norm);
        }
        return a.norm.localeCompare(b.norm);
      });

      for (const row of sorted) {
        const tr = el("tr");
        tr.append(el("td", "", row.keyword), positionCell(row.ownPosition), positionCell(row.ownPreviousPosition));
        const changeCell = el("td");
        if (row.ownChange === null || row.ownChange === undefined) {
          changeCell.textContent = L("Inconnue", "Unknown");
          changeCell.title = (row.pairNotes ?? []).filter((noteItem) => noteItem.domain === row.ownDomain).map((noteItem) => noteItem.reason).join(" · ");
        } else {
          changeCell.textContent = row.ownChange > 0 ? `+${row.ownChange}` : String(row.ownChange);
          changeCell.title = L("Différence mesurée (positive = positions perdues), jamais une affirmation de causalité.", "Measured difference (positive = positions lost), never a causal claim.");
        }
        tr.append(changeCell);
        for (const domain of domains) {
          const td = positionCell(row.competitorPositions[domain]);
          if (row.competitorChanges && row.competitorChanges[domain] !== null && row.competitorChanges[domain] !== undefined && row.competitorPositions[domain] !== null && row.competitorPositions[domain] !== undefined) {
            td.textContent = `${row.competitorPositions[domain]} (${row.competitorChanges[domain] > 0 ? "+" : ""}${row.competitorChanges[domain]})`;
          }
          tr.append(td);
        }
        const alertCell = el("td");
        alertCell.append(trackingAlertBadge(row.alert));
        tr.append(alertCell);
        const evidenceCell = el("td");
        const drawer = el("details");
        drawer.append(el("summary", "", `${L("Preuves", "Evidence")} (${(row.evidenceIds ?? []).length})`));
        const evidenceList = el("ul", "c-list");
        for (const id of row.evidenceIds ?? []) evidenceList.append(el("li", "", id));
        drawer.append(evidenceList);
        if (row.pairNotes?.length) {
          const pairNotes = el("ul", "c-list");
          for (const pairNote of row.pairNotes) pairNotes.append(el("li", "", `${pairNote.domain} : ${pairNote.reason}`));
          drawer.append(el("p", "c-note", L("Paires non appariées (variation inconnue, jamais devinée) :", "Unmatched pairs (change Unknown, never guessed):")), pairNotes);
        }
        if (data.history?.length) {
          const historyList = el("ul", "c-list");
          for (const window of data.history) {
            const entry = window.perKeyword.find((item) => item.norm === row.norm);
            if (!entry) continue;
            const positions = Object.entries(entry.positions ?? {}).map(([domain, position]) => `${domain} ${position === null ? "—" : position}`).join(", ");
            historyList.append(el("li", "", `${window.cohort.windowStart} → ${window.cohort.windowEnd} : ${positions}`));
          }
          drawer.append(el("p", "c-note", L("Historique (fenêtres égales uniquement, jamais fusionnées) :", "History (equal windows only, never merged):")), historyList);
        }
        evidenceCell.append(drawer);
        tr.append(evidenceCell);
        table.append(tr);
      }
      const scroll = el("div", "c-table-wrap"); scroll.append(table);
      tableBox.replaceChildren(scroll);
    };
    drawTable();
    return wrap;
  };

  /* ---- alerts: strictly comparable pairs only, before/after evidence, draft actions ---- */
  const drawTrackingAlerts = (data) => {
    const wrap = el("div");
    wrap.append(el("h4", "", L("Alertes (paires strictement comparables)", "Alerts (strictly comparable pairs)")));
    if (!data.alerts?.length) { wrap.append(note(L("Aucune alerte : aucune baisse appariée de 3 positions ou plus, aucune entrée d’un concurrent dans le top 3, aucun changement de page déclarée d’un concurrent, aucune baisse de SoV IA sur mentions validées.", "No alert: no matched drop of 3 positions or more, no competitor entering the top 3, no competitor declared page change, no AI SoV drop on validated mentions."))); return wrap; }
    const KIND_LABELS = {
      critical: [L("Critique : baisse de 10+ positions", "Critical: 10+ position drop"), "#b3261e"],
      warning: [L("Avertissement : baisse de 3+ positions", "Warning: 3+ position drop"), "#b45309"],
      "new-competitor-top-3": [L("Nouveau concurrent dans le top 3", "New competitor in the top 3"), "#7c3aed"],
      "competitor-content-change": [L("Changement de page déclarée d’un concurrent", "Competitor declared page change"), "#0b7285"],
      "ai-sov-drop": [L("Baisse de SoV IA (mentions validées)", "AI SoV drop (validated mentions)"), "#9d174d"],
    };
    const DRAFTS = {
      critical: L("Brouillon d’action suggéré : réviser la page observée pour ce mot-clé et comparer avec les pages gagnantes des concurrents.", "Suggested action draft: review the observed page for this keyword and compare with the competitors' winning pages."),
      warning: L("Brouillon d’action suggéré : surveiller ce mot-clé et renforcer la page observée (angle, preuves, fraîcheur).", "Suggested action draft: watch this keyword and strengthen the observed page (angle, evidence, freshness)."),
      "new-competitor-top-3": L("Brouillon d’action suggéré : analyser la page entrée dans le top 3 et couvrir l’angle manquant.", "Suggested action draft: analyze the page that entered the top 3 and cover the missing angle."),
      "competitor-content-change": L("Brouillon d’action suggéré : relire la nouvelle page déclarée du concurrent (angle, preuves, fraîcheur) et renforcer la page observée pour ce mot-clé ; un changement sous la même URL reste inobservable depuis les imports.", "Suggested action draft: review the competitor's new declared page (angle, evidence, freshness) and strengthen the observed page for this keyword; a change under the same URL stays unobservable from imports."),
      "ai-sov-drop": L("Brouillon d’action suggéré : relire les mentions validées des deux fenêtres, renforcer la présence sur les prompts qui la perdent et documenter l’hypothèse ; jamais exécuté depuis GTM Growth.", "Suggested action draft: review the validated mentions of both windows, strengthen presence on the prompts losing it and document the hypothesis; never executed from GTM Growth."),
    };
    const list = el("ul", "c-list");
    for (const alert of data.alerts) {
      const li = el("li");
      const badge = el("span", "cr-gap-badge");
      const [label, colour] = KIND_LABELS[alert.kind] ?? KIND_LABELS.warning;
      badge.style.border = `1px solid ${colour}`;
      badge.style.color = colour;
      badge.style.borderRadius = "999px";
      badge.style.padding = "0 8px";
      badge.style.fontSize = "12px";
      badge.style.whiteSpace = "nowrap";
      badge.textContent = label;
      li.append(badge, " ", el("span", "", alert.kind === "competitor-content-change"
        ? `${alert.keyword} — ${alert.domain} : ${alert.fromUrl} → ${alert.toUrl}`
        : alert.kind === "ai-sov-drop"
          ? `${L("SoV propre (mentions validées)", "Own SoV (validated mentions)")} ${alert.sov.before.numerator}/${alert.sov.before.denominator} → ${alert.sov.now.numerator}/${alert.sov.now.denominator}`
          : `${alert.keyword} — ${alert.domain} : ${alert.fromPosition} → ${alert.toPosition}`));
      const drawer = el("details");
      drawer.append(el("summary", "", L("Avant / après et comparabilité", "Before / after and comparability")));
      const evidenceList = el("ul", "c-list");
      for (const id of alert.evidenceIds ?? []) evidenceList.append(el("li", "", id));
      drawer.append(evidenceList, note(alert.kind === "ai-sov-drop"
        ? L("Comparabilité : uniquement les mentions validées par un humain dont la réponse a été observée dans les deux fenêtres ; numérateurs et dénominateurs explicites, jamais une preuve d’absence de baisse.", "Comparability: only human-validated mentions whose answer was observed in both windows; explicit numerators and denominators, never a proof that the drop did not happen.")
        : L("Comparabilité : même mot-clé, même domaine, même cohorte, même méthode, fenêtres de même longueur.", "Comparability: same keyword, same domain, same cohort, same method, equal-length windows.")), note(alert.kind === "ai-sov-drop"
        ? L("Conflitants possibles : nombre et choix des prompts importés, fenêtres de crawl des outils, couverture des moteurs IA. Une baisse mesurée n’est jamais une affirmation de causalité.", "Possible confounders: number and choice of imported prompts, tool crawl windows, AI engine coverage. A measured drop is never a causal claim.")
        : L("Conflitants possibles : méthode et profondeur de l’import, concurrence, saisonnalité, sorties de produit. Une différence mesurée n’est jamais une affirmation de causalité.", "Possible confounders: import method and depth, competition, seasonality, product launches. A measured difference is never a causal claim.")), note(`${L("Brouillon d’action suggéré (hypothèse, jamais exécuté depuis GTM Growth)", "Suggested action draft (hypothesis, never executed from GTM Growth)")} : ${DRAFTS[alert.kind] ?? ""}`));
      li.append(" ", drawer);
      list.append(li);
    }
    wrap.append(list);
    return wrap;
  };

  /* ---- atlas output: refusal card, Unknown, or the KPI cards, trend and competitor table ---- */
  const drawAtlasOutput = (data, helpers) => {
    const output = el("div");
    if (data.refused) {
      const refusal = el("section");
      refusal.append(el("h4", "", L("Atlas refusé : cohortes non appariées", "Atlas refused: unmatched cohorts")));
      const list = el("ul", "c-list");
      for (const reason of data.incompatibilities ?? []) list.append(el("li", "", reason));
      refusal.append(list, note(L("L’atlas est refusé avec les incompatibilités listées, jamais fusionné en un graphique.", "The atlas is refused with the incompatibilities listed, never merged into one chart.")));
      if (data.observedCohort && helpers.fillCohort) refusal.append(button(L("Utiliser la cohorte observée", "Use the observed cohort"), () => { helpers.fillCohort(data.observedCohort); if (helpers.rerun) helpers.rerun(); }));
      if (data.note) refusal.append(note(data.note));
      output.append(refusal);
      return output;
    }
    if (data.unknownReason) {
      output.append(note(data.unknownReason));
      if (data.note) output.append(note(data.note));
      return output;
    }
    const cohort = data.cohort;
    output.append(el("h4", "", `${data.metricVersion} · ${cohort ? `${cohort.engine} · ${cohort.market} · ${cohort.locale} · ${cohort.device} · top ${cohort.depth} · ${cohort.windowStart} → ${cohort.windowEnd}` : L("aucune cohorte d’observations retenue", "no retained observation cohort")} · ${L("cohorte de méthode", "method cohort")} : ${data.methodCohort ?? L("aucune", "none")} · ${L("panneau v", "panel v")}${data.panel?.version ?? "—"}`));
    const unknownCell = (value) => (value === null || value === undefined ? L("Inconnue", "Unknown") : String(value));
    // KPI cards per domain: every number carries its denominator and window.
    for (const row of data.domains ?? []) {
      const card = el("section");
      card.append(el("h5", "", `${row.domain}${row.isOwn ? L(" (nous)", " (us)") : ""}`));
      card.append(el("p", "", `${L("Mots-clés observés", "Observed keywords")} : ${unknownCell(row.observedKeywords)} / ${row.sample} ${L("observation(s) retenue(s)", "retained observation(s)")} ${cohort ? `(${cohort.windowStart} → ${cohort.windowEnd})` : ""}`));
      card.append(el("p", "", `${L("Communs", "Shared")} : ${unknownCell(row.sharedKeywords)} · ${L("Manquants", "Missing")} : ${unknownCell(row.missingKeywords)} (${L("dans l’échantillon observé", "inside the observed sample")})`));
      card.append(el("p", "", `${L("Domaines référents", "Referring domains")} : ${unknownCell(row.referringDomains)}${row.backlinkEdges === null || row.backlinkEdges === undefined ? "" : ` (${row.backlinkEdges} ${L("arête(s)", "edge(s)")})`}`));
      card.append(el("p", "", `${L("Dernière observation", "Last observed")} : ${row.lastObservedAt ?? L("aucune", "none")} · ${L("méthodes", "methods")} : ${(row.methods ?? []).join(", ") || L("aucune", "none")}`));
      if (row.insufficientSample) card.append(note(L("Échantillon insuffisant : confiance faible, jamais gonflé.", "Insufficient sample: low confidence, never inflated.")));
      for (const reason of row.unknownReasons ?? []) card.append(note(reason));
      const drawer = el("details");
      drawer.append(el("summary", "", L("Preuves", "Evidence")));
      const evidenceList = el("ul", "c-list");
      for (const id of row.evidenceIds ?? []) evidenceList.append(el("li", "", id));
      evidenceList.append(el("li", "", `${row.evidenceCount} ${L("preuve(s) au total", "evidence item(s) in total")}`));
      drawer.append(evidenceList);
      card.append(drawer);
      output.append(card);
    }
    // Opportunity: the top 5 of the latest retained keyword gap, never recomputed here.
    const opportunity = data.opportunity ?? {};
    const opportunityCard = el("section");
    opportunityCard.append(el("h5", "", L("Opportunité (top 5, somme)", "Opportunity (top 5, sum)")));
    opportunityCard.append(el("p", "", opportunity.status === "retained" ? `${unknownCell(opportunity.sum)} — ${opportunity.formula}` : unknownCell(null)));
    if (opportunity.unknownReason) opportunityCard.append(note(opportunity.unknownReason));
    for (const top of opportunity.top ?? []) opportunityCard.append(el("p", "", `${top.keyword} · ${top.gapType} · ${unknownCell(top.score)}`));
    output.append(opportunityCard);
    output.append(note(`${L("Part de voix IA", "AI share of voice")} : ${L("Inconnue", "Unknown")} — ${data.aiShareOfVoice?.reason ?? ""}`));
    output.append(note(`${L("Trafic concurrent", "Competitor traffic")} : ${L("Inconnue", "Unknown")} — ${data.traffic?.reason ?? ""}`));
    // Trend: observed keywords per domain across equal comparable windows only.
    if (data.trend?.length) {
      const trendBox = el("section");
      trendBox.append(el("h5", "", L("Mots-clés observés par fenêtre (fenêtres égales uniquement)", "Observed keywords per window (equal windows only)")));
      const trendList = el("ul", "c-list");
      for (const point of data.trend) trendList.append(el("li", "", `${point.windowStart} → ${point.windowEnd} : ${Object.entries(point.perDomain ?? {}).map(([domain, count]) => `${domain} ${count}`).join(", ")}`));
      trendBox.append(trendList, note(L("Tendance uniquement sur des fenêtres comparables de même longueur, chronologiques, jamais fusionnées en un graphique.", "Trend only across comparable equal-length windows, chronological, never merged into one chart.")));
      output.append(trendBox);
    }
    // Competitor table: no Authority Score, no traffic column.
    const table = el("table", "c-table app-table");
    const headRow = el("tr");
    for (const label of [L("Domaine", "Domain"), L("Mots-clés observés", "Observed keywords"), L("Communs", "Shared"), L("Manquants", "Missing"), L("Domaines référents", "Referring domains"), L("Dernière observation", "Last observed"), L("Confiance", "Confidence")]) {
      const th = el("th", "", label); th.setAttribute("scope", "col"); headRow.append(th);
    }
    table.append(headRow);
    for (const row of data.domains ?? []) {
      const tr = el("tr");
      for (const value of [row.domain, unknownCell(row.observedKeywords), unknownCell(row.sharedKeywords), unknownCell(row.missingKeywords), unknownCell(row.referringDomains), row.lastObservedAt ?? L("aucune", "none"), row.insufficientSample ? L("faible", "low") : L("moyenne", "medium")]) {
        const td = el("td"); td.textContent = value; tr.append(td);
      }
      table.append(tr);
    }
    output.append(table);
    output.append(note(L("Aucun Authority Score n’est calculé ; un score importé d’un tiers serait affiché Importé avec sa source, jamais calculé par GTM Growth.", "No Authority Score is computed; an imported third-party score would be shown as Imported with its source, never computed by GTM Growth.")));
    if (data.note) output.append(note(data.note));
    return output;
  };

  /* ---- traffic and market output (CR-10): measured own point only, estimated competitor ranges, denominators everywhere ---- */
  const drawTrafficImportResult = (result) => {
    const wrap = el("div");
    wrap.append(el("p", "c-note", L(`${result.added} relevé(s) ajouté(s), ${result.total} conservé(s).`, `${result.added} record(s) added, ${result.total} retained.`)));
    if (result.duplicates?.length) {
      wrap.append(el("p", "c-note", L("Doublons signalés avec le relevé conservé, jamais fusionnés :", "Duplicates reported with the kept record, never merged:")));
      const list = el("ul", "c-list");
      for (const duplicate of result.duplicates) list.append(el("li", "", `${duplicate.domain} — ${duplicate.periodStart} → ${duplicate.periodEnd} — ${duplicate.kind} (${L("relevé conservé", "kept record")} : ${duplicate.keptRecordId})`));
      wrap.append(list);
    }
    wrap.append(note(result.note));
    return wrap;
  };

  const drawMarketSizeImportResult = (result) => {
    const wrap = el("div");
    const marketSize = result.marketSize;
    wrap.append(el("p", "c-note", L(
      `Taille de marché importée : ${marketSize.marketName} — ${marketSize.sizeLow} → ${marketSize.sizeHigh} ${marketSize.unit} · ${L("source", "source")} : ${marketSize.source} · ${L("observée le", "observed on")} ${marketSize.observedAt}.`,
      `Market size imported: ${marketSize.marketName} — ${marketSize.sizeLow} → ${marketSize.sizeHigh} ${marketSize.unit} · source: ${marketSize.source} · observed on ${marketSize.observedAt}.`,
    )));
    wrap.append(note(result.note));
    return wrap;
  };

  const drawTrafficMarketOutput = (data, helpers) => {
    const output = el("div");
    if (data.refused) {
      const refusal = el("section");
      refusal.append(el("h4", "", L("Vue refusée : cohortes non appariées", "View refused: unmatched cohorts")));
      const list = el("ul", "c-list");
      for (const reason of data.incompatibilities ?? []) list.append(el("li", "", reason));
      refusal.append(list, note(L("La vue trafic et marché est refusée avec les incompatibilités listées, jamais fusionnée en un graphique.", "The traffic and market view is refused with the incompatibilities listed, never merged into one chart.")));
      if (data.observedCohort && helpers.fillCohort) refusal.append(button(L("Utiliser la cohorte observée", "Use the observed cohort"), () => { helpers.fillCohort(data.observedCohort); if (helpers.rerun) helpers.rerun(); }));
      if (data.note) refusal.append(note(data.note));
      output.append(refusal);
      return output;
    }
    const unknownCell = (value) => (value === null || value === undefined ? L("Inconnu", "Unknown") : String(value));
    const cohort = data.cohort;
    output.append(el("h4", "", `${data.metricVersion} · ${cohort ? `${cohort.engine} · ${cohort.market} · ${cohort.locale} · ${cohort.device} · top ${cohort.depth} · ${cohort.windowStart} → ${cohort.windowEnd}` : L("aucune cohorte d’observations retenue", "no retained observation cohort")} · ${L("cohorte de méthode", "method cohort")} : ${data.methodCohort ?? L("aucune", "none")} · ${L("panneau v", "panel v")}${data.panel?.version ?? "—"}`));
    if (data.comparableWindows === false) output.append(note(L("Fenêtres de trafic différentes : chaque relevé garde sa fenêtre, elles ne sont jamais fusionnées en un graphique.", "Different traffic windows: every record keeps its window, they are never merged into one chart.")));
    // Per-domain traffic: the own domain alone can be Measured with a point; a
    // competitor is only ever Estimated with a range; no record = Unknown.
    for (const row of data.rows ?? []) {
      const card = el("section");
      card.append(el("h5", "", `${row.domain}${row.isOwn ? L(" (nous)", " (us)") : ""}`));
      if (row.kind === null || row.kind === undefined) {
        card.append(el("p", "", `${L("Trafic", "Traffic")} : ${L("Inconnu", "Unknown")}`));
        if (row.unknownReason) card.append(note(row.unknownReason));
      } else {
        const range = `${unknownCell(row.visitsLow)} → ${unknownCell(row.visitsHigh)}`;
        const visits = row.kind === "measured" ? (row.visitsPoint === null || row.visitsPoint === undefined ? range : String(row.visitsPoint)) : range;
        const kindLabel = row.kind === "measured" ? L("Mesuré", "Measured") : L("Estimé", "Estimated");
        card.append(el("p", "", `${L("Visites", "Visits")} : ${visits} (${kindLabel}) · ${row.periodStart} → ${row.periodEnd}`));
        card.append(el("p", "", `${L("Méthode", "Method")} : ${row.method ?? L("aucune", "none")} · ${L("source", "source")} : ${row.source ?? L("aucune", "none")} · ${L("confiance", "confidence")} : ${unknownCell(row.confidence)}${row.sampleSize === null || row.sampleSize === undefined ? "" : ` · ${L("échantillon", "sample")} : ${row.sampleSize}`}`));
        if (row.kind === "estimated") card.append(note(L("Estimation importée avec sa méthode et sa source : jamais un point mesuré, jamais le trafic réel du concurrent.", "An imported estimate with its method and source: never a measured point, never the competitor's real traffic.")));
        if (row.channels && Object.keys(row.channels).length) {
          card.append(el("p", "c-note", L("Canaux (tels qu’importés) :", "Channels (as imported):")));
          const channels = el("ul", "c-list");
          for (const [channel, value] of Object.entries(row.channels)) channels.append(el("li", "", `${channel} : ${value === null || value === undefined ? L("Inconnu", "Unknown") : String(value)}`));
          card.append(channels);
        }
      }
      const drawer = el("details");
      drawer.append(el("summary", "", L("Preuves", "Evidence")));
      const evidenceList = el("ul", "c-list");
      evidenceList.append(el("li", "", `${L("Relevé (preuve)", "Record (evidence)")} : ${row.evidenceId ?? L("aucune", "none")}`));
      drawer.append(evidenceList);
      card.append(drawer);
      output.append(card);
    }
    // Observed market: declared panel players only, shares with their
    // denominators, an imported market size or Unknown, never an audience.
    const market = data.market ?? {};
    const marketCard = el("section");
    marketCard.append(el("h5", "", L("Marché observé (acteurs du panneau déclaré uniquement)", "Observed market (declared panel players only)")));
    marketCard.append(el("p", "", `${L("Acteurs", "Players")} : ${(market.players ?? []).map((player) => player.domain).join(", ") || L("aucun", "none")}`));
    const keywordTotal = data.summary?.observedKeywordsTotal ?? null;
    const keywordShares = (market.keywordShares ?? []).map((share) => `${share.domain} : ${share.observedKeywords === null || share.observedKeywords === undefined ? L("Inconnu", "Unknown") : share.observedKeywords} / ${unknownCell(keywordTotal)} = ${share.share === null || share.share === undefined ? L("Inconnue", "Unknown") : `${share.share}%`}`);
    marketCard.append(el("p", "", `${L("Part de mots-clés observés", "Share of observed keywords")} (${L("dénominateur", "denominator")} : ${unknownCell(keywordTotal)}) — ${keywordShares.join(" · ") || L("aucune cohorte", "no cohort")}`));
    const edgesTotal = data.summary?.edgesTotal ?? null;
    const backlinkShares = (market.backlinkShares ?? []).map((share) => `${share.domain} : ${share.edges === null || share.edges === undefined ? L("Inconnu", "Unknown") : share.edges} / ${unknownCell(edgesTotal)} = ${share.share === null || share.share === undefined ? L("Inconnue", "Unknown") : `${share.share}%`}`);
    marketCard.append(el("p", "", `${L("Part de l’échantillon de backlinks", "Share of the backlink sample")} (${L("dénominateur", "denominator")} : ${unknownCell(edgesTotal)}) — ${backlinkShares.join(" · ") || L("aucun échantillon", "no sample")}`));
    const marketSize = market.marketSize;
    if (marketSize) marketCard.append(el("p", "", `${L("Taille de marché importée", "Imported market size")} : ${marketSize.marketName} — ${marketSize.sizeLow} → ${marketSize.sizeHigh} ${marketSize.unit} · ${L("source", "source")} : ${marketSize.source} · ${L("observée le", "observed on")} ${marketSize.observedAt}`));
    else marketCard.append(note(L("Aucune taille de marché importée : elle reste Unknown, jamais calculée, jamais inventée.", "No market size imported: it stays Unknown, never computed, never invented.")));
    const overlap = data.overlap ?? {};
    marketCard.append(el("p", "", `${L("Recoupement de mots-clés avec le domaine propre", "Keyword overlap with the own domain")} : ${(overlap.keywords ?? []).map((entry) => `${entry.domain} : ${entry.sharedWithOwn === null || entry.sharedWithOwn === undefined ? L("Inconnu", "Unknown") : entry.sharedWithOwn}`).join(" · ") || L("aucun concurrent déclaré", "no competitor declared")}`));
    marketCard.append(el("p", "", `${L("Domaines référents partagés", "Shared referring domains")} : ${(overlap.referringDomains ?? []).map((entry) => `${entry.domain} : ${entry.sharedWithOwn === null || entry.sharedWithOwn === undefined ? L("Inconnu", "Unknown") : entry.sharedWithOwn}`).join(" · ") || L("aucun concurrent déclaré", "no competitor declared")}`));
    marketCard.append(note(L("Le recoupement est un recoupement observé de mots-clés et de domaines référents, jamais une audience réelle.", "The overlap is an observed overlap of keywords and referring domains, never a real audience.")));
    output.append(marketCard);
    output.append(note(`${L("Confiance", "Confidence")} : ${unknownCell(data.summary?.confidence)} — ${L("moyenne uniquement si chaque côté déclaré a un relevé dans une seule fenêtre identique, sinon faible.", "medium only when every declared side has a record in one identical window, otherwise low.")}`));
    if (data.note) output.append(note(data.note));
    return output;
  };

  /* ---- ads import result: verbatim copies, dated sightings, duplicates reported ---- */
  const drawAdsImportResult = (result) => {
    const wrap = el("div");
    wrap.append(el("p", "c-note", L(
      `${result.added} observation(s) publicitaire(s) ajoutée(s), ${result.copiesAdded ?? 0} copie(s) ajoutée(s), ${result.total} observation(s) conservée(s).`,
      `${result.added} paid observation(s) added, ${result.copiesAdded ?? 0} copy/copies added, ${result.total} observation(s) retained.`,
    )));
    if (result.copySightings?.length) {
      wrap.append(el("p", "c-note", L("Copies revues : une observation datée de plus, le texte verbatim ne change jamais :", "Copies seen again: one more dated sighting, the verbatim text never changes:")));
      const list = el("ul", "c-list");
      for (const copy of result.copySightings) list.append(el("li", "", `${copy.domain} — ${copy.headline} — ${copy.firstSeenAt} → ${copy.lastSeenAt} (${copy.sightings} ×)`));
      wrap.append(list);
    }
    if (result.duplicates?.length) {
      wrap.append(el("p", "c-note", L("Doublons signalés avec l’observation conservée, jamais fusionnés :", "Duplicates reported with the kept observation, never merged:")));
      const list = el("ul", "c-list");
      for (const duplicate of result.duplicates) list.append(el("li", "", `${duplicate.keyword} — ${duplicate.domain} — ${duplicate.observedAt} (${L("observation conservée", "kept observation")} : ${duplicate.keptObservationId})`));
      wrap.append(list);
    }
    wrap.append(note(result.note));
    return wrap;
  };

  const drawAdSpendImportResult = (result) => {
    const wrap = el("div");
    const spend = result.spend;
    wrap.append(el("p", "c-note", L(
      `Dépense importée : ${spend.domain} — ${spend.spendLow} → ${spend.spendHigh} ${spend.currency} · ${spend.periodStart} → ${spend.periodEnd} · ${L("source", "source")} : ${spend.source}.`,
      `Spend imported: ${spend.domain} — ${spend.spendLow} → ${spend.spendHigh} ${spend.currency} · ${spend.periodStart} → ${spend.periodEnd} · source: ${spend.source}.`,
    )));
    wrap.append(note(result.note));
    return wrap;
  };

  /* ---- ads output: refusal card, Unknown card, or the deterministic advertising view ---- */
  const drawAdsOutput = (data, helpers) => {
    const output = el("div");
    if (data.refused) {
      const refusal = el("section");
      refusal.append(el("h4", "", L("Vue refusée : fenêtres non appariées", "View refused: unmatched windows")));
      const list = el("ul", "c-list");
      for (const reason of data.incompatibilities ?? []) list.append(el("li", "", reason));
      refusal.append(list);
      if (data.observedCohort && helpers.fillCohort) refusal.append(button(L("Utiliser la cohorte observée", "Use the observed cohort"), () => { helpers.fillCohort(data.observedCohort); if (helpers.rerun) helpers.rerun(); }));
      refusal.append(note(L("La vue publicitaire est refusée avec les incompatibilités listées, jamais fusionnée ; une fenêtre précédente sans import est un refus, jamais des zéros.", "The advertising view is refused with the incompatibilities listed, never merged; a previous window without an import is a refusal, never zeros.")));
      if (data.note) refusal.append(note(data.note));
      output.append(refusal);
      return output;
    }
    const unknownCell = (value) => (value === null || value === undefined ? L("Inconnu", "Unknown") : String(value));
    const cohort = data.cohort;
    const previous = data.previousCohort;
    output.append(el("h4", "", `${data.metricVersion} · ${cohort ? `${cohort.engine} · ${cohort.market} · ${cohort.locale} · ${cohort.device} · top ${cohort.depth} · ${cohort.windowStart} → ${cohort.windowEnd}` : L("aucune fenêtre d’observations publicitaires retenue", "no retained ad observation window")} · ${L("fenêtre précédente", "previous window")} : ${previous ? `${previous.windowStart} → ${previous.windowEnd}` : L("aucune", "none")} · ${L("panneau v", "panel v")}${data.panel?.version ?? "—"}`));
    if (data.unknownReason) {
      const unknown = el("section");
      unknown.append(el("h5", "", L("Mots-clés payants", "Paid keywords")));
      unknown.append(el("p", "", `${L("Observations publicitaires", "Paid observations")} : ${L("Inconnu", "Unknown")}`));
      unknown.append(note(data.unknownReason));
      output.append(unknown);
    } else {
      // Paid keywords: one row per observed (domain, keyword) pair; a change
      // only exists on a matched equal window, never across a gap.
      const table = el("table", "c-table app-table");
      const headRow = el("tr");
      for (const label of [L("Mot-clé", "Keyword"), L("Domaine", "Domain"), L("Position payante", "Paid position"), L("Précédente", "Previous"), L("Variation", "Change"), L("Première → dernière vue", "First → last seen"), L("Page de destination", "Landing page"), L("Copie (preuve)", "Copy (evidence)")]) {
        const th = el("th", "", label); th.setAttribute("scope", "col"); headRow.append(th);
      }
      table.append(headRow);
      for (const row of data.paidKeywords ?? []) {
        const tr = el("tr");
        const cell = (value, aria) => { const td = el("td", "", value === null || value === undefined ? "—" : String(value)); if (aria) td.setAttribute("aria-label", aria); return td; };
        tr.append(cell(row.keyword), cell(row.domain), cell(row.position), cell(row.previousPosition));
        tr.append(row.positionChange === null || row.positionChange === undefined
          ? cell(null, L("paire non appariée : jamais un zéro, jamais une preuve", "unmatched pair: never a zero, never a proof"))
          : cell(row.positionChange > 0 ? `+${row.positionChange}` : String(row.positionChange)));
        tr.append(cell(row.firstSeenAt && row.lastSeenAt ? `${row.firstSeenAt} → ${row.lastSeenAt}` : null));
        tr.append(cell(row.landingPage), cell(row.adCopyId));
        table.append(tr);
      }
      output.append(table);
      output.append(note(L(
        "« — » = absence de paire appariée ou d’observation, jamais un zéro, jamais une preuve d’absence. Une variation positive est un gain de positions payantes observé sur des fenêtres égales appariées, jamais une affirmation de causalité.",
        "“—” = no matched pair or observation, never a zero, never a proof of absence. A positive change is an observed paid-position gain on matched equal windows, never a causal claim.",
      )));
      // Verbatim ad copies: the gallery never rewrites a word.
      const copiesCard = el("section");
      copiesCard.append(el("h5", "", L("Copies publicitaires (verbatim, jamais réécrites)", "Ad copies (verbatim, never rewritten)")));
      if ((data.adCopies ?? []).length) {
        const list = el("ul", "c-list");
        for (const copy of data.adCopies) list.append(el("li", "", `${copy.domain} — « ${copy.headline} » — ${copy.description ?? ""} — ${copy.displayUrl ?? ""} → ${copy.landingPage ?? ""} · ${copy.firstSeenAt} → ${copy.lastSeenAt} · ${copy.sightings} × ${L("observée", "sighted")} · ${L("méthode", "method")} : ${copy.method ?? "—"}`));
        copiesCard.append(list);
        copiesCard.append(note(L("Le texte est conservé verbatim avec sa méthode et ses dates : une copie revue gagne une observation datée, il n’est jamais réécrit.", "The text is kept verbatim with its method and dates: a copy seen again gains a dated sighting, it is never rewritten.")));
      } else {
        copiesCard.append(note(L("Aucune copie publicitaire importée pour l’instant.", "No ad copy imported yet.")));
      }
      output.append(copiesCard);
      // Competitors tab: an observed paid keyword overlap, never an audience.
      const competitorsCard = el("section");
      competitorsCard.append(el("h5", "", L("Concurrents (recoupement de mots-clés payants observé)", "Competitors (observed paid keyword overlap)")));
      const compList = el("ul", "c-list");
      for (const row of data.competitors ?? []) {
        compList.append(el("li", "", `${row.domain}${row.isOwn ? L(" (nous)", " (us)") : ""} — ${L("mots-clés payants", "paid keywords")} : ${unknownCell(row.paidKeywords)} · ${L("partagés avec le domaine propre", "shared with the own domain")} : ${row.sharedWithOwn === null || row.sharedWithOwn === undefined ? L("Inconnu (aucune observation payante du domaine propre)", "Unknown (no paid observation of the own domain)") : row.sharedWithOwn} · ${L("uniques", "unique")} : ${unknownCell(row.uniqueKeywords)} · ${L("dépense", "spend")} : ${row.spend ? `${row.spend.spendLow} → ${row.spend.spendHigh} ${row.spend.currency} (${row.spend.source}, ${row.spend.periodStart} → ${row.spend.periodEnd})` : L("Inconnue — jamais estimée", "Unknown — never estimated")}`));
      }
      competitorsCard.append(compList);
      competitorsCard.append(note(L("Le recoupement est un recoupement observé de mots-clés payants avec son dénominateur, jamais une part d’audience. La dépense n’est jamais estimée : elle n’existe qu’importée avec sa source et sa fourchette.", "The overlap is an observed paid keyword overlap with its denominator, never an audience share. Spend is never estimated: it only exists imported with its source and range.")));
      output.append(competitorsCard);
      // Landing pages: observed keyword and copy counts, never an invented page.
      const landingCard = el("section");
      landingCard.append(el("h5", "", L("Pages de destination observées", "Observed landing pages")));
      if ((data.landingPages ?? []).length) {
        const list = el("ul", "c-list");
        for (const page of data.landingPages) list.append(el("li", "", `${page.landingPage} — ${page.domains.join(", ")} — ${page.paidKeywords} ${L("mot(s)-clé(s) payant(s)", "paid keyword(s)")} — ${page.adCopies} ${L("copie(s)", "copie(s)")} — ${L("dernière vue", "last seen")} ${page.lastSeenAt}`));
        landingCard.append(list);
      } else {
        landingCard.append(note(L("Aucune page de destination observée pour l’instant.", "No landing page observed yet.")));
      }
      output.append(landingCard);
    }
    output.append(note(`${L("Confiance", "Confidence")} : ${unknownCell(data.summary?.confidence)} — ${L("moyenne uniquement si chaque domaine déclaré a une observation publicitaire dans la fenêtre, sinon faible.", "medium only when every declared domain has a paid observation in the window, otherwise low.")}`));
    if (data.note) output.append(note(data.note));
    return output;
  };

  const drawPlaImportResult = (result) => {
    const wrap = el("div");
    wrap.append(el("p", "c-note", L(
      `${result.added} observation(s) PLA ajoutée(s), ${result.copiesAdded ?? 0} copie(s) ajoutée(s), ${result.total} observation(s) conservée(s).`,
      `${result.added} PLA observation(s) added, ${result.copiesAdded ?? 0} copy/copies added, ${result.total} observation(s) retained.`,
    )));
    if (result.copySightings?.length) {
      wrap.append(el("p", "c-note", L("Copies revues : une observation datée de plus, le texte verbatim ne change jamais :", "Copies seen again: one more dated sighting, the verbatim text never changes:")));
      const list = el("ul", "c-list");
      for (const copy of result.copySightings) list.append(el("li", "", `${copy.domain} — ${copy.copyText} — ${copy.firstSeenAt} → ${copy.lastSeenAt} (${copy.sightings} ×)`));
      wrap.append(list);
    }
    if (result.duplicates?.length) {
      wrap.append(el("p", "c-note", L("Doublons signalés avec l’observation conservée, jamais fusionnés :", "Duplicates reported with the kept observation, never merged:")));
      const list = el("ul", "c-list");
      for (const duplicate of result.duplicates) list.append(el("li", "", `${duplicate.product} — ${duplicate.domain} — ${duplicate.observedAt} (${L("observation conservée", "kept observation")} : ${duplicate.keptObservationId})`));
      wrap.append(list);
    }
    wrap.append(note(result.note));
    return wrap;
  };

  /* ---- pla output: Unknown card, or the deterministic observed PLA view ---- */
  const drawPlaOutput = (data) => {
    const output = el("div");
    const unknownCell = (value) => (value === null || value === undefined ? L("Inconnu", "Unknown") : String(value));
    output.append(el("h4", "", `${data.metricVersion} · ${L("panneau v", "panel v")}${data.panel?.version ?? "—"}`));
    if (data.unknownReason) {
      const unknown = el("section");
      unknown.append(el("h5", "", L("Produits et prix PLA", "PLA products and prices")));
      unknown.append(el("p", "", `${L("Observations PLA", "PLA observations")} : ${L("Inconnu", "Unknown")}`));
      unknown.append(note(data.unknownReason));
      output.append(unknown);
    } else {
      // PLA positions: one row per observed (domain, product) pair. The price
      // is always an observation with its date and source, never a current
      // price; the offer mode is displayed explicitly, never guessed.
      const table = el("table", "c-table app-table");
      const headRow = el("tr");
      for (const label of [L("Produit / offre", "Product / offer"), L("Domaine", "Domain"), L("Mode", "Mode"), L("Prix observé", "Observed price"), L("Observation", "Observation"), L("Catégorie", "Category"), L("Première → dernière vue", "First → last seen"), L("Page de destination", "Landing page"), L("Copie (preuve)", "Copy (evidence)")]) {
        const th = el("th", "", label); th.setAttribute("scope", "col"); headRow.append(th);
      }
      table.append(headRow);
      for (const row of data.positions ?? []) {
        const tr = el("tr");
        const cell = (value, aria) => { const td = el("td", "", value === null || value === undefined ? "—" : String(value)); if (aria) td.setAttribute("aria-label", aria); return td; };
        tr.append(cell(row.product), cell(row.domain), cell(row.mode === "offer" ? L("Offre", "Offer") : L("Produit", "Product")));
        tr.append(cell(`${row.priceLow} → ${row.priceHigh} ${row.currency}`));
        tr.append(cell(L(`observé le ${row.observedAt} via ${row.source}`, `observed on ${row.observedAt} via ${row.source}`)));
        tr.append(cell(row.category), cell(`${row.firstSeenAt} → ${row.lastSeenAt}`), cell(row.landingPage), cell(row.copyId));
        table.append(tr);
      }
      output.append(table);
      output.append(note(L(
        "« — » = absence d’observation ou de valeur importée, jamais un zéro, jamais une preuve d’absence. Un prix est toujours « observé le [date] via [source] », jamais un prix actuel, jamais rafraîchi en silence.",
        "“—” = no observation or imported value, never a zero, never a proof of absence. A price is always “observed on [date] via [source]”, never a current price, never silently refreshed.",
      )));
      // Verbatim PLA copies: the gallery never rewrites a word.
      const copiesCard = el("section");
      copiesCard.append(el("h5", "", L("Copies PLA (verbatim, jamais réécrites)", "PLA copies (verbatim, never rewritten)")));
      if ((data.copies ?? []).length) {
        const list = el("ul", "c-list");
        for (const copy of data.copies) list.append(el("li", "", `${copy.domain} — « ${copy.copyText} » → ${copy.landingPage ?? ""} · ${copy.firstSeenAt} → ${copy.lastSeenAt} · ${copy.sightings} × ${L("observée", "sighted")} · ${L("méthode", "method")} : ${copy.method ?? "—"}`));
        copiesCard.append(list);
        copiesCard.append(note(L("Le texte est conservé verbatim avec sa méthode et ses dates : une copie revue gagne une observation datée, il n’est jamais réécrit.", "The text is kept verbatim with its method and dates: a copy seen again gains a dated sighting, it is never rewritten.")));
      } else {
        copiesCard.append(note(L("Aucune copie PLA importée pour l’instant.", "No PLA copy imported yet.")));
      }
      output.append(copiesCard);
      // Competitors tab: an observed product overlap, never an audience.
      const competitorsCard = el("section");
      competitorsCard.append(el("h5", "", L("Concurrents (recoupement produit observé)", "Competitors (observed product overlap)")));
      const compList = el("ul", "c-list");
      for (const row of data.competitors ?? []) {
        compList.append(el("li", "", `${row.domain}${row.isOwn ? L(" (nous)", " (us)") : ""} — ${L("produits PLA", "PLA products")} : ${unknownCell(row.products)} · ${L("prix observé", "observed price")} : ${row.priceLow === null || row.priceLow === undefined ? L("Inconnu — jamais inventé", "Unknown — never invented") : `${row.priceLow} → ${row.priceHigh} ${row.currency}`} · ${L("partagés avec le domaine propre", "shared with the own domain")} : ${row.sharedWithOwn === null || row.sharedWithOwn === undefined ? L("Inconnu (aucune observation PLA du domaine propre)", "Unknown (no PLA observation of the own domain)") : row.sharedWithOwn} · ${L("uniques", "unique")} : ${unknownCell(row.uniqueProducts)}`));
      }
      competitorsCard.append(compList);
      competitorsCard.append(note(L(
        "Le recoupement est un recoupement produit observé avec son dénominateur, jamais une part d’audience. Une fourchette de prix sans observation reste Unknown, jamais inventée.",
        "The overlap is an observed product overlap with its denominator, never an audience share. A price range without an observation stays Unknown, never invented.",
      )));
      output.append(competitorsCard);
    }
    output.append(note(`${L("Confiance", "Confidence")} : ${unknownCell(data.confidence)} — ${L("moyenne uniquement si chaque domaine déclaré a une observation PLA, sinon faible.", "medium only when every declared domain has a PLA observation, otherwise low.")}`));
    if (data.note) output.append(note(data.note));
    return output;
  };

  const drawDisplayImportResult = (result) => {
    const wrap = el("div");
    wrap.append(el("p", "c-note", L(
      `${result.added} créatif(s) ajouté(s), ${result.claimsAdded ?? 0} affirmation(s) ajoutée(s), ${result.total} créatif(s) conservé(s).`,
      `${result.added} creative(s) added, ${result.claimsAdded ?? 0} claim(s) added, ${result.total} creative(s) retained.`,
    )));
    if (result.sightings?.length) {
      wrap.append(el("p", "c-note", L("Créatifs revus : une observation datée de plus, le texte verbatim ne change jamais :", "Creatives seen again: one more dated sighting, the verbatim text never changes:")));
      const list = el("ul", "c-list");
      for (const sighting of result.sightings) list.append(el("li", "", `${sighting.domain} — ${sighting.headline} — ${sighting.firstSeenAt} → ${sighting.lastSeenAt} (${sighting.sightings} ×)`));
      wrap.append(list);
    }
    if (result.duplicates?.length) {
      wrap.append(el("p", "c-note", L("Doublons signalés avec le créatif conservé, jamais fusionnés :", "Duplicates reported with the kept creative, never merged:")));
      const list = el("ul", "c-list");
      for (const duplicate of result.duplicates) list.append(el("li", "", `${duplicate.headline} — ${duplicate.domain} (${L("créatif conservé", "kept creative")} : ${duplicate.keptCreativeId})`));
      wrap.append(list);
    }
    wrap.append(note(result.note));
    return wrap;
  };

  const drawFactsImportResult = (result) => {
    const wrap = el("div");
    wrap.append(el("p", "c-note", L(
      `${result.added} fait(s) confirmé(s) ajouté(s), ${result.total} fait(s) conservé(s).`,
      `${result.added} confirmed fact(s) added, ${result.total} fact(s) retained.`,
    )));
    if (result.duplicates?.length) {
      wrap.append(el("p", "c-note", L("Doublons signalés avec le fait conservé, jamais fusionnés :", "Duplicates reported with the kept fact, never merged:")));
      const list = el("ul", "c-list");
      for (const duplicate of result.duplicates) list.append(el("li", "", `${duplicate.factText} (${L("fait conservé", "kept fact")} : ${duplicate.keptFactId})`));
      wrap.append(list);
    }
    wrap.append(note(result.note));
    return wrap;
  };

  /* ---- display output: Unknown card, or the verbatim creative cards with their claims compared to the declared facts ---- */
  const drawDisplayOutput = (data) => {
    const output = el("div");
    output.append(el("h4", "", `${data.metricVersion} · ${L("panneau v", "panel v")}${data.panel?.version ?? "—"}`));
    if (data.unknownReason) {
      const unknown = el("section");
      unknown.append(el("h5", "", L("Créatifs display, vidéo et social", "Display, video and social creatives")));
      unknown.append(el("p", "", `${L("Créatifs", "Creatives")} : ${L("Inconnu", "Unknown")}`));
      unknown.append(note(data.unknownReason));
      output.append(unknown);
    } else {
      // Creative cards: verbatim text, dated sighting history, explicit
      // operator-provided thumbnail, always the source. No spend, no
      // impressions, no reach is ever estimated here.
      for (const creative of data.creatives ?? []) {
        const card = el("section");
        const unknownCell = (value) => (value === null || value === undefined ? "—" : String(value));
        card.append(el("h5", "", `${creative.domain}${creative.isOwn ? L(" (nous)", " (us)") : ""} — « ${creative.headline} »`));
        const list = el("ul", "c-list");
        if (creative.body) list.append(el("li", "", `${L("corps", "body")} : ${creative.body}`)); // verbatim, never rewritten
        if (creative.cta) list.append(el("li", "", `CTA : ${creative.cta}`));
        list.append(el("li", "", `${L("format", "format")} : ${creative.format} · ${L("plateforme", "platform")} : ${unknownCell(creative.platform)}`));
        list.append(el("li", "", `${L("vignette", "thumbnail")} : ${creative.thumbnailUrl ? creative.thumbnailUrl : L("aucune (jamais récupérée par GTM Growth)", "none (never fetched by GTM Growth)")}`));
        list.append(el("li", "", `${L("page de destination", "landing page")} : ${unknownCell(creative.landingPage)}`));
        list.append(el("li", "", `${L("vue", "seen")} : ${creative.firstSeenAt} → ${creative.lastSeenAt} · ${creative.sightings} × ${L("observation", "sighting")} · ${L("méthode", "method")} : ${creative.method} · ${L("source", "source")} : ${creative.source}`));
        card.append(list);
        if ((creative.claims ?? []).length) {
          const claims = el("ul", "c-list");
          for (const claim of creative.claims) {
            // A claim is always labelled "claim in a creative, not a verified
            // fact"; without a covering fact it is flagged for review, never
            // auto-accused.
            claims.append(el("li", "", `« ${claim.claimText} » — ${L("affirmation dans un créatif, pas un fait vérifié", "claim in a creative, not a verified fact")} — ${claim.review === "covered" && claim.coveringFact
              ? `${L("couverte par un fait confirmé", "covered by a confirmed fact")} : « ${claim.coveringFact.factText} » (${claim.coveringFact.source})`
              : L("aucun fait confirmé ne la couvre : signalée pour relecture, jamais accusée automatiquement", "no confirmed fact covers it: flagged for review, never auto-accused")}`));
          }
          card.append(el("p", "c-note", L("Affirmations :", "Claims:")), claims);
        }
        output.append(card);
      }
      // The operator-declared confirmed facts: the only comparison reference.
      const factsCard = el("section");
      factsCard.append(el("h5", "", L("Faits confirmés déclarés (verbatim, avec source)", "Declared confirmed facts (verbatim, with source)")));
      if ((data.confirmedFacts ?? []).length) {
        const facts = el("ul", "c-list");
        for (const fact of data.confirmedFacts) facts.append(el("li", "", `« ${fact.factText} » (${fact.source})`));
        factsCard.append(facts);
      } else {
        factsCard.append(note(L("Aucun fait confirmé déclaré pour l’instant : chaque affirmation reste signalée pour relecture.", "No confirmed fact declared yet: every claim stays flagged for review.")));
      }
      output.append(factsCard);
      output.append(note(`${L("Affirmations", "Claims")} : ${data.claimsCovered ?? 0} ${L("couverte(s)", "covered")} · ${data.claimsForReview ?? 0} ${L("signalée(s) pour relecture", "flagged for review")} — ${L("aucune accusation automatique n’existe dans ce module", "no automatic accusation exists in this module")}.`));
    }
    output.append(note(`${L("Confiance", "Confidence")} : ${data.confidence === null || data.confidence === undefined ? L("Inconnu", "Unknown") : data.confidence} — ${L("moyenne uniquement si chaque domaine déclaré a un créatif importé, sinon faible.", "medium only when every declared domain has an imported creative, otherwise low.")}`));
    if (data.note) output.append(note(data.note));
    return output;
  };

  /* ---- top pages output: refusal card, Unknown card, or the deterministic observed content view ---- */
  const drawTopPagesOutput = (data, helpers) => {
    const output = el("div");
    if (data.refused) {
      const refusal = el("section");
      refusal.append(el("h4", "", L("Vue refusée : cohortes non appariées", "View refused: unmatched cohorts")));
      const list = el("ul", "c-list");
      for (const reason of data.incompatibilities ?? []) list.append(el("li", "", reason));
      refusal.append(list, note(L("La vue pages de contenu est refusée avec les incompatibilités listées, jamais fusionnée en un graphique.", "The top pages view is refused with the incompatibilities listed, never merged into one chart.")));
      if (data.observedCohort && helpers.fillCohort) refusal.append(button(L("Utiliser la cohorte observée", "Use the observed cohort"), () => { helpers.fillCohort(data.observedCohort); if (helpers.rerun) helpers.rerun(); }));
      if (data.note) refusal.append(note(data.note));
      output.append(refusal);
      return output;
    }
    const unknownCell = (value) => (value === null || value === undefined ? L("Inconnu", "Unknown") : String(value));
    const cohort = data.cohort;
    output.append(el("h4", "", `${data.metricVersion} · ${cohort ? `${cohort.engine} · ${cohort.market} · ${cohort.locale} · ${cohort.device} · top ${cohort.depth} · ${cohort.windowStart} → ${cohort.windowEnd}` : L("aucune cohorte d’observations retenue", "no retained observation cohort")} · ${L("panneau v", "panel v")}${data.panel?.version ?? "—"}`));
    if (data.unknownReason) {
      const unknown = el("section");
      unknown.append(el("h5", "", L("Pages observées", "Observed pages")));
      unknown.append(el("p", "", `${L("Pages de contenu", "Top pages")} : ${L("Inconnu", "Unknown")}`));
      unknown.append(note(data.unknownReason));
      output.append(unknown);
    } else {
      // Observed pages: one row per observed (domain, URL) pair of the cohort;
      // a page is only ever observed, never judged.
      const table = el("table", "c-table app-table");
      const headRow = el("tr");
      for (const label of [L("Domaine", "Domain"), L("URL", "URL"), L("Mots-clés observés", "Observed keywords"), L("Mot-clé principal", "Top keyword"), L("Meilleure position", "Best position"), L("Première → dernière observation", "First → last observation"), L("Preuves", "Evidence")]) {
        const th = el("th", "", label); th.setAttribute("scope", "col"); headRow.append(th);
      }
      table.append(headRow);
      for (const page of data.pages ?? []) {
        const tr = el("tr");
        const cell = (value, aria) => { const td = el("td", "", value === null || value === undefined ? "—" : String(value)); if (aria) td.setAttribute("aria-label", aria); return td; };
        tr.append(cell(`${page.domain}${page.isOwn ? L(" (nous)", " (us)") : ""}`), cell(page.url), cell(page.observedKeywords), cell(page.topKeyword), cell(page.topPosition), cell(`${page.firstObservedAt} → ${page.lastObservedAt}`), cell((page.evidenceIds ?? []).join(", ")));
        table.append(tr);
      }
      output.append(table);
      output.append(note(L(
        "« — » = absence d’observation ou de valeur importée, jamais un zéro, jamais une preuve d’absence. Une page n’est jamais jugée : aucun comptage de mots, aucune heuristique de lisibilité, jamais une preuve de qualité.",
        "“—” = no observation or imported value, never a zero, never a proof of absence. A page is never judged: no word count, no readability heuristic, never a quality proof.",
      )));
      // Content gaps: only observed competitor topics, never guessed.
      const gapCard = el("section");
      gapCard.append(el("h5", "", L("Écarts de contenu (sujets observés seulement, jamais devinés)", "Content gaps (observed topics only, never guessed)")));
      const gapTypeLabel = { "topic-missing": L("sujet manquant", "topic missing"), "page-unconfirmed": L("page non confirmée", "page unconfirmed") };
      if ((data.contentGap ?? []).length) {
        const list = el("ul", "c-list");
        for (const gap of data.contentGap) {
          const coverage = gap.competitorCoverage.map((entry) => `${entry.domain} → ${entry.url ?? "—"} (${unknownCell(entry.position)})`).join(" · ");
          const own = gap.ownCoverage ? `${L("observée", "observed")} : ${unknownCell(gap.ownCoverage.position)}` : L("aucune observation propre", "no own observation");
          list.append(el("li", "", `${gap.topic} (${gapTypeLabel[gap.gapType] ?? gap.gapType}) — ${L("couverture concurrente", "competitor coverage")} : ${coverage} — ${L("couverture propre", "own coverage")} : ${own} — ${L("intention", "intent")} : ${L("Inconnue (jamais devinée ici)", "Unknown (never guessed here)")} — ${L("brief", "brief")} : ${L("aucun (aucun brief n’est créé depuis cette vue)", "none (no brief is created from this view)")}`));
        }
        gapCard.append(list);
      } else {
        gapCard.append(note(L("Aucun écart de contenu observé pour l’instant.", "No content gap observed yet.")));
      }
      gapCard.append(note(L(
        "Un écart n’existe que pour un sujet observé chez un concurrent sans observation propre (ou sans URL propre conservée) : jamais deviné, jamais inventé, et aucun brief n’est créé depuis cette vue.",
        "A gap only exists for a topic observed at a competitor without an own observation (or without a retained own URL): never guessed, never invented, and no brief is created from this view.",
      )));
      output.append(gapCard);
      // Cannibalisation candidates: an observation set, never a verdict.
      const cannibalisationCard = el("section");
      cannibalisationCard.append(el("h5", "", L("Candidats de cannibalisation (jamais des verdicts)", "Cannibalisation candidates (never verdicts)")));
      if ((data.cannibalisation ?? []).length) {
        const list = el("ul", "c-list");
        for (const candidate of data.cannibalisation) {
          const urls = candidate.urls.map((entry) => `${entry.url} (${unknownCell(entry.position)}, ${L("dernière observation", "last observed")} ${entry.lastObservedAt})`).join(" · ");
          list.append(el("li", "", `${candidate.topic} — ${urls} — ${L("statut", "status")} : ${L("candidat", "candidate")}`));
        }
        cannibalisationCard.append(list);
        cannibalisationCard.append(note(L(
          "Un candidat est un ensemble d’observations avec ses preuves, jamais un verdict : sa confirmation ou son rejet appartient à un relecteur.",
          "A candidate is an observation set with its evidence, never a verdict: confirming or rejecting it belongs to a reviewer.",
        )));
      } else {
        cannibalisationCard.append(note(L("Aucun candidat de cannibalisation observé pour l’instant.", "No cannibalisation candidate observed yet.")));
      }
      output.append(cannibalisationCard);
    }
    output.append(note(`${L("Confiance", "Confidence")} : ${unknownCell(data.confidence)} — ${L("moyenne uniquement si chaque domaine déclaré a une page observée, sinon faible.", "medium only when every declared domain has an observed page, otherwise low.")}`));
    if (data.note) output.append(note(data.note));
    return output;
  };

  /* ---- AI visibility output: Unknown card or the deterministic validated-only view ---- */
  const drawAiVisibilityOutput = (data, helpers) => {
    const output = el("div");
    const unknownCell = (value) => (value === null || value === undefined ? L("Inconnu", "Unknown") : String(value));
    const rational = (r) => r ? `${r.numerator} / ${r.denominator} = ${r.value === null || r.value === undefined ? L("Inconnu", "Unknown") : `${Math.round(r.value * 1000) / 10}%`}` : L("Inconnu", "Unknown");
    const reviewMention = (mentionId, decision, factsText) => {
      const reviewFacts = factsText.split(",").map((fact) => fact.trim()).filter(Boolean);
      run(() => api("/competitor-research/ai-visibility/mention/review", { panelId: data.panel.id, mentionId, decision, ...(reviewFacts.length ? { reviewFacts } : {}) }),
        () => { if (helpers.rerun) helpers.rerun(); });
    };
    output.append(el("h4", "", `${data.metricVersion} · ${L("juge", "judge")} ${data.judgeVersion} · ${L("panneau v", "panel v")}${data.panel?.version ?? "—"}`));
    if (data.unknownReason) {
      const unknown = el("section");
      unknown.append(el("h5", "", L("Visibilité IA des concurrents", "Competitor AI visibility")));
      unknown.append(el("p", "", `${L("Visibilité IA", "AI visibility")} : ${L("Inconnu", "Unknown")}`));
      unknown.append(note(data.unknownReason));
      output.append(unknown);
    } else {
      // Prompt pool: every cohort prompt, labelled by origin, statuses never flipped by a caller.
      const poolCard = el("section");
      poolCard.append(el("h5", "", L("Réservoir de prompts (étiquetés par origine)", "Prompt pool (labelled by origin)")));
      const poolTable = el("table", "c-table app-table");
      const poolHead = el("tr");
      for (const label of [L("Prompt", "Prompt"), L("Intention", "Intent"), L("Langue", "Locale"), L("Origine", "Source"), L("Statut", "Status"), L("Cohorte", "Cohort")]) {
        const th = el("th", "", label); th.setAttribute("scope", "col"); poolHead.append(th);
      }
      poolTable.append(poolHead);
      for (const prompt of data.promptPool ?? []) {
        const tr = el("tr");
        const cell = (value) => el("td", "", value === null || value === undefined ? "—" : String(value));
        tr.append(cell(prompt.text), cell(prompt.intent), cell(prompt.locale), cell(prompt.source), cell(L(...(AI_PROMPT_STATUS_LABELS[prompt.status] ?? [prompt.status, prompt.status]))), cell(`${L(...(AI_COHORT_STATUS_LABELS[prompt.cohortStatus] ?? [prompt.cohortStatus, prompt.cohortStatus]))} · ${prompt.cohortId.slice(0, 8)}`));
        poolTable.append(tr);
      }
      poolCard.append(poolTable);
      poolCard.append(note(L(
        "Un prompt de la banque de modèles ou du générateur local est une hypothèse étiquetée ; il ne devient suivi que lorsqu’une réponse conservée le référence. Un prompt que vous saisissez est votre propre formulation.",
        "A prompt from the template bank or the local generator is a labelled hypothesis; it only becomes tracked when a retained answer references it. A prompt you type is your own wording.",
      )));
      output.append(poolCard);

      // Mentions: verbatim claims, engine label, citation or reported gap, human review.
      const mentionsCard = el("section");
      mentionsCard.append(el("h5", "", L("Mentions (verbatim, relecture humaine)", "Mentions (verbatim, human review)")));
      const mentionsTable = el("table", "c-table app-table");
      const mentionsHead = el("tr");
      for (const label of [L("Marque", "Brand"), L("Affirmation verbatim", "Verbatim claim"), L("Moteur", "Engine"), L("Observé le", "Observed on"), L("Citation", "Citation"), L("Hôte", "Host"), L("Relecture", "Review"), L("Sentiment", "Sentiment"), L("Confiance", "Confidence")]) {
        const th = el("th", "", label); th.setAttribute("scope", "col"); mentionsHead.append(th);
      }
      mentionsTable.append(mentionsHead);
      for (const mention of data.mentions ?? []) {
        const tr = el("tr");
        const cell = (value, aria) => { const td = el("td", "", value === null || value === undefined ? "—" : String(value)); if (aria) td.setAttribute("aria-label", aria); return td; };
        const reviewCell = el("td", "");
        if (mention.humanReview === "pending") {
          const facts = el("input"); facts.size = 14; facts.placeholder = L("faits nommés (ids, optionnels)", "named facts (ids, optional)");
          reviewCell.append(`${L(...AI_REVIEW_LABELS.pending)} — `, facts, " ", button(L("Confirmer", "Confirm"), () => reviewMention(mention.mentionId, "confirm", facts.value)), " ", button(L("Rejeter", "Reject"), () => reviewMention(mention.mentionId, "reject", facts.value)));
        } else {
          const parts = [L(...(AI_REVIEW_LABELS[mention.humanReview] ?? [mention.humanReview, mention.humanReview]))];
          if (mention.reviewedBy) parts.push(`${mention.reviewedBy} · ${mention.reviewedAt}`);
          if ((mention.reviewFacts ?? []).length) parts.push(`${L("faits nommés", "named facts")} : ${mention.reviewFacts.join(", ")}`);
          reviewCell.append(parts.join(" — "));
        }
        tr.append(
          cell(`${mention.brand}${mention.isOwn ? L(" (nous)", " (us)") : ""}`),
          cell(mention.claimVerbatim), // verbatim, never rewritten
          cell(mention.engine),
          cell(mention.observedAt),
          cell(mention.citationUrl ?? L("aucune (un écart signalé, jamais une citation inventée)", "none (a reported gap, never an invented citation)"), mention.citationUrl ? undefined : L("sans citation", "without citation")),
          cell(mention.citationHost && mention.hostClass ? `${mention.citationHost} (${L(...(AI_HOST_CLASS_LABELS[mention.hostClass] ?? [mention.hostClass, mention.hostClass]))})` : "—"),
          reviewCell,
          cell(mention.sentiment), // the local judge's labelled heuristic, never a verdict
          cell(mention.confidence),
        );
        mentionsTable.append(tr);
      }
      mentionsCard.append(mentionsTable);
      mentionsCard.append(note(L(
        "Une mention rejetée ne compte nulle part : seules les mentions confirmées comptent. Un faux positif ne reste jamais : la relecture est correctible par affirmation et nomme ses faits confirmés sourcés.",
        "A rejected mention counts nowhere: only confirmed mentions ever count. A false positive never stays: the review is correctable per claim and names its confirmed sourced facts.",
      )));
      output.append(mentionsCard);

      // Share of Voice: validated mentions only, formula and denominator always shown.
      const sovCard = el("section");
      sovCard.append(el("h5", "", L("Part de voix (mentions validées seulement)", "Share of voice (validated mentions only)")));
      sovCard.append(el("p", "", `${L("Formule", "Formula")} : ${data.sov.formula} — ${L("mentions validées totales du panneau", "panel total validated mentions")} : ${data.sov.totalValidated}`));
      const sovList = el("ul", "c-list");
      for (const brand of data.sov.brands ?? []) sovList.append(el("li", "", `${brand.brand} : ${rational(brand.sov)}`));
      sovCard.append(sovList);
      output.append(sovCard);

      // Per engine: engines and origins are never pooled, each engine keeps its own denominator.
      const enginesCard = el("section");
      enginesCard.append(el("h5", "", L("Par moteur (jamais mis en commun)", "Per engine (never pooled)")));
      const enginesList = el("ul", "c-list");
      for (const engineRow of data.sovByEngine ?? []) {
        const shares = (engineRow.brands ?? []).map((brand) => `${brand.brand} : ${rational(brand.sov)}`).join(" · ");
        enginesList.append(el("li", "", `${engineRow.engine} — ${L("validées", "validated")} : ${engineRow.validated} · ${L("confiance d’échantillon", "sample confidence")} : ${engineRow.sampleConfidence?.level ?? L("Inconnu", "Unknown")} (${engineRow.sampleConfidence?.responses ?? 0} ${L("réponses", "responses")}, ${L("minimum moyenne", "medium minimum")} ${engineRow.sampleConfidence?.minimumMedium ?? "—"}, ${L("minimum haute", "high minimum")} ${engineRow.sampleConfidence?.minimumHigh ?? "—"}) — ${shares}`));
      }
      if ((data.sovByEngine ?? []).length) enginesCard.append(enginesList);
      else enginesCard.append(note(L("Aucune réponse importée pour l’instant.", "No answer imported yet.")));
      enginesCard.append(note(L(
        "Les moteurs et les origines ne sont jamais mis en commun : chaque moteur garde son propre dénominateur, un petit échantillon reste de faible confiance.",
        "Engines and origins are never pooled: each engine keeps its own denominator, a small sample stays low-confidence.",
      )));
      output.append(enginesCard);

      // Citation gap: classified cited hosts and the validated mentions without a covering citation.
      const gapCard = el("section");
      gapCard.append(el("h5", "", L("Écarts de citation (hôtes classés)", "Citation gap (classified hosts)")));
      const hostsList = el("ul", "c-list");
      for (const host of data.citationGap?.hosts ?? []) hostsList.append(el("li", "", `${host.host} — ${L(...(AI_HOST_CLASS_LABELS[host.class] ?? [host.class, host.class]))} — ${L("mentions validées", "validated mentions")} : ${host.validatedMentions}`));
      if ((data.citationGap?.hosts ?? []).length) gapCard.append(hostsList);
      else gapCard.append(note(L("Aucun hôte cité validé pour l’instant.", "No validated cited host yet.")));
      const withoutCitation = data.citationGap?.mentionsWithoutCitation ?? [];
      if (withoutCitation.length) {
        const gaps = el("ul", "c-list");
        for (const gap of withoutCitation) gaps.append(el("li", "", `${gap.brand} — « ${gap.claimVerbatim} »`));
        gapCard.append(el("p", "c-note", L("Mentions validées sans citation couvrante (un écart signalé, jamais une citation inventée) :", "Validated mentions without a covering citation (a reported gap, never an invented citation):")), gaps);
      }
      output.append(gapCard);

      // Competitor comparison: explicit numerators and denominators, local judge, never verdicts.
      const comparisonCard = el("section");
      comparisonCard.append(el("h5", "", L("Comparaison (juge local answer-judge-v1, jamais un verdict)", "Comparison (local judge answer-judge-v1, never a verdict)")));
      const comparisonList = el("ul", "c-list");
      for (const row of data.comparison ?? []) {
        comparisonList.append(el("li", "", `${row.brand}${row.isOwn ? L(" (nous)", " (us)") : ""} — ${L("SoV", "SoV")} : ${rational(row.sov)} · ${L("taux de citation", "citation rate")} : ${rational(row.citationRate)} · ${L("proéminence de recommandation", "recommendation prominence")} : ${rational(row.recommendationProminence)} · ${L("sentiment", "sentiment")} : ${row.sentiment.positive} + / ${row.sentiment.negative} − / ${row.sentiment.mixed} ± / ${row.sentiment.unknown} ? (${L("net", "net")} : ${row.sentiment.net === null ? L("Inconnu", "Unknown") : row.sentiment.net}) · ${L("mentions validées", "validated mentions")} : ${row.validatedMentions}`));
      }
      comparisonCard.append(comparisonList);
      comparisonCard.append(note(L(
        "Proéminence et sentiment viennent du juge local déterministe answer-judge-v1 : des heuristiques étiquetées avec numérateur, dénominateur et confiance d’échantillon, jamais des verdicts.",
        "Prominence and sentiment come from the deterministic local judge answer-judge-v1: labelled heuristics with numerator, denominator and sample confidence, never verdicts.",
      )));
      output.append(comparisonCard);

      // Declared budgets: never consumed here, no API collection exists in this module.
      const budgetCard = el("section");
      budgetCard.append(el("h5", "", L("Budgets déclarés (jamais consommés ici)", "Declared budgets (never consumed here)")));
      const budgetList = el("ul", "c-list");
      for (const budget of data.budget ?? []) budgetList.append(el("li", "", `${budget.cohortId.slice(0, 8)} — ${L(...(AI_COHORT_STATUS_LABELS[budget.status] ?? [budget.status, budget.status]))} · ${L("budget par jour", "budget per day")} : ${budget.budgetPerDay} · ${L("consommé", "used")} : ${budget.used}`));
      budgetCard.append(budgetList);
      budgetCard.append(note(L(
        "Aucune collecte API n’existe dans ce module : le budget reste déclaratif, used reste 0, aucun moteur n’est appelé, aucun scraping.",
        "No API collection exists in this module: the budget stays declared, used stays 0, no engine is called, no scraping.",
      )));
      output.append(budgetCard);
    }
    output.append(note(`${L("Confiance", "Confidence")} : ${unknownCell(data.confidence)} — ${L("moyenne uniquement sur un échantillon validé suffisant où chaque domaine déclaré est mentionné, sinon faible.", "medium only on a sufficient validated sample where every declared domain is mentioned, otherwise low.")}`));
    if (data.note) output.append(note(data.note));
    return output;
  };

  /* ---- AI visibility import and cohort results: honest counts, reported duplicates, never merged ---- */
  const drawAiCohortResult = (result) => {
    const wrap = el("div");
    const cohort = result.cohort;
    wrap.append(el("p", "c-note", L(
      `Cohorte créée : ${cohort.cohortId} — ${cohort.prompts.length} prompt(s), doublons signalés avec le prompt conservé, jamais fusionnés.`,
      `Cohort created: ${cohort.cohortId} — ${cohort.prompts.length} prompt(s), duplicates reported with the kept prompt, never merged.`,
    )));
    if (result.duplicates?.length) {
      const list = el("ul", "c-list");
      for (const duplicate of result.duplicates) list.append(el("li", "", duplicate.text));
      wrap.append(el("p", "c-note", L("Doublons signalés, jamais fusionnés :", "Duplicates reported, never merged:")), list);
    }
    wrap.append(note(result.note));
    return wrap;
  };

  const drawAiPromptsAddResult = (result) => {
    const wrap = el("div");
    wrap.append(el("p", "c-note", L(
      `${result.added.length} prompt(s) ajouté(s), ${result.duplicates.length} doublon(s) signalé(s) avec le prompt conservé, jamais fusionné(s).`,
      `${result.added.length} prompt(s) added, ${result.duplicates.length} duplicate(s) reported with the kept prompt, never merged.`,
    )));
    if (result.duplicates?.length) {
      const list = el("ul", "c-list");
      for (const duplicate of result.duplicates) list.append(el("li", "", duplicate.text));
      wrap.append(list);
    }
    wrap.append(note(result.note));
    return wrap;
  };

  const drawAiCohortStateResult = (result) => {
    const wrap = el("div");
    const cohort = result.cohort;
    wrap.append(el("p", "c-note", `${L("Cohorte", "Cohort")} ${cohort.cohortId} — ${L("statut", "status")} : ${L(...(AI_COHORT_STATUS_LABELS[cohort.status] ?? [cohort.status, cohort.status]))} · ${L("budget par jour", "budget per day")} : ${cohort.budgetPerDay}.`));
    wrap.append(note(result.note));
    return wrap;
  };

  const drawAiImportResult = (result) => {
    const wrap = el("div");
    wrap.append(el("p", "c-note", L(
      `${result.answersAdded} réponse(s) ajoutée(s), ${result.mentionsAdded} mention(s) ajoutée(s), ${result.promptsTracked} prompt(s) devenu(s) suivi(s), ${result.total} réponse(s) conservée(s).`,
      `${result.answersAdded} answer(s) added, ${result.mentionsAdded} mention(s) added, ${result.promptsTracked} prompt(s) became tracked, ${result.total} answer(s) retained.`,
    )));
    if (result.answersDuplicates?.length) {
      const list = el("ul", "c-list");
      for (const duplicate of result.answersDuplicates) list.append(el("li", "", `${duplicate.promptId} — ${duplicate.engine} — ${duplicate.observedAt}`));
      wrap.append(el("p", "c-note", L("Doublons signalés avec la réponse conservée, jamais fusionnés :", "Duplicates reported with the kept answer, never merged:")), list);
    }
    if (result.mentionsDuplicates) wrap.append(el("p", "c-note", L(`${result.mentionsDuplicates} mention(s) en doublon signalée(s), jamais fusionnée(s).`, `${result.mentionsDuplicates} duplicate mention(s) reported, never merged.`)));
    wrap.append(note(result.note));
    return wrap;
  };

  /* ---- evidence-grounded assistant card (CR-29): every claim cites its retained evidence, Unknowns keep their reasons, actions stay proposed ---- */
  const drawAssistantOutput = (result, redraw) => {
    const wrap = el("div");
    const answer = result.answer;
    const kindLabel = ASSISTANT_QUESTION_LABELS[answer.questionKind] ?? [answer.questionKind, answer.questionKind];
    wrap.append(el("p", "c-note", `${L("Réponse", "Answer")} ${answer.answerId.slice(0, 8)} — ${L("question", "question")} : ${L(...kindLabel)} · ${L("cible", "target")} : ${answer.target} · ${dateText(answer.computedAt)}`));
    if (answer.questionVerbatim) wrap.append(el("p", "c-note", `${L("Question libre conservée verbatim, jamais interprétée", "Free-text question kept verbatim, never parsed")} : « ${answer.questionVerbatim} »`));
    wrap.append(el("p", "", answer.summary));
    const evidence = el("ul", "c-list");
    for (const item of answer.evidence) evidence.append(el("li", "", `${item.evidenceId} — ${item.date ? dateText(item.date) : L("date inconnue", "unknown date")} — ${item.method ?? L("méthode inconnue", "unknown method")}`));
    if (!answer.evidence.length) evidence.append(el("li", "", L("Aucune preuve citée : la réponse garde son motif dans les Inconnus, jamais une invention.", "No cited evidence: the answer keeps its reason in the Unknowns, never an invention.")));
    wrap.append(el("p", "c-note", L("Preuves citées (date, méthode) : jamais une affirmation sans preuve conservée.", "Cited evidence (date, method): never a claim without retained evidence.")), evidence);
    if (answer.hypotheses.length) {
      const hypotheses = el("ul", "c-list");
      for (const hypothesis of answer.hypotheses) hypotheses.append(el("li", "", `${hypothesis.label} : ${hypothesis.text}`));
      wrap.append(el("p", "c-note", L("Hypothèses étiquetées, jamais des mesures.", "Labelled hypotheses, never measurements.")), hypotheses);
    }
    if (answer.actions.length) {
      const actions = el("ul", "c-list");
      for (const action of answer.actions) actions.append(el("li", "", `${action.text} (${L(...(ASSISTANT_PRIORITY_LABELS[action.priority] ?? [action.priority, action.priority]))} · ${L("proposée, jamais exécutée depuis GTM Growth", "proposed, never executed from GTM Growth")})`));
      wrap.append(el("p", "c-note", L("Actions proposées (jamais exécutées depuis GTM Growth).", "Proposed actions (never executed from GTM Growth).")), actions);
    }
    if (answer.unknowns.length) {
      const unknowns = el("ul", "c-list");
      for (const unknown of answer.unknowns) unknowns.append(el("li", "", unknown.reason));
      wrap.append(el("p", "c-note", L("Inconnus : chaque motif est conservé, jamais gonflé, jamais converti en zéro.", "Unknowns: every reason is retained, never inflated, never turned into a zero.")), unknowns);
    }
    const helpfulLabel = answer.helpful ? L(...(ASSISTANT_HELPFUL_LABELS[answer.helpful] ?? [answer.helpful, answer.helpful])) : L("en attente de votre relecture", "pending your review");
    wrap.append(el("p", "c-note", `${L("Confiance", "Confidence")} : ${answer.confidence} · ${answer.evidence.length} ${L("preuve(s)", "evidence item(s)")} · ${answer.hypotheses.length} ${L("hypothèse(s)", "hypothesis(es)")} · ${answer.actions.length} ${L("action(s) proposée(s)", "proposed action(s)")} · ${answer.unknowns.length} ${L("inconnu(s)", "unknown(s)")} · ${L("relecture", "review")} : ${helpfulLabel}`));
    wrap.append(button(L("Confirmer cette réponse", "Confirm this answer"), () => {
      run(() => api("/competitor-research/assistant/feedback", { answerId: answer.answerId, helpful: "confirmed" }), redraw);
    }));
    /* correction form: the mandatory reason is the honest contract of the review loop */
    const claim = el("input"); claim.size = 24; claim.placeholder = L("Affirmation corrigée (obligatoire)", "Corrected claim (required)");
    const correction = el("input"); correction.size = 24; correction.placeholder = L("Correction (obligatoire)", "Correction (required)");
    const reason = el("input"); reason.size = 24; reason.placeholder = L("Motif (obligatoire : toute correction garde son motif)", "Reason (required: every correction keeps its reason)");
    wrap.append(
      el("p", "c-note", L("Corriger cette réponse : la correction nomme son affirmation, son remplacement et son motif obligatoire ; la réponse d’origine reste conservée pour l’audit.", "Correct this answer: the correction names its claim, its replacement and its mandatory reason; the original answer is retained for the audit.")),
      field(L("Affirmation", "Claim"), claim),
      field(L("Correction", "Correction"), correction),
      field(L("Motif", "Reason"), reason),
      button(L("Enregistrer la correction", "Save the correction"), () => {
        run(() => api("/competitor-research/assistant/correct", { answerId: answer.answerId, claim: claim.value, correction: correction.value, reason: reason.value }), redraw);
      }),
    );
    if (result.corrections?.length) {
      const corrections = el("ul", "c-list");
      for (const item of result.corrections) corrections.append(el("li", "", `${item.claim} → ${item.correction} (${L("motif", "reason")} : ${item.reason}) — ${dateText(item.correctedAt)}`));
      wrap.append(el("p", "c-note", L("Corrections conservées du panneau : elles voyagent avec les prochaines réponses, la preuve n’est jamais réécrite en silence.", "Retained corrections of the panel: they travel with the next answers, the evidence is never silently rewritten.")), corrections);
    }
    if (result.note) wrap.append(note(result.note));
    return wrap;
  };

  /* ---- assistant review queue: the panel's retained answers and corrections, never silently rewritten ---- */
  const drawAssistantQueue = (result) => {
    const wrap = el("div");
    wrap.append(el("p", "c-note", L(
      `${result.answers.length} réponse(s) conservée(s), ${result.corrections.length} correction(s) conservée(s) : l’historique de relecture du copilote, jamais réécrit.`,
      `${result.answers.length} retained answer(s), ${result.corrections.length} retained correction(s): the copilot's review history, never rewritten.`,
    )));
    if (result.answers.length) {
      const answers = el("ul", "c-list");
      for (const answer of result.answers) {
        const kindLabel = ASSISTANT_QUESTION_LABELS[answer.questionKind] ?? [answer.questionKind, answer.questionKind];
        const helpfulLabel = answer.helpful ? L(...(ASSISTANT_HELPFUL_LABELS[answer.helpful] ?? [answer.helpful, answer.helpful])) : L("en attente", "pending");
        answers.append(el("li", "", `${answer.answerId.slice(0, 8)} — ${L(...kindLabel)} · ${answer.target} · ${dateText(answer.computedAt)} · ${L("relecture", "review")} : ${helpfulLabel}`));
      }
      wrap.append(el("p", "c-note", L("Réponses conservées (la plus récente d’abord).", "Retained answers (most recent first).")), answers);
    } else {
      wrap.append(note(L("Aucune réponse conservée pour l’instant.", "No retained answer yet.")));
    }
    if (result.corrections.length) {
      const corrections = el("ul", "c-list");
      for (const item of result.corrections) corrections.append(el("li", "", `${item.claim} → ${item.correction} (${L("motif", "reason")} : ${item.reason}) — ${dateText(item.correctedAt)}`));
      wrap.append(el("p", "c-note", L("Corrections conservées (motif obligatoire).", "Retained corrections (mandatory reason).")), corrections);
    }
    if (result.note) wrap.append(note(result.note));
    return wrap;
  };

  /* ---- retained computations: versioned, reproducible, read-only ---- */
  const drawComputations = (computations) => {
    const wrap = el("details");
    wrap.append(el("summary", "", L("Calculs conservés", "Retained computations")), el("p", "c-note", L("Versionnés et reproductibles : un même panneau, une même cohorte et une même définition redonnent toujours les mêmes lignes.", "Versioned and reproducible: the same panel, cohort and definition always produce the same rows.")));
    if (!computations?.length) { wrap.append(note(L("Aucun calcul conservé pour l’instant.", "No retained computation yet."))); return wrap; }
    let retainedView = null;
    const list = el("ul", "c-list");
    for (const record of computations) {
      const li = el("li", "", `${record.computationId.slice(0, 8)} — ${L("panneau v", "panel v")}${record.panelVersion} · ${record.metricVersion} · ${record.keywordCount} ${L("mots-clés", "keywords")} · ${record.cohort.windowStart} → ${record.cohort.windowEnd} · ${dateText(record.computedAt)}`);
      li.append(" ", button(L("Consulter", "Open"), () => run(() => api("/competitor-research/gap/get", { computationId: record.computationId }), (data) => {
        const view = el("details");
        view.open = true;
        view.append(el("summary", "", `${L("Calcul conservé", "Retained computation")} ${record.computationId.slice(0, 8)}`), drawGapOutput(data, null, null, null));
        if (retainedView?.isConnected) retainedView.replaceWith(view); else wrap.after(view);
        retainedView = view;
      })));
      list.append(li);
    }
    wrap.append(list);
    return wrap;
  };

  load();
  return box;
}

