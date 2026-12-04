/* Editorial instructions are reviewed suggestions, never mutations. */
export const GUIDES = {
  title: {
    fr: ["Clarifier le titre de la page", "Le titre visible dans le HTML peut être incomplet ou peu explicite pour le visiteur et les moteurs.", "Décrivez le sujet principal dans une phrase concise.", "Rédigez une balise <title> de 20 à 60 caractères, fidèle au contenu de cette URL.", "Demandez une validation éditoriale avant publication.", "Vérifiez la balise <title> dans la nouvelle réponse HTML."],
    en: ["Clarify the page title", "The observed HTML title may not describe this page clearly to visitors and crawlers.", "Summarise the page's main subject in one concise sentence.", "Write a <title> of 20–60 characters that accurately describes this URL.", "Request editorial approval before publishing.", "Check the <title> tag in the new HTML response."],
  },
  description: {
    fr: ["Expliquer la proposition de valeur", "Une description incomplète peut rendre l'extrait de recherche moins utile.", "Décrivez clairement la promesse de cette page.", "Ajoutez une meta description fidèle au contenu.", "Faites valider le ton et la traduction.", "Vérifiez sa présence dans le HTML après publication."],
    en: ["Explain the page's value", "An incomplete description may produce a less useful search snippet.", "Describe the page's offer in plain language.", "Add a meta description supported by the content.", "Review copy and translation before publishing.", "Check the description in the HTML response."],
  },
  canonical: {
    fr: ["Vérifier l'adresse de référence", "La canonical observée manque ou renvoie ailleurs ; cela demande une décision technique.", "Confirmez l'URL que vous souhaitez indexer.", "Vérifiez redirections et pages équivalentes avec votre développeur.", "Corrigez rel=canonical seulement après validation.", "Relisez la canonical dans le HTML et sa cible HTTP."],
    en: ["Verify the reference URL", "The observed canonical is missing or points elsewhere and needs technical review.", "Confirm which URL should be indexed.", "Review redirects and equivalent pages with a developer.", "Change rel=canonical only after approval.", "Recheck the canonical tag and its HTTP target."],
  },
  robots: {
    fr: ["Vérifier la directive d'indexation", "Une directive noindex a été détectée ; elle peut être intentionnelle.", "Demandez si cette page doit être publique dans la recherche.", "Contrôlez les règles de publication et les environnements.", "Retirez noindex uniquement avec l'accord du propriétaire.", "Confirmez l'absence de noindex dans le HTML reçu."],
    en: ["Review the indexing directive", "A noindex directive was detected; it may be intentional.", "Ask whether this page should appear in search.", "Check publication rules and environment settings.", "Remove noindex only with owner approval.", "Confirm the received HTML no longer carries noindex."],
  },
  x_robots: {
    fr: ["Contrôler l'en-tête X-Robots-Tag", "Le serveur peut bloquer l'indexation indépendamment de la page.", "Confirmez l'objectif d'indexation.", "Demandez au webmaster d'inspecter les en-têtes HTTP.", "Modifiez la règle seulement après validation.", "Relisez X-Robots-Tag dans la réponse HTTP."],
    en: ["Review the X-Robots-Tag header", "The server may block indexing regardless of the page markup.", "Confirm the page's indexing goal.", "Ask the webmaster to inspect the HTTP response headers.", "Change the rule only after approval.", "Recheck X-Robots-Tag in the HTTP response."],
  },
  lang: {
    fr: ["Déclarer la langue principale", "La langue du document n'est pas explicitement déclarée.", "Identifiez la langue réellement utilisée par cette page.", "Ajoutez la valeur correcte à l'attribut lang de <html>.", "Vérifiez les variantes traduites avec l'équipe éditoriale.", "Relisez <html lang> après publication."],
    en: ["Declare the main page language", "The document language is not explicitly declared.", "Identify the language actually used on this page.", "Add the correct lang attribute on <html>.", "Review translated variants with the content team.", "Check <html lang> after publishing."],
  },
  open_graph: {
    fr: ["Soigner l'aperçu partagé", "Les métadonnées visibles peuvent donner un aperçu social incomplet.", "Choisissez un titre cohérent avec la page.", "Préparez une image de partage appropriée et autorisée.", "Complétez les balises Open Graph après revue.", "Vérifiez le rendu d'un lien partagé avec l'outil de la plateforme."],
    en: ["Improve shared-link previews", "The observed metadata may produce an incomplete social preview.", "Choose a title consistent with the page.", "Prepare a licensed sharing image with appropriate dimensions.", "Review and update Open Graph tags.", "Use the platform's preview inspector to verify the result."],
  },
  h1: {
    fr: ["Clarifier le titre principal", "La structure H1 de cette page mérite un examen éditorial.", "Identifiez l'idée essentielle en une phrase.", "Organisez le titre principal et les sections sans répétition inutile.", "Vérifiez l'accessibilité du plan de titres.", "Contrôlez la nouvelle structure H1/H2 du HTML."],
    en: ["Clarify the main heading", "This page's H1 structure deserves editorial review.", "State the main purpose in one sentence.", "Organise the heading and sections without needless repetition.", "Review the heading outline for accessibility.", "Check the updated H1/H2 HTML structure."],
  },
  outline: {
    fr: ["Structurer les réponses par sujet", "Les sous-titres observés donnent peu de repères ; le besoin dépend du contenu.", "Listez les questions réellement traitées sur la page.", "Créez des sous-sections utiles, pas un quota de titres.", "Faites valider le plan éditorial.", "Vérifiez la logique H1/H2/H3 à la relecture."],
    en: ["Organise answers by topic", "The observed subheadings offer few signposts; the need depends on the content.", "List the questions this page actually answers.", "Create useful sections, not a heading quota.", "Get the outline approved by an editor.", "Check the H1/H2/H3 hierarchy after publishing."],
  },
  content_review: {
    fr: ["Vérifier la valeur du contenu", "Un compteur de mots n'est pas une preuve de mauvaise qualité ; vérifiez la réponse à l'intention.", "Identifiez l'objectif du visiteur.", "Ajoutez seulement les informations vérifiées qui manquent.", "Relisez les exemples et les sources.", "Vérifiez que la page répond mieux à la question, au-delà du nombre de mots."],
    en: ["Review content usefulness", "Word count alone does not prove poor quality; review whether the intent is served.", "Identify the visitor's goal.", "Add only relevant, verified missing information.", "Review examples and citations.", "Confirm the page answers the question, not merely that it is longer."],
  },
  internal_links: {
    fr: ["Relier les pages vraiment pertinentes", "Peu de liens internes ont été repérés sur la page lue, pas dans tout le site.", "Identifiez une page complémentaire existante.", "Vérifiez la pertinence de l'ancre et de la destination.", "Soumettez le lien à l'équipe éditoriale.", "Contrôlez le lien dans le nouveau HTML et sa destination."],
    en: ["Connect genuinely related pages", "Few internal links were observed on this page, not necessarily across the site.", "Find an existing complementary page.", "Check relevance of anchor text and destination.", "Ask the content owner to approve the link.", "Verify the new HTML link and the destination."],
  },
  image_alt: {
    fr: ["Décrire les images utiles", "Des images sans texte alternatif ont été repérées ; certaines peuvent être purement décoratives.", "Distinguez les images informatives des éléments décoratifs.", "Rédigez un alt descriptif pour chaque image informative.", "Laissez un alt vide pour les décors, après vérification.", "Vérifiez les attributs alt dans le HTML et au lecteur d'écran."],
    en: ["Describe meaningful images", "Images without alt text were found; some may be decorative.", "Separate informative imagery from decoration.", "Write descriptive alt text for informative images.", "Use empty alt for decoration after review.", "Check alt attributes in HTML and with a screen reader."],
  },
  jsonld: {
    fr: ["Vérifier les données structurées", "Aucun bloc JSON-LD exploitable n'a été repéré ; il peut exister un autre balisage.", "Identifiez les informations que la page présente réellement.", "Choisissez un type schema.org approprié sans inventer d'attributs.", "Faites valider le code avant publication.", "Testez le JSON-LD et sa cohérence avec la page."],
    en: ["Review structured data", "No usable JSON-LD block was found; other markup may exist.", "Identify information actually present on the page.", "Choose an appropriate schema.org type without inventing claims.", "Review the markup before publishing.", "Validate JSON-LD and its consistency with the page."],
  },
  schema: {
    fr: ["Déclarer des entités vérifiables", "La page ne présente pas de type Schema détectable dans ce périmètre.", "Identifiez l'organisation, les produits ou contenus réellement décrits.", "Vérifiez les identifiants officiels et les URL de référence.", "Ajoutez seulement les entités justifiées et approuvées.", "Validez le balisage et les liens sources."],
    en: ["Declare verifiable entities", "No schema type was detected within this page's scope.", "Identify organisations, products or articles actually described.", "Verify official identities and reference URLs.", "Add only supported, approved entities.", "Validate markup and source links."],
  },
  ai_measurement: {
    fr: ["Mesurer les réponses des moteurs IA", "Les 42 contrôles de visibilité IA mesurent une préparation, pas des citations réellement observées dans ChatGPT, Claude, Gemini, Mistral ou Grok.", "Choisissez des questions clients représentatives.", "Connectez ou autorisez explicitement les moteurs et les comptes utiles.", "Enregistrez dates, requêtes, réponses et preuves sans extrapoler.", "Comparez les résultats à périmètre identique, avec attribution claire."],
    en: ["Measure actual AI engine answers", "The 42 AI visibility checks measure readiness, not a record of actual citations in ChatGPT, Claude, Gemini, Mistral or Grok.", "Choose representative customer questions.", "Explicitly authorise the relevant engines and accounts.", "Record queries, answers, dates and evidence without extrapolating.", "Compare like-for-like observations with clear attribution."],
  },
  crm_measurement: {
    fr: ["Relier les actions aux conversions", "Une lecture HTML publique ne donne ni prospects, ni ventes, ni revenus fiables.", "Définissez ce qu'est une conversion ou un contact utile.", "Connectez une propriété GA4/CRM avec consentement et droits adaptés.", "Vérifiez les événements et leur provenance sans exposer de données personnelles.", "Contrôlez le rapprochement dans un rapport tenant isolé."],
    en: ["Connect actions to conversions", "A public HTML read cannot establish leads, sales or reliable revenue.", "Define a meaningful conversion or contact event.", "Connect GA4/CRM with consent and scoped permissions.", "Validate event origin without exposing personal data.", "Review attribution inside the isolated customer workspace."],
  },
  social_presence: {
    fr: ["Vérifier la présence sociale", "Les liens sortants repérés sur cette page ne permettent pas de conclure sur les backlinks, l'engagement ou la réputation.", "Confirmez les profils officiels de la marque.", "Reliez les profils pertinents depuis votre site après validation.", "Connectez une source autorisée pour analyser les signaux entrants.", "Contrôlez les liens sur la page puis les mesures de provenance dans l'espace client."],
    en: ["Verify social presence", "Outbound links on this page cannot prove backlinks, engagement or reputation.", "Confirm the brand's official profiles.", "Add relevant verified profile links with approval.", "Connect an authorised source to inspect inbound signals.", "Check page links and then referral measures in the customer workspace."],
  },
};
