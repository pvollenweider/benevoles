# Guide du mainteneur

Ce que fait le mainteneur, ou ce qui sert à un travail avancé, et qu'un contributeur n'a pas besoin de lire pour une première PR : publier une version, la fusion automatique des contributions, le détail du contrôle Lighthouse, les piles E2E en parallèle. Le guide des contributeurs est [CONTRIBUTING.md](../CONTRIBUTING.md).

## Publier une nouvelle version

Checklist à suivre à chaque changement de version :

1. **`CHANGELOG.md`** : `[Unreleased]` est complété à chaque PR fusionnée, étape par étape. À la release seulement, le nettoyer : une entrée par fonctionnalité telle qu'elle existe maintenant (fusionner les étapes successives), retirer les corrections de ce qui a été introduit depuis la dernière version publiée, puis vérifier qu'il ne manque rien et le renommer `[x.y.z] — AAAA-MM-JJ`. Omettre les chores purement internes (bump de dépendance, CI) sans impact utilisateur. Pour une version majeure, ouvrir la section par « Mise à jour depuis x » (voir 2.0.0).
2. **`package.json` et `package-lock.json`** : bump du champ `"version"` (les deux fichiers : `package-lock.json` a sa propre copie du numéro à la racine et dans `packages[""]`).
3. **`SECURITY.md`** : dans le même commit que le bump de `package.json`, mettre à jour la première ligne `X.Y.x` de la table « Versions supportées » à chaque changement de version mineure ou majeure (un correctif ne la change pas). **Vérifié en CI** (`scripts/check-security-md.mjs`, job « Type-check, lint & tests ») : la CI échoue si cette ligne ne correspond pas à la version majeure et mineure de `package.json`.
4. **`docs/fonctionnalites.md`** : vérifier que les fonctionnalités ajoutées ou retirées depuis la dernière relecture y figurent. Pas de vérification automatique : audit manuel périodique.
5. **`content/pages/FEATURES.md`** (page publique `/fonctionnalites`) : chaque fonctionnalité livrée y figure, aucune fonctionnalité non livrée n'y est annoncée (règle d'`AGENTS.md`).
   **`content/pages/CATALOGUE.md`** (page publique `/fonctionnalites/toutes`, une ligne par fonctionnalité) : ajouter la ligne de chaque fonctionnalité livrée depuis la dernière version, avec son jour de mise en ligne dans « Depuis » (la page l'affiche « Nouveau » pendant 90 jours), retirer ou corriger celles qui ont changé, et passer de « Bêta » à « Disponible » ou « Option » ce qui est sorti de bêta. Les colonnes « Pour qui », « Statut » et « Type » n'acceptent que les valeurs de `src/lib/feature-catalogue.ts` ; `src/lib/__tests__/feature-catalogue.test.ts` échoue si une fiche ne mène nulle part ou si une section d'un guide n'a pas sa ligne.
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

## Contrôle Lighthouse en CI

Lighthouse CI (#773), job « Lighthouse » de `ci.yml` :

- **Ce qu'il mesure** : une URL par type de page publique (liste dans `lighthouserc.cjs`), en mobile puis en bureau, sur `next start` (le build du job Build) et la même base que les tests E2E.
- **Où lire le résultat** : le tableau des scores est dans le résumé du run, les rapports HTML dans l'artefact `lighthouse-reports` et sur le stockage public temporaire de Lighthouse (liens dans le journal).
- **Quand il échoue** : une page sous 100 en accessibilité, bonnes pratiques ou SEO (mobile et bureau), ou sous 95 en performance sur bureau (et non 100 : un point perdu sur le runner partagé ne doit pas faire échouer un build).
- **Ce qui ne fait qu'avertir** : la performance mobile, que le runner partagé et `next start` sans la compression du site placent une vingtaine de points sous la production pour les pages les plus lourdes, et le SEO de la bibliothèque vidéo, en `noindex` voulu en CI faute de serveur de médias.
- Les deux mesures (mobile et bureau) sont toujours faites et publiées avant l'échec.

## Piles E2E en parallèle

Pour plusieurs piles E2E à la fois (un dossier de travail par branche, ou un serveur déjà lancé sur 3100) :

- Chaque dossier prend un numéro de pile, `E2E_SLOT=N` (1 à 9), et l'utilise pour toutes les commandes : `make E2E_SLOT=2 e2e-up e2e-setup e2e`.
- La pile N a ses propres ports (serveur 3100+10N, Postgres 5433+10N, SMTP 1026+10N, Mailpit 8026+10N, calculés par `scripts/e2e-slot.mjs`), son projet Docker (`benevoles-e2e-N`), ses containers et son fichier `.env.e2e.N`. `make E2E_SLOT=2 e2e-down` n'arrête que celle-là.
- Sans `E2E_SLOT`, c'est la pile historique (slot 0), celle de la CI.
- Avant de lancer Playwright, `make e2e` vérifie (`scripts/e2e-port-guard.mjs`) que le port n'est pas tenu par un serveur lancé depuis un autre dossier : Playwright le réutiliserait et testerait un autre code sur d'autres données. Dans ce cas, il attend (un contrôle toutes les 30 s, 5 minutes au plus) sans l'arrêter, puis échoue en nommant le processus.

## Dépendances forcées (`overrides`)

Les entrées `overrides` de `package.json` imposent une version corrigée d'une dépendance transitive quand le paquet qui l'utilise ne l'a pas encore adoptée. Chacune a sa ligne ici : `src/lib/__tests__/package-overrides.test.ts` échoue sinon (#1876). Une entrée se retire quand `npm ls <paquet>` montre que les paquets parents demandent d'eux-mêmes une version corrigée, puis `npm audit` le confirme.

| Entrée | Raison | Depuis |
|---|---|---|
| `effect` | GHSA-7589-6fvf-x4pw (via Prisma) | #1447, 2026-11-20 |
| `tmp` | Traversée de chemin par le préfixe ou le suffixe | 2026-06-10 |
| `source-map-js` | Version corrigée, alertes Dependabot | #731, 2026-10-06 |
| `postcss-selector-parser` | Version corrigée, alertes Dependabot | #731, 2026-10-06 |
| `mysql2` | Version vulnérable tirée par Prisma, dans `package.json` et `docker/prisma-cli` (non utilisée par l'application) ; 3.25.0 au moins pour GHSA-f763-mv98-7rv9 | 2026-09-14, relevée le 2026-12-22 |
| `deepmerge-ts` | Version vulnérable tirée par une dépendance | 2026-09-14 |
| `@hono/node-server` | Contournement de `serveStatic` | 2026-05-13 |
| `valibot` | Version vulnérable tirée par une dépendance | 2026-09-14 |
| `uuid` | Version vulnérable tirée par exceljs (qui demande `uuid ^8`) | 2026-09-14 |
| `brace-expansion@^1`, `brace-expansion@^2`, `brace-expansion@^5` | Version corrigée sur chaque ligne majeure | #509, 2026-09-30 |
| `fast-uri` | Confusion d'hôte, traversée de chemin | 2026-05-13, #509 |
| `basic-ftp` | GHSA-5pm8-86m8-9m6r (dépendance de Lighthouse CI) | #1347, 2026-11-14 |
| `@sentry/bundler-plugins` › `glob` | GHSA-3g3m-2fjr-6pw4 | #1248, 2026-11-01 |
| `readdir-glob` › `minimatch` | GHSA-g3hv-75wg-m249 | #1248, 2026-11-01 |
| `@typescript-eslint/typescript-estree` › `minimatch` | GHSA-g3hv-75wg-m249 | #1248, 2026-11-01 |
| `unzipper` | GHSA-2756-j7rr-9464 (voir aussi `next.config.ts`) | #1731, 2026-12-14 |
