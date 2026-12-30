# Plan : passer PostgreSQL de 16 à 19

État : **la production est en PostgreSQL 19 depuis le 2026-12-23** (étapes 1 à 4, #1956). L'auto-hébergement (étape 5) est passé en 19 avec la version 3.0.0 du 2026-12-25 : la procédure à suivre est [Passer une installation existante à PostgreSQL 19](migrer-vers-postgresql-19.md). Restent la suppression du serveur 16 de production après 90 jours (étape 4.10) et les fichiers Compose de développement, d'E2E et de vidéo, encore en 16. Déclencheur : les PR Dependabot #1936 (Compose) et #1937 (`k8s/postgres.yaml`), qui ne changent que l'étiquette de l'image. Elles ne doivent pas être fusionnées. Plan relu par Codex le 2026-12-22 ; ses 11 remarques sont intégrées.

## Pourquoi on ne change pas seulement l'image

- **Version majeure :** un serveur PostgreSQL ne démarre pas sur le répertoire de données d'une autre version majeure (`database files are incompatible with server`). En production, le pod `postgres` ne repartirait pas.
- **Organisation de l'image :** depuis la 18, l'image officielle déclare le volume `/var/lib/postgresql`, et son `PGDATA` par défaut est `/var/lib/postgresql/<version>/docker`. `k8s/postgres.yaml` fixe `PGDATA` sous le montage, alors que les fichiers Compose montent `/var/lib/postgresql/data` sans fixer `PGDATA`. Avec la 19, la base des installations Compose finirait hors du volume.
- **Sauvegarde :** `pg_dump` refuse de sauvegarder un serveur plus récent que lui. L'image de `k8s/cronjob-backup.yaml` (`postgres:16`) doit changer au moment de la bascule.
- **Déploiement :** `deploy.yml` réapplique `k8s/postgres.yaml` à chaque push sur `main`. Un déploiement pendant la fenêtre défait la bascule ; un manifeste fusionné trop tôt la lance sans préparation.
- **Auto-hébergement :** les installations Compose ont aussi un volume en 16 (`docker-compose.yml`, `docker-compose.essai.yml`). Un `docker compose pull` sur un fichier passé en 19 casse l'instance.

## Faits et points à vérifier

Faits :
- PostgreSQL 19.0 est sortie le 19 novembre 2026. La première version corrective (19.1) sort en général en février.
- **Production :**
  - un seul nœud k3s, volume `local-path` de 5 Gio, stratégie `Recreate` ;
  - sauvegarde `pg_dump` chiffrée chaque nuit à 01:00 UTC, gardée 30 jours sur place ;
  - copie hors site à 01:30 UTC, gardée 90 jours.
- **Rôles :** `benevoles_owner` et `benevoles_app` reçoivent des droits fins, décrits dans `docs/deploiement.md`, « Rôles PostgreSQL ». Le dump les nomme sans les contenir.
- **Réseau :** la NetworkPolicy `postgres-from-clients` n'admet que les pods `benevoles-app`, `benevoles-migrate` et `postgres-backup`. Un pod client temporaire ne peut pas joindre la base.
- **Gel :** `make maintenance` suspend les CronJobs de `benevoles` et `benevoles-offsite`, met l'application en maintenance et liste les tâches encore en cours.

À vérifier avant de commencer :
- [x] Prisma 7 face à PostgreSQL 19 : aucune page Prisma ne cite encore la 19, mais les tests d'intégration, E2E et Lighthouse passent en 19 (#1954).
- [x] Taille de la base et durée de la copie : mesurées le 2026-12-23, voir l'étape 2.
- [x] Extensions installées : `unaccent` seulement, présente dans l'image 19 et vérifiée après restauration.
- [x] Notes de version 17, 18 et 19, sections « Migration », relues le 2026-12-23 face à nos requêtes brutes : rien à changer. Le seul point proche de nous est le code d'une suppression refusée par une clé `RESTRICT` (23001 au lieu de 23503 depuis la 18) ; l'adaptateur Prisma 7.10 traduit les deux, et l'application n'en teste aucun.

## Méthode retenue

Un **second serveur** PostgreSQL 19, à côté du 16, sur un nouveau volume. La bascule se fait par le sélecteur du Service `postgres`.

- **Accès sans toucher au réseau :**
  - les deux pods portent `app: postgres`, la NetworkPolicy les couvre déjà ;
  - un label `pg-major: "16"` ou `"19"` les distingue, et le Service choisit par ce label ;
  - le dump et la restauration passent par `kubectl exec` dans les pods eux-mêmes, par leur socket local. Il n'y a ni pod client ni règle réseau temporaire.
- **Comparaison en direct :** le serveur 16 reste joignable pendant la restauration, donc on compare les nombres de lignes sur les deux serveurs.
- **Retour arrière :** redémarrer le 16 et remettre le sélecteur sur `pg-major: "16"`. Son volume n'a pas bougé.
- **Arrêt du 16 à la bascule :** changer le sélecteur ne coupe pas les connexions déjà ouvertes. L'application pourrait continuer d'écrire dans le 16 après la réouverture, sans aucune erreur. Le 16 passe donc à 0 réplique dans la même commande que le sélecteur, puis l'application est redémarrée.
- **Toujours nommer le pod :** tant que les deux serveurs existent, `kubectl exec deploy/postgres` peut atteindre l'un ou l'autre, parce que le sélecteur de ce déploiement est `app: postgres`, que les deux pods portent. Prendre le nom avec `kubectl get pods -l app=postgres -L pg-major`. Une fois le 16 arrêté, la base en service est `deploy/postgres-19`.
- **Pas de `pg_upgrade` :** il demande les binaires 16 et 19 dans le même conteneur, ce que l'image alpine n'a pas. Le dump est notre format de sauvegarde, déjà testé en restauration.
- **Le dump :** il est pris avec le `pg_dump` du serveur 16 (format `-Fc`) et restauré avec le `pg_restore` 19. Une version plus récente lit les dumps des plus anciennes ; l'inverse n'est pas garanti.

**Rôles :**
- L'image 19 crée au premier démarrage `POSTGRES_USER` et la base `benevoles`.
- Tirer de `pg_dumpall --globals-only` (pris sur le 16) les seules lignes `CREATE ROLE` et `ALTER ROLE` de `benevoles_owner` et `benevoles_app`. Elles gardent leurs empreintes de mot de passe, sans qu'un secret soit lu ni copié.
- Ne pas rejouer la ligne du superutilisateur, qui existe déjà.
- Reprendre aussi les droits sur la base (`CONNECT`, et rien de plus que sur le 16) et sur le schéma `public`, en relisant leur état sur le 16 avec `\l+` et `\dn+`.

Version cible : la dernière 19.x disponible au moment de la bascule, sans attendre 19.1 (décision du 2026-12-22). Nos usages sont ordinaires (requêtes Prisma, quelques requêtes brutes, aucune extension récente), la base est petite, et la répétition sur une copie, la comparaison table par table et le retour arrière par le sélecteur couvrent le risque d'une première version. Passer par la 18 n'apporte rien : même méthode, une migration de plus ensuite.

Version de benevol.app : la bascule des installations Compose demande une intervention, ce qui fait de la release qui la contient une version majeure (3.0.0, rubrique « Mise à jour depuis 2.x » comme pour la 2.0.0). Elle sort avec l'epic des activités régulières (#1916).

## Étapes

### 1. CI et outils, sans toucher à la production

- Miroir CI : ajouter `postgres:19-alpine` dans `.github/workflows/mirror-ci-images.yml`, puis passer en 19 les services Postgres de `ci.yml`. Tous les tests, unitaires, d'intégration et E2E, doivent passer. Le job de l'image de production reste en 16 jusqu'à la bascule : il applique toutes les migrations, et refuse ainsi celle qui ne marcherait que sur la 19 tant que la production est en 16.
- `scripts/restore-test-offsite.sh` : version du serveur de test en paramètre (16 par défaut jusqu'à la bascule). On teste les deux, la restauration dans la version en service et dans la suivante.
- Écrire un script, `scripts/pg-major-upgrade.sh`, qui fait les étapes 4.3 à 4.6 :
  - il s'arrête à la première erreur : `set -eu`, `pg_restore --exit-on-error --single-transaction`, `psql -v ON_ERROR_STOP=1` ;
  - il affiche ce qu'il ferait tant que `APPLY=1` n'est pas donné ;
  - il ne lit ni n'affiche aucun secret.
- Préparer, sans la fusionner, la PR de bascule :
  - `k8s/postgres.yaml` porte les deux déploiements, `postgres` (16, label `pg-major: "16"`) et `postgres-19` (sur `postgres19-pvc`, `PGDATA` explicite sous le montage), dans leur état final : 16 à 0 réplique, sélecteur du Service sur `pg-major: "19"` ;
  - `k8s/cronjob-backup.yaml` passe en `postgres:19`.

### 2. Répétition sur une copie de la production

- Charger la dernière sauvegarde hors site dans un PostgreSQL 16 jetable, avec les rôles créés d'après la procédure de l'opérateur.
- Dérouler le script de l'étape 1 de ce 16 vers un 19 jetable.
- Vérifications sur le 19 :
  - `prisma migrate deploy` en `benevoles_owner` n'a rien à appliquer et peut modifier le schéma ;
  - `benevoles_app` lit et écrit les lignes, lit `_prisma_migrations` mais ne peut pas y écrire, et ne peut ni créer ni supprimer de table ;
  - les droits par défaut sont présents (`\ddp`) ;
  - les nombres de lignes sont égaux table par table.
- Lancer l'application sur le 19 et parcourir les écrans principaux.
- Chronométrer : la durée donne la coupure à annoncer.

**Résultat du 2026-12-23**, sur une copie lue directement en production (au lieu de la sauvegarde hors site), dans des conteneurs sans réseau, base en mémoire, tout supprimé ensuite :

- `scripts/pg-major-upgrade.sh` : 74 tables identiques, structure, propriétaires et droits égaux ; 9 secondes, 15 avec un demi-processeur comme en production ;
- droits des deux rôles conformes, nouvelle table lisible par `benevoles_app` ;
- Job de migration de l'image en production : rien à appliquer ;
- application lancée sur le 19 : accueil, santé, connexion admin, documentation et 25 pages d'événements en 200, adresse inconnue en 404, aucune erreur de base ;
- la copie elle-même est donc courte. La coupure tient surtout au gel, au démarrage du 19 et au redémarrage de l'application : prévoir une dizaine de minutes, annoncer 30. Cette durée est une estimation.

**Sauvegarde hors site, le même jour :** le dump de la nuit se recharge en 16 et en 19 avec `scripts/restore-test-offsite.sh`, avec les mêmes nombres de lignes et aucune erreur autre que les rôles absents.

Non couvert : les écrans d'administration avec un compte connecté, sur cette copie (la CI les teste en 19 avec des données de démonstration).

La préprod (`k8s/staging`) n'est pas équivalente : identifiants différents, migrations au démarrage, ni Job de migration ni sauvegarde. Elle sert seulement à tester les manifestes (deux déploiements, sélecteur, `PGDATA` qui survit à la recréation du pod).

**Essai de la bascule en préprod, 2026-12-23** (données fictives, 16.13 vers 19.0, avec les commandes de l'étape 4) :

| Étape | Durée |
|---|---|
| Démarrage du serveur 19 | 21 s |
| Copie et contrôle par `kubectl` (petite base) | 19 s |
| Arrêt du 16, Service sur le 19, redémarrage de l'application | 27 s |
| Retour arrière complet | 32 s |

- **Connexions restées sur le 16 : confirmé.** Avec le seul changement de sélecteur, l'application continuait de travailler sur le 16, et le site répondait 200.
- **`deploy/postgres` ambigu : confirmé.** Pendant la cohabitation, il a répondu une fois depuis le 16, une fois depuis le 19.
- **`kubectl` et les entrées vides :** une commande distante qui n'affiche rien peut perdre son entrée sans erreur (client 1.27, serveur 1.34). Le script est corrigé ; ne pas faire la copie à la main.
- Les données survivent à la recréation du pod 19.
- Non essayés : `make maintenance`, le Job de migration dans le cluster et la sauvegarde de nuit en 19, que la préprod n'a pas.

### 3. Avant la fenêtre

- Annoncer la coupure aux administrateurs : sa durée mesurée, avec une marge.
- Vérifier la sauvegarde de la nuit et sa copie hors site.
- Noter l'état `suspend` de chaque CronJob : `make maintenance` les suspend et les reprend, mais un CronJob déjà suspendu doit le rester.

### 4. Fenêtre de production

**Date retenue le 2026-12-23 par le propriétaire : le soir même vers 22 h 45 (heure de Zurich).** Vérifié en base : le dernier créneau avec des bénévoles finit à 22 h 30, le suivant commence le lendemain à 8 h. La page d'état l'annonce. Coupure visée : 5 minutes ; annoncée : 30.

**Résultat :** fenêtre avancée par le propriétaire, site en maintenance de 22 h 06 à 22 h 10. Copie et contrôle en 36 s (tables identiques, droits égaux), bascule et redémarrage de l'application en 13 s, aucune migration à appliquer.

Décision précédente, le 2026-12-22 : à 7 h pile, un mardi, mercredi ou jeudi après le 26 décembre, en visant la fin avant 7 h 30. La sauvegarde (01:00 UTC) et sa copie hors site (01:30 UTC) sont alors terminées.

- **Écritures dans les archives de Traefik de 2026** (hors tâches planifiées et Sentry, heures UTC, été et hiver mêlés) : 06 UTC (7 h en hiver) 1052, soit 2 % du total ; la moitié de la moyenne horaire, le quart du pic de 15 UTC (4417). Le trafic double à 07 UTC (1861) puis monte encore à 08 UTC (2893) ; 05 UTC (716) n'est guère plus calme. Les pages des bénévoles et les inscriptions publiques n'y figurent pas (routes à jeton non journalisées).
- **Créneaux en base** (quatre semaines lues le 22 décembre) : 2 créneaux à 04 h, 119 à 07 h (surtout un planning de nettoyage, 4 inscrits en tout), 64 à 08 h (37 inscrits), le reste à 09 h ou plus tard ; un peu plus de créneaux matinaux le week-end. Les opérations de Noël ponctuelles s'arrêtent le 26 décembre.
- Une personne qui écrit pendant la coupure reçoit la page de maintenance avec l'heure de retour ; ce qu'elle était en train de saisir est perdu si elle ne le refait pas.

1. **Geler les déploiements :** `gh workflow disable deploy.yml`, et aucune fusion sur `main` jusqu'à l'étape 9.
2. **Créer le serveur 19, avant la coupure**, depuis un checkout de la PR de bascule. D'abord réserver le Service au 16, sinon il enverrait aussi des connexions vers le nouveau serveur, encore vide :
   - `kubectl -n benevoles label pod <pod 16> pg-major=16` (ne redémarre rien) ;
   - `kubectl -n benevoles patch service postgres -p '{"spec":{"selector":{"app":"postgres","pg-major":"16"}}}'` ;
   - `kubectl apply -f k8s/postgres.yaml -l pg-major=19` : crée seulement `postgres19-pvc` et `postgres-19`.
3. **Geler les écritures (début de la coupure) :** `make maintenance KUBE_CONTEXT=default ON=1 APPLY=1 MESSAGE=... UNTIL=...`. Attendre que les tâches qu'il liste soient finies.
4. **Prendre le dump sur le 16 :** dans son pod, `pg_dumpall --globals-only` et `pg_dump -Fc benevoles`. Puis :
   - compter les lignes de chaque table ;
   - copier le dump hors du pod et le chiffrer comme une sauvegarde ;
   - vérifier qu'il se déchiffre, puis le copier dans le pod 19.
5. **Restaurer dans le 19 :** créer les deux rôles, reprendre les droits sur la base et le schéma, `pg_restore --exit-on-error --single-transaction`, puis `ANALYZE`.
6. **Contrôler :**
   - nombres de lignes égaux, table par table ;
   - droits contrôlés comme à l'étape 2 ;
   - en cas d'écart, arrêter là : le 16 est toujours en service et rien n'a basculé.
7. **Basculer :**
   - `kubectl apply -f k8s/postgres.yaml` : arrête le 16 et dirige le Service vers le 19 ;
   - vérifier que l'ancien pod a disparu : `kubectl -n benevoles get pods -l app=postgres -L pg-major` ;
   - `kubectl -n benevoles rollout restart deployment/benevoles-app`, puis attendre la fin du remplacement ;
   - pendant ce redémarrage, lancer le Job de migration (`k8s/job-migrate.yaml`), qui ne doit rien appliquer ;
   - `kubectl apply -f k8s/cronjob-backup.yaml` : la sauvegarde passe en `postgres:19`, et reste suspendue jusqu'à la réouverture.
8. **Rouvrir :** `make maintenance KUBE_CONTEXT=default OFF=1 APPLY=1`. Puis vérifier en production :
   - `/api/health`, une page d'organisation, une connexion admin, une URL inconnue (404) ;
   - `/super-admin/health` ;
   - une inscription de test sur une organisation de test.
9. **Clore :**
   - fusionner la PR de bascule telle qu'appliquée, puis `gh workflow enable deploy.yml` ;
   - surveiller la sauvegarde de la nuit et sa copie hors site, y compris le signal de vie envoyé à l'application.
10. **Plus tard :**
    - supprimer le déploiement et `postgres-pvc` après 90 jours (rétention hors site), en gardant jusque-là la sauvegarde chiffrée prise à l'étape 4.

**Retour arrière avant la réouverture (étapes 3 à 7) :**
- `kubectl -n benevoles scale deployment/postgres --replicas=1` si le 16 est déjà arrêté, puis remettre le sélecteur sur `pg-major: "16"` et redémarrer l'application (la sauvegarde en `postgres:19` lit aussi un serveur 16) ;
- rouvrir avec le `scripts/maintenance.mjs` de `main` (celui de la PR de bascule attend `postgres-19`), puis réactiver le workflow sans fusionner la PR de bascule ;
- aucune donnée n'est perdue : rien n'a été écrit pendant le gel.

**Après la réouverture :** le 16 ne reçoit plus d'écritures. Un retour au 16 perdrait ce qui a été saisi depuis : on corrige en 19, sans revenir en arrière. Le point de décision est donc l'étape 6.

### 5. Auto-hébergement

À traiter après la production, dans une version annoncée comme demandant une intervention :

- **Fichiers Compose :**
  - `docker-compose.yml` et `docker-compose.essai.yml` passent en 19, avec un nouveau volume nommé (`postgres19_data`) et un `PGDATA` explicite sous un montage testé pour survivre à la recréation du conteneur ;
  - l'ancien volume n'est plus monté, mais il n'est jamais supprimé par la procédure.
- **Fichiers de développement et d'E2E :** volumes jetables, à passer en 19 en même temps que la CI, avec une note pour recréer le volume de développement.
- **Procédure dans `docs/auto-hebergement.md` :**
  - avant de récupérer le nouveau fichier : sauvegarde, arrêt de `app` et `cron`, dump depuis le 16 ;
  - avec le nouveau fichier : démarrage du seul service `postgres` sur le nouveau volume, restauration (erreurs fatales), contrôle des nombres de lignes, démarrage du reste ;
  - retour arrière : reprendre l'ancien fichier Compose, qui remonte l'ancien volume intact.
- **Ordre de publication :**
  - publier la procédure et la note de version avant que le fichier Compose de la release ne change ;
  - la note de version en tête de la release dit que la mise à jour demande cette procédure, sans quoi la base ne démarre pas.
- **Mentions de « PostgreSQL 16 » :** les mettre à jour dans `docs/auto-hebergement.md` et `docs/deploiement.md`.

## Dependabot

- Les mises à jour majeures de l'image `postgres` sont ignorées dans `.github/dependabot.yml`, pour `/k8s` et pour les fichiers Compose. Les versions correctives passent toujours.
- #1936 et #1937 sont fermées avec un lien vers ce plan.
