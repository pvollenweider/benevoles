# Guide de contribution

Merci de votre intérêt pour ce projet !

## Contribuer en 10 minutes

Le chemin d'une première contribution, dans l'ordre. Chaque étape renvoie à la section qui la détaille.

1. **Choisir une issue.** Cherchez une issue `good first issue` ou `help wanted` et demandez-la dans un commentaire (« I'd like to take this issue »). Une seule à la fois : finissez-la avant la suivante ([Prendre une issue](#prendre-une-issue)). Une nouvelle fonctionnalité passe d'abord par une issue acceptée ([Workflow](#workflow)).
2. **Installer.** Faites un fork, clonez-le, `nvm use` (Node 26), puis `make dev-setup` ([Mise en place locale](#mise-en-place-locale)). Il lance `npm install --legacy-peer-deps`, comme la CI. N'ajoutez ni `--force` ni `--ignore-scripts` : le second saute l'installation du hook pre-commit et la génération du client Prisma. Si l'installation échoue, dites-le dans l'issue plutôt que de la contourner.
3. **Faire le changement** sur une branche de votre fork (`feat/…` ou `fix/…`), avec son test Vitest ([Tests](#tests)) et une ligne dans `[Unreleased]` du `CHANGELOG.md` ([Le CHANGELOG et la page Nouveautés](#le-changelog-et-la-page-nouveautés)).
4. **Vérifier avant de pousser.** `make typecheck`, `make lint`, le test que vous avez écrit, puis `git diff --stat main...HEAD` (votre `main` à jour) : la liste des fichiers doit être celle de votre issue, rien d'autre.
5. **Committer et ouvrir la PR.** Message `type(scope): description` en anglais, avec votre propre identité git ([Conventions de commit](#conventions-de-commit)). La PR vise `main` et dit `Closes #N`.
6. **La relecture.** La CI lance les contrôles du tableau ci-dessous. Plusieurs tours sont normaux : le mainteneur relit le diff, le lien avec l'issue, les tests et le CHANGELOG. Ajoutez vos corrections sur la même branche. Un test qui échoue est une information : dites-le plutôt que de le contourner. La PR est fusionnée en un seul commit (squash), dont le message est son titre.

## Prérequis

- Node.js **26** (`nvm use`, version lue dans `.nvmrc`)
- PostgreSQL 16 (fourni par `make dev-up` via Docker)
- Docker (stack de développement : postgres + mailpit)
- `npm` (pas yarn, pas pnpm)

## Mise en place locale

```bash
git clone https://github.com/pvollenweider/benevoles.git
cd benevoles
make dev-setup   # .env, npm install, docker (postgres + mailpit), migrations, seed
make dev         # démarre sur http://localhost:3000
```

Comptes créés par le seed :

| Rôle | Email | Mot de passe |
|------|-------|--------------|
| Super admin | `admin@local` | `admin` |
| Admin org | `org-admin@localhost` | `admin` |

Mailpit (capture emails) accessible sur http://localhost:8025.

`npm install` installe aussi un hook pre-commit (husky) : il lance `eslint --fix` sur les fichiers `*.ts` et `*.tsx` indexés (lint-staged), puis `tsc --noEmit`.

## Workflow

1. Ouvrir ou choisir une issue
2. Créer une branche : `git checkout -b feat/ma-fonctionnalite`
3. Développer et commiter (voir conventions ci-dessous)
4. Ouvrir une Pull Request vers `main`

Une correction de bug, un test, de la documentation ou un refactoring se propose par une PR, après avoir pris une issue (voir ci-dessous). Une **nouvelle fonctionnalité** ou un **changement de comportement** passe d'abord par une issue : décrivez le besoin et attendez la réponse du mainteneur avant d'écrire du code. Il décide de ce qui entre dans le produit ; le périmètre est décrit dans [PRODUCT.md](PRODUCT.md#core-loop-and-scope). Une proposition hors de ce périmètre reçoit `status:OUT-OF-SCOPE`, et l'issue est fermée avec une explication. Une PR de fonctionnalité sans issue acceptée peut être fermée sans relecture, quel que soit son auteur.

### Prendre une issue

Une personne extérieure peut prendre une issue en la demandant dans un commentaire (« I'd like to take this issue », « Je prends ce ticket »). Le workflow `.github/workflows/assign-on-request.yml` lui assigne alors l'issue, répond en anglais et en français, et mentionne le mainteneur, si toutes ces règles tiennent (`src/lib/assign-on-request.ts`) :

- l'issue est ouverte, sans assigné, et porte `good first issue` ou `help wanted`, les labels que le mainteneur pose sur ce qu'il ouvre aux contributeurs ;
- elle ne porte pas `auto-merge` : le mainteneur choisit lui-même le contributeur d'une issue de fusion automatique ;
- le commentaire est celui d'une personne (ni un bot, ni le mainteneur) et semble demander l'issue à la première personne : la détection est une heuristique sur le début du commentaire (600 premiers caractères), pas une preuve de consentement, et une demande qu'elle ne reconnaît pas reste à traiter à la main ;
- la personne n'a aucune autre issue assignée ni aucune PR ouverte dans le dépôt (une issue puis sa PR, avant la suivante) ;
- au plus 5 issues sont en cours chez des personnes autres que le mainteneur : au-delà, la demande reste sans assignation (`MAX_IN_PROGRESS`).

Quand la personne a déjà une issue ou une PR ouverte, ou que 5 issues sont en cours, le workflow le dit une fois en une phrase (pas de seconde réponse à la même personne sur la même issue) et n'assigne rien ; le mainteneur est mentionné, mais aucun mécanisme ne garantit qu'il répond. Sinon il se tait. Le workflow ne tient pas lieu de garantie : deux demandes simultanées sur la même issue sont mises en file, et une file de plus de deux demandes peut en perdre une, que la personne peut renouveler. Sa réponse est un texte fixe qui ne reprend rien de ce que la personne a écrit. Le commentaire n'est jamais passé à un shell, et le workflow ne lance aucun code de la personne.

Les PRs doivent passer la CI avant d'être fusionnées. Contrôles de `ci.yml` et leur équivalent local :

| Job CI | Contrôle | En local |
|--------|----------|----------|
| Draft content | Aucune source publique encore en brouillon | `node scripts/check-no-draft-content.mjs` |
| Type-check, lint & tests | `tsc --noEmit` | `make typecheck` |
| | ESLint | `make lint` |
| | Aucun fichier ni dépendance inutilisé, aucune dépendance ou commande non déclarée (knip, `knip.json`) | `make knip` |
| | Vitest et seuils de couverture | `npm run test:coverage` |
| | Dépendances de production sans avis `high` ou `critical`, hors exceptions datées de `src/lib/audit-exceptions.ts` | `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/check-prod-audit.mjs` |
| | `SECURITY.md` suit la version de `package.json` | `node scripts/check-security-md.mjs` |
| | Migrations compatibles avec la version précédente | `node scripts/check-migrations.mjs origin/main` |
| | Captures de la documentation à jour des écrans qu'elles montrent | `node scripts/check-doc-screenshots.mjs origin/main` |
| Build (Next.js) | Le `next build` du run, partagé par les jobs E2E et Lighthouse | `npm run build` |
| E2E (Playwright, 1/2) | Tests d'intégration sur un vrai PostgreSQL | `npm run test:integration` (avec `DATABASE_URL`) |
| E2E (Playwright, 1/2 et 2/2) | Tests Playwright, dont l'accessibilité (axe-core), répartis par fichier entre les deux jobs | `make e2e` |
| Lighthouse | Scores Lighthouse mobile et bureau des pages publiques, sur la base E2E : échoue sous 100 en accessibilité, bonnes pratiques et SEO, et sous 95 en performance sur bureau | `LHCI_FORM_FACTOR=mobile npx lhci collect --config=lighthouserc.cjs` (après `npm run build`, avec `DATABASE_URL` vers la base E2E) |

Les jobs E2E et Lighthouse ne construisent pas l'application : ils démarrent le build du job Build après avoir vérifié qu'il vient du même commit, des mêmes dépendances et des mêmes réglages publics (fonctionnement, relances et artefact manquant : [docs/deploiement.md](docs/deploiement.md#construction-partagée-en-ci)).

Le job « Lighthouse » mesure les pages publiques en mobile et en bureau, et échoue si une page descend sous 100 en accessibilité, bonnes pratiques ou SEO, ou sous 95 en performance sur bureau. Le tableau des scores est dans le résumé du run. Le détail (pages mesurées, ce qui ne fait qu'avertir, rapports) est dans [docs/maintenance.md](docs/maintenance.md#contrôle-lighthouse-en-ci).

`make typecheck` (ou `npm run typecheck`) régénère le client Prisma avant `tsc` : après un changement de schéma ou de branche, un client obsolète produit de faux échecs.

Tests E2E : `make e2e-up && make e2e-setup && make e2e` la première fois, puis `make e2e`. Ils tournent sur une base et une boîte mail dédiées (`docker-compose.e2e.yml`, ports 5433, 1026 et 8026), avec `.env.e2e` créé depuis `e2e/e2e.env.example`, jamais sur la base de développement. `npm run test:e2e` seul lance `next dev`, qui lit `.env`, donc la base de développement.

Plusieurs piles E2E à la fois (un dossier de travail par branche) : voir [docs/maintenance.md](docs/maintenance.md#piles-e2e-en-parallèle).

Deux projets Playwright : `chromium` (toute la suite, sauf `e2e/mobile/`) et `webkit-iphone` (seulement `e2e/mobile/`, moteur WebKit avec émulation d'iPhone 15, pour les comportements propres à Safari comme un bouton touché qui ne prend pas le focus). `make e2e` lance les deux ; il faut avoir installé WebKit une fois avec `npx playwright install webkit`. Pour ne lancer que les parcours mobiles : `node --env-file=.env.e2e node_modules/.bin/playwright test --project=webkit-iphone`. Un test qui dépend du toucher (`tap()`) va dans `e2e/mobile/`.

TypeScript est installé en deux versions côte à côte, selon la procédure officielle de TypeScript 7 : `@typescript/native` (TypeScript 7) fournit la commande `tsc` utilisée pour le type-check, et le paquet `typescript` pointe vers `@typescript/typescript6`, dont l'API reste nécessaire à typescript-eslint et au build Next.js. `tsc6` lance la vérification avec TypeScript 6 si besoin de comparer.

## Licence et droits des contributions

Le code est sous licence [GNU AGPL v3.0 seulement](LICENSE). Ces règles s'appliquent à toute contribution soumise à partir de leur publication.

- **Votre contribution est sous la même licence.** En ouvrant une pull request, vous placez votre contribution sous licence AGPL-3.0-only, comme le reste du code, et vous confirmez avoir le droit de le faire : vous détenez les droits sur ce que vous soumettez, ou son origine et sa licence le permettent (code d'un tiers, extrait copié, texte ou code produit par un outil). Si vous contribuez dans le cadre d'un emploi ou pour une organisation, vous confirmez y être autorisé. Une contribution dont vous ne pouvez pas répondre n'est pas fusionnée.
- **Vous gardez votre copyright.** Aucun droit n'est cédé au mainteneur.
- **En-tête des nouveaux fichiers.** Il est facultatif. N'y mettez pas le nom d'une autre personne. Si vous en ajoutez un, écrivez `SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app` (une attribution collective, qui ne désigne pas les titulaires précis des droits) et `SPDX-License-Identifier: AGPL-3.0-only`.
- **Outils d'IA.** Si vous utilisez un outil d'IA pour écrire du code ou du texte, vous restez responsable de ce que vous soumettez : relisez-le, et n'y laissez pas sciemment du code sous une licence incompatible avec l'AGPL-3.0.
- **Nom et logo.** La licence porte sur le code seulement : elle ne concède pas le nom et la marque « benevol.app », le logo, le domaine ni les données du service hébergé (voir la section Licence du [README](README.md)).
- **Qui décide.** Le mainteneur décide d'accepter ou non une contribution, et reste responsable de la direction du projet.

## Labels des issues

Une issue triée porte un label par axe, pas plus :

| Axe | Labels | Ce qu'il dit |
| --- | --- | --- |
| Type | `bug`, `enhancement`, `documentation`, `decision`, `epic`, `maintenance` | La nature du travail. `decision` : un choix à faire avant toute réalisation. `maintenance` : travail technique sans fonctionnalité visible. |
| Statut | `status:NOW`, `status:LATER`, `status:PREPARE`, `status:VALIDATE`, `status:OUT-OF-SCOPE` | `NOW` : défini, utile, à faire. `LATER` : gardé, pas maintenant (le propriétaire décide quand il bouge). `PREPARE` : préparer l'architecture seulement. `VALIDATE` : hypothèse à vérifier auprès des utilisateurs avant de construire. `OUT-OF-SCOPE` : hors du périmètre de benevol.app (voir `PRODUCT.md`), refusé ; l'issue est fermée avec une explication et gardée pour l'historique. |
| Domaine | `area:registration`, `area:event-management`, `area:day-of`, `area:communication`, `area:access`, `area:site`, `area:self-hosting`, `area:platform`, `area:business` | La partie du produit touchée en premier. |

Les domaines : `registration` (côté bénévole : inscription, page personnelle, attestation), `event-management` (côté organisateur : créneaux, postes, listes, membres, contreparties), `day-of` (présences, pointage, accueil), `communication` (emails, rappels, notifications), `access` (comptes d'organisation, rôles, droits, cycle de vie), `site` (site public, guides, vidéos, visibilité), `self-hosting`, `platform` (socle technique : build, navigateurs, sécurité, outillage d'accessibilité, internationalisation), `business` (service hébergé : tarifs, offres, mesures et retours).

- Une issue qui touche deux domaines prend celui du parcours principal. Un rappel envoyé le jour J est `communication` ; un droit d'accès à l'accueil est `day-of`.
- Un epic porte le statut de la prochaine action de l'ensemble, indépendamment de ses tickets. Les jalons (milestones) regroupent par thème ; ils ne disent rien de la priorité.
- Hors axes, au besoin : `security` (travail de sécurité ; un signalement de faille passe par `SECURITY.md`, pas par une issue publique), `good first issue` et `help wanted` (travail cadré et documenté, ouvert aux contributions), `dependencies` et `go` (posés par Dependabot).
- Les autres labels (`feature`, `amélioration`, `discussion`, `plus tard`, `phase:*`, `sprint-*`, `mvp`, `ui`, `ux`, `ops`…) sont anciens : ils restent sur les issues fermées pour l'historique, leur description le dit, et ne s'appliquent plus.
- Une issue qui vient d'être ouverte peut attendre son tri ; les modèles d'issue posent le type.

## Conventions de commit

Format : `type(scope): description courte`

| Type | Usage |
|------|-------|
| `feat` | Nouvelle fonctionnalité |
| `fix` | Correction de bug |
| `refactor` | Refactoring sans changement de comportement |
| `docs` | Documentation uniquement |
| `test` | Ajout ou correction de tests |
| `ci` | CI/CD, GitHub Actions |
| `ops` | Infrastructure, Docker, K8s |
| `chore` | Tâches diverses (dépendances, config) |
| `release` | Commit de version (`release: vX.Y.Z` : CHANGELOG, package.json, SECURITY.md…) |

Exemples : `feat(admin): multi-page PDF export`, `fix(timeline): broken mobile scroll`

Les messages de commit et les titres de PR sont rédigés en anglais, sur une ligne courte. Bon : `fix(members): clear phone and notes when the field is emptied`. À éviter : `Update file`, `WIP`, `changelog: …` (`changelog` n'est pas un type : la ligne du CHANGELOG va dans le commit du changement), et surtout la sortie d'un outil collée en message.

**Votre identité.** Avant le premier commit, vérifiez dans votre clone `git config user.name` et `git config user.email` : vos commits doivent porter votre nom et votre adresse, pas ceux d'une autre personne (une configuration reprise d'un autre projet, d'un outil ou de l'historique du dépôt est une erreur courante). Avant de pousser, relisez l'auteur avec `git log -1 --format='%an <%ae>'`, y compris quand un outil commite à votre place. N'ajoutez une ligne `Co-authored-by:` que pour une personne qui a vraiment participé.

## Structure du projet

```
src/
  app/
    [eventSlug]/            # Page publique d'un événement (organisation lue dans le sous-domaine, ?org= en dev)
      [pageSlug]/           # Pages personnalisées de l'événement
      success/              # Confirmation d'inscription
    my/[token]/             # Page personnelle du bénévole pour un événement
    mes-inscriptions/[token]/   # Page personnelle du bénévole pour toute l'organisation
    disponibilites/[token]/ # Disponibilités datées d'un événement
    confirmation/[token]/   # Confirmation de l'adresse email d'une inscription
    leader/[token]/         # Page du responsable de secteur
    waitlist/[token]/       # Confirmation d'une place de liste d'attente
    inscription/            # Inscription d'une organisation en libre-service
    doc/ fonctionnalites/ accessibilite/   # Pages publiques rendues depuis les .md (src/lib/doc-pages.ts)
    legal/                  # Confidentialité, conditions d'utilisation
    product-updates/        # Désabonnement des nouveautés produit
    admin/                  # Interface admin (protégée, scopée par org)
      dashboard/ events/ members/ search/ account/
      settings/             # admins (équipe, nom, slug, fuseau, convention), notifications, message-templates, activity, assistants
      assistants/autoriser/ # Consentement du connecteur MCP
      front-desk/           # Accès accueil limité à un événement
      two-factor/           # Second facteur du super admin
      keep/ reactivate/     # Procédure d'inactivité (sans session)
    super-admin/            # organizations, product-updates, health, profile, stats, journal, blocklist, inactivity, beta, video-feedback, use-org (rôle super_admin)
    .well-known/            # Métadonnées OAuth du connecteur MCP
    api/
      public/ admin/ super-admin/
      mcp/ oauth/           # Connecteur MCP (documentation publique et organisateur) et ses jetons OAuth
      cron/                 # reminders, outbox (emails en attente), bounces (rebonds différés), cleanup (purge RGPD), release-check, heartbeat (sauvegardes)
      health/               # Sonde Kubernetes
  components/               # admin/, super-admin/, public/, workload/, second-factor/, videos/, __tests__/ (*.react.test.tsx, jsdom)
  lib/                      # Logique métier pure et testée (__tests__/), notifications/
    prisma-org.ts           # Client Prisma scopé par organisation (getOrgClient)
    auth-guard.ts           # requireOrgSession(level), requireSuperAdmin, getOrgContext
    permissions.ts          # Matrice PERMISSIONS (Organisateur / Propriétaire)
    env.ts                  # Validation des variables d'environnement
  i18n/                     # Catalogue de textes : langue d'une page, fichiers convertis, fausse langue de test
  proxy.ts                  # Auth /admin et /super-admin, en-tête x-org-slug, redirections vers www, variante .md (convention Proxy de Next 16)
  __tests__/                # Tests de routes ; security/ : isolation cross-tenant
  __integration__/          # Tests contre un vrai Postgres (*.int.test.ts)
  generated/prisma/         # Client Prisma (généré, ne pas éditer)
messages/                   # Textes de l'interface et des emails, par langue, domaine et vue (docs/textes-et-langues.md)
prisma/                     # schema.prisma, migrations/, seed.ts
e2e/                        # Specs Playwright (dont accessibility.spec.ts), helpers/
scripts/                    # check-*.mjs (CI), seed-demo.ts, screenshots.mjs, retention-docs.ts
k8s/                        # Manifestes Kubernetes
k8s/gandi-webhook/          # Webhook DNS Gandi pour cert-manager (Go)
content/                    # Sources Markdown des pages publiques (src/lib/doc-pages.ts)
  pages/                    # Fonctionnalités, pages éditoriales et « Pour qui ? », tarifs, FAQ de l'accueil, accessibilité
  legal/                    # Accord de sous-traitance, liste des sous-traitants
  guide/                    # Documentation par tâche (#649), une page par fichier : /doc/<page> ; GUIDE_ADMIN.md et GUIDE_BENEVOLE.md, introductions de /doc/admin et /doc/benevole
  blog/                     # Articles du blog (#944) : /blog/<slug>
  ressources/               # Guides pratiques : /ressources/<slug>
```

## Base de données

Les migrations sont gérées par Prisma. La CLI Prisma (configurée par `prisma.config.ts`) ne charge pas `.env` : lui passer avec `node --env-file`. Pour modifier le schéma :

```bash
# 1. Modifier prisma/schema.prisma
# 2. Créer la migration
node --env-file=.env node_modules/.bin/prisma migrate dev --name ma-migration
# 3. Commiter schema.prisma ET le dossier migrations/
```

Ne jamais modifier les fichiers dans `src/generated/prisma/` : ils sont régénérés automatiquement.

Ne jamais modifier une migration déjà appliquée en production : Prisma enregistre une somme de contrôle de chaque migration appliquée, et le déploiement suivant échouerait.

En production, les migrations tournent sous `benevoles_owner`, propriétaire du schéma sans être superutilisateur ([docs/deploiement.md](docs/deploiement.md#rôles-postgresql)) : une migration ne crée ni extension, ni schéma, ni rôle. Une extension nouvelle se crée d'abord à la main en superutilisateur, avant la fusion. Une migration n'accorde aucun droit : l'application reçoit d'office la lecture et l'écriture des lignes des nouvelles tables.

### Migrations compatibles avec le déploiement progressif

Le déploiement applique les migrations une fois, dans un Job Kubernetes lancé avec la nouvelle image (`k8s/job-migrate.yaml`), avant de mettre à jour l'application ; les pods de l'application ne migrent pas au démarrage (`MIGRATE_ON_START=false`, alors que `docker-compose` garde la migration au démarrage). Kubernetes remplace ensuite l'ancien pod progressivement (`maxSurge: 1`, `maxUnavailable: 0`) : entre la migration et la fin du remplacement, **l'ancienne version du code tourne sur le nouveau schéma**. Si la migration échoue, le déploiement s'arrête et l'ancienne version continue de servir. Une migration doit donc rester compatible avec le code de la version précédente (principe *expand/contract*) :

- **ajouter** une colonne : nullable ou avec une valeur par défaut, jamais `NOT NULL` sans défaut dans la même version que le code qui la remplit ;
- **renommer** ou **changer le sens** d'une colonne : ajouter la nouvelle, écrire dans les deux, lire la nouvelle, et seulement dans une version suivante supprimer l'ancienne ;
- **supprimer** une colonne, une table ou une contrainte : uniquement quand plus aucune version déployée ne l'utilise (donc dans une release ultérieure) ;
- une migration qui ne peut pas respecter ces règles doit être déployée sans coexistence : passer ponctuellement `strategy` à `Recreate` dans `k8s/deployment.yaml` (courte coupure assumée), puis revenir à `RollingUpdate`.

La CI des PR vérifie ces règles (`scripts/check-migrations.mjs`, logique dans `src/lib/migration-safety.ts`) :

- une migration déjà présente sur `main` ne doit jamais être modifiée, supprimée ou renommée (Prisma en garde une empreinte, la production ne correspondrait plus au dépôt) ;
- une nouvelle migration qui supprime ou renomme une table ou une colonne, change un type, ou rend une colonne obligatoire sans défaut fait échouer la CI, sauf si elle contient une ligne `-- migration-safety: <pourquoi c'est sans risque>` (par exemple : colonne plus lue depuis la version précédente, déploiement en `Recreate`). Cette justification est relue avec la PR.

En local : `node scripts/check-migrations.mjs origin/main`.

## Erreurs d'API

Toutes les routes répondent en erreur avec `{ error: string, details?: … }` : `error` est un message en français affichable tel quel, `details` porte des données structurées si utile. Pour un échec de validation zod, utiliser `validationError(parsed.error)` (`src/lib/api-error.ts`), jamais `{ error: parsed.error.flatten() }`. Pour un 404 ou un 429, utiliser `notFoundResponse(message?)` et `tooManyRequestsResponse(message?, opts?)` du même module, sans changer le texte du message.

## Textes de l'interface

**Aucun texte affiché n'est écrit dans le code.** Écran, email, message d'erreur, nom lu par un lecteur d'écran, document à imprimer : la phrase va dans le catalogue (`messages/fr/`) et le code la lit avec `t("…")`, ou avec `frenchAnswers(…)` pour une réponse du serveur. ESLint refuse un texte en dur dans tout `src/`.

Des fichiers plus anciens en contiennent encore : ils sont listés, avec leur raison, dans `src/i18n/hard-coded-texts.mjs`. Cette liste ne fait que raccourcir : on n'y ajoute pas un fichier pour faire passer le contrôle, et on ne désactive pas la règle sur une ligne. Seule exception, `onPurpose` : ce que personne ne lit à l'écran (journal du serveur, valeur enregistrée, connecteur des assistants). Une phrase modifiée dans un fichier listé passe dans le catalogue si c'est possible dans le même changement.

ESLint ne voit pas tout : une phrase sans accent ni guillemet, rangée dans une constante, lui échappe. La règle vaut quand même.

Un fichier de textes par langue et par vue, dans un dossier par domaine (`messages/fr/events/event-form.json`). Ne jamais regrouper une langue dans un seul fichier, ni commiter un fichier généré ; pas de reformatage, de clés réordonnées ou de fichier de textes modifié sans rapport avec le changement. Règles et marche à suivre : [docs/textes-et-langues.md](docs/textes-et-langues.md).

**Proposer une langue** (allemand, italien, espagnol…) : commencez par une issue, puis suivez [docs/ajouter-une-langue.md](docs/ajouter-une-langue.md). On peut traduire sans savoir développer.

## Paramètres et limites par organisation

Ces règles gardent possible, plus tard, un droit ou une limite propre à une organisation, sans rien construire d'avance (#653).

- Un paramètre d'organisation est une colonne de `Organization` (ou l'une de ses colonnes JSON, comme `notificationSettings`). Un interrupteur de plateforme va dans `PlatformSetting`. Une variable d'environnement seule ne suffit pas pour un réglage que l'opérateur doit pouvoir changer sans redéployer.
- Une limite propre à une organisation est une constante nommée dans un module de `src/lib`, jamais un nombre écrit dans une route ou un composant. Elle est vérifiée côté serveur ; l'interface peut la rappeler, pas la porter seule.
- Une limite de débit par organisation utilise une clé `org:<id>:…`.
- Une même limite n'a qu'une définition : deux routes qui l'appliquent importent la même constante.
- Tous les emails passent par `sendNotification` (`src/lib/notifications/index.ts`), seul appelant des limites d'envoi.
- L'ouverture d'une option à une organisation passe par `canAdoptBeta` (`src/lib/beta-access.ts`) : elle ne ferme que les nouvelles adoptions, jamais ce qu'un événement utilise déjà.

## Tests

Toute correction de bug a son test Vitest de régression, toute fonctionnalité plusieurs cas. La logique testable va dans une fonction pure d'un module `src/lib/*.ts` plutôt que de rester dans une route ou un composant (voir `gantt-utils.ts`, `pdf-export-gantt.ts`, `sector-leaders.ts`). Les tests de composants sont dans `src/components/__tests__/*.react.test.tsx`, avec `@vitest-environment jsdom` en tête de fichier.

Les tests d'intégration (`src/__integration__`, `npm run test:integration`) tournent contre un vrai Postgres (`DATABASE_URL`) : application des migrations sur une base contenant déjà des données, file d'envoi sous concurrence et validée ou annulée avec la transaction métier, limites de débit partagées entre répliques. Ils sont ignorés sans `DATABASE_URL` et lancés par le job E2E de la CI. Toute migration qui transforme des données existantes doit y avoir son scénario.

La CI des PR lance les tests avec la couverture (`npm run test:coverage`) et échoue si elle passe sous les seuils de `vitest.config.mts`. Ces seuils suivent la couverture mesurée : les relever quand elle progresse, ne jamais les baisser pour faire passer une PR.

```bash
make test        # lance la suite Vitest
make typecheck   # vérifie les types TypeScript
make lint        # ESLint
make knip        # fichiers et dépendances inutilisés (knip.json)
make e2e         # tests end-to-end Playwright sur la stack E2E isolée (voir « Workflow »)
make sonar       # analyse SonarQube locale, facultative (docs/qualite-sonarqube.md)
```

Toute nouvelle route API admin doit être accompagnée d'un test d'isolation cross-tenant dans `src/__tests__/security/cross-tenant-isolation.test.ts`. Ces tests vérifient que la route utilise le client Prisma scopé (`db` de `requireOrgSession`) et non le client brut (`prisma`). L'import de `@/lib/prisma` est d'ailleurs refusé par ESLint dans le code admin ; si une route en a réellement besoin (modèle non rattaché à une organisation comme `Organization` ou `AdminUser`, vérification volontairement inter-organisations), désactiver la règle sur la ligne d'import avec la raison en commentaire.

Elle doit aussi figurer dans `PERMISSIONS` (`src/lib/permissions.ts`) avec son niveau, Organisateur ou Propriétaire ; `src/lib/__tests__/permissions.test.ts` échoue sinon. Une route réservée aux propriétaires appelle `requireOrgSession("owner")`.

## Documentation du dépôt

| Fichier | Rôle |
|---------|------|
| `content/pages/FEATURES.md`, `content/guide/GUIDE_ADMIN.md`, `content/pages/ACCESSIBILITE.md` | Sources des pages publiques (`/fonctionnalites`, `/doc/admin`, `/accessibilite`), déclarées dans `src/lib/doc-pages.ts` et copiées dans l'image par le `Dockerfile` |
| `content/guide/GUIDE_BENEVOLE.md` | Mot d'accueil du guide bénévole, rendu en tête de `/doc/benevole` : le guide est entièrement découpé en pages de `content/guide/`, dont `/doc/benevole` est l'index |
| `content/guide/*.md` | Documentation par tâche (#649), celle des bénévoles et des organisateurs, une page par fichier rendue à `/doc/<fichier>` ; le tableau des durées de conservation d'`exporter-et-conserver-ses-donnees.md` est généré par `npm run retention:docs` ; en-tête et règles d'écriture dans `content/guide/README.md`, dont la liste est générée par `npm run doc:index` depuis `src/lib/doc-units.ts` |
| `content/blog/*.md` | Articles du blog (#944), un par fichier `AAAA-MM-JJ-slug.md`, rendus à `/blog/<slug>`, listés sur `/blog` et dans le flux `/blog/feed.xml` (voir « Ajouter un article au blog ») |
| `docs/fonctionnalites.md` | Inventaire détaillé pour l'équipe |
| `DESIGN.md`, `PRODUCT.md` | Système visuel et contexte produit, à relire avant tout changement d'interface |
| `docs/accessibilite.md` | Vérifications d'accessibilité, à dater |
| `docs/retention.md` | Durées de conservation ; tableaux générés par `npm run retention:docs` depuis `src/lib/retention.ts` |
| `docs/configuration.md`, `docs/deploiement.md` | Variables d'environnement, déploiement et exploitation |
| `docs/maintenance.md` | Guide du mainteneur : publier une version, fusion automatique, contrôle Lighthouse, piles E2E en parallèle |
| `docs/architecture.md`, `docs/api.md`, `docs/roles-et-permissions.md` | Code, routes HTTP, rôles |
| `docs/rgpd/` | Dossier RGPD interne (non publié) |

Les guides et les pages publiques décrivent l'état actuel du produit, jamais « depuis la version X » : l'historique va dans `CHANGELOG.md`.

Les titres des pages publiques ont une ancre stable, le slug de leur texte (`/doc/creer-un-evenement#page-blanche`, `src/lib/heading-anchors.ts`). Les liens « Aide : … » des pages d'administration ouvrent une page de `content/guide/` (et, s'il est indiqué, un de ses titres) listée dans `src/lib/help-links.ts` : renommer ou supprimer une de ces pages ou un de ces titres demande de mettre ce fichier à jour dans le même changement (`src/lib/__tests__/help-links.test.ts` échoue sinon, comme pour un lien `](autre-page.md#ancre)` vers un titre qui n'existe plus).

### Principes de rédaction de la documentation

Pour toute section nouvelle ou réécrite des guides (`content/guide/GUIDE_ADMIN.md`, pages de `content/guide/`) :

- **La tâche d'abord** : le titre dit ce que la personne veut faire (« Créer une série de créneaux », « Gérer son inscription »), pas le nom d'un écran ou d'un composant. La première phrase dit où cela se passe et à quoi cela sert.
- **Des sections courtes** : une tâche par section, une procédure en étapes quand il y en a plusieurs, les cas rares dans les questions fréquentes. Une explication qui vaut pour plusieurs rôles est écrite une seule fois, au bon endroit, et les autres sections y renvoient par un lien.
- **La vidéo par son identifiant** : quand une vidéo de la bibliothèque montre cette tâche, ajouter sous le titre, sur sa propre ligne entourée de lignes vides, `<!-- video: ID -->` avec l'identifiant stable de `videos/catalog.json` (jamais son titre, sa durée ni son adresse : ils viennent du catalogue). La page publique en fait un encadré « Voir la vidéo : titre (durée) » si la vidéo est publiée et son film en ligne, et rien sinon : dans une fiche, un bouton qui ouvre le lecteur sur place ; dans un guide, un lien vers la bibliothèque ; GitHub n'affiche rien. Une vidéo au plus par section, et une seule fois par fichier. Un identifiant inconnu ou mal écrit fait échouer `src/lib/__tests__/doc-video-references.test.ts`.
- **L'état actuel seulement** : décrire ce que fait le produit aujourd'hui, jamais « depuis la version X » ni « nouveau » ; l'historique va dans `CHANGELOG.md`.
- **Un seul registre par page**, celui de son public (`PRODUCT.md`) : « vous » dans le guide organisateur et les pages pour les organisateurs ; « tu » dans les pages pour les bénévoles, comme dans le produit, ses emails et ses vidéos ; une page pour les deux rôles explique une fois, puis « Côté organisation » (vous) et « Côté bénévole » (tu).

### Ajouter un article au blog

Un article est un fichier Markdown de `content/blog/`, nommé `AAAA-MM-JJ-slug.md` (la date d'envoi, puis l'adresse de l'article : `/blog/slug`). Il commence par un en-tête `---` : `title` (l'objet de la newsletter tel qu'envoyé, emoji compris), `date` (`AAAA-MM-JJ`, la même que dans le nom du fichier), `summary` (une ou deux phrases de 70 à 160 caractères, tirées de l'ouverture de l'article, aussi la description de la page), et au besoin `version` (`2.3`, qui affiche le badge et renvoie vers ses notes sur `/nouveautes`) et `image` (une image PNG de 1200 x 630 servie par le site, sinon la carte du site). Le texte suit, sans titre `#` (la page affiche `title` en titre) ; les liens vers le site sont relatifs (`/doc/s-inscrire`, `/videos/ID`). L'index, la page, le plan du site et le flux Atom suivent sans autre changement ; `src/lib/__tests__/blog.test.ts` vérifie chaque fichier et chaque lien interne.

### Le CHANGELOG et la page Nouveautés

`CHANGELOG.md` est aussi la source de la page publique `/nouveautes` (`src/lib/changelog.ts`), écrite pour les organisateurs et les bénévoles :

- **Versions publiées seulement** : un titre `## [x.y.z] — AAAA-MM-JJ`. `[Unreleased]` n'est jamais affiché ; un titre sans numéro ou sans date valide est ignoré, son contenu avec lui.
- **Sections publiques** : « En bref », « Ajouté », « Modifié », « Amélioré », « Corrigé », « Corrections notables », « Supprimé », « Sécurité », « Accessibilité », « Fonctionnalités » (un titre qui commence ainsi compte : « Ajouté (repris de … ) »). Ce qui sert à installer ou développer benevol.app va dans « Mise à jour depuis x », « Infrastructure », « Refactoring » ou « Documentation », qui restent sur GitHub.
- **Une puce interne dans une section publique** (un test, un réglage de suivi des erreurs) se termine par `<!-- interne -->` : invisible sur GitHub, écartée de la page.
- **Pas de titre avant la première section d'une version** : un `####` placé là (entre `## [x.y.z]` et le premier `###`) est rendu en paragraphe gras, pour ne pas sauter un niveau de titre ; les `####` vont dans une section.
- **L'ancre d'une version** est son numéro (`/nouveautes#2.1.0`) : ne pas renommer une version publiée.

## Pour le mainteneur

Publier une version, la fusion automatique des contributions, le détail du contrôle Lighthouse et les piles E2E en parallèle sont dans [docs/maintenance.md](docs/maintenance.md).

## Signaler un bug de sécurité

Voir [SECURITY.md](SECURITY.md) : ne pas ouvrir d'issue publique.
