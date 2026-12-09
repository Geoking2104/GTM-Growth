/* U02.04 — Explication contextuelle de chaque KPI et CTA du cockpit (spec §6) :
 * source, moment d'observation, périmètre, dénominateur, méthode, preuve
 * manquante, relations et prochaine action. Les champs dynamiques (moment,
 * périmètre réel, preuve manquante) viennent de l'état vivant du cockpit ;
 * un champ sans valeur réelle reste explicitement indisponible, jamais inventé. */
import { LANG } from "./i18n.js";
import { dsExplain } from "./design-system.js";

/** Static explanation dictionary per cockpit KPI (FR/EN).
 * Observation time, scope and missing evidence are passed by the caller
 * because they depend on the live state. */
export const KPI_EXPLAIN = Object.freeze({
  organic_search: Object.freeze({
    fr: Object.freeze({
      source: "Search Console (API Google).",
      denominator: "Somme des clics de toutes les requêtes retournées par la Search Console pour la propriété et la période sélectionnées.",
      method: "Addition des clics quotidiens rapportés par l'API ; aucune estimation, aucune extrapolation hors de la fenêtre observée.",
      relationships: [
        { label: "Visibilité IA", href: "#ai_visibility" },
        { label: "Alertes d'indexation", href: "#indexnow/readiness" },
      ],
      nextAction: { label: "Vérifier la connexion", href: "#tracking/status" },
    }),
    en: Object.freeze({
      source: "Search Console (Google API).",
      denominator: "Sum of clicks across all queries returned by Search Console for the selected property and period.",
      method: "Sum of the daily clicks reported by the API; no estimate, no extrapolation beyond the observed window.",
      relationships: [
        { label: "AI visibility", href: "#ai_visibility" },
        { label: "Indexing alerts", href: "#indexnow/readiness" },
      ],
      nextAction: { label: "Check the connection", href: "#tracking/status" },
    }),
  }),
  ai_visibility: Object.freeze({
    fr: Object.freeze({
      source: "Réponses d'IA collectées ou importées dans cet espace ; jamais l'audit GEO.",
      denominator: "Taux de mention = réponses mentionnant la marque ÷ réponses analysées ; échantillon spécifique, pas une population.",
      method: "Comptage des mentions observées dans les réponses collectées ; l'audit GEO mesure la préparation, pas les mentions.",
      relationships: [{ label: "Recherche organique", href: "#gsc" }],
      nextAction: { label: "Importer des réponses", href: "#ai_visibility" },
    }),
    en: Object.freeze({
      source: "AI answers collected or imported in this workspace; never the GEO audit.",
      denominator: "Mention rate = answers mentioning the brand ÷ answers analyzed; a specific sample, not a population.",
      method: "Count of mentions observed in the collected answers; the GEO audit measures readiness, not mentions.",
      relationships: [{ label: "Organic search", href: "#gsc" }],
      nextAction: { label: "Import answers", href: "#ai_visibility" },
    }),
  }),
  local_presence: Object.freeze({
    fr: Object.freeze({
      source: "État de la connexion Google Business Profile de cet espace (API, pas de scraping de fiche).",
      denominator: "Sans objet : la tuile affiche un état de connexion, pas un taux.",
      method: "Contrôle direct de la connexion à l'ouverture du cockpit ; aucune donnée de fiche n'est lue ici.",
      relationships: [],
      nextAction: { label: "Gérer ma fiche", href: "#local_seo/network" },
    }),
    en: Object.freeze({
      source: "Google Business Profile connection state of this workspace (API, no profile scraping).",
      denominator: "Not applicable: the tile shows a connection state, not a rate.",
      method: "Direct connection check when the cockpit opens; no profile data is read here.",
      relationships: [],
      nextAction: { label: "Manage my profile", href: "#local_seo/network" },
    }),
  }),
  revenue_customers: Object.freeze({
    fr: Object.freeze({
      source: "CRM de cet espace : événements et contacts réellement suivis.",
      denominator: "Valeur = nombre de contacts du CRM ; la note de la tuile donne le nombre d'événements suivis.",
      method: "Comptage brut des enregistrements du CRM ; aucune attribution de revenu modélisée.",
      relationships: [{ label: "Objectif de l'espace", href: "#settings/sources" }],
      nextAction: { label: "Connecter une source", href: "#commerce" },
    }),
    en: Object.freeze({
      source: "This workspace CRM: actually tracked events and contacts.",
      denominator: "Value = CRM contact count; the tile note gives the tracked event count.",
      method: "Raw count of CRM records; no modelled revenue attribution.",
      relationships: [{ label: "Workspace goal", href: "#settings/sources" }],
      nextAction: { label: "Connect a source", href: "#commerce" },
    }),
  }),
  workspace_goal: Object.freeze({
    fr: Object.freeze({
      source: "Projet de croissance déclaré dans les réglages de cet espace (saisie de l'utilisateur).",
      denominator: "Sans objet : valeur déclarée, pas une mesure.",
      method: "Déclaration de l'utilisateur (objectif, offre, audience, marché) ; aucune valeur déduite ou observée.",
      relationships: [{ label: "Revenus et clients", href: "#crm" }],
      nextAction: { label: "Compléter mon projet", href: "#settings/sources" },
    }),
    en: Object.freeze({
      source: "Growth project declared in this workspace settings (user input).",
      denominator: "Not applicable: a declared value, not a measurement.",
      method: "User declaration (goal, offer, audience, market); no derived or observed value.",
      relationships: [{ label: "Revenue and customers", href: "#crm" }],
      nextAction: { label: "Complete my project", href: "#settings/sources" },
    }),
  }),
  indexing_alerts: Object.freeze({
    fr: Object.freeze({
      source: "Contrôles IndexNow de l'audit de la page sélectionnée.",
      denominator: "Valeur = contrôles en échec sur la page analysée ; le total des contrôles est visible dans la vue IndexNow.",
      method: "Comptage des contrôles dont le statut n'est pas « pass » dans le dernier audit de la page.",
      relationships: [
        { label: "Recherche organique", href: "#gsc" },
        { label: "Visibilité IA", href: "#ai_visibility" },
      ],
      nextAction: { label: "Voir les contrôles", href: "#indexnow/readiness" },
    }),
    en: Object.freeze({
      source: "IndexNow checks from the selected page audit.",
      denominator: "Value = failed checks on the analysed page; the total checks are visible in the IndexNow view.",
      method: "Count of checks whose status is not “pass” in the latest page audit.",
      relationships: [
        { label: "Organic search", href: "#gsc" },
        { label: "AI visibility", href: "#ai_visibility" },
      ],
      nextAction: { label: "View checks", href: "#indexnow/readiness" },
    }),
  }),
});

/** Build the contextual explanation for a cockpit KPI. Dynamic fields
 * (observation time, scope, missing evidence) override the registry; an
 * unknown key renders every field explicitly unavailable, never invented. */
export function kpiExplain(key, dynamic = {}) {
  const entry = KPI_EXPLAIN[key]?.[LANG === "fr" ? "fr" : "en"];
  return dsExplain({ ...entry, ...dynamic });
}
