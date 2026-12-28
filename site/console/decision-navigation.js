/** Business navigation over the existing console routes (spec U02.02: nine areas).
 * Legacy section deep links stay valid: only the primary navigation is reorganised.
 * No provider writes. */
export const DECISION_AREAS = [
  { id: 'overview', icon: 'overview', fr: 'Cockpit & Priorités', en: 'Cockpit & Priorities', description: ['Choisissez la prochaine action à partir de vos constats et de vos alertes.', 'Choose the next action from your findings and alerts.'] },
  { id: 'intelligence', icon: 'search', fr: 'Intelligence & Diagnostic', en: 'Intelligence & Diagnosis', description: ['Comprenez les obstacles, les intentions et les preuves disponibles.', 'Understand obstacles, intent and available evidence.'] },
  { id: 'visibility', icon: 'eye', fr: 'Visibilité & Indexation', en: 'Visibility & Indexing', description: ['Suivez où votre site apparaît dans la recherche et les moteurs IA.', 'Track where your site appears in search and AI engines.'] },
  { id: 'content', icon: 'pen', fr: 'Contenus & Fichiers', en: 'Content & Files', description: ['Préparez les contenus, métadonnées et corrections techniques.', 'Prepare content, metadata and technical fixes.'] },
  { id: 'campaigns', icon: 'workflow', fr: 'Campagnes & Validations', en: 'Campaigns & Approvals', description: ['Organisez les campagnes et leurs circuits de validation.', 'Organize campaigns and their review workflows.'] },
  { id: 'customers', icon: 'crm', fr: 'Clients & Parcours', en: 'Customers & Journeys', description: ['Explorez les parcours, l’offre et les établissements.', 'Explore journeys, the offer and locations.'] },
  { id: 'performance', icon: 'ga4', fr: 'Performance & Revenus', en: 'Performance & Revenue', description: ['Lisez les résultats observés et leurs limites de mesure.', 'Read observed results and their measurement limits.'] },
  { id: 'reports', icon: 'report', fr: 'Rapports', en: 'Reports', description: ['Préparez les rapports exportables du domaine autorisé.', 'Prepare exportable reports for the authorised domain.'] },
  { id: 'settings', icon: 'settings', fr: 'Sources & Espace', en: 'Sources & Workspace', description: ['Reliez les sources et gérez les établissements, agents et accès.', 'Connect sources and manage locations, agents and access.'] },
];

/** Areas of the previous five-zone map. Their deep links keep working through
 * decisionLocation and the app redirect; they never block a route. */
export const RETIRED_AREAS = Object.freeze({
  diagnose: Object.freeze(['technical', 'tracking', 'intent', 'local']),
  impact: Object.freeze(['visibility', 'analytics', 'local', 'crm']),
  ops: Object.freeze(['inbox', 'campaigns', 'content', 'diffs', 'social', 'indexing']),
});

/** Persona views reduce nav complexity without ever hiding a route:
 * every area stays reachable by deep link and through the palette. */
export const PERSONAS = Object.freeze([
  { id: 'all', fr: 'Toutes les vues', en: 'All views', areas: Object.freeze(['overview', 'intelligence', 'visibility', 'content', 'campaigns', 'customers', 'performance', 'reports', 'settings']) },
  { id: 'owner', fr: 'Dirigeant·e', en: 'Business owner', areas: Object.freeze(['overview', 'visibility', 'customers', 'performance', 'reports', 'settings']) },
  { id: 'technical', fr: 'Technique', en: 'Technical', areas: Object.freeze(['overview', 'intelligence', 'visibility', 'content', 'settings']) },
  { id: 'growth', fr: 'Communication', en: 'Communication', areas: Object.freeze(['overview', 'content', 'campaigns', 'customers', 'settings']) },
].map(Object.freeze));
export const personaAreas = (persona) => {
  const known = PERSONAS.find(p => p.id === persona) ?? PERSONAS[0];
  return DECISION_AREAS.filter(area => known.areas.includes(area.id));
};

const item = (route, icon, fr, en, frBenefit, enBenefit, source = '', badge = '') => ({ route, icon, fr, en, frBenefit, enBenefit, source, badge });
export const DECISION_VIEWS = {
  overview: [
    { id: 'board', icon: 'overview', fr: 'Priorités', en: 'Priorities', items: [] },
    { id: 'scenarios', icon: 'calculators', fr: 'Simulateurs & Scénarios', en: 'Simulators & Scenarios', items: [
      item('#calculators/ctr','percent','Explorer les hypothèses de CTR','Explore CTR assumptions','Comparez des hypothèses de planification, pas des résultats promis.','Compare planning assumptions, not promised results.'),
      item('#calculators/value','coins','Estimer la valeur du trafic','Estimate traffic value','Modifiez le volume, la position ou les clics et le CPC équivalent.','Adjust volume, position or clicks and equivalent CPC.'),
      item('#calculators/roi','overview','Simuler un scénario de ROI','Simulate an ROI scenario','Rendez explicites vos hypothèses de conversion, marge et coût.','Make conversion, margin and cost assumptions explicit.'),
      item('#calculators/budget','wallet','Préparer un budget','Plan a budget','Testez une cible de revenu avec vos hypothèses modifiables.','Test a revenue target with editable assumptions.'),
    ] },
    { id: 'alerts', icon: 'bell', fr: 'Alertes & Suivis', en: 'Alerts & Monitoring', items: [
      item('#ops/alerts','bell','Traiter les alertes','Handle alerts','Relisez les alertes disponibles et leurs sources.','Review available alerts and their sources.'),
    ] },
  ],
  intelligence: [
    { id: 'technical', icon: 'audit', fr: 'Santé technique & IA', en: 'Technical & AI health', items: [
      item('#local_seo/website','globe','Auditer mon site','Audit my website','Rassemblez les constats SEO et les prochaines corrections.','Gather SEO findings and next corrections.'),
      item('#geo','geo','Préparer le site pour les moteurs IA','Prepare for AI engines','Contrôlez robots.txt, llms.txt et les données structurées.','Check robots.txt, llms.txt and structured data.'),
      item('#audit','audit','Examiner les pages','Inspect pages','Repérez les titres, liens et balises à corriger.','Find titles, links and tags to fix.'),
      item('#performance/psi','performance','Améliorer la vitesse','Improve speed','Distinguez tests de laboratoire et mesures terrain.','Separate lab tests from field measurements.'),
      item('#sitemap','sitemap','Contrôler la découverte des pages','Check page discovery','Explorez et auditez le sitemap.','Explore and audit the sitemap.'),
      item('#citability','citability','Faciliter la citation des contenus','Make content easier to cite','Vérifiez la structure des passages citables.','Check the structure of quotable passages.'),
    ] },
    { id: 'tracking', icon: 'tag', fr: 'Fiabilité du tracking', en: 'Tracking reliability', items: [
      item('#tracking/tags','scan','Vérifier les balises observées','Check observed tags','Examinez les balises détectées sur la page.','Inspect tags detected on the page.'),
      item('#gtm','layers','Examiner le conteneur GTM','Inspect the GTM container','Consultez les balises, versions et changements du conteneur autorisé.','Inspect tags, versions and changes in the authorised container.','gtm'),
    ] },
    { id: 'intent', icon: 'journey', fr: 'Demande & Intention', en: 'Demand & Intent', items: [
      item('#gsc/query-pages','links','Relier les requêtes aux pages','Connect queries to pages','Repérez la demande réellement observée dans Google.','Find demand actually observed in Google.','gsc'),
      item('#keywords','target','Prioriser les requêtes','Prioritise queries','Examinez les opportunités et les requêtes suivies.','Inspect opportunities and tracked queries.','gsc'),
      item('#bing','bing','Comparer la demande Bing','Compare Bing demand','Consultez les requêtes et clics disponibles.','Read available queries and clicks.','bing'),
      item('#competition','competition','Examiner la concurrence IA','Inspect AI competition','Relisez les mentions et les comparaisons avant de conclure.','Review mentions and comparisons before drawing conclusions.'),
      item('#competition/research','target','Comparer les mots-clés concurrents','Compare competitor keywords','Déclarez vos panneaux, importez des observations autorisées et lisez l’écart déterministe.','Declare your panels, import authorized observations and read the deterministic gap.'),
    ] },
  ],
  visibility: [
    { id: 'search', icon: 'google', fr: 'Visibilité de recherche', en: 'Search visibility', items: [
      item('#gsc','google','Mesurer la visibilité Google','Measure Google visibility','Comparez les clics, impressions et requêtes de recherche.','Compare search clicks, impressions and queries.','gsc'),
      item('#bing','bing','Mesurer la visibilité Bing','Measure Bing visibility','Comparez les résultats de la période sélectionnée.','Compare results for the selected period.','bing'),
    ] },
    { id: 'indexing', icon: 'indexnow', fr: 'Indexation & Positions', en: 'Indexing & Rankings', items: [
      item('#indexnow','indexnow','Préparer IndexNow','Prepare IndexNow','Vérifiez les prérequis avant une soumission explicite.','Check prerequisites before an explicit submission.'),
      item('#ops/rank','competition','Suivre les positions','Track rankings','Comparez les relevés lorsque le fournisseur est configuré.','Compare observations when the provider is configured.'),
    ] },
    { id: 'ai', icon: 'eye', fr: 'Visibilité IA', en: 'AI visibility', items: [
      item('#ai_visibility','eye','Examiner les réponses IA','Inspect AI answers','Consultez les réponses collectées ou importées et leurs limites.','Read collected or imported answers and their limitations.','ai'),
      item('#ai_tracker','robot','Tracking IA natif','Native AI tracking','Suivi natif des moteurs IA (ChatGPT, Gemini, Perplexity, Copilot, AI Overviews).','Native AI engine tracking (ChatGPT, Gemini, Perplexity, Copilot, AI Overviews).','ai'),
      item('#ops/prompts','message','Suivre les questions IA','Track AI questions','Choisissez les questions et déclenchez les collectes autorisées.','Choose questions and trigger authorised collections.'),
    ] },
  ],
  content: [
    { id: 'metadata', icon: 'generators', fr: 'Métadonnées', en: 'Metadata', items: [
      item('#generators','generators','Préparer les métadonnées','Prepare metadata','Travaillez les titres, descriptions et plans avec le contexte client.','Work on titles, descriptions and outlines using customer context.'),
    ] },
    { id: 'articles', icon: 'page', fr: 'Articles & Auteurs', en: 'Articles & Writers', items: [
      item('#ops/articles','page','Préparer un article','Prepare an article','Construisez un brief, relisez le brouillon puis confirmez son transfert.','Build a brief, review the draft, then confirm its transfer.'),
    ] },
    { id: 'files', icon: 'code', fr: 'Fichiers techniques', en: 'Technical files', items: [
      item('#apply_mode','fixes','Prévisualiser une correction robots.txt','Preview a robots.txt correction','Comparez le contenu proposé. Aucune écriture directe.','Compare the proposed content. No direct write.','','preview'),
      item('#geo/llms','filecode','Préparer llms.txt','Prepare llms.txt','Validez ou générez le fichier avant une mise en place manuelle.','Validate or generate the file before manual installation.'),
      item('#geo/schema','code','Contrôler le JSON-LD','Check JSON-LD','Lisez les constats avant de préparer une correction.','Read findings before preparing a fix.'),
    ] },
  ],
  campaigns: [
    { id: 'inbox', icon: 'approved', fr: 'Approbations', en: 'Approvals', items: [
      item('#social/approvals','social','Valider les contenus sociaux','Review social content','Retrouvez les demandes et les règles d’approbation indépendante.','Find requests and independent-review rules.'),
      item('#local_seo/network','store','Valider les corrections locales','Review local corrections','Vérifiez les preuves et le contrôle après écriture.','Check evidence and readback after a write.'),
      item('#ops/articles','page','Relire un brouillon web','Review a web draft','Un transfert WordPress crée un brouillon, pas une publication.','A WordPress transfer creates a draft, not a publication.'),
      item('#gtm','tag','Examiner les changements GTM','Review GTM changes','Les confirmations natives restent nécessaires avant publication.','Native confirmations remain required before publishing.','gtm'),
      item('#crm','crm','Vérifier les identités CRM','Verify CRM identities','Reliez uniquement les identités confirmées dans le parcours.','Link only confirmed identities in the journey.'),
    ] },
    { id: 'campaigns', icon: 'workflow', fr: 'Scénarios de campagne', en: 'Campaign scenarios', items: [
      item('#studio/campaigns','workflow','Construire un scénario visuel','Build a visual scenario','Transformez les analyses en actions, dates et responsabilités par canal.','Turn analysis findings into actions, dates and owners by channel.'),
    ] },
    { id: 'experiments', icon: 'target', fr: 'Expériences', en: 'Experiments', items: [
      item('#experiments','target','Piloter une expérience de croissance','Run a growth experiment','Déclarez hypothèse, disponibilité, intervention versionnée, plan de mesure, décision et mémoire projet.','Declare hypothesis, availability, versioned intervention, measurement design, decision and Project Memory.'),
    ] },
    { id: 'social', icon: 'megaphone', fr: 'Social & Créateurs', en: 'Social & Creators', items: [
      item('#social/campaigns','megaphone','Organiser une campagne','Organise a campaign','Définissez les objectifs et contenus à préparer.','Define goals and content to prepare.'),
      item('#social/posts','pen','Préparer les publications','Prepare posts','Conservez les étapes de validation avant diffusion.','Keep review steps before distribution.'),
      item('#social/creators','audience','Évaluer les créateurs','Review creators','Examinez les profils et les prises de contact supervisées.','Review profiles and supervised outreach.'),
      item('#social/calendar','calendar','Voir le calendrier','View the calendar','Retrouvez les dates et statuts des contenus.','Find content dates and statuses.'),
      item('#social/analytics','social','Lire les résultats sociaux','Read social results','Connectez Postiz ou ouvrez les observations importées manuellement.','Connect Postiz or open manually imported observations.','social'),
    ] },
    { id: 'listening', icon: 'social', fr: 'Écoute sociale', en: 'Social listening', items: [
      item('#social_listening','social','Écouter les mentions autorisées','Listen to authorized mentions','Sources autorisées avec conditions acceptées, mentions datées, fraîcheur explicite et performances mesurées sur une fenêtre déclarée.','Authorized sources with accepted terms, dated mentions, explicit freshness and measured performance over a declared window.'),
    ] },
    { id: 'pr', icon: 'audience', fr: 'RP & Presse', en: 'PR & Press', items: [
      item('#digital_pr','audience','Prospecter la presse et les citations','Prospect press and citations','Prospects adossés à une preuve publique et liés au CRM, pitchs confirmés explicitement, politique anti-spam et révocation durable.','Prospects backed by public evidence and linked to CRM, explicitly confirmed pitches, anti-spam policy and durable revocation.'),
    ] },
  ],
  customers: [
    { id: 'journeys', icon: 'journey', fr: 'Parcours & Revenus', en: 'Journeys & Revenue', items: [
      item('#journey','journey','Construire le parcours client','Build the customer journey','Partez des produits et besoins confirmés du client.','Start from confirmed products and customer needs.'),
      item('#crm','crm','Explorer les parcours observés','Explore observed journeys','Reliez les contacts et commandes par des identités déterministes.','Link contacts and orders through deterministic identities.','crm'),
      item('#commerce','commerce','Relier les boutiques','Connect stores','Préparez les connexions Shopify et PrestaShop de cet espace.','Prepare Shopify and PrestaShop connections for this workspace.'),
    ] },
    { id: 'local', icon: 'store', fr: 'Établissements', en: 'Locations', items: [
      item('#local_seo/network','store','Contrôler mes établissements','Review my locations','Consultez les contrôles, preuves et corrections par fiche.','Read controls, evidence and corrections per listing.'),
      item('#local_seo/planning','pin','Préparer un établissement','Plan a location','Identifiez les informations à réunir avant connexion.','Identify information to gather before connecting.'),
    ] },
    { id: 'workspace', icon: 'map', fr: 'Espace multi-établissements', en: 'Multi-location workspace', items: [
      item('#local_workspace','map','Piloter les fiches GBP multi-établissements','Manage multi-location GBP listings','Profils vérifiés contre un site détenu, performances datées, santé explicite des listings et mises à jour supervisées.','Profiles verified against an owned website, dated performance, explicit listing health and supervised updates.'),
    ] },
    { id: 'catalog', icon: 'products', fr: 'Offre & Produits', en: 'Offer & Products', items: [
      item('#catalog','products','Voir les produits et les pages','See products and pages','Gardez les preuves dans le contexte de votre offre.','Keep evidence in the context of your offer.'),
    ] },
    { id: 'clv', icon: 'coins', fr: 'Parcours, CLV & Campagnes', en: 'Journeys, CLV & Campaigns', items: [
      item('#journey_clv','coins','Piloter parcours, CLV et campagnes','Manage journeys, CLV and campaigns','Événements autorisés, identités explicites, connecteurs, segments, revenus par devise, CLV et campagnes supervisées.','Authorized events, explicit identities, adapters, segments, currency-aware revenue, CLV and supervised campaigns.'),
    ] },
  ],
  performance: [
    { id: 'analytics', icon: 'ga4', fr: 'Conversions & Analytics', en: 'Conversions & Analytics', items: [
      item('#ga4','ga4','Comprendre les visites et conversions','Understand visits and conversions','Consultez l’acquisition, les appareils et les événements clés.','Read acquisition, devices and key events.','ga4'),
      item('#ga4/ecommerce','commerce','Lire les résultats e-commerce','Read ecommerce results','Examinez les transactions reçues dans GA4.','Inspect transactions received in GA4.','ga4'),
    ] },
  ],
  reports: [
    { id: 'reports', icon: 'report', fr: 'Rapports exportables', en: 'Exportable reports', items: [
      item('#report','report','Préparer le rapport du site','Prepare the website report','Générez le rapport disponible pour le domaine autorisé.','Generate the available report for the authorised domain.'),
    ] },
  ],
  settings: [
    { id: 'sources', icon: 'plug', fr: 'Connecteurs & Statuts', en: 'Connections & Status', items: [
      item('#tracking/settings','settings','Configurer les sources de mesure','Configure measurement sources','Renseignez les propriétés et les autorisations de cet espace.','Set workspace properties and permissions.'),
      item('#tracking/status','tracking','Vérifier les accès','Check access','Consultez les résultats réels de connexion.','Read actual connection results.'),
      item('#social/connections','social','Relier les comptes sociaux','Connect social accounts','Examinez les comptes et capacités du connecteur.','Inspect connector accounts and capabilities.'),
      item('#crm/connections','crm','Configurer le CRM','Configure CRM','Choisissez le CRM natif ou un connecteur client.','Choose native CRM or a customer connector.'),
      item('#commerce','commerce','Configurer les boutiques','Configure stores','Gérez les intégrations commerciales autorisées.','Manage authorised commerce integrations.'),
    ] },
    { id: 'locations', icon: 'building', fr: 'Établissements', en: 'Locations', items: [item('#local_seo/network','store','Organiser le registre local','Organise the location registry','Gérez les établissements, pays, langues et accès locaux.','Manage locations, countries, languages and local access.')] },
    { id: 'agents', icon: 'agents', fr: 'Agents & Intégrations', en: 'Agents & Integrations', items: [item('#agents','agents','Gérer les agents connectés','Manage connected agents','Examinez les autorisations, expirations et révocations.','Review permissions, expiry and revocation.')] },
    { id: 'sdk', icon: 'code', fr: 'SDK Connecteurs', en: 'Connector SDK', items: [
      item('#connector_sdk','code','Gérer les contrats et preuves SDK','Manage Connector SDK contracts and evidence','Contrats SDK, verdicts de quota explicites, fraîcheur admin, imports locaux à coût zéro et acceptation G09.','SDK contracts, explicit quota verdicts, admin freshness, zero-cost local imports and G09 acceptance.'),
    ] },
    { id: 'access', icon: 'key', fr: 'Abonnement & Accès', en: 'Subscription & Access', items: [
      item('#tracking/access','key','Gérer les accès à l’espace','Manage workspace access','Retrouvez les rôles et autorisations existants.','Find existing roles and permissions.'),
      item('#billing','billing','Consulter l’abonnement','View subscription','Vérifiez la disponibilité et l’état réel de l’offre Cloud.','Check availability and actual Cloud subscription status.'),
    ] },
  ],
};

/** Legacy links stay valid: every source bookmark resolves into its new area. */
export function decisionLocation(section, tab = '') {
  if (section === 'overview') return { area: 'overview', view: ['scenarios', 'alerts'].includes(tab) ? tab : 'board' };
  if (['intelligence', 'visibility', 'content', 'campaigns', 'customers', 'performance', 'reports', 'settings'].includes(section)) {
    const views = DECISION_VIEWS[section];
    return { area: section, view: views.some(v => v.id === tab) ? tab : views[0].id };
  }
  if (section === 'portfolio') return { area: 'portfolio', view: 'workspaces' };
  if (section === 'studio') return { area: 'campaigns', view: 'campaigns' };
  // Retired business areas keep their deep links through the new nine-area map.
  if (section === 'diagnose') {
    if (tab === 'local') return { area: 'customers', view: 'local' };
    return { area: 'intelligence', view: ['technical', 'tracking', 'intent'].includes(tab) ? tab : 'technical' };
  }
  if (section === 'impact') {
    if (tab === 'visibility') return { area: 'visibility', view: 'search' };
    if (tab === 'local') return { area: 'customers', view: 'local' };
    if (tab === 'crm') return { area: 'customers', view: 'journeys' };
    return { area: 'performance', view: 'analytics' };
  }
  if (section === 'ops' && ['', ...RETIRED_AREAS.ops].includes(tab)) {
    if (tab === 'content') return { area: 'content', view: 'metadata' };
    if (tab === 'diffs') return { area: 'content', view: 'files' };
    if (tab === 'indexing') return { area: 'visibility', view: 'indexing' };
    return { area: 'campaigns', view: tab || 'inbox' };
  }
  const overrides = {
    'local_seo/website': ['intelligence','technical'], 'gsc/sitemaps': ['intelligence','technical'],
    'ops/prompts': ['visibility','ai'], 'ops/rank': ['visibility','indexing'], 'ops/articles': ['content','articles'], 'ops/alerts': ['overview','alerts'],
    'ops/market': ['intelligence','intent'], 'ops/crawlers': ['visibility','ai'], 'ops/writer': ['content','articles'], 'ops/actions': ['overview','board'],
    'crm/connections': ['settings','sources'], 'social/connections': ['settings','sources'],
    'social/analytics': ['campaigns','social'], 'social/approvals': ['campaigns','inbox'],
    'tracking/tags': ['intelligence','tracking'], 'tracking/access': ['settings','access'],
    'gsc/query-pages': ['intelligence','intent'],
  };
  const defaults = { local_seo: ['customers','local'], catalog: ['customers','catalog'], commerce: ['customers','journeys'], competition: ['intelligence','intent'], ai_visibility: ['visibility','ai'], ai_tracker: ['visibility','ai'], gsc: ['visibility','search'], ga4: ['performance','analytics'], bing: ['visibility','search'], geo: ['intelligence','technical'], citability: ['intelligence','technical'], indexnow: ['visibility','indexing'], sitemap: ['intelligence','technical'], performance: ['intelligence','technical'], journey: ['customers','journeys'], crm: ['customers','journeys'], social: ['campaigns','social'], experiments: ['campaigns','experiments'], journey_clv: ['customers','clv'], connector_sdk: ['settings','sdk'], social_listening: ['campaigns','listening'], digital_pr: ['campaigns','pr'], local_workspace: ['customers','workspace'], apply_mode: ['content','files'], search: ['intelligence','intent'], keywords: ['intelligence','intent'], tracking: ['settings','sources'], billing: ['settings','access'], agents: ['settings','agents'], gtm: ['intelligence','tracking'], audit: ['intelligence','technical'], generators: ['content','metadata'], calculators: ['overview','scenarios'], report: ['reports','reports'], platform: ['settings','access'] };
  const key = `${section}/${tab}`;
  const [area, view] = Object.hasOwn(overrides, key) ? overrides[key] : Object.hasOwn(defaults, section) ? defaults[section] : ['overview','board'];
  return { area, view };
}
export function decisionLabel(id, language) {
  const a = DECISION_AREAS.find(a => a.id === id);
  return a ? a[language === 'fr' ? 'fr' : 'en'] : (language === 'fr' ? 'Portfolio' : 'Portfolio');
}
