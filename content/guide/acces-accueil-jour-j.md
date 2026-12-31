---
roles: [admin]
group: jour-j
order: 20
summary: Inviter une personne de l'accueil à marquer les présences d'un seul événement le jour J, puis révoquer son accès.
related: [presences-le-jour-j, equipe-d-organisation]
legacy: []
aliases: []
---

# Donner un accès accueil pour le jour J

> « Le jour de la fête, c'est Colette qui tient l'entrée. Elle n'a pas besoin de voir tout mon espace, seulement qui arrive. »
>
> Sacha, président d'un comité des fêtes

<!-- video: FRONT_DESK_ACCESS -->

Un **accès accueil** donne à une personne extérieure à votre équipe le droit de marquer les présences sur la page Jour J d'un seul événement. Elle n'a pas de compte organisateur : elle ne voit ni les autres événements, ni les membres, ni les paramètres de l'organisation.

## Ce que l'accès permet

Sur la page Jour J de cet événement, la personne peut marquer les présences, les absences et les départs avant la fin, exactement comme un organisateur sur cette page. Elle voit le nom et le téléphone des bénévoles attendus, les créneaux, leurs horaires et leurs contacts. Elle ne voit aucun email, aucune réponse aux questions et aucune note.

Si un poste a une [liste de tâches](gerer-les-postes.md#donner-des-taches-a-un-poste), elle la voit aussi sous le tableau et peut la cocher pour l'équipe.

Un organisateur ou un propriétaire garde ses droits habituels : l'accès accueil ne remplace pas l'équipe, il s'ajoute pour une personne et un événement.

## Inviter une personne

1. Ouvrez l'événement, puis sa page **Jour J**.
2. En bas de la page, ouvrez **Accès accueil** et remplissez le nom et l'email de la personne.
3. **Inviter** crée son accès et lui envoie un email avec un lien d'activation valable sept jours.

La personne choisit son mot de passe depuis ce lien, puis se connecte comme d'habitude. Elle arrive sur sa page **Accès accueil**, qui liste les événements auxquels elle a accès, avec un lien **Ouvrir le pointage**. Si elle n'a pas encore activé son compte, **Renvoyer l'invitation** lui envoie un nouveau lien ; le précédent ne fonctionne plus.

Une adresse ne peut recevoir un accès accueil que si elle n'est pas déjà un compte de l'organisation ni d'une autre organisation. Le message est le même dans tous les cas, sans dire si l'adresse existe.

## Ce que la personne voit

- Une page **Accès accueil** avec ses événements en cours, ou une phrase qui l'invite à s'adresser à la personne qui l'a invitée.
- La page Jour J de l'événement, sans les autres pages de l'événement et sans **Ajouter un besoin**.
- Rien d'autre de votre espace : ni tableau de bord, ni membres, ni paramètres.

Si son accès se termine pendant qu'elle a la page ouverte, le tableau disparaît et un message le dit, avec l'invitation à s'adresser à vous.

## Quand l'accès se termine

L'accès se termine à la fin du dernier jour de l'événement, dans le fuseau horaire de l'organisation. Un créneau de nuit qui se prolonge après minuit le dernier jour reste accessible jusqu'à 6 h le lendemain matin. Si vous changez la date de fin de l'événement, les accès encore en cours suivent la nouvelle date ; un accès déjà terminé ou révoqué ne revient pas, il faut inviter la personne à nouveau. Un événement archivé ferme l'accès immédiatement ; un événement déplacé à une autre date ne prolonge jamais l'accès au-delà de sa nouvelle fin.

Le compte de la personne est effacé 90 jours après la fin de son dernier accès ; pour lui redonner un accès plus tard, invitez-la de nouveau.

## Révoquer un accès

Dans **Accès accueil**, sur la ligne de la personne, **Révoquer** demande confirmation. L'accès est fermé tout de suite, même si la page est déjà ouverte. Le compte de la personne est conservé jusqu'à 90 jours après la fin de son dernier accès : pendant ce délai, vous pouvez lui redonner un accès au même événement en l'invitant de nouveau, avec le même email ; ensuite, invitez-la comme une nouvelle personne. Sa session reste ouverte : à la prochaine lecture ou action, la page Jour J lui indique que son accès a pris fin, et « Mes accès » ne montre plus aucun accès en cours.

L'état de chaque ligne est écrit en toutes lettres : **Actif**, **Invitation envoyée**, **Révoqué** ou **Expiré**, avec la date de fin de l'événement.

Voir aussi [les présences le jour J](presences-le-jour-j.md) et [l'équipe d'organisation](equipe-d-organisation.md).
