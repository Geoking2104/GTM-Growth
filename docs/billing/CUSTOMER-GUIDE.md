# Cloud subscription guide / Guide de l'abonnement Cloud

[English](#english) · [Français](#français) · [Operator EN](MOLLIE-SUBSCRIPTIONS-IMPLEMENTATION.md) · [Exploitation FR](MOLLIE-SUBSCRIPTIONS-OPERATIONS-FR.md)

## English

### Before you start

Self-hosted GTM Growth remains free under Apache-2.0. Cloud is an optional service operated for you. Solo €39/month and Agency €149/month are pilot price hypotheses; the amount, tax presentation and limits shown in the current order review govern the offer you are asked to accept.

If Billing says subscriptions are unavailable, there is no paid Cloud checkout to complete. A **Test** notice means a simulated payment flow, not a real charge or production subscription. Availability of a website or a demo does not by itself mean paid subscriptions are open.

KayrosLab is the future entity selected to handle payments and accounting once its Kbis is received. The Kbis is pending; final seller information and payment availability will be published after the legal/fiscal setup and the KayrosLab Mollie account/profile have been completed and qualified.

### Subscribe in seven steps

1. **Sign in and select the right workspace.** Use the Billing section in the console. An administrator with a verified email can manage a workspace enrolled for Cloud. If you cannot subscribe, ask the workspace administrator or the operator shown in the contact information.
2. **Choose Solo or Agency.** Check the domain and monthly-operation limits, included services and any prerequisites. A subscription does not connect your external accounts automatically. Optional provider usage can have its own costs.
3. **Review the order.** Check the exact EUR amount, tax presentation, monthly renewal, limits, terms and your customer category. Read the privacy information. Accept the terms and recurring payments using the separate unchecked controls. If the offer changes while you review it, review the new version before continuing.
4. **Choose when service should start where applicable.** A consumer can expressly request an immediate start. Otherwise, this flow takes the initial payment now and starts a full month of service after the recorded withdrawal deadline. The French pilot counts from the server's contract conclusion in Paris time, excludes that day and extends a last day falling on a weekend, national holiday or additional configured non-working date. Service then starts at midnight the following day. Check the exact dates shown in Billing and the published terms before continuing. Requesting an immediate start is a separate choice and preserves any applicable withdrawal rights. Declare your actual customer category.
5. **Continue to Mollie.** Enter payment information on Mollie's hosted checkout. Check the merchant, amount and recurring-payment information there. Return to GTM after completing or canceling the payment.
6. **Wait for verification.** GTM verifies the provider's payment status. Returning to the console is not proof of payment. If the result remains pending, use the status-refresh action for the existing attempt. Do not repeatedly start a new subscription after an uncertain result.
7. **Check the resulting dates and receipt.** Billing shows your actual status, service dates and next payment date when known. Download the available contract receipt and keep the email copy when received. The receipt includes the accepted terms and service dates. In Live, paid service and recurring setup wait until the mail server accepts the contractual confirmation; a scheduled future start still applies. A request acknowledgment or contract receipt is distinct from a fiscal invoice; use the operator's published invoicing process for the latter.

### Understand your status

| What Billing shows | What it means / what to do |
| --- | --- |
| Not open / unavailable | Paid checkout is not available in this environment or workspace |
| Pending / verification in progress | The provider has not yet confirmed a paid period; refresh the same attempt |
| Paid, recurring setup pending | The paid service period is recorded; the operator must complete recurring setup without charging the first period again |
| Scheduled start | Follow the displayed service start date; payment does not override a delayed-start choice |
| Contract confirmation pending | The payment is recorded; Live paid service and recurring setup await dispatch of the confirmation. Keep the receipt and contact support if this persists; do not pay again |
| Active / paid | The recorded service period is usable within the selected plan's limits |
| Renewal problem / grace | Check the payment status and contact support if necessary; new Cloud operations become unavailable after the configured grace period |
| Cancellation requested | The request has been recorded; verify the final confirmation rather than assuming a failed provider response stopped renewal |
| Canceled | Future subscription renewal is stopped; the already-paid period remains available until its end |
| Review needed | The operator must examine an uncertain payment, refund or disputed record; do not repay merely to clear the message |

### Limits, renewal and plan changes

Operations are counted by UTC calendar month, separately from your subscription anniversary. An accepted operation can count even if an external provider later fails; automatic analyses, scheduled work and agent requests can count too. There is no automatic paid overage in this pilot. Reaching the operation limit blocks additional metered work until the next period or an applicable plan change.

For a plan change, review the new amount, limits and terms and accept them explicitly. Keep its separate request-confirmation receipt and email. In Live, the price update waits for that email's acceptance by the mail server before it is sent to Mollie. Check whether scheduling has been confirmed; a saved request alone is not an effective plan change. The change applies at a subsequent verified renewal, without an immediate automatic prorated charge. Keep the displayed current and pending plans distinct.

### Cancel or request withdrawal

Use **Cancel subscription** in Billing and confirm the request. Check the resulting cancellation status and end-of-access date. Keep the cancellation-confirmation receipt and its email when available: they are created after stopping recurrence has been confirmed. Cancellation stops future subscription renewals; it does not automatically refund an earlier payment or delete your workspace. Selected stored reports/exports and protective actions remain accessible after paid access ends; not every action is available in read-only mode.

Where withdrawal applies, use the **separate withdrawal request** and the instructions in the published terms. Keep its dated receipt and follow any displayed processing status. An acknowledgment confirms receipt of your request, not that a refund has reached your bank. The operator assesses any refund and applicable service already provided. Do not use ordinary cancellation as a substitute for an explicit withdrawal request.

### Recover from an error

If you lose the tab, sign in again, select the same workspace and open Billing. If Mollie reports payment but GTM is still pending, refresh status and contact the published support channel with the date, workspace, plan and displayed reference. Never send a card number, password, API key or full checkout URL. The operator can reconcile the existing payment.

If a confirmation email is missing, use the available receipt download and contact support. “Sent” in the technical delivery status means the mail server accepted it; check that you actually received it. Before that acceptance, Live initial service or a requested price change can remain pending. Downloading the receipt does not remove the delivery requirement. A pending or uncertain email does not authorize another payment.

If you want to subscribe again after a canceled period has expired, contact the operator: this pilot may require an assisted restart. Do not delete records or use a second workspace to work around an unresolved payment.

Read the current [English legal/Cloud terms](https://gtm.kayroslab.com/privacy.html#cloud-terms), [privacy information](https://gtm.kayroslab.com/privacy.html#privacy) and [withdrawal information](https://gtm.kayroslab.com/privacy.html#withdrawal). A page marked as being prepared is not confirmation that paid sales have opened.

## Français

### Avant de commencer

GTM Growth auto-hébergé reste gratuit sous licence Apache-2.0. Le Cloud est un service optionnel exploité pour vous. Solo à 39 €/mois et Agence à 149 €/mois sont des hypothèses pilotes ; le montant, la présentation fiscale et les quotas du récapitulatif courant définissent l'offre proposée à votre acceptation.

Si la facturation indique que les abonnements sont indisponibles, aucun checkout Cloud payant n'est à réaliser. La mention **Test** désigne un parcours de paiement simulé, sans débit réel ni souscription de production. Un site ou une démonstration accessible ne signifie pas que les abonnements sont ouverts.

KayrosLab est la future entité retenue pour les paiements et la comptabilité dès réception de son Kbis. Le Kbis est en attente ; les mentions définitives du vendeur et l'ouverture des paiements seront publiées après finalisation du dossier légal/fiscal et alignement puis qualification du compte/profil Mollie KayrosLab.

### S'abonner en sept étapes

1. **Se connecter et choisir le bon espace.** Ouvrir la rubrique Facturation de la console. Un administrateur avec email vérifié peut gérer un espace inscrit au Cloud. Si la souscription est inaccessible, contacter l'administrateur de l'espace ou l'exploitant indiqué dans les coordonnées du site.
2. **Choisir Solo ou Agence.** Vérifier le nombre de domaines, les opérations mensuelles, les services et leurs prérequis. L'abonnement ne connecte pas automatiquement vos comptes externes. Certains fournisseurs optionnels ont leurs propres frais.
3. **Relire le récapitulatif.** Vérifier le montant exact en EUR, les taxes, le renouvellement mensuel, les quotas, les CGV et votre catégorie de client. Lire les informations de confidentialité. Accepter séparément les CGV et les paiements récurrents, dans des cases non précochées. Si l'offre évolue pendant la lecture, relire sa nouvelle version avant de poursuivre.
4. **Choisir le début du service lorsque proposé.** Un consommateur peut demander expressément un démarrage immédiat. Sans cette demande, le paiement initial est effectué maintenant et finance un mois complet de service après la date limite de rétractation enregistrée. Le pilote français part de la conclusion côté serveur, en heure de Paris, exclut cette journée et reporte un dernier jour tombant un week-end, jour férié national ou jour chômé supplémentaire configuré. Le service commence à minuit le lendemain. Vérifier les dates exactes affichées dans Facturation et les CGV avant de poursuivre. Le démarrage immédiat est un choix distinct et préserve les droits de rétractation applicables. Déclarer sa catégorie réelle de client.
5. **Continuer vers Mollie.** Saisir les informations de paiement sur le checkout hébergé par Mollie. Vérifier le marchand, le montant et la récurrence. Revenir dans GTM après validation ou annulation du paiement.
6. **Attendre la vérification.** GTM vérifie le statut auprès du fournisseur. Le retour dans la console n'est pas une preuve de paiement. Si le résultat reste en attente, actualiser le statut de la tentative existante sans multiplier les nouvelles souscriptions.
7. **Vérifier les dates et le reçu.** Facturation présente le statut réel, les dates de service et la prochaine échéance lorsqu'elle est connue. Télécharger le reçu contractuel disponible et conserver sa copie email reçue. Il contient les conditions acceptées et les dates de service. En Live, l'accès payant et la récurrence attendent que le serveur email accepte la confirmation contractuelle ; une date de début future reste applicable. Un accusé ou reçu contractuel ne remplace pas une facture fiscale ; utiliser le processus de facturation publié par l'exploitant.

### Comprendre le statut

| Affichage | Signification / action |
| --- | --- |
| Fermé / indisponible | Checkout payant non ouvert pour cet environnement ou cet espace |
| En attente / vérification | Aucune période payée n'est encore confirmée ; actualiser la même tentative |
| Payé, récurrence à finaliser | Période payée enregistrée ; l'exploitant finalise l'abonnement sans redébiter la première période |
| Début programmé | Respecter la date de début affichée ; le paiement n'annule pas un choix de démarrage différé |
| Confirmation contractuelle en attente | Paiement enregistré ; accès payant Live et récurrence attendent l'envoi de la confirmation. Conserver le reçu et contacter l'assistance si cet état persiste, sans repayer |
| Actif / payé | Période enregistrée utilisable dans les limites de la formule |
| Problème de renouvellement / grâce | Vérifier le paiement ; les nouvelles opérations Cloud deviennent indisponibles après la grâce configurée |
| Résiliation demandée | Demande enregistrée ; vérifier la confirmation finale si le fournisseur n'a pas répondu |
| Résilié | Renouvellements futurs arrêtés ; période déjà payée conservée jusqu'à son terme |
| À examiner | L'exploitant doit examiner un paiement incertain, remboursement ou litige ; ne pas repayer simplement pour effacer le message |

### Quotas, renouvellement et changement de formule

Les opérations sont comptées par mois civil UTC, indépendamment de l'anniversaire de souscription. Une opération acceptée peut compter même si un fournisseur échoue ensuite ; les analyses automatiques, tâches planifiées et requêtes d'agents peuvent aussi compter. Aucun dépassement payant n'est déclenché automatiquement dans ce pilote. Le plafond atteint bloque les nouvelles opérations concernées jusqu'à la prochaine période ou un changement de formule applicable.

Pour changer de formule, relire puis accepter le nouveau prix, les quotas et les CGV. Conserver le reçu distinct confirmant la demande et son email. En Live, la transmission du nouveau prix à Mollie attend que le serveur email accepte ce message. Vérifier que la programmation est confirmée ; une demande enregistrée ne constitue pas encore un changement effectif. Le changement s'applique à un renouvellement ultérieur vérifié, sans débit au prorata immédiat automatique. Distinguer la formule actuelle de celle dont le changement est programmé.

### Résilier ou demander une rétractation

Utiliser **Résilier mon abonnement** dans Facturation et confirmer la demande. Vérifier ensuite le statut et la date de fin d'accès. Conserver le reçu de confirmation de résiliation et son email lorsqu'ils sont disponibles : ils sont créés après confirmation de l'arrêt des renouvellements. La résiliation arrête les futurs renouvellements ; elle ne rembourse pas automatiquement un paiement antérieur et ne supprime pas l'espace. Certains rapports/exports conservés et actions protectrices restent accessibles après la période payée ; le mode lecture seule ne permet pas toutes les actions.

Lorsque la rétractation s'applique, utiliser la **demande distincte de rétractation** et les modalités publiées. Conserver son reçu daté et suivre l'état de traitement indiqué. Un accusé de réception confirme la demande, pas un remboursement arrivé sur votre compte. L'exploitant examine le remboursement éventuel et le service déjà fourni. Une résiliation ordinaire ne remplace pas une déclaration explicite de rétractation.

### Résoudre un problème

En cas de fermeture de l'onglet, se reconnecter, sélectionner le même espace puis ouvrir Facturation. Si Mollie indique un paiement alors que GTM attend encore, actualiser puis contacter l'assistance publiée avec date, espace, formule et référence affichée. Ne jamais transmettre numéro de carte, mot de passe, clé API ni URL complète de paiement. L'exploitant peut rapprocher l'opération existante.

Si un email de confirmation n'arrive pas, télécharger le reçu disponible puis contacter l'assistance. L'état technique « envoyé » signifie que le serveur email a accepté le message ; vérifier sa réception effective. Avant cette acceptation, le service initial Live ou une demande de changement de prix peuvent rester en attente. Le téléchargement ne lève pas cette condition d'envoi. Un email en attente ou incertain n'autorise pas un second paiement.

Après expiration d'un abonnement résilié, contacter l'exploitant pour se réabonner : ce pilote peut nécessiter une reprise accompagnée. Ne pas supprimer les enregistrements ni créer un second espace pour contourner un paiement non résolu.

Consulter les [CGV Cloud françaises](https://gtm.kayroslab.com/fr/confidentialite.html#cloud-terms), la [confidentialité](https://gtm.kayroslab.com/fr/confidentialite.html#privacy) et la [rétractation](https://gtm.kayroslab.com/fr/confidentialite.html#withdrawal). Une page indiquée comme étant en préparation ne confirme pas l'ouverture des ventes payantes.
