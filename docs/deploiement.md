# Déploiement

Trois modes : développement local, Docker Compose, Kubernetes. Les variables d'environnement sont décrites dans [configuration.md](configuration.md).

## Développement local

```bash
make dev-setup   # .env, npm install, postgres + mailpit, migrations, seed
make dev
```

`docker-compose.dev.yml` fournit PostgreSQL et Mailpit (capture des emails sur http://localhost:8025). Voir le [README](../README.md) pour les comptes de démonstration.

## Image Docker

Le `Dockerfile` est multi-étapes (`node:26-alpine`) :

1. `deps` : `npm ci`
2. `prisma-cli` : installe la CLI Prisma pour les migrations à l'exécution
3. `builder` : `prisma generate` puis `npm run build`. `DATABASE_URL` et `AUTH_SECRET` reçoivent des valeurs factices pendant le build. `NEXT_PUBLIC_SENTRY_DSN` et `GIT_SHA` (affiché sur la page Santé du service) sont des arguments de build, `SENTRY_AUTH_TOKEN` un secret de build (`sentry_auth_token`)
4. `runner` : sortie `standalone` de Next.js, utilisateur non root, port 3000. Copie aussi `prisma/`, `prisma.config.ts` et les sources des pages de contenu (`content/guide/GUIDE_ADMIN.md`, `content/guide/GUIDE_BENEVOLE.md`, `content/pages/FEATURES.md`, `content/pages/ACCESSIBILITE.md`, `CHANGELOG.md`, les autres pages publiques de `content/` comme `content/pages/TARIFS.md`, `content/pages/FAQ-ACCUEIL.md` ou `content/legal/SOUS-TRAITANTS.md` : liste exacte dans le `Dockerfile`), les pages de documentation (`content/guide/`) et les articles (`content/blog/`), lues à la requête, ainsi que `doc-lastmod.json` (`{}` si le build ne l'a pas reçu) : toute nouvelle page de contenu s'ajoute au `Dockerfile`

Les fichiers copiés dans l'image appartiennent à root : l'utilisateur `nextjs`, sous lequel tourne le serveur, les lit sans pouvoir les modifier. Il n'écrit que dans `/tmp` et dans deux dossiers de cache créés vides pour lui, `.next/cache` (images redimensionnées, 200 Mio au plus) et `.next/server/route-cache` ; l'image tourne donc telle quelle avec Docker Compose, sans volume. Sur Kubernetes, ces trois chemins sont des volumes et le reste est en lecture seule (voir [Restrictions des pods](#restrictions-des-pods)).

Au démarrage, `docker-entrypoint.sh` attend PostgreSQL, exécute `prisma migrate deploy` sauf si `MIGRATE_ON_START=false`, puis lance `node server.js` et, en arrière-plan, le préchauffage de ses pages publiques (voir [Préchauffage avant la mise en service](#préchauffage-avant-la-mise-en-service)). Avec Docker Compose, les migrations s'appliquent donc au démarrage de l'application. Sur Kubernetes, les pods de l'application ont `MIGRATE_ON_START=false` : c'est le Job de migration qui les applique, une seule fois par déploiement (voir ci-dessous).

### Images publiées

Le paquet `ghcr.io/pvollenweider/benevoles` est public : `docker pull` ne demande pas de compte. Images construites pour amd64 seulement (un Mac Apple Silicon les émule).

- `sha-<7 premiers caractères du commit>` : une image par push sur `main`, contrôles réussis ou non. Seules celles dont les contrôles passent sont déployées.
- `latest` : l'image qui tourne sur benevol.app, déplacée par `deploy.yml` après un déploiement réussi, jamais à la construction ; « Refuse an older version » l'empêche de revenir en arrière.

Une installation qui dure épingle un `sha-…` ou un digest (`docker inspect --format '{{index .RepoDigests 0}}' <image>`) : un `latest` qui bouge applique les migrations au `pull` suivant. `docker-compose.essai.yml` (#1333) utilise `latest` pour un essai local, décrit dans le README (« Essayer sur votre machine »).

## Docker Compose

Pour installer une instance pas à pas (image publiée, HTTPS avec un sous-domaine par organisation, première connexion, sauvegarde, restauration, mise à jour), suivre [auto-hebergement.md](auto-hebergement.md). Cette section décrit ce que fait `docker-compose.yml`.

Nouvelle installation : placer les secrets dans un fichier `.env` à côté de `docker-compose.yml` (lu par Compose, à ne jamais commiter), puis lancer la stack.

```bash
( umask 077; cat > .env <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 32)
AUTH_SECRET=$(openssl rand -base64 48)
TOKEN_ENCRYPTION_KEY=$(openssl rand -base64 32)
CRON_SECRET=$(openssl rand -base64 32)
EOF
)
docker compose up -d
```

`TOKEN_ENCRYPTION_KEY` est à conserver (voir « Mise à jour depuis 1.x »), `POSTGRES_PASSWORD` aussi : PostgreSQL l'enregistre à la création du volume.

`docker-compose.yml` lance PostgreSQL 19 et l'application (`build: .`) sur `127.0.0.1:3000` : l'application n'est joignable que depuis la boucle locale de l'hôte. PostgreSQL n'est joignable que par l'application, sur le réseau interne de Compose : aucun port n'est publié sur l'hôte. Sans `POSTGRES_PASSWORD`, Compose refuse de démarrer ; il n'y a pas de valeur par défaut. L'application reçoit `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` et `POSTGRES_HOST` plutôt qu'une URL : `docker-entrypoint.sh` construit `DATABASE_URL` (`scripts/database-url.mjs`, chaque partie encodée), donc tout caractère est accepté dans le mot de passe et les deux services reçoivent toujours le même. Dans `.env`, entourer de guillemets simples une valeur qui contient `$`, `#` ou une espace ; un mot de passe hexadécimal évite la question. Une `DATABASE_URL` fournie explicitement (Kubernetes, base externe) est utilisée telle quelle.

Ce qu'il ne fait pas :

- Il transmet `AUTH_URL` (par défaut la valeur de `NEXT_PUBLIC_APP_URL`) et, seulement si elles sont définies dans `.env` ou dans le shell, `AUTH_TRUST_HOST`, `EMAIL_REPLY_TO`, `APP_TIME_ZONE`, `TRUSTED_PROXY_HOPS`, `TOKEN_ENCRYPTION_KEY_ID`, `TOKEN_ENCRYPTION_PREVIOUS_KEYS`, `SITE_NAME`, `CONTACT_EMAIL`, `SUPPORT_URL`, `HOSTED_SERVICE`, `SIGNUP`, `RELEASE_CHECK`, `OPERATOR_ALERT_EMAIL`, les variables VAPID et `SENTRY_DSN`. Toute autre variable de [configuration.md](configuration.md) est à ajouter dans la section `environment`.
- `AUTH_SECRET` n'a pas de valeur par défaut : sans lui, Compose refuse de démarrer, comme pour `POSTGRES_PASSWORD`. Une valeur d'exemple ou trop simple est refusée au démarrage de l'application (`src/lib/production-guards.ts`).
- `CRON_SECRET` n'a pas de valeur par défaut : sans lui, Compose refuse de démarrer. Le service `cron` (`scripts/compose-cron.sh`) appelle l'application sur le réseau interne de Compose, aux mêmes heures UTC que les CronJobs de Kubernetes : `/api/cron/outbox` toutes les 5 minutes, `/api/cron/reminders` toutes les heures, `/api/cron/bounces` toutes les 15 minutes, `/api/cron/cleanup` à 02:00, `/api/cron/release-check` à 03:00 (voir [Tâches planifiées](../README.md#tâches-planifiées-cron) dans le README). Il démarre quand l'application est saine et écrit une ligne par appel : `docker compose logs cron`. Un cron de l'hôte qui appelait déjà ces endpoints est à retirer. Les sauvegardes de la base ne sont pas incluses.
- L'application a un contrôle de santé (`/api/health` : le serveur répond et joint la base) : `docker compose ps` l'affiche « healthy », et `docker compose up -d --wait` rend la main quand elle l'est.
- Le premier super admin peut être créé au démarrage à partir de `ADMIN_EMAIL` et `ADMIN_PASSWORD` dans `.env` (et `ADMIN_NAME` pour son nom), sans passer par un checkout : les définir avant `docker compose up -d`, puis se connecter par la page habituelle. Le compte n'est créé qu'une fois, tant qu'aucun super admin n'existe ; changer `ADMIN_PASSWORD` ensuite ne le modifie pas. Détails : [configuration.md](configuration.md#premier-super-admin-auto-hébergement).
- Il n'exécute pas le seed, et l'image ne contient pas `tsx` : pour l'organisation `default`, son admin et l'événement de démonstration, lancer le seed depuis un checkout, sur l'hôte, avec les variables `ADMIN_*` et `ORG_ADMIN_*`, le temps d'un accès local à la base (ci-dessous) :

  ```bash
  set -a; . ./.env; set +a
  DATABASE_URL="$(POSTGRES_HOST=127.0.0.1 node scripts/database-url.mjs)" \
  NODE_ENV=production ADMIN_EMAIL=… ADMIN_PASSWORD=… ORG_ADMIN_EMAIL=… ORG_ADMIN_PASSWORD=… npm run db:seed
  ```

  Avec `NODE_ENV=production`, le seed refuse de s'exécuter si l'un des deux mots de passe manque ou ne respecte pas les règles des mots de passe (10 caractères, majuscule, minuscule, chiffre, caractère spécial), avant d'écrire quoi que ce soit. Relancé sur des comptes existants, il remet leurs mots de passe et ferme leurs sessions ouvertes.

### Exposition et adresse des visiteurs

L'application n'écoute que sur la boucle locale de l'hôte (`127.0.0.1:3000`) : elle n'est joignable ni depuis le réseau local, ni depuis Internet. Installer un proxy inverse sur le même hôte (nginx, Caddy, Traefik…), qui écoute en 443 et transmet à `127.0.0.1:3000`.

Ne jamais publier directement le port 3000 sur une interface publique. Les limites de débit par adresse (connexion, inscription, mot de passe oublié, invitations…) lisent `X-Forwarded-For`, avec `TRUSTED_PROXY_HOPS` à 1 par défaut : sans proxy de confiance devant l'application, un client qui atteint directement le port 3000 peut forger cet en-tête et obtenir un compteur neuf à chaque requête.

Pour un proxy installé sur une autre machine, l'exposition est une modification volontaire : publier sur une interface privée (jamais `0.0.0.0`), limiter l'accès au proxy par un pare-feu ou un réseau dédié, et déclarer le nombre de proxys. Exemple de `docker-compose.override.yml` :

```yaml
services:
  app:
    ports:
      - "10.0.0.5:3000:3000"
    environment:
      AUTH_URL: https://benevoles.example.org
      AUTH_TRUST_HOST: "true"
      TRUSTED_PROXY_HOPS: "1"
```

`TRUSTED_PROXY_HOPS` compte depuis la droite de `X-Forwarded-For` : 1 quand le proxy le plus proche ajoute l'adresse du visiteur, 2 si un répartiteur de charge ajoute encore une entrée devant. Une valeur trop grande fait remonter une entrée que le client a pu fournir.

### Accès ponctuel à la base

- Une requête SQL, sans rien ouvrir : `docker compose exec postgres psql -U benevoles benevoles` (connexion locale au conteneur).
- Une commande Prisma dans le conteneur de l'application, qui n'a pas `DATABASE_URL` hors du démarrage : `docker compose exec app sh -c 'DATABASE_URL="$(node scripts/database-url.mjs)" ./node_modules/.bin/prisma migrate status'`.
- Un outil sur l'hôte (seed, client graphique, `pg_dump` local) : copier `docker-compose.override.example.yml` en `docker-compose.override.yml`, puis `docker compose up -d`. PostgreSQL est alors publié sur `127.0.0.1:5432` uniquement, jamais sur le réseau ; la stack de développement utilise le même port, les deux ne tournent pas ensemble. Supprimer la copie et relancer `docker compose up -d` une fois terminé.

### Mettre à jour une installation Compose existante

Le fichier publiait PostgreSQL sur le port 5432 de toutes les interfaces de l'hôte, avec le mot de passe `benevoles`. Il ne le publie plus et exige `POSTGRES_PASSWORD`. Sur un volume existant, **changer `POSTGRES_PASSWORD` ne change pas le mot de passe enregistré par PostgreSQL** : il n'est lu qu'à la création du volume. Ne jamais supprimer le volume `benevoles_postgres_data` pour appliquer ce changement, il contient toutes les données.

1. Sauvegarder : `docker compose exec -T postgres pg_dump -U benevoles benevoles | gzip > benevoles-avant-mot-de-passe.sql.gz`.
2. Choisir le nouveau mot de passe et l'enregistrer dans PostgreSQL, sans qu'il apparaisse dans l'historique ni dans la liste des processus : `docker compose exec postgres psql -U benevoles benevoles -c '\password benevoles'` (saisi deux fois). L'application en place n'ouvre plus de nouvelle connexion jusqu'à l'étape 4 : enchaîner les étapes.
3. Écrire le même mot de passe dans `.env` : `POSTGRES_PASSWORD=…`.
4. `git pull && docker compose up -d --build` : l'application se reconnecte avec le nouveau mot de passe et le port 5432 n'est plus publié (`docker compose ps` ne l'affiche plus).

Si le mot de passe de `.env` et celui de PostgreSQL diffèrent, l'application s'arrête au démarrage sur une erreur d'authentification : refaire l'étape 2 avec la valeur de `.env`. Si le port était ouvert vers l'extérieur, considérer l'ancien mot de passe comme connu et vérifier le contenu de la base (comptes `AdminUser` en particulier).

Le fichier lance aussi les tâches planifiées (service `cron`) et exige pour cela `CRON_SECRET` dans `.env`. Avant `docker compose up -d --build` : y écrire la valeur que votre cron de l'hôte utilise déjà, ou une nouvelle (`openssl rand -base64 32`), et retirer d'abord du cron de l'hôte les appels à `/api/cron/*`. Ne pas laisser les deux tourner : chaque tâche serait appelée deux fois, et des rappels pourraient partir en double.

## Kubernetes

Manifestes dans `k8s/`, namespace `benevoles` ; la copie hors site des sauvegardes a le sien, `benevoles-offsite` :

| Fichier | Objets | Appliqué par `deploy.yml` | Contenu |
|---------|--------|---------------------------|---------|
| `namespace.yaml` | Namespace `benevoles` | non | Objet de cluster, appliqué à la main ; niveau Pod Security `baseline` imposé (`pod-security.kubernetes.io/enforce`), voir « Accès du workflow aux secrets et au cluster » ci-dessous |
| `rbac-ci-deployer.yaml` | ServiceAccount `ci-deployer`, Secret `ci-deployer-token`, Role et RoleBinding `ci-deployer` | non | Compte de déploiement du workflow, limité au namespace `benevoles` ; appliqué à la main, voir « Accès du workflow aux secrets et au cluster » ci-dessous |
| `secret.yaml` | Secret `benevoles-secret` | non | Modèle incomplet ; le secret réel est régénéré par le workflow (voir [configuration.md](configuration.md#secrets-kubernetes)) |
| `postgres.yaml` | PVC `postgres19-pvc` (5 Gi), Deployment `postgres-19`, Service `postgres` ; l'ancien Deployment `postgres` (16, arrêté) et son PVC `postgres-pvc` | oui | PostgreSQL 19. Le Service choisit le serveur par le label `pg-major` ; l'ancien garde ses données 90 jours (voir [plan-migration-postgres-19.md](plan-migration-postgres-19.md)) |
| `job-migrate.yaml` | Job `benevoles-migrate` | oui, avant l'application | `prisma migrate deploy` avec l'image déployée, sous le rôle `benevoles_owner` (voir « Rôles PostgreSQL » ci-dessous) ; `backoffLimit: 0`, 300 s au plus |
| `deployment.yaml` | Deployment `benevoles-app` | oui, en dernier | 1 réplica, mise à jour progressive sans indisponibilité, clés de `benevoles-secret` données une à une (voir [configuration.md](configuration.md#secrets-kubernetes)), limites 500m CPU et 512 Mi, sonde de disponibilité sur `/api/health/ready` (après le préchauffage), sonde de vie sur `/api/health` |
| `networkpolicy.yaml` | NetworkPolicies `default-deny-ingress`, `app-from-traefik`, `media-from-traefik`, `acme-solver-from-traefik`, `postgres-from-clients`, et pour les sorties `postgres-no-egress`, `media-no-egress`, `migrate-egress`, `cron-egress`, `backup-egress`, `app-egress` | oui, avant la migration ; retirées si le déploiement échoue ensuite | Entrées refusées par défaut dans le namespace, sorties limitées pour chaque pod, voir « Isolation réseau » ci-dessous |
| `service.yaml`, `ingress.yaml` | Service et Ingress `benevoles-app` | oui | Exposition via Traefik pour `*.benevol.app`, `benevol.app` et `www.benevol.app`, TLS `benevol-app-wildcard-tls`, avec les middlewares de compression de `middleware-compress.yaml` |
| `middleware-compress.yaml` | Middlewares `benevoles-compress` et `benevoles-identity-upstream` | oui, avant `ingress.yaml` | Compression des réponses texte par Traefik (zstd, Brotli ou gzip selon le navigateur) ; l'application reçoit la requête sans `Accept-Encoding` et répond donc sans compression, ce que Traefik exige pour compresser. Voir « Compression » ci-dessous |
| `middleware-hsts.yaml` | Middleware `benevoles-hsts` | oui, avant `ingress.yaml` et `ingressroute-tokens.yaml` | En-tête `Strict-Transport-Security` (1 an, sans `includeSubDomains` ni `preload`) ; un routeur qui nomme un middleware absent est désactivé par Traefik |
| `ingressroute-tokens.yaml` | IngressRoute `benevoles-app-tokens` et `benevoles-app-tokens-http`, Middleware `benevoles-https-redirect` | oui | Routeur prioritaire, **sans journal d'accès**, pour les requêtes qui portent un jeton personnel (chemins `/my/`, `/leader/`… et requêtes `token`, `t`) et la recherche admin, en HTTPS et en HTTP (redirigé). Un jeton ne doit jamais être journalisé ; limité à benevol.app, le Traefik partagé n'est pas modifié. Toute nouvelle route à jeton s'y ajoute : le test `no-tokens-in-access-logs.test.ts` lit les routes `[token]` de `src/app` et échoue s'il en manque une |
| `ingressroute-http.yaml` | IngressRoute `benevoles-app-http` | oui | Route de dernière priorité sur l'entrée `web` : toute adresse `http://` de benevol.app (apex et sous-domaines) est redirigée de façon permanente vers `https://`, avec le Middleware de `ingressroute-tokens.yaml` (à appliquer avant). Sans elle, Traefik répondait « 404 page not found » |
| `traefik-config.yaml` | HelmChartConfig `traefik` (`kube-system`) | non | Réglage du Traefik fourni par k3s : `externalTrafficPolicy: Local` pour conserver l'adresse réelle des visiteurs (voir ci-dessous), journaux d'accès en JSON dans `/var/log/traefik/access.log` sur le nœud (répertoire à créer avant, voir `log-rotation.md`), délais de lecture et d'écriture de 30 min sur `web` et `websecure` |
| `certificate-wildcard.yaml` | Certificate `benevol-app-wildcard` | non | Certificat wildcard (cert-manager, `ClusterIssuer` `letsencrypt-prod`, hors dépôt) |
| `gandi-webhook.yaml` | Deployment `cert-manager-webhook-gandi`, APIService `v1alpha1.acme.bwolf.me`… (`cert-manager`) | non | Webhook DNS Gandi pour la validation DNS-01 du certificat wildcard ; lit le secret `gandi-api-key` |
| `cronjob-reminders.yaml` | CronJob `app-reminders` | oui | Rappels, toutes les heures |
| `cronjob-outbox.yaml` | CronJob `app-outbox` | oui | Envoi des emails arrivés à échéance (`POST /api/cron/outbox`), toutes les 5 minutes : emails groupés « inscrit par un organisateur » et désistements d'un même événement |
| `cronjob-bounces.yaml` | CronJob `app-bounces` | oui | Rejets différés (`POST /api/cron/bounces`), toutes les 15 minutes : lecture IMAPS de la boîte des notifications, refus définitifs rapprochés par `Message-ID` et enregistrés comme les refus immédiats. Sans réglage IMAP, l'appel ne fait rien |
| `cronjob-cleanup.yaml` | CronJob `app-cleanup` | oui | Purge RGPD, 02:00 UTC |
| `cronjob-release-check.yaml` | CronJob `app-release-check` | oui | Vérification de nouvelle version GitHub (#612), 03:00 UTC ; sans effet ici, `benevol.app` est déployé depuis `main` |
| `cronjob-backup.yaml` | PVC `backup-pvc` (5 Gi), CronJob `postgres-backup` | oui | `pg_dump` chiffré (GnuPG, AES-256 avec contrôle d'intégrité), 01:00 UTC, rétention 30 jours |
| `backup-offsite-namespace.yaml` | Namespace `benevoles-offsite`, PersistentVolume `benevoles-backups-ro`, PVC `backups-ro`, NetworkPolicies `backup-offsite-egress` et `default-deny-ingress` (namespace `benevoles-offsite`) | non | Namespace de la copie hors site, où le compte de déploiement n'a aucun droit ; volume en lecture seule sur le répertoire de `backup-pvc`, jamais supprimé avec sa réclamation (`Retain`) ; appliqué à la main avec `envsubst`, voir « Mise en place / migration de la copie hors site » |
| `cronjob-backup-offsite.yaml` | CronJob `backup-offsite` (namespace `benevoles-offsite`) | non | Copie des fichiers déjà chiffrés hors site (`rclone`), 01:30 UTC, rétention 90 jours chez le fournisseur ; vers Infomaniak Swiss Backup (#524) ; lit les secrets `rclone-config` et `offsite-settings` de son namespace ; appliqué à la main |
| `log-rotation.md`, `node/` | | | Journaux du nœud, procédure manuelle : journaux d'accès de Traefik gardés 1 an, adresses réduites après 90 jours (`node/` : logrotate, script et tâche cron à installer sur le nœud), analyse à la demande avec GoAccess ; journaux des conteneurs, 90 jours pas encore garantis |

### Restrictions des pods

Les pods de l'application, du Job de migration et des CronJobs ne reçoivent pas de jeton de compte de service (`automountServiceAccountToken: false`), tournent avec le profil seccomp `RuntimeDefault`, sans élévation de privilèges (`allowPrivilegeEscalation: false`) et sans aucune capacité Linux (`capabilities.drop: [ALL]`) ; `k8s-hardening.test.ts` le vérifie.

- L'application et la migration tournent sous l'utilisateur `nextjs` de l'image (uid 1001, groupe 1001), donné en chiffres : `runAsNonRoot` ne peut pas vérifier un utilisateur désigné par son nom. Dans l'image, les fichiers de l'application appartiennent à root : cet utilisateur les lit, il ne peut pas les modifier (`docker-app-ownership.test.ts`). Seuls deux dossiers de cache, vides dans l'image, lui appartiennent : `.next/cache` et `.next/server/route-cache`.
- Le conteneur de l'application a un système de fichiers en lecture seule (`readOnlyRootFilesystem: true`). Les trois chemins où le serveur écrit sont des volumes `emptyDir`, vidés avec le pod :

  | Chemin | Ce qui s'y écrit | Limite |
  |---|---|---|
  | `/tmp` | le fichier que le préchauffage écrit pour dire qu'il est terminé (`docker-entrypoint.sh`) | 16 Mi |
  | `/app/.next/cache` | les images redimensionnées par `/_next/image` ; Next.js en garde au plus 200 Mio (`images.maximumDiskCacheSize`, `src/lib/image-disk-cache.ts`) et efface les moins récemment servies au-delà | 512 Mi |
  | `/app/.next/server/route-cache` | la copie que Next.js fait des routes statiques de l'image (icônes, images de partage) à leur première demande, environ 5 Mio en tout | 64 Mi |

  Aucune page n'est réécrite dans `.next/server/app` : aucune route du build n'a de délai de revalidation, et ce dossier reste celui de l'image. Un pod dont un `emptyDir` dépasse sa limite est évincé par Kubernetes : la limite du cache d'images vaut plus du double du plafond de Next.js, ce que `k8s-hardening.test.ts` vérifie. Un nouveau chemin d'écriture (cache, fichier temporaire, export écrit sur disque) demande un volume de plus, ou `/tmp`. Le Job de migration garde un système de fichiers en écriture : Prisma écrit dans le dossier personnel de `nextjs`.
- Les cinq CronJobs `curl` tournent sous `curl_user` (uid 100, groupe 101), système de fichiers en lecture seule, avec un `emptyDir` pour `/tmp`.
- La sauvegarde et la copie hors site restent root sans capacité : les fichiers de `backup-pvc` appartiennent à root. La sauvegarde n'installe rien à l'exécution ; son signal de vie part d'un second conteneur `curl`, sous `curl_user` et en lecture seule comme les cinq CronJobs ci-dessus.
- PostgreSQL (`postgres.yaml`) et le serveur de médias (`media.yaml`) gardent leur démarrage root, sans jeton de compte de service, avec `RuntimeDefault`, sans élévation de privilèges, et avec les seules capacités qu'il utilise : le point d'entrée de PostgreSQL vérifie le propriétaire du répertoire de données puis passe sous l'utilisateur `postgres` (uid 70) avec `su-exec` (`CHOWN`, `DAC_OVERRIDE`, `FOWNER`, `SETGID`, `SETUID`) ; le serveur de médias fait tourner ses processus sous `nginx` et reçoit les fichiers de `make video-publish` par `tar` en root (les mêmes, plus `FSETID`). Leurs volumes gardent leurs propriétaires : ni `runAsUser` ni `fsGroup`. PostgreSQL est remplacé (`strategy: Recreate`) et non mis à jour progressivement : deux serveurs ne tournent jamais sur le même répertoire de données, au prix de quelques secondes sans base à chaque changement de son modèle de pod.

### Isolation réseau

`k8s/networkpolicy.yaml` refuse par défaut toute connexion entrante vers les pods du namespace `benevoles` ; le contrôleur de NetworkPolicy intégré à k3s (kube-router) l'applique. Seuls passent :

- Traefik (pod `app.kubernetes.io/name=traefik` du namespace `kube-system`) vers l'application (port 3000), le serveur de médias (8080) et le pod de validation HTTP-01 de cert-manager (8089), qui renouvelle le certificat de `benevol.app` dans ce namespace ;
- l'application, le Job de migration et la sauvegarde (étiquettes `app: benevoles-app`, `benevoles-migrate`, `postgres-backup`) vers PostgreSQL (5432).

Les sondes du kubelet partent du nœud et passent toujours ; `kubectl exec`, `logs` et `port-forward` ne passent pas par le réseau des pods. Les CronJobs appellent l'adresse publique et arrivent donc par Traefik. Un nouveau pod qui doit joindre PostgreSQL reçoit l'une de ces étiquettes, sinon sa connexion est refusée.

Les sorties sont limitées pour les pods dont les besoins sont connus et fermés :

- PostgreSQL et le serveur de médias (`postgres-no-egress`, `media-no-egress`) n'ouvrent aucune connexion sortante ; ils répondent seulement ;
- le Job de migration (`migrate-egress`) ne joint que le DNS du cluster et PostgreSQL ;
- les cinq CronJobs qui appellent l'application (`cron-egress`, étiquette `app: benevoles-cron`) ne joignent que le DNS du cluster et Traefik (port 8443) : l'adresse publique désigne le nœud, qui remet la connexion au pod Traefik ;
- la sauvegarde de la base (`backup-egress`) ne joint que le DNS du cluster, PostgreSQL et Traefik (son signal de fin) ;
- la copie hors site tourne dans le namespace `benevoles-offsite`, et une NetworkPolicy n'agit que dans son namespace : ses règles sont dans `k8s/backup-offsite-namespace.yaml`, appliqué à la main. Toute entrée y est refusée (`default-deny-ingress`), et le job (`backup-offsite-egress`, étiquette `app: backup-offsite`) ne joint que le DNS du cluster, Traefik et internet sur le port 443 (Swiss Backup), jamais une adresse du cluster. Ces deux règles ne portent pas l'étiquette `app.kubernetes.io/part-of: benevoles-netpol` : le retrait d'urgence ci-dessous et celui du workflow ne les touchent pas.

« Internet » désigne toute adresse sauf les plages des pods et des services de k3s (`10.42.0.0/16`, `10.43.0.0/16`), la plage `169.254.0.0/16` et les deux adresses du nœud : l'API du cluster répond sur le nœud, la laisser dans la règle la laisserait joignable. Sur un autre cluster, y mettre ses propres plages et les adresses de ses nœuds, dans les deux fichiers : `k8s-hardening.test.ts` échoue si la liste de la copie hors site diffère de celle de l'application.

L'application (`app-egress`) joint le DNS du cluster, PostgreSQL, Traefik (port 8443) et internet sur tous les ports (SMTP, Sentry, ntfy, GitHub, et les services de notification push, dont chaque navigateur choisit l'hôte et le port), jamais une autre adresse du cluster : ni un autre pod, ni un service, ni l'API du cluster. Traefik est nécessaire parce qu'elle appelle sa propre adresse publique : le build autonome envoie la réécriture vers la page 404 (`/_404/page/introuvable`) comme une requête HTTP ; sans cette sortie, toute adresse inconnue répondait 500. Un pod sans l'une de ces étiquettes garde ses sorties libres : un Job lancé avec un ancien modèle n'est donc jamais coupé. Un nouveau CronJob qui appelle autre chose que l'adresse publique ne reçoit pas l'étiquette `app: benevoles-cron`.

`deploy.yml` applique ces règles avant la migration : le Job de migration et le nouveau pod ouvrent alors de nouvelles connexions à travers elles. Il applique d'abord `cronjob-backup.yaml` (étiquette de la sauvegarde) et attend la fin d'une sauvegarde lancée avec l'ancien modèle ; le fichier liste le refus par défaut en dernier. Après le déploiement, l'étape « Check the site through the NetworkPolicy » interroge les adresses publiques ; si elle échoue, ou si une étape échoue ou si l'exécution est annulée après le début de l'application des règles, elles sont retirées et le site reste joignable. À la main :

```bash
kubectl -n benevoles get networkpolicy
kubectl -n benevoles delete networkpolicy -l app.kubernetes.io/part-of=benevoles-netpol   # retrait d'urgence
```

### Rôles PostgreSQL

La base de production a trois rôles. Le workflow ne crée ni ne modifie aucun rôle : l'opérateur les crée à la main, une fois, et le mot de passe de chacun doit être celui de son secret GitHub.

| Rôle | Utilisé par | Peut | Ne peut pas |
|------|-------------|------|-------------|
| `POSTGRES_USER` (superutilisateur, créé par l'image `postgres:19-alpine` au premier démarrage) | pod PostgreSQL, sauvegarde (`pg_dump`), interventions à la main | tout | |
| `benevoles_owner` | Job de migration (`MIGRATE_DATABASE_URL`) | posséder et modifier toutes les tables, séquences, fonctions et types du schéma `public`, y créer des objets | créer une base, un schéma, un rôle ou une extension ; exécuter un programme ou lire un fichier du serveur |
| `benevoles_app` | application (`DATABASE_URL`), et donc les CronJobs qui l'appellent en HTTP | lire, ajouter, modifier et supprimer des lignes de toutes les tables ; lire `_prisma_migrations` | écrire dans `_prisma_migrations` ; créer, modifier, vider (`TRUNCATE`) ou supprimer une table ; tout ce que `benevoles_owner` ne peut pas |

Des droits par défaut donnent à `benevoles_app` la lecture et l'écriture des lignes de chaque nouvelle table et séquence créée par `benevoles_owner` ou par le superutilisateur : une migration n'a rien à accorder.

Conséquences :

- **Extensions** : `benevoles_owner` n'a pas le droit `CREATE` sur la base, il ne peut donc pas créer d'extension, même « trusted ». Une migration qui en ajoute une demande de la créer d'abord en superutilisateur (`CREATE EXTENSION IF NOT EXISTS …` dans le pod PostgreSQL), avant la fusion ; sinon le Job de migration échoue et la version en cours continue de servir. `unaccent` existe déjà.
- **Migration appliquée en superutilisateur** (à la main, ou par un déploiement qui précède le passage aux rôles) : les objets qu'elle crée appartiennent au superutilisateur, et `benevoles_owner` ne pourra plus les modifier. L'application y garde accès (droits par défaut). La procédure de l'opérateur rejoue le transfert de propriété, qui ne change rien aux objets déjà transférés.
- **Scripts de l'opérateur** (`scripts/erasure-register.ts`, `regenerate-links.ts`, `reset-two-factor.ts`, `prisma/seed.ts`) : ils ne font que lire et écrire des lignes, avec le code de l'application. Ils se lancent avec l'URL de `benevoles_app`.
- **Tests** : la CI (tests d'intégration et E2E) se connecte en superutilisateur. Les tests d'intégration passent aussi sous un rôle qui a les droits de `benevoles_app`, sauf `migration-upgrade.int.test.ts` et `sector-scoped-leaders.int.test.ts`, qui créent une base jetable (`CREATE DATABASE`).

### Adresse des visiteurs et limites de débit

Les limites de débit (inscription, lien personnel, invitation, mot de passe oublié…) comptent les requêtes par adresse de visiteur, lue dans `X-Forwarded-For` (`TRUSTED_PROXY_HOPS`, 1 par défaut). Avec le réglage par défaut de k3s (`externalTrafficPolicy: Cluster`), le répartiteur de charge interne remplace l'adresse de chaque visiteur par celle du nœud (`10.42.0.1`) : toutes les limites deviennent alors un seul compteur partagé par tout le monde, et une heure chargée bloque tous les visiteurs. `traefik-config.yaml` règle `externalTrafficPolicy: Local` ; sur ce cluster à un seul nœud, cela n'a pas d'inconvénient. Ce Traefik sert aussi les autres sites du cluster.

Vérifier après application :

```bash
kubectl -n kube-system get svc traefik -o jsonpath='{.spec.externalTrafficPolicy}'   # Local
```

Dans la table `RateLimit`, les clés doivent ensuite contenir des adresses publiques, plus `10.42.0.1`. La page **Santé du service** le surveille aussi : ouverte depuis Internet, sa ligne « Adresse des visiteurs » passe à « À surveiller » si la personne qui la lit arrive avec une adresse interne.

### Compression

- **Compression** : Traefik compresse les réponses texte (HTML, charges RSC, CSS, JavaScript, JSON, XML, SVG, CSV, agendas) avec le meilleur encodage proposé par le navigateur, dans l'ordre zstd, Brotli, gzip quand il n'indique pas de préférence (`encodings`, Traefik 3.2 ou plus ; 3.6.10 en production), via `k8s/middleware-compress.yaml`. L'application ne compresse qu'en gzip et Traefik ne recompresse jamais une réponse déjà compressée : le second middleware retire `Accept-Encoding` de la requête transmise à l'application, après que le premier l'a lu. Sans Traefik (Docker Compose), l'application garde son gzip. Vérifier après application : `curl -sI -H 'Accept-Encoding: br' https://www.benevol.app/doc | grep -i content-encoding` doit donner `br`, et avec `Accept-Encoding: gzip, deflate, br, zstd` (Chrome), `zstd`. Un routeur qui nomme un middleware absent est désactivé par Traefik : appliquer `middleware-compress.yaml` avant `ingress.yaml` et `ingressroute-tokens.yaml`.
- `X-Powered-By` n'est plus envoyé (`poweredByHeader: false`).

### Ordre de déploiement

À chaque push sur `main`, `deploy.yml` lance deux jobs en parallèle, puis le déploiement quand les deux ont réussi, et applique les migrations **avant** de mettre à jour l'application :

1. **check** : type-check, lint, tests unitaires, sur le commit fusionné (la CI de la pull request a testé un commit de fusion temporaire, qui peut différer si `main` a avancé entre-temps) ;
2. **build-push**, en même temps que **check** : `scripts/doc-lastmod.mjs` écrit `doc-lastmod.json` (date du dernier commit de chaque source de la documentation, sur un clone complet `fetch-depth: 0`, en suivant les renommages et en sautant les commits dont le message porte la ligne `Doc-Lastmod: skip`, réservée à un déplacement de sources qui ne change aucune page), le `lastmod` du sitemap ; puis image `ghcr.io/<dépôt>:sha-<7 premiers caractères du commit>`, avec `NEXT_PUBLIC_SENTRY_DSN` et `GIT_SHA` en arguments de build et `sentry_auth_token` en secret de build, lus dans l'environnement GitHub `production-build`. Une image dont les contrôles échouent est publiée sous ce seul tag et n'est jamais déployée. Le job transmet la référence complète `…:sha-<commit>@sha256:<empreinte>` : le Job de migration et l'application tournent exactement sur l'image construite, même si le tag était republié ;
3. **deploy** (environnement GitHub `production`), après **check** et **build-push** :
   1. refuse de déployer une version plus ancienne que celle en production (« Refuse an older version ») : si le commit de l'image en production contient déjà le commit de ce run, le job échoue avant de toucher au cluster. C'est le cas de la relance d'un ancien run, ou d'un run dont l'image a fini après celle d'un commit plus récent. Redéployer le commit en production (relance pour recopier un secret) reste possible ; un retour volontaire à une version précédente suit la « Mise en place manuelle » ci-dessous ;
   2. régénère le secret de tirage `ghcr-secret` ;
   3. s'arrête, avant de toucher au reste, si l'un des secrets `TOKEN_ENCRYPTION_KEY`, `AUTH_SECRET`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `CRON_SECRET`, `SMTP_HOST`, `SMTP_PASSWORD`, `EMAIL_FROM`, `OFFSITE_BUCKET`, `APP_DB_PASSWORD` ou `MIGRATE_DB_PASSWORD` est vide (le journal ne nomme que les secrets vides) ;
   4. régénère `benevoles-secret` (« Sync k8s secret ») ;
   5. applique `k8s/postgres.yaml` et attend PostgreSQL (120 s au plus) ;
   6. supprime le Job de migration précédent, applique `k8s/job-migrate.yaml` avec la nouvelle image et attend sa réussite (300 s au plus). En cas d'échec, le déploiement s'arrête, la version en cours continue de servir, et les journaux du Job s'affichent dans le workflow ;
   7. applique `service.yaml`, `middleware-compress.yaml`, `middleware-hsts.yaml`, `ingress.yaml`, `ingressroute-tokens.yaml`, `ingressroute-http.yaml` et six CronJobs (tous sauf la copie hors site) ;
   8. seulement ensuite, applique `k8s/deployment.yaml` et attend la fin du remplacement (300 s au plus). Le nouveau pod démarre avant l'arrêt de l'ancien (`maxSurge: 1`, `maxUnavailable: 0`), et ne reçoit le trafic qu'une fois préchauffé ;
   9. une fois le site vérifié, déplace `:latest` sur l'image déployée, par son empreinte, sans la reconstruire.

Un seul déploiement à la fois (groupe de concurrence `production-deploy`), jamais annulé une fois commencé : une migration peut être en cours. Si deux fusions se suivent de près, le déploiement de la seconde attend la fin du premier ; un déploiement en attente est remplacé par un plus récent, et son run apparaît alors annulé (« cancelled ») sans avoir rien touché : le commit plus récent contient le sien. L'ordre d'attente n'est pas forcément l'ordre des commits, d'où la vérification de l'étape 1.

L'image est toujours reconstruite après la fusion : celle que la CI de la pull request aurait pu construire vient d'un autre commit (le commit de fusion temporaire), avec d'autres arguments (`GIT_SHA`, DSN Sentry, `doc-lastmod.json`), et rien ne prouverait aujourd'hui qu'elle correspond au commit de `main`. Les limites et la piste d'une promotion sans reconstruction sont dans « Construction partagée en CI » plus bas.

Le workflow n'applique pas `namespace.yaml` (objet de cluster), `rbac-ci-deployer.yaml` (ses propres droits), `secret.yaml` (modèle), `traefik-config.yaml`, `certificate-wildcard.yaml`, `gandi-webhook.yaml`, ni `backup-offsite-namespace.yaml` et `cronjob-backup-offsite.yaml` : il ne nomme jamais le namespace `benevoles-offsite` (`workflow-hardening.test.ts` le vérifie).

### Accès du workflow aux secrets et au cluster

- **Secrets dans des environnements GitHub** : le job **deploy** lit ses secrets dans l'environnement `production`, le job **build-push** les siens (`SENTRY_AUTH_TOKEN`, `NEXT_PUBLIC_SENTRY_DSN`) dans l'environnement `production-build`. Les deux n'acceptent que la branche `main` : un workflow lancé depuis une autre branche ou une pull request ne les lit pas. La CI des pull requests (`ci.yml`) n'utilise aucun secret. Deux environnements plutôt qu'un : chaque job qui nomme un environnement crée un déploiement GitHub, et `production` ne doit apparaître actif qu'après le vrai déploiement. Un secret de dépôt du même nom sert de repli tant que l'environnement n'en a pas.
- **Compte de déploiement limité au namespace** : `KUBECONFIG_BASE64` contient le jeton du compte de service `ci-deployer` (`k8s/rbac-ci-deployer.yaml`), qui n'a de droits que dans le namespace `benevoles`, sur les seuls types d'objets que le workflow applique. Sa règle sur les secrets n'en nomme que deux (`benevoles-secret`, `ghcr-secret`, lecture et modification), et il ne les recrée pas s'ils disparaissent (recréation à la main, comme sur un cluster neuf). Cette règle ne protège pas les autres secrets du namespace : le compte peut créer des Jobs, et un Job monte n'importe quel secret de son namespace. Qui détient ce jeton peut donc lire tous les secrets de `benevoles`, et écrire sur les volumes qui y sont réclamés, dont celui des sauvegardes. C'est pourquoi l'identifiant du stockage hors site (`rclone-config`), qui permet aussi d'y supprimer les copies, n'est pas dans ce namespace mais dans `benevoles-offsite`, où ce compte n'a ni Role ni RoleBinding et que le workflow ne touche jamais : la copie hors site survit à la perte de ce jeton. Le niveau Pod Security `baseline` du namespace (`namespace.yaml`) refuse les pods privilégiés, `hostPath`, `hostNetwork` et `hostPID` : ce compte ne peut pas sortir du namespace vers le nœud. Un type d'objet nouveau dans un manifeste appliqué par le workflow s'ajoute au Role (`k8s-hardening.test.ts` échoue sinon), puis `kubectl apply -f k8s/rbac-ci-deployer.yaml` à la main avant la fusion. Supprimer le secret `ci-deployer-token` révoque le jeton ; `kubectl apply -f k8s/rbac-ci-deployer.yaml` en crée un nouveau, à reposer dans `KUBECONFIG_BASE64`.
- **Règles de `main`** : pas de push direct ni de force-push, fusion par pull request (squash), contrôles de la CI verts et branche à jour exigés. Les actions des workflows sont épinglées par SHA de commit (`workflow-hardening.test.ts`, et le réglage du dépôt l'exige).

Entre la migration et la fin du remplacement, l'ancienne version du code tourne sur le nouveau schéma : chaque migration doit rester compatible avec la version précédente (règles *expand/contract* dans [CONTRIBUTING.md](../CONTRIBUTING.md), vérifiées par la CI).

### Changer un secret en production

Les secrets de production sont les secrets de l'environnement GitHub `production` (Settings → Environments → `production`, ou `gh secret set NOM --env production`) ; ceux de la construction de l'image, dans `production-build`. Ils arrivent dans l'application en trois temps, et chacun peut être vérifié :

1. **Secret GitHub** : `gh secret set NOM --env production --repo <dépôt> --body "valeur"` (une valeur seule, sans guillemets dans la valeur, sans espace ni retour à la ligne autour). `gh secret list --env production` montre la date de mise à jour, jamais la valeur.
2. **Secret Kubernetes `benevoles-secret`** : recopié depuis GitHub à chaque déploiement (« Sync k8s secret »). Un secret GitHub nouveau ou modifié n'agit qu'au déploiement suivant. Un nouveau secret doit aussi figurer dans cette étape de `deploy.yml`, dans son bloc `env:` et dans la liste des clés, sinon il n'est jamais recopié, et dans la liste `env:` de `k8s/deployment.yaml`, sinon il n'arrive pas dans le pod (`k8s-hardening.test.ts` le rappelle).
3. **Pod** : le pod lit ses clés de `benevoles-secret` **à son démarrage seulement**. Un pod qui tourne garde l'ancienne valeur.

Conséquence : pour qu'un secret modifié prenne effet,

- un push sur `main` suffit (nouvelle image `sha-…`, donc nouveau pod) ;
- relancer le seul job de déploiement du **même** commit (`gh run rerun <id> --job <id du job deploy>`) recopie le secret mais ne redémarre pas le pod (même image, même empreinte, spécification inchangée). Il faut alors redémarrer le pod après la relance (relancer tout le run reconstruit l'image, dont l'empreinte peut changer et redémarrer le pod, ou non) :

```bash
kubectl -n benevoles rollout restart deployment/benevoles-app
kubectl -n benevoles rollout status deployment/benevoles-app --timeout=300s
```

`deploy.yml` ne se lance pas à la main (pas de `workflow_dispatch`) : seulement par un push sur `main` ou par la relance d'une exécution existante.

Vérifications, sans afficher les valeurs (sous zsh, les crochets doivent rester entre guillemets) :

```bash
# Version déployée : sha-<commit> attendu
kubectl -n benevoles get deploy benevoles-app -o jsonpath='{.spec.template.spec.containers[0].image}{"\n"}'
# Pods, image et heure de démarrage
kubectl -n benevoles get pods -l app=benevoles-app -o 'custom-columns=POD:.metadata.name,IMAGE:.spec.containers[0].image,START:.status.startTime'
# Valeur vue par le pod : seulement le début d'une URL, ou le domaine d'une adresse email
kubectl -n benevoles exec deploy/benevoles-app -- sh -c 'printf "%s\n" "$NTFY_URL" | cut -c1-30'
kubectl -n benevoles exec deploy/benevoles-app -- sh -c 'printf "%s\n" "${OPERATOR_ALERT_EMAIL#*@}"'
```

**Valeur invalide** : `src/lib/env.ts` vérifie les variables au démarrage. Une valeur refusée (par exemple une clé de chiffrement de la mauvaise taille) empêche le nouveau pod de démarrer : ses journaux disent « Variables d'environnement manquantes ou invalides » et nomment la variable, le pod redémarre en boucle (`CrashLoopBackOff`). L'ancien pod continue de servir le site (`maxUnavailable: 0`), et le déploiement échoue à « Wait for rollout » au bout de 300 s. Corriger le secret GitHub, puis relancer le déploiement : le pod en échec relit le secret à son prochain redémarrage. Comme l'attente entre deux redémarrages s'allonge, le déploiement peut encore se dire en échec alors que le pod finit par démarrer : vérifier l'image et l'état des pods plutôt que le seul statut du workflow. Les réglages facultatifs des alertes (`NTFY_URL`, `OPERATOR_ALERT_EMAIL`) ne bloquent jamais le démarrage : une valeur invalide est signalée à Sentry et ignorée.

### Mise en place manuelle

Même ordre que `deploy.yml`, sans quoi une nouvelle version pourrait démarrer sur un schéma pas encore migré :

```bash
IMAGE=ghcr.io/pvollenweider/benevoles:sha-<7 premiers caractères du commit>

# 0. Prérequis hors dépôt : k3s avec Traefik 3.2 ou plus récent, cert-manager, ClusterIssuer
#    letsencrypt-prod qui utilise le webhook Gandi (k8s/gandi-webhook.yaml, secret gandi-api-key
#    dans cert-manager). Une fois par cluster, voir « Mise à jour depuis 1.x », étape 5 :
kubectl apply -f k8s/traefik-config.yaml

# 1. Namespace et secrets (secret.yaml est un modèle incomplet : remplacer les valeurs et ajouter
#    les clés qui manquent, voir configuration.md « Secrets Kubernetes »)
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/rbac-ci-deployer.yaml   # compte de déploiement du workflow
kubectl apply -f k8s/secret.yaml
kubectl -n benevoles create secret docker-registry ghcr-secret \
  --docker-server=ghcr.io --docker-username=<utilisateur> --docker-password=<jeton read:packages>

# 2. PostgreSQL, puis attendre qu'il soit prêt
kubectl apply -f k8s/postgres.yaml
kubectl -n benevoles rollout status deploy/postgres-19

# 3. Migrations avec la nouvelle image, et attendre leur réussite
kubectl -n benevoles delete job benevoles-migrate --ignore-not-found --wait=true
APP_IMAGE=$IMAGE envsubst < k8s/job-migrate.yaml | kubectl apply -f -
kubectl -n benevoles wait --for=condition=complete job/benevoles-migrate --timeout=300s
kubectl -n benevoles logs job/benevoles-migrate

# 4. Exposition et tâches planifiées
kubectl apply -f k8s/service.yaml -f k8s/middleware-compress.yaml -f k8s/middleware-hsts.yaml -f k8s/ingress.yaml -f k8s/ingressroute-tokens.yaml -f k8s/ingressroute-http.yaml -f k8s/certificate-wildcard.yaml
kubectl apply -f k8s/cronjob-reminders.yaml -f k8s/cronjob-outbox.yaml -f k8s/cronjob-bounces.yaml -f k8s/cronjob-cleanup.yaml -f k8s/cronjob-release-check.yaml -f k8s/cronjob-backup.yaml

# 5. Seulement ensuite, l'application
APP_IMAGE=$IMAGE envsubst < k8s/deployment.yaml | kubectl apply -f -
kubectl -n benevoles rollout status deploy/benevoles-app

# 6. Copie hors site, dans son propre namespace : voir « Mise en place / migration de la copie
#    hors site » plus bas (le volume backup-pvc de l'étape 4 doit exister).
```

Sur une base neuve, les rôles de [Rôles PostgreSQL](#rôles-postgresql) n'existent pas : le pod PostgreSQL ne crée que le superutilisateur. Entre les étapes 2 et 3, les créer avec leur mot de passe, en superutilisateur, et leur donner leurs droits (procédure de l'opérateur). La première migration demande en plus un droit que `benevoles_owner` n'a pas ensuite : `0001_init` commence par `CREATE SCHEMA IF NOT EXISTS "public"` et une migration crée l'extension `unaccent`, deux instructions refusées sans le droit `CREATE` sur la base, même quand le schéma existe déjà. Deux façons de faire :

- donner ce droit le temps de la première migration (`GRANT CREATE ON DATABASE benevoles TO benevoles_owner`), le retirer après (`REVOKE CREATE ON DATABASE benevoles FROM benevoles_owner`), puis rejouer l'attribution des droits, qui retire à l'application l'écriture dans `_prisma_migrations`, créée entre-temps ;
- ou appliquer la première migration avec l'URL du superutilisateur, puis transférer la propriété comme sur une base existante.

Si l'étape 3 échoue, ne pas passer à la suite : lire les journaux du Job, corriger, relancer. Un Job en échec ne remplit jamais la condition `complete` : `kubectl wait` ne rend la main qu'à l'expiration du délai (300 s, comme `activeDeadlineSeconds`), et `kubectl -n benevoles logs job/benevoles-migrate` peut être lu sans attendre.

Points d'attention :

- Le secret `benevoles-secret` réel n'est pas appliqué depuis `k8s/secret.yaml` (simple modèle) : l'étape « Sync k8s secret » de `deploy.yml` le régénère à chaque déploiement à partir des secrets GitHub (clés et origines : [configuration.md](configuration.md#secrets-kubernetes)). Une clé qu'il gère, modifiée à la main, est écrasée ; une clé qu'il ne gère pas, comme `BACKUP_PASSPHRASE`, est conservée. Le DSN navigateur, lui, est injecté au build.
- La sonde `readiness` interroge `/api/health/ready` (503 pendant le préchauffage, puis une requête `SELECT 1`) toutes les 5 s, avec un délai de 3 s ; la sonde `liveness` interroge `/api/health` (une requête `SELECT 1`) toutes les 30 s, avec un délai de 5 s.

### Préchauffage avant la mise en service

Les pages sont rendues à chaque requête : sur un serveur qui vient de démarrer, la première visite de chaque page paie le chargement et la compilation de son code et le remplissage des caches internes. Pour qu'elle ne tombe pas sur un visiteur juste après un déploiement, `docker-entrypoint.sh` lance, à côté de `node server.js`, le script `scripts/warmup.mjs` (Node seul, sans dépendance) :

1. il demande `http://127.0.0.1:$PORT/sitemap.xml` avec l'en-tête `Host` du site (celui de `NEXT_PUBLIC_APP_URL`, `www.benevol.app` en production), en réessayant tant que le serveur ne répond pas ;
2. il en garde les pages du site lui-même, accueil en tête : fonctionnalités, nouveautés, accessibilité, pages légales, documentation et chacune de ses fiches, bibliothèque et pages des vidéos. Jamais une page d'administration, une route d'API, une page à lien personnel ni une adresse avec paramètres. Sitemap vide (hôte de préproduction) ou illisible : l'accueil seul ;
3. il les demande 4 à la fois, 15 s au plus par page et 60 s au total, avec l'agent `benevoles-warmup/1` ; chaque page et un bilan sont écrits dans les journaux du conteneur (`[warmup] …`). Une erreur est journalisée puis ignorée : le préchauffage ne fait jamais échouer le conteneur.

Ces requêtes passent par `localhost`, pas par Traefik : elles n'apparaissent pas dans ses journaux d'accès. Les pages préchauffées n'écrivent rien, n'envoient aucun email et ne comptent aucune visite.

Quand le script se termine, échoue ou atteint sa limite, l'entrée écrit le fichier `/tmp/benevoles-ready` (`WARMUP_READY_FILE`). `/api/health/ready` répond 503 tant qu'il n'existe pas, puis vérifie la base comme `/api/health`. Pendant ce temps, l'ancien pod garde tout le trafic (`maxUnavailable: 0`) ; la sonde de vie, elle, reste sur `/api/health` et ne dépend pas du préchauffage, qui ne peut donc pas faire redémarrer le pod. Au pire, un pod est disponible un peu plus d'une minute après son démarrage, loin des 300 s qu'attend `deploy.yml`.

| Variable | Défaut | Rôle |
|----------|--------|------|
| `WARMUP` | `true` | `false` : pas de préchauffage, le pod est disponible dès le démarrage du serveur |
| `WARMUP_TIMEOUT_MS` | `60000` | Durée totale maximale, attente du serveur comprise |
| `WARMUP_REQUEST_TIMEOUT_MS` | `15000` | Délai par page |
| `WARMUP_CONCURRENCY` | `4` | Pages demandées en parallèle |
| `WARMUP_READY_FILE` | `/tmp/benevoles-ready` | Fichier qui marque la fin du préchauffage |

Avec Docker Compose, le préchauffage tourne de la même façon (sur l'hôte de `NEXT_PUBLIC_APP_URL`, `localhost` par défaut) ; rien n'attend `/api/health/ready`, le serveur répond dès son démarrage. Le préchauffage ne se lance que pour la commande `node server.js` : le Job de migration, qui utilise la même image, n'est pas concerné.
- Les cron jobs de rappels, d'envoi des emails, de rejets différés et de purge lisent `NEXT_PUBLIC_APP_URL` et `CRON_SECRET` dans `benevoles-secret`. La lecture des rejets différés lit en plus `IMAP_*` dans l'application (facultatif, voir [configuration.md](configuration.md#rejets-différés-optionnel)).

## Mise à jour depuis 2.x vers 3.0.0

**Action requise avant de changer de version**, pour une installation avec `docker-compose.yml` : la base passe de PostgreSQL 16 à 19, et ses données se copient une fois. La procédure complète est dans [Passer une installation existante à PostgreSQL 19](migrer-vers-postgresql-19.md). Sans elle, PostgreSQL refuse de démarrer et le dit dans ses journaux ; les données restent intactes.

Autres points, selon l'installation :

- **Journal d'accès** : ajouter `/passation/* /api/public/passation/*` au filtre `@liens` du Caddyfile ([docs/auto-hebergement.md](auto-hebergement.md)), car ce lien porte un secret ; sur Kubernetes, appliquer `k8s/ingressroute-tokens.yaml`.
- **Sonde de vie (Kubernetes)** : `k8s/deployment.yaml` appelle `/api/health/live`, qui ne lit pas la base : une panne de PostgreSQL ne redémarre plus l'application.
- **`CRON_SECRET`** : sans lui, les tâches planifiées sont refusées partout, sauf sur le serveur de développement.
- **Migrations** : elles ajoutent des tables, des colonnes et des index sans rien retirer, par le Job habituel (Kubernetes) ou au démarrage (Docker Compose). Aucune nouvelle variable n'est obligatoire.

## Mise à jour depuis 2.8.x

Les migrations de la 2.9 ajoutent des colonnes sans rien retirer ; elles passent par le Job habituel sur Kubernetes et au démarrage de l'application avec Docker Compose.

- **Kubernetes : action requise avant la mise à jour.** L'application et le Job de migration ne se connectent plus en superutilisateur (voir [Rôles PostgreSQL](#rôles-postgresql)). Avant de déployer la 2.9 :
  1. en superutilisateur, dans le pod PostgreSQL, créer les rôles `benevoles_owner` et `benevoles_app` avec leur mot de passe (hexadécimal, `openssl rand -hex 32`), donner à `benevoles_owner` la propriété des objets du schéma `public` et à `benevoles_app` ses droits sur les lignes, avec les droits par défaut décrits dans [Rôles PostgreSQL](#rôles-postgresql) ;
  2. créer les secrets GitHub `APP_DB_PASSWORD` et `MIGRATE_DB_PASSWORD` avec ces mots de passe. Sans eux, l'étape « Sync k8s secret » s'arrête avant de toucher au cluster et la version en cours continue de servir ;
  3. appliquer les manifestes avec la nouvelle image : `k8s/deployment.yaml` (système de fichiers en lecture seule et trois volumes `emptyDir`, voir [Restrictions des pods](#restrictions-des-pods)), `k8s/job-migrate.yaml` (lit `MIGRATE_DATABASE_URL`) et `k8s/networkpolicy.yaml` (voir [Isolation réseau](#isolation-réseau)).
- **Docker Compose** : rien à changer.
- **Refus d'emails après l'envoi** (facultatif) : les réglages `IMAP_*` activent leur lecture, voir [configuration.md](configuration.md).

## Mise à jour depuis 2.7.x

Les migrations de la 2.8 ajoutent des tables et des colonnes sans rien retirer ; elles passent par le Job habituel sur Kubernetes et au démarrage de l'application avec Docker Compose. Aucune nouvelle variable obligatoire sur Kubernetes.

- **Docker Compose : action requise avant la mise à jour.** `docker-compose.yml` lance lui-même les tâches planifiées (service `cron`) et exige `CRON_SECRET` dans `.env` : sans lui, Compose refuse de démarrer. Y écrire la valeur que votre cron de l'hôte utilise déjà, ou une nouvelle (`openssl rand -base64 32`), et retirer d'abord du cron de l'hôte les appels à `/api/cron/*` : chaque tâche serait sinon appelée deux fois, et des rappels pourraient partir en double. Voir [Mettre à jour une installation Compose existante](#mettre-à-jour-une-installation-compose-existante).
- **Premier super admin** (facultatif) : une instance neuve peut le créer au démarrage à partir de `ADMIN_EMAIL`, `ADMIN_PASSWORD` et `ADMIN_NAME`, sans lancer le seed (voir [configuration.md](configuration.md)).
- **Kubernetes** : `k8s/deployment.yaml` donne à l'application 1 Gi de mémoire au plus (demande : 384 Mi) ; l'appliquer avec la nouvelle image.

## Mise à jour depuis 2.5.x

Les migrations de la 2.6 ajoutent des tables et des colonnes sans rien retirer ; elles passent par le Job habituel sur Kubernetes et au démarrage de l'application avec Docker Compose. Aucune nouvelle variable.

- **Docker Compose : action requise avant la mise à jour.** `POSTGRES_PASSWORD` et `AUTH_SECRET` n'ont plus de valeur par défaut (Compose refuse de démarrer sans eux) et PostgreSQL n'est plus publié sur l'hôte. Sur un volume existant, suivre [Mettre à jour une installation Compose existante](#mettre-à-jour-une-installation-compose-existante) : le mot de passe enregistré par PostgreSQL ne change pas avec la variable.
- **`AUTH_SECRET` et `CRON_SECRET`** : en production, le serveur refuse de démarrer avec une valeur d'exemple publiée dans le dépôt (dont l'ancienne valeur par défaut de `docker-compose.yml` et l'ancienne valeur de `.env.example`) ou trop simple (`src/lib/production-guards.ts`). Générer une valeur aléatoire propre à l'instance (`openssl rand -base64 48`) ; avant de changer un `AUTH_SECRET` déjà utilisé, voir [configuration.md](configuration.md) (registre des effacements).
- **Double authentification du super admin** : `TOKEN_ENCRYPTION_KEY` doit être définie (déjà obligatoire en production) ; elle chiffre aussi le secret du second facteur, et sans elle le super admin ne peut pas se connecter. Chaque super admin active le second facteur à sa prochaine connexion (application d'authentification, puis codes de secours à garder). Téléphone et codes perdus : réinitialisation d'urgence dans [double-authentification.md](double-authentification.md).
- **Reconnexion** : les sessions d'administration sont désormais fermées côté serveur ; chaque organisateur se reconnecte une fois après la mise à jour.
- **Seed en production** : lancé avec `NODE_ENV=production`, le seed refuse de s'exécuter si `ADMIN_PASSWORD` ou `ORG_ADMIN_PASSWORD` manque ou ne respecte pas les règles des mots de passe ; relancé sur des comptes existants, il ferme leurs sessions.
- **Kubernetes** : `k8s/deployment.yaml` donne à l'application une à une les clés de `benevoles-secret` qu'elle lit (`DATABASE_URL`, `AUTH_SECRET` et `TOKEN_ENCRYPTION_KEY` obligatoires, voir [configuration.md](configuration.md#secrets-kubernetes)), et `k8s/networkpolicy.yaml` refuse par défaut les connexions entrantes du namespace (voir [Isolation réseau](#isolation-réseau) : sur un autre cluster, vérifier l'étiquette du pod Traefik avant de l'appliquer).
- **Fonctions bêta** : fermées par défaut. L'opérateur les ouvre dans l'espace super admin (« Fonctions bêta »), puis un propriétaire y fait participer son organisation dans **Paramètres**.

## Mise à jour depuis 2.2.x

Aucune action obligatoire : les migrations de base passent par le Job habituel, et aucune variable n'est ajoutée ou rendue obligatoire.

- **Nouveau CronJob `k8s/cronjob-outbox.yaml`** (`app-outbox`) : il appelle `POST /api/cron/outbox` toutes les 5 minutes pour envoyer les emails arrivés à échéance. Les emails groupés (« inscrit par un organisateur », qui attend 10 minutes après le dernier ajout, et les désistements d'un même événement, 5 minutes) l'attendent ; sans lui, ils partent seulement au passage horaire de `/api/cron/reminders`. `deploy.yml` l'applique ; en déploiement manuel : `kubectl apply -f k8s/cronjob-outbox.yaml`. Il lit `NEXT_PUBLIC_APP_URL` et `CRON_SECRET` dans `benevoles-secret`, comme les autres.
- **Docker Compose ou autre hébergement** : ajouter au cron de l'hôte `*/5 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://votre-domaine.com/api/cron/outbox` (voir [Tâches planifiées](../README.md#tâches-planifiées-cron)).

## Mise à jour depuis 1.x

La version 2.0 ne se met pas à jour sans préparation :

- `TOKEN_ENCRYPTION_KEY` est **obligatoire en production** : sans elle, le serveur refuse de démarrer. Une clé mal formée, ou une valeur invalide de `APP_TIME_ZONE`, bloque aussi le démarrage.
- Sur Kubernetes, les pods de l'application ne migrent plus la base au démarrage (`MIGRATE_ON_START=false`) : les migrations passent par le Job `k8s/job-migrate.yaml`, **avant** la mise à jour du Deployment.
- Deux nouveaux manifestes : `k8s/ingressroute-tokens.yaml` (liens personnels exclus des journaux d'accès) et `k8s/traefik-config.yaml` (adresse réelle des visiteurs).

### 1. Sauvegarder

Cette sauvegarde est le seul retour arrière possible (étape 9).

```bash
# Kubernetes
kubectl -n benevoles create job --from=cronjob/postgres-backup backup-avant-2-0
kubectl -n benevoles wait --for=condition=complete job/backup-avant-2-0 --timeout=600s

# Docker Compose
docker compose exec -T postgres pg_dump -U benevoles benevoles | gzip > benevoles-avant-2.0.sql.gz
```

### 2. Vérifier que les migrations passeront

Deux migrations s'arrêtent sur des données qu'elles ne savent pas traiter. Chacune de ces requêtes doit renvoyer 0 ligne :

```sql
-- Emails qui ne diffèrent que par la casse ou des espaces : fusionner les fiches d'abord
SELECT "organizationId", lower(trim(email)) FROM "Volunteer" WHERE email IS NOT NULL AND "organizationId" IS NOT NULL GROUP BY 1, 2 HAVING count(*) > 1;
SELECT lower(trim(email)) FROM "AdminUser" GROUP BY 1 HAVING count(*) > 1;
SELECT "eventId", "roleName", lower(trim(email)) FROM "SectorLeader" GROUP BY 1, 2, 3 HAVING count(*) > 1;
-- Valeurs de statut hors liste
SELECT id, status FROM "Registration" WHERE status NOT IN ('active', 'waiting', 'offered', 'cancelled', 'deleted');
SELECT id, source FROM "Registration" WHERE source NOT IN ('public_form', 'admin_manual');
SELECT id, status FROM "Shift" WHERE status NOT IN ('open', 'full', 'closed', 'cancelled');
SELECT id, "publicStatus" FROM "Event" WHERE "publicStatus" NOT IN ('draft', 'published', 'archived');
SELECT id, role FROM "AdminUser" WHERE role NOT IN ('admin', 'super_admin');
```

La recherche sans accents demande l'extension PostgreSQL `unaccent` (`CREATE EXTENSION IF NOT EXISTS unaccent`) : l'utilisateur de la base doit avoir le droit de la créer. Les images officielles `postgres` la fournissent.

### 3. Générer la clé et la conserver

```bash
openssl rand -base64 32
```

La ranger **d'abord** dans un gestionnaire de mots de passe, hors du serveur et hors du dépôt. Perdue, elle ne casse pas les liens déjà envoyés (ils sont reconnus par leur empreinte), mais l'application ne peut plus les renvoyer : rappels, « renvoyer le lien », notifications aux responsables. Pour la changer plus tard, suivre [Rotation de la clé de chiffrement](configuration.md#rotation-de-la-clé-de-chiffrement). `TOKEN_ENCRYPTION_KEY_ID` et `TOKEN_ENCRYPTION_PREVIOUS_KEYS` ne servent qu'aux rotations : les laisser vides.

### 4. Installer la clé

- **Avec `deploy.yml`** : `gh secret set TOKEN_ENCRYPTION_KEY --env production`. Le workflow s'arrête avant de toucher au cluster si ce secret manque, et il régénère `benevoles-secret` à chaque déploiement : une modification manuelle d'une clé qu'il gère serait écrasée (liste des clés : [configuration.md](configuration.md#secrets-kubernetes)).
- **Kubernetes à la main** : ajouter `TOKEN_ENCRYPTION_KEY` dans `benevoles-secret` (modèle : `k8s/secret.yaml`). Vérifier aussi que ce secret contient `CRON_SECRET` et `NEXT_PUBLIC_APP_URL` : les CronJobs de sauvegarde les lisent, et sans eux leur pod ne démarre pas.
- **Docker Compose** : `TOKEN_ENCRYPTION_KEY` et `CRON_SECRET` dans le fichier `.env` à côté de `docker-compose.yml` : sans lui, la tâche de nettoyage est refusée et les anciens liens ne sont jamais chiffrés.

### 5. Kubernetes

Avec `deploy.yml`, un push sur `main` applique tout dans le bon ordre. À la main, suivre [Mise en place manuelle](#mise-en-place-manuelle) : migrations d'abord, et ne pas continuer si le Job échoue (`backoffLimit: 0`).

`k8s/traefik-config.yaml` n'est **pas** appliqué par `deploy.yml` : il règle le Traefik de k3s partagé par tous les sites du cluster (`kube-system`) : adresse réelle des visiteurs, journaux d'accès dans un fichier du nœud, délais de lecture et d'écriture de 30 min. Un `HelmChartConfig` `traefik` existant serait remplacé : fusionner d'abord ses réglages. Créer d'abord sur le nœud le répertoire `/var/log/traefik` (root, groupe 65532), le fichier `access.log` (65532, 0640) et `/var/log/traefik-archive` (root), puis installer la rotation et le script ([`k8s/log-rotation.md`](../k8s/log-rotation.md), « Mise en place ») : sans ce répertoire, le nouveau pod Traefik ne démarre pas. À appliquer ensuite :

```bash
kubectl apply -f k8s/traefik-config.yaml
kubectl -n kube-system get svc traefik -o jsonpath='{.spec.externalTrafficPolicy}'   # Local
```

`ingressroute-tokens.yaml` demande Traefik 3.1 ou plus récent, et ses domaines (`benevol.app`) et son secret TLS sont écrits en dur, comme les domaines de `ingressroute-http.yaml` : les adapter pour un autre domaine.

**Pendant le remplacement du pod**, le code 1.x tourne sur le schéma 2.0 et ne peut plus créer d'inscription, de responsable de secteur ni d'invitation (nouvelle colonne obligatoire qu'il ne remplit pas). Déployer hors période d'inscriptions, ou passer ponctuellement la `strategy` du Deployment à `Recreate` (courte coupure au lieu d'erreurs).

### 6. Docker Compose

```bash
git pull
docker compose up -d --build
docker compose logs -f app   # « ✓ Migrations appliquées », puis démarrage du serveur
```

Avec Compose, les migrations tournent au démarrage du conteneur (`MIGRATE_ON_START` vaut `true` par défaut).

### 7. Vérifier

- Journaux de l'application : sur Kubernetes, « ↷ Migrations ignorées (MIGRATE_ON_START=false…) », et aucune erreur `TOKEN_ENCRYPTION_KEY` ni `APP_TIME_ZONE`.
- `/api/health` répond `200`.
- Page **Santé du service** (super admin) : « Migrations de la base » sans migration en attente, « Chiffrement des liens personnels » à « Configuré. », et le lendemain « Nettoyage nocturne » à jour.

### 8. Liens des bénévoles existants

Aucun lien envoyé n'est cassé : la migration calcule l'empreinte de chaque lien existant. Les nouveaux liens sont chiffrés dès la mise en service ; les anciens le sont au passage suivant de la tâche de nettoyage (02:00 UTC), par lots. Pour le lancer tout de suite :

```bash
# Kubernetes
kubectl -n benevoles create job --from=cronjob/app-cleanup cleanup-manuel
kubectl -n benevoles logs -f job/cleanup-manuel

# Docker Compose
curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/cleanup
```

Ce passage fait aussi la purge habituelle des données arrivées en fin de durée de conservation.

### 9. Retour arrière

Revenir à une image 1.x sur une base migrée ne fonctionne pas : le code 1.x ne peut plus créer d'inscription, et il ne retrouve pas les liens chiffrés. Le seul retour arrière est la restauration de la sauvegarde de l'étape 1, en perdant ce qui a été saisi depuis.

## Référencement et aperçus de liens

Les adresses absolues des pages (canonique, Open Graph, données structurées, sitemaps) viennent de
`NEXT_PUBLIC_APP_URL`, lue à chaque requête : l'image est construite sans elle, et aucune page n'est
générée au build (`connection()` dans `src/app/layout.tsx`). Elle doit donc être définie dans
l'environnement du conteneur, pas comme argument de build.

Le domaine principal sert :

- `/robots.txt` : moteurs de recherche et assistants IA autorisés sur les pages publiques
  (`src/lib/crawlers.ts`), zones privées exclues, et l'adresse de l'index des sitemaps ;
- `/sitemap-index.xml` : le sitemap de `www` (accueil, fonctionnalités, documentation, pages
  légales), puis celui de chaque organisation active qui a au moins un événement publié et répertorié
  (`<slug>.benevol.app/sitemap.xml`) ;
- `/llms.txt` et `/llms-full.txt` : le site résumé pour les assistants IA ;
- `/og-image.png/<chemin>` : l'image d'aperçu de chaque page publique.

Une fois, après le premier déploiement qui les contient :

1. **Google Search Console**, propriété de domaine `benevol.app` (elle couvre `www` et tous les
   sous-domaines) : **Sitemaps**, soumettre `https://www.benevol.app/sitemap-index.xml`. Les
   sitemaps des organisations, sur d'autres sous-domaines, sont acceptés parce que la propriété de
   domaine les couvre. L'ancien `sitemap.xml` soumis peut rester.
2. **Bing Webmaster Tools** (son index sert aussi à d'autres moteurs, dont DuckDuckGo) : importer
   le site depuis la Search Console, ou vérifier `benevol.app` par DNS, puis soumettre le même index.
3. Vérifier un aperçu : l'outil d'inspection d'URL de la Search Console, le
   [Rich Results Test](https://search.google.com/test/rich-results) sur une fiche (`TechArticle`,
   `BreadcrumbList`) et le [Sharing Debugger](https://developers.facebook.com/tools/debug/) de Meta
   sur `/doc` (image, titre, description, adresse en `https://www.benevol.app`). Ce dernier vide aussi
   le cache des aperçus déjà partagés avec l'ancienne adresse `localhost`.

## Serveur de médias (vidéos)

`k8s/media.yaml` sert les tutoriels vidéo sur `https://medias.benevol.app` : un nginx, un volume
`local-path` de 2 Go, un Service et un Ingress de priorité Traefik 200, au-dessus de la règle joker
de `k8s/ingress.yaml` (100) pour que ce sous-domaine n'atteigne jamais l'application. Le TLS vient du
certificat joker existant. Il n'est pas appliqué par le workflow de déploiement :

```bash
kubectl apply -f k8s/media.yaml
kubectl -n benevoles rollout status deploy/benevoles-media
```

Les fichiers s'envoient depuis un poste qui a les rendus (`videos/output`) avec
`make video-publish KUBE_CONTEXT=<contexte> APPLY=1` (voir `videos/README.md`). Le volume ne contient
aucune donnée personnelle et n'est pas sauvegardé : les vidéos se régénèrent depuis les sources.
`medias` est réservé et ne peut pas devenir le slug d'une organisation.

## Webhook DNS Gandi

`k8s/gandi-webhook/` est un programme Go (`main.go`, `gandiclient.go`) construit par son propre `Dockerfile`. Il implémente le webhook cert-manager qui crée les enregistrements DNS-01 chez Gandi, nécessaire au certificat wildcard.

Le workflow `gandi-webhook.yml` construit l'image à chaque pull request touchant `k8s/gandi-webhook/` (sans la publier) et la publie sur GHCR (`:latest` et `:<sha du commit>`) à chaque push sur `main`. Le déploiement Kubernetes de ce webhook n'est pas appliqué par `deploy.yml` : il se met à jour à la main.

Le manifeste `k8s/gandi-webhook.yaml` référence le tag du commit et non `:latest`, avec `imagePullPolicy: IfNotPresent` : avec `:latest`, un redémarrage réutiliserait l'image en cache sur le nœud et ne chargerait jamais la nouvelle. Pour mettre à jour après un changement de `k8s/gandi-webhook/` :

```bash
# 1. Attendre la fin du workflow « Build Gandi Webhook » sur main, puis :
SHA=$(git rev-parse origin/main)
kubectl -n cert-manager set image deploy/cert-manager-webhook-gandi \
  cert-manager-webhook-gandi=ghcr.io/pvollenweider/benevoles/gandi-webhook:$SHA
kubectl -n cert-manager rollout status deploy/cert-manager-webhook-gandi
kubectl get apiservice v1alpha1.acme.bwolf.me   # AVAILABLE doit être True
# 2. Reporter le tag dans k8s/gandi-webhook.yaml (image:) et commiter.
```

Retour arrière : `set image` avec l'empreinte de l'image précédente (`kubectl -n cert-manager get pod <pod> -o jsonpath='{.status.containerStatuses[0].imageID}'`, à noter avant la mise à jour). Le renouvellement du certificat wildcard (visible avec `kubectl -n benevoles get certificate benevol-app-wildcard`) est le seul test réel du webhook contre l'API Gandi.

## Alertes à l'opérateur

L'opérateur de l'instance est prévenu par une notification ntfy sur son téléphone et par un email (#810, `src/lib/operator-alerts.ts`) :

| Alerte | Quand | Priorité ntfy |
|---|---|---|
| « Nouvelle demande d'espace » | une association confirme son inscription en libre-service ; le message reprend le nom de l'espace et le début de sa description, sans lien | 4 |
| « plafond d'envoi atteint » | un plafond d'envoi d'emails est atteint (au plus une fois par heure, par plafond et par organisation) ; le détail des 7 derniers jours (emails retenus, refusés, encore en attente) est en haut de la liste des organisations du super admin | 4 |
| « espaces en attente » | récapitulatif quotidien, tant que des espaces attendent une validation (cron de nettoyage) | 3 |

**Deux canaux, de rôles différents.** La notification ntfy prévient vite ; l'email est la garantie (iOS peut retenir une notification plusieurs minutes, et ntfy.sh peut ne pas répondre). Les deux partent en même temps : l'email n'attend jamais la notification. La notification est tentée trois fois (tout de suite, après 2 s, puis après 10 s) en cas de coupure réseau, de réponse 429 ou d'erreur 5xx de ntfy, une seule fois si ntfy refuse la demande ; un échec final est signalé une fois à Sentry (`operator_alert.ntfy`).

**Destinataire de l'email** : `OPERATOR_ALERT_EMAIL` si elle est définie, sinon chaque super admin actif à son adresse de connexion. L'adresse de connexion d'un super admin n'est pas forcément une vraie boîte : dans ce cas, définir `OPERATOR_ALERT_EMAIL`. Ce n'est pas un compte, juste un destinataire : elle peut être une adresse déjà utilisée pour se connecter ailleurs sur l'instance.

### Mise en place

1. Choisir un sujet ntfy long et aléatoire : sur ntfy.sh, le nom du sujet tient lieu de mot de passe (quiconque le connaît peut lire et écrire). Ne jamais l'écrire dans le dépôt, un ticket ou une page publique.
2. S'abonner au sujet dans l'application ntfy du téléphone, et vérifier qu'une notification de priorité 4 passe le mode « Ne pas déranger » si on le souhaite.
3. Secrets GitHub (voir « Changer un secret en production ») :

```bash
gh secret set NTFY_URL --env production --repo <dépôt> --body "https://ntfy.sh/<sujet>"
gh secret set OPERATOR_ALERT_EMAIL --env production --repo <dépôt> --body "operateur@exemple.org"
```

4. Déployer (push sur `main`), ou relancer le dernier déploiement puis redémarrer le pod.

### Tester

- La sortie réseau et le sujet, depuis le pod, sans passer par le code des alertes (envoie une vraie notification) :

```bash
kubectl -n benevoles exec deploy/benevoles-app -- node -e 'fetch(process.env.NTFY_URL,{method:"POST",headers:{Title:"Test depuis le pod",Priority:"4"},body:"Test"}).then(r=>console.log(r.status)).catch(e=>console.log("FAIL",e.cause?.code||e.name))'
```

- Le parcours complet : une demande sur `/inscription` avec une adresse jamais utilisée, puis « Confirmer » dans l'email reçu. La notification et l'email « Nouvelle demande d'espace » doivent arriver. Une demande confirmée avant la mise en place n'envoie rien de plus.
- En cas d'absence : `kubectl -n benevoles logs deploy/benevoles-app | grep operator_alert` montre les échecs (par exemple `ConnectTimeoutError` si ntfy.sh n'a pas répondu, ou un statut HTTP de refus).

## Compter les emails envoyés

Le nettoyage nocturne agrège les emails de la file d'envoi avant de les supprimer (#1269) : par
organisation (ou « plateforme » pour ceux qui n'en ont pas), jour UTC de mise en file, type d'email
et résultat — envoyé, en échec, ou annulé avec la classe de sa raison (`limit:recipient_per_hour`,
`org_inactive`…) —, avec un nombre. Ni destinataire, ni adresse, ni contenu, ni identifiant de
bénévole. Les compteurs sont gardés 13 mois (voir `docs/retention.md`).

Lecture en SQL, sans passer par l'application (base en lecture seule) :

```sql
SELECT
  COALESCE(o.name, 'plateforme') AS organisation,
  c."day"::date                  AS jour,
  c."kind"                       AS type,
  c."outcome"                    AS resultat,
  NULLIF(c."reason", '')         AS raison,
  c."count"                      AS nombre
FROM "NotificationDeliveryCount" c
LEFT JOIN "Organization" o ON o.id = c."organizationId"
WHERE c."day" >= date_trunc('month', now()) - interval '2 months'
ORDER BY jour DESC, organisation, type, resultat;
```

Pour une organisation et une période précises, remplacer le `WHERE` :

```sql
WHERE o."slug" = 'mon-asso'
  AND c."day" >= DATE '2026-11-01'
  AND c."day" <  DATE '2026-12-01'
```

## CI/CD

| Workflow | Déclencheur | Étapes |
|----------|-------------|--------|
| `ci.yml` | pull request vers `main` | aucune source publique en brouillon (`check-no-draft-content.mjs`) ; type-check, lint, tests Vitest avec couverture, `check-security-md.mjs`, `check-migrations.mjs` (migrations compatibles avec la version précédente), `check-doc-screenshots.mjs` (captures de la documentation à jour) ; un `next build` partagé (job Build), puis le job Lighthouse et deux jobs E2E : base migrée et seedée, tests d'intégration (`npm run test:integration`, premier job), tests Playwright répartis entre les deux |
| `deploy.yml` | push sur `main` | type-check, lint, tests, en parallèle de la construction et de la publication de l'image sur GHCR ; Job de migration, puis déploiement Kubernetes (voir « Ordre de déploiement ») |
| `gandi-webhook.yml` | pull request ou push sur `main` touchant `k8s/gandi-webhook/` | construction de l'image du webhook ; publication sur GHCR seulement sur push |
| `mirror-ci-images.yml` | manuel, chaque lundi à 04:17 UTC, ou pull request et push sur `main` touchant ce fichier | copie vers GHCR des images Postgres et Mailpit utilisées par la CI |

Un nouveau push sur une pull request annule le run `ci.yml` du push précédent, dont le résultat ne dit plus rien de la branche.

### Construction partagée en CI

Le job **Build (Next.js)** de `ci.yml` fait le seul `next build` du run, sur le commit de fusion de la pull request, avec les réglages de build qu'avaient les jobs E2E et Lighthouse (sans base de données : le build n'en lit aucune). Il publie `.next` en artefact `next-build` (une archive `tar` compressée, environ 30 Mo, gardée 3 jours), sans le cache de Turbopack, la copie `standalone` (propre à Docker) ni les traces, avec un manifeste `.next/ci-build.json` écrit par `scripts/ci-build-artifact.mjs`.

Les deux jobs **E2E (Playwright, 1/2 et 2/2)** et le job **Lighthouse** installent les dépendances du même `package-lock.json`, téléchargent l'artefact et le vérifient avant de lancer `next start` dessus (`E2E_SERVER=prebuilt` pour Playwright) : même run, même commit et même arbre Git (`HEAD^{tree}`), même `package-lock.json`, même plateforme, même version majeure de Node, mêmes valeurs `NEXT_PUBLIC_*` (inscrites dans le build), et un `.next/BUILD_ID` conforme. À la moindre différence, le job échoue ; il ne reconstruit jamais l'application lui-même, et sans build `next start` s'arrête. Le build tourne sur le même runner Ubuntu que ses consommateurs : rien n'est copié vers l'image Alpine de production, construite à part par `deploy.yml`.

Chaque job E2E a sa propre base PostgreSQL, sa propre boîte Mailpit et son propre seed. Playwright répartit les fichiers de tests entre eux (`--shard=1/2`, `--shard=2/2`), toujours un fichier à la fois dans chaque job ; les tests d'intégration ne tournent que dans le premier. Les deux projets (Chromium et WebKit iPhone) sont conservés.

Relances :

- « Re-run failed jobs » sur un job E2E ou Lighthouse réutilise l'artefact du run tant qu'il existe (3 jours) ;
- au-delà, ou si l'artefact manque, le téléchargement échoue : relancer tout le run (« Re-run all jobs »), qui reconstruit et remplace l'artefact ;
- un artefact d'un autre run n'est jamais accepté (le manifeste porte l'identifiant du run).

Caches : `actions/setup-node` garde le cache npm (les téléchargements, pas `npm ci`, qui tourne dans chaque job). Le cache de build de Turbopack (`.next/cache`, environ 350 Mo) n'est sauvegardé ni en CI ni dans Docker : le cache GitHub Actions du dépôt dépasse déjà sa limite de 10 Go, et un cache par push de pull request évincerait celui de BuildKit dont dépend la vitesse du déploiement. Le `Dockerfile` le supprime dans la couche du build, que l'export `mode=max` de BuildKit téléversait à chaque déploiement.

Pas de promotion de l'image de la pull request en production : la CI ne construit pas d'image, et une image de PR serait faite d'un autre commit (le commit de fusion temporaire), d'un autre `GIT_SHA`, de dates de documentation qui peuvent changer après un squash, et sans les secrets Sentry. Une promotion sans reconstruction demanderait une empreinte vérifiable du contenu compilé (arbre Git, `doc-lastmod.json`, arguments de build, image de base, dépendances), recalculée après la fusion à partir de sources de confiance, et la séparation de `GIT_SHA` du contenu compilé : piste non retenue pour l'instant.

L'analyse CodeQL (JavaScript/TypeScript, Go, Actions) ne figure pas dans `.github/workflows/` : elle est configurée côté GitHub (paramètres de sécurité du dépôt).

Chaque push sur `main` déploie donc en production. Les versions sont marquées par un commit `release: vX.Y.Z` (checklist dans [docs/maintenance.md](maintenance.md#publier-une-nouvelle-version)), un tag `vX.Y.Z` et une release GitHub.

## Corriger d'anciens horaires hors plage

L'application borne les horaires à `00:00`–`23:59`. Une base créée avant la version 1.13.0 peut contenir des heures comme `24:00`, `26:00` ou `25:30` (créneaux de nuit saisis en prolongeant la journée, ou créés en faisant glisser une barre sur le planning administrateur), et même des heures négatives (`-2:-15`). L'affichage les lit modulo 24, mais il est préférable de les convertir.

La requête ci-dessous, testée sur une base locale, fait deux choses : un créneau qui commence à `24:00` ou plus passe au **jour suivant** avec l'horloge remise à zéro (vendredi `24:00`–`26:00` devient samedi `00:00`–`02:00`), et un créneau qui commence avant minuit et finit à `24:00` ou plus garde sa date avec une fin qui repart à zéro (`23:00`–`25:00` devient `23:00`–`01:00`). L'instant réel du créneau ne change pas, donc les rappels non plus. Les valeurs qui restent invalides (heures négatives) sont listées pour être corrigées à la main, ou supprimées si le créneau est annulé.

```sql
BEGIN;

UPDATE "Shift" s SET
  date = s.date + INTERVAL '1 day',
  "startTime" = lpad((split_part(s."startTime", ':', 1)::int - 24)::text, 2, '0') || ':' || split_part(s."startTime", ':', 2),
  "endTime" = CASE
    WHEN split_part(s."endTime", ':', 1)::int >= 24
    THEN lpad((split_part(s."endTime", ':', 1)::int - 24)::text, 2, '0') || ':' || split_part(s."endTime", ':', 2)
    ELSE s."endTime" END
WHERE s."startTime" ~ '^[0-9]{2}:[0-9]{2}$' AND s."endTime" ~ '^[0-9]{2}:[0-9]{2}$'
  AND split_part(s."startTime", ':', 1)::int >= 24;

UPDATE "Shift" s SET
  "endTime" = lpad((split_part(s."endTime", ':', 1)::int - 24)::text, 2, '0') || ':' || split_part(s."endTime", ':', 2)
WHERE s."startTime" ~ '^[0-9]{2}:[0-9]{2}$' AND s."endTime" ~ '^[0-9]{2}:[0-9]{2}$'
  AND split_part(s."startTime", ':', 1)::int < 24
  AND split_part(s."endTime", ':', 1)::int >= 24;

-- Ce qui reste hors format, à corriger à la main :
SELECT s.id, s.date::date AS jour, s."roleName", s."startTime", s."endTime", s.status
FROM "Shift" s
WHERE s."startTime" !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR s."endTime" !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$';

-- Vérifier, puis COMMIT; (ou ROLLBACK; pour annuler)
```

Ne la lancer qu'après avoir listé les lignes concernées avec le `SELECT` final seul, et de préférence en dehors d'un événement en cours : les créneaux déplacés changent de colonne de jour sur le planning. La sauvegarde chiffrée de la nuit (`k8s/cronjob-backup.yaml`) permet de revenir en arrière.

## Sauvegarde et restauration

`cronjob-backup.yaml` produit chaque nuit, à 01:00 UTC, un `pg_dump` chiffré avec `BACKUP_PASSPHRASE`, sur le volume `backup-pvc`, conservé 30 jours. Les fichiers s'appellent `/backups/benevoles_YYYY-MM-DD_HH-MM.sql.gz.gpg`.

Le chiffrement est fait par GnuPG (`gpg --symmetric`, AES-256, avec son contrôle d'intégrité) : un fichier modifié après coup ne se déchiffre plus, `gpg` s'arrête sur une erreur. La phrase secrète est lue sur l'entrée standard de `gpg` ; elle n'est jamais un argument de commande et n'apparaît pas dans la liste des processus. Le format est celui que lit tout GnuPG 2.2 ou plus récent (macOS avec Homebrew, Debian, Ubuntu).

Le job a deux conteneurs. Le premier (`backup`, image `postgres:19`, qui fournit `pg_dump` et `gpg` : rien n'est installé à l'exécution) écrit chaque étape dans un fichier, vérifie que le dump dépasse 1 Ko, re-déchiffre le fichier produit avant de le garder et supprime les fichiers de plus de 30 jours ; toute anomalie fait échouer le job, et un fichier qui ne passe pas la vérification est supprimé. Le second (`heartbeat`, image `curl`) n'est lancé que si le premier a réussi et envoie le signal de vie. Journaux d'un job : `kubectl -n benevoles logs job/<nom> -c backup` pour la sauvegarde, `kubectl -n benevoles logs job/<nom>` pour le signal de vie.

Déchiffrement (commandes données en en-tête du manifeste) ; `gpg` demande la phrase secrète :

```bash
gpg --pinentry-mode loopback --output dump.sql.gz --decrypt benevoles_<date>.sql.gz.gpg \
  && gunzip dump.sql.gz
```

Si `gpg` signale une erreur (mauvaise phrase secrète, ou « encrypted message has been manipulated »), le fichier `dump.sql.gz` éventuellement écrit n'est pas fiable : le supprimer et prendre une autre sauvegarde.

**Ancien format.** Les fichiers `benevoles_YYYY-MM-DD_HH-MM.sql.gz.enc` ont été chiffrés avec `openssl` (AES-256-CBC, sans contrôle d'intégrité), avec la même phrase secrète. Il en reste sur le volume jusqu'à leur rotation à 30 jours, et hors site jusqu'à 90 jours. Ceux antérieurs au 22/09/2026 sont vides (0 octet) et ne sont pas restaurables : les ignorer. `openssl` demande la phrase secrète :

```bash
openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 \
  -in benevoles_<date>.sql.gz.enc -out dump.sql.gz && gunzip dump.sql.gz
```

Dans un script, ne pas écrire la phrase secrète sur la ligne de commande : `gpg --batch --pinentry-mode loopback --passphrase-fd 0` la lit sur l'entrée standard, et `openssl … -pass env:BACKUP_PASSPHRASE` dans une variable d'environnement (c'est ce que fait `scripts/restore-test-offsite.sh`).

**Créer les rôles avant de restaurer.** Le dump nomme les rôles `benevoles_owner` et `benevoles_app` (propriétaires des objets, droits, droits par défaut), mais ne les contient pas : un rôle appartient au serveur PostgreSQL, pas à la base. Dans le même serveur, ils existent déjà. Sur un serveur neuf (volume perdu, autre cluster) :

- si les deux rôles existent avant le chargement avec `psql`, la base restaurée a les mêmes propriétaires, droits et droits par défaut que l'originale, sans aucune erreur ;
- sinon, `psql` signale une erreur `role "benevoles_app" does not exist` ou `role "benevoles_owner" does not exist` pour chaque ligne qui les nomme (135 avec le schéma actuel), mais charge toutes les données ; tous les objets appartiennent alors à celui qui restaure, et l'application n'a aucun droit. Créer ensuite les rôles et rejouer le transfert de propriété et l'attribution des droits (procédure de l'opérateur) donne le même résultat que la restauration précédente.

Dans les deux cas, un rôle recréé reçoit à nouveau le mot de passe de son secret GitHub. `scripts/restore-test-offsite.sh` charge le dump sans créer ces rôles et ignore ces erreurs : il prouve que les données se restaurent, pas les droits.

**Restaurer dans la base de production ramène les données des bénévoles effacés depuis la sauvegarde (#516).** Avant la restauration, exporter le registre des effacements de la base actuelle ; après, le rejouer. Procédure complète : [rgpd/procedure-effacement.md](rgpd/procedure-effacement.md).

### `BACKUP_PASSPHRASE` est un point unique de défaillance

Elle n'existe qu'à un seul endroit : la clé `BACKUP_PASSPHRASE` du secret `benevoles-secret`, sur ce cluster. Elle n'est **pas** synchronisée depuis les secrets GitHub Actions (`deploy.yml` ne la gère pas, contrairement au reste de `benevoles-secret`) — elle a été ajoutée directement dans le cluster, à la main.

Conséquence : si le cluster est perdu **et** que personne n'a cette valeur ailleurs, la copie hors site sur Swiss Backup (voir ci-dessous) ne sert à rien : elle ne contient que du binaire chiffré, pour toujours illisible sans elle. La copie hors site protège contre « le fichier a disparu », pas contre « la clé a disparu » ; les deux protections sont indépendantes.

**À faire une fois, en dehors du cluster** : récupérer la valeur et la noter dans un gestionnaire de mots de passe (jamais dans ce dépôt, ni dans un fichier sur ce même serveur) :

```bash
kubectl -n benevoles get secret benevoles-secret -o jsonpath='{.data.BACKUP_PASSPHRASE}' | base64 -d; echo
```

### Copie hors site

`cronjob-backup-offsite.yaml` copie chaque nuit à 01h30 UTC (30 min après le dump) les fichiers déjà chiffrés du volume des sauvegardes hors site avec `rclone`. Comme les fichiers sont déjà chiffrés AES-256 avant d'être lus par ce job, le fournisseur ne voit jamais rien de lisible sans `BACKUP_PASSPHRASE`. Tout le volume est copié : les fichiers `.sql.gz.gpg` comme les anciens `.sql.gz.enc`.

- Envoi avec `rclone copy --checksum --immutable` (upload seulement) puis purge des fichiers de plus de **90 jours** avec `rclone delete --min-age`. Volontairement plus long que la rétention locale de 30 jours du PVC : le but est de pouvoir revenir à un état antérieur à une erreur découverte tard, indépendamment de ce que la rotation locale a déjà supprimé.
- Ce n'est pas un `rclone sync` : un `sync` effacerait chez le fournisseur tout fichier que le PVC a déjà purgé, ce qui viderait la copie hors site en même temps que le volume local en cas de perte du cluster — exactement le scénario que la copie hors site est censée couvrir.

- `--immutable` : un fichier déjà envoyé n'est jamais réécrit. Un dump modifié sur le volume après son envoi est refusé et la copie hors site garde son contenu ; les nouveaux fichiers de la même exécution sont quand même envoyés, puis `rclone` sort en erreur. Le job s'arrête alors avant la purge et sans signal de vie : la page de santé et l'alerte nocturne signalent la copie hors site, chaque nuit tant que le fichier modifié reste sur le volume. Son journal nomme le fichier (`immutable file modified`). Comparer alors ce fichier à sa copie hors site avant de le retirer du volume : un dump ne change jamais après son écriture.

**Un namespace à part.** Le CronJob, l'identifiant du stockage (`rclone-config`) et ses réglages (`offsite-settings`) sont dans le namespace `benevoles-offsite`, pas dans `benevoles` : le compte de déploiement du workflow peut lire tous les secrets de `benevoles` (voir « Accès du workflow aux secrets et au cluster »), et cet identifiant permet aussi de supprimer les copies. Dans `benevoles-offsite`, ce compte n'a aucun droit, et `deploy.yml` n'y applique rien : tout s'y applique à la main.

- Le volume : une réclamation ne se monte pas depuis un autre namespace, et le niveau Pod Security refuse `hostPath`. `k8s/backup-offsite-namespace.yaml` déclare donc un second PersistentVolume, `benevoles-backups-ro`, sur le répertoire du nœud où `backup-pvc` écrit, en lecture seule, que seule la réclamation `backups-ro` de `benevoles-offsite` peut lier. Sa politique est `Retain` et sa classe de stockage est vide : supprimer sa réclamation ne supprime jamais le répertoire des sauvegardes, et le provisionneur `local-path` ne le gère pas. Ne jamais passer cette politique à `Delete`.
- Les réglages : `offsite-settings` porte `OFFSITE_BUCKET`, `CRON_SECRET` et `APP_URL` (signal de vie). Ce sont des copies de clés de `benevoles-secret` : **si `CRON_SECRET` change, recopier ce secret** (étape 2 ci-dessous), sinon la copie continue mais son signal de vie est refusé et la page de santé la dit en retard.
- Ce qui reste possible avec le jeton de déploiement : modifier ou supprimer les dumps sur `backup-pvc`, ou y écrire d'autres fichiers. Les copies déjà envoyées n'en sont pas touchées (pas de `sync`, `--immutable`) ; un dump modifié avant son premier envoi part tel quel.

**Mise en place / migration de la copie hors site.** Sur un cluster où la copie tourne encore dans `benevoles`, comme sur un cluster neuf, dans cet ordre. Aucune commande n'affiche la valeur d'un secret.

```bash
# 1. Namespace, volume en lecture seule, réclamation, règles réseau.
#    Les deux valeurs viennent du volume de backup-pvc ; aucune ne doit être vide.
PV=$(kubectl -n benevoles get pvc backup-pvc -o jsonpath='{.spec.volumeName}')
export BACKUP_PV_PATH=$(kubectl get pv "$PV" -o jsonpath='{.spec.local.path}')
export BACKUP_NODE=$(kubectl get pv "$PV" -o jsonpath='{.spec.nodeAffinity.required.nodeSelectorTerms[0].matchExpressions[0].values[0]}')
echo "$BACKUP_PV_PATH sur $BACKUP_NODE"
[ -n "$BACKUP_PV_PATH" ] && [ -n "$BACKUP_NODE" ] \
  && envsubst '$BACKUP_PV_PATH $BACKUP_NODE' < k8s/backup-offsite-namespace.yaml | kubectl apply -f -
kubectl -n benevoles-offsite get pvc backups-ro        # STATUS : Bound
kubectl get pv benevoles-backups-ro -o jsonpath='{.spec.persistentVolumeReclaimPolicy}{"\n"}'   # Retain

# 2. Les deux secrets, copiés du namespace benevoles par un tube.
kubectl -n benevoles get secret rclone-config -o json \
  | jq 'del(.metadata.uid, .metadata.resourceVersion, .metadata.creationTimestamp, .metadata.annotations, .metadata.ownerReferences, .metadata.managedFields) | .metadata.namespace = "benevoles-offsite"' \
  | kubectl apply -f -
kubectl -n benevoles get secret benevoles-secret -o json \
  | jq '{apiVersion: "v1", kind: "Secret", type: "Opaque", metadata: {name: "offsite-settings", namespace: "benevoles-offsite"}, data: {OFFSITE_BUCKET: .data.OFFSITE_BUCKET, CRON_SECRET: .data.CRON_SECRET, APP_URL: .data.NEXT_PUBLIC_APP_URL}}' \
  | kubectl apply -f -
#    Contrôle, noms des clés seulement : ["rclone.conf"], puis trois fois true.
kubectl -n benevoles-offsite get secret rclone-config -o json | jq '.data | keys'
kubectl -n benevoles-offsite get secret offsite-settings -o json | jq '.data | map_values(length > 0)'

# 3. Le CronJob.
kubectl apply -f k8s/cronjob-backup-offsite.yaml

# 4. Un essai à la main, puis son journal : envoi, purge, inventaire, et la réponse du signal de
#    vie en dernière ligne (« heartbeat non envoyé » dit qu'il n'est pas parti).
kubectl -n benevoles-offsite create job --from=cronjob/backup-offsite offsite-essai
kubectl -n benevoles-offsite wait --for=condition=complete job/offsite-essai --timeout=600s
kubectl -n benevoles-offsite logs job/offsite-essai
#    /super-admin/health : « Copie hors site » porte l'heure de cet essai.
kubectl -n benevoles-offsite delete job offsite-essai

# 5. Seulement après un essai réussi, retirer l'ancienne copie du namespace benevoles
#    (migration seulement ; kubectl apply ne supprime jamais ce qui a quitté un manifeste).
kubectl -n benevoles delete cronjob backup-offsite
kubectl -n benevoles delete networkpolicy backup-offsite-egress
kubectl -n benevoles delete secret rclone-config
```

Après une migration, changer le mot de passe de l'appareil Swiss Backup : l'ancien a vécu dans un namespace où le compte de déploiement pouvait le lire, et le déplacer ne le rend pas neuf. Dans le Manager Infomaniak, donner un nouveau mot de passe à l'appareil, le reporter dans le `rclone.conf` local, recréer `rclone-config` dans `benevoles-offsite` (commande de « Mise en place du remote Swiss Backup » ci-dessous), puis relancer l'essai de l'étape 4. La copie de l'étape 2 ne sert qu'à passer d'un namespace à l'autre sans nuit sans copie.

Sur un cluster neuf, `rclone-config` n'existe pas encore dans `benevoles` : à l'étape 2, le créer directement dans `benevoles-offsite` (commande de « Mise en place du remote Swiss Backup » ci-dessous), et il n'y a pas d'étape 5. Tant que l'étape 5 n'est pas faite, l'ancien CronJob de `benevoles` continue de copier chaque nuit : la migration ne laisse aucune nuit sans copie. Faire l'étape 5 dans la foulée d'un essai réussi, pour que deux jobs n'envoient pas les mêmes fichiers la même nuit. Si l'essai de l'étape 4 échoue (`kubectl -n benevoles-offsite describe job offsite-essai`, puis `describe pod`), ne rien supprimer.

À refaire ensuite :

- **`CRON_SECRET` change** : relancer la commande de l'étape 2 qui écrit `offsite-settings`, après le déploiement qui a mis la nouvelle valeur dans `benevoles-secret`. De même si `OFFSITE_BUCKET` change.
- **Le mot de passe de l'appareil Swiss Backup change** : recréer `rclone-config` dans `benevoles-offsite` (commande ci-dessous).
- **Le volume `backup-pvc` est recréé** (nouveau cluster, restauration) : son répertoire change, et la source d'un PersistentVolume ne se modifie pas. Supprimer la réclamation et le volume en lecture seule, ce qui n'efface rien sur le disque (`Retain`, aucune classe de stockage), puis refaire l'étape 1 avec la nouvelle valeur :

  ```bash
  kubectl -n benevoles-offsite delete pvc backups-ro
  kubectl delete pv benevoles-backups-ro
  ```

**Fournisseur : Infomaniak Swiss Backup** (#524), stockage OpenStack Swift en Suisse, remote rclone `swissbackup`, container donné par `OFFSITE_BUCKET`. Jusqu'au 2026-10-05, la copie partait vers un compte Dropbox individuel (États-Unis) ; ce fournisseur est retiré du CronJob et des scripts (#697), et ses copies sont en cours de suppression.

**Mise en place du remote Swiss Backup** (à faire une fois, en local, jamais dans ce dépôt) :

1. Dans le Manager Infomaniak, créer un appareil Swiss Backup pour rclone et lui donner un mot de passe. Le Manager fournit un bloc `rclone.conf` de type `swift` (`user`, `auth = https://swiss-backup02.infomaniak.com/identity/v3`, `tenant`, `region = RegionOne`, `key = [password]`).
2. Coller ce bloc dans un fichier `rclone.conf` local, renommer sa section en `[swissbackup]` (nom attendu par le CronJob) et remplacer `[password]` par le mot de passe de l'appareil (en clair : rclone ne le chiffre pas pour Swift). Vérifier : `rclone lsd swissbackup:`.
3. Créer le container des sauvegardes : `rclone mkdir swissbackup:benevol-backups`. Son nom devient le secret GitHub `OFFSITE_BUCKET` (repris dans `benevoles-secret` au déploiement suivant, voir [configuration.md](configuration.md#secrets-kubernetes), puis recopié à la main dans `offsite-settings`, étape 2 ci-dessus).
4. Créer ou mettre à jour le secret `rclone-config`, dans le namespace `benevoles-offsite` :

```bash
kubectl create secret generic rclone-config -n benevoles-offsite \
  --from-file=rclone.conf=$HOME/.config/rclone/rclone.conf \
  --save-config --dry-run=client -o yaml | kubectl apply -f -
```

À refaire si le mot de passe de l'appareil Swiss Backup change. Tant que ce secret ou `offsite-settings` n'existe pas, le CronJob échoue simplement (pod qui ne démarre pas) ; ça n'affecte pas le dump local (`cronjob-backup.yaml`), qui est un job séparé. Avec un `OFFSITE_BUCKET` vide, le job s'arrête avant d'appeler rclone.

**`DRY_RUN`** (variable d'environnement du CronJob, `"false"` par défaut) : à `"true"`, `rclone copy` et `rclone delete` reçoivent `--dry-run` (rien n'est envoyé ni supprimé, seul l'inventaire est réel), et le job ne signale pas de réussite à la page santé. Utile pour un test manuel du nouveau remote avant de lui faire confiance (`kubectl -n benevoles-offsite create job --from=cronjob/backup-offsite ... ` avec la variable modifiée dans le Job généré).

**Restauration / test.** `scripts/restore-test-offsite.sh` prend le dump chiffré le plus récent, dans l'un ou l'autre format (`.sql.gz.gpg`, lu avec `gpg`, à installer sur le poste : GnuPG 2.2 ou plus récent ; ou l'ancien `.sql.gz.enc`, lu avec `openssl`), le déchiffre avec `BACKUP_PASSPHRASE`, vérifie le gzip et l'en-tête `pg_dump`, puis, par défaut, le recharge dans un conteneur PostgreSQL 19 jetable (sans port publié, supprimé à la fin) et compare les comptages : organisations, événements, bénévoles, inscriptions et migrations terminées. La sauvegarde est donc réellement restaurable, pas seulement bien formée. Le script ne modifie jamais la copie hors site : montage local en lecture seule, ou `rclone lsl`/`lsf`/`copy` depuis le remote uniquement.

Source du dump, au choix :

- **Montage local Swiss Backup** (application de bureau) : si `SWISSBACKUP_DIR` est défini, ou si `$HOME/SwissBackup/benevol-backups/benevol-backups` existe, le script y prend le plus récent `benevoles_*.sql.gz.gpg` ou `benevoles_*.sql.gz.enc`, en lecture seule.
- **Remote rclone** : sinon, avec `OFFSITE_BUCKET` (container Swiss Backup) et éventuellement `RCLONE_CONFIG` :

  ```bash
  # montage local, dossier par défaut ou SWISSBACKUP_DIR=…
  ./scripts/restore-test-offsite.sh

  # remote rclone
  OFFSITE_BUCKET=<container> \
  RCLONE_CONFIG=$HOME/.config/rclone/rclone.conf \
  ./scripts/restore-test-offsite.sh
  ```

La phrase secrète est lue dans `BACKUP_PASSPHRASE` si elle est définie, sinon demandée en saisie masquée sur le terminal ; elle n'apparaît jamais dans la liste des processus, et un fichier `.sql.gz.gpg` modifié après son chiffrement est refusé. `make restore-test-offsite` lance la même chose sans afficher de secret. Sans Docker, `RESTORE_MODE=header` se limite à l'ancienne vérification d'en-tête ; le script indique toujours le mode utilisé. L'image PostgreSQL se change avec `RESTORE_PG_IMAGE` (défaut `postgres:16`, la version de production).

Le script affiche à la fin la commande `kubectl exec` à lancer pour enregistrer le test sur la page de santé (voir « Checklist opérationnelle » ci-dessous) ; il ne l'envoie pas lui-même et ne lit pas `CRON_SECRET` sur le poste, pour qu'un essai local ne signale jamais un faux succès en production. La phrase secrète doit rester dans un gestionnaire de mots de passe hors du serveur : sans elle, les copies hors site restent indéchiffrables si le cluster est perdu (voir « `BACKUP_PASSPHRASE` est un point unique de défaillance » ci-dessus).

`scripts/test-offsite-backup.sh` est le test de régression (hors ligne, faux `rclone`/`docker`/`wget`/`pg_dump`, vrais `gpg` et `openssl`) des scripts des deux CronJobs de sauvegarde et du script de restauration : fichier écrit et vérifié, rotation des deux formats, refus d'un fichier modifié ; voir son en-tête. `make test-offsite-backup` le lance.

**Retrait de Dropbox (#697), côté opérateur**, une fois ce changement déployé :

1. Supprimer les anciennes copies : `rclone purge dropbox:/benevol-backups`, puis vider la corbeille Dropbox et révoquer rclone dans les applications connectées du compte Dropbox.
2. Retirer la section `[dropbox]` de `rclone.conf` et recréer le secret `rclone-config` (commande ci-dessus).
3. Si ce n'est pas déjà fait, supprimer le CronJob de ce fournisseur : `kubectl delete cronjob backup-offsite-dropbox -n benevoles`.

Restauration depuis le remote actuel : `rclone lsf <remote>:<chemin>` pour lister, `rclone copy <remote>:<chemin>/<fichier> .` pour télécharger, puis déchiffrer comme ci-dessus (ou utiliser `scripts/restore-test-offsite.sh`, qui fait tout cela et recharge le dump dans une base jetable).

### Limites actuelles

Le volume de sauvegarde local est sur le même cluster que la base : une panne de cluster emporte les deux, d'où la copie hors site ci-dessus.

**Surveillance.** Chaque CronJob de sauvegarde envoie un signal de vie (`/api/cron/heartbeat`) quand il réussit. La page `/super-admin/health` affiche le dernier succès de chaque tâche : rappels (signalés au-delà de 2 h sans passage), envoi des emails en attente (au-delà d'1 h), nettoyage, sauvegarde chiffrée et copie hors site (au-delà de 26 h), test de restauration (avertissement après 45 jours, erreur après 90). Une sauvegarde qui échoue sans bruit y apparaît donc le lendemain, sans consulter `kubectl`.

**Alerte automatique.** Le nettoyage nocturne (02:00 UTC, après les deux sauvegardes de 01:00 et 01:30) lit les signaux de vie et envoie à l'opérateur un push ntfy et un email quand la sauvegarde ou la copie hors site est en échec ou en retard (plus de 26 h), ou quand le test de restauration a échoué ou date de plus de 90 jours. Une même alerte ne part qu'une fois par jour et par tâche (`backup-alert:<tâche>:<date UTC>`) : le push et l'email sont dédupliqués par une trace conservée sept jours ; le lien mène à `/super-admin/health`. Le simple avertissement à 45 jours du test de restauration n'alerte pas. Une tâche qui n'a jamais tourné n'alerte pas : une instance Docker Compose, sans CronJob de sauvegarde, reste silencieuse. Le test de restauration complet reste manuel (voir la checklist ci-dessous) ; il envoie son propre signal de vie, que la page de santé réclame après 45 jours et passe en erreur après 90.

## Mode maintenance

Le mode maintenance gèle la plateforme le temps d'une restauration de la base ou d'un déménagement vers une autre machine. Une sauvegarde n'en a pas besoin : `pg_dump` lit un instantané cohérent pendant que le site tourne.

Pendant le gel :

- toute requête qui passe par le proxy de l'application reçoit une page « Maintenance en cours » avec le code 503 et un en-tête `Retry-After` (une réponse JSON pour `/api/…`). Aucune page ni aucune route qui touche la base ne s'exécute : elle peut être arrêtée. Seuls restent servis les fichiers statiques (`/_next/static`, `/_next/image`, l'icône) et le relais des rapports d'erreur (`/monitoring`), qui ne lisent pas la base ;
- les sondes du pod (`/api/health`, `/api/health/ready`) reçoivent 200 sans passer par la base, pour que le pod ne soit ni redémarré ni retiré du service ;
- les tâches planifiées (rappels, emails en attente, retours d'emails, nettoyage, sauvegardes, vérification de version) sont suspendues.

Il n'y a pas de lecture seule pour les bénévoles : tout est fermé, pointage du jour J compris. **Aucun gel n'est automatique.** Choisir un moment sans événement en cours et annoncer la fenêtre aux organisations concernées.

### Comment ça marche

Le drapeau est un fichier, pas un réglage en base : restaurer une sauvegarde plus ancienne rouvrirait sinon le site au milieu de la restauration. C'est la clé `maintenance` du ConfigMap `benevoles-maintenance`, monté dans le pod sous `/etc/benevoles/maintenance/` (`k8s/deployment.yaml`). L'application relit ce fichier au plus toutes les 5 secondes (`src/lib/maintenance.ts`) : pas de redémarrage. Pas de fichier, ou un fichier illisible, veut dire « ouvert ». Kubernetes met jusqu'à une ou deux minutes à porter un changement du ConfigMap dans le pod ; le script attend que l'application réponde avant de rendre la main.

Le ConfigMap n'est dans aucun manifeste du dépôt : un déploiement ne peut ni geler ni rouvrir le site. Hors Kubernetes, la variable `MAINTENANCE_FILE` donne le chemin du fichier ; le créer gèle l'application, le supprimer la rouvre.

Le fichier peut être vide, ou porter une phrase affichée sur la page et l'heure de retour prévue :

```
message: Déménagement vers un nouveau serveur.
until: 2026-12-14T06:00:00Z
```

### Geler et rouvrir

```bash
make maintenance KUBE_CONTEXT=default                 # état actuel, rien n'est changé
make maintenance KUBE_CONTEXT=default ON=1            # ce qu'un gel ferait
make maintenance KUBE_CONTEXT=default ON=1 APPLY=1 MESSAGE="Déménagement vers un nouveau serveur." UNTIL=2026-12-14T06:00:00Z
make maintenance KUBE_CONTEXT=default OFF=1           # ce qu'une réouverture ferait
make maintenance KUBE_CONTEXT=default OFF=1 APPLY=1
```

Sans `APPLY=1`, la commande ne fait que lire. Elle n'a pas besoin de la base et ne supprime jamais rien.

Le gel suspend d'abord les CronJobs des namespaces `benevoles` et `benevoles-offsite`, écrit le drapeau, attend que chaque pod de l'application réponde « maintenance », laisse 30 secondes aux requêtes déjà entrées, puis liste les tâches encore en cours : les laisser finir avant de toucher à la base. Si la commande s'arrête en cours de route (erreur `kubectl`), la relancer : elle reprend ce qui manque. Chaque CronJob suspendu par le gel est marqué (annotation `benevol.app/suspended-by-maintenance`) ; la réouverture reprend ceux-là et laisse suspendu un CronJob qui l'était déjà avant.

La réouverture refuse de retirer le drapeau tant que le déploiement `postgres` n'est pas prêt : dès que le drapeau disparaît, les sondes relisent la base, et sans elle le pod redémarrerait en boucle. `FORCE=1` passe outre quand la base est ailleurs. Elle retire ensuite le drapeau, attend que chaque pod réponde normalement, base comprise (`/api/health` à `ok: true`), puis reprend les tâches. Tant que ce n'est pas le cas, les tâches restent suspendues.

Les autres sites hébergés sur le même cluster ne sont pas concernés : le script ne lit et ne modifie que ces deux namespaces.

### Ce qui se passe à la réouverture

- Kubernetes peut lancer aussitôt une exécution de rattrapage par CronJob repris, sans attendre son prochain horaire.
- Les rappels ne partent pas en rafale. Un rappel dont le créneau a déjà commencé n'est plus envoyé. Pour un événement sans règle de rappel propre, un rappel dont la fenêtre d'envoi est passée pendant le gel (2 heures) n'est pas envoyé non plus. Un rappel d'une règle propre à l'événement, dû pendant le gel et dont le créneau n'a pas commencé, part une fois, en retard, au premier passage.
- Les emails restés en attente partent au premier passage de l'envoi.
- La page `/super-admin/health` peut signaler un retard des tâches pendant et juste après le gel. Après un gel de plus d'une journée, l'alerte de sauvegarde en retard peut partir une fois.

### Restaurer la base

1. Annoncer la fenêtre, puis ne rien fusionner sur `main` jusqu'à la réouverture. Le workflow de déploiement s'arrête de lui-même, avant de rien appliquer, quand le site répond « maintenance » ; il suffit ensuite de relancer le job après la réouverture.
2. Geler : `make maintenance KUBE_CONTEXT=default ON=1 APPLY=1`, et attendre la fin des tâches encore en cours.
3. Prendre une dernière sauvegarde de l'état actuel avant de l'écraser, et exporter le registre des effacements ([rgpd/procedure-effacement.md](rgpd/procedure-effacement.md)).
4. Restaurer, comme décrit dans « Sauvegarde et restauration » : déchiffrer, créer les rôles avant de charger, charger le dump.
5. Rejouer le registre des effacements.
6. Rouvrir : `make maintenance KUBE_CONTEXT=default OFF=1 APPLY=1`.
7. Vérifier : la page d'accueil, une connexion à `/admin/login`, `/super-admin/health`, puis un événement connu.

### Déménager vers une autre machine

1. Quelques jours avant, baisser le TTL des enregistrements DNS du domaine (300 secondes), pour que la bascule soit suivie rapidement.
2. Préparer la nouvelle machine comme une installation neuve (« Mise en place manuelle ») : cluster, secrets, certificats, base vide avec ses rôles. La laisser **gelée** dès le départ : créer le ConfigMap avec le drapeau avant d'appliquer le déploiement, ou lancer le gel dès que le déploiement existe.
3. Annoncer la fenêtre, et ne rien fusionner sur `main` pendant l'opération.
4. Geler l'ancienne machine et attendre la fin des tâches en cours. À partir de là, plus rien n'écrit : c'est l'instant de référence.
5. Prendre la dernière sauvegarde sur l'ancienne machine et la transférer.
6. La restaurer sur la nouvelle machine (étapes 4 et 5 de « Restaurer la base »). `scripts/restore-test-offsite.sh` montre l'enchaînement déchiffrement, chargement et contrôles.
7. Vérifier la nouvelle machine sans la rouvrir : nombre d'organisations, d'événements et d'inscriptions comparés à l'ancienne, directement dans la base.
8. Basculer le DNS vers la nouvelle machine, puis pointer le déploiement automatique (secrets du dépôt) vers elle.
9. Rouvrir la nouvelle machine, vérifier comme à l'étape 7 de « Restaurer la base », et envoyer un email de test.
10. Garder l'ancienne machine **gelée** jusqu'à ce que la nouvelle soit vérifiée et que l'ancien TTL soit écoulé : un visiteur dont le DNS n'a pas encore suivi voit la page de maintenance au lieu d'écrire dans l'ancienne base. Ne l'arrêter qu'ensuite.

Les médias (`medias.<domaine>`, `k8s/media.yaml`) et les copies hors site ont leurs propres volumes : les déménager à part. Si d'autres sites partagent le cluster, ce déménagement ne les couvre pas.

### Limites

- Cette procédure de déménagement n'a pas encore été répétée sur une machine jetable. La répéter une fois de bout en bout avant de s'y fier, et corriger cette page avec ce que la répétition apprend.
- Le gel est global : pas de gel d'une seule organisation, pas de lecture seule.
- L'espace super admin est fermé comme le reste pendant le gel : l'état se lit avec `make maintenance KUBE_CONTEXT=…`.
- Sous Kubernetes, un pod qui redémarre pendant que la base est arrêtée revient gelé : quand le drapeau est présent et que les migrations ne sont pas à sa charge (`MIGRATE_ON_START=false`), `docker-entrypoint.sh` démarre sans attendre PostgreSQL. Avec Docker Compose, le conteneur attend la base et lance les migrations à son démarrage : ne pas le redémarrer tant que la base est arrêtée.
- Une requête entrée juste avant le gel peut encore écrire pendant quelques secondes : le script attend 30 secondes après le gel. Prendre la dernière sauvegarde après cette attente, pas avant.

## Checklist opérationnelle

Ce que rien n'automatise encore (voir « Limites actuelles ») et qu'il faut donc vérifier à la main.

**Avant une mise en production** (premier déploiement ou nouveau cluster) :

- [ ] `TOKEN_ENCRYPTION_KEY` et `BACKUP_PASSPHRASE` notées dans un gestionnaire de mots de passe, hors du cluster et hors de ce dépôt ;
- [ ] copie hors site mise en place dans `benevoles-offsite` (« Mise en place / migration de la copie hors site ») : secrets `rclone-config` et `offsite-settings` créés, essai à la main réussi, et une première copie Swiss Backup constatée le lendemain ;
- [ ] plus de secret `rclone-config`, de CronJob `backup-offsite` ni de NetworkPolicy `backup-offsite-egress` dans le namespace `benevoles` (`kubectl -n benevoles get secret,cronjob,networkpolicy`) ;
- [ ] le Job de migration a réussi (`kubectl -n benevoles logs job/benevoles-migrate`) ;
- [ ] `/super-admin/health` (connecté en super admin) est tout vert : base, file d'emails, rappels, nettoyage, sauvegarde, copie hors site, migrations, configuration (sur un cluster neuf, le nettoyage et les sauvegardes restent « Jamais exécuté » jusqu'à leur première nuit, et le test de restauration en avertissement jusqu'au premier test) ;
- [ ] `/api/health` répond `200` ;
- [ ] un appel manuel de `/api/cron/reminders` et `/api/cron/cleanup` avec `CRON_SECRET` répond `200`.

**Chaque mois** :

- [ ] les derniers CronJobs de sauvegarde ont réussi : `kubectl -n benevoles get jobs` (dump) et `kubectl -n benevoles-offsite get jobs` (copie hors site) ;
- [ ] le dernier fichier sur `backup-pvc` et sur Swiss Backup a une taille plausible (pas 0 octet) ;
- [ ] **test de restauration** : `make restore-test-offsite` (ou `sh scripts/restore-test-offsite.sh`) prend le dernier dump — montage local Swiss Backup ou `OFFSITE_BUCKET=…` —, le déchiffre et le recharge dans un PostgreSQL 19 jetable, puis compare les comptages (organisations, événements, bénévoles, inscriptions, migrations terminées). Sans Docker, `RESTORE_MODE=header` vérifie seulement l'en-tête. La phrase secrète reste dans le gestionnaire de mots de passe hors du serveur : sans elle, les copies hors site sont indéchiffrables si le cluster est perdu.
  Puis le signaler à la page de santé (avertissement après 45 jours sans test, erreur après 90), depuis le cluster et sans manipuler `CRON_SECRET` sur le poste : reprendre la commande `kubectl exec` affichée par le script, qui remplit le nom du dump et le mode utilisés :

  ```bash
  kubectl -n benevoles exec deploy/benevoles-app -- node -e '
  fetch("http://localhost:3000/api/cron/heartbeat", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.CRON_SECRET}`, "content-type": "application/json" },
    body: JSON.stringify({ job: "restore-test", ok: true, summary: { dump: "benevoles_2026-11-30_01-00.sql.gz.gpg", mode: "full" } }),
  }).then(async r => console.log(r.status, await r.text()))'
  ```

  Les CronJobs de sauvegarde et de copie hors site envoient le même battement de cœur (`backup`, `backup-offsite`) à la fin de chaque exécution réussie ; les rappels et le nettoyage s'enregistrent eux-mêmes.
- [ ] certificat wildcard valide (`kubectl -n benevoles get certificate benevol-app-wildcard`) ;
- [ ] pas d'alerte en attente dans Sentry, en particulier sur la file d'envoi des emails.

## Supprimer une organisation

Il n'y a pas de suppression immédiate : le super admin **désactive** l'organisation (`/super-admin/organizations`), ce qui coupe l'accès admin et public tout de suite (liens personnels des bénévoles, liens des responsables de secteur, offres de liste d'attente, invitations et abonnements au calendrier compris, sur le sous-domaine comme sur le domaine principal : `src/lib/org-lifecycle.ts`), et `/api/cron/cleanup` l'efface définitivement (événements, créneaux, inscriptions, membres, invitations en cascade ; comptes admin de l'organisation effacés avec elle) **30 jours après la désactivation**. Avant de désactiver, rappeler à l'organisation d'exporter ce qu'elle veut garder (`content/guide/exporter-et-conserver-ses-donnees.md`, « Exporter et conserver ses données »). Une réactivation dans les 30 jours annule la suppression. Les sauvegardes chiffrées contenant ces données expirent selon leur propre rétention (30 jours sur le serveur, 90 jours hors site).

## Journaux

[`k8s/log-rotation.md`](../k8s/log-rotation.md) décrit les journaux du nœud k3s : les journaux d'accès de Traefik, écrits dans `/var/log/traefik/access.log`, tournés chaque jour vers `/var/log/traefik-archive/` et gardés 1 an, avec l'adresse IP réduite à son réseau et le User-Agent retiré après 90 jours, et analysés à la demande (GoAccess) (fichiers de `k8s/node/` à installer sur le nœud) ; et la limite de 90 jours des journaux des conteneurs (kubelet, logrotate ; Loki s'il est installé). Le même fichier reçoit les requêtes des autres sites servis par ce Traefik.
