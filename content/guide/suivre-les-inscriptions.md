---
roles: [admin]
group: suivre
order: 10
summary: Le tableau des inscriptions d'un événement : coordonnées, statut, actions groupées, et ajout d'une personne à la main.
related: [presences-le-jour-j, ou-manque-t-il-du-monde, ecrire-aux-benevoles]
legacy: [admin#suivre-les-inscriptions, admin#ajouter-quelqu-un-a-la-main]
aliases: []
updated: 2026-12-16
---

# Suivre les inscriptions

<!-- video: REGISTRATIONS_MANAGEMENT -->

**Événements**, puis l'événement, puis l'onglet **Inscriptions**

Vue tabulaire des inscriptions, en quatre colonnes :

- **Bénévole** : nom, puis sous le nom l'email, le téléphone, les réponses aux questions, les disponibilités, le commentaire et, s'il y a lieu, l'alerte **Charge élevée** ;
- **Créneau** : poste, libellé, jour et horaires ;
- **Source** : **Formulaire** (inscription depuis la page d'inscription) ou **Manuel** (ajout depuis l'administration) ;
- **Statut** : **Liste d'attente** (avec le rang dans la file, par exemple « position 2 »), **Place proposée**, **Demande à traiter** ou **En attente de confirmation par email** (avec l'échéance, par exemple « Jusqu'au mercredi 11 novembre à 11:00 ») ; rien pour une inscription confirmée.

![Page des inscriptions d'un événement : compteurs (actives, liste d'attente, demandes à traiter), recherche et filtres, puis le tableau avec bénévole et coordonnées, créneau et source](/doc-img/admin-registrations.png)

Quand l'événement demande de **confirmer l'adresse email** (option des informations de l'événement, désactivée par défaut), les demandes qui attendent ce clic apparaissent sous **En attente de confirmation par email**, avec leur échéance. Le compteur les compte à part des inscriptions confirmées. Le planning les compte aussi à part, sous les places du créneau. Tant qu'elles attendent, ces places sont tenues comme des places prises, mais elles ne reçoivent ni rappel, ni message ciblé, ni export de présence, ni badge. Vous pouvez les retirer avec **Retirer de leur créneau**, comme une inscription ; vous ne pouvez pas confirmer à la place du bénévole. À l'échéance, les places sont libérées et la liste d'attente est prévenue comme après une annulation.

Au-dessus du tableau, la recherche (nom, email) et les filtres par poste et par créneau. Quand l'événement a des [liens par groupe](partager-le-lien.md#un-lien-par-groupe), un filtre (**Tous les liens de groupe**) montre les inscriptions venues d'un lien (« Lien : … »), ou celles arrivées **Sans lien de groupe**.

Dans un événement organisé par secteurs (voir [Gérer les postes](gerer-les-postes.md#organiser-les-postes-par-secteurs)), le champ **Secteur**, au-dessus des filtres, limite la page aux postes d'un secteur, ou à « Autres postes » pour les postes sans secteur : le tableau, les compteurs, les annulations récentes et le lien **Exporter les présences (CSV)**. Le choix figure dans l'adresse de la page, que vous pouvez transmettre à un autre organisateur. Un secteur limite ce que vous voyez, pas ce que vous pouvez faire. Le bouton **Écrire au secteur Parking** ouvre alors l'[écriture aux bénévoles](ecrire-aux-benevoles.md) sur ce secteur ; un poste ou un créneau choisi dans les filtres reste prioritaire (**Écrire à ce poste**, **Écrire à ce créneau**).

Seules les demandes sur un créneau sur validation ont leurs propres boutons, **Accepter** et **Refuser**, sur la ligne (voir [Inscriptions sur validation](inscriptions-sur-validation.md)). Tout le reste passe par la sélection : cocher une ou plusieurs inscriptions (case d'en-tête pour tout sélectionner d'un coup) fait apparaître une barre d'outils, appliquée à toute la sélection, même une inscription masquée entre-temps par un filtre ou une recherche :

- **Marquer présents** et **Annuler la présence**, **Marquer absents** et **Annuler l'absence**, **Marquer partis avant la fin** et **Annuler le départ** : voir [Présences le jour J](presences-le-jour-j.md).
- **Marquer hors bénévolat** et **Compter comme bénévolat** : voir [Places hors bénévolat](#places-hors-benevolat).
- **Rendre responsable** de leur poste. Avec une seule ligne sélectionnée, une modale s'ouvre pour choisir le poste (si le bénévole a plusieurs inscriptions) et ajuster nom/email avant l'envoi. Avec plusieurs lignes, chaque bénévole est directement rattaché au poste de son propre créneau, sans étape intermédiaire (voir [Responsables de secteur](responsables-de-secteur.md)).
- **Renvoyer le lien** : réenvoie par email le lien personnel de gestion (`/my/[token]`) de chaque bénévole sélectionné, utile s'il l'a perdu ou supprimé par erreur. Le lien renvoyé donne accès à toutes les inscriptions actives du bénévole pour cet événement, pas seulement au créneau de la ligne. Un seul email part par bénévole, même si plusieurs de ses lignes sont cochées ; il apparaît dans « Emails envoyés » et attend son tour si un plafond d'envoi est atteint. Un second clic dans les dix minutes n'en envoie pas un autre.
- **Retirer de leur créneau** : annule chaque inscription confirmée de la sélection ; une inscription en liste d'attente, avec une place proposée ou une demande à traiter reste telle quelle. Chaque personne retirée reçoit un seul email d'annulation, même si plusieurs de ses inscriptions sont retirées, qui liste les créneaux concernés et donne son lien personnel s'il lui reste d'autres créneaux sur l'événement, sinon le lien de la page d'inscription ; une personne sans adresse email ne reçoit rien. Les lignes quittent la liste tout de suite, mais rien n'est enregistré ni envoyé pendant 10 secondes : **Annuler le retrait** les remet en place (aucun email ne part), **Retirer maintenant** n'attend pas. Le compte à rebours s'arrête tant que le curseur ou le focus clavier est sur cette barre. Quitter la page valide le retrait ; confirmer un second retrait pendant l'attente le regroupe avec le premier et relance les 10 secondes.

**Rendre responsable**, **Renvoyer le lien** et **Retirer de leur créneau** demandent d'abord une confirmation qui récapitule ce qui va se passer : personnes concernées, emails envoyés, places proposées à la liste d'attente, et le fait que l'action est journalisée. Une fois l'action faite, le lien **Voir cette action dans le journal** ouvre le [journal de l'événement](journal-de-l-evenement.md) à la date du jour pour la retrouver.

Un badge **Responsable** s'affiche sur une ligne quand ce bénévole est déjà responsable du poste de son créneau.

**Charge élevée** : une ligne l'indique, en toutes lettres, quand ce bénévole cumule plus de 8 h de créneaux dans une journée, ou plus de 6 h d'affilée sans pause d'au moins 30 minutes (une pause plus courte compte comme du temps continu). Un créneau qui passe minuit compte pour le jour où il commence ; le temps d'affilée se suit d'un jour à l'autre. Seules les inscriptions confirmées comptent, pas la liste d'attente. C'est une information, rien n'est bloqué. En ajoutant quelqu'un à la main, le formulaire prévient avant l'ajout si ce créneau le ferait dépasser ces seuils, quand la personne est déjà inscrite (même email). Dans un événement protégé (voir [Protection des pauses et de la charge](#protection-des-pauses-et-de-la-charge-beta)), ces alertes laissent la place aux limites de l'événement : la ligne dit **Limite dépassée**, et le formulaire d'ajout prévient que l'ajout sera refusé.

## Rétablir une inscription annulée

Sous la liste, **Annulations récentes** montre les places et les demandes annulées sur des créneaux qui n'ont pas encore commencé : qui a annulé (la personne ou l'organisation) et quand. **Rétablir** remet l'inscription comme elle était, une place confirmée ou une demande en attente de votre réponse, tant que le créneau n'a pas commencé. Si le créneau est complet ou si ses inscriptions sont fermées, la fenêtre de confirmation le dit (par exemple « Ce créneau est complet : 5 places sur 5 sont prises. Il y aura 6 personnes pour 5 places. ») et le bouton devient **Rétablir quand même** ; le dépassement est noté dans le journal. Si la personne s'est réinscrite sur ce créneau, la ligne le dit à la place du bouton. Les inscriptions d'un créneau annulé n'apparaissent pas ici. La personne reçoit un email avec son lien personnel, et l'action est inscrite au journal de l'événement. Sur un événement qui recueille les disponibilités, rétablir quelqu'un sur des heures où il a indiqué ne pas être disponible demande de cocher **Rétablir quand même : je sais que …** dans la fenêtre de confirmation.

Une liste d'attente quittée ou une place proposée refusée ne se rétablissent pas : ajoutez la personne à la main.

Quand une personne vous répond « ce n'était pas moi » après l'email qui lui confirme une annulation, son lien personnel est entre d'autres mains. Cochez alors **Le lien a été utilisé par quelqu'un d'autre : envoyer un nouveau lien** dans la confirmation : tous ses liens pour l'événement sont remplacés, l'ancien n'ouvre plus rien, et le nouveau part avec l'email. L'email de désistement envoyé à l'organisation contient aussi un lien vers cette liste.

## Échanges de créneaux entre bénévoles (bêta)

Pour une organisation qui participe à la bêta, la carte **Échanges de créneaux** des informations de l'événement propose **Autoriser les demandes d'échange de créneaux**. Deux bénévoles confirmés sur deux créneaux du même poste, ou de deux postes du même secteur si l'événement range ses postes par secteurs (voir [Organiser les postes par secteurs](gerer-les-postes.md#organiser-les-postes-par-secteurs)), peuvent alors échanger leurs créneaux depuis leur page « Mes inscriptions » : l'un publie sa demande, un autre lui propose l'un de ses créneaux, le premier accepte. Chacun garde son inscription et son lien personnel ; seuls les créneaux sont échangés, d'un seul coup, et les deux reçoivent un email « Échange effectué ». Les nouveaux événements prennent la valeur choisie dans les Paramètres ; les événements existants restent sans échanges tant que vous ne l'activez pas.

Un échange respecte les règles d'une inscription (chevauchements, sauf si l'événement les autorise, nombre de créneaux par personne, âge minimum, postes réservés) et le délai d'annulation de l'événement pour chaque créneau cédé ; il se fait au plus tard avant le début du premier des deux créneaux. Un poste attribué par l'organisation uniquement ne s'échange pas.

Si l'un des deux créneaux est sur validation, ou si vous activez **Valider chaque échange**, l'échange attend votre accord : vous recevez un email, et la section **Échanges de créneaux** de cette page le montre sous **À valider**, avec ce que chaque personne cède et reçoit et la date limite. **Valider l'échange** vérifie à nouveau toutes les règles puis l'effectue (sur un événement qui recueille les disponibilités, une personne qui recevrait un créneau où elle a indiqué ne pas être disponible demande de cocher **Valider quand même : je sais que …**) ; **Refuser** le termine, et les deux personnes sont prévenues. Rien ne change dans le planning avant votre validation. Désactiver **Valider chaque échange** ne valide pas les échanges qui attendent déjà : ils restent à valider.

Une demande prend fin d'elle-même, et les personnes sont prévenues, quand l'une des places est annulée, quand un des créneaux est annulé ou change d'horaire, de jour, de lieu, de poste ou de conditions, quand un poste change de secteur ou que son secteur est archivé et que les deux postes ne sont plus dans le même secteur, quand une personne est effacée ou fusionnée, ou quand ses liens personnels sont renouvelés. Désactiver les échanges sur l'événement annule les demandes en cours, après une confirmation qui dit combien ; les échanges déjà effectués restent. Chaque étape est inscrite au journal de l'événement.

## Protection des pauses et de la charge (bêta)

Cette protection et les alertes **Charge élevée** ne concernent pas une activité (voir [Organiser des cours ou des ateliers](organiser-des-cours-ou-des-ateliers.md#ce-qui-n-existe-pas-pour-une-activite)).

Pour une organisation qui participe à la bêta, la carte **Protection des pauses et de la charge** des informations de l'événement fixe des limites que personne ne peut dépasser, ni un bénévole en s'inscrivant, ni un organisateur en ajoutant quelqu'un :

- **Durée maximale sans vraie pause**, et **Durée minimale d'une vraie pause** : un écart plus court ne compte pas comme une pause ;
- **Durée maximale de missions par journée de service**, et **sur tout l'événement** ;
- **Repos minimum entre deux journées de service** ;
- **Attente maximale entre deux missions d'une même journée**, par exemple pour éviter une mission de 14 h à 20 h suivie d'une tâche de nuit à 1 h ;
- **Jours sans mission** : au moins un nombre de journées de service sans aucune mission sur toute période de journées d'affilée, par exemple 1 jour sur 6. Choisissez **Appliquer cette règle** ou **Ne pas appliquer cette règle** : rien n'est choisi à votre place ;
- **Pause repas** : une durée (par exemple 30 min), une à trois **plages** (par exemple de 11 h 30 à 14 h et de 18 h à 21 h) et les **jours concernés** (tous les jours de l'événement, ou certains jours cochés). Là aussi, appliquer ou non est votre choix ;
- **Moins de 18 ans** : des limites plus strictes pour les mineurs (durée sans vraie pause, pause minimale, durée par journée de service, repos entre deux journées), jamais moins strictes que celles de l'événement ;
- **Trajet entre deux lieux** : une marge de 0 à 15 minutes entre deux missions à des lieux différents de l'événement. Le lieu se choisit sur chaque créneau (**Lieu de la mission**) parmi les [lieux des missions](configurer-les-creneaux.md#lieux-des-missions-beta).

Vous choisissez chaque valeur, en heures et minutes. Aucune n'est imposée, et un champ vide ne veut jamais dire « sans limite » : la protection ne s'active qu'une fois tout rempli. **Reprendre les réglages d'avertissement existants** remplit trois champs avec les seuils des alertes **Charge élevée** (6 h sans vraie pause, une pause de 30 min, 8 h par journée) : ce ne sont ni des seuils légaux ni des recommandations, modifiez-les si besoin.

**Repères et suggestions**, à déplier sous ce bouton, propose des valeurs avec leur source, chacune avec son bouton **Utiliser** qui ne remplit que ses champs : 10 h par journée de service (Code du travail français), 11 h de repos entre deux journées (directive européenne 2003/88/CE, Code du travail français, loi suisse sur le travail), une pause de 20 min avant 6 h de missions d'affilée (approximation du Code du travail français ; la loi suisse prévoit 15 min au-delà de 5 h 30, 30 min au-delà de 7 h, 1 h au-delà de 9 h), 1 jour sans mission sur 7 journées de service (approximation du repos hebdomadaire de la directive européenne), une pause repas de 30 min entre 11 h 30 et 14 h et entre 18 h et 21 h, tous les jours, 15 min entre deux lieux (deux suggestions pour l'événementiel, pas des règles du droit du travail), et pour les moins de 18 ans 8 h par journée, une pause de 30 min avant 4 h 30 d'affilée et 12 h de repos (Code du travail français pour les travailleurs mineurs ; 14 h de repos avant 16 ans). Les repères viennent du droit du travail des salariés : rien de tout cela ne s'impose aux bénévoles.

Le **Début de la journée de service** dit à quelle heure une journée commence : avec 8 h, une tâche de nuit à 1 h compte dans la journée de la veille, et l'écart depuis une mission du soir est une attente, pas un repos. Des exemples s'affichent sous le champ, et un résumé en toutes lettres sous les limites. Les heures sont lues dans le fuseau de l'organisation, figé au moment de l'activation.

Les limites portent sur toutes les missions de la personne dans l'événement, tous postes confondus, les demandes sur validation comprises ; deux missions en même temps comptent une fois. Une mission de « standby » (rester disponible sur place) est un poste comme un autre : elle compte comme du travail, jamais comme une pause.

Pour les **jours sans mission**, une journée de service avec la moindre mission compte comme travaillée, une mission de standby ou une tâche de nuit comprise ; une mission de nuit qui passe le début de la journée suivante compte dans les deux. Chaque période complète dans les dates de l'événement est vérifiée, les journées sans aucun créneau comprises. Un événement plus court que la période n'en contient aucune : avec 6 journées de festival, « 1 jour sur 7 » ne vérifierait rien, et « 1 jour sur 6 » demande un jour sans mission à chacun. Le champ de la période le dit, d'après les dates de l'événement. Changer ces dates est refusé, et les dates précédentes sont gardées, si la nouvelle période ferait dépasser cette règle au programme de quelqu'un ; le message dit qui.

Pour la **pause repas**, une plage compte pour une personne dès qu'une de ses missions la touche (une mission qui s'arrête pile au début de la plage ne la touche pas). La plage doit alors lui laisser au moins la durée du repas d'affilée sans mission, avant, entre ou après ses missions. Une mission marquée **Repas sur le pouce possible** (dans la fiche du créneau, ou pour tous les créneaux d'un poste dans « Gérer les postes ») ne retire pas ce temps : le repas se prend pendant la mission, qui compte toujours comme du travail. Une attente entre deux missions qui contient un repas peut dépasser l'attente maximale de la durée du repas, une fois par plage. Une plage ne peut pas passer le début de la journée de service ; une plage après minuit reste dans la journée de service de la veille. Retirer **Repas sur le pouce possible** d'un créneau ou d'un poste est refusé si une personne qui y est inscrite perdait sa pause repas ; le message dit qui.

Pour le **trajet entre deux lieux**, deux missions d'une personne à des lieux différents doivent laisser au moins la marge entre la fin de l'une et le début de l'autre, et elles ne peuvent jamais avoir lieu en même temps (sur un poste cumulable, par exemple) ; avec une marge de 0, seule cette dernière vérification reste. Le trajet d'une mission sans lieu n'est pas vérifié : la carte dit combien de créneaux n'ont pas de lieu, avec un lien vers les lieux. La marge n'est pas du travail : elle ne compte ni dans les heures ni dans le temps d'affilée. Changer le lieu d'un créneau est refusé si une personne inscrite se retrouvait trop juste ; le message dit qui.

Pour les **moins de 18 ans**, l'âge est celui du jour de chaque mission, d'après la date de naissance : une personne qui a 18 ans pendant l'événement passe aux limites de l'événement à partir de ce jour. La date de naissance est alors demandée à l'inscription, et dans le formulaire d'ajout à la main (une date déjà enregistrée n'est jamais remplacée) : sans elle, aucune nouvelle inscription de la personne n'est possible. Les personnes déjà inscrites sans date de naissance sont vérifiées comme majeures ; la carte dit combien il y en a.

**Limites personnelles** : sous les limites, une fois la protection activée, vous pouvez fixer pour une personne inscrite des limites plus strictes que celles de l'événement, sans motif à donner (laissez vide pour garder celle de l'événement), les modifier ou les retirer. La personne peut aussi en demander depuis sa page **Mes inscriptions** : vous les voyez, marquées « Demandées par la personne », et vous ne pouvez pas les assouplir. C'est la plus stricte qui s'applique, toujours au moins aussi stricte que l'événement. Des limites que le programme actuel de la personne dépasse sont refusées, avec le détail. Le journal de l'événement note qu'elles ont changé, sans les valeurs.

**Aperçu** montre, sans rien enregistrer, les programmes actuels qui dépasseraient ces limites. **Activer la protection** les vérifie à nouveau : tant qu'un programme les dépasse, rien n'est activé et la carte liste les personnes concernées, à modifier d'abord. Une fois activée, toute inscription, tout ajout à la main, tout échange de créneaux, toute acceptation d'une demande, tout **Rétablir**, toute place de liste d'attente acceptée et tout changement d'horaire d'un créneau ou d'une série qui dépasserait ces limites est refusé, avec la limite, le jour, les heures et la durée en cause. Il n'y a pas d'**Ajouter quand même**. Une personne de la liste d'attente qui ne pourrait pas accepter la place est passée, la place va à la suivante. Une annulation reste toujours possible : si elle laisse une attente trop longue, la ligne de la personne et le tableau de bord le signalent. Assouplir les limites est toujours possible ; les resserrer demande que tous les programmes les respectent. **Désactiver la protection** garde les valeurs pour plus tard.

La protection ne couvre que les missions de cet événement : celles d'autres événements ne sont pas connues ici.

## Ajouter quelqu'un à la main

**+ Ajouter manuellement** ouvre le formulaire **Inscription manuelle**. En vidéo : [placer un membre sur plusieurs créneaux](/videos/REGISTRATIONS_PLACE_MEMBER).

- **Membre existant** : cherchez par nom ou email une personne déjà dans la liste des membres, vous-même compris, puis **Choisir**. Ses coordonnées sont reprises sans rien retaper, même sans email, et l'inscription est rattachée à sa fiche. **Changer de personne** revient à la recherche.
- Pour une nouvelle personne : prénom et nom (obligatoires), email, téléphone. Si l'email correspond à une personne déjà inscrite à l'événement, ses disponibilités s'affichent sous le champ.
- Puis le créneau (obligatoire). **+ Ajouter un autre créneau** ajoute une ligne « Créneau 2 », « Créneau 3 »… pour placer la même personne sur plusieurs créneaux d'un coup ; **Retirer** enlève une ligne. Une ligne laissée vide est ignorée. Tous les créneaux sont ajoutés ensemble, ou aucun si l'un pose problème.
- Une note facultative (par exemple « Inscrit par téléphone »).
- La case **Hors bénévolat**, pour un salarié, un stagiaire ou une personne en service civique : voir [Places hors bénévolat](#places-hors-benevolat). Elle vaut pour tous les créneaux ajoutés.

- L'inscription est confirmée directement, même sur un créneau sur validation : pas de demande à traiter.
- Les conditions du formulaire public ne s'appliquent pas : téléphone obligatoire, âge minimum, accès réservé.
- Sur un créneau complet ou dont les inscriptions sont fermées, une fenêtre demande de confirmer avant l'ajout, par exemple « Ce créneau est complet : 5 places sur 5 sont prises. Ajouter Emma quand même ? », puis « Il y aura 6 personnes pour 5 places. ». **Ajouter quand même** fait l'ajout ; **Annuler** n'ajoute rien. L'ajout confirmé est noté dans le journal de l'événement, avec l'état du créneau. Si un autre ajout passe entre-temps, la fenêtre revient avec le nouveau compte. Un créneau annulé refuse l'ajout : rouvrez d'abord le créneau. La même confirmation s'applique à **Inscrire maintenant** dans les disponibilités recueillies.
- Pour une personne déjà inscrite à l'événement (membre choisi, ou même email), le formulaire signale qu'elle a déjà un créneau sur la même plage horaire, et si ce créneau lui donnerait une charge élevée ; l'ajout reste possible. Une seconde inscription de la même personne sur le même créneau est refusée, y compris quand la première est en liste d'attente, avec une place proposée ou une demande à traiter.
- Deux créneaux choisis qui se chevauchent sont signalés sous la ligne concernée ; l'ajout reste possible. Un créneau d'un poste cumulable avec un autre créneau n'est jamais signalé ainsi, ni aucun créneau quand l'événement autorise les chevauchements.
- Dans la liste, une personne inscrite à deux créneaux aux mêmes heures porte la mention **Chevauche un autre créneau** sur ses deux lignes, que le chevauchement vienne d'un poste cumulable, d'un événement qui les autorise ou d'un paramètre désactivé depuis.
- Si la personne a déjà atteint la limite de créneaux par personne du poste (en comptant les créneaux ajoutés ensemble), l'ajout est refusé avec la raison et le bouton **Ajouter quand même** ; l'ajout au-delà de la limite est noté dans le journal.
- La personne reçoit un email de confirmation : qui l'a inscrite, ses créneaux, et son lien personnel pour les voir, les modifier ou se désister. L'email part une dizaine de minutes après le dernier ajout pour cette personne : plusieurs créneaux ajoutés à la suite font un seul email, et un créneau retiré entre-temps n'y figure pas. Le formulaire l'annonce sous le bouton avant l'ajout. Aucun email ne part si la personne n'a pas d'adresse, si vous vous inscrivez vous-même, ou si le créneau a déjà commencé (saisie après coup) ; le journal de l'événement note l'envoi ou sa raison. Pour lui renvoyer son lien plus tard, sélectionnez sa ligne puis **Renvoyer le lien**.

Pour donner une place à une personne de la liste d'attente avant celles qui la précèdent (par exemple pour remplacer quelqu'un qui accepte de céder sa place) :

1. La personne quitte d'abord la liste d'attente, depuis sa page **Mes inscriptions** (**Quitter la liste d'attente**) : tant qu'elle y figure, l'ajout à la main sur ce créneau est refusé.
2. Ajoutez-la à la main sur le créneau, puis **Ajouter quand même** : le créneau compte une personne de plus que ses places.
3. Sélectionnez la personne qu'elle remplace, puis **Retirer de leur créneau**. Le créneau revient à ses places : aucune place n'est proposée à la liste d'attente.

Retirer quelqu'un ne propose une place à la liste d'attente que si le créneau repasse sous ses places. Dans l'ordre inverse (retirer d'abord, ajouter ensuite), la place libérée est proposée à la première personne de la file, selon les règles de la [liste d'attente](liste-d-attente.md).

## Places hors bénévolat

Un salarié, un stagiaire ou une personne en service civique tient un créneau à côté des bénévoles ? Marquez sa place **Hors bénévolat** : elle reste prise, mais ses heures ne sont pas comptées comme du bénévolat. Une activité n'a pas cette mention : ses heures ne comptent jamais comme du bénévolat.

- **À l'ajout** : dans le formulaire **Inscription manuelle**, cochez **Hors bénévolat**.
- **Sur une inscription confirmée**, même après l'événement : sélectionnez la ou les lignes, puis **Marquer hors bénévolat**. **Compter comme bénévolat** revient en arrière.

La marque porte sur l'inscription, pas sur la personne : quelqu'un peut être salarié le jeudi et bénévole le samedi.

- **Ce qui ne change pas** : la place compte dans l'effectif du créneau, les présences, les rappels et **Jour J**, où la mention **Hors bénévolat** s'affiche.
- **Ce qui ne la compte plus** : les heures des membres et leur export, les heures et le nombre de bénévoles du résumé de l'événement, le bilan de l'activité bénévole, la valeur estimée, et l'[attestation de bénévolat](gerer-les-membres.md#attestation-de-benevolat).
- **Qui le voit** : les organisateurs, et la personne elle-même sur sa page « Mes inscriptions ». La feuille de présence imprimée et l'export des présences l'indiquent aussi : gardez-les entre organisateurs. Les autres documents imprimés ne le disent pas.

benevol.app ne remplace pas un outil de gestion du personnel : ni contrat, ni temps de travail, ni paie.
