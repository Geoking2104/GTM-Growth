/* U02.01 — Cockpit de décision : une observation réelle par dimension de
 * croissance (recherche organique, visibilité IA, présence locale, revenus,
 * objectif, alertes). Une métrique absente reste absente : la tuile affiche
 * la raison concrète et l'action pour l'obtenir, jamais un zéro inventé. */
import { el } from "./render.js";
import { LANG } from "./i18n.js";
import { metricIcon } from "./visuals.js";
import { sourceAvailability } from "./decision-workspace.js";
import { COACH_GOALS } from "./coach-model.js";

const L = (fr, en) => (LANG === "fr" ? fr : en);
const num = (value) => (Number.isFinite(Number(value)) ? Number(value).toLocaleString(LANG === "fr" ? "fr-FR" : "en-GB") : "—");
const pct = (value) => (Number.isFinite(Number(value)) ? `${Number(value).toLocaleString(LANG, { maximumFractionDigits: 1 })} %` : "—");

function tile(symbol, title, value, evidence, ctaLabel, ctaHref) {
  const card = el("section", "audience-card cockpit-tile");
  const heading = el("h4", "", title);
  heading.prepend(metricIcon(symbol));
  card.append(heading, el("p", "audience-total", value), el("p", "c-note", evidence));
  if (ctaLabel) {
    const link = el("a", "btn btn-small", ctaLabel);
    link.href = ctaHref;
    card.append(link);
  }
  return card;
}

/** Late connector reads update their tile in place, never another view. */
function retile(card, value, evidence, ctaLabel, ctaHref) {
  card.querySelector(".audience-total").textContent = value;
  card.querySelector(".c-note").textContent = evidence;
  const link = card.querySelector("a");
  if (!link) {
    if (ctaLabel) { const add = el("a", "btn btn-small", ctaLabel); add.href = ctaHref; card.append(add); }
    return;
  }
  if (!ctaLabel) { link.remove(); return; }
  link.textContent = ctaLabel;
  link.href = ctaHref;
}

const hostOf = (url) => { try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };

export function renderCockpit({ overview, status, search, ga4, bing, ai, state, api }) {
  const root = el("section", "decision-cockpit");
  root.dataset.coachSection = "overview";
  const head = el("div", "");
  head.append(
    el("p", "journey-board-eyebrow", L("VOTRE COCKPIT DE DÉCISION", "YOUR DECISION COCKPIT")),
    el("h2", "", L("Ce qui marche, ce qui manque, la prochaine action", "What works, what is missing, the next action")),
  );
  root.append(head, el("p", "c-note", L(
    "Chaque tuile affiche une observation réelle et sa source. Une métrique absente reste absente : sa raison et l'action pour l'obtenir sont indiquées.",
    "Each tile shows a real observation and its source. A missing metric stays missing: its reason and the action to get it are shown.")));
  const grid = el("div", "audience-grid");
  root.append(grid);
  const period = `${state?.days ?? 28} ${L("derniers jours", "last days")}`;

  // 1. Recherche organique : clics Search Console observés, rien d'autre.
  const clicks = search && !search.problem && Number.isFinite(Number(search.totals?.clicks)) ? Number(search.totals.clicks) : null;
  grid.append(clicks !== null
    ? tile("search", L("Recherche organique", "Organic search"), num(clicks), `${L("Clics Search Console", "Search Console clicks")} · ${period}`, L("Voir le détail →", "Open details →"), "#gsc")
    : tile("search", L("Recherche organique", "Organic search"), "—", !status
      ? L("Statut des accès indisponible.", "Connection status unavailable.")
      : status.gsc?.hasAccess === false
        ? L("Accès Search Console refusé ou incomplet.", "Search Console access denied or incomplete.")
        : !state?.property
          ? L("Aucune propriété Search Console choisie.", "No Search Console property selected.")
          : L("Aucune donnée sur la période.", "No data for this period."),
      L("Vérifier la connexion →", "Check the connection →"), "#tracking/status"));

  // 2. Visibilité IA : réponses collectées, jamais le score GEO.
  const aiReady = Boolean(ai && !ai.unavailable && Number.isFinite(Number(ai.total)));
  grid.append(aiReady
    ? tile("eye", L("Visibilité IA", "AI visibility"), pct(ai.visibility), `${num(ai.total)} ${L("réponses analysées · taux de mention observé", "answers analyzed · observed mention rate")}`, L("Consulter les preuves →", "Inspect evidence →"), "#ai_visibility")
    : tile("eye", L("Visibilité IA", "AI visibility"), "—", L("Réponses IA à collecter ou importer. L'audit GEO mesure la préparation, pas les mentions.", "AI answers need collecting or importing. The GEO audit measures readiness, not mentions."), L("Importer des réponses →", "Import answers →"), "#ai_visibility"));

  // 3. Présence locale : état réel du profil Google Business Profile.
  const localTile = tile("local_seo", L("Présence locale", "Local presence"), "…", L("Vérification de la connexion…", "Checking the connection…"), null);
  grid.append(localTile);
  void api("/local-seo/state", {})
    .then((value) => {
      const availability = value ? sourceAvailability("gbp", value) : "unavailable";
      retile(localTile,
        availability === "connected" ? L("Fiche reliée", "Profile connected") : "—",
        availability === "connected"
          ? L("Google Business Profile relié à cet espace.", "Google Business Profile connected to this workspace.")
          : L("Aucune fiche Google Business Profile reliée à cet espace.", "No Google Business Profile connected to this workspace."),
        L("Gérer ma fiche →", "Manage my profile →"), "#local_seo/network");
    })
    .catch(() => retile(localTile, "—", L("Statut de la fiche indisponible.", "Profile status unavailable."), L("Gérer ma fiche →", "Manage my profile →"), "#local_seo/network"));

  // 4. Revenus et clients : comptages du CRM de l'espace, ou la raison.
  const revenueTile = tile("crm", L("Revenus et clients", "Revenue and customers"), "…", L("Vérification des sources…", "Checking sources…"), null);
  grid.append(revenueTile);
  const setRevenue = (value) => {
    if (value && value.settings?.enabled === true) {
      const counts = value.counts ?? {};
      retile(revenueTile, num(counts.contacts),
        `${num(counts.events)} ${L("événements suivis · CRM de cet espace", "tracked events · this workspace CRM")}`,
        L("Ouvrir mes clients →", "Open my customers →"), "#crm");
    } else {
      retile(revenueTile, "—",
        L("Aucune source de revenus suivie. Connectez une boutique ou activez le CRM.", "No revenue source tracked. Connect a store or enable the CRM."),
        L("Connecter une source →", "Connect a source →"), "#commerce");
    }
  };
  void api("/crm/overview", {}).then(setRevenue).catch(() => setRevenue(null));

  // 5. Objectif de l'espace : projet déclaré (objectif, offre, audience, marché), jamais inventé.
  const growth = state?.me?.tenant?.growthProfile;
  const goalOption = growth?.goal ? COACH_GOALS.find((g) => g.id === growth.goal) : null;
  const profile = state?.me?.tenant?.siteProfiles?.[hostOf(state?.url)];
  grid.append(goalOption
    ? tile("overview", L("Objectif de l'espace", "Workspace goal"), LANG === "fr" ? goalOption.fr : goalOption.en,
        [growth.offer, growth.audience, growth.market].filter(Boolean).length === 3
          ? L("Projet déclaré : objectif, offre, audience et marché renseignés.", "Declared project: goal, offer, audience and market filled in.")
          : L("Objectif déclaré · offre, audience et marché à compléter.", "Goal declared · offer, audience and market to complete."),
        L("Compléter mon projet →", "Complete my project →"), "#settings/sources")
    : profile?.industry
      ? tile("overview", L("Objectif de l'espace", "Workspace goal"), profile.name || "—", L(`Secteur déclaré : ${profile.industry}.`, `Declared industry: ${profile.industry}.`), L("Compléter mon profil →", "Complete my profile →"), "#settings/sources")
      : tile("overview", L("Objectif de l'espace", "Workspace goal"), "—", L("Profil de site non renseigné : secteur, offre et audience guident les priorités.", "Site profile not filled in: industry, offer and audience guide priorities."), L("Compléter mon profil →", "Complete my profile →"), "#settings/sources"));

  // 6. Alertes d'indexation : contrôles IndexNow réellement en échec.
  const checks = overview?.indexnow?.checks ?? [];
  const fails = checks.filter((c) => c.status !== "pass").length;
  grid.append(overview?.indexnow
    ? tile("indexnow", L("Alertes d'indexation", "Indexing alerts"), String(fails), fails
      ? L(`${fails} contrôle${fails > 1 ? "s" : ""} IndexNow à corriger · audit de la page sélectionnée`, `${fails} IndexNow check${fails > 1 ? "s" : ""} to fix · selected page audit`)
      : L("Aucun contrôle IndexNow en échec sur la page analysée.", "No failed IndexNow check on the analysed page."),
      L("Voir les contrôles →", "View checks →"), "#indexnow/readiness")
    : tile("indexnow", L("Alertes d'indexation", "Indexing alerts"), "—", L("Analyse en attente : lancez la lecture de votre site.", "Analysis pending: run your website read."), L("Voir les contrôles →", "View checks →"), "#indexnow/readiness"));

  return root;
}
