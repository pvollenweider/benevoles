# Connecteur MCP : modèle de menace et analyse d'impact

Ticket : #1742. Version du 15 décembre 2026, à mettre à jour à chaque lot.

## Périmètre

- Connecteur public (lot 1) : documentation, sans compte.
- Connecteur organisateur (lots 2 à 4) : autorisation OAuth, lecture des données d'une organisation, brouillons de messages.
- Hors périmètre : connecteur côté bénévole, actions qui envoient, suppriment ou modifient des réglages.

## Acteurs

| Acteur | Confiance | Ce qu'il peut tenter |
|---|---|---|
| Organisateur connecté | Fiable pour son organisation | Déléguer trop de droits sans le savoir |
| Client IA (Claude, ChatGPT, client libre) | Partielle : il suit des instructions, y compris malveillantes | Appeler des outils au-delà de l'intention de l'organisateur, sous l'effet d'une injection |
| Bénévole malveillant | Aucune | Écrire des consignes dans un champ libre (commentaire, réponse à une question, réponse par email) |
| Attaquant sans compte | Aucune | Voler un jeton ou un code, usurper un client, forcer une redirection, SSRF via CIMD, déni de service |
| Autre organisation | Aucune pour vos données | Accéder aux données d'une autre organisation par un identifiant deviné |

## Actifs

- Données des bénévoles et membres : noms, coordonnées, réponses aux questions, présences.
- Capacité d'envoyer des emails au nom d'une organisation (indirecte : brouillons).
- Jetons d'accès et de rafraîchissement, codes d'autorisation.
- Disponibilité du service gratuit.

## Frontières de confiance

1. Internet → serveur d'autorisation (écran de consentement, échange de code, récupération des CIMD).
2. Internet → route MCP (jeton « Bearer »).
3. Route MCP → fonctions métier et base (organisation tirée du jeton).
4. Réponse MCP → client IA → fournisseur d'IA (sortie de nos systèmes, choisie par l'organisation).

## Menaces (STRIDE) et parades

| # | Catégorie | Menace | Parade | Lot | Test |
|---|---|---|---|---|---|
| S1 | Usurpation | Client malveillant qui se fait passer pour un client connu | Identité = URL CIMD en HTTPS ; nom affiché marqué comme non vérifié ; correspondance exacte de `redirect_uri` | 2 | Redirection modifiée refusée |
| S2 | Usurpation | Vol d'un code d'autorisation | PKCE S256 obligatoire, code à usage unique et court, `iss` renvoyé, pas de Referer, code jamais journalisé ; un code rejoué supprime les jetons de son premier échange ; adresse de retour en boucle locale comparée telle qu'enregistrée, seul le port change, jamais de `#` | 2 | Rejeu et PKCE faux refusés, jetons du premier échange supprimés |
| S3 | Usurpation | Jeton émis pour une autre ressource présenté à notre serveur | Validation de l'audience (RFC 8707), aucun relais de jeton | 2 | Mauvaise audience refusée |
| T1 | Altération | Identifiant d'événement d'une autre organisation passé en paramètre | Organisation tirée du jeton ; chaque identifiant revérifié dans cette organisation | 2-3 | Test d'isolation par outil |
| T2 | Altération | Brouillon modifié pour viser d'autres destinataires | Le brouillon garde un groupe (événement, secteur, poste, créneau, liste d'attente, invités), jamais une liste de personnes ; l'organisateur voit et confirme les destinataires dans le formulaire, recalculés à l'envoi ; brouillon consommé dans la même transaction que l'envoi ou la programmation (409 au second envoi) ; texte affiché en texte brut et signalé comme écrit par un assistant | 4 | Brouillon d'un autre événement ou organisation, rejoué ou expiré refusé (tests) |
| T3 | Altération | Proposition de changements qui vise un autre événement ou une autre organisation, retire des places sous les inscrits, change l'horaire d'inscrits à leur insu, ou est révisée pendant la relecture | Chaque identifiant vérifié dans l'événement de l'organisation, à la proposition et de nouveau sous verrou à l'application ; places sous les inscrits et annulation refusées ; aperçu calculé par le serveur, jamais par l'assistant ; l'application envoie la révision et le condensat relus et consomme la proposition dans la transaction (409 sinon) ; état de départ comparé sous verrou, tout annulé s'il diffère ; email « créneau modifié » au choix de l'organisateur ; un nouvel événement (5b) n'a que des opérations de création, ses champs passent par le même schéma que le formulaire, sans statut de publication, et il est créé en brouillon dans la même transaction que ses créneaux ; les questions ajoutées (5c) passent par le schéma de l'éditeur et ses règles de suivi et de postes, leur parent est cherché dans l'événement seulement, et les questions actives de l'événement font partie de l'état de départ | 5a, 5b, 5c | Identifiants étrangers, révision ou rejeu, état qui a bougé, refus de charge (tests `mcp-change-*`, isolation des routes) |
| R1 | Répudiation | Action d'un assistant impossible à retracer | Journal d'accès dédié, échec de l'appel si le journal échoue ; un appel refusé après la lecture du jeton (limite de débit, outil inconnu, droit manquant, plafond quotidien) y laisse aussi sa ligne avec la raison (`outcome`), sans rien prendre au plafond, au plus 20 par accès et par minute ; brouillons marqués « préparé par un assistant » | 2-4 | Journal en panne = appel refusé |
| I1 | Divulgation | Fuite entre organisations | Client Prisma limité à l'organisation, test d'isolation obligatoire pour chaque outil | 3 | Cross-tenant |
| I2 | Divulgation | Extraction en masse des données | Pagination, plafond par réponse et plafond de volume par jour et par organisation, qui compte aussi les lignes imbriquées (synthèse des réponses) | 3 | Plafond atteint = refus |
| I3 | Divulgation | Coordonnées ou réponses sensibles transmises sans le vouloir | Droits séparés `read:contacts` et `read:answers`, réglage de l'organisation, mention explicite du transfert vers le fournisseur d'IA | 3 | Sans droit = champ absent |
| I4 | Divulgation | Jeton dans les journaux, URL ou erreurs | Jetons hachés en base, en-tête seulement, filtrage des journaux (comme les routes à jeton dans Traefik) | 2 | Recherche de jeton dans les journaux |
| I5 | Divulgation | Exfiltration par injection : un champ libre ordonne à l'assistant de recopier des données ailleurs | Textes libres (commentaires, réponses) exclus par défaut, tronqués et balisés sinon ; prénoms, noms, emails et téléphones, saisis sans compte sur le formulaire public, déclarés non fiables dans chaque réponse qui les porte (`untrustedFields`) et dans les consignes du serveur ; le client de l'assistant peut avoir d'autres outils (courriel, web) : risque résiduel ; aucun outil n'écrit vers l'extérieur ; brouillons sans envoi | 3-4 | Scénario d'injection en plusieurs étapes |
| D1 | Déni de service | Requêtes lourdes ou nombreuses, ou une organisation qui épuise le budget des autres derrière les adresses partagées d'un fournisseur d'IA | Point MCP : 600 requêtes par minute et par adresse avant l'authentification, puis 120 par accès et 300 par organisation (`src/lib/mcp-rate-limits.ts`) ; jetons 120 et révocation 60 par minute et par adresse ; consentement 20 par minute par compte et 60 par adresse ; réponses plafonnées, plafond quotidien par organisation, délais. Les limites par minute restent ouvertes si leur stockage tombe (elles ne gardent pas de secret) ; le plafond quotidien, lui, refuse. Reste accepté : la route des jetons n'a qu'une limite par adresse, la saturer demande de vrais parcours OAuth. Les refus 429 par accès et par organisation sont journalisés (R1) | 1-3 | Une organisation au bout de son budget ne bloque pas une autre derrière la même adresse |
| D2 | Déni de service | CIMD pointant vers une ressource lente ou énorme | Délai court, taille plafonnée, cache | 2 | CIMD lent ou volumineux refusé |
| E1 | Élévation | Droits retirés pendant la validité d'un jeton, ou accès qui revit quand la condition disparaît | Droits, rôle, statut de l'organisation et interrupteurs revérifiés à chaque appel ; accès supprimés, pas seulement bloqués, à l'extinction par le propriétaire, à la suspension et à la désactivation de l'organisation (opérateur ou inactivité) ; interrupteur de plateforme daté (`since`), codes et familles émis avant refusés, extinction par script qui supprime tous les accès (une rallumée d'un connecteur déjà ouvert ne change rien, date prise à l'horloge de la base, jamais de valeur écrite à la main) ; consentement décidé sous verrou de la ligne de l'organisation | 2 | Rôle retiré = refus immédiat ; organisation réactivée = nouveau consentement |
| E2 | Élévation | Outil qui fait plus que son nom (confused deputy) | Un outil = une action, en lecture ou en brouillon ; aucun envoi, aucune programmation, aucune notification ; droit `draft:messages` à part, jamais par défaut ; 10 brouillons par accès et par heure (refus si le compteur ne répond pas), 20 en attente par organisation sous verrou | 3-4 | Revue des outils |
| E3 | Élévation | SSRF via l'URL CIMD vers le réseau interne | HTTPS seul, plages privées et locales bloquées, IPv6 en unicast global seulement, jamais l'adresse publique du serveur lui-même (ni donc le proxy devant lui), redirections contrôlées, pas de sortie vers le cluster ; un corps lent ou coupé est un client non identifié, pas une erreur 500 | 2 | URL interne refusée |

## Risque résiduel accepté

- Un organisateur qui donne `read:contacts` à un assistant transmet ces données à son fournisseur d'IA. C'est son choix de responsable de traitement ; nous le rendons explicite, nous ne pouvons pas l'empêcher.
- Une injection peut tromper l'assistant dans ce qu'il dit à l'organisateur. Elle ne peut ni envoyer, ni modifier, ni sortir des données par nos outils.

## Analyse d'impact (AIPD, version courte)

**Nécessité.** Le connecteur ne crée pas de nouvelle donnée personnelle et ne change pas les finalités : il donne un autre accès, délégué et limité, aux données que l'organisation gère déjà. Il n'y a ni profilage, ni décision automatisée, ni données sensibles au sens de l'article 9 collectées. Une AIPD complète ne semble pas obligatoire ; cette version courte est faite par prudence, et refaite si le périmètre change.

**Proportionnalité et minimisation.** Fermé par défaut, droits minimaux, coordonnées et réponses exclues par défaut, plafonds de volume, journal sans contenu.

**Destinataires.** Le fournisseur d'IA choisi par l'organisation reçoit ce que l'organisation demande. benevol.app n'ajoute aucun sous-traitant pour faire fonctionner le connecteur.

**Droits des personnes.** Inchangés : accès, rectification, effacement et export couvrent les mêmes données. Le journal d'accès est couvert, avec sa propre durée de conservation.

**Information.** Politique de confidentialité, annexe I de l'accord de sous-traitance et guide organisateur mis à jour avant toute ouverture (lot 3).

**Sécurité.** Parades ci-dessus ; revue interne au lot 2, pentest interne et audit indépendant avant le pilote (l'audit externe du 16 décembre 2026 en tient lieu, décision du mainteneur), pentest ciblé au lot 4.

**Conclusion provisoire.** Risque acceptable avec ces mesures, sous réserve des résultats des revues de sécurité.
