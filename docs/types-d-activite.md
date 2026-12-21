# Une mécanique, plusieurs rythmes

Note de référence pour l'équipe (#1917, epic #1916). Elle dit ce qui est commun et ce qui change entre un festival, une opération saisonnière, une épicerie participative et un tour de garde. Les décisions sur le type d'activité (#1918) et sur le mot qui désigne les personnes (#1919) s'appuient sur elle, comme chaque ticket de l'epic. Le plan technique qui en découle est dans [`plan-activites-regulieres.md`](plan-activites-regulieres.md).

## Ce qui ne change pas

Partout, la même mécanique : des **postes**, des **créneaux** avec des places, des **inscriptions**, des rappels, une page du jour J, le pointage, l'attestation et les exports. Une permanence d'épicerie et la buvette d'un festival sont deux postes avec des créneaux ; une personne qui s'y inscrit a une inscription par créneau.

C'est pour cela que benevol.app peut servir les deux sans devenir deux produits : ce qui change, ce sont les mots, l'horizon de temps et la nature de l'engagement.

## Ce qui change

| | Festival, fête | Opération saisonnière | Épicerie, coopérative, café, cinéma associatif | Garde, astreinte, maraude |
|---|---|---|---|---|
| **Mots** | bénévole, staff | bénévole, équipe | membre, coopérateur, équipe | volontaire, équipe |
| **Horizon** | un week-end, préparé des mois avant | 3 à 4 semaines | toute l'année, par saison | toute l'année, souvent la nuit |
| **Engagement** | une fois, plusieurs créneaux | ponctuel, répété | un créneau fixe, parfois obligatoire (quota) | un tour de garde, joignable |
| **Ce qui compte** | recruter beaucoup, vite | remplir chaque jour | la régularité, la continuité | jamais seul, la qualification, le remplacement |
| **Rappels** | utiles : la date est unique | utiles | inutiles chaque semaine : la personne connaît son créneau | utiles pour un changement, pas pour la routine |
| **Communication** | de l'organisation vers les bénévoles | idem | aussi entre équipes qui se succèdent sans se croiser | passation entre équipes, astreinte joignable |

## Scénarios

- **Une épicerie participative** ouvre le mardi de 17 h à 20 h et le samedi matin. Chaque créneau a besoin de deux personnes, dont une formée à la caisse. Les mêmes membres tiennent le même créneau pendant des mois. Quand l'une part trois semaines en voyage, il faut la remplacer trois fois, pas une.
- **Un cinéma associatif** a des soirées dont l'horaire suit les séances : 19 h 30 un jour, 18 h et 20 h 45 le lendemain. Une personne formée à la projection est présente chaque soir.
- **Un abri de nuit** a besoin de deux personnes chaque nuit, de 20 h à 8 h. Une nuit avec une seule personne ne doit pas passer inaperçue jusqu'au soir même.
- **L'amicale d'un corps de sapeurs-pompiers volontaires** tient un tour d'astreinte le week-end : deux volontaires joignables du vendredi soir au lundi matin, sans être sur place.
- **La permanence d'une bibliothèque** est tenue par les trois mêmes personnes depuis des années, une par jour de semaine.
- **Un stand de papier cadeau** tourne trois semaines avant Noël, avec des créneaux chaque jour : c'est un événement court, il se remplit bien.

## Ce que les chiffres disent

Agrégats de production du 2026-12-21, lecture seule, espaces de test non exclus :

- 29 % des organisations ont au moins un événement de plus de 14 jours ; 76 n'utilisent la plateforme que pour cela.
- Ces événements longs portent 78 % des créneaux mais 21 % des inscriptions.
- Remplissage à 4 semaines : environ 75 % pour l'aide alimentaire et les maraudes, 55 % pour un cinéma associatif, 24 % pour les bars associatifs, 12 % pour les épiceries et coopératives, moins de 5 % pour les plannings ouverts sur un an d'un coup.

Deux causes se voient dans le produit : une personne ne peut pas s'inscrire à « tous les mardis » en une fois, et une année entière de créneaux est ouverte d'emblée.

## Garde-fous

- **Bénévole et salarié.** Un salarié n'est jamais présenté comme bénévole, et un bénévole n'est pas un salarié. Une place tenue par un salarié (#1929) ne compte pas dans les heures de bénévolat ni dans l'attestation.
- **Volontaire.** Le mot ne doit jamais laisser croire à un contrat de volontariat ni à un service civique (`docs/vocabulaire.md`).
- **Hors périmètre.** Le planning de salariés au sens du droit du travail (repos, heures supplémentaires, majorations), la paie et l'alerte en temps réel (bips, départ d'engin) ne sont pas le métier de benevol.app (`PRODUCT.md`).
- **Pas de configuration de plus que nécessaire.** Une activité ponctuelle reste aussi simple qu'aujourd'hui ; les options d'une activité régulière ne sont proposées que là où elles servent (#1359).
