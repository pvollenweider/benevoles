# Plan technique : activités régulières

État au 2026-12-30 : **les lots 0 à 5 sont livrés** dans la version 3.0.0 du 2026-12-25. Ce document garde les choix de modèle et leurs raisons ; le fonctionnement actuel est décrit dans [`fonctionnalites.md`](fonctionnalites.md). Restent ouverts, dans l'epic #1916, la qualification par créneau (#1925) et l'astreinte (#1926).

Plan d'ensemble de l'epic #1916, pour que les tickets s'emboîtent au lieu de s'empiler. Le cadre produit est dans [`types-d-activite.md`](types-d-activite.md). Ce document fixe les choix de modèle et l'ordre des lots ; chaque lot reste une PR relue et testée.

## Branche d'intégration

Le travail se fait sur la branche `feat/regular-activities`, sans passer par `main` lot par lot (choix du propriétaire, 2026-12-21) :

- une PR en brouillon `feat/regular-activities` → `main` reste ouverte : la CI ne tourne que sur les PR vers `main`, elle tourne donc à chaque poussée sur la branche ;
- chaque lot part de la branche d'intégration et y revient après revue, tests et CI ;
- `main` est fusionné dans la branche régulièrement (jamais de force push) ;
- les migrations restent additives et sûres pour les pods en service, comme si chaque lot partait seul en production ;
- la fusion finale vers `main` a lieu quand les lots « NOW » sont prêts, avec le CHANGELOG, les guides, le catalogue et les vidéos à jour.

## Principe directeur : une inscription reste une inscription

Toutes les fonctions existantes (places, liste d'attente, validation, échanges, protection de la charge, pointage, attestation, exports, rappels, isolation entre organisations) raisonnent sur une `Registration` par créneau. Les nouveautés ne créent **pas** un deuxième type d'inscription : elles ajoutent une **intention** (« je viens tous les mardis ») qui produit des inscriptions ordinaires, une par date, par le même chemin que l'inscription publique.

Conséquence : une date d'une série peut être annulée, échangée, pointée ou exportée comme aujourd'hui, sans code nouveau dans ces fonctions.

## Modèle

### 1. Motif mensuel de la récurrence (#1920)

`ShiftRecurrence` gagne `monthWeeks Int[] @default([])` : positions dans le mois, `1` à `4`, et `-1` pour « le dernier ».

- Tableau vide : motif hebdomadaire actuel (`weekdays` × `everyWeeks`), aucun changement pour les règles existantes.
- Tableau non vide : motif mensuel, `weekdays` × `monthWeeks` ; `everyWeeks` est ignoré et vaut 1.
- `recurrenceDays` (`src/lib/shift-recurrence.ts`) reste la seule fonction qui décide des dates ; `describeWeekdays` dit la règle en mots (« le 1er et le 3e samedi du mois »).
- Un « 5e » n'existe pas : seul « dernier » couvre les mois à cinq occurrences.

### 2. La série d'une personne (#1921)

Nouveau modèle `RegistrationSeries` :

| Champ | Rôle |
|---|---|
| `eventId`, `volunteerId`, `recurrenceId` | la personne et la règle suivie |
| `startTime` | le créneau du jour suivi : une règle découpe sa plage en créneaux (`slotMinutes`), la série en suit un |
| `fromDay`, `untilDay` | période voulue (`untilDay` nul : jusqu'à la fin de la règle) |
| `status` | `active` ou `stopped` (avec `stoppedAt`) |
| `reminderMode` | nul = valeur par défaut de l'événement, sinon `none`, `eve` ou `monthly` (#1933) |
| `source` | `public_form` ou `admin_manual`, comme une inscription |

Et un journal des dates, `RegistrationSeriesDate`, **unique sur `(seriesId, day)`** : `outcome` à la production (`registered`, `waiting`, `requested`, `refused`), `reason` pour un refus (complet, chevauchement, limite par poste, charge, âge, accès réservé), `registrationId` quand une inscription existe, `notifiedAt` une fois la personne prévenue. Ce qui arrive ensuite à la date (annulée, échangée, absence) se lit sur l'inscription liée : aucun chemin d'annulation n'a à écrire dans le journal. C'est l'identité stable d'une date de série : l'index unique partiel des inscriptions n'empêche que deux inscriptions *vivantes* sur le même créneau, il ne dit pas qu'une date annulée ne doit pas revenir. `Registration` gagne aussi `seriesId String?`, pour les listes et les rappels.

- **Le consentement et la preuve d'identité** sont donnés une fois, à l'inscription à la série, par le formulaire public (convention, questions, confirmation de l'email). Une série n'est `active` qu'avec l'adresse prouvée (lien personnel, invitation) ; depuis le formulaire anonyme elle reste `pending`, sans aucune date produite, jusqu'au clic dans l'email de confirmation : un inconnu ne peut pas engager l'adresse de quelqu'un d'autre pour une année de dates. Les dates produites ensuite s'appuient sur ce consentement (empreinte de la convention recopiée). Chaque inscription reçoit son jeton comme toute inscription (la colonne l'exige), jamais envoyé par la production : le lien personnel de la personne ouvre toutes ses inscriptions de l'événement.
- **Production des dates** par une fonction serveur unique, `materializeSeries`, qui appelle **le cœur transactionnel de l'inscription publique** (verrous dans l'ordre existant charge → créneau → personne, places, liste d'attente et son rang, validation, âge, accès réservé, chevauchement, limite par poste, protection de la charge), relu sous verrou. Ce cœur doit d'abord être extrait de la route (lot 2a), ce qui rejoint l'étape 4 de #1777.
- **Une date à la fois.** Contrairement à une sélection publique, où un créneau complet sans liste d'attente refuse toute la sélection, une série traite chaque date séparément et écrit son issue dans `RegistrationSeriesDate`. Un refus n'est jamais contourné : il est montré à la personne sur « Mes inscriptions », et un seul email récapitule les refus d'un passage, pas un par date.
- **Idempotence.** `materializeSeries` ne traite que les jours sans ligne `RegistrationSeriesDate`. Chaque date prend les verrous charge → créneau → personne puis la ligne de la série, relit son statut et le journal sous ce verrou : deux passages concurrents se suivent, le second ne trouve plus rien à faire. Les règles de poste qui peuvent changer (étiquettes réservées, conditions de réponse, âge minimum) sont relues à chaque date. Une personne effacée ou d'une autre organisation arrête la série. Une date annulée garde sa ligne `cancelled` et n'est jamais recréée. Si la personne a déjà une inscription vivante sur ce créneau (prise à la main), la ligne la référence sans en créer une autre.
- **Quand.** À l'inscription à la série pour les dates déjà ouvertes, puis chaque jour par la tâche planifiée pour les dates qui entrent dans la fenêtre glissante (#1922). Une règle ne génère pas de nouveaux créneaux d'elle-même : la tâche ne produit que des dates dont le créneau existe.
- **Règle modifiée ou arrêtée.** « Modifier à partir de cette date » (horaires) change les créneaux existants : les inscriptions suivent leur créneau, et la même transaction met à jour `startTime` des séries concernées. « Arrêter à partir de cette date » arrête les séries sur la même date, sous le même verrou que la production, pour qu'aucune date ne réapparaisse ; une règle supprimée arrête ses séries avant.
- **Annulation et échange.** Annuler une date passe par le chemin existant et marque la ligne `cancelled`. Un échange d'une date de série déplace l'inscription vers l'autre personne et sort cette date de la série (ligne `cancelled`, raison « échangée »).
- **Organisation.** L'événement, la règle, le créneau et la personne appartiennent à la même organisation et au même événement : vérifié explicitement sur chaque chemin (formulaire public, lien personnel, tâche planifiée, routes d'administration), les clés étrangères seules ne le garantissent pas.
- **Affichage.** Sur « Mes inscriptions », la série est une ligne qui se déplie, avec l'issue de chaque date ; côté organisation, la liste des inscriptions montre « série » sur les dates concernées et la règle liste ses séries.

### 3. Fenêtre glissante (#1922)

`Event.openWeeksAhead Int?` : nul = tout est ouvert (comportement actuel).

- Une fonction pure `shiftOpenForSignup(shiftDay, now, openWeeksAhead, timeZone)` s'ajoute à `registrationState` (`src/lib/registration-window.ts`), lue par la page publique, l'API d'inscription et la liste d'attente, comme la fenêtre d'inscription d'aujourd'hui.
- Les créneaux au-delà existent pour l'organisation (planning, exports), pas pour le public.
- Une série couvre aussi les dates pas encore ouvertes : elles sont produites quand elles entrent dans la fenêtre. C'est ce qui rend la fenêtre acceptable pour les habitués.

### 4. Absence et passation (#1923)

Modèle `VolunteerAbsence` : `organizationId`, `volunteerId`, `fromDay`, `untilDay` (jours de calendrier du fuseau de l'organisation, inclus), `createdByType` (`volunteer` ou `admin`) et `createdById`. Pas de motif enregistré : la vie privée de la personne ne regarde pas l'outil. Décisions tranchées par Codex le 2026-12-22 :

- **Portée : l'organisation**, pas un événement. Une personne absente six semaines l'est partout ; elle déclare son absence depuis sa page « Mes inscriptions » de l'organisation.
- **Déclarer annule toutes ses inscriptions vivantes de la période**, de tous les événements de l'organisation (dates ponctuelles et de série, demandes, liste d'attente, offres), chacune par le chemin d'annulation existant : délais (#946), promotion de la liste d'attente, organisateurs prévenus, confirmation regroupée à la personne (un email par événement, qui reste l'alerte « ce n'était pas toi ? »). Une date dont le délai est passé reste et est signalée, comme à l'arrêt d'une série.
- **Les chemins automatiques sautent ses jours** : la production des séries ne les produit pas et ne les journalise pas, ils reviennent si l'absence est raccourcie ou supprimée. Une inscription que la personne ou un organisateur fait exprès un jour d'absence reste possible : écart assumé avec l'avis de Codex, qui voulait la bloquer ; la personne décide de ses disponibilités.
- **Bornes** : début aujourd'hui au plus tôt, fin le même jour ou après, un an au plus, pas de chevauchement entre deux absences de la personne. Une absence commencée garde son premier jour ; la terminer la fait finir la veille, en supprimer une à venir l'efface. Les dates déjà annulées ne reviennent jamais : leur place peut être à quelqu'un d'autre.
- **Concurrence** : toute écriture verrouille d'abord la fiche du bénévole, comme la production d'une date ; l'annulation relit les inscriptions après le commit, en plusieurs tours pour une attente devenue offre entre la lecture et l'annulation.
- Fusion de fiches : les absences suivent la fiche gardée ; effacement : supprimées avec les données de la personne.
- Les places libérées suivent les règles existantes : liste d'attente, puis appel au remplacement (#1927) quand il existera.
- **Passation d'une série** : une proposition à une personne nommée, qui accepte depuis son propre lien ; à l'acceptation, une nouvelle série commence pour elle (production normale, mêmes règles) et l'ancienne s'arrête à la même date. Personne n'est inscrit sans son accord. Ce n'est pas un échange au sens de `shift-swaps` (deux inscriptions confirmées qui s'échangent) : c'est un flux propre, qui en reprend seulement le principe de consentement.

Découpage : 5a modèle et service (`src/lib/volunteer-absence*.ts`), 5b écran de la personne, 5c côté organisation (voir et enregistrer une absence), 5d passation.

Côté organisation (5c), décisions de Codex du 2026-12-22 : l'organisateur passe par le même chemin que la personne (délais compris, aperçu de ce qui part et de ce qui reste), en son nom dans les journaux ; la personne reçoit un seul email `absence_recorded` à la place des confirmations par événement, même si rien n'est annulé ; organisateurs et propriétaires seulement (une absence touche tous les événements, au-delà d'un responsable de secteur) ; chacun peut modifier ou terminer l'absence de l'autre ; chaque écriture est un fait de la chronologie du membre (`OrgLog`, dates et auteur, jamais de motif ; `actorType` accepte désormais `volunteer`). Section « Absences » sur la page du membre ; un repère daté dans « Chercher des bénévoles » ensuite, les autres repères plus tard.

Absence côté organisation, décision du propriétaire du 2026-12-22 puis avis de Codex : une absence bloque par défaut. Les cinq gestes de l'organisateur (ajout, acceptation, rétablissement, échange, publication) demandent un accusé propre à l'absence, sur tout événement ; rien d'automatique ne passe outre (liste d'attente, propositions, passation). Écart assumé avec l'avis de Codex : une affectation en brouillon sur un jour d'absence ne se publie pas, même confirmée (un brouillon ne porte qu'une clé d'accusé) ; l'organisateur passe par l'ajout manuel. Rappel quand la personne s'inscrit elle-même un jour d'absence (avis de Codex du 2026-12-22) : dans l'email qui confirme ce qui a été enregistré, avec des mots propres à la place, la demande ou la liste d'attente (où aucune place n'est proposée pendant l'absence), y compris l'email groupé et, avec confirmation par email, seulement après la confirmation ; sur la page de confirmation seulement avec le lien personnel (rien sur la page publique sans preuve). La page de confirmation ne peut pas ouvrir la page de l'organisation (son lien porte sur l'événement) : la phrase la nomme et un lien mène au guide. Pas de marque sur les dates de la page personnelle pour la bêta.

Aperçu d'absence, avis de Codex du 2026-12-22 (seconde revue des écrans) : pas de case à décocher par date pendant la bêta (l'aperçu reste en lecture ; pour garder une date, couper l'absence en deux ou se réinscrire ; à revoir après les retours de la bêta, car cela change le contrat aperçu-confirmation des deux côtés). L'aperçu commence par l'absence et ce qu'elle change d'autre (pas de date ajoutée par les inscriptions régulières, pas de place proposée en liste d'attente), puis les inscriptions annulées ; jamais « tu ne seras pas sollicité » ni « aucun rappel », une inscription faite pendant l'absence gardant ses rappels.

Passation (5d), décisions de Codex du 2026-12-22 :

- **Désigner la personne** : le titulaire saisit l'adresse email de la personne. Aucun annuaire n'est montré ; la réponse affichée est la même que l'adresse soit connue ou non ; aucune fiche n'est créée depuis cette saisie : la personne prouve l'adresse en ouvrant son lien et complète son inscription si besoin. Pas de tableau d'offres, pas de passation réservée à l'organisateur.
- **Places** : à l'acceptation, les dates confirmées à venir de la série passent à la personne dans une seule transaction verrouillée, sans passer par la liste d'attente. Chaque règle est revérifiée pour elle (chevauchement, limite par poste, âge, poste réservé, charge) et les délais d'annulation s'appliquent. Si une seule date confirmée ne peut pas passer, il n'y a pas de passation : les raisons sont dites, la série reste au titulaire. Un aperçu daté précède l'accord ; s'il a changé, une nouvelle confirmation est demandée. Les dates en liste d'attente ou en demande ne passent pas : elles sont annulées par le chemin ordinaire, et la nouvelle série les redemande normalement.
- **Lien personnel** : une inscription porte le lien du titulaire. Elle n'est donc pas réattribuée : dans la même transaction, l'inscription du titulaire est annulée sans promotion de la liste d'attente et celle de la personne est créée sur le même créneau ; le nombre de places ne bouge pas.
- **Charte** : la personne accepte elle-même la version en vigueur ; sa preuve est la sienne, jamais celle du titulaire.
- **Vie de la proposition** : une seule proposition vivante par série ; elle expire après 7 jours, ou avant le premier délai d'annulation d'une date transférée s'il vient plus tôt. Le titulaire la retire, la personne la refuse ; tant qu'elle n'aboutit pas, la série continue. Les deux personnes sont prévenues de l'issue, l'organisation d'une passation faite.
- **Validation** : un organisateur valide si l'événement le demande pour les échanges (`shiftSwapsApproval`, dont le libellé couvrira aussi les passations) ou si une date transférée est « sur validation » ; tout est revérifié au moment d'appliquer. Un refus ou une expiration laisse la série intacte.
- **Absence** : pas de lien automatique pour la bêta.

Écart assumé avec l'avis de Codex : la proposition expire après 7 jours, pas avant le premier délai d'annulation ; la passation prend effet à la première date encore avant son délai, celles qui l'ont dépassé restent au titulaire (comme à l'arrêt d'une série ou pour une absence). Une proposition ne meurt donc pas parce qu'une semaine passe.

Page d'acceptation (5d-3), décisions de Codex du 2026-12-22 :

- **Lien personnel** : après une passation faite, la page offre « Voir mes inscriptions » et un email `series_handover_done` porte le même lien. En attente de validation, aucun lien n'est promis ; le même email part quand l'organisateur applique.
- **Profil** : pour une adresse sans fiche, prénom et nom, téléphone si l'événement l'exige, date de naissance si un poste transféré a un âge minimum, et les questions requises de l'événement, avec les validations de l'inscription publique et la charte en vigueur. Une condition non remplie rend la passation impossible ; les questions ne contournent jamais une restriction par étiquette.
- **Emails** : trois types. `series_handover_done` (personne, titulaire, organisation), `series_handover_pending` (personne et titulaire ; les organisateurs par leurs notifications), `series_handover_ended` (refus de l'organisation, expiration, retrait, impossibilité, refus par la personne : à qui n'a pas fait le geste). Une entrée au journal d'activité accompagne la passation faite.
- **Page** : l'ouverture du lien montre l'offre sans essai verrouillé (les scanners d'emails n'ont aucun effet) ; l'aperçu vient d'un bouton, l'accord d'un POST, un aperçu changé redemande l'accord. Limites par adresse IP et par lien, `noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, aucune ressource tierce.

Écarts de 5d-3a avec ces décisions : l'avis aux organisateurs d'une passation à valider est un quatrième type d'email (`series_handover_approval_needed`), parce qu'un type est soit pour les organisateurs, soit pour les bénévoles (`admin-emails-view.ts`), comme pour les échanges ; une passation faite n'écrit pas aux organisateurs (elle entre dans l'activité des deux membres et dans le journal de l'événement). Les réponses déjà données aux questions ne sont ni montrées ni remplacées : le lien a pu être transféré. La page ne reçoit jamais le lien personnel (revue de sécurité du 2026-12-22) : pour un membre existant, il ouvrirait sa propre page à quiconque détient le lien de passation ; la page dit de regarder l'email `series_handover_done`, seul à le porter.

Découpage : 5d-1 modèle et service (proposition, aperçu, acceptation, refus, retrait, expiration), testés sans écran ; 5d-2 écran du titulaire et emails ; 5d-3 page d'acceptation de la personne (3a serveur et emails, 3b page) ; 5d-4 validation par l'organisateur. État au 2026-12-22 : 5d-1 à 5d-4 faits. Limite connue : la section « Passations de séries » n'apparaît que si l'événement a une passation en cours ou terminée depuis moins de 60 jours ; un ancien lien d'email vers `#passations` arrive alors en haut de la page, sans message.

Validation par l'organisateur (5d-4), avis de Codex du 2026-12-22 (option B) : à l'acceptation qui attend un organisateur, chaque date convenue est gardée telle quelle (`SeriesHandover.acceptedTerms`). Une décision tardive s'applique si la série n'a bougé que comme une série hebdomadaire bouge : une date convenue passée au-delà de son délai d'annulation (elle reste au titulaire) ou arrivée, et des dates nouvelles toutes postérieures aux dates convenues (l'acceptation annonce que la série continue). Tout autre changement (date annulée, créneau déplacé ou d'autres heures, place confirmée dans la plage convenue) rend la passation impossible. Une passation en attente expire après 14 jours (`approval_expired`), les deux personnes sont prévenues ; le titulaire peut proposer à nouveau. Écart : pas de rappel aux organisateurs avant l'expiration pour la bêta.

### 5. Rappels adaptés (#1933)

`Event.seriesReminderDefault String @default("none")` (`none`, `eve`, `monthly`) et `RegistrationSeries.reminderMode` pour le choix de la personne.

- Une fonction pure décide, pour une personne et un jour, des rappels dus : un jour dont **toutes** les inscriptions appartiennent à des séries en mode `none` n'en a aucun ; en mode `eve`, seul le rappel de la veille est gardé (sur le chemin historique, le rappel J-1 ; avec des règles propres à l'événement, la règle active la plus proche de 24 h entre 12 et 36 h avant, et sans règle dans cet intervalle rien ne part : la carte de série et l'email récapitulatif le disent alors).
- Elle s'applique aux **deux chemins** : les règles de rappel de l'événement (`ReminderOccurrence`, une par personne, jour et règle) et le chemin historique des colonnes `reminderJ2Sent`, `reminderJ1Sent`, `reminderDdSent` des inscriptions. Elle est relue à l'envoi d'une occurrence déjà en file, pour suivre un changement de choix ; un rappel déjà parti ne se rattrape pas.
- Une inscription ponctuelle le même jour garde ses rappels : le jour n'est alors pas « tout en série ».
- Les messages de changement (créneau déplacé, annulé, fermeture) ne passent pas par les rappels et partent toujours.
- Le récapitulatif mensuel (`monthly`) est une tâche à part (`src/lib/series-digest.ts`, `src/lib/series-digest-job.ts`) : il remplace les rappels par date comme `none`.

## Compatibilité avec les tickets suivants

| Ticket | Point d'accroche prévu |
|---|---|
| #1918 type d'activité | Un type ne fera que remplir des valeurs par défaut existantes : `openWeeksAhead`, `seriesReminderDefault`, l'offre d'inscription en série. Aucune logique ne lit le type directement. |
| #1919 mot pour les personnes | Les nouveaux textes sont regroupés par écran et n'ajoutent pas de « bénévole » là où une tournure neutre suffit (« tu », « les personnes inscrites »). |
| #1924 alerte sous le minimum | Lit `minVolunteers` des créneaux ; les dates libérées par une absence y entrent naturellement. |
| #1925 qualification | Une règle de poste lue par le chemin transactionnel d'inscription, donc aussi par `materializeSeries`. |
| #1926 astreinte | Un poste marqué ; une série d'astreinte est une série ordinaire. |
| #1927 remplacement en cascade | Se branche sur les places libérées (annulation, absence), comme la liste d'attente. |
| #1928 passation entre équipes | Notes rattachées à `(eventId, roleName, jour)` : indépendantes des séries, visibles depuis « Mes inscriptions ». |
| #1929 place salariée | Un marqueur sur l'inscription ; une série peut le porter et le transmettre à ses dates. |
| #1930 quota | Compte des inscriptions, séries comprises, sans cas particulier. |

## Lots et ordre

| Lot | Contenu | Écrans |
|---|---|---|
| 0 | Ces deux notes (#1917) | aucun |
| 1 | Motif mensuel (#1920) | formulaire de récurrence, liste des récurrences |
| 2a | Cœur transactionnel de l'inscription extrait de la route, sans changement de comportement (étape 4 de #1777, à coordonner avec la personne qui porte #1777) | aucun |
| 2b | Série : modèles, `materializeSeries` et sa tâche quotidienne, inscription publique en série, « Mes inscriptions », vue organisation (#1921) | page d'inscription, « Mes inscriptions », inscriptions côté organisation |
| 3 | Fenêtre glissante et production quotidienne (#1922) | paramètres de l'événement, page d'inscription |
| 4 | Rappels adaptés (#1933) | paramètres des rappels, « Mes inscriptions » |
| 5 | Absence et passation (#1923) | « Mes inscriptions », fiche de la personne côté organisation |

Avancement de 2b : modèle et production (2b-1), « Mes inscriptions » (2b-2), passage horaire et email récapitulatif (2b-3) faits. La production tourne comme étape « series » du cron horaire des rappels plutôt que comme CronJob à part : aucune tâche de plus à installer pour les auto-hébergeurs, un suivi à part sur la page de santé, son propre budget de temps. Effets d'une règle modifiée ou arrêtée faits (2b-4, `src/lib/registration-series-rule.ts`). Inscription en série depuis la page publique faite (2b-5, `src/lib/registration-series-signup.ts`) : avec confirmation par email, série « pending » liée à la demande, activée au clic, arrêtée avec une demande expirée ou remplacée ; l'index d'unicité ne couvre plus que les séries actives, pour qu'une demande non prouvée ne bloque jamais la personne. Sans preuve ni confirmation par email (le réglage par défaut), l'option est proposée aussi (2b-6, décision 2026-12-21, cas d'un bénévole fidèle d'une épicerie aux réglages par défaut) : rien n'est stocké, un email « Confirme : venir chaque mardi » ouvre la page personnelle sur l'encadré de la série, et seul son bouton crée la série ; un scanner d'emails qui ouvre le lien ne réserve rien. Vue et inscription côté organisation faites (2b-7, section « Séries » de la page Inscriptions) : une série se lance depuis une date que la personne a déjà, ce qui laisse l'ajout à la main tel quel ; une série lancée par l'organisation ne passe jamais par la validation et n'enregistre aucune acceptation de charte. Fenêtre glissante faite (lot 3, #1922) : la production horaire des séries rattrape les dates qui entrent dans la fenêtre (sélection par passage le plus ancien, sans nouveau sélecteur) ; inscriptions existantes, promotions de liste d'attente et échanges restent possibles au-delà ; aucun avis au vivier quand de nouvelles semaines ouvrent (écarté pour l'instant). Rappels discrets faits (lot 4a, #1933) : choix « aucun » ou « la veille », par la personne sur sa carte de série et par défaut par événement ; avec des délais propres, « la veille » est la règle la plus proche de 24 h entre 12 et 36 h, et sans règle dans cet intervalle rien ne part (décision 2026-12-22, avis de Codex retenu par le responsable) ; une inscription ponctuelle déjà rappelée le même jour garde les rappels de la journée. Récapitulatif mensuel côté serveur fait (lot 4b-1, décisions de conception tranchées par Codex le 2026-12-21) : envoi à partir du 25 à 8 h dans le fuseau de l'organisation, un email par personne, événement et mois, dates tenues puis dates pas encore produites marquées « place non garantie », rien pour un mois vide, `RegistrationSeries.digestMonth` posé sur les séries mensuelles de la personne pour l'événement sous un même verrou (une série devenue mensuelle après l'envoi reçoit le sien) (plutôt qu'une table à part : la fusion et l'effacement des fiches couvrent déjà les séries). Les dates ajoutées par le passage horaire n'envoient plus d'email quand elles ont une place, quel que soit le mode : seules les dates refusées ou en liste d'attente en envoient un. Choix dans l'interface fait (4b-2) : trois boutons radio sur la carte de la série, enregistrés après une courte pause pour que les flèches du clavier n'envoient que le dernier choix, et « Un récapitulatif chaque mois » dans le formulaire de l'événement ; rappels automatiques coupés : ni rappel ni récapitulatif, le choix de la personne est gardé (décision Codex 2026-12-22).

Les tests d'intégration (Postgres jetable) couvrent la concurrence de `materializeSeries` avec l'inscription publique et l'arrêt d'une règle, les reprises, l'isolation entre organisations, les échanges, les modifications et arrêts de règle, et les deux chemins de rappel.

Chaque lot qui touche un écran passe par `/impeccable` (`shape` avant d'écrire, `critique` sur l'écran rendu) et par la revue d'accessibilité, met à jour son guide, sa ligne de `CATALOGUE.md`, ses captures et les vidéos touchées, et ajoute ses tests Vitest (fonctions pures dans `src/lib/`), son test d'isolation entre organisations pour toute nouvelle route d'administration, et l'E2E du parcours visible.
