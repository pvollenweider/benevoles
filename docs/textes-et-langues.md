# Textes et langues

L'application est en français seulement. Ses textes passent peu à peu dans un catalogue, zone par zone, pour accepter plus tard d'autres langues et d'autres types d'événements (#648). Ordre : pages et emails des bénévoles, écrans d'organisation, puis pages publiques.

## Où sont les textes

- `messages/fr/<zone>.json` : les textes, un fichier par zone. `src/i18n/messages.ts` les rassemble. Une clé inconnue est une erreur TypeScript. `common.json` tient les textes partagés par plusieurs pages.
- Écrans d'organisation : un fichier par vue, dans un dossier par domaine (`messages/fr/events/event-form.json` se lit `eventForm`). Une nouvelle vue s'ajoute à l'index de son domaine (`src/i18n/domains/events.ts`) ; un test trouve un fichier oublié ou une clé écrite deux fois. Ne pas réordonner ni reformater un fichier sans rapport avec le changement : c'est ce qui crée les conflits entre branches. Rien de généré n'entre dans Git.
- `src/i18n/converted.mjs` : les fichiers déjà convertis. ESLint y refuse un texte écrit en dur.
- `src/i18n/locales.ts` : la langue d'une page et la liste des pages converties (`TRANSLATED_PATHS`).

Bibliothèque : `next-intl` pour les pages, `use-intl/core` (la même, sans React) pour les emails. Les deux se mettent à jour ensemble.

## Écrire un texte

- Une phrase entière par clé, avec ses variables : `"Pour <event>{eventTitle}</event> : elle est à toi si tu la prends."`. Ne jamais assembler des morceaux de phrase dans le code.
- **Apostrophe devant une variable ou une balise : la doubler** (`l''{nom}`), sinon la variable s'affiche telle quelle. Un test le vérifie.
- Pluriels : `{count, plural, =0 {aucune place} one {# place} other {# places}}`.
- « tu » pour les bénévoles, « vous » pour les organisateurs : jamais dans le même fichier.
- Dates et heures : `dateText(date, langue, options)` (`src/lib/dates.ts`) écrit la valeur, les mots autour sont dans le catalogue. Le fuseau horaire est obligatoire ; « 1er » est écrit tout seul. Un test refuse une date en français écrite ailleurs.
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

**Bénévolat ou activité** : `messages/fr/activity.json` contient seulement les phrases qui changent pour un événement de type « Activité » (cours, atelier), rangées par zone comme dans `src/i18n/messages.ts`. Toutes les autres viennent du catalogue. `messagesFor(langue, type)` donne le tout. Une page prend ses textes avec `eventMessages(type)` (`src/i18n/event-messages.ts`), jamais avec `getMessages()` ; le type vient de l'événement lu par la page, ou de `src/lib/event-kind-server.ts`. Une phrase ajoutée au catalogue avec « bénévole », « poste » ou « mission » demande sa version « Activité » : `src/i18n/__tests__/activity.test.ts` échoue sinon. Un email prend les siens du champ `eventKind` de sa notification : un test (`templates-snapshot.test.ts`) échoue si un email qui a ses propres phrases est préparé sans ce champ. Une réponse du serveur qui a sa version « Activité » passe le type à `frenchAnswers(vue, type)`. L'aperçu d'un lien partagé et la page de l'association ne sont pas encore dans le catalogue : leurs phrases sont dans `src/lib/registrant-word.ts`.

**Une partie de phrase lue seulement par les lecteurs d'écran** reste dans le même message, dans une balise : `"Début<hidden> de l'horaire {number}, {day}</hidden>"`.

Tests : `src/i18n/testing.tsx` fournit le catalogue à une page serveur (`frenchServer`) et à un composant (`textsIn`).

## Ce qu'une route répond

Une phrase qu'une route de la partie bénévole renvoie sans valeur à y mettre (refus, « Demande enregistrée… ») est dans `replies.json`, écrite une seule fois. La route répond avec `refused("notFound")`, `refusedResponse("notFound", 404)` ou `accepted("linkSent")` (`src/lib/route-replies.ts`) : la phrase française dans `error` ou `message`, et son code dans `reply`. La page affiche la sienne avec `replyText(data, t)` (`src/i18n/reply.ts`) ; pour un code qu'elle ne connaît pas, elle montre la phrase du serveur, marquée `lang="fr"`.

Un refus qui dépend de valeurs, ou que la page explique avec ses propres mots, garde son code et ses données (`refusal`, `code`, `reason`). Les routes des confirmations par email et de l'inscription gardent leur phrase française pour une page ouverte avant un déploiement : leurs pages disent la leur d'après `code` ou `refusal`. Les fichiers de calendrier (`calendar.ics`) répondent en français, à l'application de calendrier.

## La fausse langue

`fr-x-pseudo` affiche chaque texte du catalogue entre crochets. Un texte sans crochets n'est pas dans le catalogue. En local : lancer l'application avec `I18N_PSEUDO=true` et mettre le cookie `locale` à `fr-x-pseudo`.

## La langue d'une page

Dans l'ordre : langue imposée par l'organisation, choix de la personne, langues du navigateur, français. Seul le français est disponible : la langue imposée et le choix visible n'existent pas encore, et les pages non converties restent toujours en français.

## La page d'événement, en cours

Convertie par parties ; son chemin ne rejoint `TRANSLATED_PATHS` qu'avec la dernière, pour ne jamais mélanger deux langues.

- Fait : la frise, la liste, le choix du mois, les créneaux choisis (`event-schedule.json`). La page et l'aperçu de l'organisateur donnent ces textes.
- Fait : l'en-tête et les messages autour du programme (`event-page.json`, choisis dans `src/lib/event-page-texts.ts`).
- Fait : le formulaire et son récapitulatif (`signup-form.json`, choisis dans `src/lib/signup-form-texts.ts`), les questions de l'événement et la visibilité (`signup-fields.json`, que « Mes inscriptions » et `/passation` reçoivent aussi par leur `layout.tsx`).
- Fait : les messages d'erreur que la page écrit elle-même (`signup-errors.json`). `validateSignup` et `checkAnswers` rendent un code et ses valeurs, `src/lib/signup-error-texts.ts` choisit la phrase.
- Fait : les refus du serveur. À côté de sa phrase française (`error`), la réponse porte `refusal` : un code et ses valeurs (`src/lib/signup-refusal.ts`), jamais plus que ce que dit la phrase. La page choisit son texte ; pour un code qu'elle ne connaît pas, elle montre la phrase, marquée `lang="fr"`.
- Fait : « Je ne suis pas disponible pour cet événement » et le message d'une page qui n'a pas démarré (`event-page.json`, `decline` et `notStarted`). La page « Créer un espace » garde le sien, en « vous », dans `src/lib/hydration-notice.ts`.
- Fait : les refus de la protection contre la surcharge (`workload.json`), à l'inscription, à la prise d'une place proposée et dans « Mes limites ». Les données envoyées (`src/lib/workload-refusal.ts`) ne nomment ni les créneaux ni une heure absente de la phrase.
- Fait : les erreurs sous les champs de « Mes limites » (`my-page.json`, `src/lib/personal-limit-texts.ts`). Si une raison est inconnue, toutes les erreurs restent les phrases du serveur, marquées en français.
- Fait : un champ que le serveur ne peut pas lire (« lea@exemple », que le navigateur accepte) est nommé par la page (`refusal.invalid`), jamais par son nom technique.
- Reste : le texte de la convention. Il est comparé à celui de chaque organisation et sert à retrouver ce que chaque personne a accepté : une traduction est une nouvelle convention, à relire et à faire accepter.
- L'aperçu de l'organisateur (« vous ») a ses textes dans un fichier à part (`events/event-preview.json`), jamais donnés à la page des bénévoles.
- Les raisons d'inscriptions fermées sont aussi dans `closedMessage` (`src/lib/registration-window.ts`), pour le refus de l'API : un test vérifie que les deux disent la même chose.
- Une phrase qui cite un bouton (« Frise », « Voir qui est inscrit », « Réservé ») reçoit son libellé en variable : une traduction ne peut pas les séparer.
- Le mot affiché sur un créneau (« Complet », « Réservé ») et le nom lu par les lecteurs d'écran viennent de la même clé (`word.*`) : une traduction ne peut pas les séparer.
- Dans un test, `render` de `src/i18n/testing-render.tsx` met le catalogue français autour du composant.

## « Mes inscriptions », en cours

Deux pages : `/my/[token]` (un événement) et `/mes-inscriptions/[token]` (toutes les inscriptions). Converties par parties, comme la page d'événement.

- Fait : l'annulation d'un créneau (`withdrawal.json`, choisie dans `src/lib/withdraw-texts.ts`), commune aux deux pages et à la page d'événement. Une phrase par situation de l'inscription et par page, jamais assemblée. Trop tard pour annuler : la page dit son texte pour la raison (`reason`) que le serveur renvoie ; un test vérifie que c'est la même phrase.
- Fait : les activités régulières (`series.json`, choisies dans `src/lib/series-texts.ts`) : la carte, l'inscription à toutes les dates, l'arrêt, les rappels, la proposition à une autre personne ; la case « Venir chaque mardi » du formulaire est dans `signup-form.json`. Le panneau (`SeriesPanel`) reçoit tous ses textes, car l'écran de l'organisateur l'utilise avec les siens. Leurs emails sont dans `series-emails.json`, y compris celui qui demande à l'organisateur de valider une passation ; ils prennent les raisons d'un refus et l'action d'arrêt dans `series.json`.
- Fait : la page `/mes-inscriptions/[token]` elle-même et son lien qui ne fonctionne plus (`org-page.json`). L'état d'une inscription, la portée du lien et la réponse au renouvellement y sont aussi : le serveur n'envoie plus que les données. Les refus viennent de `replies.json`.
- Fait : « Tes absences » (`absence.json`, choisie dans `src/lib/absence-texts.ts`). L'écran de l'organisateur et le serveur gardent leurs phrases ; un test vérifie qu'elles disent la même chose. Le rappel d'une absence, sur la page de confirmation et dans les emails d'inscription, est dans `signup-absence.json` (`src/lib/signup-absence-texts.ts`) : le serveur n'envoie que les jours, et l'email écrit la phrase au moment de l'envoi.
- Fait : la carte « Mon calendrier » (`calendar.json`), commune aux deux pages. Les libellés de Google Agenda cités dans ses consignes (« Autres agendas », « À partir de l'URL ») sont à reprendre tels que Google les traduit.
- Fait : la demande de lien perdu, commune à la page d'événement, et la page « Ce lien ne fonctionne pas » (`link-request.json`). La page dit elle-même qu'une demande est acceptée ; un test vérifie que c'est la phrase du serveur. Ses refus et la raison d'un lien refusé viennent de `replies.json`.
- Fait : « Mes réponses » (`my-answers.json`). Les réponses refusées portent `refusal`, comme à l'inscription ; `/my/[token]` ne reçoit que la partie `answer` de `signup-errors.json`.
- Fait : « Pauses et charge » (`my-workload.json`) et « Dépanner l'équipe » (`replacement-pool.json`). Les constats de « Pauses et charge » et du récapitulatif d'inscription sont dans `workload.json` (`src/lib/workload-texts.ts`) : le serveur n'envoie que les données. Les écrans des organisateurs gardent leurs phrases dans le code : un test vérifie que ce sont les mêmes.
- Fait : « Avant ta mission » (`mission-brief.json`) et les infos pratiques d'un créneau, communes à la page d'événement (`shift-info.json`, déjà lu par les emails) : lieu, carte, contact, consigne, repas, numéros d'urgence.
- Fait : « Les mots de l'équipe » (`team-notes.json`). La route nomme ses refus par un code (`empty`, `too_long`, `closed`, `gone`) ; pour un autre, la carte montre la phrase du serveur, marquée `lang="fr"`.
- Fait : « Qui est inscrit » (`shift-roster.json`). La route nomme ses refus par un code (`closed`, `minor`). Les textes de l'organisateur et la mémoire des anciens consentements restent dans `shift-roster-text.ts`.
- Fait : « Échanger un créneau » (`shift-swaps.json`). Les raisons d'un échange impossible ou refusé y sont aussi (`reason`, choisies dans `src/lib/shift-swap-reasons.ts`) : les emails et l'écran des organisateurs lisent les mêmes, en français (`src/lib/shift-swap-refusal.ts`).
- Fait : « Ton lien personnel », « Retrouver toutes mes inscriptions » et « Mes disponibilités » (`my-page.json`). Les réponses neutres des routes viennent de `replies.json`.
- Fait : les tâches des créneaux et « Mes limites » (`my-page.json`). Leurs composants sont partagés avec les organisateurs, dont les textes sont dans leurs propres vues.
- Fait : les phrases de la page `/my/[token]` elle-même, son titre d'onglet et son nom sur l'écran d'accueil (`my-page.json`), et ce que les deux pages disent d'une place (`registration-state.json`, choisi dans `src/lib/registration-state-texts.ts`) : position en liste d'attente, délai pour accepter, heures hors bénévolat. Les deux pages donnent aussi leurs textes au pied de page et à « Espace indisponible » ; `/my/[token]` donne les siens au bouton des rappels et le nom « l'équipe » aux cartes.
- Fait : la page « Proposition de reprise » d'une passation, `/passation/[token]` (`handover.json`, choisie dans `src/lib/series-handover-page.ts`). Le serveur nomme chaque champ à corriger par un code. Reste : son chemin dans `TRANSLATED_PATHS`, avec les dates.
- Fait : le rythme d'une activité régulière (« chaque mardi », « le 1er samedi du mois »), dans `rhythm.json` (`src/lib/rhythm-texts.ts`, `useRhythm`), pour les pages et les emails, et « Hors bénévolat » sur ses dates. Les écrans des organisateurs lisent encore `describeWeekdays` : un test vérifie que les mots sont les mêmes. Reste : les dates, encore en français partout.

## Les écrans d'organisation et du super admin

Une page donne au navigateur les seules vues que ses composants lisent : `<ViewTexts views={["eventForm"]}>` (`src/i18n/ViewTexts.tsx`), autour de ce qu'elle affiche. Les vues communes (`SHARED_ORGANISER_VIEWS`) sont toujours données. `src/i18n/__tests__/organiser-views.test.ts` suit les imports de chaque page et échoue pour une vue oubliée ou inutile.

- Fait : le tableau de bord, la liste des événements, la création, l'accueil d'un événement et ses jalons, ses paramètres, la duplication, la vérification avant publication, l'en-tête et ses onglets.
- Fait aussi : le planning (créneaux en frise et en liste, séries, permanences récurrentes, postes, secteurs, lieux des missions), « Où manque-t-il du monde ? », les responsables et le partage d'un créneau.
- Fait aussi : les inscriptions, le jour J, les messages, les invitations, les pages d'information, les disponibilités, les affectations, les membres, les paramètres, le compte, la connexion, et tout l'espace super admin (`messages/fr/operator/`).
- Les pièces communes (confirmations, fenêtres, lien d'aide) lisent `organiser-common.json` et `admin-shell.json`. `DialogShell` sert aussi aux pages des bénévoles : chaque appel lui donne le nom de son bouton de fermeture.
- Fait aussi : les récapitulatifs des confirmations (`src/lib/action-recap.ts`, effacement d'un membre, type d'événement, nouvelle répartition), dans un fichier `…-confirmations.json` par domaine. Chaque fonction reçoit les textes en premier (`t`), le composant les lui donne.
- Fait aussi : les étapes d'un événement (`event-steps.json`), la vérification avant publication (`event-review.json`), « À traiter » (`attention.json`), les phrases de l'accueil d'un événement et le résumé d'une duplication. Un module qui choisit une phrase sans la composer rend sa clé (modèle : `src/lib/event-lifecycle.ts`), le composant l'écrit.
- Fait aussi : les phrases des journaux (`event-log-entries.json`, `operator-journal.json`). Un code lu dans la base (« shift.created ») trouve son texte avec `textForCode(t, groupe, code)` (`src/lib/text-for-code.ts`), qui ne rend rien pour un code inconnu : l'écran montre alors le code. Un test échoue si une action enregistrée n'a pas sa phrase.
- Fait aussi : les phrases des membres et des invitations (`member-absences.json`, `member-facts.json`, `member-record.json`). `member-facts` n'est lu que par le serveur : il n'est pas envoyé au navigateur.
- Fait aussi : les réglages de la protection des pauses et de la charge. Le contrôle des valeurs (`workload-policy.ts`) rend la clé et les valeurs de chaque problème ; la page écrit la phrase (`workload-policy-texts.ts`), et la route y joint la phrase française pour une page chargée avant un déploiement (`workload-policy-answer.ts`).
- Fait aussi : « Jour J » (`day-of*.ts`), les séries et leurs passations côté organisateur, l'annonce d'un pointage groupé, celles des réglages d'un poste, les mots entre équipes. Le refus d'un mot est dit par son code ; la phrase française l'accompagne (`team-notes-answer.ts`).
- Fait aussi : les phrases de « Proposition d'affectations » (`proposal-explanations.ts`, `proposal-view.ts`). Le rapport enregistré ne contient que des codes et des nombres. Restent les refus du serveur (`proposal-config.ts`, `proposal-preflight.ts`).
- Fait aussi : les disponibilités (`availability-assist.ts`, `event-availability-text.ts`), l'ajout sur un créneau complet ou fermé (`shift-override.ts`), « Appliquer au poste » (`poste-apply.ts`) et les champs d'un créneau (`shift-editor-form.ts`). Ce que le serveur répond lui-même reste en français : `availability-answer.ts`, `shift-override-answer.ts`.
- Fait aussi : les questions aux bénévoles (`question-*.ts`), les options « Qui est inscrit », échanges et appels aux remplaçants, les fonctions bêta (vue `betaFeatures`). Un refus de question est un code (`QuestionRefusal`) ; `question-answer.ts` en donne la phrase française pour l'API, le CSV, les feuilles à imprimer et les assistants.
- Fait aussi : le suivi des emails (vue `emailLog`), les envois groupés (`sendBatches`), les rappels (`automatic-reminders.ts`, `reminder-rules.ts`), les messages ciblés et programmés (vue `targetedMessage`), « Chercher des bénévoles » (`open-shifts.ts`), les plafonds, les emails d'administration et la santé du service. Ce que le serveur répond, enregistre ou envoie lui-même reste en français : `email-log-answer.ts`, `reminders-answer.ts`, `reminder-rules-log.ts`, `targeted-message-answer.ts`, `open-shifts-answer.ts`, `health-answer.ts`.
- Fait aussi : les places et les minimums (vue `staffingState`, `staffing-text.ts`), les refus d'un créneau (`shift-problems.ts` donne un code, `shift-problem-text.ts` la phrase), les secteurs et leur filtre, les séries et les créneaux répétés, l'ordre des postes et des pages, les jalons, la liste des inscriptions (`registration-sentences.ts`, `manual-add-text.ts`), la frise (`timeline-bar.ts`) et la page du responsable (vue `leaderPage`). Le serveur répond en français avec `shift-problem-answer.ts`, `staffing-answer.ts` et `sectors-answer.ts`.
- Fait aussi : les documents que le serveur écrit lui-même, en français par leur module `*-answer.ts` : les feuilles (vue `printSheets`), les badges (`printBadges`), l'export complet (`eventExport`), la semaine et les présences en tableur (`weekGrid`, `attendanceExport`), l'agenda de l'équipe (`teamCalendarFeed`). Le délai d'annulation des emails est dans `cancel-deadline-text.ts` ; les tâches d'un poste et les lieux donnent un code de refus.
- Fait aussi : les heures et les moments en mots (vue `common`, `spoken-time.ts`, `deadlineMoment`) et le rythme d'une série (vue `rhythm`, `rhythm-texts.ts`). Le serveur les écrit en français avec `spoken-time-answer.ts` et `rhythm-answer.ts`.
- Fait aussi : la barre de navigation (vue `adminNavigation`) et les phrases des modules de l'opérateur (`operator-load.ts`, `operator-activity.ts`, `org-inactivity.ts`, `auto-approval.ts`…). Les alertes et les refus restent en français par `org-inactivity-answer.ts`, `operator-stats-answer.ts` et `auto-approval-answer.ts`. Les réponses à « Comment avez-vous connu… » viendront avec les pages publiques, qui les affichent aussi.
- Fait aussi : les onglets de l'événement (`event-nav.ts`), les premiers pas, l'enregistrement automatique, les échecs d'une action (vue `requestErrors`, lue par `use-submit.ts` et `form-errors.ts`), les mots de passe, le logo, le bilan, les exports des membres (vue `membersExport`) et les variables des modèles de messages (vue `messageVariables`). Le nom français d'une catégorie de modèle reste sa valeur en base : `categoryName()` donne le nom à afficher. Les refus et les fichiers du serveur restent en français par leurs modules `*-answer.ts`.
- Fait aussi : les emails aux organisateurs (vue `organiserEmails`), aux responsables de secteur (`leaderEmails`), au titulaire d'un compte (`accountEmails`) et à l'opérateur (`operatorEmails`). Ils lisent le catalogue par `emailTexts(p).of(vue)`, comme ceux des bénévoles ; ce que plusieurs emails disent de la même façon est dans `templates/organiser-words.ts`. Une balise `<named>` donne un nom entre guillemets dans la version texte et en gras dans la version HTML. Restent préparées avant l'envoi : les dates, et la phrase sur les refus passés d'une adresse (`refusalsText`).
- Fait aussi : ce que le serveur répond sur les brouillons d'affectations (vue `draftAnswers`), les propositions (`proposalAnswers`), les disponibilités (`availabilityAnswers`) et la charge (`workloadAnswers`), en français par leurs modules `*-answer.ts`. La charge d'une personne n'a qu'un jeu de phrases, la vue `workload` : `workloadFactText(…, "organiser")` parle de la personne à un organisateur, sans ce mot il lui parle à elle. Un refus d'horaires est un code avec ses valeurs, dit par `checkRefusalText` : à la personne avec la vue `availability`, à l'organisateur avec `availabilityAnswers`, qui a les mêmes clés. Restent en français dans le code : le résumé d'une politique écrit au journal (`policySummary`) et les « Non trouvé » des routes.
- Fait aussi : les réponses des routes aux organisateurs et à l'opérateur. Une route écrit `const say = frenchAnswers("eventAnswers")` (`src/i18n/answers.ts`), puis `say("archiveFirst")` ; il y a une vue de réponses par domaine (`eventAnswers`, `planningAnswers`, `registrationAnswers`, `messageAnswers`, `memberAnswers`, `settingsAnswers`, `accountAnswers`, `operatorAnswers`), et `commonAnswers` pour ce que plusieurs domaines répondent. `frenchAnswers` porte tout le catalogue : jamais dans un module que le navigateur charge.
- Fait aussi : ce que les modules du serveur (`src/lib`) répondent aux organisateurs, avec les mêmes vues. Un texte trop long nomme son champ par une clé : `cappedText(EVENT_TITLE_MAX, "title")`, dit par `commonAnswers.tooLong.title`. L'enregistrement automatique reconnaît encore ce refus à la fin de sa phrase française (`TOO_LONG_MESSAGE`) : à remplacer par un code avant une deuxième langue. Restent en français dans le code : ce qui est écrit dans les journaux et les raisons enregistrées avec un rappel ou un travail de nuit.
- Fait aussi : ce que le serveur répond aux personnes qui s'inscrivent. Un refus d'inscription est un code et ses valeurs ; `refused(409, { code: "shiftFull", shift })` (`src/lib/signup-refusal-answer.ts`) y joint la phrase, écrite par la fonction de la page (`refusalSentences`). Les phrases que seul le serveur dit sont dans `messages/fr/volunteer-answers.json`.
- Fait aussi : les règles dites aux organisateurs (questions et conditions, secteurs, liens de groupe, fiches de membre, dates refusées). Un module chargé par le navigateur garde la règle et rend un code ; la phrase est écrite par la page, ou par un module du serveur (`question-rules.ts`, `sector-decisions.ts`, `civil-date-schema.ts`, `targeted-message-schema.ts`…).
- Reste : la langue à donner aux dates (section « Avant une deuxième langue ») et les textes gardés en français exprès : ce qui est enregistré (journaux, motifs d'un rappel, « Bénévole effacé »), le connecteur des assistants, les pages publiques. Un événement de type « Activité » garde pour l'instant les mots du bénévolat sur les écrans des organisateurs.

## Emails aux bénévoles

Tous leurs modèles sont dans le catalogue. Le message ciblé (`targeted-message.ts`) l'était en dernier : l'aperçu d'un modèle de message l'exécutait dans le navigateur de l'organisateur, qui aurait reçu tout le catalogue. La page « Modèles de messages » prépare maintenant ces aperçus côté serveur (`renderLibraryPreviews`).

## Avant une deuxième langue

- Enregistrer la langue à l'inscription, et écrire au moment de l'envoi les dates des emails et les phrases préparées à la mise en file : délai d'annulation, raison d'un refus, action et heure d'un retrait.
- Charger entièrement la page suivante quand sa langue peut changer : une navigation interne garde l'ancien `lang`.
- Donner la langue de la page à `dateText` : les appels passent encore `"fr"` (chercher `dateText(` suivi de `"fr"`), ainsi que `src/i18n/format.ts`, `dayLabel` et `datesLabel`, qui l'appellent.
- Page d'événement : le « +1 » d'un créneau de nuit, écrit dans `DayTimeline.tsx`, doit venir de la même clé que le nom de la barre ; ajouter `lang` aux textes de l'association mêlés à d'autres dans une phrase (titre d'un créneau de la liste, ligne sous la frise, réponse requise).
- « Mes limites » (`my-page.json`, `limits.problem`) : reprendre les termes de `limits.field` pour nommer une limite, et garder « moins stricte », jamais « plus haute » ou « plus basse » (pour une pause ou un repos, la limite la plus stricte est la plus longue).
- Questions de l'inscription et « Mes réponses » : marquer `lang` sur les questions et les choix dans les champs (`SignupQuestions.tsx`), sur les réponses conservées qui sont des choix, sur la question citée dans un message d'erreur, et sur la phrase du serveur quand une réponse refusée arrive sans code.
- « Mes inscriptions » : marquer `lang` sur le créneau et la date dans le nom des liens « Prendre la place » et « Ajouter à mon calendrier », et sur le jour dans le délai pour accepter une place ; sur le créneau dans la confirmation d'une annulation, et sur le poste d'une activité à arrêter (`LinkNotWorking.tsx`) ; sur `/mes-inscriptions/[token]`, dans le nom des boutons et des liens, dans la confirmation d'une annulation et sur les dates. Une traduction garde les mots visibles au début du nom d'un lien.
- Infos pratiques d'un créneau : marquer `lang` sur le titre des pages « À lire avant ton créneau » et prendre leur « : » dans le catalogue (`ReadBeforeLinks.tsx`), et marquer le lieu dans le nom du lien vers la carte (`MapLink.tsx`).
- « Les mots de l'équipe » : marquer le nom du poste dans le nom des boutons et du champ. Une traduction garde les mots visibles ensemble et hors de `<sr>`.
- « Qui est inscrit » : traduire `spokenName` comme dans `signup-fields.json`, et garder `error.choice` différent des autres erreurs (la carte le reconnaît à son texte).
- « Échanger un créneau » : marquer en français le créneau dans l'annonce « ton créneau est maintenant … », les dates limites (`{until}`) et le nom de l'association.
- Tâches des créneaux : marquer en français le nom de la tâche dans l'erreur d'une case.
- Récapitulatif mensuel d'une activité régulière : le mois suit « de » sans élision (« de août »).
- Rythme d'une activité régulière (`rhythm.json`) : pour une langue où les mots autour du jour s'accordent avec lui (italien « il lunedì », « la domenica »), passer aussi le numéro du jour à la phrase.
- Fixer la langue du navigateur dans `playwright.config.ts`.
- Faire relire chaque traduction par une personne de langue maternelle, surtout le consentement aux données.
