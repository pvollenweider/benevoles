# Passer une installation existante à PostgreSQL 19

La version 3.0.0 remplace PostgreSQL 16 par PostgreSQL 19 dans `docker-compose.yml`. PostgreSQL ne sait pas lire les fichiers d'une autre version majeure : **vos données doivent être copiées une fois**, avec les commandes de cette page.

**Êtes-vous concerné ?**

| Votre installation | À faire |
|---|---|
| Installée avec `docker-compose.yml`, avant la 3.0.0 | Suivre cette page |
| Nouvelle installation en 3.0.0 ou plus | Rien |
| Essai avec `docker-compose.essai.yml` | Rien à reprendre : l'essai repart d'une base vide |
| Votre propre serveur PostgreSQL (`DATABASE_URL`) | Rien d'obligatoire : l'application fonctionne avec PostgreSQL 16 et 19 |
| Kubernetes, avec les fichiers de `k8s/` | Suivre plutôt l'étape 4 du [plan de bascule de benevol.app](plan-migration-postgres-19.md) **avant** d'appliquer les nouveaux fichiers |

**À savoir avant de commencer**

- Le site est arrêté du début de l'étape 2 à la fin de l'étape 5. Prévenez vos bénévoles et choisissez un moment calme.
- L'ancien volume, `benevoles_postgres_data`, n'est ni modifié ni supprimé. Il permet de revenir en arrière.
- Il faut de la place pour une seconde copie de la base, plus un fichier de sauvegarde.
- Si vous mettez à jour sans suivre cette page, PostgreSQL 19 refuse de démarrer et l'indique dans `docker compose logs postgres`. Rien n'est perdu : reprenez au [retour arrière](#revenir-en-arrière), puis à l'étape 1.
- **Ne lancez jamais `docker compose down -v`** : l'option `-v` supprime les volumes, donc vos données.

Toutes les commandes se lancent dans le dossier de l'installation (`/srv/benevoles` dans le [guide d'auto-hébergement](auto-hebergement.md)), **dans le même terminal**, du début à la fin.

## 1. Préparer

Notez la version actuelle, nécessaire pour revenir en arrière, et faites votre sauvegarde habituelle :

```bash
cd /srv/benevoles
git describe --tags --always | tee /srv/version-avant-postgresql-19.txt
cp docker-compose.override.yml /srv/override-avant-postgresql-19.yml 2>/dev/null || true
sh /srv/sauvegarde.sh
```

Restez pour l'instant sur l'ancienne version : ne changez ni le dépôt ni l'image.

## 2. Arrêter le site et copier la base

Seule la base reste allumée, pour que plus rien ne s'écrive pendant la copie :

```bash
docker compose stop cron app
( umask 077; docker compose exec -T postgres pg_dump -U benevoles benevoles > /srv/avant-postgresql-19.sql )
tail -n 5 /srv/avant-postgresql-19.sql | grep "PostgreSQL database dump complete"
```

La dernière commande doit afficher `-- PostgreSQL database dump complete`. **Sinon, arrêtez-vous** : relancez l'ancien site avec `docker compose up -d --wait` et cherchez la cause (disque plein, par exemple).

Comptez les lignes de chaque table, pour comparer ensuite :

```bash
cat > /srv/compter.sql <<'SQL'
SELECT table_name, (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', table_name), false, true, '')))[1]::text
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
SQL
docker compose exec -T postgres psql -U benevoles -At benevoles < /srv/compter.sql > /srv/lignes-avant.txt
wc -l < /srv/lignes-avant.txt
```

Le nombre affiché est celui des tables. Il ne doit pas être 0.

## 3. Passer à la nouvelle version

```bash
docker compose down
git fetch --tags
git checkout v3.0.0
```

Avec l'image publiée, mettez aussi à jour son étiquette dans `docker-compose.override.yml` :

```bash
sed -i "s|benevoles:sha-[0-9a-f]*|benevoles:sha-$(git rev-parse --short=7 'HEAD^{commit}')|" docker-compose.override.yml
grep image docker-compose.override.yml
```

## 4. Charger les données dans PostgreSQL 19

Démarrez la nouvelle base **seule**. L'application créerait sinon ses tables, et le chargement échouerait :

```bash
MIGRATION_POSTGRESQL_19=1 docker compose up -d --wait postgres
docker compose exec -T postgres psql -U benevoles -v ON_ERROR_STOP=1 --single-transaction -q benevoles < /srv/avant-postgresql-19.sql > /dev/null && echo "Chargement terminé"
```

Attendez « Chargement terminé ». En cas d'erreur, rien n'est chargé à moitié : tout se fait en une seule fois ou pas du tout. Comparez ensuite avec l'ancienne base :

```bash
docker compose exec -T postgres psql -U benevoles -At benevoles < /srv/compter.sql > /srv/lignes-apres.txt
diff /srv/lignes-avant.txt /srv/lignes-apres.txt && echo "Mêmes tables, mêmes nombres de lignes"
```

**Si une erreur ou une différence s'affiche, ne continuez pas** : [revenez en arrière](#revenir-en-arrière). Rien n'est perdu.

Préparez enfin les statistiques dont PostgreSQL a besoin pour être rapide :

```bash
docker compose exec -T postgres psql -U benevoles -c "ANALYZE" benevoles
```

## 5. Rouvrir le site

```bash
docker compose up -d --wait
docker compose exec postgres postgres --version
docker compose logs app | grep "Migrations appliquées"
```

Ajoutez `--build` à la première commande si vous construisez l'image vous-même.

Vérifiez dans le navigateur : la page d'un événement, une connexion à l'administration et la page **Santé du service**. Puis relancez une sauvegarde, la première sur PostgreSQL 19 :

```bash
sh /srv/sauvegarde.sh
```

## Revenir en arrière

Possible à tout moment **avant la réouverture**, sans rien perdre. Après la réouverture, tout ce qui a été saisi depuis serait perdu : corrigez plutôt en version 19.

```bash
docker compose down
git checkout "$(cat /srv/version-avant-postgresql-19.txt)"
cp /srv/override-avant-postgresql-19.yml docker-compose.override.yml 2>/dev/null || true
docker compose up -d --wait
```

**Si vous construisez l'image vous-même**, ajoutez `--build` à la dernière commande : sans cela, c'est l'application 3.0.0 qui redémarrerait, sur l'ancienne base.

L'ancien fichier Compose reprend l'ancien volume, intact.

Pour refaire un essai ensuite, supprimez d'abord la nouvelle base restée incomplète, et **elle seule** : son nom contient `19`.

```bash
docker volume rm benevoles_postgres19_data
```

Reprenez alors à l'étape 1 : la base a pu changer entre-temps.

## Quelques semaines plus tard

Quand tout fonctionne et que vos sauvegardes récentes se restaurent, supprimez ce qui reste de l'ancienne version. **C'est définitif**, et ces fichiers contiennent les données personnelles de vos bénévoles, d'où l'intérêt de ne pas les garder :

```bash
docker compose down
docker volume rm benevoles_postgres_data
docker compose up -d --wait
rm /srv/avant-postgresql-19.sql /srv/lignes-avant.txt /srv/lignes-apres.txt /srv/compter.sql
```

Compose recrée un volume vide du même nom : c'est normal.
