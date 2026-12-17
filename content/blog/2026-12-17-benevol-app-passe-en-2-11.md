---
title: benevol.app passe en 2.11 : un assistant IA qui prépare, vous qui décidez
date: 2026-12-17
summary: Un assistant IA qui prépare messages et changements, le planning de la semaine en un tableau, une inscription mieux lue à l'écran.
image: /doc-img/admin-tasks-week.png
version: 2.11.0
---

La 2.11 ouvre en bêta une porte que plusieurs associations nous demandaient : travailler sur son planning avec un assistant IA. Elle soigne aussi le planning de la semaine, l'inscription avec un lecteur d'écran, et une vingtaine de détails, dont une partie corrigée par des contributeurs extérieurs au projet.

## Un assistant IA qui prépare, vous qui décidez (bêta)

Vous utilisez déjà Claude ou un autre assistant compatible MCP ? Vous pouvez maintenant l'autoriser à travailler sur votre organisation. Vous choisissez ses droits un par un sur une page d'autorisation, et vous lui retirez l'accès quand vous voulez dans **Paramètres › Assistants IA**.

Demandez-lui où il manque du monde ce week-end, et il le lit dans votre planning. Demandez-lui de relancer les bénévoles d'un créneau, et il prépare le message : vous le retrouvez dans **Messages**, vous le relisez, et c'est vous qui l'envoyez. Demandez-lui d'ajouter deux créneaux le samedi soir ou de préparer l'événement de l'an prochain, et il fait une proposition : une page montre l'avant et l'après, et rien ne change tant que vous n'avez pas cliqué sur « Appliquer ».

Les coordonnées et les réponses des bénévoles ne lui sont données que si un propriétaire l'accepte. Chaque appel est noté, et ce que l'assistant prépare sans être utilisé disparaît après 30 jours.

La fonction est en bêta : un propriétaire fait d'abord participer l'organisation dans les **Paramètres**, puis active les assistants.

→ [Assistants IA](/doc/assistants-ia)

## Le planning de la semaine, en un seul tableau

Un événement du samedi 17 au dimanche 25 avril donnait deux pages, dont une presque vide pour le dernier week-end. **Tous les jours dans un seul tableau** les réunit, et **Mettre en page pour A3** imprime une grande grille sur une page. Les créneaux qui n'ont pas encore leur minimum d'inscrits sont encadrés, et le CSV l'écrit en toutes lettres.

Une épicerie où chacun choisit ses heures puis se répartit le travail ? Le guide [Présences et tâches](/doc/presences-et-taches) montre comment lire qui fait quoi dans ce même tableau.

→ [Rapports, badges et résumé](/doc/rapports-badges-et-resume)

## Une inscription qui se lit à l'oreille

Nous avons fait le parcours d'inscription en entier avec VoiceOver et NVDA, et à 200 % et 400 % de zoom. Ce que nous avons trouvé est corrigé : un champ oublié est nommé en français sous le champ, la page de confirmation annonce que la demande est partie, et les boutons restent visibles avec un thème de contraste élevé de Windows. Les limites qui restent sont sur la page [Accessibilité](/accessibilite).

## Et aussi

- **Toutes les fonctionnalités, une par ligne** : [une page](/fonctionnalites/toutes) les liste avec ce qu'elles font, pour qui, et la page qui les explique, avec des filtres et une recherche.
- **« Se connecter » en haut du site** : un organisateur qui revient trouve son espace sans descendre au pied de la page.
- **Jour J** : « Ajouter un besoin » demande s'il s'agit d'aujourd'hui ou de demain, pour qu'un besoin de cette nuit, tapé à minuit moins dix, tombe au bon jour.
- **Sur téléphone**, une saison de permanences se parcourt mois par mois, et les dates s'affichent dès le premier écran.
- **Deux [guides pratiques](/ressources)** : valoriser les heures de bénévolat dans les comptes, et le planning des bénévoles face à la protection des données, pour la France et la Suisse.

## Merci aux contributeurs

Vingt-deux contributions de cette version viennent de personnes extérieures au projet. Merci à [@Kouakouy](https://github.com/Kouakouy), [@ines7777](https://github.com/ines7777), [@TaboubiManel](https://github.com/TaboubiManel), [@Julia-scripts](https://github.com/Julia-scripts), [@Marouan-ahoudi](https://github.com/Marouan-ahoudi), [@akx-vishnu](https://github.com/akx-vishnu) et [@flaviomartil](https://github.com/flaviomartil) : l'encadrement des créneaux sous leur minimum, les fuseaux horaires des organisations, la carte du calendrier, des singuliers et du nettoyage de code. Le détail est dans les [notes de la version](https://github.com/pvollenweider/benevoles/releases/tag/v2.11.0).

Envie de participer ? [Le guide de contribution](https://github.com/pvollenweider/benevoles/blob/main/CONTRIBUTING.md) s'ouvre sur « Contribuer en 10 minutes ».

## Pour les installations auto-hébergées

Les migrations ajoutent des tables et des colonnes sans rien retirer, par le Job habituel ou au démarrage. Les assistants IA restent fermés après la mise à jour : la marche à suivre pour les ouvrir est dans les [Nouveautés](/nouveautes#2.11.0).

## Et maintenant ?

Essayez l'assistant sur un événement à venir, et dites-nous ce qu'il vous fait gagner, ou perdre : [contact@benevol.app](mailto:contact@benevol.app). Tout le détail est dans les [Nouveautés](/nouveautes#2.11.0).

benevol.app vous rend service ? [Un avis de quelques minutes sur Capterra](https://reviews.capterra.com/products/new/e8375e2e-c922-446e-b311-504ef3570801?lang=fr) aide d'autres associations à le trouver. Et si vous voulez soutenir le projet, [vous pouvez nous offrir un café](https://buymeacoffee.com/benevol.app). L'hébergement, lui, est gratuit aujourd'hui.

À très vite,
L'équipe benevol.app
