---
roles: [admin]
group: publier
order: 30
summary: Ouvrir ou fermer les inscriptions d'un événement publié, à la main ou à une date programmée, en gardant le planning visible.
related: [publier-un-evenement, creer-un-evenement]
legacy: [admin#ouvrir-et-fermer-les-inscriptions]
aliases: []
---

# Ouvrir et fermer les inscriptions

<!-- video: EVENT_VISIBILITY_REGISTRATION_WINDOW -->

Publier rend le planning visible. Les inscriptions, elles, se règlent à part, dans la section **Inscriptions** du formulaire d'édition :

- **Inscriptions ouvertes** : décochez pour fermer les inscriptions tout en laissant le planning consultable. La page d'inscription affiche « Les inscriptions sont fermées pour le moment » et ne permet plus de choisir de créneau.
- **Ouverture programmée** (facultatif) : avant cette date et heure, la page annonce « Les inscriptions ouvrent le… » et refuse les inscriptions.
- **Fermeture programmée** (facultatif) : à partir de cette date et heure, les inscriptions sont terminées. Tant qu'elles sont ouvertes, la page d'inscription indique jusqu'à quand.

Les heures sont celles du fuseau de l'organisation. Quand la case **Inscriptions ouvertes** est décochée, elle l'emporte sur les dates. Une fois les inscriptions fermées, la liste d'attente ne propose plus de place ; une place déjà proposée reste confirmable pendant son délai. Les volontaires déjà inscrits gardent leur lien personnel pour consulter, modifier ou annuler.

Une copie d'événement ou un événement créé depuis un modèle démarre avec les inscriptions fermées. Ouvrez-les quand le planning est prêt.

## Ouvrir les créneaux au fil des semaines (bêta)

Pour une activité longue (une épicerie sur l'année, un tour de nettoyage, une saison de permanences), cochez **Ouvrir les créneaux au fil des semaines** dans la même section, puis indiquez le nombre de **semaines à l'avance**, entre 1 et 52 (6 par défaut). Le formulaire dit jusqu'à quel jour les créneaux sont ouverts aujourd'hui.

La page d'inscription ne montre alors que les créneaux jusqu'à ce jour-là, et la suite s'ouvre chaque jour, à minuit dans le fuseau de l'organisation. Une phrase sous le titre dit combien de semaines à l'avance les créneaux ouvrent et à partir de quelle date viendront les suivants. Une page qui affiche des centaines de créneaux vides paraît déserte ; quelques semaines remplies donnent envie de s'inscrire.

Ce qui ne change pas pour vous : le planning, la liste des inscriptions, les exports et l'ajout à la main montrent toutes les dates. Ce qui suit la fenêtre :

- personne ne peut s'inscrire à un créneau qui n'est pas encore ouvert, même par un lien de partage du créneau ;
- **Chercher des bénévoles** ne propose que les créneaux ouverts, et dit combien sont laissés de côté ;
- un bénévole inscrit à toutes les dates d'une permanence (« Venir chaque mardi ») garde sa série : ses prochaines dates sont ajoutées au fur et à mesure qu'elles ouvrent. Un email ne part que pour une date sans place ou en liste d'attente.

Les inscriptions déjà prises au-delà de la fenêtre (avant que vous la régliez, ou ajoutées à la main) restent valables, listes d'attente comprises.

