# Laisser un mot à l’équipe suivante

**Identifiant stable :** `TEAM_NOTES`

Public organisateur (« vous ») ; les bénévoles sont montrés à la troisième personne. Format téléphone. Personnages et association fictifs. Deux voix : Puck lance chaque étape, Kore explique.

## L’accroche (deuxième voix)

Dans une permanence, les équipes se suivent, mais se croisent rarement. Alors, comment passer le mot ?

## Activer le réglage

Avec les Mots entre équipes. C’est à vous de les activer : dans les Paramètres de l’événement, page Informations, cochez la case. Le choix s’enregistre tout seul.

## Une info à passer (deuxième voix)

Au café associatif, il n’y a plus de lait !

## Sarah écrit

Sarah termine son créneau au bar. Sur sa page Mes inscriptions, elle trouve les mots de l’équipe. Elle écrit ce qui manque, avec le jour de la livraison.

## Sarah laisse son mot

La page le rappelle : rien de personnel ou de sensible sur quelqu’un. Son mot sera signé de son prénom. Elle le laisse à l’équipe.

## L’équipe suivante (deuxième voix)

Et l’équipe suivante, comment le saura-t-elle ?

## Lucas lit

Lucas tient le créneau d’après, au même poste. Avant de venir, il ouvre sa page : le mot de Sarah est là. Il achètera du lait en route.

## Qui lit, et quand

Tous les bénévoles confirmés sur le poste peuvent lire ces mots, avant leur créneau et jusqu’à sept jours après. Les organisateurs aussi. Aucun email n’est envoyé.

## Garder la main (deuxième voix)

De votre côté, vous gardez la main sur tous les mots.

## Dans Jour J

Ils sont en bas de la page Jour J, rangés par poste. Un mot n’est plus utile ? Supprimez-le, et les bénévoles ne le verront plus.

## Conclusion (deuxième voix)

Chaque mot s’efface au bout de quatre-vingt-dix jours. Et la prochaine équipe arrive en sachant l’essentiel !

## Préparation du tournage

- Organisation dédiée « Café associatif de Montvert » (`video-cafe`), poste « Bar et accueil » (`scripts/seed-video-team-notes.ts`). Les Mots entre équipes sont désactivés au départ ; Noah a laissé un mot la semaine précédente.
- Le créneau de Sarah est en cours à l’heure de la prise : le seed refuse une prise avant 4 h ou après 22 h (heure de Zurich).
- Un seed neuf avant chaque prise. Recorder : `videos/lib/record-team-notes.ts` ; contrôle du jeu fictif avant la revue audiovisuelle : `videos/lib/verify-team-notes-review-fixture.ts`.
