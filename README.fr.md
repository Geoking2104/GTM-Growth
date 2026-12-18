# GTM Growth

<p align="center"><img src="assets/logo-128.png" width="72" alt="Logo GTM Growth"></p>

**Transformez les preuves de votre site en plan d’action.** GTM Growth est un espace open source pour le SEO, la visibilité dans les moteurs IA (GEO), le référencement local, le social et les parcours clients.

[**Essayer l’analyse gratuite**](https://gtm.kayroslab.com/console/?lang=fr#c-public-read) · [Site français](https://gtm.kayroslab.com/fr/) · [Console](https://gtm.kayroslab.com/console/?lang=fr) · [English](README.md)

## Découvrir la console

![Page d’accueil française de GTM Growth](site/assets/readme/home-fr.png)

![Console publique : saisir une URL pour lancer une analyse gratuite](site/assets/readme/console-free-fr.png)

Une page publique suffit pour démarrer, sans compte. Le [rapport d’exemple OpenDPE](https://gtm.kayroslab.com/reports/opendpe.html) et son [PDF](https://gtm.kayroslab.com/reports/opendpe.pdf) montrent le format des résultats.

![Exemple de rapport GEO OpenDPE en anglais](site/assets/readme/sample-report-en.png)

Le rapport est un instantané de novembre 2026. Le score projeté n’est pas un résultat observé.

## Démarrer en trois étapes

1. **Analysez une page** depuis la [console gratuite](https://gtm.kayroslab.com/console/?lang=fr#c-public-read).
2. **Examinez les preuves** et les actions proposées. Un compte permet de conserver le rapport et d’accéder à un espace autorisé.
3. **Connectez vos sources** selon vos besoins : [carte des intégrations](docs/technical/INTEGRATION-MAP.md) et [guides de configuration](docs/README.md#operations-and-integration-runbooks).

## Le parcours

![Diagnostiquer, comprendre, préparer, mesurer, coordonner puis recommencer](site/assets/readme/journey-fr.svg)

![Sources, espace GTM Growth et interfaces](site/assets/readme/connections-fr.svg)

## Installation locale

Prérequis : **Node.js 24+** et **pnpm 11.25.0**. Les audits publics ne nécessitent pas d’identifiants Google.

```bash
git clone https://github.com/Geoking2104/GTM-Growth.git
cd GTM-Growth
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm run build
node dist/bin.js doctor
node dist/bin.js geo-audit --url https://example.com
```

## Connecter un assistant

[Codex](docs/CODEX_SETUP.md) · [Claude Code](docs/CLAUDE_SETUP.md) · [Grok](docs/GROK_SETUP.md) · [Grok Build](docs/GROK_BUILD.md) · [Contrats MCP](docs/mcp/TOOLS.md)

Les clients locaux utilisent STDIO ; les connecteurs Web demandent un point d’accès HTTPS autorisé. Les changements externes nécessitent les autorisations et confirmations prévues. Les données absentes restent inconnues, et les projections ne sont pas des mesures.

## Pour aller plus loin

[Guide marketing](docs/marketing/README.md) · [Guide technique](docs/technical/README.md) · [Documentation](docs/README.md) · [État des fonctionnalités](docs/journey/CAPABILITIES.md) · [Référence complète](README-REFERENCE.md)

[Contribuer](CONTRIBUTING.md) · [Historique](CHANGELOG.md) · [Licence Apache-2.0](LICENSE)
