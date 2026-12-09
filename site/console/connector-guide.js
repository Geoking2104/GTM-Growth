/* Onboarding progressif des connecteurs (U01.04 de la spécification maître).
 *
 * Pour chaque module déconnecté, l'onglet Tracking → Connexions montre :
 * la raison précise pour laquelle il manque, les autorisations demandées,
 * les prérequis côté source, l'option de repli local/import (principe
 * open-source / local first), et un CTA direct.
 *
 * Règle d'évidence (spec §3.2) : un état « connecté » ou « à connecter »
 * n'est affiché que si le statut Tracking le prouve ; tout module hors du
 * périmètre du statut affiche « à vérifier », jamais « déconnecté ». */
import { el } from "./render.js";
import { LANG } from "./i18n.js";

const L = (fr, en) => (LANG === "fr" ? fr : en);
const P = (pair) => L(pair[0], pair[1]);

const STATUS_LABEL = {
  connected: ["connecté", "connected"],
  disconnected: ["à connecter", "needs connecting"],
  unknown: ["à vérifier", "to verify"],
};
const STATUS_CLASS = { connected: "app-pill", disconnected: "app-pill dashed", unknown: "app-pill dashed" };

/* Chaque module : titre, valeur (pourquoi), autorisations, prérequis source,
 * repli sans connexion, CTA vers l'onglet vérifié qui le configure. */
const MODULES = [
  {
    id: "gsc",
    title: ["Search Console", "Search Console"],
    status: (d) => (d.gsc && !d.gsc.error ? (d.gsc.hasAccess === true ? "connected" : "disconnected") : "unknown"),
    value: ["Requêtes réelles, clics, couverture d'indexation et sitemaps observés.", "Observed queries, clicks, index coverage and sitemaps."],
    permissions: ["Autorisation « Restreint » accordée au compte de service de cet espace.", "“Restricted” permission granted to this workspace's service account."],
    requirements: ["Une propriété Search Console vérifiée pour le domaine (sc-domain: ou préfixe d'URL).", "A verified Search Console property for the domain (sc-domain: or URL prefix)."],
    fallback: ["Sans connexion : l'audit public gratuit et les recommandations fondées sur la page restent disponibles.", "Without it: the free public audit and page-based recommendations remain available."],
    cta: ["#tracking/settings", "Configurer Search Console", "Configure Search Console"],
  },
  {
    id: "ga4",
    title: ["GA4", "GA4"],
    status: (d) => (d.ga4 && !d.ga4.error ? (d.ga4.hasAccess === true ? "connected" : "disconnected") : "unknown"),
    value: ["Audience, temps réel, e-commerce et parcours mesurés sur votre site.", "Audience, realtime, e-commerce and measured journeys on your site."],
    permissions: ["Rôle « Lecteur » sur la propriété pour le compte de service.", "“Viewer” role on the property for the service account."],
    requirements: ["Un identifiant de propriété GA4 numérique, renseigné dans les paramètres.", "A numeric GA4 property id, entered in the settings."],
    fallback: ["Sans connexion : les parcours clients et la CRM restent analysables via import.", "Without it: customer journeys and CRM remain analysable via import."],
    cta: ["#tracking/settings", "Configurer GA4", "Configure GA4"],
  },
  {
    id: "bing",
    title: ["Bing Webmaster Tools", "Bing Webmaster Tools"],
    status: (d) => (d.bing ? (d.bing.keyConfigured && d.bing.sites?.length ? "connected" : "disconnected") : "unknown"),
    value: ["Indexation Bing et signaux de visibilité hors Google.", "Bing indexing and visibility signals outside Google."],
    permissions: ["Clé API Bing (gratuite), aucun compte de service.", "Bing API key (free), no service account."],
    requirements: ["Un site validé dans Bing Webmaster Tools.", "A site verified in Bing Webmaster Tools."],
    fallback: ["Sans clé : l'analyse technique de la page (robots, métadonnées, schéma) reste complète.", "Without a key: page-level technical analysis (robots, metadata, schema) stays complete."],
    cta: ["#tracking/settings", "Configurer Bing", "Configure Bing"],
  },
  {
    id: "gtm",
    title: ["Google Tag Manager", "Google Tag Manager"],
    status: () => "unknown",
    value: ["Inventaire des balises, détection des manques et vérifications avant modification.", "Tag inventory, gap detection and pre-change verification."],
    permissions: ["Accès lecteur au conteneur GTM pour le compte de service.", "Reader access to the GTM container for the service account."],
    requirements: ["Un conteneur GTM renseigné (accounts/<id>/containers/<id>) par un administrateur.", "A GTM container entered (accounts/<id>/containers/<id>) by an administrator."],
    fallback: ["Sans conteneur : la vérification in situ reste possible manuellement via les guides.", "Without a container: in-situ verification remains possible manually via the guides."],
    cta: ["#gtm", "Ouvrir GTM", "Open GTM"],
  },
  {
    id: "ai",
    title: ["Moteurs IA et visibilité", "AI engines and visibility"],
    status: () => "unknown",
    value: ["Taux de mention, citations et portefeuille de prompts par moteur.", "Mention rate, citations and prompt portfolio per engine."],
    permissions: ["Selon le moteur : clé API autorisée ou export manuel ; aucune clé payante obligatoire.", "Per engine: an authorized API key or manual export; no mandatory paid key."],
    requirements: ["Prompts cohérents enregistrés et, si disponible, un accès moteur autorisé.", "Consistent saved prompts and, where available, an authorized engine access."],
    fallback: ["Sans connecteur : import des réponses collectées localement ; les mesures restent datées et sourcées.", "Without a connector: import answers collected locally; measurements stay dated and sourced."],
    cta: ["#ai", "Ouvrir la visibilité IA", "Open AI visibility"],
  },
  {
    id: "market",
    title: ["Intelligence marché", "Market intelligence"],
    status: () => "unknown",
    value: ["Mots-clés enregistrés, historique de positions et paysages concurrentiels.", "Saved keywords, rank history and competitive landscapes."],
    permissions: ["Aucune donnée tierce payante obligatoire ; sources autorisées seulement.", "No mandatory paid third-party data; authorized sources only."],
    requirements: ["Des ensembles de mots-clés et, si activé, l'accès au partenaire de données.", "Keyword sets and, if enabled, access to the data partner."],
    fallback: ["Sans accès : recherche locale, extraits Common Crawl autorisés et imports.", "Without access: local research, authorized Common Crawl extracts and imports."],
    cta: ["#market", "Ouvrir l'intelligence marché", "Open market intelligence"],
  },
  {
    id: "crm",
    title: ["CRM", "CRM"],
    status: () => "unknown",
    value: ["Contacts, pipeline et cohortes clients reliés aux parcours observés.", "Contacts, pipeline and customer cohorts linked to observed journeys."],
    permissions: ["Autorisation explicite du connecteur CRM ; écritures externes désactivées par défaut.", "Explicit CRM connector authorization; external writes off by default."],
    requirements: ["Un connecteur qualifié (imports CSV/JSON toujours disponibles sinon).", "A qualified connector (CSV/JSON imports always available otherwise)."],
    fallback: ["Sans connecteur : import de contacts et qualification manuelle des leads.", "Without a connector: contact import and manual lead qualification."],
    cta: ["#crm", "Ouvrir la CRM", "Open CRM"],
  },
  {
    id: "social",
    title: ["Social", "Social"],
    status: () => "unknown",
    value: ["Écoute, performance et préparation de campagnes à partir d'exports autorisés.", "Listening, performance and campaign prep from authorized exports."],
    permissions: ["Autorisation du compte social concerné ; aucune publication autonome.", "Authorization of the relevant social account; no autonomous publishing."],
    requirements: ["Un export ou une API autorisée du réseau concerné.", "An authorized export or API from the relevant network."],
    fallback: ["Sans connexion : analyse de contenu et calendrier restent disponibles.", "Without a connection: content analysis and calendar remain available."],
    cta: ["#social", "Ouvrir Social", "Open Social"],
  },
  {
    id: "ecommerce",
    title: ["Commerce", "Commerce"],
    status: () => "unknown",
    value: ["Catalogue, ventes et attributions e-commerce observés.", "Observed catalogue, sales and e-commerce attribution."],
    permissions: ["Autorisation de la boutique (Shopify, PrestaShop ou import).", "Shop authorization (Shopify, PrestaShop or import)."],
    requirements: ["Une boutique autorisée ou un import catalogue/ventes.", "An authorized shop or a catalogue/sales import."],
    fallback: ["Sans boutique : le catalogue est relu depuis le site public ou importé en JSON.", "Without a shop: the catalogue is read from the public site or imported as JSON."],
    cta: ["#ecommerce", "Ouvrir Commerce", "Open Commerce"],
  },
  {
    id: "local",
    title: ["Présence locale (GBP)", "Local presence (GBP)"],
    status: () => "unknown",
    value: ["Fiche Google Business Profile, avis et demandes d'itinéraire par établissement.", "Google Business Profile listing, reviews and direction requests per location."],
    permissions: ["Accès GBP autorisé par établissement ; mises à jour supervisées seulement.", "Per-location authorized GBP access; supervised updates only."],
    requirements: ["Un établissement GBP rattaché à un domaine vérifié.", "A GBP location attached to a verified domain."],
    fallback: ["Sans accès : suivi local CSV et réseau local restent disponibles.", "Without access: local CSV tracking and the local network remain available."],
    cta: ["#local_seo/network", "Ouvrir le réseau local", "Open the local network"],
  },
];

const ORDER = { disconnected: 0, unknown: 1, connected: 2 };

/** Panneau d'onboarding progressif, monté en fin de statut Tracking. */
export function renderConnectorGuide(d, state) {
  const section = el("section", "c-card c-pad");
  section.append(
    el("h3", "", L("Connecteurs : que pouvez-vous brancher maintenant ?", "Connectors: what can you plug in now?")),
    el("p", "c-note", L("Chaque module indique pourquoi il manque, les autorisations demandées, les prérequis, l'option sans connexion et l'action directe. Rien d'obligatoire : l'audit et les imports locaux restent des chemins de premier rang.", "Each module shows why it is missing, the permissions requested, the prerequisites, the no-connection option and the direct action. Nothing is mandatory: the audit and local imports remain first-class paths."))
  );
  const modules = MODULES.map((m) => ({ m, status: m.status(d, state) })).sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.m.id.localeCompare(b.m.id));
  for (const { m, status } of modules) {
    const card = el("div", "c-note");
    const badge = el("span", STATUS_CLASS[status], L(...STATUS_LABEL[status]));
    const head = el("h4", "", P(m.title));
    head.append(" ", badge);
    card.append(head, el("p", "", `${L("Pourquoi :", "Why:")} ${P(m.value)}`));
    if (status !== "connected") {
      card.append(
        el("p", "", `${L("Autorisations :", "Permissions:")} ${P(m.permissions)}`),
        el("p", "", `${L("Prérequis :", "Prerequisites:")} ${P(m.requirements)}`),
        el("p", "", `${L("Sans connexion :", "Without it:")} ${P(m.fallback)}`)
      );
    }
    const cta = el("a", "btn btn-small", L(m.cta[1], m.cta[2]));
    cta.href = m.cta[0];
    card.append(" ", cta);
    section.append(card);
  }
  return section;
}
