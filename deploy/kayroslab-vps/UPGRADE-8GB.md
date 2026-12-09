# Upgrade du VPS OVH vers 8 Go de RAM

Objectif : rendre possible l'hébergement du forum Discourse (gtmgrowth-forum)
sur le même VPS que GTM Growth, TimesFM et les services existants.

Pourquoi maintenant :

* deploy/kayroslab-vps/forum/install.sh refuse de démarrer le conteneur
  Discourse avec moins de **2,25 GiB de RAM disponible** (MemAvailable) ;
* le déploiement de TimesFM (repo KayrosLab) bloque déjà sous 3 GiB de RAM
  disponible ;
* le conteneur forum est limité à --memory=2g en plus de GTM Growth,
  PostgreSQL du forum, Redis, Sidekiq et nginx.

## Étape 1 : upgrade dans la console OVHcloud

Seul le propriétaire du compte OVH peut le faire (pas automatisable depuis ce repo).

1. Se connecter à la console OVHcloud : **Bare Metal Cloud > VPS > sélectionner le VPS**
   (51.210.9.71, vps-088d27a3.vps.ovh.net).
2. Onglet **Vue d'ensemble**, section **Ma configuration**, cliquer sur
   **Changer de gamme** sous le modèle actuel.
3. Choisir une gamme supérieure et la configuration offrant **8 vRam**
   (vCores, mémoire et stockage évoluent ensemble).
4. Cocher l'acceptation des conditions, vérifier le montant facturé au prorata,
   puis **Confirmer la mise à niveau**.

À savoir :

* interruption d'environ **10 minutes** (un redémarrage pendant la migration) ;
* l'adresse IP et les données sont **conservées** ;
* le changement de gamme est **irréversible** ;
* si le disque est agrandi, repartitionner ensuite :
  https://docs.ovhcloud.com/fr/guides/bare-metal-cloud/virtual-private-servers/upsize-vps-partition/

## Étape 2 : vérifications post-upgrade sur le VPS

    free -h                    # ~8 GiB total, largement > 2,25 GiB disponibles
    df -h /                    # si disque agrandi : étendre la partition
    systemctl status nginx
    curl -fsS https://gtm.kayroslab.com/health

## Étape 3 : déployer le forum

1. Créer l'enregistrement DNS A :
   forum.gtmgrowth.kayroslab.com -> 51.210.9.71
   (déjà requis par le preflight de install.sh).
2. Lancer le workflow GitHub Actions **Install GTM Growth forum on OVH**
   (.github/workflows/install-gtm-forum.yml, workflow_dispatch) avec
   l'email admin autorisé. Le runner construit l'image Discourse, la charge sur
   le VPS et démarre le conteneur (docker run --memory=2g).
3. Après installation : workflow **bootstrap-forum-admin** pour créer
   l'admin local, puis **customize-forum** pour la personnalisation.
4. Vérifier : curl -fsS https://forum.gtmgrowth.kayroslab.com/srv/status

## Références

* Guide OVH : https://docs.ovhcloud.com/fr/guides/bare-metal-cloud/virtual-private-servers/upgrade-resources/