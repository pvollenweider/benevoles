# Architecture

Application Next.js 16 (App Router, React 19) adossée à PostgreSQL via Prisma 7. Une seule application sert le site public, l'administration des organisations et le super admin.

```
Navigateur ──► Traefik (ingress) ──► Next.js (server.js, port 3000) ──► PostgreSQL
                                          │
                                          ├──► SMTP (Nodemailer)
                                          ├──► IMAP (boîte des rejets différés, lue par /api/cron/bounces)
                                          ├──► Service push (Web Push, VAPID)
                                          └──► Sentry (navigateur via le tunnel /monitoring)

CronJobs Kubernetes ──► /api/cron/reminders (toutes les heures), /api/cron/outbox (toutes les 5 min), /api/cron/bounces (toutes les 15 min), /api/cron/cleanup (02:00 UTC), /api/cron/release-check (03:00 UTC)
CronJobs de sauvegarde ──► pg_dump chiffré (01:00 UTC), copie hors site (01:30 UTC) ──► /api/cron/heartbeat
Job de migration (k8s/job-migrate.yaml) ──► prisma migrate deploy, à chaque déploiement, avant la mise à jour de l'application
```

## Découpage du code

| Chemin | Contenu |
|--------|---------|
| `src/app/page.tsx` | Accueil : page de présentation sur le domaine principal, liste des événements publiés et répertoriés sur le sous-domaine d'une organisation |
| `src/app/[eventSlug]/` | Page publique d'un événement (timeline Gantt, formulaire d'inscription, page `success/`) ; l'organisation vient du sous-domaine |
| `src/app/[eventSlug]/[pageSlug]/` | Page personnalisée d'un événement (FAQ, lieu, règlement…), rendue depuis le Markdown en base |
| `src/app/leader/[token]/` | Roster lecture seule d'un responsable de secteur, sur un poste ou un secteur entier (#186, #1169) |
| `src/app/my/[token]/` | Gestion de ses inscriptions à un événement par le bénévole |
| `src/app/mes-inscriptions/[token]/` | Page personnelle à l'échelle de l'organisation : toutes les inscriptions du bénévole (#1429) |
| `src/app/disponibilites/[token]/` | Disponibilités datées d'une personne pour un événement (#1146) |
| `src/app/confirmation/[token]/` | Confirmation de l'adresse email d'une inscription (#1253), par un bouton |
| `src/app/ne-peux-pas/[kind]/[token]/[shiftId]/` | « Je ne peux pas » pour un créneau précis, depuis l'email des créneaux à compléter (#1303) |
| `src/app/waitlist/[token]/confirm/` | Confirmation d'une place de liste d'attente |
| `src/app/inscription/` | Inscription en libre-service d'une organisation et confirmation de l'adresse (#810) |
| `src/app/admin/` | Administration d'une organisation ; aussi `front-desk/` (accès accueil, #1142), `assistants/autoriser/` (écran de consentement du connecteur MCP, #1742), `two-factor/` (second facteur du super admin), `keep/` et `reactivate/` (procédure d'inactivité, #811) |
| `src/app/super-admin/` | Organisations, nouveautés produit, profil, santé (`health/`), statistiques (`stats/`), journal de l'opérateur (`journal/`), liste de blocage (`blocklist/`), inactivité (`inactivity/`), fonctions bêta (`beta/`), avis sur les vidéos (`video-feedback/`), choix de l'organisation à gérer (`use-org/`) |
| `src/app/legal/` | Politique de confidentialité, conditions d'utilisation |
| `src/app/doc/`, `src/app/fonctionnalites/`, `src/app/accessibilite/` | Pages de contenu publiques rendues depuis `content/guide/GUIDE_*.md`, `content/pages/FEATURES.md`, `content/pages/ACCESSIBILITE.md` (déclarées dans `src/lib/doc-pages.ts`) |
| `src/app/product-updates/unsubscribe/` | Page de confirmation du désabonnement des nouveautés produit (le bouton envoie le POST) |
| `src/app/product-updates/unsubscribed/` | Résultat du désabonnement des nouveautés produit |
| `src/app/api/` | Routes HTTP, voir [api.md](api.md) |
| `src/components/` | Composants : `admin/`, `super-admin/`, `public/` (pages publiques et personnelles), `workload/` (protection de la charge), `second-factor/`, `videos/`, timeline publique `DayTimeline.tsx` |
| `src/lib/` | Logique métier partagée |
| `src/proxy.ts` | Proxy (ex-middleware) : domaine nu vers `www` et pages du site principal ouvertes sur un sous-domaine vers `www` (308), en-tête d'organisation par sous-domaine, politique de scripts (nonce), contrôle d'origine des mutations admin, variante Markdown `/x.md` des pages publiques, garde des pages admin, second facteur du super admin, redirection d'un compte accueil vers sa page, 404 rendu côté serveur, mode maintenance |
| `prisma/` | Schéma, migrations, seed |
| `k8s/`, `Dockerfile`, `docker-compose*.yml` | Déploiement |
| `k8s/gandi-webhook/` | Webhook DNS Gandi pour cert-manager (Go, hors application) |

Modules `src/lib/` à connaître :

| Module | Rôle |
|--------|------|
| `auth-guard.ts` | `requireOrgSession(level)` (niveau organisateur par défaut, `"owner"` pour les routes réservées), `requireSuperAdmin`, `getOrgContext`, et `requireFrontDeskOrOrganizer(eventId)` pour les deux routes de présence ouvertes à un compte accueil (#1142, voir [roles-et-permissions.md](roles-et-permissions.md)) |
| `permissions.ts` | Deux niveaux par organisation (Propriétaire = rôle stocké `admin`, Organisateur = `organizer`, #469), le rôle `front_desk` sans niveau, attribuable par un propriétaire pour un seul événement (#1142 : `FRONT_DESK_ROUTES`, `ORG_ACCOUNT_ROLE_WHERE`) et matrice `PERMISSIONS` route × méthode → niveau de toutes les routes `src/app/api/admin` |
| `token-vault.ts` | Jetons des liens bénévoles (inscription, responsable, invitation) : empreinte SHA-256 pour la recherche, copie chiffrée AES-256-GCM (`TOKEN_ENCRYPTION_KEY`, rotation par `TOKEN_ENCRYPTION_KEY_ID` et `TOKEN_ENCRYPTION_PREVIOUS_KEYS`) pour le renvoi ; `token-encryption-job.ts` chiffre les valeurs encore en clair et rechiffre avec la clé courante, depuis le nettoyage nocturne |
| `production-guards.ts` | Vérifications au démarrage (`src/instrumentation.ts`) : clés de chiffrement et fuseau horaire valides, `TOKEN_ENCRYPTION_KEY` obligatoire en production |
| `prisma-org.ts` | Client Prisma limité à une organisation (`getOrgClient`) |
| `env.ts` | Validation des variables d'environnement |
| `statuses.ts` | Valeurs autorisées des colonnes de statut, imposées aussi par des contraintes CHECK |
| `retention.ts` | Durées de conservation, source unique de [retention.md](retention.md) et du nettoyage |
| `usage-counters.ts`, `usage-stats.ts` | Statistiques du super admin (#805) : compteurs cumulés « depuis le début » (tables `PlatformCounter` et `OrganizationCounter`, tenues par des triggers `AFTER INSERT` de la migration `20261008150000_usage_counters`, jamais diminuées) et comptages actuels ; `usage-stats.ts` fait les requêtes (serveur seulement) |
| `job-runs.ts` | Dernière exécution de chaque tâche planifiée (`JobRun`, liste `JOBS`), lue par `/super-admin/health` |
| `sentry-scrub.ts` | Retire jetons, emails et données personnelles des événements Sentry (serveur, edge, navigateur) |
| `time-zone.ts` | Fuseau de l'organisation (`APP_TIME_ZONE` par défaut), conversion des heures locales des créneaux |
| `notifications/` | `sendNotification()`, gabarits (`templates/`, un fichier par famille, `render()` dans `templates/index.ts`), canal email |
| `push.ts` | Envoi Web Push, purge des abonnements expirés |
| `waitlist.ts` | Promotion du premier de la liste d'attente |
| `rate-limit.ts` | Limiteur de requêtes, compteurs dans PostgreSQL (partagés entre instances) ; en mémoire du processus pour la réponse anonyme aux vidéos (#646), qui n'écrit pas l'IP en base |
| `video-feedback.ts` | « Cette vidéo vous a-t-elle été utile ? » (#646) : validation, contexte de lecture (fragment `#doc`), formulation tu/vous, agrégation par vidéo et révision |
| `csv-import.ts` | Import CSV et xlsx des membres ; `member-import-server.ts` et `member-import-plan.ts` analysent le fichier et planifient l'import |
| `targeted-message.ts` | Messages ciblés : audiences, limites, push associé |
| `registration-decision.ts` | Acceptation ou refus des demandes sur les créneaux « Sur validation » |
| `event-questions.ts` | Questions d'inscription personnalisées : validation des questions et des réponses |
| `volunteer-charter.ts` | Texte par défaut de la convention des bénévoles, et la décision de la demander |
| `event-page-markdown.ts` | Rend le Markdown des pages personnalisées d'événement en HTML (`marked`), sanitisé avec DOMPurify (liste blanche de balises/attributs) à la lecture, pas à l'écriture |
| `sector-leaders.ts` | Notifie les responsables à chaque nouvelle inscription sur leur périmètre (#186) |
| `leader-scope.ts` | Périmètre d'un responsable : un poste (`roleName`) ou un secteur (`sectorId`, #1169), recalculé à chaque requête |
| `sectors.ts`, `sector-adoption.ts` | Secteurs qui regroupent des postes d'un événement (#1147) |
| `workload.ts`, `workload-policy.ts`, `workload-guard.ts` | Charge des bénévoles : avertissements non bloquants (#465) et protection bloquante par événement (#1171) |
| `event-availability*.ts`, `availability-assist.ts` | Disponibilités datées par événement et aide à l'affectation manuelle (#1146) |
| `draft-assignments*.ts`, `proposal-*.ts` | Affectations en brouillon, leur publication, et propositions d'affectation calculées (#1146, #1172) |
| `reminder-rules*.ts` | Délais de rappel automatiques propres à un événement (#1139) |
| `bounce-mailbox.ts`, `address-alert*.ts` | Rejets différés lus par IMAP (#602) et alerte d'adresse refusée avant un créneau proche (#1476) |
| `mcp-*.ts` | Connecteur MCP : serveur public de documentation, serveur organisateur, OAuth, brouillons de messages et propositions de changements (#1742) |
| `recipient-language.ts`, `offered-languages-data.ts` | Langue d'un email, langues proposées par chaque organisation (#1981, [textes-et-langues.md](textes-et-langues.md)) |
| `beta-capabilities.ts` | Fonctions en bêta : ouverture par l'opérateur, adhésion de l'organisation, option par événement (#1168) |
| `front-desk-access.ts` | Droit d'accès accueil d'un compte à un événement (#1142) |
| `second-factor-*.ts`, `session-lifetime.ts` | Second facteur du super admin, durée et révocation des sessions admin |
| `signup*.ts`, `org-approval.ts`, `org-inactivity*.ts` | Inscription d'une organisation en libre-service, validation par l'opérateur (#810) et procédure d'inactivité (#811) |
| `org-log.ts` / `org-log-read.ts` | Journal d'activité au niveau de l'organisation — écriture et lecture (#194) |
| `product-updates.ts` | Signature/vérification du lien de désabonnement des nouveautés produit, sans colonne de jeton dédiée (#200) |

## Couches

| Couche | Contenu | Fichiers principaux |
|--------|---------|---------------------|
| Pages publiques | Événement, pages de contenu, espaces `my/`, `leader/`, `waitlist/`, documentation publique | `src/app/[eventSlug]/`, `src/app/doc/`, `public/sw.js` |
| Back-office | Administration d'une organisation et super admin | `src/app/admin/`, `src/app/super-admin/`, `src/components/admin/` |
| Routes API | Validation Zod, gardes d'accès, délégation au métier | `src/app/api/**/route.ts` |
| Logique métier | Capacité, liste d'attente, créneaux, messages, exports, journaux | `src/lib/*.ts` |
| Authentification et multi-tenant | NextAuth, proxy, gardes, permissions, limitation de débit, coffre à jetons | `src/auth.ts`, `src/proxy.ts`, `auth-guard.ts`, `permissions.ts`, `rate-limit.ts`, `token-vault.ts` |
| Notifications et observabilité | Outbox, gabarits, email, push, santé, Sentry | `src/lib/notifications/`, `push.ts`, `job-runs.ts`, `report-error.ts`, `src/instrumentation.ts` |
| Données | Schéma, migrations, clients Prisma (dont le client limité à l'organisation) | `prisma/`, `src/lib/prisma.ts`, `src/lib/prisma-org.ts` |
| Infrastructure | Docker, Compose, manifestes k3s, CI | `Dockerfile`, `k8s/`, `.github/workflows/` |
| Tests | Vitest, intégration sur base réelle, Playwright | `src/**/__tests__/`, `src/__integration__/`, `e2e/` |
| Documentation | README, guides, docs techniques, RGPD | `*.md`, `docs/` |

Dépendances principales, en nombre d'imports d'un fichier vers un autre (graphe Understand-Anything, commit 7582053) : Routes API → Logique métier (210), Back-office → Logique métier (155), Routes API → Authentification (126), Pages publiques → Logique métier (51), Routes API → Notifications (42), Routes API → Données (31). La logique métier n'importe presque rien de l'authentification (8), ce qui laisse les règles testables sans session.

## Multi-tenant

- Chaque organisation (`Organization`) possède ses événements, créneaux, membres et admins.
- L'organisation courante d'une page publique vient du sous-domaine : `src/proxy.ts` extrait `[orgSlug]` de `[orgSlug].benevol.app` (`orgSlugFromHost`, `src/lib/org-subdomain.ts`) et le passe dans l'en-tête `x-org-slug`, sauf pour `www`, `app`, `admin`, `api`, `staging` et `medias`. Sans sous-domaine d'organisation, `?org=<slug>` joue le même rôle hors production et, en production, seulement sur un hôte local (`localhost`, `*.localhost`, adresse de bouclage : `next start` des tests de bout en bout) ; sur le domaine principal en production, il est ignoré (`orgQueryAllowed`), et les routes publiques ne lisent jamais `?org=` elles-mêmes. Un en-tête `x-org-slug` envoyé par le client est toujours supprimé avant (`withOrgHeader`) : les routes publiques qui s'en servent ne voient que la valeur du proxy. Un slug historique redirige vers le slug actuel (`resolveOrgSlug`, `src/lib/resolve-org.ts`).
- Côté admin, l'organisation vient de la session (pour le super admin, du cookie `sa-org-id`). `requireOrgSession()` renvoie un client `db` (`getOrgClient`) qui limite chaque opération à l'organisation ; une ligne d'une autre organisation se comporte comme une ligne inexistante. La liste des modèles couverts et les autres garde-fous sont dans [roles-et-permissions.md](roles-et-permissions.md).
- Un changement de slug archive l'ancien dans `OrgSlugHistory` pour rediriger les anciens liens.
- Le slug d'un événement est unique au sein d'une organisation, pas globalement.

## Modèle de données

Principaux modèles Prisma (`prisma/schema.prisma`) :

| Modèle | Rôle |
|--------|------|
| `Organization` | Tenant : slug, `active`, convention, assurance, titre de la page publique (`publicTitle`), fuseau horaire (`timeZone`, vide = `APP_TIME_ZONE`), adresse de réponse (`replyToEmail`), paramètres des emails (`notificationSettings`) |
| `OrgSlugHistory` | Anciens slugs |
| `AdminUser` | Compte propriétaire (`admin`), organisateur (`organizer`) ou super admin ; empreintes des jetons d'activation et de réinitialisation ; `sessionVersion` ; abonnement aux nouveautés produit (`receiveProductUpdates`, #200) |
| `Event` | Événement : dates, statut de publication, répertorié ou non (`isListed`), fenêtre d'inscription (`registrationsOpen`, `registrationOpensAt`, `registrationClosesAt`), téléphone obligatoire, rappels activés |
| `Shift` | Créneau : rôle, capacité, statut, liste d'attente activée, ordre, âge minimum optionnel (`minAge`, #192), validation requise (`requiresApproval`), plafond par bénévole (`maxPerVolunteer`), étiquettes réservées (`reservedTags`), poste cumulable avec un autre créneau (`overlapAllowed`, #986), poste attribué par l'organisation uniquement (`assignedOnly`, #1145) |
| `Volunteer` | Bénévole d'une organisation, unique par email et organisation ; `birthDate` optionnel, collecté seulement si un créneau l'exige |
| `Registration` | Inscription d'un bénévole à un créneau : statut, origine (`source` : `public_form`, `admin_manual`, `admin_draft` pour une inscription créée par la publication de brouillons, `replacement_call` pour une place prise en répondant à un appel de remplacement), jeton (empreinte et copie chiffrée), position en liste d'attente, dates d'envoi des rappels |
| `MemberInvite` | Invitation d'un membre à un événement : jeton (empreinte et copie chiffrée) |
| `PushSubscription` | Abonnement push |
| `EventPage` | Page statique additionnelle d'un événement (FAQ, lieu, règlement…) : titre, slug, contenu Markdown, ordre |
| `SectorLeader` | Responsable d'un poste (`roleName`) ou d'un secteur (`sectorId`, #1169) au sein d'un événement, l'un des deux exactement : nom, email, jeton d'accès lecture seule (empreinte et copie chiffrée) (#186) |
| `EventMilestone` | Jalon/échéance d'un événement : titre, date, fait/pas fait — purement informatif (#189) |
| `EventLog` | Journal d'un événement : qui a fait quoi sur quel élément, champs modifiés, lien de cause à effet entre entrées (`causedByLogId`) (#187) |
| `OrgLog` | Journal d'audit au niveau de l'organisation : changements sur `Volunteer`/`AdminUser`, pas rattachés à un événement (#194) |
| `EventQuestion` | Question d'inscription d'un événement : libellé, type (`text`, `yesno`, `single`, `multiple`), options, obligatoire, archivée (#483) |
| `QuestionAnswer` | Réponse d'un bénévole à une question, unique par question et bénévole |
| `TargetedMessage` | Message ciblé envoyé : objet, texte, audience, compteurs email et push (#467) |
| `MessageTemplate` | Modèle de message réutilisable de l'organisation (#482) |
| `JobRun` | Dernier état de chaque tâche planifiée : rappels, envoi des emails en attente, rejets différés, alertes d'adresse refusée, nettoyage, sauvegardes, copie hors site, test de restauration (#383) |
| `ProductUpdateSend` | Historique des communications de nouveautés produit diffusées aux administrateurs (#200) |
| `NotificationOutbox` | File d'envoi des notifications (voir Notifications) |
| `RateLimit` | Compteurs des limites de tentatives, partagés entre instances (#322) |

Modèles des domaines décrits plus bas :

| Domaine | Modèles |
|---------|---------|
| Secteurs et lieux | `Sector`, `EventPlace` |
| Charge des bénévoles | `EventVolunteerLimit` (limites personnelles) ; la politique de l'événement est sur `Event` |
| Disponibilités et propositions | `AvailabilityRequest`, `AvailabilityDay`, `AvailabilityRange`, `DraftAssignment`, `DraftPublication`, `ProposalRun`, `EventVolunteerTarget` |
| Rappels par événement | `EventReminderRule`, `ReminderOccurrence` |
| Envoi et adresses | `DeliveryOutcome`, `SendBatch`, `EmailLimitHit`, `NotificationDeliveryCount` |
| Inscription publique | `SignupConfirmation`, `ShiftShareLink`, `EventGroupLink`, `ShiftDecline`, `ShiftSwapRequest`, `RosterConsent`, `ScheduledMessage`, `ShiftRecurrence` |
| Comptes et sessions | `AdminEventAccess` (accès accueil), `AdminRecoveryCode`, `RevokedSession` |
| Plateforme | `SignupRequest`, `SignupBlock`, `OperatorLog`, `PlatformSetting`, `OrgInactivityStep`, `OrgKeepLink`, `ReleaseCheckState`, `VideoFeedback` |
| Connecteur MCP | `McpGrant`, `McpAuthCode`, `McpToken`, `McpAccessLog`, `McpMessageDraft`, `McpChangeProposal` |

Statuts d'une inscription : `active`, `waiting` (en liste d'attente), `offered` (place proposée), `requested` (demande sur un créneau « Sur validation »), `unconfirmed` (place tenue en attendant que le bénévole confirme son adresse email, quand l'événement le demande, #1253), `cancelled`, `refused` (demande refusée) et `deleted`. Les valeurs possibles de chaque colonne de statut sont listées dans `src/lib/statuses.ts` et imposées par des contraintes CHECK en base.

## Flux principaux

### Création et publication

1. Un admin crée un événement (brouillon), ajoute des créneaux et le programme des spectacles.
2. Il publie l'événement (refusé tant qu'aucun créneau n'est actif), qui devient visible sur `https://{orgSlug}.benevol.app/{eventSlug}` (en local : `/{eventSlug}?org={orgSlug}`). Un événement non répertorié (`isListed: false`) n'apparaît pas dans la liste de l'organisation mais reste accessible par son lien.
3. Une fois l'événement terminé, il l'archive (`PATCH { publicStatus: "archived" }`). Un événement archivé, et lui seul, peut être supprimé définitivement (`DELETE`, avec confirmation par le titre) : créneaux, inscriptions, invitations et le reste de l'événement partent en cascade, les membres du pool et l'organisation sont conservés, les bénévoles ne sont pas prévenus.

### Invitation des membres

1. L'admin choisit des membres du pool et envoie les invitations. Chaque membre reçoit un lien avec un jeton (`MemberInvite`), réutilisé si le membre est invité à nouveau.
2. Le lien pré-remplit le formulaire d'inscription. Le premier usage est horodaté ; le lien reste valide ensuite.

### Inscription publique (`POST /api/public/registrations`)

1. Limitation à 20 requêtes par heure et par IP, validation Zod (consentement obligatoire).
2. Événement publié et fenêtre d'inscription ouverte (`409` sinon) ; téléphone exigé si l'événement le demande (`400`).
3. Vérification que les créneaux existent, appartiennent à l'événement et sont ouverts (`409` sinon) ; deux créneaux choisis qui se chevauchent : `400`.
4. Postes réservés : seul un membre invité portant l'une des étiquettes du poste peut s'y inscrire (`403`). Réponses aux questions de l'événement validées (`400`). Âge minimum : date de naissance requise (`400`) et vérifiée (`403`). Chevauchement avec les inscriptions existantes d'un bénévole connu : `409`.
5. Dans une transaction qui verrouille les créneaux puis le bénévole : chevauchement vérifié à nouveau, plafond par bénévole du poste, créneau complet (refus, ou liste d'attente si elle est activée). Création du `Volunteer` s'il n'existe pas (unique par organisation et email), d'une `Registration` par créneau avec son jeton (`requested` sur un créneau « Sur validation »), des réponses aux questions et des notifications dans l'outbox.
6. Emails de confirmation (ou d'accusé de demande), notification aux admins de l'organisation si le paramètre `signupAdminEmail` est actif (à défaut d'admin, `ADMIN_NOTIFICATION_EMAIL`), aux responsables du poste (après acceptation pour une demande), email de liste d'attente pour les inscriptions `waiting` : envoyés juste après la réponse (voir Notifications).

### Liste d'attente

1. Une annulation (par le bénévole ou l'admin) libère une place et appelle `promoteNextInWaitlist(shiftId)`.
2. La personne la mieux placée passe en `offered` pour 24 heures et reçoit un email avec un lien de confirmation.
3. Sans confirmation, `/api/cron/reminders` fait expirer l'offre et propose la place à la suivante.
4. Le même cron rattrape les promotions manquées (`reconcileWaitlists` : une place libre avec des personnes en attente). Quitter la liste d'attente ne libère aucune place : les suivants remontent.

### Rappels

`/api/cron/reminders` s'exécute toutes les heures. Il envoie un rappel par email, et par push si le bénévole est abonné, pour les créneaux dans l'une de ces fenêtres :

| Rappel | Fenêtre avant le début |
|--------|------------------------|
| J-2 | 47 à 49 h |
| J-1 | 23 à 25 h |
| Jour J | 2 à 4 h |

Chaque envoi est enregistré (`reminderJ2Sent`, `reminderJ1Sent`, `reminderDdSent`) : un rappel n'est envoyé qu'une fois par inscription.

Seules les inscriptions `active` d'un événement publié, aux rappels activés, sur un créneau non annulé, sont concernées. L'organisation peut couper chaque rappel dans ses paramètres (#381). Les fenêtres sont calculées dans le fuseau horaire de l'organisation.

Un événement peut avoir ses propres délais de rappel (#1139, `EventReminderRule`, trois au plus, en heures ou en jours) : dès qu'il a au moins une règle, même désactivée, il ne suit que ses règles actives, plus les trois fenêtres ni les interrupteurs de l'organisation (`eventUsesCustomReminderRules`, `src/lib/reminder-rules.ts`). Un délai se compte depuis le premier créneau actif du bénévole ce jour-là ; chaque envoi est une `ReminderOccurrence`, unique par règle, bénévole, événement et jour, réservée une seule fois. Le même cron envoie aussi les rappels d'échéance aux responsables de jalons.

### Purge

`/api/cron/cleanup` s'exécute chaque nuit à 02:00 UTC : organisations désactivées depuis 30 jours avec leurs admins, invitations d'admin non acceptées, bénévoles orphelins, jetons de réinitialisation expirés, lignes de l'outbox envoyées et échecs de plus de 30 jours, messages ciblés et messages programmés terminés de plus de 12 mois, fenêtres de limitation expirées, chiffrement des jetons encore en clair. Chaque étape s'exécute à part (`src/lib/cleanup-steps.ts`) : une étape en échec est signalée, comptée zéro, et les suivantes s'exécutent quand même ; le passage la nomme dans `failedSteps` et est enregistré en échec (page santé du super admin). Durées et justification : [retention.md](retention.md).

### Rejets différés et alertes d'adresse

`/api/cron/bounces` s'exécute toutes les 15 minutes (`k8s/cronjob-bounces.yaml`). Il lit en IMAPS la boîte qui reçoit les avis de non-remise (`src/lib/bounce-mailbox.ts`), rattache chaque échec définitif à sa ligne d'outbox, enregistre le même résultat `rejected_permanent` qu'un refus immédiat et sort l'avis traité de la boîte ; le reste y reste, seulement compté. Les messages bruts ne sont jamais écrits en base ni dans les journaux. Sans paramètres IMAP, cette partie ne fait rien. Ensuite, la route prévient les administrateurs quand l'adresse d'une personne attendue sur un créneau proche vient d'être refusée (#1476, `src/lib/address-alert.ts`), sans attendre le résumé quotidien des adresses à vérifier. Deux entrées `JobRun` : `bounces` et `address-alerts`.

## Domaines

### Secteurs et responsables

Un secteur (`Sector`, #1147) regroupe plusieurs postes d'un événement ; un poste appartient à zéro ou un secteur (`Shift.sectorId`, partagé par tous ses créneaux). L'option se règle par événement (`Event.sectorsEnabled`) et ne peut plus être retirée une fois un secteur enregistré ; un secteur n'est jamais supprimé, seulement archivé. Les noms de secteur ne sont visibles du public que si l'événement regroupe ses créneaux par secteur sur la page d'inscription (#1469). Un responsable couvre un poste ou un secteur entier (#1169) : son périmètre est recalculé à chaque requête (`src/lib/leader-scope.ts`), un poste sorti du secteur disparaît de sa page et de ses emails. Les lieux (`EventPlace`) sont distincts des secteurs : ils servent à la marge de déplacement de la protection de la charge.

### Charge des bénévoles

Deux mécanismes. Les avertissements (#465, `src/lib/workload.ts`) signalent, sans bloquer, une journée trop longue ou des créneaux enchaînés sans pause, dans le récapitulatif d'inscription et côté organisateur. La protection des pauses et de la charge (#1171, `src/lib/workload-policy.ts`) est une politique par événement, choisie par l'organisateur, sans valeur par défaut : elle bloque toute affectation qui dépasserait la durée continue, la durée par jour de service ou sur l'événement, ou qui laisserait trop peu de repos. Chaque chemin d'affectation l'applique dans sa propre transaction (`src/lib/workload-guard.ts`, verrou consultatif de l'événement puis créneaux puis bénévoles) ; une annulation n'est jamais bloquée. Une personne peut se fixer des limites plus strictes depuis son lien personnel (`EventVolunteerLimit`), jamais plus souples.

### Disponibilités, brouillons et propositions

Un événement peut recueillir des disponibilités datées (#1146, `src/lib/event-availability.ts`) : chaque personne interrogée répond date par date par un lien personnel (`/disponibilites/[token]`). Une date sans réponse reste inconnue ; « pas disponible » et les plages libres sont enregistrés tels quels, jamais déduits des disponibilités générales du membre. L'organisateur voit l'adéquation de chaque créneau en ajoutant une personne (`src/lib/availability-assist.ts`), et peut préparer des affectations en brouillon (`DraftAssignment`) : un brouillon ne prend aucune place, n'envoie rien et n'est lu par aucun compte, export ou rappel. Il est publié avec d'autres, tout ou rien, dans une transaction (`DraftPublication`), qui crée les inscriptions (`source: "admin_draft"`). Une proposition calculée (#1172, `ProposalRun`, `src/lib/proposal-runs-server.ts`) tourne après la réponse, dans le processus qui l'a reçue, sous un bail renouvelé ; elle n'écrit que des brouillons (`source: "proposal"`), jamais une inscription ni un email. Les objectifs d'heures par personne (`EventVolunteerTarget`) sont des souhaits, pas des limites.

Les échanges de créneaux entre bénévoles (#1174, `ShiftSwapRequest`, `src/lib/shift-swaps.ts`) et les disponibilités datées, brouillons et propositions passent par le registre des fonctions bêta (`src/lib/beta-capabilities.ts`) : ouverture par l'opérateur (`PlatformSetting` `beta.capabilities`), adhésion de l'organisation par un propriétaire (`Organization.betaOptInAt`), puis option de l'événement. Une fonction sortie de la bêta (comme les secteurs) ne demande plus que l'organisation active.

### Connecteur MCP

Deux serveurs MCP (#1742), transport « Streamable HTTP », sans état :

- `/api/mcp/docs` : la documentation publique pour les assistants IA, sans compte, sur le site principal seulement. Il ne lit que ce que `/llms-full.txt` publie déjà.
- `/api/mcp` : le connecteur organisateur, protégé par OAuth 2.1. Le client est identifié par l'URL de son document de métadonnées (CIMD, `src/lib/mcp-client-metadata.ts`, sans enregistrement dynamique, avec protection contre les requêtes vers des adresses internes) ; PKCE S256 obligatoire. Découverte par `/.well-known/oauth-authorization-server` et `/.well-known/oauth-protected-resource/api/mcp`, jetons par `/api/oauth/token`, révocation par `/api/oauth/revoke`, consentement de l'organisateur sur `/admin/assistants/autoriser`.

Codes, jetons d'accès et de rafraîchissement ne sont stockés qu'en empreinte SHA-256 (`McpAuthCode`, `McpToken`) ; un jeton de rafraîchissement rejoué supprime toute sa famille. Chaque appel relit le compte, l'organisation et les deux interrupteurs (`grantStillValid`, `src/lib/mcp-oauth-store.ts`) : interrupteur de la plateforme (`PlatformSetting`, posé par l'opérateur avec `scripts/mcp-connector-switch.ts`, qui supprime toutes les autorisations quand il le coupe), interrupteur de l'organisation (`Organization.mcpEnabled`, fonction bêta « Assistants IA »), compte actif de niveau organisateur, `sessionVersion` inchangée. Les droits (`MCP_SCOPES`, `src/lib/mcp-oauth.ts`) sont la lecture des événements, des inscriptions, des contacts et des réponses (les deux derniers seulement si un propriétaire l'autorise, `Organization.mcpPersonalDataAllowed`), la préparation de brouillons de message (`McpMessageDraft`) et la proposition de changements d'événement (`McpChangeProposal`). L'assistant n'envoie et n'applique rien : l'organisateur ouvre le brouillon dans la page Message, ou relit et applique la proposition dans l'application, en une transaction qui revérifie tout (`src/lib/mcp-change-apply.ts`). Chaque appel est journalisé sans le contenu de la réponse (`McpAccessLog`, 365 jours) ; un appel dont la ligne ne peut pas être écrite est refusé. Cadrage et modèle de menace : [mcp/cadrage.md](mcp/cadrage.md), [mcp/modele-de-menace.md](mcp/modele-de-menace.md).

### Comptes, sessions et accès accueil

- Une session admin porte un identifiant aléatoire (`sid`) ; « Se déconnecter » l'inscrit dans `RevokedSession`, ce qui refuse aussi une copie du cookie, sans fermer les autres appareils. Limites d'inactivité et absolue : `src/lib/session-lifetime.ts`.
- Le super admin a un second facteur TOTP et dix codes de secours (`AdminRecoveryCode`, empreintes SHA-256) : [double-authentification.md](double-authentification.md).
- L'accès accueil (`front_desk`, #1142) donne à un compte le tableau Jour J d'un seul événement (`AdminEventAccess`), relu à chaque requête : [roles-et-permissions.md](roles-et-permissions.md#accès-accueil-limité-à-un-événement).

### Organisations : inscription, modération, inactivité

- Inscription en libre-service (#810, `src/lib/signup.ts`) : `/inscription` crée une `SignupRequest` et envoie un lien ; la confirmation crée l'organisation en attente de validation (voir Notifications) et son compte propriétaire. L'opérateur peut fermer les inscriptions (`PlatformSetting` `signup`), bloquer une adresse, un domaine ou une IP (`SignupBlock`, IP toujours en empreinte et à durée limitée), puis valide ou refuse l'espace ; ses décisions vont dans `OperatorLog`, indépendant des organisations.
- Inactivité (#811, `src/lib/org-inactivity.ts`) : après 18 mois sans activité et sans événement à venir, le nettoyage nocturne demande aux administrateurs s'ils gardent l'espace (`OrgInactivityStep`, lien « Conserver mon organisation » `OrgKeepLink`), avec deux relances, puis le désactive. `ORG_INACTIVITY=report` (défaut) calcule et liste sans rien envoyer ; un espace désactivé peut demander sa réactivation (`/admin/reactivate`).

## Notifications

- Tous les emails passent par `sendNotification()` : aucune route n'appelle Nodemailer directement. Les types de notification sont listés dans [fonctionnalites.md](fonctionnalites.md).
- Sans `SMTP_HOST` : en production, l'envoi échoue (« SMTP_HOST manquant ») sans rien écrire du destinataire ni du contenu, l'outbox le retente puis alerte Sentry ; en développement et en test, le contenu est affiché dans la console.
- Le push est envoyé séparément (`src/lib/push.ts`) : `sendPushToVolunteer()` pour les rappels, `sendTargetedPush()` pour un message ciblé quand l'admin le demande. Il n'a d'effet que si les clés VAPID sont configurées.
- **Outbox** (`src/lib/notifications/outbox.ts`, table `NotificationOutbox`) :
  - Passent par l'outbox : inscription publique, offre et confirmation de liste d'attente, décision sur une demande, créneau modifié ou annulé, invitation d'un responsable, bienvenue et invitation d'un admin, réinitialisation de mot de passe, renvoi du lien par le bénévole, messages ciblés et renvoi de leurs échecs, email de test des paramètres.
  - Restent synchrones, parce que la réponse indique si l'email est parti : invitations de membres et relances, rappel manuel, « renvoyer le lien » depuis l'admin, communications produit, invitation envoyée par le super admin, lien renvoyé après une inscription en double.
  - Transactionnelle : chaque action écrit ses notifications avec le client de la transaction qui fait la modification (`enqueueNotifications(payloads, tx)`, y compris avec `db.$transaction` du client limité à l'organisation), puis les livre après validation (`deliverAfterResponse`, `after()` de Next). La modification et ses emails sont validés ou annulés ensemble. Pour l'inscription publique, les helpers (`sendConfirmationEmail`, `sendAdminNotification`, `notifySectorLeadersOfSignup`) reçoivent un collecteur au lieu de `sendNotification`.
  - Nouvelles tentatives : `/api/cron/outbox` (toutes les 5 minutes) et `/api/cron/reminders` (toutes les heures) retentent les échecs dont le délai est écoulé, avec un délai croissant (5, 10, 20, 40, 80 min) ; après 6 tentatives, ou dès le premier refus définitif (5xx), la ligne passe en `failed` et Sentry est prévenu, sauf si le refus porte sur l'adresse du destinataire elle-même (boîte ou domaine inexistant, 5.1.x, `recipient-rejection.ts`) : une donnée à corriger, pas une erreur de l'application, journalisée en avertissement. Un propriétaire ou un organisateur peut la relancer depuis les paramètres.
  - Concurrence : chaque ligne est réservée par une mise à jour conditionnelle, datée du moment de la réservation ; une réservation abandonnée depuis 15 minutes est reprise. Chaque écriture finale (envoyé, échec, annulation, report) ne s'applique que si la ligne porte encore la réservation de cette livraison : une livraison bloquée dont la ligne a été reprise n'écrase jamais le résultat de la plus récente. Après une action, `deliverAfterResponse` livre toutes les lignes mises en file, pas seulement les cent premières ; le cron enchaîne les lots de 100 jusqu'à vider la file ou atteindre 4 minutes. Livraison « au moins une fois » : un plantage entre l'acceptation SMTP et le passage à `sent` peut produire un doublon, préféré à un email perdu, qui porte le même `Message-ID` ; une clé métier (`dedupeKey`) évite de mettre deux fois en file la même notification.
  - Santé : le cron horaire alerte Sentry seulement quand l'envoi est bloqué (email en attente depuis plus de 2 h ou réservation abandonnée) ; une ligne passée en `failed` est signalée à son échec (voir ci-dessus), pas à nouveau. La page `/super-admin/health` affiche aussi les échecs des dernières 24 h.
  - Purge : `/api/cron/cleanup` supprime chaque nuit les lignes envoyées, et les échecs et annulations de plus de 30 jours, car elles contiennent des données personnelles.
  - Plafonds d'envoi (#810, `src/lib/notifications/send-limits.ts`) : chaque email, quel que soit son destinataire, est compté dans `sendNotification`, après la vérification de l'organisation et avant SMTP, sur des fenêtres fixes de la table `RateLimit` partagées entre réplicas : plateforme par minute, organisation par minute et par jour, envois en masse et emails de compte par jour (envois en masse plafonnés plus bas, dans la même fenêtre, pour un espace validé automatiquement pas encore relu). Au-delà, l'email est retenu (`held`) : l'outbox le laisse en attente jusqu'à la fin de la fenêtre sans compter de tentative, un envoi direct le signale à l'appelant ; une seule alerte par fenêtre. Valeurs par défaut et variables : [configuration.md](configuration.md).
  - Organisation en attente de validation (#810, `src/lib/org-approval.ts`) : deux autorisations séparées, `publicationApprovedAt` (publier un événement, pages publiques de l'organisation : `PUBLIC_ORG_WHERE` dans `resolveOrgSlug`, les routes publiques, le logo et l'index des sitemaps) et `outboundEmailApprovedAt` (écrire à des tiers). Accordées par défaut à la création (valeur par défaut de la base) ; seule l'inscription en libre-service créera une organisation avec les deux à null. Sans la seconde, `sendNotification` n'envoie qu'aux comptes administrateurs de l'organisation (raison `org_pending`, ligne annulée) et aucun push ne part ; sans la première, le PATCH d'un événement refuse la publication (409, `publication_pending`).
  - Organisation désactivée ou supprimée (#814) : `sendNotification` (`src/lib/notifications/index.ts`), seul accès au canal SMTP, refuse tout email dont l'organisation est désactivée ou n'existe plus, juste avant l'envoi (`src/lib/notifications/org-send-guard.ts`), que l'envoi soit direct, planifié ou un essai de l'outbox ; la ligne passe en `cancelled` (raison `org_inactive`), état final jamais repris. La désactivation par le super admin annule aussi, dans sa transaction, les lignes encore en attente de l'organisation : une réactivation n'envoie jamais ces emails. Les notifications push (`src/lib/push.ts`) suivent la même règle. Les emails sans organisation (communications produit, alerte de version) ne sont pas concernés.
- **Résultat d'envoi par destinataire** (`src/lib/notifications/smtp-outcome.ts`, `src/lib/notifications/delivery-outcomes.ts`, table `DeliveryOutcome`, #598) : chaque envoi — par l'outbox ou synchrone — est classé en `accepted_by_relay` (accepté par notre relais SMTP, jamais « délivré »), `rejected_permanent` (5xx, adresse à vérifier), `failed_temporary` (4xx, connexion, délai, ou `SMTP_HOST` absent en production) ou `unknown`, avec un motif normalisé (`mailbox_unknown`, `domain_not_found`…), les codes et une empreinte HMAC de l'adresse normalisée (jamais l'adresse, jamais la réponse SMTP brute) ; voir `src/lib/notifications/channels/email.ts`, unique point d'appel. Un rejet permanent arrête aussitôt les tentatives de l'outbox (`status: "failed"`) au lieu d'épuiser les 6 essais. `src/lib/outbox-view.ts` normalise `lastError` en une phrase en français (jamais le texte brut, y compris pour les lignes écrites avant #598). Lecture org-scopée : `src/lib/delivery-outcomes-data.ts` (base du filtrage « adresses à vérifier » de #599). Purgé avec les mêmes lignes que l'outbox (30 jours), par la suppression en cascade de la fiche (#667) et par l'effacement des données personnelles du bénévole (#516). Un rejet arrivé plus tard par email est enregistré de la même façon par `/api/cron/bounces` (voir Rejets différés).

## Observabilité

- Sentry : `sentry.server.config.ts` et `sentry.edge.config.ts` sont chargés par `src/instrumentation.ts`, qui exporte aussi `onRequestError` et lance au démarrage les vérifications de `production-guards.ts`. Côté navigateur, `instrumentation-client.ts` ne fait qu'écouter les erreurs : le SDK (`src/lib/sentry-client-init.ts`) est importé quand la page est inactive ou à la première erreur (`src/lib/sentry-client-loader.ts`), et passe par le relais `/monitoring` (`src/app/monitoring/route.ts`), qui ne transmet qu'au projet Sentry de l'instance. Session Replay est chargé à part, sur l'espace d'administration seulement (`src/lib/sentry-client-policy.ts`). Les trois configurations filtrent jetons et données personnelles (`src/lib/sentry-scrub.ts`).
- `/api/health` répond `200` si la base est joignable, `503` sinon (contrôle de santé du fichier Compose). La sonde de vie Kubernetes interroge `/api/health/live`, qui répond dès que le serveur tourne sans lire la base : une panne de la base ne redémarre pas les pods. La sonde de disponibilité interroge `/api/health/ready` (503 tant que le préchauffage n'est pas fini ou que la base ne répond pas).
- `/super-admin/health` : base, migrations, file d'envoi, dernière exécution de chaque tâche planifiée (`JobRun`, alimenté par `recordJobRun` dans les crons et par `/api/cron/heartbeat` pour les sauvegardes et le test de restauration), version et commit déployés (`GIT_SHA`).
- Les requêtes qui portent un jeton personnel ne sont pas écrites dans le journal d'accès de Traefik (`k8s/ingressroute-tokens.yaml`, #485).
- Les journaux d'accès de Traefik sont un fichier JSON du nœud (`/var/log/traefik/access.log`), gardé 1 an, l'adresse du client réduite à son réseau après 90 jours ([`k8s/log-rotation.md`](../k8s/log-rotation.md)).
