# Frontend Billetterie

Application SPA Vue 3 / TypeScript pour les rôles `SUPER_ADMIN`, `GESTIONNAIRE` et `AGENT`.

## Développement

1. Utiliser Node.js 22 et lancer `npm ci`.
2. Copier `.env.example` vers `.env` et adapter `VITE_API_URL` si nécessaire.
3. Démarrer le backend et sa base, puis lancer `npm run dev`.

L'interface est disponible à l'adresse indiquée par Vite (par défaut `http://localhost:5173`). Pour tester la caméra depuis un téléphone sur le réseau local, lancer `npm run dev:https`; Vite activera HTTPS avec un certificat local.

## Vérifications

- `npm run build` : vérification TypeScript et compilation Vite.
- `npm run lint` : ESLint.
- `npm test` : tests unitaires Vitest.

## Déploiement Vercel

Choisir Vite comme preset, utiliser `npm run build` et publier `dist/`. Définir `VITE_API_URL` sur l'URL de l'API en production. `vercel.json` applique la réécriture SPA et autorise l'accès à la caméra pour l'origine de l'application.

Le moteur de rendu des billets fonctionne dans le navigateur. Les templates personnalisés sont chargés avec le token de l'utilisateur ; les images sont gardées en mémoire et vidées à la déconnexion.
