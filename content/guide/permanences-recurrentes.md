---
roles: [admin]
group: preparer
order: 45
summary: Une permanence qui revient chaque semaine ou certains jours du mois se décrit une fois ; toutes ses dates sont créées, jours fériés et fermetures exclus.
related: [creer-une-serie-de-creneaux, configurer-les-creneaux, dupliquer-un-evenement]
added: 2026-10-10
legacy: []
aliases: []
---

# Permanences récurrentes

<!-- video: SHIFT_RECURRENCE -->

Pour une activité qui revient toute l'année (l'accueil du mercredi après-midi, la distribution du samedi matin, la caisse d'une épicerie participative, un repair café le 2e samedi du mois), cliquez sur **Répéter un créneau** dans la page des créneaux : vous décrivez la permanence une fois, et toutes ses dates sont créées.

L'événement porte la période : pour une saison de septembre à juin, donnez à l'événement ces dates de début et de fin, puis ajoutez-y vos permanences.

## Partir d'un exemple

Quatre modèles de permanences régulières créent un événement d'un an déjà rempli de permanences, à ajuster ensuite (en créant un événement, choisissez **Permanences régulières**, puis le modèle sous **Comment commencer ?**) :

| Modèle | Permanences |
|--------|-------------|
| Épicerie participative | Caisse et accueil le mardi et le jeudi de 17 h à 19 h 30 et le samedi de 9 h à 12 h ; mise en rayon le samedi de 8 h à 9 h ; réception des livraisons le mercredi de 18 h à 19 h 30 |
| Distribution alimentaire | Tri des denrées le vendredi de 14 h à 17 h ; transport le samedi de 8 h à 9 h ; distribution le samedi de 9 h à 12 h |
| Permanence d'accueil | Accueil le lundi, le mercredi et le vendredi de 14 h à 17 h |
| Repair café | Accueil et réparation un samedi sur deux, l'après-midi |

Les jours fériés suivent le pays de l'organisation (France ou Suisse, selon son fuseau horaire). Pour une saison plus longue, prolongez l'événement, puis ajoutez une permanence avec **Répéter un créneau** à partir de la date suivante.

| Champ | Description |
|-------|-------------|
| Poste, libellé | Comme pour un créneau seul (voir [Configurer les créneaux](configurer-les-creneaux.md)). Si l'événement range ses postes par secteurs, un champ **Secteur** vient avant (voir [Organiser les postes par secteurs](gerer-les-postes.md#organiser-les-postes-par-secteurs)) |
| Du, au | La période de la permanence, à l'intérieur de celle de l'événement |
| Jours | Un ou plusieurs jours de la semaine |
| Rythme | **Chaque semaine**, **Une semaine sur deux** (à partir de la semaine de la date de début), ou **Certains jours du mois** |
| Dans le mois | Avec **Certains jours du mois** : le 1er, le 2e, le 3e, le 4e ou le dernier de ces jours dans le mois, un ou plusieurs (par exemple le 1er et le 3e samedi). **Dernier** désigne le dernier du mois, qu'il y en ait quatre ou cinq |
| Début, fin, découpage | La plage horaire de chaque jour : un seul créneau sur toute la plage, ou des créneaux d'une heure à quatre heures qui se suivent |
| **Places par créneau**, **Activer la liste d'attente**, **Sur validation** | Appliqués à chaque créneau |
| Jours fériés exclus | France (jours fériés nationaux) ou Suisse (jours fériés communs à la plupart des cantons) ; ceux d'un seul canton ou d'une seule région s'ajoutent comme fermetures |
| Fermetures | Les dates sans permanence (vacances, fermeture du local) |

L'aperçu donne le nombre de dates et de créneaux, les premières dates, et chaque date exclue avec sa raison (jour férié ou fermeture). Une permanence compte au plus 500 créneaux : pour plus, raccourcissez la période ou espacez les créneaux.

![Formulaire « Répéter un créneau » rempli : poste Accueil, du 4 janvier 2027 au 2 janvier 2028, chaque vendredi de 14:00 à 17:00 en un seul créneau, 2 personnes, jours fériés de Suisse exclus et une fermeture le vendredi 15 janvier 2027 ; l'aperçu annonce 50 dates et 2 dates exclues (la fermeture et le Vendredi saint), au-dessus du bouton « Créer 50 créneaux »](/doc-img/admin-recurrence-form.png)

Une fois créés, ce sont des créneaux ordinaires : l'équipe s'y inscrit comme aux autres, les rappels partent avant chacun, et chaque date se modifie ou se supprime séparément.

## Modifier ou arrêter une permanence

Les permanences de l'événement sont listées sous **Permanences récurrentes**, avec leur rythme (« chaque mardi et jeudi », « le dernier mercredi du mois »), leur période et le nombre de dates à venir.

![Liste « Permanences récurrentes » de la saison d'une épicerie, toutes du 19 octobre 2026 au 17 janvier 2027 : Caisse et accueil le mardi et le jeudi, Caisse et accueil le samedi, Mise en rayon le samedi et Réception des livraisons le mercredi, chacune avec ses horaires, son nombre de dates à venir et les boutons « Modifier à partir d'une date » et « Arrêter à partir d'une date »](/doc-img/admin-recurrences.png)

- **Modifier à partir d'une date** : les **Places par créneau**, et les horaires pour une permanence d'un seul créneau par jour, changent sur toutes les dates à partir du jour choisi. Les dates précédentes et les créneaux annulés ne bougent pas. Les bénévoles inscrits reçoivent un email si l'horaire change. Un nombre de personnes plus petit que les inscrits d'une date est refusé, et ces dates sont listées.
- **Arrêter à partir d'une date** : les dates sans inscrit sont supprimées. Si des dates ont déjà des inscrits, elles sont d'abord listées avec leur nombre d'inscrits, et rien ne change ; elles ne sont annulées, avec un email à chaque personne, que si vous confirmez. Arrêter à partir de la première date retire la permanence de la liste.

Les bénévoles inscrits à toutes les dates (« Venir chaque mardi ») suivent ces changements : avec de nouveaux horaires, leurs prochaines dates sont prises au nouvel horaire ; quand la permanence s'arrête, leur série s'arrête à la même date, et une série qui n'avait pas encore commencé s'arrête tout de suite.

Pour changer une seule date, modifiez ou supprimez son créneau comme n'importe quel autre.

## Ce que voient les bénévoles

Un événement qui dure quatre semaines ou plus (une saison) n'affiche plus les jours passés, et personne ne peut s'inscrire à une date déjà passée. À partir de huit dates, la page les présente mois par mois, et le premier mois avec des dates à venir s'affiche d'abord. Chaque mois indique son nombre de dates : un bouton par mois sur un ordinateur, une liste des mois entre deux flèches sur un téléphone.

Un bénévole inscrit à une date d'une permanence peut, depuis sa page personnelle, s'inscrire à toutes ses dates d'un coup (« Venir chaque mardi ») et arrêter quand il veut ; chaque date reste une inscription ordinaire, que vous voyez et gérez comme les autres. Voir [Venir chaque semaine](ma-page-personnelle.md#venir-chaque-semaine) dans le guide bénévole.

## Séries des bénévoles

Dès qu'un événement a une permanence, la page **Inscriptions** affiche une section **Séries** au-dessus de la liste : chaque personne inscrite à toutes les dates d'un créneau, avec le jour, le poste, l'horaire, la dernière date et le nombre de dates à venir. Dans la liste des inscriptions, ses dates portent l'étiquette **Série**.

**Arrêter la série** ouvre une confirmation sous la ligne : plus aucune date ne sera ajoutée. Par défaut, les dates à venir restent dans les créneaux de la personne ; cochez **Retirer aussi ses dates à venir** pour les retirer, et la personne reçoit l'email habituel de retrait, avec la place proposée à la liste d'attente. Une inscription en liste d'attente ou en demande reste dans tous les cas : retirez-la depuis la liste si besoin.

Pour inscrire vous-même quelqu'un à toutes les dates, par exemple un bénévole fidèle qui vous l'a demandé par téléphone, ajoutez-le d'abord à une date du créneau (voir [Ajouter quelqu'un à la main](suivre-les-inscriptions.md#ajouter-quelqu-un-a-la-main)). **Inscrire quelqu'un à toutes les dates** liste alors les personnes inscrites à une date d'une permanence qui revient ; **Inscrire chaque mardi** (selon le jour) ouvre le même aperçu que celui des bénévoles : combien de dates ont une place libre, combien mettraient la personne en liste d'attente. Les dates passent par les règles habituelles (places, chevauchements, limite par poste), sans validation à faire même sur un créneau sur validation. La personne reçoit un email qui liste ses dates. Les dates ajoutées ensuite ne lui envoient un email que si elles n'ont plus de place ou la mettent en liste d'attente. Aucune acceptation de la convention n'est enregistrée à sa place. Quand les inscriptions de l'événement sont fermées, aucune série ne peut être lancée, et les dates d'une série en cours s'ajoutent à leur réouverture.

Les dates d'une série ne reçoivent pas de rappel automatique par défaut ; la personne peut demander celui de la veille ou un récapitulatif chaque mois, et vous pouvez en faire le choix par défaut de l'événement (voir [Rappels des dates d'une série](rappels.md#rappels-des-dates-d-une-serie)).

## Passations de séries

Un bénévole inscrit à toutes les dates d'un créneau peut passer sa série à quelqu'un d'autre depuis sa page : la personne accepte depuis le lien reçu par email, et toutes les dates confirmées passent à elle sans que la place se libère entre les deux (voir [Passer ta série à quelqu'un d'autre](ma-page-personnelle.md#passer-ta-serie-a-quelqu-un-d-autre)).

Si l'événement fait valider les échanges (**Valider chaque échange**), ou si une des dates est sur validation, la passation acceptée attend votre accord. Vous recevez un email, et la section **Passations de séries** de la page **Inscriptions** la montre sous **À valider** : qui passe sa série à qui, le poste et l'horaire, les dates qui passeraient au moment où vous décidez, et la date limite. **Valider la passation** vérifie à nouveau toutes les règles d'inscription puis la fait ; **Refuser** la termine. Les deux personnes sont prévenues par email dans les deux cas. Rien ne change avant votre décision.

Vous avez deux semaines pour décider ; ensuite la passation n'a pas lieu et les deux personnes sont prévenues. Une date qui dépasse son délai d'annulation pendant l'attente reste au titulaire, et la section le signale ; les dates que la série gagne entre-temps passent avec les autres. Si une date convenue est annulée ou change d'horaire pendant l'attente, la validation n'aboutit pas : la personne doit accepter à nouveau une nouvelle proposition.

Sous **En attente de réponse**, les propositions que la personne n'a pas encore acceptées ; **Terminées récemment** liste les autres, avec leur issue.

## Dupliquer une saison

En dupliquant l'événement avec ses créneaux, chaque permanence est recréée pour la nouvelle période sur les mêmes jours de la semaine, avec les jours fériés de la nouvelle année. Les fermetures, propres à une année, ne sont pas reprises : ajoutez celles de la nouvelle saison.

