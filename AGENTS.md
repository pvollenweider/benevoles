<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Page publique des fonctionnalités

- `content/pages/FEATURES.md` est la source de vérité de la page publique `/fonctionnalites`, qui le rend directement : ne jamais dupliquer cette liste dans la page React ou ailleurs.
- Toute modification qui ajoute, supprime, renomme ou change substantiellement une fonctionnalité visible par les organisateurs ou les bénévoles vérifie et, si nécessaire, met à jour `content/pages/FEATURES.md` dans le même changement. Une fonctionnalité non livrée n'y est jamais annoncée comme disponible ; un changement purement interne ne demande pas de mise à jour.
- `content/pages/CATALOGUE.md` est la source de la page publique `/fonctionnalites/toutes` : une ligne par fonctionnalité (nom, ce qu'elle fait, pour qui, statut, type, fiche, depuis). Le même changement y ajoute, corrige ou retire la ligne concernée ; une nouvelle ligne a sa date de mise en ligne dans « Depuis » (AAAA-MM-JJ, le jour du déploiement), qui l'affiche « Nouveau » pendant 90 jours ; une nouvelle section `##` d'un guide y a sa ligne (`src/lib/__tests__/feature-catalogue.test.ts` échoue sinon).
- `docs/fonctionnalites.md` reste l'inventaire détaillé pour l'équipe ; `content/pages/FEATURES.md` en est la présentation publique, par besoins.
- Toute nouvelle page publique de contenu se déclare dans `src/lib/doc-pages.ts` (métadonnées propres, sitemap, navigation) et son fichier source, rangé sous `content/` (`pages/`, `legal/` ou `guide/`), est copié dans l'image (`Dockerfile`) ; `src/lib/__tests__/docker-public-sources.test.ts` et `doc-pages.test.ts` échouent sinon.

## Textes de l'interface

- Aucun texte affiché n'est écrit dans le code : il va dans `messages/fr/` et se lit avec `t()` (ou `frenchAnswers()` côté serveur). ESLint le vérifie dans tout `src/`. Ne jamais ajouter un fichier à `src/i18n/hard-coded-texts.mjs` ni désactiver la règle pour faire passer le contrôle ; un fichier converti quitte cette liste dans le même changement.
- Un fichier de textes par langue et par vue, dans un dossier par domaine (`messages/fr/events/event-form.json`). Ne jamais regrouper une langue dans un seul fichier, ni commiter un fichier généré ; pas de reformatage, de clés réordonnées ou de fichier de textes modifié sans rapport avec le changement. Règles complètes : `docs/textes-et-langues.md`.

## Interface et accessibilité

- Tout changement d'interface relit `DESIGN.md` et `PRODUCT.md`.
- Si une limite d'accessibilité apparaît ou disparaît, mettre à jour dans le même changement les « Limites connues » et la date de `content/pages/ACCESSIBILITE.md` (page publique `/accessibilite`, sans chemin de fichier ni code), et les « Écarts connus » de `docs/accessibilite.md`.

## Captures de la documentation

- Tout changement qui modifie un écran montré dans `public/doc-img/` (guides, README) régénère les captures concernées dans le même changement, en français et en anglais (`public/doc-img/en/`, `DEMO_LANG=en`) : `ONLY=<captures> npm run screenshots` sur une base jetable de la branche, procédure en tête de `scripts/screenshots.mjs`. Relire ensuite leurs textes alternatifs dans les guides. Une capture ne montre jamais un ancien libellé ou une ancienne disposition.
- La CI le vérifie (`scripts/check-doc-screenshots.mjs`, correspondance capture → écrans dans `src/lib/doc-screenshots.ts`) : elle échoue si un écran montré change sans sa capture. Un changement sans effet visible le dit par `doc-img: unchanged` dans la description de la PR ou le message du dernier commit. Une nouvelle capture se déclare dans les deux fichiers.

## Issues

- Une issue triée porte un label de type, un de statut (`status:*`) et un de domaine (`area:*`) : règles dans `CONTRIBUTING.md`, section « Labels des issues ». Les labels marqués « Legacy » ne s'appliquent plus.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
