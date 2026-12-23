# Ne plus pouvoir tenir sa permanence

**Identifiant stable :** `VOLUNTEER_REGULAR_LEAVE`

Public bénévole, format téléphone. Personnages et association fictifs.

## Accroche

Tu tiens une permanence régulière, mais tu ne pourras plus venir ? Préviens l’équipe en une fois, sans annuler tes dates une par une.

## La situation de Léa

Léa vient à l’épicerie le deuxième jeudi du mois. À partir d’avril, elle ne pourra plus. Elle ouvre la page de toutes ses inscriptions, avec son lien personnel. Elle descend jusqu’à Tes absences.

## Choisir la période

Elle choisit Indiquer une absence. Elle met le premier avril, puis le trente juin, la fin de la saison. Aucun motif n’est demandé.

## Vérifier et confirmer

Avant de confirmer, elle voit ce qui sera annulé : ses dates d’avril, de mai et de juin. C’est bien cela. Elle confirme l’absence.

## Ce que Léa garde

L’organisation est prévenue, et ces places peuvent être reprises. Léa garde ses dates de janvier, de février et de mars.

## Nicolas propose sa série

Nicolas, lui, doit arrêter dès maintenant, et Sarah veut bien le remplacer. Sur la carte de sa permanence, il choisit Passer la série à quelqu’un d’autre. Il écrit l’adresse de Sarah et envoie la proposition. Tant qu’elle n’a pas accepté, les dates restent à lui.

## Sarah lit la proposition

Sarah reçoit un email. Elle ouvre la proposition, sans créer de compte. Elle voit toutes les dates qui passeraient à elle.

## Sarah accepte

Elle indique son nom, puis regarde ce qui se passera. Tout lui convient : elle accepte.

## Résultat

C’est fait, toutes les dates sont à Sarah. Les places n’ont jamais été libérées entre les deux.

## Conclusion

Retiens la différence : une absence libère tes dates, une passation les confie à quelqu’un. Merci de prévenir l’équipe !

## Préparation du tournage

- Organisation dédiée « Épicerie de Montvert » (`video-epicerie`), saison de janvier à juin de l’année suivante, permanence « Caisse et accueil » le 2e jeudi du mois (`scripts/seed-video-regular-volunteer.ts`).
- Un seed neuf avant chaque prise ; vérification du jeu fictif avant la revue audiovisuelle (`videos/lib/verify-regular-volunteer-review-fixture.ts`).
- Recorder : `videos/lib/record-regular-volunteer.ts`. Les emails montrés sont ceux reçus pendant la prise.
- Seed `volunteer-regular-leave` : Léa et Nicolas ont déjà leurs six dates.
- L’application n’a pas d’arrêt « à partir d’une date » : « Ne plus venir » annule toutes les dates à venir, une passation les transmet toutes. Une absence jusqu’à la fin de la saison est la réponse exacte pour arrêter à partir d’avril.
