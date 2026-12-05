# Guide de contribution

Merci de votre intérêt pour ce projet !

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

Lighthouse CI (#773) : le job mesure une URL par type de page publique (liste dans `lighthouserc.cjs`), en mobile puis en bureau, sur `next start` (le build du job Build) et la même base que les tests E2E. Le tableau des scores est dans le résumé du run, les rapports HTML dans l'artefact `lighthouse-reports` et sur le stockage public temporaire de Lighthouse (liens dans le journal). Le job échoue si une page descend sous 100 en accessibilité, bonnes pratiques ou SEO (mobile et bureau), ou sous 95 en performance sur bureau (et non 100 : un point perdu sur le runner partagé ne doit pas faire échouer un build). Deux catégories ne font qu'avertir : la performance mobile, que le runner partagé et `next start` sans la compression du site placent une vingtaine de points sous la production pour les pages les plus lourdes, et le SEO de la bibliothèque vidéo, en `noindex` voulu en CI faute de serveur de médias. Les deux mesures (mobile et bureau) sont toujours faites et publiées avant l'échec.

`make typecheck` (ou `npm run typecheck`) régénère le client Prisma avant `tsc` : après un changement de schéma ou de branche, un client obsolète produit de faux échecs.

Tests E2E : `make e2e-up && make e2e-setup && make e2e` la première fois, puis `make e2e`. Ils tournent sur une base et une boîte mail dédiées (`docker-compose.e2e.yml`, ports 5433, 1026 et 8026), avec `.env.e2e` créé depuis `e2e/e2e.env.example`, jamais sur la base de développement. `npm run test:e2e` seul lance `next dev`, qui lit `.env`, donc la base de développement.

Plusieurs piles E2E en parallèle (un dossier de travail par branche, ou un serveur déjà lancé sur 3100) : chaque dossier prend un numéro de pile, `E2E_SLOT=N` (1 à 9), et l'utilise pour toutes les commandes : `make E2E_SLOT=2 e2e-up e2e-setup e2e`. La pile N a ses propres ports (serveur 3100+10N, Postgres 5433+10N, SMTP 1026+10N, Mailpit 8026+10N, calculés par `scripts/e2e-slot.mjs`), son projet Docker (`benevoles-e2e-N`), ses containers et son fichier `.env.e2e.N` ; `make E2E_SLOT=2 e2e-down` n'arrête que celle-là. Sans `E2E_SLOT`, c'est la pile historique (slot 0), celle de la CI. Avant de lancer Playwright, `make e2e` vérifie (`scripts/e2e-port-guard.mjs`) que le port n'est pas tenu par un serveur lancé depuis un autre dossier : Playwright le réutiliserait et testerait un autre code sur d'autres données. Dans ce cas, il attend (un contrôle toutes les 30 s, 5 minutes au plus) sans l'arrêter, puis échoue en nommant le processus.

Deux projets Playwright : `chromium` (toute la suite, sauf `e2e/mobile/`) et `webkit-iphone` (seulement `e2e/mobile/`, moteur WebKit avec émulation d'iPhone 15, pour les comportements propres à Safari comme un bouton touché qui ne prend pas le focus). `make e2e` lance les deux ; il faut avoir installé WebKit une fois avec `npx playwright install webkit`. Pour ne lancer que les parcours mobiles : `node --env-file=.env.e2e node_modules/.bin/playwright test --project=webkit-iphone`. Un test qui dépend du toucher (`tap()`) va dans `e2e/mobile/`.

TypeScript est installé en deux versions côte à côte, selon la procédure officielle de TypeScript 7 : `@typescript/native` (TypeScript 7) fournit la commande `tsc` utilisée pour le type-check, et le paquet `typescript` pointe vers `@typescript/typescript6`, dont l'API reste nécessaire à typescript-eslint et au build Next.js. `tsc6` lance la vérification avec TypeScript 6 si besoin de comparer.

Les messages de commit et les titres de PR sont rédigés en anglais.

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

**Votre identité.** Avant le premier commit, vérifiez dans votre clone `git config user.name` et `git config user.email` : vos commits doivent porter votre nom et votre adresse, pas ceux d'une autre personne (une configuration reprise d'un autre projet, d'un outil ou de l'historique du dépôt est une erreur courante). Avant de pousser, relisez l'auteur avec `git log -1 --format='%an <%ae>'`, y compris quand un outil commite à votre place. N'ajoutez une ligne `Co-authored-by:` que pour une personne qui a vraiment participé.

## Structure du projet

```
src/
  app/
    [eventSlug]/            # Page publique d'un événement (organisation lue dans le sous-domaine, ?org= en dev)
      [pageSlug]/           # Pages personnalisées de l'événement
      success/              # Confirmation d'inscription
    my/[token]/             # Page personnelle du bénévole
    leader/[token]/         # Page du responsable de secteur
    waitlist/[token]/       # Confirmation d'une place de liste d'attente
    doc/ fonctionnalites/ accessibilite/   # Pages publiques rendues depuis les .md (src/lib/doc-pages.ts)
    legal/                  # Confidentialité, conditions d'utilisation
    product-updates/        # Désabonnement des nouveautés produit
    admin/                  # Interface admin (protégée, scopée par org)
      dashboard/ events/ members/ search/ account/
      settings/             # admins (équipe, nom, slug, fuseau, convention), notifications, message-templates, activity
    super-admin/            # organizations, product-updates, health, profile (rôle super_admin)
    api/
      public/ admin/ super-admin/
      cron/                 # reminders, outbox (emails en attente), bounces (rebonds différés), cleanup (purge RGPD), release-check, heartbeat (sauvegardes)
      health/               # Sonde Kubernetes
  components/               # admin/, super-admin/, public/, __tests__/ (*.react.test.tsx, jsdom)
  lib/                      # Logique métier pure et testée (__tests__/), notifications/
    prisma-org.ts           # Client Prisma scopé par organisation (getOrgClient)
    auth-guard.ts           # requireOrgSession(level), requireSuperAdmin, getOrgContext
    permissions.ts          # Matrice PERMISSIONS (Organisateur / Propriétaire)
    env.ts                  # Validation des variables d'environnement
  proxy.ts                  # Auth /admin et /super-admin, en-tête x-org-slug (convention Proxy de Next 16)
  __tests__/                # Tests de routes ; security/ : isolation cross-tenant
  __integration__/          # Tests contre un vrai Postgres (*.int.test.ts)
  generated/prisma/         # Client Prisma (généré, ne pas éditer)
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

Toutes les routes répondent en erreur avec `{ error: string, details?: … }` : `error` est un message en français affichable tel quel, `details` porte des données structurées si utile. Pour un échec de validation zod, utiliser `validationError(parsed.error)` (`src/lib/api-error.ts`), jamais `{ error: parsed.error.flatten() }`.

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
make e2e         # tests end-to-end Playwright sur la stack E2E isolée (voir « Workflow »)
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

## Publier une nouvelle version

Checklist à suivre à chaque changement de version :

1. **`CHANGELOG.md`** : `[Unreleased]` est complété à chaque PR fusionnée, étape par étape. À la release seulement, le nettoyer : une entrée par fonctionnalité telle qu'elle existe maintenant (fusionner les étapes successives), retirer les corrections de ce qui a été introduit depuis la dernière version publiée, puis vérifier qu'il ne manque rien et le renommer `[x.y.z] — AAAA-MM-JJ`. Omettre les chores purement internes (bump de dépendance, CI) sans impact utilisateur. Pour une version majeure, ouvrir la section par « Mise à jour depuis x » (voir 2.0.0).
2. **`package.json` et `package-lock.json`** : bump du champ `"version"` (les deux fichiers : `package-lock.json` a sa propre copie du numéro à la racine et dans `packages[""]`).
3. **`SECURITY.md`** : dans le même commit que le bump de `package.json`, mettre à jour la première ligne `X.Y.x` de la table « Versions supportées » à chaque changement de version mineure ou majeure (un correctif ne la change pas). **Vérifié en CI** (`scripts/check-security-md.mjs`, job « Type-check, lint & tests ») : la CI échoue si cette ligne ne correspond pas à la version majeure et mineure de `package.json`.
4. **`docs/fonctionnalites.md`** : vérifier que les fonctionnalités ajoutées ou retirées depuis la dernière relecture y figurent. Pas de vérification automatique : audit manuel périodique.
5. **`content/pages/FEATURES.md`** (page publique `/fonctionnalites`) : chaque fonctionnalité livrée y figure, aucune fonctionnalité non livrée n'y est annoncée (règle d'`AGENTS.md`).
6. **`content/guide/GUIDE_ADMIN.md` / `content/guide/*.md`** : décrivent uniquement l'état actuel du produit, jamais de langage « depuis la version x, … ». Ce sont aussi les pages publiques `/doc/admin` et `/doc/<page>` (même source) ; `/doc/benevole` et `/doc/admin` listent les pages de leur rôle.
7. **Changement incompatible** (variable obligatoire, manifeste, migration par Job) : section « Mise à jour depuis x » dans `docs/deploiement.md`, lien dans le README et en tête de la section du CHANGELOG.
8. **Nouvelle variable d'environnement** : `src/lib/env.ts` si elle doit être validée au démarrage, `docs/configuration.md`, `.env.example`, l'étape « Sync k8s secret » de `.github/workflows/deploy.yml` et le secret GitHub correspondant.
9. **Captures de la documentation** (`public/doc-img/`, utilisées par les guides et le README) : si des écrans ont changé, les régénérer sur une base jetable avec l'événement de démonstration (`scripts/seed-demo.ts` puis `npm run screenshots`, procédure en tête de `scripts/screenshots.mjs`), et relire les textes alternatifs. Hors release, la même règle s'applique à chaque PR qui modifie un écran montré (« Captures de la documentation » dans `AGENTS.md`, vérifiée en CI).
10. **Tag et release GitHub** : après fusion de la PR de release sur `main`, sur ce commit : `git tag -a vX.Y.Z -m "vX.Y.Z"`, `git push origin vX.Y.Z`, puis `gh release create vX.Y.Z --notes-file <extrait du CHANGELOG>`. Le déploiement part du push sur `main`, pas du tag. Le numéro affiché dans le pied de page public (`v{version}`) vient directement de `package.json` : rien à modifier à la main de ce côté.
11. Vérifier le déploiement (`gh run watch` sur le workflow *Build & Deploy* déclenché par le push sur `main`).
12. **Remercier les contributeurs externes** : lister les PR fusionnées depuis la version précédente dont l'auteur n'est ni le mainteneur ni un bot (`gh pr list --state merged --search "merged:>=AAAA-MM-JJ" --json number,author,title`, avec la date du tag précédent). Remercier chaque auteur par son compte GitHub, avec le lien vers sa PR, dans la section de la version du `CHANGELOG.md` et les notes de la release GitHub, dans l'article de blog de la version et dans l'email « Nouveautés » aux administrateurs. Un contributeur qui préfère son nom à son compte GitHub le dit dans sa PR.

## Fusion automatique des contributions

Une contribution extérieure peut être fusionnée sans attendre le mainteneur, dans un cadre étroit. Deux labels y servent, que seul le compte du mainteneur peut poser (personne d'autre n'a le droit d'étiqueter un ticket ou une PR de ce dépôt) :

- **`auto-merge`**, sur une issue : le mainteneur a choisi d'avance que la PR de cette issue peut être fusionnée sans lui. Il le réserve aux issues petites et sans risque.
- **`review-ok`**, sur une PR : son dernier commit a été relu (code correct, conforme à l'issue, tests, CHANGELOG, passe de sécurité). Un nouveau commit retire le label (un job séparé, sans file d'attente), et la soupape refuse de toute façon un commit qui n'est pas celui qui a été relu.

Quand une PR reçoit `review-ok`, le workflow `.github/workflows/auto-merge.yml` applique les règles de `src/lib/auto-merge-gate.ts` et fusionne seulement si toutes tiennent :

- la PR ferme une issue (`Closes #N`) de ce dépôt, ouverte, qui porte `auto-merge` et qui est assignée à l'auteur de la PR ;
- elle ne modifie que des fichiers de la liste `AUTO_MERGE_MODULES` (quelques modules de logique pure, nommés un par un : jamais une règle sur les noms, car un fichier sensible peut porter un nom banal, et dont tout le graphe d'imports est pur, ce qu'un test vérifie), des tests de `src/lib/__tests__/` et `CHANGELOG.md`, tous des fichiers ordinaires (ni lien symbolique, ni sous-module, ni exécutable, lus dans l'arbre Git du commit), ajoutés ou modifiés, jamais renommés ni supprimés ;
- son diff est lu en entier : les lignes affichées correspondent au décompte de GitHub, et aucune ligne ajoutée d'un module ou d'un test ne dépasse 400 caractères ;
- les lignes ajoutées d'un module n'emploient aucun des identifiants qui donnent accès à l'environnement, au réseau, à un processus ou à du code construit à l'exécution (`process`, `fetch`, `globalThis`, `Function`, `constructor`, `this`, séquences d'échappement…), ne construisent aucun nom par concaténation de chaînes ni ne lisent de propriété par une clé écrite en chaîne, n'écrivent aucune URL et ne se terminent par aucun antislash (qui continue une chaîne à la ligne suivante) ; celles d'un test obéissent aux mêmes interdits sur les globaux, les processus, le réseau, l'écriture disque, le chargement de modules à l'exécution (`vi.importActual`, `vi.doMock`) et les chaînes construites, sans interdire `this` ni les séquences d'échappement, et acceptent les URL des domaines d'exemple ; celles de `CHANGELOG.md` ne contiennent ni balise HTML (hors `<!-- interne -->`) ni lien à schéma script (en ligne ou en définition de référence) ;
- ses nouveaux imports, lus sur le fichier entier et comparés à ceux du commit de base (une mention dans un commentaire ou une chaîne compte aussi, et un commentaire entre `from` ou `import` et le module, ou un antislash dans le nom d'un module, est refusé, même s'il figurait déjà dans le fichier : on refuse dans le doute), ne visent que d'autres modules de la liste ; pour un test : le lanceur de tests, quelques modules Node de lecture et le code testé, c'est-à-dire n'importe quel module de `src/lib` ;
- elle change 200 lignes et 15 fichiers au plus ;
- les contrôles requis sont verts sur son dernier commit, rapportés par GitHub Actions (le nom d'un contrôle ne suffit pas), aucun autre n'a échoué, et la branche est à jour ;
- `review-ok` a été posé par le compte du mainteneur sur le commit qui est fusionné.

Quand une règle n'est pas satisfaite, le workflow écrit ses raisons dans la PR et elle attend le mainteneur. Si l'API ou un droit manque, le job échoue visiblement et rien n'est fusionné ; sans le secret `AUTO_MERGE_TOKEN`, il le dit et ne fusionne rien.

Ces règles sont du code fixe : elles ne lisent jamais le contenu de la PR comme des consignes, seulement des faits donnés par GitHub (états, auteurs, chemins, modes, tailles, contrôles) et des motifs fixes sur le texte. **Ce sont des garde-fous contre l'accident et l'évidence, pas une frontière de sécurité.** Elles empêchent qu'un clic sur `review-ok` fasse fusionner un workflow, une dépendance, un module sensible, une PR périmée ou un code qui appelle le réseau ou l'environnement. Elles ne peuvent pas arrêter un contributeur déterminé qui obscurcit son code (un nom construit à partir de variables passe des motifs sur du texte), ni un changement de logique, une expression régulière coûteuse ou une boucle lente. Ce qui protège vraiment, ce sont des choix humains : le mainteneur choisit l'issue, y assigne le contributeur et pose lui-même `review-ok` sur le commit qu'il a relu. Les jobs de CI qui lancent les tests ne reçoivent aucun secret, hors le jeton du job pour tirer les images de service (un test le vérifie pour `ci.yml` et `deploy.yml`). La décision est prise deux fois à quelques secondes d'écart, sur le commit de tête et le commit de base lus par leur identifiant. Reste une fenêtre de quelques secondes pendant laquelle un label ou une issue peut changer : GitHub ne permet pas de fusion atomique sur ces faits, `--match-head-commit` lie seulement le code, et la règle de `main` exige de toute façon la CI verte. Le workflow s'exécute avec le code de `main`, jamais avec celui de la PR.

Pour étendre le périmètre, le mainteneur ajoute un module à `AUTO_MERGE_MODULES` par une PR ordinaire : ce fichier ne peut jamais être modifié par une fusion automatique.

La fusion utilise le secret `AUTO_MERGE_TOKEN` (un jeton du mainteneur, pour que le push sur `main` lance le déploiement), donné à la seule étape de fusion. Sans ce secret, le workflow indique, quand toutes les règles tiennent, qu'il ne fusionne rien ; quand une règle échoue, il écrit seulement ses raisons dans la PR.

## Signaler un bug de sécurité

Voir [SECURITY.md](SECURITY.md) : ne pas ouvrir d'issue publique.
