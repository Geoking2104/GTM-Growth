import snapshot from "../site/reports/opendpe.json" with { type: "json" };
import { parseHTML } from "linkedom";
import {
  rankedActions,
  geoPlanActions,
  projectedScore,
  reviewers,
  smsOption,
} from "../site/console/action-plan.js";
import { schedule, planType } from "../site/plan-controls.js";
import { explainRecommendation } from "../site/console/public-read-model.js";
import { assetUrl } from "./site-entity.mjs";

const esc = (v) =>
  String(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
export function planMarkup(lang) {
  const fr = lang === "fr",
    L = (a, b) => (fr ? a : b),
    { audit, platforms, citability } = snapshot;
  const { document } = parseHTML("<html></html>");
  const when = new Date(snapshot.generatedAt).toLocaleDateString(fr ? "fr-FR" : "en-GB", {
    timeZone: "UTC",
    dateStyle: "long",
  });
  const scope = "OpenDPE · GEO v1 · " + when;
  const consolePath = "/console/?lang=" + lang + "#";
  const ranked = rankedActions(audit.recommendations);
  const roles = geoPlanActions(ranked);
  const top = ranked
    .slice(0, 3)
    .map((a) => "<li>" + esc(explainRecommendation(a, lang).title) + " <b>+" + a.points + "</b></li>")
    .join("");
  const priorityFr = { high: "Haute", medium: "Moyenne", low: "Basse", critical: "Critique" };
  const roleFr = {
    "Technical team": "Technique",
    "SEO team": "SEO",
    "Content team": "Éditorial",
    "Brand team": "Marque",
  };
  const proofText = L("Constat d’origine", "Original finding");
  const rows = ranked
    .map((a, i) => {
      const { channel, owner } = roles[i],
        name = channel === "ai" ? L("IA", "AI") : channel.toUpperCase();
      const check = audit.checks.find((c) => c.id === a.checkId);
      const status = check.status === "partial" ? L("Partiel", "Partial") : L("À corriger", "To fix");
      const priority = L(priorityFr[a.priority], a.priority);
      const info = explainRecommendation(a, lang),
        type = planType(a, lang);
      return `<li data-check="${esc(a.checkId)}" data-priority="${a.priority}" data-type="${planType(a, "en")}" data-channel="${channel}" data-status="${check.status}">
    <div><b>${i + 1}. ${esc(info.title)}</b><small>${esc(a.checkId)} · <span class="channel">${name}</span> · <span class="type">${type}</span> · <span class="priority">${priority}</span> · <span class="status">${status}</span></small></div>
    <strong>+${a.points}</strong>${schedule(roles[i], lang, document).outerHTML}
    <details><summary>${L("Voir la preuve et préparer", "View evidence and prepare")}</summary>
    <p>${proofText} (${check.earned}/${check.max}) · <span lang="en">${esc(check.evidence)}</span></p>
    <p>${esc(fr ? info.steps : a.action)}</p><p>${L("Pilote proposé", "Suggested lead")} · ${L(roleFr[owner], owner)} / ${L("Validation", "Review")} · ${reviewers[channel][lang]}</p>
    </details></li>`;
    })
    .join("\n");
  const projected = projectedScore(audit, 6);
  const bars = (label, n, max, note = "") =>
    `<li>${esc(label)} <b>${n}/${max}</b><progress max="${max}" value="${n}" aria-label="${esc(label)}"></progress>${note}</li>`;
  const names = {
    robots: "robots.txt",
    llms: "llms.txt",
    schema: "JSON-LD",
    meta: L("Métadonnées", "Metadata"),
    content: L("Contenu", "Content"),
    brand_entity: L("Marque", "Brand"),
    signals: L("Signaux", "Signals"),
    ai_discovery: L("Découverte IA", "AI discovery"),
  };
  const categories = Object.entries(audit.scoreBreakdown)
    .map(([k, n]) => bars(names[k], n, audit.scoreMax[k]))
    .join("");
  const gap = {
    "No blocking gap found": "Aucun obstacle relevé",
    "Outbound citations": "Citations externes",
    "Knowledge Graph links (sameAs)": "Liens d’identité (sameAs)",
    "Freshness date": "Date de mise à jour",
  };
  const engines = platforms
    .map((p) =>
      bars(
        p.label,
        p.score,
        100,
        `<small>${p.band === "ready" ? L("Prêt", "Ready") : L("Partiel", "Partial")} · ${esc(fr ? (gap[p.mainGap] ?? p.mainGap) : p.mainGap)}</small>`
      )
    )
    .join("");
  const totals = `${L("Projection après 6 corrections", "Projected after 6 fixes")} <b>${projected}/100</b> · ${L("après", "after")} ${ranked.length} <b>${audit.projectedScore}/100</b>`;
  const cta = L("Voir les " + ranked.length + " corrections", "View all " + ranked.length + " fixes");
  const example_hero = `<aside class="example-hero">
   <p>${esc(scope)}</p><h2>${L("Préparation technique", "Technical readiness")} <strong>${audit.score}/100</strong></h2>
   <progress value="${audit.score}" max="100" aria-label="GEO v1"></progress>
   <p>${totals}</p><ol>${top}</ol>
   <details><summary>${L("8 familles · 5 moteurs · Citabilité", "8 categories · 5 engines · Citability")} ${citability.score}/100</summary>
   <p>${L("La préparation technique ne prouve aucune citation par un moteur.", "Readiness does not establish whether an engine cited this page.")}</p>
   <ul>${categories}${engines}</ul></details>
   <small>${L("Archive publique sans accès Analytics. Votre audit utilise GEO v2 (42 contrôles).", "Public archive without analytics access. Your audit uses GEO v2 (42 checks).")}</small>
   <a href="#example-plan">${cta} ↓</a></aside>`;
  const sms = smsOption(fr);
  const example_plan = `<section class="example-plan" id="example-plan" data-example-plan="${esc(audit.url + " · GEO v1 · " + snapshot.generatedAt)}">
   <h2>${L("Plan d’action", "Action plan")} · OpenDPE</h2>
   <p>${scope} · ${esc(audit.url)} · ${audit.checks.length} ${L("contrôles", "checks")}</p>
   <p><b>${audit.score}/100 · +${audit.recoverablePoints} ${L("points possibles", "potential points")}</b> · ${totals}</p>
   <p>${L("Classement par priorité puis par points. Le calendrier proposé commence au lancement. Vérifiez chaque résultat par un nouvel audit.", "Ranked by priority then points. The proposed schedule starts at kickoff. Verify outcomes with a new audit.")}</p>
   <ol>${rows}</ol><p>SMS · ${esc(sms.title)} ${esc(sms.owner)} / ${reviewers.sms[lang]} ${schedule(sms, lang, document).outerHTML}</p>
   <a href="/reports/opendpe.json">${L("Données d’origine", "Original data")}</a> · <a href="/report/?sample=opendpe&amp;lang=${lang}">${L("PDF en anglais par e-mail vérifié", "PDF with verified email")}</a></section>`;
  const steps = [
    [
      "audit",
      L("Détecter", "Find"),
      L("Lisez les contrôles et vérifiez leurs sources.", "Read the checks and verify their sources."),
    ],
    [
      "diagnose/intent",
      L("Comprendre", "Understand"),
      L(
        "Confirmez l’acheteur et le besoin. Les questions proposées sont des hypothèses.",
        "Confirm the buyer and need. Suggested questions are hypotheses."
      ),
    ],
    [
      "apply_mode/plan",
      L("Préparer et mesurer", "Prepare and measure"),
      L("Faites relire le correctif, puis comparez deux audits.", "Review the fix, then compare two audits."),
    ],
  ];
  const cards = (items) =>
    '<div class="plan-steps">' +
    items
      .map(
        ([route, title, body]) =>
          `<a href="${route.startsWith("/") ? route : consolePath + route}"><b>${title} ↗</b><span>${body}</span></a>`
      )
      .join("") +
    "</div>";
  const agents = [
    [
      "overview",
      "Console",
      L(
        "Préparez une action dans votre espace et demandez sa validation.",
        "Prepare an action in your workspace and request review."
      ),
    ],
    [
      "agents",
      L("Agent connecté", "Connected agent"),
      L(
        "Pilote PAP en lecture seule. Accès révocable, 30 jours au plus ou jusqu’à la fin de session.",
        "Read-only PAP pilot. Revocable access for up to 30 days or until the session ends."
      ),
    ],
    [
      (fr ? "/fr" : "") + "/guides/technical/",
      L("Copie et CLI", "Copy and CLI"),
      L(
        "Copiez les consignes du plan. La CLI et le MCP général sont réservés aux opérateurs.",
        "Copy instructions from the plan. CLI and general MCP are operator tools."
      ),
    ],
  ];
  return {
    example_hero,
    example_plan,
    plan_steps: cards(steps),
    agent_cards: cards(agents),
    plan_style: assetUrl("plan.css"),
    plan_script: assetUrl("example-plan.js"),
    example_link: L("Consulter le rapport complet en anglais", "Read the full report"),
    plan_cta: cta,
    agent_title: L("Comment travailler avec un agent ?", "How can I work with an agent?"),
  };
}
