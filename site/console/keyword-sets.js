/* Saved keyword sets (G01.01): durable, tenant-scoped keyword sets with
 * per-keyword source lineage. Seeds only come from authorized sources — the
 * tenant's own site content, first-party Search Console queries, labelled
 * imports, manual entry — and every keyword shows where it came from. The
 * panel never displays volume, CPC or difficulty: keyword sets are research
 * hypotheses, not measurements. */
import { el } from "./render.js";
import { LANG } from "./i18n.js";

const L = (fr, en) => LANG === "fr" ? fr : en;
const button = (text, action) => { const b = el("button", "btn btn-small", text); b.type = "button"; b.onclick = action; return b; };
const status = () => { const note = el("p", "c-note"); note.setAttribute("role", "status"); return note; };
const field = (span, input) => { const wrap = el("label"); wrap.style.display = "block"; wrap.append(el("span", "c-note", span), input); return wrap; };
const dateText = (value) => new Intl.DateTimeFormat(L("fr-FR", "en-GB"), { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(value));

const sourceLabel = (source) => ({
  "manual": L("saisie manuelle", "manual entry"),
  "site-content": L("contenu du site", "site content"),
  "search-console": L("Search Console", "Search Console"),
  "import": L("import", "import"),
}[source] ?? source);

/** Parse a textarea into bounded keyword lines (one keyword per line, or comma-separated). */
const parseKeywords = (value, max) => value.split(/[\n,;]/).map((line) => line.trim()).filter(Boolean).slice(0, max);

export function renderKeywordSets({ api, me }) {
  const box = el("section", "app-strip keyword-sets");
  const admin = me?.platformAdmin || me?.role === "tenant-admin";
  const message = status();
  const setsBox = el("div");
  const detailBox = el("div");
  let sets = [];

  const run = async (action, after) => {
    message.textContent = L("En cours…", "Working…");
    try { const data = await action(); message.textContent = ""; after(data); }
    catch (error) { message.textContent = error.message; }
  };

  /* ---- create ---- */
  const createBlock = el("details");
  const createSummary = el("summary", "", L("Créer un ensemble", "Create a set")); createSummary.append(el("span", "c-note", " /keyword-sets/create"));
  const nameInput = el("input"); nameInput.size = 30; nameInput.disabled = !admin; nameInput.placeholder = L("Nom (ex. Offre CRM, marché FR)", "Name (e.g. CRM offer, FR market)");
  const siteInput = el("input"); siteInput.size = 30; siteInput.disabled = !admin; siteInput.placeholder = L("Site (optionnel, ex. acme.fr)", "Site (optional, e.g. acme.com)");
  createBlock.append(createSummary, field(L("Nom", "Name"), nameInput), field(L("Site", "Site"), siteInput));
  if (admin) createBlock.append(button(L("Créer l’ensemble", "Create the set"), () => run(
    () => api("/keyword-sets/create", { name: nameInput.value, site: siteInput.value || undefined }),
    () => { nameInput.value = ""; siteInput.value = ""; load(); },
  )));

  /* ---- set list ---- */
  const drawSets = () => {
    setsBox.replaceChildren();
    if (!sets.length) { setsBox.append(el("p", "c-note", L("Aucun ensemble sauvegardé pour l’instant.", "No saved set yet."))); return; }
    const list = el("ul", "c-list");
    for (const set of sets) {
      const li = el("li");
      const sources = Object.entries(set.sources ?? {}).map(([source, count]) => `${count} ${sourceLabel(source)}`).join(" · ");
      li.append(button(`${set.name}${set.site ? ` (${set.site})` : ""} — ${set.keywords} ${L("mot(s)-clé", "keyword(s)")}${sources ? ` (${sources})` : ""}`, () => openSet(set.id)));
      if (admin) {
        const del = button(L("Supprimer", "Delete"), () => run(() => api("/keyword-sets/delete", { id: set.id }), () => { detailBox.replaceChildren(); load(); }));
        del.setAttribute("aria-label", `${L("Supprimer l’ensemble")} ${set.name}`);
        li.append(" ", del);
      }
      list.append(li);
    }
    setsBox.append(list);
  };

  /* ---- keyword rows of one set ---- */
  const drawItems = (set) => {
    const wrap = el("div");
    const heading = el("h4", "", `${set.name}${set.site ? ` — ${set.site}` : ""}`);
    const renameInput = el("input"); renameInput.size = 24; renameInput.value = set.name; renameInput.disabled = !admin;
    wrap.append(
      heading,
      el("p", "c-note", L(
        `Mis à jour le ${dateText(set.updatedAt)} (UTC). Chaque mot-clé garde sa source : ${Object.entries(set.sources ?? {}).map(([source]) => sourceLabel(source)).join(", ") || L("aucune pour l’instant", "none yet")}.`,
        `Updated ${dateText(set.updatedAt)} (UTC). Every keyword keeps its source: ${Object.entries(set.sources ?? {}).map(([source]) => sourceLabel(source)).join(", ") || "none yet"}.`,
      )),
    );
    if (admin) wrap.append(field(L("Renommer", "Rename"), renameInput), button(L("Renommer l’ensemble", "Rename the set"), () => run(
      () => api("/keyword-sets/rename", { id: set.id, name: renameInput.value }),
      load,
    )));
    if (!set.items.length) { wrap.append(el("p", "c-note", L("Ensemble vide : ajoutez des mots-clés ou des graines ci-dessous.", "Empty set: add keywords or seeds below."))); return wrap; }
    const list = el("ul", "c-list");
    for (const item of set.items) {
      const li = el("li", "", `${item.keyword} — ${sourceLabel(item.source)}${item.sourceRef ? ` · ${item.sourceRef}` : ""} · ${dateText(item.addedAt)}`);
      if (admin) li.append(" ", button(L("Retirer", "Remove"), () => run(
        () => api("/keyword-sets/remove-keyword", { id: set.id, keyword: item.keyword }),
        () => openSet(set.id),
      )));
      list.append(li);
    }
    wrap.append(list);
    return wrap;
  };

  /* ---- add / import / seeds panels for the open set ---- */
  const addPanels = (set) => {
    const wrap = el("div");

    const manual = el("details");
    const manualSummary = el("summary", "", L("Ajouter des mots-clés (saisie manuelle)", "Add keywords (manual entry)")); manualSummary.append(el("span", "c-note", " /keyword-sets/add"));
    const manualInput = el("textarea"); manualInput.rows = 3; manualInput.disabled = !admin; manualInput.placeholder = L("Un mot-clé par ligne (200 max)", "One keyword per line (max 200)");
    manual.append(manualSummary, field(L("Mots-clés", "Keywords"), manualInput));
    if (admin) manual.append(button(L("Ajouter à l’ensemble", "Add to the set"), () => run(
      () => api("/keyword-sets/add", { id: set.id, source: "manual", keywords: parseKeywords(manualInput.value, 200) }),
      async (data) => { manualInput.value = ""; await reloadSet(set.id, data.duplicates); },
    )));

    const imported = el("details");
    const importSummary = el("summary", "", L("Importer une liste (libellée)", "Import a list (labelled)")); importSummary.append(el("span", "c-note", " /keyword-sets/add"));
    const importLabel = el("input"); importLabel.size = 30; importLabel.disabled = !admin; importLabel.placeholder = L("Libellé d’import (requis, ex. Agence 2026-12)", "Import label (required, e.g. Agency 2026-12)");
    const importInput = el("textarea"); importInput.rows = 3; importInput.disabled = !admin; importInput.placeholder = L("Un mot-clé par ligne (200 max)", "One keyword per line (max 200)");
    imported.append(importSummary, field(L("Libellé", "Label"), importLabel), field(L("Mots-clés", "Keywords"), importInput));
    if (admin) imported.append(button(L("Importer dans l’ensemble", "Import into the set"), () => run(
      () => api("/keyword-sets/add", { id: set.id, source: "import", sourceRef: importLabel.value, keywords: parseKeywords(importInput.value, 200) }),
      async (data) => { importInput.value = ""; await reloadSet(set.id, data.duplicates); },
    )));

    const site = el("details");
    const siteSummary = el("summary", "", L("Graines depuis le contenu du site", "Seeds from site content")); siteSummary.append(el("span", "c-note", " /keyword-sets/seeds/site"));
    const siteInput = el("input"); siteInput.size = 50; siteInput.disabled = !admin; siteInput.placeholder = L("URLs de pages du site, séparées par des virgules (5 max)", "Comma-separated site page URLs (max 5)");
    const siteSeedsBox = el("div");
    site.append(siteSummary, field(L("Pages", "Pages"), siteInput));
    if (admin) site.append(button(L("Extraire les graines", "Extract seeds"), () => run(
      () => api("/keyword-sets/seeds/site", { urls: siteInput.value.split(",").map((u) => u.trim()).filter(Boolean).slice(0, 5) }),
      (data) => drawSeedPick(siteSeedsBox, set, "site-content", data.seeds ?? [], data.note),
    )), siteSeedsBox);

    const gsc = el("details");
    const gscSummary = el("summary", "", L("Graines depuis Search Console (requêtes propriétaires)", "Seeds from Search Console (first-party queries)")); gscSummary.append(el("span", "c-note", " /keyword-sets/seeds/search-console"));
    const propertyInput = el("input"); propertyInput.size = 30; propertyInput.disabled = !admin; propertyInput.placeholder = L("Propriété (ex. sc-domain:acme.fr)", "Property (e.g. sc-domain:acme.com)");
    const daysSelect = el("select"); daysSelect.disabled = !admin;
    for (const [value, label] of [[28, "28"], [90, "90"], [7, "7"]]) { const option = el("option", "", label); option.value = value; daysSelect.append(option); }
    const gscSeedsBox = el("div");
    gsc.append(gscSummary, field(L("Propriété", "Property"), propertyInput), field(L("Jours", "Days"), daysSelect));
    if (admin) gsc.append(button(L("Extraire les graines", "Extract seeds"), () => run(
      () => api("/keyword-sets/seeds/search-console", { property: propertyInput.value, days: Number(daysSelect.value) || 28 }),
      (data) => data.problem
        ? drawSeedPick(gscSeedsBox, set, "search-console", [], data.problem.message)
        : drawSeedPick(gscSeedsBox, set, "search-console", data.seeds ?? [], data.note, data.sourceRef),
    )), gscSeedsBox);

    wrap.append(manual, imported, site, gsc);
    return wrap;
  };

  /** Seed preview with one checkbox per candidate; adding sends the selected
   * entries with their source reference. */
  const drawSeedPick = (target, set, source, seeds, note, sourceRef) => {
    target.replaceChildren();
    if (note) target.append(el("p", "c-note", note));
    if (!seeds.length) { target.append(el("p", "c-note", L("Aucune graine candidate.", "No candidate seed."))); return; }
    const checks = [];
    const list = el("ul", "c-list");
    for (const seed of seeds) {
      const li = el("li");
      const checkbox = el("input"); checkbox.type = "checkbox"; checkbox.checked = true;
      const label = el("label"); label.style.display = "block";
      label.append(checkbox, el("span", "", ` ${seed.keyword}${seed.impressions !== undefined ? ` — ${seed.impressions} ${L("impressions", "impressions")}` : ""}${seed.ref ? ` · ${seed.ref}` : ""}`));
      checks.push({ checkbox, seed });
      li.append(label);
      list.append(li);
    }
    target.append(list, button(L("Ajouter la sélection à l’ensemble", "Add the selection to the set"), () => run(
      () => api("/keyword-sets/add", {
        id: set.id, source,
        sourceRef: sourceRef ?? undefined,
        entries: checks.filter((check) => check.checkbox.checked).map(({ seed }) => ({ keyword: seed.keyword, sourceRef: seed.ref })),
      }),
      async (data) => { target.replaceChildren(); await reloadSet(set.id, data.duplicates); },
    )));
  };

  /** Read-only G01.02 analysis panel: deterministic clusters and intent
   * hypotheses for the open set. Available to every member (no write), and
   * the answer always shows the method version so it stays reproducible. */
  const clusterPanels = (set) => {
    const wrap = el("div");
    const block = el("details");
    const summary = el("summary", "", L("Clusters et intentions (hypothèses)", "Clusters and intents (hypotheses)")); summary.append(el("span", "c-note", " /keyword-sets/clusters"));
    const out = el("div");
    block.append(summary, button(L("Analyser les clusters", "Analyze clusters"), () => run(
      () => api("/keyword-sets/clusters", { id: set.id }),
      (data) => drawClusters(out, data),
    )), out);
    wrap.append(block);
    return wrap;
  };

  const intentText = (intent) => ({
    discovery: L("découverte", "discovery"),
    comparison: L("comparaison", "comparison"),
    transactional: L("transactionnel", "transactional"),
    navigational: L("navigationnel", "navigational"),
    uncertain: L("indéterminé", "uncertain"),
  }[intent] ?? intent);

  const drawClusters = (out, data) => {
    out.replaceChildren();
    out.append(el("p", "c-note", L(
      `Analyse locale déterministe (${data.method}, seuil ${data.threshold} ; règles d'intention ${data.intentRulesVersion}). Chaque mot-clé apparaît dans exactement un cluster. Ce sont des hypothèses à valider, pas une mesure de la demande.`,
      `Deterministic local analysis (${data.method}, threshold ${data.threshold}; intent rules ${data.intentRulesVersion}). Every keyword appears in exactly one cluster. These are hypotheses to review, not a measurement of demand.`,
    )));
    if (!data.clusters?.length) { out.append(el("p", "c-note", L("Aucun cluster : l'ensemble est vide.", "No cluster: the set is empty."))); return; }
    const list = el("ul", "c-list");
    for (const cluster of data.clusters) {
      const li = el("li");
      const counts = Object.entries(cluster.intents ?? {}).map(([intent, count]) => `${count} ${intentText(intent)}`).join(", ");
      li.append(el("strong", "", `${cluster.label} — ${cluster.keywords.length} ${L("mot(s)-clé", "keyword(s)")} (${counts})`));
      const ul = el("ul");
      for (const item of cluster.keywords) {
        ul.append(el("li", "", `${item.keyword} · ${intentText(item.intent)}${item.signals?.length ? ` (${item.signals.join(", ")})` : ""}`));
      }
      li.append(ul);
      list.append(li);
    }
    out.append(list);
  };

  /** Read-only G01.03 analysis panel: topic graph, query-to-page mappings,
   * content gaps and cannibalisation candidates. Every edge and mapping shows
   * its basis (observed, labeled inference or reviewer correction); admins can
   * pin or dismiss a page for a keyword and the analysis re-runs as-is. */
  const graphPanels = (set) => {
    const wrap = el("div");
    const block = el("details");
    const summary = el("summary", "", L("Graphe de sujets et correspondances (hypothèses)", "Topic graph and mappings (hypotheses)")); summary.append(el("span", "c-note", " /keyword-sets/graph"));
    const propertyInput = el("input"); propertyInput.size = 30; propertyInput.placeholder = L("Propriété Search Console (optionnelle)", "Search Console property (optional)");
    const daysSelect = el("select");
    for (const [value, label] of [[28, "28"], [90, "90"], [7, "7"]]) { const option = el("option", "", label); option.value = value; daysSelect.append(option); }
    const out = el("div");
    const analyze = () => run(
      () => {
        const body = { id: set.id, days: Number(daysSelect.value) || 28 };
        const property = propertyInput.value.trim();
        if (property) body.property = property;
        return api("/keyword-sets/graph", body);
      },
      (data) => drawGraph(out, set, data, analyze),
    );
    block.append(summary, field(L("Propriété (optionnelle, observations requête → page)", "Property (optional, query → page observations)"), propertyInput), field(L("Jours", "Days"), daysSelect));
    block.append(button(L("Construire le graphe", "Build the graph"), analyze), out);
    wrap.append(block);
    return wrap;
  };

  const basisText = (basis) => ({
    observed: L("observée", "observed"),
    "inferred-cluster": L("inférée (cluster)", "inferred (cluster)"),
    pinned: L("épinglée (réviseur)", "pinned (reviewer)"),
  }[basis] ?? basis);

  const edgeBasisText = (basis) => basis === "observed-query" ? L("requête observée", "observed query") : L("co-occurrence du corpus", "corpus co-occurrence");

  const drawGraph = (out, set, data, rerun) => {
    out.replaceChildren();
    const period = data.observed?.period;
    const observedLine = data.observed?.provided
      ? L(`Observations propriétaires appariées : ${data.observed.rows} ligne(s)${period ? ` (${period.start} → ${period.end})` : ""}.`, `First-party observations matched: ${data.observed.rows} row(s)${period ? ` (${period.start} → ${period.end})` : ""}.`)
      : L("Aucune observation propriétaire fournie : les carences sont non vérifiées.", "No first-party observations provided: gaps are unverified.");
    out.append(el("p", "c-note", L(
      `Analyse locale déterministe (${data.method} ; clusters ${data.clusterMethod} ; intentions ${data.intentRulesVersion}, seuil ${data.threshold}). ${observedLine} Arêtes et correspondances indiquent leur base ; ce sont des hypothèses à valider, pas une mesure de la demande.`,
      `Deterministic local analysis (${data.method}; clusters ${data.clusterMethod}; intents ${data.intentRulesVersion}, threshold ${data.threshold}). ${observedLine} Edges and mappings state their basis; these are hypotheses to review, not a measurement of demand.`,
    )));
    if (data.nodes?.length) {
      const nodesList = el("ul", "c-list");
      for (const node of data.nodes.slice(0, 20)) nodesList.append(el("li", "", `${node.token} — ${node.keywords} ${L("mot(s)-clé", "keyword(s)")}`));
      const nodesBlock = el("details");
      nodesBlock.append(el("summary", "", L(`Sujets (${data.totals?.nodes ?? data.nodes.length})`, `Topics (${data.totals?.nodes ?? data.nodes.length})`)), nodesList);
      out.append(nodesBlock);
    }
    if (data.edges?.length) {
      const edgesList = el("ul", "c-list");
      for (const edge of data.edges.slice(0, 20)) edgesList.append(el("li", "", `${edge.a} ↔ ${edge.b} — ${edge.weight} (${edgeBasisText(edge.basis)})`));
      const edgesBlock = el("details");
      edgesBlock.append(el("summary", "", L(`Arêtes (${data.totals?.edges ?? data.edges.length})`, `Edges (${data.totals?.edges ?? data.edges.length})`)), edgesList);
      out.append(edgesBlock);
    }
    if (data.clusters?.length) {
      const clustersBlock = el("details");
      clustersBlock.append(el("summary", "", L("Correspondances requête → page par cluster", "Query → page mappings per cluster")));
      const clustersList = el("ul", "c-list");
      for (const cluster of data.clusters) {
        const li = el("li");
        li.append(el("strong", "", `${cluster.label} — ${intentText(cluster.intent)}`));
        const ul = el("ul");
        for (const keyword of cluster.keywords) {
          const kwLi = el("li");
          if (!keyword.mappings.length) { kwLi.append(el("span", "", `${keyword.keyword} — ${L("aucune correspondance", "no mapping")}`)); ul.append(kwLi); continue; }
          for (const mapping of keyword.mappings) {
            const line = el("div");
            line.append(el("span", "", `${keyword.keyword} → ${mapping.page} (${basisText(mapping.basis)}${mapping.basis === "observed" ? `, ${mapping.impressions} ${L("impressions", "impressions")}` : ""})`));
            if (admin) {
              if (mapping.basis !== "pinned") line.append(" ", button(L("Épingler", "Pin"), () => run(
                () => api("/keyword-sets/map/pin", { id: set.id, keyword: keyword.keyword, page: mapping.page }),
                () => rerun(),
              )));
              line.append(" ", button(L("Écarter", "Dismiss"), () => run(
                () => api("/keyword-sets/map/dismiss", { id: set.id, keyword: keyword.keyword, page: mapping.page }),
                () => rerun(),
              )));
            }
            kwLi.append(line);
          }
          ul.append(kwLi);
        }
        li.append(ul);
        clustersList.append(li);
      }
      clustersBlock.append(clustersList);
      out.append(clustersBlock);
    }
    if (data.gaps?.length) {
      const gapsBlock = el("details");
      gapsBlock.append(el("summary", "", L(`Carences candidates (${data.gaps.length})`, `Gap candidates (${data.gaps.length})`)));
      const gapsList = el("ul", "c-list");
      for (const gap of data.gaps) {
        gapsList.append(el("li", "", `${gap.label} — ${gap.keywords.length} ${L("mot(s)-clé", "keyword(s)")} · ${intentText(gap.intent)} — ${gap.evidence === "none-provided" ? L("non vérifiée : aucune observation fournie", "unverified: no observation provided") : L("aucune page observée ni épinglée", "no observed or pinned page")}`));
      }
      gapsBlock.append(gapsList);
      out.append(gapsBlock);
    }
    if (data.cannibalisation?.length) {
      const cannibalBlock = el("details");
      cannibalBlock.append(el("summary", "", L(`Cannibalisation candidates (${data.cannibalisation.length})`, `Cannibalisation candidates (${data.cannibalisation.length})`)));
      const cannibalList = el("ul", "c-list");
      for (const candidate of data.cannibalisation) {
        const pages = candidate.pages.map((page) => `${page.page} (${page.impressions} ${L("impressions", "impressions")})`).join(" · ");
        cannibalList.append(el("li", "", `${candidate.label} — ${candidate.pages.length} ${L("pages observées", "observed pages")} : ${pages}`));
      }
      cannibalBlock.append(cannibalList);
      out.append(cannibalBlock);
    }
  };

  const openSet = (id) => run(
    () => api("/keyword-sets/items", { id }),
    (data) => detailBox.replaceChildren(drawItems(data.set), addPanels(data.set), clusterPanels(data.set), graphPanels(data.set)),
  );
  /** Reload the open set, then surface the duplicate report (openSet clears the status line while loading). */
  const reloadSet = async (id, duplicates) => {
    await openSet(id);
    if (duplicates?.length) message.textContent = L(
      `${duplicates.length} mot(s)-clé déjà présents (première source conservée).`,
      `${duplicates.length} keyword(s) already present (first source kept).`,
    );
  };

  const load = () => run(() => api("/keyword-sets/list", {}), (data) => { sets = data.sets ?? []; drawSets(); });

  box.append(
    el("h3", "", L("Ensembles de mots-clés sauvegardés", "Saved keyword sets")),
    el("p", "c-note", L(
      "Ensembles durables de recherche par mot-clés, avec la source de chaque mot-clé : contenu du site client, requêtes Search Console observées, import libellé ou saisie manuelle. Les doublons sont refusés (la première source est conservée) ; aucun volume, CPC ou difficulté n’est inventé ni affiché.",
      "Durable keyword research sets, with the source of every keyword: client site content, observed Search Console queries, labelled import or manual entry. Duplicates are refused (the first source is kept); no volume, CPC or difficulty is invented or displayed.",
    )),
    createBlock, setsBox, detailBox, message,
  );
  load();
  return box;
}
