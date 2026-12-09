#!/usr/bin/env node
/** One static layout, two complete dictionaries. Generated HTML stays deployable without a build server. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";
import { visibilityGuides } from "./visibility-guides.mjs";
import { planMarkup } from "./plan-markup.mjs";
import { visualHomeMarkup } from "./visual-home-markup.mjs";
import { crmMarkup } from "./crm-markup.mjs";
import { journeyMarkup } from "./journey-markup.mjs";
import { readingTracks, guidePage, guidePath } from "./guides-markup.mjs";
import { guideContent } from "../site/guides-content.js";
import { aboutPage, guidesIndexPage, feedXml } from "./about-markup.mjs";
import { assetUrl, organization, person, ORG_ID, WEBSITE_ID, SITE_PUBLISHED, aboutPath, aboutLabel, entityHead } from "./site-entity.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const template = fs.readFileSync(path.join(root, "site/landing/template.html"), "utf8");
const keys = [...new Set([...template.matchAll(/\{\{(t\d+)\}\}/g)].map(match => match[1]))].sort();
const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const check = process.argv.includes("--check");
const HOME_UPDATED = "2026-12-05";
const assets = {
  landing_styles_url: assetUrl("landing.css"),
  card_styles_url: assetUrl("card-illustrations.css"),
  visual_styles_url: assetUrl("visual-home.css"),
  visual_script_url: assetUrl("visual-home.js"),
  landing_script_url: assetUrl("landing.js"),
  styles_url: assetUrl("styles.css"),
  sitemap_styles_url: assetUrl("sitemap-map.css"),
  reading_styles_url: assetUrl("reading-guides.css"),
  local_styles_url: assetUrl("local-seo.css"),
  crm_styles_url: assetUrl("crm-public.css"),
  journey_script_url: assetUrl("journey.js"),
  locale_links_url: assetUrl("locale-links.js"),
  local_preview_url: assetUrl("local-seo-preview.js"),
  privacy_script_url: assetUrl("privacy.js"),
};
for (const locale of ["en", "fr"]) {
  const copy = JSON.parse(fs.readFileSync(path.join(root, `site/landing/${locale}.json`), "utf8"));
  if (JSON.stringify(Object.keys(copy).sort()) !== JSON.stringify(keys)) throw new Error(`${locale}: translation keys differ from the template`);
  for (const [key, value] of Object.entries(copy)) if (typeof value !== "string" || !value.trim()) throw new Error(`${locale}: empty translation ${key}`);
  const canonical = `https://gtm.kayroslab.com/${locale === "fr" ? "fr/" : ""}`;
  const guides = guideContent(locale);
  const guideLinks = ['marketing', 'technical'].map(track => `<a href="${guidePath(locale, track)}">${escape(guides[track].label)}</a>`).join('');
  const plan = planMarkup(locale);
  const articles = visibilityGuides(locale);
  plan.articles = articles.map(g => `<p><a href="${g.path}">${escape(g.title)}</a></p>`).join("");
  for (const article of articles) {
    const target = path.join(root, "site", article.path, "index.html");
    if (check) {
      if (fs.readFileSync(target,"utf8") !== article.html) throw new Error("Stale guide " + target);
    } else {
      fs.mkdirSync(path.dirname(target),{recursive:true});
      fs.writeFileSync(target,article.html);
    }
  }
  if (locale === "en") {
    const target = path.join(root, "site/reports/opendpe.html");
    const source = fs.readFileSync(target, "utf8");
    const slot = /<!-- PLAN START -->[\s\S]*?<!-- PLAN END -->/;
    if (!slot.test(source)) throw new Error("Missing archived action plan");
    const updated = source.replace(slot, () => "<!-- PLAN START -->" + plan.example_plan + "<!-- PLAN END -->");
    if (check && updated !== source) throw new Error("Stale archived plan");
    if (!check) fs.writeFileSync(target, updated);
  }
  const config = { ...plan, ...assets, ...visualHomeMarkup(locale), reading_tracks: readingTracks(locale), guide_links: guideLinks, crm_global: crmMarkup(locale), ...journeyMarkup(locale), locale, canonical, privacy: locale === "fr" ? "/fr/confidentialite.html" : "/privacy.html", active_en: locale === "en" ? 'aria-current="page"' : "", active_fr: locale === "fr" ? 'aria-current="page"' : "", about_url: aboutPath(locale), about_label: aboutLabel(locale) };
  let html = template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (key in copy) return escape(copy[key]);
    if (key in config) return config[key];
    throw new Error(`Unknown template key: ${key}`);
  });
  const { document } = parseHTML(html);
  const structuredData = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebSite", "@id": WEBSITE_ID, name: "GTM Growth", url: canonical, inLanguage: locale, description: copy.t361, publisher: { "@id": ORG_ID }, datePublished: SITE_PUBLISHED, dateModified: HOME_UPDATED },
    organization,
    person,
    { "@type": "SoftwareApplication", name: "GTM Growth", applicationCategory: "DeveloperApplication", operatingSystem: "Node.js 24+", url: canonical, codeRepository: "https://github.com/Geoking2104/GTM-Growth", license: "https://www.apache.org/licenses/LICENSE-2.0", author: { "@id": ORG_ID }, publisher: { "@id": ORG_ID }, dateModified: HOME_UPDATED },
    { "@type": "FAQPage", mainEntity: [...document.querySelectorAll("#faq details")].map(item => ({ "@type": "Question", name: item.querySelector("summary").textContent, acceptedAnswer: { "@type": "Answer", text: item.querySelector("p").textContent } })) },
  ] };
  const social = `<meta property="og:type" content="website">\n<meta property="og:locale" content="${locale === "fr" ? "fr_FR" : "en_US"}">\n<meta property="og:title" content="${escape(copy.t001)}">\n<meta property="og:description" content="${escape(copy.t361)}">\n<meta property="og:url" content="${canonical}">\n<meta property="og:image" content="https://gtm.kayroslab.com/fr/assets/logo-rocket.png?v=8d3870ff">\n<meta name="twitter:card" content="summary">\n<meta property="article:modified_time" content="${HOME_UPDATED}">\n${entityHead(locale)}`;
  html = html.replace("</head>", `${social}\n<script type="application/ld+json">${JSON.stringify(structuredData).replaceAll("<", "\\u003c")}</script>\n</head>`);
  html = html.replace(/<!doctype html>/i, "<!doctype html>\n<!-- Generated by scripts/render-landing.mjs; edit site/landing/template.html and the locale dictionaries. -->");
  html = html.replace(/[\t ]+$/gm, "").trimEnd() + "\n";
  const target = path.join(root, locale === "fr" ? "site/fr/index.html" : "site/index.html");
  if (check) {
    if (fs.readFileSync(target, "utf8") !== html) throw new Error(`${target} is stale; run node scripts/render-landing.mjs`);
  } else fs.writeFileSync(target, html);
  const extras = [[aboutPath(locale), aboutPage(locale)], [`${locale === 'fr' ? '/fr' : ''}/guides/index.html`, guidesIndexPage(locale)], [`${locale === 'fr' ? '/fr' : ''}/feed.xml`, feedXml(locale)]];
  for (const [file, content] of extras) {
    const target = path.join(root, 'site', file);
    if (check) {
      if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== content) throw new Error(`${target} is stale; run pnpm run site:render`);
    } else fs.writeFileSync(target, content);
  }
  for (const track of ['marketing', 'technical']) {
    const guideTarget = path.join(root, 'site', guidePath(locale, track), 'index.html');
    const guideHtml = guidePage(locale, track);
    if (check) {
      if (!fs.existsSync(guideTarget) || fs.readFileSync(guideTarget, 'utf8') !== guideHtml) throw new Error(`${guideTarget} is stale; run pnpm run site:render`);
    } else {
      fs.mkdirSync(path.dirname(guideTarget), { recursive: true });
      fs.writeFileSync(guideTarget, guideHtml);
    }
  }
}
console.log(`Landing ${check ? "check" : "render"} OK: shared layout and ${keys.length} complete homepage translations per locale, plus four reading guides, two About pages, two guide indexes and two feeds`);
