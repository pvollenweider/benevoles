---
roles: [admin]
group: organisation
order: 40
summary: Nom, adresse, logo, titre public, « bénévole » ou « membre », type d'événement, fuseau horaire et taux horaire du bénévolat.
related: [convention-des-benevoles, equipe-d-organisation, premiers-pas]
legacy: [admin#nom-et-adresse-de-l-organisation, admin#logo-de-l-organisation, admin#titre-de-la-page-publique, admin#fuseau-horaire]
aliases: []
---

# Personnaliser l'organisation

<!-- video: ORG_PUBLIC_IDENTITY -->

Ces paramètres sont sur la page **Paramètres** et réservés aux propriétaires.

## Nom et adresse de l'organisation

Sections **Nom de l'organisation** et **Adresse de votre espace** :

![Section « Adresse de votre espace » : le champ « Identifiant » et le bouton « Modifier », l'adresse complète affichée sous le champ, la règle des 2 à 40 caractères, puis « Anciens identifiants (redirigent vers l'actuel) » avec l'ancien identifiant et son bouton « Supprimer »](/doc-img/admin-organisation-settings.png)

- **Nom de l'organisation** : 2 à 100 caractères. Affiché dans l'administration, dans les emails et au-dessus du titre de la page publique.
- **Adresse de votre espace** : l'**Identifiant** qui forme l'adresse (`identifiant.benevol.app`, affichée sous le champ pendant la saisie), 2 à 40 caractères : lettres minuscules, chiffres et tirets, sans tiret au début ni à la fin. Si des événements sont publiés, une confirmation est demandée avant le changement. Après l'enregistrement, vous êtes redirigé(e) vers la nouvelle adresse.
- **Anciens identifiants** : ils continuent de rediriger vers l'adresse actuelle, pour que les liens déjà partagés fonctionnent. **Supprimer** un ancien identifiant arrête cette redirection : les liens qui l'utilisent ne fonctionnent plus.

## Logo de l'organisation

Section **Logo de l'organisation**. Le logo apparaît en haut de la page publique de l'organisation et de chaque événement, sur les feuilles à imprimer des **Documents à imprimer**, sur les badges, sur les attestations de bénévolat et en haut des emails envoyés au nom de l'organisation. Le nom de l'organisation reste toujours écrit à côté : le logo ne le remplace jamais.

- **Choisir une image** : un fichier PNG ou JPEG de 2 Mo au plus (pas de SVG). Un aperçu s'affiche avant l'envoi ; cliquez sur **Enregistrer le logo**. L'image est réduite à 512 pixels de côté au plus et ses métadonnées (date, appareil, position) sont retirées.
- Le logo est affiché sur fond blanc et souvent imprimé en noir et blanc (feuilles, badges en noir et blanc, attestations) : préférez une version foncée sur fond clair ou transparent. Un logo blanc sur fond transparent ne se verrait pas.
- **Remplacer** : choisissez une autre image et enregistrez-la ; elle remplace la précédente partout.
- **Retirer le logo** : après confirmation, il disparaît des pages, documents et prochains emails. Les emails déjà envoyés affichent alors le nom de l'organisation à la place de l'image.
- Dans les emails, le logo est une image chargée depuis benevol.app. Si la messagerie du destinataire bloque les images, elle affiche le nom de l'organisation à la place.

Les changements de logo apparaissent dans le [journal d'activité](journal-d-activite-de-l-organisation.md) (type **Organisation**). Le logo est effacé avec l'organisation.

## Titre de la page publique

Section **Titre de la page publique**. Le titre affiché en haut de la page publique de vos événements (l'adresse de votre organisation, sans nom d'événement). Par défaut : « Bénévoles », « Nos événements » si vous appelez vos inscrits « membres », ou « Nos activités » si vos nouveaux événements sont de type **Activité**. Saisissez le texte de votre choix (2 à 100 caractères) puis **Enregistrer** ; le même texte devient le titre de l'onglet du navigateur. Le nom de l'organisation reste affiché juste au-dessus. **Rétablir**, suivi du titre par défaut (**Rétablir « Bénévoles »**, par exemple), y revient. Ce titre ne s'applique pas aux pages d'événement, qui gardent le titre de l'événement.

## Bénévoles ou membres

Section **Bénévoles ou membres**. Choisissez comment appeler les personnes qui s'inscrivent : **Bénévole** (par défaut) ou **Membre**, puis **Enregistrer**. Le changement est immédiat pour tous vos événements.

- **Ce qui change** : les pages que ces personnes voient (inscription, « Mes inscriptions », page publique de l'organisation), leurs emails et l'aperçu de vos liens partagés. Si vous n'avez pas choisi de titre pour la page publique, il devient « Nos événements ».
- **Ce qui ne change pas** : vos écrans, les guides, les PDF et l'attestation d'heures, qui gardent « bénévole », et le nom de la convention des bénévoles. Les textes que vous avez écrits (descriptions, pages, messages) restent tels quels, tout comme les emails déjà préparés.
- **Sur votre site** : si vous y avez intégré l'inscription, le code déjà collé garde son ancien titre, lu par les lecteurs d'écran. Copiez à nouveau le code depuis **Liens à partager** pour le mettre à jour.

## Type d'événement

Section **Type d'événement**. **Bénévolat** (par défaut) ou **Activité**, pour des cours, des ateliers ou des sorties : ce choix donne le type de départ de vos nouveaux événements. Choisissez, puis **Enregistrer**. Les événements existants gardent leur type, qui se change dans les paramètres de chacun (voir [Organiser des cours ou des ateliers](organiser-des-cours-ou-des-ateliers.md)).

La page publique de votre organisation suit aussi ce choix : avec **Activité**, son titre par défaut devient « Nos activités ».

## Fuseau horaire

Section **Fuseau horaire**. Les heures des créneaux sont des heures locales : ce paramètre indique dans quel fuseau les lire. Il sert à envoyer les rappels au bon moment, à indiquer l'heure limite d'une place proposée en liste d'attente, et à afficher les heures du journal de l'événement et des **Documents à imprimer**. Par défaut, c'est le fuseau de la plateforme (Europe/Zurich) ; choisissez-en un autre si vos événements ont lieu ailleurs, puis **Enregistrer**. Changer de fuseau ne modifie pas les heures affichées des créneaux, mais décale le moment où leurs rappels partent.

## Qui est inscrit, paramètre par défaut

Section **Qui est inscrit**. La case **Par défaut, montrer aux bénévoles qui est inscrit**, cochée par défaut, donne la valeur de départ du paramètre de même nom des événements créés ensuite, sur une page blanche comme depuis un modèle (voir le paramètre dans [Créer un événement](creer-un-evenement.md#page-blanche)). Sous la case, une phrase le résume et le lien **En savoir plus** ouvre cette page. Cochez-la ou décochez-la, puis **Enregistrer**. Les événements existants ne changent pas : chacun garde son propre paramètre, modifiable dans ses paramètres. Une copie faite avec **Dupliquer** reprend le paramètre de l'événement d'origine quand ses paramètres sont copiés, et ce paramètre par défaut sinon (voir [Dupliquer un événement](dupliquer-un-evenement.md)). Dans tous les cas, un nom n'apparaît que si le bénévole l'accepte. En vidéo : [montrer aux bénévoles qui est inscrit](/videos/SHIFT_ROSTER_VISIBILITY#doc).

## Valorisation du bénévolat

Section **Valorisation du bénévolat**. Pour un dossier de subvention ou les comptes annuels, vous pouvez estimer la valeur du travail de vos bénévoles (contribution volontaire en nature) : les heures multipliées par un taux horaire que votre association choisit. Saisissez le **Taux horaire** (par exemple 28,50), choisissez la **Devise** (CHF ou EUR, obligatoire avec un taux), puis **Enregistrer**. La date d'enregistrement s'affiche sous les champs.

Avec un taux, le [résumé de l'événement](rapports-badges-et-resume.md#resume-de-l-evenement) et l'export [Heures par bénévole](gerer-les-membres.md#heures-par-benevole-pour-une-periode-csv) donnent la valeur estimée des heures prévues et des heures attestées, avec le taux utilisé. C'est le taux enregistré au moment où vous les consultez qui compte. Ce n'est pas une valeur officielle : aucun taux n'est proposé, à vous de retenir celui qui convient à votre association et à vos financeurs. Videz le champ puis **Enregistrer** pour retirer le taux : les heures ne sont plus valorisées nulle part.

## Fonctions bêta

Section **Fonctions bêta**, réservée aux propriétaires. Elle n'apparaît que lorsqu'une fonction avancée est ouverte à l'essai, ou si votre organisation participe déjà à la bêta. La carte liste les fonctions ouvertes, avec une phrase pour chacune (par exemple **Échanges de créneaux** : permettre à deux bénévoles inscrits sur le même poste d'échanger leurs créneaux).

L'interrupteur **Essayer les fonctions avancées en bêta**, désactivé par défaut, inscrit votre organisation : la date et la personne qui l'a activé s'affichent au-dessus. L'activer ne change aucun événement et n'envoie rien aux bénévoles ; chaque fonction se choisit ensuite, dans les paramètres de l'événement ou, pour les [langues](#langues-beta), dans ceux de l'organisation. Pour arrêter, désactivez l'interrupteur : aucune nouvelle fonction bêta ne peut plus être activée, mais ce que vos événements utilisent déjà continue de fonctionner et rien n'est supprimé. Les organisateurs voient la ligne **Participation à la bêta** en lecture seule.

## Langues (bêta)

Section **Langues**, réservée aux propriétaires et visible tant que votre organisation peut utiliser cette fonction (voir [Fonctions bêta](#fonctions-beta)), ou tant que l'anglais est proposé. Cochez **Proposer aussi l'anglais**, puis **Enregistrer** : la page de votre organisation, celles de vos événements, les pages personnelles des bénévoles, les emails et l'espace d'organisation existent alors en français et en anglais.

- **Pour les bénévoles** : la page s'affiche dans la langue de leur navigateur, et un lien **English** ou **Français** en bas de page permet d'en changer, sans perdre les créneaux choisis ni le formulaire commencé. Leurs emails et leur page personnelle suivent la langue utilisée à l'inscription ; en changer sur la page personnelle change aussi celle des emails suivants.
- **Langue par défaut** : pour les personnes dont le navigateur ne demande ni le français ni l'anglais, et pour les emails quand la langue de la personne n'est pas connue. C'est le français, sauf si vous choisissez **English**.
- **Pour un événement** : dans ses informations, la carte **Langue de la page d'inscription** fixe la langue affichée d'abord, par exemple pour un événement dont toute la page est écrite en anglais. Avec **Automatique**, la page suit le navigateur. Le choix de la personne passe toujours avant.
- **Pour votre équipe** : chaque organisateur choisit sa langue dans **Mon compte** (voir [Se connecter](se-connecter.md)).
- **Ce que vous écrivez n'est pas traduit** : titres, descriptions, postes, consignes et messages s'affichent tels quels dans les deux langues. La convention par défaut existe en anglais ; si vous avez écrit la vôtre, elle reste comme vous l'avez écrite.
- Une page intégrée dans votre site suit la langue fixée pour l'événement, sinon celle du navigateur, sans lien pour en changer.

La documentation reste en français. Décochez la case pour revenir au français partout.

## Secteurs, paramètre par défaut

Section **Secteurs**, réservée aux propriétaires et visible tant que votre organisation peut utiliser les secteurs, ou tant que la case est cochée. La case **Organiser les postes par secteurs pour les nouveaux événements** donne la valeur de départ de cette option dans les événements créés ensuite, sur une page blanche, depuis un modèle ou par une copie dont les paramètres ne sont pas repris. Cochez-la ou décochez-la, puis **Enregistrer**. Les événements existants ne changent pas. Si l'espace de votre organisation n'est plus actif, la case reste sans effet (la carte le dit) et peut seulement être décochée. Voir [Organiser les postes par secteurs](gerer-les-postes.md#organiser-les-postes-par-secteurs).

## Protection des pauses et de la charge, valeurs par défaut

Section **Protection des pauses et de la charge**, réservée aux propriétaires et visible tant que votre organisation peut utiliser cette protection (voir [Fonctions bêta](#fonctions-beta)), ou tant que des valeurs y sont enregistrées. Ses limites sont recopiées dans chaque événement créé ensuite, sur une page blanche, depuis un modèle ou par une copie dont les paramètres ne sont pas repris ; la case **Activer la protection sur les nouveaux événements** dit s'ils commencent protégés. Chaque événement garde ensuite ses propres limites, et les événements existants ne changent pas. Toutes les valeurs sont à remplir, et les règles des **Jours sans mission**, de la **Pause repas**, du **Trajet entre deux lieux** et des **Moins de 18 ans** à appliquer ou non (pour les nouveaux événements, la pause repas vaut pour tous les jours) ; **Retirer ces valeurs** fait commencer les nouveaux événements sans protection. Voir [Protection des pauses et de la charge](suivre-les-inscriptions.md#protection-des-pauses-et-de-la-charge-beta).

## Échanges de créneaux, paramètre par défaut

Section **Échanges de créneaux**, réservée aux propriétaires et visible tant que votre organisation peut utiliser les échanges de créneaux (voir [Fonctions bêta](#fonctions-beta)). La case **Autoriser les demandes d'échange de créneaux pour les nouveaux événements**, cochée au départ, donne la valeur de départ de cette option dans les événements créés ensuite. Cochez-la ou décochez-la, puis **Enregistrer**. Les événements existants ne changent pas. Voir [Échanges de créneaux entre bénévoles](suivre-les-inscriptions.md#echanges-de-creneaux-entre-benevoles-beta).
