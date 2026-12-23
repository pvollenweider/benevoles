# Tenir la même permanence chaque mois

**Identifiant stable :** `VOLUNTEER_REGULAR_SIGNUP`

Public bénévole, format téléphone. Personnages et association fictifs.

## Accroche

Tu aimerais tenir la même permanence chaque mois, sans te réinscrire à chaque fois ? Une seule inscription suffit.

## Choisir la première date

Léa veut aider à l’épicerie le deuxième jeudi du mois. Sur la page d’inscription, elle choisit la première date, en janvier. Puis elle continue.

## Cocher la série

Elle indique son nom et son adresse email. Ensuite, elle coche Venir le deuxième jeudi du mois. Cette case vaut pour toutes les dates suivantes, jusqu’à fin juin. Elle confirme son inscription.

## Confirmer par email

Pour l’instant, seule la date de janvier est retenue. Léa reçoit un email qui lui demande de confirmer les autres. Elle touche le bouton Confirmer.

## Vérifier et s’inscrire

Sa page rappelle le jour, l’horaire, le poste et la dernière date. Elle voit aussi combien de dates ont une place libre. Il ne reste qu’un geste : M’inscrire le deuxième jeudi du mois.

## Annuler une seule date

Toutes ses dates tiennent maintenant dans une seule carte. Léa ouvre la liste. En février, elle sera en vacances : elle annule seulement cette date. Les autres ne changent pas.

## Choisir ses rappels

Pour les rappels, c’est elle qui choisit. Elle peut n’en recevoir aucun, en recevoir un la veille, ou préférer un récapitulatif chaque mois. Son choix est enregistré tout de suite.

## Conclusion

Et si un jour elle veut tout arrêter, le bouton est en bas de la carte. Merci, et bonne permanence !

## Préparation du tournage

- Organisation dédiée « Épicerie de Montvert » (`video-epicerie`), saison de janvier à juin de l’année suivante, permanence « Caisse et accueil » le 2e jeudi du mois (`scripts/seed-video-regular-volunteer.ts`).
- Un seed neuf avant chaque prise ; vérification du jeu fictif avant la revue audiovisuelle (`videos/lib/verify-regular-volunteer-review-fixture.ts`).
- Recorder : `videos/lib/record-regular-volunteer.ts`. Les emails montrés sont ceux reçus pendant la prise.
- Seed `volunteer-regular-signup` : Léa n’est pas encore inscrite.
