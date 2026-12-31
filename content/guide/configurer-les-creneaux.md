---
roles: [admin]
group: preparer
order: 30
summary: Poser les créneaux d'un événement sur le planning : poste, horaires, places, infos pratiques et notes internes.
related: [creer-une-serie-de-creneaux, horaires-et-nuit, modifier-vite-depuis-le-planning, gerer-les-postes]
legacy: [admin#configurer-les-creneaux, admin#ajouter-un-creneau]
aliases: []
---

# Configurer les créneaux

<!-- video: SHIFTS_ROLES_VIEWS -->

**Événements**, puis l'événement, puis l'onglet **Créneaux**

Un créneau correspond à un poste tenu par un bénévole ou un membre du staff sur une plage horaire précise.

![Page des créneaux d'un événement : choix Frise ou Liste, boutons « Créer une série », « Répéter un créneau » et « + Ajouter un créneau », puis la frise, un bloc par jour, avec les postes en lignes et les créneaux en barres colorées par poste](/doc-img/admin-shifts.png)

Une barre affiche l'horaire du créneau, son libellé s'il diffère du poste, puis ses inscrits. Pour un créneau court, d'une demi-heure environ, la barre affiche d'abord le libellé (par exemple « Km 12 »), puis l'horaire : une suite de créneaux courts d'un même poste reste lisible. Le texte complet s'affiche au survol, et un clic ouvre le créneau.

## Ajouter un créneau

| Champ | Description |
|-------|-------------|
| Poste (rôle) | Intitulé générique (ex. : `Accueil`). Les créneaux du même rôle sont regroupés sur la même ligne du planning. Le champ propose d'abord les postes de l'événement qui ont encore un créneau non annulé, tous jours confondus, puis des exemples. Si vous choisissez un poste existant (majuscules et espaces ne comptent pas), le créneau le rejoint et prend ses paramètres : une phrase sous le champ le rappelle (voir [Gérer les postes](gerer-les-postes.md)). Si l'événement range ses postes par secteurs, un champ **Secteur** vient avant : il suit le poste existant que vous tapez, et une fois un secteur choisi, les suggestions se limitent à ses postes (voir [Organiser les postes par secteurs](gerer-les-postes.md#organiser-les-postes-par-secteurs)). |
| Libellé | Intitulé spécifique (ex. : `Entrée principale`). Laisser vide si identique au rôle. |
| Date | Jour du créneau |
| Horaires | Heure de début et de fin, de `00:00` à `23:59` (voir [Horaires et créneaux de nuit](horaires-et-nuit.md)) |
| Places | Nombre maximum de bénévoles |
| Minimum (optionnel) | Nombre de personnes sous lequel le créneau ne peut pas tourner, de 1 au nombre de places (ex. : `2` pour un bar prévu à 4). Vide : le créneau a besoin de toutes ses places. Voir [Minimum de personnes](#minimum-de-personnes). |
| Description | Texte court, affiché sur la page d'inscription, sous **Détails**, à toute personne qui a le lien ; il n'est pas repris dans les emails. Pour ce qui doit rester à l'organisation, utilisez les notes internes ; pour ce que les inscrits doivent aussi retrouver dans leurs emails, les infos pratiques |
| Infos pratiques pour les bénévoles | Lieu de rendez-vous et consigne pratique, visibles sur la page d'inscription et dans les emails ; personne de contact (nom, téléphone), envoyée seulement aux inscrits (email de confirmation, rappels, page **Mes inscriptions**), jamais affichée publiquement, sous le libellé « Contact pour ce créneau ». Sans contact sur le créneau, les bénévoles confirmés voient le **Contact le jour J** de l'événement, s'il est renseigné. Facultatifs, courts : pas de fiche de mission. |
| Lieu de la mission (bêta) | Pour une organisation qui utilise la [protection des pauses et de la charge](suivre-les-inscriptions.md#protection-des-pauses-et-de-la-charge-beta) : le lieu où se passe la mission, choisi parmi les **Lieux des missions** de l'événement (une scène, un chapiteau, un dépôt), ou **Aucun lieu (trajet non vérifié)**. Il sert à la marge de trajet ; les bénévoles lisent toujours le lieu de rendez-vous. |
| Notes internes | Jamais montrées aux bénévoles |
| Âge minimum (optionnel) | Condition d'âge pour ce poste (ex. : `18` pour un poste avec permis de conduire). Affiché en info sur le planning public ; vérifié à l'inscription : voir [Âge minimum sur un poste](age-minimum.md). |
| Activer la liste d'attente | Une fois le créneau complet, les bénévoles peuvent s'inscrire en liste d'attente : voir [Liste d'attente](liste-d-attente.md) |
| Sur validation | Chaque inscription devient une demande à accepter ou refuser : voir [Inscriptions sur validation](inscriptions-sur-validation.md) |
| Repas sur le pouce possible (bêta) | Même condition : le repas peut se prendre pendant cette mission, qui compte toujours comme du travail (voir la pause repas de la protection). Se règle aussi pour tous les créneaux d'un poste dans « Gérer les postes ». |

## Lieux des missions (bêta)

Pour une organisation qui utilise la protection des pauses et de la charge, la section **Lieux des missions** de la page Créneaux liste les lieux de l'événement, par exemple « Grande Scène », « Le Dôme » ou « Chapiteau ». **Ajouter le lieu** en crée un ; **Renommer** le change ; **Archiver** le retire des choix pour les autres créneaux, sans rien changer aux créneaux qui l'ont : ils le gardent et restent vérifiés. **Rétablir** le propose à nouveau. Deux lieux actifs ne peuvent pas porter le même nom. Les bénévoles ne voient pas ces lieux. Une copie de l'événement reprend ses lieux actifs avec les créneaux.

## Minimum de personnes

Un créneau peut fonctionner avec moins de monde que prévu : un bar prévu à 4 tourne à 2. Le **minimum** le dit, pour voir quels créneaux sont vraiment à risque. Chaque créneau qui en a un se trouve dans l'un de ces trois états, toujours écrits en toutes lettres à côté des chiffres :

- **sous le minimum** : moins de personnes que le minimum, par exemple « 1/4 · sous le minimum (2) » ; c'est le plus urgent ;
- **minimum atteint** : le créneau peut tourner, sans être complet, par exemple « 2/4 · minimum atteint » ;
- **complet** : toutes les places sont prises.

Comptent les inscriptions confirmées et les demandes à traiter des créneaux sur validation, qui gardent leur place ; la liste d'attente ne compte pas. Sur le planning des créneaux, une demande n'est comptée qu'une fois acceptée, comme les « inscrits ».

Le minimum va de 1 au nombre de places. Pour baisser les places sous le minimum, baissez d'abord le minimum (un message le rappelle). Un créneau sans minimum s'affiche sans ces mentions.

Le minimum apparaît sur le planning des créneaux (avec un cadre en pointillés autour d'un créneau sous son minimum), dans [Où manque-t-il du monde ?](ou-manque-t-il-du-monde.md), dans **Chercher des bénévoles**, sur le tableau de bord, sur la page des responsables de secteur, dans le résumé de l'événement et dans les plannings imprimés par jour et par poste. La page d'inscription n'en dit rien : les bénévoles voient seulement les places libres. Il se règle dans le formulaire du créneau, dans [Créer une série de créneaux](creer-une-serie-de-creneaux.md) et depuis le planning (voir [Modifier vite depuis le planning](modifier-vite-depuis-le-planning.md), où **Appliquer au poste** l'applique avec les places, pour ce jour ou tout l'événement). Il est copié quand on duplique le créneau ou l'événement.

## Être alerté sous le minimum

Pour savoir à temps qu'un créneau ne pourra pas tourner, ouvrez l'onglet **Paramètres** de l'événement, page **Informations**, et choisissez un délai sous **Alerte sous le minimum** : la veille, 2 jours avant ou 3 jours avant. Sans choix de votre part, aucune alerte ne part.

Les administrateurs de l'organisation reçoivent alors un seul email qui liste les créneaux encore sous leur minimum, avec le nombre d'inscriptions confirmées et les demandes à traiter. Il mène à [Où manque-t-il du monde ?](ou-manque-t-il-du-monde.md), pour chercher des bénévoles. Les bénévoles ne reçoivent rien.

- L'alerte ne concerne que les créneaux ouverts **qui ont un minimum**, dans un événement publié.
- Seules les **inscriptions confirmées** comptent : une demande à traiter ne suffit pas à assurer le créneau.
- Chaque créneau est signalé **une fois**. S'il atteint son minimum puis repasse dessous avant de commencer, il est signalé à nouveau.
- Les emails partent entre 7 h et 21 h. La nuit, seul un créneau qui commence dans les 12 heures est signalé.

Une copie de l'événement garde ce choix si vous reprenez ses paramètres.

Un créneau est créé ouvert ; son état (inscriptions ouvertes, fermées, complet, créneau annulé) se change ensuite depuis le planning (voir [Modifier vite depuis le planning](modifier-vite-depuis-le-planning.md)).

Pour couvrir une plage horaire avec des créneaux qui se suivent, voir [Créer une série de créneaux](creer-une-serie-de-creneaux.md) ; pour une permanence qui revient chaque semaine, voir [Permanences récurrentes](permanences-recurrentes.md). Pour renommer, réordonner ou colorer les postes, voir [Gérer les postes](gerer-les-postes.md).

## Questions fréquentes

### J'organise un événement sur plusieurs jours avec des postes différents chaque jour : comment je structure ça ?

Un seul événement, un seul planning : la frise des créneaux affiche chaque jour de l'événement l'un sous l'autre. Créez un poste par type de mission (« Sécurité », « Bar »…) une seule fois : il regroupe automatiquement tous ses créneaux, même sur des jours différents et avec des horaires ou des capacités qui changent d'un jour à l'autre.
