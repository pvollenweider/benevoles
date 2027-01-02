# Changelog

Toutes les modifications notables de ce projet sont documentées ici.
Format basé sur [Keep a Changelog](https://keepachangelog.com/fr/1.0.0/).

<!-- Source de la page publique /nouveautes : versions publiées seulement, sections publiques
     seulement, et une puce terminée par le commentaire HTML « interne » en est écartée.
     Convention dans CONTRIBUTING.md, section « Le CHANGELOG et la page Nouveautés ». -->

---

## [Unreleased]

### Ajouté

- **L'application en anglais, en bêta** (#1981) : une fois l'organisation dans la bêta, un propriétaire coche « Proposer aussi l'anglais » dans **Paramètres**. Les pages d'inscription, « Mes inscriptions », les emails et l'espace d'organisation existent alors dans les deux langues. Chaque bénévole voit celle de son navigateur et peut en changer en bas de page, sans perdre son formulaire ; chaque organisateur choisit la sienne dans **Mon compte**. Les emails suivent la langue de la personne qui les reçoit. Ce que l'organisation écrit n'est pas traduit, et la documentation reste en français.
- **Cours et ateliers : le type « Activité »** (#2049) : un événement est du **Bénévolat** ou une **Activité**. Pour une activité, la page d'inscription, « Mes inscriptions » et les emails parlent d'activités et de personnes, plus de bénévoles ni de missions. La convention, les appels aux remplaçants, les tâches, les mots entre équipes et les limites de charge sont masqués, et les heures ne comptent pas comme du bénévolat. Le type se choisit à la création, se change à tout moment sans perdre vos réglages, et un propriétaire peut choisir celui des nouveaux événements. Vos événements existants restent du bénévolat. Deux guides l'expliquent : « Organiser des cours ou des ateliers » et « S'inscrire à un cours ». Pour éviter la confusion, « Activité régulière » s'appelle « Permanences régulières » à la création d'un événement.
- **Places « Hors bénévolat »** (#1929) : pour un salarié, un stagiaire ou une personne en service civique, une case du formulaire « Inscription manuelle » ou une action sur les inscriptions sélectionnées marque la place. Elle reste prise et visible dans Jour J, mais ses heures ne comptent plus dans les heures de bénévolat, les bilans, le nombre de bénévoles ni l'attestation, qui le précise. La personne le voit sur sa page « Mes inscriptions ». Le tableau des présences (CSV) a une colonne de plus, la dernière.
- **Vidéo « Laisser un mot à l'équipe suivante »**, au format téléphone : activer les Mots entre équipes, laisser une info pratique pendant son créneau, la lire avant de venir, et supprimer un mot depuis Jour J.
- **Appels aux remplaçants** (#1927) : une option par événement. Les bénévoles inscrits cochent « Je peux dépanner » sur « Mes inscriptions » ; quand une place se libère, « Chercher des bénévoles » leur envoie en une fois un email avec un lien personnel, après un aperçu qui dit qui le reçoit, qui ne le reçoit pas et pourquoi. La première personne qui répond prend la place, ou fait une demande si le créneau est sur validation. La liste d'attente passe toujours d'abord, et un email encore en file est annulé si la place est prise entre-temps. **Auto-hébergement** : ajouter `/remplacement/* /api/public/remplacement/*` au filtre `@liens` du Caddyfile ([docs/auto-hebergement.md](docs/auto-hebergement.md)).
- **« Bénévoles » ou « membres »** (#1919) : dans **Paramètres**, un propriétaire choisit comment appeler les personnes qui s'inscrivent. Le mot « membre » remplace alors « bénévole » sur les pages qu'elles voient et dans leurs emails. Les écrans d'organisation, les PDF, l'attestation d'heures et le nom de la convention ne changent pas. Sans rien faire, tout reste « bénévole ».
- **Tâches d'un poste** (#1928) : dans « Gérer les postes », donnez à un poste une liste courte (« Ouvrir la caisse », « Fermer la chambre froide »). Les bénévoles confirmés la cochent pour leur créneau depuis « Mes inscriptions », de 30 minutes avant le début à 7 jours après la fin. Jour J montre, par créneau, ce qui n'est pas coché. Le nom de la personne qui coche n'est pas enregistré, et les coches sont effacées après 90 jours.
- **Votre mot à l'équipe d'un poste** (#1928) : avec les Mots entre équipes, vous écrivez à l'équipe d'un poste depuis Jour J, par exemple « La chambre froide est réparée ». Elle le lit sur sa page « Mes inscriptions », signé du nom de votre association. Si l'info ne peut pas attendre, « Envoyer par email » ouvre « Écrire aux bénévoles » avec le poste et le texte déjà remplis ; rien ne part sans vous.
- **Adresse des visiteurs dans « Santé du service »** : pour les installations auto-hébergées, une ligne prévient quand le proxy cache l'adresse des visiteurs, qui partagent alors tous les mêmes limites de débit. `SECURITY.md` précise aussi qu'une version plus ancienne que la dernière ne reçoit aucun correctif, avec la marche à suivre depuis une 2.x.
- **Site public en anglais, préparé et fermé** (#1981) : l'accueil, les fonctionnalités, les tarifs, la demande d'espace, l'accessibilité et les pages légales existent sous `/en`. L'opérateur les relit puis les ouvre depuis « Fonctions bêta ». Tant que c'est fermé, rien ne change pour les visiteurs. <!-- interne -->
- **Les guides des bénévoles en anglais** (#1981, avec le site public en anglais, fermé) : treize guides et les deux pages d'accueil de la documentation existent sous `/en/doc`. Les autres guides y sont listés avec un titre anglais et la mention « in French ». Une fois le site anglais ouvert, les liens d'aide des pages et des emails en anglais mènent au guide anglais, à la bonne section. Les captures montrent encore l'écran français. <!-- interne -->
- **Les guides de départ des organisateurs en anglais** (#1981, avec le site public en anglais, fermé) : dix guides, de la demande d'espace aux présences le jour J. Le guide des organisateurs, les fonctionnalités, les tarifs et les liens d'aide mènent à ces pages. Les écrans anglais disent partout « Organisers' area ». <!-- interne -->
- **Tous les guides des organisateurs en anglais** (#1981, avec le site public en anglais, fermé) : les 37 guides restants sont traduits, et la documentation anglaise est complète. Les captures et les vidéos sont encore en français. L'email de bienvenue d'un nouvel espace, et celui qui annonce l'anonymisation d'anciens événements, mènent aux guides anglais quand ils sont écrits en anglais. L'aide d'une condition d'accès par une réponse cite le libellé exact de la page d'inscription. <!-- interne -->
- **Les tutoriels vidéo en anglais** (#1981, avec le site public en anglais, fermé) : les 75 vidéos publiées ont une page sous `/en/videos`, avec des sous-titres, une transcription, un résumé et des étapes en anglais. L'image et la voix restent en français ; les sous-titres donnent le nom anglais des boutons, et une phrase au-dessus de la vidéo le dit. Les guides anglais montrent de nouveau les vidéos, aux mêmes endroits que les guides français. <!-- interne -->
- **Les captures des guides en anglais** (#1981, avec le site public en anglais, fermé) : les 71 images de la documentation existent aussi en anglais, sur le même événement de démonstration traduit. Les guides, l'accueil et les pages de présentation en anglais les montrent. La CI demande les deux langues quand un écran change. <!-- interne -->
- **En français et en anglais, pour tout le monde** (#1981) : la langue n'est plus une fonction bêta. Un bouton en haut de chaque page d'inscription et de chaque page personnelle change la langue, sans perdre le formulaire. Une page s'ouvre dans la langue de l'événement, sinon dans celle de l'organisation, et plus dans celle du navigateur. Dans **Paramètres**, « Langue par défaut » remplace « Proposer aussi l'anglais ». Les moteurs de recherche trouvent chaque page dans les deux langues, et `?lang=en` ouvre un événement en anglais pour qui n'a pas encore choisi sa langue.

### Modifié

- **Textes anglais des bénévoles plus naturels** (#1981, bêta) : l'accord sur les données, le rappel du jour même, l'explication de la liste d'attente et trois modèles de message. <!-- interne -->
- **Votre langue dans « Mon compte »** (#1981, bêta) : quand l'organisation propose l'anglais, la langue choisie dans « Mon compte » s'applique à tous vos écrans d'organisation, sinon celle du navigateur, sinon le français. Les pages de connexion, d'invitation et de nouveau mot de passe suivent la langue du navigateur.
- **Langue par défaut, et langue d'un événement** (#1981, bêta) : dans **Paramètres**, choisissez la langue affichée quand le navigateur ne demande ni le français ni l'anglais. Dans les informations d'un événement, fixez au besoin la langue de sa page d'inscription. Le choix de la personne passe toujours avant. Les pages de connexion, d'invitation et de mot de passe ont un lien pour changer de langue, et un bénévole qui change de langue sur sa page personnelle reçoit aussi ses emails suivants dans cette langue.
- **Convention des bénévoles par défaut plus simple** : le texte fourni avec l'application tient en trois parties, « Ton engagement », « Notre engagement » et « Les assurances », et s'adresse aux bénévoles sans jargon. Le paragraphe sur les assurances ne dépend plus d'un pays : il dit ce que l'association fournit et ce que chacun doit vérifier. Il s'applique aux prochaines inscriptions des organisations qui n'ont jamais enregistré de convention. Un texte déjà enregistré ne change pas : **Réinitialiser la convention par défaut**, puis **Enregistrer**, donne le nouveau. Les inscriptions déjà faites gardent la preuve du texte accepté.
- **Le nom de votre association pour les bénévoles** : leurs pages et leurs emails écrivent le nom de votre espace au lieu de « l'organisation ». Par exemple « Contacter Les Amis du Parc » ou « Ton inscription à ce créneau pour Fête du parc a été annulée par Les Amis du Parc ». Les emails « Demande reçue » et « demande non retenue » sont aussi signés de ce nom. Quand le nom n'apporte rien, la phrase est plus courte : « Tu recevras la réponse par email. »
- **Annuler un créneau : le jour et l'heure dans la question** : avant de confirmer, la page dit quel créneau est annulé, par exemple « Tu veux annuler le créneau Bar du samedi 4 juillet, de 10h à 12h ? ». Un créneau de nuit dit qu'il finit « le lendemain », dans la question et dans le résultat. Au lecteur d'écran, les boutons d'annulation, les activités régulières et les dates de « Toutes mes inscriptions » disent aussi les heures.
- **Visibilité** : à l'inscription, quand l'événement montre qui est inscrit, chacun choisit comment les autres le voient : « Aline M. » ou « Bénévole anonyme ». Ce choix clair remplace la longue case à cocher, et les détails sont dans le guide. Sur « Mes inscriptions », le même choix remplace l'interrupteur ; il est validé par « Enregistrer ».
- **Des phrases plus simples et plus amicales** : les pages et les emails des bénévoles, et quelques écrans d'organisation, disent ce qui se passe et quoi faire, sans mise en garde inutile. Par exemple « Plus qu'un clic pour confirmer tes places », « Le créneau « Bar » est ouvert à partir de 18 ans » ou « Ton programme serait trop chargé ». Les règles (âge, pauses, chevauchements, accords) ne changent pas.
- **Informations légales sur les pages ouvertes depuis un email** : confirmer une inscription, prendre une place libérée, répondre à un appel ou dire « Je ne peux pas » montrent en bas de page un lien discret vers les CGU, la confidentialité et l'accessibilité.
- **Confirmer son inscription avec un lecteur d'écran** : après « Confirmer mon inscription », le résultat est annoncé.
- **Deux vidéos refilmées** sur l'écran actuel de création : « Préparer, publier et partager un planning bénévole » et « Des bénévoles chaque semaine, sans refaire le planning » montrent le choix entre un événement ponctuel et une activité régulière.
- **Catalogue de textes des bénévoles** (#648, #1981) : les pages des bénévoles, leurs emails et les réponses du serveur prennent leurs textes dans des fichiers à part (`messages/fr/`), sans changement à l'écran. Des tests repèrent un texte oublié dans les parties converties. C'est la base d'autres langues et des phrases propres aux activités. Les dates restent écrites en français dans le code, et les écrans d'organisation ne sont pas encore convertis. <!-- interne -->
- **Catalogue de textes, écrans d'un événement** (#1981) : le tableau de bord, la liste des événements, la création, l'accueil, les paramètres, la duplication et la vérification avant publication prennent leurs textes dans des fichiers à part, un par vue, sans un mot changé. <!-- interne -->
- **Catalogue de textes, planning** (#1981) : les créneaux, les séries et permanences récurrentes, les postes, les secteurs, les lieux, « Où manque-t-il du monde ? », les responsables et le partage d'un créneau prennent aussi leurs textes dans des fichiers à part, sans un mot changé. <!-- interne -->
- **Catalogue de textes, inscriptions et Jour J** (#1981) : les inscriptions, les échanges, les passations et les séries, « Chercher des bénévoles », « Appeler les remplaçants », Jour J, les mots des équipes, les tâches et l'accès accueil prennent aussi leurs textes dans des fichiers à part, sans un mot changé. <!-- interne -->
- **Catalogue de textes, messages et pages d'un événement** (#1981) : les messages, les rappels, les invitations, les liens par groupe et l'intégration, les questions, les pages d'information, les documents à imprimer et le journal prennent aussi leurs textes dans des fichiers à part, sans un mot changé. <!-- interne -->
- **Catalogue de textes, membres et disponibilités** (#1981) : la liste et la fiche des membres, l'import, les absences, la fusion, les doublons, l'attestation, le bilan, les disponibilités demandées pour un événement et la relecture d'une proposition d'assistant prennent aussi leurs textes dans des fichiers à part, sans un mot changé. <!-- interne -->
- **Catalogue de textes, paramètres et comptes** (#1981) : les paramètres de l'organisation, l'équipe, les emails, les modèles de messages, le journal d'activité, les assistants IA, la recherche, le compte, l'agenda, la double authentification et les pages de connexion prennent aussi leurs textes dans des fichiers à part, sans un mot changé. <!-- interne -->
- **Catalogue de textes, affectations** (#1981) : les affectations en brouillon, les propositions d'affectations, l'affectation selon les disponibilités, l'aperçu de la page publique et les pièces communes des écrans (confirmations, liens d'aide, « Aller au contenu ») prennent aussi leurs textes dans des fichiers à part, sans un mot changé. <!-- interne -->
- **Catalogue de textes, espace super admin** (#1981) : les statistiques, les organisations, la vérification d'inactivité, les inscriptions et blocages, les communications, la santé du service, le journal, la bêta, les avis sur les vidéos et le profil prennent aussi leurs textes dans des fichiers à part, sans un mot changé. <!-- interne -->
- **Dates et heures** (#1981) : une seule fonction, `dateText` (`src/lib/dates.ts`), écrit les jours et les heures ; elle demande toujours le fuseau horaire, et un test refuse une date écrite ailleurs. Une deuxième langue les changera toutes d'un coup. <!-- interne -->
- **Catalogue de textes, confirmations** (#1981) : ce qu'une action va faire, dit avant de confirmer (supprimer un créneau, retirer des bénévoles, effacer un membre, suspendre une organisation…), prend aussi ses textes dans des fichiers à part, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, étapes d'un événement** (#1981) : ce qu'il reste à faire, la vérification avant publication, « À traiter », « Ce qui demande votre attention » et le résumé d'une duplication prennent aussi leurs textes dans des fichiers à part, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, journaux** (#1981) : les phrases du journal d'un événement, son récit, les noms de ses champs et de leurs valeurs, et les décisions du journal super admin sont aussi dans des fichiers à part, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, membres et invitations** (#1981) : les phrases des absences d'un membre, de sa chronologie, des fiches fusionnées ou effacées, des actions groupées, des doublons et des résultats d'invitation sont aussi dans des fichiers à part, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, protection des pauses et de la charge** (#1981) : les libellés, aides, repères, résumés et messages d'erreur des limites sont aussi dans un fichier à part, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, « Jour J », séries et mots entre équipes** (#1981) : les présences, les annonces, les séries et leurs passations, « Ajouter un besoin » et les mots entre équipes ont leurs phrases dans un fichier à part, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, proposition d'affectations** (#1981) : les états, les raisons, les erreurs du formulaire et l'historique d'une proposition ont leurs phrases dans le fichier de la page, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, disponibilités et créneaux** (#1981) : les disponibilités d'une personne pour un créneau, la confirmation d'un ajout sur un créneau complet ou fermé, « Appliquer au poste » et les champs d'un créneau ont leurs phrases dans le catalogue, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, questions et options** (#1981) : les questions posées aux bénévoles et leur synthèse, « Qui est inscrit », les échanges, les appels aux remplaçants et les fonctions bêta ont leurs phrases dans le catalogue, sans changement à l'écran. L'éditeur de questions retrouve le champ refusé par un code, plus par le texte de la phrase. <!-- interne -->
- **Catalogue de textes, messages et santé du service** (#1981) : le suivi des emails et des envois groupés, les rappels automatiques, les messages ciblés et programmés, « Chercher des bénévoles », les plafonds d'envoi et la page de santé ont leurs phrases dans le catalogue, sans changement à l'écran. Le formulaire des rappels reçoit un code de refus, plus une phrase toute faite. <!-- interne -->
- **Catalogue de textes, planning et page du responsable** (#1981) : les places et les minimums, les secteurs, les séries et les créneaux répétés, l'ordre des postes et des pages, les jalons, la liste des inscriptions, l'ajout à la main et la page du responsable de poste ou de secteur ont leurs phrases dans le catalogue, sans changement à l'écran. Un créneau refusé porte un code, plus une phrase toute faite. <!-- interne -->
- **Catalogue de textes, documents à imprimer et exports** (#1981) : les feuilles à imprimer, les badges, l'export complet, la semaine et les présences en tableur, l'agenda de l'équipe, le délai d'annulation, le repas sur le pouce, les tâches d'un poste et les lieux ont leurs phrases dans le catalogue, sans changement à l'écran ni sur le papier. <!-- interne -->
- **Catalogue de textes, heures et rythmes** (#1981) : « de 10h à 12h, jusqu'au lendemain », « samedi 4 juillet à 08:00 », « chaque mardi », les rappels d'une série et les places à pourvoir viennent du catalogue sur tous les écrans, sans changement à l'écran. Le test des textes donnés à une page d'organisateur vérifie aussi ceux qu'elle partage avec les bénévoles. <!-- interne -->
- **Catalogue de textes, barre de navigation et espace de l'opérateur** (#1981) : la barre du haut, le menu du compte, les statistiques, la charge par jour, la vérification d'inactivité et la validation automatique prennent leurs phrases dans le catalogue, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, écrans partagés de l'organisateur** (#1981) : les onglets de l'événement, les premiers pas, les messages d'échec d'une action, les règles de mot de passe, le bilan, les exports des membres, les absences et les variables des modèles de messages prennent leurs phrases dans le catalogue, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, emails des organisateurs** (#1981) : les emails aux organisateurs, aux responsables de secteur et à l'opérateur (inscription, désistement, réponses modifiées, minimum non atteint, adresses à vérifier, mot de passe, invitations, espace inutilisé…) prennent leurs phrases dans le catalogue, sans changement de texte. <!-- interne -->
- **Catalogue de textes, réponses du serveur sur les affectations** (#1981) : les refus et les confirmations des brouillons d'affectations, des propositions, des disponibilités, des absences et de la protection des pauses et de la charge prennent leurs phrases dans le catalogue, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, réponses aux organisateurs** (#1981) : les refus et les erreurs que le serveur répond aux organisateurs et à l'opérateur (événement, planning, inscriptions, messages, membres, paramètres, compte) prennent leurs phrases dans le catalogue, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, règles vérifiées par le serveur** (#1981) : les longueurs maximales, l'import des membres, la fusion, le rétablissement d'une inscription, les échanges, les secteurs, les blocages d'inscription et les alertes de sécurité prennent leurs phrases dans le catalogue, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, réponses aux personnes qui s'inscrivent** (#1981) : le serveur et la page d'inscription disent un refus avec la même phrase du catalogue, au lieu de deux copies ; les liens de confirmation, les calendriers et l'email d'une inscription non enregistrée y prennent aussi leurs phrases, sans changement à l'écran. <!-- interne -->
- **Catalogue de textes, règles dites aux organisateurs** (#1981) : questions et conditions d'accès, secteurs, liens de groupe, fiches de membre, suspension d'une organisation, bêta, dates et heures refusées. Ces règles sont vérifiées par le serveur seulement et ne partent plus vers le navigateur ; les phrases ne changent pas. <!-- interne -->
- **Index de la base de données** : la fiche, l'export, la fusion et l'effacement d'un membre, ainsi que la suppression d'un créneau, ne relisent plus des tables entières (six index ajoutés). Six index en double sont retirés. <!-- interne -->
- **Le planning d'une activité parle d'activités** (#2049) : pour un événement de type « Activité », le planning, les secteurs, les responsables, les affectations et leurs messages d'erreur disent « activité » et « personne inscrite » au lieu de « poste » et « bénévole ». Par exemple « Gérer les postes » devient « Gérer les activités ». Rien ne change pour le bénévolat.
- **Les inscriptions et les messages d'une activité aussi** (#2049) : pour un événement de type « Activité », la liste des inscriptions, le « Jour J », les messages, les rappels, les liens par groupe et la page des responsables disent « activité » et « personne inscrite ». « Écrire aux bénévoles » devient « Écrire aux personnes inscrites », « Chercher des bénévoles » devient « Proposer les places libres ». Les emails aux organisateurs et aux responsables suivent.
- **Toutes les pages d'une activité ont ses mots** (#2049) : pour un événement de type « Activité », l'aperçu, les informations, les questions, le journal, les feuilles à imprimer, les badges, le PDF et les fichiers pour tableur disent aussi « activité » et « personne ». Dans ces fichiers, la colonne « Poste » s'appelle « Activité ». Rien ne change pour le bénévolat.
- **Catalogue de textes, propositions d'un assistant** (#1981) : la page de relecture d'une proposition prend tous ses textes dans le catalogue. Les phrases ne changent pas ; pour une activité, la page dit « activité » et « personnes ». <!-- interne -->
- **Textes des bénévoles rangés en dossiers** (#1981) : les textes des pages et des emails des personnes qui s'inscrivent sont maintenant dans un dossier par domaine, comme ceux des écrans d'organisation, et ceux d'une « Activité » aussi. Aucune phrase ne change. Un test refuse un fichier de textes hors d'un dossier. <!-- interne -->
- **Plus de texte écrit dans le code** (#1981) : le contrôle automatique vaut maintenant pour tout le code, nouveaux fichiers compris, et non plus pour une liste de fichiers convertis. Les fichiers qui gardent encore des textes sont listés avec leur raison. Le guide de contribution et le modèle de PR le disent. <!-- interne -->
- **Catalogue de textes, modules partagés** (#1981) : le partage d'un événement, le cadre d'intégration, les droits des assistants, la maintenance, la page d'erreur, les rappels sur le téléphone, les alertes à l'opérateur et les valeurs des journaux prennent aussi leurs textes dans des fichiers à part, sans une phrase changée. Il ne reste dans le code que les contenus prêts à l'emploi et le site public. <!-- interne -->
- **Contenus prêts à l'emploi dans des fichiers à part** (#1981) : les modèles de messages et d'événements, les exemples de postes et la convention par défaut ont un fichier par langue, sans un mot changé. Il ne reste dans le code que les textes du site public. <!-- interne -->
- **Langue d'un texte** (#1981) : un texte n'est plus lu au chargement d'un module mais quand il est demandé, et un test le vérifie ; les phrases enregistrées en base restent en français. La langue d'une page est choisie par `src/i18n/page-languages.ts`. <!-- interne -->
- **Plus de deux langues possibles** (#1981) : la liste des langues est à un seul endroit, et TypeScript signale chaque texte manquant d'une nouvelle langue. Les mêmes tests vérifient chaque langue, et l'opérateur publie chacune séparément. Rien ne change à l'écran. <!-- interne -->
- **Guide « Ajouter une langue »** (#1981) : `docs/ajouter-une-langue.md` explique à une personne extérieure au projet comment proposer une langue, du glossaire à la relecture. `scripts/add-language.mjs` copie les textes, dit ce qui reste à traduire et branche la langue. <!-- interne -->

### Corrigé

- **Langue changée sur un autre appareil** (#1981) : une page de l'espace d'organisation ouverte ailleurs pouvait garder l'ancienne langue. Elle suit maintenant votre compte en quelques secondes.
- **Effacer un membre en anglais** (#1981) : l'écran demandait de taper « effacer » ; il demande maintenant « erase ». <!-- interne -->
- **Journal de l'événement** : un changement des délais de rappel s'y lit avec des mots, plus avec les noms techniques des champs.
- **Application en anglais (bêta)** : les dates s'écrivent toutes sans virgule après le jour (« Friday 15 January 2027 ») et les pourcentages sans espace.
- **Captures des guides** : les champs de date y sont écrits jour d'abord, et les créneaux choisis ne sont plus photographiés au milieu d'un changement de couleur. <!-- interne -->
- **Test de la fusion de membres** : il échouait quand la date affichée tombait un « 1er » du mois. <!-- interne -->
- **Guides sur un petit écran** : une adresse longue citée dans le texte passe à la ligne, et la page ne défile plus sur le côté.
- **Plus de « Merci pour ton inscription ! À bientôt. » automatique dans l'email de confirmation** : le champ **Message de confirmation** est vide pour un nouvel événement, à vous d'y écrire ce qui est utile. Un événement qui a encore cette phrase sans l'avoir modifiée envoie l'email sans elle.
- **Effacement des anciens événements** (#1981) : l'email d'annonce cite la page « Documents » par son nom actuel, pour télécharger les données avant leur effacement.
- **Dates** : le premier jour du mois s'écrit « 1er juin », plus « 1 juin », sur les pages, dans les emails et dans les documents à imprimer.
- **Accords et formulations** : la duplication écrit « décalées de -7 jours », l'archivage d'un secteur accorde sa phrase avec le nombre de postes, et le refus de modifier une question cite « les postes » quand plusieurs en dépendent. La note d'un calendrier téléchargé par un bénévole le tutoie, comme le reste de ses pages.
- **Limite de créneaux pour une « Activité »** (#2049) : quand une demande d'inscription dépasse la limite par personne, l'email parle de « l'activité « Yoga » », et non plus du « poste ». Rien ne change pour le bénévolat.
- **Pointage** : la note sous les tâches d'un créneau vouvoie les organisateurs : « Vous pourrez cocher à partir du… ».
- **Affiche avec le code QR** : ses dates ne dépendent plus du fuseau horaire de l'ordinateur, qui pouvait afficher la veille.
- **Récapitulatif du mois** : l'email écrit « Tes créneaux d'août », et non « de août » ; de même pour avril et octobre.
- **Guides** : relus face à l'application, ils emploient les mêmes mots que les écrans. La description d'un créneau est bien publique, sous « Détails », et l'étape d'un événement se lit à côté de son titre. « Mes inscriptions » donne les deux adresses, celle de toutes tes inscriptions et celle d'un seul événement. « Exporter et conserver ses données » résume les durées de conservation en cinq lignes, au-dessus du tableau complet.
- **Documents internes** : l'état du passage à PostgreSQL 19, celui des activités régulières et celui des constats A3 et A4 de l'audit du connecteur MCP sont à jour. <!-- interne -->
- **Inscription avec une adresse incomplète** (« lea@exemple ») ou une date de naissance impossible : le message dit quoi corriger, au lieu de « Données invalides (email) ».
- **Aperçu d'un email au clavier** : dans « Ajouter des modèles », la touche Tab atteint l'aperçu quand il est le dernier élément de la fenêtre, et on peut le faire défiler sans souris. Dans l'email d'« Écrire aux bénévoles », les créneaux sont lus comme une liste par un lecteur d'écran.
- **« Mes inscriptions »** : dans « Mes limites », les messages s'adressent à la personne (« Ta limite personnelle est de 6 h ») et les raisons d'un refus sont lues avec l'erreur. Au lecteur d'écran, le choix oublié d'un échange est lu avec le champ. Au clavier, la position n'est plus perdue quand une carte est désactivée entre-temps. Les liens vers les contacts sont plus faciles à toucher quand un créneau ne peut plus être annulé en ligne.
- **« Tes absences »** : on ne peut plus renouveler son lien pendant l'enregistrement d'une absence, ni l'inverse, et un formulaire ouvert se ferme quand le lien est renouvelé. Prolonger une absence en cours sur une autre affiche l'erreur sous la bonne date. Au lecteur d'écran, une erreur ou un résultat est annoncé même si le curseur était déjà sur le champ ou si on est passé à autre chose. La confirmation d'annulation ouverte sur un autre créneau reste ouverte.
- **Arrêter une activité régulière après avoir annulé ses dates** : quand on n'avait plus aucun créneau à venir, plus aucun lien ne permettait d'arrêter l'activité, et de nouvelles dates pouvaient s'ajouter. Le lien d'une inscription annulée permet maintenant de l'arrêter, et rien d'autre. « Renouveler mon lien » désactive aussi les liens des inscriptions annulées.
- **« Toutes mes inscriptions »** : on ne peut plus renouveler son lien pendant une annulation, ce qui pouvait cacher son échec, et une annulation qui échoue le dit aussi à l'écran, sous le créneau. Au clavier, renouveler son lien mène au titre de la page au lieu de perdre la position. Au lecteur d'écran, un refus d'annuler est annoncé même si on est passé à autre chose, et le renouvellement dit qu'il est en cours.
- **« Passer la série à quelqu'un d'autre »** : au lecteur d'écran, une adresse refusée est annoncée aussi quand on valide avec Entrée, et le retrait d'une proposition dit qu'il est en cours. Un message d'erreur disparaît avec le formulaire, et le clavier garde sa place quand la page se met à jour.
- **Activités régulières sur « Mes inscriptions »** : une date gardée après un arrêt, puis reprise dans la même activité, ne s'affiche plus deux fois. Quand l'inscription dont on a ouvert le lien est annulée, la page se met à jour et ses autres cartes continuent de fonctionner. Au clavier et au lecteur d'écran, arrêter sa dernière activité mène au titre de la page. Un ancien message d'échec ne reste plus affiché quand on rouvre la confirmation d'arrêt.
- **Délai pour annuler une activité régulière** : quand l'événement fixe un délai pour annuler, il est aussi écrit sous chaque date.
- **Erreurs du formulaire d'inscription au clavier et au lecteur d'écran** : quand un envoi est refusé, le curseur va sur le champ à corriger, relié au message, y compris pour un nom, un téléphone, un commentaire, un âge ou la réponse demandée par un créneau. La même erreur est donc relue à chaque envoi. Fermer le message d'erreur ramène au titre de l'événement, et chaque créneau refusé dit sa propre raison.
- **Créneau complet lu par un lecteur d'écran** : sur la frise, un créneau complet avec liste d'attente, aux mêmes heures qu'un créneau déjà choisi, affichait « Complet » sans que le lecteur d'écran le dise. Il le dit maintenant, puis donne la raison.
- **Disponibilités d'un événement raccourci** : une personne qui avait répondu pour une date retirée depuis ne pouvait plus rien enregistrer, sans message. Ses réponses s'enregistrent de nouveau, comme la correction par l'organisation, et un refus est toujours affiché.
- **Aperçu d'un email dans la boîte de réception** : un nom contenant « & » s'affichait avec « `&amp;` », pour l'événement dans deux emails sur le lien personnel, et pour le poste dans le rappel deux jours avant et le rappel au délai choisi. Il s'affiche maintenant normalement.
- **Recherche dans la documentation par un assistant IA** : chaque recherche relisait et préparait toutes les pages publiques, ce qui pouvait ralentir le site quand il y en avait beaucoup à la fois. Les pages sont maintenant préparées une seule fois, avec les mêmes résultats. <!-- interne -->
- **Entretien du code après un audit** : les accès à la base de la fusion de membres, des postes et des questions sont de nouveau contrôlés par TypeScript ; les seuils de couverture des tests suivent la mesure (78 / 73 / 77 / 80 %) ; les dates du plan du site sont écrites en UTC ; le test des sauvegardes est ignoré sans GnuPG, sauf en CI ; ESLint ne donne plus aucun avertissement. <!-- interne -->
- **Demander un nouveau lien** : une adresse refusée par le serveur, par exemple « léa@exemple.org », affichait un message en anglais. Un lecteur d'écran annonce maintenant l'erreur quand on valide avec Entrée, et l'onglet de la page « Ce lien ne fonctionne pas » porte ce titre.
- **Accessibilité de la page d'événement et du récapitulatif mensuel** : sur « Je ne suis pas disponible », le bouton « Fermer » de la fenêtre signale qu'il ne répond pas pendant l'envoi, et le clavier garde sa place si la réponse avait déjà été donnée. Quand la page n'a pas fini de se charger, les lecteurs d'écran relient ce message aux boutons concernés. Dans le récapitulatif mensuel, le nom de chaque activité est un vrai titre.

### Sécurité

- **Dépendances** : `js-yaml` 4.3.3 corrige une consommation excessive de ressources à la lecture de certains fichiers (GHSA-2xrw-5p2q-h55j). Il ne sert qu'aux outils de développement. <!-- interne -->
- **Dépendances** : `web-push` 4.0.0, qui envoie les notifications sur téléphone et ordinateur. La protection contre les adresses internes est vérifiée avec la vraie bibliothèque. <!-- interne -->
- **Dépendances** : `postcss-selector-parser` 7.2.1 corrige une lecture trop lente de certains sélecteurs CSS (GHSA-67xj-gfww-g738), utilisée seulement à la compilation. `body-parser` et `semver`, outils de développement, sont aussi mis à jour. <!-- interne -->
- **Dépendances** : `mailparser` 3.15.12, qui lit les retours d'emails non distribués, embarque `domutils` 4.1.2 et corrige ses six alertes (GHSA-42h4-gpjh-8xhf, GHSA-67qx-9g9r-35qr et quatre de gravité moyenne). Les deux exceptions temporaires de l'audit de production sont retirées. <!-- interne -->

## [3.0.0] — 2026-12-25

### En bref

- **La permanence, repensée** : ce n'est plus une suite de dates à remplir une par une. Elle revient chaque semaine ou certains jours du mois, un bénévole s'y inscrit une seule fois pour toutes les dates, et l'organisation voit qui vient régulièrement.
- **S'absenter ou passer la main** : un bénévole libère toutes ses dates d'une période en une fois, ou transmet ses dates à quelqu'un d'autre.
- **Mots entre équipes** : les bénévoles d'un même poste se laissent une info pratique d'un créneau à l'autre.
- **Alerte sous le minimum** : un email 1 à 3 jours avant, avec les créneaux qui n'ont pas encore assez de monde.
- **Bilan de l'activité bénévole** pour les rapports et les financeurs, et **agenda de l'organisation** à relier à Google, Apple ou Outlook.
- **Une application plus fiable quand il y a beaucoup de monde** : gros envois, longues listes et inscriptions simultanées.
- **Auto-hébergement : action requise.** La base passe à PostgreSQL 19 ; lire la section suivante avant de mettre à jour.
- **Merci** à [@Kouakouy](https://github.com/Kouakouy), [@Marouan-ahoudi](https://github.com/Marouan-ahoudi) et [@ines7777](https://github.com/ines7777), dont les contributions sont dans cette version.

### ⚠ Mise à jour depuis 2.x

Le service benevol.app est déjà à jour : rien à faire pour les organisations qui l'utilisent. Pour une instance auto-hébergée :

- **PostgreSQL 19 dans `docker-compose.yml`** : la base d'une installation existante, en PostgreSQL 16, doit être copiée une fois **avant** la mise à jour. Suivre [Passer une installation existante à PostgreSQL 19](docs/migrer-vers-postgresql-19.md). Une mise à jour faite sans cette procédure ne perd rien : PostgreSQL refuse de démarrer et renvoie à cette page. Une nouvelle installation n'est pas concernée.
- **Journal d'accès** : le lien pour reprendre les dates d'un bénévole porte un secret. Ajouter `/passation/* /api/public/passation/*` au filtre `@liens` du Caddyfile (`docs/auto-hebergement.md`) ; sur Kubernetes, appliquer `k8s/ingressroute-tokens.yaml`.
- **Sonde Kubernetes** : la sonde de vie appelle `/api/health/live`, qui ne dépend plus de la base (`k8s/deployment.yaml`).
- **`CRON_SECRET`** : sans ce secret, les tâches planifiées sont refusées partout, sauf sur le serveur de développement.
- **API d'administration** : `PATCH /api/admin/registrations/[id]` est retirée (#1882). Aucun écran ne l'appelait.

Les autres migrations passent par le Job habituel (Kubernetes) ou au démarrage (Docker Compose) ; elles ajoutent des tables, des colonnes et des index sans rien retirer. Aucune nouvelle variable n'est obligatoire.

### Ajouté

**Activités régulières** (#1916), pour une épicerie participative, une distribution alimentaire, un accueil ou un repair café :

- **Événement ponctuel ou activité régulière à la création** (#1918) : « Nouvel événement » demande d'abord ce que vous préparez, puis propose les modèles qui conviennent.
- **Permanences certains jours du mois** (#1920) : en plus de chaque semaine, le 1er, 2e, 3e, 4e ou dernier jour choisi du mois. Le bouton s'appelle désormais « Répéter un créneau ».
- **Venir chaque semaine** (#1921) : dès le formulaire d'inscription ou depuis sa page, un bénévole s'inscrit à toutes les dates d'une permanence d'un coup, après un aperçu des places. Ses dates tiennent dans une seule carte ; il en annule une sans toucher aux autres, ou arrête tout. Les dates ouvertes plus tard s'ajoutent seules. L'organisation voit qui vient à toutes les dates d'un créneau, et peut y inscrire quelqu'un ou arrêter sa série.
- **Créneaux ouverts au fil des semaines** (#1922) : la page d'inscription ne montre que les prochaines semaines, de 1 à 52 ; la suite s'ouvre chaque jour. Proposé à 6 semaines pour une nouvelle activité régulière.
- **Absences longues** (#1923) : le bénévole, ou l'organisation pour lui, indique une période ; ses inscriptions sont annulées en une fois après un aperçu, dans tous les événements. Aucun motif n'est demandé. Pendant l'absence, rien d'automatique ne le place, et l'organisation ne l'inscrit qu'en le confirmant.
- **Passer ses dates à quelqu'un d'autre** (#1923) : la personne choisie accepte depuis un lien reçu par email, sans que les places se libèrent entre-temps. L'organisation valide si l'événement le demande pour les échanges.
- **Rappels adaptés** (#1933) : qui vient chaque semaine ne reçoit plus de rappel avant chaque date, sauf s'il le demande : un email la veille, ou un récapitulatif par mois. L'organisation choisit le réglage de départ.
- **Mots entre équipes** (#1928) : au choix pour chaque événement, les bénévoles d'un même poste se laissent une info pratique, lue depuis « Mes inscriptions ». L'organisation les voit dans « Jour J » et peut en supprimer. Ils sont effacés après 90 jours, et aucun email ne part. Désactivé par défaut.

**Pour l'organisation :**

- **Alerte sous le minimum** (#1924) : au choix pour chaque événement, un email aux organisateurs 1, 2 ou 3 jours avant, avec les créneaux qui n'ont pas encore leur minimum d'inscriptions confirmées. Aucune alerte par défaut ; les bénévoles ne reçoivent rien.
- **Bilan de l'activité bénévole** (#1939) : depuis **Membres**, une ligne par événement sur la période choisie, avec les participations et les heures, puis le total. À imprimer ou à télécharger en CSV.
- **Agenda de l'organisation** (#1938) : dans **Mon compte**, une adresse à relier à Google Agenda, Apple Calendrier ou Outlook, avec tous les événements et les places prises, sans aucune donnée des bénévoles.

**Sur le site :**

- **« Nouveau » dans la liste de toutes les fonctionnalités**, pendant 90 jours, avec un filtre « Nouveautés seulement ».
- **Deux vidéos pour les bénévoles réguliers** : « Tenir la même permanence chaque mois » et « Ne plus pouvoir tenir sa permanence ».
- **Deux guides pratiques** : « Rédiger une charte du bénévole » (#1770) et le planning des bénévoles d'une fête de village.

### Modifié

- **Pages publiques plus directes** : un tableau compare tableur, sondage de dates et outil dédié, et la page Fonctionnalités dit plus complètement ce que l'outil ne fait pas. La page « Logiciel de planning pour bénévoles » parle aussi de gestion des bénévoles (#1769).
- **Dix vidéos refilmées** avec les écrans actuels.
- **Page de maintenance** : même ton que la page introuvable, avec l'heure de retour.
- **PostgreSQL 19** : en production sur benevol.app depuis le 23 décembre 2026, et dans `docker-compose.yml`.
- **Code et outils** : script de changement de version majeure de PostgreSQL (`scripts/pg-major-upgrade.sh`), contrôle des fichiers et dépendances inutilisés (#1888), client HTTP partagé de l'administration (#1705), image de production construite et lancée à chaque proposition (#1867), documentation technique remise à jour. <!-- interne -->

### Corrigé

**Inscriptions et créneaux**

- Annuler un créneau annule aussi sa liste d'attente, les places proposées et les inscriptions à confirmer (#1784). Accepter une place proposée est refusé si elle chevauche une mission déjà prise (#1783).
- Retirer une inscription ne touche plus qu'une place réelle (#1800). La confirmation par email n'échoue plus si l'organisation a ajouté la personne entre-temps (#1799), et un téléphone laissé vide n'efface plus celui déjà connu (#1785).
- Qui ajoute des créneaux ne revoit plus ceux qu'il a déjà dans le récapitulatif (#1596).
- Les propositions et brouillons d'affectation comptent les inscriptions à confirmer (#1782).
- Raccourcir un événement est refusé tant qu'un créneau tomberait en dehors (#1786). Arrêter une permanence ne supprime plus une inscription arrivée entre-temps (#1787).
- « Ajouter un besoin », le jour J, ne plante plus si la réponse du serveur arrive vide (#1658).
- Une inscription à plusieurs centaines de créneaux est plus rapide (#1838).
- Un refus lié à une question archivée n'expose plus son identifiant (#1774). <!-- interne -->

**Emails et rappels**

- Un message à plusieurs centaines de personnes part en entier tout de suite, sans dépasser le délai d'envoi (#1836, #1846).
- « Renvoyer le lien » passe par la file d'envoi : rien n'est perdu quand un plafond est atteint, et un double clic n'envoie pas deux fois (#1844).
- Un email en échec temporaire ne compte plus dans les plafonds (#1794). Les avis de rejet récents sont lus en premier (#1793).
- Un rappel ou une étape du nettoyage en échec n'arrête plus les suivants (#1832, #1834), et un appel sans réponse ne bloque plus les tâches planifiées (#1866).
- Les dates des emails sont justes quel que soit le fuseau du serveur (#1801).
- Une même communication aux organisateurs ne part plus deux fois (#1894). <!-- interne -->

**Membres et administration**

- Import : les accents d'un CSV enregistré par Excel sous Windows sont gardés, et les cellules avec un lien ou une formule donnent leur texte (#1790).
- La fusion applique bien les choix de l'aperçu affiché (#1795). Une suppression en masse aboutit même quand beaucoup d'emails attendent (#1854).
- `marie_dupont@…` et `marie.dupont@…` ne sont plus confondues (#1780).
- L'enregistrement automatique d'un événement n'écrase plus une modification faite entre-temps. Dupliquer un événement ou partir d'un modèle réussit en entier ou pas du tout (#1848). L'ordre des pages et des postes s'enregistre en une fois (#1858).
- Sélectionner du texte ne ferme plus une fenêtre, et les messages après une coupure de réseau disent ce qui s'est passé.
- Les journaux d'activité affichent toujours le filtre choisi (#1798). Ils notent aussi les changements de paramètres et les créations d'événement.
- Un responsable ne peut plus être nommé pour un poste qui n'existe pas.
- Une personne en liste d'attente peut activer les notifications du navigateur.

**Fiabilité et vitesse**

- Une panne de la base ne redémarre plus l'application (#1870), et les adresses demandées seulement par des robots ne la sollicitent plus.
- Des actions simultanées qui se bloquaient l'une l'autre se suivent désormais (#1852).
- Les tableaux de bord, listes de membres et d'inscriptions, pages d'événement et pages vidéo lisent beaucoup moins de données (#1830, #1840, #1842, #1850, #1860, #1862, #1864).

**Instances auto-hébergées**

- L'image se construit sur un serveur de 8 Go, ce qui échouait par manque de mémoire.
- Suivre les pages d'installation dans un même terminal ne rend plus les fichiers de la version suivante illisibles pour l'application.
- Les images de partage et le pied de page portent le nom de l'instance (#1796).
- L'adresse d'une nouvelle organisation ne reprend plus celle d'une autre (#1791).

### Sécurité

- Le fichier d'agenda téléchargé ne contient plus le lien personnel du bénévole.
- Des essais de mot de passe lancés en parallèle ne dépassent plus la limite. Les essais de liens personnels inconnus comptent tous dans une même limite par adresse.
- Une demande de réactivation ne remplace plus un lien encore valable (#1792).
- Chaque entrée de l'opérateur dans l'administration d'une organisation est inscrite dans son journal.
- Les jetons échus des assistants IA sont supprimés chaque nuit (#1856).
- **Deux avis sur `domutils`** (GHSA-42h4-gpjh-8xhf, GHSA-67qx-9g9r-35qr) acceptés jusqu'au 21 janvier 2027 : la version corrigée ne peut pas encore être installée, et le code en cause n'est pas utilisé par l'application. <!-- interne -->

## [2.11.0] — 2026-12-17

### En bref

- **Assistants IA (bêta)** : autorisez un assistant comme Claude à lire votre organisation, à préparer des messages et à proposer des changements de planning que vous relisez et appliquez vous-même.
- **Planning de la semaine** : les créneaux sous leur minimum sont encadrés, tous les jours tiennent dans un seul tableau, et la feuille s'imprime en A3.
- **Toutes les fonctionnalités, une par ligne**, sur une nouvelle page publique filtrable.
- **« Se connecter » en haut du site**, et « Demander un espace » depuis la page de connexion.
- **Deux guides pratiques** : valoriser les heures de bénévolat dans les comptes, et le planning face à la protection des données.
- **Une inscription mieux lue par les lecteurs d'écran**, et visible avec les thèmes de contraste élevé.
- **Merci** à [@Kouakouy](https://github.com/Kouakouy), [@ines7777](https://github.com/ines7777), [@TaboubiManel](https://github.com/TaboubiManel), [@Julia-scripts](https://github.com/Julia-scripts), [@Marouan-ahoudi](https://github.com/Marouan-ahoudi), [@akx-vishnu](https://github.com/akx-vishnu) et [@flaviomartil](https://github.com/flaviomartil), dont les contributions sont dans cette version.

### Mise à jour depuis 2.10.x

Les migrations passent par le Job habituel (Kubernetes) ou au démarrage (Docker Compose) ; elles ajoutent des tables et des colonnes sans rien retirer. Aucune variable n'est rendue obligatoire.

- **Assistants IA** : fermés après la mise à jour. Pour les ouvrir, l'opérateur lance `scripts/mcp-connector-switch.ts on`, puis ouvre la fonction bêta « Assistants IA » dans l'espace super admin ; un propriétaire les active ensuite pour son organisation. `MCP_PREREGISTERED_CLIENTS` (facultative) déclare les assistants qui ne publient pas de document d'identification, comme Claude Code (`docs/configuration.md`).
- **Mode maintenance** (Kubernetes) : le déploiement monte un ConfigMap facultatif, `benevoles-maintenance`, qui n'existe que pendant un gel. Rien à créer.

### Ajouté

- **Assistants IA, en bêta** (#1742) : un organisateur autorise un assistant IA compatible MCP (Claude, par exemple) sur une page de consentement, droit par droit, et lui retire l'accès dans **Paramètres › Assistants IA**. L'assistant peut :
  - lire les événements, les créneaux et leur remplissage, où il manque du monde, les secteurs et les inscriptions (prénom, nom, créneau, statut, rang en liste d'attente, présence), et chercher dans la documentation publique ;
  - avec l'accord d'un propriétaire, lire aussi les coordonnées, les réponses aux questions et les commentaires des bénévoles ;
  - préparer des brouillons de messages, que l'organisateur retrouve dans **Messages**, modifie et envoie lui-même ;
  - proposer des changements : secteurs et créneaux à créer ou modifier, questions d'inscription à ajouter, ou un nouvel événement complet. Une page montre l'avant et l'après ; l'organisateur applique tout ou rien, et l'application refuse si l'événement a changé depuis la relecture.

  Rien ne part ni ne change sans l'organisateur. Le tableau de bord liste ce qui attend. Chaque appel est noté dans un journal conservé 365 jours ; brouillons et propositions non utilisés sont supprimés après 30 jours. La fonction est en bêta : un propriétaire ne peut l'activer que si l'organisation a rejoint la bêta, et le lien n'apparaît dans les **Paramètres** qu'à ce moment. Guide « [Assistants IA](/doc/assistants-ia) », politique de confidentialité, accord de sous-traitance (version du 17 décembre 2026) et liste des durées de conservation mis à jour.
- **Connecteur public de documentation** (#1742) : à l'adresse `/api/mcp/docs`, un assistant IA compatible MCP cherche et lit les pages publiques du site, sans compte. Il ne lit que ce que `/llms-full.txt` publie déjà.
- **Planning de la semaine** (#1664, #1666) : l'effectif d'un créneau sous son minimum est encadré, et le CSV l'écrit en toutes lettres. **Tous les jours dans un seul tableau** réunit un événement sur plusieurs semaines calendaires (jusqu'à 14 jours) sans page presque vide ; **Mettre en page pour A3** imprime en A3 paysage, texte agrandi. Un poste sur plusieurs lignes n'est plus coupé entre deux pages.
- **Toutes les fonctionnalités, une par ligne** (#1723) : la page [/fonctionnalites/toutes](/fonctionnalites/toutes) donne pour chaque fonctionnalité ce qu'elle fait, pour qui, son statut (disponible, option, bêta) et la page qui l'explique, avec des filtres et une recherche qui lit aussi les guides.
- **« Se connecter » en haut des pages du site** (#1668), et **« Pas encore d'espace ? Demander un espace »** sous le formulaire de connexion du service hébergé (#1671).
- **Jour J, « Ajouter un besoin » pour aujourd'hui ou demain** (#1599) : un besoin tapé à 23 h 50 pour 0 h 30 n'est plus créé sur la journée qui se termine ; un créneau déjà terminé est refusé.
- **Guides pratiques** (#1258) : « Valoriser les heures de bénévolat dans les comptes » (France et Suisse séparément, avec les sources officielles) et « Planning des bénévoles et protection des données » (dix réflexes, puis le RGPD et la loi suisse).
- **Guide « Présences et tâches : savoir qui fait quoi »** : pour les équipes où chacun choisit ses heures de présence puis se répartit le travail, illustré par une épicerie tenue par ses membres.
- **Pages publiques** : ce que coûte un logiciel de planning pour bénévoles (Tarifs), comment il fonctionne et quand il est utile (Logiciel de planning pour bénévoles), ce qui se passe si la personne qui maintient le projet arrête (Continuité du service), et ce qui distingue benevol.app de benevol Suisse (Citer benevol.app).
- **Mode maintenance** (#1533) : la plateforme peut être gelée pendant une restauration ou un déménagement ; toute requête reçoit une page « Maintenance en cours » et plus rien n'écrit dans la base. `make maintenance` gèle et rouvre. <!-- interne -->
- **Guide d'auto-hébergement avec Docker Compose** (`docs/auto-hebergement.md`, #761) : installation, HTTPS avec un sous-domaine par organisation, sauvegarde, restauration et mise à jour, exécutées sur deux machines neuves. <!-- interne -->
- **Analyse SonarQube locale, facultative** (`docs/qualite-sonarqube.md`) : `make sonar-up` puis `make sonar`, sur le poste, sans rien envoyer à l'extérieur. <!-- interne -->

### Modifié

- **Choix du mois sur téléphone** : sur une saison de permanences, le mois se choisit dans une liste entre deux flèches, et les dates s'affichent dès le premier écran. Sur un écran plus large, les boutons restent.
- **Carte « Mon calendrier »** (#1437) : liens et bouton de copie plus faciles à toucher ; le téléchargement dit qu'il s'agit d'un fichier pour agenda, à ouvrir une fois. La vidéo du calendrier est refilmée.
- **Proposition d'affectations** (#1588) : les heures s'écrivent « 7 h 30 » ou « 12 h » au lieu de « 7,5 » ; le champ accepte les deux.
- **Vidéos refilmées** : « Générer une proposition d'affectations » et « Gérer un imprévu sans perdre le fil » montrent l'écran actuel.
- **Page Membres d'une grande organisation** (#1369) : les heures et la dernière participation sont lues par lots, et l'export CSV est envoyé au fil de la lecture. Mêmes chiffres, beaucoup moins de mémoire. <!-- interne -->
- **Code partagé** (#1571 à #1573, #1704) : une seule copie des fonctions de pluriel, de jour, de durée et d'accents, et des réponses d'erreur 404 et 429 de l'API. Aucun texte ni comportement ne change. <!-- interne -->

### Corrigé

- **Inscription avec un lecteur d'écran** (#1707, #1719) : le parcours public a été lu en entier avec VoiceOver et NVDA, et vérifié à 200 % et 400 % de zoom. Les champs obligatoires ne sont plus annoncés invalides avant toute saisie ; un champ vide est nommé en français sous le champ ; la page de confirmation annonce le résultat et y place le focus ; le bouton de la convention des bénévoles a son propre nom.
- **Boutons visibles avec un thème de contraste élevé** (#1717) : les boutons pleins comme « Continuer » gardent un cadre dans toute l'application.
- **Formulaire d'événement, valeur refusée** (#1560) : la page dit quelle valeur corriger au lieu de proposer « Réessayer », qui échouait de la même façon.
- **Message aux bénévoles** (#1558) : quand le nombre de destinataires ne peut pas être calculé, le formulaire le dit, avec la raison, et propose de recompter.
- **Journal de l'événement** (#1557) : une liste « Rejouer » ou « Récit » qui ne se charge pas le dit et propose « Réessayer », au lieu de paraître vide.
- **Jour J, « Ajouter un besoin » après une coupure réseau** (#1597) : le message dit que le créneau a peut-être été créé et relit le tableau avant de proposer un nouvel essai.
- **Présences en lot** (#1598) : la phrase de résultat compte aussi les personnes laissées telles quelles, et dit pourquoi.
- **Modifier un membre** (#1587) : une adresse email vidée n'est plus ignorée en silence ; le formulaire dit qu'une adresse se corrige mais ne se supprime pas.
- **Ajouter un membre** (#1566) : deux ajouts simultanés de la même adresse donnent « Un membre avec cet email existe déjà. » au lieu d'une erreur.
- **Fuseau de l'organisation** : heure de pointage lue par les lecteurs d'écran (#1567), date de lancement des propositions d'affectations (#1568) et jours de référence de « Ce qui demande votre attention » (#1580).
- **Jour d'un créneau dans les emails sur un serveur à l'ouest de l'UTC** (#1581) : il n'est plus donné avec un jour d'avance. Le service hébergé n'était pas touché.
- **Un événement intitulé « Success »** ne masque plus la page de confirmation d'inscription (#1582).
- **Singuliers** : « 0 publié », « 1 créneau », « 1 inscrit », « 1 place » sur le tableau de bord et le graphique de charge (#1544, #1547).
- **« Demander leurs disponibilités »** : le bouton de sélection est masqué quand la liste est vide (#1548).
- **Jalons** (#1563) : l'API refuse une date qui n'existe pas, une échéance absente et un titre vide. <!-- interne -->
- **Santé du service** (#1553) : « il y a 1 h » au lieu de « il y a 60 min ». <!-- interne -->
- **Se déconnecter** : un double clic ne laisse plus d'erreur dans le navigateur. <!-- interne -->
- **Boîte des rejets** : une indisponibilité passagère du serveur de messagerie n'alerte plus qu'au deuxième échec de suite. <!-- interne -->

### Sécurité

- **Inscription publique** : un numéro et un commentaire tapés avec l'adresse d'un membre existant sont affichés comme « indiqués lors de l'inscription (non vérifié) », et non comme ceux du membre. <!-- interne -->
- **Fiche d'un membre** : le jeton du lien personnel ne quitte plus le serveur dans les réponses de l'administration ni dans l'archive d'un événement. <!-- interne -->
- **Limites de débit** : un client IPv6 compte par préfixe /64, et non par adresse ; une même source ne peut plus épuiser les demandes de mot de passe d'un administrateur ; « Réactiver mon espace » compte dans le plafond d'envois par adresse. <!-- interne -->
- **Formulaires publics** : le temps de réponse ne dit plus si une adresse existe. <!-- interne -->
- **Inscription d'une association** : un ancien sous-domaine reste réservé, et un blocage sur une adresse couvre aussi ses variantes avec `+`. <!-- interne -->
- **Textes construits pour ralentir le service** (#1531) : quatre lectures de texte se font en temps proportionnel à la longueur, ou refusent d'abord un texte trop long.
- **Dépendances** : `@hono/node-server` 2.1.13 (GHSA-rmxm-3fg6-px4f), que l'application ne charge pas à l'exécution. <!-- interne -->
- **Chaîne de build et d'exploitation** : CLI Prisma installée depuis un lockfile, `effect` 3.22.5, coffre des jetons limité aux tags complets, webhook cert-manager hors root, et un script d'anonymisation de dump qui classe toutes les colonnes du schéma. <!-- interne -->

### Contributions

Merci aux personnes extérieures au projet dont les PR sont dans cette version.

- [@Kouakouy](https://github.com/Kouakouy) : [#1655](https://github.com/pvollenweider/benevoles/pull/1655), [#1665](https://github.com/pvollenweider/benevoles/pull/1665), [#1674](https://github.com/pvollenweider/benevoles/pull/1674), [#1681](https://github.com/pvollenweider/benevoles/pull/1681), [#1691](https://github.com/pvollenweider/benevoles/pull/1691), [#1700](https://github.com/pvollenweider/benevoles/pull/1700), [#1715](https://github.com/pvollenweider/benevoles/pull/1715), [#1725](https://github.com/pvollenweider/benevoles/pull/1725), [#1729](https://github.com/pvollenweider/benevoles/pull/1729), [#1730](https://github.com/pvollenweider/benevoles/pull/1730), [#1735](https://github.com/pvollenweider/benevoles/pull/1735), [#1736](https://github.com/pvollenweider/benevoles/pull/1736), [#1737](https://github.com/pvollenweider/benevoles/pull/1737), [#1738](https://github.com/pvollenweider/benevoles/pull/1738), [#1739](https://github.com/pvollenweider/benevoles/pull/1739)
- [@ines7777](https://github.com/ines7777) : [#1670](https://github.com/pvollenweider/benevoles/pull/1670), [#1680](https://github.com/pvollenweider/benevoles/pull/1680)
- [@TaboubiManel](https://github.com/TaboubiManel) : [#1659](https://github.com/pvollenweider/benevoles/pull/1659)
- [@Julia-scripts](https://github.com/Julia-scripts) : [#1660](https://github.com/pvollenweider/benevoles/pull/1660)
- [@Marouan-ahoudi](https://github.com/Marouan-ahoudi) : [#1661](https://github.com/pvollenweider/benevoles/pull/1661)
- [@akx-vishnu](https://github.com/akx-vishnu) : [#1675](https://github.com/pvollenweider/benevoles/pull/1675)
- [@flaviomartil](https://github.com/flaviomartil) : [#1708](https://github.com/pvollenweider/benevoles/pull/1708)

## [2.10.0] — 2026-12-07
- **Dépendances : `unzipper` corrigé** (GHSA-2756-j7rr-9464, CVE-2026-59972) : `unzipper` passe en 0.12.5 par un `override`, et l'exception datée du contrôle des dépendances est retirée. Cette version casse le lecteur de classeurs « en flux » d'`exceljs` (`WorkbookReader`), que l'application n'utilise pas : elle lit les classeurs importés avec `wb.xlsx.load`, qui passe par JSZip. Un test vérifie qu'aucun code de l'application ne s'en sert et que l'import d'un classeur fonctionne. `exceljs` est déclaré paquet serveur externe (`next.config.ts`) : la nouvelle version d’`unzipper` contient un appel optionnel à `@aws-sdk/client-s3` que le build ne peut pas résoudre, et que l’application n’atteint pas. Au passage, `fstream`, `rimraf` 2 et un ancien `glob` 7 quittent les dépendances de production. <!-- interne -->

### En bref

- **Planning de la semaine** : une semaine entière sur une page, à imprimer ou en CSV, pensée pour les permanences.
- **Se former en une heure** : treize vidéos dans l'ordre d'une première activité.
- **Archiver d'un coup les événements terminés** depuis plus de 30 jours.
- **Un an de permanences** créé par les modèles d'activité régulière, au lieu de 13 semaines.
- **Des pages publiques redessinées** : accueil, blog, nouveautés, et une page de chiffres.
- **Des messages qui disent ce qui se passe** quand une inscription est refusée ou qu'une page ne se charge pas.
- **Merci** à [@akx-vishnu](https://github.com/akx-vishnu), [@Kouakouy](https://github.com/Kouakouy), [@Beehtrix](https://github.com/Beehtrix) et [@maghen-rostant](https://github.com/maghen-rostant), dont les contributions sont dans cette version.

### Mise à jour depuis 2.9.x

Aucune migration, aucune nouvelle variable d'environnement : rien à changer, sur Kubernetes comme avec Docker Compose.

### Ajouté

- **Planning de la semaine** : une feuille imprimable montre une semaine sur une page, les jours en colonnes et les horaires en lignes, avec le prénom et l'initiale des inscrits et leur nombre sur les places (« 2/3 »). Avec plusieurs postes, le poste figure en tête de chaque ligne. Le même tableau se télécharge en CSV (#1507).
- **Se former en une heure** : la page [Se former](/se-former) enchaîne treize vidéos, de la mise en place de l'espace au bilan.
- **Archiver ensemble les événements terminés depuis longtemps** : à partir de deux événements terminés depuis plus de 30 jours et toujours publiés, le tableau de bord et la liste des événements proposent une seule ligne, « Les archiver… », avec une confirmation qui les liste, chacun décochable. Les événements archivés sont repliés, et chacun a un bouton « Désarchiver » (#1634).
- **benevol.app en chiffres** : la page [/chiffres](/chiffres) donne le nombre d'associations, d'événements, de créneaux, d'inscriptions et de personnes inscrites depuis le début. Ce sont des totaux : aucune association et aucune personne n'y apparaît.
- **Dessins sur les pages publiques** : les pages de présentation illustrent chaque section par un dessin. Ils sont décoratifs : tout ce qu'ils montrent est aussi dit dans le texte.
- **Accès accueil** : une page d'aide pour la personne qui tient l'accueil, « Pointer les présences à l'accueil », avec un lien « Aide » depuis sa page et depuis la page Jour J.
- **Vidéos** : les vidéos de la page d'inscription, du calendrier, des responsables de secteur, de la convention des bénévoles et de la création d'un événement montrent la version actuelle. « benevol.app en deux minutes » présente le parcours complet d'une fête ; « Des bénévoles chaque semaine, sans refaire le planning », une saison de permanences.
- **Contribuer au projet** : une issue ouverte aux contributeurs s'assigne à la personne qui la demande en commentaire ; une petite contribution relue, dans un cadre étroit, peut être fusionnée sans attendre le mainteneur ; une PR extérieure reçoit un message quand elle est en production. `CONTRIBUTING.md` s'ouvre sur « Contribuer en 10 minutes » et précise la licence des contributions, l'identité git et le passage par une issue avant tout code (#1526, #1640, #1642). <!-- interne -->
- **Outils vidéo** : une vidéo peut déclarer une seconde voix et lui attribuer des segments (#1495). <!-- interne -->
- **Tests unitaires** : couverture de neuf modules de `src/lib` (schémas de membres, de créneaux et de postes, file d'invitations, brouillons d'affectation, liens d'organisation, double authentification) (#1574 à #1578). <!-- interne -->
- **Vocabulaire** : `docs/vocabulaire.md` fixe les deux écritures des heures, « 9 h 30 » dans une phrase et « 9h30 » dans une grille. <!-- interne -->

### Modifié

- **Modèles d'activité régulière** : épicerie participative, distribution alimentaire, permanence d'accueil et repair café créent un an de permanences au lieu de 13 semaines. La page publique propose d'emblée un bouton par mois.
- **Accueil et page Fonctionnalités** : « Comment ça marche » devient trois cartes numérotées reliées par des flèches (planning, lien à partager, téléphone des bénévoles), suivies de « Ensuite » : voir où il manque du monde.
- **Blog** : le dernier article s'affiche en grande carte, les précédents en liste avec une vignette, et chaque article a son image.
- **Nouveautés** : la page affiche une version à la fois, la plus récente par défaut, avec une liste pour en choisir une autre. Un lien du type `/nouveautes#2.9` ouvre toujours la bonne version.
- **Liens vers la documentation** : sur les pages publiques comme dans l'administration (« Aide : … », « En savoir plus »), ils sont précédés d'un petit livre ouvert. Le lien « Démarrer » des pages de présentation est dans un bandeau bleu (#1638).
- **Citer benevol.app** : la ligne « Qui » dit que le code est ouvert, que des contributeurs y participent et que les associations qui l'utilisent orientent son évolution.
- **Guide de design** : `DESIGN.md` décrit les surfaces de la refonte visuelle, les exceptions assumées et les écarts connus. <!-- interne -->
- **Qualité du code** : `Number.parseInt`, `Number.isNaN` et `Number.NaN` dans `src/lib`, exports inutilisés retirés, une seule fonction `slugify`, plus aucun avertissement de `npm run lint`. Sans changement de comportement (#1515, #1550, #1569). <!-- interne -->

### Corrigé

- **Inscription** : un refus pour l'âge, un poste réservé ou un événement retiré n'est plus présenté comme un problème de connexion à réessayer (#1591). Une demande de confirmation annulée par l'organisation dit « Cette demande a été annulée », et non « Ce lien a expiré » (#1592). Quand un bénévole reconnu obtient une place sur un créneau et la liste d'attente sur un autre, la page de confirmation dit lesquels ne sont pas encore des places. Annuler un créneau ne fait plus perdre sa session sur l'appareil. Une date de naissance tapée pour un créneau retiré de la sélection n'est plus enregistrée.
- **Page du responsable** : « Lien introuvable » ne s'affiche plus que pour un lien qui ne marche plus ; trop de tentatives, une erreur du serveur ou une connexion perdue ont chacun leur message et un bouton « Réessayer » (#1593). « N bénévoles inscrits » compte les personnes, et non les inscriptions (#1594).
- **Jour d'un créneau hors de Suisse** : la page du responsable et les emails d'inscription affichent le jour enregistré, aussi à l'ouest de l'heure UTC. À Montréal, un créneau du 14 juin s'affichait « samedi 13 juin » (#1595).
- **Import de membres** : un fichier CSV séparé par des points-virgules est lu, y compris l'export de l'application et un CSV d'Excel en français (#1579). Les lignes en erreur gardent leur vrai numéro (#1555). « Mettre à jour » ne vide plus le téléphone ni les étiquettes quand le fichier ne les donne pas. Le bilan accorde ses nombres (#1546).
- **Membres** : vider le téléphone ou les notes d'une fiche les efface vraiment (#1561). Le champ de recherche a un nom pour les lecteurs d'écran (#1549). Le compteur de la fenêtre d'invitation accorde ses nombres (#1545). Les filtres par tag suivent l'ordre alphabétique français, accents compris.
- **Événements et créneaux** : un titre sans lettre latine ni chiffre (« 🎄🎄 », « !!! ») est refusé avec une phrase qui demande d'en ajouter, au lieu de créer un événement à l'adresse vide (#1562). Une heure tapée sous une forme que le champ ne comprend pas (« 9h30 ») n'est plus changée en une autre heure (#1554). Quand la date de fin d'un événement change, les accès accueil en cours suivent la nouvelle date. Le renommage d'un poste affiche le message précis de la règle plutôt que « Données invalides. ».
- **Mes inscriptions et Mes disponibilités** : « Mes inscriptions » s'affiche aussi dans un navigateur qui refuse le stockage local (#1556). Une erreur passagère du serveur n'affiche plus « Lien introuvable » sur « Mes disponibilités » (#1559).
- **Documents et exports** : les plannings imprimables rangent les postes dans l'ordre choisi dans l'administration. La ligne « Total » de l'export des heures par bénévole n'a plus de décimales parasites (#1552). Le fichier des codes de secours téléchargé le 1er du mois écrit « 1er ».
- **Écrire aux bénévoles** : si le serveur ne répond pas, l'aperçu le dit. À l'envoi, le message indique que l'envoi n'est pas confirmé et renvoie à « Messages envoyés » avant tout nouvel essai.
- **Pages légales et page introuvable** : elles écrivent « email », comme le reste du site (#1586).
- **Liste des membres** : les lignes ne préchargent plus la fiche de chaque membre en arrière-plan, ce qui lançait des milliers de requêtes inutiles. <!-- interne -->
- **API** : les heures d'un spectacle doivent être au format HH:MM (#1564) ; un nom de poste ou un libellé de créneau vide est refusé (#1565) ; une organisation créée par le super admin ne peut plus recevoir une adresse qui finit par un tiret. <!-- interne -->
- **Moteurs de recherche** : le jeton de la politique de scripts ne contient plus de barre oblique, que Google prenait pour une adresse du site (pages introuvables dans la Search Console) ; `robots.txt` autorise le chargement du logo des organisations. <!-- interne -->
- **Suivi des erreurs** : trois erreurs levées par des scripts que des navigateurs intégrés ajoutent aux pages (`SCDynimacBridge`, `window.webkit.messageHandlers`, `InvalidAccessError` dans `postMessage`) ne sont plus remontées. <!-- interne -->

### Sécurité

- **Dépendances** : `cross-spawn` 7.1.2 (GHSA-ghv9-86vm-4v8m), `minimatch` 11.0.10 (GHSA-cf2h-pxjq-68xw) et `glob` 14.0.7 (GHSA-qxr8-q827-836c) ; l'exception `picomatch` est retirée. Seuls des outils de build et d'export les utilisent. <!-- interne -->
- **Analyse des avis de non-remise** : une expression régulière au temps de calcul super-linéaire est remplacée par une lecture linéaire (#1539). <!-- interne -->

### Contributions

Merci aux personnes extérieures au projet dont les PR sont dans cette version.

- [@akx-vishnu](https://github.com/akx-vishnu) : [#1584](https://github.com/pvollenweider/benevoles/pull/1584), [#1600](https://github.com/pvollenweider/benevoles/pull/1600), [#1602](https://github.com/pvollenweider/benevoles/pull/1602), [#1603](https://github.com/pvollenweider/benevoles/pull/1603), [#1604](https://github.com/pvollenweider/benevoles/pull/1604), [#1606](https://github.com/pvollenweider/benevoles/pull/1606), [#1609](https://github.com/pvollenweider/benevoles/pull/1609), [#1615](https://github.com/pvollenweider/benevoles/pull/1615), [#1616](https://github.com/pvollenweider/benevoles/pull/1616), [#1617](https://github.com/pvollenweider/benevoles/pull/1617), [#1618](https://github.com/pvollenweider/benevoles/pull/1618), [#1619](https://github.com/pvollenweider/benevoles/pull/1619), [#1621](https://github.com/pvollenweider/benevoles/pull/1621), [#1624](https://github.com/pvollenweider/benevoles/pull/1624), [#1627](https://github.com/pvollenweider/benevoles/pull/1627), [#1629](https://github.com/pvollenweider/benevoles/pull/1629), [#1630](https://github.com/pvollenweider/benevoles/pull/1630), [#1632](https://github.com/pvollenweider/benevoles/pull/1632)
- [@Kouakouy](https://github.com/Kouakouy) : [#1518](https://github.com/pvollenweider/benevoles/pull/1518), [#1524](https://github.com/pvollenweider/benevoles/pull/1524), [#1528](https://github.com/pvollenweider/benevoles/pull/1528), [#1530](https://github.com/pvollenweider/benevoles/pull/1530), [#1538](https://github.com/pvollenweider/benevoles/pull/1538), [#1539](https://github.com/pvollenweider/benevoles/pull/1539), [#1540](https://github.com/pvollenweider/benevoles/pull/1540), [#1589](https://github.com/pvollenweider/benevoles/pull/1589)
- [@Beehtrix](https://github.com/Beehtrix) : [#1612](https://github.com/pvollenweider/benevoles/pull/1612), [#1626](https://github.com/pvollenweider/benevoles/pull/1626), [#1633](https://github.com/pvollenweider/benevoles/pull/1633)
- [@maghen-rostant](https://github.com/maghen-rostant) : [#1637](https://github.com/pvollenweider/benevoles/pull/1637)

## [2.9.0] — 2026-11-27

### En bref

- **Toutes ses inscriptions en un lien** : chaque bénévole retrouve ses créneaux de tous vos événements sur une seule page, et peut y abonner son agenda.
- **50 modèles de messages prêts à l'emploi**, à ajouter en un clic.
- **Partager un seul créneau** qui manque de monde, par un lien ou un QR code.
- **Une page d'inscription plus lisible** : liste ou frise selon l'écran, détails d'un créneau sans le choisir, et créneaux regroupés par secteur si vous le souhaitez.
- **Des créneaux qui se chevauchent**, quand votre événement l'autorise.

### Mise à jour depuis 2.8.x

Les migrations ajoutent des colonnes sans rien retirer ; elles passent par le Job habituel (Kubernetes) ou au démarrage (Docker Compose).

- **Kubernetes : action requise avant la mise à jour.** L'application et les migrations se connectent chacune avec leur propre rôle PostgreSQL : créer les rôles `benevoles_owner` et `benevoles_app`, puis les secrets GitHub `APP_DB_PASSWORD` et `MIGRATE_DB_PASSWORD`, sans quoi le déploiement s'arrête avant de toucher au cluster. Le conteneur de l'application passe aussi en lecture seule. Voir `docs/deploiement.md`, « Mise à jour depuis 2.8.x ».
- **Docker Compose** : rien à changer.
- **Facultatif** : les réglages `IMAP_*` activent la lecture des refus d'emails arrivés après l'envoi (`docs/configuration.md`).

### Ajouté

- **Mes inscriptions, pour toute l'organisation** : un lien personnel rassemble les créneaux à venir d'un bénévole dans tous vos événements ; il peut y annuler un créneau, et « J'ai perdu mon lien » le lui renvoie (#1429).
- **Mon calendrier** : le bénévole abonne son agenda à tous ses créneaux confirmés, qui se met à jour tout seul quand un horaire change (#1429).
- **Bibliothèque de modèles de messages** : 50 textes en 11 catégories, avec l'aperçu de l'email ; les mentions « [à compléter] » bloquent l'envoi tant qu'elles restent (#1414).
- **Partager ce créneau** : depuis « Où manque-t-il du monde ? », un lien public et un QR code vers un seul créneau, qui peut accepter des inscriptions après la fermeture de l'événement (#1386).
- **Détails d'un créneau sans le choisir** : un lien « Détails » sous chaque créneau de la liste, et une ligne sous la frise pour le créneau survolé, parcouru au clavier ou touché (#1471).
- **Créneaux regroupés par secteur sur la page d'inscription**, en liste comme en frise ; désactivé par défaut, vos secteurs ne sont visibles des bénévoles que si vous l'activez (#1469).
- **Créneaux qui se chevauchent** : une option de l'événement autorise deux créneaux aux mêmes heures, avec confirmation ; les chevauchements restent signalés dans les inscriptions (#1467).
- **Alerte immédiate** quand l'adresse d'un bénévole attendu dans les trois jours est refusée, avec son prochain créneau et son téléphone (#1476).
- **Refus d'emails arrivés après l'envoi** : l'adresse passe « Adresse à vérifier » dans le quart d'heure, comme pour un refus immédiat.
- **État du service** : [statut.benevol.app](https://statut.benevol.app), hébergé hors du serveur, vérifie le site toutes les 5 minutes et garde l'historique des incidents (#1387).
- **Pages en Markdown** : chaque page publique existe aussi à son adresse suivie de `.md`.
- **Vidéos** : « Retrouver toutes mes inscriptions », l'ajout d'un modèle de la bibliothèque, et onze vidéos actualisées.
- **Emails envoyés aux administrateurs** : sur la fiche d'une organisation, l'opérateur voit par jour et par type les emails envoyés à ses administrateurs sur les 30 derniers jours, acceptés ou refusés, sans adresse ni contenu. <!-- interne -->
- **Adresses refusées après l'envoi, côté opérateur** : les avis de non-remise sont lus toutes les quinze minutes dans la boîte des notifications, et la page « Santé du service » affiche le dernier passage et les avis non rapprochés. Jusqu'au 31 décembre 2026, un avis qui concerne un email envoyé avant cette version est rapproché par l'adresse seule. La mise en route est décrite dans la configuration. <!-- interne -->
- **Santé du service** : la page affiche aussi la mémoire, le CPU, la durée de marche, la taille de la base et les connexions ouvertes. <!-- interne -->
- **Chaîne YouTube** : la chaîne @benevolapp est en ligne avec une playlist par thème ; `make video-youtube` y envoie une vidéo avec ses sous-titres et sa vignette. Le site garde ses propres vidéos. <!-- interne -->
- **Vidéos, test de régression** : `npm run video:regress` réassemble quelques vidéos de référence avec les outils actuels et compare le résultat à la version acceptée. <!-- interne -->

### Modifié

- **Frise ou liste selon l'écran** : la page d'inscription choisit la vue la plus lisible ; l'organisateur peut imposer l'une ou l'autre, et le choix du visiteur l'emporte toujours (#1407).
- **Vue Liste** : chaque créneau disponible porte la couleur de son poste ; ceux qu'on ne peut pas choisir sont plus discrets.
- **Créneaux courts** : la ligne sous la frise donne le nom, les horaires et les places du créneau pointé ; dans la frise des organisateurs, une barre courte montre d'abord son libellé (#1470).
- **Convention des bénévoles** : c'est son nom partout, et une organisation peut choisir de ne pas en demander (#1468).
- **Emails de confirmation et de rappel** : le bouton **Mes inscriptions** ouvre toutes les inscriptions auprès de l'organisation ; les liens déjà reçus fonctionnent toujours (#1429).
- **Plannings imprimables** : les journées denses sont découpées en tranches de six heures, le planning par poste n'imprime plus de frise inutile, le planning individuel donne un tableau par journée, et la liste avec téléphones passe en paysage (#1431, #1444).
- **Nouveaux espaces validés automatiquement** : au plus 100 emails groupés par jour, jusqu'à leur relecture par l'opérateur.
- **Page d'accueil** : la première phrase dit ce qu'est benevol.app, « un logiciel libre de planning pour bénévoles ».
- **Statistiques de l'opérateur** : la page se lit en deux groupes, « Charge actuelle » et « Croissance et inscription ». Le premier ajoute les événements en cours et à venir, le rythme des inscriptions, l'heure la plus chargée, les emails en attente, un graphique « Charge par jour » et les 10 prochains événements. La liste des organisations signale celles qui ont un événement en cours ou proche, et peut filtrer dessus. <!-- interne -->
- **Isolation réseau** : dans le cluster, chaque composant ne joint plus que ce dont il a besoin. L'application joint la base, le DNS, Traefik et internet ; PostgreSQL et le serveur de médias n'ouvrent aucune connexion sortante ; les sauvegardes, les migrations et les tâches planifiées sont limitées de la même façon. <!-- interne -->
- **Référencement** : données structurées complétées (éditeur, contact, dates de modification, pages vidéo), une seule redirection depuis une adresse sans « www » ni « https », et pages modifiées signalées aux moteurs IndexNow après chaque mise en ligne. <!-- interne -->

### Sécurité

- **Inscription avec confirmation par e-mail** : la page affichée après l'envoi est la même pour toutes les demandes ; c'est l'e-mail reçu qui dit la suite.
- **Liens reçus par email** : après trop de liens erronés depuis un même réseau, les pages de confirmation, de place proposée et « Je ne peux pas » se bloquent une heure pour ce réseau, et le disent.
- **Sauvegardes** : elles sont chiffrées avec GnuPG, qui refuse un fichier modifié après coup ; les anciens fichiers restent lisibles. La copie hors site vit dans son propre namespace, hors de portée du compte de déploiement, et un fichier déjà envoyé n'est plus jamais réécrit (`docs/deploiement.md`). <!-- interne -->
- **Rôles PostgreSQL en production** : l'application se connecte avec un rôle qui ne peut que lire et écrire des lignes, les migrations avec le rôle propriétaire du schéma. Deux nouveaux secrets, `APP_DB_PASSWORD` et `MIGRATE_DB_PASSWORD`, une nouvelle clé `MIGRATE_DATABASE_URL`, et des rôles à créer à la main avant le déploiement (`docs/deploiement.md`, « Rôles PostgreSQL »). <!-- interne -->
- **Fichiers de l'application en lecture seule** : le serveur ne peut plus modifier ses propres fichiers ; sur Kubernetes, le conteneur a un système de fichiers en lecture seule, avec trois volumes pour ce qu'il écrit. Rien à changer avec Docker Compose (`docs/deploiement.md`, « Restrictions des pods »). <!-- interne -->
- **Dépendances** : nginx du serveur de médias passe à la branche stable 1.30 et n'annonce plus sa version ; `effect` passe à 3.22.5 (GHSA-7589-6fvf-x4pw). Aucune des failles corrigées n'était atteignable. <!-- interne -->

### Corrigé

- **Inscription avec confirmation par e-mail** : une personne n'est plus refusée parce qu'une autre a fait des demandes avec son adresse, et une demande qui échoue ne remplace plus celle en attente.
- **Rappels propres à un événement** : un rappel ajouté ou modifié après son heure ne part plus pour les personnes déjà inscrites.
- **Poste attribué par l'organisation** : une question posée seulement à ce poste, et le nom du poste, n'apparaissent plus sur la page d'inscription.
- **Rétablir une inscription** : refusé, avec la fiche à utiliser, quand la fiche de la personne a été effacée ou fusionnée.
- **Accès accueil** : il enregistre les présences du jour affiché, et seulement pour les personnes que la page montre.
- **Longueurs et nombres maximums** sur les fiches, les commentaires, le programme des spectacles et les places, avec un message clair, et signalés ligne par ligne à l'import.
- **Connexion interrompue** : la page se recharge d'elle-même, ou propose « Recharger la page », au lieu d'un écran d'erreur en anglais.
- **`/llms.txt`** : un lien vers une section d'une page mène à cette section.
- **Mise à jour sans coupure** : lors d'un déploiement, l'ancien pod attend que le routeur cesse de lui envoyer des requêtes avant de s'arrêter. <!-- interne -->
- **Suivi des erreurs** : les connexions coupées (y compris leur forme Firefox, « Error in input stream ») et les scripts injectés par une extension du visiteur ne sont plus envoyés à Sentry. <!-- interne -->
- **Robustesse des routes** : un corps de requête mal formé reçoit une erreur 400 au lieu d'une erreur serveur ; deux demandes d'inscription simultanées pour une même nouvelle adresse aboutissent toutes deux ; le nettoyage de nuit conserve une organisation réactivée entre-temps. <!-- interne -->
- **Droits** : la page Équipe ne permet plus de modifier un compte d'administration de la plateforme ; la liste des accès accueil ne retient que les comptes de l'organisation ; le cookie de l'organisation choisie par l'opérateur porte le préfixe `__Host-` (à choisir de nouveau une fois). <!-- interne -->
- **Intégration continue** : les tests de droits couvrent toutes les formes d'export des routes ; un avis de sécurité sans correctif peut être accepté un mois au plus, avec sa raison (première exception : `picomatch`, jusqu'au 17 décembre 2026). <!-- interne -->

## [2.8.0] — 2026-11-17

### En bref

- **Qui est venu, qui est reparti** : le jour J, une absence ou un départ avant la fin se note d'un geste, et ne gonfle jamais les heures attestées.
- **Un accès accueil pour un seul événement** : une personne extérieure à l'équipe marque les présences, sans rien voir d'autre de l'espace.
- **Des rappels à votre rythme** : jusqu'à trois délais propres à un événement, en heures ou en jours.
- **Une page pour les bénévoles d'un poste**, envoyée avec la confirmation et les rappels.
- **Un poste réservé selon une réponse** à une de vos questions à choix.

### Mise à jour depuis 2.7.x

Les migrations passent par le Job habituel (Kubernetes) ou au démarrage (Docker Compose) ; elles ajoutent des tables et des colonnes sans rien retirer.

- **Docker Compose** : `CRON_SECRET` devient obligatoire dans `.env`, et le fichier lance lui-même les tâches planifiées. Retirer d'abord du cron de l'hôte les appels à `/api/cron/*` (`docs/deploiement.md`, « Mise à jour depuis 2.7.x »).

### Ajouté

- **Absences et départs avant la fin** le jour J et dans les inscriptions, avec compteurs et colonnes dans l'export des présences ; une participation terminée avant la fin est comptée à part, jamais en heures (#1141).
- **Accès accueil pour le jour J**, limité à un événement, invité par email, révocable, effacé 90 jours après son dernier accès (#1142).
- **Délais de rappels propres à un événement**, dans l'onglet Messages, avec l'aperçu du prochain envoi (#1139).
- **Page d'information par poste**, dont le lien part avec la confirmation, les rappels et la page Mes inscriptions (#1324).
- **Poste réservé selon une réponse** à une question à choix, vérifiée à chaque inscription (#962).
- **Navigateurs compatibles** : une page de la documentation, et un message clair sur un appareil trop ancien (#1343).
- **Essayer sur sa machine** avec `docker-compose.essai.yml`, et premier super admin créé au démarrage d'une instance auto-hébergée (#1333, #1334).
- **Pages publiques** : Logiciel libre, Mairies et collectivités, Citer benevol.app, Continuité du service (#1323, #1325, #1326, #1357).

### Modifié

- **Conditions d'utilisation** : un arrêt définitif du service hébergé serait annoncé au moins trois mois à l'avance (#1357).
- La recherche dans la documentation lit tout le texte des fiches, comprend les mots proches et classe par pertinence (#1319).
- La confirmation d'une inscription par email montre le nom et le téléphone qu'elle enregistrera.
- Emails et titres d'onglet disent « benevol.app », ou le nom de l'instance (#1340).
- Vidéos de formation : une nouvelle vidéo sur l'accès accueil, et quinze vidéos actualisées (présences, rappels, attestations, membres, pages d'information, créneaux…).

### Corrigé

- Le site fonctionne de nouveau avec Safari 15.4 à 16.3 (#1343).
- Les rappels horaires n'épuisent plus la mémoire du serveur, et ne partent plus en double quand deux exécutions se chevauchent (#1362).
- Le nettoyage nocturne ne s'arrête plus sur l'email d'une organisation supprimée.
- Une erreur de champ n'est plus annoncée deux fois par un lecteur d'écran (#739).
- La vidéothèque annonce la durée réelle des vidéos.

### Exploitation

- **Docker Compose** : service `cron` intégré et contrôle de santé de l'application (#761).
- Une instance lancée depuis l'image publiée n'envoie plus ses erreurs de navigateur au Sentry de benevol.app (#1335).

## [2.7.0] — 2026-11-10

### En bref

- **Les secteurs pour tous** : regrouper des postes sous un secteur, avec un responsable pour tout le secteur, sans passer par la bêta. L'option se choisit événement par événement et reste désactivée par défaut.
- **Le jour J, un besoin de dernière minute** : un créneau créé depuis la page Jour J et proposé aussitôt aux bénévoles présents ce jour-là.
- **Moins de relances inutiles** : un bénévole répond « Je ne peux pas » pour un créneau précis, et l'organisateur le voit en cherchant du monde.
- **Faire le ménage dans les membres** : supprimer ou désactiver une sélection en une fois.
- **Des inscriptions publiques vérifiées, si vous le souhaitez** : une option par événement demande de confirmer son adresse email avant que l'inscription compte.

### Mise à jour depuis 2.6.x

Les migrations passent par le Job habituel (Kubernetes) ou au démarrage (Docker Compose) ; elles ajoutent des tables et des colonnes sans rien retirer. Les secteurs déjà adoptés continuent de fonctionner ; l'opérateur n'a plus à les ouvrir.

- **Docker Compose** : l'application n'écoute plus que sur `127.0.0.1:3000`. Une installation qui y accède depuis une autre machine doit publier le port sur une interface privée derrière un proxy de confiance (`docs/deploiement.md`).

### Ajouté

- **Confirmation par email des inscriptions publiques**, option par événement désactivée par défaut (#1253) : sans lien personnel, les places sont réservées au plus 24 heures, jamais au-delà du premier créneau, jusqu'au clic sur **Confirmer mon inscription**. L'organisateur voit ces demandes à part ; à l'échéance, les places sont libérées et la liste d'attente prévenue.
- **Ajouter un besoin le jour J** (#1304) : un créneau créé en deux étapes depuis la page Jour J, puis proposé par email et notification aux bénévoles inscrits ce jour-là.
- **« Je ne peux pas » pour un créneau** (#1303) : depuis l'email « On cherche encore du monde », la réponse vaut pour ce seul créneau ; « Chercher des bénévoles » affiche « A répondu non le … » sans retirer la personne.
- **Supprimer ou désactiver plusieurs membres** (#1305, #1307) : sélection sur le filtre affiché, une seule confirmation. Les membres qui ont des inscriptions ne sont jamais supprimés ; une case permet de les désactiver au passage.
- **Manifeste et guides pratiques** : une page qui dit pourquoi benevol.app existe et ce qu'il ne fera pas, et une rubrique `/ressources` de sept guides pour organiser ses bénévoles, utiles aussi sans logiciel.

### Modifié

- **Secteurs et responsables de secteur** sortis de la bêta (#1311) ; les échanges de créneaux, la protection des pauses et de la charge, les disponibilités datées et la proposition d'affectations restent en bêta.
- **Une couleur par type de poste**, la même partout (accueil en bleu, secours en rouge, buvette en ambre…) ; la couleur choisie par l'organisateur reste prioritaire. Le champ Poste propose une vingtaine d'exemples réels.
- **Guides** illustrés de captures là où ils décrivent un écran, et vidéos des secteurs et des fonctions bêta refilmées.

### Corrigé

- Plusieurs demandes acceptées pour un même bénévole donnent un seul email de confirmation.
- Le lien de désabonnement des nouveautés ne désabonne plus à la simple ouverture par un scanner de messagerie.
- Appliquer des réglages à tout un poste qui a beaucoup de créneaux ne finit plus en erreur.
- L'ajout manuel d'un bénévole ne reste plus bloqué sur « Ajout en cours… » après une coupure réseau.
- La page d'une organisation sans événement à venir n'est plus proposée aux moteurs de recherche.

### Exploitation

- Alertes de sauvegarde, de copie hors site et de test de restauration par push et email, une fois par jour au plus ; le test de restauration recharge vraiment le dernier dump.
- Compteurs d'emails conservés après la purge de la file d'envoi, et page Santé du service qui sépare les adresses refusées des vraies pannes.

## [2.6.0] — 2026-11-01

### En bref

- **Préparer les affectations, puis les publier en une fois (bêta)** : les disponibilités de chaque membre date par date, un planning en brouillon qui ne prend aucune place, une proposition de répartition à relire, puis une publication tout ou rien avec un seul email par personne.
- **Protéger les pauses et la charge (bêta)** : des limites choisies par l'organisation (travail sans pause, heures par journée, repos, pause repas, jours sans mission, trajet entre deux lieux, moins de 18 ans) que personne ne peut dépasser.
- **Des secteurs pour les grands événements (bêta)** : plusieurs postes regroupés sous un secteur, avec un responsable pour tout le secteur, des filtres, des documents et des messages par secteur.
- **Les bénévoles échangent leurs créneaux (bêta)** : sur un même poste ou entre postes d'un même secteur, avec ou sans validation de l'organisation.
- **Au quotidien** : la page Jour J se met à jour seule, les bénévoles abonnent leur agenda à leurs créneaux, une question peut viser certains postes, un poste peut être attribué par l'organisation uniquement, et un taux horaire facultatif estime la valeur du bénévolat.
- **Des emails sur lesquels compter** : les envois à beaucoup de personnes partent par vagues et sont suivis envoi par envoi, et plusieurs ajouts ou annulations à la suite donnent un seul email.
- **Sécurité renforcée** : sessions, liens personnels, inscription publique, politique de scripts imposée et données, et une double authentification pour le super admin. Chaque organisateur se reconnecte une fois après la mise à jour.

### Mise à jour depuis 2.5.x

Les migrations passent par le Job habituel (Kubernetes) ou au démarrage de l'application (Docker Compose) ; elles ajoutent des tables et des colonnes sans rien retirer. Les fonctions bêta restent fermées tant que l'opérateur ne les ouvre pas dans l'espace super admin et qu'un propriétaire n'y fait pas participer son organisation dans **Paramètres**. Détail : [Mise à jour depuis 2.5.x](docs/deploiement.md#mise-à-jour-depuis-25x) dans `docs/deploiement.md`.

- **Docker Compose : action requise avant la mise à jour.** `POSTGRES_PASSWORD` et `AUTH_SECRET` n'ont plus de valeur par défaut : sans eux, Compose refuse de démarrer. PostgreSQL n'est plus publié sur l'hôte (port 5432) ; `docker-compose.override.example.yml` donne un accès ponctuel sur `127.0.0.1`. Sur un volume existant, le mot de passe enregistré par PostgreSQL ne change pas avec la variable : suivre « Mettre à jour une installation Compose existante » dans `docs/deploiement.md` (sauvegarde, nouveau mot de passe enregistré dans PostgreSQL puis dans `.env`, redémarrage).
- **`AUTH_SECRET` et `CRON_SECRET`** : en production, le serveur refuse de démarrer avec une valeur d'exemple publiée dans le dépôt (dont l'ancienne valeur par défaut de `docker-compose.yml` et l'ancienne valeur de `.env.example`), un mot comme « change-me » ou « placeholder », ou une valeur de moins de 10 caractères différents. Générer une valeur aléatoire propre à l'instance (`openssl rand -base64 48`) ; avant de changer un `AUTH_SECRET` déjà utilisé, lire `docs/configuration.md` (registre des effacements).
- **Double authentification du super admin** : `TOKEN_ENCRYPTION_KEY` doit être définie (elle l'est déjà en production, où le serveur refuse de démarrer sans elle) ; elle chiffre aussi le secret du second facteur. Sans elle, le super admin ne peut pas activer le second facteur, donc pas se connecter. Chaque super admin active le second facteur à sa prochaine connexion, avec une application d'authentification, et garde ses codes de secours. En cas de perte du téléphone et des codes : réinitialisation d'urgence décrite dans `docs/double-authentification.md`.
- **Reconnexion des organisateurs** : les sessions d'administration sont maintenant fermées côté serveur ; chaque organisateur se reconnecte une fois après la mise à jour.
- **Seed en production** : lancé avec `NODE_ENV=production`, `npm run db:seed` refuse de s'exécuter si `ADMIN_PASSWORD` ou `ORG_ADMIN_PASSWORD` manque ou ne respecte pas les règles des mots de passe ; relancé sur des comptes existants, il ferme leurs sessions ouvertes.
- **Kubernetes** : `k8s/deployment.yaml` donne à l'application, une à une, les seules clés de `benevoles-secret` qu'elle lit (`DATABASE_URL`, `AUTH_SECRET` et `TOKEN_ENCRYPTION_KEY` obligatoires), et le nouveau `k8s/networkpolicy.yaml` refuse par défaut les connexions entrantes dans le namespace, sauf depuis Traefik (pod `app.kubernetes.io/name=traefik` de `kube-system`) et vers PostgreSQL depuis l'application, la migration et la sauvegarde. Sur un autre cluster, vérifier ces étiquettes avant d'appliquer les règles (« Isolation réseau » dans `docs/deploiement.md`).

### Ajouté

- **Disponibilités datées, en bêta** (#1146) : la carte « Disponibilités datées » des informations de l'événement propose « Recueillir les disponibilités pour cet événement », avec une date limite facultative. La page **Disponibilités** de l'onglet Inscriptions envoie à des membres leur lien personnel « Indiquer mes disponibilités », relance ceux qui n'ont pas répondu, montre qui a répondu, avec des filtres par état, et permet de corriger une réponse, même après la date limite. Sur la page « Mes disponibilités pour … », sans compte, chaque personne choisit pour chaque date « Disponible à certaines heures », avec un ou plusieurs horaires (une nuit peut finir le lendemain), ou « Pas disponible » ; « Reprendre les horaires du … » recopie la date précédente, les oublis sont signalés en une fois, et la page dit jusqu'à quand les réponses peuvent changer. Après la date limite, les réponses restent affichées sans pouvoir être changées. Seuls les organisateurs voient les réponses. Arrêter la collecte désactive les liens et garde les réponses ; une adresse corrigée reçoit un nouveau lien. Ces réponses sont effacées avec les données de la personne, et une fusion de membres ne réunit jamais deux réponses différentes.
- **Affectations en brouillon et publication groupée, en bêta** (#1146) : sur un événement qui recueille les disponibilités, la page **Affectations en brouillon** montre une ligne par personne et une colonne par date, comme un tableur : la réponse du jour, les missions et les brouillons, avec les heures, les limites de charge et une ligne **À pourvoir**. **+ Ajouter** dans une case prépare une affectation en brouillon, qui ne prend aucune place, n'envoie rien et n'apparaît dans aucun compteur ni export. **Publier les affectations** publie tout d'un coup, ou rien si un point bloque (places, chevauchements, postes réservés, âge, limite par personne, pauses et charge, confirmation pour qui a dit ne pas être disponible), et chaque personne reçoit un seul email. Après la publication, une personne peut corriger ses disponibilités jusqu'à la fin de l'événement, sans que personne ne soit déplacé : la mission concernée est marquée « À revoir », les propriétaires et organisateurs reçoivent un email regroupé, et son lien mène aux missions à revoir. Dans les inscriptions, ces places sont notées « Affectation publiée ».
- **Affecter selon les disponibilités, en bêta** (#1146) : pour un créneau, la page **Affecter selon les disponibilités** regroupe les personnes par disponibilité (tout le créneau d'abord, puis une partie, sans réponse, pas disponible), avec leurs heures déjà prévues, les missions enchaînées sans pause et les limites de pauses et de charge, triées par défaut pour répartir la charge. **Ajouter en brouillon** est l'action principale ; **Inscrire maintenant** inscrit tout de suite et envoie un email. Ajouter, accepter une demande, **Rétablir** une inscription ou valider un échange sur des heures où la personne a dit ne pas être disponible demande de cocher « … quand même », ici comme dans l'ajout manuel des inscriptions ; le journal garde cette confirmation.
- **Proposition d'affectations, en bêta** (#1172) : sur la page **Affectations en brouillon**, **Générer une proposition** propose une répartition pour les dates, postes et personnes choisis, selon les disponibilités, les règles de l'événement (places, âge, postes réservés, chevauchements, pauses et charge) et l'objectif d'heures de chacun, avec une rotation des activités, les ajouts de nuit, une réserve sur place et des souhaits par personne. Elle est calculée en tâche de fond et écrite dans les affectations en brouillon, jamais publiée et sans aucun email ; elle ne remplace que les brouillons proposés et non verrouillés de son périmètre. Le résultat s'affiche en haut de la page : places couvertes, état (« Couverture complète impossible », « Couverture partielle », « Calcul arrêté avant la fin »), raison des places vides en une ou deux phrases et charge de chaque personne. Vous relisez, **Verrouillez** ou corrigez, puis publiez. **Proposer une autre répartition** cherche une répartition différente des propositions précédentes, et la page dit quand il n'y en a pas. Les propositions sont numérotées (« Proposition 3 »).
- **Protection des pauses et de la charge, en bêta** (#1171) : la carte « Protection des pauses et de la charge » des informations de l'événement fixe des limites que personne ne peut dépasser : travail sans vraie pause, durée par journée de service et sur tout l'événement, repos entre deux journées, attente entre deux missions d'une même journée. S'y ajoutent, au choix, une pause repas sur des plages horaires (un créneau ou un poste peut être marqué « Repas sur le pouce possible »), un nombre de jours sans mission sur une période de journées d'affilée, une marge de trajet de 0 à 15 minutes entre deux missions à des lieux différents, et des limites plus strictes pour les moins de 18 ans, selon l'âge du jour de chaque mission (la date de naissance est alors demandée). L'organisation peut fixer des limites plus strictes pour une personne, et chaque bénévole peut en demander depuis « Mes inscriptions » ; la plus stricte s'applique. Chaque valeur est choisie par l'organisation, avec un aperçu des programmes actuels avant d'activer ; « Repères du droit du travail salarié » propose des valeurs avec leur source, sans en faire une obligation. Une mission de « standby » compte comme du travail. L'inscription, l'ajout à la main, les changements d'horaires, les échanges, les acceptations, « Rétablir » et la liste d'attente disent quelle limite est en cause, quand et de combien, et l'affectation est refusée. Les Paramètres proposent des valeurs pour les nouveaux événements.
- **Lieux des missions, en bêta** (#1171) : avec la protection des pauses et de la charge, la page Créneaux liste les lieux de l'événement (une scène, un chapiteau, un dépôt) et chaque créneau peut en recevoir un. Deux missions en même temps à deux lieux sont refusées ; le trajet d'un créneau sans lieu n'est pas vérifié, et la carte dit combien il y en a.
- **Secteurs, en bêta** (#1147) : un secteur regroupe plusieurs postes d'un événement, par exemple « Parking » pour « Parking Nord » et « Parking Mairie ». La carte « Secteurs » des informations de l'événement propose « Organiser les postes par secteurs ». « Gérer les secteurs et postes » range alors les postes sous leur secteur, dans un seul arbre, avec « Autres postes » en dernier : créer, renommer, réordonner et archiver les secteurs, ajouter un poste dans un secteur ou le déplacer. Dans le formulaire d'un créneau, d'une série ou d'une permanence, le champ « Secteur » vient avant « Poste » ; un poste existant garde son secteur. La frise des créneaux et le PDF du planning rangent les postes par secteur, et chaque secteur se replie sur la frise. Dès le premier secteur enregistré, l'événement garde cette organisation, et la duplication la reprend. Un propriétaire peut l'activer par défaut pour les nouveaux événements dans les Paramètres. Les bénévoles ne voient aucun secteur.
- **Filtre et messages par secteur, en bêta** (#1170) : un champ **Secteur** limite à un secteur, ou à « Autres postes », les pages Inscriptions, « Où manque-t-il du monde ? », Jour J et Documents. Les compteurs ne portent que sur ces postes, et le choix suit dans les exports (présences, synthèse des réponses, export complet, plannings, feuilles à imprimer, badges et résumé), avec « Secteur : … » sous le titre ; l'archive de l'événement reste complète. « Écrire aux bénévoles » propose « Les bénévoles d'un secteur » : le message part aux bénévoles confirmés des postes du secteur au moment de l'envoi, une fois par personne, et le nombre de destinataires s'affiche avant l'envoi.
- **Responsables de tout un secteur, en bêta** (#1169) : un responsable peut suivre tout un secteur plutôt qu'un poste. Le formulaire d'ajout demande « Tout un secteur » ou « Un poste précis », et la page des responsables les classe par secteur. Son lien montre en lecture seule tous les postes du secteur, classés par poste, avec un filtre par jour ; il reçoit les emails d'inscription et de désistement de ces postes, un seul par adresse. Les responsables existants gardent leur poste et leur lien.
- **Échanges de créneaux entre bénévoles, en bêta** (#1174, #1175) : la carte « Échanges de créneaux » des informations de l'événement propose « Autoriser les demandes d'échange de créneaux », et « Valider chaque échange ». Sur sa page « Mes inscriptions », un bénévole confirmé publie « Je cherche à échanger ce créneau » ; les personnes inscrites sur un autre créneau du même poste, ou d'un autre poste du même secteur, et qui pourraient le prendre, voient la mission (sans nom) et proposent l'un des leurs ; il accepte ou refuse en voyant « Tu cèdes » et « Tu reçois », avec le prénom et l'initiale de l'autre personne. Les deux créneaux sont échangés d'un seul coup, en revérifiant les règles d'inscription et le délai d'annulation ; chacun garde son lien personnel, et tous deux reçoivent un email. Un échange qui touche un créneau sur validation, ou tous si l'événement le demande, attend la validation des organisateurs dans la page Inscriptions, avec un email. Une demande prend fin, et les personnes sont prévenues, quand une inscription ou un créneau change ou disparaît, quand un poste change de secteur, ou quand l'organisation désactive les échanges, ce qui demande une confirmation qui dit combien de demandes seront annulées. Les propriétaires choisissent la valeur de départ des nouveaux événements dans les Paramètres.
- **Fonctions bêta** (#1168) : les fonctions avancées ci-dessus s'essaient en bêta. L'opérateur ouvre une fonction à l'essai depuis la page « Fonctions bêta » de l'espace super admin, puis un propriétaire fait participer son organisation dans les **Paramètres** ; chaque fonction s'active ensuite événement par événement. Participer ne modifie aucun événement et n'envoie rien ; arrêter bloque seulement les nouvelles adoptions, et un événement qui utilise déjà une fonction la garde. Chaque changement est inscrit au journal de l'opérateur ou au journal d'activité de l'organisation.
- **Page « Mes inscriptions » installable, et rappels sur iPhone** (#593) : la page personnelle du bénévole peut s'ajouter à l'écran d'accueil ou s'installer comme une application, avec son nom et son icône ; elle ouvre toujours la page du bénévole qui l'a installée. Sur iPhone et iPad, où les notifications ne fonctionnent qu'une fois la page ajoutée à l'écran d'accueil, la page affiche à la place du bouton « Recevoir des rappels push » les étapes pour l'y ajouter. Pas de mode hors ligne.
- **Valoriser le travail bénévole** (#867) : dans les Paramètres, la section « Valorisation du bénévolat » permet aux propriétaires d'indiquer un taux horaire facultatif, avec sa devise (CHF ou EUR). Avec un taux, le résumé de l'événement donne la valeur estimée des heures prévues et, parmi elle, celle des heures attestées, présentée comme une estimation de l'association (contribution volontaire en nature), pas une valeur officielle ; l'export « Heures par bénévole » ajoute quatre colonnes. Aucun taux n'est proposé. Sans taux, rien ne change.
- **Questions posées à certains postes seulement** (#1140) : dans l'éditeur des questions, « À qui poser cette question ? » propose « Tous les bénévoles » (par défaut, et pour toutes les questions existantes) ou « Certains postes seulement ». Sur le formulaire, la question n'apparaît qu'aux bénévoles qui choisissent un créneau de l'un de ces postes ; cachée, elle n'est jamais obligatoire. Un bénévole qui quitte le dernier créneau concerné garde sa réponse, qui n'est plus obligatoire. La synthèse ne compte que les bénévoles de ces postes, et la copie d'un événement reprend le réglage. Le choix « Toujours » des questions de suivi devient « Toujours (sans condition) ».
- **Postes attribués par l'organisation uniquement** (#1145) : dans « Gérer les postes », l'éditeur « Accès » d'un poste propose la case « attribué par l'organisation uniquement », pour la régie, la caisse ou la coordination. Ses créneaux n'apparaissent plus sur la page d'inscription, dans les liens de groupe, la page intégrée à un site, les places affichées sur la page de l'organisation ni dans « Chercher des bénévoles », et personne ne peut s'y inscrire, même avec un lien. Les organisateurs y ajoutent les personnes à la main, avec les contrôles habituels ; elles le voient sur leur page personnelle. Désactivé par défaut.
- **La page « Jour J » se met à jour seule** (#1141) : tant qu'elle est ouverte, elle relit la liste toutes les 25 secondes environ, et tout de suite au retour sur la page ou du réseau ; une présence marquée sur un autre téléphone y apparaît sans recharger la page. La recherche, le focus et la position dans la page restent en place. L'heure de la dernière mise à jour réussie est affichée, et un encadré dit quand la connexion manque. Les lecteurs d'écran n'entendent que les changements faits ailleurs (au plus une fois par minute) et la perte ou le retour de la connexion.
- **Abonnement au calendrier pour les bénévoles** (#961) : sur la page personnelle, la carte « Mon calendrier » donne une adresse d'abonnement (webcal et https) que l'agenda du bénévole relit tout seul : un horaire modifié, un créneau annulé ou ajouté y apparaît sans rien refaire (selon l'agenda, après quelques heures, parfois un jour). L'adresse ne montre que les créneaux confirmés, ne permet ni d'annuler ni de modifier, n'est pas le lien personnel et cesse de fonctionner quand celui-ci est remplacé. Le fichier .ics à télécharger reste disponible.
- **Envois groupés** (#1101) : dans l'onglet Messages de chaque événement, une section liste chaque envoi à plusieurs personnes (invitations, relance des invités sans réponse, rappel aux inscrits, message aux bénévoles, message programmé, créneaux à compléter) : quand, par qui, à combien de personnes, et ce que sont devenus ses emails. Une phrase dit quand le plafond d'envoi en a fait attendre une partie. Un lien ouvre « Emails envoyés » limité aux emails de cet envoi, pour retrouver un échec et le renvoyer. Chaque envoi apparaît aussi dans le journal d'activité de l'organisation, avec un filtre « Envois groupés ». Ni les adresses ni le texte des emails ne sont gardés avec l'envoi, conservé trois ans.
- **« Comment avez-vous connu benevol.app ? »** (#1094) : une question facultative en fin de formulaire « Demander un espace ». La réponse n'est visible que de l'opérateur, sur la fiche de l'espace, et les statistiques du super admin comptent les espaces par réponse.
- **Plafonds d'envoi atteints, pour l'opérateur** (#1100) : en haut de la liste des organisations du super admin, les plafonds d'envoi d'emails atteints ces 7 derniers jours, par organisation, avec le nombre d'emails retenus et refusés ; une mention « Plafond d'envoi atteint » sur la ligne de l'organisation mène au même détail sur sa fiche. Rien sur les destinataires ni le contenu n'est gardé, et ces relevés sont effacés après 90 jours. <!-- interne -->
- **Communications admin préremplies depuis une version** (#762) : sur l'écran des communications du super admin, « Partir des nouveautés de la version » préremplit l'objet et le contenu depuis la section de cette version dans le CHANGELOG, filtrée comme la page Nouveautés, avec un lien final vers `/nouveautes#<version>`. <!-- interne -->
- **Nouveaux tutoriels vidéo** : « Indiquer ses disponibilités date par date », « Générer une proposition d'affectations », « Publier les affectations et suivre les retours », « Protéger les pauses et la charge des bénévoles », « Organiser les postes par secteurs », « Échanges de créneaux entre bénévoles » et « Fonctions bêta : ouvrir et essayer une fonction avancée ».
- **Situations types dans la documentation** : une courte citation en tête de huit pages des guides organisateur et bénévole (accueil des guides, premier événement, invitations, postes à compléter, jour J, choix des créneaux, inscription), attribuée à un prénom et un rôle (« Léa, bénévole occasionnelle »), dans un encadré sobre.

### Modifié

- **Ajouter quelqu'un sur un créneau complet ou fermé demande une confirmation** : l'ajout à la main, l'acceptation d'une demande et **Rétablir** passaient sans rien dire sur un créneau complet ou fermé. Une fenêtre le dit maintenant (« Ce créneau est complet : 5 places sur 5 sont prises. Ajouter Emma quand même ? ») et **Ajouter quand même** fait l'ajout ; le serveur le refuse sans cette confirmation, et le journal note le dépassement. **Rétablir** sur un créneau complet, refusé jusqu'ici, passe aussi par cette confirmation. Un créneau annulé refuse ces ajouts : rouvrez-le d'abord.
- **Annuler un créneau depuis le planning prévient les inscrits** : choisir **Créneau annulé** changeait seulement le statut, sans annuler les inscriptions ni prévenir personne. Une confirmation dit maintenant combien de personnes sont inscrites ; leurs inscriptions et les demandes en attente sont annulées et chacune reçoit un email d'annulation, sauf si vous cochez **Ne pas prévenir les inscrits**. Le choix est noté dans le journal. Rouvrir un créneau ne prévient personne.
- **Chemins plus courts pour les organisateurs** (#1098) : la connexion ouvre le tableau de bord, qui commence par « Ce qui demande votre attention », et un lien vers une page de l'administration ouvert sans être connecté y ramène après la connexion. Les lignes de « Remplissage par événement » ouvrent leur événement. « L'archiver » archive l'événement sur place, après confirmation. Sur l'aperçu d'un événement publié, « Prochaines étapes » propose d'inviter des membres, et la page Membres a un bouton « Inviter à un événement ». À l'étape 2 de la création, « Continuer » est le seul bouton principal. L'onglet Messages a un lien vers les modèles de messages.
- **Un seul nom pour chaque écran, des mots simples** (#1099) : la page personnelle des bénévoles s'appelle partout « Mes inscriptions », et les boutons des emails disent « Gérer mes inscriptions » (« Voir mes inscriptions » le jour même). Le « Guide administrateur » devient le « Guide organisateur ». La page de connexion s'appelle « Espace organisateur ». Dans un événement, l'onglet « Communication » devient « Messages », la page « Informations » a pour titre « Informations de l'événement » et la page « Liens » « Liens à partager ». « Réglages » devient « Paramètres » partout ; les guides « Paramètres et suivi des emails » et « Gérer l'équipe d'organisation » remplacent leurs anciens titres, et leurs anciennes adresses redirigent. La page où les bénévoles s'inscrivent s'appelle partout « page d'inscription ». L'équipe d'un espace, ce sont « les organisateurs », avec deux rôles, propriétaire et organisateur ; « Administrateur » ne désigne plus que l'opérateur de la plateforme. Les adresses des pages ne changent pas.
- **Liens vers l'aide sur plus d'écrans** (#1096) : le tableau de bord, la liste des événements, l'aperçu d'un événement, le journal, la duplication, le QR code, les pages d'information, l'aperçu bénévole, la recherche de bénévoles, les membres, leur fiche, l'attestation, la fusion et les doublons, les modèles de messages, le journal d'activité, la recherche et « Mon compte » ont leur lien « Aide » vers la page du guide qui les explique ; celui des Paramètres ouvre « Personnaliser l'organisation ». Côté bénévoles, le planning, le formulaire d'inscription, la page personnelle et la page « Ce lien ne fonctionne pas » renvoient à la page précise du guide, et les emails d'invitation et de confirmation ont un lien vers le guide.
- **Plus d'impasse après une inscription** (#1097) : la page de confirmation ramène à l'événement (« Revenir à l'événement ») et rappelle que le lien personnel est dans l'email de confirmation. Un bénévole qui a perdu son lien le redemande depuis la page de l'événement (« J'ai perdu mon lien personnel ») : la réponse est la même que l'adresse soit inscrite ou non, et le lien n'arrive que par email.
- **Inscription intégrée à un site** (#1117) : le pied de page montre « Propulsé par benevol.app » (le nom de l'instance ailleurs), qui mène à la page d'accueil du site dans un nouvel onglet ; le code source garde son propre lien « Code source ».
- **Même en-tête et même pied de page sur toutes les pages publiques** (#1116) : la bibliothèque vidéo et les pages légales reprennent l'en-tête et le pied de page de la documentation, du blog et des fonctionnalités, et passent en thème sombre comme les autres pages de contenu, selon le système ou le choix du lecteur.
- **« Fermer » ne perd plus l'ordre des postes en silence** : dans « Gérer les postes », fermer le panneau avec un ordre changé et non enregistré demande confirmation, avec « Revenir aux postes » ou « Fermer sans enregistrer ».
- **Vérification des espaces inactifs : trois messages réellement envoyés** (#1114) : un rappel ne part qu'une fois le message précédent accepté par le serveur d'envoi pour au moins un organisateur, au plus tôt 30 jours après lui, et l'espace n'est désactivé qu'au moins 15 jours après l'envoi du dernier rappel, jamais moins de 75 jours après le premier message. Chaque message indique jusqu'à quel jour répondre ; un message accepté pour aucun organisateur bloque la procédure, sans désactivation, et l'opérateur est prévenu. La politique de confidentialité et le guide le disent.
- **Journaux d'accès du serveur** : gardés un an pour enquêter sur un abus après coup, au lieu de quelques heures en pratique ; l'adresse IP complète et le navigateur n'y restent que 90 jours, puis seul le réseau de l'adresse est gardé. Les liens personnels n'y sont toujours pas écrits. Ils peuvent servir à analyser la fréquentation, les erreurs et les performances du site, sans cookie ni profil individuel. La politique de confidentialité l'indique.
- **Tutoriels vidéo refilmés** : « Liens publics, personnels et de responsables » (narration continue et écrans actuels) et « Responsables de poste et de secteur », qui montre aussi un responsable de tout un secteur.

### Corrigé

- **Pages traduites automatiquement par le navigateur** : sur une page d'inscription traduite par le navigateur (Google Traduction dans Chrome, sur ordinateur comme sur téléphone), choisir un deuxième créneau pouvait faire disparaître la page derrière « Application error ». La page continue désormais de fonctionner une fois traduite, et le bouton « Continuer » affiche le bon nombre de créneaux.
- **Un seul email de confirmation pour des créneaux ajoutés un par un** (#1191) : un bénévole déjà inscrit qui ajoute des créneaux en plusieurs fois reçoit un seul email de confirmation qui les liste tous, quelques minutes après le dernier ajout, au lieu d'un email par ajout. Avant, au-delà de cinq emails en une heure, les derniers ajouts n'étaient plus confirmés. La première inscription reste confirmée tout de suite, avec le lien personnel.
- **Un seul email de confirmation pour plusieurs annulations à la suite** (#1190) : un bénévole qui annule plusieurs créneaux d'un même événement depuis son lien personnel reçoit un seul email qui les liste tous, quelques minutes après la dernière annulation, au lieu d'un email par annulation. La page confirme toujours chaque annulation tout de suite.
- **Invitations et rappels à beaucoup de personnes** (#1105) : les invitations, la relance des invités sans réponse et le rappel manuel passent par la file d'envoi, comme les messages aux bénévoles. Au-delà d'une centaine de personnes d'un coup, les emails en trop attendent leur tour et partent par vagues au lieu d'échouer sans nouvel essai ; chacun apparaît dans « Emails envoyés ». Un double clic n'envoie plus deux fois le même email, et la relance laisse de côté les personnes invitées ou relancées il y a moins de 48 heures. La relance, comme une nouvelle invitation de membres déjà invités, est notée dans le journal de l'événement. Les guides expliquent ces vagues et ne conseillent plus d'inviter par petits groupes.
- **« Mot de passe oublié » et « lien perdu » n'annoncent plus un email qui peut ne pas partir** : la page « Mot de passe oublié » titre « Demande enregistrée » au lieu de « Email envoyé », avec les mêmes conseils dans tous les cas (indésirables, dernier lien valable, attendre une heure après plusieurs demandes). Côté bénévole, la demande d'un nouveau lien et « Recevoir ce lien par email » répondent aussi « Demande enregistrée ».
- **Le commutateur « Assurance RC fournie par l'organisation » de la charte** : la version avec assurance disait à tort que la RC de l'organisation couvrait le bénévole ; elle dit maintenant que cette RC couvre les dommages causés à des tiers, et que les accidents du bénévole relèvent de sa propre assurance accidents. Sans texte personnalisé, une organisation sans assurance RC présentait la version avec assurance : c'est maintenant celle qui correspond au commutateur. Changer le commutateur n'efface plus un texte personnalisé, et « Mettre à jour le paragraphe sur l'assurance » remplace seulement ce paragraphe. Les textes déjà enregistrés et les preuves d'acceptation passées ne changent pas.
- **Garder ou réactiver un espace inactif, en deux temps** (#1121) : la politique de confidentialité, le guide et l'email « Souhaitez-vous conserver votre espace ? » ne parlent plus d'un seul clic. Le lien du message ouvre une page où appuyer sur « Conserver mon organisation » ; pour réactiver un espace désactivé, le lien demandé depuis la page de connexion ouvre une page où appuyer sur « Réactiver l'espace ».
- **Un poste dont le nom contient « % » se modifie à nouveau** : renommer, régler ou supprimer un poste comme « Calcul 10% » dans « Gérer les postes » échouait sur une erreur serveur.
- **Plus d'éclair blanc en thème sombre entre deux pages de contenu** : le thème est appliqué avant le premier affichage de la page, le fond de la fenêtre est sombre lui aussi, et les couleurs ne s'animent plus que lorsqu'on change de thème. Les liens du texte des guides vers une autre page de contenu s'ouvrent sans recharger toute la page, et le focus clavier va ensuite au contenu.
- **Bord des champs de formulaire plus visible** (#1123) : les champs, listes déroulantes, zones de texte, le sélecteur de créneau et l'interrupteur de la charte ont un bord gris plus foncé, contrasté à au moins 3:1 (WCAG 1.4.11), au lieu d'un gris très clair à peine visible (1,5:1).
- **Liste des membres sur grand écran** (#1102) : la page s'élargit pour le tableau des membres, les actions d'une ligne restent côte à côte, et la dernière colonne n'est plus coupée. Sur un petit écran, seul le tableau défile de côté, et une phrase au-dessus le signale.
- **Nom des barres, des créneaux et des filtres pour la commande vocale** (WCAG 2.5.3) : les barres de la frise de la page Créneaux, les créneaux de la liste « Créneau » des inscriptions et les cartes de filtre des invitations ont un nom qui commence par leur texte visible.
- **Base PostgreSQL réglée sur un autre fuseau que l'UTC** : les comparaisons d'heures faites par la base (limites de fréquence, récupération du mot de passe) dépendaient du fuseau du serveur PostgreSQL. L'application ouvre désormais toutes ses connexions en UTC, scripts de seed compris.
- **Guide « Revenir sur la page d'inscription »** (#1096) : il ne dit plus que la page reconnaît toujours le bénévole qui la rouvre dans le même navigateur ; elle le reconnaît après une inscription depuis une invitation, ou une fois le lien personnel de l'email ouvert dans ce navigateur.
- **Accord de sous-traitance : effacement d'une organisation désactivée** : seule l'organisation que l'équipe du service désactive est effacée, au nettoyage quotidien qui suit 30 jours sans modification ; une organisation désactivée faute d'activité est gardée pour que ses organisateurs puissent la réactiver, et une organisation suspendue pour abus est conservée jusqu'à la décision de l'équipe. La politique de confidentialité le précise aussi.

### Sécurité

- **Double authentification du super admin** (#1247) : le compte de l'opérateur, qui a accès à toutes les organisations, demande après le mot de passe un code à 6 chiffres d'une application d'authentification, ou un code de secours ; aucune page ni API d'administration ne répond avant, et le code est redemandé après 12 heures. Un super admin sans second facteur l'active à sa prochaine connexion (code QR ou clé, puis dix codes de secours affichés une fois) ; de nouveaux codes de secours se créent depuis **Mon profil**. Le secret est chiffré en base, les codes de secours ne sont gardés qu'en empreinte, un code déjà utilisé est refusé, les essais sont limités, et l'opérateur reçoit une alerte à chaque activation, code de secours utilisé ou réinitialisation. L'exploitant du serveur peut faire une réinitialisation d'urgence (`scripts/reset-two-factor.ts`, voir `docs/double-authentification.md`). Les comptes des organisations ne changent pas.
- **Inscription publique : réponses uniformes, créneaux terminés, affluence** : sans lien d'invitation ni lien personnel, la page qui suit le formulaire affiche toujours « Demande d'inscription reçue » et renvoie aux emails, qui disent ce qui est enregistré. Si l'adresse avait déjà une inscription qui empêche celle-ci (même créneau, créneau en même temps, limite de créneaux d'un poste, pauses et limites de charge), rien n'est enregistré et son titulaire reçoit un email « Demande d'inscription non enregistrée » avec la raison et son lien personnel. Un créneau terminé est marqué « Terminé » et refusé, à l'heure de fin dans le fuseau de l'organisation ; un créneau commencé reste ouvert. Plusieurs inscriptions au même moment sur une même place reçoivent « Beaucoup d'inscriptions en même temps » au lieu d'une erreur, et la place, le statut et les horaires du créneau sont relus au moment d'enregistrer.
- **Sessions d'administration** : **Se déconnecter** ferme la session sur le serveur, pas seulement dans le navigateur ; les sessions ouvertes sur d'autres appareils restent ouvertes. Une session se ferme après 7 jours sans utilisation, et au plus tard 30 jours après la connexion. Le cookie de session n'est valable que pour l'adresse exacte du site. Au-delà de 5 échecs sur un compte, un seul essai de connexion à la fois est vérifié. Les réponses des API qui contiennent des données personnelles ou des liens d'accès ne sont plus gardées en cache. Les liens de désabonnement des nouveautés produit sont signés avec une clé dédiée ; ceux déjà envoyés restent valables. Chaque organisateur se reconnecte une fois après la mise à jour.
- **Secrets de configuration** : en production, le serveur refuse de démarrer avec un `AUTH_SECRET` (ou un `CRON_SECRET`) d'exemple ou trop simple, et le seed refuse un mot de passe absent ou trop faible ; `docker-compose.yml` n'a plus de valeur par défaut pour `AUTH_SECRET` ni pour `POSTGRES_PASSWORD`, et PostgreSQL n'y est plus publié sur l'hôte.
- **Routes d'administration** : validation plus stricte des données reçues (listes d'ordre bornées, pagination et dates du journal d'un événement, corps de duplication et d'import mal formés refusés avec un message plutôt qu'une erreur serveur) ; la règle du propriétaire actif de l'équipe est vérifiée sous verrou, y compris quand deux changements arrivent en même temps ; une fiche effacée ou fusionnée ne peut plus être inscrite ni modifiée ; les lectures du journal d'un événement restent limitées à cet événement.
- **Liens et alertes** : le lien vers une nouvelle version n'accepte que la page des versions du projet sur GitHub, l'adresse des boutons des emails est échappée comme le reste du message, et les alertes d'inactivité envoyées à l'exploitant mettent les noms d'organisation sur une ligne, sans lien.
- **Liens d'une organisation désactivée ou suspendue** : tant qu'une organisation est désactivée ou suspendue, les liens personnels des bénévoles, ceux des responsables de secteur, les offres de liste d'attente, les invitations de membres et les abonnements au calendrier ne montrent plus rien et ne permettent plus aucune modification. La page affiche « Espace indisponible », la même pour les deux cas, avec l'adresse de contact du service. Retirer son propre abonnement aux notifications reste possible. Les mêmes liens fonctionnent de nouveau si l'organisation est réactivée.
- **Réactivation et suspension** : la réactivation d'un espace par ses organisateurs ne peut plus annuler une suspension décidée au même moment par l'opérateur, et un lien de réactivation ne sert qu'une fois même s'il est confirmé deux fois en même temps. Une réactivation par l'opérateur décidée pendant qu'une suspension est posée est refusée. Les organisateurs d'une organisation suspendue ne peuvent jamais se connecter.
- **Adresse d'un membre corrigée** : corriger l'adresse email d'un membre renouvelle ses liens personnels, son abonnement au calendrier et ses invitations ; les anciens liens ne fonctionnent plus, les appareils abonnés aux notifications avec eux sont retirés, et les emails encore en attente pour l'ancienne adresse sont annulés. La nouvelle adresse reçoit le lien personnel de chaque événement à venir et les invitations encore sans réponse. Une phrase sous le champ email le signale avant l'enregistrement. Une inscription en cours au même moment revérifie l'adresse et le lien utilisé, et est refusée sans rien enregistrer s'ils ont changé.
- **Vérification au moment de l'envoi** : tout email destiné à un membre part seulement si l'adresse est toujours la sienne ; un email de responsable de secteur, de réinitialisation, d'activation ou de réactivation, seulement si son lien est toujours valable pour cette adresse.
- **Liens de réinitialisation du mot de passe et d'invitation à usage unique, strictement** : le lien est consommé en une seule écriture qui vérifie qu'il est toujours valable ; deux envois simultanés ne changent le mot de passe qu'une fois, et l'activation d'un compte n'envoie qu'un email de bienvenue. L'activation depuis une invitation est limitée en nombre de tentatives. Changer son mot de passe (ou, pour le super admin, son adresse) rend inutilisable un lien de réinitialisation encore en attente, et une demande au-delà du plafond horaire ne change plus rien : le dernier lien reçu reste valable.
- **Réponses et limites de fréquence** : l'invitation d'un organisateur donne la même réponse pour toute adresse hors de l'équipe, et une organisation peut faire 20 invitations par jour. En production, l'organisation d'une page publique vient uniquement de l'adresse du site. Les limites de fréquence qui protègent la connexion, la récupération de compte, les inscriptions et les liens personnels refusent les demandes tant que leur compteur est indisponible.
- **Robustesse des liens personnels** : les pages des bénévoles et des responsables de secteur n'utilisent le code d'un lien que s'il a la forme attendue, et l'insèrent toujours encodé dans les adresses qu'elles appellent. Un lien mal formé est traité comme un lien inconnu.
- **Import de membres** : chaque adresse email d'un fichier importé est vérifiée avec la même règle que les autres formulaires ; une cellule qui contient plusieurs adresses, une espace ou un saut de ligne au milieu est signalée comme erreur sur sa ligne. Sur la page d'un responsable de secteur, l'adresse et le numéro d'un bénévole ne deviennent des liens que s'ils sont valides.
- **Images dans le Markdown des organisateurs** : dans le message de confirmation et dans les pages d'information d'un événement, une image s'affiche désormais comme un lien vers elle, avec son texte alternatif ou son adresse ; rien n'est chargé d'office depuis un autre site. Les nouveautés produit envoyées par l'opérateur suivent la même règle.
- **Textes des organisateurs** : la description, les informations pratiques et le message de confirmation d'un événement, ainsi que la charte, tiennent en 20 000 caractères au plus, et les autres champs (titre, lieu, poste, créneau, notes) ont aussi leur limite. Les formulaires s'arrêtent à la limite, et un texte trop long est refusé avec un message qui nomme le champ.
- **Adresses d'événement** : un événement dont l'adresse commence comme une adresse technique du site (par exemple « Monitoring forêt ») passe par les mêmes contrôles que les autres pages ; il donnait une page introuvable. Le titre « Monitoring » seul est réservé, comme « admin » ou « api ».
- **Calendrier** : un retour chariot isolé dans un titre, un lieu, un poste ou une consigne est traité comme un saut de ligne dans les fichiers et abonnements .ics.
- **Suivi des erreurs** : les liens personnels et les adresses email sont aussi masqués dans le message d'une erreur et dans ses données associées ; le nettoyage garde un coût proportionnel à la longueur du texte, et le relais `/monitoring` ne transmet plus qu'au projet Sentry de l'instance.
- **Politique de scripts imposée** (#1246) : chaque page n'exécute plus que les scripts de l'application, autorisés par un nonce propre à chaque réponse ou par leur empreinte ; un formulaire ne s'envoie qu'au site lui-même. La politique, jusqu'ici en observation, est désormais appliquée par le navigateur, sur toutes les pages, y compris l'inscription intégrable et les pages d'impression.
- **Images optimisées et notifications push** : le service d'optimisation d'images ne traite plus que les captures de la documentation, et chaque connexion à un service de notification est fermée à l'échéance de l'envoi, ou dès que sa réponse dépasse une taille raisonnable.
- **Dépendances** : les bibliothèques de recherche de fichiers utilisées par l'envoi des cartes de source au suivi des erreurs et par l'export Excel passent à des versions corrigées (glob 14, minimatch 11). Aucun changement visible. <!-- interne -->

### Infrastructure

- **Docker Compose : PostgreSQL n'est plus publié sur l'hôte et son mot de passe est obligatoire** : la base n'est joignable que par l'application, `POSTGRES_PASSWORD` et `AUTH_SECRET` n'ont plus de valeur par défaut, et l'adresse de connexion de l'application est construite à partir des mêmes variables, quel que soit le mot de passe. `docker-compose.override.example.yml` donne un accès local (127.0.0.1) ponctuel. Installation existante : voir « Mise à jour depuis 2.5.x ». Sans effet sur Kubernetes.
- **Déploiement : secrets par environnement, accès au cluster limité au namespace, contrôle des secrets plus strict** : la construction de l'image lit ses secrets dans l'environnement GitHub `production-build` et le déploiement dans `production`, tous deux réservés à `main`. Le workflow n'applique plus le namespace, objet de cluster appliqué à la main, qui impose le niveau Pod Security `baseline` ; `k8s/rbac-ci-deployer.yaml` décrit un compte de déploiement limité au namespace. Le déploiement s'arrête avant de toucher au cluster si l'un des secrets indispensables est vide.
- **Isolation réseau du namespace Kubernetes** (#1050) : les connexions entrantes sont refusées par défaut ; seul Traefik joint l'application, le serveur de médias et la validation HTTP-01 du certificat, et seuls l'application, la migration et la sauvegarde joignent PostgreSQL. Le déploiement applique ces règles avant la migration et les retire si le site ne répond plus ensuite. Les sorties ne sont pas filtrées.
- **Pods Kubernetes restreints** (#1050) : l'application, la migration, les CronJobs, PostgreSQL et le serveur de médias tournent sans jeton de compte de service, avec le profil seccomp `RuntimeDefault` et sans élévation de privilèges ; l'application et la migration sous l'uid 1001 de l'image, sans capacité Linux. L'application ne reçoit plus tout `benevoles-secret` mais les seules clés qu'elle lit, la migration seulement `DATABASE_URL`. PostgreSQL est remplacé plutôt que mis à jour progressivement.
- **Workflows GitHub durcis** (#1051) : chaque action est épinglée sur l'empreinte complète de son commit, que Dependabot tient à jour, et le déploiement ne recopie plus les secrets GitHub dans le texte de ses commandes.
- **CI et déploiement plus rapides** : la CI d'une pull request ne fait plus qu'un `next build`, partagé par Lighthouse et par les tests E2E, répartis entre deux jobs ; un nouveau push annule le run précédent. Au déploiement, l'image se construit pendant les contrôles, la migration et l'application tournent sur l'image désignée par son empreinte, un seul déploiement à la fois, et un run plus ancien ne peut plus remettre une version précédente en production.
- **Un seul certificat pour le domaine** : l'Ingress de l'application ne demande plus son propre certificat à cert-manager ; le certificat wildcard `benevol-app-wildcard` reste le seul à remplir le secret TLS.
- **Racine du dépôt allégée** : les sources Markdown des pages publiques passent dans `content/` (`pages/`, `legal/`, `guide/`, `blog/`), l'inventaire `FONCTIONNALITES.md` devient `docs/fonctionnalites.md`, `dep-graph.svg` passe dans `docs/` et le webhook Gandi dans `k8s/gandi-webhook/`. Aucune adresse ni aucun contenu de page ne change ; le `lastmod` du plan du site garde la date de la dernière vraie modification.
- **Envoi des emails et suivi des erreurs** : avant chaque email, les plafonds d'envoi sont lus en une seule requête au lieu d'une par plafond. Une requête du navigateur restée sans réponse (« Load failed », « Failed to fetch »), sans pile d'appels, n'est plus remontée comme une erreur.
- **Données de démonstration des vidéos** : les personnes fictives portent un nom de famille courant en Europe (Martin, Müller, Peeters, García…) au lieu de « Exemple » ; les adresses restent sur des domaines d'exemple.
- **Dépendances à jour** (#1066) : Next.js 16.4.2, React 19.3.1, Prisma 7.10.1, Sentry 11.8, nodemailer 10.1.2, resend 6.33, zod 4.6.7 ; outils de test Playwright 1.64.1, axe-core 4.14, Vitest 5.0.5.

## [2.5.0] — 2026-10-22

### En bref

- **Qui est inscrit** : sur la page de l'événement, les bénévoles confirmés et les membres invités voient le prénom et l'initiale des bénévoles de chaque créneau qui l'acceptent, et le nombre des autres. Activé par défaut pour les nouveaux événements, réglable par l'organisation et par événement.
- **Une adresse de réponse dès le départ** : les réponses des bénévoles arrivent au premier propriétaire de l'organisation sans réglage.
- **La Frise au clavier** : un seul arrêt de Tab par jour, et les flèches d'un créneau à l'autre.
- **Sécurité renforcée** : connexion des administrateurs, invitations, liste d'attente, import de membres et en-têtes du site.

### Mise à jour depuis 2.4.x

Aucune action obligatoire : les migrations passent par le Job habituel et aucune variable n'est ajoutée ni rendue obligatoire.

- **Qui est inscrit** : deux migrations additives (`Event.shiftRosterEnabled`, faux pour chaque événement existant ; table `RosterConsent` ; `Organization.shiftRosterDefault`, vrai par défaut). Les événements existants ne montrent rien ; les événements créés ensuite partent avec le réglage activé, sauf si un propriétaire change la valeur par défaut dans **Paramètres**.

### Ajouté

- **Adresse de réponse par défaut** (#1067, #1077) : une nouvelle organisation reçoit comme adresse de réponse l'adresse email de son premier administrateur, et une organisation qui n'a jamais eu d'adresse de réponse reçoit celle du premier propriétaire qui active son compte ; les réponses des bénévoles lui arrivent sans réglage. Une adresse déjà réglée n'est jamais remplacée, et une adresse vidée reste vide. Elle se modifie dans **Paramètres**, puis **Emails**.
- **Qui est inscrit sur chaque créneau** (#1068) : un réglage de l'événement montre le prénom et l'initiale du nom (« Aline M. ») des bénévoles confirmés de chaque créneau qui l'acceptent, puis le nombre des autres, sans leur nom (« et 3 autres bénévoles »), jusqu'à la fin de l'événement. Il est activé par défaut pour les nouveaux événements, selon un réglage par défaut de l'organisation dans **Paramètres** (section « Qui est inscrit », réservé aux propriétaires) ; les événements existants gardent leur réglage. Sur la page de l'événement, l'interrupteur « Voir qui est inscrit », en frise comme en liste, le montre aux bénévoles qui ont une place confirmée (avec leur lien personnel) et aux membres invités par l'organisation (avec le lien de leur invitation, avant de s'inscrire) ; jamais à un visiteur anonyme, par un lien par groupe ni dans l'intégration à un autre site. Sur la page personnelle, l'encadré « Qui est inscrit » montre les créneaux confirmés du bénévole, avec un lien vers les autres créneaux, et l'interrupteur « Afficher mon nom aux autres bénévoles », son état toujours écrit à côté. Les bénévoles de moins de 18 ans (date de naissance connue) n'apparaissent jamais. Seuls apparaissent ceux qui l'acceptent, par une case facultative du formulaire d'inscription confirmée depuis leur page personnelle ; les personnes déjà inscrites restent masquées tant qu'elles ne l'ont pas choisi, et chacun peut masquer son nom à tout moment. Un nom accepté avec le texte précédent, adressé aux seuls bénévoles confirmés, n'est montré qu'à eux tant que le bénévole n'a pas accepté le nouveau texte. Les réglages tiennent en une phrase, avec un lien « En savoir plus » vers le guide ; la page de vérification avant publication dit où en est le réglage et rappelle de prévenir les bénévoles, sans bloquer.
- **Tableur et groupe de discussion, ou outil dédié ?** (#871) : une nouvelle page [compare](/tableur-ou-outil-dedie) ce que font bien un tableur et un groupe de discussion, ce qui devient plus lourd quand l'événement grandit, et ce que change un outil de planning, avec une liste simple pour décider.
- **Nouveau tutoriel vidéo « Voir qui est inscrit sur les créneaux »** : le réglage de l'organisation et de l'événement, le choix d'afficher son nom et la consultation des inscrits, en liste comme en frise. Les guides qui décrivent « Qui est inscrit » y renvoient.
- **Liste des organisations du super admin** (#1078) : une colonne « Activité » dit si chaque organisation a un événement en cours, à venir (avec sa date), seulement des événements passés (avec la date du dernier) ou aucun, et se trie des plus actives aux organisations sans événement. Sous l'état, une ligne signale une organisation sans propriétaire actif : propriétaire jamais activé avec un lien expiré, lien d'activation encore valable, ou aucun compte propriétaire. <!-- interne -->

### Modifié

- **Tutoriels vidéo refilmés** : « Construire et entretenir sa liste de membres », « Inviter les bonnes personnes à son événement », « Importer ses membres sans repartir de zéro », « Relancer les invités sans créneau confirmé », « Gérer l'équipe et les permissions », « Capacités, listes d'attente et offre de place » et « Gérer un imprévu sans perdre le fil » montrent les écrans et les libellés actuels.

### Corrigé

- **Accessibilité annoncée** : la page d'accueil, la page des fonctionnalités et la présentation du logiciel de planning disent désormais que l'inscription et l'administration s'utilisent entièrement au clavier et sont conçues pour les lecteurs d'écran, comme la déclaration d'accessibilité, qui précise qu'aucun essai complet avec un lecteur d'écran n'a encore été mené.
- **Guides à jour du produit** : plusieurs pages de la documentation décrivaient un état ancien et sont corrigées, entre autres les limites de connexion des administrateurs, l'aperçu d'un événement (« Où manque-t-il du monde ? »), la fenêtre d'effacement des données d'un membre, l'emplacement de la sélection des créneaux sur ordinateur, la longueur du texte d'aperçu d'un lien et la copie du programme des spectacles lors d'une duplication.
- **Frise au clavier** (#1075) : sur la page d'un événement, chaque jour de la frise est un seul arrêt de Tab, et les flèches passent d'un créneau à l'autre (gauche et droite dans le même poste, haut et bas au poste voisin), y compris sur un créneau complet, fermé, réservé, déjà pris ou qui chevauche un choix : chacun dit pourquoi il ne peut pas être choisi et, avec « Voir qui est inscrit », qui y est inscrit. Les touches s'affichent sous la frise pendant qu'on l'utilise au clavier. Rien ne change à la souris ni au toucher.
- **Frise et bouton Retour** (#1004) : après une modification du libellé, des places ou du minimum enregistrée à la fermeture de la fenêtre d'un créneau, revenir sur la page des créneaux avec le bouton Retour du navigateur montre les valeurs enregistrées, et non plus les anciennes jusqu'au rechargement.
- **Responsables de secteur d'un poste supprimé** (#1010) : dupliquer un événement ne reprend plus les responsables d'un poste supprimé (tous ses créneaux annulés), qui ne reçoivent donc plus d'email avec un lien vers un poste absent de la copie ; le formulaire indique combien sont laissés de côté. Dans **Responsables de secteur**, un tel poste est signalé « Créneaux tous annulés » ; ses responsables restent jusqu'à ce que vous les retiriez, et retrouvent leur poste si vous lui ajoutez un créneau.
- **Doublons possibles et adresses numérotées** (#1037) : deux adresses email qui ne diffèrent que par leurs chiffres (`benevole1@…` et `benevole2@…`) ne sont plus proposées comme doublons, et une adresse courte (moins de 8 caractères avant l'arobase) n'est rapprochée que pour une seule lettre d'écart. Une organisation avec des adresses numérotées voyait des centaines de paires sans fondement.
- **Adresses inexistantes et suivi des erreurs** : un email refusé parce que la boîte ou le domaine du destinataire n'existe pas (refus définitif 5.1.x) n'est plus signalé comme une erreur de l'application. L'envoi reste en échec et visible comme avant dans le suivi des emails et les adresses à vérifier. <!-- interne -->

### Sécurité

- **En-têtes de sécurité renforcés** (#1052) : chaque réponse indique au navigateur de ne jamais deviner le type d'un fichier, et coupe les fonctions de l'appareil dont le service ne se sert pas (caméra, micro, géolocalisation, paiement, USB). Une politique de scripts est ajoutée en mode observation : elle ne bloque rien et prépare une protection supplémentaire des pages.
- **Connexion des administrateurs** (#1048) : une série d'échecs ne bloque plus un compte depuis toutes les adresses IP, ce qui permettait à un tiers d'empêcher un administrateur de se connecter ; les échecs restent limités par adresse IP et par adresse IP pour un même compte, et un compte visé depuis plusieurs adresses fait attendre chaque tentative quelques secondes. Le temps de réponse ne révèle plus si une adresse email a un compte.
- **Requêtes des pages d'administration** (#1048) : une modification envoyée à l'administration doit venir d'une page du site lui-même et être en JSON, de sorte qu'une page hébergée à l'adresse d'une autre organisation ne peut plus agir avec la session d'un administrateur.
- **Changement d'organisation du super admin** (#1048) : ouvrir un lien ne change plus l'organisation de travail ; un lien d'email vers un événement d'une autre organisation ouvre une page de confirmation avec un bouton **Travailler dans…**.
- **Comparaisons de secrets** (#1048) : le lien de désinscription des nouveautés produit et le secret des tâches planifiées sont comparés en temps constant.
- **Adresses des administrateurs invités** (#1053) : une invitation d'administrateur dont le lien de 7 jours a expiré sans être utilisée ne bloque plus l'adresse une heure après l'expiration : la personne peut créer son propre espace, et une organisation peut l'inviter à son tour ; l'ancienne invitation est alors remplacée. Une adresse déjà prise par un compte actif ou par une invitation encore valable d'une autre organisation reçoit un message qui ne dit plus qu'elle est utilisée ailleurs. Les comptes actifs et les invitations encore valables ne changent pas.
- **Invitations d'administrateurs par email seulement** (#1045) : le lien d'activation d'un nouvel administrateur n'est plus affiché au propriétaire qui l'invite ; il part uniquement par email, et seule la personne qui le reçoit peut activer le compte. Un espace en attente de validation invite d'autres administrateurs une fois validé, et n'écrit qu'à l'adresse confirmée lors de l'inscription.
- **Email de test des invitations encadré** (#1045) : il suit les mêmes règles d'envoi que les autres emails de l'organisation, et cinq emails de test par heure au plus.
- **Import de membres depuis Excel** (#1043) : un classeur `.xlsx` est vérifié avant d'être ouvert (structure de l'archive, taille réelle une fois décompressé, nombre de cellules et de lignes). Un fichier trop volumineux une fois décompressé est refusé avec un message clair, au lieu de pouvoir saturer la mémoire du serveur.
- **Variables du message de confirmation** (#1046) : le prénom et les autres valeurs insérées dans le message de confirmation (page de succès, page personnelle, email) s'affichent désormais comme du texte simple ; elles ne peuvent plus ajouter de lien, d'image ou de mise en forme au message de l'organisation. Dans l'adresse d'un lien ou d'une image, une variable n'est remplie que là où l'organisation a déjà fixé la destination (après le nom du site ou dans les paramètres).
- **Formulaire d'inscription public** (#1047) : le téléphone (50 caractères) et le commentaire (2 000 caractères) ont désormais une longueur maximale, côté formulaire comme côté serveur. Une tentative de réinscription reçoit une seule et même réponse, que l'inscription existante soit confirmée, en attente de validation, en liste d'attente ou avec une place proposée : le lien personnel est renvoyé par email dans tous ces cas.
- **Place proposée depuis la liste d'attente** (#1044) : le lien de l'email ouvre une page qui rappelle le créneau et le délai, et la place n'est prise qu'avec le bouton « Prendre la place ». Ouvrir le lien seul, y compris par l'analyse automatique de certaines messageries, ne prend plus la place à la place du bénévole. Les liens déjà envoyés restent valables.
- **Liens à usage unique hors du suivi des erreurs** (#1042) : l'enregistrement d'une partie des sessions, qui aide à corriger les erreurs de l'administration, ne démarre plus sur les pages publiques de l'administration (connexion, mot de passe oublié ou à réinitialiser, invitation, conservation ou réactivation d'un espace), ni sur une adresse qui contient un jeton d'accès, et s'arrête si la navigation y mène. Les journaux du serveur ne gardent plus des erreurs signalées que leur catégorie, un code et un message nettoyé des jetons et adresses email.
- **Notifications push mieux encadrées** (#1041) : un abonnement push doit pointer vers une adresse HTTPS publique ; le serveur refuse de contacter une adresse interne ou réservée, y compris quand un nom de domaine y renvoie au moment de l'envoi. Tous les services de notification des navigateurs continuent de fonctionner. Un abonnement enregistré auparavant qui ne respecte pas cette règle n'est plus contacté et compte comme un échec dans l'historique du message. Un envoi resté sans réponse est abandonné au bout d'une minute (compté en échec), et les notifications d'un message programmé partent après les emails, qu'elles ne peuvent plus retarder.

## [2.4.0] — 2026-10-16

### En bref

- **Un lien par groupe, et l'inscription sur le site de l'association** : chaque club ou équipe a son lien et son QR code qui n'affichent que ses postes, et les bénévoles peuvent s'inscrire sans quitter le site de l'association.
- **Des questions plus fines** : le type Nombre, additionné dans la synthèse, des questions posées seulement après une réponse donnée, des questions rattachées à un poste, et des réponses que le bénévole revoit et corrige depuis sa page personnelle.
- **Un message programmé**, à la date et à l'heure choisies, en plus des rappels automatiques, et **un minimum par créneau** pour distinguer un créneau qui tourne d'un créneau en manque.
- **Les pages d'un événement en onglets**, avec un aperçu qui commence par ce qui presse, et un délai d'annulation au choix de l'organisation.

### Mise à jour depuis 2.3.x

Aucune action obligatoire : les migrations passent par le Job habituel et aucune variable n'est ajoutée ni rendue obligatoire.

- **Messages programmés** : ils partent par `POST /api/cron/outbox` (le CronJob `app-outbox` de `k8s/cronjob-outbox.yaml`, ajouté en 2.3.0, toutes les 5 minutes). Une installation sans cet appel n'envoie pas les messages programmés.
- **Nouveau manifeste `k8s/middleware-hsts.yaml`** (service hébergé) : l'en-tête HSTS posé par Traefik sur l'Ingress et `ingressroute-tokens.yaml` ; `deploy.yml` l'applique. Une instance auto-hébergée choisit sa propre politique HTTPS (voir `SECURITY.md`).

### Ajouté

- **Question de suivi** (#1016) : dans **Questions**, **Afficher seulement si…** pose une question seulement après une réponse donnée à une question oui / non ou à choix, par exemple « Combien de personnes ? » après « Oui » à « Tu manges avec nous vendredi soir ? » ; cachée, elle n'est pas obligatoire, sa réponse est effacée si le bénévole change d'avis, et la synthèse ne compte que les bénévoles à qui elle a été posée.
- **Programmer un message** (#1019) : dans l'onglet **Communication**, **Programmer l'envoi** fait partir un message, par exemple un rappel, à la date et à l'heure choisies dans le fuseau de l'organisation, en plus des rappels automatiques. Les destinataires se choisissent comme pour un envoi immédiat et sont comptés au moment de l'envoi. **Messages programmés** liste les envois à venir avec **Annuler l'envoi** ; un message n'est pas envoyé si l'événement est archivé entre-temps.
- **Question de type Nombre** (#1015) : dans **Questions**, le type **Nombre** demande un nombre entier, par exemple « Combien de personnes ? », avec un minimum et un maximum facultatifs ; le téléphone du bénévole affiche le clavier numérique, et la synthèse des réponses, son export CSV et sa version imprimable donnent le total et le nombre de réponses.
- **Poste cumulable avec un autre créneau** (#986) : dans **Gérer les postes**, le bouton « Cumul » rend un poste cumulable, par exemple les premiers secours tenus depuis la buvette ; un bénévole peut alors prendre un de ses créneaux et un autre créneau aux mêmes heures, sur la page d'inscription comme à l'ajout manuel. Entre deux postes ordinaires, le chevauchement reste refusé. Le temps de deux créneaux tenus en même temps n'est compté qu'une fois dans les heures d'un bénévole (liste des membres, export des heures, attestation, résumé de l'événement, récapitulatif d'inscription).
- **Rattacher une question à un poste** (#984) : dans **Questions**, le champ facultatif **Poste concerné** confie une question à un poste, par exemple le repas du soir à l'équipe Cuisine ; quand un bénévole modifie sa réponse depuis sa page personnelle, l'email part aux responsables de secteur de ce poste au lieu des administrateurs, et aux administrateurs si le poste n'a pas de responsable.
- **Revoir et modifier ses réponses depuis sa page personnelle** (#984) : sous « Tous mes créneaux », l'encadré « Mes réponses » montre au bénévole ce qu'il a répondu à chaque question de l'événement, dans l'ordre du formulaire, ou « Pas de réponse ». **Modifier mes réponses** rouvre les questions de l'inscription, tant que le bénévole peut encore annuler un de ses créneaux lui-même ; chaque modification est inscrite au journal de l'événement et signalée aux administrateurs par un email regroupé, avec la réponse finale.
- **Un responsable par jalon** (#985) : sur la page de l'événement, le champ facultatif **Qui s'en occupe** confie un jalon à un membre de l'équipe admin ; son nom s'affiche sous le jalon et dans les jalons en retard du tableau de bord, et il reçoit un email de rappel trois jours avant l'échéance si le jalon n'est pas coché. Un jalon n'est plus compté en retard au tableau de bord dès le matin de son échéance : comme sur la page de l'événement, il l'est le lendemain, dans le fuseau horaire de l'organisation.
- **Modifier un jalon** (#989) : sur la page de l'événement, **Modifier** sur la ligne d'un jalon corrige son titre et son échéance sans avoir à le supprimer et le recréer ; la liste reste triée par échéance.
- **S'inscrire à d'autres créneaux depuis sa page personnelle** (#988, #1013) : sous « Tous mes créneaux », un lien ramène le bénévole sur la page d'inscription de l'événement, tant que les inscriptions sont ouvertes, en gardant le lien de groupe par lequel il s'est inscrit. Le formulaire reprend les réponses déjà données aux questions de l'événement, et ce que le bénévole y modifie (nom, téléphone, réponses) est enregistré pour tous ses créneaux, avec les mêmes règles que **Modifier mes réponses** (journal de l'événement, email regroupé aux administrateurs ou aux responsables du poste) ; la confirmation dit ce qui a changé. Le lien du bas de la page dit maintenant où il mène : « Voir la page de l'événement », ou « Retour à l'accueil » vers la page de l'organisation quand l'événement n'est plus en ligne.
- **Le blog** (`/blog`, #944) : les newsletters de benevol.app archivées, la plus récente en premier, chacune sur sa page avec sa date et sa version, et un flux Atom pour suivre les prochaines. Lien « Blog » dans l'en-tête et le pied de page des pages publiques.
- **Délai d'annulation par le bénévole** (#946) : dans les réglages de l'événement, « Annulation par le bénévole » reste par défaut **Jusqu'au début du créneau**, ou passe à **Plus tôt**, un délai en jours et/ou en heures avant le début de chaque créneau, calculé dans le fuseau de l'organisation. Sur la page personnelle, la date limite s'affiche sous le créneau confirmé ; une fois passée, le bouton d'annulation laisse place aux personnes à prévenir (responsable du poste, contact du créneau ou du jour J, adresse de l'organisation). L'email de confirmation et les rappels la mentionnent. Le délai ne concerne que les places confirmées : liste d'attente, place proposée et demande sur validation se quittent jusqu'au début du créneau. L'organisation peut toujours retirer quelqu'un elle-même. Copié lors d'une duplication.
- **Un lien par groupe** (#947) : dans « Partager l'événement », **Créer un lien pour un groupe** donne à un club ou une équipe son propre lien et son QR code (PNG ou SVG), qui n'affichent que ses postes, avec en option les créneaux complets masqués. La page dit pour quel groupe elle est filtrée, et **Voir tous les postes** montre tout l'événement. Chaque lien affiche le nombre d'inscriptions qu'il a apportées, et la page des inscriptions se filtre **Par lien de groupe**. L'adresse ne change pas quand on renomme le lien, l'événement ou un poste ; supprimer un lien garde ses inscriptions.
- **L'inscription sur le site de l'association** (#948) : dans « Partager l'événement » d'un événement publié, **Intégrer à votre site** donne le code à coller dans une page du site de l'association (un bloc « HTML » ou « Code » de l'éditeur). Les bénévoles y choisissent leurs créneaux et s'inscrivent sans le quitter, avec le nom et le logo de l'organisation. Le code vaut pour tout l'événement ou pour un lien par groupe ; une hauteur fixe par défaut, ou en option quelques lignes qui ajustent la hauteur du cadre à la page. Aperçu en direct et bouton **Copier le code**. Dans le cadre, le lien personnel, les pages de l'événement et les mentions légales s'ouvrent dans un nouvel onglet ; la confirmation rappelle que l'email contient le lien personnel.
- **Un minimum de personnes par créneau** (#949) : un champ facultatif **Minimum** dans le formulaire du créneau, la série de créneaux et la fenêtre du planning (où **Appliquer à tout le poste** l'applique avec les places). Un bar prévu à quatre qui tourne à deux affiche « 2/4 · minimum atteint », et ne se confond plus avec « 1/4 · sous le minimum (2) ». Les trois états (sous le minimum, minimum atteint, complet) sont toujours écrits en toutes lettres : sur le planning des créneaux (un créneau sous son minimum y est aussi encadré de pointillés), dans « Où manque-t-il du monde ? » (les créneaux qui n'ont pas leur minimum en tête), « Chercher des bénévoles », le tableau de bord, la page des responsables de secteur, le résumé de l'événement et les plannings imprimés par jour et par poste. Vide, le créneau a besoin de toutes ses places et s'affiche comme avant. Le minimum va de 1 aux places ; pour baisser les places en dessous, il faut d'abord baisser le minimum. Copié à la duplication d'un créneau ou de l'événement. La page publique ne change pas : les bénévoles voient les places libres.
- **Désistement de dernière minute** (#946) : un désistement moins de 24 heures avant le début du créneau part tout de suite aux administrateurs et aux responsables du poste, sans attendre le regroupement de quelques minutes, avec l'heure de début et, s'il reste une place vide, « Trouver un remplaçant ».
- **Pages « Pour qui ? »** (#872) : une page par situation, pour une fête de village, un festival, une manifestation sportive et des permanences toute l'année, chacune avec une édition ou une saison type, les guides et tutoriels qui la concernent et ses questions fréquentes. Elles sont réunies sur la page `/pour-qui`, et l'en-tête des pages publiques les liste sous « Pour qui ? ».
- **Page Tarifs** (#950) : `/tarifs` distingue le logiciel libre, que chacun peut installer, du service hébergé, gratuit aujourd'hui, sans fonction payante ni plafond d'événements ou de bénévoles, et dit comment le projet est financé et quelles limites techniques protègent le service.
- **Questions fréquentes sur la page Fonctionnalités** (#951), et de nouvelles questions sur la page d'accueil. Les moteurs de recherche peuvent les afficher : elles sont aussi décrites dans les données structurées de la page.
- **Une colonne « Découvrir »** dans le pied de page du site : Pour qui ? et Tarifs.

### Modifié

- **Appliquer au poste, pour ce jour ou tout l'événement** (#1017) : dans la fenêtre d'un créneau du planning, **Ce jour** et **Tout l'événement** copient les places, le minimum et maintenant aussi le libellé sur les autres créneaux du poste ; une phrase dit ce qui sera appliqué, et **Tout l'événement** demande confirmation avec le nombre de créneaux et de jours. Le libellé n'est copié que s'il a été changé et n'est pas vide. Les autres jours du planning se mettent à jour tout de suite, et le message de résultat compte les créneaux qui gardent plus de places pour leurs inscrits.
- **Les postes de l'événement proposés en premier** (#1018) : en créant un créneau, une série ou une permanence récurrente, le champ « Poste » propose d'abord les postes déjà créés dans l'événement, quel que soit le jour, puis les exemples habituels. Choisir un poste existant affiche « Les réglages du poste « Buvette » s'appliquent (couleur, limite, accès, chevauchement). », et une saisie qui ne diffère que par les majuscules ou les espaces rejoint ce poste au lieu d'en créer un second.
- **Fiches fusionnées et fiches effacées expliquées** (#1014) : dans la liste des membres, ces fiches ne se mêlent plus aux membres inactifs ni au nombre de membres ; la case **Inclure les fiches fusionnées ou effacées** les affiche, chacune avec une phrase : « Fusionnée dans *nom* · supprimée automatiquement à partir du *date* » (avec un lien vers la fiche conservée) ou « Données effacées · gardée pour l'historique (effectifs et heures) ». Leur page **Activité** dit la même chose, et les guides remplacent « purge de rétention » par la règle : une fiche absorbée est supprimée automatiquement 30 jours après la fusion.
- **Navigation par onglets sur chaque page d'un événement** : un même en-tête en haut de toutes les pages d'un événement, avec son titre, son étape, ses dates, un seul bouton principal qui suit l'étape (Ajouter des créneaux, Publier, Ouvrir le jour J dès la veille, Partager le lien, Voir le résumé) et le bouton « ⋯ » (Journal, Dupliquer, Dépublier, Archiver, Supprimer définitivement), puis les onglets Aperçu, Jour J (de la veille au dernier jour), Créneaux, Inscriptions, Communication, Partage, Documents et Réglages, sans repasser par l'aperçu. L'aperçu suit l'ordre des tâches : « Où manque-t-il du monde ? » d'abord, « À traiter », les prochaines étapes et les jalons, puis la communication (dernier message, prochain rappel). Le partage (lien, liens par groupe, intégration) a sa page dans l'onglet Partage, les rappels rejoignent « Écrire aux bénévoles » dans l'onglet Communication, la suppression définitive passe en bas des réglages, et « Rapports » s'appelle « Documents à imprimer ».
- **Un vocabulaire unique dans l'administration** : « Places » pour le nombre de bénévoles d'un créneau (« Places par créneau » dans les séries et les permanences), « Étiquettes » au lieu de « Tags » (membres, invitations, recherche de bénévoles, import, qui reconnaît aussi une colonne « Étiquettes »), « Modifier » au lieu d'« Éditer », « Charte des bénévoles » et « Adresse de votre espace » dans les paramètres. Les heures portent partout les mêmes mots, « Heures prévues » et « Heures attestées » (liste des membres, export CSV par bénévole, résumé de l'événement, attestation) ; dans la liste des membres, les heures prévues comptent aussi les créneaux à venir, pour qu'un membre inscrit à un prochain événement n'affiche plus « — ». Les boutons « Enregistrer » des paramètres sont bleus comme les autres, les messages de réussite verts, et un créneau complet de la vue Liste n'affiche plus que « Complet », en bleu.
- **Pages d'une organisation** : le pied de page propose « Propulsé par benevol.app », un lien vers l'accueil du site. Le guide bénévole, les pages légales, l'accessibilité et l'espace organisateur s'ouvrent directement sur `www.benevol.app`, sans redirection. L'index des sitemaps ne liste plus les organisations qui n'ont aucun événement publié, et les liens des guides vers une vidéo n'ajoutent plus `?from=doc` à son adresse.
- **Des captures d'écran dans dix autres guides** : créer son espace, publier un événement, série de créneaux, permanences récurrentes, liste d'attente, invitations, rappels, présences le jour J, lien personnel et export des données montrent désormais l'écran décrit, à côté de leur vidéo.
- **Origine du projet** : la page d'accueil, la page Fonctionnalités et la FAQ disent que benevol.app est développé en Suisse, à côté de l'hébergement en France.
- **Pages des tutoriels vidéo** : la vidéo vient juste sous le titre, avant sa description. « Les étapes », « À retenir » et la transcription sont réunies sous « Pour aller plus loin », fermées par défaut, avec leur nombre d'éléments.
- **Place proposée depuis la liste d'attente** (#946) : les 24 heures pour la prendre s'arrêtent au début du créneau, et une place libérée moins d'une heure avant le début n'est plus proposée.

### Corrigé

- **Limite par personne atteinte sur un poste** (#1023) : sur la page d'inscription, les autres créneaux du poste affichent « Limite atteinte » sous leur barre dans la frise (la phrase entière quand la barre est large) et « Limite de 2 créneaux par personne atteinte » dans la vue Liste, avant tout clic. Avant, la raison n'était donnée qu'aux lecteurs d'écran.
- **Conservation d'une fiche absorbée par une fusion** : la politique de confidentialité et le guide « Exporter et conserver ses données » disent maintenant pourquoi elle est gardée 30 jours : pour que l'historique enregistré sous son ancien identifiant reste rattaché à la fiche conservée. Ses liens personnels, eux, sont régénérés à la fusion.
- **Créneau de nuit dont on change le début** (#1024) : changer l'heure de début d'un créneau qui passe minuit, par exemple `22:00` à `02:00`, dans le formulaire du créneau garde sa fin à `02:00` le lendemain au lieu de la ramener à `00:00`, et le fichier d'agenda du bénévole garde la bonne fin. Sur le planning, la poignée de fin d'un tel créneau se glisse au-delà de minuit au lieu d'être bloquée à `00:00`.
- **Accessibilité de l'administration** (#1003) : l'astérisque d'un champ obligatoire n'est plus lu « étoile » par les lecteurs d'écran, qui entendent « obligatoire » une fois (formulaire d'inscription, questions, événement, membres et autres formulaires) ; la frise des créneaux s'écrit en 11 et 12 px au lieu de 8 et 9 ; les dates des spectacles du formulaire d'événement sont assez contrastées ; les titres de l'événement et de la page Créneaux ne sautent plus de niveau ; « × » devient « Supprimer » sur un jalon, et l'import de membres a un bouton en français au lieu de « Choose File ».
- **Un spectacle qui finit après minuit** (par exemple 21:00–01:00) s'affiche sur toute sa durée dans le planning, côté administration comme sur la page d'inscription, au lieu d'un mince trait.
- **Petites coquilles de l'administration** : « Suppression impossible. Cette fiche… » sur la fiche d'un membre, l'espace de « ← Retour aux membres », un lien d'aide sur la page des responsables de secteur, et le journal de l'événement de démonstration qui affichait « present » en anglais (le journal dit maintenant « présence » pour un pointage).
- **Réglages du poste sur les nouveaux créneaux** (#1002) : un créneau ajouté à un poste existant, seul, en série, en permanence récurrente ou en dupliquant un créneau, ou déplacé vers ce poste, ne prenait pas sa couleur, sa limite par personne ni son accès réservé, et un créneau déplacé gardait la place de son ancien poste dans l'ordre des postes ; le poste se retrouvait avec des réglages différents selon les créneaux. Il prend désormais tous les réglages du poste. Les créneaux déjà touchés ne sont pas modifiés : enregistrer à nouveau un réglage dans **Gérer les postes** l'applique à tous les créneaux du poste.
- **Responsables de secteur d'un poste renommé** (#1001) : renommer un poste dans **Gérer les postes** laissait ses responsables sous l'ancien nom ; leur lien personnel n'affichait plus aucun inscrit, et ils ne recevaient plus les désistements ni les modifications de réponse aux questions rattachées au poste, qui partaient aux administrateurs. Les responsables suivent désormais le poste renommé, avec le même lien. Si une personne était déjà responsable d'un poste portant le nouveau nom, elle n'y garde qu'une désignation.
- **Liens des emails admin ouverts par le super admin** : un lien vers une page d'événement (par exemple « Questions ») ouvert depuis un webmail menait à la liste des organisations ; il ouvre désormais la page demandée, dans l'organisation de l'événement, même si une autre organisation était sélectionnée. <!-- interne -->
- **Libellé et places gardés avant « Voir les inscriptions »** (#991) : dans la frise, le libellé, les places et le minimum modifiés dans la fenêtre d'un créneau étaient perdus si l'on suivait « Voir les inscriptions » ; ils sont enregistrés d'abord, et la fenêtre reste ouverte avec le message d'erreur si l'enregistrement échoue.
- **Supprimer un créneau depuis un téléphone** (#987) : dans la frise, toucher « Supprimer le créneau » sur iPhone (et cliquer dans Safari sur ordinateur) refermait la fenêtre du créneau sans rien supprimer ; les autres boutons de cette fenêtre (Dupliquer, Décaler, Appliquer à tout le poste) ne répondaient pas non plus. En vue « Liste », les boutons « Modifier » et « Supprimer » étaient coupés au bord droit de l'écran : sur téléphone, ils passent l'un sous l'autre, plus grands à toucher, et le tableau défile dans sa propre zone s'il ne tient pas.
- **Plus d'annulation d'un créneau commencé ou terminé** (#946) : le lien personnel permettait d'annuler un créneau déjà commencé, voire terminé, ce qui libérait une place que personne ne pouvait plus prendre, pouvait la proposer à la liste d'attente, et retirait les heures du résumé et de l'export des heures. L'annulation est désormais refusée dès le début du créneau, avec un message clair si la page était restée ouverte, et la page personnelle affiche les personnes à prévenir.
- **Attestation de bénévolat imprimée sans le menu** (#965) : imprimée ou enregistrée en PDF, l'attestation commençait par la barre de navigation de l'administration. Seul le document s'imprime désormais, comme sur les autres pages d'administration.
- **Export complet : la frise commence sur la première page** (#966) : quand la frise d'une journée dépassait la place restante, la première page ne contenait que le titre « Planning ». La frise se coupe désormais entre deux lignes, l'en-tête des heures se répète sur la page suivante, et un titre ne reste plus seul en bas de page.
- **Adresses réservées pour les événements** : un événement dont le titre donnerait une adresse du site lui-même (`/tarifs`, `/pour-qui`, `/blog`, `/admin`…) est refusé à la création, depuis un modèle et à la duplication, avec un message qui propose d'ajouter un mot au titre. Sa page n'aurait jamais été joignable.
- **Page introuvable lisible sans JavaScript** (#935) : une fiche de documentation, une vidéo ou une adresse inexistante sur `www.benevol.app` (par exemple une page légale mal tapée) renvoyait bien une erreur 404, mais une page vide tant que le navigateur n'avait pas exécuté le JavaScript ; les moteurs de recherche et les lecteurs sans JavaScript ne voyaient rien. La page « Cette page est tombée à l'eau. » et ses liens sont désormais dans la page envoyée par le serveur, avec une seule indication de non-indexation au lieu de deux.
- **Soulignement des liens au survol** : dans les guides, les pages de contenu, la page Fonctionnalités et les pages d'un événement, survoler le texte épaississait ou soulignait tous ses liens à la fois. Seul le lien survolé change désormais.

### Sécurité

- **Pages protégées contre l'affichage dans le cadre d'un autre site** (#948) : toutes les pages et routes répondent `Content-Security-Policy: frame-ancestors 'none'` et `X-Frame-Options: DENY` (protection contre le clickjacking), sauf l'inscription intégrable (`/<événement>?embed=1` et sa confirmation), que tout site peut afficher.
- **HTTPS strict sur benevol.app** : le service hébergé répond `Strict-Transport-Security` sur chaque adresse (www et sous-domaine de chaque organisation) ; un navigateur qui l'a vu passe directement en HTTPS pendant un an, même pour un lien copié en `http://`.
- **Liens personnels jamais envoyés au navigateur de l'administration** (#1009) : la liste des responsables de secteur, l'ajout d'un responsable, le détail d'un événement, l'ajout ou la modification d'une inscription et la page Créneaux transmettaient au navigateur des administrateurs de l'organisation la version stockée du lien personnel des responsables et des bénévoles (son empreinte, sa copie chiffrée et, tant qu'aucune clé de chiffrement n'était configurée, le lien en clair). Ces champs restent désormais sur le serveur ; les liens ne partent toujours que par email.

## [2.3.0] — 2026-10-12

### En bref

- **Inscrire quelqu'un soi-même, sans ressaisie** : un membre existant se place sur un ou plusieurs créneaux en une fois, et reçoit un seul email de confirmation avec son lien.
- **Remplacer un désistement** : « Trouver un remplaçant » depuis l'email de désistement, « Je prends ce créneau » dans l'email aux membres, et plusieurs désistements réunis dans un seul email.
- **Permanences récurrentes** : une activité qui revient chaque semaine se décrit une fois, jours fériés exclus.
- **Créer son espace en ligne**, sans écrire à l'équipe, et des coordonnées déjà remplies pour le bénévole qui s'inscrit à un deuxième événement.

### Mise à jour depuis 2.2.x

Aucune action obligatoire : les migrations passent par le Job habituel et aucune variable n'est ajoutée ni rendue obligatoire.

- **Nouveau CronJob `k8s/cronjob-outbox.yaml`** (`app-outbox`) : il appelle `POST /api/cron/outbox` toutes les 5 minutes. Les emails groupés (« inscrit par un organisateur » et désistements d'un même événement) l'attendent ; sans lui, ils partent seulement au passage horaire des rappels. `deploy.yml` l'applique ; sur une autre installation, ajouter cet appel au cron de l'hôte. Voir [Mise à jour depuis 2.2.x](docs/deploiement.md#mise-à-jour-depuis-22x).
- **`DIGEST_DELAY_SECONDS`** (facultative, pour les tests) remplace le délai de regroupement de ces emails ; `0` dans le job E2E de la CI. La production garde les délais par défaut : elle n'est pas transmise par `deploy.yml`. Voir `docs/configuration.md`.

### Sécurité

- **Anonymisation des événements de plus de 3 ans** (#813) : pour ne pas garder sans fin les données personnelles des bénévoles, les inscriptions d'un événement terminé depuis plus de 3 ans peuvent désormais être anonymisées automatiquement : le nom, l'adresse email et le téléphone des bénévoles n'y apparaissent plus, les commentaires, réponses aux questions, invitations et responsables de secteur sont effacés, tandis que l'événement, ses créneaux, les effectifs et les heures restent. L'organisation est prévenue par email 30 jours avant la première anonymisation, puis les événements qui atteignent 3 ans sont anonymisés chaque mois. La règle s'applique lorsque l'opérateur du service l'active ; avant cela, la page « Statistiques » de l'espace super admin et le nettoyage quotidien disent seulement, par organisation, ce qu'elle toucherait. La politique de confidentialité et le guide « Exporter et conserver ses données » la décrivent.
- **Annulation confirmée au bénévole** (#809) : une annulation, un retrait de demande, une sortie de liste d'attente ou le refus d'une place proposée, faits depuis le lien personnel, sont confirmés au bénévole par email, avec la date, l'heure et le créneau. Si ce n'était pas lui (un lien transféré ou vu par quelqu'un d'autre), il répond à cet email pour prévenir l'organisation.
- **Liste de blocage des inscriptions** (#810) : l'opérateur bloque une adresse email, un domaine (avec une confirmation pour un fournisseur courant) ou une adresse IP (toujours temporairement, et jamais conservée en clair), avec une raison. Une inscription bloquée reçoit la même réponse que les autres et rien n'est enregistré, y compris si le blocage intervient entre la demande et la confirmation.
- **Valider ou refuser un espace en attente** (#810) : un espace créé par l'inscription en libre-service attend la validation de l'opérateur. Depuis sa fiche dans l'espace super admin, l'opérateur le valide (il peut alors publier et écrire à ses bénévoles, et ses administrateurs en sont prévenus par email) ou le refuse (il est supprimé avec ses comptes, sans email). Un bandeau dit à l'organisation que son espace attend sa validation. Côté opérateur, le bouton « Super Admin » du menu porte le nombre d'espaces en attente, « Organisations » le rappelle, la page « Santé du service » a une ligne « Espaces en attente de validation », à surveiller dès qu'une demande attend depuis plus de 24 heures, et un récapitulatif quotidien lui parvient tant qu'il en reste.
- **Suspendre une organisation pour abus** (#810) : depuis l'espace super admin, une organisation peut être suspendue avec une raison, en plus de la simple désactivation. Ses administrateurs ne se connectent plus, ses pages publiques ne répondent plus, ses emails en attente sont annulés et aucune inscription n'est possible ; ses données sont conservées pour l'enquête, jamais effacées automatiquement. « Réactiver » est refusé tant que la suspension dure : il faut d'abord la lever, et l'organisation reste alors désactivée jusqu'à une réactivation séparée. Chaque suspension et levée est inscrite au journal de l'organisation.
- **Alertes à l'opérateur** (#810) : quand un espace est créé par l'inscription en libre-service, et quand un plafond d'envoi d'emails est atteint (au plus une fois par heure, par plafond et par organisation), l'opérateur reçoit une notification sur son téléphone (ntfy, si `NTFY_URL` est configurée) et un email, envoyés en même temps. La notification est retentée deux fois en cas de coupure passagère de ntfy. L'email part à `OPERATOR_ALERT_EMAIL` si elle est configurée, sinon aux super admins. Les alertes ne contiennent ni le nom ni l'adresse d'une personne. Mise en place et tests : `docs/deploiement.md`, « Alertes à l'opérateur ».
- **Plafonds d'envoi d'emails** (#810) : chaque email part désormais par un même point de contrôle qui limite le nombre d'envois par organisation, à la minute et à la journée (plus strictement pour les envois en masse et les emails de compte), et pour toute la plateforme à la minute. Un usage normal n'est pas concerné : un message à toute une liste de membres part simplement en quelques minutes. Au-delà, les emails attendent leur tour au lieu d'échouer, et l'opérateur est prévenu.
- **Emails d'un membre supprimé ou fusionné jamais renvoyés** (#815) : quand un membre était supprimé ou sa fiche fusionnée avec une autre, ses emails en attente étaient bien arrêtés, mais la page Emails les affichait comme un « Échec technique » avec un bouton **Renvoyer**, tout comme « renvoyer les échecs » d'un message ciblé : un clic les aurait envoyés à la personne. Ils sont désormais « Annulé : membre supprimé » ou « Annulé : fiche fusionnée avec une autre », sans possibilité de renvoi. L'effacement des données d'un membre supprime aussi ses emails annulés, qui contiennent encore son adresse.
- **Plus aucun email ni notification pour une organisation désactivée** (#814) : les emails déjà en file d'attente d'une organisation partaient encore après sa désactivation, et même après sa suppression. Chaque envoi vérifie désormais l'organisation au dernier moment : l'email d'une organisation désactivée ou supprimée est annulé, jamais envoyé, et n'est pas renvoyé si elle est réactivée plus tard. La désactivation annule aussi tout de suite les emails encore en attente. Les notifications sur téléphone suivent la même règle.

### Accessibilité

- **Permanences récurrentes accessibles** (#866) : « Créer » annonce ce qui empêche la création et place le curseur sur le champ à corriger ; le format des heures est indiqué en permanence ; le nombre de personnes est vérifié ; l'aperçu annonce aussi les dates exclues, après une courte pause de saisie ; l'ajout et le retrait d'une fermeture sont annoncés ; avant d'annuler des dates qui ont des inscrits, le lecteur d'écran lit d'abord la liste de ces dates ; chaque bouton « Modifier » et « Arrêter » nomme sa permanence ; les horaires se lisent « de 14:00 à 18:00 » ; sur la page publique d'une saison, le choix du mois annonce le nombre de dates affichées.
- **Documents à imprimer vérifiés automatiquement** : le planning par jour, par poste et individuel, la feuille de présence, la liste avec téléphones, la synthèse des réponses, l'export complet et les badges sont analysés à chaque changement par les mêmes tests d'accessibilité que le reste du site. Ces pages, ouvertes dans le navigateur, sont la version accessible des documents ; un PDF enregistré depuis le navigateur n'est balisé pour les lecteurs d'écran que si le navigateur le fait.

### Ajouté

- **Placer un membre sur un ou plusieurs créneaux** (#914, #916, #918) : dans Inscriptions > Ajouter manuellement, un **membre existant** se cherche par nom ou email et se place sans retaper ses coordonnées, même sans email, sans créer de doublon ; **+ Ajouter un autre créneau** place la même personne sur plusieurs créneaux en une fois, avec les mêmes contrôles (doublon, chevauchement, limite par poste). La personne reçoit un email de confirmation : qui l'a inscrite, ses créneaux, et son lien personnel pour les voir, les modifier ou se désister. Les créneaux ajoutés à la suite pour elle sont regroupés en un seul email, envoyé une dizaine de minutes après le dernier ajout. Le formulaire l'annonce avant l'ajout ; pas d'email sans adresse, pour soi-même ou pour un créneau déjà commencé.
- **Remplacer un bénévole qui se désiste** (#869) : après un désistement qui laisse une place vide sans liste d'attente, l'email aux organisateurs propose **Trouver un remplaçant** : « Chercher des bénévoles » s'ouvre avec ce créneau déjà choisi, sans les membres dont la date de naissance connue est sous l'âge minimum du créneau. L'email aux membres choisis propose sous chaque créneau un lien **Je prends ce créneau**, qui ouvre la page d'inscription avec ce créneau proposé en un clic, ou dit qu'il n'est plus disponible. Plusieurs désistements du même événement à quelques minutes d'intervalle arrivent aux organisateurs et aux responsables de secteur dans un seul email, qui les liste, au lieu d'un email chacun.
- **Coordonnées reprises d'un événement à l'autre** (#901) : après une inscription, le navigateur garde le prénom, le nom, l'email et le téléphone du bénévole, et les remplit sur le formulaire d'un autre événement. Rien n'est envoyé au serveur ; « Ce n'est pas moi, effacer » et « Quitter la session » les oublient.
- **Permanences récurrentes** (#866) : une activité qui revient chaque semaine (l'accueil du mercredi, la distribution du samedi) se décrit une fois avec **Répéter chaque semaine** : jours, rythme (chaque semaine ou une semaine sur deux), horaires et période ; toutes les dates sont créées d'un coup, jours fériés (France ou Suisse) et fermetures exclus, avec un aperçu qui liste les dates exclues et leur raison. Une permanence se modifie (personnes par créneau, horaires) ou s'arrête à partir d'une date : les dates déjà inscrites sont listées et ne sont annulées, inscrits prévenus, qu'après confirmation.
- **Modèles d'activités régulières** (#866) : épicerie participative, distribution alimentaire, permanence d'accueil et repair café créent un événement de 13 semaines déjà rempli de permanences récurrentes, jours fériés exclus selon le pays de l'organisation.
- **Rétablir une inscription annulée** (#809) : sur la page Inscriptions, « Annulations récentes » liste les places et les demandes annulées sur des créneaux à venir. « Rétablir » les remet comme avant, tant que le créneau n'a pas commencé et que la place est libre, et prévient la personne par email. Si son lien personnel a été utilisé par quelqu'un d'autre, une case lui envoie un nouveau lien et désactive l'ancien. L'email de désistement envoyé à l'organisation renvoie vers cette liste.
- **Choisir ses créneaux en liste** (#808) : sur la page d'un événement, les boutons « Frise » et « Liste » au-dessus du planning permettent d'afficher les créneaux les uns sous les autres, dans l'ordre des heures, sans faire défiler le planning de côté sur un téléphone. La frise reste l'affichage par défaut ; le choix est gardé sur l'appareil. Chaque créneau de la liste se lit tel qu'il est écrit : heure, poste, places ou état, conditions.
- **Créer son espace en ligne** (#810) : « Demander un espace » mène désormais à la page `/inscription` au lieu d'un email. L'association indique son nom, décrit en quelques phrases ce qu'elle fait et son besoin (l'opérateur le lit avant de valider l'espace), donne le nom et l'adresse de la personne, confirme cette adresse par le lien reçu, puis choisit son mot de passe : l'espace est prêt tout de suite pour préparer l'événement. Le lien pour choisir le mot de passe part aussi dans un email de bienvenue, valable 7 jours, qui explique ce qui est possible pendant la vérification de l'espace et renvoie vers les pages du guide pour bien démarrer. La publication et les emails aux bénévoles sont possibles après une courte vérification par l'opérateur ; d'ici là, le bouton « Publier » d'un événement devient « Demander la publication », qui prévient l'opérateur que l'événement est prêt. Un email prévient dès que l'espace est activé.
- **Espaces inactifs : rappels et désactivation** (#811) : quand l'opérateur l'active, un espace sans activité depuis 18 mois et sans événement prévu reçoit « Souhaitez-vous conserver votre espace ? », puis deux rappels 30 et 60 jours plus tard. Le bouton « Conserver mon organisation » du message suffit pour le garder, comme toute modification de l'espace. Sans réponse, l'espace est désactivé 75 jours après le premier message ; ses données sont gardées et ses administrateurs peuvent le réactiver eux-mêmes depuis la page de connexion (« Espace désactivé faute d'activité ? Le réactiver », lien à usage unique valable 24 heures, jamais pour un espace désactivé ou suspendu par l'opérateur). La politique de confidentialité et le guide « Exporter et conserver ses données » le décrivent.
- **Espaces inactifs, côté opérateur** (#811) : chaque organisation garde la date de sa dernière activité réelle (ce que ses administrateurs créent ou modifient, les inscriptions de ses bénévoles ; jamais les tâches planifiées ni les visites). La page « Organisations bientôt inactives » de l'espace super admin liste celles qui recevraient bientôt « Souhaitez-vous conserver votre espace ? » et où elles en sont, signale les adresses d'administrateurs refusées et les organisations qu'aucun message ne peut atteindre, et donne pour un espace désactivé faute d'activité la date à laquelle il serait effacé (rien n'est encore effacé ; le nettoyage quotidien n'efface plus ces espaces au bout de 30 jours). Sur la page d'une organisation, l'opérateur peut reporter la vérification de 3, 6 ou 12 mois, ou l'en exclure (« Ne jamais désactiver automatiquement ») ; chaque décision va au journal de l'opérateur. <!-- interne -->
- **Instances auto-hébergées à leur nom** (#760) : `SITE_NAME`, `CONTACT_EMAIL` et `SUPPORT_URL` remplacent « benevol.app », son adresse de contact et son lien de soutien dans les titres, les emails, l'en-tête, le pied de page et les images de partage ; sans réglage, une instance prend le nom de son domaine. La page Fonctionnalités, les guides et llms.txt affichent ce nom, le domaine de l'instance dans les adresses d'exemple et son adresse de contact. Les pages propres au service hébergé (politique de confidentialité, CGU, accord et liste des sous-traitants, déclaration d'accessibilité, pages commerciales) n'existent pas sur une autre instance (`HOSTED_SERVICE`) : une page « Exploitant de cette instance » dit à qui écrire, et l'accueil est une page courte au nom de l'instance. benevol.app ne change pas.
- **Fermer les inscriptions en un clic** (#810) : la page « Inscriptions et blocage » de l'espace super admin (anciennement « Liste de blocage ») a un bouton **Fermer les inscriptions** qui coupe l'inscription en libre-service tout de suite, sans déploiement, liens de confirmation déjà envoyés compris, et **Rouvrir les inscriptions**. Chaque changement est inscrit au journal de l'opérateur.
- **Indicateurs de l'inscription en libre-service** (#810) : la page « Statistiques » de l'espace super admin a une section « Inscription en libre-service » : demandes d'espace, espaces créés, validés et refusés, délai médian de validation, espaces en attente ou jamais utilisés, envois reportés ou abandonnés par les plafonds d'envoi, organisations suspendues. Ils disent si la validation à la main reste nécessaire.
- **Journal de l'opérateur** (#810) : une page de l'espace super admin garde chaque décision de l'opérateur (espace validé, refusé, suspendu, désactivé ou supprimé, ajout et retrait de la liste de blocage), avec son auteur et sa raison, même quand l'espace a été supprimé depuis. Un refus ne laissait jusqu'ici aucune trace, puisque le journal de l'organisation part avec elle.
- **Statistiques de la plateforme pour le super admin** (#805) : la page **Statistiques** de l'espace super admin donne, « depuis le début », le nombre d'organisations, d'événements, de créneaux, d'inscriptions, de membres, de comptes administrateurs, de responsables de secteur et d'invitations créés. Ces chiffres ne baissent jamais, même quand un événement ou une organisation entière est supprimé ; ils partent de ce que contenait la base à leur mise en place. À côté, « en ce moment » : organisations actives, événements par statut, membres, propriétaires, organisateurs et responsables de secteur. La fiche d'une organisation montre aussi ce qu'elle a créé depuis le début. Des nombres seulement, aucune donnée personnelle.
- **La vidéo d'inscription sur la page d'accueil** (#765) : sur l'accueil de benevol.app, le téléphone affiche « Voir l'inscription en vidéo » : un clic montre en une minute, dans le téléphone, comment un bénévole s'inscrit (ouvrir le lien, voir les créneaux, choisir, remplir, confirmer), avec sous-titres. Rien n'est chargé avant le clic, et « Fermer la vidéo » ramène l'image.
- **Deux nouveaux tutoriels vidéo** : « Créer des permanences récurrentes » et « Placer un membre sur plusieurs créneaux ».
- **« Nouveau » et « Mis à jour » dans la documentation et les vidéos** (#763) : une fiche ou une vidéo ajoutée ou mise à jour récemment porte « Nouveau » ou « Mis à jour » pendant 30 jours, sous son titre avec la date, dans les listes de la documentation, dans le menu latéral et sur les cartes de la bibliothèque vidéo. L'indication est un mot, pas seulement une couleur, et disparaît d'elle-même.

### Modifié

- **Page d'un événement sur téléphone** : les actions principales tiennent sur une ligne (« Créneaux », « Inscriptions », « Inviter ») et les outils (QR code, Rapports, Journal, Pages, Questions, Responsables de secteur, Dupliquer) forment un panneau à deux colonnes de cibles de 44 px au lieu d'une suite de petits liens gris ; sur écran plus large, ces outils deviennent des boutons alignés.
- **Saisons sur la page publique** (#866) : un événement de quatre semaines ou plus n'affiche plus les jours passés et refuse l'inscription à une date passée ; à partir de huit dates, la page les présente mois par mois. Dupliquer une saison recrée ses permanences récurrentes sur les mêmes jours de la semaine, jours fériés de la nouvelle année compris.
- **Tutoriels vidéo refilmés sur la version actuelle** : la plupart des tutoriels publiés (administration, organisation, événements, créneaux, inscription des bénévoles, inscriptions, membres, données et confidentialité) ont été refilmés avec les écrans et les libellés d'aujourd'hui.
- **Médiathèque, même en-tête et même pied de page que le reste du site** : `/videos` et chaque page vidéo affichent en haut les liens Fonctionnalités, Guide administrateur et Guide bénévole, comme la documentation, et se terminent par le pied de page en colonnes de benevol.app.
- **Logo dans l'en-tête des pages publiques** : le logo de benevol.app précède désormais son nom en haut des pages Fonctionnalités, Documentation, Vidéos, Nouveautés, Accessibilité et des documents légaux.
- **Tableaux triables dans l'espace super admin** (#820) : la liste des organisations se trie par nom, slug, état, date de création, nombre d'événements, d'administrateurs ou de membres, et « Avis sur les vidéos » par vidéo, révision, Oui, Non, total ou part de réponses utiles, comme la liste des membres. Le tri choisi reste après un rechargement. <!-- interne -->
- **Politique de confidentialité** (#810) : elle décrit désormais les demandes d'espace (ce qui est collecté, pourquoi, combien de temps), la liste de blocage des inscriptions et l'adresse IP utilisée pour limiter les demandes.

### Corrigé

- Dans la Frise des créneaux, le nom des postes reste visible quand on fait défiler les heures sur le côté (#924).
- Dans la Frise des créneaux, chaque créneau affiche « 2/4 inscrits · 2 libres » et son âge minimum, et une phrase au-dessus du planning explique ces chiffres (#925).
- **Créneaux de la frise nommés comme ils s'affichent** (#808) : le nom lu par un lecteur d'écran ou visé par la commande vocale commence désormais par le texte de la barre (heures, nombre d'inscrits, « Complet », « Fermé », « Réservé », « En attente »), puis le poste et l'action. Un créneau qui chevauche un créneau déjà choisi ne propose plus « sélectionner » : il dit pourquoi il ne peut pas être choisi.
- **Éditeur rapide d'un créneau toujours dans l'écran** : ouvert depuis une barre basse de la frise, il dépassait sous le bas de la fenêtre (jusqu'à 82 px), avec des champs hors de vue. Il s'ouvre désormais au-dessus de la barre quand la place manque en dessous, et reste dans l'écran, avec défilement interne si besoin.
- La frise des rapports imprimés (export complet, planning par jour, par poste et individuel) tient dans la largeur de la page et de l'aperçu à l'écran : une longue journée ne déborde plus à droite, la soirée n'est plus coupée (#923).
- Dans Membres, les actions d'une ligne (Activité, Éditer, Désactiver…) passent à la ligne au lieu de dépasser du tableau sur un écran de 1280 px (#927).
- Dans « Où manque-t-il du monde ? », le lien « Chercher des bénévoles » d'un créneau est sur sa propre ligne au lieu d'être collé à l'horaire, et le nom du lien d'un créneau sépare le poste de la date (#926).
- Dans Paramètres > Emails, la case « Prévenir en cas de désistement » est alignée sur les autres cases au lieu d'être décalée par son long texte d'aide (#928).
- Le journal d'un événement affiche les statuts, l'origine d'une inscription et le statut de publication en français, avec les mêmes mots que le reste de l'administration (« statut : liste d'attente → place proposée » au lieu de « waiting → offered ») (#929). Les exports du journal gardent les valeurs enregistrées.
- Le rejeu du journal d'un événement écrit « Historique d'inscription » ou « Historique d'événement » au lieu de « Historique de inscription ».
- Dans l'ajout manuel d'une inscription, un refus (par exemple « déjà inscrite sur ce créneau ») disparaît dès qu'on change de créneau ou de personne, au lieu de rester affiché.
- Dans l'assistant de création d'événement, la page Créneaux n'affiche plus « Aucun créneau pour l'instant : la publication attendra » une fois le premier créneau ajouté.
- **Fuseau horaire d'un nouvel événement** (#760) : le formulaire de création supposait le fuseau de Zurich pour l'ouverture et la fermeture des inscriptions, au lieu de celui de l'organisation (déjà utilisé à la modification). Les autres replis sur Zurich suivent désormais `APP_TIME_ZONE`.
- La liste des spectacles du formulaire d'événement affiche leur date au format jour.mois.année au lieu de l'année en premier.
- Le lien d'invitation d'un nouvel administrateur, envoyé depuis Paramètres, utilise l'adresse du site configurée sur le serveur au lieu d'une valeur figée à la compilation.
- Dans Paramètres, un organisateur voit « Charte des bénévoles : par défaut » quand l'organisation garde le texte par défaut, et non plus « aucune » alors que les bénévoles l'acceptent bien.
- **« Adresse de votre espace » dans Paramètres** : l'adresse affichée venait de l'hôte de la requête ; derrière un proxy ou sur une copie locale, elle montrait cette adresse technique (`default.localhost:43102`) au lieu de `benevol.app`. Elle vient désormais de l'adresse configurée de l'instance. Rien ne change sur benevol.app.
- Le formulaire « Nouvelle organisation » de l'administration de la plateforme annonçait un mot de passe temporaire affiché une seule fois ; il indique maintenant que le premier administrateur reçoit un lien d'invitation pour choisir son mot de passe.
- **Affiche d'une vidéo téléchargée une seule fois** : sur la page d'une vidéo, l'image affichée avant la lecture était préchargée sans le mode CORS du lecteur ; le navigateur ignorait ce préchargement (avertissement dans la console) et téléchargeait l'image une seconde fois. Préchargement et lecteur utilisent maintenant le même mode.
- **Titres de page plus descriptifs** (#936) : onze pages publiques (déclaration d'accessibilité, documentation, guide bénévole, plusieurs fiches de la documentation et la bibliothèque vidéo) avaient un titre de moins de 30 caractères, trop vague dans un résultat de recherche. Elles ont désormais un titre qui dit de quoi parle la page, et la vérification des titres impose ce minimum.
- **Pages de benevol.app servies une seule fois** (#933) : la documentation, les vidéos, les fonctionnalités, les nouveautés, les pages légales, la déclaration d'accessibilité et « Demander un espace » répondaient aussi sur l'adresse de chaque organisation, ce qui multipliait ces pages pour les moteurs de recherche. Sur l'adresse d'une organisation, elles renvoient désormais vers `www.benevol.app`, à la même adresse ; les événements de l'organisation, sa page d'accueil et les liens personnels restent sur son adresse.

## [2.2.0] — 2026-10-08

### En bref

- **Bien démarrer** : un parcours « Créer son premier événement » en huit étapes, un accès direct depuis l'accueil, et une page Fonctionnalités repensée pour décider en quelques minutes.
- **Tutoriels vidéo publics** : la bibliothèque `/videos` est ouverte à tous et référencée, avec une affiche par vidéo et trois nouveaux tutoriels, dont les heures de bénévolat et l'attestation.
- **Nouveautés** : `/nouveautes` dit ce qui change, version par version, en clair.
- **Un site plus rapide et plus net** : pages publiques plus légères, page d'un événement plus rapide sur téléphone, une seule largeur pour toutes les pages, pied de page en colonnes, vraie page introuvable.

### Mise à jour depuis 2.1.x

Aucune migration de base de données. Appliquer les manifestes Kubernetes comme d'habitude, middleware compris :

- **Compression** : nouveau middleware Traefik `k8s/middleware-compress.yaml` (zstd, Brotli, gzip), référencé par les IngressRoutes ; l'appliquer avant elles.
- **Redirection `http://` vers `https://`** : nouvelle IngressRoute `k8s/ingressroute-http.yaml`.
- **Préchauffage** : la sonde de disponibilité de `k8s/deployment.yaml` interroge désormais `/api/health/ready` ; variable facultative `WARMUP` (voir « Infrastructure » et `docs/configuration.md`).

### Ajouté

- **Page « Logiciel de planning pour bénévoles »** (#767) : `/logiciel-planning-benevoles` explique à une association qui cherche un outil ce que fait benevol.app, côté organisateur (postes, créneaux, Frise, publication, lien et QR code), côté bénévole (inscription par lien depuis le téléphone, sans compte ni application, confirmation, rappels, lien personnel), le jour J (page sur le téléphone, feuilles, badges, responsables de secteur) et après (bilan, heures par bénévole, attestation, exports), avec les images et les vidéos des tutoriels. Elle se termine par des questions fréquentes (gratuité, petite association, compte, application, heures pour un financeur, fête de village ou festival, comment commencer), aussi déclarées aux moteurs de recherche, et par « Demander un espace ». Liens depuis l'accueil et la page Fonctionnalités ; `LOGICIEL-PLANNING-BENEVOLES.md` est la seule source de la page.
- **Accueil : bien démarrer en un clic** (#764) : la page d'accueil de benevol.app propose, dès le premier écran et à côté de « Demander un espace », un lien « Guide : créer son premier événement » vers le parcours pas à pas, et un bloc « Bien démarrer » avec les fiches essentielles dans l'ordre (créer son premier événement, configurer les créneaux, ouvrir les inscriptions, partager le lien, suivre les inscriptions), puis le guide bénévole et toute la documentation.
- **« Créer son premier événement », un parcours en une page** (#758) : la nouvelle fiche `/doc/creer-son-premier-evenement` mène un nouvel organisateur, en huit étapes courtes, de la demande d'espace au lien d'inscription partagé (créer l'événement, poser les postes et les créneaux, ouvrir les inscriptions, publier, faire une inscription de test, partager le lien, suivre les inscriptions), avec la vidéo « Préparer, publier et partager un planning bénévole » ; chaque étape renvoie à la fiche qui la détaille. Elle ouvre le thème « Démarrer » et le guide administrateur, et `/doc` ainsi que la page Fonctionnalités y renvoient.
- **Page « Nouveautés »** (#757) : `/nouveautes` dit ce qui a changé dans benevol.app, version par version, la plus récente en premier, chacune avec sa date et ce qu'elle apporte, en clair, sans passer par GitHub. Elle est rendue directement depuis ce journal des versions : les versions publiées seulement, sans les sections techniques (mise à jour d'une installation, outils de développement). Liens depuis le pied de page, la documentation et la page Fonctionnalités.
- **Page « Fonctionnalités » repensée pour décider vite** : `/fonctionnalites` ne déroule plus une longue liste, elle répond en quelques minutes à « est-ce fait pour nous ? ». La promesse et deux boutons (« Demander un espace », un email déjà rédigé, et « Voir comment ça marche »), une image du produit et la vidéo de présentation à ouvrir sur place ; un sommaire « Sur cette page » ; trois étapes ; puis chaque besoin (préparer le planning, inscrire les bénévoles, garder chacun informé, voir où il manque du monde, tenir le jour J, après l'événement, vos membres et leurs données) avec ses avantages, une image tirée du tutoriel vidéo, la vidéo elle-même et les fiches de documentation qui en disent plus. Suivent ce qui fait la confiance (gratuit, open source, hébergé en France, aucun cookie de pistage, cadre écrit pour les données, accessibilité), un encadré pour le bénévole arrivé là par erreur, « Démarrer » avec le même bouton, et ce que benevol.app ne fait pas, volontairement. Texte en 16 px et lignes plus courtes. `FEATURES.md` reste la seule source de la page.
- **Page introuvable digne de ce nom** : une adresse inconnue n'affiche plus la page 404 anglaise par défaut, mais « Cette page est tombée à l'eau. », un événement annulé pour cause de pluie (avec une pluie qui s'arrête quand le système demande de réduire les animations), en clair ou en sombre selon le système, et les liens utiles : accueil, fonctionnalités, documentation, guides bénévole et organisateurs, tutoriels vidéo et espace organisateur. Sur l'adresse d'une organisation, le lien principal ramène à ses événements. Un événement inconnu ou non publié répond désormais par cette page (et un vrai code 404) au lieu de « Événement introuvable. ».
- **Bibliothèque de tutoriels vidéo publique et référencée** : `/videos` et chaque vidéo publiée (`/videos/<ID>`) sont désormais indexables par les moteurs de recherche, avec une adresse canonique, des données structurées `VideoObject` (titre, résumé, miniature, durée réelle, date, fichier vidéo, transcription complète) et un fil d'Ariane, et un sitemap vidéo dédié (`/video-sitemap.xml`, cité dans `robots.txt`). Un lien partagé (WhatsApp, X, LinkedIn, Facebook...) s'affiche avec l'image de la vidéo, son titre et sa description ; la galerie a sa propre image d'aperçu. `sitemap.xml` liste aussi la bibliothèque et chaque vidéo publiée, datées de leur dernière mise à jour, et l'index `sitemap-index.xml` cite le sitemap vidéo. Les vidéos « À venir » restent hors index. Lien « Tutoriels vidéo » dans le pied de page, sur `/doc` et sur `/fonctionnalites`.
- **Affiche des vidéos** : le lecteur (bibliothèque et fiches de documentation) montre une image de la vidéo avant la lecture, extraite du rendu publié.
- **Filtre de la documentation, des réponses plus directes** : quand une fiche est trouvée par une de ses questions (et non par son titre ou son résumé), la ou les questions concernées (deux au plus) s'affichent sous le résultat, chacune avec un lien qui ouvre directement la réponse dans la fiche. Sans aucun résultat, le filtre propose les « Questions fréquentes » du guide (des deux guides depuis `/doc`) et, pour les organisateurs, la fiche « Aide et retours ».
- **Trois nouveaux tutoriels vidéo** : « Poser les bonnes questions à ses bénévoles » (questions du formulaire, réponses, synthèse et évolution du formulaire sans perdre les réponses), « Repérer les doublons et fusionner sans perdre le fil » (doublons possibles, aperçu, choix des valeurs et fusion) et « Heures de bénévolat et attestation » (4 min 38 : heures planifiées et attestées par bénévole, export des heures sur une période, attestation de bénévolat imprimable). Les fiches « Questions aux bénévoles » et « Doublons et fusion de fiches » les proposent. Un autre est annoncé « À venir » : les rappels par notification sur téléphone.
- **Aperçus de liens et référencement du site** (#746, #747) : chaque page publique de benevol.app (fonctionnalités, documentation, chaque fiche, pages légales) a sa propre image d'aperçu (titre de la page, sa rubrique et benevol.app), affichée en grand quand le lien est collé dans WhatsApp, X, Facebook, LinkedIn, Slack, iMessage, Signal ou Telegram, avec son titre et sa description. La page publique d'une organisation a désormais aussi un aperçu (titre, « {organisation} cherche des bénévoles… », image de la plateforme). Les moteurs de recherche reçoivent des données structurées (site, éditeur, application gratuite et open source, fil d'Ariane, fiche de documentation comme article technique) et un index des sitemaps, `/sitemap-index.xml`, qui regroupe celui de `www.benevol.app` et celui de chaque organisation active. `robots.txt` autorise explicitement les principaux moteurs de recherche et assistants IA sur les pages publiques (l'administration et les liens personnels restent exclus), et `/llms.txt` (avec `/llms-full.txt`, le texte complet) résume le site pour les assistants IA, généré à partir des mêmes sources que les pages.
- **Accord de sous-traitance et liste des sous-traitants publiés** : deux nouvelles pages légales, `/legal/sous-traitance` (accord art. 28 RGPD et art. 9 nLPD, avec la description du traitement et les mesures de sécurité en annexe) et `/legal/sous-traitants` (hébergement, envoi des emails, copie de sauvegarde hors site, suivi des erreurs et notifications du navigateur, avec pour chacun les données concernées, la localisation et les garanties). La politique de confidentialité et les CGU y renvoient.

### Modifié

- **Accessibilité et pages légales en 16 px** : le texte de ces pages passe à la taille de la page Fonctionnalités et de la documentation, avec le même interligne et des titres redimensionnés en conséquence (version, rubrique, sous-rubrique toujours bien distincts du texte). La colonne de lecture garde environ 80 caractères par ligne.
- **Titres et descriptions des pages publiques à la bonne longueur** : dans les résultats de recherche, la description de chaque page publique (accueil, fonctionnalités, documentation et chaque fiche, pages légales, tutoriels vidéo) n'est plus coupée, et le titre de chaque tutoriel vidéo tient en 65 caractères. L'accueil n'annonce plus de versions en d'autres langues qui n'existent pas.
- **Premières visites rapides après une mise à jour** : une nouvelle version de benevol.app prépare ses pages publiques (accueil, fonctionnalités, nouveautés, documentation, tutoriels vidéo, pages légales) avant de recevoir ses premiers visiteurs, et l'ancienne continue de servir le site pendant ce temps : la première personne qui ouvre une page juste après un déploiement ne paie plus son chargement à froid.
- **Une seule largeur pour toutes les pages du site** : l'accueil, les fonctionnalités, la documentation (index, guides et fiches), les tutoriels vidéo, les nouveautés, l'accessibilité, les pages légales et la page introuvable prennent toutes le cadre de la page Fonctionnalités, plus aéré : en-tête, contenu et pied de page alignés sur les mêmes bords, à toutes les tailles d'écran. Le texte garde une longueur de ligne confortable, environ 80 caractères ; sur les pages de lecture (documentation, nouveautés, accessibilité, pages légales), sa colonne est centrée dans ce cadre. Sur les nouveautés, l'accessibilité et les pages légales, les titres sont plus nettement hiérarchisés (version, rubrique, sous-rubrique) et les en-têtes de tableau ne sont plus en capitales. Le pied de page s'étend sur toute la largeur du cadre.
- **Pages publiques plus légères** (#773) : l'accueil, la documentation, les pages légales, les tutoriels vidéo et la page Fonctionnalités chargent environ 100 Kio de JavaScript compressé de moins avant de s'afficher, 190 Kio sur les pages qui montrent une vidéo : le suivi des erreurs se charge une fois la page affichée, sans l'enregistreur de session, et la validation des données des vidéos reste côté serveur. Le suivi des erreurs ne transmet plus rien lors d'une simple visite d'une page publique : seules les erreurs sont envoyées ; les mesures de performance et les enregistrements de session (textes et médias masqués) ne concernent plus que l'espace d'administration.
- **Pages légales, même pied de page que le reste du site** : la politique de confidentialité, les CGU, l'accord de sous-traitance et la liste des sous-traitants se terminent désormais par le pied de page en colonnes de benevol.app (Aide, benevol.app, Informations légales), avec des liens soulignés, plus grands et bien visibles au clavier, et annoncé comme pied de page par les lecteurs d'écran. Leur en-tête clair ne change pas. L'accord de sous-traitance et la liste des sous-traitants restent accessibles depuis la politique de confidentialité, les CGU et l'un depuis l'autre ; l'adresse de contact figure dans chacun de ces documents.
- **Pied de page en colonnes** : les liens du bas de page sont rangés en colonnes titrées au lieu d'une longue ligne. Sur benevol.app : « Aide » (Documentation, Tutoriels vidéo, Nouveautés), « benevol.app » (Espace organisateur, code source et version, Soutenir le projet) et « Informations légales » (Confidentialité, CGU, Accessibilité). Sur les pages d'une organisation et de ses bénévoles, deux colonnes seulement, « Aide » (Guide bénévole, Espace organisateur) et « Informations légales ». Côte à côte sur ordinateur, deux par ligne sur téléphone.
- **Titres des pages publiques** : « Titre | benevol.app » au lieu de « Titre — benevol.app ». La politique de confidentialité et les CGU sont maintenant dans le sitemap, avec leur adresse canonique et leur aperçu.
- **Acceptation de la convention des bénévoles obligatoire** : une inscription publique sans la case « J'ai lu et j'accepte la convention des bénévoles » est refusée, avec un message qui invite à cocher la case ou à recharger la page ; chaque inscription publique garde la preuve de l'acceptation.
- **Fiches communes aux organisateurs et aux bénévoles** : liste d'attente, inscriptions sur validation, âge minimum et rappels s'ouvrent sur une courte introduction, puis « Côté bénévole » et enfin « Côté organisation », dans l'ordre des liens en haut de la fiche. Les liens et anciennes adresses vers ces sections fonctionnent comme avant.
- **Changer de créneau, expliqué** : la fiche « Ma page personnelle » a désormais une section « Changer de créneau » qui explique comment faire en deux temps (s'inscrire au nouveau créneau, puis annuler l'ancien, ou l'inverse si les deux se chevauchent) ; la question fréquente du guide bénévole y mène.
- **Créer un événement** : la fiche décrit le chemin dans l'interface (**Événements → Nouvel événement**, **Modifier** sur la page de l'événement) au lieu d'adresses internes de l'application.
- **Tutoriels vidéo refilmés** : se repérer dans l'administration, recherche globale, créer un événement depuis une page blanche, importer et gérer les membres, inviter des membres à un événement et relancer les invités sans créneau, repérer les doublons et fusionner, poser des questions aux bénévoles, exporter ses données et garder une copie (qui expliquent désormais les colonnes des derniers envois et de la dernière acceptation de la Convention), créer une série de créneaux, règles d'éligibilité, créneaux de nuit et changement d'heure, actions rapides de la Frise (vocabulaire « Frise » à l'écran et dans la narration), et pointage des présences, qui montre désormais aussi la page Jour J. Leurs réponses « utile ? » repartent de zéro. Le tutoriel sur le suivi de livraison des emails est maintenant en ligne.
- **Vidéos lues dans la documentation** : dans une fiche de documentation, « Voir la vidéo : titre (durée) » ouvre le lecteur sur place au lieu de quitter la documentation pour la bibliothèque. La vidéo ne se charge qu'à l'ouverture et démarre dès ce clic ; les sous-titres, la transcription et la question « utile ? » sont sous le lecteur, avec un lien pour l'ouvrir dans la bibliothèque. Sans JavaScript, le lien vers la bibliothèque reste.
- **Menu de la documentation par public** : sur grand écran, le menu latéral d'une fiche range ses thèmes sous trois titres visibles, « Bénévoles », « Organisateurs » puis « Commun » (thèmes qui concernent les deux), dans le même ordre sur toutes les pages ; seule l'ouverture du thème de la fiche en cours change.
- **Liste « Toutes les fiches » plus lisible** : sur `/doc` et les guides, le titre de chaque fiche est sur sa propre ligne, son résumé en dessous en plus petit.
- **Lecture de la documentation** : titres plus grands et mieux hiérarchisés (titre de page en 30 px), paragraphes et listes limités à 70 caractères de large, interligne qui suit la taille du texte ; la page se lit sans défilement horizontal à 320 px, même avec un espacement du texte agrandi.
- **Chemins dans l'interface plutôt qu'adresses internes** : les fiches des organisateurs indiquent où trouver chaque page avec les libellés de l'application (par exemple **Événements**, puis l'événement, puis **Gérer les créneaux**) au lieu d'adresses `/admin/…`.
- **Images des pages publiques plus légères et mieux mises en cache** (#773, #759) : les captures d'écran de la documentation s'affichent à leur taille réelle réservée dès le chargement (plus de saut de mise en page), se chargent au fil de la lecture après la première, et restent en cache dans le navigateur au lieu d'être revérifiées à chaque visite ; une capture refaite est servie à jour. Sur la page d'accueil, la capture du téléphone est servie dans une taille plus proche de son affichage sur mobile.
- **Page d'un événement plus rapide sur téléphone** (#773) : le planning, les consignes et les créneaux arrivent avec la page au lieu d'attendre le JavaScript puis une seconde requête, et la page charge environ 90 Ko de JavaScript compressé en moins (un quart) (bibliothèque de validation et fichier de configuration du projet qui n'avaient rien à y faire). Les jours du planning s'affichent désormais à la bonne date quel que soit le fuseau horaire du téléphone (un visiteur en Amérique voyait la veille).
- **Pages publiques plus rapides** (#773, #759) : le guide des organisateurs (`/doc/admin`), le guide des bénévoles, les fiches de documentation, `/nouveautes` et `/fonctionnalites` s'affichent plus vite (jusqu'à 1 à 3 secondes de moins pour `/doc/admin`), et tout le site est compressé en Brotli pour les navigateurs qui le proposent, ce qui allège les pages, les styles et les scripts.

### Corrigé

- **Politique de confidentialité sur téléphone** : le tableau des données des administrateurs défile dans sa propre zone, au lieu de faire défiler toute la page horizontalement à 320 et 375 px de large.
- **Page d'une vidéo qui ne saute plus au chargement** (#773) : le lecteur réserve sa place aux bonnes proportions dès l'affichage de la page (celles de la vidéo, 16:9 si elles sont inconnues), au lieu de grandir une fois l'affiche ou la vidéo chargée en poussant le reste de la page vers le bas ; c'est aussi le cas du message « Vidéo bientôt disponible » et du lecteur ouvert depuis une fiche de documentation. L'affiche de la vidéo est demandée en priorité dès la réponse du serveur, et le bloc « Cette vidéo vous a-t-elle été utile ? » garde sa hauteur quand il affiche « déjà répondu » ou le remerciement.
- **Page publique d'un événement mieux décrite pour les moteurs de recherche** (#773) : sa description (balise `description` et aperçu du lien partagé) est désormais toujours dans l'en-tête de la page, aussi pour un navigateur ordinaire (Lighthouse la signalait absente), et plus complète, en 160 caractères au plus : la description de l'événement suivie de ses dates, ou à défaut « {organisation} cherche des bénévoles pour {événement}, du … au … » et l'invitation à choisir ses créneaux. Les pages d'information d'un événement publié ont aussi leur propre titre (« {page} · {événement} ») et une description tirée de leur texte. Un événement non publié ou inconnu reste introuvable et non indexé.
- **Lien « premiers pas » de la page Fonctionnalités** : les boutons « Lire les premiers pas » de `/fonctionnalites` menaient à une page introuvable (`/guide/premiers-pas.md`) ; ils ouvrent maintenant la fiche `/doc/premiers-pas`, comme les liens du texte.
- **Bibliothèque vidéo plus légère** : `/videos` ne transmet plus au navigateur la narration complète et les notes de production de chaque vidéo, seulement ce que les cartes, les filtres et la recherche utilisent ; la page est environ dix fois moins lourde à charger.
- **Ancienne adresse d'une vidéo** : `/videos/<nom-de-la-video>` redirige désormais de façon permanente vers `/videos/<IDENTIFIANT>`, pour que les moteurs de recherche ne gardent qu'une adresse par vidéo.
- **Adresses en `http://`** : un lien tapé ou copié avec `http` au lieu de `https` affichait la page d'erreur brute du serveur (« 404 page not found »). Toutes les adresses de benevol.app en `http://` redirigent maintenant vers `https://` (#759).
- **Organisation inconnue** : une adresse `nom.benevol.app` qui ne correspond à aucune organisation (faute de frappe, organisation supprimée) affichait une copie de la page d'accueil, indexable par les moteurs de recherche. Elle répond maintenant par la page introuvable, avec un vrai code 404 ; ses liens mènent au site principal (`www.benevol.app`), jamais à la même adresse (#759).
- **Une seule adresse par page** : `https://benevol.app/…` (sans « www ») affichait les mêmes pages que `https://www.benevol.app/…`, en double pour les moteurs de recherche. Il redirige maintenant de façon permanente vers l'adresse www, chemin et paramètres compris (#759).
- **Adresse canonique en « localhost »** : `/doc`, `/accessibilite` et les pages légales annonçaient aux moteurs de recherche et aux aperçus de liens une adresse `http://localhost:3000/…` au lieu de `https://www.benevol.app/…`. Ces pages étaient générées lors de la construction de l'image, qui ne connaît pas l'adresse du site ; toutes les pages prennent maintenant l'adresse à la requête.
- **Bénévole sans adresse email** : annuler un créneau (ou toute autre action qui prévient les bénévoles par email) ne met plus en file un message pour une personne ajoutée à la main sans adresse. Le message ne pouvait jamais partir : il échouait six fois et déclenchait l'alerte de santé de la file d'envoi.
- **Dates du plan du site** : dans `sitemap.xml`, la date de dernière modification de chaque page de documentation et de contenu est celle de la dernière modification réelle de son texte, et non plus l'heure de construction de l'application, identique pour toutes les pages à chaque mise en ligne.
- **Filtre de la documentation** : le champ « Filtrer les fiches » occupe sa place dès l'affichage de la page, la liste ne descend plus quand il apparaît ; sans JavaScript, il ne laisse aucun espace vide.

### Infrastructure

- **Préchauffage avant la mise en service d'un pod** : au démarrage du serveur, `docker-entrypoint.sh` lance en arrière-plan `scripts/warmup.mjs`, qui lit le sitemap du site (sur `localhost`, avec l'hôte de `NEXT_PUBLIC_APP_URL`) et demande chacune de ses pages publiques, 4 à la fois, 15 s au plus par page et 60 s au total, avec l'agent `benevoles-warmup` ; jamais une page d'administration, une route d'API ni une page à lien personnel. Une erreur est journalisée, jamais fatale. La sonde de disponibilité Kubernetes interroge la nouvelle route `/api/health/ready`, qui répond 503 jusqu'à la fin du préchauffage puis vérifie la base comme `/api/health` ; la sonde de vie reste sur `/api/health`. `WARMUP=false` désactive le préchauffage.

## [2.1.0] — 2026-10-06

### En bref

- **Documentation refondue** : les deux longs guides (administrateur et bénévole) deviennent 49 fiches courtes, une par tâche, rangées par thème, avec recherche, questions fréquentes, menu de navigation, liens « Aide » depuis chaque écran d'administration et redirection des anciens liens. Détails sous « Modifié ».
- **Près de 3 heures de formation en vidéo** : 52 tutoriels narrés et sous-titrés (environ 2 h 40, de 1 à 7 minutes chacun) montrent l'application en démonstration et expliquent chaque tâche, pour les organisateurs, les bénévoles et l'opérateur. Ils sont réunis dans une bibliothèque `/videos`, organisée en parcours par thème et par niveau, et reliés aux fiches de documentation ; deux autres sont prévus. Détails sous « Ajouté ».
- **Membres et données personnelles** : effacement à la demande en gardant l'historique anonyme, doublons et fusion de fiches, adresses à vérifier, attestation de bénévolat et heures attestées.
- **Jour J et organisation** : page de suivi des présences sur téléphone, recherche de bénévoles pour les créneaux à compléter, alerte de désistement, logo de l'organisation, un seul rappel par jour.
- **Accessibilité** : clavier, focus et lecteurs d'écran revus sur la page Créneaux, les inscriptions, l'inscription publique et les fenêtres de l'administration.

### Mise à jour depuis 2.0.x

Mise à jour sans préparation particulière : toutes les migrations sont additives (nouvelles tables, nouvelles colonnes facultatives, aucune donnée existante réécrite) et passent comme d'habitude par le Job `k8s/job-migrate.yaml` avant la mise à jour de l'application.

- **Migrations** : `member_invite_declined`, `release_check`, `delivery_outcome`, `member_merge_tombstone`, `duplicate_dismissal`, `charter_acceptance`, `event_day_contact`, `organization_logo` (le logo est stocké en base, dans sa propre table), `member_erasure` (registre des effacements) et `video_feedback` (réponses anonymes « utile ? » aux vidéos).
- **Nouvelle dépendance** : `sharp`, qui traite les logos côté serveur (type réel, taille, métadonnées).
- **Vérification de nouvelle version** (#612) : nouveau CronJob `k8s/cronjob-release-check.yaml`, protégé par `CRON_SECRET` comme les autres. `RELEASE_CHECK=off` la désactive, sans aucune requête sortante.
- **Copie hors site** (#524, #697) : le CronJob `backup-offsite-dropbox` est remplacé par `backup-offsite`, qui copie vers Infomaniak Swiss Backup (remote rclone `swissbackup`, container dans le nouveau secret `OFFSITE_BUCKET`, obligatoire) ; supprimer l'ancien à la main si ce n'est pas déjà fait (`kubectl delete cronjob backup-offsite-dropbox -n benevoles`). Dropbox n'est plus un fournisseur possible : `OFFSITE_PROVIDER` disparaît, et la section `[dropbox]` peut être retirée de `rclone.conf` avant de recréer le secret `rclone-config`, une fois les anciennes copies supprimées. `scripts/restore-test-offsite.sh` (`make restore-test-offsite`) vérifie qu'une copie distante se télécharge et se déchiffre ; étapes dans `docs/deploiement.md` (« Copie hors site »).
- **`AUTH_SECRET` sert aussi de clé aux empreintes d'adresse** (résultats d'envoi, registre des effacements, #516) : avant de le changer, et avant toute restauration de sauvegarde, exporter le registre des effacements (`scripts/erasure-register.ts export`), puis le rejouer sur la base restaurée (`replay`) pour que les données des membres effacés ne reviennent pas. Procédure : `docs/rgpd/procedure-effacement.md`.
- **Bibliothèque vidéo** (#644) : `VIDEO_MEDIA_BASE_URL`, facultative, indique où sont servis les fichiers des vidéos ; sans elle, chaque vidéo affiche « Vidéo bientôt disponible ».

### Ajouté

- **« Cette vidéo vous a-t-elle été utile ? »** (#646) : sous chaque vidéo tutorielle, deux boutons **Oui** et **Non**, visibles pendant toute la lecture et pas seulement à la fin, sans commentaire à écrire. La réponse est anonyme : ni compte, ni cookie, ni adresse IP enregistrée. Les super admins voient les réponses par vidéo et par révision dans **Avis sur les vidéos** ; une vidéo entièrement régénérée repart de zéro.
- **Effacer les données personnelles d'un membre, même avec un historique** (#516) : depuis la page Activité d'un membre, un propriétaire ou un organisateur répond à une demande d'effacement sans passer par l'opérateur. La fiche devient « Bénévole effacé », vidée de ses données et de ce qui la concerne (invitations, réponses, emails, abonnements), tandis que ses inscriptions restent, sans identité, pour garder justes les effectifs et les heures. La confirmation récapitule ce qui est effacé, supprimé et conservé et demande de saisir « effacer » ; l'action est irréversible et limitée à l'organisation.
- **Page « Jour J » pour suivre les présences sur place** (#561) : pendant les dates d'un événement, **Ouvrir le jour J** affiche sur téléphone les créneaux en cours et ceux des 3 prochaines heures, avec pour chacun les présents sur les attendus, les places libres et le contact. Chaque personne a son téléphone en un toucher et un bouton **Marquer présent**, qui fait la même chose que dans les inscriptions ; recherche par nom ou par poste.
- **Chercher des bénévoles pour les créneaux à compléter** (#566) : depuis « Où manque-t-il du monde ? », **Chercher des bénévoles** liste les membres par ordre alphabétique, sans score, avec les raisons visibles (tags, disponibilités, déjà inscrit ou invité, chevauchement d'horaire). Vous cochez chaque personne vous-même, voyez un aperçu, puis chacune reçoit un seul email avec les créneaux qu'elle peut prendre et son lien pour s'inscrire.
- **« Avant ta mission », contact le jour J et responsable du poste** (#560) : en haut de sa page personnelle, le bénévole retrouve son prochain créneau confirmé, le lieu avec **Voir sur la carte**, qui contacter sur place, la consigne et **Écrire à l'organisation**. Le nouveau champ facultatif **Contact le jour J** de l'événement prend le relais pour les créneaux sans contact, et le nom du responsable de secteur du poste est indiqué ; ces informations ne sont montrées qu'aux bénévoles confirmés (page personnelle, rappels, planning individuel), jamais sur la page publique.
- **Logo de l'organisation** (#300) : un propriétaire envoie le logo (PNG ou JPEG, 2 Mo au plus) depuis les paramètres, avec un aperçu, puis peut le remplacer ou le retirer. Il apparaît à côté du nom de l'organisation sur sa page publique et celle des événements, les feuilles à imprimer, les badges, l'attestation de bénévolat et en haut des emails ; il est servi par benevol.app même, sans service tiers.
- **Les organisateurs sont prévenus d'un désistement** (#559) : quand un bénévole annule une place confirmée ou une demande, les administrateurs et les responsables du poste reçoivent un email (qui, quel créneau, combien de places manquent, si la liste d'attente a repris la place), avec le mot facultatif laissé par le bénévole. Réglage dans **Paramètres → Emails**, activé par défaut.
- **Un membre invité peut répondre qu'il n'est pas disponible** (#558) : depuis l'email d'invitation ou son lien personnel, après une confirmation, sans raison à donner. La liste des invitations montre ce troisième état et un filtre « Sans réponse », et les relances et messages aux invités sans créneau laissent ces personnes de côté en disant combien.
- **Adresses à vérifier et résultat de chaque envoi** (#598, #599) : chaque email est classé par destinataire (accepté par notre serveur d'envoi, rejet permanent, échec temporaire), sans conserver l'adresse en clair ni la réponse brute du serveur. Un membre dont l'adresse a reçu un rejet définitif pour un message important affiche « Adresse à vérifier », avec un filtre dans la liste des membres, un point du tableau de bord et un résumé quotidien par email (désactivable) ; changer l'adresse lève le statut.
- **Doublons possibles et fusion de fiches** (#600, #601) : les fiches qui se ressemblent (même nom, même téléphone, adresses proches, même date de naissance) sont suggérées sous **Doublons possibles**, avec les raisons en mots, jamais fusionnées automatiquement. Un propriétaire peut fusionner deux fiches confirmées comme la même personne, avec un aperçu complet et un choix champ par champ : inscriptions, invitations et réponses rejoignent la fiche conservée, et les liens personnels déplacés sont régénérés.
- **Supprimer définitivement un membre sans historique** (#667) : une fiche inactive qui n'a aucune inscription peut être supprimée, et non plus seulement désactivée, depuis la liste des membres ou sa page Activité. La confirmation nomme la personne et liste ce qui disparaît avec elle.
- **Attestation de bénévolat** (#556) : depuis l'activité d'un membre, un document imprimable pour une période choisie, avec le détail par événement et les heures attestées par les présences enregistrées. Les heures des créneaux confirmés sans présence enregistrée peuvent être ajoutées à part, sous leur propre intitulé ; texte libre et zone de signature.
- **Résumé d'un événement dans Rapports** (#557) : bénévoles distincts, dont les nouveaux et ceux de retour, présences enregistrées, heures planifiées et attestées, taux de remplissage global et par poste, et créneaux restés incomplets. Tant que l'événement n'est pas terminé, le résumé est signalé comme provisoire.
- **Heures attestées par bénévole** (#557) : la liste des membres gagne les colonnes triables « Heures attestées » et « Dernière participation », et un export CSV donne les heures planifiées et attestées de chaque membre pour une période (douze derniers mois par défaut).
- **Synthèse des réponses aux questions** (#686) : la page **Questions** d'un événement compte les réponses de chaque question (par choix, oui et non, ou textes courts regroupés), par exemple pour commander des t-shirts par taille. Les bénévoles confirmés et ceux en attente sont comptés à part, une fois chacun ; la synthèse se télécharge en CSV et s'imprime.
- **Partager le lien d'un événement, avec un aperçu** (#564) : une fois l'événement publié, **Copier le lien** et **Partager** apparaissent sur sa page d'administration et sa page de vérification. Collé dans une messagerie ou un réseau social, le lien montre le titre, la description et l'image de benevol.app ; un brouillon ou un événement archivé ne dévoile toujours rien.
- **Vérification avant publication plus complète** (#565) : sans bloquer la publication, l'étape signale aussi les créneaux sans lieu ni contact, l'état des inscriptions, les rappels automatiques et, une fois l'événement publié, la couverture des créneaux. Chaque point mène à l'endroit où le corriger.
- **Rappels automatiques, case par événement** : le formulaire d'un événement a une case **Rappels automatiques**, cochée par défaut. Décochée, aucun rappel ne part pour cet événement ; cochée, les réglages des emails de l'organisation s'appliquent.
- **Preuve d'acceptation de la convention des bénévoles** (#569) : chaque inscription faite depuis le formulaire public garde quelle version exacte de la convention a été acceptée et à quelle date, affichées dans la liste des inscriptions et incluses dans l'export CSV des membres. La case reste obligatoire et est désormais vérifiée aussi par le serveur.
- **Aide contextuelle et comment faire un retour** (#568) : sous le titre des principaux écrans d'administration, un lien « Aide : … » ouvre dans un nouvel onglet la page de documentation qui explique cet écran. La documentation indique comment signaler un problème ou proposer une amélioration (contact@benevol.app, GitHub en option).
- **Bibliothèque de tutoriels vidéo** (#644, #645) : une page non référencée, `/videos`, présente 54 tutoriels pour les organisateurs, les bénévoles et l'opérateur, dont 52 déjà filmés, avec filtres par thème, niveau et public, recherche, sous-titres et transcription. Chaque vidéo a sa fiche (ce qu'elle montre, les étapes, les points à retenir) ; celles qui n'ont pas encore de film affichent « Vidéo bientôt disponible ». Une page de documentation qui a son tutoriel l'annonce par un lien « Voir la vidéo : titre (durée) », affiché seulement quand le film est en ligne. Le contenu éditorial est sous licence CC BY-SA 4.0 (`videos/LICENSE`), hors nom et logo Benevol.
- **Alerte de nouvelle version pour les instances auto-hébergées** (#612) : une fois par jour, l'instance compare sa version à la dernière release publique sur GitHub et prévient les super admins par email et par une bannière masquable. La page **Santé du service** montre la dernière version connue ; désactivable avec `RELEASE_CHECK=off`.
- **Invalider les liens bénévoles après une fuite** (#542) : `scripts/regenerate-links.ts` régénère les liens personnels des inscriptions, responsables de secteur et invitations d'une organisation ou d'un événement, et peut renvoyer les nouveaux liens. Simulation par défaut, `--yes` pour appliquer ; voir `docs/rgpd/procedure-violation.md`.

### Modifié

- **Durées de conservation en langage clair** : la politique de confidentialité (`/legal/privacy`) et le tableau des durées de conservation listent les données sans numéro de ticket ni nom de champ technique.
- **Documentation en fiches courtes, une par tâche** (#649) : les longs guides administrateur et bénévole deviennent une cinquantaine de fiches publiées à `/doc/<fiche>`, rangées par thème : se connecter, créer un événement, configurer les créneaux, publier, suivre les inscriptions, présences le jour J, membres, emails, réglages de l'organisation pour les organisateurs ; trouver la page d'inscription, choisir ses créneaux, s'inscrire, sa page personnelle et son lien personnel pour les bénévoles, au tutoiement. La liste d'attente, les inscriptions sur validation, l'âge minimum et les rappels ont une fiche commune (« Côté organisation », « Côté bénévole »), avec des liens qui mènent directement à chaque partie. Les questions fréquentes sont reprises dans les fiches qu'elles concernent.
- **Trouver et parcourir la documentation** (#649) : `/doc`, `/doc/admin` et `/doc/benevole` listent toutes les fiches par thème, chaque guide dans son ordre (« Démarrer » d'abord pour les organisateurs, « S'inscrire à un créneau » pour les bénévoles), avec un champ **Filtrer les fiches** (titre, résumé et questions, sans tenir compte des accents) et en tête un bloc « Questions fréquentes » qui mène aux quatre réponses les plus demandées. Sur grand écran, un menu à gauche montre tous les thèmes ; sur téléphone, « Dans ce thème » liste les autres fiches ; « Précédent » et « Suivant » mènent à la fiche voisine du même thème. Le texte passe en 16 px, plus contrasté, avec des lignes d'environ 70 caractères. Les anciens liens vers une section des guides (`/doc/admin#…`, `/doc/benevole#…`) ouvrent la fiche qui la reprend.
- **Un seul rappel par bénévole, événement et jour** (#672) : au lieu d'un rappel J-2, J-1 et du jour par créneau, un bénévole reçoit un seul email par rappel, qui liste tous ses créneaux du jour dans l'ordre avec heure, poste, lieu, contact et consignes. L'encadré des rappels de la page d'un événement dit maintenant ce qui partira vraiment (selon la case de l'événement, les réglages de l'organisation et les créneaux à venir) et avec quels délais.
- **Case de consentement de l'inscription** (#706) : elle dit désormais « J'accepte que l'association qui organise cet événement utilise mes données pour gérer ses bénévoles, pour cet événement et les suivants. », car les coordonnées rejoignent la liste des membres de l'organisation. Un lien juste en dessous ouvre la politique de confidentialité dans un nouvel onglet.
- **Texte par défaut de la convention des bénévoles** (#569) : un désistement se signale « dès que possible » et non plus « au moins 48 heures à l'avance », puisque les bénévoles peuvent se désister à tout moment et que les organisateurs en sont prévenus. Une convention personnalisée n'est pas touchée.
- **Page personnelle et rappels plus lisibles** (#560) : les créneaux sont regroupés sous « Tous mes créneaux », un numéro de téléphone s'appelle d'un toucher (rappels compris) et le contact d'un créneau s'intitule « Contact pour ce créneau » partout où les bénévoles le lisent.
- **Copie de sauvegarde hors site en Suisse** (#524, #697) : la copie chiffrée de la base part chaque nuit vers Infomaniak Swiss Backup (Suisse) au lieu de Dropbox (États-Unis), qui n'est plus un fournisseur possible. La politique de confidentialité et la page d'accueil le disent. Étapes pour l'opérateur : voir « Mise à jour depuis 2.0.x ».
- **Un rejet permanent n'est plus réessayé** (#598) : quand le serveur destinataire refuse définitivement un email (boîte inexistante, adresse refusée), l'envoi s'arrête aussitôt au lieu de 6 essais sur environ 2 h 30. Un incident temporaire garde les mêmes tentatives.
- **« Heures planifiées » ne compte plus que les créneaux passés** (#557) : dans la liste des membres, les créneaux à venir et les créneaux annulés n'y entrent plus.
- **Page Rapports d'un événement réorganisée** : l'export complet, qui contient les téléphones et emails des bénévoles, est rangé dans « Pour les organisateurs seulement », et l'archive de l'événement passe en fin de page.
- **Heures d'ouverture et de fermeture des inscriptions** (#565) : la page publique et l'administration écrivent « le samedi 6 juin à 18h », comme ailleurs, et non plus « à 18 h 00 ».

### Corrigé

- **Image Docker allégée** : la compilation n'embarque plus tout le dépôt (sources, tests, déploiement, documentation interne) dans le serveur de production à cause de deux lectures de fichiers à chemin dynamique (plan du site, pages de contenu publiques) ; le serveur passe de 143 à 128 Mo. Les fichiers Markdown publiés restent copiés explicitement par le `Dockerfile`.
- **Bénévoles bloqués quand ils partagent une connexion** (#609) : la page personnelle, les annulations et les disponibilités avaient une limite commune à toutes les personnes d'une même connexion (club, famille, Wi-Fi du lieu), et retirer six créneaux d'un coup était refusé. Seuls les liens invalides comptent désormais par connexion ; un lien valable a sa propre limite, plus large.
- **Retirer un bénévole de son créneau envoie bien l'email annoncé** (#703) : la confirmation annonçait un email d'annulation qui ne partait jamais. Chaque personne retirée reçoit maintenant un seul email listant les créneaux annulés, et le récapitulatif compte les personnes et non plus les lignes.
- **Invitations et relances refusées par le serveur d'envoi** (#597) : elles étaient comptées comme envoyées. Elles comptent maintenant dans les échecs, et le résultat affiché le mentionne ; l'email de test signale aussi un échec.
- **Variables du message de confirmation d'un événement** : `{prénom}` (l'écriture des modèles de messages) s'affichait tel quel, et l'email de confirmation n'appliquait ni les variables ni la mise en forme. Les deux écritures sont acceptées partout, et `{date}` et `{heure}` reçoivent le premier créneau.
- **Annuler un créneau, depuis la page personnelle ou la page de l'événement** (#534, #584) : la fenêtre de confirmation garde le focus, se ferme avec Échap et dit ce qui est retiré. Le créneau n'est plus retiré avant la réponse du serveur : un échec est expliqué à côté du créneau, qui reste, et une annulation réussie est annoncée en mots, le focus allant sur le créneau suivant.
- **Créneaux déjà pris sur le planning public** (#583, #534) : ils s'affichaient et s'annonçaient comme des créneaux sélectionnés. Ils portent maintenant la mention « Ton créneau » (ou « Demande envoyée », « En liste d'attente », « Place proposée ») et un nom qui dit où on en est ; le contour de focus des barres n'est plus masqué et reste visible en contraste élevé.
- **Tutoiement sur toute l'inscription publique** (#534) : la page de l'événement, le récapitulatif et les messages d'erreur mélangeaient « vous » et « tu » ; ils tutoient partout, sans point médian, que les lecteurs d'écran lisaient tel quel.
- **Rappels push quand le site ne les propose pas** (#534) : le bouton s'affichait puis disparaissait sans rien dire. Il n'apparaît plus si le service n'est pas configuré, et un échec d'activation est annoncé.
- **Se déconnecter sur téléphone** : sur iPhone, toucher « Se déconnecter » dans le menu du compte refermait le menu sans déconnecter. La déconnexion fonctionne.
- **Adresses réservées** (#642) : le slug d'une organisation pouvait prendre un sous-domaine technique de benevol.app (`www`, `api`, `admin`…) ou une de ses variantes (pluriel, tirets, accents), qui ne mène jamais à sa page. Ces adresses sont refusées à la création comme au renommage, et une organisation créée sous un tel nom reçoit un suffixe.
- **Journal d'un événement** (#704) : les messages envoyés ou renvoyés, les questions et les demandes d'inscription acceptées ou refusées s'affichaient en codes bruts. Chaque action a son libellé en français, et le journal se filtre aussi par messages et par questions.
- **Contraste des emails** : le bas des emails, les petites mentions, la ligne « Tu ne peux pas participer cette fois ? », les créneaux barrés et l'échéance d'une place proposée étaient trop pâles ; ils atteignent maintenant 4,5:1 au moins.
- **Récapitulatif d'inscription** : un créneau qui passe minuit disait deux fois qu'il finit le lendemain ; il ne le dit plus qu'une fois.
- **Page Créneaux au clavier et au lecteur d'écran** (#554, #587, #606) : le formulaire de créneau signale chaque champ manquant sous le champ et rend le focus au bon endroit, le panneau « Gérer les postes » ne perd plus le focus, et les postes se réordonnent aussi au clavier (Monter, Descendre). Les actions sont nommées avec leur créneau, heures et places sont lues en mots, « Timeline » devient « Frise », et les contrastes, la couleur choisie et les longs noms de postes s'affichent correctement, aussi en contraste élevé.
- **Page des inscriptions et des responsables** (#574, #582) : sur un petit écran, la liste des créneaux ne dépasse plus et ne coupe plus rien, et un ajout manuel sans créneau dit l'erreur sous le champ. Les noms des boutons et des cases et les annonces n'ont plus de point médian, de dièse ni de tiret entre deux heures, que les lecteurs d'écran lisaient à voix haute, et chaque case nomme le créneau en plus de la personne.
- **Réordonner les pages d'un événement au clavier** (#605) : les flèches Monter et Descendre gardent le focus et annoncent la nouvelle position ; un échec d'enregistrement rétablit l'ordre et le dit.
- **Formulaire et journal d'un événement** (#616) : l'enregistrement automatique est indiqué en haut du formulaire et annoncé aux lecteurs d'écran, et un échec reste affiché avec un bouton **Réessayer**. Les champs des messages et d'un spectacle ont leur étiquette, et les dates et compteurs du journal sont lisibles.
- **Fenêtres de l'administration** (#585) : Tab ne sort plus de la fenêtre d'import des membres, et sur Safari le focus revient sur le bouton qui a ouvert une fenêtre quand on la ferme.
- **Menu Super Admin** (#590) : il se referme quand on touche ailleurs sur tablette ou quand le focus clavier le quitte, indique la page actuelle et respecte « Réduire les animations ».
- **Lien « Aller au contenu » sur les pages publiques et l'espace super admin** (#534) : la page d'un événement, les documents légaux et l'espace de l'opérateur commencent par ce lien, et leur en-tête, contenu principal et pied de page sont annoncés comme tels.
- **Focus clavier en contraste élevé** (#579) : avec un thème de contraste Windows, la plupart des champs, les listes déroulantes et l'interrupteur de la charte n'affichaient aucun repère au focus ; ils affichent maintenant un contour dans la couleur système.

### Sécurité

- **Dépendances à jour** : Next.js 16.3.8, Sentry 11.4, nodemailer 10.0.13, pg, resend, sharp, Vite et Vitest ; `source-map-js` 1.2.2 et `postcss-selector-parser` 7.1.6 forcés (déni de service par entrée malveillante, outils de compilation uniquement).
- **Adresse d'un bénévole dans le texte d'une erreur d'envoi** (#598) : la raison affichée pour un email en échec pouvait citer la réponse brute du serveur SMTP, qui contient parfois l'adresse, et était journalisée telle quelle. Les échecs sont décrits par une phrase normalisée, sans adresse ni réponse brute, y compris pour les lignes déjà en base.

---

## [2.0.2] — 2026-10-01

### Sécurité

- **Organisation choisie par l'en-tête de la requête** (#541) : sur le domaine principal, sans `?org=`, un en-tête `x-org-slug` envoyé par le navigateur était transmis tel quel aux pages et routes publiques, qui s'en servent pour choisir l'organisation. Il est désormais toujours supprimé avant que le proxy n'ajoute la sienne. Seules des données publiques étaient concernées.
- **Lecture d'une invitation de membre** (#541) : l'adresse qui pré-remplit le formulaire d'inscription à partir d'une invitation (nom, email, téléphone du membre) n'avait aucune limite de requêtes. Elle est limitée à 30 lectures par heure et par adresse IP, vérifiée avant toute lecture, et refuse une invitation qui n'appartient pas à l'organisation du site, avec la même réponse que pour un lien inconnu.
- **Formules dans les exports CSV** (#567) : un nom, un commentaire, une réponse ou un numéro saisi dans le formulaire public pouvait commencer par `=`, `+`, `-` ou `@` et s'exécuter comme une formule à l'ouverture de l'export dans Excel ou LibreOffice. Dans les exports des membres, du journal d'activité et des présences, ces valeurs sont précédées d'une apostrophe et s'affichent comme du texte ; les autres valeurs sont inchangées.

### Corrigé

- **Heures planifiées des membres** (#571) : la colonne « Heures cumulées » de la page Membres s'appelle « Heures planifiées », car elle additionne la durée prévue des créneaux confirmés, créneaux à venir et absences comprises, et non le temps passé. Un créneau pendant un changement d'heure y était compté une heure de trop ou de moins ; il compte maintenant sa durée réelle dans le fuseau de l'organisation.
- **Choisir un créneau au clavier sur la page des inscriptions** (#555) : dans le formulaire d'ajout manuel et dans le filtre par créneau, la liste des créneaux ne s'utilisait qu'à la souris. Elle s'ouvre et se parcourt maintenant au clavier (flèches, Début, Fin, première lettre du poste), Entrée choisit et Échap ferme sans rien changer ; chaque créneau a un nom complet pour les lecteurs d'écran (date, heures, poste, remplissage, déjà inscrit, conflit d'horaire), vérifié avec VoiceOver et Safari sur macOS ; NVDA, VoiceOver sur iOS, le zoom à 200 % et les petits écrans restent à vérifier (#574), et le filtre est nommé « Filtrer par créneau ». Le créneau choisi est coché, le créneau parcouru est entouré, et les mentions « Complet » et « ⚠ conflit » sont plus contrastées. Sur la même page : le tableau a un titre ; la barre d'actions sur la sélection est nommée et ses boutons ne perdent plus le focus pendant une action ; après « Annuler » ou un ajout manuel, le focus revient sur « + Ajouter manuellement » et l'ajout est annoncé.
- **Désinscription depuis la page d'un événement** : quand on fermait la confirmation de désinscription d'un créneau déjà pris, le focus clavier se perdait au lieu de revenir sur le bouton du créneau. Il y revient.

---

## [2.0.1] — 2026-10-01

### Sécurité

- **Emails sans serveur SMTP configuré** : en production, un envoi sans `SMTP_HOST` était compté comme réussi alors que rien ne partait, et le destinataire comme le contenu de l'email (liens personnels compris) étaient écrits dans les journaux du conteneur. L'envoi échoue désormais avec une raison sans donnée personnelle : la file d'envoi le retente puis alerte, et les envois directs le signalent à l'écran. En développement, les emails restent affichés dans la console. Les journaux d'un échec d'envoi ne contiennent plus l'adresse du destinataire.
- **Comptes d'une organisation supprimée** : le nettoyage nocturne effaçait une organisation désactivée depuis 30 jours sans effacer ses administrateurs actifs, qui restaient en base sans organisation (email et mot de passe haché conservés sans limite) et pouvaient encore se connecter, sans rien pouvoir administrer. Ils sont maintenant effacés avec l'organisation, comme lors d'une suppression par le super admin ; les comptes laissés sans organisation par un nettoyage précédent sont effacés au nettoyage suivant, et un compte d'organisation sans organisation ne peut plus se connecter.

### Modifié

- **Page d'accueil de benevol.app.** Elle dit ce que l'outil change pour une association : la page d'inscription sur téléphone, les trois étapes de la mise en place, trois captures (où il manque du monde, les messages, les feuilles du jour J), ce sur quoi compter (gratuit, open source, hébergé en France, sans pistage, accessible) et une foire aux questions. Pour les moteurs de recherche et les partages : titre et description réécrits, image de partage, données structurées (site, application, code source, questions fréquentes) et une icône propre au site à la place de l'icône par défaut.

### Documentation

- **Documentation relue contre le code.** API (routes manquantes, niveau propriétaire, limites de requêtes), architecture (couches, flux d'inscription, file d'envoi, observabilité), rôles et permissions (qui peut quoi), configuration (secrets Kubernetes, vérifications au démarrage), déploiement (ordre réel de `deploy.yml`, manifestes, seuils de la page Santé), rotation des journaux sur k3s, dossier RGPD et guide de contribution. Les durées de conservation des comptes administrateurs, dans le guide organisateur et la politique de confidentialité, décrivent ce que fait le nettoyage. La déclaration d'accessibilité liste exactement ce que les tests analysent et les limites connues de la page personnelle et du planning public.

---

## [2.0.0] — 2026-09-30

### Mise à jour depuis 1.x

Version majeure : une installation 1.x ne se met pas à jour sans préparation. `TOKEN_ENCRYPTION_KEY` est obligatoire en production (le serveur refuse de démarrer sans elle), les migrations passent par le Job `k8s/job-migrate.yaml` avant la mise à jour de l'application, et deux manifestes s'ajoutent (`k8s/ingressroute-tokens.yaml`, `k8s/traefik-config.yaml`). Pas de retour à 1.x sans restaurer une sauvegarde. Étapes complètes : [Mise à jour depuis 1.x](docs/deploiement.md#mise-à-jour-depuis-1x).

### Ajouté

#### Mise en route

- **Premiers pas** : une nouvelle organisation voit, en haut de la liste des événements et du tableau de bord, les étapes de mise en place dans l'ordre (page publique et charte, fuseau horaire, premier événement, créneaux, publication, inscription de test), avec un lien vers chacune. Les étapes se cochent d'elles-mêmes ; la liste disparaît une fois la mise en place faite, ou peut être masquée.
- **Ce qui demande votre attention** : le tableau de bord commence par les situations à traiter sur vos événements publiés (créneaux bientôt pas complets, places de liste d'attente qui expirent, jalons en retard, invitations non utilisées, postes sans responsable, événement qui commence, événement terminé à archiver), de la plus urgente à la moins urgente, avec un lien vers chacune.
- **Création en trois étapes** : informations, postes et créneaux, puis une page de vérification qui liste ce qui est prêt et ce qui manque, propose l'aperçu bénévole et publie (ou laisse en brouillon). L'assistant se quitte à tout moment, chaque étape restant une page normale de l'administration.
- **Modèles d'événement** : à la création d'un événement, cinq modèles (festival sur plusieurs jours, buvette, manifestation sportive, fête de village, montage / exploitation / démontage) créent un brouillon déjà rempli de ses postes et créneaux à partir d'un titre et d'une date. Tout se modifie ensuite comme d'habitude.
- **Duplication avec choix** : **Dupliquer** ouvre une page où l'on choisit le titre de la copie, son premier jour (toutes les dates sont décalées d'autant) et ce qui suit : créneaux, messages et réglages d'inscription, pages personnalisées, responsables de secteur (décochés par défaut, chacun reçoit un email avec son lien). Un récapitulatif dit ce qui va être créé. Les inscriptions ne sont jamais copiées.

#### Suivre un événement

- **Alerte de charge** : plus de 8 h de créneaux dans une journée, ou plus de 6 h d'affilée sans pause d'au moins 30 minutes, sont signalés sans rien bloquer. Le bénévole le voit dans le récapitulatif avant de confirmer (créneaux déjà pris compris), l'organisateur sur la ligne de l'inscription, avant un ajout manuel et dans « Ce qui demande votre attention ». Heures réelles dans le fuseau de l'organisation, changement d'heure compris ; un créneau de nuit compte pour le jour où il commence ; la liste d'attente ne compte pas.
- **Où en est l'événement ?** : en haut de la page d'un événement, une barre d'étapes (Brouillon → Prêt à publier → Publié → Terminé → Archivé) dit ce qui manque encore et ce que l'étape signifie concrètement : visible ou non pour les bénévoles, rappels envoyés ou non, suppression possible seulement une fois archivé.
- **Où manque-t-il du monde ?** : chaque événement a une page qui s'ouvre sur une vue d'ensemble (places pourvues, barre de remplissage, phrase de synthèse), puis liste les postes sans personne, les créneaux à compléter du plus dégarni au plus proche du complet avec leur taux de remplissage, les personnes en liste d'attente, les postes sans responsable de secteur et les créneaux complets, chaque ligne menant là où on agit ; un message confirme quand il n'y a rien à faire. Sur la page de l'événement, le bloc « Créneaux à pourvoir » est remplacé par une phrase (« Il manque encore 12 personnes sur 20 places ») et le lien vers cette page.
- **Aperçu comme un bénévole** : depuis la page d'un événement, **Prévisualiser comme un bénévole** montre la page publique telle que la verront les bénévoles, même pour un brouillon. Le formulaire peut être rempli : l'aperçu affiche alors le message de confirmation et l'email que recevrait le bénévole, sans rien enregistrer ni envoyer.
- **Présences** : dans les inscriptions d'un événement, **Marquer présents** note qui est venu (badge **Présent**, compteur, journal), **Annuler la présence** corrige, et **Exporter les présences (CSV)** télécharge la feuille de présence. Sans terminal ni badge : juste savoir qui est venu.

#### Créneaux

- **Inscriptions sur validation** : un créneau peut être « Sur validation » (conduite, caisse, sécurité…). Une inscription y devient une demande qui garde sa place ; le bénévole le voit clairement (page, récapitulatif, email « Demande reçue », page personnelle où il peut la retirer). Dans les inscriptions, **Accepter** ou **Refuser** avec un récapitulatif, un filtre **Demandes à traiter**, et les demandes en attente dans « Ce qui demande votre attention ». Accepter envoie la confirmation habituelle ; refuser libère la place pour la liste d'attente et envoie un email sans raison, sauf message facultatif. Chaque décision est journalisée. Les demandes ne reçoivent pas les rappels, sont hors des feuilles de présence et de « tous les inscrits », et comptent pour les doublons, les chevauchements et la limite par personne. Copié avec l'événement. Une demande garde sa place : elle n'est pas comptée dans les places restantes de la page de l'événement ni comme manquante dans « Où manque-t-il du monde ? », qui l'affichent à part, et elle n'apparaît pas dans les coordonnées de l'export PDF.
- **Postes réservés à certains membres** : dans **Gérer les postes**, « Accès » réserve un poste aux membres portant une étiquette (par exemple `sécurité`). Ils s'y inscrivent avec le lien personnel de leur invitation ; sans ce lien, la page publique marque le poste « Réservé » et l'API refuse l'inscription, en lisant les étiquettes du membre au moment de l'inscription. Les étiquettes ne sont jamais montrées aux bénévoles ; l'ajout manuel reste possible ; copié avec l'événement.
- **Limite de créneaux par personne sur un poste** : dans **Gérer les postes**, un poste peut limiter le nombre de ses créneaux qu'une même personne prend (confirmés et liste d'attente comptés). La page publique le dit avant l'envoi ; le serveur le vérifie sous verrou, même pour deux inscriptions simultanées. L'administration peut dépasser la limite en ajoutant quelqu'un à la main, après un avertissement. Copiée avec l'événement.
- **Série de créneaux** : dans les créneaux d'un événement, **Créer une série** crée d'un coup tous les créneaux qui se suivent sur une plage horaire (par exemple une buvette de 10 h à 22 h par créneaux de deux heures), avec un aperçu avant création. Chaque créneau reste ensuite modifiable séparément.
- **Modifications rapides depuis le planning** : la fenêtre d'un créneau permet de le dupliquer (copie juste après, mêmes réglages), de décaler ses horaires (les inscrits sont prévenus), de fermer ou rouvrir ses inscriptions et d'appliquer un nombre de places à tous les créneaux du poste, jamais en dessous des inscrits déjà confirmés.
- **Infos pratiques par créneau** : un créneau peut porter un lieu de rendez-vous, une personne de contact (nom, téléphone) et une consigne courte. Le lieu et la consigne sont visibles sur la page d'inscription ; la personne de contact et son téléphone ne sont envoyés qu'aux inscrits (email de confirmation, rappels, page personnelle).

#### Page publique

- **Questions aux bénévoles** : jusqu'à 5 questions par événement dans le formulaire d'inscription (texte court, oui/non, choix unique ou multiple, obligatoire ou non), vérifiées par le serveur. Les réponses apparaissent sous chaque inscription, dans la feuille de présence CSV et l'archive, et dans le récapitulatif avant l'envoi. Une question avec réponses garde son type et ses choix utilisés ; retirée, elle quitte le formulaire mais ses réponses restent jusqu'à la suppression de l'événement. Copiées avec les réglages lors d'une duplication. Une réponse existante n'est remplacée qu'avec l'invitation du bénévole ; sans elle, seules les réponses manquantes sont ajoutées.
- **Ouverture et fermeture des inscriptions** : un événement publié peut montrer son planning sans accepter d'inscription. Dans l'édition, la section **Inscriptions** ouvre ou ferme les inscriptions et permet de programmer une ouverture et une fermeture (heure de l'organisation). La page publique explique pourquoi on ne peut pas s'inscrire et jusqu'à quand c'est ouvert ; l'API refuse toute inscription hors de la fenêtre, et la liste d'attente ne propose plus de place une fois fermé. Les copies et les modèles démarrent fermés.
- **Événements non répertoriés** : dans l'édition d'un événement, décocher **Afficher cet événement sur la page publique de l'organisation** le retire de la page d'accueil, de la liste publique et du sitemap (et des moteurs de recherche) tout en le laissant accessible par son lien, avec ses inscriptions. Utile pour un planning réservé aux organisateurs. Ce n'est pas un accès protégé : toute personne qui a le lien peut l'ouvrir. L'administration affiche « Publié — non répertorié » ; les copies et les modèles créent toujours un événement répertorié.
- **Couleur de la page publique** : dans les réglages d'un événement, une couleur de la palette (celle des postes) colore l'en-tête de la page d'inscription, avec un aperçu ; le texte reste blanc sur fond foncé. Elle est copiée avec les réglages lors d'une duplication. Pas encore de logo.
- **Voir sur la carte** : un événement et, au besoin, chaque créneau peuvent porter des coordonnées GPS (collez un lien OpenStreetMap ou Google Maps, ou « latitude, longitude ») ; un créneau sans coordonnées prend celles de l'événement. Les bénévoles ont un lien **Voir sur la carte** vers OpenStreetMap sur la page d'inscription, dans le récapitulatif, les emails de confirmation et de rappel et leur page personnelle. Aucune requête vers un service de cartes n'est faite avant le clic. Pas encore de recherche d'adresse.

#### Bénévoles et emails

- **Modèles de messages** : une organisation enregistre jusqu'à 20 modèles (nom, objet, texte) ; « Partir d'un modèle » les reprend dans « Écrire aux bénévoles », modifiables avant l'envoi. Variables `{prénom}`, `{événement}`, `{poste}`, `{créneau}`, remplacées pour chaque destinataire (notification comprise) ; une variable inconnue ou hors de son public bloque l'envoi au lieu de partir telle quelle.
- **Ajouter à mon calendrier** : la page personnelle du bénévole propose un fichier `.ics` de ses créneaux confirmés (ou d'un seul), aux heures du fuseau de l'organisation, changement d'heure et créneaux de nuit compris, avec le lieu, les infos pratiques et le lien vers la page. Seulement avec le lien personnel ; la liste d'attente n'est pas incluse. Réimporter le fichier remplace les créneaux au lieu de les dupliquer.
- **Écrire aux invités sans créneau confirmé** : nouveau public de « Écrire aux bénévoles », les membres invités qui n'ont encore aucune inscription confirmée (liste d'attente comprise, le compteur la distingue) ; leur email contient leur lien d'invitation « Choisir mes créneaux ». Le tableau de bord compte ces personnes et renvoie vers ce message ; la page des invitations parle de « sans créneau confirmé » et y renvoie aussi.
- **Notification avec un message ciblé** : « Écrire aux bénévoles » peut envoyer aussi une notification sur le téléphone des destinataires qui les ont activées ; l'email part à tous dans tous les cas. Le formulaire, l'aperçu et la confirmation indiquent le nombre d'appareils ; la notification montre l'objet et la première ligne et ouvre la page personnelle. Son résultat est suivi à part des emails dans l'historique, et les appareils disparus sont retirés.
- **Historique des messages** : sous « Écrire aux bénévoles », chaque message envoyé pour l'événement avec sa date, son auteur, son objet et son texte, le public choisi, le nombre de destinataires et la remise (envoyés, en échec, en attente), toujours juste après la purge nocturne de la file d'envoi. **Renvoyer les emails en échec** ne renvoie que ceux-là, une fois. Conservé 12 mois ; les destinataires ne sont pas listés.
- **Écrire aux bénévoles** : depuis un événement, un email avec objet et message à tous les inscrits, aux bénévoles d'un poste ou d'un créneau, ou aux personnes en liste d'attente. Le nombre de destinataires s'affiche, l'aperçu montre l'email tel qu'il sera reçu, et l'envoi est confirmé puis noté dans le journal. Chaque personne le reçoit une fois, avec ses créneaux concernés.
- **Disponibilités des bénévoles** (facultatives) : un bénévole peut indiquer sur sa page personnelle quand il est en général disponible (matin, après-midi, soir) et une remarque ; l'admin le voit et peut le modifier dans la fiche du membre, la liste des membres, les inscriptions et l'ajout manuel. Aucune attribution automatique : chacun choisit toujours ses créneaux.
- **Lien personnel expliqué** : la page personnelle rappelle que le lien est privé, la date du dernier email qui le contenait, propose de le recevoir à nouveau par email et, si l'organisation a une adresse de contact, d'écrire à l'organisation. Un lien invalide mène à une page qui explique pourquoi et permet de demander un nouveau lien en indiquant son adresse email.
- **Réglages des emails** : dans Paramètres → Emails, chaque organisation choisit quels rappels automatiques partent (J-2, J-1, jour J), si les administrateurs sont prévenus à chaque inscription, et l'adresse à laquelle arrivent les réponses des bénévoles ; un bouton envoie un email de test à votre propre adresse.
- **Emails envoyés** : dans les paramètres, la liste des emails de l'organisation (confirmations, rappels, messages…) avec leur état : en attente, nouvel essai prévu, envoyé, échec définitif, la raison du dernier échec et un bouton **Renvoyer** pour ceux en échec.

#### Rapports et exports

- **Rapports** : le lien **Rapports** de la page d'un événement remplace « Exporter PDF » et regroupe l'export complet (en couleur, en premier), l'archive de l'événement et des documents à imprimer, lisibles en noir et blanc et économes en encre : planning par jour, planning par poste (avec le responsable) et planning individuel par bénévole, en frise avec les prénoms dans les créneaux et, pour le planning individuel, les lieux, contacts et consignes ; feuille de présence avec cases à cocher et lignes vides ; liste avec téléphones pour les organisateurs, où chaque jour n'est écrit qu'une fois, suivi des horaires de ses créneaux.
- **Badges à imprimer** : depuis Rapports, un badge par bénévole inscrit (prénom, nom, poste, créneaux, bandeau à la couleur du poste ou de l'événement), dix par feuille A4 à découper ; filtre par poste et réimpression du badge d'une seule personne, choisie dans la liste des inscrits. Sans photo ni code QR.
- **Exports et portabilité** : archive JSON complète d'un événement (depuis Rapports), export CSV de tous les membres et de tout le journal d'activité ; le guide administrateur et la politique de confidentialité indiquent les durées de conservation et la procédure de suppression d'une organisation.

#### Administration

- **Rôle Organisateur** : à côté des propriétaires (tous les admins existants), un organisateur gère les événements, créneaux, inscriptions, membres et messages, mais pas l'équipe d'administration, les réglages de l'organisation ni la suppression définitive d'un événement. Un propriétaire choisit le rôle à l'invitation (Organisateur par défaut) et peut le changer ; l'organisation garde toujours un propriétaire actif. Les droits sont vérifiés côté serveur sur chaque route, d'après une matrice testée.
- **Activité d'un membre** : depuis la liste des membres, **Activité** ouvre la chronologie factuelle d'un membre (invitations, inscriptions, liste d'attente, annulations, présences, responsabilités de secteur, modifications de la fiche), datée dans le fuseau de l'organisation et reliée à chaque événement, avec un résumé en une phrase. Aucun score ni appréciation.
- **Aperçu avant l'import de membres** : l'import CSV ou Excel analyse d'abord le fichier sans rien enregistrer : membres à créer, à mettre à jour ou ignorés, lignes en erreur avec leur numéro et la raison, tags ajoutés ou réutilisés. L'import confirmé applique exactement cet aperçu ; si le fichier ou les membres ont changé entre-temps, rien n'est écrit et l'aperçu à jour s'affiche. Les emails en double dans le fichier sont signalés, la comparaison ignore les majuscules. Limites : 2 Mo et 5000 lignes par fichier, et un nombre d'analyses et d'imports par heure. L'import est inscrit une fois dans le journal d'activité, sans données personnelles.
- **Recherche globale** : la loupe **Rechercher** de la barre du haut de l'administration ouvre un champ (un clic, ou **Ctrl + K**, **⌘ + K** sur Mac ; **Échap** le referme) qui retrouve un bénévole, ses inscriptions, un événement ou un créneau dans toute l'organisation, sans tenir compte des accents, avec un lien vers la page Membres ou les inscriptions déjà filtrées sur le résultat.
- **Fuseau horaire par organisation** : dans les paramètres, une organisation peut choisir le fuseau de ses événements (Europe/Zurich par défaut). Il sert aux rappels, à l'heure limite des places proposées en liste d'attente, au journal de l'événement et à l'export PDF.
- **Santé du service** (super admin) : une page qui rassemble l'état de la base, de la file d'emails, des tâches planifiées (rappels, nettoyage), des sauvegardes (dump, copie hors site, dernier test de restauration), des migrations appliquées, de la version déployée et de la configuration (SMTP, push, secrets). Les tâches enregistrent leur dernier passage ; les sauvegardes le signalent par un battement de cœur.
- **Page Fonctionnalités** : `www.benevol.app/fonctionnalites` présente ce que fait benevol.app, besoin par besoin ; la page d'accueil et la documentation y renvoient. La page d'accueil et chaque page de documentation ont leur propre titre, leur description et leur adresse canonique.
- **Sitemap du site principal** : `www.benevol.app/sitemap.xml` liste la page d'accueil, la page Fonctionnalités et les pages de documentation, avec la date de dernière modification de leur contenu, et `robots.txt` le référence.

### Modifié

#### Politique de confidentialité

- **Copie de sauvegarde hors site** : la politique de confidentialité nomme désormais Dropbox, qui reçoit chaque nuit une copie chiffrée de la base (stockage aux États-Unis, offre sans accord de traitement spécifique), en précisant que c'est provisoire. Elle ne dit plus que chaque prestataire est lié par un accord de traitement.

#### Formulaires et actions de l'administration

- **Formulaires de l'administration** (connexion, mot de passe oublié, nouveau mot de passe, activation d'un compte, invitation d'un administrateur, membres et import, responsables de secteur, créneaux, séries et postes, jalons, pages d'information, invitations et relances, rappel manuel, super-admin) : les erreurs s'affichent à côté du champ concerné et sont annoncées, la saisie est conservée, un double clic n'envoie rien deux fois, une panne de réseau est expliquée avec **Réessayer** au lieu d'un écran figé, et le remplissage automatique convient aux gestionnaires de mots de passe. Supprimer ou désactiver (membre, responsable de secteur, créneau, poste, jalon, page, organisation) demande une confirmation qui dit ce qui va se passer, par exemple combien de bénévoles inscrits seront prévenus ; supprimer une organisation demande de taper son identifiant dans la fenêtre.
- **Actions groupées sur les inscriptions** (retirer de leur créneau, rendre responsable, renvoyer le lien, relancer les invités) : une confirmation récapitule d'abord ce qui va se passer (personnes concernées, emails envoyés, places proposées à la liste d'attente). Un retrait laisse ensuite 10 secondes pour changer d'avis : rien n'est enregistré ni envoyé avant, **Annuler le retrait** remet les lignes en place et **Retirer maintenant** n'attend pas. La sélection part en une seule opération, et rien n'est fait si une des inscriptions n'est plus valide ; « Renvoyer le lien » n'envoie qu'un email par bénévole. Une action qui échoue garde la sélection, dit si quelque chose a pu être appliqué et propose **Réessayer** ; une fois l'action faite, **Voir dans le journal** ouvre le journal de l'événement à la bonne date.
- **Publication** : un événement ne peut plus être publié sans créneau, quel que soit le chemin (formulaire d'édition, bouton Publier, API) ; le message l'explique. La création se fait toujours en brouillon, le choix du statut n'apparaît plus à cette étape.

#### Inscription des bénévoles

- **Formulaire d'inscription** : une erreur garde tout ce qui a été saisi et dit de quoi il s'agit (champ à corriger, créneau plus disponible, connexion interrompue, erreur du serveur), avec **Réessayer** quand c'est utile et l'assurance qu'un second envoi ne crée pas de doublon.
- **Récapitulatif avant de confirmer** : sur la page d'inscription, le récapitulatif reprend les créneaux choisis dans l'ordre avec le jour et les heures (« fin le lendemain » quand un créneau passe minuit), ce qui les sépare (enchaînés, pause, chevauchement signalé avant l'envoi), inscription ferme ou liste d'attente, âge minimum, et la liste exacte des données transmises à l'organisation.
- **Liste d'attente expliquée** : la même explication en cinq points (inscription pas encore confirmée, ordre, email avec 24 heures pour prendre la place, comment accepter, ce qui se passe sans réponse) apparaît dans le récapitulatif avant confirmation, sur la page de succès, dans l'email et sur la page personnelle, qui montre aussi les inscriptions en liste d'attente avec leur position et, quand une place est proposée, le délai et le lien pour la prendre.

#### Navigation et accessibilité

- **Documentation** : les captures d'écran des guides sont refaites sur un événement de démonstration et complétées (tableau de bord, « Où manque-t-il du monde ? », demandes à valider, questions, messages, rapports, membres et activité, page du responsable, sélection des créneaux, page personnelle), avec des textes alternatifs à jour.
- **Pied de page** : le nom, le numéro de version et le lien vers le code source forment un seul lien (« benevol.app v… »), précédé du logo GitHub.
- **Déclaration d'accessibilité** : une page publique `/accessibilite` (lien en pied de page) dit le niveau visé (WCAG 2.2 AA), l'état (partiellement conforme, en auto-évaluation), ce qui est vérifié et comment, ce qui ne l'est pas encore, les limites connues et comment signaler un problème. Les parcours critiques sont désormais analysés automatiquement par axe-core dans les tests de bout en bout.
- **Barre du haut de l'administration sur mobile** : sur un petit écran, les liens sont regroupés sous un bouton **Menu** au lieu de déborder de l'écran ; le menu du compte reste accessible. La page en cours est aussi soulignée, en plus d'être en couleur.
- **Menu du compte** : dans la barre du haut, votre nom ouvre un menu avec **Mon compte** et **Se déconnecter**. Le changement de mot de passe quitte la page Paramètres pour une page **Mon compte** dédiée, avec des libellés et messages d'erreur en français.
- **Filtres sans accents** : les filtres des pages Membres et Inscriptions ignorent les accents : « zoe » trouve Zoé, « francois » trouve François.
- **Accessibilité** : un lien « Aller au contenu », visible dès qu'on le tabule, ouvre chaque page de l'administration, de la documentation et de la page Fonctionnalités et saute la barre du haut. Dans la documentation et les pages légales, les liens sont soulignés, et le thème sombre de la documentation ne déborde plus sur la page d'accueil.

#### Fiabilité et technique

- **Politique de conservation vérifiable** : les durées de conservation ont une source unique ; le nettoyage quotidien les lit, et un test vérifie que le guide administrateur, la politique de confidentialité, la nouvelle page technique `docs/retention.md` et la rotation des sauvegardes disent la même chose. Les journaux techniques (90 jours) sont signalés comme une procédure manuelle sur le serveur.
- **Emails plus fiables** : les emails liés à une action (inscription, notification aux administrateurs et aux responsables, liste d'attente, créneau modifié ou annulé, invitation d'un responsable de secteur, invitation et bienvenue d'un administrateur, mot de passe oublié) passent par une file d'envoi enregistrée en même temps que l'action. L'action n'attend plus l'envoi, un arrêt du serveur au mauvais moment ne peut plus laisser une action faite sans son email, et un email en échec est renvoyé automatiquement.
- **Limitation des tentatives** (connexion, inscription, liens de gestion, mot de passe oublié) : les compteurs sont stockés dans la base de données. Ils ne sont plus remis à zéro à chaque redéploiement et restent justes si l'application tourne sur plusieurs instances.

### Corrigé

#### Navigation et affichage

- **Barre de l'administration** : les libellés (« Tableau de bord »…) ne passent plus sur deux lignes sur une tablette ou en super admin ; la barre resserre ses espacements et le nom de l'organisation se tronque à la place.

#### Inscriptions et liste d'attente

- **Dates vérifiées par l'API** : une date de naissance invalide, inexistante ou future est refusée (elle permettait de contourner l'âge minimum d'un créneau) ; les dates d'événement, de programme et de créneau doivent être des jours réels au format AAAA-MM-JJ, et la fin d'un événement ne peut plus précéder son début, y compris lors d'une modification ; un créneau (seul ou en série) doit tomber pendant son événement, et la date de départ d'une duplication ou d'un modèle doit être un jour réel.
- **Liste d'attente** : si la proposition d'une place libérée échoue au moment d'une annulation (panne ponctuelle), la tâche horaire la rattrape : pour chaque créneau à venir ayant une place libre et des personnes en attente, la place est proposée à la suivante. Auparavant elle pouvait rester libre durablement.
- **Inscription refusée** : une inscription publique refusée (créneau complet entre-temps, chevauchement, doublon) ne laisse plus de fiche membre créée pour une nouvelle adresse email.

#### Événements et créneaux

- **Heures après minuit** : des horaires enregistrés au-delà de 23 h 59 (par exemple 24:00, 25:30 ou 26:00 pour la nuit) s'affichaient tels quels (« 24h–26h »). Ils se lisent maintenant comme une heure d'horloge (« 0h–2h ») partout : sélecteur de créneau de l'administration, recherche, emails, exports et badges.
- **Dernier créneau annulé** : annuler le dernier créneau actif d'un événement publié (ou supprimer son dernier poste) le repasse en brouillon au lieu de laisser une page publique vide ; l'administration le signale et le journal le note.
- **Duplication d'un événement** : les créneaux copiés gardent leur âge minimum, leur liste d'attente et la couleur choisie pour le poste.
- **Création d'événement** : l'API ne peut plus créer un événement directement archivé ; tout statut envoyé à la création est ignoré.

#### Emails, invitations et horaires

- **Fichier calendrier (.ics)** : un point-virgule dans le lieu, la consigne ou le contact d'un créneau est désormais échappé comme le veut le format, au lieu d'être laissé tel quel.
- **Heures des rappels et des emails** : les heures des créneaux étaient traitées comme des heures UTC, ce qui décalait de 1 h (hiver) ou 2 h (été) les rappels « jour J » et l'heure d'expiration affichée dans l'email d'offre de liste d'attente ; même décalage dans les heures du journal de l'événement et de l'export PDF. Elles sont désormais calculées dans le fuseau des événements (`APP_TIME_ZONE`, Europe/Zurich par défaut) ; une valeur invalide empêche l'application de démarrer, avec un message explicite.
- **Lien d'invitation d'une organisation** : cliquer sur **Envoyer l'invitation par email** renouvelle le lien (l'ancien cesse de fonctionner) ; l'écran affiche désormais le nouveau lien au lieu de l'ancien, et la fiche d'une organisation permet de **Renvoyer l'invitation** à un administrateur en attente en montrant le lien généré.

#### Données et exploitation

- **Modifier l'email d'un membre** : une adresse déjà utilisée par un autre membre de l'organisation provoquait une erreur serveur ; le formulaire affiche maintenant le message à côté du champ Email.
- **Adresse avec une double barre oblique** : une adresse comme `benevol.app//events` faisait planter la page dans le navigateur. Elle redirige désormais vers l'adresse propre (`/events`), paramètres conservés.
- **Adresses email** : les majuscules et espaces ne sont plus pris en compte ; `Alice@Exemple.ch` et `alice@exemple.ch` désignent le même bénévole ou le même admin (connexion comprise), au lieu de créer deux fiches, et la base de données refuse deux fiches (bénévoles d'une même organisation, admins, responsables d'un même secteur) dont l'adresse ne diffère que par la casse ou des espaces. Les adresses existantes sont converties en minuscules, sauf les rares doublons qui ne diffèrent que par la casse, laissés tels quels pour un traitement manuel.
- **Statuts en base** : les contraintes sur les valeurs de statut s'appliquent aussi aux lignes existantes (vérifiées au préalable en production), et non plus seulement aux nouvelles.
- **Erreurs serveur** : les réponses d'erreur de la modification d'un événement et de l'import de membres ne contiennent plus de détails techniques.
- **Limites de tentatives partagées par tous** : derrière le Traefik de k3s, toutes les requêtes arrivaient avec l'adresse interne du nœud ; chaque limite était donc un seul compteur pour tous les visiteurs, et un lien d'invitation pouvait répondre « Trop de tentatives » à quelqu'un qui l'ouvrait pour la première fois. Nouveau manifeste `k8s/traefik-config.yaml` (`externalTrafficPolicy: Local`), documenté dans le guide de déploiement.

### Sécurité

#### Journaux et rapports d'erreurs

- **Liens personnels jamais journalisés** : les requêtes qui portent un lien personnel (page personnelle, liste d'attente, responsable, invitation) ne sont plus écrites dans les journaux d'accès du serveur, et les pages n'envoient plus leur adresse complète dans l'en-tête `Referer`. Le lien d'un responsable de secteur est aussi masqué dans les rapports d'erreurs, comme les autres liens personnels.

#### Comptes administrateurs

- **Inviter un organisateur** : l'invitation d'un administrateur avec le rôle Organisateur échouait (erreur serveur) ; elle fonctionne.
- **Sessions admin après un changement de mot de passe** : changer ou réinitialiser son mot de passe déconnecte toutes les autres sessions ouvertes auparavant (autres navigateurs, appareils, ou session volée). La session depuis laquelle le mot de passe est changé reste ouverte.
- **Changement de mot de passe** : la vérification du mot de passe actuel (page « Mon compte », profil du super admin) est limitée à 5 échecs par compte et 20 par adresse IP sur 15 minutes. Une session volée ne peut plus essayer des mots de passe à l'infini.
- **Longueur maximale des mots de passe admin** : un nouveau mot de passe est limité à 72 octets en UTF-8, la limite réellement prise en compte par le chiffrement (bcrypt). Une lettre accentuée occupe 2 octets, un emoji jusqu'à 4. Les mots de passe plus longs déjà définis continuent de fonctionner à la connexion.

#### Liens des bénévoles

- **Lien de gestion après inscription** : il n'est plus affiché sur la page de succès pour une adresse email nouvelle, seulement envoyé par email : n'importe qui pouvait inscrire une autre personne avec une adresse encore inconnue de l'organisation et obtenir son lien. Il reste affiché pour une inscription depuis un lien d'invitation membre.
- **Liens personnels des bénévoles, responsables de secteur et invitations** : ne sont plus lisibles dans une copie de la base. La base ne garde qu'une empreinte (pour reconnaître un lien) et une copie chiffrée avec la clé `TOKEN_ENCRYPTION_KEY` (pour renvoyer le lien par email) ; les liens existants sont chiffrés automatiquement par la tâche de nettoyage quotidienne et restent valables. **La clé est obligatoire en production** : sans elle, le serveur refuse de démarrer (voir [Mise à jour depuis 1.x](docs/deploiement.md#mise-à-jour-depuis-1x)).
- **Désinscription des notifications push** : elle exige le lien personnel du bénévole, comme l'inscription, ne retire que son abonnement et est limitée en fréquence ; une adresse d'abonnement seule ne suffit plus.

---

## [1.15.0] — 2026-09-28

### Ajouté

- **Téléphone obligatoire, par événement** : nouvelle option dans les paramètres de l'événement pour exiger un numéro de téléphone sur le formulaire d'inscription public (désactivée par défaut, reprise lors d'une duplication). Le numéro saisi est enregistré avec l'inscription et affiché en priorité dans la liste des inscriptions, l'export PDF et la page du responsable de secteur, y compris pour un bénévole déjà connu dont la fiche n'est pas modifiée par le formulaire public.
- **Renvoyer le lien de gestion** : action sur la page des inscriptions pour réémettre par email le lien personnel `/my/[token]` d'un ou plusieurs bénévoles qui l'ont perdu ou supprimé par erreur.
- **Badge « Responsable » sur les inscriptions** : affiché sur une ligne quand ce bénévole est déjà responsable du poste de son créneau.
- **Nombre de places sur le planning public visible sur mobile** : le compteur (« 3/5 ») et l'heure de début s'affichent désormais dès qu'une barre de créneau est un peu plus large que le minimum, plutôt que de rester vides sur les tailles courantes sur téléphone.
- **Lien « Soutenir le projet »** dans le pied de page du site benevol.app et de la documentation (jamais sur les pages d'une organisation, de ses bénévoles ou de l'admin).
- **Heures cumulées par membre** (`/admin/members`) : colonne triable indiquant le total du temps sur des créneaux actifs, tous événements confondus. Volontairement absente de l'export PDF pour ne pas exposer un classement entre bénévoles.

### Modifié

- **Page des inscriptions** : les boutons par ligne (rendre responsable, renvoyer le lien, annuler) sont retirés au profit d'une sélection (cases à cocher) suivie d'une action dans la barre d'outils qui apparaît — la même mécanique que les actions groupées, désormais utilisée aussi pour une seule inscription. Le bouton « Annuler » est renommé « Retirer de leur créneau » pour éviter toute ambiguïté avec l'annulation d'une action en cours, et pour ne pas laisser croire à un retrait du rôle de responsable de secteur.

### Corrigé

- **Planning public** : le nombre de places restantes s'affiche dans la barre du créneau, et l'âge minimum d'un créneau sélectionné est rappelé dans la carte « Créneaux sélectionnés ».
- **Emails** : le texte de tous les emails (confirmations, rappels, invitations…) était centré par erreur ; il est désormais aligné à gauche, dans une mise en page un peu plus large.
- **Accessibilité du bouton de rappels push** : le résultat (« Rappels push activés » ou notifications bloquées) est annoncé aux lecteurs d'écran et reçoit le focus quand le bouton disparaît ; contraste du message de succès renforcé ; icônes décoratives masquées aux technologies d'assistance.
- **Inscriptions simultanées** : deux inscriptions envoyées en même temps pour la dernière place ne peuvent plus dépasser la capacité du créneau, un double envoi du formulaire ne crée plus deux inscriptions, et deux désistements simultanés proposent bien deux places à deux personnes différentes de la liste d'attente. Une place proposée à la liste d'attente reste réservée jusqu'à confirmation ou expiration. Les éventuels doublons existants (même personne inscrite deux fois au même créneau) sont annulés à la mise à jour, en gardant la plus ancienne inscription.
- **Âge minimum** : l'âge est désormais vérifié à la date du créneau et non à la date d'inscription ; un bénévole qui atteint l'âge requis entre son inscription et le créneau n'est plus refusé.
- **Super admin sans organisation sélectionnée** : l'espace admin ne bascule plus silencieusement sur la plus ancienne organisation ; il renvoie vers la liste des organisations pour en choisir une. L'en-tête affiche aussi désormais l'organisation réellement sélectionnée (il affichait toujours la plus ancienne).
- **Export PDF** : les heures qui passent minuit s'affichaient en brut au-delà de 23h (« 24h », « 26h ») au lieu de repartir à zéro ; la colonne « Libellé » s'affichait vide quand aucun créneau du jour n'avait de libellé distinct de son poste.
- **Sentry** : filtre le bruit bénin « The destination stream closed early » (abandon client, pas une erreur applicative). <!-- interne -->

### Sécurité

- **Inscription publique avec l'adresse email d'un autre bénévole** : le formulaire ne renvoie plus le lien de gestion d'un bénévole déjà connu (ni en cas d'inscription en double, ni après une nouvelle inscription), et ne modifie plus ses informations enregistrées (nom, téléphone, date de naissance). Le lien part uniquement par email, sauf pour une adresse nouvelle ou une inscription depuis un lien d'invitation membre. Deux inscriptions simultanées d'une même personne à des créneaux qui se chevauchent ne peuvent plus passer toutes les deux.
- **Isolation entre organisations renforcée** : toutes les opérations de l'espace admin sur les données d'une organisation (lectures, modifications, suppressions, créations, y compris pages d'événement, responsables de secteur, échéances et journaux) sont désormais limitées à l'organisation par construction, et non plus seulement par une vérification faite route par route.
- **Sessions admin** : un admin désactivé ou supprimé, ou un admin dont l'organisation est désactivée, perd immédiatement l'accès au lieu de le garder jusqu'à l'expiration de sa session (30 jours) ; un changement de rôle s'applique sans reconnexion.
- **Connexion admin** : après 10 échecs sur un même compte ou 30 depuis une même adresse IP en 15 minutes, les tentatives suivantes sont refusées jusqu'à la fin de la fenêtre.
- **Liens d'activation et de réinitialisation de mot de passe admin** : seule une empreinte (SHA-256) est conservée en base, jamais le lien lui-même ; une copie ou une sauvegarde de la base ne permet plus de prendre le contrôle d'un compte admin. Les liens déjà envoyés restent valables. Renvoyer l'invitation d'un compte en attente génère désormais un nouveau lien (l'ancien cesse de fonctionner).
- **Abonnements push** : s'abonner aux rappels push exige désormais le lien de gestion du bénévole (token d'inscription) au lieu d'une simple adresse email, et l'abonnement est rattaché au bénévole (donc à son organisation). Auparavant, n'importe qui pouvait abonner son navigateur à l'adresse email d'un autre bénévole et recevoir ses rappels, qui contiennent le lien `/my/[token]`. Les abonnements existants sont supprimés ; un navigateur déjà abonné est ré-enregistré automatiquement à la prochaine visite de la page de gestion.

## [1.14.0] — 2026-09-26

### Ajouté

- **Renommer ou supprimer un poste** : le panneau « Gérer les postes » (ex-« Réordonner les postes ») permet, poste par poste, de renommer d'un coup tous ses créneaux (refuse un nom déjà pris par un autre poste, pour ne pas fusionner deux postes par erreur) ou de tous les annuler — même confirmation et notification des bénévoles qu'une suppression de créneau individuelle.
- **Couleur d'un poste** : un point coloré cliquable dans « Gérer les postes » ouvre un choix parmi 16 couleurs prédéfinies (ou « Automatique »), appliqué à la timeline admin et à la page publique.
- **Documentation publique adaptée au mobile, avec un thème sombre** : les pages `/doc` s'affichent correctement sur petit écran (plus de débordement horizontal, zones de clic des liens de navigation agrandies) et proposent un bouton clair/sombre indépendant des préférences système, mémorisé d'une visite à l'autre.
- **Markdown complet dans les communications admin** : le composeur de « Nouveautés produit » et le message de confirmation d'inscription acceptent la syntaxe Markdown complète (titres, gras, italique, listes, citations, code, tableaux, texte barré, listes de tâches, liens automatiques), plus seulement le gras, les liens et les puces.
- **Adresse personnalisée pour « Envoyer un test »** : un champ optionnel permet d'envoyer l'email de test des « Nouveautés produit » à une adresse différente de celle du compte super-admin connecté, sans que cet envoi soit compté dans l'historique des diffusions.
- **Actions groupées sur la liste des inscriptions** : sélection multiple par cases à cocher (avec case d'en-tête pour tout sélectionner) pour annuler plusieurs inscriptions d'un coup ou désigner plusieurs responsables de secteur en une seule action.
- **Nombre de places sur le planning public** : chaque créneau affiche désormais, comme sur la timeline admin, le nombre d'inscrits sur la capacité totale (ex. « 3/5 »), pour faciliter la réservation en petit groupe.

### Corrigé

- **Ordre des postes qui change tout seul** : ajouter ou modifier un créneau d'un poste déjà réordonné pouvait ramener ce poste en tête de la timeline sans action volontaire de l'admin.
- **Duplication d'un événement** : les créneaux déjà supprimés de l'événement source réapparaissaient (rouverts) dans la copie.
- **Noms de postes tronqués** sur la timeline, surtout sur mobile (ex. « Chauffeurs... ») — les noms longs passent maintenant sur deux lignes.
- **Export PDF** : le planning affichait parfois la journée entière (00h–24h) au lieu de la plage réelle des créneaux ; l'ordre des postes dans l'export ne suivait pas toujours l'ordre choisi via « Gérer les postes ».
- **Menu admin sur deux lignes** pour un compte super-admin : les liens « Organisations » et « Communications admin » (ex-« Nouveautés produit ») sont regroupés dans un menu déroulant « Super Admin ».
- **Documentation** (`/doc`) : le pied de page ne reprenait pas le vrai pied de page du site (numéro de version, lien « Espace organisateur »…) ; plusieurs URLs d'exemple montraient l'organisation comme un segment de chemin (`/[org]/[évènement]`) au lieu du sous-domaine réel (`[org].benevol.app/[évènement]`) ; quelques libellés de l'interface décrits dans les guides ne correspondaient plus exactement à l'interface actuelle (inscriptions, créneaux à pourvoir, liste d'attente).
- **Heure de fin d'un nouveau créneau affichée « NaN:NaN »** pendant la saisie de l'heure de début, avant qu'elle ne soit complète ; l'écart par défaut proposé pour l'heure de fin passe de +1h30 à +1h.
- **Un nouveau poste rejoignait le début d'une liste réordonnée manuellement** au lieu de s'ajouter à la fin, dès son premier créneau.

---

## [1.13.0] — 2026-09-25

### Ajouté

- **Pages personnalisées d'événement** : en plus du champ unique « instructions publiques », un événement peut avoir plusieurs pages libres (règlement, FAQ, accès, ce qu'il faut apporter…), rédigées en Markdown par l'organisateur et rendues de façon sécurisée (`marked` + DOMPurify, allowlist explicite de balises/attributs, assainies à l'affichage et non à l'écriture). Gestion admin (créer, modifier, réordonner au clavier, supprimer) ; page publique `/[eventSlug]/[pageSlug]` ; liens listés sous les instructions publiques de l'événement ; modifications tracées dans le journal de l'événement (titre et adresse seulement, jamais le contenu).
- **robots.txt et sitemap.xml** : n'existaient pas auparavant — tout était indexable par défaut, y compris les URLs à jeton (`/my/[token]`, `/waitlist/[token]/confirm`) et les routes `/admin`, `/api/`. `robots.ts` interdit désormais ces routes sur le domaine de production, et interdit tout sur le sous-domaine de préproduction, tout hôte hors domaine de production et en développement. `sitemap.ts` est multi-tenant par sous-domaine : chaque organisation n'a que ses propres événements publiés et leurs pages personnalisées dans son `sitemap.xml`.
- **Responsables de secteur** : un ou plusieurs bénévoles peuvent être désignés responsables d'un poste (ex. « Bar »), avec un lien personnel (sans compte à créer) affichant en lecture seule qui est inscrit sur leur poste — nom, email, téléphone, groupés par créneau. Email de notification à chaque nouvelle inscription sur leur poste. Deux raccourcis pour éviter de ressaisir un nom déjà connu : « Depuis les inscrits » sur la page des responsables, et le bouton « Rendre responsable » directement depuis une ligne de la page des inscriptions. La fiche du bénévole concerné (`/admin/members`) reçoit automatiquement le tag « responsable », retiré quand il ne reste plus responsable d'aucun secteur.
- **Journal de l'événement** : historique complet (créneaux, inscriptions, pages, responsables, paramètres de l'événement, invitations) avec trois modes — **Explorer** (liste filtrable), **Rejouer** (reconstitue l'état d'une entité à un instant donné) et **Récit** (raconte en une phrase une chaîne d'événements liés, ex. une annulation qui déclenche une offre de liste d'attente). Une génération de référence (« baseline ») reconstitue un point de départ pour les créneaux et inscriptions antérieurs à cette fonctionnalité, visuellement distincte d'une action réelle. Aucune donnée personnelle des bénévoles ni contenu de page n'est jamais journalisé.
- **Journal d'activité de l'organisation** (`/admin/settings/activity`) : équivalent du journal d'événement pour les entités qui appartiennent à l'organisation et non à un événement précis — création/modification/désactivation d'un membre, invitation/retrait d'un compte admin. Liste filtrable, avec les mêmes principes de confidentialité (jamais de valeurs, seulement les champs modifiés).
- **Jalons de l'événement** : checklist simple de dates clés (ex. « Fermer les inscriptions », « Envoyer les rappels ») sur la page de l'événement — titre, échéance, coché ou non. Purement informatif, un jalon dépassé et non coché est mis en évidence.
- **Âge minimum sur un poste** : un créneau peut exiger un âge minimum (majorité, permis de conduire…). Affiché en info sur le planning public (ex. « 18+ »), le créneau reste sélectionnable — la date de naissance n'est demandée dans le formulaire d'inscription que si un créneau sélectionné l'exige, et l'inscription est refusée côté serveur si la condition n'est pas remplie.
- **Broadcasts produit aux beta-testeurs** : le super-admin peut rédiger (Markdown, aperçu en direct) et envoyer un email « nouveautés » à tous les comptes admin de toutes les organisations, avec envoi de test et historique des envois. Chaque compte admin peut se désinscrire (lien signé, sans jeton stocké) ; désinscription distincte du fait d'avoir un compte.
- **Documentation publique** (`/doc`, `/doc/admin`, `/doc/benevole`) : les guides administrateur et bénévole sont maintenant des pages publiques sur benevol.app, avec captures d'écran et FAQ, au lieu de fichiers Markdown lisibles seulement sur GitHub — liées depuis le pied de page public et depuis la barre de navigation admin (« Aide »).
- **Copie de sauvegarde hors site (Dropbox)** : `cronjob-backup-offsite.yaml` copie chaque nuit les fichiers déjà chiffrés du dump vers Dropbox via `rclone` (upload seulement, jamais de suppression côté Dropbox pilotée par la rotation locale), avec une rétention de 90 jours côté Dropbox, plus longue que les 30 jours du volume local. Mise en place documentée dans `docs/deploiement.md` (jeton OAuth à créer en local, jamais dans le dépôt).

### Corrigé

- **Build Docker de production cassé** : `.dockerignore` exclut tous les fichiers `.md`, y compris `GUIDE_ADMIN.md` et `GUIDE_BENEVOLE.md` que `next build` lit à la génération statique de `/doc/admin` et `/doc/benevole` (nouveauté ci-dessus) — le build échouait (`ENOENT`) dès le premier déploiement de cette version. Les deux fichiers sont maintenant explicitement réinclus.
- **Horaires des créneaux** : ils sont bornés à `00:00`–`23:59`. Le glisser-déposer du planning administrateur pouvait écrire des heures comme `24:00`–`26:00`, voire négatives (`-2:-15`), sans aucun contrôle ; l'horloge repart désormais à zéro après minuit (`fromMin` ramène au jour), l'API refuse les heures hors plage ou identiques avec un message lisible, et le formulaire n'altère plus en silence une heure invalide. Un créneau de nuit s'écrit avec une fin plus petite que le début (`22:00`–`02:00`, affiché « 22h–02h +1 ») ; les anciennes valeurs restent lisibles (affichées modulo 24) et une requête de correction est documentée dans `docs/deploiement.md`.
- **Planning public** : le graphique de chaque jour occupe toute la largeur de la carte (il était comprimé à environ 300 px les jours qui comptent un long créneau, ce qui chevauchait les heures et coupait les textes) ; mise en page fluide en pourcentage, défilement horizontal sur mobile, texte des barres affiché seulement quand il tient, heures de l'axe qui repartent à zéro après minuit et espacées quand la journée est longue, textes plus lisibles, région de défilement nommée.
- **Conflits d'horaires** : la détection de chevauchement comprend maintenant les créneaux qui passent minuit et les chevauchements entre deux dates (côté bénévole et côté administrateur).
- **Lien d'invitation admin expiré** : la tâche planifiée de nettoyage effaçait le jeton d'invitation dès son expiration (7 jours), avant même que la personne invitée n'ait cliqué dessus ; le lien affichait alors le même message générique « invalide ou déjà utilisé » qu'un lien réellement déjà utilisé, au lieu du message « Ce lien a expiré » prévu pour ce cas. Le nettoyage ne touche plus ce jeton avant expiration ; il continue d'être supprimé avec le compte inactif au bout de 30 jours.
- **Sauvegardes de la base de données** : chaque exécution du backup nocturne échouait silencieusement depuis sa création (début mai 2026) — l'image utilisée n'a jamais fourni la commande `openssl`, et l'ancien script ne détectait pas l'échec du chiffrement caché derrière un tube (`pg_dump | gzip | openssl`) ; 144 jours de fichiers de sauvegarde vides, sans alerte. Le script installe désormais `openssl`, vérifie la taille du dump, et re-déchiffre chaque fichier produit pour confirmer qu'il correspond au dump avant de le conserver ; toute anomalie fait échouer le job au lieu de produire un fichier vide. Le manifeste (`k8s/cronjob-backup.yaml`) est maintenant appliqué à chaque déploiement comme les autres tâches planifiées, ce qui n'était pas le cas. Voir `docs/deploiement.md` : aucune sauvegarde antérieure au 22/09/2026 n'est utilisable.
- **Sentry** : n'est plus actif qu'en production. Le développement local et les tests E2E chargeaient le vrai DSN depuis `.env` et envoyaient leurs erreurs (environnement `development`) dans le projet Sentry de production. Le bruit de l'extension navigateur MetaMask (« Failed to connect to MetaMask », injecté par l'extension elle-même sur chaque page, sans rapport avec l'application) est maintenant filtré, comme les autres extensions déjà exclues (`__firefox__`, DarkReader, `window.ethereum`). <!-- interne -->

### Accessibilité

- Contraste insuffisant corrigé sur plusieurs écrans neufs de cette version (liens de navigation super-admin, texte des commentaires sur le roster public des responsables, texte d'aide du champ « Âge minimum », actions du journal des jalons).
- Focus, sémantique de titres et annonces aux lecteurs d'écran revus sur les nouvelles interfaces (formulaire d'ajout de responsable, listes filtrables des journaux, formulaire du champ âge minimum) — voir le détail dans chaque pull request associée (#186, #189, #192, #194, #195, #200).

---

## [1.12.0] — 2026-09-20

### Ajouté

- **Documentation** : `README.md`, les guides administrateur et bénévole, `FONCTIONNALITES.md`, `CONTRIBUTING.md` et `SECURITY.md` sont remis à jour d'après le code (variables d'environnement, scripts, tâches planifiées, structure, modèle de données). Nouvelles pages dans `docs/` : architecture, configuration, déploiement, rôles et permissions, API. Les captures d'écran du README sont refaites (page d'accueil, timeline sur ordinateur et sur mobile, à partir de l'événement de démonstration du seed).
- **Tests E2E** : isolation de la suppression d'événement entre organisations, titre de la page publique, formulaires de réglages.
- **Titre de la page publique modifiable** : chaque organisation peut définir le titre affiché en haut de sa page publique (et dans l'onglet du navigateur) depuis les paramètres ; « Bénévoles » par défaut. Le nom de l'organisation reste affiché au-dessus. Migration `0007_org_public_title`.
- **Archiver et supprimer un événement** : bouton « Archiver » sur la page de l'événement, et suppression définitive possible uniquement pour un événement archivé. La fenêtre de confirmation affiche un avertissement fort avec le nombre de créneaux, d'inscriptions et d'invitations effacés, propose d'ouvrir l'export PDF avant de supprimer et demande de saisir le titre de l'événement (sans tenir compte des accents ni de la casse). Les bénévoles ne sont pas prévenus. Un bandeau confirme la suppression sur la liste des événements.

### Corrigé

- **Page publique d'une organisation** : les événements terminés ne s'affichent plus comme ouverts avec des places à pourvoir ; les badges de statut suivent `DESIGN.md` (places à pourvoir en vert, complet en bleu) ; la page d'accueil du site n'exécute plus la requête sur tous les événements pour afficher la page de présentation ; le pied de page a un lien « Espace organisateur » vers la connexion.
- **Membres** : le bouton « Importer un fichier » de l'état vide menait à une page inexistante (404) ; il ouvre maintenant la fenêtre d'import.
- **Accessibilité** : les fenêtres « Envoyer le rappel » et « Inviter des membres » ont une vraie sémantique de dialogue (titre lié, Échap, piège de focus, retour du focus, verrou de défilement) via un composant partagé ; le texte gris trop clair (2,5:1) est remplacé sur 22 fichiers ; `DESIGN.md` réserve « Encre Fantôme » au décoratif.
- **Infrastructure** : les sondes Kubernetes de l'application interrogent `/api/health` avec des délais de 3 et 5 s (des échecs par délai apparaissaient pendant les déploiements) ; la sonde Postgres passe par un shell (elle journalisait `FATAL: role "root" does not exist` toutes les 5 s) ; l'image du webhook Gandi se construit de nouveau (Go 1.25) et est validée à chaque pull request. <!-- interne -->
- **Données de démonstration** : les dates du seed correspondent aux jours annoncés (samedi 13 et dimanche 14 juin 2026). <!-- interne -->
- **Réglages de l'organisation** : les formulaires « Nom de l'organisation » et « Identifiant public (slug) » ont désormais des étiquettes, des textes d'aide, des messages de succès et d'erreur annoncés aux lecteurs d'écran, des contrastes conformes et des noms explicites sur les boutons de suppression des anciens identifiants. L'adresse affichée par le formulaire du slug est calculée côté serveur, ce qui supprime une erreur d'hydratation React sur cette page.

### Sécurité

- **Sentry** : `sendDefaultPii` passe à `false` (plus d'adresse IP, de cookies ni d'en-têtes de requête envoyés) sur le navigateur, le serveur et l'edge ; `includeLocalVariables` est désactivé côté serveur (il ouvrait l'inspecteur Node et joignait les valeurs des variables locales aux événements). Les jetons d'accès contenus dans les URLs (`/my/…`, `/waitlist/…/confirm`, `?token=…`) sont masqués dans les événements, transactions, spans et fils d'Ariane avant envoi. La politique de confidentialité cite désormais Sentry (région UE) comme sous-traitant.
- **Route publique supprimée** : `GET /api/public/events/[slug]` n'était appelée nulle part et cherchait un événement par slug sans filtrer par organisation, alors que le slug n'est unique que par organisation.
- **Dépôt** : le binaire compilé du webhook Gandi (83 Mo) n'est plus suivi par git.

### Modifié

- **Node 26** partout : `.nvmrc` (`26.9.0`, la version du cluster), CI, déploiement, README et guide de contribution. Auparavant la CI testait Node 24 alors que la production tournait sous Node 26. L'image Docker installe la CLI Prisma 7.10.0, alignée sur `package-lock.json`.
- **Déploiement** : `SENTRY_DSN` est synchronisé dans le secret Kubernetes (il manquait, donc Sentry ne recevait pas les erreurs serveur) ; le manifeste du webhook Gandi référence le tag de son commit, avec la procédure de mise à jour documentée.
- **`DELETE /api/admin/events/[id]`** supprime désormais l'événement au lieu de l'archiver ; il exige un événement archivé (409 sinon) et le titre en confirmation (400 sinon). L'archivage passe par `PATCH { publicStatus: "archived" }`.

---

## [1.11.3] — 2026-09-20

### Corrigé

- **Sentry côté serveur** : `instrumentation.ts` à la racine était ignoré par Next.js (l'application vit dans `src/app`). Les configurations Sentry serveur et edge ne se chargeaient pas et `onRequestError` n'était pas branché. Le fichier est fusionné dans `src/instrumentation.ts`, les erreurs serveur remontent désormais dans Sentry.
- **Sentry côté client** : les erreurs provoquées par les scripts injectés par les navigateurs iOS (Firefox, Brave : `__firefox__`, `DarkReader`, `window.ethereum`) sont filtrées.

### Sécurité

- **Dépendances** : `go.opentelemetry.io/otel` (gandi-webhook) mis à jour en 1.45.0, ce qui ferme les alertes Dependabot associées. Mise à jour groupée de 28 dépendances npm.
- **Code scanning** : le répertoire `.github/skills/` (outils de développement tiers, 20 alertes CodeQL) n'est plus versionné.

### Modifié

- **CI** : `actions/upload-artifact` 4 → 7.

---

## [1.11.2] — 2026-09-14

### Sécurité

- **Dépendances** : correction de 8 alertes Dependabot — `google.golang.org/grpc` (DoS xDS, gandi-webhook), `mysql2` (fuite d'identifiants via downgrade d'auth, DoS zlib), `deepmerge-ts` (épuisement de pile), `@hono/node-server` (path traversal et bypass serveStatic), `valibot`, `uuid`. Les dépendances transitives figées par Prisma sont désormais forcées via `overrides` dans `package.json`.
- **`nodemailer`** : mise à jour 9 → 10.
- **`baseline-browser-mapping`** : mise à jour des données de compatibilité navigateurs.

### Supprimé

- **Export Excel (`.xlsx`)** : fonctionnalité retirée ; le bouton « Exporter Excel » est supprimé de l'interface admin. L'export PDF reste disponible. L'import de membres via xlsx n'est pas affecté.

---

## [1.11.1] — 2026-09-12

### Corrigé

- **`/admin/settings/admins`** : erreur non gérée quand la réponse serveur arrive vide (proxy/timeout transitoire) — alignement sur le pattern déjà utilisé ailleurs dans le code (`.catch(() => ({}))`).

### Sécurité

- **Dépendances** : `gandi-webhook` — `golang.org/x/crypto` 0.51.0 → 0.52.0, `google.golang.org/grpc` 1.79.3 → 1.83.1 (9 CVE critiques/hautes corrigées) ; `@sentry/nextjs` 10.56.0 → 10.74.0 (`@opentelemetry/core` 2.7.1 → 2.11.0, CVE modérée corrigée).

---

## [1.11.0] — 2026-06-10

### Ajouté

- **Liste d'attente — interface publique** : les créneaux complets avec liste d'attente activée s'affichent en couleur du rôle avec rayures diagonales blanches (distinctif du gris hachuré « Complet ») ; les horaires restent visibles ; un sous-label « Complet · file d'attente » apparaît sous la barre ; un bénévole qui sélectionne ce créneau voit « En attente » avec une coche dans le récap
- **Liste d'attente — récap sidebar** : les créneaux en liste d'attente sélectionnés sont listés avec une note « Complet · liste d'attente si place libérée » dans le style secondaire (cohérent avec les sous-labels existants)
- **Liste d'attente — export PDF** : colonne « File d'attente » conditionnelle dans le tableau Récap par poste (affichée uniquement si au moins un créneau a des personnes en attente)
- **Liste d'attente — promotion admin** : l'annulation d'une inscription depuis l'interface admin (via DELETE ou PATCH `status: cancelled`) déclenche désormais la promotion automatique de la première personne en liste d'attente, comme c'était déjà le cas pour les annulations publiques

### Refactoring

- **`gantt-utils.ts`** : extraction des utilitaires partagés (`toMin`, `toMinEnd`, `fromMin`, `fmt`, `clamp`, `GanttShow`) dans `src/lib/gantt-utils.ts`

### Infrastructure

- **`.understand-anything/`** ajouté à `.gitignore` ; dossier retiré du dépôt

### Documentation

- Incohérence Node.js corrigée (`≥ 22` → `26` dans `CONTRIBUTING.md`)
- `README.md` : structure `lib/` mise à jour (`gantt-utils.ts`, `waitlist.ts`, `AdminDayTimeline`)
- `FONCTIONNALITES.md` : liste d'attente documentée (côté public et admin), notifications `waitlist_*` ajoutées au tableau, compteur de tests supprimé
- `GUIDE_ADMIN.md` : section « Activer la liste d'attente » dans la gestion des créneaux
- `GUIDE_BENEVOLE.md` : FAQ créneau complet explique la liste d'attente et le délai de 24 h

---

## [1.10.0] — 2026-06-09

### Ajouté

- **Page membres — colonnes Prénom / Nom séparées** : les deux colonnes sont triables individuellement (clic sur l'en-tête : croissant → décroissant → reset) ; le tri est annoncé aux lecteurs d'écran via une live region (`aria-live="polite"`)

### Amélioré

- **Export Excel** : le récap par poste est déplacé sur une feuille dédiée « Récap par poste » ; les feuilles de jour ne contiennent plus que le Gantt
- **Export PDF** : restructuré en 3 sections uniformes (Planning / Récap par poste / Liste des bénévoles) sans saut de page forcé entre elles

### Infrastructure

- **Fusion des tables `Member` et `Volunteer`** : source de vérité unique pour le répertoire de l'organisation et les inscriptions — les exports et rappels reflètent désormais directement les modifications de la fiche membre
- **`SENTRY_AUTH_TOKEN` passé via secret Docker** (`--mount=type=secret`) au lieu d'une variable d'environnement — le token ne se retrouve plus dans les couches de l'image
- Node.js mis à jour vers **26** dans les images Docker et la configuration CI

### Ajouté (repris de la période beta.6 → 1.10.0, jamais documenté)

- **Auto-inscription au répertoire de l'organisation** : un bénévole qui s'inscrit à un créneau, sans être déjà dans la liste des membres, y est automatiquement ajouté avec le tag « Bénévole ». Une modification de sa fiche membre met à son tour à jour ses inscriptions (exports, rappels).
- **Modale d'édition d'un membre** sur la page Membres, avec piège de focus, sémantique de dialogue et annonces aux lecteurs d'écran.

---

## [1.0.0-beta.6] — 2026-05-07

### Ajouté

- **Liste d'attente pour créneaux complets** : un créneau peut être ouvert à la liste d'attente une fois complet ; une place libérée est automatiquement proposée à la personne suivante (email, 24h pour confirmer via `/waitlist/[token]/confirm`, sinon la place passe au suivant). Une tâche planifiée expire les offres non confirmées et relance la promotion.
- **Tableau de bord admin** : statistiques globales de l'organisation (événements, taux de remplissage, bénévoles, membres) et barres de remplissage par événement (rouge/orange/jaune/vert).
- **Message de confirmation personnalisable** : un texte en Markdown, avec variables ({{prenom}}, {{créneau}}…), affiché sur la page de succès, sur `/my/[token]` et dans l'email de confirmation.
- **Notifications push navigateur** : un bénévole peut s'abonner (page de succès ou `/my/[token]`) pour recevoir un rappel J-2, J-1 et jour J en plus de l'email.
- **Changement de mot de passe** depuis les réglages admin, sans passer par le lien « mot de passe oublié » (mot de passe actuel requis).
- **Charte du bénévole configurable** : bascule pour mentionner ou non une assurance de l'organisation ; texte mis à jour pour le contexte légal suisse (LPD, code des obligations, LAA).

### Amélioré

- **Mise en page desktop de la page publique** : timeline et barre latérale (infos événement, créneaux sélectionnés, appel à l'action) sur deux colonnes.
- **Page événement admin** : la mention « X manquants » est remplacée par une barre de progression colorée (places pourvues / capacité).
- **Rappels automatiques** : une tâche planifiée horaire envoie les rappels J-2/J-1/jour J, distincts du rappel manuel ponctuel.
- **Emails** : structure HTML complète (carte blanche sur fond gris, texte d'aperçu avant ouverture) sur tous les templates ; tutoiement unifié côté bénévole.
- **Monitoring d'erreurs (Sentry)** ajouté. <!-- interne -->

---

## [1.0.0-beta.5] — 2026-05-01

### Ajouté

- **Charte du bénévole** : texte par défaut éditable dans les paramètres de l'organisation (`/admin/settings/admins`) ; présenté aux bénévoles lors de l'inscription sous forme de modal « Lire la charte » avec case à cocher obligatoire ; le texte peut être personnalisé par organisation ou réinitialisé au texte par défaut
- **Page profil super admin** (`/super-admin/profile`) : modification de l'email et du mot de passe avec vérification du mot de passe courant
- **Email de bienvenue admin** : envoyé automatiquement après l'activation du compte (premier mot de passe défini via le lien d'invitation)
- **Bouton « Tester l'envoi d'email »** sur la page d'invitations : envoie un email de test à l'adresse de son choix pour vérifier la configuration SMTP
- **Page d'accueil publique** (`www.benevol.app`) : landing page avec présentation des fonctionnalités pour les visiteurs sans sous-domaine d'organisation
- **Règles de mot de passe renforcées** : 10 caractères minimum, majuscule, minuscule, chiffre et caractère spécial obligatoires ; indicateur visuel en temps réel sur tous les formulaires de création/modification de mot de passe

### Amélioré

- **Ton des emails bénévoles** : tous les templates sont réécrits avec un ton chaleureux et personnel — salutation `Hello [Prénom] !`, tutoiement, signature `Un grand M E R C I, une grosse bise et à très vite !`
- **Session bénévole depuis l'email** : cliquer sur le lien « Gérer mes inscriptions » d'un email stocke le token en `localStorage` ; si le bénévole navigue ensuite vers la page de l'événement, il est automatiquement reconnu (créneaux en vert, nom affiché) ; le lien « Retour à l'accueil » pointe désormais directement sur la page de l'événement
- **URLs dans les emails** : les liens `/my/[token]` utilisent désormais le sous-domaine de l'organisation (`cdp.benevol.app/my/…`) au lieu de `www.benevol.app/my/…`, dans tous les types de notifications (confirmation, rappels J-2/J-1/JJ, rappel manuel, modification de créneau)
- **Email de notification admin (nouvelle inscription)** : les créneaux incluent maintenant le rôle, le libellé (si différent du rôle), la date et les horaires

### Corrigé

- **`showSchedule` non sauvegardé** lors de la création d'un événement (le champ était absent du schéma Zod de validation côté API)
- **Lien « Gérer → » super admin** redirigait vers `0.0.0.0:3000` au lieu du domaine public (utilisation de `x-forwarded-host` à la place de `req.url`)
- **Page `accept-invite`** redirigée vers le login par le middleware (ajout d'une exception pour les pages admin publiques)

---

## [1.0.0-beta.4] — 2026-05-01

### Ajouté

- **Slug d'organisation modifiable** : le super admin et les admins peuvent changer le slug de leur organisation depuis les paramètres ; les anciens slugs sont archivés dans `OrgSlugHistory` et redirigent automatiquement vers le slug courant ; un avertissement est affiché si des événements publiés risquent d'avoir des liens cassés ; suppression individuelle des anciens slugs possible
- **Contexte d'organisation dans le super-admin** : cliquer sur « Gérer → » depuis la fiche d'une organisation pose un cookie `sa-org-id` ; les routes `/admin/*` adoptent automatiquement cette organisation ; la navbar admin affiche le nom de l'organisation courante
- **Édition inline dans le super-admin** : nom et slug modifiables directement depuis la fiche organisation sans formulaire séparé

### Amélioré

- **URLs super-admin** : les fiches d'organisations utilisent désormais le slug (`/super-admin/organizations/mon-org`) au lieu de l'identifiant interne
- **Formulaire événement** : `endDate` se positionne automatiquement sur `startDate` lors de la première saisie ; la section « Spectacles » ne se déverrouille qu'une fois les deux dates renseignées ; la durée par défaut d'un spectacle est de 90 minutes (`startTime` + 90 min → `endTime` auto-remplie)
- **Timeline — couleurs des rôles personnalisés** : les rôles non reconnus dans la palette standard reçoivent une couleur déterministe calculée par hash du nom (8 teintes disponibles : indigo, cyan, lime, rose, fuchsia, sky, emerald, yellow)
- **Timeline — durée par défaut des créneaux** : passage de 60 à **90 minutes** lors de la création d'un nouveau créneau
- **Timeline publique** : les bandes de spectacles sont à nouveau visibles en fond sur toutes les lignes de rôle

### Corrigé

- **URL publique sur localhost** : `eventPublicUrl` inclut désormais `?org=<slug>` en l'absence de sous-domaine ; le middleware lit ce paramètre comme `x-org-slug` en fallback ; l'API `/api/public/[eventSlug]` lit également `?org=` si le header est absent
- **Timeline — décalage à 0h** : un créneau avec `endTime = "00:00"` (overnight) tirait l'échelle jusqu'à minuit ; corrigé par `toMinEnd(end, start)` qui ajoute 1 440 min quand `end ≤ start`

---

## [1.0.0-beta.3] — 2026-04-30

### Ajouté

- **Architecture multi-tenant SaaS** : chaque organisation dispose d'un espace isolé — événements, membres et admins sont cloisonnés via un client Prisma étendu (`getOrgClient`) qui injecte `organizationId` dans tous les reads
- **URLs incluant le slug d'organisation** : `/{orgSlug}/{eventSlug}` — les anciens chemins `/events/[slug]` ont été supprimés
- **Super admin** (`/super-admin`) : interface dédiée pour créer et gérer les organisations ; rôle `super_admin` protégé au niveau middleware
- **Gestion de l'équipe admin** (`/admin/settings/admins`) : inviter un nouvel admin par email (lien d'activation à durée limitée), retirer un admin, lister les invitations en attente
- **Onboarding par lien sécurisé** : le premier admin d'une organisation crée son mot de passe via un token révocable (valide 7 jours) — aucun mot de passe temporaire transmis en clair
- **Pool de membres** (`/admin/members`) : répertoire de bénévoles connus de l'organisation, indépendant des inscriptions ; champs libres (tags, notes internes), import CSV/TSV, recherche et filtre par tag
- **Invitations tokenisées** (`/admin/events/[id]/invitations`) : envoi batch vers des membres sélectionnés par nom ou tag ; chaque invitation génère une URL qui pré-remplit le formulaire ; vue d'état (inscrit / pas encore répondu) avec relance ciblée
- **Communications automatiques** : rappels J-2, J-1 et Jour J envoyés par cron (`/api/cron/reminders`) ; notification automatique aux bénévoles en cas d'annulation ou de modification d'horaires d'un créneau
- **Rappel manuel** : bouton d'envoi depuis la page de l'événement ; chaque bénévole reçoit un seul email regroupant tous ses créneaux
- **QR code** : téléchargement PNG/SVG du QR code de la page publique depuis la page admin de l'événement
- **20 tests d'isolation cross-tenant** (Vitest) — vérifient qu'aucune route ne divulgue ou ne modifie des données d'une autre organisation <!-- interne -->

### Modifié

- Middleware reécrit pour protéger `/super-admin/*` (rôle requis) en plus de `/admin/*` (authentification) <!-- interne -->
- Lien « Vue publique » affiché uniquement si l'événement est publié
- Migration Prisma unique (squashée) : les 6 migrations précédentes ont été consolidées en une seule migration `init` <!-- interne -->
- Variables d'environnement : `ADMIN_EMAIL` / `ADMIN_PASSWORD` supprimées ; `CRON_SECRET` ajouté <!-- interne -->

---

## [1.0.0-beta.2] — 2026-04-26

### Ajouté

- **Réordonnancement des postes** : panneau glisser-déposer dans la gestion des créneaux pour changer l'ordre des lignes dans les timelines admin et publique ; persisté via le champ `displayOrder` sur les créneaux (API `POST /api/admin/events/[id]/reorder-roles`)
- **Navigation créneaux → inscriptions** : bouton « Voir les inscriptions → » dans le popover de chaque créneau ; la page d'inscriptions s'ouvre pré-filtrée sur le créneau et le rôle correspondants
- **Détection de conflits contextuelle à l'ajout manuel** : le message d'avertissement n'apparaît que si le créneau sélectionné dans le formulaire est déjà pris ou en conflit horaire avec les inscriptions existantes du bénévole identifié par son email

### Amélioré

- **Affichage des places libres** : les barres de la timeline admin affichent désormais `X/Y · Z libre(s)` ; la vue liste montre une sous-ligne colorée (vert = places disponibles, orange = complet)
- **Saisie des horaires** : les champs Début/Fin acceptent une saisie partielle (`9` → `09:00`, `14:3` → `14:30`, `21` → `21:00`)
- **Ordre des rôles** : les deux timelines (admin et publique) respectent le `displayOrder` des créneaux pour l'ordre des lignes de rôle

### Corrigé

- Le champ `displayOrder` est désormais transmis depuis l'API publique jusqu'au composant `DayTimeline`, garantissant que l'ordre admin se reflète côté bénévole

---

## [1.0.0-beta.1] — 2026-04-24

Première version bêta publique. Toutes les fonctionnalités de base sont stables.

### Fonctionnalités

- **Timeline publique** : planning Gantt interactif par jour avec scroll horizontal sur mobile
  - Positionnement pixel-exact avec échelle dynamique (calculée à partir du créneau le plus large)
  - Sélection multi-créneaux, détection de conflits en temps réel, affichage du statut
  - Bandes colorées en fond pour le programme des spectacles
- **Inscription bénévole** : formulaire avec validation, consentement, session persistante via `localStorage`
- **Gestion personnelle** (`/my/[token]`) : consultation et annulation de ses inscriptions
- **Interface admin** : CRUD complet des événements, créneaux et programme des spectacles
  - Publication / dépublication en un clic
  - Pré-sélection automatique du créneau filtré lors d'un ajout manuel
  - Suivi des inscriptions en temps réel
- **Exports** : Excel (`.xlsx`) et PDF avec Gantt + tableaux récapitulatifs
- **Emails** : confirmation bénévole + notification admin optionnelle (SMTP Nodemailer)
- **Auth admin** : NextAuth v5, credentials, session sécurisée
- **CI/CD** : GitHub Actions → build Docker → déploiement Kubernetes automatique <!-- interne -->

### Infrastructure

- Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS v4
- PostgreSQL 16 + Prisma 7 (driver `@prisma/adapter-pg`)
- Node.js 22 requis
- Déploiement Docker Compose et Kubernetes (manifestes inclus)
- Init container pour migrations automatiques au démarrage

### Corrections notables

- Scroll horizontal mobile : passage d'un positionnement en % (qui ne scrollait pas) à des pixels absolus
- Auth derrière reverse proxy : `AUTH_TRUST_HOST` + `AUTH_URL` pour NextAuth v5
- Token Prisma WASM dans l'image Docker standalone <!-- interne -->
- Contrainte unique `editToken` lors d'inscriptions multi-créneaux

---

## [0.1.0] — 2026-04-10

MVP initial : schéma BDD, page publique, interface admin, exports, CI/CD.
