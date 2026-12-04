# Correspondance des cadres de mesure GEO (console publique et connecteur)

Date : 4 décembre 2026 · Statut : décision de cadrage · Propriétaire : KayrosLAB

## Contexte

Deux surfaces du même produit mesurent la visibilité IA d'une page :

- **La console publique** (rapport 360° gratuit) : cadre **GEO v2.0.0**, 42 contrôles, 8 catégories, note sur 100 **refusée** tant que tous les contrôles ne sont pas prouvés.
- **Le connecteur** (`geo_audit` dans le serveur MCP) : cadre **v1**, 43 contrôles, 8 catégories, note sur 100 **calculée** sur les seuls contrôles exécutables sans preuve de propriété.

Un client peut recevoir les deux livrables (rapport public exporté, audit connecteur). Ils doivent se lire comme **deux profondeurs de mesure du même référentiel**, jamais comme deux produits qui se contredisent (une note contre un refus de note).

## Grille de correspondance

| Cadre v2 (console publique, 42 contrôles) | Cadre v1 (connecteur, 43 contrôles) | Écart assumé |
| --- | --- | --- |
| Crawler access (R01-R05) | robots (/18) | v2 sépare la cohérence des règles génériques et spécifiques (R05) ; v1 agrège |
| AI documentation (L01-L06) | llms (/18) | v2 exige une profondeur > 1000 mots (L05, L06) |
| Structured data (J01-J06) | schema (/16) | v2 exige la cohérence contenu visible / déclarations (J06) |
| Metadata (M01-M05) | meta (/14) | même intention ; règle du titre à aligner (décision 1) |
| Content (C01-C08) | content (/12) | v1 mesure la structure extraite ; v2 ajoute réponses directes et faits vérifiables |
| Brand identity (B01-B05) | brand_entity (/10) | v2 sépare profils sociaux (B03) et références externes vérifiées (B04) |
| AI discovery (D01-D03) | ai_discovery (/6) | périmètres proches |
| Browser rendering (P01-P04) | aucun | v2 uniquement : exige la preuve de propriété du domaine |
| aucun | signals (/6) | v1 uniquement : lang, flux RSS ; la fraîcheur est couverte par C07 en v2 |

## Décisions

1. **Règle du titre descriptif** : un titre conforme fait **20 à 60 caractères** et décrit le sujet de la page. La lecture publique (table SEO) classe déjà les titres trop courts comme à corriger. Le contrôle v1 `meta.title` du connecteur accepte aujourd'hui un titre très court : à aligner dans un changement ultérieur, livré avec ses tests. Le rapport public affiche la règle (visée 20-60) dans les cartes concernées. **Fait** (PR #146) : v1 `meta.title` et v2 M01 appliquent la même règle, testée aux bornes.
2. **Robots** : R02 passe quand les bots de citation sont autorisés, mais la preuve doit toujours indiquer si l'autorisation vient d'une **règle explicite** ou du seul groupe générique `*` ; R05 porte le constat de cohérence. Enrichissement de la formulation de preuve dans `src/geo/score/v2/automatic.ts` : **fait** (PR #146, R05 nomme aussi les bots qui héritent du fallback).
3. **Hors périmètre public assumé** : la citabilité du contenu (12 méthodes), les risques de contenu et la préparation par moteur sont des mesures de l'espace de travail et du connecteur, pas de la lecture publique. Le rapport public le **déclare désormais** (note de périmètre dans la grille des 42 contrôles) pour que l'absence ne se lise pas comme un angle mort.
4. **Points projetés** : ils restent `null` dans les actions publiques tant que l'audit n'est pas résolu et le propriétaire d'accord (décision conservée). Aucun « point récupérable » n'est publié sans mesure complète.
5. **Langue d'export** : le rapport est bilingue ; l'export suit la **langue de la console** (`?lang=fr` ou `?lang=en`), pas celle de l'URL analysée.

## Historique

- 2026-12-04 : création du document ; mise en œuvre dans le rapport public (synthèse exécutive, sommaire, double jauge par catégorie, chantiers, prochaines étapes, pied de page print).
- 2026-12-04 (suite) : mise en œuvre serveur des décisions 1 et 2 (PR #146) : règle 20-60 dans v1 `meta.title` (statut `partial` hors cible) et v2 M01 ; preuve R02 « règles explicites / groupe * » ; critères B03 nommés dans la preuve ; comptes H2/H3 observés dans `sourcePreview`.
