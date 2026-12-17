# Backend Billetterie

API REST Express 4 / TypeScript pour Node.js 22, avec PostgreSQL et Prisma.

## Développement

1. Installer Node.js 22 LTS et exécuter `npm ci`.
2. Copier `.env.example` vers `.env`, puis définir `JWT_SECRET` et les identifiants PostgreSQL.
3. Démarrer l’API avec `npm run dev`. Cette commande applique les migrations, exécute le seed, puis démarre le serveur seulement si ces étapes réussissent. L’API écoute sur `PORT` et expose `GET /api/health`.

Les commandes `npm run db:migrate` et `npm run db:seed` restent disponibles pour une exécution manuelle.

Pour essayer l'application en local avec les trois rôles, `npm run db:seed:demo` crée trois comptes de test (admin, gestionnaire, agent), un événement ouvert et quelques billets. Les identifiants sont indiqués en tête de `prisma/seed-demo.ts`. Ce seed refuse de s'exécuter en production.

Les scripts `npm run build`, `npm run lint` et `npm test` vérifient le backend. Les tests d’intégration utilisent uniquement la base locale `billetterie_test`, indiquée par `DATABASE_URL_TEST`. Pour les lancer sous PowerShell, définissez `$env:NODE_ENV = "test"` et `$env:RUN_DB_INTEGRATION_TESTS = "1"`, puis exécutez `npm run test:integration` (première fois : appliquez les migrations à `billetterie_test`). Avant de vider les tables, la remise à zéro vérifie la base **réellement connectée**. La remise à zéro refuse toute base qui n’est pas locale et nommée `billetterie_test`.

## Déploiement Render

Le Blueprint `render.yaml` décrit le Web Service, son contrôle de santé et les migrations de production (`prisma migrate deploy`). Configurez `DATABASE_URL` avec l’URL Neon poolée, `DIRECT_DATABASE_URL` avec l’URL directe, et les secrets demandés par Render. Lancez `npm run db:seed` une fois depuis le Shell Render.

Utilisez une instance Render payante pour les événements : les instances gratuites s’endorment après une période d’inactivité, ce qui peut retarder le premier scan de 30 à 60 secondes.
