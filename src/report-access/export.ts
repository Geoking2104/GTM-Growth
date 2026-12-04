import { rankedActions } from "../../site/console/action-plan.js";
import { GUIDES } from "../../site/console/report-guides.js";
/** A4 PDF and plain Markdown exports from the exact saved public snapshot. */
import PDFDocument from "pdfkit";
import { categoryKeys, drawMetrics, drawPublicDetails } from "./metrics-pdf.js";
import { channels, drawArtBand, paper, registerReportFonts } from "../report/theme.js";
import { drawChannelGantt, type PlanAction } from "../report/gantt.js";
import { decisionBrief, impactLabel, actionDates, controlExplanation, controlStats } from "../../site/console/report-decision.js";
import { reportNavigation } from "./navigation-pdf.js";
import { executivePage, groupedActions, nextStepsPage, accessPage } from "./decision-pdf.js";
import { actionPlanMarkdown, drawActionAppendix, drawWorkspaceLink } from "../report/action-appendix.js";
import type { FreeReport360, ReportAction, ReportPillarId } from "../freeread/report360.js";
import type { ReportLanguage } from "./service.js";
import type { WhiteLabelBrand } from "./brand.js";

export interface ExportOptions {
  /** Per-client white-label branding; null keeps the house GTM Growth identity. */
  brand?: WhiteLabelBrand | null;
  /** Absolute URL of this saved report, supplied by its authenticated export route. */
  workspaceUrl?: string;
}

/** Without metric summing: an export is always ONE snapshot in ONE language. */
const singleSnapshot = (report: FreeReport360): FreeReport360 => {
  if (Array.isArray(report) || typeof report !== "object" || report === null)
    throw new TypeError("The white-label export takes exactly one snapshot; aggregated or multi-client metrics are refused.");
  return report;
};

const channelName = (id: ReportPillarId, lang: ReportLanguage): string => channels[id][lang];
const ACTION_TITLES: Record<string, [string, string]> = {
  title: ["Clarifier le titre de la page", "Clarify the page title"],
  description: ["Expliquer la proposition de valeur", "Explain the page value"],
  canonical: ["Vérifier l'URL de référence", "Verify the canonical URL"],
  robots: ["Vérifier les directives d'indexation", "Review indexing directives"],
  x_robots: ["Contrôler X-Robots-Tag", "Review X-Robots-Tag"],
  lang: ["Déclarer la langue principale", "Declare the page language"],
  open_graph: ["Améliorer l'aperçu social", "Improve shared-link previews"],
  h1: ["Clarifier le titre principal", "Clarify the main heading"],
  outline: ["Structurer les réponses", "Organise answers by topic"],
  content_review: ["Vérifier la valeur éditoriale", "Review content usefulness"],
  internal_links: ["Relier les pages pertinentes", "Link related pages"],
  image_alt: ["Décrire les images utiles", "Describe informative images"],
  jsonld: ["Vérifier les données structurées", "Review structured data"],
  schema: ["Déclarer les entités vérifiables", "Declare verifiable entities"],
  ai_measurement: ["Mesurer les réponses des IA", "Measure actual AI answers"],
  crm_measurement: ["Relier les actions aux conversions", "Connect actions to conversions"],
  social_presence: ["Valider la présence sociale", "Validate social presence"],
};
const PRIORITIES: Record<string, [string, string]> = { critical: ["critique", "critical"], high: ["haute", "high"], medium: ["moyenne", "medium"], low: ["basse", "low"] };
const RISK_FR = { low: "faible", medium: "modéré", high: "élevé" } as const;
const OWNERS: Record<string, [string, string]> = { content: ["équipe éditoriale", "content team"], technical: ["équipe technique", "technical team"], marketing: ["marketing", "marketing"], analytics: ["data / CRM", "data / CRM"] };
const V2_STEPS: Record<string, [[string, string, string], [string, string, string]]> = {
  R: [["Vérifiez les règles robots.txt applicables à cette URL et aux robots IA.", "Préparez le changement d'accès requis, après validation du propriétaire.", "Recontrôlez les statuts HTTP et les directives par robot."], ["Inspect the robots.txt rules for this URL and AI crawlers.", "Prepare any access changes with the owner's approval.", "Recheck HTTP status codes and agent-specific rules."]],
  L: [["Consultez llms.txt et les pages de documentation accessibles.", "Ajoutez des titres, résumés et liens fidèles au contenu approuvé.", "Vérifiez les fichiers et leur structure après mise à jour."], ["Inspect llms.txt and reachable documentation pages.", "Add headings, summaries and links based on approved facts.", "Recheck the files and document structure after the update."]],
  J: [["Comparez les entités Schema.org aux faits visibles sur la page.", "Corrigez les champs et identifiants uniquement s'ils sont vérifiés.", "Testez la syntaxe JSON-LD et la cohérence du contenu publié."], ["Compare Schema.org entities with visible page facts.", "Update only verified properties and stable identifiers.", "Validate JSON-LD syntax and visible content consistency."]],
  M: [["Repérez la balise meta concernée dans la réponse HTML.", "Rédigez une valeur fidèle au contenu et faites-la approuver.", "Relancez la lecture et comparez la balise après publication."], ["Find the affected metadata in the HTML response.", "Draft an accurate replacement and have it approved.", "Read the page again and compare metadata after publication."]],
  C: [["Lisez le passage comme un client, en vérifiant la question traitée.", "Ajoutez des réponses et références sourcées sans inventer de faits.", "Revérifiez la hiérarchie des titres et la lisibilité."], ["Read the passage from a customer's point of view.", "Add supported answers and references without invented claims.", "Check the heading hierarchy and readability again."]],
  B: [["Confirmez la marque, les coordonnées et les profils officiels.", "Alignez la page et les déclarations structurées approuvées.", "Vérifiez les liens officiels et les preuves indépendantes."], ["Confirm the brand, contact details and official profiles.", "Align the page and approved structured declarations.", "Check official links and independent evidence."]],
  D: [["Repérez les ressources de découverte accessibles depuis la page.", "Reliez le sitemap et les points d'entrée autorisés.", "Vérifiez les URL et les réponses HTTP correspondantes."], ["Locate discovery resources reachable from the page.", "Connect approved sitemaps and entry points.", "Verify URLs and corresponding HTTP responses."]],
  P: [["Vérifiez la propriété du domaine (DNS TXT ou fichier HTTPS).", "Autorisez un rendu Playwright isolé et limité en ressources.", "Comparez le HTML, le DOM rendu et les journaux vérifiés."], ["Verify ownership through DNS TXT or an HTTPS file.", "Authorise an isolated, resource-limited Playwright render.", "Compare the original HTML, rendered DOM and verified logs."]],
};

const at = (entry: [string, string], language: ReportLanguage): string => entry[language === "fr" ? 0 : 1];
const clean = (value: unknown, limit = 500): string => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, limit);
const markdownClean = (value: unknown, limit = 500): string => clean(value, limit).replace(/([\\`*_{}\[\]()#+.!|><~-])/g, "\\$1");
const markdownUrl = (value: string): string => {
  try { const u = new URL(value); if (!["https:", "http:"].includes(u.protocol) || u.username || u.password) return "(unavailable)";
    return `<${u.href.replace(/</g, "%3C").replace(/>/g, "%3E")}>`;
  } catch { return "(unavailable)"; }
};
const date = (value: string, language: ReportLanguage): string => {
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return "—";
  const fr = language === "fr";
  return parsed.toLocaleString(fr ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: fr ? "Europe/Paris" : "UTC" }) + (fr ? " (Paris)" : " UTC");
};

function v2Counts(report: FreeReport360) {
  const controls = report.geoV2?.controls ?? [];
  const count = (outcome: string) => controls.filter(control => control.outcome === outcome).length;
  const unknown = controls.filter(control => control.status === "unknown").length;
  return { total: controls.length, done: controls.length - unknown, unknown, pass: count("pass"), review: count("review"), excluded: count("not_applicable") };
}

function v2Summary(report: FreeReport360, language: ReportLanguage): string {
  const fr = language === "fr";
  const c = v2Counts(report);
  if (!c.total) return fr ? "Visibilité IA : collecte indisponible" : "AI visibility: evidence collection unavailable";
  return fr
    ? `Visibilité IA · 42 contrôles — ${c.done}/${c.total} contrôles faits · ${c.pass} conformes · ${c.review} à corriger · ${c.unknown} à vérifier · ${c.excluded} non applicables`
    : `AI visibility · 42 checks — ${c.done}/${c.total} checks done · ${c.pass} passed · ${c.review} to fix · ${c.unknown} to verify · ${c.excluded} not applicable`;
}

/** Plain-language status of the score out of 100 (never published in a public export). */
function v2ScoreNote(report: FreeReport360, language: ReportLanguage): string {
  const fr = language === "fr";
  const c = v2Counts(report);
  if (!c.total) return fr ? "Note de visibilité IA sur 100 : pas encore calculée, les contrôles n'ont pas pu être lus." : "AI visibility score out of 100: not calculated yet, the checks could not be read.";
  if (c.unknown === 0) return fr
    ? "Les 42 contrôles sont faits : la note de visibilité IA sur 100 s'affiche dans votre espace, avec l'accord du propriétaire du site."
    : "All 42 checks are done: the AI visibility score out of 100 is shown in your workspace, with the site owner's consent.";
  return fr
    ? `Note de visibilité IA sur 100 : pas encore calculée. Pour ne jamais afficher une note fausse, elle n'est calculée que lorsque les 42 contrôles sont faits. Ici, ${c.done} contrôles sur 42 sont faits et ${c.unknown} restent à vérifier. Un contrôle à vérifier ne compte jamais comme un échec.`
    : `AI visibility score out of 100: not calculated yet. To never show a misleading score, it is only calculated once all 42 checks are done. Here, ${c.done} of 42 checks are done and ${c.unknown} still need verifying. A check still to verify never counts as a failure.`;
}

const methodLabel = (method: string, language: ReportLanguage): string => method === "geo-v2-public-evidence"
  ? (language === "fr" ? "Lecture publique · 42 contrôles de visibilité IA" : "Public read · 42 AI visibility checks")
  : method;

const v2Method = (report: FreeReport360, language: ReportLanguage): string =>
  `${language === "fr" ? "Référentiel de contrôle GEO" : "GEO check framework"} ${report.geoV2?.gridVersion || "v2.0.0"}`;

const V2_CATEGORY_NAMES: Record<string, [string, string]> = {
  robots: ["Accès des robots", "Crawler access"], llms: ["Documentation IA", "AI documentation"],
  jsonld: ["Données structurées", "Structured data"], meta: ["Métadonnées", "Metadata"],
  content: ["Contenu", "Content"], brand: ["Identité de marque", "Brand identity"],
  discovery: ["Découverte IA", "AI discovery"], rendering: ["Rendu du navigateur", "Browser rendering"],
};
export const V2_TITLES_FR: Record<string, string> = {
  R01: "Accès au fichier robots.txt", R02: "Autorisation des robots des moteurs IA", R03: "Absence de blocage contradictoire", R04: "Sitemap déclaré et accessible", R05: "Cohérence des règles par robot",
  L01: "Accès au fichier llms.txt", L02: "Identification de l'activité", L03: "Résumé clair pour les IA", L04: "Structure et liens de documentation", L05: "Documentation de plus de 1 000 mots", L06: "Documentation approfondie et structurée",
  J01: "JSON-LD lisible", J02: "Entité entreprise déclarée", J03: "Identifiants des entités cohérents", J04: "Liens entre site et pages", J05: "Données adaptées au contenu", J06: "Cohérence entre texte et données structurées",
  M01: "Titre descriptif", M02: "Description utile", M03: "Adresse canonique cohérente", M04: "Aperçu Open Graph", M05: "Directives d'indexation cohérentes",
  C01: "Proposition de valeur identifiable", C02: "Réponses directes aux questions", C03: "Titres de page structurés", C04: "Faits vérifiables", C05: "Sources pertinentes", C06: "Passages faciles à extraire", C07: "Dates de mise à jour vérifiables", C08: "Liens internes contextualisés",
  B01: "Identité de marque cohérente", B02: "Entreprise et coordonnées identifiables", B03: "Profils sociaux déclarés cohérents", B04: "Références externes vérifiées", B05: "Expertise et autorité documentées",
  D01: "Ressources de découverte IA accessibles", D02: "Pages importantes présentes dans le sitemap", D03: "Documentation facilement accessible",
  P01: "Contenu essentiel présent dans le HTML", P02: "Cohérence entre HTML et rendu", P03: "Accès au contenu pour un crawler", P04: "Rendu stable sans blocage",
};
const V2_ACTION_LABELS: Record<string, [string, string]> = {
  R01: ["Rendre le fichier robots.txt accessible", "Make robots.txt reachable"],
  R02: ["Vérifier les autorisations des robots IA", "Review permissions for AI crawlers"],
  R03: ["Résoudre les règles de blocage contradictoires", "Resolve conflicting crawler rules"],
  R04: ["Déclarer un sitemap accessible", "Declare a reachable sitemap"],
  R05: ["Harmoniser les règles par robot", "Align agent-specific crawl rules"],
  L01: ["Rendre llms.txt accessible", "Make llms.txt reachable"],
  L02: ["Décrire l’activité dans llms.txt", "Describe the business in llms.txt"],
  L03: ["Résumer l’offre dans llms.txt", "Summarise the offering in llms.txt"],
  L04: ["Organiser les liens de documentation", "Organise documentation links"],
  L05: ["Développer les rubriques utiles de llms.txt", "Expand useful sections of llms.txt"],
  L06: ["Structurer la documentation approfondie", "Structure the extended documentation"],
  J01: ["Fournir un bloc JSON-LD lisible", "Provide a readable JSON-LD block"],
  J02: ["Déclarer l’entreprise dans le JSON-LD", "Identify the business in JSON-LD"],
  J03: ["Harmoniser les identifiants des entités", "Align entity identifiers"],
  J04: ["Relier les entités du site et de ses pages", "Link website and page entities"],
  J05: ["Adapter les données structurées au contenu", "Match structured data to page content"],
  J06: ["Aligner le JSON-LD sur le texte visible", "Align JSON-LD with visible copy"],
  M01: ["Réécrire le titre de la page", "Rewrite the page title"],
  M02: ["Préciser la description de la page", "Refine the page description"],
  M03: ["Vérifier l’URL canonique", "Review the canonical URL"],
  M04: ["Compléter l’aperçu Open Graph", "Complete the Open Graph preview"],
  M05: ["Harmoniser les directives d’indexation", "Align indexing directives"],
  C01: ["Clarifier la proposition de valeur", "Clarify the value proposition"],
  C02: ["Répondre directement aux questions clients", "Answer customer questions directly"],
  C03: ["Structurer les titres de la page", "Structure the page headings"],
  C04: ["Étayer les affirmations par des faits vérifiables", "Support claims with verifiable facts"],
  C05: ["Citer les sources pertinentes", "Cite relevant sources"],
  C06: ["Rédiger des passages autonomes et citables", "Write self-contained, quotable passages"],
  C07: ["Indiquer les dates de mise à jour vérifiées", "Show verified update dates"],
  C08: ["Ajouter des liens internes contextualisés", "Add contextual internal links"],
  B01: ["Harmoniser les mentions de la marque", "Align brand references"],
  B02: ["Préciser l’identité et les coordonnées de l’entreprise", "Clarify the business identity and contact details"],
  B03: ["Vérifier les liens vers les profils sociaux officiels", "Verify links to official social profiles"],
  B04: ["Vérifier les références externes", "Verify external references"],
  B05: ["Documenter l’expertise des auteurs", "Document author expertise"],
  D01: ["Rendre accessibles les ressources de découverte IA", "Make AI discovery resources reachable"],
  D02: ["Ajouter les pages importantes au sitemap", "Include key pages in the sitemap"],
  D03: ["Relier la documentation depuis le site", "Link to documentation from the site"],
  P01: ["Vérifier le contenu essentiel du HTML initial", "Check essential content in the initial HTML"],
  P02: ["Résoudre les écarts entre HTML et page rendue", "Resolve differences between HTML and the rendered page"],
  P03: ["Vérifier l’accès du crawler au contenu", "Verify crawler access to page content"],
  P04: ["Corriger les blocages du rendu", "Resolve rendering blockers"],
};
const v2Title = (id: string, original: string, language: ReportLanguage): string => language === "fr" ? V2_TITLES_FR[id] || original : original;

function v2Status(control: { status: string; outcome?: string }, language: ReportLanguage): string {
  const fr = language === "fr";
  if (control.status === "not_applicable") return fr ? "Non applicable" : "Not applicable";
  if (control.status === "measured") return control.outcome === "review" ? (fr ? "À corriger" : "To fix") : (fr ? "Conforme" : "Passed");
  return fr ? "À vérifier · preuve requise" : "To verify · evidence needed";
}

/** Evidence label shown to readers: GEO checks get their localized title. */
function proofLabel(action: ReportAction, language: ReportLanguage): string {
  const label = action.proof?.label ?? "";
  return action.code === "geo_v2_check" && action.checkId
    ? `${action.checkId} · ${v2Title(action.checkId, action.title || action.checkId, language)}`
    : label;
}

export function actionGuide(action: ReportAction, lang: ReportLanguage): { title: string; why: string; steps: [string, string, string]; verify: string } {
  const fr = lang === "fr";
  const title = action.code === "geo_v2_check" && action.checkId
    ? `${clean(action.checkId, 8)} · ${clean(v2Title(action.checkId, action.title || action.checkId, lang), 130)}`
    : ACTION_TITLES[action.code] ? at(ACTION_TITLES[action.code], lang)
      : (fr ? `Examiner le contrôle ${clean(action.checkId, 80)}` : `Review control ${clean(action.checkId, 80)}`);
  if (action.code === "geo_v2_check" && action.checkId) {
    if (action.checkId === "J01" && /JSON-LD scripts 0\b/.test(action.proof?.value ?? "")) {
      return {
        title,
        why: fr ? "Aucun bloc JSON-LD n’a été relevé dans le HTML." : "The HTML contained no JSON-LD block.",
        steps: fr ? ["Identifiez les entités que décrit la page.", "Préparez un bloc JSON-LD limité aux faits visibles et faites-le valider.", "Vérifiez qu’un objet JSON-LD est présent et lisible dans le HTML publié."]
          : ["Identify the entities described by the page.", "Draft a JSON-LD block using visible facts and obtain approval.", "Check that the published HTML contains a parseable JSON-LD object."],
        verify: fr ? "Relancez J01 sur la même page et vérifiez le nombre de blocs, d’objets et d’erreurs." : "Rerun J01 on the same page and check the block, object and error counts.",
      };
    }
    const steps = V2_STEPS[action.checkId[0]]?.[fr ? 0 : 1];
    if (steps) return {
      title,
      why: action.proof ? `${fr ? "Constat vérifié" : "Observed finding"}: ${clean(action.proof.value, 200)}` : (fr ? "Preuve à compléter." : "Further evidence required."),
      steps,
      verify: fr ? "Relancez le même contrôle de visibilité IA sur cette URL et comparez les preuves datées." : "Run the same AI visibility check on this URL again and compare dated evidence.",
    };
  }
  if (action.kind === "next_step") {
    const specific: Record<string, [string, string, string, string][]> = {
      ai_measurement: [["Sélectionnez des questions clients représentatives.", "Choisissez et autorisez les moteurs IA utiles.", "Enregistrez chaque réponse datée et sa provenance.", "Comparez les réponses réellement collectées, jamais un score de préparation.",], ["Select representative customer questions.", "Choose and authorise the relevant AI engines.", "Record each dated answer and its source.", "Compare actual collected answers, never a readiness score."]],
      crm_measurement: [["Définissez une conversion métier vérifiable.", "Connectez GA4 ou votre CRM avec les droits adaptés.", "Vérifiez les événements, sources et consentements.", "Contrôlez les conversions dans l'espace client, sans identité déduite.",], ["Define a verifiable business conversion.", "Connect GA4 or CRM with scoped permissions.", "Verify events, sources and consent.", "Review conversions in the private workspace; never infer identity."]],
      social_presence: [["Confirmez les profils officiels de votre marque.", "Ajoutez uniquement les liens sortants approuvés.", "Connectez une source autorisée pour les liens entrants.", "Vérifiez séparément liens sortants et signaux entrants.",], ["Confirm the brand's official profiles.", "Add only approved outbound profile links.", "Connect an authorised source for inbound signals.", "Verify outbound links separately from inbound mentions."]],
    };
    const steps = specific[action.code]?.[fr ? 0 : 1];
    if (steps) return { title, why: fr ? "Cette mesure n'a pas été collectée dans le rapport public." : "This measurement was not collected by the public report.", steps: [steps[0], steps[1], steps[2]], verify: steps[3] };
  }
  const proof = action.proof;
  return {
    title,
    why: proof ? `${fr ? "Constat" : "Observation"}: ${clean(proofLabel(action, lang), 80)} - ${clean(proof.value, 140)}${proof.note ? `. ${clean(proof.note, 190)}` : ""}` : (fr ? "Prochaine vérification proposée." : "Proposed follow-up review."),
    steps: [
      fr ? "Examinez le constat et confirmez l'objectif de cette page." : "Review the observation and confirm this page's goal.",
      fr ? `Préparez une correction ciblée avec ${at(OWNERS[action.owner] || OWNERS.technical, lang)} ; faites-la approuver avant publication.` : `Prepare a focused fix with the ${at(OWNERS[action.owner] || OWNERS.technical, lang)}; obtain approval before publishing.`,
      fr ? "Relancez la lecture sur la même URL, avec la même méthode." : "Run the read again on the same URL with the same method.",
    ],
    verify: fr ? "Comparez le contrôle observé et ses preuves à deux dates réelles. Aucun gain de trafic n'est garanti." : "Compare the check and its proof at two actual dates. No traffic gain is promised.",
  };
}

export function renderReportMarkdown(report: FreeReport360, language: ReportLanguage, options: ExportOptions = {}): string {
  singleSnapshot(report);
  const brand = options.brand ?? null;
  const fr = language === "fr";
  const brief = decisionBrief(report, language);
  const actionTitle = (a: ReportAction) => pdfActionGuide(a, language).title;
  const rate = (value: number | null) => value === null ? (fr ? "indisponible" : "unavailable") : value + (fr ? " %" : "%");
  const out: string[] = [
    `# ${brand ? brand.name : "GTM Growth"} - ${fr ? "Rapport gratuit 360°" : "Free 360° report"}`,
    "",
    ...(brand?.tagline ? [`> ${markdownClean(brand.tagline, 140)}`, ""] : []),
    `- ${fr ? "Page analysée" : "Analysed page"}: ${markdownUrl(report.sourceUrl)}`,
    `- ${fr ? "Relevé" : "Observed"}: ${date(report.observedAt, language)}`,
    `- ${fr ? "Périmètre" : "Scope"}: ${fr ? "une seule URL publique" : "one public URL"}`,
    `- ${fr ? "Méthode" : "Method"}: ${methodLabel(report.method, language)}`,
    "",
    `## ${fr ? "Synthèse exécutive" : "Executive summary"}`, "",
    ...(brief.stats.total ? [fr
      ? `${brief.stats.proved}/${brief.stats.total} contrôles prouvés · ${brief.stats.passed} conformes · ${brief.stats.review} à corriger · ${brief.stats.pending} en attente de preuve.`
      : `${brief.stats.proved}/${brief.stats.total} proven checks · ${brief.stats.passed} passed · ${brief.stats.review} to fix · ${brief.stats.pending} awaiting evidence.`, ""] : []),
    ...brief.top.map((a, index) => `${index+1}. ${markdownClean(actionTitle(a))} — ${impactLabel(report,a,language)}`), "",
    ...brief.workstreams.map(group => `- ${group.title} · ${group.actions.length}`), "",
    `## ${fr ? "Les cinq leviers" : "Five channels"}`,
    "",
    `| ${fr ? "Levier" : "Channel"} | ${fr ? "Couverture" : "Coverage"} | ${fr ? "Mesure" : "Measurement"} |`,
    "| --- | --- | --- |",
  ];
  for (const p of report.pillars) {
    const measurement = p.id === "geo" ? v2Summary(report, language) : p.id === "seo" ? `${p.observedChecks ?? "-"} ${fr ? "contrôles" : "checks"}; ${p.needsAttention ?? "-"} ${fr ? "à revoir" : "to review"}` : p.id === "social" ? `${p.observedCount ?? "-"} ${fr ? "liens de profils sortants" : "outbound profile links"}` : (fr ? "non mesuré" : "not measured");
    out.push(`| ${channelName(p.id, language)} | ${fr ? ({measured:"mesuré",partial:"partiel",not_measured:"non mesuré"})[p.coverage] : p.coverage.replaceAll("_"," ")} | ${measurement} |`);
  }
  out.push("", `## ${fr ? "Aperçu visuel de la page" : "Visual page evidence"}`, "");
  const preview = report.sourcePreview;
  if (preview?.kind === "observed_html_reconstruction") {
    out.push(`> ${fr ? "APERÇU RECONSTITUÉ À PARTIR DU HTML — PAS UNE CAPTURE D'ÉCRAN" : "RECONSTRUCTED FROM HTML — NOT A SCREENSHOT"}`, "");
    out.push(`- ${fr ? "Titre d'extrait" : "Snippet title"}: ${markdownClean(preview.title || (fr ? "Absent" : "Missing"))}`);
    out.push(`- ${fr ? "Description d'extrait" : "Snippet description"}: ${markdownClean(preview.description || (fr ? "Absente" : "Missing"))}`);
    out.push(`- H1: ${markdownClean(preview.heading || (fr ? "Absent" : "Missing"))}`);
    const missingCount = fr ? "total non conservé" : "total not retained";
    out.push(`- H2 · ${preview.h2Count ?? missingCount} | H3 · ${preview.h3Count ?? missingCount}`);
    for (const h2 of preview.subheadings) out.push(`  - H2: ${markdownClean(h2)}`);
    out.push(`- ${fr ? "Source originale" : "Original source"}: ${markdownUrl(report.sourceUrl)}`, "");
  } else out.push(fr ? "Aucune reconstruction HTML disponible." : "No HTML reconstruction available.", "");
  out.push(`## ${fr ? "Visibilité IA — 42 contrôles" : "AI visibility — 42 checks"}`, "");
  out.push(`**${markdownClean(v2Summary(report, language))}**`, "");
  out.push(markdownClean(v2ScoreNote(report, language), 600), "");
  for (const [category, labels] of Object.entries(V2_CATEGORY_NAMES)) {
    const controls = report.geoV2?.controls.filter(control => control.category === category) ?? [];
    if (!controls.length) continue;
    const stats = controlStats(controls);
    out.push(`### ${at(labels, language)}`, "",
      `${fr ? "Contrôles prouvés" : "Proven checks"} · ${stats.proved}/${stats.total} (${rate(stats.coverage)}). ${fr ? "Conformes parmi les prouvés" : "Passed among proven"} · ${stats.passed}/${stats.proved} (${rate(stats.compliance)}).`, "");
    for (const c of controls) {
      out.push(`- **${markdownClean(c.controlId)} — ${markdownClean(v2Title(c.controlId, c.title, language), 160)}**: ${v2Status(c, language)}.`);
      const explanation = controlExplanation(c, language);
      if (explanation) out.push("  - " + markdownClean(explanation, 1200));
      if (c.status === "measured" && c.proof) {
        out.push(`  - ${fr ? "Constat" : "Observation"}: ${markdownClean(c.proof.value, 260)} · ${fr ? "source" : "source"}: ${markdownUrl(c.proof.url)}`);
      } else if (c.reason) out.push(`  - ${fr ? "Motif" : "Reason"}: ${markdownClean(c.reason, 260)}`);
    }
    out.push("");
  }
  if (report.geoV2?.controls.length) out.push(`_${markdownClean(v2Method(report, language), 80)}_`, "");
  out.push("", `## ${fr ? "Plan d'action" : "Action plan"}`, "");
  let i = 0;
  for (const group of [...brief.workstreams, { title: fr ? "Pour compléter la mesure" : "To complete measurement", actions: brief.conditional }]) {
    if (!group.actions.length) continue;
    out.push(`### ${group.title}`, "");
    for (const action of group.actions) {
      const guide = pdfActionGuide(action, language);
      out.push(`#### ${++i}. ${channelName(action.pillar, language)} - ${markdownClean(guide.title, 150)}`);
      out.push(`- ${fr ? "Type" : "Type"}: ${action.kind === "observed_fix" ? (fr ? "constat observé" : "observed finding") : (fr ? "étape conditionnelle" : "conditional next step")}`);
      out.push(`- ${fr ? "Priorité" : "Priority"}: ${at(PRIORITIES[action.priority] || PRIORITIES.medium, language)}; effort: ${fr ? RISK_FR[action.effort] : action.effort}; ${fr ? "risque" : "change risk"}: ${fr ? RISK_FR[action.risk] : action.risk}; ${fr ? "responsable" : "owner"}: ${at(OWNERS[action.owner] || OWNERS.technical, language)}`);
      out.push(`- ${actionDates(report,action,language)} · ${impactLabel(report,action,language)}`);
      out.push(`- ${fr ? "Pourquoi" : "Why"}: ${markdownClean(guide.why)}`);
      if (action.proof) {
        out.push(`- ${fr ? "Preuve" : "Evidence"}: ${markdownClean(proofLabel(action, language), 100)} - ${markdownClean(action.proof.value)} (${date(action.proof.observedAt, language)})`);
        out.push(`- ${fr ? "Source" : "Source"}: ${markdownUrl(action.proof.sourceUrl)}`);
      } else out.push(`- ${fr ? "Preuve" : "Evidence"}: ${fr ? "aucun échec observé; connexion à autoriser" : "no measured failure; optional connection"}`);
      out.push("", ...guide.steps.map((step, index) => `${index + 1}. ${markdownClean(step, 400)}`));
      out.push("", `**${fr ? "Vérifier" : "Verify"}:** ${markdownClean(guide.verify)}`, "");
    }
  }
  out.push(`## ${fr ? "Prochaines étapes datées" : "Dated next steps"}`, "");
  for (const step of brief.schedule) out.push(`- ${step.from} – ${step.to} · ${step.phase} · ${step.owner} · ${step.task} (${step.access})`);
  out.push("", `## ${fr ? "Accès à ouvrir" : "Access to request"}`, "");
  for (const item of brief.access) out.push(`- **${item.title}** · ${item.unlock} ${item.owner}.`);
  out.push("", ...brief.supplemental.map(item => `- ${item.title} · ${item.description}`), "");
  out.push(`## ${fr ? "Limites" : "Limitations"}`, "");
  out.push(fr ? "L'aperçu est une reconstruction de titres/description/H1/H2, pas une capture de la page. Une capture Playwright exige la vérification du domaine. Aucun moteur IA ou compte CRM n'a été interrogé. Les liens entrants, positions et conversions ne sont pas mesurés. Une seconde lecture n'a pas été effectuée : aucun avant/après réel n'est affirmé." : "The preview reconstructs title/description/H1/H2, not an actual screenshot. Playwright capture requires domain verification. No AI engine or CRM account was queried. Inbound links, rankings and conversions are not measured. No second observation was made: no real before/after improvement is claimed.");
  return out.join("\n") + "\n";
}

/** Print-ready PDF; one source snapshot, no external image fetch or private data. */
function pdfActionGuide(action: ReportAction, lang: ReportLanguage): ReturnType<typeof actionGuide> {
  const values = GUIDES[action.code]?.[lang];
  if (!values) return actionGuide(action, lang);
  const [title, why, first, second, third, verify] = values;
  return { title, why, steps: [first, second, third], verify };
}

function snapshotPlanActions(report: FreeReport360, language: ReportLanguage, model = decisionBrief(report, language)): PlanAction[] {
  const stream = new Map(model.workstreams.flatMap(group => group.actions.map(action => [action.id, group.title] as const)));
  return rankedActions(report.actions).map(action => {
    const guide = pdfActionGuide(action, language);
    const label = action.code === "geo_v2_check" && action.checkId ? V2_ACTION_LABELS[action.checkId] : undefined;
    const control = action.checkId && report.geoV2?.controls.find(c => c.controlId === action.checkId);
    const explanation = control ? controlExplanation(control, language) : "";
    return {
      channel: action.pillar, title: label ? `${action.checkId} · ${at(label, language)}` : guide.title,
      owner: OWNERS[action.owner] ? at(OWNERS[action.owner], language) : (language === "fr" ? "À désigner" : "To assign"),
      priority: action.priority, effort: action.effort, risk: action.risk, conditional: action.kind === "next_step",
      evidence: action.kind === "observed_fix" && action.proof ? [explanation, action.proof.value, action.proof.note].filter(Boolean).join(" · ") : undefined,
      dates: actionDates(report, action, language), impact: impactLabel(report, action, language), workstream: stream.get(action.id),
      steps: guide.steps, verify: guide.verify,
    };
  });
}

export function renderActionPlanMarkdown(report: FreeReport360, language: ReportLanguage): string {
  singleSnapshot(report);
  return actionPlanMarkdown(report, snapshotPlanActions(report, language), language);
}

export async function renderReportPdf(report: FreeReport360, language: ReportLanguage, options: ExportOptions = {}): Promise<Buffer> {
  singleSnapshot(report);
  const brand = options.brand ?? null;
  const fr = language === "fr";
  const name = brand?.name ?? "GTM Growth";
  const hostname = new URL(report.sourceUrl).hostname;
  const pdf = new PDFDocument({ size: "A4", margin: 42, bufferPages: true, lang: fr ? "fr-FR" : "en-GB", info: { Title: `${name} - ${fr ? "Rapport" : "Report"} 360° - ${hostname} - ${date(report.observedAt, language)}`, Subject: fr ? "Constats de la page auditée et plan d’action" : "Audited page evidence and action plan", Creator: name } });
  registerReportFonts(pdf);
  const pieces: Buffer[] = [];
  pdf.on("data", (part: Buffer) => pieces.push(part));
  const completed = new Promise<Buffer>((resolve, reject) => { pdf.on("end", () => resolve(Buffer.concat(pieces))); pdf.on("error", reject); });
  const width = pdf.page.width, left = 42, usable = width - 84;
  const model = decisionBrief(report, language);
  const title = (action: ReportAction) => {
    const label = action.code === "geo_v2_check" && action.checkId ? V2_ACTION_LABELS[action.checkId] : undefined;
    return label ? `${action.checkId} · ${at(label, language)}` : pdfActionGuide(action, language).title;
  };
  const nav = reportNavigation(pdf, fr);
  executivePage(pdf, report, language, model, title, date(report.observedAt, language), brand);
  nav.cover(fr ? "Synthèse exécutive" : "Executive summary");
  nav.reserveContents();
  nav.section("workstreams", fr ? "Chantiers prioritaires" : "Priority workstreams", () =>
    groupedActions(pdf, report, language, model, title, action => at(OWNERS[action.owner] ?? OWNERS.technical, language)));
  nav.section("coverage", fr ? "Couverture, conformité et page auditée" : "Coverage, compliance and audited page", () => {
    let y = drawMetrics(pdf, report, language, V2_CATEGORY_NAMES);
    const preview = report.sourcePreview;
    const previewTitle = fr ? "Aperçu de la page auditée" : "Audited page preview";
    const countLine = (label: string, value?: number) => typeof value === "number" ? `${label} · ${value}`
      : `${label} · ${fr ? "total non conservé" : "total not retained"}`;
    const recorded = report.publicDetails?.tables.flatMap(t => t.rows).find(row => row.label === "Outline")?.value;
    const counts = [2, 3].map(level => {
      const match = recorded?.match(new RegExp(`\\bH${level} (\\d+)`));
      return countLine(`H${level}`, (level === 2 ? preview?.h2Count : preview?.h3Count) ?? (match ? Number(match[1]) : undefined));
    });
    pdf.font("Inter-Bold").fontSize(14).fillColor(paper.ink).text(previewTitle, left, y, { width: usable });
    y = pdf.y + 5;
    pdf.font("Inter").fontSize(8).fillColor(paper.muted).text(fr ? "Extraits du HTML observé · aperçu reconstitué." : "Excerpts from observed HTML · reconstructed preview.", left, y, { width: usable });
    y = pdf.y + 6;
    const entries = [
      [fr ? "Titre HTML" : "HTML title", preview?.title],
      ["Description", preview?.description],
      [fr ? "Plan de titres" : "Heading counts", counts.join("   /   ")],
      ["H1", preview?.heading],
      ...(preview?.subheadings ?? []).map((heading, i) => [`H2 · ${i + 1}`, heading]),
    ];
    for (const [label, value] of entries) {
      const content = value || (fr ? "Non conservé" : "Not retained");
      pdf.font("Inter").fontSize(8.5);
      const h = pdf.heightOfString(content, { width: usable - 104 }) + 6;
      if (y + h > 752) { pdf.addPage(); y = 45; }
      pdf.font("Inter-Bold").fillColor(paper.accent).text(label ?? "", left, y, { width: 94 });
      pdf.font("Inter").fillColor(paper.ink).text(content, left + 101, y, { width: usable - 104, link: label === "Titre HTML" || label === "HTML title" ? report.sourceUrl : undefined });
      y += h;
    }
  });
  nav.section("check-ledger", fr ? "Contrôles GEO et preuves" : "GEO checks and evidence", () => {
    const controls = report.geoV2?.controls ?? [];
    const sources = [...new Set(controls.flatMap(c => c.proof?.url ? [c.proof.url] : []))];
    const start = () => {
      pdf.addPage();
      drawArtBand(pdf, "geo", left + usable - 105, 16, 105, 41);
      pdf.fillColor(paper.ink).font("Inter-Bold").fontSize(17)
        .text(fr ? "Contrôles GEO et preuves" : "GEO checks and evidence", left, 33, { width: usable - 115 });
      return 69;
    };
    let y = start();
    pdf.font("Inter").fontSize(9).fillColor(paper.muted)
      .text(`${v2Method(report, language)} · ${date(report.observedAt, language)}`, left, y, { width: usable });
    y = pdf.y + 10;
    if (!controls.length) pdf.text(fr ? "Registre indisponible pour ce relevé." : "No ledger available for this snapshot.", left, y);
    for (const key of categoryKeys(report, V2_CATEGORY_NAMES)) {
      const group = controls.filter(control => control.category === key);
      if (!group.length) continue;
      const heading = V2_CATEGORY_NAMES[key] ? at(V2_CATEGORY_NAMES[key], language) : key;
      const header = () => {
        pdf.roundedRect(left, y, usable, 19, 4).fill("#EBE3FC");
        pdf.font("Inter-Bold").fontSize(9.5).fillColor(paper.ink).text(heading, left + 6, y + 3, { width: usable - 12 });
        y += 23;
      };
      if (y > 687) y = start();
      header();
      const reasons = new Map<string, string[]>();
      for (const c of group) {
        const label = c.controlId + " · " + v2Title(c.controlId, c.title, language);
        const status = v2Status(c, language).split(" · ")[0];
        if (c.status !== "measured") {
          const key = [status, c.reason].filter(Boolean).join(" · ");
          const labels = reasons.get(key) ?? [];
          labels.push(label);
          reasons.set(key, labels);
          continue;
        }
        const sourceIndex = c.proof?.url ? sources.indexOf(c.proof.url) + 1 : 0;
        const detail = [controlExplanation(c, language), c.proof?.value].filter(Boolean).join(" · ");
        const proofText = [status, detail].filter(Boolean).join(" · ") + (sourceIndex ? ` [${sourceIndex}]` : "");
        const leftW = 153, rightX = left + leftW + 8, rightW = usable - leftW - 14;
        const lh = pdf.font("Inter-Bold").fontSize(8).heightOfString(label, { width: leftW - 6 });
        const rh = pdf.font("Inter").fontSize(8).heightOfString(proofText, { width: rightW });
        const h = Math.max(lh, rh) + 7;
        if (y + h > 750) { y = start(); header(); }
        pdf.font("Inter-Bold").fontSize(8).fillColor(paper.ink).text(label, left + 5, y + 2, { width: leftW - 6 });
        pdf.font("Inter").fontSize(8).fillColor(paper.ink2).text(proofText, rightX, y + 2, { width: rightW });
        if (c.proof?.url) pdf.link(rightX, y, rightW, h, c.proof.url);
        y += h;
        pdf.moveTo(left, y - 1).lineTo(left + usable, y - 1).lineWidth(0.5).strokeColor(paper.line).stroke();
      }
      for (const [reason, labels] of reasons) {
        const list = labels.join("   /   ");
        const h1 = pdf.font("Inter-Bold").fontSize(8).heightOfString(reason, { width: usable - 12 });
        const h2 = pdf.font("Inter").fontSize(8).heightOfString(list, { width: usable - 12 });
        if (y + h1 + h2 + 10 > 750) { y = start(); header(); }
        pdf.font("Inter-Bold").fontSize(8).fillColor(paper.muted).text(reason, left + 5, y + 2, { width: usable - 12 });
        pdf.font("Inter").fontSize(8).fillColor(paper.ink).text(list, left + 5, pdf.y + 2, { width: usable - 12 });
        y = pdf.y + 5;
      }
      y += 5;
    }
    if (sources.length) {
      if (y > 675) y = start();
      pdf.font("Inter-Bold").fontSize(10).fillColor(paper.ink).text(fr ? "Sources des preuves" : "Evidence sources", left, y);
      y = pdf.y + 5;
      for (const [i, url] of sources.entries()) {
        const line = `[${i + 1}] ${url}`;
        pdf.font("Inter").fontSize(8);
        if (y + pdf.heightOfString(line, { width: usable }) > 748) y = start();
        pdf.fillColor(paper.accent).text(line, left, y, { width: usable, link: url });
        y = pdf.y + 4;
      }
    }
  });
  nav.section("technical", fr ? "Relevé technique et sources" : "Technical observations and sources", () =>
    drawPublicDetails(pdf, report, language));
  nav.section("next-steps", fr ? "Pour compléter la mesure et prochaines étapes" : "To complete measurement and dated next steps", () =>
    nextStepsPage(pdf, language, model, title));
  const actions = snapshotPlanActions(report, language, model);
  nav.section("gantt-pages", fr ? "Gantt par canal" : "Channel Gantt chart", () => drawChannelGantt(pdf, actions, language));
  nav.section("action-brief", fr ? "Points d’action pour votre agent IA" : "Action brief for your AI agent", () =>
    drawActionAppendix(pdf, actionPlanMarkdown(report, actions, language), language));
  nav.section("workspace-access", fr ? "Accès et prochaines mesures" : "Access and next measurements", () => {
    const y = accessPage(pdf, language, model);
    if (options.workspaceUrl) drawWorkspaceLink(pdf, options.workspaceUrl, language, y + 12);
  });
  const frame = report.geoV2 ? v2Method(report, language) : methodLabel(report.method, language);
  nav.finish(["GTM Growth", "kayroslab.com", ...(hostname === "kayroslab.com" ? [] : [hostname]), frame, date(report.observedAt, language)].join(" · "));
  pdf.end();
  return completed;
}
