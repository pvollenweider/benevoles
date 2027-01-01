# Vocabulaire des pages publiques

Les pages publiques parlent presque toujours de « bénévoles ». Selon le public, un autre mot est plus naturel. Cette charte fixe l'usage, sans réécrire les textes : on remplace un mot ou on ajoute un synonyme là où le contexte l'appelle.

## Les six mots

- **Bénévole** : le mot par défaut de l'interface. Menus, boutons, noms d'écran, emails et libellés cités entre « » ou en gras restent « bénévole ».
- **Membre** : le seul autre mot de l'interface, si l'organisation le choisit dans **Paramètres** (#1919). Il remplace « bénévole » uniquement sur les pages et dans les emails des personnes qui s'inscrivent. Les phrases sont dans `src/lib/registrant-word.ts` : on y ajoute une phrase entière quand le remplacement changerait le sens (« cherche des membres » se lirait comme un appel à adhérer).
- **Staff** : les festivals, les concerts et les gros événements, là où l'on dit « le staff du festival ».
- **Équipe** : le groupe, partout où l'on parle de « votre équipe » ou de « l'équipe d'accueil ».
- **Volontaires** : synonyme courant en France. Il ne doit jamais laisser croire à un contrat de volontariat, ni à un service civique.
- **Collaborateurs** : uniquement pour une équipe qui mêle salariés et bénévoles, par exemple « staff, bénévoles et collaborateurs ». Jamais pour désigner des bénévoles seuls : un bénévole n'est pas un salarié.

## Une activité

Un événement de type **Activité** (un cours, un atelier, une sortie, #2049) ne cherche pas de bénévoles. Sur ses pages et dans ses emails, on dit :

- **« activité »** à la place de « poste » et de « mission » ;
- **« personne »** ou **« personne inscrite »** à la place de « bénévole » ou de « membre » ;
- **« créneau »**, qui ne change pas.

Les phrases sont dans `messages/fr/activity.json` (pages et emails des personnes) et `messages/fr/activity/` (écrans d'organisation d'un événement). Sur ces écrans, « mission » devient « créneau » et « responsable de poste » devient « responsable d'activité ». Le planning, les inscriptions, les messages, la page des responsables et leurs emails sont faits ; les autres pages de l'événement suivent. Les écrans communs à tous les événements (tableau de bord, membres, paramètres) gardent « poste » et « bénévole ». « Un grand M E R C I » reste réservé au bénévolat.

## La convention des bénévoles

- Le texte que les bénévoles acceptent à l'inscription s'appelle **« convention des bénévoles »**, jamais « charte », dans l'interface, les emails, les guides et la documentation. Un organisateur peut choisir de n'en demander aucune : on dit alors qu'il n'y a pas de convention, et non que la charte est désactivée.
- Les identifiants du code et les noms de fichiers (`volunteerCharter`, `charterAcceptedAt`, `OrgCharterForm`) ne changent pas : la règle porte sur le texte visible.

## La page et son lien

- **« Mes inscriptions »** est le nom de la page du bénévole : le libellé du bouton qui l'ouvre, et dans une phrase « ta page « Mes inscriptions » ». On ne dit ni « ton espace », ni « ton compte », ni « ton tableau de bord ».
- **« lien personnel »** est le lien qui ouvre cette page. On l'emploie quand on parle du lien lui-même (« ton lien personnel », « renouveler ton lien personnel »), jamais pour nommer la page.

## Les heures et les durées

L'interface écrit une heure ou une durée de deux façons, selon la place.

- **Dans une phrase**, avec des espaces : « 9 h », « 9 h 30 », « 2 h 30 de mission ». C'est la forme des messages, des alertes, des emails et des résumés.
- **Dans une grille, une liste ou une étiquette**, en forme compacte : « 9h », « 9h30 », « 3h30 ». C'est la forme de la frise, des feuilles imprimables, des listes d'inscriptions et de l'heure d'enregistrement d'un formulaire.
- **Une plage horaire dans une liste** s'écrit « 10:00–12:00 ».
- Jamais de décimale (« 3,5 h ») ni de minutes seules après une heure ronde (« 9 h 00 »).

Un nouveau texte reprend la forme de son contexte et la fonction qui existe déjà à côté (`fmtDuration`, `fmt`, `fmtHour`, `fmtRange`), sans en écrire une nouvelle.

## Garde-fous

- Les écrans d'organisation, leurs emails, les guides, les PDF et tout libellé d'interface cité restent « bénévole ». Une page ou un email lu par une personne inscrite prend le mot de l'organisation, jamais « bénévole » écrit en dur (`registrant-word-guard.test.ts` échoue sinon).
- Une page reste lisible et naturelle : au plus quelques occurrences des synonymes, là où un organisateur de ce public les dirait. Pas de bourrage de mots-clés, pas de nouveaux paragraphes.
- Les vidéos ne sont pas régénérées : la charte s'applique à leur prochaine création ou régénération.

## Exemples

Justes :

- « Le staff du festival se relaie à la buvette. »
- « Votre équipe d'accueil choisit ses créneaux depuis un lien. »
- « Les volontaires de la course tiennent le ravitaillement. »

Faux :

- « Nos collaborateurs bénévoles » pour des bénévoles seuls : un bénévole n'est pas un salarié.
