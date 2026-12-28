# Textes et langues

L'application est en français seulement. Ses textes passent peu à peu dans un catalogue, zone par zone, pour accepter plus tard d'autres langues et d'autres types d'événements (#648). Ordre : pages et emails des bénévoles, écrans d'organisation, puis pages publiques.

## Où sont les textes

- `messages/fr/<zone>.json` : les textes, un fichier par zone. `src/i18n/messages.ts` les rassemble. Une clé inconnue est une erreur TypeScript.
- `src/i18n/converted.mjs` : les fichiers déjà convertis. ESLint y refuse un texte écrit en dur.
- `src/i18n/locales.ts` : la langue d'une page et la liste des pages converties (`TRANSLATED_PATHS`).

Bibliothèque : `next-intl` pour les pages, `use-intl/core` (la même, sans React) pour les emails. Les deux se mettent à jour ensemble.

## Écrire un texte

- Une phrase entière par clé, avec ses variables : `"Pour <event>{eventTitle}</event> : elle est à toi si tu la prends."`. Ne jamais assembler des morceaux de phrase dans le code.
- **Apostrophe devant une variable ou une balise : la doubler** (`l''{nom}`), sinon la variable s'affiche telle quelle. Un test le vérifie.
- Pluriels : `{count, plural, =0 {aucune place} one {# place} other {# places}}`.
- « tu » pour les bénévoles, « vous » pour les organisateurs : jamais dans le même fichier.
- Dates et heures : une valeur préparée par `src/i18n/format.ts`, les mots autour dans le catalogue.
- Une route qui refuse une demande d'une page convertie renvoie un `code` stable en plus de `error` ; la page affiche son propre texte pour ce code.
- Email en HTML : échapper chaque valeur (`escapeHtml`) avant de la passer au message.

## Convertir une page ou un email

1. Déplacer ses textes dans `messages/fr/`, sans changer un mot.
2. Page serveur : `getTranslations`. Composant client : `useTranslations`, avec un `NextIntlClientProvider` qui ne reçoit que les textes de la page.
3. Entourer de `Untranslated` les parties communes pas encore converties.
4. Mettre `lang={frenchLang(locale)}` sur les textes écrits par l'association.
5. Ajouter le chemin à `TRANSLATED_PATHS` et les fichiers à `CONVERTED_FILES`.
6. Vérifier la page en fausse langue dans son test E2E (`e2e/helpers/pseudo-locale.ts`), ou l'email dans un test Vitest (modèle : `src/i18n/__tests__/waitlist-offer-email.test.ts`).

Tests d'une page serveur : `src/i18n/testing.ts` fournit le catalogue français.

## La fausse langue

`fr-x-pseudo` affiche chaque texte du catalogue entre crochets. Un texte sans crochets n'est pas dans le catalogue. En local : lancer l'application avec `I18N_PSEUDO=true` et mettre le cookie `locale` à `fr-x-pseudo`.

## La langue d'une page

Dans l'ordre : langue imposée par l'organisation, choix de la personne, langues du navigateur, français. Seul le français est disponible : la langue imposée et le choix visible n'existent pas encore, et les pages non converties restent toujours en français.

## Avant une deuxième langue

- Enregistrer la langue à l'inscription, et écrire les dates des emails au moment de l'envoi.
- Charger entièrement la page suivante quand sa langue peut changer : une navigation interne garde l'ancien `lang`.
- Fixer la langue du navigateur dans `playwright.config.ts`.
- Faire relire chaque traduction par une personne de langue maternelle, surtout le consentement aux données.
