import { proposedWindow } from "./action-plan.js";

// Published allocations, verified against the approved versioned grid in tests.
// Public snapshots intentionally omit the actual (possibly partial) points earned.
const allocations = {
  R: [3,4,3,2,2], L: [3,2,2,3,2,2], J: [3,2,3,2,2,2], M: [3,2,2,2,1],
  C: [3,3,2,2,2,2,2,2], B: [3,2,2,2,1], D: [3,3,2], P: [4,3,3,2],
};
// Count potential impact only for changes that address the control's measured
// object. A raw link count cannot predict contextual C08 or an indexing intent.
const seoControl = { title:"M01", description:"M02", canonical:"M03", open_graph:"M04" };
const controlId = action => action.checkId || seoControl[action.code];
const percent = (n,d) => d ? Math.round(n * 100 / d) : null;
export function controlStats(controls = []) {
  let passed = 0, review = 0, na = 0;
  for (const row of controls) {
    if (row.status === "measured" && row.outcome === "pass") passed++;
    else if (row.status === "measured" && row.outcome === "review") review++;
    else if (row.status === "not_applicable") na++;
  }
  const proved = passed + review, total = controls.length;
  return { total, proved, passed, review, pending: total - proved - na, na,
    coverage: percent(proved,total), compliance: percent(passed,proved) };
}
function estimatedImpact(report, action) {
  if (action.kind !== "observed_fix" || !["v2.0.0","v2.1.0"].includes(report.geoV2?.gridVersion)) return null;
  const id = controlId(action);
  const match = report.geoV2.controls.find(row => row.controlId === id);
  if (match?.status !== "measured") return null;
  if (match.outcome === "pass") return 0;
  return match.outcome === "review" ? allocations[id[0]]?.[Number(id.slice(1))-1] ?? null : null;
}
export function impactLabel(report, action, lang) {
  const fr = lang === "fr", amount = estimatedImpact(report, action), id = controlId(action);
  if (amount === null) return fr ? "Gain GEO non chiffrable avec les preuves disponibles." : "GEO gain cannot be quantified from the available evidence.";
  if (amount === 0) return fr ? `0 point GEO additionnel · ${id} déjà conforme dans cette édition.` : `0 additional GEO points · ${id} already passed in this edition.`;
  const shared = report.actions.some(other => other.id !== action.id && other.kind === "observed_fix" && controlId(other) === id);
  return fr ? `Gain GEO estimé · jusqu’à ${amount} point${amount > 1 ? "s" : ""} (${id}), à confirmer après recontrôle.${shared ? " Même contrôle, gain non cumulable." : ""}`
    : `Estimated GEO gain · up to ${amount} point${amount > 1 ? "s" : ""} (${id}), subject to retesting.${shared ? " Shared control, count once." : ""}`;
}

const groups = [
  ["llms","Documentation llms.txt","llms.txt documentation"],
  ["markup","Balisage structuré","Structured data"],
  ["identity","Identité et URL canonique","Identity and canonical URL"],
  ["content","Contenu et présentation","Content and presentation"],
  ["discovery","Exploration et découverte IA","Crawling and AI discovery"],
];
function groupOf(action) {
  const id = controlId(action) || "";
  if (id.startsWith("L")) return "llms";
  if (id.startsWith("J") || ["schema","jsonld"].includes(action.code)) return "markup";
  if (id.startsWith("B") || ["M03","M04"].includes(id)) return "identity";
  if (/^[RDP]/.test(id) || id === "M05" || ["robots","x_robots"].includes(action.code) || action.pillar === "ai") return "discovery";
  return "content";
}
function dates(report, start, end, lang) {
  const date = new Date(report.observedAt);
  if (!Number.isFinite(date.getTime())) return ["—","—"];
  const parts = new Intl.DateTimeFormat("en-CA",{timeZone:lang === "fr" ? "Europe/Paris":"UTC",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
  const value = key => Number(parts.find(part => part.type === key)?.value);
  const day = Date.UTC(value("year"),value("month")-1,value("day"));
  const format = new Intl.DateTimeFormat(lang === "fr" ? "fr-FR":"en-GB",{timeZone:"UTC",year:"numeric",month:"short",day:"numeric"});
  return [(start-1)*7,end*7-1].map(offset => format.format(new Date(day+offset*86400000)));
}
export function actionDates(report, action, lang) {
  const [start,end] = proposedWindow(action);
  return dates(report,start,end,lang).join(" – ");
}

function accessRows(report, stats, fr) {
  const count = report.clientContext?.declaredLocationCount;
  const locations = Number.isSafeInteger(count) && count > 0 ? (fr ? `les ${count} établissements déclarés par le client` : `the ${count} client-declared locations`) : (fr ? "chaque établissement autorisé" : "each authorised location");
  const pending = stats.total ? String(stats.pending) : null;
  const ownership = fr
    ? (pending === "0" ? "Vérifier la propriété et recueillir l’accord de publication." : pending ? `Autoriser la collecte des preuves manquantes pour les ${pending} contrôles en attente. Certains exigent des sources indépendantes ou un rendu vérifié.` : "Autoriser les mesures nécessitant une preuve de propriété.")
    : (pending === "0" ? "Verify ownership and obtain publication consent." : pending ? `Authorise collection of missing evidence for the ${pending} pending controls. Some require independent sources or verified rendering.` : "Authorise measurements requiring proof of ownership.");
  return (fr ? [
    ["gsc","Google Search Console","Consulter les requêtes, les pages et les pays, avec clics et impressions pour la propriété et la période autorisées.","Responsable SEO · accès en lecture"],
    ["gtm","Google Tag Manager","Inventorier les balises et déclencheurs du conteneur publié et confirmer la présence éventuelle d’anciennes balises Universal Analytics (UA).","Responsable analytics · lecture du conteneur"],
    ["gbp","Google Business Profile",`Examiner les avis pour ${locations} et vérifier les fiches correspondantes.`,"Responsable du réseau · accès aux fiches"],
    ["ownership","Preuve de propriété du domaine",ownership + " Un score public exige des preuves pour tous les contrôles applicables et l’accord du propriétaire.","Propriétaire du domaine · vérification et accord"],
  ] : [
    ["gsc","Google Search Console","Review queries, pages and countries, with clicks and impressions for the authorised property and period.","SEO lead · read access"],
    ["gtm","Google Tag Manager","Inventory tags and triggers in the published container and confirm any legacy Universal Analytics (UA) tags.","Analytics lead · container read access"],
    ["gbp","Google Business Profile",`Review customer feedback for ${locations} and verify the corresponding profiles.`,"Local operations lead · profile access"],
    ["ownership","Domain ownership evidence",ownership + " A public score requires evidence for every applicable control and owner consent.","Domain owner · verification and consent"],
  ]).map(([id,title,unlock,owner]) => ({id,title,unlock,owner}));
}
export function decisionBrief(report, lang) {
  const fr = lang === "fr", actions = report.actions || [];
  const stats = controlStats(report.geoV2?.controls);
  const fixes = actions.filter(a => a.kind === "observed_fix");
  const rank = { critical:0,high:1,medium:2,low:3 };
  const seen = new Set(), top = [];
  for (const action of [...fixes].sort((a,b) => rank[a.priority]-rank[b.priority] || (estimatedImpact(report,b) ?? -1)-(estimatedImpact(report,a) ?? -1))) {
    const key = controlId(action) || action.id;
    if (!seen.has(key)) { seen.add(key); top.push(action); }
    if (top.length === 3) break;
  }
  const workstreams = groups.map(([id,f,e]) => ({id,title:fr?f:e,actions:fixes.filter(action => groupOf(action) === id)})).filter(group => group.actions.length);
  const supplemental = (fr ? [
    ["citability","Citabilité","Les 12 méthodes de citabilité relèvent d’une analyse complémentaire, hors périmètre de la lecture publique."],
    ["risks","Risques de contenu","Le texte masqué et le bourrage de mots-clés nécessitent un diagnostic complémentaire."],
    ["engines","Préparation par moteur","La préparation par moteur et les citations effectivement obtenues se mesurent séparément."],
  ] : [
    ["citability","Citability","The 12 citability methods belong to a separate assessment outside this public read."],
    ["risks","Content risks","Hidden text and keyword stuffing require a separate diagnostic."],
    ["engines","Engine readiness","Readiness for each engine and actual citations are assessed separately."],
  ]).map(([id,title,description]) => ({id,title,description}));
  const schedule = (fr ? [
    ["Cadrage et priorités","Responsable du site","Rapport, CMS et équipe SEO","Valider les trois priorités, attribuer les chantiers et confirmer les accès."],
    ["Premières corrections","Équipes technique et contenu","CMS de test et dépôt du site","Préparer les corrections retenues, faire relire les changements et les appliquer après validation."],
    ["Vérification des mesures","Responsable analytics et réseau","Search Console, GTM et fiches autorisées","Vérifier les balises, les indicateurs et les avis dans les propriétés autorisées."],
    ["Recontrôle et décision","Propriétaire du domaine","Preuve de propriété et autorisations","Rejouer les contrôles concernés, documenter les écarts et décider de la publication."],
  ] : [
    ["Scope and priorities","Site owner","Report, CMS and SEO team","Confirm the top priorities, assign workstreams and agree access."],
    ["Initial fixes","Technical and content teams","Staging CMS and site repository","Prepare selected fixes, review changes and apply them after approval."],
    ["Measurement checks","Analytics and local leads","Search Console, GTM and authorised profiles","Verify tags, metrics and reviews in the authorised properties."],
    ["Retest and decision","Domain owner","Ownership evidence and permissions","Retest affected controls, document changes and decide on publication."],
  ]).map(([phase,owner,access,task],i) => { const [from,to] = dates(report,i+1,i+1,lang); return {phase,from,to,owner,access,task}; });
  return { stats, top, workstreams, conditional:actions.filter(a => a.kind === "next_step"), access:accessRows(report,stats,fr), supplemental, schedule };
}

export function controlExplanation(control, lang) {
  const fr = lang === "fr", proof = control.proof;
  if (control.status !== "measured" || !proof) return "";
  if (["R02","R05"].includes(control.controlId)) {
    if (!proof.robots) {
      // v2.0's "wildcard=true" also represented RFC default access if there
      // was no wildcard group. An empty list proves no matching named policy.
      if (control.controlId === "R05" && /; specific=\[\]; unspecified bots inherit fallback$/.test(proof.value || "")) {
        return fr ? "Aucun groupe nommé pour les robots de citation sur ce chemin. Cette édition regroupe la règle * et l’accès implicite dans la même valeur de repli." : "No named group was recorded for citation bots on this path. This edition combined wildcard and implicit default access into one fallback value.";
      }
      return fr ? "La preuve de cette édition ne distingue pas les groupes nommés et les règles de repli pour chaque robot." : "This edition’s evidence does not distinguish named and fallback rules for every bot.";
    }
    const source = { explicit:fr?"groupe nommé":"named group", wildcard:fr?"groupe *":"wildcard group", default:fr?"règle implicite":"implicit default" };
    return proof.robots.decisions.map(row => `${row.bot} · ${source[row.source]} · ${row.allowed == null ? "?" : row.allowed ? (fr?"autorisé":"allowed") : (fr?"bloqué":"blocked")}`).join(" / ");
  }
  if (control.controlId !== "B03" || control.outcome !== "review") return "";
  let social = proof.social;
  if (!social) {
    const value = String(proof.value || "");
    const prefix = "Social outbound links: ";
    try {
      const rows = value.startsWith(prefix) ? JSON.parse(value.slice(prefix.length)) : null;
      if (Array.isArray(rows) && rows.every(row => typeof row.platform === "string" && typeof row.url === "string" && Array.isArray(row.sources) && row.sources.length && row.sources.every(source => ["anchor","schema_sameAs"].includes(source)))) {
        const platforms = [...new Set(rows.map(row => row.platform))];
        social = {profileCount:rows.length,
          missingSameAs:rows.filter(row => !row.sources.includes("schema_sameAs")).map(row => row.platform),
          missingAnchor:rows.filter(row => !row.sources.includes("anchor")).map(row => row.platform),
          conflictingPlatforms:platforms.filter(platform => new Set(rows.filter(row => row.platform === platform).map(row=>row.url)).size > 1)};
      }
    } catch { /* Truncated historical proof cannot identify a particular missing URL. */ }
  }
  if (!social) return fr ? "Critère à vérifier · une URL par plateforme, présente à la fois dans les liens visibles et dans sameAs. La preuve conservée ne permet pas d’isoler l’écart." : "Verify one URL per platform, present in both visible links and sameAs. The retained evidence cannot isolate the discrepancy.";
  if (!social.profileCount) return fr ? "Aucun profil social relevé dans les sources examinées." : "No social profiles observed in the inspected sources.";
  const list = [];
  if (social.missingSameAs.length) list.push((fr?"Déclaration sameAs manquante":"Missing sameAs declaration")+" · "+[...new Set(social.missingSameAs)].join(", "));
  if (social.missingAnchor.length) list.push((fr?"Lien visible manquant":"Missing visible anchor")+" · "+[...new Set(social.missingAnchor)].join(", "));
  if (social.conflictingPlatforms.length) list.push((fr?"Plusieurs URL pour une plateforme":"Multiple URLs for a platform")+" · "+social.conflictingPlatforms.join(", "));
  return list.length ? list.join(". ") : (fr ? "Le constat enregistré est à examiner avec sa preuve d’origine." : "Review the recorded outcome with its original evidence.");
}
