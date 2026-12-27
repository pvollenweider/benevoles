---
roles: [admin]
group: jour-j
order: 20
summary: Les plannings et listes à imprimer, les badges des bénévoles, le résumé pour faire le bilan et l'archive complète d'un événement.
related: [presences-le-jour-j, exporter-et-conserver-ses-donnees, questions-aux-benevoles]
legacy: [admin#exports, admin#rapports, admin#badges, admin#resume-de-l-evenement]
aliases: []
---

# Documents à imprimer, badges et résumé

<!-- video: EVENT_REPORTS -->

## Documents à imprimer

**Événements**, puis l'événement, puis l'onglet **Documents**. Des documents à imprimer ou enregistrer en PDF depuis le navigateur, chacun ouvert dans un nouvel onglet ; l'archive de l'événement se télécharge :

![Page « Documents à imprimer » d'un événement : les plannings à remettre aux bénévoles (par jour, par poste, de la semaine et sa version CSV, individuel), puis la section réservée aux organisateurs, qui commence par l'export complet](/doc-img/admin-print.png)

| Document | Contenu | Pour qui |
|---|---|---|
| Planning par jour | pour chaque jour, la frise des postes avec les prénoms dans les créneaux, puis le détail avec les places libres ; une journée de nombreux créneaux courts est découpée en tranches de 6 heures avec une vue d'ensemble, sans tableau de détail | affichage, bénévoles |
| Planning par poste | une page par poste : ses créneaux, ses bénévoles, son responsable de secteur ; une frise seulement lorsque des créneaux se chevauchent ou portent plusieurs libellés, et une journée dense découpée en tranches de 6 heures | chaque responsable |
| Planning de la semaine | une page par semaine : les jours où un créneau est prévu en colonnes, les horaires en lignes, chacun précédé de son poste quand il y en a plusieurs, et dans chaque case le prénom et l'initiale du nom des confirmés, avec en bas à droite le nombre d'inscrits sur les places (« 1/3 ») quand le créneau n'est pas complet ; existe aussi en CSV, le même tableau pour un tableur | affichage, permanences |
| Planning individuel | une page par bénévole : ses contacts réunis une fois en haut (contact du créneau ou contact le jour J avec la phrase sur les numéros d'urgence, responsable du poste), puis un tableau par journée avec l'horaire, le poste et les coéquipiers ; les créneaux qui se suivent sur le même poste sont réunis | à remettre à l'arrivée |
| Export complet | le planning en frise par jour, le récapitulatif par poste et la liste des bénévoles avec leurs coordonnées (en couleur) ; une journée de nombreux créneaux courts y est découpée comme dans le Planning par jour, et son récapitulatif par poste n'est pas repris | organisateurs seulement (téléphones et emails) |
| Feuille de présence | par créneau, une case à cocher par bénévole (déjà cochée si la présence a été marquée dans l'application), son téléphone, heure d'arrivée, remarque, et des lignes vides pour les arrivées imprévues | organisateurs |
| Liste avec téléphones | un tableau avec une ligne par bénévole (nom en gras, téléphone, email) et une colonne par jour de l'événement ; les créneaux qui se suivent sur le même poste sont réunis sur une ligne | organisateurs seulement |
| Synthèse des réponses | par question posée aux bénévoles, le nombre de réponses des confirmés et des personnes en attente, sans nom ni coordonnées (voir [Synthèse des réponses](questions-aux-benevoles.md#synthese-des-reponses)) | organisateurs, ou pour passer commande |
| Archive de l'événement (JSON) | un fichier téléchargé avec toutes les données de l'événement : paramètres, créneaux, inscriptions, pages, responsables, jalons et journal | vos archives, ou pour changer d'outil |

Dans les plannings par jour et par poste, la colonne **Effectif** ajoute « sous le minimum (2) » ou « minimum atteint » aux créneaux qui ont un minimum de personnes, avec une phrase qui l'explique sous le tableau. Sauf l'export complet, ces documents sont conçus pour le noir et blanc ; le logo de l'organisation, s'il y en a un, figure en gris à côté du titre. La feuille de présence en CSV se télécharge depuis les inscriptions (voir [Présences le jour J](presences-le-jour-j.md)). Les heures planifiées des membres n'y figurent jamais ; la liste avec téléphones porte la mention « Ne pas afficher ni distribuer ».

Sur une journée de nombreux créneaux courts (au moins douze créneaux d'une heure ou moins sur plus de huit heures, ou un créneau trop étroit à l'impression), le **Planning par jour**, le **Planning par poste** (lorsque sa frise est affichée) et l'**Export complet** sont découpés en tranches de 6 heures : une vue d'ensemble donne pour chaque créneau le nombre d'inscrits sur les places, puis chaque tranche montre les prénoms sur un axe assez large et, pour un créneau à places libres, son effectif. Dans le Planning par jour et l'Export complet, le tableau de détail de cette journée n'est pas repris, et le récapitulatif par poste de l'export complet ne l'est pas non plus ; le Planning par poste garde son tableau de détail. Dans le Planning par jour, les cases sont blanches quand le créneau est complet, hachurées clair quand il reste des places et hachurées dense quand personne n'est inscrit, avec une légende ; cette lecture reste valable en noir et blanc.

Dans le **Planning par poste**, la frise n'est imprimée que lorsqu'elle apporte une information que le tableau ne donne pas : des créneaux qui se chevauchent, ou plusieurs libellés le même jour. Un poste dont les créneaux se suivent avec un seul libellé n'affiche que son tableau de détail. La colonne **Créneau** y disparaît quand tous les libellés reprennent le nom du poste, et le nom du responsable de secteur reste en tête de page.

Le **Planning de la semaine** est fait pour les permanences : il montre une semaine entière sur une page A4 paysage. Chaque ligne est un horaire d'un poste, chaque colonne un jour où au moins un créneau est prévu : un jour sans rien de prévu n'a pas de colonne. Un tiret marque un jour qui n'a pas cet horaire. Comme dans le Planning par jour, une case est blanche quand le créneau est complet, hachurée clair quand il reste des places et hachurée dense quand personne n'est inscrit ; une case qui n'est pas complète le dit aussi par le nombre d'inscrits sur les places, « 1/3 », en bas à droite. Un créneau de nuit figure le jour où il commence. Pour une affiche, le bouton **Masquer le nombre d'inscrits**, en haut de la feuille, ne garde que les noms : plus de chiffres, de hachures ni de légende, et une case sans inscrit affiche un tiret ; **Afficher le nombre d'inscrits** les remet. Ce bouton ne s'imprime pas. Pour un événement qui s'étend sur plusieurs semaines du calendrier (du samedi 17 au dimanche 25 avril, par exemple), la feuille a une page par semaine, du lundi au dimanche : le lien **Tous les jours dans un seul tableau**, à côté, réunit tous les jours dans un seul tableau, avec une colonne par jour et une ligne par poste et horaire, sans saut de page entre les semaines ; **Une page par semaine** revient à la présentation d'origine. Ce lien est proposé jusqu'à 14 jours : au-delà, le tableau devient trop large et la feuille garde une page par semaine. Avec beaucoup de lignes, le tableau peut dépasser une page A4 : le lien **Mettre en page pour A3** règle la feuille en A3 paysage, avec un texte agrandi de 15 %, et une phrase au-dessus du tableau rappelle de choisir aussi A3 dans la fenêtre d'impression ; **Mettre en page pour A4** revient au format d'origine. Un poste qui a plusieurs lignes n'est jamais coupé entre deux pages. **Planning de la semaine (CSV)** télécharge le même tableau pour un tableur : pour chaque semaine, une ligne de titre, les jours datés en colonnes, puis une ligne par poste et horaire, chaque case avec les noms et le nombre d'inscrits sur les places. Ni téléphone ni email n'y figurent.

Un effectif encadré signale un créneau sous son minimum. La légende explique le cadre, qui disparaît en mode affiche avec les effectifs. Dans le CSV, la même case indique « sous le minimum (2) » après l'effectif.

La feuille et le CSV comptent uniquement les inscriptions confirmées. **Où manque-t-il du monde ?** compte aussi les demandes en attente qui réservent une place. Avec trois places, un minimum de deux, une inscription confirmée et une demande en attente, la feuille encadre donc `1/3` alors que le tableau de bord indique « minimum atteint ».

![Planning de la semaine d'une saison de permanences avec les jours en colonnes et les horaires par poste en lignes. Les cases donnent les prénoms et initiales. Un cadre autour de l'effectif 1/2 de la mise en rayon signale un créneau sous le minimum, comme l'explique la légende. Un tiret marque un jour sans créneau à cet horaire.](/doc-img/admin-print-week.png)

La même semaine avec **Masquer le nombre d'inscrits**, pour une affiche : les noms seuls, et un tiret dans une case sans inscrit comme pour un jour sans cet horaire.

![Planning de la semaine en mode affiche : la même semaine de permanences, avec seulement les prénoms et l'initiale du nom des bénévoles dans les cases, sans chiffres, sans hachures ni légende, et un tiret dans les cases sans inscrit](/doc-img/admin-print-week-names.png)

Et le début du fichier **Planning de la semaine (CSV)** pour cette semaine, tel qu'il s'ouvre dans un tableur (colonnes séparées par des points-virgules) :

```
Semaine du 30/11/2026 au 06/12/2026
Poste;Horaire;Mardi 01/12/2026;Mercredi 02/12/2026;Jeudi 03/12/2026;Samedi 05/12/2026
Caisse et accueil;09:00–12:00;;;;Gaëlle R., Henri P. (2/2)
Caisse et accueil;17:00–19:30;Aline D., Bastien M. (2/2);;David P., Elsa G. (2/2);
Mise en rayon;08:00–09:00;;;;Fabien M. (1/2) · sous le minimum (2)
Réception des livraisons;18:00–19:30;;Céline R. (1/2);;
```

Une case vide veut dire que ce jour-là n'a pas cet horaire ; un créneau sans inscrit s'écrit « aucun inscrit (0/2) ». Chaque semaine suivante commence par sa propre ligne « Semaine du … », après une ligne vide.

Dans le **Planning individuel**, les contacts ne sont écrits qu'une fois : contact du créneau, sinon contact le jour J de l'événement avec la phrase sur les numéros d'urgence, et nom du responsable du poste. Le lieu de rendez-vous, les consignes et les pages à lire avant le créneau sont regroupés par poste quand ils sont les mêmes pour tous ses créneaux ; s'ils diffèrent d'un créneau à l'autre du même poste, ils restent écrits à côté du créneau concerné. Le tableau de chaque journée réunit les créneaux qui se suivent sur le même poste et donne, pour chacun, l'horaire, le poste et les coéquipiers inscrits sur le même horaire.

La **Liste avec téléphones** se lit en paysage : une colonne par jour de l'événement, puis dans la première colonne le nom, le téléphone et l'email du bénévole. Chaque jour montre ses créneaux, l'horaire dans une colonne à part et le poste à côté ; un long nom de poste passe à la ligne dans sa colonne, sans jamais revenir sous l'horaire. Deux créneaux qui se suivent sur le même poste et le même jour sont réunis sur une ligne, par exemple « 10:00–14:00 ».

Dans un événement organisé par secteurs, le champ **Secteur** en haut de l'onglet **Documents** limite aux postes d'un secteur, ou à « Autres postes », les documents ci-dessus, les badges et le résumé de l'événement ; chaque document limité l'indique sous son titre (« Secteur : Parking »). L'archive de l'événement reste toujours complète. Un poste déplacé dans un autre secteur suit son nouveau secteur dès le document suivant.

## Badges

Dans l'onglet **Documents**, la section **Badges** imprime un badge d'identification par bénévole inscrit : prénom en grand et poste(s), toujours imprimés ; nom de famille et créneaux, cochés par défaut, peuvent être retirés. **Couleur du bandeau** : celle du poste (à défaut celle de l'événement), celle de l'événement, ou noir et blanc. Le logo de l'organisation, s'il y en a un, figure dans un coin de chaque badge (en gris avec le bandeau noir et blanc). Dix badges par feuille A4, à découper sur les pointillés. Filtre par **Poste**, et liste **Bénévole (réimpression)** pour réimprimer un badge perdu (deux homonymes y sont distingués par leur email) ; avec un poste choisi, seuls ses créneaux sur ce poste figurent sur le badge. Pas de photo ni de code QR : un badge peut être photographié ou perdu, il ne porte donc aucun lien vers les données du bénévole.

## Résumé de l'événement

Toujours dans l'onglet **Documents**, la section **Résumé de l'événement** (juste avant l'archive, et le bouton **Voir le résumé** en haut des pages de l'événement une fois celui-ci passé, tant qu'il n'est pas archivé) donne de quoi faire le bilan et préparer la prochaine édition :

- nombre de bénévoles distincts avec un créneau confirmé, dont ceux de retour et ceux pour la première fois (pas d'inscription active sur un événement antérieur de l'organisation) ;
- nombre de créneaux confirmés avec une présence enregistrée sur le total, avec une phrase explicite si le pointage n'a pas été utilisé ou seulement en partie ;
- heures prévues (le total des créneaux confirmés) et, parmi elles, les heures attestées (présence enregistrée), par exemple « 46 h prévues, dont 38 h attestées » ; une personne partie avant la fin est une participation dont la durée est inconnue : elle reste dans les heures prévues, n'atteste aucune heure et est comptée à part, en participations terminées avant la fin ; pour chaque bénévole, le temps de deux créneaux tenus en même temps (poste cumulable avec un autre créneau) n'est compté qu'une fois ;
- si votre organisation a fixé un taux horaire (voir [Valorisation du bénévolat](personnaliser-l-organisation.md#valorisation-du-benevolat)), la valeur estimée de ces heures, par exemple « 1 311,00 CHF pour les heures prévues, dont 1 083,00 CHF pour les heures attestées », avec le taux et la date où il a été fixé ; sans taux, cette ligne n'apparaît pas ;
- taux de remplissage global puis par poste, chiffres à l'appui (« 46 places occupées sur 52 ») ;
- la liste des créneaux restés incomplets, avec ceux restés sous leur minimum de personnes.

Tant que l'événement n'est pas terminé, un bandeau rappelle que ces chiffres sont provisoires. Mêmes règles de comptage que l'attestation de bénévolat et l'export « Heures par bénévole » (voir [Gérer les membres](gerer-les-membres.md)) : seules les inscriptions actives sur un créneau jamais annulé comptent, sans les [places hors bénévolat](suivre-les-inscriptions.md#places-hors-benevolat).
