# Configuration

Toutes les variables d'environnement lues par l'application. Au démarrage, `src/lib/env.ts` (Zod) arrête le processus avec un message explicite si `DATABASE_URL` manque, si `AUTH_SECRET` fait moins de 32 caractères, si `NEXT_PUBLIC_APP_URL` n'est pas une URL si `TOKEN_ENCRYPTION_KEY` n'est pas une clé de 32 octets ou si `VIDEO_MEDIA_BASE_URL` n'est pas une URL. `src/lib/production-guards.ts` (appelé par `src/instrumentation.ts`) refuse ensuite de démarrer sur une clé de rotation mal formée, un `TOKEN_ENCRYPTION_KEY_ID` qui contient `:` ou un fuseau invalide, et, en production, sans `TOKEN_ENCRYPTION_KEY` ou avec un `AUTH_SECRET` (ou un `CRON_SECRET` renseigné) qui n'est pas aléatoire : valeur d'exemple publiée dans le dépôt, mot comme « change-me » ou « placeholder », ou moins de 10 caractères différents.

Modèles de fichiers fournis :

- `.env.example` : production. `AUTH_SECRET` et `TOKEN_ENCRYPTION_KEY` y sont vides : les remplir avec des valeurs aléatoires propres à l'instance (`openssl rand -base64 32`), elles sont obligatoires en production.
- `.env.development.example` : développement local, prérempli pour la stack Docker (`docker-compose.dev.yml`)

## Application

| Variable | Requis | Description |
|----------|--------|-------------|
| `DATABASE_URL` | oui | URL PostgreSQL (`postgresql://utilisateur:motdepasse@hôte:5432/benevoles?schema=public`, caractères réservés du mot de passe encodés en `%XX`). Dans l'image, si elle est vide, `docker-entrypoint.sh` la construit à partir de `POSTGRES_USER`, `POSTGRES_PASSWORD` (alors obligatoire), `POSTGRES_DB`, `POSTGRES_HOST` et `POSTGRES_PORT` (`scripts/database-url.mjs`) : c'est le cas avec Docker Compose. Le fuseau horaire du serveur PostgreSQL est indifférent : l'application ouvre chaque connexion en UTC (`-c TimeZone=UTC`, `src/lib/prisma-adapter.ts`), y compris dans les scripts de seed |
| `AUTH_SECRET` | oui | Secret NextAuth, 32 caractères minimum, aléatoire et propre à l'instance (`openssl rand -base64 48`) ; en production, une valeur d'exemple ou trop simple empêche le démarrage. Il sert aussi de clé aux empreintes d'adresse du registre des effacements (#516) : avant de le changer, exporter ce registre (`scripts/erasure-register.ts export`), car les empreintes antérieures ne permettront plus de retrouver une fiche par son adresse ; le rejeu par identifiant fonctionne toujours. Voir [rgpd/procedure-effacement.md](rgpd/procedure-effacement.md). |
| `AUTH_URL` | en production | URL publique, requise par NextAuth v5 derrière un reverse proxy. L'ancien nom `NEXTAUTH_URL` est encore lu quand `AUTH_URL` est absente |
| `AUTH_TRUST_HOST` | en production | `true` derrière un reverse proxy |
| `NEXT_PUBLIC_APP_URL` | en production | URL publique du site principal (`https://www.benevol.app`). Sert aux liens des emails et aux QR codes, et donne le domaine des organisations (`<slug>.benevol.app`, sans `www`). Défaut `http://localhost:3000` : en local, les liens d'organisation deviennent `?org=<slug>`. Doit être une URL valide. Les CronJobs Kubernetes l'utilisent comme adresse de l'application |
| `SITE_NAME` | non | Nom de l'instance (#760) dans les titres, les emails, l'en-tête et le pied de page, les images de partage. Sans elle : le domaine de `NEXT_PUBLIC_APP_URL` sans `www.` (`benevol.app` sur l'instance du projet). `src/lib/site.ts`. Les textes publics écrits pour benevol.app (page Fonctionnalités, guides, llms.txt) prennent aussi ce nom, le domaine de l'instance et `CONTACT_EMAIL` (`localizeInstanceText`). Un test (`src/__tests__/security/no-hard-coded-instance.test.ts`) refuse tout nouveau « benevol.app » écrit en dur hors d'une liste justifiée. |
| `CONTACT_EMAIL` | non | Adresse de contact publique (#760) : accueil, données structurées, message « inscriptions fermées ». Sans elle : `contact@benevol.app` sur l'instance du projet, sinon `EMAIL_REPLY_TO`, sinon aucune adresse affichée. |
| `SUPPORT_URL` | non | Lien « Soutenir le projet » du pied de page (#760), en `https://`. Sans elle : la page du projet sur l'instance benevol.app, sinon le lien n'apparaît pas. |
| `HOSTED_SERVICE` | non | `true` : cette instance est le service hébergé benevol.app (#760) et montre ses pages propres (politique de confidentialité, CGU, accord et liste des sous-traitants, déclaration d'accessibilité, page « Logiciel de planning pour bénévoles », accueil commercial). `false` : elle les cache (404, hors du sitemap) et montre « Exploitant de cette instance » (`/legal/exploitant`) et un accueil court. Sans valeur : `true` pour benevol.app et une instance sans adresse (développement, tests, captures vidéo), `false` pour tout autre domaine. Posée à `true` par `deploy.yml`. |
| `ORG_INACTIVITY` | non | Vérification périodique des espaces inactifs (#811). `report` (par défaut) : liste dans « Organisations bientôt inactives » et dans le nettoyage quotidien les organisations qui recevraient bientôt « Souhaitez-vous conserver votre espace ? » (18 mois sans activité ni événement à venir), sans rien envoyer, désactiver ni supprimer. `on` : le nettoyage quotidien envoie aux administrateurs actifs « Souhaitez-vous conserver votre espace ? », puis deux rappels (avec un lien « Conserver mon organisation » à usage unique) ; chaque rappel ne part qu'une fois le message précédent accepté par le relais pour au moins un administrateur, au plus tôt 30 jours de calendrier (UTC) après lui. Il prévient l'opérateur au dernier rappel et quand une étape reste bloquée (pas de désactivation tant qu'aucune copie n'est acceptée ; une acceptation tardive fait reprendre la procédure), et désactive l'espace sans réponse au plus tôt 15 périodes de 24 h après l'acceptation du dernier rappel, jamais moins de 75 après celle du premier ; l'espace reste réactivable par ses administrateurs depuis la page de connexion et n'est jamais supprimé automatiquement. Une activité, une réponse, un événement prévu, un report ou une exclusion par l'opérateur arrêtent la procédure. `off` : rien. |
| `PAST_EVENT_RETENTION` | non | Conservation des événements passés (#813). Sans valeur ou `observe` (par défaut) : le nettoyage quotidien et « Statistiques » disent seulement ce que la règle anonymiserait. `enforce` : la règle s'applique. Chaque organisation concernée reçoit un préavis unique (ses administrateurs actifs, par email), puis 30 jours plus tard ses événements terminés depuis plus de 3 ans sont anonymisés, et ensuite un lot passe chaque mois. Une organisation désactivée ou suspendue n'est pas concernée. |
| `CRON_SECRET` | en production | Secret des endpoints `/api/cron/*`. Vide : refus de toute requête, sauf sur le serveur de développement (`next dev`) pour un hôte de boucle locale exact (`localhost`, `127.0.0.1` ou `[::1]`, port compris) ; un build de test ou de préproduction sans secret refuse aussi |
| `RELEASE_CHECK` | non | Vérification quotidienne de la dernière release GitHub publique (#612), instances auto-hébergées. Défaut actif ; `off` la désactive complètement : aucune requête sortante, utile sur un intranet sans accès web. La requête (sans jeton) ne révèle que l'adresse IP de l'instance à GitHub, rien sur les organisations ni les bénévoles. `benevol.app` garde le défaut actif : déployé depuis `main`, sa version n'est jamais en retard sur la dernière release, la bannière ne s'affiche donc jamais |
| `SIGNUP` | non | `off` ferme l'inscription en libre-service (#810, `/inscription`) : la page et l'API répondent « Les inscriptions sont fermées », aucune demande n'est enregistrée ni confirmée. Ouverte par défaut. Secret GitHub du même nom ; pour fermer sans attendre un déploiement, voir [inscription-libre-service.md](inscription-libre-service.md#fermer-linscription). |
| `EMAIL_LIMIT_SIGNUP_PER_HOUR` | non | Plafond de toute la plateforme pour les emails de confirmation d'inscription, par heure (#810). Au-delà, ces emails sont abandonnés, pas retenus, et l'opérateur est alerté. Compromis assumé : quelqu'un peut l'épuiser exprès et retarder les vraies inscriptions d'au plus une heure, au-delà des limites par adresse IP et par adresse email. Défaut 60 |
| `NTFY_URL` | non | Alertes à l'opérateur par notification ntfy (#810, `src/lib/operator-alerts.ts`) : URL du sujet, en `https://`, par exemple `https://ntfy.sh/<sujet aléatoire>` (le nom du sujet tient lieu de secret : aléatoire et long). Sans elle, seule l'alerte par email aux super admins part. Aucune donnée personnelle dans une alerte : un titre, une phrase et un lien vers l'espace super admin. Secret GitHub du même nom, synchronisé par `deploy.yml` |
| `OPERATOR_ALERT_EMAIL` | non | Adresse qui reçoit les alertes email de l'opérateur (#810 : nouvel espace à valider, plafond d'envoi atteint, espaces en attente). Sans elle, chaque super admin actif les reçoit à son adresse de connexion. Une adresse invalide n'empêche pas le démarrage : elle est signalée à Sentry et les alertes vont aux super admins. |
| `NTFY_TOKEN` | non | Jeton d'accès au sujet ntfy, si le sujet est protégé (envoyé en `Authorization: Bearer`). Secret GitHub du même nom |
| `EMAIL_LIMIT_ORG_PER_MINUTE` | non | Plafond d'emails par organisation et par minute, tous types et tous destinataires confondus (#810). Défaut 120. Au-delà, un email de la file reste en attente et repart à la fin de la minute ; un envoi direct échoue avec la raison `limit:org_per_minute`. Seuls les emails réellement envoyés sont comptés : un email retenu, puis réessayé, ne consomme rien. Une alerte Sentry (`email.limit.*`) au premier email retenu de la fenêtre ; chaque email retenu ou refusé est compté pour l'opérateur (bloc « Plafonds d'envoi atteints » de la liste des organisations, #1100) |
| `EMAIL_LIMIT_ORG_PER_DAY` | non | Plafond d'emails par organisation et par jour (fenêtre de 24 h). Défaut 5000 |
| `EMAIL_LIMIT_ORG_BULK_PER_DAY` | non | Plafond par organisation et par jour des envois en masse : messages ciblés, invitations de membres, créneaux à compléter, rappel manuel. Défaut 2000 |
| `EMAIL_LIMIT_ORG_BULK_PER_DAY_UNREVIEWED` | non | Le même plafond des envois en masse, par jour, pour un espace validé automatiquement que l'opérateur n'a pas encore marqué comme relu : il compte dans la même fenêtre que `EMAIL_LIMIT_ORG_BULK_PER_DAY`, et le plafond normal reprend dès l'email suivant le « Marquer comme relu ». Un espace validé à la main n'est jamais concerné ; si le plafond normal est plus bas, c'est lui qui s'applique. Défaut 100 |
| `EMAIL_LIMIT_ORG_ACCOUNT_PER_DAY` | non | Plafond par organisation et par jour des emails de compte envoyés par un administrateur connecté ou le super admin : invitation et bienvenue d'un administrateur. Défaut 50 |
| `EMAIL_LIMIT_RECIPIENT_PER_HOUR` | non | Plafond par adresse et par heure des emails que n'importe qui peut déclencher depuis une page publique : réinitialisation de mot de passe, confirmation d'inscription, lien perdu. Vérifié en premier : une avalanche de demandes pour une adresse s'arrête là, sans épuiser les plafonds de l'organisation ni bloquer la réinitialisation des autres administrateurs. Au-delà, l'email est abandonné (« Annulé »), pas mis en attente : une file de demandes ne s'égrène pas pendant des heures devant la vraie. L'adresse n'est conservée que sous forme d'empreinte. Défaut 5 |
| `EMAIL_LIMIT_RECIPIENT_PER_SOURCE_PER_HOUR` | non | Part de ce plafond qu'une seule source (le réseau de l'appelant : adresse IPv4, ou préfixe /64 en IPv6) peut prendre pour une même adresse, uniquement pour la réinitialisation de mot de passe. Sans elle, une seule source pouvait épuiser les 5 demandes par heure d'un administrateur connu et l'empêcher de recevoir son lien. Un appelant qui dispose de plusieurs réseaux atteint toujours le plafond de l'adresse : c'est un plancher, pas un verrou. Au-delà, la demande est refusée sans rien changer, et la réponse publique reste la même. Défaut 2 |
| `EMAIL_LIMIT_GLOBAL_PER_MINUTE` | non | Plafond de toute la plateforme par minute, emails sans organisation compris (communications produit, alerte de version) : filet de sécurité pour la réputation du domaine d'envoi. Défaut 600 |
| `TOKEN_ENCRYPTION_KEY` | en production, et pour le super admin partout | Chiffrement en base des liens personnels des bénévoles, responsables et invitations, et du secret de la [double authentification du super admin](double-authentification.md) (32 octets en base64, `openssl rand -base64 32`). Le serveur refuse de démarrer sans elle en production ; en développement, les jetons restent en clair, mais le super admin ne peut pas activer la double authentification, donc pas se connecter (`make dev-setup` et `make e2e-setup` la génèrent). Avec la clé, les nouveaux jetons sont chiffrés et la tâche de nettoyage chiffre les anciens. Ne doit jamais être perdue : pour la changer, voir [Rotation de la clé de chiffrement](#rotation-de-la-clé-de-chiffrement) |
| `TOKEN_ENCRYPTION_KEY_ID` | non | Identifiant de la clé courante, enregistré dans chaque valeur chiffrée (défaut `k1`, sans `:`) |
| `TOKEN_ENCRYPTION_PREVIOUS_KEYS` | non | Anciennes clés encore nécessaires pendant une rotation : `id:base64,id:base64`. Une entrée mal formée empêche le démarrage |
| `APP_TIME_ZONE` | non | Fuseau horaire par défaut des événements (nom IANA, défaut `Europe/Zurich`), pour les organisations qui n'ont pas choisi le leur dans leurs paramètres. Les heures des créneaux sont des heures locales : ce fuseau sert à calculer les rappels et à afficher les heures dans les emails, le journal et l'export PDF. Une valeur invalide empêche le démarrage |
| `TRUSTED_PROXY_HOPS` | non | Nombre de proxies qui ajoutent une entrée à `X-Forwarded-For` devant l'application (défaut `1` : Traefik). L'adresse client utilisée pour les limites de débit est la n-ième en partant de la droite ; à augmenter seulement si un autre proxy ou répartiteur ajoute sa propre entrée devant Traefik |
| `MIGRATE_ON_START` | non | Toute valeur autre que `false` : `docker-entrypoint.sh` applique `prisma migrate deploy` avant de lancer le serveur (défaut, Docker Compose). `false` dans `k8s/deployment.yaml`, où le Job `k8s/job-migrate.yaml` (qui la met à `true`) les applique une seule fois par déploiement |
| `WARMUP` | non | Toute valeur autre que `false` : au démarrage, `docker-entrypoint.sh` préchauffe les pages publiques avant que `/api/health/ready` réponde 200 (défaut). Réglages fins (`WARMUP_TIMEOUT_MS`, `WARMUP_REQUEST_TIMEOUT_MS`, `WARMUP_CONCURRENCY`, `WARMUP_READY_FILE`) : voir [Préchauffage avant la mise en service](deploiement.md#préchauffage-avant-la-mise-en-service) |
| `MAINTENANCE_FILE` | non | Chemin du fichier qui gèle l'application (défaut `/etc/benevoles/maintenance/maintenance`, monté depuis un ConfigMap dans `k8s/deployment.yaml`). Tant qu'il existe, toute requête reçoit une page de maintenance avec le code 503 ; sans fichier, l'application est ouverte. Voir [Mode maintenance](deploiement.md#mode-maintenance) |
| `I18N_PSEUDO` | non, tests | `true` : la fausse langue `fr-x-pseudo` peut s'afficher sur les pages des bénévoles et de l'espace d'organisation, pour repérer un texte oublié ([textes-et-langues.md](textes-et-langues.md)). Mise par `playwright.config.ts` pour les tests E2E. À laisser vide en production ; pas transmise par `deploy.yml` |
| `DIGEST_DELAY_SECONDS` | non, tests | Remplace le délai de regroupement des emails groupés (#869, #916) : 5 minutes pour les désistements d'un même événement, 10 minutes pour « inscrit par un organisateur ». Nombre de secondes, `0` compris ; une valeur négative ou non numérique est ignorée. `0` dans le job E2E de la CI : l'email part tout de suite, sans attendre `/api/cron/outbox`. À laisser vide en production, qui garde les délais par défaut ; pas transmise par `deploy.yml` |
| `GIT_SHA` | non | Commit déployé, fixé au build de l'image (argument de build `GIT_SHA`, rempli par `deploy.yml`). Affiché sur la page Santé du service |

L'image et les manifestes fixent eux-mêmes `NODE_ENV=production`, `PORT=3000`, `HOSTNAME=0.0.0.0` et `NEXT_TELEMETRY_DISABLED=1`. `docker-compose.yml` transmet à l'application `POSTGRES_HOST`, `POSTGRES_DB`, `POSTGRES_USER` et `POSTGRES_PASSWORD` (obligatoire, sans valeur par défaut) au lieu de `DATABASE_URL`, que `docker-entrypoint.sh` construit au démarrage. Il transmet aussi `ADMIN_EMAIL`, `ADMIN_PASSWORD` et `ADMIN_NAME` (facultatives) pour créer le premier super admin au démarrage.

### Rotation de la clé de chiffrement

Pour remplacer `TOKEN_ENCRYPTION_KEY` sans casser les liens existants :

1. Générer une nouvelle clé (`openssl rand -base64 32`) et la conserver avec les autres secrets.
2. Mettre l'ancienne clé dans `TOKEN_ENCRYPTION_PREVIOUS_KEYS` sous son identifiant actuel (`k1:<ancienne clé>` si `TOKEN_ENCRYPTION_KEY_ID` n'était pas défini), la nouvelle dans `TOKEN_ENCRYPTION_KEY`, et un nouvel identifiant dans `TOKEN_ENCRYPTION_KEY_ID` (par exemple `k2`), puis déployer.
3. La tâche de nettoyage rechiffre tout avec la nouvelle clé ; sa réponse indique `reencrypted` à chaque passage. Quand un passage ne rechiffre plus rien, et au moins un jour plus tard pour que les emails en attente chiffrés avec l'ancienne clé soient partis, retirer l'ancienne clé de `TOKEN_ENCRYPTION_PREVIOUS_KEYS` et redéployer.

## Email

Sans `SMTP_HOST`, aucun email n'est envoyé. En production, chaque envoi échoue avec la raison « SMTP_HOST manquant » : la file d'envoi le retente puis alerte, les envois directs le signalent à l'écran, et ni le destinataire ni le contenu ne sont écrits dans les journaux. En développement et en test, le contenu est affiché dans la console du serveur (voir `src/lib/notifications/channels/email.ts`). La page **Santé du service** signale un `SMTP_HOST` manquant.

| Variable | Requis | Description |
|----------|--------|-------------|
| `SMTP_HOST` | pour envoyer | Serveur SMTP |
| `SMTP_PORT` | non | Défaut `587` |
| `SMTP_SECURE` | non | `true` pour TLS implicite (port 465), sinon `false` |
| `SMTP_USER`, `SMTP_PASSWORD` | non | Authentification SMTP, utilisée si les deux sont renseignées |
| `EMAIL_FROM` | recommandé | Expéditeur, avec nom possible : `Mon instance <notifications@votre-domaine.com>`. Défaut : le nom de l'instance (`SITE_NAME`, sinon son domaine) et `notifications@` suivi du domaine de `NEXT_PUBLIC_APP_URL` (`benevol.app` sans adresse) |
| `EMAIL_REPLY_TO` | non | Adresse de réponse par défaut, utilisée quand l'organisation n'a pas défini la sienne dans ses réglages. Doit pointer vers une boîte lue par un humain |
| `ADMIN_NOTIFICATION_EMAIL` | non | Reçoit une copie de chaque nouvelle inscription |

Exemples de réglages SMTP courants dans `.env.example` (Gmail, OVH, Infomaniak, Brevo).

### Rejets différés (optionnel)

Un relais d'envoi accepte souvent le message puis apprend plus tard que la boîte n'existe pas ; il envoie alors un avis de non-remise (DSN) à l'expéditeur d'enveloppe. La tâche planifiée `app-bounces` lit la boîte des notifications par IMAPS toutes les 15 minutes, rapproche chaque avis d'un email envoyé par son `Message-ID`, enregistre un refus définitif comme un refus immédiat (#598) et déplace l'avis traité dans un dossier. Les réponses automatiques, accusés de lecture et avis non rapprochés restent dans la boîte de réception et sont seulement comptés.

Sans `IMAP_USER` et `IMAP_PASSWORD`, la lecture est désactivée (aucune connexion) et la page **Santé du service** affiche « Rejets différés : non configuré ». La connexion est toujours IMAPS (TLS implicite, certificat vérifié) : `IMAP_HOST` vaut `mail.gandi.net` par défaut, `IMAP_PORT` `993`. Le dossier `IMAP_PROCESSED_FOLDER` (« Rejets traités » par défaut) est créé s'il manque. Ces réglages sont facultatifs et ne bloquent jamais le démarrage.

| Variable | Requis | Description |
|----------|--------|-------------|
| `IMAP_HOST` | non | Serveur IMAPS. Défaut `mail.gandi.net` |
| `IMAP_PORT` | non | Port IMAPS, TLS implicite. Défaut `993` |
| `IMAP_USER`, `IMAP_PASSWORD` | pour lire | Identifiants de la boîte qui reçoit les avis. Les deux sont nécessaires |
| `IMAP_PROCESSED_FOLDER` | non | Dossier où sont déplacés les avis traités. Défaut « Rejets traités », créé s'il manque |

Le contenu brut des avis n'est ni stocké en base ni écrit dans les journaux : seuls le résultat normalisé (type d'email, motif, code SMTP, empreinte de l'adresse) et des compteurs sont conservés.

En production (Kubernetes), les identifiants se mettent dans l'environnement GitHub `production`, que `deploy.yml` recopie dans `benevoles-secret` à chaque déploiement :

```bash
gh secret set IMAP_USER --env production --repo pvollenweider/benevoles --body "notifications@benevol.app"
gh secret set IMAP_PASSWORD --env production --repo pvollenweider/benevoles   # saisie masquée
```

Un secret ajouté ou changé n'arrive dans le cluster qu'au déploiement suivant, déclenché par un push sur `main` : GitHub fige les secrets à la création d'une exécution, si bien que relancer une exécution plus ancienne ne les apporte pas. Le premier passage apparaît ensuite sur la page **Santé du service** dans le quart d'heure.

## Notifications push (optionnel)

Sans clés VAPID, aucun push n'est envoyé. Le bouton d'abonnement de la page personnelle reste affiché et disparaît au premier clic. La page Santé du service signale l'absence des clés.

| Variable | Description |
|----------|-------------|
| `VAPID_PUBLIC_KEY` | Clé publique VAPID |
| `VAPID_PRIVATE_KEY` | Clé privée VAPID |
| `VAPID_EMAIL` | Contact déclaré au service push. Défaut : `EMAIL_FROM`, puis `mailto:admin@…`, avec le domaine de `NEXT_PUBLIC_APP_URL` (`benevol.app` sans adresse) |

Générer une paire de clés :

```bash
node -e "const wp=require('web-push'); console.log(JSON.stringify(wp.generateVAPIDKeys()))"
```

## Bibliothèque vidéo (optionnel)

`/videos` et `/videos/[id]` (#644) sont la bibliothèque publique des tutoriels vidéo. Le catalogue (`videos/catalog.json`, `videos/renders.json`, les manifestes et les scripts éditoriaux) est toujours dans l'image et la page s'affiche sans `VIDEO_MEDIA_BASE_URL` ; seule la lecture change, et avec elle le référencement : sans la variable, aucune vidéo n'est jouable, donc aucune n'est indexée ni listée dans `/video-sitemap.xml` (voir `videos/README.md`). Les adresses canoniques et le sitemap vidéo sont construits sur `NEXT_PUBLIC_APP_URL`, lu à l'exécution.

| Variable | Requis | Description |
|----------|--------|-------------|
| `VIDEO_MEDIA_BASE_URL` | non | Base des fichiers rendus : `<base>/<slug>/<slug>.mp4`, `.vtt`, `.txt`. Production (`benevol.app`) : `https://medias.benevol.app` (`k8s/media.yaml`, rendus publiés par `make video-publish`), un domaine séparé réservé par `src/lib/org-subdomain.ts` (`NON_ORG_SUBDOMAINS`, `isReservedOrgSlug`) pour qu'aucune organisation ne puisse jamais prendre ce slug ; écrite en dur par l'étape « Sync k8s secret » de `.github/workflows/deploy.yml` (comme `NEXT_PUBLIC_APP_URL`), qui régénère `benevoles-secret` à chaque déploiement — un `kubectl` manuel sur le secret serait donc écrasé. Sans la variable, ou si le rendu d'une vidéo précise n'existe pas, la page affiche « Vidéo bientôt disponible » sans jamais sonder le réseau côté serveur — voir `videos/README.md` |

Le lecteur (`<video crossOrigin="anonymous">`) charge la vidéo et ses sous-titres (`<track>`) depuis `medias.benevol.app`, une autre origine que `www.benevol.app` : ce domaine doit répondre avec `Access-Control-Allow-Origin: https://www.benevol.app` (et les sous-domaines d'organisation si la page y est un jour servie), et les bons `Content-Type` (`video/mp4`, `text/vtt`). `make video-media-serve` envoie les mêmes en-têtes en local. La politique de contenu actuelle (`frame-ancestors`, et `script-src` en observation seulement) ne restreint pas les médias : rien à y ajouter pour ce domaine.

## Assistants IA (optionnel)

Le connecteur des assistants IA (#1742) accepte les clients qui publient un document de métadonnées à leur adresse `client_id`. Pour un client qui n'en publie pas (Claude Code, client de test), l'opérateur peut le déclarer.

| Variable | Requis | Description |
|----------|--------|-------------|
| `MCP_PREREGISTERED_CLIENTS` | non | Tableau JSON de `{ "client_id", "client_name", "redirect_uris" }`. `client_id` en minuscules, chiffres et tirets (3 à 64 caractères), jamais une adresse ; une redirection locale (`localhost`, `127.0.0.1`) vaut pour tous les ports. Une liste invalide est ignorée en entier. Sur le service hébergé, Claude Code y est déclaré (`claude-code`, écrit par `.github/workflows/deploy.yml`) ; sur le staging, aussi le client du pentest (`k8s/staging/app.yaml`) |

## Sentry (optionnel)

| Variable | Description |
|----------|-------------|
| `SENTRY_DSN` | DSN serveur et edge (`sentry.server.config.ts`, `sentry.edge.config.ts`) |
| `NEXT_PUBLIC_SENTRY_DSN` | DSN navigateur (`src/lib/sentry-client-init.ts`). Argument de build Docker |
| `NEXT_PUBLIC_SENTRY_ALLOWED_HOSTS` | Domaines, séparés par des virgules, où le navigateur charge Sentry (le domaine et ses sous-domaines, `src/lib/sentry-client-loader.ts`, #1335). Argument de build Docker. `deploy.yml` y met `benevol.app` : l'image publiée, qui contient le DSN de benevol.app, n'envoie rien depuis une autre instance (essai local, auto-hébergement). Vide : tous les domaines, pour une image construite avec son propre DSN |
| `SENTRY_AUTH_TOKEN` | Upload des source maps au build. Secret de build Docker (`sentry_auth_token`) |

Le client Sentry ignore les erreurs des scripts injectés par les navigateurs et les extensions (`__firefox__` des navigateurs iOS, `DarkReader`, `window.ethereum`, `MetaMask`), le rejet « Object Not Found Matching Id:…, MethodName:…, ParamCount:… » des analyseurs de liens de Microsoft (Outlook Safe Links, Defender), qui ouvrent les liens personnels des emails, et les erreurs des URLs `app://` et `inpage.js`. La liste est `BROWSER_NOISE_ERRORS` (`src/lib/sentry-scrub.ts`). Il écarte aussi les rejets de promesse dont la raison est un événement DOM sans pile (« Event `Event` (type=error) captured as promise rejection », vus depuis des clients automatisés), et l'erreur « InvalidAccessError » levée par `postMessage` dans le script qu'un navigateur intégré ajoute à la page (fonctions `dispatchToBridge`, `sendPostMessage`), quand aucune ligne de la pile n'est dans les scripts de l'application, par `beforeSendClient`. Côté serveur, il ignore « The destination stream closed early » (client déconnecté pendant un flux).

Données envoyées à Sentry (navigateur, serveur et edge) :

- Sentry n'est actif que dans les builds de production (`enabled: NODE_ENV === "production"`). Le développement local et les tests E2E, qui chargent le vrai DSN depuis `.env`, n'envoient rien.
- `dataCollection: NO_PII_DATA_COLLECTION` (`src/lib/sentry-scrub.ts`) : ni informations utilisateur, ni cookies, ni en-têtes, ni corps de requête, ni paramètres d'URL, ni données de requêtes SQL, ni variables locales. `includeLocalVariables` est aussi désactivé côté serveur.
- `src/lib/sentry-scrub.ts` masque les jetons d'accès dans les URLs (`/my/<jeton>`, `/leader/<jeton>`, `/waitlist/<jeton>/confirm`, `/api/public/registrations/<jeton>`, `/api/public/member-invite/<jeton>`, `/api/public/leader/<jeton>`, `/disponibilites/<jeton>`, `/api/public/availability/<jeton>`, et les paramètres `token` et `t`) avant l'envoi des événements, transactions, spans et fils d'Ariane. Les enregistrements de session (Session Replay : 10 % des sessions, 100 % de celles avec erreur) ne concernent que l'espace d'administration (`/admin`, `/super-admin`) ; ils masquent tous les textes et les médias, et leurs URLs ne sont pas nettoyées par ce module.
- Navigateur (`src/lib/sentry-client-policy.ts`) : les erreurs sont envoyées depuis toutes les pages ; les traces de performance (10 %) seulement depuis l'espace d'administration ; aucune session de suivi de version (`BrowserSession`). Une page publique sans erreur n'envoie donc rien à `/monitoring`.
- Le relais `/monitoring` (`src/app/monitoring/route.ts`, `src/lib/sentry-tunnel.ts`) ne transmet un envoi du navigateur que si le DSN qu'il porte est celui de l'instance (`NEXT_PUBLIC_SENTRY_DSN` ou `SENTRY_DSN` : même hôte, même projet, même clé), à l'adresse d'ingestion de ce DSN ; tout autre envoi reçoit 400. Taille limitée à 2 Mo par envoi, sans cookie ni en-tête du navigateur.
- Le SDK navigateur se charge quand la page est inactive, ou dès la première erreur (`src/lib/sentry-client-loader.ts`) ; les erreurs survenues avant sont conservées puis envoyées.
- Région du compte : Union européenne (Allemagne), d'après le DSN public du navigateur (`ingest.de.sentry.io`).

## Premier super admin (auto-hébergement)

Une instance auto-hébergée démarrée depuis l'image publiée n'a pas de seed. Au démarrage, l'application crée donc son premier super admin à partir de ces variables, quand l'instance n'est pas le service hébergé (`HOSTED_SERVICE=true`, ou une adresse `NEXT_PUBLIC_APP_URL` sur benevol.app), qu'aucun compte `super_admin` n'existe encore (actif ou non) et que `ADMIN_EMAIL` et `ADMIN_PASSWORD` sont définies. Le compte est créé une seule fois, sans organisation (`organizationId` nul) et actif ; l'opérateur se connecte ensuite par la page habituelle, double authentification comprise. Une adresse déjà utilisée par un autre compte est refusée sans être modifiée : `ADMIN_EMAIL` doit être une adresse sans compte. Une instance locale (`http://localhost:3000`, une adresse IP) ou sans adresse crée bien le compte, pour qu'un essai de l'image publiée fonctionne.

| Variable | Requis | Description |
|----------|--------|-------------|
| `ADMIN_EMAIL` | pour créer | Adresse de connexion du premier super admin, normalisée comme à la connexion (espaces retirés, minuscules). Doit être une adresse sans compte existant. Si une seule des deux variables `ADMIN_EMAIL` / `ADMIN_PASSWORD` est définie, le démarrage ne crée rien et signale celle qui manque ; sans les deux, il ne fait rien. |
| `ADMIN_PASSWORD` | pour créer | Mot de passe initial, soumis aux règles de tous les mots de passe (10 caractères, majuscule, minuscule, chiffre, caractère spécial, 72 octets au plus). Jamais écrit dans les journaux. Une fois le compte créé, le modifier ici n'a plus d'effet : le mot de passe se change depuis « Mon profil ». |
| `ADMIN_NAME` | non | Nom affiché du compte. Défaut « Administrateur ». |

## Seed (`npm run db:seed`)

Lues par `prisma/seed.ts` ; `ADMIN_EMAIL` et `ADMIN_PASSWORD` servent aussi au démarrage pour le premier super admin (ci-dessus).

| Variable | Défaut |
|----------|--------|
| `ADMIN_EMAIL` | `admin@localhost` |
| `ADMIN_PASSWORD` | `change-me` |
| `ORG_ADMIN_EMAIL` | `org-admin@localhost` |
| `ORG_ADMIN_PASSWORD` | valeur de `ADMIN_PASSWORD` |

Le seed crée un super admin, une organisation `default` avec son admin, et un événement de démonstration publié dans cette organisation (à archiver en production). Le relancer remet les mots de passe des deux comptes aux valeurs des variables et ferme leurs sessions ouvertes. En production, définir ces quatre variables et lancer le seed avec `NODE_ENV=production` : il refuse alors de s'exécuter, avant d'écrire quoi que ce soit, si `ADMIN_PASSWORD` ou `ORG_ADMIN_PASSWORD` manque (pas de repli de l'un sur l'autre) ou ne respecte pas les règles des mots de passe (`src/lib/seed-credentials.ts`). Aucun déploiement ne le lance : sur Kubernetes, `ADMIN_EMAIL` et `ADMIN_PASSWORD` sont présents dans `benevoles-secret` mais ne sont pas transmis à l'application, qui ne peut donc pas créer le compte au démarrage ; ils ne servent qu'à un seed lancé à la main.

Avec `.env.development.example`, le super admin est `admin@local` / `admin`.

## Scripts et tests

- `npm run screenshots` (`scripts/screenshots.mjs`) : `BASE_URL` (défaut `http://localhost:3200`), `DEMO_ORG` (défaut `default`), `ORG_ADMIN_EMAIL` / `ORG_ADMIN_PASSWORD` (connexion admin), `ONLY` (liste de captures séparées par des virgules), `PUBLIC_ONLY` (pages publiques seules), `DEMO_LANG=en` (captures en anglais dans `public/doc-img/en/`, sur une base remplie avec la même variable), `BROWSER_CHANNEL=chrome` (le Chrome installé, qui écrit les champs de date jour d'abord).
- Playwright : `E2E_PORT` (défaut `3100`), `PLAYWRIGHT_BASE_URL` (défaut `http://localhost:$E2E_PORT`), `MAILPIT_URL` (lecture des emails capturés, défaut `http://localhost:8026`), `CI` (une relance en cas d'échec, rapport GitHub, pas de réutilisation d'un serveur existant), `DIGEST_DELAY_SECONDS=0` pour que les emails groupés partent sans attendre (voir plus haut).
- `npm run test:integration` : `DATABASE_URL` d'un PostgreSQL jetable. Les tests d'intégration et les scripts de données de démonstration (`scripts/seed-demo*.ts`, `scripts/e2e-seed-release-check.ts`) refusent une base qui n'est pas sur la machine (`localhost`, `127.0.0.1`, `::1`, `host.docker.internal`, une redirection de port compte) ; `DISPOSABLE_DATABASE` à `1` les autorise sur une autre base jetable. En CI, une `DATABASE_URL` absente fait échouer les tests d'intégration au lieu de les sauter.

## Secrets Kubernetes

`k8s/secret.yaml` est un modèle incomplet : il n'a pas `AUTH_URL`, `AUTH_TRUST_HOST`, `VAPID_*`, `SENTRY_DSN`, `NTFY_*`, `OPERATOR_ALERT_EMAIL`, `SIGNUP`, `HOSTED_SERVICE`, `ORG_INACTIVITY`, `PAST_EVENT_RETENTION` ni `VIDEO_MEDIA_BASE_URL`. Le secret réel `benevoles-secret` est régénéré à chaque déploiement par l'étape « Sync k8s secret » de `.github/workflows/deploy.yml`. Dans ce tableau, « secret GitHub » désigne un secret de l'environnement GitHub `production` (Settings → Environments, `gh secret set NOM --env production`), que seul un workflow lancé depuis `main` peut lire ; un secret de dépôt du même nom sert de repli tant que l'environnement n'en a pas.

| Clé | Origine |
|-----|---------|
| `POSTGRES_USER`, `POSTGRES_PASSWORD` | secrets GitHub du même nom ; superutilisateur, lus par le pod PostgreSQL et la sauvegarde seulement |
| `DATABASE_URL` | construite : `postgresql://benevoles_app:<APP_DB_PASSWORD>@postgres:5432/benevoles` ; lue par l'application. Rôle `benevoles_app`, qui lit et écrit des lignes sans pouvoir changer le schéma (voir [deploiement.md](deploiement.md#rôles-postgresql)) |
| `MIGRATE_DATABASE_URL` | construite : `postgresql://benevoles_owner:<MIGRATE_DB_PASSWORD>@postgres:5432/benevoles` ; lue par le Job de migration seulement, sous le nom `DATABASE_URL`. Rôle `benevoles_owner`, propriétaire du schéma, sans être superutilisateur |
| `APP_DB_PASSWORD`, `MIGRATE_DB_PASSWORD` | secrets GitHub, pas des clés du secret Kubernetes : mots de passe des rôles `benevoles_app` et `benevoles_owner`, en hexadécimal (`openssl rand -hex 32`). Les deux URL sont construites sans encodage : un caractère réservé (`@`, `:`, `/`, `%`…) les casserait |
| `AUTH_SECRET`, `CRON_SECRET`, `TOKEN_ENCRYPTION_KEY`, `TOKEN_ENCRYPTION_KEY_ID`, `TOKEN_ENCRYPTION_PREVIOUS_KEYS` | secrets GitHub du même nom |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `ADMIN_NOTIFICATION_EMAIL` | secrets GitHub du même nom |
| `IMAP_HOST`, `IMAP_PORT`, `IMAP_USER`, `IMAP_PASSWORD`, `IMAP_PROCESSED_FOLDER` | secrets GitHub du même nom ; facultatifs (#602). Vides : la lecture des rejets différés est désactivée |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | secrets GitHub du même nom |
| `NTFY_URL`, `NTFY_TOKEN`, `OPERATOR_ALERT_EMAIL` | secrets GitHub du même nom (#810) ; vides : pas d'alerte ntfy, alertes email aux super admins actifs |
| `SIGNUP` | secret GitHub du même nom (#810) ; vide : inscription en libre-service ouverte, `off` la ferme |
| `ORG_INACTIVITY`, `PAST_EVENT_RETENTION` | secrets GitHub du même nom (#811, #813) ; vides : `report` et observation |
| `SENTRY_DSN` | secret GitHub `SENTRY_DSN`, à défaut `NEXT_PUBLIC_SENTRY_DSN` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | secrets GitHub du même nom ; non transmis à l'application, réservés au seed lancé à la main |
| `NEXT_PUBLIC_APP_URL`, `AUTH_URL` | écrits en dur : `https://www.benevol.app` |
| `AUTH_TRUST_HOST`, `HOSTED_SERVICE` | écrits en dur : `true` |
| `VIDEO_MEDIA_BASE_URL` | écrit en dur : `https://medias.benevol.app` (#644) |
| `BACKUP_PASSPHRASE` | non géré par le workflow : ajouté à la main dans le cluster, voir [deploiement.md](deploiement.md#backup_passphrase-est-un-point-unique-de-défaillance) |
| `OFFSITE_BUCKET` | secret GitHub du même nom (#524) : container Swiss Backup des copies hors site. Aucun pod du namespace `benevoles` ne lit cette clé : le CronJob `backup-offsite` tourne dans le namespace `benevoles-offsite` et la lit dans son propre secret `offsite-settings`, que l'opérateur recopie à la main avec `CRON_SECRET` et l'adresse publique ; voir [deploiement.md](deploiement.md#copie-hors-site) |

L'application ne reçoit pas tout le secret : `k8s/deployment.yaml` lui donne une à une les clés qu'elle lit, sans `POSTGRES_USER`, `POSTGRES_PASSWORD`, `MIGRATE_DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `OFFSITE_BUCKET` ni `BACKUP_PASSPHRASE`. `DATABASE_URL`, `AUTH_SECRET` et `TOKEN_ENCRYPTION_KEY` y sont obligatoires (sans elles le pod n'est pas créé et l'ancien continue de servir), les autres facultatives. Le Job de migration ne reçoit que `MIGRATE_DATABASE_URL`, sous le nom `DATABASE_URL` (le seul que lisent `docker-entrypoint.sh` et `prisma.config.ts`). En dehors du pod PostgreSQL, seule la sauvegarde reçoit `POSTGRES_PASSWORD` ; aucun CronJob ne reçoit `MIGRATE_DATABASE_URL` (`k8s-hardening.test.ts` le vérifie). Un secret GitHub absent de l'étape « Sync k8s secret » n'a aucun effet en production, même s'il porte le nom d'une variable de cette page. C'est le cas de `AUTH_URL` et `AUTH_TRUST_HOST`, que le workflow écrit en dur, et de `WARMUP`. Régler une autre variable en production demande donc deux lignes de plus dans cette étape : la clé et son secret dans son bloc `env:`, et le nom seul dans la liste des clés lue par `--from-env-file` (kubectl prend alors la valeur dans son environnement, jamais dans le texte du script ni dans le journal) ; puis son entrée `secretKeyRef` (avec `optional: true`) dans la liste `env:` de `k8s/deployment.yaml`. `k8s-hardening.test.ts` échoue si une clé du workflow n'est ni donnée à l'application ni déclarée comme non lue par elle. `SITE_NAME`, `CONTACT_EMAIL`, `SUPPORT_URL`, `RELEASE_CHECK`, les `EMAIL_LIMIT_*`, `APP_TIME_ZONE`, `TRUSTED_PROXY_HOPS`, `VAPID_EMAIL` et `WARMUP` ne sont pas transmis : leurs valeurs par défaut s'appliquent. Un secret GitHub est lu au lancement de l'exécution du workflow : posé pendant un déploiement, il n'arrive qu'au déploiement suivant, ou après une relance de l'exécution suivie de `kubectl -n benevoles rollout restart deployment/benevoles-app`. Le workflow lit aussi, dans l'environnement `production` du job de déploiement, `KUBECONFIG_BASE64` (accès au cluster, voir [deploiement.md](deploiement.md#accès-du-workflow-aux-secrets-et-au-cluster)) et `GHCR_PULL_TOKEN` (secret de tirage `ghcr-secret`) ; et, dans l'environnement `production-build` du job de construction, `NEXT_PUBLIC_SENTRY_DSN` (argument de build) et `SENTRY_AUTH_TOKEN` (secret de build).

Le workflow applique le secret avec `kubectl apply` : une clé qu'il gère, modifiée à la main dans le cluster, est écrasée au déploiement suivant.
