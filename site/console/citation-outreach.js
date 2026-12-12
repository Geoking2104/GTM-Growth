import { el } from "./render.js";
import { LANG } from "./i18n.js";
import { addWeek, buyingPrompts, context, eligible, placementRows, rankPages } from "./citation-prospects.js";

const L = (fr, en) => LANG === "fr" ? fr : en;
const note = text => el("p", "c-note", text);
function action(label, run) {
  const button = el("button", "btn btn-small", label);
  button.type = "button";
  button.onclick = run;
  return button;
}
function field(parent, label, type = "text", values = []) {
  const wrap = el("label", "c-field");
  const input = el(type === "select" || type === "textarea" ? type : "input");
  if (type === "select") {
    for (const [value, text] of values) {
      const option = el("option", "", text);
      option.value = value;
      input.append(option);
    }
    input.value = values[0][0];
  } else if (type === "textarea") input.rows = 5;
  else input.type = type;
  wrap.append(el("span", "", label), input);
  parent.append(wrap);
  return input;
}
function link(url) {
  const anchor = el("a", "", url);
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  return anchor;
}

function drafts(brand, url, values) {
  const { contact, section, positioning, pricing, difference } = values;
  const blurb = `${brand} — ${positioning}. ${difference}. ${pricing}`;
  return L(
    `Bonjour ${contact},\nDans votre article ${url}, la rubrique « ${section} » pourrait aussi intéresser les lecteurs qui cherchent ${positioning}. Voici une proposition à adapter si elle vous paraît utile.\n\n${blurb}\n\nSouhaitez-vous une source ou un exemple ?\n\nRelance\nBonjour ${contact}, avez-vous pu examiner la suggestion pour « ${section} » ? Je peux vous transmettre les dernières informations sur ${brand}.`,
    `Hi ${contact},\nIn your article ${url}, readers of “${section}” may be looking for ${positioning}. Here is a description you could adapt if relevant.\n\n${blurb}\n\nWould a source or example help?\n\nFollow-up\nHi ${contact}, did you get a chance to review the suggestion for “${section}”? I can share updated details on ${brand}.`,
  );
}

// Users can add a later panel without modifying the original report or filters.
function track(parent, report, scope, page, { api, datasets, current }) {
  const box = el("details", "ai-answer");
  box.append(el("summary", "", L("Mention publiée et suivi hebdomadaire", "Live placement and weekly review")),
    note(L("Vérifiez la publication sur la page, puis rejouez chaque semaine les mêmes questions. Une recommandation doit être confirmée à la lecture. Cette comparaison ne prouve pas de lien causal.",
      "Verify the live placement, then rerun the same prompts weekly. Confirm recommendations by reading each answer. This comparison cannot prove causality.")));
  const live = field(box, L("Date de publication vérifiée (UTC)", "Verified publication date (UTC)"), "date");
  const extra = field(box, L("Ajouter un jeu de suivi complet", "Include a full follow-up dataset"), "select", [
    ["", L("Jeu filtré uniquement", "Filtered dataset only")],
    ...datasets.filter(d => d.id !== current).map(d => [d.id, d.createdAt + " · " + d.count]),
  ]);
  const output = el("div");
  let version = 0;
  live.onchange = extra.onchange = () => { version++; output.replaceChildren(); };
  box.append(action(L("Comparer les réponses", "Compare answers"), async () => {
    const request = ++version;
    output.replaceChildren();
    if (!live.value) return output.append(note(L("Indiquez la date de publication.", "Enter the publication date.")));
    let data = report;
    if (extra.value) {
      try {
        const other = await api("/ai-visibility/report", { datasetId: extra.value, brand: report.brand });
        if (request !== version) return;
        const signature = panel => JSON.stringify(panel.brands.map(b => JSON.stringify([b.name, b.website, [...(b.aliases || [])].sort()])).sort());
        if (other.brand !== report.brand || signature(other) !== signature(report)) {
          return output.append(note(L("Marques, alias ou sites différents.", "Different brands, aliases or websites.")));
        }
        const rows = new Map(report.responses.map(row => [row.id, row]));
        for (const row of other.responses) if (row.observedAt.slice(0, 10) >= live.value && !rows.has(row.id)) rows.set(row.id, row);
        data = { ...report, responses: [...rows.values()] };
      } catch {
        if (request === version) output.append(note(L("Jeu de suivi indisponible.", "Follow-up dataset unavailable.")));
        return;
      }
    }
    const rows = placementRows(data, scope, page, live.value);
    const before = new Set(rows.filter(r => r.week < 0).map(r => r.row.prompt));
    const after = new Set(rows.filter(r => r.week >= 0).map(r => r.row.prompt));
    output.append(note(L(`Questions avec citation avant publication · ${before.size}/${page.prompts.size}. Rejouées depuis · ${after.size}/${before.size || "—"}. Premier contrôle · ${addWeek(live.value)}`,
      `Prompts citing the page before publication · ${before.size}/${page.prompts.size}. Repeated since · ${after.size}/${before.size || "—"}. First check · ${addWeek(live.value)}`)));
    if (!after.size) output.append(note(L("Aucun suivi comparable.", "No comparable follow-up.")));
    for (const { row, week, cited, mentioned } of rows) {
      const item = el("details", "ai-answer");
      const source = cited === null ? L("citation inconnue", "citation unknown") : cited ? L("page citée", "page cited") : L("page non citée", "page not cited");
      const mention = mentioned ? L("mention détectée", "mention detected") : L("aucune mention détectée", "no mention detected");
      const summary = el("summary");
      const label = [row.observedAt.slice(0, 10), L("S", "W") + week, row.prompt, source, mention].join(" · ");
      summary.textContent = label;
      item.append(summary, el("div", "", row.answer));
      const decision = field(item, L("Relecture", "Review"), "select", [
        ["", L("À vérifier", "Unchecked")], ["absent", L("Absente", "Absent")],
        ["mentioned", L("Mentionnée", "Mentioned")], ["recommended", L("Recommandée", "Recommended")],
      ]);
      decision.onchange = () => { summary.textContent = label + " · " + [...decision.options].find(option => option.value === decision.value).textContent; };
      output.append(item);
    }
  }), output);
  parent.append(box);
}

function reviewPage(box, report, scope, page, options) {
  box.append(link(page.url));
  const evidence = el("details", "ai-answer");
  evidence.append(el("summary", "", L("Citations originales", "Original citations")));
  for (const { row, raw } of page.evidence) {
    evidence.append(note(row.observedAt + " · " + row.prompt), link(raw));
  }
  box.append(evidence, note(L("Lisez l’article en ligne. Les réponses IA seules ne prouvent pas le contenu de la page.",
    "Read the live article. AI answers alone cannot establish what is on the page.")));
  const checks = el("div", "ai-filters");
  const kind = field(checks, L("Type de page", "Page type"), "select", [
    ["", L("À vérifier", "Unchecked")], ["comparison", L("Comparatif", "Comparison")],
    ["list", L("Sélection éditoriale", "Editorial list")], ["review", L("Test", "Review")],
    ["article", L("Article ou guide", "Article or guide")], ["excluded", L("Exclure · annuaire fermé, accueil, blog concurrent, autre", "Exclude · closed directory, homepage, competitor blog, other")],
  ]);
  const competitor = field(checks, L("Concurrent présent dans l’article", "Competitor on page"), "select", [
    ["", L("Non confirmé", "Unconfirmed")], ...report.brands.filter(b => b.name !== report.brand).map(b => [b.name, b.name]),
  ]);
  const thirdParty = field(checks, L("Page tierce modifiable par un éditeur", "Editable third-party page"), "checkbox");
  const absent = field(checks, L(`${report.brand} absente de la page`, `${report.brand} absent from page`), "checkbox");
  const draft = el("div");
  const status = note("");
  const refresh = () => {
    draft.hidden = !eligible({ kind: kind.value, competitor: competitor.value, thirdParty: thirdParty.checked, absent: absent.checked });
    status.textContent = kind.value === "excluded" ? L("Exclue", "Excluded") : draft.hidden ? L("À qualifier", "Needs review") : L("Cible vérifiée", "Verified prospect");
    box.querySelector("summary").textContent = box.dataset.title + " · " + status.textContent;
  };
  checks.onchange = refresh;
  box.append(checks, status, draft);
  refresh();
  const inputs = el("div", "ai-filters");
  const fields = {
    contact: field(inputs, L("Nom de l’auteur ou responsable éditorial", "Author or editor name")),
    section: field(inputs, L("Rubrique exacte", "Exact section")),
    positioning: field(inputs, L("Besoin couvert", "Need addressed")),
    pricing: field(inputs, L("Tarif vérifié", "Verified pricing")),
    difference: field(inputs, L("Différence vérifiée", "Verified differentiator")),
  };
  const message = el("div");
  inputs.oninput = () => message.replaceChildren();
  draft.append(inputs, action(L("Préparer le message et la relance", "Draft message and follow-up"), () => {
    const values = Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.value.trim()]));
    message.replaceChildren();
    if (Object.values(values).some(value => !value) || values.contact.includes("@")) {
      return message.append(note(L("Complétez chaque champ avec un nom de personne et des faits vérifiés.", "Complete all fields with a person's name and verified facts.")));
    }
    const text = field(message, L("Brouillons à relire et à copier", "Drafts to review and copy"), "textarea");
    text.rows = 10;
    text.value = drafts(report.brand, page.url, values);
    field(message, L("Prochaine relance autorisée", "Next permitted follow-up"), "date");
    message.append(note(L("Validation individuelle avant tout envoi. Arrêtez après un refus. Tout échange ou paiement exige un accord distinct et une mention transparente.",
      "Approve each message separately. Stop on refusal. Exchanges or fees require separate approval and disclosure.")));
  }), message);
  track(box, report, scope, page, options);
  box.append(action(L("Télécharger la fiche privée (.txt)", "Download private worksheet (.txt)"), () => {
    const lines = [report.brand, page.url, scope, new Date().toISOString()];
    for (const { row, raw } of page.evidence) lines.push(row.observedAt, row.prompt, raw);
    for (const node of box.querySelectorAll("label, summary")) {
      if (node.closest("[hidden]")) continue;
      const input = node.querySelector("input, textarea, select");
      if (!input) lines.push(node.textContent);
      else {
        const value = input.type === "checkbox" ? String(input.checked)
          : input.tagName === "SELECT" ? input.selectedOptions[0]?.textContent : input.value;
        lines.push(node.firstChild.textContent + " · " + value);
      }
    }
    const download = el("a");
    download.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }));
    download.download = "citation-outreach.txt";
    download.click();
    setTimeout(() => URL.revokeObjectURL(download.href), 1000);
  }));
}

export function renderCitationProspects(report, options) {
  const panel = el("details", "ai-chart ai-answer ai-outreach");
  panel.append(el("summary", "", L("Prospection sur les pages citées", "Cited page outreach")),
    note(L("Travail local temporaire. Téléchargez la fiche avant de modifier le classement, de changer de filtre ou de quitter. Aucun envoi automatique.",
      "Temporary local work. Download the worksheet before reranking, changing filters or leaving. Nothing is sent automatically.")));
  const scopes = [...new Set(report.responses.map(context))];
  const scope = field(panel, L("Source et contexte de collecte", "Source and collection context"), "select",
    scopes.map(key => [key, JSON.parse(key).map(value => value ?? "—").join(" · ")]));
  const prompts = field(panel, L("Questions d’achat exactes, une par ligne", "Exact buying prompts, one per line"), "textarea");
  panel.append(note(L("Corrigez la présélection. Gardez les demandes de recommandation, par exemple « Meilleur [outil] pour [usage] », « Alternatives à [concurrent] », « [marque] vs [concurrent] ». Écartez les questions générales.",
    "Edit the suggestions. Keep recommendation prompts such as “Best [tool] for [use]”, “[competitor] alternatives”, “[brand] vs [competitor]”. Remove informational questions.")));
  if (report.brands.some(b => !b.website) || report.brands.length < 2) panel.append(note(L(
    "Déclarez la marque, ses concurrents et leurs sites à l’import. Les domaines manquants doivent être exclus manuellement.",
    "Declare the brand, competitors and websites at import. Exclude missing domains manually.")));
  const output = el("div");
  scope.onchange = () => {
    prompts.value = buyingPrompts(report.responses.filter(row => context(row) === scope.value)).join("\n");
    output.replaceChildren();
  };
  scope.onchange();
  prompts.oninput = () => output.replaceChildren();
  panel.append(action(L("Classer les pages", "Rank pages"), () => {
    const selected = prompts.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const { covered, total, pages } = rankPages(report, scope.value, selected);
    output.replaceChildren(note(L(`Métadonnées de citations · ${covered}/${total || "—"} réponses. ${pages.length} pages à examiner par nombre de questions distinctes.`,
      `Citation metadata · ${covered}/${total || "—"} answers. ${pages.length} pages to review by distinct prompt count.`)));
    let offset = 0;
    const more = action(L("Afficher la suite", "Show more"), show);
    function show() {
      more.remove();
      for (const page of pages.slice(offset, offset + 20)) {
        const box = el("details", "ai-answer");
        box.dataset.title = page.prompts.size + " · " + page.url;
        box.append(el("summary", "", box.dataset.title));
        box.ontoggle = () => {
          if (box.open && box.childElementCount === 1) reviewPage(box, report, scope.value, page, options);
        };
        output.append(box);
      }
      offset += 20;
      if (offset < pages.length) output.append(more);
    }
    show();
  }), output);
  return panel;
}
