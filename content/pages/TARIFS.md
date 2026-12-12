<!-- BROUILLON : texte écrit par l'agent, à relire par le propriétaire avant fusion : sections « Combien coûte un logiciel de planning pour bénévoles ? » et « Quel budget prévoir ? », question « Faut-il demander un devis ? ». -->

# benevol.app, un logiciel libre avec un hébergement actuellement gratuit

benevol.app recouvre deux choses distinctes. D'un côté, le logiciel : son code est libre, publié sous licence AGPL, et chacun peut l'installer sur son propre serveur. De l'autre, le service hébergé à l'adresse benevol.app : il est gratuit aujourd'hui pour les associations, sans abonnement et sans fonction réservée à une formule payante. Les bénévoles, eux, ne paient rien.

<!-- actions -->
- [Demander un espace](/inscription)
- [Voir les fonctionnalités](FEATURES.md)

## Ce qui est compris

Toutes les associations ont accès à tout ce que décrit la page [Fonctionnalités](FEATURES.md) :

- les postes et les créneaux, les séries, les permanences qui reviennent chaque semaine, les modèles et la duplication d'un événement ;
- l'inscription sans compte, la liste d'attente, les rappels, les messages ciblés et les modèles de messages ;
- la page du jour J, les feuilles imprimées, les badges, le bilan, les heures et l'attestation de bénévolat ;
- vos membres, l'import depuis un fichier CSV ou Excel, les exports et l'archive complète de chaque événement.

Le nombre d'événements, de créneaux, de bénévoles et de membres n'est pas plafonné.

## Les seuls garde-fous

Quelques limites techniques protègent le service. Elles ne servent pas à vendre une formule supérieure :

- une série crée au plus 48 créneaux d'un coup, et une permanence au plus 500 ;
- un fichier de membres importé compte au plus 5 000 lignes et pèse au plus 2 Mo ;
- les emails d'une association sont plafonnés par jour, à un niveau large pour un usage normal. Au-delà, ils sont mis en attente et partent plus tard, sans se perdre.

Un nouvel espace passe aussi une courte vérification avant sa première publication. Vous pouvez préparer votre événement tout de suite ; il devient public une fois l'espace validé.

## Pourquoi l'hébergement est gratuit aujourd'hui

benevol.app est un outil communautaire, pas un produit commercial. Son code est public, sous licence AGPL, et il évolue avec les retours des associations qui l'utilisent. Le faire vivre a quand même un coût : le développement, la documentation (guides et tutoriels vidéo) et l'hébergement. Aujourd'hui, ces coûts sont portés par le projet et par les dons. Si l'outil vous rend service, vous pouvez le soutenir par un don. Le [manifeste](MANIFESTE.md) dit pourquoi le projet existe et ce qu'il ne fera pas.

## Combien coûte un logiciel de planning pour bénévoles ?

Le service hébergé benevol.app est gratuit aujourd'hui, quel que soit le nombre de bénévoles, de créneaux ou d'événements.

Pour les autres outils, le prix dépend surtout du mode de facturation. On en rencontre quatre :

- **à l'événement**, avec un prix qui monte en général avec le nombre de bénévoles ;
- **à l'année**, par abonnement, selon le nombre de bénévoles ou d'événements ;
- **au bénévole inscrit** ;
- **sur devis**, sans prix public.

Plusieurs outils ont aussi une formule gratuite limitée, par exemple à un seul événement ou à quelques dizaines de bénévoles. Pour comparer, regardez ce que coûterait votre événement réel : le nombre de bénévoles, le nombre de jours et le nombre d'événements dans l'année.

## Quel budget prévoir ?

- **Sur le service hébergé benevol.app** : aujourd'hui, zéro franc, pour une buvette d'un après-midi comme pour un événement de trois jours. Il n'y a actuellement ni supplément par jour, par bénévole ou par créneau, ni frais de mise en service. Une petite association dispose des mêmes fonctions qu'une grande, au même prix.
- **Sur votre propre serveur** : le logiciel est gratuit lui aussi. Comptez le prix d'un petit serveur et le temps de la personne qui l'installe et le tient à jour.
- **Si vous voulez soutenir le projet** : un don, du montant de votre choix. Il n'est jamais demandé pour utiliser l'outil.

## Ce que benevol.app ne fait pas

- Pas de publicité, et aucun cookie de pistage, d'analyse ou de publicité.
- Pas de revente des données : celles de vos bénévoles ne servent qu'au service, dans le cadre fixé par écrit dans l'[accord de sous-traitance](../legal/ACCORD-SOUS-TRAITANCE.md).
- Pas de période d'essai qui expire, ni de fonction qui se débloque en payant.
- Pas de paiement, de billetterie ni de cotisation : benevol.app s'en tient au planning des bénévoles.

## Vos données et votre liberté

Le service est hébergé en France, avec une copie de sauvegarde chiffrée en Suisse. Vos membres, votre journal d'activité et l'archive complète d'un événement s'exportent à tout moment. La page [Continuité du service](CONTINUITE-DU-SERVICE.md) dit comment vos données sont sauvegardées et ce que le service ne garantit pas.

Le code est libre ; l'hébergement sur benevol.app est un service, gratuit aujourd'hui. Une association ou une fédération peut donc aussi installer benevol.app sur son propre serveur, en suivant le [guide de déploiement](https://github.com/pvollenweider/benevoles/blob/main/docs/deploiement.md).

## Questions fréquentes

### Faut-il une carte bancaire pour créer un espace ?

Non. Pour demander un espace, vous donnez votre adresse email et quelques mots sur votre association. Aucun moyen de paiement n'est demandé.

### Faut-il demander un devis ?

Non, pour benevol.app aucun devis n'est nécessaire. Il n'y a ni bon de commande, ni rendez-vous commercial : vous [demandez un espace](/inscription) en ligne et vous préparez votre événement tout de suite.

### Y a-t-il une limite de bénévoles ou d'événements ?

Non. Le nombre d'événements et de bénévoles n'est pas plafonné. Seuls quelques garde-fous techniques existent, comme le nombre de créneaux créés d'un coup par une série ou le plafond d'emails par jour, détaillés dans [les seuls garde-fous](#les-seuls-garde-fous).

### Les bénévoles paient-ils quelque chose ?

Non. Ils s'inscrivent depuis le lien de l'événement, sans compte et sans frais. benevol.app ne gère ni paiement, ni billetterie, ni cotisation.

### Le service hébergé restera-t-il gratuit ?

Il est gratuit aujourd'hui, et son financement à long terme n'est pas encore décidé. Si un tarif voit le jour, il servira à couvrir le développement, la documentation et l'hébergement, pas à dégager un profit. Quoi qu'il arrive, vos données s'exportent à tout moment, et le logiciel reste libre sous licence AGPL : chacun peut l'installer sur son propre serveur.

### Comment soutenir le projet ?

Par un don, sur la page [Soutenir le projet](https://buymeacoffee.com/benevol.app). Vous pouvez aussi signaler un problème ou proposer une amélioration en écrivant à [contact@benevol.app](mailto:contact@benevol.app), sans compte à créer.

## Démarrer

Dès que vous avez confirmé votre adresse email, vous pouvez préparer votre premier événement. La page [Créer son premier événement](../guide/creer-son-premier-evenement.md) vous guide ensuite jusqu'au lien à partager.

<!-- actions -->
- [Demander un espace](/inscription)
- [Voir à qui s'adresse benevol.app](POUR-QUI.md)
