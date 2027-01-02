# Déploiement GTM Growth sur le VPS KayrosLab

## Coordonnées vérifiées

Les paramètres proviennent du dépôt KayrosLab, `deploy/ovh-vps/BOOTSTRAP.md` et
`.github/workflows/deploy-vps-backend.yml` :

| Élément | Valeur |
| --- | --- |
| Fournisseur | OVH VPS |
| Hôte | `51.210.9.71` (`vps-088d27a3.vps.ovh.net`) |
| Accès | SSH port `22`, compte défini par le secret `VPS_SSH_USER` |
| Services déjà présents | OpenDPE (`/opt/opendpe`, port `8080`), KayrosLab (`/opt/kayroslab`, port `8787`) |
| Proxy/TLS | Nginx + Certbot |

GTM Growth utilise son propre répertoire (`/opt/gtm-growth`), Docker Compose,
le port local `4300` et les volumes Docker `gtm_growth_*`. Il ne touche donc ni
aux processus PM2 ni aux ports des deux applications existantes.

## Première installation

1. Créer un enregistrement DNS `A` : `gtm.kayroslab.com` -> `51.210.9.71`.
2. Sur le VPS, en SSH avec le même compte administrateur que KayrosLab :

   ```bash
   git clone https://github.com/Geoking2104/GTM-Growth.git /opt/gtm-growth
   git config --global --add safe.directory /opt/gtm-growth
   cd /opt/gtm-growth
   mkdir -p .secrets
   cp deploy/kayroslab-vps/.env.production.example deploy/kayroslab-vps/.env.local
   chmod 600 deploy/kayroslab-vps/.env.local
   # éditer MCP_API_TOKEN ; installer ensuite le service account si nécessaire
   ```

3. Installer Docker Compose si nécessaire, puis lancer le backend :

   ```bash
   bash deploy/kayroslab-vps/deploy.sh
   ```

4. Installer Nginx et le certificat une seule fois :

   ```bash
   cp deploy/kayroslab-vps/nginx-gtm-growth.conf /etc/nginx/sites-available/gtm.kayroslab.com
   ln -s /etc/nginx/sites-available/gtm.kayroslab.com /etc/nginx/sites-enabled/gtm.kayroslab.com
   nginx -t && systemctl reload nginx
   certbot --nginx -d gtm.kayroslab.com --redirect --agree-tos -m contact@kayroslab.com
   ```

5. Vérifier :

   ```bash
   curl -fsS https://gtm.kayroslab.com/health
   curl -I https://gtm.kayroslab.com/
   ```

## Déploiements suivants

Sur le VPS, après chaque mise à jour :

```bash
cd /opt/gtm-growth
git fetch origin main
git merge --ff-only origin/main
bash deploy/kayroslab-vps/deploy.sh
```

Ne jamais versionner `.env.local`, le jeton MCP ou le fichier JSON du service
account. Le site est déjà configuré pour appeler l’API publique via
`https://gtm.kayroslab.com`.

## Optional report delivery

The five-pillar public report and Print/Save as PDF continue without a mail
account. The optional `/report/` HTML page, A4 PDF and Markdown downloads use a
separate Node API, persistent SQLite and SMTP invitation. They do **not** grant
tenant access or reveal connected CRM/AI data. The feature is **off by default**.

1. Obtain an authorised transactional sending identity for
   `gtm.kayroslab.com`, with valid SPF/DKIM/DMARC and TLS/STARTTLS support.
   Keycloak's realm SMTP setup does **not** automatically configure the Node
   process. Use the same approved provider if the account permits it, but do
   not copy secrets into Git or public CI logs.
2. On the VPS, edit the existing protected
   `/opt/gtm-growth/deploy/kayroslab-vps/.env.local` with:

   ```dotenv
   REPORT_ACCESS_ENABLED=true
   REPORT_PUBLIC_ORIGIN=https://gtm.kayroslab.com
   REPORT_SMTP_HOST=smtp.provider.example
   REPORT_SMTP_PORT=587
   REPORT_SMTP_USER=your-approved-user
   REPORT_SMTP_PASSWORD=your-private-password
   REPORT_SMTP_FROM=reports@your-verified-domain.example
   ```

   Replace **all** example values with real, authorised provider settings.
   SMTP port 465 is supported with implicit TLS; 587 requires STARTTLS.
   Set file mode `600` and limit access to the deployment administrator.
3. Run the normal `bash deploy/kayroslab-vps/deploy.sh`. It creates a random
   stable `REPORT_ACCESS_SECRET` once if the file has no key, and mounts the
   SQLite file on the existing `gtm_growth_data` volume. Do not rotate the
   secret without intentionally invalidating unexpired codes/sessions.
4. Check `curl -fsS https://gtm.kayroslab.com/api/report-access/status`;
   **do not accept `enabled:false` as proof of a working email integration**.
   On a permitted public test URL in the EN and FR console, request a report
   using a test inbox, follow the received `/report/` link, enter email + code
   and verify HTML/PDF/Markdown data and layouts. Confirm 401 without the
   cookie, wrong/expired/replayed codes, throttling and mobile navigation.
   Never put a code in a URL, screenshot, public log or customer support ticket.
5. Monitor mail delivery failures, public 4xx/5xx errors and abuse; arrange
   a backup/erasure procedure for `report-access.sqlite3` and its SQLite journal.
   Lazy cleanup removes snapshots after seven days when the service is used,
   not on a guaranteed timer. Set `REPORT_ACCESS_ENABLED=false`, redeploy and
   keep the public free report available if delivery fails.

The repository/CI cannot activate mail without real provider credentials and
a successful inbox test. A successful Docker deployment is not proof of email
delivery or export correctness.

## Livraison statique : gzip, cache et UTF-8

Appliqué avec le déploiement quand l'option `reload_nginx` est cochée (sauvegarde, `nginx -t`, retour arrière automatique) :

- `nginx-gtm-static-cache.conf` → `/etc/nginx/conf.d/gtm-static-cache.conf` : deux `map` (`$gtm_cache_class`, `$gtm_cache_control`), utilisées uniquement par le vhost GTM. Les autres sites du VPS ne changent pas.
- `nginx-gtm-static.conf` → `/etc/nginx/snippets/gtm-static.conf`, inclus dans les blocs `server` de `gtm.kayroslab.com` par `patch-nginx-static-delivery.py` (idempotent) :
  - gzip pour HTML, CSS, JS, JSON, SVG, XML, RSS et texte (brotli absent : le nginx Ubuntu standard n'a pas le module) ;
  - `charset utf-8` pour le texte, dont `llms.txt`, `robots.txt`, les flux et les fichiers de clé IndexNow ;
  - `Cache-Control` : HTML `no-cache` ; CSS/JS/images versionnés `?v=<hash>` (écrits par `scripts/render-landing.mjs`) `public, max-age=31536000, immutable` ; CSS/JS non versionnés 1 h avec revalidation ; images 1 jour ; polices 30 jours ; textes et flux 1 h.
- `/console/` et `/report/` gardent leurs propres en-têtes (`no-cache`, CSP).

Vérification après déploiement :

```bash
curl -sI -H 'Accept-Encoding: gzip' https://gtm.kayroslab.com/styles.css | grep -iE 'content-encoding|cache-control'
```

## IndexNow : publier la clé du site

La clé n'est jamais générée par le dépôt ni par le déploiement. Le générateur reste dans la console.

1. Console → IndexNow → générer une clé pour `gtm.kayroslab.com` (32 caractères hexadécimaux, calculés dans le navigateur).
2. Publier le fichier `<clé>.txt` à la racine du site, contenant uniquement la clé. Une clé IndexNow est publique par conception : le plus simple est d'ajouter `site/<clé>.txt` au dépôt par une PR, puis de déployer. nginx le sert en `text/plain; charset=utf-8`.
3. Console → IndexNow → « Vérifier » (ou outil MCP `indexnow_verify`), puis soumettre les URL modifiées.
4. Bing Webmaster Tools : vérifier le site (balise `msvalidate.01` ou DNS) pour le quota et les rapports.


## Clé Google PageSpeed / CrUX (`GOOGLE_API_KEY`)

La clé n'est jamais écrite dans le dépôt. Pour la poser sur le VPS :

1. Créer une clé API dans le projet `gtm-growth-513720`, limitée aux API PageSpeed Insights et Chrome UX Report.
2. La coller comme secret `GOOGLE_API_KEY` de l'environnement GitHub `production` (Settings → Environments → production). Elle ne transite pas par le chat.
3. Lancer le workflow `Deploy GTM Growth to KayrosLab VPS` sur `main` avec `confirmation=DEPLOY` et `sync_google_api_key=true`. Le secret est envoyé uniquement sur l'entrée standard SSH ; le script `sync-google-api-key.sh` met à jour `.env.local` (écriture atomique, mode 600), recrée le service `gtm-growth` et n'affiche que `GOOGLE_API_KEY updated`. Si le secret est vide, le run s'arrête avant toute connexion et `.env.local` n'est pas modifié.

## Keycloak (SSO de la console)

Services ajoutés au compose : `keycloak` (Keycloak 26, `start --import-realm`, mode
production, `127.0.0.1:8180`) et `keycloak-db` (Postgres 16, volume
`gtm_growth_keycloak_db`). Le realm `gtm-growth` et le client public `gtm-console`
sont importés depuis `keycloak/realm-gtm-growth.json` au premier démarrage.

1. DNS IONOS : **A** `auth.kayroslab.com` → `51.210.9.71`.
2. Dans `.env.local` (chmod 600), renseigner des valeurs générées sur le VPS :

   ```bash
   echo "KC_DB_PASSWORD=$(openssl rand -base64 32)" >> deploy/kayroslab-vps/.env.local
   echo "KC_BOOTSTRAP_ADMIN_PASSWORD=$(openssl rand -base64 32)" >> deploy/kayroslab-vps/.env.local
   ```

   (`KC_BOOTSTRAP_ADMIN_USERNAME`, `KC_HOSTNAME`, `OIDC_ISSUER` : voir `.env.production.example`.)
3. `bash deploy/kayroslab-vps/deploy.sh`
4. Nginx + TLS :

   ```bash
   cp deploy/kayroslab-vps/nginx-auth-kayroslab.conf /etc/nginx/sites-available/auth.kayroslab.com
   ln -s /etc/nginx/sites-available/auth.kayroslab.com /etc/nginx/sites-enabled/auth.kayroslab.com
   nginx -t && systemctl reload nginx
   certbot --nginx -d auth.kayroslab.com --redirect --agree-tos -m contact@kayroslab.com
   ```

   Reporter aussi le bloc `location /console/` (et `proxy_read_timeout 180` sur `/api/`) de
   `nginx-gtm-growth.conf` dans le vhost HTTPS de `gtm.kayroslab.com` géré par certbot.
5. Se connecter à `https://auth.kayroslab.com/admin/` avec le compte d'administration
   initial, puis dans le realm `gtm-growth` : créer l'utilisateur, son mot de passe, et lui
   attribuer le rôle `console-user`. Créer ensuite un administrateur permanent et
   supprimer le compte initial (recommandation Keycloak). Restreindre `/admin/` par IP dans le vhost.
6. Vérifier : `curl -fsS https://auth.kayroslab.com/realms/gtm-growth/.well-known/openid-configuration`
   puis ouvrir `https://gtm.kayroslab.com/console/`.

Optionnel — générateurs via modèle open source : `docker compose --profile llm up -d ollama`,
`docker compose exec ollama ollama pull mistral`, puis `OLLAMA_URL=http://ollama:11434` dans `.env.local`.

## Keycloak multi-tenant (clients GTM Growth)

- DNS : `A *.gtm.kayroslab.com → 51.210.9.71`, plus un certificat joker obtenu par DNS-01 (`certbot-dns-ionos`, open source).
- Le dossier `keycloak/themes/` est monté dans le conteneur (`gtm-growth` login/email/account ; un thème `gtm-preview` peut cohabiter pour validation).
- Dans Keycloak, configurer :
  - le SMTP du realm `gtm-growth` (invitations, mot de passe oublié) ;
  - le secret du client `gtm-provisioner` → `KEYCLOAK_ADMIN_CLIENT_SECRET` dans `.env.local` ;
  - les rôles du compte de service (`manage-realm`, `manage-users`, `manage-clients`, `manage-identity-providers`) ;
  - le compte `platform-admin`.
- Pour ajouter un client, la méthode recommandée en production est `POST /api/platform/tenants`, avec un jeton `platform-admin`. Autre possibilité, depuis le dépôt cloné sur le VPS : `KEYCLOAK_INTERNAL_URL=http://127.0.0.1:8180 TENANTS_PATH=<volume gtm_growth_data>/tenants.json pnpm run tenant:provision …`. L'image de production n'embarque pas `scripts/`. Voir le [parcours technique et les limites d’accès](../../docs/technical/README.md#access-boundaries).
- Le realm s'importe au premier démarrage (`--import-realm` n'écrase pas un realm existant). Sur un Keycloak déjà initialisé, appliquer à la main : Organisations activées, mappers `groups` et `organization`, rôle `platform-admin`, client `gtm-provisioner`.

## Stockage de la visibilité IA

Les jeux de données sont stockés dans `ai-visibility/datasets.sqlite3` sur le volume de données (ou dans `AI_VISIBILITY_PATH` si défini). SQLite utilise des transactions et un journal de rollback pour les écritures de plusieurs processus sur un même serveur et un système de fichiers local. Ne pas partager cette base entre plusieurs hôtes via un disque réseau. Le registre de tenants est dans une base SQLite distincte : `tenants.json.sqlite3`, à côté de `TENANTS_PATH`.

À la première consultation de chaque tenant, les anciens fichiers JSON sont importés dans une transaction et conservés. Arrêter tous les anciens processus écrivant les fichiers JSON avant la migration : leurs écritures ultérieures ne seraient pas reprises. Conserver et gérer les anciens fichiers dans les procédures de rétention. Une restauration de l'ancien code après migration nécessite d'abord un export des nouvelles données : les fichiers JSON ne sont plus mis à jour.

Sauvegarder la base avec l'API de sauvegarde SQLite ou arrêter tous les processus et copier la base et son éventuel journal ensemble. Vérifier la restauration et inclure les sauvegardes et anciens JSON dans les procédures d'effacement. La suppression automatique après un an n'est pas implémentée.

## Migration du registre clients

Le premier accès importe transactionnellement `tenants.json` dans `tenants.json.sqlite3` et conserve le JSON. Arrêter tous les anciens processus avant la migration : les modifications ultérieures au JSON ne sont pas synchronisées. L'application et les scripts de provisionnement doivent utiliser la nouvelle version et le même volume local. Ne pas modifier manuellement le JSON après migration.

Sauvegarder la base par l'API SQLite, ou arrêter tous les processus avant de copier la base avec son éventuel journal. Inclure aussi le JSON historique dans les règles de sauvegarde et d'effacement. Un retour à l'ancien code nécessite un export préalable des données SQLite ; le fichier JSON d'origine n'est plus mis à jour. Les modifications simultanées d'un même client sont refusées avec HTTP 409 et doivent être réessayées après actualisation. SQLite est limité à un même hôte et un disque local.

## Prebuilt release path (VPS package download recovery)

When dependency installation on the shared VPS times out, use **Deploy prebuilt GTM Growth release to OVH** on main with confirmation `DEPLOY`. It validates source on a GitHub runner, builds one image tagged with the exact commit, then requires the existing production environment approval. The production job checks the pinned SSH host key, clean checkout, matching main revision, CPU architecture and Docker storage before transferring the image. Both application and audit worker use the loaded image with `--no-build --pull never`; no global Docker prune, reboot, new registry, secret changes or changes to other applications are performed. Existing named volumes are preserved. The original build-on-VPS procedure remains available. A stale release, insufficient capacity or a failed readiness/public-page check stops the workflow; investigate the receipt instead of blindly retrying. The initial workflow merge triggers a single gated release; subsequent runs can be dispatched manually.

## Shared VPS memory policy (release candidate)

The December 6–7 diagnostics showed around 0.4–0.5 GiB MemAvailable, no swap,
and kernel OOM kills on a host with 7.6 GiB usable RAM. Container memory
snapshots showed GTM app and audit worker at about 212 MiB combined, Discourse
and TimesFM at about 1 GiB each. These are point-in-time measurements, not
peak limits or proof of the cause of each network outage.

The VPS Compose candidate caps the app at 768 MiB with a 512 MiB V8 old-space
budget, retains the audit worker's 512 MiB cap, serialises public audit
execution by default (AUDIT_WORKER_CONCURRENCY=1; supported values 1 or 2),
and caps Keycloak at 2 GiB. Limits prevent runaway consumption; they are not
guaranteed savings or memory reservations. Other deployments retain the
existing concurrency default. No changes to Redis noeviction, data volumes,
SSO settings or the verified-domain audit gate.

Do not deploy the Compose change to a saturated host. Complete the approved
swap/cache stabilization, measure actual host MemAvailable and swap, and test
GTM/PDF/MCP under load and Keycloak login/token refresh before and after the
controlled service recreation. Review restart/OOM counts; restore previous
limits if peak memory, latency or errors exceed acceptance thresholds.
The prebuilt image path avoids compiling on the VPS. Do not start the
experimental browser renderer or a heavy model while RAM headroom is low.

Discourse already declares two workers, 128 MB shared buffers and a 2 GiB
container cap. Rebuilding to tune it requires a separate maintenance window,
current configuration validation and capacity. TimesFM lifecycle is owned by
KayrosLab, not GTM Growth. Analytics and duplicate Node services are not stopped
without evidence of their actual dependencies and migration/rollback plans.
