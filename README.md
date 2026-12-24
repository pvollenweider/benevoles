# benevol.app

benevol.app est un logiciel libre de planning pour bénévoles : l'association partage un lien, et chacun choisit ses créneaux depuis son téléphone, sans compte.

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL%20v3-blue.svg)](LICENSE)
[![Node.js 26](https://img.shields.io/badge/Node.js-26-green.svg)](https://nodejs.org/)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-support-ffdd00.svg)](https://buymeacoffee.com/benevol.app)

**[www.benevol.app](https://www.benevol.app)** · [Fonctionnalités](https://www.benevol.app/fonctionnalites) · [Tutoriels vidéo](https://www.benevol.app/videos) · [Documentation](https://www.benevol.app/doc) · [Tarifs](https://www.benevol.app/tarifs) · [Manifeste](https://www.benevol.app/manifeste)

> **In English.** benevol.app is free, open source software for planning volunteer shifts. An association creates its roles and shifts, then shares a link. Each volunteer picks shifts from a phone, with no account or password. The interface is in French.

## Trois façons de s'en servir

- **Utiliser le service hébergé.** Il est gratuit aujourd'hui, sans abonnement ni fonction payante : [demandez un espace](https://www.benevol.app/inscription), puis suivez [Créer son premier événement](content/guide/creer-son-premier-evenement.md). La page [Tarifs](https://www.benevol.app/tarifs) dit ce qui est compris et comment le projet est financé.
- **L'installer sur votre serveur.** Le code est libre, sous licence AGPL : suivre le [guide d'auto-hébergement](docs/auto-hebergement.md) (Docker Compose), avec [Déploiement](docs/deploiement.md) et [Configuration](docs/configuration.md) pour le détail, ou [l'essayer d'abord sur votre machine](#essayer-sur-votre-machine).
- **Contribuer.** [CONTRIBUTING.md](CONTRIBUTING.md) décrit la mise en place, les conventions et les tests ; le [démarrage rapide](#démarrage-rapide-dev) est plus bas.

Si vous utilisez benevol.app et voulez soutenir son développement, un café est toujours apprécié : [buymeacoffee.com/benevol.app](https://buymeacoffee.com/benevol.app).

## Essayer sur votre machine

Avec Docker, sans télécharger le code :

```bash
curl -fO https://raw.githubusercontent.com/pvollenweider/benevoles/main/docker-compose.essai.yml
docker compose -f docker-compose.essai.yml up
```

Au bout d'une minute environ, ouvrez http://localhost:3000/admin et connectez-vous avec `admin@example.org` et le mot de passe donnés dans l'encadré « benevol.app est prêt », à la fin de la sortie de la commande (à retrouver avec `docker compose -f docker-compose.essai.yml logs ready`). Il est tiré au hasard au premier lancement, comme les clés de l'application. Ce compte de super admin demande d'activer la double authentification : gardez une application d'authentification sous la main (Aegis, Google Authenticator, un gestionnaire de mots de passe). Créez ensuite une organisation depuis l'espace super admin. Les emails envoyés par l'application arrivent sur http://localhost:8025, sans quitter votre machine.

Retrouver l'encadré et le mot de passe plus tard :

```bash
docker logs benevoles-essai-ready-1
# Même encadré, mot de passe masqué, pour le copier dans un message ou une capture :
docker logs benevoles-essai-ready-1 2>&1 | sed 's/Mot de passe  .*/Mot de passe  [masqué]/'
```

Pour tout arrêter et effacer : `docker compose -f docker-compose.essai.yml down -v`.

Ce fichier sert à essayer, pas à installer : les ports ne répondent que sur votre machine, et l'image `latest` change à chaque mise à jour du service. Pour une vraie installation, suivre le [guide d'auto-hébergement](docs/auto-hebergement.md). Sur un Mac Apple Silicon, l'image (construite pour amd64) tourne en émulation, un peu plus lentement.

## Documentation

| Document | Destinataires |
|----------|---------------|
| [Guide bénévole](content/guide/README.md) | Personnes qui s'inscrivent comme bénévoles (une page par tâche, dans `content/guide/`) |
| [Guide organisateur](content/guide/GUIDE_ADMIN.md) | Organisateurs qui gèrent les événements |
| [Fonctionnalités](docs/fonctionnalites.md) | Liste exhaustive de tout ce que fait l'application |
| [Présentation des fonctionnalités](content/pages/FEATURES.md) | Page publique `/fonctionnalites`, par besoins |
| [Architecture](docs/architecture.md) | Découpage du code, multi-tenant, flux principaux |
| [Configuration](docs/configuration.md) | Toutes les variables d'environnement |
| [Auto-hébergement](docs/auto-hebergement.md) | Installer sa propre instance avec Docker Compose, pas à pas |
| [Déploiement](docs/deploiement.md) | Docker, Kubernetes, CI/CD, sauvegardes |
| [Double authentification](docs/double-authentification.md) | Second facteur du super admin : activation, codes de secours, réinitialisation d'urgence |
| [Rôles et permissions](docs/roles-et-permissions.md) | Bénévoles, admins, super admin, isolation entre organisations |
| [API](docs/api.md) | Routes HTTP de l'application |
| [Conservation des données](docs/retention.md) | Durées, déclencheurs et mécanismes de purge |
| [Accessibilité](content/pages/ACCESSIBILITE.md) | Déclaration publique (`/accessibilite`) ; vérifications : [docs/accessibilite.md](docs/accessibilite.md) |
| [Dossier RGPD](docs/rgpd/README.md) | Travail interne (non publié) : inventaire, sous-traitants, vérifications en production |
| [Contribuer](CONTRIBUTING.md) | Mise en place, conventions, tests |
| [Sécurité](SECURITY.md) | Signaler une vulnérabilité |
| [Changelog](CHANGELOG.md) | Historique des versions |

## Aperçu

- **Pour les bénévoles** : ouvrir le lien, choisir un ou plusieurs créneaux sur le planning, confirmer, sans compte ni mot de passe. Un lien personnel permet ensuite de retrouver ses créneaux, d'en changer ou de les ajouter à son agenda. Liste d'attente quand un créneau est complet, rappels par email.
- **Pour les organisateurs** : créer les postes et les créneaux (à la main, en série, depuis un modèle ou l'édition précédente), partager le lien, voir où il manque du monde, écrire aux personnes concernées, pointer les arrivées le jour J, imprimer les plannings, puis tirer le bilan et les heures.
- **Pour l'opérateur d'une instance** : chaque organisation a son espace isolé (événements, membres, équipe d'organisation). Le super admin gère les organisations, la santé du service et les nouveautés envoyées aux organisateurs.

Cette liste est volontairement courte. La présentation publique, par besoins, est dans [content/pages/FEATURES.md](content/pages/FEATURES.md) (page [/fonctionnalites](https://www.benevol.app/fonctionnalites)) ; l'inventaire détaillé, avec les fichiers concernés, est dans [docs/fonctionnalites.md](docs/fonctionnalites.md). Ce que l'outil ne fait pas, volontairement, figure en bas de la présentation publique.

## Captures d'écran

| Planning bénévole (ordinateur) | Planning bénévole (mobile) | Tableau de bord |
|---|---|---|
| ![Planning public d'un événement : les postes en lignes, les créneaux en barres colorées par jour, avec places restantes, liste d'attente, « Sur validation » et poste réservé](public/doc-img/public-timeline.png) | ![Planning public sur mobile, les créneaux du jour en barres colorées](public/doc-img/public-timeline-phone.png) | ![Tableau de bord de l'administration : « Ce qui demande votre attention », du plus urgent au moins urgent](public/doc-img/admin-dashboard.png) |

> Les captures de la documentation (`public/doc-img/`) viennent de l'événement de démonstration (`scripts/seed-demo.ts`) et se régénèrent avec `npm run screenshots` sur une stack locale, jamais en production. La procédure est dans l'en-tête de `scripts/screenshots.mjs`, les variables (`BASE_URL`, `DEMO_ORG`, `ONLY`, `PUBLIC_ONLY`) dans [docs/configuration.md](docs/configuration.md#scripts-et-tests).

## Stack

| Couche | Technologie |
|--------|-------------|
| Framework | Next.js 16 (App Router, React 19) |
| Base de données | PostgreSQL 19 + Prisma 7 |
| Auth | NextAuth v5 (credentials) |
| Email | Nodemailer (SMTP configurable) |
| Notifications push | Web Push (VAPID, optionnel) |
| Monitoring | Sentry (`@sentry/nextjs`) |
| Export | HTML print (PDF) |
| Styles | Tailwind CSS v4 |
| Runtime | Node.js 26 (voir `.nvmrc` ; CI et image Docker alignées) |

## Prérequis

- Node.js **26** (`nvm use`, version lue dans `.nvmrc`)
- Docker (pour la stack dev locale)

## Démarrage rapide (dev)

Tout est piloté par le `Makefile`. Une seule commande pour partir de zéro :

```bash
git clone <repo>
cd benevoles
make dev-setup   # .env, npm install, docker (postgres + mailpit), migrations, seed
make dev         # lance le serveur Next.js
```

Trois services exposés en dev :
- App : http://localhost:3000
- Mailpit : http://localhost:8025 (capture de tous les emails)
- Postgres : `localhost:5432` (`benevoles` / `benevoles`)

Comptes créés par le seed avec les valeurs de `.env.development.example` (sans elles, le seed prend `admin@localhost` / `change-me` par défaut, voir `prisma/seed.ts`) :

| Rôle | Email | Mot de passe | URL |
|------|-------|--------------|-----|
| Super admin | `admin@local` | `admin` | `/admin` |
| Admin org (org `default`) | `org-admin@localhost` | `admin` | `/admin` |

| Commande | Effet |
|----------|-------|
| `make help` | Liste toutes les tâches |
| `make dev` | `npm run dev` |
| `make dev-up` / `dev-down` / `dev-logs` | Démarre / arrête postgres + mailpit, suit leurs journaux |
| `make dev-reset` | ⚠ Supprime la DB locale et la réinitialise |
| `make db-migrate` | Applique les migrations (`prisma migrate deploy`) ; pour en créer une : `npm run db:migrate` |
| `make db-seed` / `db-studio` | Seed, Prisma Studio |
| `make test` / `lint` / `typecheck` | Qualité |
| `make e2e-up` / `e2e-setup` / `e2e` / `e2e-down` | Stack E2E isolée (`docker-compose.e2e.yml`, ports 5433, 1026 et 8026, fichier `.env.e2e`) et tests Playwright |

### Setup manuel (sans Make)

La CLI Prisma (configurée par `prisma.config.ts`) ne charge pas `.env` : on le lui passe avec `node --env-file`, comme le fait le `Makefile`.

```bash
docker compose -f docker-compose.dev.yml up -d
npm install --legacy-peer-deps
cp .env.development.example .env
openssl rand -base64 48   # coller dans AUTH_SECRET dans .env
node --env-file=.env node_modules/.bin/prisma migrate deploy
node --env-file=.env node_modules/.bin/prisma db seed
npm run dev
```

## Variables d'environnement

En développement, copier `.env.development.example` vers `.env` (prérempli pour la stack Docker). En production, le minimum à renseigner :

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/benevoles"
# 32 caractères minimum : openssl rand -base64 48
AUTH_SECRET="..."
# NextAuth v5 derrière un reverse proxy
AUTH_URL="https://votre-domaine.com"
AUTH_TRUST_HOST="true"
# Liens des emails, QR codes, domaine des organisations
NEXT_PUBLIC_APP_URL="https://votre-domaine.com"
# Obligatoire : le serveur refuse de démarrer sans elle (openssl rand -base64 32, à ne jamais perdre)
TOKEN_ENCRYPTION_KEY="..."
# Sans lui, /api/cron/* refuse toute requête
CRON_SECRET="..."
# Sans SMTP_HOST, chaque envoi d'email échoue
SMTP_HOST="smtp.votre-fournisseur.com"
SMTP_PORT="587"
SMTP_USER="..."
SMTP_PASSWORD="..."
EMAIL_FROM="Mon instance <notifications@votre-domaine.com>"
```

Toutes les variables, leurs défauts et leurs effets, ainsi que la rotation de la clé de chiffrement : [docs/configuration.md](docs/configuration.md).

## Scripts

| Commande | Description |
|----------|-------------|
| `npm run dev` | Serveur de développement (génère le client Prisma puis lance Next.js) |
| `npm run build` | Build de production |
| `npm start` | Démarrer le serveur de production |
| `npm run lint` | ESLint |
| `npm run typecheck` | Régénère le client Prisma puis `tsc --noEmit` |
| `npm test` | Tests unitaires et d'isolation (Vitest) |
| `npm run test:watch` / `test:coverage` | Vitest en continu / avec couverture |
| `npm run test:integration` | Tests sur un vrai PostgreSQL (`DATABASE_URL`), lancés par le job E2E de la CI |
| `npm run test:e2e` | Tests end-to-end (Playwright) ; `make e2e` les lance sur la stack E2E isolée |
| `npm run db:migrate` | Crée et applique une migration en développement (`prisma migrate dev`) |
| `npm run db:push` | Pousse le schéma sans migration (développement uniquement) |
| `npm run db:seed` | Créer super admin + org de démo |
| `npm run db:studio` | Interface graphique Prisma Studio |
| `npm run db:generate` | Régénérer le client Prisma |
| `npm run screenshots` | Génère les captures d'écran (`scripts/screenshots.mjs`) |
| `npm run retention:docs` | Régénère les tableaux de conservation de `content/guide/exporter-et-conserver-ses-donnees.md` et `docs/retention.md` depuis `src/lib/retention.ts` |
| `npm run doc:index` | Régénère la liste des pages de `content/guide/README.md` depuis les fichiers de `content/guide/` |

`db:migrate`, `db:push`, `db:seed` et `db:studio` ne chargent pas `.env` : exporter `DATABASE_URL` avant, ou passer par `make` (voir « Setup manuel »). Les commandes `dev`, `build`, `lint`, `typecheck`, `test`, `test:coverage` et `test:e2e` vérifient d'abord la version de Node (`scripts/check-node-version.mjs`).

En production, les migrations sont appliquées une fois par déploiement, par un Job Kubernetes lancé avant la mise à jour de l'application (voir [docs/deploiement.md](docs/deploiement.md#ordre-de-déploiement)).

## Tâches planifiées (cron)

Six endpoints, protégés par `Authorization: Bearer $CRON_SECRET` :

| Endpoint | Méthodes | Rôle | Fréquence |
|----------|----------|------|-----------|
| `/api/cron/reminders` | `GET`, `POST` | Rappels J-2, J-1 et Jour J (email et push) selon les paramètres de l'organisation ; expiration des offres de liste d'attente et promotion du suivant ; nouvel essai des emails en échec (file d'envoi) | toutes les heures ; ajout des nouvelles dates des séries « Venir chaque … » et email récapitulatif (#1921) |
| `/api/cron/outbox` | `POST` | Envoi des messages programmés arrivés à leur heure, puis des emails de la file arrivés à échéance, dont les emails groupés (« inscrit par un organisateur », désistements d'un même événement) qui attendent quelques minutes pour regrouper les créneaux ; sans lui, les messages programmés ne partent pas et les emails groupés partent au passage horaire des rappels | toutes les 5 minutes |
| `/api/cron/bounces` | `POST` | Rejets différés (#602) : lecture IMAPS de la boîte des notifications, rapprochement des avis de non-remise par `Message-ID`, puis enregistrement d'un refus définitif comme un refus immédiat. Sans réglage `IMAP_*`, ne fait rien | toutes les 15 minutes |
| `/api/cron/cleanup` | `GET`, `POST` | Purge RGPD : organisations désactivées depuis plus de 30 jours avec leurs comptes organisateurs, comptes organisateurs inactifs (désactivés ou invitation jamais acceptée) depuis plus de 30 jours, bénévoles orphelins, jetons de réinitialisation expirés, emails envoyés (en échec : après 30 jours), messages ciblés et messages programmés terminés de plus de 12 mois, compteurs de limites expirés, et les autres durées de [docs/retention.md](docs/retention.md) ; chiffrement des anciens liens personnels ; résumé quotidien des adresses à vérifier ; procédure d'inactivité des organisations et anonymisation des événements passés, si elles sont activées | une fois par jour |
| `/api/cron/release-check` | `GET`, `POST` | Instances auto-hébergées (#612) : compare la version déployée à la dernière release publique GitHub (sans jeton), prévient les super admins par email une fois par nouvelle version, affiche la dernière version connue sur `/super-admin/health`. Sans effet si `RELEASE_CHECK=off` (aucune requête sortante) | une fois par jour |
| `/api/cron/heartbeat` | `POST` | Signal de vie des tâches extérieures à l'application (`backup`, `backup-offsite`, `restore-test`), affiché sur `/super-admin/health` | à la fin de chaque sauvegarde réussie |

Durées de conservation : [docs/retention.md](docs/retention.md).

Si `CRON_SECRET` est vide, les endpoints refusent toutes les requêtes en production et n'acceptent que `localhost` en développement. `CRON_SECRET` est donc indispensable en production.

```bash
# Exemple crontab (CRON_SECRET défini dans l'environnement du crontab)
0 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://votre-domaine.com/api/cron/reminders
*/5 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://votre-domaine.com/api/cron/outbox
*/15 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://votre-domaine.com/api/cron/bounces
0 2 * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://votre-domaine.com/api/cron/cleanup
0 3 * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://votre-domaine.com/api/cron/release-check
```

Sur Kubernetes, `k8s/` fournit les CronJobs `app-reminders` (toutes les heures), `app-outbox` (toutes les 5 minutes), `app-bounces` (toutes les 15 minutes), `app-cleanup` (02:00 UTC), `app-release-check` (03:00 UTC), `postgres-backup` (`pg_dump` chiffré à 01:00 UTC, rétention 30 jours) et `backup-offsite` (copie des fichiers chiffrés vers Infomaniak Swiss Backup à 01:30 UTC, rétention 90 jours).

Avec Docker Compose, le service `cron` de `docker-compose.yml` fait ces cinq appels aux mêmes heures, sans cron de l'hôte ; les sauvegardes restent à mettre en place.

## Déploiement

### Docker Compose

```bash
docker compose up -d                       # première installation, après avoir écrit .env
git pull && docker compose up -d --build   # mise à jour
```

Installation complète, pas à pas (image publiée, HTTPS, sauvegarde, mise à jour) : [docs/auto-hebergement.md](docs/auto-hebergement.md).

`POSTGRES_PASSWORD` est obligatoire et PostgreSQL n'est pas publié sur l'hôte. Fichier `.env`, variables transmises, tâches planifiées et contrôle de santé : [docs/deploiement.md](docs/deploiement.md#docker-compose). Installation existante : [Mettre à jour une installation Compose existante](docs/deploiement.md#mettre-à-jour-une-installation-compose-existante).

**Depuis 2.x**, avec Docker Compose, la base passe à PostgreSQL 19 et ses données se copient une fois, **avant** la mise à jour : voir [Mise à jour depuis 2.x vers 3.0.0](docs/deploiement.md#mise-à-jour-depuis-2x-vers-300).

**Depuis 2.8.x**, sur Kubernetes, l'application et les migrations ont chacune leur rôle PostgreSQL : créer les rôles et les secrets `APP_DB_PASSWORD` et `MIGRATE_DB_PASSWORD` avant la mise à jour, voir [Mise à jour depuis 2.8.x](docs/deploiement.md#mise-à-jour-depuis-28x). Rien à changer avec Docker Compose.

**Depuis 2.7.x**, Docker Compose lance lui-même les tâches planifiées et demande `CRON_SECRET` dans `.env` : retirer d'abord du cron de l'hôte les appels à `/api/cron/*`, voir [Mise à jour depuis 2.7.x](docs/deploiement.md#mise-à-jour-depuis-27x).

**Depuis 2.5.x**, Docker Compose demande `POSTGRES_PASSWORD` et `AUTH_SECRET` avant la mise à jour, et chaque organisateur se reconnecte une fois : voir [Mise à jour depuis 2.5.x](docs/deploiement.md#mise-à-jour-depuis-25x).

**Depuis 2.2.x**, ajouter l'appel de `/api/cron/outbox` toutes les 5 minutes (CronJob `k8s/cronjob-outbox.yaml` sur Kubernetes) : voir [Mise à jour depuis 2.2.x](docs/deploiement.md#mise-à-jour-depuis-22x).

**Depuis une version 1.x**, suivre [Mise à jour depuis 1.x](docs/deploiement.md#mise-à-jour-depuis-1x) : clé de chiffrement obligatoire, migrations par un Job, deux manifestes supplémentaires.

### Kubernetes

Les manifestes sont dans `k8s/` (application, Job de migration, PostgreSQL, ingress, cron jobs, certificat wildcard via le webhook DNS Gandi de `k8s/gandi-webhook/`). Les migrations passent par un Job dédié, **avant** la mise à jour de l'application ; l'ordre complet des étapes, pour un déploiement manuel comme automatique, est dans [docs/deploiement.md](docs/deploiement.md#kubernetes).

Le CI/CD GitHub Actions (`.github/workflows/`) exécute le type-check, le lint et les tests, construit l'image (GHCR) puis déploie sur Kubernetes à chaque push vers `main`. La CI de pull request exécute en plus la couverture de tests, l'audit des dépendances de production (`npm audit --omit=dev --audit-level=high`), les contrôles `check-security-md.mjs` et `check-migrations.mjs`, les tests d'intégration sur PostgreSQL et les tests E2E Playwright (détail : [docs/deploiement.md](docs/deploiement.md#cicd)).

## Structure du projet

```
src/
├── app/
│   ├── page.tsx                          # Accueil : page du produit (domaine principal), événements publiés (sous-domaine d'org)
│   ├── [eventSlug]/                      # Page publique d'un événement (org = sous-domaine) ; [pageSlug]/, success/
│   ├── my/[token]/                       # Lien personnel du bénévole pour un événement
│   ├── mes-inscriptions/[token]/         # Lien personnel du bénévole pour toute l'organisation
│   ├── disponibilites/[token]/           # Disponibilités datées d'un événement
│   ├── confirmation/[token]/             # Confirmation de l'adresse email d'une inscription
│   ├── leader/[token]/                   # Lien personnel d'un responsable de secteur
│   ├── waitlist/[token]/confirm/         # Confirmation d'une place de liste d'attente
│   ├── inscription/                      # Inscription d'une organisation en libre-service
│   ├── doc/, fonctionnalites/, accessibilite/   # Pages de contenu rendues depuis les .md (src/lib/doc-pages.ts)
│   ├── legal/                            # Politique de confidentialité, conditions d'utilisation
│   ├── product-updates/unsubscribed/     # Désabonnement des nouveautés produit
│   ├── admin/                            # Administration d'une organisation
│   │   ├── dashboard/, events/, members/, search/, account/
│   │   ├── settings/                     # admins/ (équipe, nom, slug, convention, fuseau), notifications/, message-templates/, activity/, assistants/
│   │   ├── assistants/autoriser/         # Consentement du connecteur MCP
│   │   ├── front-desk/                   # Accès accueil limité à un événement
│   │   ├── two-factor/                   # Second facteur du super admin
│   │   └── login, forgot-password, reset-password, accept-invite/, keep/, reactivate/
│   ├── super-admin/                      # organizations/, health/ (santé du service), product-updates/, profile/, stats/, journal/, blocklist/, inactivity/, beta/, video-feedback/, use-org/
│   ├── .well-known/                      # Métadonnées OAuth du connecteur MCP
│   └── api/
│       ├── admin/                        # API protégée par org
│       ├── super-admin/                  # API super admin
│       ├── public/                       # API publique (inscriptions, liens personnels, push…)
│       ├── cron/                         # reminders, outbox, bounces, cleanup, release-check, heartbeat
│       ├── health/                       # Sonde Kubernetes (SELECT 1)
│       ├── mcp/                          # Connecteur MCP : documentation publique (docs/) et organisateur
│       ├── oauth/                        # Jetons et révocation OAuth du connecteur MCP
│       └── auth/                         # NextAuth
├── components/                           # admin/, public/, super-admin/, workload/, second-factor/, videos/, DayTimeline.tsx (timeline publique)
├── lib/
│   ├── auth-guard.ts, permissions.ts     # Gardes d'accès et rôles
│   ├── prisma-org.ts                     # Client Prisma scopé par organisation (getOrgClient)
│   ├── notifications/                    # sendNotification(), file d'envoi (outbox.ts), gabarits (templates/), canal email
│   ├── token-vault.ts                    # Empreinte et chiffrement des liens personnels
│   ├── env.ts, production-guards.ts      # Validation des variables au démarrage
│   ├── retention.ts                      # Durées de conservation (source unique)
│   └── …                                 # Règles métier (waitlist, gantt-utils, push, rate-limit…)
├── proxy.ts                              # Sous-domaine → en-tête x-org-slug, redirections vers www, variante .md, premier filtre d'auth
├── __tests__/                            # Tests de routes ; security/ : isolation cross-tenant
└── __integration__/                      # Tests sur un vrai PostgreSQL (npm run test:integration)
prisma/                                   # schema.prisma, migrations/, seed.ts
e2e/                                      # Tests Playwright
scripts/                                  # Captures, seed de démo, contrôles CI
k8s/                                      # Manifestes Kubernetes
k8s/gandi-webhook/                        # Webhook DNS Gandi pour cert-manager (Go)
content/                                  # Sources Markdown des pages publiques : pages/, legal/, guide/ (documentation par tâche, /doc/<page>), blog/
.github/workflows/                        # CI/CD
```

## Modèle de données

| Modèle | Description |
|--------|-------------|
| `Organization` | Tenant (org) avec slug unique, flag `active`, convention des bénévoles, option d'assurance de l'organisation, titre de la page publique et fuseau horaire |
| `AdminUser` | Compte d'administration : `admin` ou `organizer` rattaché à une org, ou `super_admin` sans org ; onboarding par token révocable |
| `Event` | Événement avec dates, statut, slug unique par org |
| `Shift` | Créneau horaire (rôle, capacité, statut, ordre) |
| `Volunteer` | Bénévole identifié par email ; porte les données propres à l'org (tags, notes, actif/inactif, `organizationId`) |
| `Registration` | Inscription bénévole ↔ créneau avec token d'édition unique (empreinte et copie chiffrée en base) et flags de rappels |
| `MemberInvite` | Token d'invitation d'un bénévole à un événement (FK vers `Volunteer`, révocable, réutilisable) |
| `PushSubscription` | Abonnement Web Push d'un bénévole (rattaché au bénévole, créé depuis son lien personnel) |
| `OrgSlugHistory` | Anciens slugs d'une organisation, pour rediriger les anciens liens |

Liste complète, avec les pages d'événement, responsables de secteur, jalons, journaux, file d'envoi et compteurs de limites : [docs/architecture.md](docs/architecture.md#modèle-de-données).

## Architecture multi-tenant

Chaque organisation dispose d'un client Prisma étendu (`getOrgClient`) qui limite à l'organisation toutes les opérations sur les modèles rattachés à une organisation (directement ou via leur événement) : lectures, modifications, suppressions et créations. Une ligne d'une autre organisation se comporte comme une ligne inexistante. Le code admin (`src/app/api/admin/**`, `src/app/admin/**`) n'a pas le droit d'importer le client brut (règle ESLint `no-restricted-imports`, exceptions justifiées fichier par fichier). Les tests de `src/__tests__/security/` et `src/lib/__tests__/prisma-org.test.ts` valident l'isolation.

L'organisation courante est déterminée par le sous-domaine (`[orgSlug].benevol.app`, injecté par `src/proxy.ts` dans l'en-tête `x-org-slug`). Sans sous-domaine d'organisation (localhost, `www`), le paramètre `?org=<slug>` joue le même rôle.

## Auteur

**benevol.app** a été créé et est maintenu par **Philippe Vollenweider**.

Copyright © 2026 Philippe Vollenweider.\
Distribué sous licence [GNU Affero General Public License v3.0](LICENSE).

Les contributions restent la propriété de leurs auteurs respectifs et sont placées sous la même licence (voir [CONTRIBUTING](CONTRIBUTING.md#licence-et-droits-des-contributions)), et les composants tiers restent soumis à leurs propres licences (voir [NOTICE](NOTICE)).

La licence porte sur le code seulement : elle ne concède pas le nom et la marque « benevol.app », son logo, le domaine benevol.app ni les données du service hébergé. Ils restent réservés : une version modifiée ou hébergée ailleurs ne peut pas les utiliser sans autorisation.

## Licence

[GNU Affero General Public License v3.0](LICENSE)
