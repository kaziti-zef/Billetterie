# Billetterie — Conception du frontend

> **Document de référence pour les agents IA qui codent ce projet.**
> Suivez-le à la lettre. Si un point manque ou semble contradictoire, **ne l'inventez pas** : arrêtez-vous et signalez-le dans votre compte rendu.
> Lisez d'abord [CONCEPTION_BACKEND.md](CONCEPTION_BACKEND.md) : rôles (section 2), règles métier (section 1), API (section 7) et **format du template (section 8)** s'appliquent ici sans exception.
> Version 1.5 — 2026-12-17 (classes de billets et billet couple §7.5 bis ; avant : thème clair/sombre choisi par l’utilisateur §5.4, libellés de champs §10.2, en-têtes de sécurité §13)

---

## 1. Objectif et principes

Une seule application web (SPA) pour les trois rôles. Chaque rôle ne voit que ses écrans.

| Rôle | Utilisation principale | Appareil typique |
|------|------------------------|------------------|
| `SUPER_ADMIN` | Gérer comptes, événements, affectations, templates ; suivre les stats | Ordinateur ou téléphone |
| `GESTIONNAIRE` | Créer un billet en quelques secondes et l'envoyer (WhatsApp…) | **Téléphone** |
| `AGENT` | Scanner à la porte, valider ou refuser | **Téléphone**, souvent de nuit, en extérieur, une main occupée |

Principes non négociables :

1. **Mobile first.** Concevoir chaque écran pour 360 px de large d'abord, puis l'élargir. Aucun défilement horizontal.
2. **Simple et convivial.** Une action principale par écran, un gros bouton pour la faire. Libellés en français courant, pas de jargon (« Billet », pas « Ticket » ; « Scanner », pas « Check-in »).
3. **Cibles tactiles ≥ 48 px**, texte ≥ 16 px (évite aussi le zoom automatique d'iOS sur les champs).
4. **L'écran de scan doit se lire en un coup d'œil** : couleur du verdict bien visible (vert / orange / rouge), le billet tel qu'il a été généré, et le nom en gros.
5. **Le serveur décide.** Le front n'a aucune règle métier de sécurité : il affiche ce que l'API renvoie (`verdict`, `message`, `allowedDecisions`…) et masque les actions non permises.

---

## 2. Stack technique

| Élément | Choix | Remarque |
|---------|-------|----------|
| Framework | **Vue 3** (Composition API, `<script setup>`) | |
| Langage | **TypeScript** (strict) | |
| Build | **Vite** | |
| Routage | **Vue Router 4** | |
| État | **Pinia** | |
| Styles | **Tailwind CSS** | Pas de bibliothèque de composants lourde ; petits composants maison (section 5). |
| Icônes | **lucide-vue-next** | |
| HTTP | **axios** | Une seule instance configurée (section 6). |
| Validation de formulaires | **zod** | Mêmes règles que le backend quand c'est possible. |
| Téléphone | **libphonenumber-js** | Aperçu du format pendant la saisie. |
| Lecture QR (caméra) | **vue-qrcode-reader** (`QrcodeStream`) | Utilise l'API `BarcodeDetector` native et un polyfill sinon. |
| Génération QR | **qrcode** | Dessin du QR dans le canvas du billet. |
| PDF | **jspdf** | Uniquement pour exporter le billet en PDF. |
| Polices | **@fontsource/montserrat**, **@fontsource/inter**, **@fontsource/playfair-display**, **@fontsource/roboto-mono** | Les 4 polices autorisées par le format de template, poids 400 et 700. Servies par l'app (pas de Google Fonts au runtime). |
| Dates | **date-fns** + **date-fns-tz** | Fuseau `VITE_APP_TIMEZONE`. |
| Tests | **vitest** + **@vue/test-utils** | |
| Lint/format | ESLint (`eslint-plugin-vue`) + Prettier | |

Ne pas ajouter d'autre dépendance majeure sans mettre ce document à jour.

---

## 3. Arborescence

```
frontend/
├── index.html
├── package.json
├── vite.config.ts
├── tailwind.config.ts
├── vercel.json                  ← réécriture SPA (section 13)
├── .env.example
├── public/
│   └── sounds/                  ← bip-ok.mp3, bip-warn.mp3, bip-error.mp3
└── src/
    ├── main.ts
    ├── App.vue
    ├── router/index.ts          ← routes + gardes par rôle
    ├── api/
    │   ├── client.ts            ← instance axios + intercepteurs
    │   ├── types.ts             ← types des réponses (copiés de CONCEPTION_BACKEND §7)
    │   ├── auth.ts  users.ts  events.ts  templates.ts  tickets.ts  scans.ts
    ├── stores/
    │   ├── auth.ts              ← token, user, login/logout
    │   └── scanner.ts           ← événement choisi, porte, file d'affichage
    ├── composables/
    │   ├── useToast.ts
    │   ├── useWakeLock.ts
    │   └── useFeedback.ts       ← vibration + sons
    ├── ticket-render/           ← moteur de rendu des billets (section 9)
    │   ├── layout.schema.ts     ← schéma zod du layout (identique au backend §8)
    │   ├── defaultTemplate.ts   ← template par défaut intégré
    │   ├── fonts.ts             ← chargement des polices
    │   ├── renderTicket.ts      ← dessine un billet dans un canvas
    │   └── exportTicket.ts      ← PNG, PDF, partage
    ├── components/
    │   ├── ui/                  ← BaseButton, BaseInput, BaseSelect, BaseCard, BaseModal,
    │   │                           BaseBadge, BaseEmpty, BaseSpinner, ConfirmDialog, Toast
    │   ├── layout/              ← AppShell, TopBar, BottomNav, SideNav
    │   ├── tickets/             ← TicketForm, TicketListItem, TicketPreview, ShareSheet
    │   ├── scanner/             ← CameraView, ScanResultPanel, ManualEntrySheet
    │   └── templates/           ← TemplateEditor, FieldBox, FieldPropertiesPanel
    └── views/
        ├── LoginView.vue
        ├── ChangePasswordView.vue
        ├── EventsView.vue                 ← liste des événements (tous rôles)
        ├── gestionnaire/
        │   ├── EventTicketsView.vue
        │   ├── TicketCreateView.vue
        │   └── TicketDetailView.vue
        ├── agent/
        │   ├── ScanView.vue
        │   └── ScanHistoryView.vue
        └── admin/
            ├── UsersView.vue
            ├── UserFormView.vue
            ├── EventFormView.vue
            ├── EventAdminView.vue         ← onglets : Résumé, Équipe, Template, Billets, Scans
            └── TemplateEditorView.vue
```

---

## 4. Routes et navigation

### 4.1 Table des routes

| Chemin | Vue | Rôles |
|--------|-----|-------|
| `/login` | LoginView | public |
| `/mot-de-passe` | ChangePasswordView | connecté |
| `/` | redirection selon le rôle (ci-dessous) | connecté |
| `/evenements` | EventsView | tous |
| `/evenements/:eventId/billets` | EventTicketsView | GESTIONNAIRE, SUPER_ADMIN |
| `/evenements/:eventId/billets/nouveau` | TicketCreateView | GESTIONNAIRE, SUPER_ADMIN |
| `/billets/:ticketId` | TicketDetailView | GESTIONNAIRE, SUPER_ADMIN |
| `/scan` | ScanView | AGENT, SUPER_ADMIN |
| `/scan/historique` | ScanHistoryView | AGENT |
| `/admin/comptes` | UsersView | SUPER_ADMIN |
| `/admin/comptes/nouveau`, `/admin/comptes/:id` | UserFormView | SUPER_ADMIN |
| `/admin/evenements/nouveau` | EventFormView | SUPER_ADMIN |
| `/admin/evenements/:eventId` | EventAdminView | SUPER_ADMIN |
| `/admin/evenements/:eventId/classes/:categoryId/template` | TemplateEditorView | SUPER_ADMIN |

Redirection de `/` :
- `AGENT` → `/scan`
- `GESTIONNAIRE` → `/evenements` (ou directement `/evenements/:id/billets` s'il n'a qu'un événement `OUVERT`)
- `SUPER_ADMIN` → `/evenements`

### 4.2 Gardes (`router.beforeEach`)

1. Pas de token → `/login` (en gardant la route demandée en `?redirect=`).
2. `user.mustChangePassword` → `/mot-de-passe` (seule route permise).
3. Rôle non autorisé pour la route → redirection vers `/` (pas de page d'erreur).

Les rôles autorisés sont déclarés dans `meta.roles` de chaque route.

### 4.3 Barre de navigation

- **Mobile et tablette (< 1024 px)** : barre d'onglets en bas (`BottomNav`), 2 à 4 entrées max, icône + libellé.
- **≥ 1024 px** : barre latérale (`SideNav`).

| Rôle | Entrées |
|------|---------|
| AGENT | Scanner · Historique · Compte |
| GESTIONNAIRE | Événements · Compte |
| SUPER_ADMIN | Événements · Comptes · Scanner · Compte |

« Compte » = petite page / feuille avec nom, rôle, « Changer le mot de passe », « Se déconnecter ».

---

## 5. Design system

### 5.1 Couleurs (tokens Tailwind dans `tailwind.config.ts`)

Toutes les couleurs sont des **variables CSS** (canaux RGB) définies dans `src/style.css` et exposées comme tokens Tailwind. Aucune couleur Tailwind brute (`gray-*`, `indigo-*`…) dans les vues.

| Token | Usage | Valeur claire (thème de base) |
|-------|-------|-------------------------------|
| `canvas` | Fond de page | `#F7F6F3` |
| `surface` / `surface-2` | Cartes / fonds secondaires, survols | `#FFFFFF` / `#F1EFEB` |
| `line` / `line-strong` | Bordures | `#E6E3DD` / `#D3CFC7` |
| `fg` / `fg-muted` / `fg-subtle` | Texte | `#1A1917` / `#6B675F` / `#9A958B` |
| `primary` (+ `hover`, `fg`, `soft`, `ink`) | Accent : boutons principaux, onglet actif, liens | encre `#1A1917` |
| `ok` / `warn` / `danger` (+ `soft`, `ink`) | Verdicts et statuts | `#16A34A` / `#EA580C` / `#DC2626` |

- `primary-fg` = texte posé sur `primary` ; `primary-soft` = fond teinté ; `primary-ink` = accent utilisé comme texte (contraste ≥ 4,5:1 garanti).
- Mode sombre : `prefers-color-scheme` ; les variables neutres basculent dans `@media (prefers-color-scheme: dark)`. Les couleurs de verdict restent identiques.
- L'écran de scan est **toujours** sombre : la classe `.theme-dark` est posée sur `<body>` tant que la route `/scan` est affichée (les fenêtres téléportées héritent ainsi du thème sombre).
- Police d'interface : Inter (400/500/600/700). Les autres polices ne servent qu'au rendu des billets.

### 5.4 Thème d'événement (gestionnaires et agents)

- **Clair / sombre : choix de l'utilisateur.** Par défaut l'application est claire (noir et blanc). Chaque utilisateur bascule en sombre ou en clair quand il veut (bouton soleil/lune dans la barre du haut, la barre latérale et l'écran de connexion ; réglage « Thème de l'application » dans Compte). Le choix est mémorisé sur l'appareil (`billetterie.appearance`, `stores/appearance.ts`) et appliqué par `html.theme-light` / `html.theme-dark`.
- **Couleur de l'événement** (gestionnaires et agents) : `layout.theme.primary` choisie par l'admin, sinon la couleur vive dominante du fond (`theme/palette.ts`), sinon accent neutre. Elle est déclinée pour le clair et le sombre. L'administration garde l'accent neutre.

Événement en cours : AGENT → l'événement choisi pour le scan ; GESTIONNAIRE → le dernier événement ouvert (liste de ses billets, création, détail d'un billet), conservé sur les autres pages pour éviter des changements de thème brusques. À partir de la couleur, `theme/eventTheme.ts` calcule `primary`, `hover`, `fg`, `soft`, `ink` et une teinte légère du fond, pour le mode clair, le mode sombre et l'écran de scan, avec des contrastes vérifiés. Le résultat est injecté dans une balise `<style>`, mis en cache pour la session et mémorisé dans `localStorage` (`billetterie.theme`) : la valeur mémorisée est affichée immédiatement au rechargement puis recalculée, pour qu'un template modifié soit pris en compte. Il est vidé à la déconnexion.

### 5.2 Composants de base (`components/ui`)

Petits, sans dépendance externe :
- `BaseButton` : variantes `primary`, `secondary`, `danger`, `ghost` ; tailles `md`, `lg` ; état `loading` (spinner + désactivé) ; `block` (pleine largeur).
- `BaseInput` / `BaseSelect` : libellé au-dessus, message d'erreur dessous en rouge, `inputmode` et `autocomplete` corrects.
- `BaseCard`, `BaseBadge` (statuts), `BaseEmpty` (état vide avec icône + phrase + action), `BaseSpinner`.
- `BaseModal` : en **bottom sheet** sur mobile, centré sur desktop.
- `ConfirmDialog` : pour toute action irréversible (annuler un billet, désactiver un compte, supprimer un template).
- `Toast` : messages courts en haut de l'écran, 3 s.

### 5.3 Badges de statut

| Statut | Libellé | Couleur |
|--------|---------|---------|
| Événement `BROUILLON` | Brouillon | gris |
| Événement `OUVERT` | Ouvert | vert |
| Événement `CLOTURE` | Clôturé | gris foncé |
| Billet `VALIDE`, jamais scanné | Valide | accent (`primary`) |
| Billet `VALIDE`, `entryCount ≥ 1` | Entré ×N | vert |
| Billet `ANNULE` | Annulé | rouge |

---

## 6. Couche API

### 6.1 Client axios (`api/client.ts`)

- `baseURL` = `import.meta.env.VITE_API_URL` (ex. `https://api.exemple.com/api`).
- Intercepteur requête : ajoute `Authorization: Bearer <token>` si présent.
- Intercepteur réponse :
  - `401` → `authStore.logout()` puis `/login` avec toast « Session expirée, reconnectez-vous ».
  - `403 PASSWORD_CHANGE_REQUIRED` → `/mot-de-passe`.
  - Erreur réseau → toast « Pas de connexion. Réessayez. »
  - Toutes les erreurs sont normalisées en `ApiError { status, code, message, details }` (format backend §7.2).
- Timeout : 15 s.

### 6.2 Authentification (`stores/auth.ts`)

- Token et utilisateur stockés dans `localStorage` (clé `billetterie.auth`), relus au démarrage, avec `try/catch`.
- Au démarrage, si un token existe : appeler `GET /auth/me` pour rafraîchir l'utilisateur (rôle, affectations). Échec 401 → déconnexion.
- `logout()` vide le store, le `localStorage` et les caches (section 9.6).

### 6.3 Affichage des erreurs

- Erreurs de champs (`VALIDATION_ERROR` avec `details`) → sous les champs concernés.
- Autres erreurs → toast avec `message` du serveur (il est déjà en français).
- Jamais de message technique (stack, code HTTP brut) à l'utilisateur.

---

## 7. Écrans

Chaque écran gère explicitement 4 états : **chargement** (squelettes, pas de page blanche), **vide**, **erreur** (message + bouton « Réessayer »), **contenu**.

### 7.1 Connexion (`/login`)

- Logo / nom de l'app, champ email, champ mot de passe (bouton œil pour afficher), bouton « Se connecter » pleine largeur.
- `401 INVALID_CREDENTIALS` → « Email ou mot de passe incorrect ».
- `429` → « Trop de tentatives. Réessayez dans quelques minutes. »

### 7.2 Changement de mot de passe (`/mot-de-passe`)

- Obligatoire à la première connexion (texte explicatif en haut).
- Champs : mot de passe actuel, nouveau, confirmation. Indication live des règles (8 caractères, une lettre, un chiffre).
- Succès → enregistre le nouveau token → redirection `/`.

### 7.3 Événements (`/evenements`)

- Liste de cartes : nom, date, lieu, badge de statut. Pour un GESTIONNAIRE : « 12 billets créés ».
- Tri : `OUVERT` d'abord, puis par date.
- Clic sur une carte :
  - GESTIONNAIRE → `/evenements/:id/billets`
  - SUPER_ADMIN → `/admin/evenements/:id`
  - AGENT → choisit l'événement pour le scan et va sur `/scan`
- SUPER_ADMIN : bouton flottant « + Événement ».
- État vide (non admin) : « Vous n'êtes affecté à aucun événement. Contactez l'administrateur. »

### 7.4 Gestionnaire — Billets d'un événement (`/evenements/:eventId/billets`)

- En-tête : nom de l'événement, badge statut, compteur « 42 billets ».
- **Bouton principal flottant « + Nouveau billet »** (masqué si l'événement n'est pas `OUVERT`, avec une bannière explicative à la place).
- Barre de recherche (nom, prénom, téléphone, référence), avec debounce 300 ms.
- Filtres en puces : Tous · Valides · Entrés · Pas encore entrés · Annulés.
- Liste (`TicketListItem`) : **NOM** Prénom, téléphone formaté, référence en petit, badge de statut, « Dernier scan : sam. 21:14 » si scanné.
- Défilement infini (pages de 20).

### 7.5 Gestionnaire — Nouveau billet (`/evenements/:eventId/billets/nouveau`)

Objectif : **moins de 20 secondes** par billet.

- Champs : Nom, Prénom, Téléphone. Mention sous le titre : « Écrivez le nom et le prénom **exactement comme sur la pièce d'identité**. »
- `autocomplete="off"`, `autocapitalize="words"` pour nom/prénom ; `inputmode="tel"` pour le téléphone, avec aperçu du format international sous le champ (`+237 6 90 00 00 00`).
- Bouton « Créer le billet » pleine largeur, en bas, collé au-dessus du clavier.
- `409 DUPLICATE_TICKET` → `ConfirmDialog` : « Un billet existe déjà pour cette personne (réf. BLT-…). Créer quand même ? » → renvoie avec `force: true`.
- Succès → `/billets/:id?nouveau=1` (écran de détail, qui ouvre directement la feuille de partage).
- Après partage, bouton « + Billet suivant » qui revient au formulaire vide.

### 7.5 bis Classes de billets

- **Admin** : l'onglet **« Classes de billets »** de la fiche événement liste les classes (nom, prix, 1 ou 2 personnes, nombre de billets, aperçu du billet) avec « Ajouter une classe », modifier, supprimer (désactivé si la classe a des billets ou est la dernière) et « Créer / Modifier le template ». L'éditeur s'ouvre sur `/admin/evenements/:eventId/classes/:categoryId/template`. La checklist « Préparer l'événement » signale les classes sans visuel. Le Résumé affiche la recette et un tableau par classe.
- **Gestionnaire** : à la création, choix de la classe (cartes avec le prix) quand l'événement en a plusieurs ; pour une classe couple, bloc « Deuxième personne » (nom, prénom obligatoires). Le formulaire nom / prénom / téléphone ne change pas. La liste montre la classe et la deuxième personne, avec un filtre par classe.
- **Agent** : les templates de toutes les classes sont préchargés ; le résultat affiche la classe et, pour un couple, les deux noms en grand, avec le rappel de vérifier les deux pièces d'identité.
- **Couleur de l'application** : celle du template de la première classe qui en a un.
- **Template par défaut** : affiche aussi la classe et la deuxième personne d'un billet couple.

### 7.6 Gestionnaire — Détail d'un billet (`/billets/:ticketId`)

- **Aperçu du billet** rendu avec le template (section 9), à la largeur de l'écran, cliquable pour l'agrandir.
- Si `status = ANNULE` : bandeau rouge « Billet annulé le … — motif : … » ; l'aperçu est grisé avec un filigrane « ANNULÉ » et **les boutons de partage sont masqués**.
- Informations : nom, prénom, téléphone, référence, créé le / par.
- Bloc « Scans » : nombre de scans, nombre d'entrées, dernier scan (date, heure, porte, résultat). Lien « Voir l'historique » → liste simple des scans (`GET /tickets/:id/scans`).
- Actions :
  - **« Partager »** (principal) → `ShareSheet` (section 9.5).
  - « Télécharger l'image » · « Télécharger le PDF ».
  - « Annuler le billet » (rouge, en bas) → `ConfirmDialog` avec champ motif obligatoire.
- « Modifier les informations » (GESTIONNAIRE créateur et SUPER_ADMIN ; masqué si billet annulé ou événement clôturé) → même formulaire que la création, prérempli. Après modification du nom, bannière : « Le billet a changé : renvoyez-le à la personne » + bouton « Partager ». Le QR reste le même.
- SUPER_ADMIN, en plus : « Regénérer le QR » (avec avertissement : « L'ancien billet ne sera plus valable. Il faudra renvoyer le nouveau. »).

### 7.7 Agent — Scanner (`/scan`)

Voir section 8, qui décrit cet écran en détail.

### 7.8 Agent — Historique (`/scan/historique`)

- Compteurs du jour : acceptés / refusés.
- Liste des 50 derniers scans de l'agent (`GET /events/:id/scans/mine`) : heure, nom (ou « Billet inconnu »), pastille couleur du verdict, décision.

### 7.9 Admin — Comptes (`/admin/comptes`)

- Liste : nom, email, badge rôle, actif/inactif. Recherche + filtre par rôle.
- Formulaire (création / modification) : email, prénom, nom, rôle (boutons segmentés : Gestionnaire · Agent · Super admin), mot de passe temporaire (bouton « Générer » qui crée 10 caractères lisibles, avec bouton « Copier »), événements affectés (cases à cocher).
- Actions sur un compte existant : « Réinitialiser le mot de passe », « Désactiver / Réactiver » (avec confirmation).
- Après création : écran récapitulatif avec email + mot de passe temporaire et bouton « Copier les identifiants » (texte prêt à envoyer). Le mot de passe n'est plus jamais affiché ensuite.

### 7.10 Admin — Événement (`/admin/evenements/:eventId`)

Onglets (défilables horizontalement sur mobile) :

| Onglet | Contenu |
|--------|---------|
| **Résumé** | Infos de l'événement, badge statut, bouton de changement de statut (« Ouvrir », « Clôturer », « Rouvrir », avec confirmation), bouton « Modifier ». Statistiques (`/stats`) en tuiles : billets valides, annulés, personnes venues, scans suspects, inconnus. Tableaux courts : billets par gestionnaire, scans par agent. |
| **Équipe** | Comptes affectés, regroupés par rôle. Bouton « Affecter » → liste de comptes actifs avec cases à cocher. Bouton « Retirer » par ligne (confirmation). |
| **Template** | Aperçu du billet avec des données d'exemple. Boutons « Modifier le template » → éditeur ; « Supprimer le template » (revient au template par défaut). Sans template : « Template par défaut utilisé » + « Créer un template ». |
| **Billets** | Même liste que 7.4 mais tous gestionnaires confondus, avec filtre par créateur. |
| **Scans** | Journal (`/events/:id/scans`) avec filtres résultat / décision / agent. Les lignes `DOUBLON_SUSPECT` et `INCONNU` sont mises en évidence. |

Formulaire d'événement (`EventFormView`) : nom, lieu, date et heure de début, fin (optionnelle), « Fenêtre anti-doublon » (minutes, défaut 3, avec explication), « Nombre max d'entrées par billet » (vide = illimité).

### 7.11 Admin — Éditeur de template

Voir section 10.

---

## 8. Écran de scan (le plus important)

### 8.1 Préparation

- Si aucun événement n'est choisi dans `stores/scanner.ts` :
  - un seul événement affecté et `OUVERT` → sélection automatique ;
  - sinon → liste des événements `OUVERT` affectés à choisir.
- Champ optionnel « Porte » (texte court, ex. « A »), mémorisé dans `localStorage`.
- L'événement choisi et la porte sont rappelés en haut de l'écran, avec un bouton pour changer.
- Dès qu'un événement est choisi, **précharger** son template (image de fond + layout) et les polices, pour que l'affichage du billet au scan soit immédiat.

### 8.2 Disposition de l'écran

La caméra **n'est pas** en plein écran. Écran en colonne, de haut en bas (mobile) :

```
┌──────────────────────────────┐
│ Soirée X · Porte A    [⇄] 🔊 │  ← en-tête compact
├──────────────────────────────┤
│   ┌──────────────────────┐   │
│   │                      │   │
│   │   CARRÉ CAMÉRA       │   │  ← carré, ~70 % de la largeur
│   │   (cadre de visée)   │   │     (min 240 px, max 360 px)
│   │                      │   │
│   └──────────────────────┘   │
│  [🔦]   [ Saisir la réf. ]   │
├──────────────────────────────┤
│                              │
│  ZONE RÉSULTAT               │  ← vide au repos :
│  (billet + verdict + boutons)│     « Présentez un QR code »
│                              │
└──────────────────────────────┘
```

Sur écran large (≥ 768 px) : caméra à gauche, zone résultat à droite.

### 8.3 Caméra

- `QrcodeStream` de `vue-qrcode-reader` dans un conteneur **carré** (`aspect-ratio: 1`, `object-fit: cover`), coins arrondis, caméra arrière (`constraints: { facingMode: 'environment' }`), format `qr_code` uniquement.
- Cadre de visée dessiné au centre du carré.
- Pendant l'affichage d'un résultat, le carré est en pause (image figée, légèrement assombrie) : pas de nouveau scan tant que l'agent n'a pas tranché.
- Bouton lampe torche si l'appareil le permet (`torch` de `QrcodeStream`).
- Bouton « Saisir la référence » → `ManualEntrySheet` (champ référence `BLT-XXXX-XXXX`, majuscules automatiques, tirets facultatifs) → `POST /scans/by-reference`.
- **Wake Lock** (`navigator.wakeLock.request('screen')`) actif tant que l'écran de scan est ouvert ; réacquis au retour sur l'onglet (`visibilitychange`). Ignorer silencieusement si non supporté.

Erreurs caméra (événement `error` de `QrcodeStream`) → message clair à la place de la vidéo :

| Erreur | Message |
|--------|---------|
| `NotAllowedError` | « L'accès à la caméra est refusé. Autorisez-le dans les réglages du navigateur, puis rechargez la page. » |
| `NotFoundError` | « Aucune caméra trouvée sur cet appareil. » + bouton « Saisir la référence » |
| `NotReadableError` | « La caméra est utilisée par une autre application. Fermez-la et réessayez. » |
| `InsecureContextError` | « La caméra nécessite une connexion sécurisée (https). » |
| autre | « Impossible d'ouvrir la caméra. » + « Réessayer » |

### 8.4 Cycle d'un scan

```
CAMÉRA ACTIVE
   │ QR détecté
   ▼
1. Ignorer si même contenu détecté il y a moins de 3 s (anti-rebond local)
2. Mettre la caméra en pause, spinner dans la zone résultat
3. POST /api/scans { eventId, rawToken, gate }
   ▼
RÉSULTAT AFFICHÉ dans la zone résultat (ScanResultPanel)
   │
   ├─ allowedDecisions = ["REFUSE"] seulement (rejet automatique déjà enregistré)
   │     → bouton unique « Scanner le suivant »
   │
   └─ ACCEPTE possible
         → boutons « Refuser » et « Laisser entrer »
         → POST /api/scans/:id/decision
         → confirmation brève (« Entrée validée ✓ » 1 s)
   ▼
ZONE RÉSULTAT VIDÉE, CAMÉRA RÉACTIVÉE
```

- Erreur réseau pendant le scan → zone résultat grise « Pas de connexion — le billet n'a pas été vérifié » + « Réessayer » (renvoie la même requête) + « Annuler ». **Ne jamais afficher de verdict vert sans réponse du serveur.**
- `409 SCAN_EXPIRED` à la décision → « Trop de temps écoulé, rescannez le billet. »

### 8.5 Zone résultat (`ScanResultPanel`)

Encadrée d'une **bordure épaisse (6 px) de la couleur du `verdict`** (`ok`, `warn`, `danger`), de haut en bas :

1. **Bandeau de verdict** pleine largeur, fond de la couleur du verdict, texte blanc : icône (✓ / ⚠ / ✕) + titre court « PREMIÈRE ENTRÉE », « RÉ-ENTRÉE », « FRAUDE PROBABLE », « REFUSÉ ».
2. **Le billet, tel qu'il a été généré** : rendu avec `renderTicket` (section 9) et le template de l'événement, à partir de `ticket` (nom, prénom, référence), de l'événement choisi et du `rawToken` lu (pour le QR). Affiché à la largeur de la zone, touchable pour l'agrandir.
   - En saisie manuelle de la référence, pas de `rawToken` : la zone QR du billet affiche « Saisie manuelle » à la place du QR.
   - Pendant le rendu (quelques dizaines de ms), afficher déjà les infos texte ci-dessous ; le billet apparaît dès qu'il est prêt.
   - `INCONNU` / `AUTRE_EVENEMENT` : pas de billet (`ticket = null`), seulement le message.
3. **Infos en texte, toujours visibles** (le billet peut être petit sur l'écran) : **NOM** en majuscules (~32 px) puis Prénom, et la référence.
4. **Scans** quand `history` existe :
   - « Scanné **N** fois · Entré **M** fois »
   - « Dernier scan : **sam. 20 déc. à 21:14** · porte B · Awa N. · accepté »
   - Si jamais scanné : « Jamais scanné ».
5. Le `message` du serveur.
6. Rappel pour VERT et ORANGE : « Vérifiez la pièce d'identité : nom **et** visage. »
7. Boutons collés en bas de l'écran (toujours atteignables au pouce sans défiler), hauteur ≥ 64 px, côte à côte :
   - « Refuser » (fond rouge, texte blanc)
   - « Laisser entrer » (fond vert, texte blanc)
   - Si `noteRequiredForAccept` : « Laisser entrer » ouvre d'abord un champ « Pourquoi ? » obligatoire (≥ 5 caractères).
   - « Refuser » propose des motifs rapides en puces (optionnels) : « Identité différente », « Pas de pièce d'identité », « Autre » → envoyés en `note`.

Retours sensoriels (`useFeedback`), à chaque verdict :

| verdict | Vibration (`navigator.vibrate`) | Son |
|---------|-------------------------------|-----|
| GREEN | 80 ms | `bip-ok.mp3` |
| ORANGE | 80, 80, 80 ms | `bip-warn.mp3` |
| RED | 400 ms | `bip-error.mp3` |

Bouton « son activé / coupé » dans l'en-tête du scanner (préférence en `localStorage`). Les sons sont préchargés au premier toucher sur l'écran (contrainte des navigateurs mobiles).

---

## 9. Rendu des billets avec template

### 9.1 Principe

Le billet n'est **pas** généré par le serveur. Le frontend :
1. récupère le **template** de l'événement (image de fond + `layout`, backend §7.6 et §8) ;
2. récupère les **données du billet** (backend §7.7, dont `qrPayload`) ;
3. **dessine** le billet dans un `<canvas>` à la taille réelle de l'image de fond ;
4. l'exporte en **PNG** (pour WhatsApp) et/ou **PDF**.

Le même moteur sert à l'aperçu, au téléchargement, au partage et à l'éditeur de template. Ainsi, ce que voit l'admin dans l'éditeur est exactement ce que reçoit le client.

### 9.2 Comment l'admin crée un template (flux à suivre)

Le template est mis en avant dans la liste des événements (« Billet par défaut — ajoutez votre visuel »), la carte **« Préparer l'événement »** de la fiche admin (template en premier) et l'onglet **« Template du billet »**. Le parcours tient en trois étapes :

1. **Importer une image de fond** décorée, **sans texte** (PNG ou JPEG, 5 Mo max., petit côté ≥ 300 px et grand côté ≥ 600 px, 4000 px max., 1080 px conseillé sur le grand côté), par glisser-déposer ou bouton.
2. **Dessiner les zones** (§10) : choisir un élément (Nom de l'événement, Nom et prénoms, 2e personne (classes couple), Classe, Prix, Téléphone, Code du billet, QR code, Date, Heure, Lieu, Texte libre ; Nom et Prénom séparés ne sont proposés que s'ils sont déjà sur le billet) puis tracer sa zone sur l'image à la souris ou au doigt. Régler pour chaque zone la taille du texte, la police, le gras, les majuscules, l'alignement et la couleur. Vérifier les couleurs de l'application dans l'onglet « Couleurs de l'app ».
3. **Enregistrer** → `PUT /events/:id/template` (impossible tant que la zone du QR code n'est pas placée).

Tant qu'un événement n'a pas de template, le **template par défaut** (9.4) est utilisé : l'app fonctionne donc dès le premier jour, même sans visuel.

### 9.3 Algorithme de rendu (`renderTicket.ts`)

Signature :
```ts
renderTicket(canvas: HTMLCanvasElement, template: TemplateData, data: TicketRenderData): Promise<void>
```
où `TicketRenderData = { firstName, lastName, phone?, reference, qrPayload: string | null, eventName, eventStartsAt, eventLocation, cancelled }` (`phone` absent au scan : la zone reste vide). `qrPayload = null` (saisie manuelle au scan) → la zone QR est remplie de `lightColor` avec le texte « Saisie manuelle » centré.

Étapes, dans cet ordre :
1. Valider `template.layout` avec `layout.schema.ts`. Invalide → erreur explicite (« Template invalide ») et **retomber sur le template par défaut**.
2. `canvas.width = template.width`, `canvas.height = template.height`.
3. Attendre le chargement des polices utilisées : `await document.fonts.load('<weight> <size>px "<family>"')` pour chaque couple utilisé.
4. Dessiner l'image de fond à `(0, 0, width, height)`.
5. Pour chaque champ texte, dans l'ordre du tableau :
   - valeur = selon `key` (backend §8.1) ; `uppercase` → `toLocaleUpperCase('fr-FR')` ;
   - **ajustement** : partir de `fontSize`, réduire de 1 px tant que `measureText(texte).width > width` et `taille > minFontSize` ; si encore trop large à `minFontSize`, couper le texte et ajouter « … » ;
   - alignement horizontal selon `align` (`x`, `x + width/2`, `x + width`) ; vertical centré dans la boîte (`textBaseline = 'middle'`, `y + height/2`) ;
   - couleur `color`.
6. Champ `qr` :
   - remplir un carré `lightColor` de `(x, y, size, size)` (zone de silence garantie) ;
   - générer le QR avec `qrcode` (`errorCorrectionLevel: 'M'`, `margin: 0`, couleurs du layout) dans un canvas hors écran de `size - 2*margin` px ;
   - le dessiner à `(x + margin, y + margin)` **sans lissage** (`imageSmoothingEnabled = false`).
7. Si `cancelled` : voile blanc à 60 % + texte « ANNULÉ » rouge en diagonale au centre.

Tests unitaires (vitest + canvas de jsdom ou `node-canvas`) : ajustement de taille de police, troncature, alignements, rejet de layout invalide, présence d'un seul QR.

### 9.4 Template par défaut (`defaultTemplate.ts`)

Généré **par code** (pas d'image à importer) : canvas 1080 × 1600 px, fond blanc, bandeau encre (`#1A1917`) avec un filet orange en haut, ligne de découpe en pointillés au-dessus de la mention du bas avec le nom de l'événement, date et lieu, puis NOM / Prénom centrés, QR de 640 px centré, référence dessous, et la mention « Billet nominatif — pièce d'identité obligatoire à chaque entrée » en bas. Il est exprimé avec le même format `layout` (+ un fond dessiné par code) pour passer par le même moteur.

### 9.5 Export et partage (`exportTicket.ts` + `ShareSheet`)

| Action | Implémentation |
|--------|----------------|
| Image PNG | `canvas.toBlob('image/png')` → fichier `billet-<NOM>-<reference>.png` |
| PDF | `jspdf` : une page aux **proportions de l'image** (largeur 100 mm, hauteur proportionnelle), image PNG en pleine page. Fichier `billet-<NOM>-<reference>.pdf` |
| **Partager** | Si `navigator.canShare({ files: [png] })` → `navigator.share({ files: [png], title: 'Votre billet', text: '<message>' })` : ouvre le menu natif (WhatsApp, SMS, email…). Sinon → téléchargement du PNG + bouton « Copier le message ». |

Message proposé (modifiable avant partage, mémorisé) :
> Bonjour <Prénom>, voici votre billet pour <Événement> le <date>. Présentez ce QR code **et votre pièce d'identité** à l'entrée.

Lien « Ouvrir WhatsApp » optionnel : `https://wa.me/<téléphone sans +>?text=<message encodé>` (ouvre la conversation avec le texte ; l'image doit alors être jointe à la main). À afficher seulement en solution de repli quand le partage de fichier n'est pas supporté.

Les noms de fichiers sont nettoyés (sans accents ni caractères spéciaux).

### 9.6 Cache

- Image de fond : récupérée via axios (`responseType: 'blob'`, avec le token), transformée en `ImageBitmap`, mise en cache **en mémoire** par clé `eventId + version + updatedAt` ; la même valeur est passée dans l'URL (`?v=`) pour qu'un nouveau visuel ne soit jamais masqué par le cache HTTP. Le serveur gère l'`ETag` (backend §7.6).
- Polices : chargées une fois.
- Le cache est vidé à la déconnexion.

---

## 10. Éditeur de template (SUPER_ADMIN)

Utilisable sur ordinateur **et** sur tablette ; sur téléphone, il doit fonctionner mais peut être moins confortable (message : « Plus confortable sur un grand écran »).

### 10.1 Disposition

- **Sans fond** (aucun template, aucune image) : écran d'accueil réduit à une grande zone de dépôt d'image et une phrase d'explication.
- **Avancement** : « Image de fond · Zone du QR code · Nom du client ».
- **Palette d'éléments** au-dessus de l'image (défilante sur mobile) ; un élément déjà placé est coché, et un clic dessus le sélectionne.
- **Zone centrale** : le billet rendu **en direct** (`drawTicketUnchecked` avec des données d'exemple), sur un fond en damier, sans dépasser la hauteur de la fenêtre (facteur `scale = largeurAffichée / template.width`). Les zones sont dessinées par-dessus (`FieldBox`), en blanc/noir/orange fixes pour rester visibles sur n'importe quel fond ; bouton « Masquer les cadres ». Sur un petit affichage, seule l'étiquette de la zone sélectionnée est visible.
- **Panneau latéral** (sous l'image en dessous de 1024 px), deux onglets : **Zone** (réglages de la zone sélectionnée + nom d'exemple) et **Couleurs de l'app** (couleur Auto / nuancier du fond / couleur libre, maquette de l'écran gestionnaire en clair ou en sombre).
- **Actions** : « Changer le fond », « Enregistrer ».

### 10.2 Interactions

- **Créer une zone** : choisir un élément, puis tracer un rectangle sur l'image (Pointer Events, souris et doigt). Un simple clic pose une zone de taille par défaut. Le QR est toujours **carré** et au moins `max(200 px, 20 % du petit côté)`.
- À la création d'une zone de texte : taille de police ≈ 62 % de la hauteur, couleur **blanche si le fond sous la zone est sombre, noire sinon** (luminance moyenne sur une vignette du fond).
- Déplacer / redimensionner les zones existantes (poignée orange ≥ 24 px) ; elles ne sortent pas de l'image. Coordonnées en **pixels de l'image**, arrondies à l'entier.
- Réglages d'une zone de texte : **libellé au-dessus**, facultatif et désactivé à la création de la zone (une fois coché, texte proposé : Nom et prénoms, Téléphone, Code du billet, Date, Heure, Lieu ; modifiable), taille du texte (curseur + nombre ; `minFontSize` calculée automatiquement à 50 %), police (4 polices autorisées), gras, majuscules, alignement, couleur (pipette, blanc, noir, couleurs du fond), texte pour `customText`. Pour le QR : couleurs foncée/claire.
- Clavier : flèches = 1 px (10 px avec Maj), Suppr = effacer la zone sélectionnée, Échap = annuler le tracé.
- Validation en direct : messages listés sous le panneau, « Enregistrer » désactivé tant qu'il y en a (zone QR absente, zone hors image…). Avertissement non bloquant si le contraste du QR est faible.
- Changer le fond conserve les zones et les met à l'échelle. Quitter avec des modifications non enregistrées → confirmation.

### 10.3 Enregistrement

`PUT /events/:id/template` en `multipart/form-data` : `layout` (JSON stringifié) + `background` (seulement si l'image a été changée). Erreurs du serveur affichées telles quelles.

Avant l'envoi, vérifier côté client : type PNG/JPEG, ≤ 5 Mo, dimensions selon la règle du backend §7.6 (petit côté ≥ 300 px, grand côté entre 600 et 4000 px, lues avec `createImageBitmap`). Si l'image est trop grande, proposer de la **réduire automatiquement** à 2000 px de large (canvas → PNG) en recalculant les coordonnées existantes.

---

## 11. Accessibilité et confort

- Contraste texte/fond ≥ 4,5:1 (sauf texte sur l'image du billet, qui dépend du template).
- Tous les boutons icônes ont un `aria-label`.
- Focus visible au clavier.
- Les verdicts ne reposent pas **que** sur la couleur : icône + titre écrit.
- `lang="fr"` sur `<html>`.
- Formulaires : touche « Entrée » du clavier mobile valide le formulaire (`enterkeyhint`).

---

## 12. Configuration (`.env`)

```
VITE_API_URL=http://localhost:3000/api
VITE_APP_NAME=Billetterie
VITE_APP_TIMEZONE=Africa/Douala
```

---

## 13. Déploiement (Vercel)

En-têtes de sécurité (`vercel.json`) : `Content-Security-Policy` (`default-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'`, `connect-src 'self' https:`, images `data:`/`blob:`, `frame-ancestors 'none'`…), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Strict-Transport-Security`, `Permissions-Policy: camera=(self)`. Le moteur WebAssembly du lecteur QR (`zxing-wasm`) est servi par l'application (`setZXingModuleOverrides`), jamais par un CDN tiers.


- Framework preset : Vite. Build : `npm run build`, sortie `dist`.
- `vercel.json` : réécriture de toutes les routes vers `index.html` (SPA) :
  ```json
  { "rewrites": [ { "source": "/(.*)", "destination": "/index.html" } ] }
  ```
- HTTPS fourni par Vercel : requis pour la caméra, le Wake Lock et le partage de fichiers.
- `VITE_API_URL` défini dans les variables d'environnement Vercel (production et preview). L'origine Vercel doit figurer dans `CORS_ORIGIN` du backend.
- En-tête `Permissions-Policy: camera=(self)` via `vercel.json` (`headers`).

---

## 14. Scripts npm attendus

```json
{
  "dev": "vite",
  "build": "vue-tsc --noEmit && vite build",
  "preview": "vite preview",
  "lint": "eslint .",
  "format": "prettier --write .",
  "test": "vitest run"
}
```

Pour tester la caméra d'un téléphone en local : `vite --host` + HTTPS local (`@vitejs/plugin-basic-ssl`, en dépendance de dev uniquement), ou tester directement sur un déploiement preview Vercel.

---

## 15. Ordre d'implémentation

Prérequis : backend jusqu'à l'étape 7 (scans) au minimum.

| Étape | Contenu | Terminé quand |
|-------|---------|---------------|
| 1 | Squelette Vite + Vue + TS + Tailwind + Router + Pinia, tokens de couleur, composants `ui/`, `AppShell` responsive | Navigation vide fonctionnelle de 360 px à 1440 px |
| 2 | Client API, store auth, login, changement de mot de passe, gardes de routes | Connexion des 3 rôles, redirections correctes |
| 3 | Liste des événements (tous rôles) | Chaque rôle voit ses événements |
| 4 | Gestionnaire : liste, création, détail, annulation de billets (aperçu simple sans template) | Création d'un billet en < 20 s sur téléphone |
| 5 | Moteur de rendu + template par défaut + export PNG/PDF + partage | Billet partagé sur WhatsApp depuis un téléphone, QR scannable |
| 6 | Agent : choix d'événement, préchargement du template, scanner caméra (carré), zone résultat avec le billet rendu, décision, saisie manuelle, historique, wake lock, sons/vibrations | Parcours complet testé sur un vrai téléphone Android **et** iPhone |
| 7 | Admin : comptes, événements, affectations, stats, journal des scans | Tous les écrans admin fonctionnels |
| 8 | Éditeur de template + rendu avec template importé | Un template importé produit un billet dont le QR se scanne |
| 9 | Passe accessibilité, états vides/erreurs, `README.md` du frontend | Checklist section 11 vérifiée |

---

## 16. Hors périmètre v1

- Mode hors-ligne / PWA installable.
- Plusieurs templates par événement.
- Envoi automatique des billets (SMS / WhatsApp Business Platform, payant par message) : piste v2.
- Internationalisation (l'app est en français uniquement).

---

## 17. Questions ouvertes

1. **Logo / nom de l'application** : pas encore disponible. En attendant, afficher le nom `VITE_APP_NAME` en texte (police Montserrat 700) à la place du logo, dans un composant `AppLogo` unique pour pouvoir le remplacer facilement.
2. **Message de partage** : le texte proposé en 9.5 convient-il ?
