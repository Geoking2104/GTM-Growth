import { renderLocalSeoPreview } from "../local-seo-preview.js";
import { renderPublicEvidence } from "./public-evidence.js";
import { openLocalDashboard } from "./local-dashboard-entry.js";
/** Unauthenticated, evidence-led free read shared by French and English shells. */
import { normalisePublicUrl, rankRecommendations, explainRecommendation } from "./public-read-model.js";
import { translateLiveTables } from "../fr/server-tables.js";
import { renderJourneyPreview } from "./customer-journey.js";
import { renderFreeReport360 } from "./report360.js";
import { renderReportInvitation } from "./report-invite.js";
import { renderImpactTimeline } from "./impact-timeline.js";
import { requestPublicRead, auditStatusText } from "../audit-client.js";

const COPY = {
  fr: {
    loading: "Analyse de la page publique en cours…", invalid: "Saisissez une URL de site public valide (ex. https://exemple.fr).",
    unavailable: "La lecture est momentanément indisponible. Réessayez dans un instant ; aucune donnée fictive n’est affichée.",
    analyzed: "PAGE ANALYSÉE", intro: "Préparation technique d’une seule page, pas visibilité réelle dans les réponses IA.",
    score: "VISIBILITÉ IA · 42 CONTRÔLES", scoreNote: "Visibilité IA d’une seule page ; la note sur 100 n’est calculée qu’avec les 42 contrôles faits, et n’est publiée qu’avec l’accord du propriétaire.",
    scoreMissing: "Note sur 100 : pas encore calculée", scoreProgress: "contrôles faits · note sur 100 quand les 42 le sont", v2Observed: "contrôles de visibilité IA observés", v2Unknown: "contrôles à vérifier", v2Needs: "constats vérifiés à corriger",
    pass: "contrôles validés", attention: "points à améliorer", scoreGain: "points théoriquement récupérables",
    gainsNote: "Les contrôles inconnus ne sont pas des échecs. Aucun gain de points ou de trafic n'est promis.",
    observed: "Ce que nous avons réellement observé", evidence: "PREUVES", noMeasurements: "Aucun contrôle détaillé disponible pour cette page.",
    technical: "Voir les mesures techniques", social: "Profils sociaux repérés", socialEmpty: "Aucun lien vers un profil social repéré sur cette page.",
    socialNote: "Liens sortants et identités déclarées uniquement · les backlinks entrants ne sont pas vérifiés.",
    engines: "Moteurs et assistants concernés", enginesNote: "Logos indicatifs. Aucun moteur n’a été interrogé ; citations, positions et trafic ne sont pas mesurés.",
    actionEyebrow: "VOTRE PLAN PERSONNALISÉ", actionTitle: "Que corriger en premier ?", actionIntro: "Plusieurs pistes sont calculées à partir des échecs réellement observés.",
    recommend: "✨ L’IA recommande", recommends: "L’IA recommande", algorithmNote: "Classement automatique et explicable des contrôles mesurés, sans génération de réponse par un LLM.",
    quick: "Gains rapides", blockers: "Blocages", journey: "Intentions clients", impact: "Impact potentiel", ai: "Découverte IA", topThree: "3 actions à examiner en priorité", copyFix: "Copier la correction", copiedFix: "Correction copiée", copyFailed: "Impossible de copier", fixCount: "options analysées", noFixes: "Aucun correctif étayé par cette lecture.",
    possible: "Effet possible", points: "pts GEO possibles", blocker: "Blocage prioritaire", effort: "Effort", easy: "Faible", medium: "Modéré", hard: "Élevé",
    proof: "Voir la preuve et l’effet", proofSource: "Constat technique du contrôle", doThis: "Comment agir", continue: "Me guider pour corriger", consent: "Toute modification exige votre validation dans votre espace.",
    limitation: "Diagnostic public : une page et ses ressources accessibles. Pas d’accès Google Analytics, Search Console ou Bing Webmaster sans connexion autorisée.",
    nextStepTitle: "Passez à l’étape suivante", nextStepBody: "Créez votre compte pour retrouver ce rapport, démarrer le démarrage guidé et les analyses détaillées de vos domaines autorisés.",
    nextStepCta: "Créer mon compte et garder ce rapport", nextStepNote: "L’analyse reste gratuite et sans compte ; le compte sert uniquement à aller plus loin.",
    nextStepExisting: "J’ai déjà un compte", nextStepSignin: "Me connecter",
    nextStepSavedBody: "Votre rapport de {domain} sera repris tel quel dans votre espace : aucune nouvelle analyse à lancer.",
    retry: "Vérifiez l’URL et les règles d’accès du site avant de relancer l’analyse.",
  },
  en: {
    loading: "Analysing the public page…", invalid: "Enter a valid public website URL (e.g. https://example.com).",
    unavailable: "The read is temporarily unavailable. Please try again; no invented results are displayed.",
    analyzed: "ANALYSED PAGE", intro: "Technical readiness of one page, not actual visibility in AI answers.",
    score: "AI VISIBILITY · 42 CHECKS", scoreNote: "AI visibility of one page; the score out of 100 is only calculated once all 42 checks are done, and only published with the owner’s consent.",
    scoreMissing: "Score out of 100: not calculated yet", scoreProgress: "checks done · score out of 100 once all 42 are", v2Observed: "AI visibility checks observed", v2Unknown: "checks still to verify", v2Needs: "measured findings to review",
    pass: "checks passed", attention: "areas to improve", scoreGain: "theoretically recoverable points",
    gainsNote: "Unknown controls are not failed checks. No points or traffic gain is promised.",
    observed: "What we actually observed", evidence: "EVIDENCE", noMeasurements: "No detailed checks available for this page.",
    technical: "See technical measurements", social: "Social profiles found", socialEmpty: "No social profile link found on this page.",
    socialNote: "Outbound links and declared identities only · inbound backlinks are not checked.",
    engines: "Relevant engines and assistants", enginesNote: "Illustrative logos. No engine was queried; citations, rankings and traffic were not measured.",
    actionEyebrow: "YOUR PERSONAL ACTION PLAN", actionTitle: "What should you fix first?", actionIntro: "Multiple options are calculated from the actual observed failures.",
    recommend: "✨ AI recommends", recommends: "AI recommends", algorithmNote: "Automatic, explainable ranking of measured checks. No LLM response is generated.",
    quick: "Quick wins", blockers: "Blockers", journey: "Customer intent", impact: "Potential impact", ai: "AI discovery", topThree: "3 actions to review first", copyFix: "Copy fix", copiedFix: "Fix copied", copyFailed: "Could not copy", fixCount: "options assessed", noFixes: "No evidence-backed fixes from this read.",
    possible: "Possible effect", points: "possible GEO pts", blocker: "Priority blocker", effort: "Effort", easy: "Low", medium: "Moderate", hard: "High",
    proof: "See evidence and effect", proofSource: "Raw technical finding", doThis: "How to act", continue: "Guide me through the fix", consent: "Any change requires your approval in your workspace.",
    limitation: "Public diagnostic: one page and accessible resources. No Google Analytics, Search Console or Bing Webmaster access without authorised sign-in.",
    nextStepTitle: "Take the next step", nextStepBody: "Create your account to find this report again, guided onboarding and the detailed analysis of your authorised domains.",
    nextStepCta: "Create my account and keep this report", nextStepNote: "The public read stays free with no account; the account is only needed to go further.",
    nextStepExisting: "I already have an account", nextStepSignin: "Sign in",
    nextStepSavedBody: "Your {domain} report will be picked up as-is in your workspace: no new analysis to run.",
    retry: "Check the URL and site access rules before running the read again.",
  },
};

const ENGINES = [
  ["Google", "../assets/ai-engines/google.svg"],
  ["Bing", "../assets/ai-engines/bing.svg"],
  ["ChatGPT", "../assets/ai-engines/openai.svg"],
  ["Gemini", "../assets/ai-engines/gemini.svg"],
  ["Perplexity", "../assets/ai-engines/perplexity.png"],
  ["Claude", "../assets/ai-engines/claude.svg"],
];

function el(tag, className = "", value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = String(value);
  return node;
}
function image(src, label) {
  const img = el("img"); img.src = src; img.alt = ""; img.width = 23; img.height = 23; img.loading = "lazy";
  const wrap = el("span", "public-engine"); wrap.setAttribute("aria-label", label);
  wrap.append(img, el("span", "", label)); return wrap;
}
function safeNumber(value, max = 100) { return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(max, Math.round(value))) : null; }

function socialPanel(data, copy) {
  const panel = el("section", "public-panel public-social");
  panel.append(el("h2", "", copy.social));
  const profiles = Array.isArray(data.socialProfiles) ? data.socialProfiles : [];
  if (profiles.length) {
    const links = el("div", "public-social-links");
    for (const profile of profiles) {
      try {
        const url = new URL(profile.url);
        if (!["https:", "http:"].includes(url.protocol)) continue;
        const link = el("a", "public-social-link", profile.platform);
        link.href = url.href; link.target = "_blank"; link.rel = "noopener noreferrer"; links.append(link);
      } catch { /* Ignore malformed API data. */ }
    }
    if (links.children.length) panel.append(links);
    else panel.append(el("p", "public-description", copy.socialEmpty));
  } else panel.append(el("p", "public-description", copy.socialEmpty));
  panel.append(el("p", "public-micro", copy.socialNote)); return panel;
}

function technicalTables(data, lang, copy) {
  const details = el("details", "public-panel public-details");
  details.append(el("summary", "", copy.technical));
  const tables = (lang === "fr" ? translateLiveTables(data.tables || []) : (data.tables || []))
    .filter((table) => !table.sample && table.rows?.length);
  for (const table of tables) {
    const group = el("div", "public-table-group"); group.append(el("h3", "", table.title));
    const list = el("ul");
    for (const row of table.rows) {
      const item = el("li", `public-status-${row.status === "pass" ? "pass" : row.status === "fail" ? "fail" : "warn"}`);
      item.append(el("strong", "", row.label), document.createTextNode(` : ${row.value}`));
      list.append(item);
    }
    group.append(list); details.append(group);
  }
  return details;
}

function recommendationCard(fix, lang, copy, index) {
  const info = explainRecommendation(fix, lang);
  const card = el("li", "public-action-card");
  const head = el("div", "public-action-head");
  head.append(el("span", "public-action-index", String(index + 1)), el("h3", "", info.title));
  card.append(head);
  const effect = el("p", "public-action-effect", `${copy.possible} : ${info.effect}`);
  card.append(effect);
  const tags = el("div", "public-action-tags");
  const points = safeNumber(fix.points, 100);
  if (fix.priority === "critical") tags.append(el("span", "public-pill public-pill-alert", copy.blocker));
  else if (points !== null && points > 0) tags.append(el("span", "public-pill public-pill-good", `+${points} ${copy.points}`));
  tags.append(el("span", "public-pill", `${copy.effort} : ${copy[info.effort]}`));
  card.append(tags);
  const details = el("details", "public-action-details");
  details.append(el("summary", "", copy.proof));
  details.append(el("p", "", `${copy.doThis} : ${info.steps}`));
  if (fix.evidence) {
    const proof = el("p", "public-action-evidence");
    proof.append(el("strong", "", `${copy.proofSource} : `));
    const value = el("span", "", fix.evidence); value.lang = "en"; proof.append(value); details.append(proof);
  }
  card.append(details);
  const copyButton = el("button", "public-rank-mode", copy.copyFix);
  copyButton.type = "button";
  copyButton.onclick = async () => {
    try {
      await navigator.clipboard.writeText(`${info.title}\n${info.steps}\n${copy.proofSource}: ${fix.evidence || "—"}\n${copy.possible}: ${info.effect}`);
      copyButton.textContent = copy.copiedFix;
    } catch { copyButton.textContent = copy.copyFailed; }
  };
  card.append(copyButton);
  const link = el("a", "public-action-cta", `${copy.continue} ↗`);
  link.href = "#c-login-form"; card.append(link);
  return card;
}

function recommendations(data, lang, copy) {
  const section = el("section", "public-panel public-recommendations");
  section.append(el("p", "public-eyebrow", copy.actionEyebrow), el("h2", "", copy.actionTitle), el("p", "public-description", copy.actionIntro));
  const trigger = el("button", "public-recommend-button", copy.recommend);
  trigger.type = "button"; trigger.setAttribute("aria-expanded", "false"); trigger.setAttribute("aria-controls", "c-public-ranked");
  const opportunities = Array.isArray(data.opportunities) ? data.opportunities : (data.topFixes || []).map((fix) => ({
    ...fix, status: "fail", category: fix.checkId?.startsWith("brand.") ? "brand_entity" : fix.checkId?.split(".")[0], priority: "high",
  }));
  const top = el("div", "public-top-fixes");
  const topLabel = el("h3", "", copy.topThree);
  const topList = el("ol", "public-action-list");
  topList.replaceChildren(...rankRecommendations(opportunities, "quick", 3).map((fix, index) => recommendationCard(fix, lang, copy, index)));
  if (topList.children.length) top.append(topLabel, topList);
  section.append(top, trigger, el("p", "public-micro", `${opportunities.length} ${copy.fixCount} · ${copy.algorithmNote}`));
  const ranked = el("div", "public-ranked"); ranked.id = "c-public-ranked"; ranked.hidden = true;
  const modes = el("div", "public-rank-modes"); modes.setAttribute("role", "group"); modes.setAttribute("aria-label", copy.recommends);
  const list = el("ol", "public-action-list");
  function choose(mode) {
    for (const btn of modes.children) btn.setAttribute("aria-pressed", String(btn.dataset.mode === mode));
    list.replaceChildren(...rankRecommendations(opportunities, mode).map((fix, index) => recommendationCard(fix, lang, copy, index)));
    if (!list.children.length) list.append(el("li", "public-description", copy.noFixes));
  }
  for (const [mode, label] of [["quick", copy.quick], ["blockers", copy.blockers], ["journey", copy.journey], ["impact", copy.impact], ["ai", copy.ai]]) {
    const button = el("button", "public-rank-mode", label); button.type = "button"; button.dataset.mode = mode;
    button.onclick = () => choose(mode); modes.append(button);
  }
  ranked.append(modes, list, el("p", "public-micro", copy.consent)); section.append(ranked);
  trigger.onclick = () => {
    const expanded = ranked.hidden; ranked.hidden = !expanded;
    trigger.setAttribute("aria-expanded", String(expanded));
    if (expanded) choose("quick");
  };
  return section;
}

/** Account creation CTA after a completed read. The unauthenticated shell (or a
 * custom shell without a signup listener) degrades to scrolling the login card
 * into view, exactly like the previous behaviour. */
function nextStepPanel(copy, hostname) {
  const nextStep = el("section", "public-panel public-next-step");
  nextStep.append(el("h2", "", copy.nextStepTitle), el("p", "public-description", copy.nextStepBody));
  if (hostname) nextStep.append(el("p", "public-micro", copy.nextStepSavedBody.replace("{domain}", hostname)));
  const nextCta = el("button", "public-url-button", copy.nextStepCta);
  nextCta.type = "button";
  nextCta.addEventListener("click", () => {
    let email = "";
    try { email = sessionStorage.getItem("gtm-report-email") || ""; } catch { /* Optional convenience only. */ }
    const handled = document.dispatchEvent(new CustomEvent("gtm-request-signup", { cancelable: true, detail: { email, url: location.href } }));
    if (handled) return;
    scrollToLogin(copy);
  });
  nextStep.append(nextCta);
  const existing = el("p", "public-micro");
  const signin = el("button", "public-rank-mode", copy.nextStepSignin);
  signin.type = "button";
  signin.addEventListener("click", () => scrollToLogin(copy));
  existing.append(copy.nextStepExisting + " · ", signin);
  nextStep.append(existing, el("p", "public-micro", copy.nextStepNote));
  return nextStep;
}

function scrollToLogin(copy) {
  const loginForm = document.querySelector("#c-login-form");
  if (!loginForm) return;
  loginForm.scrollIntoView({ behavior: "smooth", block: "center" });
  const email = loginForm.querySelector("#c-login-email");
  if (email) email.focus({ preventScroll: true });
}

function renderResult(box, data, url, lang) {
  const copy = COPY[lang];
  const finalUrl = normalisePublicUrl(data.finalUrl || url) || url;
  const hostname = new URL(finalUrl).hostname;
  const summary = el("section", "public-summary");
  const identity = el("div"); identity.append(el("p", "public-eyebrow", copy.analyzed), el("h2", "public-domain", hostname), el("p", "public-description", copy.intro));
  const scoring = el("div", "public-score"); scoring.append(el("span", "", copy.score));
  // Never re-label the legacy v1 score as the 42-check score; show how many checks are done instead.
  const v2 = data.report360?.geoV2;
  const done = Array.isArray(v2?.controls) ? v2.controls.filter(c => c.status !== "unknown").length : null;
  if (done === null) scoring.append(el("strong", "", "—"), el("small", "", copy.scoreMissing));
  else scoring.append(el("strong", "", `${done}/42`), el("small", "", copy.scoreProgress));
  summary.append(identity, scoring);
  const metrics = el("div", "public-read-metrics");
  for (const [art, num, caption] of [
    ["audit", v2?.controls?.filter(c => c.status === "measured").length, copy.v2Observed],
    ["search", v2?.unmeasuredControls?.length, copy.v2Unknown],
    ["apply_mode", data.report360?.pillars?.find(p => p.id === "geo")?.needsAttention, copy.v2Needs],
  ]) {
    if (safeNumber(num, 200) === null) continue;
    const metric = el("div", "public-read-metric"); metric.dataset.cardArt = art; metric.append(el("strong", "", safeNumber(num, 200)), el("span", "", caption)); metrics.append(metric);
  }
  box.replaceChildren(summary);
  if (data.httpStatus && (data.httpStatus < 200 || data.httpStatus >= 400)) {
    box.append(el("p", "public-panel c-error", copy.retry)); return;
  }
  if (metrics.children.length) box.append(metrics);
  const report = renderFreeReport360(data.report360, lang);
  if (report) box.append(report);
  const invitation = renderReportInvitation(data.report360, lang, data.auditJob, null, data.reportSnapshot);
  if (invitation) box.append(invitation);
  // The impact trajectory and the J+14/J+28 reminders of this requestor's own
  // snapshots use the run token of the audit job; without a job nothing mounts.
  const timeline = renderImpactTimeline(data.auditJob, lang);
  if (timeline) box.append(timeline);
  box.append(renderPublicAgent(data, lang));
  box.append(el("p", "public-micro", `${copy.scoreNote} ${copy.gainsNote}`));
  box.append(renderPublicEvidence(data, lang));
  box.append(renderLocalSeoPreview(lang, { onOpenDashboard: () => openLocalDashboard(lang) }));
  // The legacy GEO v1 recommendation list stays available only for older
  // responses; the v2 report already contains its own evidence-ranked plan.
  if (!data.report360?.geoV2) box.append(recommendations(data, lang, copy));
  box.append(renderJourneyPreview({
    language: lang,
    mode: "public",
    data: { url: finalUrl, finalUrl, journeyContext: data.journeyContext, pageSignals: data.pageSignals || {}, opportunities: data.opportunities || [] },
  }));
  const enginePanel = el("section", "public-panel public-engine-panel");
  enginePanel.append(el("h2", "", copy.engines));
  const logos = el("div", "public-engines");
  for (const [label, src] of ENGINES) logos.append(image(src, label));
  enginePanel.append(logos, el("p", "public-micro", copy.enginesNote)); box.append(enginePanel);
  box.append(socialPanel(data, copy), technicalTables(data, lang, copy));
  // End-of-report conversion: with the unauthenticated shell the account
  // creation card sits below; without it (custom shells) the panel degrades to
  // nothing, exactly like the previous login card behaviour.
  if (document.querySelector("#c-login-form")) box.append(nextStepPanel(copy, hostname));
  box.append(el("p", "public-micro", copy.limitation));
}

/** Mount once on the unauthenticated shell. API-only; no crawlers or writes run in the browser. */
export function mountPublicRead({ initialUrl = "", language = "fr", endpoint = "/api/free-read" } = {}) {
  const lang = language === "en" ? "en" : "fr";
  const copy = COPY[lang];
  const form = document.querySelector("#c-public-url-form");
  const input = document.querySelector("#c-public-url");
  const error = document.querySelector("#c-public-url-error");
  const box = document.querySelector("#c-public-read");
  if (!form || !input || !error || !box) return;
  let generation = 0;
  async function run(raw, fresh = true) {
    const url = normalisePublicUrl(raw);
    error.textContent = "";
    if (!url) { error.textContent = copy.invalid; input.focus(); return; }
    input.value = url;
    const id = ++generation;
    box.hidden = false;
    box.replaceChildren(el("p", "public-panel c-loading", copy.loading));
    const button = form.querySelector("button[type=submit]"); if (button) button.disabled = true;
    try {
      const data = await requestPublicRead(url, { endpoint, fresh, onStatus: status => {
        if (id === generation) box.firstChild.textContent = auditStatusText(status, lang);
      } });
      if (id !== generation) return;
      renderResult(box, data, url, lang);
      try { sessionStorage.setItem("gtm-console-onboarding-url", url); } catch { /* Storage is optional. */ }
    } catch {
      if (id === generation) box.replaceChildren(el("p", "public-panel c-error", copy.unavailable));
    } finally { if (id === generation && button) button.disabled = false; }
  }
  form.addEventListener("submit", (event) => { event.preventDefault(); void run(input.value); });
  // Auto-run on load only reattaches to the saved analysis; an explicit submit always re-measures.
  if (initialUrl) { input.value = initialUrl; void run(initialUrl, false); }
}
import { renderPublicAgent } from "./data-agent.js";
