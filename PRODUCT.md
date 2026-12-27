# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Organisateurs** (admins) — responsables associatifs ou coordinateurs festival. Contexte : bureau, parfois mobile, sous pression avant et pendant l'événement. Tâche principale : créer les créneaux, inviter les membres du pool, suivre les inscriptions, exporter pour le terrain. Ils connaissent Excel et sont à l'aise avec les outils web, mais n'ont pas de temps à perdre à apprendre.

**Bénévoles** (public) — profils très variés, dont des seniors. Contexte : téléphone, souvent en déplacement ou sur place. Tâche unique : choisir un créneau, s'inscrire, gérer son inscription. Ils arrivent par un lien (email, page de l'organisation ou QR code) et ne créent pas de compte. L'expérience doit fonctionner sans effort.

**Responsables de secteur** — bénévoles désignés pour un poste ou un secteur entier, sans compte. Un lien personnel leur montre les inscrits de leur périmètre, pour les coordonner sur place.

**Accueil** — une personne qui tient l'accueil le jour J, invitée par un propriétaire pour un seul événement. Son compte ne voit que le tableau Jour J de cet événement et y note les présences, jusqu'à la fin de l'événement.

**Assistant IA** — un organisateur peut autoriser un assistant IA (par exemple Claude) à agir avec son compte par le connecteur MCP, si l'organisation l'a activé. L'assistant lit les événements et les inscriptions, prépare des brouillons de message et propose des changements ; il n'envoie et ne modifie rien : l'organisateur relit et décide dans l'application.

**Super admin** — l'opérateur de la plateforme : organisations, validation des nouveaux espaces, liste de blocage, procédure d'inactivité, fonctions en bêta, nouveautés produit envoyées aux admins, statistiques, santé du service.

## Product Purpose

benevol.app est un outil communautaire open source qui simplifie la gestion des bénévoles pour les événements (festivals, spectacles, associations). Il couvre le cycle complet : création des créneaux → pool de membres → invitations tokenisées → inscription publique via Gantt → rappels automatiques → exports terrain.

**Principe** (manifeste, novembre 2026) : le planning n'est pas le problème à résoudre, c'est le résultat visible d'un problème d'organisation et de circulation de l'information. benevol.app aide à structurer ce qui doit se passer (postes, horaires, besoins, informations), puis s'efface autant que possible une fois cette structure établie : une fonctionnalité qui demande à l'organisateur d'intervenir plus souvent doit le justifier.

Ce n'est pas un produit SaaS commercial — c'est un outil que des organisations gèrent elles-mêmes ou partagent en multi-tenant. Le succès se mesure à la réduction de friction pour les organisateurs et à la clarté absolue pour les bénévoles.

## Core Loop and Scope

Référence pour trier les demandes de fonctionnalités (revue produit du 29 septembre 2026).

**Boucle centrale** : créer un planning, partager un lien, laisser les bénévoles choisir leurs créneaux. On ne court pas après les outils d'accréditation fonctionnalité par fonctionnalité.

Le libre choix des créneaux par les bénévoles reste le fonctionnement par défaut. Sur un périmètre choisi, l'organisation peut aussi générer une proposition d'affectations en brouillon, comparer, verrouiller et ajuster les affectations, puis décider de les publier. La génération ne publie jamais d'inscription et n'envoie aucun message aux bénévoles.

**Six capacités essentielles** ; toute autre fonctionnalité doit clairement en améliorer une :

1. Créer ou dupliquer un événement.
2. Construire rapidement les postes et les créneaux.
3. Permettre aux bénévoles de s'inscrire sans compte.
4. Voir immédiatement où il manque du monde.
5. Communiquer simplement avec les personnes concernées.
6. Disposer d'un planning fiable, à l'écran comme sur papier.

**Volontairement pas construit** : accréditations et zones d'accès ; badges complexes ; repas et hébergement ; signature électronique ; affectation et publication des bénévoles sans validation explicite de l'organisation ; CRM marketing ; campagnes SMS bidirectionnelles ; gestion documentaire générique ; application mobile native ; workflows configurables ; constructeur de formulaires libre ; des dizaines de rôles et de permissions ; facturation à la fonctionnalité.

**Positionnement** : « Organisez les créneaux de vos bénévoles en quelques minutes. Aucun compte à créer, aucun logiciel compliqué à apprendre. » ou « Le planning des bénévoles, simplement. » Objectif : une petite association publie son premier planning correctement en quinze minutes, sans formation ni démonstration commerciale.

## Positioning

Ce qu'un outil voisin ne peut pas affirmer honnêtement, tout à la fois :

- **aucun compte pour les bénévoles** : un lien, un choix de créneaux, une confirmation par email ;
- **logiciel libre** (AGPL), installable sur son propre serveur, et **service hébergé gratuit aujourd'hui** pour les associations, sans fonction réservée à une formule payante (ne jamais promettre la gratuité pour toujours : voir `content/pages/TARIFS.md`) ;
- **hébergé en France** ;
- **maintenu avec les associations qui l'utilisent** : demandes, retours et contributions arrivent par email et par le dépôt public ;
- **il structure, puis s'efface** : il pose postes, horaires et besoins, puis demande le moins d'interventions possible (manifeste, `content/pages/MANIFESTE.md`).

## Operating Context

- **Avant l'événement**, au bureau : l'organisateur part d'un modèle ou de l'édition précédente, construit postes et créneaux, invite son pool par email et partage le lien public (email, page de l'organisation, QR code imprimé ou affiché). Beaucoup arrivent d'un tableur (Excel, Google Sheets) ou d'une liste de tâches partagée.
- **Pendant les inscriptions** : les bénévoles choisissent sur téléphone ; l'organisateur surveille les créneaux qui manquent de monde, relance, gère la liste d'attente ; confirmations et rappels partent par email.
- **Le jour J**, sur place, souvent sur téléphone et sous pression : page du jour, feuilles de présence et planning imprimés, pointage des arrivées, changements de dernière minute ; les responsables de secteur ouvrent leur lien personnel.
- **Après** : bilan, heures et attestation de bénévolat, exports, puis duplication pour l'édition suivante.
- **Activités régulières** (permanences, épiceries, distributions) : une saison de créneaux qui reviennent chaque semaine, consultée mois par mois. Ce qui les distingue d'un événement (mots, horizon, engagement) est décrit dans [`docs/types-d-activite.md`](docs/types-d-activite.md).

## Brand Personality

**Simple · Humain · Fiable**

La voix est directe, bienveillante, légèrement chaleureuse — mais jamais familière au point d'être condescendante. On tutoie les bénévoles, dans les emails et sur leur page personnelle ; on vouvoie les organisateurs et les responsables de secteur. On ne vend pas, on organise. L'interface s'efface pour laisser l'information devant.

Le choix des mots (bénévole, staff, équipe, volontaires, collaborateurs) suit [`docs/vocabulaire.md`](docs/vocabulaire.md). Une organisation peut remplacer « bénévole » par « membre » sur les pages et dans les emails des personnes qui s'inscrivent.

Référence d'élégance : Notion / Linear — sobre, structuré, dense sans être oppressant. Le chrome disparaît, le contenu prime.

## Anti-references

- **SaaS corporate froid** (Salesforce, Monday.com) : bleu-gris générique, hero-metrics, jargon de conversion, KPI partout. benevol.app n'a pas de dashboards de croissance.
- Overdesign dev-centric : dark mode obsidien pour le principe, typographie ultra-serrée, vibes "startup B2B".
- Outil associatif daté : pastel délavé, hiérarchie plate, visuellement 2012.

## Evidence on Hand

Citable dans une page, un guide, un courriel ou une vidéo :

- **Vidéos** de `medias.benevol.app` (catalogue `videos/catalog.json`), lues par le lecteur du site : c'est la source. La chaîne YouTube @benevolapp en est une copie de diffusion : le site peut renvoyer à la chaîne, mais n'intègre jamais de lecteur YouTube (traceurs, cookies, publicités et suggestions hors de notre contrôle). Un texte ne renvoie à une vidéo YouTube que si elle a la même révision que dans le catalogue.
- **Guides** `/doc` (`content/guide/`), **pages publiques** (`content/pages/`), **blog des versions** (`content/blog/`), **CHANGELOG**.
- **Captures** de la documentation (`public/doc-img/`), générées sur des données de démonstration.
- **Chiffres d'usage agrégés** (par exemple le nombre d'organisations actives), tirés d'une lecture de la production, jamais par personne ni par organisation identifiable.
- **Noms d'associations pilotes** (par exemple Bernex-Confignon).

À ne jamais fabriquer : témoignages, citations de clients, logos de clients, chiffres, comparatifs chiffrés avec un autre outil, garanties de service. Un témoignage n'est utilisé que s'il est fourni par le mainteneur.

## Product Principles

1. **Il structure, puis il s'efface.** Une fonctionnalité qui demande à l'organisateur d'intervenir plus souvent doit le justifier.
2. **La boucle centrale d'abord.** Créer un planning, partager un lien, laisser choisir : toute demande améliore clairement l'une des six capacités essentielles, sinon elle va dans « Volontairement pas construit ».
3. **Rien n'est publié ni envoyé sans l'organisation.** Une proposition d'affectations reste un brouillon ; aucun message ne part vers les bénévoles sans une action explicite de l'organisateur.
4. **Pas de dark pattern, pas de vente.** Pas d'upsell, pas de paywall, pas de collecte au-delà du nécessaire ; les données des bénévoles suivent les règles d'effacement et d'anonymisation.

## Design Principles

1. **Structure avant décoration.** L'interface organise, elle ne performe pas. Chaque élément visuel gagne sa place par l'information qu'il porte, pas par l'effet qu'il crée.

2. **Les bénévoles ne sont pas des utilisateurs à convertir.** Ils sont là pour aider. Le ton et les états UI (succès, erreur, attente) leur parlent comme à des alliés, pas comme à des leads.

3. **La fiabilité se voit.** Pour un outil qui gère de vrais événements, la prévisibilité construit la confiance : espacement cohérent, états clairs, pas de surprises entre les écrans.

4. **Mobile d'abord sur le public, dense sur l'admin.** Les bénévoles s'inscrivent sur téléphone au festival. Les organisateurs travaillent sur desktop avec beaucoup de données. Les deux ont leurs exigences propres.

5. **Communauté, pas produit.** L'outil est open source et maintenu par ceux qui l'utilisent. Pas d'upsell, pas de paywall, pas de dark patterns. La transparence fait partie du design.

## Accessibility & Inclusion

Cible WCAG 2.2 AA sur toutes les surfaces ; état réel et limites connues dans `content/pages/ACCESSIBILITE.md` (page `/accessibilite`), vérifications dans `docs/accessibilite.md`. Aucune régression acceptée. Pas d'animation de mouvement hors `motion-safe:`. Attention particulière sur la timeline Gantt publique (seniors, mobile, contraste des barres de postes).
