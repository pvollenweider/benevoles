---
title: benevol.app a bien grandi 🌱
date: 2026-09-26
summary: Cet été, l'appli a pris plusieurs sérieuses claques de croissance : liste d'attente, pages perso, responsables de secteur, jalons, âge minimum.
image: /doc-img/admin-dashboard.png
---

## ÇA A BOUGÉ

Liste d'attente, pages perso, responsables de secteur, jalons, âge minimum, actions groupées, couleurs de postes... Cet été, l'appli a pris plusieurs sérieuses claques de croissance. Et c'est en grande partie grâce à vous.

Avant d'aller plus loin : merci. Chaque bug remonté, chaque "ça serait bien si...", chaque clic sur un bouton qui n'était pas encore prêt, c'est ça qui construit l'outil.

## Ce qui a changé cet été

- **Liste d'attente** visible directement sur le planning public. Un créneau complet mais ouvert à la liste d'attente apparaît sur le planning : on peut le choisir, puis suivre sa place. Plus besoin de deviner, et l'annulation d'une inscription (public ou admin) propose automatiquement la place à la personne suivante.

- **Pages personnalisées** par événement. Règlement, FAQ, plan d'accès, écrivez-en autant que vous voulez, dans l'ordre que vous voulez, en Markdown.

- **Titre de la page publique.** Chaque organisation peut personnaliser le titre affiché en haut de sa page (et dans l'onglet du navigateur), depuis les réglages.

- **Archiver et supprimer un événement.** Un événement archivé peut ensuite être supprimé définitivement, avec une confirmation renforcée (nombre de créneaux et inscriptions effacés, saisie du titre).

- **Responsables de secteur.** Un lien perso, pas de compte à créer. Qui est inscrit au bar ce soir ? La personne responsable le sait, et elle est prévenue à chaque nouvelle arrivée.

- **Journal de l'événement et de l'organisation.** Tout l'historique (créneaux, inscriptions, pages, membres, comptes admin) reste consultable, avec une vue qui reconstitue l'état d'une inscription ou d'un créneau à un instant donné.

- **Jalons.** Une checklist de dates sur la page de l'événement, fermer les inscriptions le 12, envoyer les rappels le 15, plutôt que dans votre tête.

- **Âge minimum sur un poste.** Permis, majorité, qualification, affiché et vérifié, visible d'un coup d'œil sur le créneau choisi.

- **Actions groupées sur les inscriptions.** Sélectionnez plusieurs lignes, annulez-les ou désignez un responsable, en une seule action.

- **Places disponibles sur le planning public.** Le nombre de places s'affiche enfin comme côté admin, aussi bien sur ordi que sur mobile. Pratique pour réserver en petit groupe sans deviner.

- **Gérer les postes.** Renommer, recolorer ou supprimer un poste entier d'un coup, sans reprendre chaque créneau un par un.

- **Page membres.** Les colonnes Prénom et Nom se trient chacune séparément.

- **Exports PDF et Excel.** Le PDF est réorganisé en 3 sections (planning, récap par poste, liste des bénévoles) et corrige plusieurs bugs d'affichage. L'export Excel, lui, a disparu : peu utilisé, mal maintenu, le PDF fait tout aussi bien.

- **Documentation.** `/doc` s'affiche correctement sur mobile, propose un thème sombre, et les guides ne racontent plus que ce qui existe aujourd'hui. Le composeur que vous lisez là-même accepte maintenant le Markdown complet (tableaux, citations, listes de tâches...).

## En coulisses

Un bug qui rendait nos sauvegardes vides depuis mai, sans le dire à personne, est réglé, avec une copie de secours qui part maintenant chaque nuit ailleurs, au cas où. Et une bonne poignée de petits bugs d'affichage et de saisie sont passés à la trappe au passage (ordre des postes qui changeait tout seul, heure de fin affichant "NaN:NaN" pendant la saisie, noms de postes tronqués sur mobile).

## Et maintenant ?

On continue. Vous aussi, si vous voulez bien : cliquez là où ça résiste, signalez ce qui bugue, dites-nous ce qui manque encore.

Le détail complet, changement par changement, est dans le [CHANGELOG](https://github.com/pvollenweider/benevoles/blob/main/CHANGELOG.md).

Merci d'être là depuis le début.

À très vite,
L'équipe benevol.app
