# Billetterie — Conception du backend

> **Document de référence pour les agents IA qui codent ce projet.**
> Suivez-le à la lettre. Si un point manque ou semble contradictoire, **ne l'inventez pas** : arrêtez-vous et signalez-le dans votre compte rendu (section « Questions ouvertes »).
> Le frontend est décrit dans [CONCEPTION_FRONTEND.md](CONCEPTION_FRONTEND.md). Les deux documents partagent le **format de template** (section 8), qui doit rester identique des deux côtés.
> Version 2.6 — 2026-12-17 (classes de billets avec prix et template, billet couple : R1, §5.1 bis, §5.2 bis, §7.6, §7.7, §8.1 ; avant : `phone`, `label`, `theme.primary`, révocation des sessions §11)

---

## 1. Contexte et objectif

Application de billetterie nominative pour des événements. Elle sert à deux choses :

1. **Générer des billets** : un billet = une personne (nom, prénom, téléphone) = un QR code unique. Le visuel du billet est produit par le frontend à partir d'un **template** propre à chaque événement.
2. **Contrôler l'entrée le jour J** : l'agent scanne le QR avec la caméra du téléphone, l'app affiche le titulaire et son historique de scans, l'agent vérifie la pièce d'identité (nom + visage) puis valide ou refuse l'entrée.

### Règles métier fondamentales (décidées, non négociables)

| # | Règle |
|---|-------|
| R1 | **Un billet = un QR nominatif.** Par défaut une personne ; une classe à **2 places** (billet couple) porte deux noms sur un seul QR, et l'agent vérifie les deux pièces d'identité (§5.6). |
| R2 | Le billet ne contient que **nom, prénom, téléphone**. Aucune photo, aucune pièce d'identité stockée. |
| R3 | La vérification d'identité est faite **par l'agent**, en comparant la pièce d'identité présentée (nom + photo) avec le nom affiché au scan. Le système n'automatise pas cette comparaison. |
| R4 | **On scanne à chaque entrée. On ne scanne jamais à la sortie.** |
| R5 | Le système **ne sait donc pas** si une personne est dedans ou dehors. Un billet déjà entré **n'est pas bloqué** : la ré-entrée est autorisée, mais signalée à l'agent (alerte orange) avec le **nombre de scans** et le **dernier scan**. |
| R6 | Deux scans du même billet très rapprochés (fenêtre configurable, défaut 3 min) = **fraude probable** (QR partagé) → alerte rouge. |
| R7 | On garde un **journal de chaque scan** (accepté ou refusé). On ne stocke jamais un simple booléen « présent ». |
| R8 | Le QR contient **uniquement un jeton aléatoire opaque**, jamais de données personnelles. L'authenticité est vérifiée par recherche en base. |
| R9 | Les gestionnaires et les agents sont **affectés à des événements**. Ils n'ont accès qu'aux événements auxquels ils sont affectés. |

---

## 2. Rôles et permissions

Trois rôles.

| Rôle | Qui | En résumé |
|------|-----|-----------|
| `SUPER_ADMIN` | Le propriétaire | Tout. Gère les comptes, les événements, les affectations, les templates. |
| `GESTIONNAIRE` | Personne qui vend / distribue des billets | Sur ses événements affectés : crée des billets, voit, modifie et annule **les billets qu'il a créés**, télécharge leur visuel. **Ne scanne pas.** |
| `AGENT` | Personne à l'entrée | Sur ses événements affectés : **scanne uniquement**. Ne voit pas la liste des billets. Lit le template (pour afficher le billet scanné). |

Matrice détaillée (« affecté » = l'utilisateur a une affectation sur l'événement concerné) :

| Action | SUPER_ADMIN | GESTIONNAIRE | AGENT |
|--------|:-:|:-:|:-:|
| Se connecter, changer son mot de passe | ✅ | ✅ | ✅ |
| Gérer les comptes (créer, modifier, désactiver, réinitialiser le mot de passe) | ✅ | ❌ | ❌ |
| Créer / modifier / changer le statut d'un événement | ✅ | ❌ | ❌ |
| Affecter / désaffecter des utilisateurs à un événement | ✅ | ❌ | ❌ |
| Créer / modifier le template d'un événement | ✅ | ❌ | ❌ |
| Lister / voir les événements | ✅ tous | ✅ affectés | ✅ affectés |
| Lire le template d'un événement | ✅ | ✅ affecté | ✅ affecté |
| Créer un billet | ✅ | ✅ affecté, événement `OUVERT` | ❌ |
| Lister / voir des billets | ✅ tous | ✅ ceux qu'il a créés, sur événement affecté | ❌ |
| Annuler un billet | ✅ | ✅ ceux qu'il a créés, sur événement affecté | ❌ |
| Modifier nom/prénom/téléphone d'un billet | ✅ | ✅ ceux qu'il a créés, sur événement affecté non clôturé | ❌ |
| Regénérer le QR d'un billet | ✅ | ❌ | ❌ |
| Scanner un QR et valider/refuser une entrée | ✅ | ❌ | ✅ affecté, événement `OUVERT` |
| Journal des scans / statistiques d'un événement | ✅ | ❌ | ❌ |

Règles transverses :
- Toute vérification de permission est faite **côté serveur**. Le front ne fait que masquer des boutons.
- L'affectation est vérifiée **à chaque requête** : si le super admin retire un gestionnaire d'un événement, celui-ci perd immédiatement l'accès à cet événement et à ses billets (les billets restent en base, intacts).
- Accès refusé à une ressource d'un événement non affecté ou d'un billet d'un autre gestionnaire → **`404 NOT_FOUND`** (pas 403), pour ne pas révéler son existence. Action interdite pour le rôle lui-même (ex. AGENT qui crée un billet) → `403 FORBIDDEN`.
- Un `SUPER_ADMIN` n'a pas besoin d'affectation.

---

## 3. Stack technique

| Élément | Choix | Remarque |
|---------|-------|----------|
| Runtime | Node.js **22 LTS** | |
| Langage | **TypeScript** (strict) | Compilé avec `tsc`, exécuté en dev avec `tsx`. |
| Framework HTTP | **Express 4** | |
| Base de données | **PostgreSQL 16** | |
| ORM / migrations | **Prisma** | Migrations générées par `prisma migrate dev` et versionnées. |
| Validation | **zod** | Toute entrée (body, params, query) est validée par un schéma zod. |
| Mots de passe | **argon2** (`argon2id`) | |
| Authentification | **JWT** (`jsonwebtoken`), access token seul | Durée : 12 h (configurable). Pas de refresh token en v1. |
| Téléphone | **libphonenumber-js** | Normalisation E.164, pays par défaut configurable (`CM`). |
| Upload | **multer** (stockage mémoire) | Uniquement pour l'image de fond des templates. |
| Dimensions d'image | **image-size** | Lire largeur/hauteur de l'image de fond. |
| Sécurité HTTP | `helmet`, `cors`, `express-rate-limit` | |
| Logs | **pino** + `pino-http` | |
| Tests | **vitest** + **supertest** | Base de test PostgreSQL dédiée. |
| Lint/format | ESLint + Prettier | |

Le backend **ne génère ni image ni PDF de billet** : c'est le rôle du frontend (voir CONCEPTION_FRONTEND.md). Le backend fournit les données, le jeton QR et le template.

Ne pas ajouter d'autre dépendance majeure (autre ORM, autre framework, Redis, stockage objet…) sans que ce document soit mis à jour.

---

## 4. Arborescence du projet

```
BILLETTERIE/
├── docs/
│   ├── CONCEPTION_BACKEND.md      ← ce document
│   └── CONCEPTION_FRONTEND.md
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── .env.example
│   ├── docker-compose.yml         ← PostgreSQL de dev
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.ts                ← crée le super admin depuis les variables d'env
│   ├── src/
│   │   ├── server.ts              ← démarre le serveur HTTP
│   │   ├── app.ts                 ← construit l'app Express (exportée pour les tests)
│   │   ├── config/env.ts          ← lecture + validation zod des variables d'env
│   │   ├── lib/
│   │   │   ├── prisma.ts          ← client Prisma unique
│   │   │   ├── errors.ts          ← classe AppError + codes d'erreur
│   │   │   ├── phone.ts           ← normalisation téléphone
│   │   │   ├── token.ts           ← génération du jeton QR et de la référence
│   │   │   ├── access.ts          ← helpers d'accès (assertEventAccess, assertTicketAccess…)
│   │   │   └── logger.ts
│   │   ├── middlewares/
│   │   │   ├── authenticate.ts    ← vérifie le JWT, recharge l'utilisateur
│   │   │   ├── requireRole.ts
│   │   │   ├── validate.ts        ← applique un schéma zod
│   │   │   └── errorHandler.ts
│   │   └── modules/
│   │       ├── auth/
│   │       ├── users/
│   │       ├── events/            ← + assignments
│   │       ├── templates/         ← + layout.schema.ts (section 8)
│   │       ├── tickets/
│   │       └── scans/
│   └── tests/
│       ├── helpers/               ← reset DB, fabriques d'utilisateurs/événements, login
│       └── *.test.ts
└── frontend/                      ← voir CONCEPTION_FRONTEND.md
```

Chaque module suit le même découpage :
- `*.routes.ts` : déclaration des routes + middlewares (auth, rôle, validation) ;
- `*.controller.ts` : lit la requête, appelle le service, formate la réponse. **Aucune logique métier.**
- `*.service.ts` : logique métier et accès Prisma ;
- `*.schemas.ts` : schémas zod d'entrée.

Les contrôles d'accès « affecté » et « propriétaire » passent **tous** par `lib/access.ts`, jamais réécrits à la main dans chaque service.

---

## 5. Modèle de données

### 5.1 Schéma Prisma de référence

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_DATABASE_URL")
}

enum Role {
  SUPER_ADMIN
  GESTIONNAIRE
  AGENT
}

enum EventStatus {
  BROUILLON   // en préparation : pas de billets, pas de scan
  OUVERT      // création de billets et scan autorisés
  CLOTURE     // plus de création de billets ; scan refusé
}

enum TicketStatus {
  VALIDE
  ANNULE
}

enum ScanResult {
  INCONNU           // jeton introuvable (faux billet)
  ANNULE            // billet annulé
  EVENEMENT_FERME   // événement pas OUVERT
  AUTRE_EVENEMENT   // billet d'un autre événement que celui scanné
  PREMIERE_ENTREE   // vert
  REENTREE          // orange
  DOUBLON_SUSPECT   // rouge : scan trop rapproché du précédent ou max atteint
}

enum ScanDecision {
  ACCEPTE   // l'agent a laissé entrer
  REFUSE    // l'agent a refusé (identité ne correspond pas, etc.)
}

model User {
  id                 String    @id @default(uuid()) @db.Uuid
  email              String    @unique            // stocké en minuscules
  passwordHash       String
  firstName          String
  lastName           String
  role               Role
  isActive           Boolean   @default(true)
  mustChangePassword Boolean   @default(true)
  lastLoginAt        DateTime?
  sessionsValidFrom  DateTime?                    // jetons émis avant = refusés (§11)
  createdAt          DateTime  @default(now())
  updatedAt          DateTime  @updatedAt
  createdById        String?   @db.Uuid
  createdBy          User?     @relation("UserCreatedBy", fields: [createdById], references: [id])
  createdUsers       User[]    @relation("UserCreatedBy")

  assignments        EventAssignment[] @relation("AssignmentUser")
  assignmentsMade    EventAssignment[] @relation("AssignmentBy")
  ticketsCreated     Ticket[]  @relation("TicketCreatedBy")
  ticketsCancelled   Ticket[]  @relation("TicketCancelledBy")
  scans              Scan[]
  eventsCreated      Event[]
  templatesUpdated   TicketTemplate[]

  @@map("users")
}

model Event {
  id                      String      @id @default(uuid()) @db.Uuid
  name                    String
  location                String?
  startsAt                DateTime
  endsAt                  DateTime?
  status                  EventStatus @default(BROUILLON)
  duplicateWindowMinutes  Int         @default(3)   // R6
  maxEntriesPerTicket     Int?                      // null = illimité
  createdById             String      @db.Uuid
  createdBy               User        @relation(fields: [createdById], references: [id])
  createdAt               DateTime    @default(now())
  updatedAt               DateTime    @updatedAt

  assignments             EventAssignment[]
  template                TicketTemplate?
  tickets                 Ticket[]
  scans                   Scan[]

  @@map("events")
}

model EventAssignment {
  id            String   @id @default(uuid()) @db.Uuid
  eventId       String   @db.Uuid
  event         Event    @relation(fields: [eventId], references: [id])
  userId        String   @db.Uuid
  user          User     @relation("AssignmentUser", fields: [userId], references: [id])
  assignedById  String   @db.Uuid
  assignedBy    User     @relation("AssignmentBy", fields: [assignedById], references: [id])
  assignedAt    DateTime @default(now())

  @@unique([eventId, userId])
  @@index([userId])
  @@map("event_assignments")
}

model TicketTemplate {
  id              String   @id @default(uuid()) @db.Uuid
  eventId         String   @unique @db.Uuid     // un template par événement (v1)
  event           Event    @relation(fields: [eventId], references: [id])
  backgroundData  Bytes                          // image PNG ou JPEG
  backgroundMime  String                         // "image/png" | "image/jpeg"
  width           Int                            // px, lu depuis l'image
  height          Int                            // px, lu depuis l'image
  layout          Json                           // voir section 8
  version         Int      @default(1)           // +1 à chaque modification
  updatedById     String   @db.Uuid
  updatedBy       User     @relation(fields: [updatedById], references: [id])
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  @@map("ticket_templates")
}

model Ticket {
  id              String       @id @default(uuid()) @db.Uuid
  eventId         String       @db.Uuid
  event           Event        @relation(fields: [eventId], references: [id])
  reference       String       @unique   // lisible humain, ex. "BLT-7K3Q-9XPA"
  qrToken         String       @unique   // jeton opaque encodé dans le QR (R8)
  firstName       String
  lastName        String
  phone           String                 // E.164, ex. "+237690000000"
  status          TicketStatus @default(VALIDE)
  createdById     String       @db.Uuid
  createdBy       User         @relation("TicketCreatedBy", fields: [createdById], references: [id])
  createdAt       DateTime     @default(now())
  updatedAt       DateTime     @updatedAt
  cancelledAt     DateTime?
  cancelledById   String?      @db.Uuid
  cancelledBy     User?        @relation("TicketCancelledBy", fields: [cancelledById], references: [id])
  cancelReason    String?

  scans           Scan[]

  @@index([eventId, lastName, firstName])
  @@index([eventId, phone])
  @@index([eventId, createdById])
  @@map("tickets")
}

model Scan {
  id            String        @id @default(uuid()) @db.Uuid
  eventId       String        @db.Uuid             // événement à la porte duquel on scanne
  event         Event         @relation(fields: [eventId], references: [id])
  ticketId      String?       @db.Uuid             // null si jeton inconnu
  ticket        Ticket?       @relation(fields: [ticketId], references: [id])
  rawToken      String                             // ce qui a été lu, tronqué à 200 car.
  result        ScanResult
  decision      ScanDecision?                      // null tant que l'agent n'a pas tranché
  decisionNote  String?
  decidedAt     DateTime?
  gate          String?                            // porte, texte libre (optionnel)
  scannedById   String        @db.Uuid
  scannedBy     User          @relation(fields: [scannedById], references: [id])
  scannedAt     DateTime      @default(now())

  @@index([ticketId, scannedAt])
  @@index([eventId, scannedAt])
  @@map("scans")
}
```

> `directUrl` sert aux migrations, car en production `DATABASE_URL` passe par le pooler de connexions de Neon (voir section 10). En local, mettre la même valeur dans les deux.

### 5.1 bis Classes de billets

Chaque événement a **au moins une classe** (`ticket_categories`) : `name` (unique dans l'événement), `price` (entier en francs CFA, 0 = gratuit), `seats` (1, ou 2 pour un billet couple), `position` (ordre d'affichage). Un événement créé reçoit une classe « Standard » (prix 0, 1 place). Chaque classe a **zéro ou un template** (`ticket_templates.categoryId` unique ; `eventId` conservé pour les contrôles d'accès).

Un billet appartient à une classe (`categoryId`) et garde son **prix au moment de la création** (`tickets.price`) : modifier le prix d'une classe ne touche pas les billets déjà créés. Une classe ne peut changer de nombre de places, ni être supprimée, si elle contient des billets ; la dernière classe d'un événement ne peut pas être supprimée. Supprimer une classe supprime son template.

### 5.2 Notions dérivées (jamais stockées)

| Notion | Définition |
|--------|-----------|
| **Nombre de scans** (`scanCount`) | Nombre total de `Scan` du billet, toutes décisions confondues. |
| **Dernier scan** (`lastScan`) | Le plus récent `Scan` du billet : date, porte, agent, résultat, décision. |
| **Nombre d'entrées** (`entryCount`) | Nombre de `Scan` du billet avec `decision = ACCEPTE`. |
| **Dernière entrée** (`lastEntryAt`) | Date du plus récent `Scan` accepté. |
| **Le billet est entré** | `entryCount ≥ 1`. |
| **Personnes venues** (stats) | Nombre de billets distincts ayant `entryCount ≥ 1`. |

Ne jamais ajouter de colonne `isPresent`, `checkedIn`, `scanCount`, etc. (R7). Ces valeurs sont calculées par requête (agrégat Prisma `_count` / `groupBy`, ou sous-requête).

### 5.2 bis Billet couple

Classe à 2 places : un seul `qrToken`, le titulaire (`firstName`, `lastName`, `phone`) et une deuxième personne (`secondFirstName`, `secondLastName`, obligatoires). Pour une classe à 1 place, ces deux champs sont refusés. Au scan, le verdict est calculé comme pour un billet simple (§6.1) ; le message rappelle de vérifier les deux pièces d'identité, et une décision `ACCEPTE` fait entrer les deux personnes. Statistiques : `attendees` compte les personnes (un billet couple entré = 2), `ticketsEntered` les billets.

### 5.3 Formats

| Champ | Règle |
|-------|-------|
| `firstName`, `lastName` | `trim`, espaces multiples réduits à un, 1 à 100 caractères. **Saisis tels qu'écrits sur la pièce d'identité.** Stockés tels quels (casse conservée). |
| `phone` | Normalisé en E.164 via `libphonenumber-js` avec le pays par défaut `DEFAULT_PHONE_COUNTRY`. Numéro invalide → `VALIDATION_ERROR`. |
| `email` (users) | `trim` + minuscules, format email valide. |
| `reference` | `BLT-` + 2 groupes de 4 caractères dans l'alphabet `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (sans 0/O/1/I). Unique ; en cas de collision, regénérer (max 5 essais). Sert à retrouver un billet si le QR est illisible. |
| `qrToken` | 32 octets de `crypto.randomBytes`, encodés en base64url (43 caractères). Unique. |

### 5.4 Contenu du QR

Le QR encode **exactement** la chaîne :

```
BLT1:<qrToken>
```

- `BLT1` = préfixe de format + version. Permet de rejeter immédiatement un QR qui ne vient pas de l'app.
- Aucune donnée personnelle dans le QR (R8).
- Le QR est **dessiné par le frontend** (voir CONCEPTION_FRONTEND.md). Le backend renvoie la chaîne complète dans le champ `qrPayload` des réponses billet.

### 5.5 Doublons de personne

Pas de contrainte d'unicité sur (événement, téléphone) : deux personnes peuvent partager un téléphone. En revanche, à la création, si un billet `VALIDE` existe déjà pour le même événement avec **même nom + même prénom (insensible à la casse et aux accents) + même téléphone**, l'API renvoie `409 DUPLICATE_TICKET` avec la référence existante. Le client peut forcer la création avec `"force": true`.

La recherche de doublon porte sur **tous** les billets de l'événement, quel que soit leur créateur, mais si le doublon appartient à un autre gestionnaire, la réponse ne donne pas sa référence (`details.existingReference = null`, `details.otherCreator = true`).

---

## 6. Logique du scan (cœur du système)

Le contrôle se fait en **deux appels** :

1. **Scan** (`POST /api/scans`) : l'agent scanne le QR. Le serveur identifie le billet, calcule un verdict, **enregistre le scan** et renvoie de quoi afficher l'écran.
2. **Décision** (`POST /api/scans/:id/decision`) : après avoir vérifié la pièce d'identité, l'agent valide (`ACCEPTE`) ou refuse (`REFUSE`). **C'est la décision `ACCEPTE` qui compte comme une entrée.**

Préalable : l'utilisateur est `AGENT` affecté à `eventId` ou `SUPER_ADMIN`. Sinon : `403` pour un GESTIONNAIRE, `404` pour un agent non affecté. Dans ces cas, **aucun scan n'est enregistré**.

### 6.1 Calcul du verdict (algorithme exact)

Entrée : `rawToken` (contenu brut lu), `eventId` (événement choisi par l'agent dans l'app), utilisateur courant.

```
1. Si rawToken ne commence pas par "BLT1:"             → result = INCONNU
2. token = rawToken sans le préfixe ; chercher Ticket par qrToken
   Si introuvable                                       → result = INCONNU
3. Si ticket.eventId ≠ eventId                          → result = AUTRE_EVENEMENT
4. Si event.status ≠ OUVERT                             → result = EVENEMENT_FERME
5. Si ticket.status = ANNULE                            → result = ANNULE
6. acceptedScans = scans du ticket avec decision = ACCEPTE
   Si aucun                                             → étape 7, et si 7 ne s'applique pas → PREMIERE_ENTREE
7. last = dernier scan du ticket (toutes décisions confondues, hors le scan en cours)
   Si last existe et now - last.scannedAt < event.duplicateWindowMinutes
                                                        → result = DOUBLON_SUSPECT (reason = "SCAN_RAPPROCHE")
8. Si event.maxEntriesPerTicket non null
   et acceptedScans.length ≥ maxEntriesPerTicket        → result = DOUBLON_SUSPECT (reason = "MAX_ENTREES_ATTEINT")
9. Si acceptedScans est vide                            → result = PREMIERE_ENTREE
10. Sinon                                               → result = REENTREE
```

L'ordre des tests est important : ne pas le modifier.

> Étape 7 : on compare au **dernier scan** (même refusé ou sans décision), pas seulement à la dernière entrée acceptée. Deux téléphones qui scannent le même QR à quelques secondes d'intervalle à deux portes déclenchent ainsi l'alerte rouge sur le second, même si le premier n'a pas encore été validé.
>
> Conséquence voulue : un billet scanné puis **refusé** et rescanné 1 minute plus tard est en `DOUBLON_SUSPECT`. Après la fenêtre, il redevient `PREMIERE_ENTREE` (un refus n'est pas une entrée).

### 6.2 Couleur et action attendue côté agent

| result | `verdict` | Message (champ `message`) | Décisions possibles |
|--------|-----------|---------------------------|---------------------|
| `PREMIERE_ENTREE` | `GREEN` | « Première entrée. Vérifiez la pièce d'identité. » | ACCEPTE / REFUSE |
| `REENTREE` | `ORANGE` | « Déjà scanné N fois. Dernier scan à HH:MM (porte X). Vérifiez bien l'identité. » | ACCEPTE / REFUSE |
| `DOUBLON_SUSPECT` (`SCAN_RAPPROCHE`) | `RED` | « Scanné il y a N min (porte X) : fraude probable. » | ACCEPTE (note **obligatoire**) / REFUSE |
| `DOUBLON_SUSPECT` (`MAX_ENTREES_ATTEINT`) | `RED` | « Nombre maximum d'entrées atteint (N). » | ACCEPTE (note **obligatoire**) / REFUSE |
| `ANNULE` | `RED` | « Billet annulé. » | REFUSE (automatique) |
| `AUTRE_EVENEMENT` | `RED` | « Billet d'un autre événement. » | REFUSE (automatique) |
| `EVENEMENT_FERME` | `RED` | « Événement non ouvert ou clôturé. » | REFUSE (automatique) |
| `INCONNU` | `RED` | « Billet inconnu (faux ou illisible). » | REFUSE (automatique) |

Heures formatées dans le fuseau `APP_TIMEZONE`. Le serveur renvoie `verdict`, `message`, `allowedDecisions` et `noteRequiredForAccept` : le front ne les recalcule pas.

### 6.3 Règles de la décision

- Une décision ne peut être prise **qu'une seule fois** par scan (sinon `409 SCAN_ALREADY_DECIDED`).
- Seul l'agent qui a fait le scan, ou un `SUPER_ADMIN`, peut décider (sinon `403`).
- La décision doit être prise dans les **10 minutes** suivant le scan (sinon `409 SCAN_EXPIRED` : il faut rescanner).
- `ACCEPTE` est interdit si `result ∈ {INCONNU, ANNULE, AUTRE_EVENEMENT, EVENEMENT_FERME}` → `422 DECISION_NOT_ALLOWED`.
- `ACCEPTE` sur `DOUBLON_SUSPECT` exige un `note` non vide (≥ 5 caractères) → sinon `400 VALIDATION_ERROR`.
- Pour les résultats où seul `REFUSE` est possible, le serveur enregistre **automatiquement** `decision = REFUSE` dès le scan (le front n'a pas besoin d'appeler `/decision`).

### 6.4 Concurrence

Le calcul du verdict et l'insertion du scan se font dans **une transaction** avec verrou sur la ligne du billet (`SELECT id FROM tickets WHERE id = $1 FOR UPDATE` via `$queryRaw` dans un `$transaction` interactif). Deux scans simultanés du même billet sont ainsi sérialisés, et le second voit le premier (→ `DOUBLON_SUSPECT`).

---

## 7. API REST

### 7.1 Conventions générales

- Préfixe : `/api`. JSON uniquement (sauf l'upload et l'image de fond du template).
- Authentification : en-tête `Authorization: Bearer <jwt>` sur toutes les routes sauf `POST /api/auth/login` et `GET /api/health`.
- Si `mustChangePassword = true`, **toutes** les routes renvoient `403 PASSWORD_CHANGE_REQUIRED`, sauf `GET /api/auth/me` et `POST /api/auth/change-password`.
- Un utilisateur `isActive = false` est rejeté (`401 UNAUTHORIZED`) même avec un JWT valide : le middleware recharge l'utilisateur en base à chaque requête. Si son rôle a changé depuis l'émission du JWT, c'est le rôle **en base** qui fait foi.
- Dates : ISO 8601 UTC en sortie.
- Pagination des listes : query `page` (défaut 1) et `pageSize` (défaut 20, max 100). Réponse :
  ```json
  { "data": [ ... ], "pagination": { "page": 1, "pageSize": 20, "total": 134 } }
  ```
- Objet unique : `{ "data": { ... } }`.
- Ne jamais renvoyer `passwordHash`. Ne renvoyer `qrToken` / `qrPayload` que dans les routes de billet indiquées.

### 7.2 Format des erreurs

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Message lisible en français",
    "details": [ { "field": "phone", "message": "Numéro invalide" } ]
  }
}
```

| HTTP | code | Quand |
|------|------|-------|
| 400 | `VALIDATION_ERROR` | Échec zod, fichier invalide |
| 401 | `UNAUTHORIZED` | JWT absent/invalide/expiré, compte désactivé |
| 401 | `INVALID_CREDENTIALS` | Mauvais email/mot de passe (même message dans les deux cas) |
| 403 | `FORBIDDEN` | Rôle insuffisant |
| 403 | `PASSWORD_CHANGE_REQUIRED` | Voir 7.1 |
| 404 | `NOT_FOUND` | Ressource absente **ou non visible** pour cet utilisateur |
| 409 | `EMAIL_TAKEN` | Email déjà utilisé |
| 409 | `DUPLICATE_TICKET` | Voir 5.5 |
| 409 | `SCAN_ALREADY_DECIDED`, `SCAN_EXPIRED` | Voir 6.3 |
| 413 | `FILE_TOO_LARGE` | Image de template > 5 Mo |
| 422 | `EVENT_NOT_OPEN` | Création de billet sur un événement non `OUVERT` |
| 422 | `TICKET_CANCELLED` | Modifier/annuler un billet déjà annulé |
| 422 | `DECISION_NOT_ALLOWED` | Voir 6.3 |
| 422 | `INVALID_STATUS_TRANSITION` | Voir 7.5 |
| 422 | `INVALID_ASSIGNMENT` | Affecter un SUPER_ADMIN ou un compte désactivé |
| 422 | `SELF_MODIFICATION` | Le super admin se désactive ou se retire son rôle |
| 429 | `TOO_MANY_REQUESTS` | Rate limit |
| 500 | `INTERNAL_ERROR` | Erreur inattendue (aucun détail technique exposé) |

### 7.3 Santé et authentification

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/health` | public | `{ "status": "ok" }` + ping DB |
| POST | `/api/auth/login` | public | Body `{ email, password }` → `{ data: { token, user } }`. Met à jour `lastLoginAt`. Rate limit : 10 essais / 15 min / IP. |
| GET | `/api/auth/me` | connecté | Utilisateur courant + `assignedEventIds` |
| POST | `/api/auth/change-password` | connecté | Body `{ currentPassword, newPassword }`. Met `mustChangePassword = false`. Renvoie un **nouveau** token. |

Politique de mot de passe : 8 caractères minimum, au moins une lettre et un chiffre, différent de l'actuel.

Contenu du JWT : `{ sub: userId, role }`. Rien d'autre.

Objet `user` renvoyé : `{ id, email, firstName, lastName, role, mustChangePassword, isActive }`.

### 7.4 Comptes (SUPER_ADMIN uniquement)

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/api/users` | Liste paginée. Filtres : `search` (nom/email), `role`, `isActive`. |
| POST | `/api/users` | Body `{ email, firstName, lastName, role, temporaryPassword, eventIds? }`. `role ∈ {GESTIONNAIRE, AGENT, SUPER_ADMIN}`. `eventIds` : affectations à créer dans la même transaction. `mustChangePassword = true`. |
| GET | `/api/users/:id` | Détail + événements affectés + nombre de billets créés + nombre de scans |
| PATCH | `/api/users/:id` | Body partiel `{ firstName?, lastName?, role?, isActive? }` |
| POST | `/api/users/:id/reset-password` | Body `{ temporaryPassword }` → `mustChangePassword = true` |

Contraintes :
- Le super admin ne peut ni se désactiver ni se retirer le rôle `SUPER_ADMIN` lui-même (`422 SELF_MODIFICATION`).
- Il doit toujours rester au moins un `SUPER_ADMIN` actif.
- Passer un compte en `SUPER_ADMIN` supprime ses affectations (inutiles).
- Pas de suppression physique d'utilisateur (on désactive) : les billets et scans y font référence.

### 7.5 Événements et affectations

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/events` | connecté | SUPER_ADMIN : tous, filtre `status`. Autres : **affectés uniquement**. Chaque élément inclut `hasTemplate` et, pour un GESTIONNAIRE, `myTicketCount`. |
| POST | `/api/events` | SUPER_ADMIN | Body `{ name, location?, startsAt, endsAt?, duplicateWindowMinutes?, maxEntriesPerTicket? }` → statut `BROUILLON` |
| GET | `/api/events/:id` | SUPER_ADMIN ou affecté | Détail |
| PATCH | `/api/events/:id` | SUPER_ADMIN | Champs modifiables ci-dessus |
| POST | `/api/events/:id/status` | SUPER_ADMIN | Body `{ status }`. Transitions : `BROUILLON→OUVERT`, `OUVERT→CLOTURE`, `CLOTURE→OUVERT`. Autre → `422 INVALID_STATUS_TRANSITION`. |
| GET | `/api/events/:id/assignments` | SUPER_ADMIN | Liste des comptes affectés (id, nom, email, rôle, date) |
| POST | `/api/events/:id/assignments` | SUPER_ADMIN | Body `{ userIds: [...] }`. Ajoute (ignore ceux déjà affectés). Comptes `GESTIONNAIRE` ou `AGENT` actifs uniquement, sinon `422 INVALID_ASSIGNMENT`. |
| DELETE | `/api/events/:id/assignments/:userId` | SUPER_ADMIN | Retire l'affectation |
| GET | `/api/events/:id/stats` | SUPER_ADMIN | Voir ci-dessous |

Validation : `duplicateWindowMinutes` entre 0 et 60 ; `maxEntriesPerTicket` null ou ≥ 1 ; `endsAt > startsAt` si fourni.

Réponse de `stats` :
```json
{
  "data": {
    "ticketsValid": 420,
    "ticketsCancelled": 12,
    "attendees": 388,
    "acceptedEntries": 455,
    "totalScans": 501,
    "refusedScans": 23,
    "suspiciousScans": 7,
    "unknownScans": 4,
    "ticketsByCreator": [ { "userId": "...", "name": "Jean Dupont", "count": 150 } ],
    "scansByAgent":     [ { "userId": "...", "name": "Awa Ngono", "count": 260 } ]
  }
}
```

### 7.6 Classes et templates de billet

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/events/:id/categories` | SUPER_ADMIN, GESTIONNAIRE ou AGENT affecté | Classes de l'événement, triées : `{ id, name, price, seats, position, hasTemplate, templateVersion, templateUpdatedAt }` (+ `ticketCount` pour l'admin). |
| POST | `/api/events/:id/categories` | SUPER_ADMIN | Body `{ name, price, seats? }` → `201`. Nom déjà pris → `409 CATEGORY_NAME_TAKEN`. |
| PATCH | `/api/events/:id/categories/:categoryId` | SUPER_ADMIN | Body partiel `{ name?, price?, seats?, position? }`. Changer `seats` d'une classe qui a des billets → `422 CATEGORY_IN_USE`. |
| DELETE | `/api/events/:id/categories/:categoryId` | SUPER_ADMIN | `204`. Classe avec billets → `422 CATEGORY_IN_USE` ; dernière classe → `422 LAST_CATEGORY`. |

Chaque classe a **zéro ou un** template ; sans template, le frontend utilise son template par défaut intégré. Une classe qui n'appartient pas à l'événement de l'URL → `404`.

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/events/:id/categories/:categoryId/template` | SUPER_ADMIN, GESTIONNAIRE ou AGENT affecté | `{ data: { width, height, layout, version, updatedAt, backgroundUrl } }`. `404` s'il n'y a pas de template. |
| GET | `…/template/background` | idem | Renvoie l'image brute (`Content-Type` = `backgroundMime`). En-têtes : `Cache-Control: private, max-age=3600` et `ETag` = `"<categoryId>-v<version>-<updatedAt en ms>"` ; répondre `304` si `If-None-Match` correspond. |
| PUT | `…/template` | SUPER_ADMIN | `multipart/form-data` : champ fichier `background` (**optionnel** si un template existe déjà) + champ texte `layout` (JSON, obligatoire). Crée ou remplace ; `version += 1`. |
| DELETE | `…/template` | SUPER_ADMIN | Supprime le template de la classe (retour au template par défaut). |

Contrôles du `PUT` :
- Fichier : `image/png` ou `image/jpeg` uniquement (vérifier les **octets magiques**, pas seulement le mime déclaré), ≤ 5 Mo (`413 FILE_TOO_LARGE`).
- Dimensions lues avec `image-size` : **petit côté ≥ 300 px, grand côté ≥ 600 px, aucun côté > 4000 px** (accepte les billets en bandeau, ex. 1200 × 420).
- `layout` validé par le schéma zod de la section 8, **et** toutes les zones doivent tenir dans l'image (`x + width ≤ imageWidth`, etc.).
- Le body JSON de cette route n'est pas soumis à la limite de 100 ko (c'est du multipart géré par multer).

### 7.7 Billets

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| POST | `/api/events/:eventId/tickets` | SUPER_ADMIN, GESTIONNAIRE affecté | Création (voir ci-dessous) |
| GET | `/api/events/:eventId/tickets` | SUPER_ADMIN, GESTIONNAIRE affecté | Liste paginée. GESTIONNAIRE : seulement les siens. Filtres : `search` (nom, prénom, téléphone, référence), `status`, `entered` (`true`/`false`). Tri : `createdAt` desc. |
| GET | `/api/tickets/:id` | SUPER_ADMIN, GESTIONNAIRE créateur et affecté | Détail complet (voir objet ci-dessous) |
| GET | `/api/tickets/:id/scans` | idem | Historique des scans du billet (date, porte, agent, résultat, décision, note) |
| POST | `/api/tickets/:id/cancel` | SUPER_ADMIN, GESTIONNAIRE créateur et affecté | Body `{ reason }` (obligatoire, ≥ 3 caractères). `status = ANNULE`. Irréversible en v1. Refusé si événement `CLOTURE` (`422 EVENT_NOT_OPEN`). |
| PATCH | `/api/tickets/:id` | SUPER_ADMIN, GESTIONNAIRE créateur et affecté | Corriger `{ firstName?, lastName?, phone? }` (mêmes normalisations qu'à la création). Refusé si billet annulé (`422 TICKET_CANCELLED`) ou événement `CLOTURE` (`422 EVENT_NOT_OPEN`). Le `qrToken` et la `reference` ne changent pas : le QR déjà envoyé reste valable, seul le visuel doit être renvoyé si le nom a changé. |
| POST | `/api/tickets/:id/regenerate-qr` | SUPER_ADMIN | Nouveau `qrToken` (QR diffusé par erreur). L'ancien QR devient `INCONNU`. |

**Objet billet** renvoyé par la création, le détail et la liste :
```json
{
  "id": "uuid",
  "reference": "BLT-7K3Q-9XPA",
  "firstName": "Jean-Paul",
  "lastName": "Mbarga",
  "phone": "+237690000000",
  "status": "VALIDE",
  "createdAt": "2026-12-16T10:00:00Z",
  "createdBy": { "id": "uuid", "name": "Awa Ngono" },
  "cancelledAt": null,
  "cancelReason": null,
  "scanCount": 3,
  "entryCount": 2,
  "lastScan": { "at": "2026-12-20T21:14:03Z", "gate": "B", "result": "REENTREE", "decision": "ACCEPTE" },
  "event": { "id": "uuid", "name": "Soirée X", "startsAt": "...", "location": "..." },
  "qrPayload": "BLT1:<qrToken>",
  "category": { "id": "uuid", "name": "Couple", "seats": 2 },
  "price": 20000,
  "secondFirstName": "Brenda",
  "secondLastName": "Fotso"
}
```
- `qrPayload` est présent dans la création et le détail, **absent** de la liste.
- `lastScan` vaut `null` si jamais scanné.

**Création d'un billet** — body :
```json
{ "firstName": "Jean-Paul", "lastName": "Mbarga", "phone": "690000000", "categoryId": "uuid", "force": false }
```
`categoryId` facultatif (par défaut : la première classe de l'événement). Pour une classe à 2 places, `secondFirstName` et `secondLastName` sont obligatoires ; pour une classe à 1 place, ils sont refusés. Le billet prend le prix de la classe (`price`). La classe ne change plus ensuite ; `PATCH` corrige les noms (y compris la deuxième personne) et le téléphone. La liste accepte le filtre `categoryId`, et la recherche porte aussi sur la deuxième personne. `stats` ajoute `revenue` (somme des prix des billets valides), `ticketsEntered` et `byCategory[]` (`ticketsValid`, `revenue`, `attendees` par classe).
Étapes :
1. Vérifier l'accès (rôle + affectation) puis que l'événement est `OUVERT` (sinon `422 EVENT_NOT_OPEN`).
2. Normaliser les champs (5.3).
3. Contrôle de doublon (5.5) sauf si `force = true`.
4. Générer `reference` et `qrToken`.
5. Insérer, `createdById = req.user.id`.
6. Répondre `201` avec l'objet billet complet.

### 7.8 Scans

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| POST | `/api/scans` | SUPER_ADMIN, AGENT affecté | Body `{ eventId, rawToken, gate? }` → verdict |
| POST | `/api/scans/by-reference` | idem | Body `{ eventId, reference, gate? }` quand le QR est illisible : retrouve le billet par `reference` (insensible à la casse, tirets facultatifs) puis applique 6.1 à partir de l'étape 3. Référence introuvable → `INCONNU`. |
| POST | `/api/scans/:id/decision` | auteur du scan ou SUPER_ADMIN | Body `{ decision: "ACCEPTE" \| "REFUSE", note? }` → renvoie le scan mis à jour |
| GET | `/api/events/:eventId/scans` | SUPER_ADMIN | Journal paginé. Filtres : `result`, `decision`, `scannedById`, `from`, `to`. |
| GET | `/api/events/:eventId/scans/mine` | AGENT affecté | Ses 50 derniers scans sur l'événement (pour l'écran « historique » de l'agent) + ses compteurs du jour (acceptés, refusés). |

Rate limit sur `POST /api/scans*` : 60 / min / utilisateur.

Réponse de `POST /api/scans` :
```json
{
  "data": {
    "scanId": "uuid",
    "result": "REENTREE",
    "reason": null,
    "verdict": "ORANGE",
    "message": "Déjà scanné 2 fois. Dernier scan à 21:14 (porte B). Vérifiez bien l'identité.",
    "allowedDecisions": ["ACCEPTE", "REFUSE"],
    "noteRequiredForAccept": false,
    "decision": null,
    "ticket": {
      "reference": "BLT-7K3Q-9XPA",
      "firstName": "Jean-Paul",
      "lastName": "Mbarga",
      "status": "VALIDE"
    },
    "history": {
      "scanCount": 2,
      "entryCount": 2,
      "lastScan": {
        "at": "2026-12-20T21:14:03Z",
        "gate": "B",
        "agentName": "Awa N.",
        "result": "REENTREE",
        "decision": "ACCEPTE"
      },
      "minutesSinceLastScan": 47
    }
  }
}
```
- `history` décrit l'état **avant** ce scan (le scan en cours n'est pas compté).
- Pour `INCONNU` et `AUTRE_EVENEMENT`, `ticket` et `history` valent `null` (on ne révèle pas de données d'un autre événement).
- Le téléphone **n'est jamais** renvoyé au scan.
- `agentName` = prénom + initiale du nom.
- Le frontend affiche le **billet tel qu'il a été généré** (template + infos) à partir de `ticket`, des infos de l'événement (déjà connues de l'agent) et du `rawToken` qu'il vient de lire pour dessiner le QR. Le backend ne renvoie donc **pas** `qrPayload` au scan.

---

## 8. Format du template (partagé avec le frontend)

Le template = **une image de fond** (le visuel du billet, conçu par un graphiste ou sur Canva, avec des zones laissées vides) + **un `layout` JSON** qui dit où écrire chaque information et où placer le QR.

Toutes les coordonnées sont en **pixels de l'image de fond**, origine en haut à gauche. Le frontend dessine le billet à la taille réelle de l'image.

```json
{
  "schemaVersion": 1,
  "fields": [
    { "key": "lastName",  "x": 80,  "y": 420, "width": 620, "height": 70,
      "fontFamily": "Montserrat", "fontWeight": 700, "fontSize": 56, "minFontSize": 28,
      "color": "#FFFFFF", "align": "left", "uppercase": true },
    { "key": "firstName", "x": 80,  "y": 495, "width": 620, "height": 50,
      "fontFamily": "Montserrat", "fontWeight": 400, "fontSize": 40, "minFontSize": 22,
      "color": "#FFFFFF", "align": "left", "uppercase": false },
    { "key": "reference", "x": 760, "y": 690, "width": 360, "height": 36,
      "fontFamily": "Roboto Mono", "fontWeight": 400, "fontSize": 26, "minFontSize": 18,
      "color": "#000000", "align": "center", "uppercase": true },
    { "key": "qr", "x": 760, "y": 300, "size": 360, "margin": 16,
      "darkColor": "#000000", "lightColor": "#FFFFFF" }
  ]
}
```

### 8.1 Champs disponibles (`key`)

| key | Valeur affichée |
|-----|-----------------|
| `lastName` | Nom du titulaire |
| `firstName` | Prénom du titulaire |
| `fullName` | `Nom Prénoms`, tels que saisis (ex. `Mbarga Jean-Paul`) : un seul champ pour le titulaire. `lastName` / `firstName` séparés restent acceptés pour les templates existants. |
| `phone` | Téléphone du titulaire, format international (`+237 6 90 00 00 00`). Vide au scan : le téléphone n'est jamais renvoyé à l'agent (§7.8). |
| `eventName` | Nom de l'événement |
| `eventDate` | Date de début, format `samedi 20 décembre 2026` (fuseau de l'app) |
| `eventTime` | Heure de début, format `21:00` |
| `eventLocation` | Lieu (vide si non renseigné) |
| `reference` | Référence du billet `BLT-XXXX-XXXX` |
| `customText` | Texte fixe donné dans la propriété `text` (ex. « Pièce d'identité obligatoire ») |
| `secondFullName` | Deuxième personne d'un billet couple, précédée de « & » (vide sinon) |
| `category` | Nom de la classe du billet (« VIP ») |
| `price` | Prix du billet (« 15 000 FCFA », « Gratuit ») |
| `qr` | Le QR code (`BLT1:<qrToken>`) |

### 8.2 Règles de validation (schéma zod dans `templates/layout.schema.ts`)

- `schemaVersion` = `1`.
- `fields` : 1 à 30 éléments.
- **Exactement un** champ `qr`. Les autres clés peuvent apparaître 0 à n fois (sauf `qr`).
- Champ texte : `x, y ≥ 0` ; `width, height ≥ 10` ; `fontFamily ∈ {"Montserrat", "Inter", "Playfair Display", "Roboto Mono"}` ; `fontWeight ∈ {400, 700}` ; `8 ≤ minFontSize ≤ fontSize ≤ 300` ; `color` au format `#RRGGBB` ; `align ∈ {"left","center","right"}` ; `uppercase` booléen ; `text` obligatoire (1–200 car.) si et seulement si `key = "customText"` ; `label` facultatif (1–40 car.) : libellé affiché en petites capitales au-dessus de la valeur (« Nom », « Date »…).
- Champ `qr` : `x, y ≥ 0` ; `size ≥ 200` **et** `size ≥ 20 %` du plus petit côté de l'image (lisibilité au scan) ; `0 ≤ margin ≤ 64` ; `darkColor`, `lightColor` au format `#RRGGBB`. Avertissement (pas erreur) côté front si le contraste est faible.
- Toutes les zones tiennent dans l'image (contrôle fait au `PUT`, voir 7.6).

### 8.3 Couleur d'interface (optionnelle)

Le layout peut porter une propriété facultative `theme` :

```json
{ "schemaVersion": 1, "fields": [ ... ], "theme": { "primary": "#1D4ED8" } }
```

- `theme.primary` (facultatif) : couleur `#RRGGBB` qui marque l'événement dans l'application des **gestionnaires et des agents**. Sans elle, le frontend prend la couleur vive dominante du fond.
- `theme.mode` : ancienne clé (`"light"` / `"dark"`), **acceptée mais ignorée** pour ne pas invalider les templates déjà enregistrés. Le thème clair/sombre est un choix de chaque utilisateur (CONCEPTION_FRONTEND §5.4).
- Aucune autre clé (`strict`). Le backend se contente de valider et stocker.
- Ajouts rétrocompatibles (`phone` §8.1, `label`, `theme`) : `schemaVersion` reste `1`.

Toute autre évolution de ce format implique : nouvelle `schemaVersion`, mise à jour de **ce document et** de CONCEPTION_FRONTEND.md.

---

## 9. Configuration (`.env`)

`.env.example` doit contenir :

```
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://billetterie:billetterie@localhost:5432/billetterie
DIRECT_DATABASE_URL=postgresql://billetterie:billetterie@localhost:5432/billetterie
DATABASE_URL_TEST=postgresql://billetterie:billetterie@localhost:5432/billetterie_test
JWT_SECRET=change-me-with-at-least-32-random-characters
JWT_EXPIRES_IN=12h
CORS_ORIGIN=http://localhost:5173
DEFAULT_PHONE_COUNTRY=CM
APP_TIMEZONE=Africa/Douala
SUPERADMIN_EMAIL=admin@example.com
SUPERADMIN_PASSWORD=change-me
SUPERADMIN_FIRSTNAME=Super
SUPERADMIN_LASTNAME=Admin
```

- `src/config/env.ts` valide tout avec zod au démarrage ; une variable manquante ou invalide fait **échouer le démarrage** avec un message clair.
- `JWT_SECRET` : au moins 32 caractères.
- `CORS_ORIGIN` accepte plusieurs origines séparées par des virgules (prod + previews).
- Le fichier `.env` réel n'est jamais commité (`.gitignore`).

**Seed** (`npm run db:seed`) : crée le super admin à partir des variables `SUPERADMIN_*` s'il n'existe aucun utilisateur `SUPER_ADMIN`. Idempotent. `mustChangePassword = true`.

---

## 10. Déploiement

| Composant | Hébergeur |
|-----------|-----------|
| Base PostgreSQL | **Neon** |
| Backend (Node/Express) | **Render** (Web Service Node) |
| Frontend (Vue) | **Vercel** (voir CONCEPTION_FRONTEND.md §13) |

### 10.1 Neon (PostgreSQL)

- Créer un projet Neon en région **Europe (Francfort)**, la plus proche de l'Afrique centrale parmi les régions Neon et de la région Render choisie (10.2).
- Deux chaînes de connexion, toutes deux avec `?sslmode=require` :
  - `DATABASE_URL` = URL **poolée** (hôte contenant `-pooler`), avec en plus `&pgbouncer=true&connection_limit=5` : utilisée par l'application.
  - `DIRECT_DATABASE_URL` = URL **directe** (sans `-pooler`) : utilisée par Prisma pour les migrations (`directUrl`, §5.1).
- Une branche Neon séparée (`dev`) pour le développement si on ne veut pas de Docker en local ; sinon Docker en local (§12) et Neon uniquement en production.
- La base de test (`DATABASE_URL_TEST`) reste **locale** (Docker), jamais sur Neon.

### 10.2 Render (backend)

- Type : **Web Service**, runtime Node, racine `backend/`, région **Frankfurt** (même zone que Neon).
- Build command : `npm ci --include=dev && npx prisma generate && npm run build && npm run db:deploy` (`--include=dev` : avec `NODE_ENV=production`, `npm ci` sauterait TypeScript et Prisma, nécessaires au build)
  (les migrations sont appliquées à chaque déploiement, avant le démarrage).
- Start command : `npm start`.
- Health check path : `/api/health`.
- Variables d'environnement : toutes celles de §9 (sauf `DATABASE_URL_TEST`), avec `NODE_ENV=production` et `CORS_ORIGIN` = l'URL Vercel de production (+ celle des previews si besoin). `PORT` est fourni par Render : `server.ts` doit écouter `process.env.PORT`.
- Le seed du super admin se lance **une fois** à la main depuis le Shell Render : `npm run db:seed`.
- Fournir un `render.yaml` (Blueprint) à la racine du dépôt décrivant ce service, pour pouvoir le recréer à l'identique.

> ⚠️ **Mise en veille du plan gratuit Render** : un service gratuit s'endort après environ 15 min sans requête, et le premier appel suivant peut prendre de 30 s à 1 min. C'est acceptable pendant le développement, **pas le jour de l'événement** (le premier scan à la porte serait bloqué). Pour la production, utiliser une **instance payante** (pas de mise en veille). Documenter ce point dans `backend/README.md`.

### 10.3 Contraintes de code qui en découlent

- `app.ts` ne fait **aucun** `listen` ; seul `server.ts` le fait (testabilité).
- `app.set('trust proxy', 1)` : Render est derrière un proxy ; sans ça, le rate limiting par IP verrait la même IP pour tout le monde.
- Arrêt propre sur `SIGTERM` (Render l'envoie à chaque redéploiement) : arrêter d'accepter les connexions, terminer les requêtes en cours, `prisma.$disconnect()`.
- Pas d'état en mémoire indispensable au fonctionnement (une seule instance en v1, mais rien ne doit casser si Render redémarre le service).
- Migrations en prod : uniquement `prisma migrate deploy`, jamais `migrate dev`.

---

## 11. Sécurité

- `helmet()` actif ; `cors` limité à `CORS_ORIGIN`.
- Mots de passe : argon2id, jamais logués, jamais renvoyés.
- Login : même message et temps de réponse comparable que l'email existe ou non (vérifier un hash factice si l'utilisateur n'existe pas).
- Contrôles d'accès centralisés dans `lib/access.ts` ; `404` pour ce qui n'est pas visible (section 2).
- Requêtes Prisma uniquement. Le seul SQL brut autorisé est le verrou de 6.4, avec paramètres.
- Logs pino : ne jamais loguer `Authorization`, mots de passe, `qrToken` / `qrPayload` complets (tronquer à 6 caractères), numéros de téléphone complets. Le journal HTTP ne garde que méthode, chemin **sans la query** (une recherche peut contenir un téléphone) et statut.
- JWT signés et vérifiés en `HS256` uniquement.
- Révocation : un changement de mot de passe (par l'utilisateur) ou une réinitialisation (par l'admin) renseigne `sessionsValidFrom` ; tout jeton émis avant est refusé (`401`). La colonne n'a pas de défaut SQL : elle est renseignée par l'API en UTC (un défaut `CURRENT_TIMESTAMP` dépend du fuseau du serveur PostgreSQL).
- Listes et recherches bornées (`search` ≤ 100 car., `eventIds` / `userIds` ≤ 200).
- Le seed de démonstration (comptes à mot de passe connu) refuse toute base non locale.
- Taille max du body JSON : 100 ko (hors upload de template : 5 Mo).
- Upload : vérification des octets magiques PNG/JPEG ; l'image est renvoyée avec son mime stocké et `X-Content-Type-Options: nosniff`.

---

## 12. Scripts npm attendus

```json
{
  "dev": "tsx watch src/server.ts",
  "build": "tsc -p tsconfig.json",
  "start": "node dist/server.js",
  "lint": "eslint .",
  "format": "prettier --write .",
  "test": "vitest run",
  "test:watch": "vitest",
  "db:migrate": "prisma migrate dev",
  "db:deploy": "prisma migrate deploy",
  "db:seed": "tsx prisma/seed.ts",
  "db:studio": "prisma studio"
}
```

`docker-compose.yml` dans `backend/` : un service PostgreSQL 16 avec les bases `billetterie` et `billetterie_test`, pour le développement uniquement.

---

## 13. Tests obligatoires

Tests d'intégration (supertest sur `app`, vraie base `DATABASE_URL_TEST` remise à zéro entre fichiers). Fournir des fabriques : `createUser(role)`, `createEvent(status)`, `assign(user, event)`, `login(user)`.

**Auth**
- Login OK / mauvais mot de passe / compte désactivé.
- `mustChangePassword` bloque les routes sauf `me` et `change-password`.
- Rôle changé en base après émission du JWT → c'est le rôle en base qui s'applique.

**Comptes**
- GESTIONNAIRE et AGENT ne peuvent pas appeler `/api/users` (403).
- Le super admin ne peut pas se désactiver lui-même.
- Création avec `eventIds` crée les affectations.

**Événements et affectations**
- Transitions de statut valides et invalides.
- Un GESTIONNAIRE / AGENT ne voit que ses événements affectés ; `GET /api/events/:id` non affecté → 404.
- Affecter un SUPER_ADMIN → 422.
- Retirer une affectation coupe immédiatement l'accès.

**Templates**
- PUT avec PNG valide + layout valide → 200, `version` = 1 ; second PUT sans fichier → `version` = 2.
- Fichier non image (octets magiques) → 400 ; > 5 Mo → 413 ; image 300×300 → 400.
- Layout sans `qr`, avec deux `qr`, zone hors image, `qr.size` trop petit, police inconnue → 400.
- GESTIONNAIRE et AGENT affectés peuvent lire ; GESTIONNAIRE ou AGENT non affecté → 404.
- `background` renvoie l'image et `304` avec le bon `If-None-Match`.

**Billets**
- Création OK : `reference` et `qrPayload` au bon format, téléphone normalisé en E.164.
- Téléphone invalide → 400. Événement `BROUILLON` / `CLOTURE` → 422.
- AGENT qui crée un billet → 403. GESTIONNAIRE non affecté → 404.
- Doublon → 409, puis OK avec `force: true`. Doublon d'un autre gestionnaire → `existingReference = null`.
- Un GESTIONNAIRE ne voit pas et ne peut ni modifier ni annuler les billets d'un autre GESTIONNAIRE (404).
- Un GESTIONNAIRE modifie le nom de son billet → 200, téléphone renormalisé, `qrPayload` et `reference` inchangés ; billet annulé → 422 ; AGENT → 403.
- `scanCount`, `entryCount`, `lastScan` corrects après plusieurs scans.
- `regenerate-qr` : l'ancien `qrPayload` donne `INCONNU` au scan.

**Scans (les plus importants)**
- GESTIONNAIRE qui scanne → 403, aucun scan enregistré. AGENT non affecté → 404.
- QR sans préfixe `BLT1:` → `INCONNU`, décision auto `REFUSE`.
- Jeton inexistant → `INCONNU`. Billet annulé → `ANNULE`. Billet d'un autre événement → `AUTRE_EVENEMENT`, `ticket = null`. Événement clôturé → `EVENEMENT_FERME`.
- Premier scan → `PREMIERE_ENTREE` / GREEN, `history.scanCount = 0`.
- Scan refusé puis rescan **dans** la fenêtre → `DOUBLON_SUSPECT` ; **après** la fenêtre → `PREMIERE_ENTREE`.
- Scan accepté puis rescan dans la fenêtre → `DOUBLON_SUSPECT` / RED, `reason = SCAN_RAPPROCHE`.
- Scan accepté puis rescan après la fenêtre → `REENTREE` / ORANGE, `history.scanCount = 1`, `history.entryCount = 1`, `history.lastScan` renseigné (antidater `scannedAt` en base pour simuler le temps).
- `maxEntriesPerTicket` atteint → `DOUBLON_SUSPECT`, `reason = MAX_ENTREES_ATTEINT`.
- Décision deux fois → 409. Décision par un autre AGENT → 403. Décision après 10 min → 409.
- `ACCEPTE` sur `ANNULE` → 422. `ACCEPTE` sur `DOUBLON_SUSPECT` sans note → 400.
- `by-reference` avec `blt7k3q9xpa` (minuscules, sans tirets) retrouve le billet.
- Deux scans simultanés du même billet (`Promise.all`) → un `PREMIERE_ENTREE`, un `DOUBLON_SUSPECT`.

---

## 14. Ordre d'implémentation

Chaque étape doit compiler, passer le lint et ses tests avant de passer à la suivante.

| Étape | Contenu | Terminé quand |
|-------|---------|---------------|
| 1 | Squelette : package.json, tsconfig, ESLint/Prettier, `app.ts`/`server.ts`, `env.ts`, logger, errorHandler, `/api/health`, docker-compose | `npm run dev` démarre, `/api/health` répond `ok` |
| 2 | Schéma Prisma complet + première migration + seed super admin | `db:migrate` et `db:seed` passent, seed idempotent |
| 3 | Module auth + middlewares authenticate / requireRole / mustChangePassword | Tests auth verts |
| 4 | Module users | Tests comptes verts |
| 5 | Module events + affectations + `lib/access.ts` | Tests événements/affectations verts |
| 6 | Module tickets | Tests billets verts |
| 7 | Module scans : verdict, décision, by-reference, journaux, verrou de concurrence | Tous les tests de scan verts |
| 8 | Module templates (upload, validation du layout, image de fond, ETag) | Tests templates verts |
| 9 | Stats, déploiement (section 10 : `trust proxy`, arrêt sur `SIGTERM`, `render.yaml`), relecture sécurité (section 11), `backend/README.md` | Checklist section 11 vérifiée, backend en ligne sur Render avec la base Neon |

---

## 15. Hors périmètre v1 (ne pas implémenter)

- Paiement en ligne, vente publique.
- Envoi automatique du billet par SMS / WhatsApp / email (le gestionnaire partage le visuel depuis son téléphone). Piste v2 : WhatsApp Business Platform (Cloud API de Meta), payante par message.
- Génération du billet (image/PDF) côté serveur.
- Mode hors-ligne du scanner.
- Scan à la sortie, jauge « personnes actuellement présentes ».
- Billets pour plus de deux personnes.
- Refresh tokens, 2FA.
- Suppression physique de données.

---

## 16. Questions ouvertes

À trancher avant ou pendant le développement ; ne pas les résoudre de votre propre initiative.

1. **Annulation** : irréversible en v1. Faut-il pouvoir réactiver un billet annulé ?
