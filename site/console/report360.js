import { channelPlanGroups, proposedWindow, rankedActions, reviewers, smsOption } from "./action-plan.js";
import { enhancePlan, planType, schedule } from "../plan-controls.js";
import { GUIDES } from "./report-guides.js";
/** Five-pillar public report. All target-originated text is inserted as textContent. */
import { explainRecommendation, normalisePublicUrl } from "./public-read-model.js";
import { renderCategoryIcon } from "./completion-donut.js";
import { reportDate as formatDate } from "./report-locale.js";
import { geoCheckTitle } from "../geo-check-titles.js";

import { decisionBrief, controlStats, impactLabel, actionDates, controlExplanation } from "./report-decision.js";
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
    planIntro: "Filtrez par levier. Les constats sont regroupés en chantiers ; chaque carte distingue un constat démontré d'une prochaine étape qui nécessite vos données.",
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
    v2Checks: "contrôles observés / 42", v2Grid: "Visibilité IA de la page · détail des contrôles", v2Eyebrow: "VISIBILITÉ IA (GEO)",
    v2Intro: "Chaque contrôle est soit observé (conforme ou à corriger), soit à vérifier faute de preuve, soit non applicable avec justification. Un contrôle à vérifier ne compte jamais comme un échec.",
    v2ScopeNote: "Périmètre de cette lecture publique : les 42 contrôles ci-dessous. La citabilité du contenu, les risques de contenu et la préparation par moteur se mesurent avec les données autorisées de votre espace.",
    v2Compliance: "Conformité des observés",
    v2Measured: "Observé", v2Unknown: "À vérifier", v2Excluded: "Non applicable", v2Status: "Statut", v2Pass: "Conformes", v2Review: "À corriger", v2Category: "Catégorie", v2ObservedCol: "Contrôles observés",
    v2Summary: "Contrôles de visibilité IA", v2Completion: "Contrôles observés", v2Method: "Référentiel de contrôle GEO",
    v2ScoreTitle: "Note de visibilité IA sur 100 : pas encore calculée", v2ScoreDoneTitle: "Les 42 contrôles sont faits", v2ScoreFailedTitle: "Analyse incomplète : aucune note calculée",
    v2ScoreWhy: (done, todo, total) => `Contrôles résolus dans cette lecture : ${done}/${total}. En attente de preuve : ${todo}.`,
    v2ScoreMissing: "Restent à vérifier :", v2ScoreHow: "Recueillez les preuves manquantes dans votre espace. Certains contrôles demandent un rendu de la page ou des sources indépendantes.",
    v2ScoreDone: "La note sur 100 s’affiche dans votre espace, une fois que vous avez confirmé être propriétaire du site. Elle n’apparaît jamais dans un rapport public sans votre accord.",
    v2ScoreFailed: "La page n’a pas pu être lue entièrement. Relancez l’analyse ; aucune note n’est calculée sur des preuves partielles.", v2ScoreCta: "Compléter l’analyse dans mon espace",
    visualTitle: "La page, illustrée à partir des éléments lus", visualLabel: "APERÇU RECONSTITUÉ · PAS UNE CAPTURE D'ÉCRAN",
    visualNote: "Titre, description et titres de section proviennent de la réponse HTML. La mise en page d'origine n'a pas été capturée. Pour une capture authentique, vérifiez la propriété du domaine et autorisez un rendu isolé.",
    visualSnippet: "Aperçu du résultat de recherche", visualOutline: "Titres observés sur la page", visualMissing: "Non trouvé dans le HTML",
    visualCounts: (h2, h3) => `Arborescence observée : ${h2} section${h2 > 1 ? "s" : ""} H2 · ${h3} sous-section${h3 > 1 ? "s" : ""} H3`,
    connectionsTitle: "Compléter les mesures dans votre espace sécurisé", connectionsIntro: "Ces données ne sont pas déductibles d'une lecture publique. Activez uniquement les sources qui vous appartiennent.",
    connectionOpen: "Ouvrir le module", connectionAi: "Réponses réelles des moteurs IA", connectionCrm: "Conversions et parcours CRM", connectionSocial: "Réseaux sociaux et liens entrants",
    connectionAiNote: "Compte API autorisé ou import de réponses horodatées. Une requête moteur peut être facturée ; validation requise.",
    connectionCrmNote: "Événements GA4/CRM et identités explicites, avec accès cloisonné par client et consentement.",
    connectionSocialNote: "Profils déclarés, analytics autorisées et sources de liens entrants indépendantes à fournir ou connecter.",
    connectionAiUnlocks: "Débloque : réponses réelles des moteurs, citations observées, part de voix.",
    connectionCrmUnlocks: "Débloque : conversions GA4/CRM, parcours clients, attribution.",
    connectionSocialUnlocks: "Débloque : liens entrants, engagement, signaux de provenance.",
    summaryEyebrow: "SYNTHÈSE", summaryTitle: "L'essentiel en une page",
    summaryProgress: (done, passed, review, todo) => `${done} contrôles sur 42 prouvés · ${passed} conformes · ${review} à corriger · ${todo} en attente de preuve`,
    summaryScore: "Aucune note sur 100 n'est affichée tant que tous les contrôles ne sont pas faits.",
    tocTitle: "Sommaire", tocVisual: "La page, illustrée", tocV2: "Visibilité IA · 42 contrôles", tocPlan: "Plan d'action par chantier", tocNext: "Pour compléter la mesure",
    nextStepsTitle: "Prochaines étapes",
    nextSteps: [
      "Prouvez que vous êtes propriétaire du domaine : cela débloque les contrôles en attente de preuve, la note sur 100 et une capture authentique de la page.",
      "Ouvrez uniquement les sources qui vous appartiennent : Search Console, moteur IA, GA4/CRM, réseaux sociaux.",
      "Relancez la même lecture sur la même URL : la comparaison conserve la date et la méthode, sans avant/après inventé.",
    ],
    printFooter: "GTM Growth · gtm.kayroslab.com",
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
    planIntro: "Filter by channel. Findings are grouped into workstreams; every card distinguishes a proven observation from a next step requiring your own data.",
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
    v2Checks: "observed / 42 controls", v2Grid: "AI visibility of this page · check details", v2Eyebrow: "AI VISIBILITY (GEO)",
    v2Intro: "Every check is either observed (passed or to fix), still to verify for lack of proof, or not applicable with a reason. A check still to verify never counts as a failure.",
    v2ScopeNote: "Scope of this public read: the 42 controls below. Content citability, content risks and per-engine readiness are measured with the authorised data of your workspace.",
    v2Compliance: "Compliance among observed",
    v2Measured: "Observed", v2Unknown: "To verify", v2Excluded: "Not applicable", v2Status: "Status", v2Pass: "Passed", v2Review: "To fix", v2Category: "Category", v2ObservedCol: "Checks observed",
    v2Summary: "AI visibility checks", v2Completion: "Checks observed", v2Method: "GEO check framework",
    v2ScoreTitle: "AI visibility score out of 100: not calculated yet", v2ScoreDoneTitle: "All 42 checks are done", v2ScoreFailedTitle: "Incomplete analysis: no score calculated",
    v2ScoreWhy: (done, todo, total) => `Checks resolved in this read: ${done}/${total}. Awaiting evidence: ${todo}.`,
    v2ScoreMissing: "Still to verify:", v2ScoreHow: "Collect the missing evidence in your workspace. Some checks require a rendered page or independent sources.",
    v2ScoreDone: "The score out of 100 appears in your workspace once you confirm you own the site. It is never shown in a public report without your consent.",
    v2ScoreFailed: "The page could not be read completely. Run the analysis again; no score is calculated from partial evidence.", v2ScoreCta: "Complete the analysis in my workspace",
    visualTitle: "Your page, illustrated using observed HTML", visualLabel: "RECONSTRUCTED PREVIEW · NOT A SCREENSHOT",
    visualNote: "The title, description and headings come from the HTML response. The original visual layout was not captured. Verify domain ownership and authorise isolated rendering for an authentic screenshot.",
    visualSnippet: "Search-result preview", visualOutline: "Headings observed on the page", visualMissing: "Not found in HTML",
    visualCounts: (h2, h3) => `Observed outline: ${h2} H2 section${h2 === 1 ? "" : "s"} · ${h3} H3 subsection${h3 === 1 ? "" : "s"}`,
    connectionsTitle: "Complete measurement in your secure workspace", connectionsIntro: "These sources cannot be inferred from a public page. Activate only sources you own or are authorised to access.",
    connectionOpen: "Open module", connectionAi: "Real AI-engine answers", connectionCrm: "CRM conversions and journeys", connectionSocial: "Social networks and inbound links",
    connectionAiNote: "Authorised API account or dated answer import. A model request may incur costs and requires confirmation.",
    connectionCrmNote: "GA4/CRM events and explicitly linked identities, with tenant isolation and consent.",
    connectionSocialNote: "Declared profiles, authorised analytics and independent inbound-link sources to supply or connect.",
    connectionAiUnlocks: "Unlocks: real engine answers, observed citations, share of voice.",
    connectionCrmUnlocks: "Unlocks: GA4/CRM conversions, customer journeys, attribution.",
    connectionSocialUnlocks: "Unlocks: inbound links, engagement, referral signals.",
    summaryEyebrow: "EXECUTIVE SUMMARY", summaryTitle: "The essentials on one page",
    summaryProgress: (done, passed, review, todo) => `${done} of 42 controls proven · ${passed} passed · ${review} to fix · ${todo} awaiting evidence`,
    summaryScore: "No score out of 100 is shown until every check is done.",
    tocTitle: "Contents", tocVisual: "The page, illustrated", tocV2: "AI visibility · 42 checks", tocPlan: "Action plan by workstream", tocNext: "To complete the measurement",
    nextStepsTitle: "Next steps",
    nextSteps: [
      "Prove you own the domain: this unlocks the checks awaiting evidence, the score out of 100 and an authentic page capture.",
      "Open only the sources you own: Search Console, AI engine, GA4/CRM, social networks.",
      "Run the same read on the same URL again: the comparison keeps the date and the method, with no invented before/after.",
    ],
    printFooter: "GTM Growth · gtm.kayroslab.com",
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
function actionCard(report, action, lang, copy, idx) {
  const info = guide(action, lang);
  if (!info) return null;
  const card = el("article", `report360-action report360-action-${action.pillar}`);
  card.dataset.pillar = action.pillar; card.id = "fix-" + action.id;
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
  card.append(tags);
  if (action.kind === "observed_fix") {
    const impact = impactLabel(report, action, lang);
    if (impact) card.append(el("p", "report360-action-impact", impact));
  }
  const tentativeDate = actionDates(report, action, lang);
  if (tentativeDate) card.append(el("p", "report360-action-date", (lang === "fr" ? "Période proposée · " : "Proposed dates · ") + tentativeDate));
  const details = el("details", "report360-detail");
  details.append(el("summary", "", copy.readDetails));
  const grid = el("div", "report360-detail-grid");
  const proof = el("div", "report360-proof");
  proof.append(el("h4", "", copy.proof));
  if (action.proof) {
    proof.append(el("p", "report360-proof-label", copy.raw));
    proof.append(el("strong", "", action.proof.label), el("code", "report360-raw", action.proof.value || "—"));
    const control = report.geoV2?.controls?.find(row => row.controlId === action.checkId);
    const reason = control && controlExplanation(control, lang);
    if (reason) proof.append(el("p", "report360-control-reason", reason));
    if (action.proof.note) proof.append(el("p", "report360-proof-note", action.proof.note));
    proof.append(safeLink(action.proof.sourceUrl, copy.source, "report360-source"), el("small", "", `${copy.date} ${formatDate(action.proof.observedAt, lang)}`));
  }
  const tutorial = el("div", "report360-tutorial");
  tutorial.append(el("p", "report360-proof-label", copy.proposed), el("h4", "", copy.how));
  const steps = el("ol", "report360-steps"); for (const step of info.steps) steps.append(el("li", "", step));
  tutorial.append(steps, el("h4", "", copy.verify), el("p", "", info.verify));
  if (action.proof) grid.append(proof);
  grid.append(tutorial); details.append(grid);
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
  if (Number.isInteger(model.h2Count) && Number.isInteger(model.h3Count))
    outline.append(el("p", "report360-heading-counts", `H2 · ${model.h2Count}   |   H3 · ${model.h3Count}`));
  grid.append(search, outline); section.append(grid);
  section.append(el("p", "report360-visual-disclaimer", copy.visualNote));
  section.append(safeLink(report.sourceUrl, copy.source, "report360-source"));
  return section;
}

function categoryGauge(label, percent, fraction, key, lang) {
  const box = span(`report360-gauge report360-gauge-${key}`);
  const value = percent === null ? (lang === "fr" ? "Indisponible" : "Unavailable") : percent + (lang === "fr" ? " %" : "%");
  box.append(span("report360-gauge-label", label), el("strong", "", `${fraction} · ${value}`));
  const meter = el("progress");
  meter.max = 100; meter.value = percent ?? 0;
  meter.setAttribute("aria-label", `${label} · ${value} · ${fraction}`);
  if (percent !== null) box.append(meter);
  return box;
}

function renderV2Grid(report, lang, copy, workspaceHref) {
  const v2 = report.geoV2;
  if (!v2 || !Array.isArray(v2.controls)) return null;
  const section = el("section", "report360-v2-grid"); section.id = "c-report360-v2-grid";
  section.append(el("p", "report360-eyebrow", copy.v2Eyebrow), el("h2", "", copy.v2Grid), el("p", "report360-subtitle", copy.v2Intro));
  const { proved: measured, pending: unknown, na: excluded } = controlStats(v2.controls);
  section.append(renderScoreStatus(v2, lang, copy, { measured, excluded, unknown }, workspaceHref));
  const buckets = el("div", "report360-v2-buckets"); buckets.setAttribute("role", "list");
  const head = el("div", "report360-v2-head"); head.setAttribute("aria-hidden", "true");
  for (const label of [copy.v2Category, lang === "fr" ? "Couverture / conformité" : "Coverage / compliance", copy.v2Pass, copy.v2Review, copy.v2Unknown]) head.append(span("", label));
  buckets.append(head);
  // Known categories keep their editorial order; any other key returned by the
  // API is still shown (with the fallback pictogram) instead of being dropped.
  const extraCategories = [...new Set(v2.controls.map(c => c.category))].filter(k => typeof k === "string" && k && !Object.hasOwn(V2_CATEGORY, k));
  for (const category of [...Object.keys(V2_CATEGORY), ...extraCategories]) {
    const labels = V2_CATEGORY[category] || [category, category];
    const group = v2.controls.filter(c => c.category === category);
    const rates = controlStats(group);
    const detail = el("details", "report360-v2-category"); detail.dataset.category = category;
    const summaryLine = el("summary");
    const name = span("report360-v2-category-name");
    name.append(renderCategoryIcon(category), span("", labels[lang === "fr" ? 0 : 1]));
    const progress = span("report360-v2-category-progress");
    progress.append(
      categoryGauge(lang === "fr" ? "Couverture" : "Coverage", rates.coverage, `${rates.proved}/${rates.total}`, "coverage", lang),
      categoryGauge(lang === "fr" ? "Conformité" : "Compliance", rates.compliance, `${rates.passed}/${rates.proved}`, "compliance", lang)
    );
    const count = span("report360-v2-category-count", `${rates.proved}/${rates.total} ${lang === "fr" ? "observés" : "observed"}`);
    count.classList.add("report360-sr"); progress.append(count);
    const results = span("report360-v2-results");
    const groupPass = rates.passed, groupReview = rates.review;
    if (rates.na) name.append(span("report360-gauge-label", rates.na + " " + copy.v2Excluded));
    for (const [value, label, key] of [[groupPass, copy.v2Pass, "pass"], [groupReview, copy.v2Review, "review"], [rates.pending, copy.v2Unknown, "unknown"]]) {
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
      const status = control.status === "measured" && control.outcome === "review"
        ? (lang === "fr" ? "À examiner · observé" : "Review · observed")
        : control.status === "measured" && control.outcome === "pass" ? (lang === "fr" ? "Satisfait · observé" : "Pass · observed")
        : control.status === "not_applicable" ? copy.v2Excluded : copy.v2Unknown;
      top.append(span("report360-v2-tag", status)); item.append(top);
      if (control.status === "measured" && control.proof) {
        item.append(el("p", "report360-v2-extract", control.proof.value));
        item.append(safeLink(control.proof.url, copy.source, "report360-source"));
      }
      const reason = controlExplanation(control, lang) || (control.status !== "measured" ? control.reason : "");
      if (reason && reason !== control.proof?.value) item.append(el("p", "report360-v2-reason", reason));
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
function renderScoreStatus(v2, lang, copy, { measured, excluded, unknown }, workspaceHref) {
  const box = el("div", `report360-v2-score report360-v2-score-${v2.status === "failed" ? "failed" : v2.controls.length === 42 && unknown === 0 ? "complete" : "incomplete"}`);
  box.setAttribute("role", "note");
  if (v2.status === "failed") {
    box.append(el("strong", "", copy.v2ScoreFailedTitle), el("p", "", copy.v2ScoreFailed));
    return box;
  }
  if (v2.controls.length === 42 && unknown === 0) {
    box.append(el("strong", "", copy.v2ScoreDoneTitle), el("p", "", copy.v2ScoreDone));
  } else {
    box.append(el("strong", "", copy.v2ScoreTitle), el("p", "", copy.v2ScoreWhy(measured + excluded, unknown, v2.controls.length)));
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
  const cta = el("a", "report360-workspace", copy.v2ScoreCta); cta.href = workspaceHref; box.append(cta);
  return box;
}

function renderConnections(report, lang, copy) {
  const section = el("section", "report360-connections"); section.id = "c-report360-connections";
  section.append(el("p", "report360-eyebrow", copy.next), el("h2", "", copy.connectionsTitle), el("p", "report360-subtitle", copy.connectionsIntro));
  const items = [
    ["ai", copy.connectionAi, copy.connectionAiNote, copy.connectionAiUnlocks],
    ["crm", copy.connectionCrm, copy.connectionCrmNote, copy.connectionCrmUnlocks],
    ["social", copy.connectionSocial, copy.connectionSocialNote, copy.connectionSocialUnlocks],
  ];
  const grid = el("div", "report360-connection-grid");
  for (const [id, label, note, unlocks] of items) {
    const card = el("article", `report360-connection report360-connection-${id}`);
    const pillar = PILLARS.find(p => p.id === id);
    card.append(span("report360-glyph", pillar?.symbol || "↗"), el("h3", "", label), el("p", "", note));
    card.append(el("p", "report360-connection-unlocks", unlocks));
    card.append(pillarLink(pillar, lang, copy)); grid.append(card);
  }
  section.append(grid);
  // Dated next steps: what opening each access actually unlocks, in order.
  const nextSteps = el("div", "report360-next-steps");
  nextSteps.append(el("h3", "", copy.nextStepsTitle));
  const list = el("ol", "report360-next-steps-list");
  for (const step of copy.nextSteps) list.append(el("li", "", step));
  nextSteps.append(list);
  section.append(nextSteps);
  return section;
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
    const filtered = [...report.querySelectorAll(".report360-action[hidden]")];
    filtered.forEach(action => { action.hidden = false; });
    const collapsed = [...report.querySelectorAll("details:not([open])")];
    collapsed.forEach(details => { details.open = true; });
    document.title = report.dataset.printTitle;
    document.documentElement.style.setProperty("--report-footer", JSON.stringify(report.dataset.printFooter));
    document.body.classList.add("printing-audit");
    restore = () => {
      collapsed.forEach(details => { details.open = false; });
      filtered.forEach(action => { action.hidden = true; });
      document.title = originalTitle;
      document.documentElement.style.removeProperty("--report-footer");
      document.body.classList.remove("printing-audit");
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

function renderDecisionSummary(brief, lang) {
  const fr = lang === "fr";
  const section = el("section", "report360-decisions");
  section.id = "report360-decisions";
  section.append(el("h2", "", fr ? "Synthèse de l’audit" : "Audit summary"));
  const { stats } = brief;
  if (stats.total) {
    const statsLine = el("div", "report360-decision-stats");
    for (const [label, value, key] of [
      [fr ? "Contrôles du référentiel" : "Checks in framework", stats.total, "total"],
      [fr ? "Prouvés" : "Evidence available", stats.proved, "proved"],
      [fr ? "Conformes" : "Passed", stats.passed, "pass"],
      [fr ? "À corriger" : "To fix", stats.review, "review"],
      [fr ? "En attente de preuve" : "Awaiting evidence", stats.pending, "pending"],
      [fr ? "Non applicables" : "Not applicable", stats.na, "na"],
    ]) {
      const item = el("div", "report360-decision-stat"); item.dataset.metric = key;
      item.append(el("strong", "", value), span("", label)); statsLine.append(item);
    }
    section.append(statsLine);
    if (stats.pending) section.append(el("p", "", fr
      ? "La publication du score global exige les preuves des contrôles applicables et l’accord du propriétaire."
      : "Publishing an overall score requires evidence for all applicable checks and the site owner’s consent."));
  }
  const columns = el("div", "report360-decision-columns");
  const priorities = el("section", "");
  priorities.append(el("h3", "", fr ? "Corrections prioritaires" : "Priority fixes"));
  const list = el("ol");
  for (const action of brief.top) {
    const item = el("li");
    const link = el("a", "", guide(action, lang)?.title || action.title || action.id);
    link.href = "#fix-" + encodeURIComponent(action.id); item.append(link); list.append(item);
  }
  if (list.children.length) priorities.append(list);
  else priorities.append(el("p", "", fr ? "Aucune correction étayée par ce relevé." : "This audit has no evidence-backed fixes."));
  const streams = el("section");
  streams.append(el("h3", "", fr ? "Chantiers à engager" : "Workstreams"));
  const streamList = el("ul");
  for (const group of brief.workstreams) {
    const item = el("li"); const link = el("a", "", `${group.title} (${group.actions.length})`);
    link.href = "#workstream-" + encodeURIComponent(group.id); item.append(link); streamList.append(item);
  }
  if (streamList.children.length) { streams.append(streamList); columns.append(priorities, streams); }
  else columns.append(priorities);
  if (brief.access.length) {
    const access = el("section"); access.append(el("h3", "", fr ? "Accès à prévoir" : "Access needed"));
    const needs = el("ul");
    for (const item of brief.access) needs.append(el("li", "", item.title));
    access.append(needs); columns.append(access);
  }
  section.append(columns);
  return section;
}

function renderExecution(brief, lang) {
  const fr = lang === "fr";
  const section = el("section", "report360-execution"); section.id = "report360-execution";
  section.append(el("h2", "", fr ? "Qui fait quoi, et quand ?" : "Who does what, and when?"));
  const phases = el("ol", "report360-phases");
  for (const item of brief.schedule) {
    const li = el("li");
    li.append(el("strong", "", item.phase), el("p", "", [item.from, item.to].filter(Boolean).join(" – ")),
      el("p", "", item.task), el("small", "", [item.owner, item.access].filter(Boolean).join(" · ")));
    phases.append(li);
  }
  section.append(phases);
  if (brief.access.length) {
    section.append(el("h3", "", fr ? "Accès et mesures à débloquer" : "Access and measurements"));
    const needs = el("dl", "report360-access");
    for (const item of brief.access) needs.append(el("dt", "", item.title), el("dd", "", [item.unlock, item.owner].filter(Boolean).join(" · ")));
    section.append(needs);
  }
  if (brief.supplemental.length) {
    section.append(el("h3", "", fr ? "Mesures complémentaires" : "Additional measurements"));
    const additional = el("ul");
    for (const item of brief.supplemental) {
      const li = el("li"); li.append(el("strong", "", item.title), document.createTextNode(" · " + item.description)); additional.append(li);
    }
    section.append(additional);
  }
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
  const stamp = Number.isFinite(run.getTime()) ? new Intl.DateTimeFormat("sv-SE", {
    timeZone: lang === "fr" ? "Europe/Paris" : "UTC", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(run) : "";
  const localDate = formatDate(report.observedAt, lang);
  const framework = report.geoV2?.gridVersion || (report.method === "geo-v1-public-page" ? "v1" : "v2");
  section.setAttribute("lang", lang);
  section.dataset.printFooter = ["GTM Growth", "GEO " + (framework.startsWith("v") ? framework : "v" + framework), localDate].join(" · ");
  section.dataset.printTitle = ["gtm-growth", host, stamp, "report-360", lang].filter(Boolean).join("-");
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

  const preview = renderSourcePreview(report, lang, copy);

  const pillars = el("div", "report360-pillars");
  for (const p of PILLARS) { const model = report.pillars.find(item => item.id === p.id); if (model) { const card = pillarCard(model, lang, copy); if (card) pillars.append(card); } }
  pillars.id = "report360-channels";
  section.append(pillars);
  if (preview) section.append(preview);
  const workspaceHref = invitationId ? `/console/?lang=${lang}#c-login-form` : "#c-login-form";
  const v2Grid = renderV2Grid(report, lang, copy, workspaceHref);
  if (v2Grid) section.append(v2Grid);
  const brief = decisionBrief(report, lang);
  const decision = renderDecisionSummary(brief, lang);
  lead.after(decision);
  const plan = renderActionPlan(report, lang, null, brief);
  section.append(plan, renderConnections(report, lang, copy), renderExecution(brief, lang));
  const footer = el("footer", "report360-footer");
  const download = el("a", "report360-print", lang === "fr" ? "Télécharger le rapport PDF" : "Download the PDF report");
  download.href = invitationId ? `/api/report-access/download?id=${encodeURIComponent(invitationId)}&lang=${lang}&format=pdf` : "#report-invitation";
  footer.append(download);
  lead.append(download.cloneNode(true));
  const printHelp = el("p", "report360-print-help", invitationId
    ? (lang === "fr" ? "Pour imprimer le dossier complet, ouvrez la version PDF depuis votre rapport." : "To print the full report, open the print-ready PDF from your report page.")
    : (lang === "fr" ? "Pour obtenir le dossier PDF et son plan d’action en Markdown, choisissez « Télécharger le rapport PDF » et confirmez votre adresse e-mail." : "To get the PDF and Markdown action plan, choose “Download the PDF report” and verify your email address."));
  lead.append(printHelp);
  const cta = el("a", "report360-workspace", copy.signIn); cta.href = workspaceHref; footer.append(cta);
  footer.append(el("p", "report360-warning", copy.approve), el("p", "report360-method", `${copy.method} : ${report.method} · ${copy.disclaimer}`));
  const gantt = renderChannelGantt(report, lang); gantt.id = "report360-gantt";
  section.append(footer, gantt);
  const nav = el("nav", "report360-contents");
  nav.setAttribute("aria-label", lang === "fr" ? "Sommaire du rapport" : "Report contents");
  const sections = [[decision, lang === "fr" ? "Décisions" : "Decisions"], [pillars, lang === "fr" ? "Canaux" : "Channels"],
    [v2Grid, lang === "fr" ? "Contrôles" : "Checks"], [plan, lang === "fr" ? "Chantiers" : "Workstreams"],
    [section.querySelector("#report360-execution"), lang === "fr" ? "Échéances" : "Next steps"], [gantt, "Gantt"]];
  for (const [node, label] of sections) {
    if (!node) continue;
    const a = el("a", "", label); a.href = "#" + node.id; nav.append(a);
  }
  lead.append(nav);
  return section;
}

export function renderActionPlan(report, lang, onChoose, brief = decisionBrief(report, lang)) {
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
  const groups = [...brief.workstreams];
  if (brief.conditional.length) groups.push({
    id: "conditional", title: fr ? "Étapes conditionnelles · mesures à connecter" : "Conditional steps · connect measurements",
    actions: brief.conditional,
  });
  const allCards = [];
  for (const group of groups) {
    const block = el("section", "report360-workstream");
    block.dataset.workstream = group.id; block.id = "workstream-" + group.id;
    block.append(el("h3", "report360-workstream-title", group.title));
    cards.append(block);
    for (const action of group.actions) {
      const card = actionCard(report, action, lang, copy, sorted.indexOf(action));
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
      block.append(card); allCards.push(card);
    }
  }
  const filter = enhancePlan(plan, allCards, lang, false, question, cards);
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
