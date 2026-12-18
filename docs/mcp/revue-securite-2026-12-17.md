# Revue de sécurité : écritures du connecteur MCP (brouillons et propositions)

- Cible : `origin/feat/mcp-connector` @ `78415d96`, les 35 commits depuis `52167334`, dernier commit lu par la revue du 16 décembre (`docs/mcp/revue-securite-2026-12-16.md`). Les constats de cette revue ne sont pas repris.
- Périmètre : les brouillons de messages (lot 4), les propositions de changements, leur relecture, leur application et leur rejet (lots 5a, 5b, 5c), la garde des droits à une nouvelle autorisation (#1760), la création d'un événement proposé sur le client de base (#1759), et les routes d'administration réorganisées pour partager leur code (`shift-create.ts`, `shift-update.ts`, `event-create.ts`, `sector-adoption.ts`).
- Date : 17 décembre 2026.
- Méthode : deux lectures statiques indépendantes du même diff, sans échange entre elles (un agent Claude, Codex en lecture seule). Chaque constat retenu a ensuite été vérifié dans le code puis reproduit par un test qui échoue avant la correction et passe après. Trois d'entre eux sur une vraie base Postgres (un conteneur jetable, les migrations de la branche, `npm run test:integration`).
- Niveau de preuve : « reproduit » veut dire qu'un test le montre ; « lu » veut dire constaté dans le code, sans exécution.

## Constats corrigés

### R1. Une question de suivi proposée pouvait se rattacher à une question modifiée depuis la relecture (moyen, reproduit)

Le point de départ d'une proposition qui ajoute des questions ne gardait que les identifiants des questions existantes. L'organisateur relit « Combien de places ? », posée si l'on répond « Oui » à « Venez-vous avec un véhicule ? ». Un autre organisateur renomme ensuite cette question « Avez-vous besoin d'une place de parc ? » en gardant ses choix. L'application passait : la question de suivi se retrouvait sous une question que personne n'avait relue avec elle.

Correction : le point de départ garde, pour chaque question active, son identifiant et une empreinte de son libellé, de son type, de ses choix et de sa question parente (`questionBaseline` dans `src/lib/mcp-change-proposals.ts`). Une question changée entre la relecture et le clic rend la proposition « plus applicable », comme un créneau changé. Les propositions déjà enregistrées avec l'ancien format ne passent plus : il faut les refaire (fonction pas encore en production).

Tests : `mcp-question-proposals.test.ts` (l'empreinte change avec chaque champ) ; `mcp-proposal-apply.int.test.ts` (la question renommée sur Postgres : refus, rien d'écrit, la proposition reste).

### R2. Un code d'autorisation rejoué au même moment pouvait laisser une paire de jetons valide (faible, reproduit)

Le rejeu d'un code déjà échangé supprime les jetons émis avec lui (OAuth 2.1, 4.1.3). Mais la réservation du code, la suppression au rejeu et l'émission des jetons étaient trois requêtes séparées. Un rejeu arrivé entre la réservation et l'émission ne trouvait rien à supprimer, puis le premier échange émettait sa paire. Il faut avoir intercepté le code et le présenter dans la même fraction de seconde que le client légitime.

Correction : l'émission et le rejeu prennent le verrou de la ligne du code (`FOR UPDATE`). Un rejeu vide la famille du code ; l'émission ne se fait que si la famille est toujours la sienne. Selon l'ordre, soit le rejeu supprime la paire déjà émise, soit le premier échange n'émet rien.

Tests : `mcp-oauth-store.test.ts` (un rejeu glissé entre la réservation et l'émission : aucun jeton ; un rejeu après l'échange : la paire est supprimée) ; `mcp-access-revocation.int.test.ts` (le verrou et la suppression sur Postgres).

### R3. Une question de suivi qui devait changer de place empêchait d'appliquer la proposition (faible, reproduit)

Sur un événement existant, une question de suivi est rangée juste après sa question parente. Quand la parente n'était pas la dernière, le rangement modifiait la position de la nouvelle question par `update`. Le client limité à l'organisation vérifie un `update` par une lecture faite hors de la transaction, où la question créée un instant avant n'existe pas encore : `TenantAccessError`, réponse 500, la proposition ne pouvait jamais s'appliquer. Même cause que #1759. Aucune écriture hors de l'organisation : tout était annulé.

Correction : `updateMany` filtré par identifiant et événement dans `normalisePositionsInTx` (`src/lib/question-follow-up-data.ts`). Les autres écritures d'une seule ligne de l'application d'une proposition (secteurs, créneaux modifiés, événement) portent sur des lignes qui existaient avant la transaction.

Test : `mcp-proposal-apply.int.test.ts` (une question de suivi d'une question qui n'est pas la dernière, sur le client limité à l'organisation).

### R4. Un nouvel événement proposé prenait une adresse suffixée si une autre organisation avait la même (info, reproduit)

Depuis #1759, la création d'un événement proposé passe par le client de base. La recherche d'une adresse déjà prise (`createEventRecord`) n'y était plus limitée à l'organisation : un « Vide-grenier » d'une autre organisation donnait `vide-grenier-1797…` au lieu de `vide-grenier`. Rien n'était lu ni écrit de l'autre organisation : l'adresse est unique par organisation, seule l'existence d'un événement de même adresse influençait le résultat.

Correction : la recherche nomme l'organisation (`src/lib/event-create.ts`). Test : `mcp-proposal-apply.int.test.ts`.

### R5. Un nouvel événement proposé ne comptait pas comme activité de l'organisation (info, lu)

Le client limité à l'organisation note l'activité de l'organisation à chaque écriture (#811). La route de création d'un événement proposé utilise le client de base et ne la notait pas. Correction : la route l'appelle elle-même après la création. Test : `assistant-proposal-new-event-route.test.ts`.

## Constats gardés, sans correction

- **Une nouvelle autorisation garde les droits d'écriture déjà donnés** (faible, lu). Depuis #1760, un client qui ne demande que `read:events` reçoit aussi les droits déjà accordés à ce même client par cet organisateur. Pas d'élévation : seuls les droits encore présents dans l'accès sont gardés, sous verrou, et la page de consentement les montre, marqués « déjà autorisé ». Le risque restant concerne un client public préenregistré comme Claude Code (redirection locale, n'importe quel port) : un autre programme du même poste peut se présenter comme lui. Il obtient alors les droits d'écriture déjà donnés, à condition que l'organisateur clique « Autoriser » dans son navigateur. Piste si le mainteneur le souhaite : des cases pour ne pas garder un droit d'écriture ou personnel. C'est un choix d'interface, à décider.
- **Les propositions et brouillons d'un assistant dont l'accès est retiré restent applicables** (info, lu). Voulu : l'accès est mis à vide, la proposition reste, la relecture le dit, et seul un organisateur peut l'appliquer.
- **Réviser une proposition repousse son expiration de 30 jours** (info, lu). Une proposition révisée sans fin n'expire pas. Sans effet sur la sécurité : le plafond de 20 propositions en attente par organisation et la vérification complète à l'application restent.
- **Le plafond de 5 questions peut être dépassé de peu par concurrence** (faible, lu, non tracé jusqu'au bout). L'ajout d'une question par l'éditeur du formulaire compte sans prendre le verrou de l'événement que prend l'application d'une proposition. Un ajout simultané des deux côtés peut donner 6 questions. Une règle de produit, pas une limite de sécurité.
- **Une proposition enregistrée que le schéma ne reconnaît plus donne une page 500** (faible, lu). Les deux pages de relecture lisent les opérations par `parse`. Cela n'arriverait qu'après un changement du schéma des opérations ; la correction touche l'interface et passera par une revue d'accessibilité.
- **Les outils de proposition, avec le seul droit `propose:changes`, confirment des noms et des identifiants de l'organisation** (info, lu) : titres d'événements, noms de secteurs, nombre d'inscrits dans les erreurs. Ce sont des données de niveau `read:events` de la même organisation.

## Contrôlé, rien trouvé

- **Isolation entre organisations** : création, révision et relecture d'une proposition filtrées par organisation et par l'accès qui l'a faite ; application et rejet filtrés par identifiant, organisation et événement. La création d'un événement proposé sur le client de base reste dans l'organisation de la session : l'événement est créé avec elle (après la copie des champs), une proposition de nouvel événement ne peut toucher aucun créneau, secteur ou question existant, et une question parente d'un autre événement est refusée deux fois.
- **Vérification puis écriture** : la proposition est lue et consommée dans la transaction (révision, condensat, expiration), puis l'événement et les créneaux touchés sont verrouillés dans l'ordre de leur identifiant, les vérifications sont refaites et le point de départ est comparé sous ces verrous. Pas de cycle de verrous trouvé.
- **Qui applique** : niveau organisateur seulement, l'accueil refusé ; les nouvelles routes POST et DELETE sont sous `/api/admin`, donc soumises au contrôle d'origine et de JSON existant.
- **Brouillons** : l'envoi ou la programmation supprime le brouillon dans la même transaction, pas l'essai à blanc ; les destinataires viennent de l'audience choisie par l'organisateur, jamais du brouillon ; objet sur une ligne, modèles validés.
- **Texte de l'assistant affiché ou envoyé** : aucun HTML brut dans les nouveaux écrans ; le courriel `shift_modified` échappe le libellé du créneau et le titre de l'événement ; ce que montre la relecture est calculé à partir des opérations enregistrées, pas du texte libre de l'assistant.
- **Limites** : 100 opérations par proposition ; 10 propositions ou révisions par accès et par heure (refus si le compteur ne répond pas) ; 20 propositions en attente par organisation, sous verrou ; limites de débit par accès, par organisation et par adresse.
- **Droits par outil** : `TOOL_SCOPES` couvre chaque nouvel outil.
- **Routes d'administration réorganisées** : `POST /api/admin/shifts`, `PATCH /api/admin/shifts/[id]` et `POST /api/admin/events` gardent les mêmes contrôles, verrous, protection de la charge, fins d'échanges, notifications et champs journalisés.

## Limites

Revue statique, complétée par des tests ciblés : pas de campagne automatisée ni de test sur le staging pour les corrections de ce jour. La revue du 16 décembre et le pentest du 15 décembre couvrent la partie lecture, l'authentification et la sortie réseau.
