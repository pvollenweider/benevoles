---
roles: [admin]
group: preparer
order: 47
summary: Un poste par tâche, en plus des créneaux de présence, pour lire sur le planning qui fait quoi.
related: [permanences-recurrentes, gerer-les-postes, rapports-badges-et-resume]
added: 2026-12-07
legacy: []
aliases: []
---

# Présences et tâches : savoir qui fait quoi

Dans une permanence, les bénévoles disent quand ils viennent, puis se répartissent le travail entre eux. Le planning dit alors qui est là, mais pas qui s'occupe de quoi : qui passe les commandes cette semaine, qui fait l'inventaire, qui prépare les affiches.

Cette page montre comment ajouter cette information sans rien changer à vos créneaux de présence : un poste par tâche, que chacun prend en plus de ses présences. L'exemple suivi est celui d'une épicerie tenue par ses membres. Un atelier, une équipe de rédaction ou de tri s'organisent de la même façon.

## Le principe

Dans benevol.app, l'organisation publie ce qu'il y a à faire et le bénévole choisit. Une tâche se décrit donc comme un poste, avec ses places, et non comme une note ajoutée après coup à une inscription.

Vous gardez deux sortes de postes dans le même événement :

- **vos postes de présence**, avec leurs créneaux habituels : à l'épicerie, « Caisse et accueil » le mardi et le jeudi de 17 h à 19 h 30 et le samedi matin ;
- **un poste par tâche**, avec un seul créneau par semaine, que les bénévoles prennent en plus : « Commandes fournisseurs » (une place), « Inventaire du frigo » (une place), « Affiches et lettre d'info » (deux places).

## Mettre en place

1. Dans les informations de l'événement, cochez **Montrer aux bénévoles qui est inscrit** (voir [Créer un événement](creer-un-evenement.md)).
2. Créez un poste par tâche, avec le nombre de places voulu : une tâche complète n'accepte plus d'inscription.
3. Donnez à chaque tâche un créneau par semaine. Un créneau a toujours une date et des heures : un créneau court le lundi, avec un libellé comme « Semaine du 14 décembre », se lit bien. Pour toute une saison, **Répéter un créneau** crée ces créneaux d'un coup (voir [Permanences récurrentes](permanences-recurrentes.md)).
4. Dans **Gérer les postes**, ouvrez « Cumul : non » sur chaque poste de tâche et cochez **Poste cumulable avec un autre créneau** (voir [Gérer les postes](gerer-les-postes.md)). Sans cela, l'inscription est refusée dès qu'une tâche et une présence tombent aux mêmes heures. Laissez vos postes de présence en « Cumul : non » : personne ne tient alors deux présences à la fois.

![Panneau « Gérer les postes » de l'épicerie : « Caisse et accueil » en « Cumul : non », puis les trois tâches « Commandes fournisseurs », « Inventaire du frigo » et « Affiches et lettre d'info » en « Cumul : oui », chacune avec ses boutons « Limite », « Accès : tous », « Renommer » et « Supprimer »](/doc-img/admin-tasks-roles.png)
5. Si une tâche renvoie à des documents, mettez leur lien dans les **Infos pratiques pour les bénévoles** du créneau (voir [Configurer les créneaux](configurer-les-creneaux.md)). Les documents restent où ils sont, avec leurs propres droits d'accès.

Pour qu'une même personne ne prenne pas trop de tâches, la **Limite par personne** d'un poste fixe un maximum.

## Ce que voient les bénévoles

Un bénévole prend ses présences et une ou plusieurs tâches dans la même inscription, ou une tâche seule s'il ne vient pas cette semaine-là. À l'épicerie, Bastien tient la caisse le mardi soir et prend l'inventaire du frigo de la semaine ; Céline ne vient pas à la caisse, mais passe les commandes. Le récapitulatif indique au bénévole les créneaux qui ont lieu en même temps.

Avec **Voir qui est inscrit**, chaque bénévole qui a une place confirmée voit, créneau par créneau, le prénom et l'initiale du nom de ceux qui ont choisi d'afficher leur nom, et le nombre des autres.

![Encadré « Qui est inscrit » de la page « Mes inscriptions » d'une bénévole : pour chacun de ses créneaux confirmés, les prénoms et initiales des bénévoles qui affichent leur nom et le nombre des autres, puis le choix « Visibilité » entre son nom et « Bénévole anonyme »](/doc-img/public-roster-card.png)

Un point à dire à votre équipe : choisir son nom sous **Visibilité**, dans le formulaire d'inscription, ne suffit pas toujours à l'afficher. Il n'apparaît qu'une fois ce choix enregistré depuis la page **Mes inscriptions** de la personne, dont le lien est dans ses emails. Demandez à vos bénévoles de s'inscrire depuis cette page : leur nom s'affiche alors tout de suite. Sans cela, les autres lisent seulement « 1 autre bénévole, sans nom affiché ». C'est voulu : personne ne peut faire afficher le nom de quelqu'un d'autre en tapant son adresse (voir [Qui est inscrit](ma-page-personnelle.md#qui-est-inscrit)).

## Ce que vous voyez

Le **Planning de la semaine** affiche une ligne par tâche, avec les prénoms de ceux qui la tiennent et le nombre de places prises, à côté de vos lignes de présence. Il s'imprime, et se télécharge en CSV (voir [Documents à imprimer](rapports-badges-et-resume.md#documents-a-imprimer)).

![Planning de la semaine de l'épicerie en mode affiche : en haut, les deux lignes « Caisse et accueil » avec les prénoms du mardi, du jeudi et du samedi ; en dessous, une ligne par tâche, « Commandes fournisseurs » (Céline R.), « Inventaire du frigo » (Bastien M.) et « Affiches et lettre d'info » (Henri P.), chacune avec le libellé « Semaine du 14 décembre » et un nom dans la colonne du lundi](/doc-img/admin-tasks-week.png)

On y lit d'un coup d'œil qui est là et qui fait quoi : Bastien est à la caisse mardi et tient l'inventaire cette semaine.

## Avant de créer vos postes

- **Le nom d'un poste est public.** La page d'inscription s'ouvre à toute personne qui en a le lien, et les noms des postes y sont lisibles. Un nom de tâche ne doit permettre d'identifier ni une personne ni une affaire : un code ou un intitulé général suffit.
- **Seuls les organisateurs créent les postes.** Un bénévole ne modifie que ses propres inscriptions, ce qui évite les modifications accidentelles. Si plusieurs personnes doivent ajouter des tâches, donnez-leur un accès d'organisateur (voir [L'équipe d'organisation](equipe-d-organisation.md)).
- **La tâche se lit à la semaine**, pas heure par heure : le planning dit qui tient une tâche cette semaine, et quand chacun est présent.

## Ce que cette organisation ne fait pas

benevol.app sait qui a pris quelle tâche. Il ne suit pas son avancement : ni étapes, ni notes de travail, ni tâche marquée comme terminée. La [liste de tâches d'un poste](gerer-les-postes.md#donner-des-taches-a-un-poste) est autre chose : un pense-bête à cocher pendant un créneau, le même chaque fois. Pour suivre un travail, gardez l'outil que votre équipe utilise déjà.

## Essayer sans déranger votre équipe

Faites l'essai sur un événement à part, avec un titre qui dit que c'est un essai, trois ou quatre tâches et une semaine de créneaux. Inscrivez-vous avec deux de vos adresses, puis vérifiez :

1. une inscription qui réunit une présence et une tâche aux mêmes heures est acceptée ;
2. une tâche dont toutes les places sont prises refuse l'inscription suivante ;
3. le Planning de la semaine affiche une ligne par tâche ;
4. le nom d'un inscrit apparaît aux autres après une inscription faite depuis **Mes inscriptions**.

Supprimez ensuite l'événement d'essai (voir [Archiver ou supprimer un événement](archiver-ou-supprimer-un-evenement.md)).

## Questions fréquentes

### Faut-il un créneau de tâche pour chaque demi-journée ?

Non. Un créneau par semaine et par tâche suffit, puisque les présences disent déjà quand chacun vient. Reprendre toute la grille horaire pour chaque tâche multiplierait les créneaux sans rien apprendre de plus.

### Peut-on laisser les bénévoles écrire eux-mêmes leur tâche ?

Une [question aux bénévoles](questions-aux-benevoles.md) de type texte ou à choix enregistre une réponse par bénévole pour tout l'événement, lisible par les organisateurs. Elle convient quand chacun garde la même tâche d'un bout à l'autre. Quand les tâches changent d'une semaine à l'autre, un poste par tâche est plus juste.

### Peut-on autoriser tous les chevauchements plutôt que de régler chaque poste ?

Oui. L'option **Créneaux qui se chevauchent** de l'événement les autorise pour tous les postes. Régler le cumul poste par poste garde le refus entre deux présences aux mêmes heures.
