# Textes et langues

Les textes de l'application sont dans un catalogue, par langue (#648, #1981). Le français est la référence ; l'anglais (`messages/en/`) couvre les pages et les emails des bénévoles et l'espace d'organisation. Aucun texte affiché n'est écrit dans le code. Le site public a ses pages principales en anglais. L'opérateur publie l'anglais en une fois, pour le site et l'application.

## Où sont les textes

- `messages/fr/<domaine>/<vue>.json` : un fichier par vue, dans un dossier par domaine (`messages/fr/events/event-form.json` se lit `eventForm`). `src/i18n/messages.ts` les rassemble. Une clé inconnue est une erreur TypeScript.
- Domaines des personnes qui s'inscrivent : `public` (événement, association, pied de page), `signup` (formulaire, confirmation, liste d'attente), `personal` (pages du lien personnel), `emails`, et `shared` (textes communs à plusieurs pages et emails ; `shared/common.json` pour les plus courants).
- Domaine du site public : `site` (cadre commun, accueil, demande d'espace). Ses textes longs sont dans `content/`.
- Domaines des écrans d'organisation et d'administration : `account`, `communication`, `events`, `members`, `operator`, `planning`, `registrations`, `settings`, `workspace`.
- Une nouvelle vue s'ajoute à l'index de son domaine (`src/i18n/domains/events.ts`) ; un test trouve un fichier oublié ou une clé écrite deux fois. Ne pas réordonner ni reformater un fichier sans rapport avec le changement : c'est ce qui crée les conflits entre branches. Rien de généré n'entre dans Git.
- `src/i18n/hard-coded-texts.mjs` : ESLint refuse un texte écrit en dur dans tout `src/`, sauf dans les fichiers listés ici avec leur raison : `publicSite` (plus tard), `onPurpose` (pour de bon). Un test échoue si un fichier converti reste dans la liste.
- `src/i18n/ready-made/<langue>/` : les contenus prêts à l'emploi, proposés à l'organisateur qui les change ensuite : modèles de messages, modèles d'événements, exemples de postes et mots qui leur donnent une couleur, convention par défaut. Un fichier par contenu, lu directement, hors du catalogue : ses accolades (`{prénom}`) sont des variables de l'organisateur. On les récrit dans chaque langue, on ne les traduit pas mot à mot. La convention par défaut ne change pas sans décision : son empreinte est la preuve de ce que chaque bénévole a accepté.
- `src/i18n/locales.ts` : la liste des langues (`LANGUAGES`), leur nom, et les pages qui peuvent en avoir plusieurs (`languageArea`). `src/i18n/page-languages.ts` choisit celle d'une page, dans le proxy.

Bibliothèque : `next-intl` pour les pages, `use-intl/core` (la même, sans React) pour les emails. Les deux se mettent à jour ensemble.

## Écrire un texte

- Une phrase entière par clé, avec ses variables : `"Pour <event>{eventTitle}</event> : elle est à toi si tu la prends."`. Ne jamais assembler des morceaux de phrase dans le code.
- **Apostrophe devant une variable ou une balise : la doubler** (`l''{nom}`), sinon la variable s'affiche telle quelle. Un test le vérifie.
- Pluriels : `{count, plural, =0 {aucune place} one {# place} other {# places}}`.
- « tu » pour les bénévoles, « vous » pour les organisateurs : jamais dans le même fichier.
- Dates et heures : `dateText(date, langue, options)` (`src/lib/dates.ts`) écrit la valeur, les mots autour sont dans le catalogue. Le fuseau horaire est obligatoire ; « 1er » est écrit tout seul. Un test refuse une date en français écrite ailleurs.
- Une route qui refuse une demande d'une page convertie renvoie un `code` stable en plus de `error` ; la page affiche son propre texte pour ce code (`src/i18n/refusal.ts`), et la phrase du serveur pour un code inconnu. Si le refus dépend de valeurs (date, heures), la route les envoie dans `details`, sans les mettre en mots (modèle : `src/app/disponibilites/[token]/refusal-text.ts`, qui dans une autre langue remplace la phrase d'un code inconnu par une phrase générale traduite).
- Email : `emailTexts(p)` (`src/lib/notifications/templates/texts.ts`) donne chaque phrase pour les deux versions, texte et HTML, et échappe les valeurs dans le HTML. Une seule clé suffit : `<strong>` ne paraît que dans le HTML, `<quoted>` met des guillemets dans le texte et du gras dans le HTML. Un lien au milieu d'une phrase est une balise passée à part (`tags`), pour le HTML seulement. Ce que l'association a écrit passe par `own`.
- Un libellé partagé avec du code pas encore converti reste dans le catalogue, et l'ancien module l'y lit (modèle : `shift-info.json`, lu par `src/lib/shift-info.ts`).

## Convertir une page ou un email

1. Déplacer ses textes dans le dossier de son domaine (`messages/fr/<domaine>/`), sans changer un mot.
2. Page serveur : `getTranslations`. Composant client : `useTranslations`, avec un `NextIntlClientProvider` qui ne reçoit que les textes de la page.
3. Convertir aussi les parties communes que la page montre (pied de page, avis).
4. Mettre `lang={frenchLang(locale)}` sur les textes écrits par l'association (événement, poste, lieu, convention). Les noms de personnes et d'associations n'en ont pas besoin.
5. Traduire les textes dans les autres langues, et retirer les fichiers de `src/i18n/hard-coded-texts.mjs`.
6. Vérifier en fausse langue : chaque état de la page dans un test Vitest (modèle : `src/i18n/__tests__/email-pages.react.test.tsx`), la vraie page dans un test E2E (`e2e/helpers/pseudo-locale.ts`), un email dans un test Vitest (modèle : `src/i18n/__tests__/registration-emails.test.ts`).

Un composant partagé avec des pages pas encore converties n'appelle pas `useTranslations`, qui y échouerait : il reçoit ses textes, et lit le français du catalogue par défaut (modèles : `orgUnavailableCopy`, le pied de page, `PushSubscribeButton`). Le lien « En savoir plus » (`DocMoreLink`) reçoit son texte entier entre ses balises. Autre solution, pour un grand composant : l'écran pas encore converti l'entoure d'un `NextIntlClientProvider` en français (modèle : `OrganiserAvailabilityEditor`).

**Un même écran pour deux publics** (« tu » et « vous ») : un fichier complet, et un petit fichier avec les seules phrases qui changent, posé par-dessus (`availability-form.json` et `availability-form-organiser.json`). Un test vérifie qu'aucun « tu » ne reste.

**Bénévolat ou activité** : `messages/fr/activity/<domaine>/<vue>.json` contient seulement les phrases qui changent pour un événement de type « Activité » (cours, atelier), un fichier par vue, rassemblées dans l'index du domaine (`planningActivity` dans `src/i18n/domains/planning.ts`). Toutes les autres viennent du catalogue. `messagesFor(langue, type)` donne le tout. Une page prend ses textes avec `eventMessages(type)` (`src/i18n/event-messages.ts`), jamais avec `getMessages()` ; le type vient de l'événement lu par la page, ou de `src/lib/event-kind-server.ts`. Une phrase ajoutée au catalogue avec « bénévole », « poste » ou « mission » demande sa version « Activité » : `src/i18n/__tests__/activity.test.ts` échoue sinon. Un email prend les siens du champ `eventKind` de sa notification : un test (`templates-snapshot.test.ts`) échoue si un email qui a ses propres phrases est préparé sans ce champ. Une réponse du serveur qui a sa version « Activité » passe le type à `frenchAnswers(vue, type)` ; `route-answers.test.ts` échoue si elle l'oublie. **Écrans d'organisation** : une page ou un composant n'a rien à faire : `src/i18n/request.ts` choisit les mots de toute la page d'après l'événement de son adresse (`/admin/events/<id>/…`, `src/lib/admin-event-kind.ts`). Seules les pages de cette adresse, et le « Jour J » d'un compte accueil, ont ces mots ; la page des responsables lit le type de son lien, et un email d'organisation le reçoit avec son envoi (`eventKind`) ; un document (feuille, badge, PDF, fichier pour tableur) le reçoit de sa route (`textsByKind`, `src/i18n/texts-by-kind.ts`), et `activity-documents.test.ts` relit chaque document d'une activité ; `activity.test.ts` vérifie les domaines `events`, `planning`, `registrations` et `communication`. L'aperçu d'un lien partagé et la page de l'association ne sont pas encore dans le catalogue : leurs phrases sont dans `src/lib/registrant-word.ts`.

**Une partie de phrase lue seulement par les lecteurs d'écran** reste dans le même message, dans une balise : `"Début<hidden> de l'horaire {number}, {day}</hidden>"`.

Tests : `src/i18n/testing.tsx` fournit le catalogue à une page serveur (`frenchServer`) et à un composant (`textsIn`).

## Ce qu'une route répond

Une phrase qu'une route de la partie bénévole renvoie sans valeur à y mettre (refus, « Demande enregistrée… ») est dans `replies.json`, écrite une seule fois. La route répond avec `refused("notFound")`, `refusedResponse("notFound", 404)` ou `accepted("linkSent")` (`src/lib/route-replies.ts`) : la phrase, dans la langue de la requête, dans `error` ou `message`, et son code dans `reply`. La page affiche la sienne avec `replyText(data, t)` (`src/i18n/reply.ts`) ; pour un code qu'elle ne connaît pas, elle montre la phrase du serveur.

Un refus qui dépend de valeurs, ou que la page explique avec ses propres mots, garde son code et ses données (`refusal`, `code`, `reason`). Les routes des confirmations par email et de l'inscription gardent leur phrase française pour une page ouverte avant un déploiement : leurs pages disent la leur d'après `code` ou `refusal`. Les fichiers de calendrier (`calendar.ics`) répondent en français, à l'application de calendrier.

## La fausse langue

`fr-x-pseudo` affiche chaque texte du catalogue entre crochets. Un texte sans crochets n'est pas dans le catalogue. En local : lancer l'application avec `I18N_PSEUDO=true` et mettre le cookie `locale` à `fr-x-pseudo`.

## La langue d'une page

Sur une page de bénévole, dans l'ordre : le choix de la personne (cookie `locale`), la langue de l'adresse (`?lang=en`), celle connue de la personne derrière un lien personnel (`src/lib/link-language.ts`), celle de l'événement (`Event.language`), celle par défaut de l'association (`Organization.defaultLanguage`), le français. Jamais le navigateur : un événement a lieu dans une langue, et son adresse s'ouvre dans celle-là tant que rien de ce qui précède n'en dit une autre. Dans l'espace d'organisation : la langue du compte, le choix fait sur cet appareil, le navigateur, la langue par défaut. Le proxy lit ces réglages dans une liste gardée en mémoire (`src/i18n/offered-languages.ts`), relue chaque minute. Le choix d'un bénévole est gardé dans le cookie `locale`. Celui d'un organisateur est dans son compte (« Mon compte », « Langue ») : ses écrans suivent le compte, puis ce cookie (le lien de la page de connexion l'écrit), puis le navigateur. Revenir à « Automatique » efface le cookie. Le proxy lit la langue du compte dans la session ; si le compte a changé depuis, la page renouvelle la session et revient dans la bonne langue (`LanguageCatchUp`). Sans session et sur l'adresse du service (connexion, invitation, nouveau mot de passe), l'association n'est pas connue : la langue du navigateur compte dès qu'une association la propose. Un formulaire dont l'adresse ne nomme pas d'événement envoie la langue de sa page (`pageLanguageHeader()`), sinon la réponse et l'email pourraient partir dans une autre. Le site public suit son adresse : voir « Le site public en anglais ».

## Un texte par langue dans le code

Un mot ou un fichier choisi dans le code s'écrit une fois par langue : `readerTexts({ fr: "au", en: "to" })`, ou une constante de type `InEachLanguage<…>`. Une langue ajoutée à la liste sans ce texte est une erreur TypeScript. `isFrench()` ne choisit jamais un mot : elle sert aux habitudes du français seul (« 9h30 », « 1er », l'espace avant « : ») et au site public, qui existe en français et en anglais. Toute autre langue y lit l'anglais (`siteLanguage()`).

## Règles de quelques vues

- Un module qui choisit une phrase reçoit les textes en premier (`t`) ou rend une clé : le composant les lui donne. Un module du serveur lit les siens avec `serverTexts` (fichiers `*-answer.ts`).
- Un refus est un code et ses valeurs. `validateSignup` et `checkAnswers` rendent un code, `src/lib/signup-error-texts.ts` choisit la phrase. `refused(409, { code: "shiftFull", shift })` (`src/lib/signup-refusal-answer.ts`) y joint la phrase du serveur.
- Un code lu dans la base (« shift.created ») trouve son texte avec `textForCode(t, groupe, code)` (`src/lib/text-for-code.ts`), qui ne rend rien pour un code inconnu : l'écran montre alors le code. Un test échoue si une action enregistrée n'a pas sa phrase.
- Une phrase qui cite un bouton (« Frise », « Voir qui est inscrit ») reçoit son libellé en variable. Le mot affiché sur un créneau (« Complet ») et le nom lu par les lecteurs d'écran viennent de la même clé (`word.*`).
- L'aperçu de l'organisateur a ses textes dans un fichier à part (`events/event-preview.json`), jamais donnés à la page des bénévoles.
- Un texte trop long nomme son champ par une clé : `cappedText(EVENT_TITLE_MAX, "title")`, dit par `commonAnswers.tooLong.title`.
- « Mes limites » (`my-page.json`, `limits.problem`) : reprendre les termes de `limits.field`, et garder « moins stricte », jamais « plus haute » ou « plus basse » (pour une pause ou un repos, la limite la plus stricte est la plus longue).
- Rythme d'une activité régulière (`rhythm.json`) : pour une langue où les mots autour du jour s'accordent avec lui (italien « il lunedì », « la domenica »), passer aussi le numéro du jour à la phrase.
- Google Agenda : les libellés cités dans les consignes sont ceux que Google traduit.

## Les écrans d'organisation et du super admin

Une page donne au navigateur les seules vues que ses composants lisent : `<ViewTexts views={["eventForm"]}>` (`src/i18n/ViewTexts.tsx`), autour de ce qu'elle affiche. Les vues communes (`SHARED_ORGANISER_VIEWS`) sont toujours données. `src/i18n/__tests__/organiser-views.test.ts` suit les imports de chaque page et échoue pour une vue oubliée ou inutile.

Les écrans du super admin (`messages/fr/operator/`) restent en français, et le super admin voit aussi en français l'espace d'une organisation.

Un événement de type « Activité » a ses mots sur toutes ses pages et dans ses documents ; les écrans communs à tous les événements gardent ceux du bénévolat.

## Emails aux bénévoles

Tous leurs modèles sont dans le catalogue. Le message ciblé (`targeted-message.ts`) l'était en dernier : l'aperçu d'un modèle de message l'exécutait dans le navigateur de l'organisateur, qui aurait reçu tout le catalogue. La page « Modèles de messages » prépare maintenant ces aperçus côté serveur (`renderLibraryPreviews`).

Un email part dans la langue de la personne qui le reçoit : `render()` l'écrit, quelle que soit la langue de la page qui l'a demandé. Celui qui met l'email en file ne connaît pas cette langue : il donne les dates et les phrases à écrire avec `spoken({ date: ["day", date] })` (`src/lib/notifications/spoken-fields.ts`), jamais déjà mises en mots.

Exception voulue : un message que l'organisateur écrit (« Écrire aux bénévoles », « Chercher des bénévoles ») garde ses mots, et la liste de créneaux ajoutée par l'application suit la langue de chaque destinataire.

## Écrire dans la langue de la personne

- `currentLocale()` (`src/i18n/current.ts`) donne la langue de la page dans le navigateur, celle de la requête ou de l'email sur le serveur, le français en dehors (tâche planifiée).
- **Jamais de texte lu au chargement d'un module** : il garderait la langue de ce moment pour tout le monde. Écrire une fonction (`emergencyNote()`), ou lire le texte dans le composant. `src/i18n/__tests__/texts-at-load.test.ts` échoue sinon.
- `serverTexts(vue)` répond dans la langue de la requête. `frenchTexts(vue)` répond toujours en français : ce qui est écrit pour l'opérateur, et **toute phrase enregistrée en base** (journal, historique des messages, motif d'un rappel). Ce que le connecteur des assistants dit est en français aussi.
- Heures : `clockText` (« 9h30 », « 09:30 »). Ponctuation entre deux valeurs : `colon()`, `semicolon()`. Un nom de jour au milieu d'une phrase : `insideSentence()`.
- `lang="fr"` seulement sur ce que l'association a écrit. Une date, ou une phrase du serveur, est déjà dans la langue de la page.

## Les adresses d'une page d'association

Une seule route sert toutes les langues ; l'adresse nue est celle de la langue de l'événement, l'autre porte `?lang=`. `pageAddresses()` (`src/lib/language-addresses.ts`) donne à la page son `canonical` et ses `hreflang` ; une page tenue hors des moteurs de recherche n'a pas de `hreflang`. Ouverte par `?lang=`, la langue reste jusqu'à la fermeture du navigateur ; un choix fait avec le bouton passe avant.

## Le site public en anglais

Chaque page a une adresse par langue : `/tarifs` et `/en/pricing`. L'adresse décide de la langue, jamais le navigateur ni un choix gardé ; personne n'est redirigé. Les adresses françaises ne changent pas.

- `src/i18n/site-paths.ts` : les paires d'adresses. Une page absente de la liste n'existe qu'en français ; un lien vers elle depuis une page en anglais porte « (in French) ».
- `src/i18n/guide-paths.ts` : les guides traduits, nom français et nom anglais, et les sections que l'application cite. Le serveur et le navigateur lisent cette liste.
- `content/en/pages.json` : titre, résumé et métadonnées de chaque page en anglais. `content/en/pages/` et `content/en/legal/` : leurs textes longs, un fichier par source française. **Modifier une page française traduite, c'est modifier aussi son fichier anglais** : `src/i18n/__tests__/english-site.test.ts` compare les sections, les liens, les durées de conservation et les dates des pages légales, pas le sens des phrases.
- `content/en/guide/` : un fichier par guide traduit, avec son résumé (et au besoin `meta_title`) ; son public, son thème, son ordre et ses « Voir aussi » viennent du guide français. Tous les guides existent en anglais ; `content/en/guide-titles.json` est donc vide. Un nouveau guide pas encore traduit y a son titre anglais, listé avec « (in French) ». **Modifier un guide traduit, c'est modifier aussi son fichier anglais** : `src/i18n/__tests__/english-guides.test.ts` compare les sections, les captures et les liens, pas le sens.
- `public/doc-img/en/` : les mêmes captures que `public/doc-img/`, en anglais, avec les mêmes noms de fichier. Elles viennent du même événement de démonstration, dont les textes anglais sont dans `scripts/demo-texts.ts` (`DEMO_LANG=en`, procédure en tête de `scripts/screenshots.mjs`). Un texte ajouté aux `scripts/seed-demo*.ts` y a sa traduction, sinon le remplissage en anglais s'arrête.
- Traduire un guide : écrire son fichier, l'ajouter à `guide-paths.ts`, retirer son titre de `guide-titles.json`, puis corriger les liens que les tests signalent.
- Les vidéos restent filmées et parlées en français ; leurs pages anglaises (`/en/videos`, `/en/videos/<ID>`) ont des sous-titres et une transcription en anglais, où les boutons portent leur nom anglais, et une phrase au-dessus du lecteur le dit. `videos/en/<slug>.json` tient le titre, la description, les étapes, les points à retenir et le texte de chaque segment avec son temps ; `videos/en/tags.json` les étiquettes (`src/lib/video-languages.ts`). L'application écrit le fichier de sous-titres elle-même (`/en/videos/<ID>/captions.vtt`, `src/lib/video-captions.ts` : deux lignes de 42 caractères, sept secondes au plus). Une narration refaite oblige à relire son texte anglais, puis à recopier la révision du catalogue dans ce fichier : `src/i18n/__tests__/english-videos.test.ts` échoue sinon. Un guide anglais montre les mêmes vidéos que le français, aux mêmes endroits.
- `src/app/en/` : les routes, qui reprennent les pages françaises. Une page écrit ses liens avec l'adresse française et `localHref()` ; `SiteLink` recharge la page entière quand la langue peut changer, sinon `<html lang>` resterait celui de la page quittée.
- Le formulaire du site envoie `?lang=en` à sa route, qui n'a qu'une adresse ; aucune autre route ne lit ce paramètre.
- Publication : **Super admin → Fonctions bêta**, « Publier l'anglais » (`PlatformSetting`, clé `site.english`), pour le site et l'application. Une autre langue a son propre bouton (clé `language.<code>`) et n'ouvre que l'application. Avant : `/en` répond 404 à tous sauf au super admin connecté, sans lien « English », sans `hreflang` ni entrée dans le sitemap, et les pages des associations restent en français. Un autre serveur l'apprend en une minute au plus.
- Sur les pages légales, le texte français fait foi et la page anglaise le dit.

## Ajouter une langue

1. `src/i18n/locales.ts` : son code dans `LANGUAGES` et son nom dans `LANGUAGE_NAMES`. TypeScript montre alors chaque texte qui manque dans le code. Ajouter aussi sa route `src/app/my/manifest.<langue>.webmanifest/`.
2. `messages/<langue>/`, clé pour clé, avec les index `src/i18n/domains/<langue>/`, et `src/i18n/ready-made/<langue>/` (convention par défaut, modèles de messages et d'événements, exemples de postes). La convention traduite est une convention à part entière : chaque personne accepte le texte qu'elle a lu, et l'empreinte de chaque langue est reconnue.
3. `src/i18n/__tests__/catalogue.test.ts` vérifie déjà chaque langue : mêmes clés, mêmes variables, aucune phrase copiée d'une autre langue. Y ajouter les signes d'un mot français resté (`LEFT_OVER`).
4. Les formes propres à la langue dans `clock.ts` et `current.ts`.
5. Faire relire par une personne de langue maternelle, surtout le consentement aux données, avant de publier la langue.

Une fois la langue publiée, chaque association l'a, sans réglage. Une page intégrée dans un autre site n'a pas de bouton de langue : le navigateur n'y garde pas le choix.
