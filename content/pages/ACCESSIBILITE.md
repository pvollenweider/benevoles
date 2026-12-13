# Accessibilité

benevol.app vise le niveau **AA des WCAG 2.2**. Cette page dit ce qui a été vérifié, comment, et ce qui ne l'est pas encore.

Déclaration établie le 5 octobre 2026, mise à jour le 13 décembre 2026, sur la base d'une auto-évaluation à la même date.

## Périmètre

La page d'accueil de benevol.app, la page publique des événements hébergés sur benevol.app et leur formulaire d'inscription, la page **Mes inscriptions** des bénévoles et celle des responsables de secteur, l'espace des organisateurs, et les pages de documentation. Le contenu écrit par les organisateurs et les services externes (carte OpenStreetMap) n'en font pas partie.

Technologies utilisées : HTML, CSS, JavaScript, WAI-ARIA.

## État de conformité

**Partiellement conforme, en auto-évaluation.** La conformité n'a pas été évaluée critère par critère, et aucun audit indépendant n'a été réalisé : nous ne prétendons donc pas à une conformité complète.

## Ce qui est vérifié, et comment

- **Tests automatiques** : l'outil axe-core (règles WCAG 2.0 à 2.2, niveaux A et AA) analyse la page d'accueil de benevol.app, réponses de la foire aux questions dépliées comprises, les pages de contenu (présentation des fonctionnalités, index de la documentation, guide du bénévole, cette page, politique de confidentialité), la page d'un événement et son formulaire d'inscription, la page **Mes inscriptions** des bénévoles (demande de confirmation d'une annulation ouverte comprise), la connexion à l'administration, la liste des événements, la page d'un événement dans l'administration et ses pages Créneaux, « Où manque-t-il du monde ? », Inscriptions, Invitations, Messages, Vérification et publication, Jour J, Partage, Informations et Questions, le tableau de bord, les membres, les paramètres de l'équipe, les documents d'un événement et l'espace de l'opérateur. Ils tournent sur Chromium en affichage ordinateur ; cette page, l'index et quelques pages de la documentation, la bibliothèque vidéo, une page vidéo, les pages légales et d'autres pages de contenu sont aussi analysés en thème sombre, à 320 pixels de large. Chaque modification du code est testée ainsi, et le test échoue si l'outil signale un défaut grave ou critique. Ils ne voient qu'une partie des problèmes possibles.
- **Rôles, noms et états** : pour le choix des créneaux sur la page d'un événement, le menu du compte de l'administration, le choix entre frise et liste des créneaux, et l'ajout manuel d'une inscription avec son message d'erreur, les tests automatiques vérifient aussi ce qui est transmis aux technologies d'assistance : le rôle et le nom de chaque élément, et ses états (sélectionné, ouvert, en erreur, désactivé). Un **lecteur d'écran virtuel** (une simulation, ni VoiceOver ni NVDA) vérifie en plus les phrases annoncées sur quelques parcours : le résultat d'un enregistrement, une erreur de champ, le nombre d'inscriptions après un filtre et un lien lu hors contexte. C'est une vérification du code, pas un essai avec un lecteur d'écran.
- **Toucher sur téléphone** : le menu du compte de l'administration (ouvrir le menu, « Mon compte », « Se déconnecter », refermer en touchant ailleurs), le choix d'un créneau sur la page d'un événement l'annulation d'un créneau sur la page **Mes inscriptions** et la suppression d'un créneau dans l'administration, depuis la frise et depuis la liste, sont aussi testés automatiquement au toucher, avec le moteur de Safari et l'affichage d'un iPhone simulé ; ce n'est pas un essai sur un vrai téléphone ni avec VoiceOver.
- **Revue de chaque changement d'interface** : chaque modification des écrans passe par une revue d'accessibilité dédiée (structure, noms accessibles, clavier, focus, annonces, contraste, libellés) ; ses remarques bloquantes sont corrigées avant publication.
- **Clavier** : les parcours ci-dessous sont conçus pour être utilisés au clavier seul, avec un lien d'évitement (« Aller au contenu ») sur la page d'un événement, les documents légaux, les pages de la documentation et celles de l'administration, et un focus visible. Dans le planning d'un événement, chaque jour est un seul arrêt de Tab : les flèches passent d'un créneau à l'autre, y compris ceux qui ne peuvent pas être choisis, et chacun dit pourquoi. Une vérification manuelle complète et datée de ces parcours reste à faire.

Parcours concernés : découvrir un événement ; choisir ses créneaux ; remplir et envoyer l'inscription ; ouvrir sa page **Mes inscriptions**, annuler un créneau, quitter une liste d'attente ou retirer une demande ; accepter une place de liste d'attente ; se connecter à l'administration ; créer un événement, ajouter des créneaux, suivre les inscriptions, pointer les arrivées le jour J et écrire aux bénévoles.

## Pas encore vérifié

- Aucun essai complet avec un lecteur d'écran (NVDA, JAWS, VoiceOver) n'a encore été mené sur ces parcours.
- Aucun audit n'a été réalisé par un organisme indépendant.
- Certains écrans ne sont pas encore analysés automatiquement : la page du responsable de secteur, la confirmation d'une inscription et l'acceptation d'une place de liste d'attente (seul leur message « Réessaie dans une heure », affiché quand trop de liens ont été ouverts depuis le même réseau, l'est, comme celui de la page « Je ne peux pas »), et les conditions d'utilisation ; dans l'administration, les journaux, les paramètres des emails, les modèles de messages, les pages des disponibilités datées et des affectations en brouillon (en bêta) et une partie des fenêtres qui s'ouvrent par-dessus la page.
- Le formulaire d'inscription, surtout utilisé sur téléphone, n'est analysé qu'en affichage ordinateur.

## Limites connues

- Le **planning** d'une journée s'affiche par défaut en **frise** dès qu'un écran assez large peut la montrer, même si la journée est longue : sur un téléphone tenu droit, c'est la **liste** quand la frise n'y serait pas lisible, et sur un écran plus large (téléphone tourné, tablette, ordinateur zoomé) la frise peut demander de **faire défiler latéralement** pour voir toutes les plages. Une saison de permanences de 28 jours ou plus s'affiche toujours en **liste**, quel que soit l'écran. L'organisation peut choisir pour son événement « Automatique », « Frise » ou « Liste » ; le défaut « Frise » impose la frise sur tous les écrans, y compris sur un téléphone, où il faut parfois la faire défiler sur le côté, une limite connue. Le choix « Frise » ou « Liste », au-dessus du planning, est mémorisé sur l'appareil et l'emporte sur ces défauts.
- Le **planning**, les **feuilles** et les **badges** à imprimer sont des pages HTML, analysées par les tests automatiques comme le reste du site : ce sont elles, ouvertes dans le navigateur, la version accessible de ces documents. Un PDF enregistré depuis le navigateur n'est balisé pour les lecteurs d'écran que si le navigateur le fait. Les présences s'exportent aussi en CSV.
- Sur une **frise** très resserrée, une barre trop étroite n'affiche que son heure de début, alors que son nom pour les lecteurs d'écran et la commande vocale dit toute la plage horaire (« 07h–09h ») : dire l'heure de début suffit à l'atteindre à la voix.
- Sur la page **Mes inscriptions**, la partie **Échanger un créneau** ne se met pas à jour toute seule quand l'autre personne répond ou que l'organisation valide : il faut recharger la page. Chaque action dit son résultat, et l'email reçu le confirme.
- Sur un **navigateur trop ancien** (par exemple un iPhone qui ne reçoit plus de mises à jour), les formulaires et le choix des créneaux ne fonctionnent pas. Sur la demande d'un espace et sur la page d'inscription d'un événement, un message l'indique et propose d'utiliser un autre appareil.
- Avec la **traduction automatique du navigateur**, les pages restent utilisables, mais un texte qui change pendant l'utilisation peut rester dans son état précédent jusqu'à ce que le navigateur le traduise de nouveau ; recharger la page le remet à jour.
- Avec un **thème de contraste élevé** (couleurs imposées par le système), les boutons principaux de l'inscription, comme **Continuer** et **Confirmer mon inscription**, s'affichent sans cadre : ils restent utilisables et gardent leur contour au clavier, mais se distinguent moins du texte qui les entoure.
- Après l'envoi de l'inscription, un **lecteur d'écran** n'annonce à l'arrivée que le nom du site : il faut lire la page pour entendre « Demande d'inscription reçue ». L'inscription est bien enregistrée.
- Sur la **frise**, le nom d'un poste trop long est coupé après deux lignes dans la colonne de gauche ; la vue **Liste** l'affiche en entier.
- Le lien **Voir sur la carte** ouvre OpenStreetMap, un service externe dont nous ne maîtrisons pas l'accessibilité.
- Le contenu écrit par les organisateurs (messages, pages d'information, consignes) dépend de leur rédaction.
- Dans le **profil du super administrateur** et dans le réglage du **taux horaire** de l'organisation, un message d'erreur de champ peut encore être annoncé deux fois par un lecteur d'écran.
- L'**inscription affichée sur le site d'une association** dépend aussi de ce site : le code fourni donne au cadre un titre (« Inscription bénévoles – » suivi du nom de l'événement), que l'association peut modifier ou retirer. Sans l'ajustement automatique de la hauteur, la page défile à l'intérieur d'un cadre lui-même placé dans une page qui défile. Les rappels par notification ne sont pas proposés dans ce cadre : ils restent disponibles depuis la page **Mes inscriptions**.
- Les **vidéos** de la documentation sont narrées, sous-titrées et accompagnées d'une transcription, mais n'ont pas de description audio séparée : la narration explique ce qui est fait à l'écran, sans garantie qu'elle décrive chaque information purement visuelle (couleur, position, état affiché sans être nommé). Le texte de chaque fiche décrit les mêmes étapes.

## Signaler un problème

Si un élément vous empêche de vous inscrire ou de gérer un événement, écrivez à [contact@benevol.app](mailto:contact@benevol.app) en indiquant la page et ce qui bloque. Nous vous répondons et, si besoin, trouvons une autre façon de vous donner l'information. Si notre réponse ne vous satisfait pas, vous pouvez nous relancer à la même adresse ; il n'existe pas de procédure de recours propre à ce service.
