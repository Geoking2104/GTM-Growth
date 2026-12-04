import { channelPlanGroups, proposedWindow, rankedActions, reviewers, smsOption } from "./action-plan.js";
import { enhancePlan, planType, schedule } from "../plan-controls.js";
import { GUIDES } from "./report-guides.js";
/** Five-pillar public report. All target-originated text is inserted as textContent. */
import { explainRecommendation, normalisePublicUrl } from "./public-read-model.js";
import { completionStats, renderCategoryIcon, renderCompletionDonut } from "./completion-donut.js";
import { geoCheckTitle } from "../geo-check-titles.js";

import { seoCompletion } from "./report-metrics.js";

const UI = {
  fr: {
    eyebrow: "DIAGNOSTIC GRATUIT · 360°", title: "Votre visibilité, expliquée simplement",
    subtitle: "Une seule page publique analysée. Les espaces vides sont des mesures à connecter, pas des erreurs détectées.",
    url: "Page source", date: "Relevé le", scope: "Périmètre : cette URL, pas l'ensemble du site",
    coverage: "Couverture", measured: "Contrôles effectués", partial: "Partiellement observé", unknown: "Non mesuré",
    checks: "contrôles vérifiés", attention: "à examiner", profiles: "liens de profils repérés",
    score: "Visibilité IA · 42 contrôles", scoreMissing: "Note sur 100 pas encore calculée · contrôles à compléter",
    seoNote: "Contrôles HTML de cette page ; aucun score SEO global calculé.",
    geoNote: "42 contrôles de visibilité IA ; seuls les constats prouvés comptent. La note sur 100 est calculée quand les 42 contrôles sont faits, puis affichée dans votre espace.",
    aiNote: "Préparation de la page seulement ; aucun moteur IA interrogé.",
    crmNote: "Conversions et revenus non observables sans connexion autorisée.",
    socialNote: "Liens sortants/identités déclarées seulement ; pas de liens entrants mesurés.",
    top: "Les 3 priorités à examiner", seePlan: "Voir le plan complet", next: "Étape de connexion",

    planEyebrow: "PLAN D'ACTION 360°", planTitle: "Un plan à transmettre, puis à vérifier",
    planIntro: "Filtrez par levier. Chaque carte distingue un constat démontré d'une prochaine étape qui nécessite vos données.",
    all: "Tous", priority: "Priorité", effort: "Effort", risk: "Risque", owner: "Responsable", proof: "Preuve", noProof: "Aucune preuve d'échec : étape proposée pour compléter les mesures.",
    why: "Pourquoi agir ?", how: "Comment agir, en 3 étapes", verify: "Comment vérifier ?",
    observed: "Constat observé", conditional: "Étape conditionnelle", readDetails: "Afficher les étapes et la preuve",
    source: "Voir la page source", raw: "EXTRAIT OBSERVÉ — PAS UNE CAPTURE D'ÉCRAN", proposed: "CORRECTION À EXAMINER — NON APPLIQUÉE",
    notMeasured: "Non mesuré", approve: "Aucune modification ni connexion privée ne sera effectuée sans accord.",
    copyAction: "Copier cette fiche", copiedAction: "Fiche copiée", copyFailure: "Copie indisponible",
    signIn: "Activer ce suivi dans la console", method: "Méthode", disclaimer: "Une seule lecture HTTP et des contrôles déterministes. Aucun moteur IA, compte CRM ou backlink entrant n'a été interrogé ; aucune évolution avant/après n'est affirmée.",
    effortLow: "Faible", effortMedium: "Modéré", effortHigh: "Élevé", ownerContent: "Éditorial", ownerTechnical: "Technique", ownerMarketing: "Marketing", ownerAnalytics: "Data / CRM",
    critical: "Critique", high: "Haute", medium: "Moyenne", low: "Basse",
    generalVerify: "Relancez le même diagnostic sur la même URL et comparez le contrôle ; conservez la date et la méthode.",
    generalApprove: "Faites relire le changement par le responsable du site avant publication.",
    v2Checks: "contrôles observés / 42", v2Grid: "Visibilité IA de la page · 42 contrôles prouvés", v2Eyebrow: "VISIBILITÉ IA (GEO)",
    v2Intro: "Chaque contrôle est soit observé (conforme ou à corriger), soit à vérifier faute de preuve, soit non applicable avec justification. Un contrôle à vérifier ne compte jamais comme un échec.",
    v2Measured: "Observé", v2Unknown: "À vérifier", v2Excluded: "Non applicable", v2Status: "Statut", v2Pass: "Conformes", v2Review: "À corriger", v2Category: "Catégorie", v2ObservedCol: "Contrôles observés",
    v2Summary: "Contrôles de visibilité IA", v2Completion: "Contrôles observés", v2Method: "Référentiel de contrôle GEO",
    v2ScoreTitle: "Note de visibilité IA sur 100 : pas encore calculée", v2ScoreDoneTitle: "Les 42 contrôles sont faits", v2ScoreFailedTitle: "Analyse incomplète : aucune note calculée",
    v2ScoreWhy: (done, todo) => `Pour ne jamais afficher une note fausse, la note sur 100 n’est calculée que lorsque les 42 contrôles sont faits. Ici, ${done} contrôles sur 42 sont faits et ${todo} restent à vérifier.`,
    v2ScoreMissing: "Restent à vérifier :", v2ScoreHow: "Ces contrôles demandent des éléments qu’une lecture publique ne voit pas, par exemple le rendu complet de la page, qui nécessite de prouver que vous êtes propriétaire du site. Complétez-les dans votre espace : la note sur 100 s’y affichera.",
    v2ScoreDone: "La note sur 100 s’affiche dans votre espace, une fois que vous avez confirmé être propriétaire du site. Elle n’apparaît jamais dans un rapport public sans votre accord.",
    v2ScoreFailed: "La page n’a pas pu être lue entièrement. Relancez l’analyse ; aucune note n’est calculée sur des preuves partielles.", v2ScoreCta: "Compléter l’analyse dans mon espace",
    visualTitle: "La page, illustrée à partir des éléments lus", visualLabel: "APERÇU RECONSTITUÉ · PAS UNE CAPTURE D’ÉCRAN",
    visualNote: "Titre, description et titres de section proviennent de la réponse HTML. La mise en page d'origine n'a pas été capturée. Pour une capture authentique, vérifiez la propriété du domaine et autorisez un rendu isolé.",
    visualSnippet: "Aperçu du résultat de recherche", visualOutline: "Titres observés sur la page", visualMissing: "Non trouvé dans le HTML",
    connectionsTitle: "Compléter les mesures dans votre espace sécurisé", connectionsIntro: "Ces données ne sont pas déductibles d'une lecture publique. Activez uniquement les sources qui vous appartiennent.",
    connectionOpen: "Ouvrir le module", connectionAi: "Réponses réelles des moteurs IA", connectionCrm: "Conversions et parcours CRM", connectionSocial: "Réseaux sociaux et liens entrants",
    connectionAiNote: "Compte API autorisé ou import de réponses horodatées. Une requête moteur peut être facturée ; validation requise.",
    connectionCrmNote: "Événements GA4/CRM et identités explicites, avec accès cloisonné par client et consentement.",
    connectionSocialNote: "Profils déclarés, analytics autorisées et sources de liens entrants indépendantes à fournir ou connecter.",
  },
  en: {
    eyebrow: "FREE 360° DIAGNOSTIC", title: "Your visibility, made understandable",
    subtitle: "One public page analysed. Empty metrics mean a source must be connected, not a detected failure.",
    url: "Source page", date: "Observed on", scope: "Scope: this URL, not the entire website",
    coverage: "Coverage", measured: "Checks performed", partial: "Partially observed", unknown: "Not measured",
    checks: "checks reviewed", attention: "to review", profiles: "profile links found",
    score: "AI visibility · 42 checks", scoreMissing: "Score out of 100 not calculated yet · checks to complete",
    seoNote: "HTML checks on this page; no overall SEO score is calculated.",
    geoNote: "42 AI visibility checks; only proven findings count. The score out of 100 is calculated once all 42 checks are done, then shown in your workspace.",
    aiNote: "Page readiness only; no AI engine was queried.",
    crmNote: "Conversions and revenue require an authorised connection.",
    socialNote: "Outbound/declared profile links only; inbound links not measured.",
    top: "Top 3 priorities to review", seePlan: "View the full action plan", next: "Connection step",

    planEyebrow: "360° ACTION PLAN", planTitle: "A plan you can hand off and verify",
    planIntro: "Filter by channel. Every card distinguishes a proven observation from a next step requiring your own data.",
    all: "All", priority: "Priority", effort: "Effort", risk: "Risk", owner: "Owner", proof: "Evidence", noProof: "No failure observed: this step would complete the measurement.",
    why: "Why does this matter?", how: "How to act in 3 steps", verify: "How to verify",
    observed: "Observed finding", conditional: "Conditional next step", readDetails: "View instructions and evidence",
    source: "Open source page", raw: "OBSERVED EXCERPT — NOT A SCREENSHOT", proposed: "PROPOSED CHANGE — NOT APPLIED",
    notMeasured: "Not measured", approve: "No website change or private connection happens without your approval.",
    copyAction: "Copy this action", copiedAction: "Action copied", copyFailure: "Copy unavailable",
    signIn: "Track this in your workspace", method: "Method", disclaimer: "One public HTTP read and deterministic checks. No AI engine, CRM account or inbound backlink was queried, and no before/after gain is claimed.",
    effortLow: "Low", effortMedium: "Moderate", effortHigh: "High", ownerContent: "Content", ownerTechnical: "Technical", ownerMarketing: "Marketing", ownerAnalytics: "Data / CRM",
    critical: "Critical", high: "High", medium: "Medium", low: "Low",
    generalVerify: "Run the same diagnostic on the same URL again and compare the check, keeping the date and method.",
    generalApprove: "Have the website owner review the change before it is published.",
    v2Checks: "observed / 42 controls", v2Grid: "AI visibility of this page · 42 proven checks", v2Eyebrow: "AI VISIBILITY (GEO)",
    v2Intro: "Every check is either observed (passed or to fix), still to verify for lack of proof, or not applicable with a reason. A check still to verify never counts as a failure.",
    v2Measured: "Observed", v2Unknown: "To verify", v2Excluded: "Not applicable", v2Status: "Status", v2Pass: "Passed", v2Review: "To fix", v2Category: "Category", v2ObservedCol: "Checks observed",
    v2Summary: "AI visibility checks", v2Completion: "Checks observed", v2Method: "GEO check framework",
    v2ScoreTitle: "AI visibility score out of 100: not calculated yet", v2ScoreDoneTitle: "All 42 checks are done", v2ScoreFailedTitle: "Incomplete analysis: no score calculated",
    v2ScoreWhy: (done, todo) => `To never show a misleading score, the score out of 100 is only calculated once all 42 checks are done. Here, ${done} of 42 checks are done and ${todo} still need verifying.`,
    v2ScoreMissing: "Still to verify:", v2ScoreHow: "These checks need evidence a public read cannot see, for example the fully rendered page, which requires proving you own the site. Complete them in your workspace, where the score out of 100 will appear.",
    v2ScoreDone: "The score out of 100 appears in your workspace once you confirm you own the site. It is never shown in a public report without your consent.",
    v2ScoreFailed: "The page could not be read completely. Run the analysis again; no score is calculated from partial evidence.", v2ScoreCta: "Complete the analysis in my workspace",
    visualTitle: "Your page, illustrated using observed HTML", visualLabel: "RECONSTRUCTED PREVIEW · NOT A SCREENSHOT",
    visualNote: "The title, description and headings come from the HTML response. The original visual layout was not captured. Verify domain ownership and authorise isolated rendering for an authentic screenshot.",
    visualSnippet: "Search-result preview", visualOutline: "Headings observed on the page", visualMissing: "Not found in HTML",
    connectionsTitle: "Complete measurement in your secure workspace", connectionsIntro: "These sources cannot be inferred from a public page. Activate only sources you own or are authorised to access.",
    connectionOpen: "Open module", connectionAi: "Real AI-engine answers", connectionCrm: "CRM conversions and journeys", connectionSocial: "Social networks and inbound links",
    connectionAiNote: "Authorised API account or dated answer import. A model request may incur costs and requires confirmation.",
    connectionCrmNote: "GA4/CRM events and explicitly linked identities, with tenant isolation and consent.",
    connectionSocialNote: "Declared profiles, authorised analytics and independent inbound-link sources to supply or connect.",
  },
};

const PILLARS = [
  { id: "seo", symbol: "⌕", fr: "SEO", en: "SEO", fragment: "audit" },
  { id: "geo", symbol: "◇", fr: "GEO", en: "GEO", fragment: "geo" },
  { id: "ai", symbol: "✦", fr: "Moteurs IA", en: "AI engines", fragment: "ai_visibility" },
  { id: "crm", symbol: "◎", fr: "CRM", en: "CRM", fragment: "crm/connections" },
  { id: "social", symbol: "↗", fr: "Réseaux sociaux", en: "Social", fragment: "social/connections" },
];

const V2_CATEGORY = {
  robots: ["Accès des robots", "Crawler access"], llms: ["Documentation IA", "AI documentation"],
  jsonld: ["Données structurées", "Structured data"], meta: ["Métadonnées", "Metadata"],
  content: ["Contenu", "Content"], brand: ["Identité de marque", "Brand identity"],
  discovery: ["Découverte IA", "AI discovery"], rendering: ["Rendu du navigateur", "Browser rendering"],
};
const V2_GUIDES = {
  R: { fr: ["Contrôlez la règle de crawl pour cette URL et chaque robot concerné.", "Corrigez le fichier robots.txt ou la directive uniquement après accord du propriétaire.", "Relancez la lecture des mêmes ressources et vérifiez les statuts HTTP."], en: ["Inspect crawler rules for this exact URL and the relevant agents.", "Change robots.txt or page directives only with owner approval.", "Fetch the same resources again and verify HTTP statuses."] },
  L: { fr: ["Relisez llms.txt et les pages de documentation réellement accessibles.", "Ajoutez des titres, descriptions et liens fidèles au contenu existant.", "Vérifiez les réponses HTTP et les extraits du nouveau fichier."], en: ["Review llms.txt and the documentation pages actually available.", "Add headings, summaries and links that match existing content.", "Verify HTTP responses and excerpts from the updated file."] },
  J: { fr: ["Comparez les propriétés Schema.org aux informations visibles de la page.", "Corrigez uniquement les données vérifiées, en conservant des identifiants cohérents.", "Testez le JSON-LD et relisez les valeurs dans le HTML publié."], en: ["Compare Schema.org properties with visible page facts.", "Update only verified values with coherent identifiers.", "Validate JSON-LD and recheck the published HTML."] },
  M: { fr: ["Identifiez l'élément meta concerné dans le code source.", "Préparez une valeur concise et exacte, puis faites-la valider.", "Récupérez la page et comparez la nouvelle balise au constat."], en: ["Find the relevant metadata in the source.", "Prepare a concise, accurate value and request approval.", "Fetch the page again and compare the tag with this observation."] },
  C: { fr: ["Relisez le passage concerné tel qu'un visiteur le voit.", "Ajoutez des réponses et références utiles sans inventer de faits.", "Vérifiez la structure, les liens et la lisibilité après publication."], en: ["Read the passage as a visitor would.", "Add useful answers and cited sources without fabricating facts.", "Check structure, links and readability after publishing."] },
  B: { fr: ["Confirmez la dénomination et les profils officiels auprès de l'entreprise.", "Alignez les mentions sur la page et les déclarations structurées.", "Contrôlez les liens officiels et les preuves indépendantes après mise à jour."], en: ["Confirm the business identity and official profiles with the owner.", "Align visible information with structured declarations.", "Verify official links and independent proof after the update."] },
  D: { fr: ["Identifiez les ressources d'entrée réellement disponibles.", "Reliez les pages utiles depuis le sitemap et la documentation approuvée.", "Contrôlez les URL, leur contenu et les codes HTTP."], en: ["Identify the entry resources that are actually accessible.", "Link useful pages from the approved sitemap and documentation.", "Validate URLs, content and HTTP statuses."] },
  P: { fr: ["Vérifiez d'abord la propriété du domaine (DNS TXT ou fichier HTTPS).", "Autorisez un rendu Playwright isolé avec limites de ressources.", "Comparez le HTML, le DOM et les journaux du même instantané."], en: ["First verify domain ownership (DNS TXT or HTTPS file).", "Authorise resource-limited isolated Playwright rendering.", "Compare HTML, DOM and logs from the same snapshot."] },
};

const v2Title = geoCheckTitle;



function el(tag, className = "", value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = String(value);
  return node;
}
const span = (cls, value) => el("span", cls, value);
const labelFor = (id, lang) => PILLARS.find(item => item.id === id)?.[lang] || id;
function safeLink(url, label, cls = "") {
  const safe = normalisePublicUrl(url);
  if (!safe) return span(cls, label || "—");
  const link = el("a", cls, label);
  link.href = safe; link.target = "_blank"; link.rel = "noopener noreferrer";
  return link;
}
function guide(action, lang) {
  if (action.pillar === "geo" && action.code === "geo_v2_check" && action.checkId) {
    const copy = UI[lang];
    const title = v2Title(action.checkId, action.title, lang);
    const steps = V2_GUIDES[action.checkId[0]]?.[lang] || [copy.generalVerify, copy.generalApprove, copy.generalVerify];
    return {
      title: `${action.checkId} · ${title}`,
      why: action.proof ? `${copy.proof} : ${action.proof.value}` : copy.noProof,
      steps, verify: copy.generalVerify,
    };
  }
  if (action.pillar === "geo" && action.checkId) {
    const info = explainRecommendation({ checkId: action.checkId, status: "fail", priority: action.priority, points: action.points || 0 }, lang);
    return { title: info.title, why: info.effect, steps: [info.steps, UI[lang].generalApprove, UI[lang].generalVerify], verify: UI[lang].generalVerify };
  }
  const values = GUIDES[action.code]?.[lang];
  if (!values) return null;
  return { title: values[0], why: values[1], steps: values.slice(2, 5), verify: values[5] };
}
function pillLabel(pillar, lang, copy) {
  if (pillar.id === "geo") return `${pillar.observedChecks ?? "—"} ${copy.v2Checks}`;
  if (pillar.id === "seo") return `${pillar.observedChecks ?? "—"} ${copy.checks}`;
  if (pillar.id === "social") return `${pillar.observedCount ?? "—"} ${copy.profiles}`;
  return copy.notMeasured;
}
function pillarCard(pillar, lang, copy) {
  const item = PILLARS.find(p => p.id === pillar.id);
  if (!item) return null;
  const card = el("article", `report360-pillar report360-pillar-${pillar.id}`);
  const head = el("div", "report360-pillar-head");
  const glyph = span("report360-glyph", item.symbol); glyph.setAttribute("aria-hidden", "true");
  head.append(glyph, el("h3", "", item[lang])); card.append(head);
  card.append(el("strong", "report360-pillar-value", pillLabel(pillar, lang, copy)));
  const stats = pillar.id === "seo" && seoCompletion(pillar);
  if (stats) {
    const value = stats.percent;
    const bar = el("div", "report360-bar"); bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", "100"); bar.setAttribute("aria-valuenow", String(Math.round(value)));
    bar.setAttribute("aria-label", `${pillar.observedChecks - pillar.needsAttention} / ${pillar.observedChecks} ${copy.measured.toLowerCase()}`);
    const fill = el("span"); fill.style.width = `${value}%`; bar.append(fill); card.append(bar);
  } else card.append(el("div", "report360-bar report360-bar-unknown", "··········"));
  const coverage = pillar.coverage === "measured" ? copy.measured : pillar.coverage === "partial" ? copy.partial : copy.unknown;
  const note = copy[`${pillar.id}Note`];
  card.append(span(`report360-coverage report360-coverage-${pillar.coverage}`, coverage), el("p", "", note));
  if (pillar.id === "seo" || pillar.id === "geo") card.append(el("p", "report360-fact", `${pillar.needsAttention ?? "—"} ${copy.attention}`));
  card.append(pillarLink(item, lang, copy));
  return card;
}
function pillarLink(pillar, lang, copy) {
  const link = el("a", "report360-workspace", `${copy.connectionOpen} ↗`);
  link.href = `/console/?lang=${lang}#${pillar.fragment}`;
  link.setAttribute("aria-label", `${copy.connectionOpen} · ${pillar[lang]}`);
  return link;
}
function actionCard(action, lang, copy, idx) {
  const info = guide(action, lang);
  if (!info) return null;
  const card = el("article", `report360-action report360-action-${action.pillar}`);
  card.dataset.pillar = action.pillar;
  const header = el("div", "report360-action-header");
  const number = span("report360-action-number", String(idx + 1).padStart(2, "0"));
  const heading = el("div", "report360-action-heading");
  heading.append(el("p", "report360-action-category", `${labelFor(action.pillar, lang)} · ${action.kind === "observed_fix" ? copy.observed : copy.conditional}`), el("h3", "", info.title));
  header.append(number, heading); card.append(header);
  const tags = el("div", "report360-tags");
  tags.append(span(`report360-chip report360-priority-${action.priority}`, `${copy.priority} : ${copy[action.priority]}`));
  tags.append(span("report360-chip", `${copy.effort} : ${copy[`effort${action.effort[0].toUpperCase()}${action.effort.slice(1)}`]}`));
  tags.append(span("report360-chip", `${copy.risk} : ${copy[`effort${(action.risk || "medium")[0].toUpperCase()}${(action.risk || "medium").slice(1)}`]}`));
  tags.append(span("report360-chip", `${copy.owner} : ${copy[`owner${action.owner[0].toUpperCase()}${action.owner.slice(1)}`]}`));
  card.append(tags, el("p", "report360-action-why", info.why));
  const details = el("details", "report360-detail");
  details.append(el("summary", "", copy.readDetails));
  const grid = el("div", "report360-detail-grid");
  const proof = el("div", "report360-proof");
  proof.append(el("h4", "", copy.proof));
  if (action.proof) {
    proof.append(el("p", "report360-proof-label", copy.raw));
    proof.append(el("strong", "", action.proof.label), el("code", "report360-raw", action.proof.value || "—"));
    if (action.proof.note) proof.append(el("p", "report360-proof-note", action.proof.note));
    proof.append(safeLink(action.proof.sourceUrl, copy.source, "report360-source"), el("small", "", `${copy.date} ${formatDate(action.proof.observedAt, lang)}`));
  } else proof.append(el("p", "report360-no-proof", copy.noProof));
  const tutorial = el("div", "report360-tutorial");
  tutorial.append(el("p", "report360-proof-label", copy.proposed), el("h4", "", copy.how));
  const steps = el("ol", "report360-steps"); for (const step of info.steps) steps.append(el("li", "", step));
  tutorial.append(steps, el("h4", "", copy.verify), el("p", "", info.verify));
  grid.append(proof, tutorial); details.append(grid);
  const copyButton = el("button", "report360-copy", copy.copyAction); copyButton.type = "button";
  copyButton.onclick = async () => {
    try {
      await navigator.clipboard.writeText([
        `${labelFor(action.pillar, lang)} · ${info.title}`, info.why,
        ...info.steps.map((step, i) => `${i + 1}. ${step}`), `${copy.verify}: ${info.verify}`,
        action.proof ? `${copy.proof}: ${action.proof.label}: ${action.proof.value} (${action.proof.sourceUrl}; ${action.proof.observedAt})` : copy.noProof,
      ].join("\n"));
      copyButton.textContent = copy.copiedAction;
    } catch { copyButton.textContent = copy.copyFailure; }
  };
  details.append(copyButton);
  card.append(details);
  return card;
}
function formatDate(value, lang) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
}

/** A styled illustration made only from observed HTML text, never a screenshot. */
function renderSourcePreview(report, lang, copy) {
  const model = report.sourcePreview;
  if (model?.kind !== "observed_html_reconstruction") return null;
  const section = el("section", "report360-visual"); section.id = "c-report360-visual";
  section.append(el("p", "report360-eyebrow", copy.visualLabel), el("h2", "", copy.visualTitle));
  const grid = el("div", "report360-visual-grid");
  const search = el("article", "report360-search-preview");
  search.append(el("h3", "", copy.visualSnippet));
  const browserFrame = el("div", "report360-browser-frame");
  const chrome = el("div", "report360-browser-bar");
  chrome.append(span("report360-browser-dots", "● ● ●"), span("report360-browser-url", report.sourceUrl));
  browserFrame.append(chrome);
  const snippet = el("div", "report360-search-result");
  snippet.append(el("small", "", report.sourceUrl));
  snippet.append(el("strong", "report360-search-title", model.title || copy.visualMissing));
  snippet.append(el("p", "", model.description || copy.visualMissing));
  browserFrame.append(snippet); search.append(browserFrame);
  const outline = el("article", "report360-page-outline");
  outline.append(el("h3", "", copy.visualOutline));
  const h1 = el("div", "report360-outline-h1");
  h1.append(span("report360-outline-tag", "H1"), el("strong", "", model.heading || copy.visualMissing)); outline.append(h1);
  for (const heading of (Array.isArray(model.subheadings) ? model.subheadings : []).slice(0, 4)) {
    const row = el("div", "report360-outline-h2");
    row.append(span("report360-outline-tag", "H2"), span("", heading)); outline.append(row);
  }
  grid.append(search, outline); section.append(grid);
  section.append(el("p", "report360-visual-disclaimer", copy.visualNote));
  section.append(safeLink(report.sourceUrl, copy.source, "report360-source"));
  return section;
}

function renderV2Grid(report, lang, copy) {
  const v2 = report.geoV2;
  if (!v2 || !Array.isArray(v2.controls)) return null;
  const section = el("section", "report360-v2-grid"); section.id = "c-report360-v2-grid";
  section.append(el("p", "report360-eyebrow", copy.v2Eyebrow), el("h2", "", copy.v2Grid), el("p", "report360-subtitle", copy.v2Intro));
  const measured = v2.controls.filter(c => c.status === "measured").length;
  const passed = v2.controls.filter(c => c.status === "measured" && c.outcome === "pass").length;
  const review = measured - passed;
  const unknown = v2.controls.filter(c => c.status === "unknown").length;
  const excluded = v2.controls.filter(c => c.status === "not_applicable").length;
  const summary = el("div", "report360-v2-summary");
  const overall = el("div", "report360-v2-stat report360-v2-overall");
  overall.append(renderCompletionDonut(completionStats(v2.controls), lang, { size: "lg" }), el("span", "", copy.v2Completion));
  summary.append(overall);
  for (const [value, label, key] of [[passed, copy.v2Pass, "pass"], [review, copy.v2Review, "review"], [unknown, copy.v2Unknown, "unknown"], [excluded, copy.v2Excluded, "not_applicable"]]) {
    const tile = el("div", `report360-v2-stat report360-v2-stat-${key}`);
    const swatch = span("report360-v2-swatch"); swatch.setAttribute("aria-hidden", "true");
    tile.append(swatch, el("strong", "", value), el("span", "", label)); summary.append(tile);
  }
  section.append(summary, renderScoreStatus(v2, lang, copy, { measured, excluded, unknown }));
  const buckets = el("div", "report360-v2-buckets"); buckets.setAttribute("role", "list");
  const head = el("div", "report360-v2-head"); head.setAttribute("aria-hidden", "true");
  for (const label of [copy.v2Category, copy.v2ObservedCol, copy.v2Pass, copy.v2Review, copy.v2Unknown]) head.append(span("", label));
  buckets.append(head);
  // Known categories keep their editorial order; any other key returned by the
  // API is still shown (with the fallback pictogram) instead of being dropped.
  const extraCategories = [...new Set(v2.controls.map(c => c.category))].filter(k => typeof k === "string" && k && !Object.hasOwn(V2_CATEGORY, k));
  for (const category of [...Object.keys(V2_CATEGORY), ...extraCategories]) {
    const labels = V2_CATEGORY[category] || [category, category];
    const group = v2.controls.filter(c => c.category === category);
    const stats = completionStats(group);
    const detail = el("details", "report360-v2-category"); detail.dataset.category = category;
    const summaryLine = el("summary");
    const name = span("report360-v2-category-name");
    name.append(renderCategoryIcon(category), span("", labels[lang === "fr" ? 0 : 1]));
    const progress = span("report360-v2-category-progress");
    progress.append(renderCompletionDonut(stats, lang), span("report360-v2-category-count", `${stats.observed}/${stats.total} ${lang === "fr" ? "observés" : "observed"}`));
    const results = span("report360-v2-results");
    const groupPass = group.filter(c => c.status === "measured" && c.outcome === "pass").length;
    const groupReview = group.filter(c => c.status === "measured" && c.outcome !== "pass").length;
    for (const [value, label, key] of [[groupPass, copy.v2Pass, "pass"], [groupReview, copy.v2Review, "review"], [stats.unknown, copy.v2Unknown, "unknown"]]) {
      const cell = span(`report360-v2-cell report360-v2-cell-${key}${value ? "" : " is-zero"}`);
      cell.dataset.label = label; cell.setAttribute("aria-label", `${label} : ${value}`);
      cell.append(span("report360-v2-cell-value", String(value)), span("report360-v2-cell-label", label));
      results.append(cell);
    }
    summaryLine.append(name, progress, results);
    detail.append(summaryLine);
    const list = el("ol", "report360-v2-list");
    for (const control of group) {
      const item = el("li", `report360-v2-row report360-v2-${control.status}`);
      const top = el("div", "report360-v2-row-head");
      top.append(span("report360-v2-code", control.controlId), el("strong", "", v2Title(control.controlId, control.title, lang)));
      const status = control.status === "measured"
        ? control.outcome === "review" ? (lang === "fr" ? "À examiner · observé" : "Review · observed")
          : (lang === "fr" ? "Satisfait · observé" : "Pass · observed")
        : control.status === "not_applicable" ? copy.v2Excluded : copy.v2Unknown;
      top.append(span("report360-v2-tag", status)); item.append(top);
      if (control.status === "measured" && control.proof) {
        item.append(el("p", "report360-v2-extract", control.proof.value));
        item.append(safeLink(control.proof.url, copy.source, "report360-source"));
      } else if (control.status === "unknown") {
        item.append(el("p", "report360-v2-extract", lang === "fr" ? "Preuve complémentaire requise ; aucune conclusion sur la conformité." : "Additional evidence required; compliance cannot yet be determined."));
      } else if (control.reason) item.append(el("p", "report360-v2-extract", control.reason));
      list.append(item);
    }
    detail.setAttribute("role", "listitem");
    detail.append(list); buckets.append(detail);
  }
  section.append(buckets);
  if (v2.gridVersion) section.append(el("p", "report360-v2-method", `${copy.v2Method} ${v2.gridVersion}`));
  return section;
}

/** Plain-language status of the score out of 100 (withheld from public reads by design). */
function renderScoreStatus(v2, lang, copy, { measured, excluded, unknown }) {
  const box = el("div", `report360-v2-score report360-v2-score-${v2.status === "failed" ? "failed" : v2.status === "complete" ? "complete" : "incomplete"}`);
  box.setAttribute("role", "note");
  if (v2.status === "failed") {
    box.append(el("strong", "", copy.v2ScoreFailedTitle), el("p", "", copy.v2ScoreFailed));
    return box;
  }
  if (v2.status === "complete" || unknown === 0) {
    box.append(el("strong", "", copy.v2ScoreDoneTitle), el("p", "", copy.v2ScoreDone));
  } else {
    box.append(el("strong", "", copy.v2ScoreTitle), el("p", "", copy.v2ScoreWhy(measured + excluded, unknown)));
    const missing = el("ul", "report360-v2-missing");
    const keys = [...Object.keys(V2_CATEGORY), ...new Set(v2.controls.map(c => c.category).filter(k => typeof k === "string" && !Object.hasOwn(V2_CATEGORY, k)))];
    for (const key of keys) {
      const count = v2.controls.filter(c => c.category === key && c.status === "unknown").length;
      if (!count) continue;
      const item = el("li");
      item.append(renderCategoryIcon(key), span("", `${(V2_CATEGORY[key] || [key, key])[lang === "fr" ? 0 : 1]} (${count})`));
      missing.append(item);
    }
    box.append(el("p", "report360-v2-missing-title", copy.v2ScoreMissing), missing, el("p", "", copy.v2ScoreHow));
  }
  const cta = el("a", "report360-workspace", copy.v2ScoreCta); cta.href = "#c-login-form"; box.append(cta);
  return box;
}

function renderConnections(lang, copy) {
  const section = el("section", "report360-connections");
  section.append(el("p", "report360-eyebrow", copy.next), el("h2", "", copy.connectionsTitle), el("p", "report360-subtitle", copy.connectionsIntro));
  const items = [
    ["ai", copy.connectionAi, copy.connectionAiNote],
    ["crm", copy.connectionCrm, copy.connectionCrmNote],
    ["social", copy.connectionSocial, copy.connectionSocialNote],
  ];
  const grid = el("div", "report360-connection-grid");
  for (const [id, label, note] of items) {
    const card = el("article", `report360-connection report360-connection-${id}`);
    const pillar = PILLARS.find(p => p.id === id);
    card.append(span("report360-glyph", pillar?.symbol || "↗"), el("h3", "", label), el("p", "", note));
    card.append(pillarLink(pillar, lang, copy)); grid.append(card);
  }
  section.append(grid); return section;
}

// One pair of handlers per page. A second audit replaces the report in the DOM.
const printWindows = new WeakSet();
function prepareBrowserPrint() {
  if (printWindows.has(window)) return;
  printWindows.add(window);
  let restore;
  window.addEventListener("beforeprint", () => {
    const report = document.getElementById("c-free-report360");
    if (restore || !report || report.closest("[hidden]")) return;
    const originalTitle = document.title;
    const collapsed = [...report.querySelectorAll("details:not([open])")];
    collapsed.forEach(details => { details.open = true; });
    document.title = report.dataset.printTitle;
    restore = () => {
      collapsed.forEach(details => { details.open = false; });
      document.title = originalTitle;
    };
  });
  window.addEventListener("afterprint", () => { restore?.(); restore = null; });
}

function renderChannelGantt(report, lang) {
  const fr = lang === "fr", copy = UI[lang];
  const section = el("section", "report360-gantt");
  const heading = el("h2", "", fr ? "Gantt par canal" : "Channel Gantt chart");
  const note = el("p", "", fr
    ? "Quatre semaines à compter du lancement. Le pilote et le responsable de validation sont proposés pour chaque action."
    : "Four weeks from kickoff. Each action has a proposed lead and reviewer.");
  const scroll = el("div", "report360-gantt-scroll");
  const table = el("table");
  const header = el("tr");
  const weeks = [1, 2, 3, 4];
  for (const label of ["Action", fr ? "Pilote / validation" : "Lead / approval", ...weeks.map(w => (fr ? "S" : "W") + w)]) {
    const th = el("th", "", label); th.scope = "col"; header.append(th);
  }
  const head = el("thead"); head.append(header); table.append(head);
  const actions = rankedActions(report.actions).map(action => ({
    ...action, channel: action.pillar,
    title: guide(action, lang)?.title || action.title || action.checkId || action.id,
    owner: copy[`owner${action.owner[0].toUpperCase()}${action.owner.slice(1)}`],
    conditional: action.kind !== "observed_fix",
  }));
  if (!actions.length) section.append(heading, note, el("p", "", fr ? "Aucune action issue de cet audit." : "This audit contains no actions."));
  else section.append(heading, note);
  for (const { channel, rows } of channelPlanGroups(actions, lang)) {
    const body = el("tbody"); body.dataset.channel = channel;
    const channelRow = el("tr");
    const label = el("th", "report360-channel-label", channel === "sms" ? "SMS" : labelFor(channel, lang));
    label.scope = "rowgroup"; label.colSpan = 6; channelRow.append(label); body.append(channelRow);
    for (const action of rows) {
      const row = el("tr");
      const name = el("th", "", action.title); name.scope = "row";
      if (action.conditional) name.append(el("small", "", copy.conditional));
      const people = el("td", "", action.owner);
      people.append(el("small", "", reviewers[channel][lang]));
      row.append(name, people);
      const [start, end] = proposedWindow(action);
      for (const week of weeks) {
        const scheduled = week >= start && week <= end;
        const cell = el("td", scheduled ? "report360-week planned" : "report360-week", scheduled ? "●" : "–");
        cell.setAttribute("aria-label", scheduled ? (fr ? "Prévu" : "Scheduled") : (fr ? "Libre" : "Unscheduled"));
        row.append(cell);
      }
      body.append(row);
    }
    table.append(body);
  }
  scroll.append(table); section.append(scroll);
  return section;
}

/** Renders the approved overview, action list and proof-backed tutorial. */
export function renderFreeReport360(report, language = "fr", { invitationId = null } = {}) {
  if (report?.schemaVersion !== 1 || !Array.isArray(report.pillars) || !Array.isArray(report.actions)) return null;
  const lang = language === "en" ? "en" : "fr", copy = UI[lang];
  const section = el("section", "free-report360"); section.id = "c-free-report360";
  const source = normalisePublicUrl(report.sourceUrl);
  const host = source ? new URL(source).hostname : "site";
  const run = new Date(report.observedAt);
  const stamp = Number.isFinite(run.getTime()) ? run.toISOString().slice(0, 10) : "";
  section.dataset.printTitle = ["gtm-growth", host, stamp, "360", lang].filter(Boolean).join("-");
  prepareBrowserPrint();
  const lead = el("header", "report360-lead");
  const brand = el("div", "report360-brand");
  const logo = el("img"); logo.src = "/assets/logo-128.png"; logo.alt = ""; logo.width = 42; logo.height = 42;
  brand.append(logo, el("strong", "", "GTM Growth")); lead.append(brand);
  lead.append(el("p", "report360-eyebrow", copy.eyebrow), el("h2", "", copy.title), el("p", "report360-subtitle", copy.subtitle));
  const meta = el("div", "report360-meta");
  const date = el("time", "", (lang === "fr" ? "Audit exécuté le " : "Audit run on ") + formatDate(report.observedAt, lang));
  date.dateTime = report.observedAt;
  meta.append(date, el("span", "", copy.scope));
  meta.append(safeLink(report.sourceUrl, report.sourceUrl, "report360-source")); lead.append(meta); section.append(lead);

  const pillars = el("div", "report360-pillars");
  for (const p of PILLARS) { const model = report.pillars.find(item => item.id === p.id); if (model) { const card = pillarCard(model, lang, copy); if (card) pillars.append(card); } }
  section.append(pillars);
  const preview = renderSourcePreview(report, lang, copy);
  if (preview) section.append(preview);
  const v2Grid = renderV2Grid(report, lang, copy);
  if (v2Grid) section.append(v2Grid);
  const observed = rankedActions(report.actions.filter(a => a.kind === "observed_fix"));
  const highlights = observed.length ? observed.slice(0, 3) : report.actions.slice(0, 3);
  const highlightBox = el("div", "report360-highlights");
  highlightBox.append(el("h3", "", copy.top));
  const highlightList = el("ol", "report360-highlight-list");
  for (const a of highlights) { const info = guide(a, lang); if (info) highlightList.append(el("li", "", `${labelFor(a.pillar, lang)} · ${info.title}`)); }
  highlightBox.append(highlightList); section.append(highlightBox);

  section.append(renderActionPlan(report, lang), renderConnections(lang, copy));

  const footer = el("footer", "report360-footer");
  const download = el("a", "report360-print", lang === "fr" ? "Télécharger le rapport PDF" : "Download the PDF report");
  download.href = invitationId ? `/api/report-access/download?id=${encodeURIComponent(invitationId)}&format=pdf` : "#report-invitation";
  footer.append(download);
  lead.append(download.cloneNode(true));
  const printHelp = el("p", "report360-print-help", invitationId
    ? (lang === "fr" ? "Pour imprimer le dossier complet, ouvrez la version PDF depuis votre rapport." : "To print the full report, open the print-ready PDF from your report page.")
    : (lang === "fr" ? "Pour obtenir le dossier PDF et son plan d’action en Markdown, choisissez « Télécharger le rapport PDF » et confirmez votre adresse e-mail." : "To get the PDF and Markdown action plan, choose “Download the PDF report” and verify your email address."));
  lead.append(printHelp);
  const cta = el("a", "report360-workspace", copy.signIn); cta.href = "#c-login-form"; footer.append(cta);
  footer.append(el("p", "report360-warning", copy.approve), el("p", "report360-method", `${copy.method} : ${report.method} · ${copy.disclaimer}`));
  section.append(footer, renderChannelGantt(report, lang));
  return section;
}

export function renderActionPlan(report, lang, onChoose) {
  const copy = UI[lang],
    fr = lang === "fr";
  const plan = el("section", "report360-plan");
  plan.id = "c-report360-plan";
  plan.append(
    el("p", "report360-eyebrow", copy.planEyebrow),
    el("h2", "", copy.planTitle),
    el("p", "report360-subtitle", copy.planIntro),
  );
  const controls = el("div", "report360-controls"),
    cards = el("div", "report360-actions");
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", copy.planTitle);
  const sorted = rankedActions(report.actions);
  const question = el("input");
  question.type = "search";
  question.maxLength = 400;
  const ask = el(
    "label",
    "plan-question",
    fr ? "Quelle correction cherchez-vous ?" : "Which fix are you looking for?",
  );
  question.placeholder = fr ? "Ex. Quels robots sont bloqués ?" : "E.g. Which crawlers are blocked?";
  ask.append(question);
  plan.append(
    ask,
    el(
      "p",
      "",
      fr
        ? "Recherche dans les constats et les consignes de cette page. Aucune requête IA."
        : "Search this page’s findings and instructions. No AI requests.",
    ),
  );
  plan.append(controls, cards);
  for (const [index, action] of sorted.entries()) {
    const card = actionCard(action, lang, copy, index);
    if (!card) continue;
    Object.assign(card.dataset, {
      channel: action.pillar,
      priority: copy[action.priority],
      status: action.kind === "observed_fix" ? copy.observed : copy.conditional,
      type: planType(action, lang),
      action: action.id,
    });
    const review = el(
      "p",
      "",
      (fr ? "Validation proposée · " : "Suggested reviewer · ") + reviewers[action.pillar][lang],
    );
    card.append(review, schedule(action, lang));
    if (action.kind === "observed_fix") {
      if (onChoose) {
        const button = el("button", "plan-copy", fr ? "Suivre cette correction" : "Track this fix");
        button.type = "button";
        button.onclick = () => onChoose(action, question.value);
        card.append(button);
      } else {
        const link = el("a", "report360-workspace", fr ? "Suivre dans la console" : "Track in workspace");
        link.href = "/console/?lang=" + lang + "#apply_mode/plan";
        link.onclick = () => {
          try {
            sessionStorage.setItem("gtm-plan-page", JSON.stringify({ url: report.sourceUrl, action: action.id }));
          } catch {}
        };
        card.append(link);
      }
    }
    cards.append(card);
  }
  const filter = enhancePlan(plan, [...cards.children], lang, false, question);
  function filterBy(selected) {
    for (const button of controls.children)
      button.setAttribute("aria-pressed", String(button.dataset.pillar === selected));
    filter(selected === "all" ? "" : selected);
  }
  for (const id of ["all", ...PILLARS.map((p) => p.id)]) {
    const button = el("button", "report360-filter", id === "all" ? copy.all : labelFor(id, lang));
    button.type = "button";
    button.dataset.pillar = id;
    button.onclick = () => filterBy(id);
    controls.append(button);
  }
  filterBy("all");
  const sms = smsOption(fr);
  const note = el("p", "plan-sms", sms.title + " · " + sms.owner + " / " + reviewers.sms[lang] + " ");
  note.append(schedule(sms, lang));
  plan.append(note);
  const sources = new Map();
  for (const check of report.geoV2?.controls ?? []) {
    const url = check.proof?.url;
    if (!url || check.status !== "measured") continue;
    const ids = sources.get(url) ?? [];
    ids.push(check.controlId);
    sources.set(url, ids);
  }
  if (sources.size) {
    const details = el("details", "plan-sources");
    details.append(
      el("summary", "", (fr ? "Sources des contrôles GEO" : "GEO evidence sources") + " · " + sources.size),
    );
    details.append(
      el(
        "p",
        "",
        formatDate(report.observedAt, lang) +
          " · " +
          (fr
            ? "Une ligne par URL de preuve. Les citations des moteurs se consultent dans les réponses IA datées."
            : "One row per evidence URL. See dated AI answers for engine citations."),
      ),
    );
    for (const [url, ids] of sources) {
      const row = el("p", "", ids.join(", ") + " · ");
      row.append(safeLink(url, url));
      details.append(row);
    }
    const link = el("a", "", fr ? "Consulter les réponses IA" : "View AI answers");
    link.href = "/console/?lang=" + lang + "#ai_visibility";
    details.append(link);
    plan.append(details);
  }
  return plan;
}
