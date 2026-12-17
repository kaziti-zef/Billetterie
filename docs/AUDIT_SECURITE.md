# Audit de sécurité — Billetterie

> 17 décembre 2026 · périmètre : `backend/` (API Express + Prisma), `frontend/` (SPA Vue), configuration de déploiement (`render.yaml`, `vercel.json`).
> Méthode : relecture du code (authentification, contrôles d'accès, validation, upload, journaux, configuration), `npm audit` sur les dépendances de production, tests d'intégration sur une base PostgreSQL locale, et test du build de production servi avec les en-têtes de `vercel.json`.

## Synthèse

La base est saine : mots de passe en argon2id, contrôles d'accès centralisés et vérifiés côté serveur sur toutes les routes, réponses `404` pour ce qui n'est pas visible, SQL brut paramétré, upload contrôlé par les octets magiques, limites de débit sur la connexion et le scan, aucune donnée personnelle dans le QR.

Sept points ont été corrigés. Il en reste quelques-uns, listés plus bas, qui demandent une décision ou un chantier dédié.

## Corrigé

| # | Gravité | Constat | Correction |
|---|---|---|---|
| 1 | Moyenne | Après un changement de mot de passe (ou une réinitialisation par l'admin), les anciens jetons restaient valables jusqu'à 12 h. Un jeton volé survivait donc au changement de mot de passe. | Colonne `users.sessionsValidFrom` : tout jeton émis avant est refusé (`401`). Test d'intégration ajouté. |
| 2 | Moyenne | Le journal HTTP enregistrait l'URL complète (une recherche `?search=690…` contient un téléphone) et tous les en-têtes. | Journal réduit à méthode, chemin sans query, statut. |
| 3 | Moyenne | Aucun en-tête de sécurité sur l'application déployée (pas de CSP), alors que le jeton de session est dans `localStorage`. | `vercel.json` : CSP stricte, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, HSTS, `Permissions-Policy`. Testé sur le build de production : connexion, billets, fond de template, éditeur, thème. |
| 4 | Moyenne | Le lecteur de QR téléchargeait son moteur WebAssembly depuis un CDN tiers (`fastly.jsdelivr.net`) au moment du scan, sur les navigateurs sans `BarcodeDetector` (iPhone) : dépendance à un tiers et risque de panne à l'entrée. | Moteur servi par l'application (`setZXingModuleOverrides`). |
| 5 | Élevée (erreur de manipulation) | Le seed de démonstration crée des comptes à mot de passe connu ; il ne se protégeait que via `NODE_ENV`. Lancé avec l'URL de production dans `.env`, il créait un admin connu en production. | Refuse toute base qui n'est pas locale. |
| 6 | Faible | Algorithme JWT non figé à la vérification. | Signature et vérification en `HS256` uniquement. |
| 7 | Faible | Recherches et listes non bornées (`search`, `eventIds`, `userIds`). | Bornes : 100 caractères, 200 éléments. |

Défaut trouvé pendant l'audit et corrigé dans la foulée : la première version de la révocation utilisait un défaut SQL `CURRENT_TIMESTAMP`. Sur une base PostgreSQL qui n'est pas en UTC (c'est le cas en local : `Africa/Lagos`), la date était enregistrée une heure dans le futur et déconnectait tout le monde. La colonne est désormais renseignée par l'API, en UTC.

## Reste à traiter

| Priorité | Sujet | Recommandation |
|---|---|---|
| 1 | `npm audit` signale `zod` 3 (backend) : épuisement mémoire sur de très grandes listes à valider. Risque réel faible ici (corps JSON limité à 100 ko, listes désormais bornées). | Migrer le backend vers zod 4 (le frontend y est déjà) : chantier dédié, car les messages d'erreur reposent sur la structure de zod 3. |
| 2 | Jeton de session dans `localStorage` : une faille XSS permettrait de le voler. La CSP réduit fortement ce risque. | Si le besoin se confirme : cookie `HttpOnly` + `SameSite`. Changement d'architecture (front sur Vercel, API sur Render : domaines différents). |
| 3 | Connexion limitée par IP uniquement (10 / 15 min) : une attaque répartie sur plusieurs IP n'est pas freinée par compte. | Ajouter un compteur d'échecs par compte, avec délai croissant. |
| 4 | Pas de limite globale de requêtes par IP. Volontaire : les agents d'une même entrée partagent souvent la même IP. | Protection en amont (règles Render / Cloudflare) plutôt que dans l'API. |
| 5 | Politique de mot de passe minimale (8 caractères, une lettre, un chiffre : choix de la conception). | Passer à 10 caractères et refuser les mots de passe connus comme compromis. |
| 6 | Pas de journal d'audit des actions sensibles (création de compte, changement de rôle, réinitialisation, annulation, régénération de QR). | Table d'événements d'audit, consultable par l'admin. |
| 7 | `npm audit` signale `prisma` (outil en ligne de commande : `deepmerge-ts`, `effect`). Il n'est pas exécuté par l'API en production. | Mettre à jour Prisma lors d'une montée de version planifiée (la correction proposée est la v7, majeure). |

## Vérifié sans anomalie

- Mots de passe : argon2id, jamais renvoyés ni journalisés ; temps de réponse comparable que l'email existe ou non (hash factice).
- Compte désactivé ou rôle modifié : pris en compte à la requête suivante (l'utilisateur est relu en base à chaque appel).
- Contrôle d'accès : toutes les routes ont leur garde de rôle ; affectation et propriété des billets vérifiées dans `lib/access.ts` ; un gestionnaire ne voit ni ne modifie les billets d'un autre ; un agent ne décide que sur ses propres scans.
- Injection : requêtes Prisma uniquement, le seul SQL brut (verrou du scan) est paramétré.
- Upload : PNG/JPEG vérifiés par octets magiques, 5 Mo max, dimensions bornées ; image renvoyée avec son type stocké et `nosniff`.
- Frontend : aucun `v-html` ni `innerHTML` ; les textes sont échappés par Vue.
- QR : jeton aléatoire de 32 octets, aucune donnée personnelle ; téléphone jamais renvoyé au scan.
- `helmet`, CORS en liste blanche, `trust proxy` pour Render, corps JSON limité à 100 ko.
