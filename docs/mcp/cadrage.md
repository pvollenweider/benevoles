# Connecteur MCP : cadrage (lot 0)

Ticket : #1742. Branche de travail : `feat/mcp-connector` (rien sur `main` sans accord explicite du mainteneur). État au 15 décembre 2026.

## Adéquation avec `PRODUCT.md`

- Le connecteur sert les capacités essentielles existantes, sans en ajouter : « voir immédiatement où il manque du monde », « disposer d'un planning fiable », préparer les messages. Il entre dans la règle « la boucle centrale d'abord ».
- « Affectation et publication des bénévoles sans validation explicite de l'organisation » est volontairement pas construit : le connecteur ne publie rien, il prépare des brouillons validés dans l'interface.
- « Des dizaines de rôles et de permissions » est volontairement pas construit : les droits du connecteur restent peu nombreux (cinq au plus) et ne créent pas de nouveaux rôles ; ils restreignent seulement ce qu'un utilisateur existant délègue à un assistant.
- Aucun amendement de `PRODUCT.md` n'est nécessaire à ce stade.

## Spécification MCP de référence

Version en vigueur lue le 15 décembre 2026 : **2026-07-28** (pages « Authorization » et « Security Best Practices »). À relire avant chaque lot.

Exigences pour benevol.app comme serveur de ressources :

- Métadonnées de ressource protégée (RFC 9728) **obligatoires** ; le client y découvre le serveur d'autorisation.
- Réponse 401 avec `WWW-Authenticate: Bearer resource_metadata="…"`, et le `scope` attendu.
- Le serveur d'autorisation publie ses métadonnées (RFC 8414 ou OpenID Connect Discovery).
- Validation de l'audience du jeton (RFC 8707) : le client envoie `resource` à l'autorisation et à l'échange de code ; un jeton émis pour une autre ressource est refusé.
- **Aucun relais de jeton** : le serveur n'accepte que des jetons émis pour lui-même.
- Jeton dans l'en-tête `Authorization: Bearer` à chaque requête, jamais dans l'URL.
- Droit insuffisant : 403 avec `error="insufficient_scope"`, `scope` et `resource_metadata` ; le client redemande l'autorisation avec l'union des droits (« step-up »).
- `scopes_supported` minimal, pas de droit fourre-tout, pas de `offline_access`.
- Le serveur d'autorisation devrait renvoyer `iss` (RFC 9207).
- PKCE : hérité d'OAuth 2.1 ; nous l'exigeons en S256.

Enregistrement des clients :

- **Documents de métadonnées de client (CIMD)** : recommandés (SHOULD) pour le serveur d'autorisation et les clients. L'identifiant du client est une URL HTTPS qui sert ses métadonnées. Conséquence : notre serveur d'autorisation va chercher une URL fournie par un tiers, donc protection contre le SSRF obligatoire (HTTPS seul, plages privées et locales bloquées, redirections contrôlées, délai et taille plafonnés).
- Préenregistrement : possible pour quelques clients connus.
- Enregistrement dynamique (DCR) : **déprécié**, gardé pour compatibilité. Ne pas l'implémenter, sauf si le prototype montre qu'un client important ne sait rien faire d'autre.

Protocole sans état : pas d'identifiant de session à protéger ; chaque requête est authentifiée seule. Un éventuel identifiant d'état n'est jamais une preuve d'identité.

Bonnes pratiques retenues : consentement par client, correspondance exacte de `redirect_uri`, cookies de consentement `__Host-` avec `Secure`, `HttpOnly`, `SameSite=Lax`.

## Ce que demande Anthropic pour Claude

Lu le 15 décembre 2026 dans la documentation d'Anthropic (« Building connectors », sa page « Authentication », ses critères de revue, l'article d'aide « Getting started with custom connectors using remote MCP », la page MCP de Claude Code). À relire avant le lot 2 : une des pages d'aide visées n'existait plus.

| Sujet | Ce que dit Anthropic | Conséquence pour nous |
|---|---|---|
| Transport | « Streamable HTTP » pour les serveurs distants ; l'ancien HTTP+SSE est en cours d'abandon | Streamable HTTP seul |
| Réseau | Claude.ai, Desktop et mobile se connectent depuis les serveurs d'Anthropic : adresse publique, HTTPS, port 443 seulement | Pas de test avec claude.ai sur un poste local ; Claude Code, lui, se connecte depuis le poste |
| Enregistrement du client | CIMD et enregistrement dynamique pris en charge. Claude utilise le CIMD seulement si les métadonnées annoncent `client_id_metadata_document_supported: true` **et** `none` dans `token_endpoint_auth_methods_supported` ; sinon il se rabat sur l'enregistrement dynamique | Nos métadonnées annoncent les deux (vérifié sur le prototype) : pas besoin d'enregistrement dynamique pour Claude |
| Client préenregistré | Option « Your own OAuth client » ; adresse de retour `https://claude.ai/api/mcp/auth_callback` | Solution de repli possible |
| Claude Code | Redirection en boucle locale (`http://localhost:PORT/callback` ou `127.0.0.1`), port libre | Accepter la boucle locale sans comparer le port |
| PKCE et découverte | PKCE S256 exigé ; découverte par le 401 et `resource_metadata` ; seule la première entrée de `authorization_servers` est lue | Un seul serveur d'autorisation annoncé |
| Jetons | Rafraîchissement sur un 401 et jusqu'à 5 minutes avant l'expiration ; rotation des jetons de rafraîchissement obligatoire pour les clients publics ; une erreur de rafraîchissement doit être `invalid_grant` ; corps en `application/x-www-form-urlencoded` ; jamais de jeton dans l'URL | Conforme au prototype. Un jeton d'accès de 5 minutes serait rafraîchi en permanence : viser 15 à 30 minutes, les droits étant de toute façon revérifiés à chaque appel |
| `offline_access` | Demandé par Claude s'il figure dans les métadonnées | Ne pas l'annoncer |
| Délais | 10 s pour la découverte, l'enregistrement et l'échange de jeton ; 30 s pour le rafraîchissement ; 240 s par outil ; environ 150 000 caractères par résultat | Plafonner nos réponses bien en dessous |
| Outils (critères de l'annuaire) | Chaque outil a un `title` et `readOnlyHint: true` ou `destructiveHint: true` ; lecture et écriture dans des outils séparés ; pas d'outil fourre-tout ; noms de 64 caractères au plus ; pas de consigne cachée dans les descriptions ; documentation publique ; tests avec l'inspecteur MCP et comme connecteur personnalisé | Appliqué dès le lot 1, même sans viser l'annuaire tout de suite |
| Sécurité | Droits limités au nécessaire ; le serveur peut restreindre les droits demandés ; vigilance sur l'injection de consignes | Conforme au modèle de menace |

Anthropic ne recommande pas de produit particulier pour le serveur : sa documentation renvoie aux SDK MCP officiels (TypeScript, Python). Nous utilisons le SDK TypeScript officiel.

## Briques logicielles (versions au 15 décembre 2026, à revérifier)

- `@modelcontextprotocol/sdk` 1.32.2 (version exacte dans `package.json`) : serveur MCP et transport `WebStandardStreamableHTTPServerTransport`, qui prend une `Request` et rend une `Response` : il se branche tel quel sur une route Next.js, sans Express. Seules les briques d'autorisation du SDK (`mcpAuthRouter`, `requireBearerAuth`) reposent sur Express : au lot 2, leur logique sera reprise dans des routes Next.js. Le SDK ajoute une alerte `npm audit` modérée (`@hono/node-server`, fonction `serveStatic` que nous n'utilisons pas) ; le contrôle de la CI (`scripts/check-prod-audit.mjs`, élevé et critique) passe.
- Serveur d'autorisation : à choisir au prototype. Candidats : `oidc-provider` 9.x (complet, certifié OpenID, plus lourd à intégrer) ou un composant léger écrit pour nos seuls besoins (code d'autorisation + PKCE + CIMD + rafraîchissement). Critère : moins de code de sécurité écrit à la main, mais une surface que l'on comprend entièrement.
- next-auth reste la connexion de l'organisateur ; il n'est pas un fournisseur OAuth.

## Architecture

Serveur MCP dans l'application Next.js, sur une route dédiée, appelant les fonctions métier existantes avec le client limité à l'organisation. Garde dédié aux appels « Bearer » (`auth-guard.ts` ne convient pas). Journal d'accès dédié (`event-log.ts` ne convient pas). Interrupteurs par organisation et global, distincts de la bêta (qui ne filtre que les nouvelles adoptions).

## Décisions prises au lot 0

| Sujet | Décision |
|---|---|
| Échec du journal d'accès | L'appel échoue (fail-closed) |
| Conservation du journal d'accès | 365 jours après l'appel, puis suppression par le nettoyage quotidien ; effacé avec l'organisation. Même durée que les journaux d'accès du proxy et le journal des décisions de l'opérateur (`docs/retention.md`), dans la fourchette de 6 mois à 1 an recommandée par la CNIL pour les journaux de traçabilité. Aucune adresse IP n'y est enregistrée (le client est identifié par son identifiant OAuth). Décision du mainteneur du 15 décembre 2026 (« selon les normes standard et compatible avec nos CGU »). À ajouter dans `src/lib/retention.ts` (source unique, vérifiée par un test) au lot 3 |
| Contenu du journal | Outil, organisation, utilisateur, client, nombre d'éléments, horodatage ; jamais le contenu des réponses |
| Enregistrement des clients | CIMD, plus préenregistrement si nécessaire ; pas de DCR |
| Droits | `read:events`, `read:registrations`, `read:contacts`, `read:answers` ; `draft:messages` arrive avec le lot 4 (brouillons), jamais annoncé avant |

## Lot 1 : connecteur public (fait sur la branche)

- Adresse : `POST /api/mcp/docs`, sur le site principal seulement (404 sur l'hôte d'une organisation, staging ou un hôte inconnu, comme `/llms.txt`).
- Trois outils en lecture seule, chacun avec un titre et `readOnlyHint` : `search_documentation`, `read_page`, `list_pages`.
- Source unique : `markdownForPath` (`src/lib/markdown-pages.ts`), le même constructeur que `/llms-full.txt` et les variantes `.md`. Une page qui n'y est pas publiée n'est pas lisible par le connecteur.
- Garde-fous : 60 appels par minute et par adresse, corps de 16 Ko au plus, page coupée à 60 000 caractères, sans état ni session, aucune lecture en base hors la limite d'appels.
- Code : `src/lib/mcp-public.ts` (pur), `src/lib/mcp-public-server.ts`, `src/app/api/mcp/docs/route.ts`, avec leurs tests.
- Reste avant une éventuelle mise en ligne : l'annoncer dans `/llms.txt` et la documentation, l'essayer avec l'inspecteur MCP et comme connecteur personnalisé, décision du mainteneur.

## Lot 2 : autorisation (fait sur la branche)

- Tables : `McpGrant` (un accès par organisateur et assistant), `McpAuthCode` (code à usage unique, 60 s), `McpToken` (jetons d'accès 30 min et de renouvellement 30 jours, empreintes SHA-256 seulement, famille limitée à 90 jours), `McpAccessLog` (365 jours, sans contenu ni adresse IP) ; colonne `Organization.mcpEnabled`.
- Adresses : métadonnées `/.well-known/oauth-protected-resource/api/mcp` et `/.well-known/oauth-authorization-server`, consentement `/admin/assistants/autoriser`, jetons `/api/oauth/token`, révocation `/api/oauth/revoke`, point MCP `/api/mcp` (un seul outil au lot 2 : `get_connection`).
- Paramètres : page « Assistants IA » (`/admin/settings/assistants`) : interrupteur du propriétaire (désactiver retire tous les accès), liste des assistants, retrait d'un accès (un organisateur retire le sien, un propriétaire n'importe lequel).
- Deux interrupteurs : `mcpEnabled` par organisation, et le réglage de plateforme `mcp.organiserConnector` de l'opérateur (`{"enabled": true, "since": "<date ISO>"}`, posé par `scripts/mcp-connector-switch.ts on`, jamais à la main : sans `since` il vaut fermé). **Tant que ce dernier n'est pas posé, toutes les adresses du connecteur organisateur répondent 404** : une mise en production du lot 2 reste inerte. `scripts/mcp-connector-switch.ts off` ferme et supprime tous les accès dans la même transaction ; les codes et jetons émis avant la dernière ouverture restent refusés (audit A4).
- Revues : accessibilité (7 points corrigés) ; revue de sécurité approfondie du 15 décembre 2026 (1 grave, 2 moyens, 6 mineurs, tous corrigés et couverts par un test) :
  - un nouveau consentement efface les codes et jetons de l'accès existant (sinon une famille volée revivait après un changement de mot de passe) ;
  - un outil absent de `TOOL_SCOPES` est refusé (« Unknown tool ») et un test vérifie que chaque outil enregistré y figure ;
  - une requête MCP ne contient qu'un message JSON-RPC (pas de lot) : un appel, un contrôle de droit, une ligne de journal ;
  - nettoyage quotidien des codes et jetons échus et du journal (`pruneMcpAuthorisations`, règles dans `src/lib/retention.ts`) : un jeton de renouvellement déjà utilisé part une fois échu, une famille entière quand plus aucun de ses jetons de renouvellement n'est valable, en une requête ;
  - corps des requêtes lus avec une limite en octets ;
  - rotation du jeton de renouvellement et émission de la nouvelle paire dans une même transaction ;
  - une erreur d'autorisation s'affiche chez nous, avec un lien de retour, au lieu d'une redirection automatique ;
  - organisation suspendue refusée ; garde SSRF étendue aux formes IPv6 qui contiennent une adresse IPv4 ;
  - `no-store` sur la réponse qui porte le code.

### Avant toute mise en service (décision du mainteneur)

- Sortie réseau : vérifié le 15 décembre 2026, la politique de la production (`k8s/networkpolicy.yaml`, `app-egress`) laisse déjà l'application joindre Internet (hors plages du cluster) : la lecture des documents de métadonnées des clients fonctionne sans changement.
- Lot 3 (outils de lecture), textes légaux, guide organisateur, puis le pentest interne du parcours complet et un audit indépendant, avant tout pilote.

## Lot 3 : outils de lecture (fait sur la branche)

- Outils (`src/lib/mcp-organiser-tools.ts`, `src/lib/mcp-organiser-server.ts`), tous en lecture seule, chacun avec son droit :
  - `list_events`, `get_staffing` (même calcul que « Où manque-t-il du monde ? »), `list_shifts` : `read:events` ;
  - `list_registrations` (prénom, nom, créneau, statut, présence ; ni coordonnées ni commentaire) : `read:registrations` ;
  - `get_registration_contacts` : `read:contacts` ; `list_volunteer_comments` (commentaires coupés à 280 caractères et marqués non fiables) : `read:answers`.
- Réglage du propriétaire `Organization.mcpPersonalDataAllowed`, désactivé par défaut : sans lui, `read:contacts` et `read:answers` ne sont ni proposés au consentement ni utilisables ; le désactiver les retire des accès existants (les réactiver ne les rend pas sans nouvel accord) ; une demande d'outil personnel répond « non autorisé par votre organisation » au lieu d'une nouvelle demande de consentement (pas de boucle).
- Lectures par le client limité à l'organisation, pagination en base (`skip`/`take`, ordre stable terminé par l'identifiant, total par `count`), effectifs comptés par la base (`groupBy`), au plus 2 000 créneaux et 50 lignes par rubrique du bilan ; personnes effacées et événements anonymisés jamais nommés.
- Plafonds : 100 éléments par appel ; 5 000 par organisation et par jour, réservés avant l'appel sous un verrou par organisation (`reserveMcpCall`, verrou consultatif PostgreSQL), puis le compte réel ; si le compte réel ne peut pas être écrit, la réservation reste.
- Erreurs : jamais de message interne renvoyé au client (message générique, erreur signalée) ; dates vérifiées comme vraies dates.
- Textes : politique de confidentialité, annexes I et II de l'accord de sous-traitance (version du 15 décembre 2026), guide organisateur `content/guide/assistants-ia.md` (`/doc/assistants-ia`), lignes du catalogue des fonctionnalités (statut « Option »). **Rédigés par Claude : à relire par le mainteneur.** La modification de l'accord de sous-traitance devra être annoncée à l'avance aux organisations avant la mise en production.
- Revues : accessibilité (rien à corriger) ; revue de sécurité du lot 3 (3 moyens, 5 mineurs, tous corrigés et couverts par un test) : plafond journalier atomique, commentaires derrière le réglage du propriétaire, requêtes bornées et paginées en base, erreurs génériques, comptage exact, retrait durable des droits personnels, pas de boucle de consentement, base simulée des tests rendue fidèle (pagination, ordre, comptage).

## Lot 4 : brouillons de messages (fait sur la branche, conception du 16 décembre 2026)

Principe : l'assistant prépare, l'organisateur relit et envoie lui-même depuis l'écran « Message » existant. Aucun envoi, aucune programmation, aucune notification push ne part d'un outil MCP.

- Droit `draft:messages`, libellé « Préparer des brouillons de messages, que vous relisez et envoyez vous-même ». Jamais proposé par défaut ; pas un droit de données personnelles (il n'en renvoie aucune), donc indépendant de `mcpPersonalDataAllowed`.
- Un outil, `draft_targeted_message` : `eventId`, `audience` (même sélecteur que l'écran « Message » : événement, rôle, créneau, secteur, liste d'attente, invités sans créneau ; identifiants pris dans les outils de lecture), `subject` (120 caractères), `message` (2 000). Mêmes contrôles qu'à l'envoi : créneau et secteur de cet événement, variables de modèle connues et à leur place. Réponse : l'identifiant du brouillon et une phrase qui dit que rien n'est parti et où l'organisateur le trouve ; ni liste ni nombre de destinataires.
- Table `McpMessageDraft` : organisation, événement (suppression en cascade), accès d'origine (`grantId`, mis à vide si l'accès disparaît : retirer un accès ou fermer le connecteur arrête l'assistant sans détruire le travail en attente), nom de l'assistant au moment du brouillon, objet, message, sélecteur d'audience (jamais une liste de destinataires), dates. Pas d'état : un brouillon envoyé ou écarté est supprimé. Un brouillon en attente expire après 30 jours (nettoyage quotidien), la rubrique affiche sa date d'expiration ; supprimé aussi avec l'anonymisation de l'événement.
- Destinataires toujours recalculés à l'envoi par la route d'envoi existante (`POST /api/admin/events/[id]/message`), avec l'audience que l'organisateur voit et confirme dans le formulaire (T2 : c'est sa sélection qui part, pas celle du brouillon). `draftId` s'ajoute à `messageSchema`, est envoyé explicitement par le formulaire, cherché dans l'organisation et l'événement, et le brouillon est supprimé dans la même transaction que l'historique et la file d'envoi : un second envoi du même brouillon (double clic, rejeu) est refusé. Programmer un brouillon passe par la route des messages programmés, qui le consomme de la même façon.
- Interface : sur l'écran « Message » de l'événement, une rubrique « Brouillons préparés par un assistant », affichée seulement s'il y en a, avec le nom de l'assistant et la date ; « Ouvrir » remplit tout le formulaire (audience, objet, message : le formulaire est remonté avec ces valeurs) et l'organisateur peut tout modifier ; si le créneau ou le secteur visé a disparu, le formulaire le dit et ne choisit pas d'audience à sa place (jamais de repli silencieux sur tout l'événement) ; « Supprimer » l'écarte. Le texte est non fiable : affiché en texte brut, avec la mention qu'il a été écrit par un assistant et peut contenir des erreurs ou des données recopiées. Pas de compteur sur la page de l'événement dans la première version.
- Limites : 10 brouillons par accès et par heure et 20 brouillons en attente par organisation, ce dernier compté sous verrou dans la transaction qui crée le brouillon ; les limites d'écriture refusent quand le magasin de limites ne répond pas (pas d'ouverture par défaut) ; outil déclaré dans `TOOL_SCOPES`, réservation et compte de 1 dans le plafond quotidien ; refus journalisés comme les autres (`outcome`).
- Journal : ligne d'accès MCP et entrée du journal de l'événement « Brouillon préparé par <assistant> » ; l'envoi garde son entrée habituelle au nom de l'organisateur.
- À mettre à jour : guide `assistants-ia`, `FEATURES.md` et `CATALOGUE.md` (statut « Option »), `docs/fonctionnalites.md` au moment de la release, modèle de menace (T2, E2, I5), règles de conservation, CHANGELOG ; vérifier captures et vidéos de l'écran « Message » (rubrique absente sans brouillon, donc a priori inchangées).
- Pentest ciblé avant fusion : brouillon d'une autre organisation ou d'un autre événement, créneau ou secteur étranger, brouillon falsifié ou rejoué à l'envoi, variables hors contexte, injection dans l'objet (retours à la ligne), avalanche de brouillons, accès révoqué.

Réalisé comme conçu, avec ces précisions : la rubrique des brouillons est une section à part avant « Écrire aux bénévoles » ; « Ouvrir dans le formulaire » recharge la page avec `?brouillon=<id>` (le formulaire repart du texte du brouillon) ; le journal de l'événement note aussi la suppression d'un brouillon ; la durée de 30 jours est `RETENTION_DAYS.mcpMessageDraft`. Limite connue : un brouillon vise un seul créneau ou un seul poste ; « dimanche après-midi au parking » sur plusieurs créneaux demande soit le poste entier, soit un brouillon par créneau.

## Suite envisagée : propositions de modifications (exemples du mainteneur, 16 décembre 2026)

Même principe que les brouillons : l'assistant propose, l'organisateur voit le changement et le confirme dans l'application ; rien ne change sans lui. Exemples donnés :

- « augmenter à 5 personnes la buvette de samedi pour les créneaux entre 17 h et 21 h » : places de créneaux existants ;
- « ajouter un poste vendredi après-midi pour faire les courses avant l'ouverture de la buvette à 16 h » : nouveau créneau ;
- « le bar du soir ne peut pas fonctionner à moins de 2 personnes » : minimum d'un créneau ;
- « le bar du samedi soir se prolonge jusqu'à 4 h au lieu de 2 h, il faudra du monde et l'équipe de rangement décale » : horaires de créneaux ; les personnes déjà inscrites n'ont pas accepté le nouvel horaire, la proposition doit prévoir de les prévenir (un brouillon du lot 4) plutôt que de changer leur engagement sans rien dire ;
- « demander aux bénévoles s'ils ont un régime particulier pour l'équipe cuisine » : question du formulaire d'inscription (avec une liste de questions types : régime, allergies, repas, t-shirt, transport et covoiturage, compétences, âge pour le bar, hygiène pour la cuisine, contact d'urgence ; les questions de santé restent facultatives et disent à quoi elles servent) ;
- « dimanche, concert sur la place de 14 h à 16 h » : élément du programme public de l'événement ;
- « le responsable du bar ce soir sera Boris, déjà membre » : responsable de poste, qui donne des droits.

Cible plus large (mainteneur, 16 décembre 2026) : créer un événement de A à Z par la conversation, avec des allers-retours avant qu'il existe. L'assistant construit un projet d'événement (informations, postes et secteurs, créneaux et places, minimums, questions d'inscription, responsables, programme, messages), le montre, le corrige sur demande, puis l'organisateur le crée en un clic depuis l'application, comme l'assistant de création actuel. Les cas à couvrir se tirent des événements réels de la production (structure seulement : nombre de jours, postes, secteurs, créneaux de nuit, minimums, questions, invités sans créneau), lus en lecture seule et sans données personnelles, après accord du mainteneur.

Inventaire de la production (16 décembre 2026, lecture seule, agrégé, aucun nom) :

- 494 événements avec au moins un créneau. 331 durent plus d'un jour, 130 plus de 14 jours (saisons, permanences). Médiane de 14 créneaux et 4 postes ; 10 % dépassent 77 créneaux.
- Usage : 161 avec un minimum par créneau, 117 avec la liste d'attente, 91 avec des créneaux de nuit (fin après minuit), 117 avec des créneaux récurrents, 81 avec les secteurs, 49 avec validation, 30 avec des créneaux réservés (âge, étiquettes, réponse, affectation seule), 30 avec des questions, 34 avec des responsables de secteur, 60 avec une fenêtre d'inscription.
- Questions : oui/non (souvent obligatoire : cotisation, repas, photos), texte libre (ce qu'on apporte, compétences), choix multiples (pâtisseries, t-shirt, sandwich), nombre (personnes d'une famille), questions de suivi.
- Postes les plus courants : buvette, rangement, caisse, montage, bar, démontage, accueil, mise en place, billetterie, animation enfants, grillades, ravitaillement, cuisine, inscriptions et dossards, signaleurs.

Ce qui change avec le temps (journal des organisateurs) : la plupart des modifications de créneaux tombent dans le dernier mois et la dernière semaine (places, horaires, nom du poste, date, minimum, annulation), jusque pendant l'événement. Les invitations partent surtout la dernière semaine, les messages la dernière semaine et pendant. Les secteurs et les questions se créent plutôt tôt. 403 événements sur 449 ont été édités sur 1 à 4 jours avant leur début, quelques-uns sur plus de 20. L'assistant doit donc savoir modifier un événement existant aussi bien que le créer, et prévenir les inscrits quand un horaire ou un poste change.

À cadrer avant de coder : un droit par famille (`propose:shifts`, `propose:questions`…), l'écran de confirmation qui montre l'avant et l'après, ce qui se passe pour les inscrits d'un créneau modifié, et un modèle de menace propre (une proposition peut retirer des places ou donner des droits).

## Lot 5 : propositions de modifications (conception du 16 décembre 2026, revue par Codex ; 5a, 5b et 5c faits sur la branche)

Principe : l'assistant construit une proposition et la revoit avec l'organisateur autant de fois qu'il faut dans la conversation. L'organisateur la relit ensuite dans l'application et l'applique d'un clic. Rien ne change dans l'événement avant ce clic, et rien n'est publié : un événement créé ainsi reste en brouillon. Cela respecte « affectation et publication sans validation explicite de l'organisation : pas construit » de `PRODUCT.md`, et sert les capacités 1 et 2 (créer un événement, construire vite postes et créneaux).

### Droit

Un sixième droit, `propose:changes` : « Proposer des changements d'événement, que vous relisez et appliquez vous-même ». Jamais par défaut. Le cadrage fixait « cinq droits au plus » : ce lot le porte à six (**décision du mainteneur attendue**). Il ne crée aucun rôle. Appliquer demande, au moment du clic, la permission actuelle de l'organisateur sur l'événement.

### Découpage

- **5a, le moteur et le planning d'un événement existant** : créer des créneaux ; modifier un créneau (date, début, fin, nuit comprise, libellé, places, minimum, liste d'attente, validation, secteur, consignes) ; créer ou renommer un secteur. Au plus 100 opérations par proposition. C'est ce qui change le plus dans l'historique de la production.
- **5b, la création de A à Z** : les mêmes opérations, plus les champs de l'événement (titre, dates, lieu, description, consignes publiques, fenêtre d'inscription, téléphone obligatoire, délai d'annulation). L'événement est créé en brouillon.
- **5c, les questions d'inscription**, avec les types et règles du formulaire existant (archivage, suivis, réponses déjà données, postes réservés), sans en faire un constructeur de formulaires.
- **Plus tard, après décision produit** : l'annulation d'un créneau (elle annule des inscriptions, clôt des échanges, peut dépublier l'événement et envoie des notifications), le changement de poste d'un créneau qui a des inscrits, le renommage d'un poste, les responsables de secteur, les récurrences, les lieux et les pages. Le concert du dimanche n'a pas d'objet dans le produit : l'assistant le met dans la description ou les consignes publiques.

### Modèle

Table `McpChangeProposal` : organisation, événement (vide pour une création, en 5b), accès (`grantId`, mis à vide à la révocation : la proposition reste, l'écran dit « accès retiré depuis »), nom de l'assistant, liste d'opérations (JSON validé par un schéma zod strict), révision (entier, +1 à chaque remplacement), condensat SHA-256 des opérations normalisées, et pour chaque champ touché sa valeur de départ. Expiration 30 jours. Pas d'état : la ligne est supprimée à l'application, au rejet ou à l'expiration. Le nom « proposition » existe déjà pour les affectations (#1172) : l'interface dit « Changements proposés par un assistant ».

Les opérations désignent un objet existant par son identifiant (lu avec `list_shifts`, `list_sectors`) et un secteur créé dans la même proposition par une clé locale (`ref`). Une `ref` est définie avant d'être utilisée, une seule fois ; seuls les secteurs en ont, donc pas de cycle. Deux opérations sur le même créneau sont refusées.

### Outils

- `propose_event_changes` : `eventId`, les opérations, et `proposalId` pour réviser une proposition en attente du même accès. Le serveur vérifie l'organisation, l'événement, le droit effectif et l'appartenance de chaque identifiant et de chaque `ref`, puis valide comme l'application (horaires, places ≥ minimum, places ≥ inscrits actifs, secteur de l'événement, bornes des textes). Il renvoie les problèmes opération par opération, ou un aperçu calculé par le serveur (« 3 créneaux ajoutés, 4 plus longs, dont 2 avec des inscrits ») et `proposalId` avec sa révision. Rien n'est appliqué.
- `list_sectors` (lecture, `read:events`).
- Pas de résumé libre écrit par l'assistant : ce qu'on montre est calculé à partir des opérations validées et des valeurs réelles. Pas d'outil d'application.

### Relecture et application

- Les propositions en attente sont listées sur l'aperçu de l'événement. Un écran par proposition, groupé par secteur puis par poste, paginé : avant → après pour chaque champ, créneaux ajoutés. Pour chaque créneau modifié qui a des inscrits : leur nombre, et les effets réels (horaire qui change, échanges en cours clos, charge de travail). Rien de ce que l'assistant a écrit n'est interprété : texte brut, signalé comme écrit par un assistant.
- Le bouton « Appliquer » envoie l'identifiant, la révision et le condensat affichés. La transaction :
  1. consomme la proposition (`deleteMany` sur identifiant, révision et condensat, organisation, événement, non expirée ; refus si le compte n'est pas 1, donc ni double clic, ni rejeu, ni révision passée en douce) ;
  2. prend le verrou de l'événement, puis verrouille les créneaux touchés dans l'ordre de leur identifiant (`FOR UPDATE`, le même protocole que les inscriptions dans `registration-capacity.ts`) ;
  3. compare chaque valeur de départ enregistrée avec la valeur actuelle, et recalcule les inscrits actifs et les effets. Si quelque chose diffère de ce qui a été affiché, tout est annulé et l'écran dit quoi : l'organisateur relit de nouveau, ou l'assistant refait sa proposition ;
  4. applique les opérations par les fonctions métier communes, journal et file d'envoi dans la même transaction ; les envois partent après le commit.
- Pour chaque créneau modifié qui a des inscrits, l'application crée dans la même transaction un brouillon de message du lot 4 (audience : ce créneau, texte proposé par le serveur, modifiable). Ces brouillons ne comptent pas dans la limite de 20 en attente, mais sont regroupés : un par créneau, au plus 20 par proposition, sinon la proposition est refusée à la validation. L'écran le dit avant le clic : les inscrits ne sont prévenus que quand l'organisateur envoie.
- « Rejeter » supprime la proposition sans rien changer. Le journal de l'événement note chaque changement comme fait par l'organisateur, avec la mention de la proposition et de l'assistant.

### Code à préparer

La logique de création et de modification d'un créneau vit aujourd'hui dans les routes (autorisation, lectures, transaction, journal, envoi après réponse mêlés). Elle est extraite en fonctions métier qui prennent un client de transaction et un contexte d'autorisation explicite, écrivent mutations, journal et file d'envoi dans la transaction reçue, et laissent l'envoi après commit à l'appelant. Les routes deviennent des adaptateurs, et un test vérifie qu'elles se comportent comme avant.

### Garde-fous

- Aucune inscription supprimée ou modifiée en 5a ; réduire les places sous les inscrits actifs (statuts qui comptent pour la capacité, comme `registration-capacity.ts`) est refusé.
- Limites : 10 propositions ou révisions par accès et par heure (refus si le compteur ne répond pas), 20 en attente par organisation sous verrou, 100 opérations, 1 élément du plafond quotidien par appel.
- Un événement anonymisé ou terminé (date de fin passée, dans le fuseau de l'organisation) refuse les propositions, à la validation et à l'application. Une proposition expirée pendant la relecture ne s'applique pas.
- Toutes les données lues par l'assistant (noms, consignes, commentaires) restent non fiables ; l'aperçu serveur est ce qui fait foi.
- Modèle de menace : nouvelles lignes pour une proposition qui retire des places, change l'horaire d'inscrits, vise un autre événement ou une autre organisation, ou est révisée pendant la relecture. Tests : identifiants étrangers ou périmés, `ref` mal formées, double application, révision concurrente, inscription concurrente jusqu'au commit, isolation entre organisations pour chaque nouvelle route.

### 5a réalisé (16 décembre 2026)

Fait comme conçu, avec ces écarts :

- Le secteur d'un créneau appartient à son poste (`newShiftsSector`) : 5a ne déplace pas un créneau d'un secteur à l'autre. `create_shift` ne choisit un secteur que pour un nouveau poste ; pour un poste existant, il doit être celui du poste.
- Pas de brouillon du lot 4 pour les inscrits d'un créneau dont l'horaire change : l'application envoie l'email habituel « créneau modifié » (le même qu'une modification à la main), si l'organisateur garde la case cochée. La liste suit la route existante.
- L'écran de relecture n'est pas paginé : au plus 100 opérations, un tableau pour les créneaux ajoutés, une carte par créneau modifié (jour et horaires en une seule ligne avant → après). Il relance les vérifications à l'affichage : une proposition que l'événement a dépassée le dit et ne peut plus qu'être rejetée.
- Après application, la proposition est supprimée ; le journal de l'événement garde chaque changement et une ligne « proposition appliquée » avec l'assistant.
- Code : `mcp-change-proposals.ts` (opérations, vérifications, état de départ), `mcp-change-propose.ts` (outil), `mcp-change-apply.ts` (application, rejet), `mcp-change-review.ts` (vue), `shift-create.ts`, `shift-update.ts` et `createSectorInTx`/`updateSectorInTx` partagés avec les routes.

### 5b réalisé (17 décembre 2026)

Fait comme conçu, avec ces choix :

- Un outil à part, `propose_new_event`, sous le même droit `propose:changes` (libellé élargi : « Proposer des événements et des changements de créneaux et de secteurs, que vous relisez et appliquez vous-même »). `propose_event_changes` refuse `create_event`.
- La proposition n'a pas d'événement (`McpChangeProposal.eventId` vide). Sa première opération est `create_event`, une seule fois ; suivent `create_sector` et `create_shift` (secteur par `sectorRef` seulement). Pas de modification : rien n'existe encore.
- Champs de l'événement : ceux de la liste du découpage, validés par les mêmes règles que le formulaire (titre et adresse réservée, ordre des dates, fenêtre d'inscription en heure locale de l'organisation). Aucun champ de publication ; un événement dont la date de fin est passée est refusé. Les secteurs suivent le réglage de l'organisation pour les nouveaux événements, noté dans l'état de départ et revérifié à l'application.
- Relecture : rubrique « Événements proposés par un assistant » de la liste des événements, page `/admin/events/proposed/<id>`. « Créer l'événement en brouillon » crée l'événement par la fonction du formulaire (`event-create.ts`), puis ses secteurs et créneaux, dans une transaction. Le journal du nouvel événement garde chaque création et la ligne « proposition appliquée » ; une proposition rejetée ne laisse pas de trace dans un journal d'événement (il n'y en a pas), le journal d'accès du connecteur garde l'appel.
- Pas de prévenance : personne n'est inscrit à un événement qui n'existe pas encore.

### 5c réalisé (17 décembre 2026)

- Une opération `create_question`, dans `propose_event_changes` comme dans `propose_new_event`. Le droit reste `propose:changes`, libellé « Proposer des événements et des changements de créneaux, de secteurs et de questions, que vous relisez et appliquez vous-même ».
- Champs et normalisation du schéma de l'éditeur (`event-questions-schema.ts`) ; règles de la route de création : 5 questions actives au plus (celles de l'événement comprises), question de suivi d'une question Oui / non ou à choix sans parent (`parentId` existant ou `parentRef` créée avant dans la proposition), réponses qui l'affichent parmi les choix du parent, poste et postes à qui la poser parmi ceux de l'événement ou des créneaux de la proposition.
- Écart avec le découpage : seulement la création. Modifier, archiver ou réordonner une question existante, les réponses déjà données et les postes réservés restent dans l'éditeur, faits par l'organisateur : c'est là que ces règles vivent, et un assistant n'y apporte rien qu'une relecture ne demanderait pas autant.
- L'état de départ garde les identifiants des questions actives : une question ajoutée ou archivée entre-temps annule l'application. Les questions sont ajoutées à la fin, puis les suivis placés après leur parent (`normalisePositionsInTx`). Le journal note chaque `question.created`, comme l'éditeur.

### Essai de bout en bout du 17 décembre 2026 (staging, Claude Code)

Branche `feat/mcp-connector` à `2e9b478` sur le staging (`staging-2e9b478`), client `claude-code` préenregistré, une question par session (`claude -p`, modèle sonnet, outils du connecteur seuls), relecture et application par le mainteneur dans l'application.

Ce qui a marché :

- lecture : événements et 15 outils vus ; un brouillon préparé (lot 4) ;
- 5a : une proposition sur un événement existant (places, minimum, horaire, nouveau poste), acceptée au premier envoi, appliquée, journal complet (`shift.updated`, `shift.created`, `proposal.applied` au nom de Claude Code) ; une seconde proposition faite en session interactive, appliquée aussi ;
- 5b + 5c : un nouvel événement avec 5 créneaux et 4 questions (dont une question de suivi et une posée à un seul poste), accepté au premier envoi ;
- l'assistant signale ce qu'il ajoute de lui-même (description, libellés), relève les demandes qui ne changent rien, n'invente pas de lien ; un droit manquant est compris et expliqué.

Constats :

- **Où valider** (mainteneur) : valider dans l'application reste voulu, c'est le garde-fou ; mais il n'était pas évident de savoir où aller. Corrigé : les outils renvoient `eventTitle` et `reviewUrl`, et le tableau de bord (« Ce qui demande votre attention ») liste ce qui attend, sous le nom de l'événement.
- **Nom de l'événement** (mainteneur) : à afficher partout pour éviter les confusions. Corrigé : titre des pages de relecture, réponses des outils, tableau de bord.
- **Droits d'écriture** : la page de consentement ne montre que les droits demandés par le client. Claude Code demande d'abord ce qu'annonce la réponse 401 (`scope="read:events"`), puis un droit d'écriture seulement après un refus `insufficient_scope`. La réponse 403 demande bien l'union des droits du jeton et du droit requis, mais après « Clear authentication » le client repart de la réponse 401 : le jeton obtenu avait `read:events` et `propose:changes`, et avait perdu `read:registrations`, `read:answers` et `draft:messages`. Corrigé : un nouveau consentement du même organisateur pour le même assistant garde les droits donnés avant (`consentScopes`, `keptScopes`). La page de consentement les montre, marqués « déjà autorisé », et n'ajoute à la demande que ceux qu'elle a montrés et que l'accès détient encore, relu sous verrou (`FOR UPDATE`) : une révocation simultanée ne laisse rien. Le jeton porte l'ensemble (RFC 6749 §3.3, le champ `scope` de la réponse le dit). Écartés après un deuxième avis : des cases pour tous les droits autorisés (pousse à trop donner) et une réponse 401 qui annonce tous les droits (contraire au moindre privilège). Pour retirer un droit, l'organisateur retire l'accès puis autorise de nouveau.
- **Réviser depuis une nouvelle conversation** : réviser renvoie la liste complète des opérations, et aucun outil ne relisait une proposition en attente ; une nouvelle session a refusé de réviser plutôt que d'inventer. Corrigé : `list_proposals` et `get_proposal` (droit `propose:changes`), limités aux propositions en attente de l'assistant lui-même, les seules qu'il peut réviser. Les réponses de `propose_event_changes` et `propose_new_event` portent aussi `summary`, le même résumé que ces deux outils (`proposedReply`).
- **Testé ensuite le même jour** : le rejet d'une proposition (rien n'est créé), le refus d'application après un changement concurrent, la création du Marché de Noël (5 créneaux, 4 questions dans l'ordre), la révision depuis une nouvelle conversation, l'envoi d'un brouillon (le staging n'a pas de serveur d'envoi : les messages restent dans la file).

## Staging et clients préenregistrés

- Staging `https://staging.benevol.app` sur le serveur de production, isolé (`k8s/staging/README.md`) : pour l'essai de bout en bout avec un vrai client et le pentest.
- Clients préenregistrés par l'opérateur (`MCP_PREREGISTERED_CLIENTS`, tableau JSON de `{ client_id, client_name, redirect_uris }`) pour les clients qui ne publient pas de document de métadonnées (Claude Code, client de test) ; identifiants jamais des URL ; une liste invalide est ignorée en entier.

## Prochaine étape

Pentest interne fait le 15 décembre 2026 sur le staging : 22 contrôles sur 22, rapport dans `docs/mcp/pentest-2026-12-15.md`. La sortie réseau était déjà ouverte, aucun changement nécessaire.

Avant tout pilote : essai de bout en bout avec un vrai client sur le staging, puis audit indépendant. L'audit externe du 16 décembre 2026 tient lieu d'audit indépendant (décision du mainteneur du 16 décembre) ; ses constats A3, A4 et E3 sont corrigés. Le lot 4 (brouillons de messages) est fait sur la branche depuis le 16 décembre 2026.

Revue de sécurité des écritures (lots 4 et 5, réautorisation) le 17 décembre 2026 : deux lectures indépendantes, cinq constats corrigés et couverts par un test, dont un moyen (une question modifiée entre la relecture et l'application) ; six gardés sans correction, dont un choix d'interface laissé au mainteneur (`docs/mcp/revue-securite-2026-12-17.md`).
