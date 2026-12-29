# Auto-hébergement avec Docker Compose

Ce guide s'adresse à une association ou à une collectivité qui veut faire tourner sa propre instance sur un serveur, avec Docker Compose, sans Kubernetes. L'instance benevol.app, elle, tourne sur Kubernetes ([deploiement.md](deploiement.md#kubernetes)).

À la fin, vous avez : le site principal sur `https://www.exemple.org`, une adresse par organisation (`https://<nom>.exemple.org`), les emails qui partent par votre serveur SMTP, les tâches planifiées, une sauvegarde quotidienne et une procédure de mise à jour.

Les commandes de ce guide ont été exécutées sur deux machines neuves le 12 décembre 2026. La dernière section, [Ce qui a été vérifié](#ce-qui-a-été-vérifié), dit avec quelles versions, et ce qui reste à confirmer sur une installation réelle.

Pour un simple essai sur votre ordinateur, sans domaine ni certificat, voir plutôt « Essayer sur votre machine » dans le [README](../README.md#essayer-sur-votre-machine).

## Avant de commencer

- **Un serveur Linux** avec Docker Engine et le plugin Compose (`docker compose`), en version 2.24 ou plus récente. Essai fait avec Docker Engine 27.5.1 et Compose 2.33.0.
- **Processeur amd64 (x86-64)** pour utiliser l'image publiée. Sur un serveur ARM, il faut construire l'image sur place, ce qui demande un serveur de 8 Go (voir [Choisir l'image](#3-choisir-limage)).
- **Mémoire et disque.** Dans l'essai, sur une base presque vide, l'application occupait 600 à 800 Mio de mémoire et PostgreSQL moins de 100 Mio. Les images pèsent environ 1 Go sur le disque (application 711 Mo, PostgreSQL 300 Mo).
- **Un nom de domaine en deux parties**, comme `exemple.org`, dont vous gérez la zone DNS. Le site principal répond sur `www.exemple.org` et chaque organisation sur `<nom>.exemple.org`. L'application reconnaît une organisation à un nom d'hôte de trois parties exactement : un sous-domaine comme `benevoles.exemple.org` ou un domaine comme `exemple.co.uk` ne conviennent pas pour le site principal. Il n'y a pas aujourd'hui de mode à une seule organisation sans sous-domaines (#760).
- **Un fournisseur DNS avec une API** : le certificat qui couvre toutes les organisations (`*.exemple.org`) ne s'obtient chez Let's Encrypt que par un enregistrement DNS créé automatiquement (voir [HTTPS et reverse proxy](#6-https-et-reverse-proxy)).
- **Un compte SMTP** pour l'envoi des emails.
- **Les ports 80 et 443** ouverts vers le serveur. Rien d'autre : ni le port 3000 de l'application, ni PostgreSQL.
- `git`, `openssl` et `curl` sur le serveur.

## 1. Récupérer le dépôt

Le fichier Compose et le script des tâches planifiées viennent du dépôt. Se placer sur la version à installer, par exemple la 2.10.0 (la dernière est sur la [page des versions](https://github.com/pvollenweider/benevoles/releases)) :

```bash
git clone https://github.com/pvollenweider/benevoles.git /srv/benevoles
cd /srv/benevoles
git checkout v2.10.0
```

Toutes les commandes `docker compose` de ce guide se lancent depuis ce dossier.

## 2. Écrire `.env`

Les réglages vont dans un fichier `.env` à côté de `docker-compose.yml` : Docker Compose le lit tout seul. D'abord les quatre secrets, tirés au hasard :

```bash
( umask 077; cat > .env <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 32)
AUTH_SECRET=$(openssl rand -base64 48)
TOKEN_ENCRYPTION_KEY=$(openssl rand -base64 32)
CRON_SECRET=$(openssl rand -base64 32)
EOF
)
```

Puis ouvrir `.env` avec un éditeur et y ajouter ces lignes, en remplaçant les valeurs d'exemple :

```ini
NEXT_PUBLIC_APP_URL=https://www.exemple.org
ADMIN_EMAIL=vous@exemple.org
ADMIN_PASSWORD='<un mot de passe à vous>'
ADMIN_NAME='Camille Rochat'
SMTP_HOST=smtp.votre-fournisseur.example
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=…
SMTP_PASSWORD='…'
EMAIL_FROM='Bénévoles Exemple <notifications@exemple.org>'
EMAIL_REPLY_TO=contact@exemple.org
SITE_NAME='Bénévoles Exemple'
CONTACT_EMAIL=contact@exemple.org
```

| Variable | Pourquoi |
|----------|----------|
| `POSTGRES_PASSWORD` | Mot de passe de la base, lu une seule fois, à la création du volume (voir [Base de données](#base-de-données)). Sans lui, Compose refuse de démarrer. |
| `AUTH_SECRET` | Secret des sessions. Sans lui, Compose refuse de démarrer ; une valeur d'exemple ou trop simple est refusée au démarrage de l'application. |
| `TOKEN_ENCRYPTION_KEY` | Chiffre les liens personnels des bénévoles et la double authentification du super admin. À ne jamais perdre (voir [Secrets](#secrets)). |
| `CRON_SECRET` | Partagé par l'application et le service `cron`. Sans lui, Compose refuse de démarrer. |
| `NEXT_PUBLIC_APP_URL` | Adresse publique du site principal, avec `https://` et `www`. Elle donne aussi le domaine des organisations (`<nom>.exemple.org`) et les liens des emails. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Le premier compte, créé au premier démarrage (voir [Première connexion](#7-première-connexion)). Le mot de passe suit les règles de tous les mots de passe : 10 caractères, majuscule, minuscule, chiffre, caractère spécial. |
| `SMTP_*`, `EMAIL_FROM`, `EMAIL_REPLY_TO` | Envoi des emails. `SMTP_SECURE=true` avec le port 465. Sans `SMTP_HOST`, aucun email ne part. |
| `SITE_NAME`, `CONTACT_EMAIL` | Le nom et le contact de votre instance, dans les pages et les emails, à la place de ceux de benevol.app. |

À savoir :

- Dans `.env`, entourer de guillemets simples une valeur qui contient `$`, `#` ou une espace.
- Ne pas définir `AUTH_URL` ni `AUTH_TRUST_HOST` : par défaut, la connexion accepte l'adresse de `NEXT_PUBLIC_APP_URL`, ce qui est le bon réglage derrière un proxy installé sur le même serveur.
- `docker-compose.yml` transmet à l'application les variables qu'il nomme. Les autres variables de [configuration.md](configuration.md) (par exemple `IMAP_*` pour les rejets différés, `NTFY_*`, `EMAIL_LIMIT_*`) s'ajoutent dans la section `environment` du service `app`, dans le fichier `docker-compose.override.yml` de l'étape suivante.

## 3. Choisir l'image

`docker-compose.yml` construit l'image depuis les sources. Sur un serveur amd64, le plus simple est d'utiliser à la place l'image publiée, qui évite la construction.

**Image publiée (serveur amd64).** Les images s'appellent `ghcr.io/pvollenweider/benevoles:sha-<commit>` : il n'y a pas d'étiquette par numéro de version, et `latest` suit le service benevol.app, pas les versions publiées. Créer `docker-compose.override.yml` avec l'image de la version choisie :

```bash
printf 'services:\n  app:\n    image: ghcr.io/pvollenweider/benevoles:sha-%s\n    build: !reset null\n' \
  "$(git rev-parse --short=7 'HEAD^{commit}')" > docker-compose.override.yml
cat docker-compose.override.yml
```

Le fichier obtenu, pour la 2.10.0 :

```yaml
services:
  app:
    image: ghcr.io/pvollenweider/benevoles:sha-c30f948
    build: !reset null
```

Docker Compose lit ce fichier en plus de `docker-compose.yml`, sans option. `build: !reset null` annule la construction prévue par `docker-compose.yml`. Écrire `'HEAD^{commit}'` tel quel : sans `^{commit}`, `git` donne pour une version l'identifiant de son étiquette, qui n'est pas celui de l'image.

**Construction sur place (serveur ARM, ou code modifié).** Ne pas créer ce fichier, et ajouter `--build` à la commande de démarrage : `docker compose up -d --build --wait`. La construction lance `next build`, qui a culminé à environ 4 Go de mémoire dans notre mesure : prévoir **8 Go** sur le serveur. Menée à son terme avec la 3.0.0 sur Ubuntu 24.04 (ARM, 8 Go, Docker Engine 29.10.2) ; avec 2,3 Go libres, un essai plus ancien s'était arrêté sur `cannot allocate memory`.

## 4. DNS

Créer chez votre fournisseur DNS, vers l'adresse du serveur :

- un enregistrement `A` (et `AAAA` si le serveur a une adresse IPv6) pour `exemple.org` ;
- le même pour `www.exemple.org` ;
- un enregistrement wildcard `*.exemple.org`.

Le serveur lui-même doit pouvoir joindre `https://www.exemple.org` : pour afficher une page « introuvable », l'application appelle sa propre adresse publique. Tant que le DNS ou le proxy n'est pas en place, ou si le réseau du serveur ne lui permet pas de joindre sa propre adresse publique, toute adresse inconnue répond par une erreur 500 au lieu d'une page 404. La vérification est à l'[étape 8](#8-vérifier-linstallation).

## 5. Démarrer

```bash
docker compose up -d --wait
docker compose ps
```

La commande rend la main quand l'application est saine : comptez une à deux minutes, téléchargement de l'image compris (74 secondes dans l'essai). `docker compose ps` montre trois services : `postgres` et `app` avec la mention `healthy`, et `cron`.

Au premier démarrage, l'application crée les tables de la base, puis le compte super admin. `docker compose logs app` doit montrer « ✓ Migrations appliquées » et « Compte super admin créé pour … ».

L'application n'écoute que sur `127.0.0.1:3000`, la boucle locale du serveur. Depuis le serveur :

```bash
curl http://127.0.0.1:3000/api/health
# {"ok":true}
```

## 6. HTTPS et reverse proxy

Un reverse proxy installé sur le même serveur reçoit les requêtes en HTTPS pour le domaine principal et toutes les organisations, et les transmet à `127.0.0.1:3000`. L'exemple ci-dessous utilise Caddy ; les [points à respecter](#avec-un-autre-proxy) valent pour tout autre proxy.

**Le certificat.** Let's Encrypt ne délivre un certificat wildcard (`*.exemple.org`) que par un défi DNS : le proxy crée lui-même un enregistrement chez votre fournisseur DNS, avec un jeton d'API. Caddy le fait avec un module par fournisseur ([liste des modules](https://github.com/caddy-dns)), qu'il faut inclure dans une image construite pour l'occasion. Exemple avec Gandi, dans un dossier `/srv/caddy` :

```dockerfile
# /srv/caddy/Dockerfile
FROM caddy:2-builder AS builder
RUN xcaddy build --with github.com/caddy-dns/gandi

FROM caddy:2
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
```

```caddyfile
# /srv/caddy/Caddyfile
exemple.org, *.exemple.org {
	tls {
		dns gandi {env.DNS_TOKEN}
	}

	# Liens personnels et recherches : jamais dans le journal d'accès.
	@liens path /my/* /mes-inscriptions/* /waitlist/* /leader/* /disponibilites/* /ne-peux-pas/* /confirmation/* /passation/* /remplacement/* /api/public/remplacement/* /api/public/registrations/* /api/public/mes-inscriptions/* /api/public/member-invite/* /api/public/leader/* /api/public/waitlist/* /api/public/availability/* /api/public/confirmations/* /api/public/passation/* /admin/search /api/admin/search
	@requetes expression `{query.token} != "" || {query.t} != "" || {query.q} != "" || {query.deleted} != "" || {query.tag} != "" || {query.next} != "" || {query.callbackUrl} != ""`
	log_skip @liens
	log_skip @requetes
	log {
		output file /var/log/caddy/access.log
		# Sans les en-têtes : Referer, Location et ceux de Next.js peuvent contenir une adresse complète.
		format filter {
			wrap json
			fields {
				request>headers delete
				resp_headers delete
			}
		}
	}

	header Strict-Transport-Security "max-age=31536000"
	reverse_proxy 127.0.0.1:3000
}
```

Le nom du module (`gandi`) et la façon de lui donner le jeton changent selon le fournisseur : suivre le README de son module. Écrire le jeton dans un fichier lisible par vous seul, puis construire et lancer :

```bash
cd /srv/caddy
( umask 077; echo "DNS_TOKEN=<jeton d'API de votre fournisseur DNS>" > caddy.env )
docker build -t caddy-dns .
mkdir -p /var/log/caddy
docker run -d --name caddy --restart unless-stopped --network host \
  --env-file /srv/caddy/caddy.env \
  -v /srv/caddy/Caddyfile:/etc/caddy/Caddyfile:ro \
  -v /var/log/caddy:/var/log/caddy \
  -v caddy_data:/data \
  caddy-dns
docker logs caddy
```

`--network host` laisse Caddy joindre l'application sur `127.0.0.1:3000` et écouter sur les ports 80 et 443 du serveur. Les certificats sont dans le volume `caddy_data` ; Caddy les renouvelle seul. `docker logs caddy` doit montrer « certificate obtained successfully » pour `exemple.org` et `*.exemple.org`.

Ce que fait ce fichier, et pourquoi :

- **Un seul bloc pour le domaine et le wildcard.** `https://exemple.org` renvoie vers `https://www.exemple.org` : c'est l'application qui le fait.
- **Les liens personnels hors du journal.** Un lien comme `/mes-inscriptions/<jeton>` donne accès aux inscriptions d'un bénévole sans mot de passe : il ne doit pas être écrit dans un journal d'accès. Les deux règles `log_skip` écartent les requêtes qui portent un jeton ou une recherche par nom, et le journal ne garde aucun en-tête. La liste suit celle de benevol.app (`k8s/ingressroute-tokens.yaml`) : la relire à chaque mise à jour.
- **Le journal d'accès** est dans `/var/log/caddy/access.log`. Caddy le fait tourner lui-même (100 Mo par fichier, 10 fichiers, 90 jours par défaut).

### Avec un autre proxy

- Transmettre l'en-tête `Host` d'origine : l'organisation se déduit du nom d'hôte.
- Remplacer `X-Forwarded-For` par l'adresse du visiteur, sans garder la valeur envoyée par le client : les limites de débit en dépendent. Caddy le fait par défaut. Si un second proxy ou un répartiteur de charge ajoute sa propre entrée, régler `TRUSTED_PROXY_HOPS` ([deploiement.md](deploiement.md#exposition-et-adresse-des-visiteurs)). Pour vérifier, ouvrir la page **Santé du service** depuis Internet : la ligne « Adresse des visiteurs » doit être à « OK ».
- Ne jamais publier le port 3000 sur une interface publique. Pour un proxy installé sur une autre machine, voir [Exposition et adresse des visiteurs](deploiement.md#exposition-et-adresse-des-visiteurs).
- Écarter du journal d'accès les mêmes chemins et paramètres que dans l'exemple, et les en-têtes.

## 7. Première connexion

1. Ouvrir `https://www.exemple.org/admin/login` et se connecter avec `ADMIN_EMAIL` et `ADMIN_PASSWORD`.
2. La page « Activez la double authentification » affiche un code QR : l'ajouter dans une application d'authentification (Aegis, Google Authenticator, un gestionnaire de mots de passe), saisir le code à 6 chiffres, puis **noter les dix codes de secours**. Téléphone et codes perdus : [double-authentification.md](double-authentification.md).
3. Vous arrivez sur la page **Organisations**. Cliquer sur « + Nouvelle organisation », saisir son nom, puis le nom et l'adresse email de son premier organisateur, et valider avec « Créer l'organisation ». La page affiche un lien d'invitation valable 7 jours et le bouton « Envoyer l'invitation par email ».
4. L'organisateur ouvre le lien, crée son mot de passe et se connecte. Il crée ensuite ses événements, publiés sur `https://<nom>.exemple.org`.

Les organisateurs se connectent toujours sur le site principal, `https://www.exemple.org/admin/login`. La page de connexion s'affiche aussi sur l'adresse d'une organisation, mais une connexion faite là ramène à la page de connexion du site principal.

Le compte super admin n'est créé qu'une fois, tant qu'aucun super admin n'existe. Une fois connecté, retirer `ADMIN_EMAIL`, `ADMIN_PASSWORD` et `ADMIN_NAME` de `.env` : le mot de passe se change ensuite depuis « Mon profil ». Détails : [configuration.md](configuration.md#premier-super-admin-auto-hébergement).

## 8. Vérifier l'installation

- [ ] `https://exemple.org` renvoie vers `https://www.exemple.org`, qui affiche la page d'accueil.
- [ ] `https://www.exemple.org/une-adresse-qui-n-existe-pas` affiche la page « introuvable » (404). Une erreur 500 dit que le serveur ne joint pas sa propre adresse publique : voir [DNS](#4-dns). Depuis le serveur : `docker compose exec app node -e "fetch('https://www.exemple.org/api/health').then(r => console.log(r.status), e => console.log(e.cause?.code ?? e.message))"` doit afficher `200`.
- [ ] L'email d'invitation du premier organisateur arrive, avec votre nom d'instance et votre adresse d'expédition. Vérifier aussi qu'il n'arrive pas dans les indésirables : les enregistrements SPF et DKIM du domaine d'envoi se règlent chez votre fournisseur SMTP.
- [ ] Un événement publié s'ouvre sur `https://<nom>.exemple.org/<événement>`, une inscription de test reçoit son email de confirmation, et le lien « Mes inscriptions » de cet email s'ouvre.
- [ ] La page **Santé du service** (`/super-admin/health`) ne montre rien de bloquant, et « Envoi des emails en attente » passe à « Dernier succès » dans les cinq minutes. Les lignes « Rappels » et « Nettoyage nocturne » se remplissent à leur premier passage.
- [ ] `grep -c mes-inscriptions /var/log/caddy/access.log` affiche `0` après avoir ouvert un lien personnel.

La page « Exploitant de cette instance » (`/legal/exploitant`) remplace les pages légales de benevol.app et affiche `CONTACT_EMAIL`. Les textes légaux propres à votre organisme (politique de confidentialité, conditions) restent à publier de votre côté.

## Base de données

Le fichier Compose lance PostgreSQL 19 avec un volume nommé, `benevoles_postgres19_data` (avant la version 3.0.0 : PostgreSQL 16 et `benevoles_postgres_data`, voir [Passer à PostgreSQL 19](migrer-vers-postgresql-19.md)). Il contient toutes les données : **ne jamais lancer `docker compose down -v`** sur une installation en service, l'option `-v` supprime ce volume.

- Les migrations (changements de structure de la base) s'appliquent au démarrage de l'application.
- `POSTGRES_PASSWORD` n'est lu qu'à la création du volume. Le changer ensuite dans `.env` ne change pas le mot de passe de la base existante, et l'application ne s'y connecte plus : la marche à suivre est dans [deploiement.md](deploiement.md#mettre-à-jour-une-installation-compose-existante).
- PostgreSQL n'est joignable que par l'application, sur le réseau interne de Compose : aucun port n'est publié sur le serveur. Une requête SQL passe par `docker compose exec postgres psql -U benevoles benevoles` ; pour un outil installé sur le serveur, voir [Accès ponctuel à la base](deploiement.md#accès-ponctuel-à-la-base).
- L'application n'écrit aucun fichier de données sur le disque : le logo d'une organisation est enregistré en base, les imports CSV ou Excel sont lus en mémoire. Sauvegarder la base et `.env` suffit.

## Tâches planifiées

Le service `cron` du fichier Compose (`scripts/compose-cron.sh`) appelle l'application aux mêmes heures (UTC) que l'instance benevol.app :

| Tâche | Fréquence |
|-------|-----------|
| Envoi des emails en attente (`outbox`) | toutes les 5 minutes |
| Rejets différés (`bounces`, sans effet tant que `IMAP_*` n'est pas réglé) | toutes les 15 minutes |
| Rappels avant les créneaux (`reminders`) | toutes les heures |
| Nettoyage et durées de conservation (`cleanup`) | 02:00 |
| Vérification de la dernière version publiée (`release-check`) | 03:00 |

Il démarre quand l'application est saine et écrit une ligne par appel : `docker compose logs cron`. Ne pas faire appeler les mêmes adresses par le cron du serveur en plus. Les sauvegardes ne font pas partie de ces tâches.

## Sauvegarde et restauration

Le fichier Compose ne sauvegarde rien. Ce qu'il faut garder : **la base** et **le fichier `.env`**. Sans `TOKEN_ENCRYPTION_KEY`, une base restaurée démarre et paraît saine, mais le super admin ne passe plus la double authentification et les liens personnels ne s'ouvrent plus.

### Sauvegarder chaque nuit

Enregistrer ce script dans `/srv/sauvegarde.sh` :

```sh
#!/bin/sh
# Sauvegarde quotidienne de la base, à lancer par le cron du serveur.
set -eu
cd /srv/benevoles
DEST=/srv/sauvegardes
FICHIER="$DEST/benevoles-$(date -u +%F_%H%M).sql.gz"
mkdir -p "$DEST"
umask 077

# Le dump est écrit puis relu : un fichier incomplet ne compte pas comme une sauvegarde.
docker compose exec -T postgres pg_dump -U benevoles benevoles > "$FICHIER.tmp.sql"
tail -n 5 "$FICHIER.tmp.sql" | grep -q "PostgreSQL database dump complete"
gzip -c "$FICHIER.tmp.sql" > "$FICHIER"
rm -f "$FICHIER.tmp.sql"
gzip -t "$FICHIER"

# Garder 30 jours.
find "$DEST" -name 'benevoles-*.sql.gz' -mtime +30 -delete

# Signal de vie : la page « Santé du service » affiche l'heure de la dernière sauvegarde réussie.
CRON_SECRET=$(sed -n 's/^CRON_SECRET=//p' .env)
curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" -H "Content-Type: application/json" \
  -d '{"job":"backup"}' http://127.0.0.1:3000/api/cron/heartbeat > /dev/null
echo "Sauvegarde écrite : $FICHIER"
```

Le lancer une fois à la main (`sh /srv/sauvegarde.sh`), puis chaque nuit par le cron du serveur (`crontab -e`) :

```
0 1 * * * sh /srv/sauvegarde.sh >> /var/log/benevoles-sauvegarde.log 2>&1
```

Après le premier passage, la ligne « Sauvegarde chiffrée » de la page **Santé du service** affiche l'heure du dernier succès (le libellé est celui de benevol.app, où le fichier est chiffré). Si la dernière sauvegarde réussie a plus de 26 heures, la ligne passe en erreur, et le nettoyage nocturne envoie une alerte aux super admins.

**Copier les sauvegardes hors du serveur**, sinon elles disparaissent avec lui. Elles contiennent les données personnelles des bénévoles : les chiffrer avant qu'elles quittent le serveur, par exemple avec GnuPG et une phrase secrète gardée dans un fichier lisible par vous seul, et conservée aussi ailleurs que sur le serveur :

```bash
gpg --batch --pinentry-mode loopback --passphrase-file /root/phrase-sauvegarde \
  --symmetric --cipher-algo AES256 -o benevoles-<date>.sql.gz.gpg benevoles-<date>.sql.gz
# Déchiffrer :
gpg --batch --pinentry-mode loopback --passphrase-file /root/phrase-sauvegarde \
  -o benevoles-<date>.sql.gz --decrypt benevoles-<date>.sql.gz.gpg
```

### Restaurer sur un serveur neuf

À faire une fois sur une seconde machine avant d'en avoir besoin : une sauvegarde jamais restaurée n'est pas une sauvegarde.

1. Suivre les étapes 1 à 3 de ce guide avec **la même version** que celle de la sauvegarde, en reprenant le fichier `.env` d'origine au lieu d'en écrire un nouveau.
2. Démarrer la base seule, charger la sauvegarde, puis démarrer le reste :

   ```bash
   docker compose up -d --wait postgres
   gunzip -c benevoles-<date>.sql.gz | docker compose exec -T postgres psql -U benevoles -v ON_ERROR_STOP=1 -q benevoles
   docker compose up -d --wait
   ```

3. Remettre le proxy en place (étape 6), pointer le DNS vers le nouveau serveur, puis refaire les vérifications de l'étape 8.

**L'ordre compte.** La sauvegarde se charge dans une base vide. Si l'application a déjà démarré sur le nouveau serveur, elle a créé ses tables : le chargement affiche alors des centaines d'erreurs « already exists », ne restaure aucune donnée, et se termine pourtant sans code d'erreur quand on oublie `-v ON_ERROR_STOP=1`. Dans ce cas, sur ce serveur neuf seulement : `docker compose down -v` (qui supprime le volume), puis reprendre au point 2.

**Restaurer ramène aussi les données des bénévoles effacés depuis la sauvegarde** : exporter le registre des effacements avant, le rejouer après ([rgpd/procedure-effacement.md](rgpd/procedure-effacement.md)).

## Mise à jour

Le service `cron` prévient les super admins par email quand une nouvelle version est publiée, et la page **Santé du service** l'affiche.

> **Vers la 3.0.0 depuis une version 2.x**, ne suivez pas les étapes ci-dessous : la base doit être copiée. Suivez [Passer une installation existante à PostgreSQL 19](migrer-vers-postgresql-19.md).

1. Lire la section de la version visée dans le [CHANGELOG](../CHANGELOG.md), et dans [deploiement.md](deploiement.md) les sections « Mise à jour depuis… » qui séparent votre version de la nouvelle : elles disent si une action est requise avant.
2. Sauvegarder : `sh /srv/sauvegarde.sh`. C'est le seul retour arrière.
3. Passer le dépôt sur la nouvelle version :

   ```bash
   cd /srv/benevoles
   git fetch --tags
   git checkout v<version>
   ```

4. Avec l'image publiée, mettre la nouvelle étiquette dans `docker-compose.override.yml` :

   ```bash
   sed -i "s|benevoles:sha-[0-9a-f]*|benevoles:sha-$(git rev-parse --short=7 'HEAD^{commit}')|" docker-compose.override.yml
   grep image docker-compose.override.yml
   ```

5. Redémarrer : `docker compose up -d --wait` (avec `--build` si vous construisez l'image). L'application s'arrête une à deux minutes, applique les migrations au démarrage, et la commande rend la main quand elle est saine.
6. Vérifier : `docker compose logs app` montre « ✓ Migrations appliquées », et la page **Santé du service** affiche la nouvelle version.

Relire aussi la liste des chemins écartés du journal du proxy (étape 6) si le CHANGELOG annonce un nouveau type de lien personnel.

## Retour arrière

Une migration n'a pas de retour en arrière automatique : revenir à l'image précédente sur une base déjà migrée n'est pas garanti. Le retour arrière sûr est la restauration de la sauvegarde prise avant la mise à jour, avec la version précédente du dépôt et de l'image (`git checkout v<précédente>`, étiquette de l'image, puis la procédure de restauration), en perdant ce qui a été saisi depuis.

## Journaux

- Application : `docker compose logs app`. Tâches planifiées : `docker compose logs cron`. Proxy : `docker logs caddy` et `/var/log/caddy/access.log`.
- Par défaut, les journaux des conteneurs grandissent sans limite. Pour les limiter, écrire `/etc/docker/daemon.json` :

  ```json
  {
    "log-driver": "json-file",
    "log-opts": { "max-size": "10m", "max-file": "5" }
  }
  ```

  puis redémarrer Docker (`systemctl restart docker`) et recréer les conteneurs, qui gardent sinon leur ancien réglage : `docker compose up -d --wait --force-recreate`. Les données ne sont pas touchées.

## Surveillance

- `GET /api/health` répond `200` (`{"ok":true}`) quand le serveur répond et joint la base, `503` sinon. C'est le contrôle de santé du fichier Compose, et l'adresse à donner à un service de surveillance externe (`https://www.exemple.org/api/health`).
- `GET /api/health/ready` répond `200` une fois les pages publiques préchauffées après un démarrage, `503` avant.
- La page **Santé du service** (`/super-admin/health`) rassemble la version, l'état de la base et des migrations, la mémoire, l'envoi des emails, les tâches planifiées, la dernière sauvegarde et la dernière version connue. Sur une installation Compose, « Copie hors site » et « Test de restauration » restent à « Jamais » : ces signaux viennent des tâches de benevol.app. Pour noter votre propre essai de restauration, envoyer le même signal de vie que le script de sauvegarde, avec `{"job":"restore-test"}` : la ligne demande ensuite de le refaire après 45 jours, et passe en erreur après 90.

## Secrets

- `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, `POSTGRES_PASSWORD` et le mot de passe SMTP sont dans `.env` ; le jeton DNS est dans `/srv/caddy/caddy.env`. Garder ces fichiers lisibles par le seul utilisateur qui lance Docker (`chmod 600`), hors de tout dépôt, et en conserver une copie ailleurs que sur le serveur, séparée des sauvegardes.
- `TOKEN_ENCRYPTION_KEY` perdue, c'est la perte de tous les liens personnels déjà envoyés et de l'accès du super admin. Pour la changer sans rien casser : [Rotation de la clé de chiffrement](configuration.md#rotation-de-la-clé-de-chiffrement).
- `AUTH_SECRET` sert aussi aux empreintes du registre des effacements : avant de le changer, lire [configuration.md](configuration.md#application).

## Ce qui a été vérifié

Essai du 12 décembre 2026, sur deux machines neuves simulées par des conteneurs (Alpine Linux 3.21, Docker Engine 27.5.1, Docker Compose 2.33.0, hôte arm64 qui émule l'image amd64), avec le dépôt cloné depuis GitHub :

- installation de la 2.10.0 par l'image publiée, premier super admin, double authentification, première organisation, invitation et réinitialisation de mot de passe par email, événement publié sur le sous-domaine de l'organisation, inscription d'une bénévole, email de confirmation et lien « Mes inscriptions » ;
- HTTPS par Caddy 2.11 pour le domaine et le wildcard, renvoi du domaine nu vers `www`, journal d'accès sans lien personnel ni en-tête, adresse du visiteur transmise ;
- page 404 servie quand le serveur joint sa propre adresse, erreur 500 quand il ne la joint pas ;
- tâches planifiées, script de sauvegarde et son signal de vie, chiffrement GnuPG relu ;
- restauration sur la seconde machine, connexion et lien personnel compris ; restauration avec une autre `TOKEN_ENCRYPTION_KEY` (super admin bloqué) ; restauration sur une application déjà démarrée (aucune donnée restaurée) ;
- mise à jour de la 2.10.0 vers `main`, et de la 2.8.0 vers `main` avec 9 migrations appliquées au démarrage ;
- rotation des journaux Docker ; construction de l'image Caddy avec le module Gandi et validation du fichier d'exemple.

Un essai séparé, le 25 décembre 2026, sur Ubuntu 24.04 (ARM, 8 Go, machine virtuelle) : installation de Docker, construction depuis les sources, mise à jour de la 2.11.0 à la 3.0.0 avec [passage à PostgreSQL 19](migrer-vers-postgresql-19.md) et retour arrière, `systemctl restart docker`, tâches planifiées.

Ce que ces essais ne couvrent pas, à confirmer sur une installation réelle (#761) :

- **le certificat wildcard par un vrai fournisseur DNS** : l'essai utilisait l'autorité locale de Caddy et un DNS local ; le bloc `tls { dns … }` a été validé, pas l'émission du certificat ;
- **un vrai serveur SMTP** : les emails étaient reçus par un serveur de test, sans mesure de délivrabilité ;
- **le cron du serveur** pour la sauvegarde de nuit ;
- **le passage par quelqu'un d'autre que les auteurs du guide**, sur une vraie machine, en notant le système et les versions.
