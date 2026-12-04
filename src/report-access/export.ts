import { rankedActions } from "../../site/console/action-plan.js";
import { GUIDES } from "../../site/console/report-guides.js";
/** A4 PDF and plain Markdown exports from the exact saved public snapshot. */
import PDFDocument from "pdfkit";
import { categoryKeys, drawMetrics, drawPublicDetails } from "./metrics-pdf.js";
import { channels, drawArtBand, pillarArt, drawReportHero, houseLogo, paper, registerReportFonts } from "../report/theme.js";
import { drawChannelGantt, type PlanAction } from "../report/gantt.js";
import { actionPlanMarkdown, drawActionAppendix } from "../report/action-appendix.js";
import type { FreeReport360, ReportAction, ReportPillarId } from "../freeread/report360.js";
import type { ReportLanguage } from "./service.js";
import { readableOn, type WhiteLabelBrand } from "./brand.js";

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
  return Number.isFinite(parsed.getTime()) ? parsed.toLocaleString(language === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC" : "-";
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
  const out: string[] = [
    `# ${brand ? brand.name : "GTM Growth"} - ${fr ? "Rapport gratuit 360°" : "Free 360° report"}`,
    "",
    ...(brand?.tagline ? [`> ${markdownClean(brand.tagline, 140)}`, ""] : []),
    `- ${fr ? "Page analysée" : "Analysed page"}: ${markdownUrl(report.sourceUrl)}`,
    `- ${fr ? "Relevé" : "Observed"}: ${date(report.observedAt, language)}`,
    `- ${fr ? "Périmètre" : "Scope"}: ${fr ? "une seule URL publique" : "one public URL"}`,
    `- ${fr ? "Méthode" : "Method"}: ${methodLabel(report.method, language)}`,
    "",
    `## ${fr ? "Les cinq leviers" : "Five channels"}`,
    "",
    `| ${fr ? "Levier" : "Channel"} | ${fr ? "Couverture" : "Coverage"} | ${fr ? "Mesure" : "Measurement"} |`,
    "| --- | --- | --- |",
  ];
  for (const p of report.pillars) {
    const measurement = p.id === "geo" ? v2Summary(report, language) : p.id === "seo" ? `${p.observedChecks ?? "-"} ${fr ? "contrôles" : "checks"}; ${p.needsAttention ?? "-"} ${fr ? "à revoir" : "to review"}` : p.id === "social" ? `${p.observedCount ?? "-"} ${fr ? "liens de profils sortants" : "outbound profile links"}` : (fr ? "non mesuré" : "not measured");
    out.push(`| ${channelName(p.id, language)} | ${p.coverage} | ${measurement} |`);
  }
  out.push("", `## ${fr ? "Aperçu visuel de la page" : "Visual page evidence"}`, "");
  const preview = report.sourcePreview;
  if (preview?.kind === "observed_html_reconstruction") {
    out.push(`> ${fr ? "APERÇU RECONSTITUÉ À PARTIR DU HTML — PAS UNE CAPTURE D'ÉCRAN" : "RECONSTRUCTED FROM HTML — NOT A SCREENSHOT"}`, "");
    out.push(`- ${fr ? "Titre d'extrait" : "Snippet title"}: ${markdownClean(preview.title || (fr ? "Absent" : "Missing"))}`);
    out.push(`- ${fr ? "Description d'extrait" : "Snippet description"}: ${markdownClean(preview.description || (fr ? "Absente" : "Missing"))}`);
    out.push(`- H1: ${markdownClean(preview.heading || (fr ? "Absent" : "Missing"))}`);
    for (const h2 of preview.subheadings) out.push(`  - H2: ${markdownClean(h2)}`);
    out.push(`- ${fr ? "Source originale" : "Original source"}: ${markdownUrl(report.sourceUrl)}`, "");
  } else out.push(fr ? "Aucune reconstruction HTML disponible." : "No HTML reconstruction available.", "");
  out.push(`## ${fr ? "Visibilité IA — 42 contrôles" : "AI visibility — 42 checks"}`, "");
  out.push(`**${markdownClean(v2Summary(report, language))}**`, "");
  out.push(markdownClean(v2ScoreNote(report, language), 600), "");
  for (const [category, labels] of Object.entries(V2_CATEGORY_NAMES)) {
    const controls = report.geoV2?.controls.filter(control => control.category === category) ?? [];
    if (!controls.length) continue;
    out.push(`### ${at(labels, language)}`, "");
    for (const c of controls) {
      out.push(`- **${markdownClean(c.controlId)} — ${markdownClean(v2Title(c.controlId, c.title, language), 160)}**: ${v2Status(c, language)}.`);
      if (c.status === "measured" && c.proof) {
        out.push(`  - ${fr ? "Constat" : "Observation"}: ${markdownClean(c.proof.value, 260)} · ${fr ? "source" : "source"}: ${markdownUrl(c.proof.url)}`);
      } else if (c.reason) out.push(`  - ${fr ? "Motif" : "Reason"}: ${markdownClean(c.reason, 260)}`);
    }
    out.push("");
  }
  if (report.geoV2?.controls.length) out.push(`_${markdownClean(v2Method(report, language), 80)}_`, "");
  out.push("", `## ${fr ? "Plan d'action" : "Action plan"}`, "");
  let i = 0;
  for (const action of report.actions) {
    const guide = actionGuide(action, language);
    out.push(`### ${++i}. ${channelName(action.pillar, language)} - ${markdownClean(guide.title, 150)}`);
    out.push(`- ${fr ? "Type" : "Type"}: ${action.kind === "observed_fix" ? (fr ? "constat observé" : "observed finding") : (fr ? "étape conditionnelle" : "conditional next step")}`);
    out.push(`- ${fr ? "Priorité" : "Priority"}: ${at(PRIORITIES[action.priority] || PRIORITIES.medium, language)}; ${fr ? "effort" : "effort"}: ${action.effort}; ${fr ? "risque" : "change risk"}: ${action.risk}; ${fr ? "responsable" : "owner"}: ${at(OWNERS[action.owner] || OWNERS.technical, language)}`);
    out.push(`- ${fr ? "Pourquoi" : "Why"}: ${markdownClean(guide.why)}`);
    if (action.proof) {
      out.push(`- ${fr ? "Preuve" : "Evidence"}: ${markdownClean(proofLabel(action, language), 100)} - ${markdownClean(action.proof.value)} (${date(action.proof.observedAt, language)})`);
      out.push(`- ${fr ? "Source" : "Source"}: ${markdownUrl(action.proof.sourceUrl)}`);
    } else out.push(`- ${fr ? "Preuve" : "Evidence"}: ${fr ? "aucun échec observé; connexion à autoriser" : "no measured failure; optional connection"}`);
    out.push("", ...guide.steps.map((step, index) => `${index + 1}. ${markdownClean(step, 400)}`));
    out.push("", `**${fr ? "Vérifier" : "Verify"}:** ${markdownClean(guide.verify)}`, "");
  }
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

function snapshotPlanActions(ordered: ReportAction[], language: ReportLanguage): PlanAction[] {
  return ordered.map(action => {
    const guide = pdfActionGuide(action, language);
    const label = action.code === "geo_v2_check" && action.checkId ? V2_ACTION_LABELS[action.checkId] : undefined;
    return {
      channel: action.pillar, title: label ? `${action.checkId} · ${at(label, language)}` : guide.title,
      owner: OWNERS[action.owner] ? at(OWNERS[action.owner], language) : (language === "fr" ? "À désigner" : "To assign"),
      priority: action.priority, effort: action.effort, conditional: action.kind === "next_step",
      evidence: action.kind === "observed_fix" && action.proof ? [action.proof.value, action.proof.note].filter(Boolean).join(" · ") : undefined,
      steps: guide.steps, verify: guide.verify,
    };
  });
}

export function renderActionPlanMarkdown(report: FreeReport360, language: ReportLanguage): string {
  singleSnapshot(report);
  return actionPlanMarkdown(report, snapshotPlanActions(rankedActions(report.actions), language), language);
}

export async function renderReportPdf(report: FreeReport360, language: ReportLanguage, options: ExportOptions = {}): Promise<Buffer> {
  singleSnapshot(report);
  const brand = options.brand ?? null;
  const fr = language === "fr";
  const name = brand?.name ?? "GTM Growth";
  const bandColor = brand?.accentColor ?? undefined;
  const hostname = new URL(report.sourceUrl).hostname;
  const pdf = new PDFDocument({ size: "A4", margin: 42, bufferPages: true, info: { Title: `${name} - ${fr ? "Rapport" : "Report"} 360° - ${hostname} - ${new Date(report.observedAt).toISOString().slice(0, 10)}`, Subject: "Public page evidence and reviewed actions", Creator: name } });
  registerReportFonts(pdf);
  const pieces: Buffer[] = [];
  pdf.on("data", (part: Buffer) => pieces.push(part));
  const completed = new Promise<Buffer>((resolve, reject) => { pdf.on("end", () => resolve(Buffer.concat(pieces))); pdf.on("error", reject); });
  const width = pdf.page.width, left = 42, usable = width - 84;
  const text = (v: unknown, max = 450): string => clean(v, max);
  const drawText = (value: string, x: number, y: number, options: PDFKit.Mixins.TextOptions = {}) => pdf.text(value, x, y, { width: usable, ...options });

  const heroInk = bandColor ? readableOn(bandColor) : paper.ink;
  pdf.fillColor(heroInk);
  drawReportHero(pdf, 170, left, name, brand ? null : houseLogo, bandColor);
  drawArtBand(pdf, "report", width - left - 140, 27, 140, 116);
  pdf.fillColor(heroInk).font("Inter-Bold").fontSize(29)
    .text(fr ? "Rapport gratuit 360°" : "Free 360° report", left, 73, { width: usable - 155 });
  const subtitle = brand?.tagline ?? (fr ? "Visibilité, acquisition et parcours client" : "Visibility, acquisition and the customer journey");
  pdf.fillColor(bandColor ? heroInk : paper.accent).font("Inter-Bold").fontSize(13)
    .text(hostname, left, 116, { width: usable - 150, height: 17, ellipsis: true });
  pdf.fillColor(bandColor ? heroInk : paper.muted).font("Inter").fontSize(9).text(subtitle, left, 140, { width: usable - 150, height: 25, ellipsis: true });
  pdf.fillColor(paper.muted).font("Inter").fontSize(9);
  drawText(`${fr ? "Page source" : "Source URL"} · ${text(report.sourceUrl, 300)}`, left, 181, { height: 34, ellipsis: true, link: report.sourceUrl });
  drawText(`${fr ? "Exécution de l’audit" : "Audit execution"} · ${date(report.observedAt, language)}    |    ${fr ? "Une page analysée" : "Single-page analysis"}`, left, 220);
  pdf.fillColor(paper.ink).font("Inter-Bold").fontSize(15);
  drawText(fr ? "Les cinq leviers" : "Five channels", left, 250);

  for (const [index, p] of report.pillars.entries()) {
    const column = index % 2, row = Math.floor(index / 2), w = (usable - 12) / 2;
    const x = left + column * (w + 12), y = 278 + row * 94;
    pdf.roundedRect(x, y, w, 88, 8).fill(paper.soft);
    drawArtBand(pdf, pillarArt[p.id], x, y, w, 31, channels[p.id].tint);
    pdf.fillColor(paper.ink).font("Inter-Bold").fontSize(11).text(channelName(p.id, language), x + 10, y + 35, { width: w - 20 });
    const value = p.id === "geo" ? (report.geoV2?.controls.length ? `${v2Counts(report).done}/42 ${fr ? "contrôles faits" : "checks done"}` : `${p.observedChecks ?? "—"}/42 ${fr ? "contrôles observés" : "checks observed"}`) : p.id === "seo" ? `${p.observedChecks ?? "-"} ${fr ? "contrôles" : "checks"}` : p.id === "social" ? `${p.observedCount ?? "-"} ${fr ? "liens sortants" : "outbound links"}` : (fr ? "Non mesuré" : "Not measured");
    pdf.fillColor(channels[p.id].color).font("Inter-Bold").fontSize(14).text(value, x + 10, y + 49, { width: w - 20 });
    const coverage = { measured: fr ? "Mesuré" : "Measured", partial: fr ? "Couverture partielle" : "Partial coverage", not_measured: fr ? "Données à connecter" : "Connection required" };
    pdf.fillColor(paper.muted).font("Inter").fontSize(8).text(coverage[p.coverage], x + 10, y + 72, { width: w - 24 });
  }
  if (report.pillars.length === 5) {
    const w = (usable - 12) / 2, x = left + w + 12, y = 466;
    const background = bandColor ?? paper.ink;
    pdf.roundedRect(x, y, w, 88, 9).fill(background);
    pdf.fillColor(readableOn(background)).font("Inter-Bold").fontSize(11)
      .text(fr ? "Calendrier des actions" : "Action schedule", x + 13, y + 10, { width: w - 24 });
    pdf.fontSize(14).text(fr ? "Ouvrir le Gantt" : "Open the Gantt chart", x + 13, y + 34, { width: w - 24 });
    pdf.font("Inter").fontSize(8).text(fr ? "Canaux, pilotes et validations" : "Channels, leads and approvals", x + 13, y + 57, { width: w - 24 });
    pdf.goTo(x, y, w, 88, "channel-gantt");
  }
  const ordered = rankedActions(report.actions);
  const fixes = ordered.filter(a => a.kind === "observed_fix");
  const priorities = (fixes.length ? fixes : report.actions).slice(0,3);
  pdf.fillColor(paper.ink).font("Inter-Bold").fontSize(14).text(fr ? "Actions prioritaires" : "Priority actions", left, 579);
  if (!priorities.length) pdf.font("Inter").fontSize(10).fillColor(paper.muted)
    .text(fr ? "Aucune correction observée dans ce relevé." : "No observed fixes in this snapshot.", left, 612);
  let y = 612;
  for (const [index, action] of priorities.entries()) {
    const g = pdfActionGuide(action, language);
    pdf.fillColor(channels[action.pillar].color).font("Inter-Bold").fontSize(10).text(`${index + 1}. ${channelName(action.pillar, language)} - ${text(g.title, 95)}`, left, y, { width: usable });
    y += 26;
  }
  pdf.fillColor(paper.muted).font("Inter").fontSize(8).text(fr ? "Une mesure à vérifier ne compte jamais comme un zéro. Les corrections restent des propositions à valider." : "A measurement still to verify never counts as zero. Every change requires review.", left, 721, { width: usable });

  drawMetrics(pdf, report, language, V2_CATEGORY_NAMES);

  // Source-linked editorial reconstruction: deliberately NO fabricated screenshot.
  pdf.addPage();
  drawArtBand(pdf, "search", left, 16, usable, 30, channels.seo.tint);
  pdf.fillColor(paper.ink).font("Inter-Bold").fontSize(17)
    .text(fr ? "La page, illustrée par les faits" : "Your page, illustrated from evidence", left, 58, { width: usable });
  pdf.fillColor(paper.muted).font("Inter").fontSize(9)
    .text(fr ? "Aperçu reconstitué du HTML observé — pas une capture d'écran du navigateur." : "Preview reconstructed from observed HTML — not a browser screenshot.", left, 88, { width: usable });
  const preview = report.sourcePreview;
  pdf.roundedRect(left, 126, usable, 208, 12).fill(paper.soft);
  pdf.roundedRect(left + 17, 144, usable - 34, 29, 7).fill("#E8E1F8");
  for (const [i, color] of ["#E9738C", "#ECC06C", "#77C7AD"].entries()) {
    pdf.circle(left + 31 + i * 14, 159, 3.7).fill(color);
  }
  pdf.fillColor(paper.ink).fontSize(8)
    .text(text(report.sourceUrl, 105), left + 103, 153, { width: usable - 133, ellipsis: true });
  pdf.fillColor(paper.muted).font("Inter").fontSize(8)
    .text(fr ? "Aperçu du résultat de recherche" : "Search-result snippet preview", left + 27, 188);
  pdf.fillColor(paper.accent).font("Inter-Bold").fontSize(14)
    .text(text(preview?.title || (fr ? "Titre non détecté" : "No title found"), 115), left + 27, 211, { width: usable - 58, ellipsis: true, height: 34 });
  pdf.fillColor(paper.ink).font("Inter").fontSize(10)
    .text(text(preview?.description || (fr ? "Description non détectée" : "No description found"), 200), left + 27, 254, { width: usable - 58, height: 53, ellipsis: true });
  pdf.fillColor(paper.ink).font("Inter-Bold").fontSize(13)
    .text(fr ? "Structure des titres observée" : "Observed heading outline", left, 366, { width: usable });
  const observedHeadings = [
    ["H1", preview?.heading || (fr ? "Aucun H1 trouvé" : "No H1 found")],
    ...(preview?.subheadings ?? []).slice(0, 4).map(value => ["H2", value]),
  ];
  for (const [index, [tag, value]] of observedHeadings.entries()) {
    const rowY = 407 + index * 50;
    pdf.roundedRect(left, rowY, usable, 42, 7).fill(index === 0 ? "#EBE3FC" : "#F6F2FF");
    pdf.fillColor(paper.accent).font("Inter-Bold").fontSize(10)
      .text(tag, left + 13, rowY + 14, { width: 31 });
    pdf.fillColor(paper.ink).font(index === 0 ? "Inter-Bold" : "Inter").fontSize(10)
      .text(text(value, 180), left + 55, rowY + 12, { width: usable - 70, height: 24, ellipsis: true });
  }
  pdf.fillColor(paper.muted).font("Inter").fontSize(9)
    .text(fr ? "Capture Playwright authentique : domaine vérifié et autorisation du propriétaire requis." : "Authentic Playwright screenshot requires verified domain ownership and approval.", left, 689, { width: usable });

  // All 42 AI visibility (GEO v2) checks: visible coverage, explicit unknowns, no private points.
  pdf.addPage();
  drawArtBand(pdf, "geo", left, 16, usable, 30, channels.geo.tint);
  const continuation = (title: string) => {
    pdf.addPage();
    drawArtBand(pdf, title === ledgerTitle ? "geo" : "apply_mode", left + usable - 135, 13, 135, 36);
    pdf.fillColor(paper.accent).font("Inter-Bold").fontSize(8).text(title, left, 30, { width: usable });
  };
  const ledgerTitle = fr ? "VISIBILITÉ IA · CONTRÔLES ET PREUVES" : "AI VISIBILITY · CHECKS AND EVIDENCE";
  let ledgerY = 56;
  pdf.fillColor(paper.ink).font("Inter-Bold").fontSize(16)
    .text(fr ? "Visibilité IA — 42 contrôles et preuves" : "AI visibility — 42 checks and evidence", left, ledgerY, { width: usable });
  pdf.fillColor(paper.accent).font("Inter-Bold").fontSize(10)
    .text(v2Summary(report, language), left, ledgerY + 30, { width: usable });
  pdf.fillColor(paper.muted).font("Inter").fontSize(8.5)
    .text(`${v2ScoreNote(report, language)} ${fr ? "Vérifiez chaque preuve avant toute décision." : "Review each proof before acting."}`, left, pdf.y + 6, { width: usable });
  ledgerY = pdf.y + 16;
  for (const category of categoryKeys(report, V2_CATEGORY_NAMES)) {
    const controls = report.geoV2?.controls.filter(control => control.category === category) ?? [];
    if (!controls.length) continue;
    const categoryName = V2_CATEGORY_NAMES[category] ? at(V2_CATEGORY_NAMES[category],language) : category;
    let headingNeeded = true;
    for (const control of controls) {
      const observed = control.status === "measured";
      const title = v2Title(control.controlId,control.title,language);
      const evidence = observed ? control.proof?.value : control.reason;
      const source = observed ? control.proof?.url : null;
      const contentWidth = usable-58;
      pdf.font("Inter-Bold").fontSize(9);
      const titleH = pdf.heightOfString(title,{width:usable-178});
      pdf.font("Inter").fontSize(8);
      const body = evidence || (fr ? "Preuve complémentaire requise" : "Additional evidence required");
      const bodyH = pdf.heightOfString(body,{width:contentWidth});
      const sourceH = source ? pdf.heightOfString(source,{width:contentWidth})+4 : 0;
      const rowH = titleH + bodyH + sourceH + 19;
      if (ledgerY + rowH + (headingNeeded ? 20 : 0) > 745) { continuation(ledgerTitle); ledgerY=54; headingNeeded=true; }
      if (headingNeeded) {
        pdf.fillColor(paper.ink).font("Inter-Bold").fontSize(11).text(categoryName,left,ledgerY,{width:usable});
        ledgerY+=20; headingNeeded=false;
      }
      pdf.roundedRect(left,ledgerY,usable,rowH,5).fill(observed ? "#F3F0FB" : "#FAF8FE");
      pdf.fillColor(paper.accent).font("Inter-Bold").fontSize(9).text(control.controlId,left+8,ledgerY+5,{width:32});
      pdf.fillColor(paper.ink).text(title,left+43,ledgerY+5,{width:usable-178});
      pdf.fillColor(paper.muted).font("Inter").fontSize(8).text(v2Status(control,language),left+usable-128,ledgerY+5,{width:120,align:"right"});
      pdf.text(body,left+43,ledgerY+titleH+9,{width:contentWidth});
      if (source) pdf.fillColor(paper.accent).text(source,left+43,ledgerY+titleH+bodyH+13,{width:contentWidth,link:source});
      ledgerY+=rowH+4;
    }
    ledgerY += 6;
  }
  if (report.geoV2?.controls.length) {
    if (ledgerY + 14 > 743) { continuation(ledgerTitle); ledgerY = 56; }
    pdf.fillColor(paper.muted).font("Inter").fontSize(7.5).text(v2Method(report, language), left, ledgerY, { width: usable });
  }

  drawPublicDetails(pdf, report, language);

  // Each action receives a readable proof/steps card. New page, no clipped rows.
  const actionsTitle = fr ? "FICHES ACTIONS" : "ACTION DETAILS";
  if (report.actions.length) continuation(actionsTitle);
  else pdf.addPage();
  y = 55;
  for (const [index, action] of ordered.entries()) {
    const g = pdfActionGuide(action, language);
    const proof = action.proof;
    const x = left + 14, w = usable - 28;
    const body = [
      `${fr ? "Pourquoi" : "Why"}: ${text(g.why, 220)}`,
      ...g.steps.map((step, i) => `${i + 1}. ${text(step, 210)}`),
      `${fr ? "Vérifier" : "Verify"}: ${text(g.verify, 220)}`,
    ];
    if (proof) body.push([proofLabel(action, language), proof.value, proof.note, proof.sourceUrl, date(proof.observedAt, language)].filter(Boolean).join(" · "));
    pdf.font("Inter").fontSize(8.1);
    const bodyHeight = pdf.heightOfString(body.join("\n"), { width: w, lineGap: 2 });
    pdf.font("Inter-Bold").fontSize(12);
    const title = text(g.title, 150);
    const titleHeight = pdf.heightOfString(title, { width: w });
    const detailsY = 31 + titleHeight;
    const h = Math.max(169, detailsY + 28 + bodyHeight);
    if (y + h > 748) { continuation(actionsTitle); y = 55; }
    pdf.roundedRect(left, y, usable, h, 9).fill(paper.soft);
    pdf.rect(left, y + 4, 5, h - 8).fill(channels[action.pillar].color);
    pdf.fillColor(channels[action.pillar].color).font("Inter-Bold").fontSize(8)
      .text(`${index + 1} / ${report.actions.length}  ${channelName(action.pillar, language)}  |  ${action.kind === "observed_fix" ? (fr ? "CONSTAT" : "OBSERVED") : (fr ? "À CONNECTER" : "CONDITIONAL")}`, x, y + 10, { width: w });
    pdf.fillColor(paper.ink).font("Inter-Bold").fontSize(12).text(title, x, y + 26, { width: w });
    pdf.fillColor(paper.muted).font("Inter").fontSize(8)
      .text(`${fr ? "Priorité" : "Priority"}: ${at(PRIORITIES[action.priority] || PRIORITIES.medium, language)}  |  ${fr ? "Responsable" : "Owner"}: ${at(OWNERS[action.owner] || OWNERS.technical, language)}  |  ${fr ? "Effort" : "Effort"}: ${fr ? RISK_FR[action.effort] : action.effort}  |  ${fr ? "Risque" : "Risk"}: ${fr ? RISK_FR[action.risk] : action.risk}`, x, y + detailsY, { width: w });
    pdf.fillColor(paper.ink).font("Inter").fontSize(8.1).text(body.join("\n"), x, y + detailsY + 16, { width: w, lineGap: 2 });
    y += h + 13;
  }
  if (y > 688) { pdf.addPage(); y = 65; }
  pdf.fillColor(paper.ink).font("Inter-Bold").fontSize(13).text(fr ? "Méthode et limites" : "Method and limitations", left, y + 12);
  pdf.fillColor(paper.muted).font("Inter").fontSize(9).text(fr
    ? "Source : lecture HTTP d'une page et 42 contrôles de visibilité IA, les contrôles à vérifier étant distingués. L'aperçu est reconstitué, sans capture d'écran réelle. Aucune citation IA, conversion CRM, backlink entrant ni amélioration avant/après n'est déduite. La note sur 100 n'est calculée qu'une fois les 42 contrôles faits, avec l'accord du propriétaire du site."
    : "Source: one HTTP page read and 42 AI visibility checks, with checks still to verify kept separate. The preview is reconstructed, not an actual screenshot. No AI citation, CRM conversion, inbound backlink or before/after improvement is inferred. The score out of 100 is only calculated once all 42 checks are done, with the site owner's consent.", left, y + 40, { width: usable, lineGap: 3 });

  const actions = snapshotPlanActions(ordered, language);
  drawChannelGantt(pdf, actions, language);
  drawActionAppendix(pdf, actionPlanMarkdown(report, actions, language), language, options.workspaceUrl);

  const pages = pdf.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    pdf.switchToPage(i);
    pdf.strokeColor(paper.line).lineWidth(0.7).moveTo(left, 776).lineTo(width - left, 776).stroke();
    pdf.fillColor(paper.muted).font("Inter").fontSize(7.5)
      .text(`${name} | ${methodLabel(report.method, language)}`, left, 784, { height: 11, lineBreak: false });
    pdf.text(`${i + 1} / ${pages.count}`, width - 85, 784, { width: 42, height: 11, align: "right", lineBreak: false });
  }
  pdf.end();
  return completed;
}
