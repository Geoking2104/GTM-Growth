import { assetUrl, organization, person, ORG_ID, ORIGIN, PERSON_ID } from "./site-entity.mjs";
import { guidePath } from "./guides-markup.mjs";

const reviewed = "2026-12-02";
export function visibilityGuides(lang) {
  const fr = lang === "fr",
    L = (a, b) => (fr ? a : b),
    home = fr ? "/fr/" : "/";
  const consolePath = "/console/?lang=" + lang + "#";
  const source = L("Sources et méthode", "Sources and method");
  const comparison = "jam-comparison",
    procedure = "brand-correction";
  const titles = {
    [comparison]: L("Jam et GTM Growth : que mesure chaque outil ?", "What do Jam and GTM Growth measure?"),
    [procedure]: L(
      "Comment corriger une erreur de marque dans une réponse IA ?",
      "How do you correct a brand error in an AI answer?"
    ),
  };
  const body = {
    [comparison]: `<p>${L("Pour vérifier ce que dit un moteur, examinez une réponse datée. Pour comprendre un obstacle technique, examinez les contrôles de la page. Ces deux mesures répondent à des questions différentes.", "Inspect a dated answer to verify what an engine said. Inspect page checks to diagnose technical obstacles. These measurements answer different questions.")}</p>
 <div class="guide-table" tabindex="0" role="region" aria-label="${L("Comparaison", "Comparison")}"><table>
 <thead><tr><th scope="col">${L("Critère", "Criterion")}</th><th scope="col">Jam</th><th scope="col">GTM Growth</th></tr></thead>
 <tbody>
 <tr><th scope="row">${L("Mesure", "Measurement")}</th><td>${L("Mentions et sources citées pour les questions suivies.", "Mentions and cited sources for tracked prompts.")}</td><td>${L("42 contrôles publics GEO v2. Dans la console, les réponses datées importées ou collectées avec autorisation apportent les mentions et citations.", "42 public GEO v2 checks. In the console, imported or authorised collected answers supply dated mentions and citations.")}</td></tr>
 <tr><th scope="row">${L("Moteurs", "Engines")}</th><td>ChatGPT, Gemini, Perplexity, Google AI Mode, AI Overviews, Copilot Search. ${L("Claude en option.", "Claude optional.")}</td><td>${L("L’archive OpenDPE évalue la préparation pour cinq moteurs. La disponibilité des réponses dépend de la source connectée ou importée.", "OpenDPE’s archive rates readiness for five engines. Answer coverage depends on the connected or imported source.")}</td></tr>
 <tr><th scope="row">${L("Après le diagnostic", "After diagnosis")}</th><td>${L("Jam propose des modifications via des pull requests GitHub. Votre équipe peut les relire.", "Jam offers GitHub pull requests for your team to review.")}</td><td>${L("Le responsable prépare la correction. Un validateur examine l’aperçu robots.txt. L’équipe applique le changement sur son site et relance l’audit.", "The lead prepares a fix. A reviewer checks the robots.txt preview. The team applies the change on its site and reruns the audit.")}</td></tr>
 <tr><th scope="row">${L("Périmètre et prix", "Scope and price")}</th><td>${L("SaaS de visibilité IA. Dès 140 $/mois pour 50 questions hebdomadaires sur un moteur. Le prix varie selon le volume et les options.", "AI visibility SaaS. From $140/month for 50 weekly prompts on one engine. Volume and options affect the quote.")}</td><td>${L("Logiciel auto-hébergé gratuit. SEO, GEO, présence locale, réseaux sociaux, commerce et CRM. Hébergement et fournisseurs en supplément.", "Free self-hosted software. SEO, GEO, local, social, commerce and CRM. Hosting and provider fees are separate.")}</td></tr>
 </tbody></table></div>
 <h2>${source}</h2><p>${L("Comparaison documentaire publiée par KayrosLab, éditeur de GTM Growth. Les fonctions de Jam sont celles annoncées par son éditeur. Aucun classement de performance. Vérifiez le devis et les conditions au moment de choisir.", "Documentary comparison by KayrosLab, publisher of GTM Growth. Jam features reflect its vendor’s descriptions. Performance was not benchmarked. Check current quotes and terms before deciding.")}</p>
 <p><a href="https://www.spreadjam.com/">Jam</a> · <a href="https://www.spreadjam.com/pricing">${L("Offres Jam", "Jam pricing")}</a> · <a href="${home}#offres">${L("Offres GTM Growth", "GTM Growth plans")}</a> · <a href="https://github.com/Geoking2104/GTM-Growth">GitHub</a></p>`,
    [procedure]: `<p>${L("Exemple hypothétique. Un moteur décrit le logiciel auto-hébergé comme payant. Comment vérifier l’erreur et suivre une éventuelle correction ?", "Hypothetical example. An engine describes the self-hosted software as paid. How can you verify the error and monitor a correction?")}</p>
 <ol>${[
   L(
     "Importez la réponse avec la question exacte, le moteur, la date et les URL citées. Conservez l’extrait erroné. Si la source manque, indiquez-le.",
     "Import the answer with its exact prompt, engine, date and cited URLs. Keep the erroneous passage and flag missing sources."
   ),
   L(
     "Vérifiez le passage dans chaque source citée. Comparez-le à la licence et à la page d’offres datée. Une citation seule ne démontre pas l’origine de l’erreur.",
     "Check the passage against each cited source, the licence and the dated plans page. A citation alone cannot establish the cause of an error."
   ),
   L(
     "Épinglez la réponse à la page concernée. Dans le brief lié, précisez que le logiciel est gratuit et que l’hébergement et les services externes peuvent coûter en plus.",
     "Pin the answer to the relevant page. In the linked brief, explain that the software is free and hosting or external services may add costs."
   ),
   L(
     "Faites valider les faits et la destination. Publiez la version autorisée dans votre CMS. Notez l’URL, la révision, le validateur et la date effective.",
     "Review the facts and destination. Publish the approved revision through your CMS. Record its URL, revision, reviewer and effective date."
   ),
   L(
     "À J+14 et J+28, comparez des réponses à question, langue, moteur et contexte identiques. Comptez les réponses exactes sur le total observé. Indiquez toute absence de réponse. Autorisez séparément toute collecte payante.",
     "At days 14 and 28, compare answers for the same prompt, language, engine and context. Count accurate answers over observed answers. Flag missing answers. Authorise paid collections separately."
   ),
 ]
   .map((v) => "<li><p>" + v + "</p></li>")
   .join("")}</ol>
 <p>${L("Une nouvelle lecture vérifie la page. Une nouvelle réponse vérifie le propos du moteur. La chronologie seule ne prouve aucun lien causal.", "A new audit checks the page. A new answer checks the engine’s wording. Timing alone cannot establish causation.")}</p>
 <p><a href="${consolePath}ai_visibility">${L("Importer une réponse", "Import an answer")}</a> · <a href="${consolePath}diagnose/intent">${L("Voir les preuves épinglées", "View pinned evidence")}</a> · <a href="${home}#offres">${L("Offres", "Plans")}</a> · <a href="https://github.com/Geoking2104/GTM-Growth/blob/main/LICENSE">Apache 2.0</a></p>`,
  };
  return Object.entries(titles).map(([slug, title]) => {
    const path = guidePath(lang, slug),
      canonical = ORIGIN + path,
      other = fr ? "en" : "fr";
    const article = {
      "@context": "https://schema.org",
      "@graph": [
        organization,
        person,
        {
          "@type": "Article",
          headline: title,
          author: { "@id": PERSON_ID },
          publisher: { "@id": ORG_ID },
          url: canonical,
          inLanguage: lang,
          datePublished: reviewed,
          dateModified: reviewed,
        },
      ],
    };
    const html = `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · GTM Growth</title><meta name="description" content="${body[slug].split("</p>")[0].slice(3)}">
<link rel="canonical" href="${canonical}">
${["fr", "en"].map((l) => `<link rel="alternate" hreflang="${l}" href="${ORIGIN + guidePath(l, slug)}">`).join("")}
<link rel="stylesheet" href="${assetUrl("plan.css")}">
<script type="application/ld+json">${JSON.stringify(article).replaceAll("<", "\\u003c")}</script></head>
<body class="evidence-guide"><main><header><a href="${home}">GTM Growth</a> · <a href="${guidePath(other, slug)}" lang="${other}">${fr ? "English" : "Français"}</a></header>
<article><h1>${title}</h1><p>KayrosLab · <a href="${home}about.html">${person.name}</a> · <time datetime="${reviewed}">${reviewed}</time></p>
${body[slug]}</article></main></body></html>\n`;
    return { title, path, html };
  });
}
