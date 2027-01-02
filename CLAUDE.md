@AGENTS.md

## Tests (toute PR)

- Toute fonctionnalité ou correction a son test Vitest : un test de régression pour un bug, plusieurs cas pour une fonctionnalité.
- La logique testable va dans une fonction pure d'un module `src/lib/*.ts`, pas en ligne dans une route ou un composant (modèles : `gantt-utils.ts`, `pdf-export-gantt.ts`, `sector-leaders.ts`).
- Toute nouvelle route API admin a son test d'isolation entre organisations dans `src/__tests__/security/cross-tenant-isolation.test.ts`.

## CHANGELOG (toute PR)

- Chaque PR ajoute son entrée dans `[Unreleased]` au moment où elle est faite, y compris pour une vidéo créée ou régénérée, ou un ajustement d'une fonctionnalité pas encore publiée. On ne réécrit pas les entrées des PR précédentes.
- Le nettoyage (fusionner les étapes d'une même fonctionnalité, ne garder que les changements depuis la dernière version) se fait seulement à la release.
- Pourquoi : la 1.11.1 a eu un tag sans section CHANGELOG, et `SECURITY.md` a pris plusieurs versions de retard.

## Guides

- `content/guide/*.md` décrivent uniquement l'état actuel du produit, jamais « depuis la version X ».
- Un fichier par tâche : `content/guide/<page>.md` est la source de `/doc/<page>`. `/doc/benevole` et `/doc/admin` sont les index ; `GUIDE_BENEVOLE.md` et `GUIDE_ADMIN.md` n'en portent que l'introduction.
- Un guide traduit (`src/i18n/guide-paths.ts`) se modifie dans les deux langues, dans la même PR : `content/guide/<page>.md` et `content/en/guide/<page>.md`.

## Release et sécurité

- Suivre la checklist « Publier une nouvelle version » de `docs/maintenance.md` (CHANGELOG, package.json et package-lock.json, SECURITY.md, docs/fonctionnalites.md, guides, tag et release GitHub).
- La table des versions de `SECURITY.md` est vérifiée en CI (`scripts/check-security-md.mjs`) : la mettre à jour dans le même commit que tout changement de version de `package.json`.

## Vidéos

**Fichiers.** Les rendus (`videos/output/**/*.mp4`, `.wav`, `.webm`) ne vont jamais dans Git. Les sources et petits fichiers (manifestes, scripts, JSON, VTT, TXT, preuves citées dans `videos/evidence/`) y vont. Toute narration suit `docs/vocabulaire.md`.

**Vidéos touchées par un changement.** Toute modification de la doc (`content/guide/*.md`, `content/pages/FEATURES.md`) ou de l'interface (libellé, nom de page, parcours, écran) cherche, dans le même travail, le libellé ou la page dans `videos/manifests/*.json` (narration et bloc `viewer`), `videos/scripts/*.md`, `videos/tools/record.ts`, `videos/lib/record-*.ts` et `scripts/seed-video-*.ts`. Pour chaque vidéo touchée :

1. Mettre à jour dans la même PR le script, la narration et le bloc `viewer` du manifeste, et les sélecteurs de capture (sinon la prochaine capture échoue).
2. Si l'image ou la narration ne correspond plus au produit, régénérer : capture depuis un checkout à jour de `origin/main`, navigateur en français, fuseau `Europe/Zurich`, rien de technique à l'écran, base remise à zéro ; puis `make video ID=…` et `npm run video:validate`.
3. Incrémenter `revision` et mettre à jour `updatedAt` dans `videos/catalog.json`, relire le texte anglais de `videos/en/<slug>.json` et y recopier cette `revision`, ajouter une entrée au CHANGELOG, commiter les sources.
4. Publier sur `medias.benevol.app` : `make video-publish KUBE_CONTEXT=default ID=…` pour l'aperçu, puis la même commande avec `APPLY=1`. La commande compare les empreintes et n'efface rien sur le serveur.
5. Si la régénération n'est pas possible dans le même travail (voix, capture longue), le dire et noter la vidéo et l'écart dans `videos/FINAL_REVIEW_EVIDENCE.md` ou l'issue #644.
