/* U02.01 — Cockpit de décision : une observation réelle par dimension de
 * croissance (recherche organique, visibilité IA, présence locale, revenus,
 * objectif, alertes). Une métrique absente reste absente : la tuile affiche
 * la raison concrète et l'action pour l'obtenir, jamais un zéro inventé.
 * U02.04 — chaque KPI et CTA porte une explication contextuelle : source,
 * moment d'observation, périmètre, dénominateur, méthode, preuve manquante,
 * relations et prochaine action (kpi-explanations.js). */
import { el } from "./render.js";
import { LANG } from "./i18n.js";
import { metricIcon } from "./visuals.js";
import { sourceAvailability } from "./decision-workspace.js";
import { COACH_GOALS } from "./coach-model.js";
import { kpiExplain } from "./kpi-explanations.js";

const L = (fr, en) => (LANG === "fr" ? fr : en);
const num = (value) => (Number.isFinite(Number(value)) ? Number(value).toLocaleString(LANG === "fr" ? "fr-FR" : "en-GB") : "—");
const pct = (value) => (Number.isFinite(Number(value)) ? `${Number(value).toLocaleString(LANG, { maximumFractionDigits: 1 })} %` : "—");

function tile(symbol, title, value, evidence, ctaLabel, ctaHref, explain) {
  const card = el("section", "audience-card cockpit-tile");
  const heading = el("h4", "", title);
  heading.prepend(metricIcon(symbol));
  card.append(heading, el("p", "audience-total", value), el("p", "c-note", evidence));
  if (ctaLabel) {
    const link = el("a", "btn btn-small", ctaLabel);
    link.href = ctaHref;
    card.append(link);
  }
  if (explain) card.append(explain);
  return card;
}

/** Late connector reads update their tile in place, never another view. */
function retile(card, value, evidence, ctaLabel, ctaHref) {
  card.querySelector(".audience-total").textContent = value;
  card.querySelector(".c-note").textContent = evidence;
  const link = card.querySelector("a.btn");
  if (!link) {
    if (ctaLabel) {
      const add = el("a", "btn btn-small", ctaLabel);
      add.href = ctaHref;
      const explain = card.querySelector(".ds-explain");
      if (explain) card.insertBefore(add, explain);
      else card.append(add);
    }
    return;
  }
  if (!ctaLabel) { link.remove(); return; }
  link.textContent = ctaLabel;
  link.href = ctaHref;
}

/** U02.04: a live read updates the tile's missing-evidence line in place. */
const explainMissing = (card, text) => {
  const dd = card.querySelector('[data-field="missingEvidence"]');
  if (dd) dd.textContent = text;
};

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
  const window = L(`Fenêtre observée : ${period}`, `Observed window: ${period}`);
  const readAt = L("Lu à l'ouverture de ce tableau de bord", "Read when this board was opened");
  const noneObserved = L("Aucune : la valeur affichée est une observation réelle.", "None: the displayed value is a real observation.");

  // 1. Recherche organique : clics Search Console observés, rien d'autre.
  const clicks = search && !search.problem && Number.isFinite(Number(search.totals?.clicks)) ? Number(search.totals.clicks) : null;
  const clicksMissing = !status
    ? L("Statut des accès indisponible.", "Connection status unavailable.")
    : status.gsc?.hasAccess === false
      ? L("Accès Search Console refusé ou incomplet.", "Search Console access denied or incomplete.")
      : !state?.property
        ? L("Aucune propriété Search Console choisie.", "No Search Console property selected.")
        : L("Aucune donnée sur la période.", "No data for this period.");
  grid.append(clicks !== null
    ? tile("search", L("Recherche organique", "Organic search"), num(clicks), `${L("Clics Search Console", "Search Console clicks")} · ${period}`, L("Voir le détail →", "Open details →"), "#gsc",
      kpiExplain("organic_search", { observedAt: window, scope: state?.property, missing: noneObserved }))
    : tile("search", L("Recherche organique", "Organic search"), "—", clicksMissing, L("Vérifier la connexion →", "Check the connection →"), "#tracking/status",
      kpiExplain("organic_search", { observedAt: window, scope: state?.property, missing: clicksMissing })));

  // 2. Visibilité IA : réponses collectées, jamais le score GEO.
  const aiReady = Boolean(ai && !ai.unavailable && Number.isFinite(Number(ai.total)));
  const aiScope = L("Réponses collectées dans cet espace", "Answers collected in this workspace");
  grid.append(aiReady
    ? tile("eye", L("Visibilité IA", "AI visibility"), pct(ai.visibility), `${num(ai.total)} ${L("réponses analysées · taux de mention observé", "answers analyzed · observed mention rate")}`, L("Consulter les preuves →", "Inspect evidence →"), "#ai_visibility",
      kpiExplain("ai_visibility", { observedAt: readAt, scope: aiScope, missing: noneObserved }))
    : tile("eye", L("Visibilité IA", "AI visibility"), "—", L("Réponses IA à collecter ou importer. L'audit GEO mesure la préparation, pas les mentions.", "AI answers need collecting or importing. The GEO audit measures readiness, not mentions."), L("Importer des réponses →", "Import answers →"), "#ai_visibility",
      kpiExplain("ai_visibility", { observedAt: readAt, scope: aiScope, missing: L("Réponses IA à collecter ou importer.", "AI answers need collecting or importing.") })));

  // 3. Présence locale : état réel du profil Google Business Profile.
  const localScope = L("Connexion Google Business Profile de cet espace", "Google Business Profile connection of this workspace");
  const localChecking = L("Vérification de la connexion…", "Checking the connection…");
  const localTile = tile("local_seo", L("Présence locale", "Local presence"), "…", localChecking, null,
    kpiExplain("local_presence", { observedAt: readAt, scope: localScope, missing: localChecking }));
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
      explainMissing(localTile, availability === "connected"
        ? noneObserved
        : L("Aucune fiche Google Business Profile reliée à cet espace.", "No Google Business Profile connected to this workspace."));
    })
    .catch(() => {
      retile(localTile, "—", L("Statut de la fiche indisponible.", "Profile status unavailable."), L("Gérer ma fiche →", "Manage my profile →"), "#local_seo/network");
      explainMissing(localTile, L("Statut de la fiche indisponible.", "Profile status unavailable."));
    });

  // 4. Revenus et clients : comptages du CRM de l'espace, ou la raison.
  const crmScope = L("CRM de cet espace", "This workspace CRM");
  const crmChecking = L("Vérification des sources…", "Checking sources…");
  const revenueTile = tile("crm", L("Revenus et clients", "Revenue and customers"), "…", crmChecking, null,
    kpiExplain("revenue_customers", { observedAt: readAt, scope: crmScope, missing: crmChecking }));
  grid.append(revenueTile);
  const setRevenue = (value) => {
    if (value && value.settings?.enabled === true) {
      const counts = value.counts ?? {};
      retile(revenueTile, num(counts.contacts),
        `${num(counts.events)} ${L("événements suivis · CRM de cet espace", "tracked events · this workspace CRM")}`,
        L("Ouvrir mes clients →", "Open my customers →"), "#crm");
      explainMissing(revenueTile, noneObserved);
    } else {
      retile(revenueTile, "—",
        L("Aucune source de revenus suivie. Connectez une boutique ou activez le CRM.", "No revenue source tracked. Connect a store or enable the CRM."),
        L("Connecter une source →", "Connect a source →"), "#commerce");
      explainMissing(revenueTile, L("Aucune source de revenus suivie.", "No revenue source tracked."));
    }
  };
  void api("/crm/overview", {}).then(setRevenue).catch(() => setRevenue(null));

  // 5. Objectif de l'espace : projet déclaré (objectif, offre, audience, marché), jamais inventé.
  const growth = state?.me?.tenant?.growthProfile;
  const goalOption = growth?.goal ? COACH_GOALS.find((g) => g.id === growth.goal) : null;
  const profile = state?.me?.tenant?.siteProfiles?.[hostOf(state?.url)];
  const goalScope = L("Cet espace de travail", "This workspace");
  grid.append(goalOption
    ? tile("overview", L("Objectif de l'espace", "Workspace goal"), LANG === "fr" ? goalOption.fr : goalOption.en,
        [growth.offer, growth.audience, growth.market].filter(Boolean).length === 3
          ? L("Projet déclaré : objectif, offre, audience et marché renseignés.", "Declared project: goal, offer, audience and market filled in.")
          : L("Objectif déclaré · offre, audience et marché à compléter.", "Goal declared · offer, audience and market to complete."),
        L("Compléter mon projet →", "Complete my project →"), "#settings/sources",
        kpiExplain("workspace_goal", { scope: goalScope, missing: [growth.offer, growth.audience, growth.market].filter(Boolean).length === 3
          ? L("Aucune : objectif, offre, audience et marché sont déclarés.", "None: goal, offer, audience and market are declared.")
          : L("Offre, audience ou marché à compléter.", "Offer, audience or market to complete.") }))
    : profile?.industry
      ? tile("overview", L("Objectif de l'espace", "Workspace goal"), profile.name || "—", L(`Secteur déclaré : ${profile.industry}.`, `Declared industry: ${profile.industry}.`), L("Compléter mon profil →", "Complete my profile →"), "#settings/sources",
          kpiExplain("workspace_goal", { scope: goalScope, missing: L(`Secteur déclaré : ${profile.industry}.`, `Declared industry: ${profile.industry}.`) }))
      : tile("overview", L("Objectif de l'espace", "Workspace goal"), "—", L("Profil de site non renseigné : secteur, offre et audience guident les priorités.", "Site profile not filled in: industry, offer and audience guide priorities."), L("Compléter mon profil →", "Complete my profile →"), "#settings/sources",
          kpiExplain("workspace_goal", { scope: goalScope, missing: L("Profil de site non renseigné : secteur, offre et audience guident les priorités.", "Site profile not filled in: industry, offer and audience guide priorities.") })));

  // 6. Alertes d'indexation : contrôles IndexNow réellement en échec.
  const checks = overview?.indexnow?.checks ?? [];
  const fails = checks.filter((c) => c.status !== "pass").length;
  const alertsScope = L("Page analysée lors du dernier audit", "Page analysed in the latest audit");
  grid.append(overview?.indexnow
    ? tile("indexnow", L("Alertes d'indexation", "Indexing alerts"), String(fails), fails
      ? L(`${fails} contrôle${fails > 1 ? "s" : ""} IndexNow à corriger · audit de la page sélectionnée`, `${fails} IndexNow check${fails > 1 ? "s" : ""} to fix · selected page audit`)
      : L("Aucun contrôle IndexNow en échec sur la page analysée.", "No failed IndexNow check on the analysed page."),
      L("Voir les contrôles →", "View checks →"), "#indexnow/readiness",
      kpiExplain("indexing_alerts", { observedAt: readAt, scope: alertsScope, missing: noneObserved }))
    : tile("indexnow", L("Alertes d'indexation", "Indexing alerts"), "—", L("Analyse en attente : lancez la lecture de votre site.", "Analysis pending: run your website read."), L("Voir les contrôles →", "View checks →"), "#indexnow/readiness",
      kpiExplain("indexing_alerts", { observedAt: readAt, scope: alertsScope, missing: L("Analyse en attente : lancez la lecture de votre site.", "Analysis pending: run your website read.") })));

  return root;
}
