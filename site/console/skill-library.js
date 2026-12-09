import {el} from "./render.js";
import {LANG} from "./i18n.js";
export const SKILL_LIBRARY=[
  {
    "id": "seo-project-setup",
    "fr": "Projet SEO",
    "en": "SEO project setup",
    "category": "Context",
    "tools": [
      "free_seo.project_memory"
    ],
    "outFr": "Fiche projet validée",
    "outEn": "A confirmed project brief"
  },
  {
    "id": "seo-coach",
    "fr": "Coach SEO",
    "en": "SEO coach",
    "category": "Context",
    "tools": [
      "free_seo.project_memory",
      "free_seo.keywords",
      "free_seo.site_audits"
    ],
    "outFr": "Prochaine action justifiée",
    "outEn": "One evidenced next action"
  },
  {
    "id": "keyword-research",
    "fr": "Recherche de mots-clés",
    "en": "Keyword research",
    "category": "SEO",
    "tools": [
      "free_seo.keywords",
      "get_top_queries",
      "get_query_page_pairs"
    ],
    "outFr": "Liste de requêtes sourcées",
    "outEn": "Sourced keyword opportunities"
  },
  {
    "id": "keyword-clustering",
    "fr": "Clustering et mapping",
    "en": "Keyword clustering and mapping",
    "category": "SEO",
    "tools": [
      "free_seo.keywords"
    ],
    "outFr": "Mapping requêtes / pages",
    "outEn": "Query-to-page map"
  },
  {
    "id": "competitive-landscape",
    "fr": "Paysage concurrentiel",
    "en": "Competitive landscape",
    "category": "SEO",
    "tools": [
      "free_seo.project_memory",
      "free_seo.rank_history"
    ],
    "outFr": "Panorama concurrentiel borné",
    "outEn": "Bounded competitor landscape"
  },
  {
    "id": "competitor-analysis",
    "fr": "Analyse concurrent",
    "en": "Competitor analysis",
    "category": "SEO",
    "tools": [
      "free_seo.project_memory",
      "free_seo.rank_history",
      "geo_positioning"
    ],
    "outFr": "Écarts et actions éditoriales",
    "outEn": "Gaps and editorial actions"
  },
  {
    "id": "link-prospecting",
    "fr": "Prospection de liens",
    "en": "Link prospecting",
    "category": "SEO",
    "tools": [
      "free_seo.project_memory"
    ],
    "outFr": "Prospects et preuves",
    "outEn": "Prospects with evidence"
  },
  {
    "id": "seo-audit",
    "fr": "Audit SEO",
    "en": "SEO audit",
    "category": "SEO",
    "tools": [
      "free_seo.site_audits",
      "geo_audit",
      "inspect_url"
    ],
    "outFr": "Anomalies, preuves et corrections",
    "outEn": "Issues, proof and corrections"
  },
  {
    "id": "ai-prompt-research",
    "fr": "Recherche de prompts IA",
    "en": "AI prompt research",
    "category": "AI",
    "tools": [
      "free_seo.prompt_hypotheses"
    ],
    "outFr": "Questions hypothétiques classées",
    "outEn": "Classified question hypotheses"
  },
  {
    "id": "ai-visibility-audit",
    "fr": "Audit visibilité IA",
    "en": "AI visibility audit",
    "category": "AI",
    "tools": [
      "ai_tracker.list_brands",
      "ai_tracker.get_visibility",
      "ai_tracker.get_citations"
    ],
    "outFr": "Visibilité et citations observées",
    "outEn": "Observed visibility and citations"
  },
  {
    "id": "geo-readiness",
    "fr": "Préparation GEO",
    "en": "GEO readiness",
    "category": "AI",
    "tools": [
      "geo_audit",
      "geo_platform_readiness",
      "analysis_board"
    ],
    "outFr": "Plan GEO priorisé",
    "outEn": "Prioritised GEO plan"
  },
  {
    "id": "aeo-content-writer",
    "fr": "Rédaction AEO",
    "en": "AEO content writer",
    "category": "AI",
    "tools": [
      "free_seo.project_memory",
      "geo_citability",
      "free_seo.keywords"
    ],
    "outFr": "Brief éditorial sourcé",
    "outEn": "Sourced editorial brief"
  },
  {
    "id": "ai-crawler-analysis",
    "fr": "Analyse crawlers IA",
    "en": "AI crawler analysis",
    "category": "AI",
    "tools": [
      "geo_crawler_access",
      "geo_llms_drift"
    ],
    "outFr": "Matrice accès et recommandations",
    "outEn": "Access matrix and recommendations"
  },
  {
    "id": "local-seo",
    "fr": "SEO local",
    "en": "Local SEO",
    "category": "Growth",
    "tools": [
      "free_seo.project_memory",
      "geo_audit",
      "geo_generate_schema"
    ],
    "outFr": "Plan de présence locale",
    "outEn": "Local presence plan"
  },
  {
    "id": "ga4-analytics",
    "fr": "Analyse GA4",
    "en": "GA4 analytics",
    "category": "Growth",
    "tools": [
      "list_properties",
      "get_traffic_overview",
      "get_acquisition",
      "get_top_pages"
    ],
    "outFr": "Bilan acquisition sourcé",
    "outEn": "Sourced acquisition briefing"
  },
  {
    "id": "gtm-tracking-audit",
    "fr": "Audit tracking GTM",
    "en": "GTM tracking audit",
    "category": "Growth",
    "tools": [
      "gtm_audit_installation",
      "audit_ga4_setup_v2",
      "validate_ecommerce_events"
    ],
    "outFr": "Plan de fiabilisation tracking",
    "outEn": "Tracking reliability plan"
  },
  {
    "id": "campaign-strategist",
    "fr": "Stratégie de campagne",
    "en": "Campaign strategy",
    "category": "Growth",
    "tools": [
      "free_seo.project_memory",
      "get_acquisition",
      "free_seo.keywords"
    ],
    "outFr": "Scénario de campagne",
    "outEn": "Campaign scenario"
  },
  {
    "id": "social-growth",
    "fr": "Croissance sociale",
    "en": "Social growth",
    "category": "Growth",
    "tools": [
      "free_seo.project_memory",
      "get_acquisition"
    ],
    "outFr": "Plan social mesurable",
    "outEn": "Measurable social plan"
  },
  {
    "id": "seo-report",
    "fr": "Rapport SEO",
    "en": "SEO report",
    "category": "Context",
    "tools": [
      "free_seo.project_memory",
      "free_seo.keywords",
      "free_seo.site_audits"
    ],
    "outFr": "Rapport et plan d’action",
    "outEn": "Report and action plan"
  },
  {
    "id": "crm-journey",
    "fr": "Parcours CRM",
    "en": "CRM journey",
    "category": "Context",
    "tools": [
      "free_seo.project_memory",
      "get_acquisition"
    ],
    "outFr": "Parcours et mesures",
    "outEn": "Journey and measurements"
  },
  {
    "id": "ecommerce-growth",
    "fr": "Croissance e-commerce",
    "en": "Ecommerce growth",
    "category": "Context",
    "tools": [
      "analyze_ecommerce_data",
      "commerce_dashboard",
      "commerce_products",
      "ecommerce_feed_readiness"
    ],
    "outFr": "Plan e-commerce et flux",
    "outEn": "Ecommerce and feed plan"
  },
  {
    "id": "growth-orchestrator",
    "fr": "Orchestration Growth",
    "en": "Growth orchestration",
    "category": "Context",
    "tools": [
      "free_seo.project_memory",
      "free_seo.keywords",
      "free_seo.rank_history",
      "free_seo.site_audits"
    ],
    "outFr": "Plan transversal et recette",
    "outEn": "Cross-channel plan and acceptance"
  },
{"id":"accessibility-audit","fr":"Audit accessibilité","en":"Accessibility audit","category":"SEO","tools":["free_seo.technical_rules","free_seo.technical_findings"],"outFr":"Constats statiques et vérification navigateur","outEn":"Static accessibility findings and manual browser verification"},
{"id":"website-security-audit","fr":"Audit sécurité web","en":"Website security audit","category":"SEO","tools":["free_seo.technical_rules","free_seo.technical_findings"],"outFr":"Constats passifs sur en-têtes et ressources","outEn":"Passive header and resource findings"},
{"id":"seo-release-regression","fr":"Recette SEO avant/après","en":"SEO release regression","category":"SEO","tools":["free_seo.technical_rules","free_seo.technical_gate"],"outFr":"Décision de recette sur échantillons comparables","outEn":"Comparable sample release decision"},
{"id":"international-seo","fr":"Référencement international","en":"International SEO","category":"SEO","tools":["free_seo.technical_rules","free_seo.technical_findings","free_seo.site_audits"],"outFr":"Constats hreflang observés","outEn":"Observed hreflang graph findings"},
{"id":"mobile-first-audit","fr":"Audit mobile-first","en":"Mobile-first audit","category":"SEO","tools":["free_seo.technical_findings"],"outFr":"Comparaison mobile/ordinateur hors ligne","outEn":"Offline mobile/desktop comparison"},
{"id":"javascript-seo-audit","fr":"Audit SEO JavaScript","en":"JavaScript SEO audit","category":"SEO","tools":["free_seo.technical_findings","geo_audit"],"outFr":"Comparaison HTML/DOM hors ligne","outEn":"Offline raw/rendered comparison"},
{"id":"web-performance-audit","fr":"Audit performance web","en":"Web performance audit","category":"SEO","tools":["free_seo.technical_rules","free_seo.technical_findings","run_pagespeed","query_crux"],"outFr":"Mesures document et revue performance","outEn":"Document measurements and performance review"},
{"id":"image-seo-audit","fr":"Audit SEO images","en":"Image SEO audit","category":"SEO","tools":["free_seo.technical_rules","free_seo.technical_findings"],"outFr":"Constats sur déclarations images et recette","outEn":"Image declaration findings and retest"},
{"id":"internal-link-optimization","fr":"Optimisation du maillage interne","en":"Internal link optimization","category":"SEO","tools":["free_seo.site_audits","free_seo.technical_findings"],"outFr":"Carte de profondeur et liens entrants observés","outEn":"Observed click-depth and inbound-link map"},
{"id":"eeat-trust-audit","fr":"Audit confiance E-E-A-T","en":"E-E-A-T trust audit","category":"SEO","tools":["free_seo.technical_rules","free_seo.technical_findings","geo_citability"],"outFr":"Signaux de confiance et revue manuelle","outEn":"Trust declarations and manual evidence review"},
{"id":"html-validation-audit","fr":"Audit de validation HTML","en":"HTML validation audit","category":"SEO","tools":["free_seo.technical_rules","free_seo.technical_findings"],"outFr":"Constats de structure HTML et recette","outEn":"HTML structure findings and retest"},
{"id":"custom-audit-rules","fr":"Contrôles d’audit personnalisés","en":"Custom audit rules","category":"SEO","tools":["free_seo.technical_findings","free_seo.technical_gate"],"outFr":"Critères de recette bornés et validés","outEn":"Scoped owner-approved acceptance criteria"}
];
export function renderSkillLibrary(){
 const fr=LANG==="fr",root=el("section","free-skill-library"),search=el("input"),results=el("div");search.type="search";search.placeholder=fr?"Rechercher une compétence":"Find a skill";search.setAttribute("aria-label",search.placeholder);
 root.append(el("h3","","Agent Skills Library · "+SKILL_LIBRARY.length),el("p","c-note",fr?"Compétences installables, sans API payante obligatoire. Les outils privés requièrent un accès MCP OAuth autorisé. Certaines étapes restent dans la console.":"Installable skills, no mandatory paid API. Private tools require authorised OAuth MCP access. Some steps remain in the console."),search,results);
 const docs=el("a","",fr?"Guide d’installation":"Installation guide");docs.href="https://github.com/Geoking2104/GTM-Growth/blob/main/skills/README.md";root.append(docs);
 function draw(){results.replaceChildren();for(const category of ["SEO","AI","Growth","Context"]){const rows=SKILL_LIBRARY.filter(s=>s.category===category&&(s.id+" "+s.fr+" "+s.en).toLowerCase().includes(search.value.toLowerCase()));if(!rows.length)continue;const group=el("section","app-strip");group.append(el("h4","",category));for(const s of rows){const item=el("article","free-seo-observation"),link=el("a","",fr?"Lire / installer":"Read / install");link.href="https://github.com/Geoking2104/GTM-Growth/tree/main/skills/"+s.id;item.append(el("strong","",fr?s.fr:s.en),el("p","c-note",fr?s.outFr:s.outEn),el("p","c-note",s.tools.join(" · ")),link);group.append(item);}results.append(group);}}
 search.oninput=draw;draw();return root;
}
