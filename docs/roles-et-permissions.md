# Rôles et permissions

Cinq profils, auxquels s'ajoute l'accès accueil limité à un événement (#1142). Les trois profils
d'administration ont un compte (email + mot de passe), comme l'accès accueil ; bénévoles et
responsables de secteur s'authentifient par un jeton dans l'URL, sans compte à créer.

| Profil | Authentification | Périmètre |
|--------|------------------|-----------|
| Bénévole | aucune ; jeton unique par inscription | Ses propres inscriptions |
| Responsable de secteur | aucune ; jeton unique par désignation | Lecture seule du roster de son poste ou de son secteur (#186, #1169) |
| Organisateur (`organizer`) | email + mot de passe | Une organisation, sans l'équipe ni les paramètres sensibles |
| Propriétaire (`admin`) | email + mot de passe | Tous les droits sur une organisation |
| Super admin (`super_admin`) | email + mot de passe | Toutes les organisations |

Le rôle est stocké dans `AdminUser.role` : `admin` (valeur par défaut), `organizer`, `super_admin` ou `front_desk` (#1142, accès limité à un événement), imposé par la contrainte `AdminUser_role_check`.

## Qui peut quoi

| Action | Bénévole | Responsable | Organisateur | Propriétaire | Super admin |
|--------|:--------:|:-----------:|:------------:|:------------:|:-----------:|
| S'inscrire, gérer ses inscriptions par son lien personnel | oui | oui | — | — | — |
| Voir le roster de son poste ou de son secteur (lecture seule) | — | oui | oui | oui | oui |
| Événements, postes, créneaux, questions, pages, jalons | — | — | oui | oui | oui |
| Inscriptions, demandes, présences, liste d'attente | — | — | oui | oui | oui |
| Membres, invitations, import et export | — | — | oui | oui | oui |
| Messages ciblés, modèles, rappels manuels | — | — | oui | oui | oui |
| Journaux, exports, rapports | — | — | oui | oui | oui |
| Voir l'équipe, relancer un email en échec, email de test | — | — | oui | oui | oui |
| Inviter, retirer un admin, changer son niveau | — | — | — | oui | oui |
| Paramètres de l'organisation et des emails | — | — | — | oui | oui |
| Choisir sa propre langue (« Mon compte ») | — | — | oui | oui | — |
| Rejoindre ou quitter la bêta, activer les assistants IA et leur accès aux données personnelles | — | — | — | oui | oui |
| Donner ou retirer l'accès d'un assistant IA à son propre compte | — | — | oui | oui | — |
| Retirer l'accès d'un assistant IA donné par un autre admin | — | — | — | oui | oui |
| Créer, révoquer un accès accueil | — | — | — | oui | oui |
| Supprimer définitivement un événement archivé | — | — | — | oui | oui |
| Créer, désactiver, supprimer une organisation ; nouveautés produit | — | — | — | — | oui |

Un responsable de secteur est un bénévole désigné sur un poste ou un secteur : il garde ses droits de bénévole. Le super admin n'a les droits d'un propriétaire que dans l'organisation qu'il a choisie (voir [Super admin](#super-admin)). Colonnes Organisateur et Propriétaire : matrice `PERMISSIONS` de `src/lib/permissions.ts`.

## Sessions admin

Une session est un JWT NextAuth v5 (`src/auth.config.ts`, `src/auth.ts`), mais elle n'est pas figée à la connexion :

- à chaque appel de `auth()` côté serveur (pages admin, `requireOrgSession()`, `requireSuperAdmin()`), le compte est relu en base (`refreshAdminToken`, `src/lib/admin-session.ts`) : un compte supprimé ou désactivé, dont l'organisation est désactivée ou n'existe plus, perd l'accès immédiatement ; le rôle, l'organisation, l'email et le nom sont réévalués sans reconnexion ;
- `AdminUser.sessionVersion` est copiée dans le JWT à la connexion et incrémentée à chaque changement ou réinitialisation du mot de passe : toute session ouverte auparavant est alors refusée. La session depuis laquelle le mot de passe est changé se reconnecte aussitôt avec le nouveau mot de passe ;
- la connexion est limitée, sur 15 minutes, à 30 échecs par adresse IP et à 10 échecs par adresse IP pour une même adresse email ; au-delà de 5 échecs sur un compte, toutes adresses IP confondues, chaque tentative attend 1 s, puis 2 s, 4 s et au plus 8 s, sans jamais bloquer le compte. Une adresse inconnue ou un compte inactif coûte le même calcul bcrypt qu'un mauvais mot de passe. La vérification du mot de passe actuel (changement de mot de passe, profil du super admin) est limitée à 5 échecs par compte et 20 par adresse IP ;
- le super admin donne en plus un code à 6 chiffres d'une application d'authentification (TOTP), ou un code de secours. Tant qu'il ne l'a pas fait, la session ne porte ni rôle ni organisation : les pages mènent à `/admin/two-factor`, `requireSuperAdmin()` et `requireOrgSession()` répondent 401. Le code est redemandé après 12 heures. Détails, codes de secours et réinitialisation d'urgence : [Double authentification du super admin](double-authentification.md).

Le proxy (`src/proxy.ts`, la convention Next.js 16 qui remplace le middleware) ne fait qu'un premier filtrage sur les pages, à partir du JWT seul. Les contrôles faisant autorité sont côté serveur : les guards et `auth()` relisent le compte à chaque requête.

## Bénévole

- Accède aux pages publiques : liste des événements, page d'un événement (`https://<orgSlug>.benevol.app/<eventSlug>` ; en local, sans sous-domaine, `?org=<orgSlug>`), pages légales.
- S'inscrit sans compte. Chaque inscription reçoit un `editToken` unique, envoyé par email, qui ouvre `/my/[token]` pour consulter ses créneaux, annuler une inscription ou une demande, se retirer d'une liste d'attente, indiquer ses disponibilités, ajouter ses créneaux à son calendrier (fichier ponctuel, ou abonnement par une adresse en lecture seule dérivée du lien, #961) et activer les notifications du navigateur.
- Une invitation (`?token=` sur la page de l'événement) pré-remplit le formulaire ; elle est réutilisable, et une nouvelle invitation au même événement renvoie le même lien. Il n'y a pas de révocation individuelle : le lien cesse de fonctionner si le membre est désactivé ou l'événement supprimé.
- Une offre de liste d'attente se confirme via `/waitlist/[token]/confirm`, dans les 24 heures.
- Les endpoints publics à jeton ou sensibles sont limités par IP (`src/lib/rate-limit.ts`) : inscription, lecture, annulation, disponibilités, calendrier et renvoi du lien d'une inscription, demande de lien, confirmation de liste d'attente, page du responsable, push, mot de passe oublié, réinitialisation, vérification d'une invitation admin, lecture d'une invitation de membre (pré-remplissage). Les valeurs sont dans [api.md](api.md#limites-de-requêtes) ; l'inscription (`POST /api/public/registrations`) est limitée à 20 requêtes par heure. Les compteurs sont stockés dans PostgreSQL : ils sont communs à toutes les instances de l'application et survivent à un redémarrage.

## Responsable de secteur

Un admin peut désigner un ou plusieurs bénévoles responsables d'un poste (`Shift.roleName`) ou, sur un
événement qui utilise les secteurs, d'un secteur entier (`SectorLeader.sectorId`, #1169) — voir issue
[#186](https://github.com/pvollenweider/benevoles/issues/186). Une désignation porte l'un des deux exactement
(contrainte `SectorLeader_scope_check`). Un responsable de secteur couvre les postes qui sont dans son
secteur au moment de la requête (`src/lib/leader-scope.ts`) : un poste déplacé hors du secteur sort de sa
page et de ses emails, un secteur archivé ne couvre plus rien.

- Aucun compte : un `SectorLeader.token` unique, envoyé par email, ouvre `/leader/[token]`.
- Accès strictement lecture seule : liste des bénévoles inscrits ou en liste d'attente sur son périmètre
  (nom, email, téléphone, commentaire), groupée par créneau. Pas de validation ni d'annulation d'inscription,
  pas d'édition des créneaux — v1 volontairement minimale, pas de surface de mutation à sécuriser.
- Reçoit un email à chaque nouvelle inscription sur son périmètre (`sector_leader_new_signup`).
- Le lien n'expire pas : il reste valable tant que la désignation existe (retrait par un admin) et que l'événement n'est pas supprimé, y compris après l'événement.

## Admin d'organisation

Deux niveaux, pas davantage :

- **Propriétaire** (rôle stocké `admin`) : tous les droits de l'organisation.
- **Organisateur** (`organizer`) : les événements, postes, créneaux, inscriptions, présences, membres et leurs invitations, les messages, les exports et les journaux. Il voit la liste de l'équipe mais ne la gère pas, ne change pas les paramètres de l'organisation (nom, adresse publique (slug) et anciennes adresses, logo, titre public, fuseau horaire, convention, assurance, paramètres des emails, masquage de la liste « Premiers pas ») et ne supprime pas définitivement un événement.

La matrice route × méthode × niveau est `PERMISSIONS` dans `src/lib/permissions.ts`. Chaque route la respecte côté serveur (`requireOrgSession("owner")` pour les routes réservées aux propriétaires, 403 sinon), pas seulement en masquant l'interface. Un test vérifie que chaque route admin et chaque méthode y figurent, avec le bon appel. Un autre vérifie qu'un organisateur reçoit 403 sur chaque route réservée, sans qu'aucune donnée ne soit lue. Un changement de rôle s'applique aux sessions ouvertes dès leur requête suivante, car la session relit le rôle à chaque appel.

Routes réservées aux propriétaires (le reste de `PERMISSIONS` est ouvert aux organisateurs) :

| Route (`/api/admin/…`) | Méthode |
|------------------------|---------|
| `events/[id]` | DELETE |
| `settings/admins` | POST |
| `settings/admins/[id]` | PATCH, DELETE |
| `settings/notifications` | PATCH |
| `settings/organization` | PATCH |
| `settings/organization/slugs` | DELETE |
| `settings/organization/logo` | PUT, DELETE |
| `members/[id]/merge-preview` | POST |
| `members/[id]/merge` | POST |
| `events/[id]/front-desk-access` | GET, POST |
| `events/[id]/front-desk-access/[accessId]` | DELETE |
| `events/[id]/front-desk-access/[accessId]/resend` | POST |
| `settings/organization/beta` | PUT |
| `mcp/settings` | PATCH |

Fusionner deux fiches membre (#600) est irréversible et touche potentiellement tout l'historique de l'organisation : réservé aux propriétaires, comme la suppression définitive d'un événement. Un organisateur voit `members/[id]/merge-preview` et `members/[id]/merge` répondre 403 (`src/__tests__/security/role-permissions.test.ts`) et la page `/admin/members/[id]/merge` affiche un message au lieu du formulaire.

Les doublons possibles (#601, `members/duplicates/dismiss`) ne sont que des suggestions : voir la liste et ignorer une paire restent ouverts aux organisateurs, avec `requireOrgSession()` (niveau organisateur) comme le reste de la page Membres. Seul le lien **Comparer et fusionner** qu'une paire propose redirige vers la fusion elle-même (`members/[id]/merge`), réservée aux propriétaires comme ci-dessus.

### Assistants IA (connecteur MCP)

Le connecteur organisateur (#1742, [architecture.md](architecture.md#connecteur-mcp)) agit avec le compte d'un admin, en lecture et en préparation, jamais en envoi ni en modification directe :

- **Activer pour l'organisation** (`PATCH mcp/settings`, propriétaire) : `enabled` et `personalData` (contacts et réponses des bénévoles). Activer est une adoption de la fonction bêta « Assistants IA » : refusé si l'opérateur ne l'a pas ouverte ou si l'organisation n'a pas rejoint la bêta. Désactiver supprime toutes les autorisations de l'organisation et leurs jetons ; couper les données personnelles retire ces deux droits de tous les jetons.
- **Consentir** (`POST mcp/consent`, niveau organisateur) : chaque organisateur ou propriétaire autorise un assistant pour son propre compte, dans les limites de ses droits. Le super admin ne peut pas consentir (403), ni un compte accueil. Le consentement exige l'interrupteur de la plateforme et celui de l'organisation.
- **Retirer** (`DELETE mcp/grants/[id]`, niveau organisateur) : un organisateur retire seulement ses propres autorisations, un propriétaire (ou le super admin dans l'organisation choisie) n'importe laquelle de l'organisation ; une autorisation d'une autre organisation répond comme inconnue.
- **À chaque appel**, l'autorisation n'est valable que si les deux interrupteurs sont ouverts, l'organisation active et non suspendue, le compte actif, de niveau organisateur, pas super admin, toujours dans la même organisation, et si son mot de passe n'a pas changé depuis le consentement (`grantStillValid`, `src/lib/mcp-oauth-store.ts`).

Tests : `src/lib/__tests__/permissions.test.ts` (chaque route et méthode classée, avec `requireOrgSession("owner")` ou `requireOrgSession()` selon le niveau) et `src/__tests__/security/role-permissions.test.ts` (403 à un organisateur, aucune lecture en base). `accept-invite` est hors matrice (`PUBLIC_ADMIN_ROUTES`).

Un admin crée et gère les événements de sa propre organisation. Il peut archiver un événement ; un propriétaire peut ensuite le supprimer définitivement : la suppression est refusée (409) tant que l'événement n'est pas archivé, et exige la saisie du titre.

Isolation entre organisations :

1. `requireOrgSession()` (`src/lib/auth-guard.ts`) vérifie la session, résout l'organisation et refuse l'accès (403) si l'organisation d'un propriétaire ou d'un organisateur est désactivée. La vérification a lieu à chaque requête, pas seulement à la connexion.
2. Le client `db` renvoyé par le guard est un client Prisma étendu (`getOrgClient`, `src/lib/prisma-org.ts`) qui limite toutes les opérations à l'organisation, sur tous les modèles qui lui appartiennent (`Event`, `Volunteer`, `OrgLog`, `OrgSlugHistory`, `TargetedMessage`, `MessageTemplate`, `DuplicateDismissal`, `OrganizationLogo`, `AdminEventAccess` (#1142, dont l'événement et le compte doivent aussi appartenir à l'organisation à la création) directement ; `Shift`, `Registration`, `MemberInvite`, `EventPage`, `SectorLeader`, `EventMilestone`, `EventLog`, `EventQuestion`, `QuestionAnswer` via leur événement). `Organization`, `AdminUser`, `NotificationOutbox` et `PushSubscription` n'y sont pas : les routes qui les lisent filtrent explicitement par organisation. Les requêtes multi-lignes reçoivent le filtre ; les opérations par clé unique (`update`, `delete`, `findUnique`, `upsert`) vérifient d'abord à quelle organisation appartient la ligne ; les créations sont rattachées d'office à l'organisation ou refusées si l'événement visé n'en fait pas partie.
   Dans une transaction interactive (`db.$transaction(async (tx) => …)`), la transaction tourne sur le client de base et chaque opération de `tx` passe par les mêmes contrôles (`scopeTransaction`), lus dans la transaction elle-même : une ligne écrite plus tôt dans la même transaction est visible des contrôles, une ligne d'une autre organisation reste refusée, et un refus annule toute la transaction. Un client de transaction Prisma ne pouvant pas être étendu, c'est un enveloppement explicite, pas l'extension.
3. Le code admin ne peut pas importer le client brut `prisma` (règle ESLint `no-restricted-imports` sur `src/app/api/admin/**` et `src/app/admin/**`) ; les rares exceptions (`Organization`, `AdminUser`, contrôle volontairement inter-organisations d'un slug) sont annotées avec leur justification.
4. Les tests `src/__tests__/security/cross-tenant-isolation.test.ts` et `src/lib/__tests__/prisma-org.test.ts` vérifient l'isolation route par route et opération par opération.

**Écritures imbriquées.** Le client étendu inspecte `where` et les champs de premier niveau de `data`, mais ne parcourt pas les écritures imbriquées de Prisma (`connect`, `connectOrCreate`, `create`, `createMany`, `set`, `disconnect`, `update`, `updateMany`, `upsert`, `delete` sous un champ de relation) : elles partent dans la même requête, sans repasser par l'extension pour le modèle enfant. Une route qui écrirait `registrations: { connect: { id } }` avec un identifiant venu de la requête pourrait donc rattacher une ligne d'une autre organisation sans être vue. Règle : jamais de `connect`/`connectOrCreate` vers un identifiant fourni par la requête, et toute écriture imbriquée déclarée avec sa justification dans `src/lib/__tests__/prisma-nested-writes-guard.test.ts` ; le test échoue aussi sur une entrée périmée.

Toute nouvelle route admin doit ajouter son test d'isolation (voir [CONTRIBUTING.md](../CONTRIBUTING.md)).

Règles sur l'équipe :

- Seul un propriétaire invite, retire ou change le rôle d'un admin. Une invitation crée un organisateur, sauf si le rôle Propriétaire est choisi.
- L'organisation garde toujours au moins un propriétaire actif : le dernier ne peut être ni rétrogradé ni retiré.
- Un admin ne peut pas se retirer lui-même, ni retirer le dernier admin actif.
- L'invitation d'un admin envoie un lien d'activation valable 7 jours.

## Accès accueil limité à un événement

Un troisième rôle stocké, `front_desk` (#1142), existe dans le code sans être un niveau d'administration. Un propriétaire l'attribue depuis la section « Accès accueil » de la page Jour J d'un événement : la personne reçoit un compte inactif (nom, email, mot de passe choisi depuis un lien d'activation valable sept jours) et un droit sur ce seul événement.

- **Pas de niveau.** `hasLevel("front_desk", …)` répond faux aux deux niveaux : `requireOrgSession()` (les deux niveaux), `requireSuperAdmin()` et `getOrgContext()` refusent le rôle. `getOrgContext()` n'accepte d'ailleurs plus que les rôles qui atteignent le niveau organisateur.
- **Droit par événement.** Le modèle `AdminEventAccess` (un compte, un événement, `organizationId` dénormalisé, `createdById`, `expiresAt`, `revokedAt`) porte le droit. `loadFrontDeskGrant()` (`src/lib/front-desk-access.ts`) ne le reconnaît que si la ligne existe pour ce compte et cet événement dans cette organisation, que le compte est toujours un compte accueil actif de l'organisation, que l'événement lui appartient et n'est pas archivé, que le droit n'est ni révoqué ni expiré, et que l'événement n'est pas terminé (`isGrantLive`). La fin de l'événement se calcule dans le fuseau de l'organisation : fin du dernier jour, avec une tolérance fixe jusqu'à 06:00 le lendemain matin pour un créneau de nuit qui se prolonge. Le droit est relu à chaque requête, et l'échéance de l'événement l'emporte sur un `expiresAt` plus lointain : déplacer l'événement ne prolonge jamais un accès au-delà de sa fin. Un droit ne change jamais d'organisation, d'événement ni de compte : le client limité à l'organisation refuse toute mise à jour (`update`, `updateMany`, branche de mise à jour d'un `upsert`) qui nomme l'un des trois, y compris par une relation imbriquée ; seuls `revokedAt` et `expiresAt` changent.
- **Un seul contrôle l'accepte.** `requireFrontDeskOrOrganizer(eventId)` (`src/lib/auth-guard.ts`) laisse passer un organisateur, un propriétaire ou le super admin comme `requireOrgSession()`, et un compte accueil seulement avec un droit valide sur l'événement du chemin ; il renvoie la même session et le même client limité à l'organisation, plus `access` (`"organizer"` ou `"front_desk"`).
- **Deux routes, pas davantage** (`FRONT_DESK_ROUTES` dans `src/lib/permissions.ts`) : `GET events/[id]/day-of` et `POST events/[id]/registrations/bulk`. Sur la seconde, un compte accueil n'a que les six actions de présence (`check_in`, `undo_check_in`, `mark_absent`, `undo_absent`, `mark_left_early`, `undo_left_early`) ; toute autre action répond 403 avant la lecture de l'événement ou d'une inscription. Chaque inscription doit appartenir à l'événement du droit, sinon rien n'est écrit. Les quatre routes de gestion (`GET`/`POST events/[id]/front-desk-access`, `POST …/[accessId]/resend`, `DELETE …/[accessId]`) sont réservées aux propriétaires.
- **Création et gestion.** Une nouvelle adresse crée le compte `front_desk` inactif et son droit dans la même transaction que l'email d'invitation ; les emails de nouveautés sont coupés d'office et l'activation n'envoie pas l'email de bienvenue des organisateurs. Une adresse déjà portée par un compte accueil de cette organisation réutilise ce compte et rouvre le droit, avec un nouvel email seulement tant que le compte n'est pas activé. Toute autre adresse (propriétaire, organisateur, super admin, compte d'une autre organisation) reçoit le même refus neutre, sans révéler si elle a un compte. La limite est de 20 invitations par jour et par organisation (`FRONT_DESK_INVITES_PER_DAY`). Révoquer ferme l'accès immédiatement et garde le compte, sans toucher à la session : le droit est relu par le contrôle à chaque requête, donc la requête suivante est refusée (403) avec une session toujours valide ; la personne voit le message de fin d'accès sur la page restée ouverte, puis « Mes accès » lui dit qu'aucun accès n'est en cours. Chaque action est écrite au journal de l'événement avec le propriétaire qui l'a faite.
- **Fin de vie du compte.** Quand tous ses accès sont terminés, le compte est effacé par le nettoyage quotidien 90 jours après la fin du dernier (`frontDeskAccountPurgeDecision` dans `src/lib/front-desk-access.ts`, purge dans `src/lib/front-desk-purge.ts`) ; ses droits partent avec lui par la cascade, sa ligne disparaît du panneau « Accès accueil » et le décompte des accès en cours suit. Le journal de l'organisation garde une entrée système qui dit « un compte d'accès accueil » et le titre de l'événement, jamais le nom ni l'adresse de la personne. Un compte jamais activé suit la même règle. Le propriétaire peut donc rouvrir un accès pendant ces 90 jours ; ensuite, la personne est invitée de nouveau.
- **Pages.** Une session accueil ouvre sa page d'arrivée, `/admin/front-desk` (ses droits vivants, ou une phrase s'il n'en reste aucun), la page Jour J de chaque événement auquel elle a un droit, `/admin/front-desk/events/<id>` (son propre `<main>`, son propre `<h1>`, sans les autres pages de l'événement, sans « Ajouter un besoin » ni filtre Secteur), et les pages qui n'exigent aucune session, rien d'autre. Ces pages sans session (`SESSIONLESS_ADMIN_PAGES` : connexion, activation d'une invitation, mot de passe oublié et sa réinitialisation, réactivation d'un espace, « Conserver mon organisation ») restent ouvertes volontairement : chacune exige ses propres identifiants ou son propre jeton et répond de la même façon à un visiteur déconnecté, une session accueil n'y gagne donc rien. Le proxy renvoie vers la page d'arrivée d'après le jeton, dans `handle()` (`src/proxy.ts`), après les redirections d'hôte canonique et le contrôle d'origine ; le rappel `authorized` de `src/auth.config.ts` ne porte pas cette règle, car une réponse renvoyée là contournerait `handle()`. Ensuite, la mise en page de l'administration n'affiche ni navigation ni nom d'organisation pour ce rôle, et chaque page passe par `getOrgContext()` ou refuse le rôle elle-même (`/admin/account`). La règle est dans `src/lib/front-desk-pages.ts`. Pendant qu'une page Jour J est ouverte, une réponse 403 (lecture ou action) démonte le tableau et affiche, avec le focus, « Votre accès à cet événement a pris fin. Adressez-vous à la personne qui vous a invité. » ; un 401 (lecture ou action) garde le sens « session expirée », le tableau restant affiché.
- **Ni destinataire ni membre de l'équipe.** Les emails automatiques aux administrateurs (inscriptions, désistements, réponses modifiées, disponibilités modifiées, échanges à valider, résumé des adresses à vérifier, procédure d'inactivité, validation de l'espace, nouveautés produit) et les listes ou décomptes d'administrateurs (page Équipe, dernier admin actif, responsable d'une échéance, compte créé à l'inscription d'un espace en attente, espace abandonné) excluent le rôle, par un filtre partagé : `ORG_ACCOUNT_ROLE_WHERE` / `isOrgAccountRole`. Ce filtre est une liste d'autorisation des trois rôles qui existaient avant (`admin`, `organizer`, `super_admin`) : pour les comptes existants, chaque endroit sélectionne exactement ce qu'il sélectionnait sans filtre, un compte accueil n'y entre jamais, et un rôle ajouté plus tard reste dehors tant que personne n'en décide autrement. L'email des disponibilités modifiées garde son propre filtre d'origine (propriétaires et organisateurs). Un compte accueil ne peut pas non plus demander la réactivation d'un espace désactivé, ni voir le logo d'un espace en attente. L'espace super admin continue d'afficher tous les comptes d'une organisation avec leur rôle.

Tests : `src/__tests__/security/front-desk-routes.test.ts` appelle chaque méthode de chaque route de `src/app/api/admin` avec une session accueil et les vrais contrôles, et exige un refus (401 ou 403) sans lecture ni écriture ni envoi, hors la liste des deux routes. `front-desk-access-api.test.ts` couvre les quatre routes propriétaires (rôle, limite, matrice des adresses existantes, révocation idempotente sans toucher à `sessionVersion`, verrou du compte, lecture périmée, journal). `front-desk-attendance.test.ts` couvre les deux routes (droit révoqué, expiré, d'un autre événement, d'une autre organisation, événement archivé, identifiants mélangés, contenu exact de la réponse), `front-desk-recipients.test.ts` les destinataires et la classification de chaque requête qui sélectionne des comptes admin, `front-desk-access.test.ts` les règles pures (fin de l'événement, fuseaux, changement d'heure, fin de vie du compte), `front-desk-purge.test.ts` la purge (date de référence, lots bornés, verrou, condition de rôle, compte rouvert entre la lecture et le verrou) et `cleanup-front-desk-purge.test.ts` son étape dans le nettoyage (compte, échec isolé).

## Super admin

- Gère les organisations : création, édition (nom, slug), activation ou désactivation, suppression. La suppression définitive exige une organisation désactivée (409 sinon) et la saisie de son slug ; ses membres et ses admins sont effacés avec elle.
- Crée une organisation avec son premier admin : un lien d'invitation valable 7 jours est généré, sans mot de passe temporaire.
- N'est rattaché à aucune organisation (`organizationId` nul). Le bouton « Gérer » enregistre l'organisation choisie dans le cookie `sa-org-id`. Sans ce cookie (ou s'il désigne une organisation qui n'existe plus), aucune organisation n'est choisie à sa place : les pages de `/admin` redirigent vers la liste des organisations (`/super-admin/organizations`) pour en sélectionner une, et les routes de l'API admin répondent 409 (« Aucune organisation sélectionnée »).
- Dans l'organisation choisie, il a tous les droits d'un propriétaire, y compris si elle est désactivée.
- Envoie les nouveautés produit aux admins abonnés (`/api/super-admin/product-updates`, historique `ProductUpdateSend`) et gère son propre profil (email, mot de passe).
- Voit, sur les pages de son espace, une bannière « Une nouvelle version est disponible » quand l'instance est en retard sur la dernière release GitHub publique (#612, instances auto-hébergées, `RELEASE_CHECK`) ; peut la masquer pour cette version (`AdminUser.releaseBannerDismissedVersion`), elle réapparaît à la version suivante. La page **Santé du service** affiche la dernière version connue et la date de la dernière vérification.
- Protégé par `requireSuperAdmin()` côté API et par le proxy côté pages.

## Où les droits sont appliqués

| Couche | Fichier | Règle |
|--------|---------|-------|
| Pages | `src/proxy.ts` | `/admin/*` exige une session, sauf les pages sans session (connexion, activation d'une invitation, mot de passe oublié et sa réinitialisation, réactivation d'un espace, « Conserver mon organisation »). `/super-admin/*` exige le rôle `super_admin`, sinon redirection vers `/admin` |
| API admin | `requireOrgSession(level)` | 401 sans session ; 403 si le niveau est insuffisant (routes réservées aux propriétaires, voir `PERMISSIONS`), sans organisation ou organisation désactivée ; 409 pour un super admin qui n'a pas choisi d'organisation |
| API admin, deux routes de présence | `requireFrontDeskOrOrganizer(eventId)` | comme `requireOrgSession()` pour un organisateur ou un propriétaire ; un compte accueil (`front_desk`, #1142) passe seulement avec un droit valide sur cet événement, 403 sinon |
| API super admin | `requireSuperAdmin()` | 401 sans session, 403 si le rôle n'est pas `super_admin` |
| API admin et super admin, origine | `src/proxy.ts`, `src/lib/request-origin.ts` | `POST`, `PUT`, `PATCH`, `DELETE` : `403` si l'en-tête `Origin` n'est ni l'origine de la requête ni `NEXT_PUBLIC_APP_URL` ; sans `Origin`, `403` si `Sec-Fetch-Site` n'est pas `same-origin` ou si le `Referer` vient d'ailleurs ; `415` pour un corps qui n'est pas du JSON (sauf import des membres, logo, changement d'organisation du super admin) |
| API cron | `isCronAuthorized()` (`src/lib/cron-auth.ts`) | `Authorization: Bearer $CRON_SECRET` comparé en temps constant ; sans `CRON_SECRET`, refusé en production, `localhost` accepté en développement |
| API MCP organisateur | `/api/mcp`, jeton OAuth (`Authorization: Bearer`) | droits relus à chaque appel (`grantStillValid`), scope de chaque outil vérifié avant l'appel (403 sinon) |
| API publique | jeton dans l'URL ou le corps | pas de session |

## Journaux d'activité

`EventLog` (par événement) et `OrgLog` (membres, équipe) ne stockent pas le nom de l'acteur : `actorId` est résolu à la lecture depuis `AdminUser` ou `Volunteer`. Si la fiche n'existe plus (admin retiré, bénévole effacé), l'interface affiche un libellé générique selon `actorType` (`admin`, `volunteer`, `system`).

`OperatorLog` (#810, `src/lib/operator-log.ts`) garde les décisions de l'opérateur : espace validé, refusé, suspendu, suspension levée, désactivé, réactivé ou supprimé, ajout et retrait de la liste de blocage. Il ne dépend d'aucune organisation (`OrgLog` est supprimé avec la sienne : un refus n'y laisserait aucune trace) et copie au moment de la décision le nom de l'auteur, la cible (« Nom (identifiant) », ou le libellé de l'entrée bloquée, jamais une adresse IP en clair) et la raison. Lecture seule dans `/super-admin/journal` (200 dernières), effacé après `RETENTION_DAYS.operatorLog` jours.

## Conservation et suppression

Les durées de conservation, ce qui les déclenche et ce qui efface chaque donnée sont décrites dans [retention.md](retention.md), généré depuis `src/lib/retention.ts` et vérifié par un test contre le nettoyage quotidien, les sauvegardes et la politique de confidentialité.
