# Textes et langues

L'application est en français seulement. Ses textes passent peu à peu dans un catalogue, zone par zone, pour accepter plus tard d'autres langues et d'autres types d'événements (#648). Ordre : pages et emails des bénévoles, écrans d'organisation, puis pages publiques.

## Où sont les textes

- `messages/fr/<zone>.json` : les textes, un fichier par zone. `src/i18n/messages.ts` les rassemble. Une clé inconnue est une erreur TypeScript. `common.json` tient les textes partagés par plusieurs pages.
- `src/i18n/converted.mjs` : les fichiers déjà convertis. ESLint y refuse un texte écrit en dur.
- `src/i18n/locales.ts` : la langue d'une page et la liste des pages converties (`TRANSLATED_PATHS`).

Bibliothèque : `next-intl` pour les pages, `use-intl/core` (la même, sans React) pour les emails. Les deux se mettent à jour ensemble.

## Écrire un texte

- Une phrase entière par clé, avec ses variables : `"Pour <event>{eventTitle}</event> : elle est à toi si tu la prends."`. Ne jamais assembler des morceaux de phrase dans le code.
- **Apostrophe devant une variable ou une balise : la doubler** (`l''{nom}`), sinon la variable s'affiche telle quelle. Un test le vérifie.
- Pluriels : `{count, plural, =0 {aucune place} one {# place} other {# places}}`.
- « tu » pour les bénévoles, « vous » pour les organisateurs : jamais dans le même fichier.
- Dates et heures : une valeur préparée par `src/i18n/format.ts`, les mots autour dans le catalogue.
- Une route qui refuse une demande d'une page convertie renvoie un `code` stable en plus de `error` ; la page affiche son propre texte pour ce code (`src/i18n/refusal.ts`), et la phrase française du serveur, marquée comme telle, pour un code inconnu. Si le refus dépend de valeurs (date, heures), la route les envoie dans `details`, sans les mettre en mots (modèle : `src/app/disponibilites/[token]/refusal-text.ts`, qui dans une autre langue remplace la phrase d'un code inconnu par une phrase générale traduite).
- Email : `emailTexts(p)` (`src/lib/notifications/templates/texts.ts`) donne chaque phrase pour les deux versions, texte et HTML, et échappe les valeurs dans le HTML. Une seule clé suffit : `<strong>` ne paraît que dans le HTML, `<quoted>` met des guillemets dans le texte et du gras dans le HTML. Un lien au milieu d'une phrase est une balise passée à part (`tags`), pour le HTML seulement. Ce que l'association a écrit passe par `own`.
- Un libellé partagé avec du code pas encore converti reste dans le catalogue, et l'ancien module l'y lit (modèle : `shift-info.json`, lu par `src/lib/shift-info.ts`).

## Convertir une page ou un email

1. Déplacer ses textes dans `messages/fr/`, sans changer un mot.
2. Page serveur : `getTranslations`. Composant client : `useTranslations`, avec un `NextIntlClientProvider` qui ne reçoit que les textes de la page.
3. Convertir aussi les parties communes que la page montre (pied de page, avis).
4. Mettre `lang={frenchLang(locale)}` sur les textes écrits par l'association (événement, poste, lieu, convention). Les noms de personnes et d'associations n'en ont pas besoin.
5. Ajouter le chemin à `TRANSLATED_PATHS` et les fichiers à `CONVERTED_FILES`.
6. Vérifier en fausse langue : chaque état de la page dans un test Vitest (modèle : `src/i18n/__tests__/email-pages.react.test.tsx`), la vraie page dans un test E2E (`e2e/helpers/pseudo-locale.ts`), un email dans un test Vitest (modèle : `src/i18n/__tests__/registration-emails.test.ts`).

Un composant partagé avec des pages pas encore converties n'appelle pas `useTranslations`, qui y échouerait : il reçoit ses textes, et lit le français du catalogue par défaut (modèles : `orgUnavailableCopy`, le pied de page, `PushSubscribeButton`). Le lien « En savoir plus » (`DocMoreLink`) reçoit son texte entier entre ses balises. Autre solution, pour un grand composant : l'écran pas encore converti l'entoure d'un `NextIntlClientProvider` en français (modèle : `OrganiserAvailabilityEditor`).

**Un même écran pour deux publics** (« tu » et « vous ») : un fichier complet, et un petit fichier avec les seules phrases qui changent, posé par-dessus (`availability-form.json` et `availability-form-organiser.json`). Un test vérifie qu'aucun « tu » ne reste.

**Une partie de phrase lue seulement par les lecteurs d'écran** reste dans le même message, dans une balise : `"Début<hidden> de l'horaire {number}, {day}</hidden>"`.

Tests : `src/i18n/testing.tsx` fournit le catalogue à une page serveur (`frenchServer`) et à un composant (`textsIn`).

## La fausse langue

`fr-x-pseudo` affiche chaque texte du catalogue entre crochets. Un texte sans crochets n'est pas dans le catalogue. En local : lancer l'application avec `I18N_PSEUDO=true` et mettre le cookie `locale` à `fr-x-pseudo`.

## La langue d'une page

Dans l'ordre : langue imposée par l'organisation, choix de la personne, langues du navigateur, français. Seul le français est disponible : la langue imposée et le choix visible n'existent pas encore, et les pages non converties restent toujours en français.

## Reste à convertir dans les emails aux bénévoles

- Le message ciblé (`targeted-message.ts`) : l'aperçu d'un modèle de message l'exécute dans le navigateur de l'organisateur, qui recevrait tout le catalogue. Produire d'abord cet aperçu côté serveur.
- Les inscriptions à toutes les dates (`series.ts`, `series-handover.ts`) : à convertir avec « Mes inscriptions », qui a les mêmes phrases (`registration-series-copy.ts`).

## Avant une deuxième langue

- Enregistrer la langue à l'inscription, et écrire au moment de l'envoi les dates des emails et les phrases préparées à la mise en file : délai d'annulation, absence, raison d'un refus, action et heure d'un retrait.
- Charger entièrement la page suivante quand sa langue peut changer : une navigation interne garde l'ancien `lang`.
- Écrire les jours et les heures dans la langue de la page (`src/i18n/format.ts`, `dayLabel`, `datesLabel`) : ils sont encore en français partout.
- Fixer la langue du navigateur dans `playwright.config.ts`.
- Faire relire chaque traduction par une personne de langue maternelle, surtout le consentement aux données.
