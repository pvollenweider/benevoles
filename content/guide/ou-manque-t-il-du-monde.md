---
roles: [admin]
group: suivre
order: 20
summary: Voir en une page les créneaux et les postes qui manquent de monde, puis proposer ces créneaux à des membres choisis.
related: [suivre-les-inscriptions, inviter-des-membres, ecrire-aux-benevoles]
legacy: [admin#ou-manque-t-il-du-monde, admin#chercher-des-benevoles]
aliases: []
---

# Où manque-t-il du monde ?

> « Pour notre tournoi, on a besoin de parents à la buvette, à l'accueil et au montage. Le plus compliqué, c'est de savoir quels postes restent à compléter. »
>
> Julien, responsable d'un club sportif

<!-- video: STAFFING_GAPS -->

**Événements**, puis l'événement, puis, dans la section **Où manque-t-il du monde ?**, **Voir les créneaux à compléter** (ou **Voir le détail des créneaux** quand tout est complet)

En haut de la page principale de l'événement (**Événements**, puis l'événement), la section **Où manque-t-il du monde ?** résume l'état en quelques phrases (« Il manque encore 12 personnes sur 20 places (7 créneaux). », suivie de « 2 créneaux sont sous leur minimum. » et du nombre de personnes en liste d'attente s'il y en a) et mène à la vue détaillée.

La question que se pose l'organisateur avant l'événement, en une page, du plus urgent au moins urgent :

![Page « Où manque-t-il du monde ? » d'un événement : vue d'ensemble des places pourvues, puis les créneaux à compléter du plus dégarni au plus proche du complet](/doc-img/admin-staffing.png)

- **Postes sans personne** : aucun inscrit sur aucun créneau du poste ;
- **Créneaux à compléter** : chaque créneau avec des places libres, du plus dégarni au plus proche du complet, avec le nombre de personnes qui manquent (les créneaux fermés aux inscriptions ne sont pas comptés). Quand des créneaux ont un minimum de personnes (voir [Minimum de personnes](configurer-les-creneaux.md#minimum-de-personnes)), ceux qui ne l'ont pas encore passent d'abord, avec la mention **sous le minimum** ; ceux qui l'ont atteint (**minimum atteint**) viennent ensuite. Un créneau sans minimum a besoin de toutes ses places : il reste parmi les premiers, trié par personnes manquantes ;
- **Personnes en liste d'attente** : créneaux complets où des bénévoles attendent une place, à qui proposer une place de plus ou un autre créneau ;
- **Postes sans responsable de secteur** (facultatif si vous n'utilisez pas les responsables) ;
- **Créneaux complets**, pour mémoire.

Chaque ligne mène là où on agit : les inscriptions filtrées sur le créneau, les créneaux du poste, ou les responsables de secteur.

Dans un événement organisé par secteurs, le champ **Secteur** en haut de la page la limite aux postes d'un secteur, ou à « Autres postes » : la vue d'ensemble et chaque liste ne comptent alors que ces postes. Le choix figure dans l'adresse de la page.

## Chercher des bénévoles

Depuis cette page, **Chercher des bénévoles** sur la ligne d'un créneau, ou **Chercher des bénévoles pour plusieurs créneaux** sous la liste.

Après un désistement qui laisse une place vide sans personne sur la liste d'attente, l'email envoyé aux organisateurs contient **Trouver un remplaçant** : il ouvre cette page avec le créneau déjà choisi. Plusieurs désistements du même événement à quelques minutes d'intervalle arrivent dans un seul email, qui les liste avec un lien par créneau à compléter ; il part environ cinq minutes après le dernier.

Sous chaque créneau à compléter, **Chercher des bénévoles** ouvre une page pour proposer ce créneau à des membres choisis (pour un poste [attribué par l'organisation uniquement](gerer-les-postes.md), le lien est **Ajouter à la main depuis les inscriptions** et mène aux inscriptions de ce créneau : ce poste n'est jamais proposé aux membres) ; **Chercher des bénévoles pour plusieurs créneaux**, sous la liste, permet d'en proposer plusieurs à la fois. Sur cette page :

1. Cochez les créneaux à proposer, parmi ceux qui manquent de monde (places libres indiquées, et « sous le minimum » ou « minimum atteint » pour un créneau qui a un minimum ; l'email aux membres n'en parle pas).
2. La liste des membres apparaît, par ordre alphabétique, sans classement ni score. Pour chaque membre, les raisons de sa présence sont écrites : ses étiquettes, sa disponibilité générale (indicative : elle ne confirme rien pour ces créneaux) et si elle correspond aux horaires choisis, s'il est déjà inscrit à l'événement, s'il est déjà invité ou s'il recevra une invitation. Si la personne a répondu **Je ne peux pas** pour un des créneaux choisis, la raison **A répondu non le …** apparaît, avec la date de sa réponse. Filtrez par **Étiquette** ou cherchez un nom si besoin.
3. Un membre dont une inscription chevauche un créneau choisi, même de quelques minutes, est affiché avec la mention **Chevauchement** et la durée en commun : ce créneau ne lui est pas proposé. Ce n'est pas le cas si l'un des deux postes est cumulable avec un autre créneau, ou si l'événement autorise les chevauchements : le créneau lui est alors proposé. S'il n'a plus rien à recevoir, sa case n'est pas cochable. De même, un membre qui a indiqué une absence, ou dont l'absence a été enregistrée sur sa page d'activité (voir [Enregistrer l'absence d'un membre](gerer-les-membres.md#enregistrer-l-absence-d-un-membre)), est affiché avec la mention **Absent** et les dates : les créneaux de cette période ne lui sont pas proposés, et s'il est absent pour tous les créneaux choisis, sa case n'est pas cochable. Vous pouvez toujours l'inscrire vous-même à un créneau.
4. Personne n'est coché d'avance : cochez vous-même chaque personne, ou **Tout cocher** pour prendre d'un coup toutes les personnes que le filtre affiche et qui peuvent vraiment recevoir l'email, dans la limite de 200 destinataires par envoi. La case **Inscrits aujourd'hui** restreint la liste aux personnes qui ont déjà un créneau aujourd'hui dans le fuseau de l'organisation : un créneau de nuit commencé la veille compte, un créneau qui finit à minuit pile non. Les membres inactifs, sans email, déjà inscrits sur tous les créneaux choisis, sans l'étiquette d'un poste réservé, ou dont la date de naissance connue est sous l'âge minimum du créneau ne sont pas listés ; une phrase dit combien ont été laissés de côté et pourquoi. Les membres qui ont répondu « pas disponible » à leur invitation sont aussi laissés de côté, sauf si vous cochez **Afficher aussi les membres qui ont répondu « pas disponible »**.
5. Ajoutez si vous le souhaitez un mot pour accompagner l'email, et cochez **Envoyer aussi une notification sur le téléphone** pour prévenir les appareils abonnés des destinataires, en plus de l'email. Puis **Voir l'aperçu et envoyer** : l'aperçu montre l'email reçu par la première personne, rappelle le nombre de destinataires et, si la notification est cochée, le nombre d'appareils abonnés avant l'envoi. La notification expire avec le dernier créneau proposé, pas trois jours après.

Une réponse **Je ne peux pas** porte sur un seul créneau : elle ne retire pas la personne de la liste et ne décoche rien à votre place. Vous pouvez donc lui proposer un autre créneau, ou choisir de lui redemander celui-ci : la case reste cochable, et la raison vous dit ce qu'elle a déjà répondu. En vidéo : [chercher du monde après un imprévu](/videos/LAST_MINUTE_CHANGES).

![Liste « Chercher des bénévoles » : les filtres « Inscrits aujourd'hui », étiquette et recherche, le bouton « Tout cocher », chaque membre avec sa case décochée et ses raisons, dont Léa Morand avec « A répondu non le 6 novembre 2026 », et la case « Envoyer aussi une notification sur le téléphone »](/doc-img/admin-staffing-search.png)

Chaque personne reçoit un seul email avec les créneaux qu'elle peut prendre (date, horaires, places libres), un lien **Je prends ce créneau** sous chacun (la page d'inscription s'ouvre avec ce créneau proposé ; premier arrivé, premier servi, avec les règles habituelles de l'inscription), un lien **Je ne peux pas** sous chacun, et son lien pour s'inscrire : son lien d'invitation si elle est déjà invitée ; une invitation est créée pour les membres pas encore invités (elle apparaît ensuite dans les invitations de l'événement) ; un membre déjà inscrit sans invitation reçoit le lien de l'événement et celui de ses inscriptions. Personne ne voit les autres destinataires.

**Je ne peux pas** ouvre une page qui nomme le créneau et demande une seule confirmation : ouvrir le lien ne répond jamais à la place de la personne, un aperçu de l'email dans la messagerie non plus. La réponse est enregistrée pour ce créneau et pour lui seul, avec sa date, et apparaît ensuite dans la liste **Chercher des bénévoles** sous la forme **A répondu non le …**. Elle ne dit rien des autres créneaux de l'événement, ni de la réponse **Je ne suis pas disponible pour cet événement** (voir [Inviter des membres](inviter-des-membres.md#pas-disponible)), qui reste séparée. Si la personne prend finalement le créneau, sa réponse est retirée : il n'y a pas d'autre bouton pour l'annuler. Un créneau annulé, complet, passé, supprimé ou déjà pris par la personne affiche une page claire, sans erreur.

![Page « Je ne peux pas » : le poste Montage, l'événement, « samedi 14 novembre, de 7h à 9h », une phrase qui dit que l'organisation le verra pour ce créneau seulement, et le bouton « Confirmer que je ne peux pas »](/doc-img/public-shift-decline.png)

L'envoi passe par la file d'envoi, compte dans la même limite horaire que [Écrire aux bénévoles](ecrire-aux-benevoles.md), et figure dans les **Messages envoyés** et les **Envois groupés** de l'événement. Les inscriptions doivent être ouvertes : sinon l'envoi est refusé.

Depuis la page [Jour J](presences-le-jour-j.md#ajouter-un-besoin), **Ajouter un besoin** ouvre cette même liste pour le créneau qui vient d'être créé, avec **Inscrits aujourd'hui** coché d'avance et la notification cochée d'avance : c'est le chemin le plus court quand un besoin apparaît pendant l'événement.

## Appeler les remplaçants

Des bénévoles déjà inscrits acceptent d'être sollicités quand une place se libère. Vous leur écrivez en une fois, pour un créneau.

Pour l'activer, ouvrez l'onglet **Paramètres** de l'événement, page **Informations**, et cochez **Appels aux remplaçants**. C'est décoché au départ, et masqué pour une activité (voir [Organiser des cours ou des ateliers](organiser-des-cours-ou-des-ateliers.md#ce-qui-n-existe-pas-pour-une-activite)). Les bénévoles inscrits à l'événement trouvent alors la case **Je peux dépanner** sur leur page [Mes inscriptions](ma-page-personnelle.md#depanner-l-equipe). Elle n'est jamais cochée d'avance.

Quand un créneau d'un événement publié manque de monde, **Chercher des bénévoles** commence par **Appeler les remplaçants** :

1. Choisissez le **Créneau à compléter**. Depuis l'email de désistement, il est déjà choisi.
2. Lisez qui recevra l'appel, et qui ne le recevra pas et pourquoi : par exemple une absence, un autre créneau au même moment, un âge minimum, un poste réservé, une limite de créneaux ou de charge, un téléphone manquant, ou la réponse **Je ne peux pas** pour ce créneau. Vous ne cochez personne une par une.
3. Ajoutez un mot si vous le souhaitez, puis **Voir l'aperçu de l'appel** et **Envoyer l'appel**.

Chaque personne reçoit un email avec un lien pour elle seule. La première qui répond prend la place ; sur un créneau **Sur validation**, elle fait une demande que vous acceptez ou refusez. S'il reste plusieurs places, plusieurs personnes peuvent répondre. Quand il n'y en a plus, la page du lien le dit. Le lien sert jusqu'au début du créneau.

Aucun appel ne part si quelqu'un est sur la liste d'attente du créneau : la place lui revient d'abord. L'appel fonctionne même quand les inscriptions sont fermées. Il compte dans la même limite horaire que [Écrire aux bénévoles](ecrire-aux-benevoles.md) et figure dans les **Messages envoyés**. Si vous rappelez pour le même créneau, la page vous dit quand le dernier appel est parti.

Personne n'est obligé de répondre : si l'appel reste sans réponse, c'est à vous de trouver quelqu'un.

## Partager un créneau dans un groupe de discussion

Quand une place se libère la veille ou le jour même, le plus court chemin est souvent le groupe de discussion de l'association ou sa page. Sur chaque créneau à compléter, **Partager ce créneau**, à côté de **Chercher des bénévoles**, ouvre un panneau avec un lien public vers ce seul créneau. Un poste attribué par l'organisation uniquement n'a pas ce bouton : il garde **Ajouter à la main depuis les inscriptions**.

Le lien est créé au premier clic, puis reste le même : on peut le recopier ou réimprimer son QR code sans qu'il change. Le panneau affiche le lien et :

- **Copier le lien** le copie, par exemple pour le coller dans le groupe de discussion ou sur la page de l'association. « Lien copié. » s'affiche sous les boutons ; si le navigateur refuse la copie, le lien est sélectionné.
- **Partager** ouvre le partage de votre téléphone ou de votre navigateur, quand celui-ci sait le faire.
- **QR code PNG** télécharge le QR code de ce lien, à imprimer ou à montrer sur place.
- **Accepter une inscription même si les inscriptions de l'événement sont fermées**, avec la phrase « Valable pour ce créneau seulement, tant qu'il reste une place et qu'il n'a pas commencé. » : l'option est enregistrée dès que vous la cochez ou la décochez. Sans elle, les dates d'inscription de l'événement s'appliquent comme d'habitude. Avec elle, une personne peut encore s'inscrire sur ce créneau après la fermeture des inscriptions, mais jamais avant leur ouverture ni sur un événement non publié.
- **N inscriptions par ce lien** compte les inscriptions arrivées par ce lien, pour voir s'il a servi.

La personne qui ouvre le lien voit l'événement réduit à ce créneau, avec une phrase qui dit que l'organisation a besoin de monde, puis les places restantes et le formulaire habituel. Les autres règles ne changent pas : postes réservés, âge minimum, réponses demandées et validation éventuelle s'appliquent comme sur la page de l'événement. Dès que le créneau est complet ou qu'il a commencé, la page affiche de nouveau tout l'événement avec la phrase « Ce créneau est complet ou déjà commencé. Voici les autres créneaux de l'événement. » : le lien ne mène jamais à une liste d'attente. Un lien supprimé, un code erroné ou le lien d'un autre événement ouvrent la page normale de l'événement, sans message.

La création du lien et chaque changement de l'option figurent dans le [journal de l'événement](journal-de-l-evenement.md).

## Questions fréquentes

### Un poste critique risque d'être en sous-effectif (sécurité, premiers secours…) : comment je le surveille ?

La page **Où manque-t-il du monde ?** de l'événement (lien depuis sa page principale) liste tous les créneaux encore ouverts avec des places libres, tous postes confondus, du plus dégarni au plus proche du complet, et les postes où personne n'est inscrit : pas besoin d'éplucher le planning entier la veille pour repérer ce qui manque. Donnez aussi à ces créneaux un minimum de personnes (par exemple 2 secouristes sur 3 places) : ceux qui ne l'ont pas atteint passent en tête de la liste, marqués **sous le minimum**.
