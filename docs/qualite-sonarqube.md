# Analyse SonarQube locale

SonarQube Community tourne sur le poste du développeur, à la demande, pour compléter les contrôles de la CI (TypeScript, ESLint, Vitest avec seuils de couverture, `npm audit` de production, tests de sécurité). Le serveur tourne dans Docker et l'analyse sur la machine : le code et les résultats n'en sortent pas, et aucun service SonarQube extérieur n'est utilisé. Seuls le paquet npm du scanner et l'image du serveur sont téléchargés.

Ce n'est pas un contrôle de la CI : rien ne bloque une PR sur un résultat SonarQube.

## Démarrer le serveur

```bash
make sonar-up
```

La commande démarre le conteneur `benevoles_sonarqube` (image `sonarqube:community`) et attend que le serveur réponde `UP`, une à deux minutes au premier démarrage. L'interface est sur `http://localhost:9000`, ouverte seulement sur l'interface locale (`127.0.0.1`). Les données restent dans les volumes Docker `benevoles_sonar_*`.

## Première connexion et jeton

1. Ouvrir `http://localhost:9000` et se connecter avec le compte initial de SonarQube, `admin` / `admin`. SonarQube impose aussitôt un nouveau mot de passe ; le choisir et le garder dans son gestionnaire de mots de passe.
2. Dans Mon compte › Sécurité, créer un jeton de type « Global Analysis Token ».
3. L'enregistrer hors du dépôt, lisible par soi seul :

   ```bash
   mkdir -p ~/.config/benevoles
   pbpaste > ~/.config/benevoles/sonar-token   # après avoir copié le jeton
   chmod 600 ~/.config/benevoles/sonar-token
   ```

   Ou l'exporter dans la session : `export SONAR_TOKEN=…`. La variable passe avant le fichier. Un autre emplacement de fichier se donne par `make sonar SONAR_TOKEN_FILE=…`.

Le jeton n'est jamais dans le dépôt ni sur la ligne de commande : `make sonar` le transmet au scanner par l'environnement.

## Lancer une analyse

```bash
make sonar
```

ou, pour relancer d'abord les tests avec couverture (`npm run test:coverage`) et envoyer `coverage/lcov.info` avec l'analyse :

```bash
make sonar COVERAGE=1
```

Le scanner est le paquet npm officiel `@sonar/scan`, lancé par `npx` dans une version fixée (`SONAR_SCAN_VERSION` dans le `Makefile`). Il tourne directement sur le poste et télécharge son moteur et son Java depuis le serveur SonarQube local. L'image Docker du scanner n'existe qu'en amd64 : émulée sur un Mac arm64, son analyseur JavaScript et TypeScript manque de mémoire.

Sa configuration est dans `sonar-project.properties` : code analysé dans `src`, `scripts`, `videos/lib` et `videos/tools` ; tests, code Prisma généré et fichiers publics exclus ; 4 Go de mémoire pour l'analyseur JavaScript et TypeScript.

Avec `COVERAGE=1`, un test en échec arrête la commande avant l'analyse. Pour analyser quand même avec la couverture obtenue : `npx vitest run --coverage --coverage.reportOnFailure`, puis `make sonar`.

Résultats : `http://localhost:9000/dashboard?id=benevoles`.

## Arrêter ou effacer

```bash
make sonar-down    # arrête le serveur, les analyses restent dans les volumes
make sonar-reset   # supprime le serveur, ses volumes, ses analyses, le compte et le jeton
```

Après `make sonar-reset`, la première connexion et la création du jeton sont à refaire.

## Lire les résultats

Un résultat SonarQube est un signal à vérifier, pas une consigne :

- un vrai défaut (bug, fuite de ressource, faille) se corrige dans une PR à part, avec son test de régression ;
- un faux positif se marque comme tel dans SonarQube (« Faux positif » ou « Accepté », avec la raison), plutôt que de tordre le code pour faire taire la règle. Ces marques vivent dans la base du conteneur : `make sonar-reset` les efface.

Les faux positifs vérifiés qui reviennent à chaque analyse sont écartés dans `sonar-project.properties` (`sonar.issue.ignore.multicriteria`), toujours par règle et par chemin, jamais une règle entière, avec la raison en commentaire. C'est versionné et ça survit à un reset. Aujourd'hui : la liste de blocage des IP privées (`src/lib/push-endpoint.ts`), le PATH et `/tmp` dans les scripts et les outils vidéo, le fichier de disponibilité du conteneur, les mots de passe des comptes fictifs des vidéos, le http et le hachage de cache des outils vidéo.

Faux positifs attendus dans ce projet :

- le client Prisma limité à une organisation (`db` de `requireOrgSession`) : un accès qui paraît non filtré l'est par ce client ;
- le SQL brut des verrous (`pg_advisory_xact_lock`, `SELECT … FOR UPDATE`) : volontaire, paramétré, et nécessaire là où Prisma n'offre pas le verrou ;
- les chaînes en français (libellés, messages, guides) que les règles d'orthographe ou de chaînes dupliquées signalent.
