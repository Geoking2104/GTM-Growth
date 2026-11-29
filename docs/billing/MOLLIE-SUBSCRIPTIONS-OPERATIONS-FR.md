# Abonnements Cloud — guide d'exploitation

[Référence anglaise](MOLLIE-SUBSCRIPTIONS-IMPLEMENTATION.md) · [Guide client FR/EN](CUSTOMER-GUIDE.md) · [Déploiement OVH](../../deploy/kayroslab-vps/README.md)

**Revue de référence : 29 novembre 2026.** Ce document décrit le code et la recette à mener. Il ne confirme ni validation du marchand, ni paiement Mollie Test réussi, ni encaissement Live. La facturation est désactivée par défaut.

**Décision sur l'entité commerciale :** KayrosLab portera les paiements et la comptabilité dès réception de son Kbis. Le Kbis est en attente ; ni l'immatriculation, ni les mentions définitives du vendeur, ni l'ouverture Live ne sont présentées comme acquises. À réception, compléter l'identité légale à partir du document, qualifier le dispositif fiscal/comptable et les CGV définitives, puis aligner et qualifier le compte/profil Mollie KayrosLab. La recette applicative Test/Live reste distincte. Le choix de l'entité est arrêté ; les prérequis restants portent sur les justificatifs, la fiscalité, le fournisseur et l'exploitation.

Le [cahier initial du 9 novembre](MOLLIE-SUBSCRIPTIONS-GO-LIVE.md) est une archive de conception. Ses composants « à créer » et ses états historiques ne décrivent plus nécessairement le code actuel.

## 1. Offre et conditions d'ouverture

| Produit | Référence de prix | Condition avant vente |
| --- | --- | --- |
| GTM Growth auto-hébergé, Apache-2.0 | Logiciel gratuit | Hébergement et fournisseurs optionnels financés par l'exploitant, sans abonnement Mollie requis |
| Cloud Solo | Hypothèse pilote de 39 €/mois | Prix réellement prélevé, fiscalité, prestations, quotas et CGV approuvés |
| Cloud Agence | Hypothèse pilote de 149 €/mois | Mêmes conditions ; aucun domaine, appel API ou support illimité implicite |

Le programme n'intègre pas de moteur de calcul de TVA ni de facturation fiscale. En Live, il exige des montants bruts explicitement configurés et `BILLING_PRICE_INCLUDES_TAX=true`. Cette valeur ne détermine pas un taux de TVA et ne prouve pas une exonération. L'émission des factures/justificatifs nécessite un processus identifié et vérifié. Le suivi du coût des données partenaires n'est pas une refacturation au client ; un compte API personnel peut générer des frais chez son fournisseur.

Un paiement ne configure pas un connecteur, n'autorise pas une publication et ne vérifie pas la propriété d'un domaine. Les fonctions vendues doivent correspondre au [registre de capacités](../journey/CAPABILITIES.md).

## 2. Parcours et contrôle du serveur

1. **Espace et formule.** Connexion Keycloak, sélection d'un espace actif inscrit au Cloud, rôle autorisé et adresse email vérifiée. Le catalogue public informe sans attribuer de droits.
2. **Récapitulatif.** Affichage de la formule, du montant mensuel, de la devise, du traitement fiscal, des quotas, du renouvellement et des CGV applicables. L'acceptation des CGV et celle des paiements récurrents sont explicites et non précochées. La confidentialité informe sur les traitements ; elle ne constitue pas un consentement global à la prospection.
3. **Checkout.** Le serveur compare la proposition relue à son catalogue : prix, fiscalité, version des CGV et quotas. Il conserve la preuve d'acceptation et crée ou reprend la tentative déjà en cours. Le prix envoyé par le navigateur ne décide jamais du débit.
4. **Paiement Mollie.** Création d'un client propre à GTM puis d'un premier paiement `sequenceType: first`. Les données de carte/banque sont saisies chez Mollie. GTM conserve les identifiants et états nécessaires au rapprochement.
5. **Retour.** L'URL de retour ne signifie pas « payé ». L'actualisation authentifiée résout la tentative dans l'espace autorisé et relit Mollie. Le webhook exécute la même validation. Seul `paid` confirmé côté serveur permet de créditer une période.
6. **Début du service et renouvellement.** `contractConcludedAt` est le premier traitement serveur réussi d'un paiement initial vérifié : cet horodatage reste immuable, distinct de `paid_at` chez Mollie. Le consommateur qui ne demande pas le démarrage immédiat commence après la date limite de rétractation enregistrée, selon le calendrier français du pilote décrit ci-dessous. Le paiement finance un mois calendaire complet depuis `serviceStartsAt`. Les autres choix acceptés utilisent l'horodatage de conclusion côté serveur. En Live, opérations payantes et création de la récurrence attendent aussi l'acceptation de l'envoi contractuel. La première échéance récurrente suit la période initiale de service, après contrôle du mandat. Un échec de configuration conserve le paiement enregistré et nécessite un rapprochement sans nouveau débit initial. Ces règles doivent correspondre aux CGV définitives.
7. **Gestion.** Les états affichés proviennent du registre serveur. Un changement de formule nécessite une nouvelle revue et prend effet au prochain renouvellement vérifié, sans prorata immédiat automatique. La résiliation confirmée par Mollie arrête les renouvellements futurs et préserve la période payée. Une rétractation est une demande distincte à traiter selon les modalités publiées, avec son propre accusé de réception.

### API

| Méthode et route | Accès et rôle |
| --- | --- |
| `GET /api/billing/plans` | Catalogue public, mode et versions ; disponible même si facturation désactivée |
| `GET /api/billing/status` | Membre authentifié de l'espace actif ; formule, droits, dates et consommation |
| `GET /api/billing/connection` | Administrateur plateforme ; lecture du profil et des moyens de paiement |
| `GET /api/billing/receipts/:id` | Administrateur autorisé de l'espace ; reçu texte immuable, téléchargement sans cache |
| `POST /api/billing/checkout` | Administrateur autorisé, identité vérifiée, offre exacte et acceptations |
| `POST /api/billing/refresh` | Administrateur autorisé et tentative de cet espace ; relecture fournisseur, aucun nouveau débit initial |
| `POST /api/billing/change-plan` | Administrateur ; nouvelle acceptation de l'offre cible, effet futur |
| `POST /api/billing/cancel` | Administrateur ; confirmation explicite de résiliation |
| `POST /api/billing/withdraw` | Administrateur avec identité vérifiée ; demande de rétractation et accusé distincts, aucun remboursement automatique |
| `POST /api/billing/mollie/webhook` | Public ; formulaire `id=tr_...` relu/vérifié auprès de Mollie |
| `POST /api/billing/reconcile` | Jeton opérateur distinct ; jamais distribué au navigateur |

Les demandes checkout/changement comprennent `planKey`, `amountCents`, `currency: "EUR"`, `priceIncludesTax`, `termsVersion`, `limitsVersion`, `acceptedTerms: true`, `acceptedRecurring: true`, `locale: "en" | "fr"`, `customerType: "business" | "consumer"` et le booléen `immediateServiceRequested`. Un déploiement réservé aux professionnels refuse une souscription déclarée consommateur. Les montants/versions transportent la proposition relue, sans remplacer le catalogue serveur.

L'actualisation reçoit `{attemptId}`, la résiliation `{confirm: "CANCEL_SUBSCRIPTION"}` et la rétractation `{confirm: "CONFIRM_WITHDRAWAL", fullName, confirmationEmail, locale: "en" | "fr"}`. `confirmationEmail` doit correspondre à l'adresse vérifiée de l'identité authentifiée ; le statut expose `withdrawalRecipientEmail` à l'administrateur autorisé et `contractReference` pour sa revue. La rétractation renvoie la demande/reçu persistés avec `refundStatus: "not_processed"` ; une répétition réutilise l'accusé existant. Voir [service.ts](../../src/billing/service.ts) et [api.ts](../../src/billing/api.ts).

Un identifiant de tenant fourni dans le corps ne vaut jamais autorisation. Les mutations contrôlent l'identité, l'espace et l'origine du navigateur. Les données Test n'attribuent pas de droits Live.

Le contrat public expose `consumerDeferredStartRule: "after_withdrawal_deadline"`, `consumerCalendarCountry: "FR"` et `consumerCalendarTimeZone: "Europe/Paris"`. Le statut comprend `contractConcludedAt`, `serviceStartsAt`, `withdrawalDeadlineAt`, `confirmationPending` et les choix client/démarrage initialement acceptés. `cancellationConfirmedAt` distingue l'arrêt confirmé par le fournisseur de l'intention `cancelRequested`. `pendingPlanStatus` vaut `pending_confirmation`, `scheduled` ou `null` : une formule demandée ne prouve pas à elle seule sa programmation chez le fournisseur.

## 3. Preuve d'acceptation et confidentialité

Le registre SQLite conserve l'acteur OIDC, son email vérifié, l'espace/compte, le mode, l'action et la date de l'acceptation. L'instantané lie formule, montant, EUR, fiscalité, URL/version **et texte intégral des CGV**, quotas/version, vendeur, langue, catégorie client, choix de démarrage, jours chômés supplémentaires configurés et acceptations explicites. Premier achat et changement de formule possèdent leurs propres preuves. Un rejeu inchangé ne réécrit pas l'accord d'origine et ne crée pas de second débit. Aucun consentement historique manquant n'est inventé rétroactivement.

Après changement du prix, des CGV ou des quotas, faire relire l'offre. Une ancienne tentative doit être rapprochée avant remplacement. L'opérateur fournit le texte exact publié via `BILLING_TERMS_SNAPSHOT_JSON` ; le programme le conserve sans vérifier automatiquement qu'il correspond à la page en ligne. Contrôler et archiver cette correspondance pour chaque version.

### Reçus durables et traitement de la rétractation

Quatre types de reçus texte immuables sont conservés et téléchargeables par les administrateurs autorisés de l'espace, même sans accès aux opérations payantes. Ce sont des traces contractuelles, **pas des factures fiscales**.

| Type | Ce que le reçu confirme |
| --- | --- |
| `contract` | Premier paiement vérifié, offre acceptée, texte intégral des CGV, dates de service et accord de renouvellement |
| `plan_change` | Demande acceptée, nouveaux prix/quotas/CGV et date d'effet demandée ; la programmation fournisseur et le renouvellement payé restent distincts |
| `cancellation` | Arrêt confirmé de la récurrence et date de fin de service enregistrée ; aucun remboursement confirmé |
| `withdrawal` | Réception de la demande distincte, référence, nom, email vérifié, contrat et horodatage ; aucune décision d'éligibilité ni restitution confirmée |

La confirmation de résiliation est créée après établissement de l'arrêt chez le fournisseur, y compris lors du rapprochement. Une rétractation possède son propre accusé et évite un reçu de résiliation ordinaire redondant. Le reçu de changement utilise l'instantané accepté pour cette demande, sans réécrire le contrat initial.

L'expéditeur SMTP de facturation envoie le texte dans le message et en pièce jointe `.txt`. Un temporisateur chaque minute traite les envois lorsque le rapprochement est activé. États : `pending` en attente, `sending` en cours, `sent` accepté par le serveur SMTP et `uncertain` à examiner. `sent` ne prouve ni arrivée dans la boîte ni lecture. Une erreur ambiguë ou un arrêt du processus pendant `sending` nécessite une revue opérateur ; aucune relance aveugle n'est effectuée. Le téléchargement reste disponible indépendamment de l'email.

**En Live, le service attend la confirmation contractuelle.** Tant que le reçu `contract` n'est pas `sent`, la période payée reste enregistrée, les opérations payantes sont indisponibles et l'abonnement récurrent n'est pas créé. L'API expose `confirmationPending` et affiche normalement `confirmation_pending` ; un état distinct `review_required` reste prioritaire. Le téléchargement seul ne lève pas cette barrière. Après acceptation SMTP, la récurrence peut être finalisée, sous réserve de la date de début du service. Examiner un envoi incertain sans créer un second paiement initial ni déclarer une remise non démontrée.

En Live, le nouveau prix n'est transmis à Mollie qu'après passage du reçu `plan_change` à `sent`. Demande enregistrée, message accepté et changement programmé par le fournisseur sont trois états distincts ; la nouvelle formule s'applique au renouvellement payé correspondant. Surveiller les demandes en attente avec les incidents d'envoi. Un consentement de modification absent constitue un conflit à examiner.

Une rétractation est enregistrée avant l'appel au fournisseur ; elle place l'abonnement en `review_required` et demande l'arrêt des renouvellements. En cas d'échec Mollie, le rapprochement doit confirmer leur arrêt ultérieur. Le code ne tranche pas l'éligibilité, ne calcule pas de somme remboursable et n'exécute pas de remboursement. Le vendeur examine les dates/service et les CGV, réalise l'action décidée et communique son résultat. Un accusé ou une acceptation SMTP ne constitue pas une confirmation de remboursement.

### Calendrier du pilote français et limites

Le [calendrier consommateur](../../src/billing/consumer-calendar.ts) utilise la date de conclusion en `Europe/Paris`, exclut cette journée puis calcule la fin du quatorzième jour suivant. Si ce dernier jour est un samedi, dimanche, jour férié national français ou jour chômé supplémentaire configuré, il avance jusqu'au prochain jour ouvrable disponible. Le service différé commence à minuit, heure de Paris, le lendemain ; `withdrawalDeadlineAt` désigne l'instant immédiatement précédent. Le premier mois de service complet part du début enregistré. Les changements d'heure de Paris sont distincts des périodes de quotas UTC.

Le calcul mensuel des périodes de service consommateur et la première `startDate` Mollie utilisent le calendrier de Paris. Les quotas mensuels restent en mois civils UTC. Qualifier les ancrages récurrents de fin de mois et changements d'heure auprès du fournisseur en Test : le calcul local ne prouve pas l'intégralité de son calendrier. La `nextPaymentDate` vérifiée chez Mollie sert de référence à la prochaine échéance affichée.

Il s'agit du **pilote français configuré**, pas d'un moteur international d'éligibilité. Qualifier le territoire réel et les jours locaux/chômés supplémentaires avant ouverture aux consommateurs en Live ; ces dates sont conservées dans l'acceptation. `BILLING_CONSUMER_CALENDAR_APPROVED=true` atteste cette revue sans l'exécuter. L'endpoint ne rejette pas automatiquement une déclaration après la date enregistrée. L'exploitant doit encore examiner les prolongations applicables, les informations remises, le service rendu et le remboursement selon le [registre juridique](../trust/CLOUD-LEGAL-REQUIREMENTS.md). La demande de démarrage immédiat ne vaut pas renonciation automatique au droit de rétractation.

Restreindre l'accès à la base et aux sauvegardes. Ne pas publier dans les journaux, captures ou tickets des cartes, jetons, liens complets de paiement, documents clients ou métadonnées navigateur inutiles. Appliquer la politique de conservation validée ; le code ne met pas en place à lui seul tous les délais légaux ni un processus complet d'exercice des droits. Le [registre de préparation juridique](../trust/CLOUD-LEGAL-REQUIREMENTS.md) recense les éléments à compléter. Le [DPA](../trust/DPA.md) reste un modèle à examiner et signer.

## 4. Paramètres d'exploitation

Les fichiers [`.env.example`](../../.env.example) et [`.env.production.example`](../../deploy/kayroslab-vps/.env.production.example) sont des exemples sans secrets. Aucun montant/quota de test ne devient implicitement une offre commerciale.

| Variable | Usage |
| --- | --- |
| `BILLING_MODE` | `disabled`, `test` ou `live`, cohérent avec le préfixe de la clé GTM |
| `BILLING_CHECKOUT_ENABLED` | Ouverture des nouveaux checkouts ; `false` permet de les arrêter en cas d'incident |
| `BILLING_PUBLIC_ORIGIN` | Origine HTTPS GTM, sans chemin ni paramètres |
| `MOLLIE_GTM_API_KEY`, `MOLLIE_GTM_PROFILE_ID` | Clé et profil dédiés GTM, séparés des données/openDPE |
| `MOLLIE_GTM_WEBHOOK_URL` | Même origine, chemin exact `/api/billing/mollie/webhook` |
| `MOLLIE_GTM_RETURN_URL` | Même origine sous `/console/`, exemple `?checkout=return#billing` |
| `BILLING_DATA_PATH` | Base durable, `/data/billing.sqlite3` dans l'exemple OVH |
| `BILLING_CLOUD_TENANTS` | Espaces explicitement inscrits ; liste vide = accès non inscrit inchangé |
| `BILLING_LIMITS_JSON` | Version et limites `monthlyOperations`/`maxDomains`, entiers positifs pour `solo` et `agency` |
| `BILLING_TERMS_VERSION`, `BILLING_TERMS_URL_EN`, `BILLING_TERMS_URL_FR` | Conditions publiées, versionnées et bilingues, sur la même origine HTTPS |
| `BILLING_TERMS_SNAPSHOT_JSON` | Objet `{en, fr}` contenant le texte complet approuvé, au plus 100 000 caractères par langue, correspondant à la version publiée |
| `BILLING_SELLER_JSON` | `legalName`, `registeredAddress`, `registrationId`, `contactEmail` confirmés ; données publiques du vendeur, aucun secret |
| `BILLING_AUDIENCE` | Choix explicite `business_only` ou `consumers_and_business` selon le public réel |
| `BILLING_LEGAL_APPROVED` | Revue juridique/commerciale réalisée, sans vérification automatique de sa validité |
| `BILLING_WITHDRAWAL_URL_EN`, `BILLING_WITHDRAWAL_URL_FR` | Informations HTTPS sur la même origine, obligatoires en Live ouvert aux consommateurs |
| `BILLING_CONSUMER_CALENDAR_APPROVED` | Requis avant Live ouvert aux consommateurs ; revue du calendrier français selon le territoire et la clientèle réels |
| `BILLING_CONSUMER_NON_WORKING_DATES_JSON` | Liste JSON de dates chômées supplémentaires `YYYY-MM-DD`, jusqu'à 1 500 entrées ; qualifier les dates locales en complément des jours fériés nationaux intégrés |
| `BILLING_SMTP_HOST`, `BILLING_SMTP_PORT`, `BILLING_SMTP_USER`, `BILLING_SMTP_PASSWORD`, `BILLING_SMTP_FROM` | Reçus de facturation, configuration complète ; TLS implicite 465 ou STARTTLS 587, secrets côté serveur |
| `BILLING_RECEIPT_DELIVERY_APPROVED` | Processus réel de remise des reçus qualifié avant Live ; config SMTP renseignée ne suffit pas |
| `BILLING_SOLO_AMOUNT_CENTS`, `BILLING_AGENCY_AMOUNT_CENTS` | Montants bruts réellement prélevés, explicites en Live |
| `BILLING_PRICE_INCLUDES_TAX`, `BILLING_PRICES_APPROVED`, `BILLING_LIVE_APPROVED` | Décision fiscale et barrières d'activation ; ne constituent pas une validation du marchand |
| `BILLING_GRACE_DAYS` | Grâce après échec de renouvellement, 7 jours par défaut, de 0 à 30 |
| `BILLING_RECONCILE_ENABLED`, `BILLING_RECONCILE_TOKEN` | Rapprochement quotidien applicatif et jeton opérateur distinct |

Les points d'entrée des CGV sont `/privacy.html#cloud-terms` et `/fr/confidentialite.html#cloud-terms`. Leur statut de préparation doit être résolu avant toute vente Live. Les informations de rétractation ont une section `#withdrawal` distincte.

**Désactivé :** laisser le checkout fermé. Le catalogue public répond ; les autres routes de facturation sont indisponibles. Des tenants inscrits avec facturation désactivée constituent une configuration rejetée au démarrage.

**Test :** utiliser la clé GTM `test_`, son profil, l'espace de test, les versions de CGV/quotas et les moyens de paiement de test. Une transaction simulée ne démontre ni encaissement ni disponibilité des moyens Live.

**Live :** le démarrage exige notamment clé GTM `live_`, profil, montants bruts approuvés, fiscalité inclusive, URL/version/texte complet des CGV bilingues, quotas, espaces inscrits, rapprochement et approbations prix/Live. Il exige aussi vendeur configuré, public explicite, approbation juridique, SMTP de facturation complet et remise des reçus qualifiée ; URL de rétractation et validation du calendrier sont obligatoires si les consommateurs sont acceptés. Le service refuse le checkout Live sans expéditeur de reçu. Le profil fournisseur doit correspondre et être vérifié avec méthodes initiales/récurrentes. Identité, public, taxes, CGV, calendrier et remise des messages demeurent des faits à vérifier hors du code. Laisser Live fermé tant qu'ils sont inconnus.

Une connexion `/connection` réussie prouve seulement l'accès au profil et aux méthodes. Elle ne prouve pas réception du webhook, mandat effectif, paiement complet, versement bancaire ou émission d'une facture.

## 5. Déploiement OVH et sauvegarde

Suivre le [runbook OVH](../../deploy/kayroslab-vps/README.md) et la [séquence de publication](../technical/OPERATIONS.md#release-sequence). GTM utilise son checkout `/opt/gtm-growth`, le port local `4300` et le volume `gtm_growth_data`. Conserver une seule instance API pour ce pilote : certains verrous et temporisateurs demeurent locaux au processus, malgré les écritures SQLite atomiques.

1. Sauvegarder la base de façon cohérente par l'API SQLite ou après arrêt des écritures. Tester la restauration avec le registre des tenants et les clés nécessaires ; une copie brute pendant les écritures n'est pas une procédure suffisante.
2. Configurer le fichier protégé `deploy/kayroslab-vps/.env.local`, injecté au service par Compose. Ne pas publier l'environnement ou une configuration Compose contenant ses valeurs résolues.
3. Vérifier HTTPS et le chemin public du webhook Nginx vers GTM, sans redirection de connexion Keycloak. Les API clients conservent leur authentification. Préserver les services, données et clés de paiement OpenDPE/KayrosLab.
4. Déployer la révision revue par le mécanisme existant et conserver le SHA effectivement exécuté, l'heure et l'identifiant du run. Une fusion n'est pas un déploiement.
5. Vérifier santé, pages FR/EN, session client, retour de paiement et matrice Mollie Test. Contrôler les autres services du VPS avant/après.
6. Ouvrir les nouveaux checkouts Live seulement après réception des preuves marchandes, commerciales, juridiques et de recette. Un débit réel nécessite l'autorisation explicite de son payeur ; les fixtures locales ne la remplacent pas.

Le rapprochement peut être exécuté par le temporisateur quotidien ou un ordonnanceur maîtrisé utilisant le jeton opérateur. Surveiller `errors`, `confirmation_pending`, `setup_pending`, `review_required`, changements en attente, envois incertains/bloqués, tentatives anciennes et résiliations non confirmées. La présence du temporisateur dans le code n'atteste pas d'une supervision en production. Le rapprochement répare des opérations existantes ; il ne crée pas un nouveau premier paiement.

## 6. Droits, quotas et incidents

| État observé | Effet / action |
| --- | --- |
| Paiement initial ouvert, en attente, autorisé ou inconnu | Pas de nouveaux droits payants ; actualiser/rapprocher la même tentative |
| Paiement Live vérifié, confirmation contractuelle en attente d'acceptation SMTP | `confirmation_pending`, opérations payantes indisponibles, paiement conservé et récurrence non créée ; examiner l'envoi sans refaire payer |
| Paiement vérifié avec `serviceStartsAt` dans le futur | Période enregistrée, nouvelles opérations payantes indisponibles jusqu'au début convenu ; lectures/actions protectrices conservées |
| Premier mois payé, récurrence à finaliser | Période payée préservée ; accès soumis aussi à la confirmation Live et à la date de début ; réparer le mandat/abonnement sans nouveau débit initial |
| Abonnement actif avant `paidUntil` | Opérations Cloud dans les limites configurées |
| Renouvellement échoué | `past_due`, puis grâce configurée après la période payée, puis accès conservé aux lectures/exports/actions protectrices prévus |
| Résiliation confirmée par Mollie | Fin des futurs renouvellements ; période payée préservée |
| Remboursement, chargeback, renouvellement ancien ambigu | `review_required` et examen opérateur ; aucune prolongation ni restitution improvisée |
| Quota mensuel épuisé | HTTP 429, aucun dépassement payant automatique |
| Nombre de domaines excessif | HTTP 409 |
| Espace inscrit sans période payée/grâce | HTTP 402 ; gestion de facturation et accès conservés définis dans le code |

Les quotas portent sur les **mois civils UTC**, distincts de l'anniversaire de souscription. Une opération acceptée consomme une unité même si le fournisseur échoue ensuite. Analyses automatiques, workers et requêtes d'agents peuvent compter ; une relance peut compter à nouveau. Aucun dépassement monétaire automatique. Les lectures/exports/déconnexions conservés sont définis dans [access.ts](../../src/billing/access.ts), sans garantie que toutes les actions de chaque écran restent exécutables.

Après timeout, rapprocher les identifiants existants avant de relancer. Ne pas effacer le registre pour recommencer un checkout. Le code retient les créations incertaines de plus de 50 minutes pour examen manuel. La reprise d'un abonnement résilié dont la période est expirée nécessite encore une intervention opérateur.

**Retour arrière :** mettre `BILLING_CHECKOUT_ENABLED=false`, conserver le mode actif, le webhook, la base et le rapprochement pour les paiements engagés. Ne pas désactiver tout le sous-système pendant des transactions en cours, annuler en masse ou rembourser automatiquement pour corriger un déploiement. Vérifier la compatibilité de l'ancien code avec les migrations avant restauration.

## 7. Recette et preuves

```bash
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm exec vitest run tests/billing.test.ts tests/billing-ui.test.ts tests/public-privacy.test.ts
node scripts/qa-billing.mjs
pnpm run docs:check
pnpm run site:check
pnpm run build
```

La fixture navigateur nécessite Chromium Playwright installé. Elle n'utilise ni clé marchande ni requête de paiement externe. Ses captures prouvent un comportement simulé ; le job CI « Mollie · Offline subscription UX » n'est pas une transaction Mollie Test. Appliquer les autres exigences CI du projet avant livraison.

Pour une revue manuelle, `node scripts/qa-billing.mjs --serve` lance uniquement le serveur local sur `127.0.0.1:4173`. Ouvrir `/billing-fixture?lang=fr&state=checkout` ; `lang=en` et les états `active`, `confirmation_pending`, `disabled` sont disponibles avec un journal des appels fictifs. Le checkout interactif renvoie volontairement un lien local refusé par la protection de redirection, sans navigation vers Mollie. En mode automatisé, une unique URL HTTPS Mollie fictive est interceptée et remplacée localement avant toute requête réseau ; les autres requêtes externes sont bloquées. Voir le [guide de fixture](../../scripts/qa-billing-README.md). Le serveur et le navigateur doivent partager un environnement loopback autorisé.

**État de la revue au 29 novembre 2026 :** le job navigateur hors ligne a réussi les 16 scénarios FR/EN × 390/1440 px × état sur la révision `34fee2316594ef689e4b0e3f6554239ba6d90cdb`, sans aucune requête au fournisseur. Les captures et résultats JSON ont été récupérés et un échantillon FR/EN mobile/ordinateur a été examiné visuellement. Voir le [registre de preuves daté](QA-2026-11-29.md) pour le run, l'artefact et les limites ; la [PR nº 140](https://github.com/Geoking2104/GTM-Growth/pull/140) présente les contrôles des révisions suivantes. Le navigateur interactif local ne pouvait pas atteindre le loopback isolé du serveur. Aucun paiement Mollie ni envoi SMTP réel de facturation n'a été effectué dans cette revue.

Exécuter la [matrice B01–B20](MOLLIE-SUBSCRIPTIONS-IMPLEMENTATION.md#real-provider-acceptance-matrix) sur le profil GTM **Test** : consentements/versions, premier paiement, ordre retour/webhook, isolation, doubles clics, échecs, mandat, renouvellements, grâce, changement de formule, résiliation, rétractation applicable, quotas, remboursements, restauration, VPS, début différé, reçus/SMTP et barrières juridiques/clientèle. Un éventuel contrôle Live possède un enregistrement séparé.

Pour chaque scénario, noter **non exécuté / réussi / échoué / bloqué**, date/heure/fuseau, révision exacte, mode, espace de test, résultat attendu/observé, références de corrélation expurgées, emplacement des captures et vérificateur. Conserver les preuves privées hors Git. La réussite d'un test unitaire ne suffit pas à cocher une ligne de recette fournisseur.

Restent à établir avant ouverture : réception du Kbis KayrosLab et dossier légal/fiscal complet, alignement/qualification de son compte/profil Mollie, cible client, montants/fiscalité, quotas et CGV FR/EN, dispositif de démarrage/rétractation applicable, confirmations durables et factures, cycle Mollie Test complet, webhook/rapprochement réels, sauvegarde restaurée et éventuelle recette Live autorisée. Ce guide n'annonce aucune de ces vérifications comme déjà réalisée.
