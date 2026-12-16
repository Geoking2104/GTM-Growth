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
    detailBox.append(gapBox, computationsBox);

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
