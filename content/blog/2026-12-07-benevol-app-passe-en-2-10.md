---
title: benevol.app passe en 2.10 : la semaine sur une page
date: 2026-12-07
summary: Un planning de la semaine sur une page, une formation en une heure, un an de permanences et les contributions de quatre personnes.
image: /doc-img/admin-print-week.png
version: 2.10.0
---

La 2.10 pense aux associations qui tournent toute l'année : épiceries participatives, distributions alimentaires, permanences d'accueil. Elle corrige aussi une trentaine de détails, dont beaucoup ont été trouvés et réparés par des contributeurs extérieurs au projet.

## Le planning de la semaine, sur une page

Vous affichez le planning dans le local ? Une nouvelle feuille montre une semaine entière sur une page : les jours en colonnes, les horaires en lignes, et dans chaque case le prénom et l'initiale des inscrits, avec leur nombre sur les places (« 2/3 »). Avec plusieurs postes, le poste figure en tête de chaque ligne.

Le même tableau se télécharge en CSV, pour le retravailler dans un tableur.

→ [Rapports, badges et résumé](/doc/rapports-badges-et-resume)

## Un an de permanences d'emblée

Les modèles d'activité régulière (épicerie participative, distribution alimentaire, permanence d'accueil, repair café) créaient 13 semaines de créneaux. Ils en créent maintenant un an. Une activité qui tourne toute l'année n'a plus à être prolongée, et la page publique propose tout de suite un bouton par mois.

→ [Permanences récurrentes](/doc/permanences-recurrentes)
▶ Vidéo : [Des bénévoles chaque semaine, sans refaire le planning](/videos/RECURRING_PRESENTATION)

## Se former en une heure

Un nouveau membre du comité reprend le planning ? La page [Se former](/se-former) enchaîne treize vidéos dans l'ordre d'une première activité, de la mise en place de l'espace au bilan. Comptez moins d'une heure.

▶ Vidéo : [benevol.app en deux minutes](/videos/PRODUCT_PRESENTATION)

## Archiver d'un coup les événements terminés

Après une saison, le tableau de bord affichait une ligne par événement terminé. À partir de deux événements terminés depuis plus de 30 jours et toujours publiés, il n'y en a plus qu'une : « Les archiver… ». Une confirmation les liste, tous cochés, et vous décochez ceux que vous voulez garder. Dans la liste des événements, les archivés sont repliés, et chacun a un bouton « Désarchiver ».

→ [Archiver ou supprimer un événement](/doc/archiver-ou-supprimer-un-evenement)

## Des messages qui disent ce qui se passe

Plusieurs pages annonçaient un problème de connexion ou un lien mort alors que ce n'était pas le cas.

- **À l'inscription** : un refus pour l'âge, un poste réservé ou un événement retiré dit pourquoi, au lieu de proposer de réessayer.
- **Sur la page d'un responsable** : « Lien introuvable » ne s'affiche plus que pour un lien qui ne marche plus. Trop de tentatives depuis le même Wi-Fi, une erreur du serveur ou une connexion perdue ont chacun leur message, avec un bouton « Réessayer ».
- **Après une confirmation** : quand un bénévole obtient une place sur un créneau et la liste d'attente sur un autre, la page le dit, et plus seulement l'email.

## Et aussi

- **Import de membres** : un CSV séparé par des points-virgules est lu, y compris celui qu'Excel enregistre en français. « Mettre à jour » ne vide plus le téléphone ni les étiquettes quand le fichier ne les donne pas.
- **Hors de Suisse** : le jour d'un créneau s'affiche correctement à l'ouest de l'heure UTC. À Montréal, un créneau du 14 juin s'affichait « samedi 13 juin ».
- **À l'accueil** : une page d'aide pour la personne qui pointe les présences. → [Pointer les présences à l'accueil](/doc/pointer-les-presences-a-l-accueil)
- **Des pages publiques redessinées** : l'accueil, le blog, les [Nouveautés](/nouveautes), et une page [benevol.app en chiffres](/chiffres).

## Merci aux contributeurs

Trente contributions de cette version viennent de personnes extérieures au projet. Merci à [@akx-vishnu](https://github.com/akx-vishnu), [@Kouakouy](https://github.com/Kouakouy), [@Beehtrix](https://github.com/Beehtrix) et [@maghen-rostant](https://github.com/maghen-rostant) : des corrections sur l'inscription, l'import de membres et la page des responsables, des tests et du nettoyage de code. Le détail de leurs contributions est dans les [notes de la version](https://github.com/pvollenweider/benevoles/releases/tag/v2.10.0).

Envie de participer ? [Le guide de contribution](https://github.com/pvollenweider/benevoles/blob/main/CONTRIBUTING.md) s'ouvre sur « Contribuer en 10 minutes ».

## Pour les installations auto-hébergées

Aucune migration, aucune nouvelle variable : rien à changer, sur Kubernetes comme avec Docker Compose.

## Et maintenant ?

Imprimez le planning de votre semaine, et dites-nous ce qui vous manque : [contact@benevol.app](mailto:contact@benevol.app). Tout le détail est dans les [Nouveautés](/nouveautes#2.10.0).

benevol.app vous rend service ? [Un avis de quelques minutes sur Capterra](https://reviews.capterra.com/products/new/e8375e2e-c922-446e-b311-504ef3570801?lang=fr) aide d'autres associations à le trouver. Et si vous voulez soutenir le projet, [vous pouvez nous offrir un café](https://buymeacoffee.com/benevol.app). Les deux font connaître benevol.app, agrandissent la communauté et nous aident à améliorer l'outil. L'hébergement, lui, est gratuit aujourd'hui.

À très vite,
L'équipe benevol.app
