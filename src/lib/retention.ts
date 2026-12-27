// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Retention policy (#486): one source of truth for how long each kind of data is kept, why, and
 * what deletes it. The cleanup cron reads its durations from RETENTION_DAYS; the documentation
 * tables (RETENTION_GUIDE_SOURCE, docs/retention.md) and the privacy page are generated from, or checked
 * against, RETENTION; the backup CronJobs are checked against the backup durations. A stated
 * duration that isn't backed by an automated job says so (« procédure manuelle »).
 * See src/lib/__tests__/retention.test.ts.
 */

import { PAST_EVENT_NOTICE_DAYS } from "./past-event-retention"
import { INACTIVITY_MONTHS } from "./org-inactivity"
import { FINAL_NOTICE_DAYS, MIN_DEACTIVATION_DAYS, REMINDER_GAP_DAYS } from "./org-inactivity-steps"
import { SESSION_ABSOLUTE_SECONDS } from "./session-lifetime"

// ReminderOccurrence (#1139) deliberately has no age-based retention yet: a row is send state,
// kept until its event or volunteer goes (cascade), and a sent one is the only proof that a rule
// did not send twice. When a window is wanted, add it to RETENTION_DAYS below and purge it from
// /api/cron/cleanup like DeliveryOutcome — never from the hourly reminder run.
export const RETENTION_DAYS = {
  /** Deactivated organisation, with its events, members, registrations, logs (cascade). */
  deactivatedOrganization: 30,
  /** Admin invitation never accepted, counted from its last send (a removed admin is deleted at once). */
  deactivatedAdmin: 30,
  /** Front-desk account (#1142) once every one of its accesses is over, counted from the latest
   * end among them; a never-activated account follows the same rule. No access at all: counted
   * from the account's creation. */
  frontDeskAccount: 90,
  /** A notification that failed for good, kept to investigate. */
  failedNotification: 30,
  /** Absorbed record of a member merge (#600): an inactive tombstone (`mergedIntoId` set, every
   * personal field cleared) kept only so history recorded under its id (event log, organisation
   * log) still resolves to the kept record. Its personal links do not survive the merge: moved
   * registrations and invites get new tokens (member-merge-transaction.ts). */
  mergedMemberTombstone: 30,
  /** Per-recipient SMTP outcome (#598): same window as a failed notification, for both failures
   * and the accepted outcomes kept alongside them (needed so #599 can tell a later send to the
   * same address succeeded). */
  deliveryOutcome: 30,
  /** Batch of emails sent at once (#1101): kind, author, counts, no recipient, no content. Three
   * years, like the volunteers' data of a past event, so an organisation can still say what it
   * sent for an event of the last seasons. */
  sendBatch: 1095,
  /** Targeted message (subject, text, audience, counts), #467. */
  targetedMessage: 365,
  /** Anonymous « utile ? » answer to a tutorial video (#646): not personal data, but no reason to
   * keep it longer than the videos it judges stay current; a year of answers is enough to find
   * the videos to improve, and a regenerated video starts fresh anyway (new revision). */
  videoFeedback: 365,
  /** Sending limits reached (#1100): organisation, limit, hour, counts; no address, no content.
   * The operator looks at the last 7 days; three months show whether a limit is hit again and again. */
  emailLimitHit: 90,
  /** Aggregated delivery counts of the transactional emails (#1269): organisation, day, kind,
   * outcome, count, no address and no content. Kept 13 months, so a season can be compared with
   * the previous one. */
  deliveryCounter: 395,
  /** A note between the successive teams of a poste (#1928): owner decision of 2026-12-22. Long
   * enough for a monthly rhythm to find the previous note. */
  teamNote: 90,
  /** A task ticked by a team (#1928), counted from its shift's day: the same 90 days as the notes. */
  posteTaskTick: 90,
  /** The link of a replacement call (#1927), counted from its shift's day: useless once the shift
   * has started, two days so the last time zone is over too. */
  replacementCallLink: 2,
  /** The operator's decisions (#810): space validated, refused, suspended, deleted, block list. */
  operatorLog: 365,
  /** One line per call of the organiser MCP connector (#1742): who, which assistant, which tool, never the answer. */
  mcpAccessLog: 365,
  /** A message draft an MCP assistant prepared (#1742, lot 4), not sent: subject, text, audience. */
  mcpMessageDraft: 30,
  /** Event changes an MCP assistant proposed (#1742, lot 5), not applied: a new event, shifts, sectors, sign-up questions. */
  mcpChangeProposal: 30,
  /** Self-service sign-up request (#810): name, contact name and address typed on /inscription. */
  signupRequest: 7,
  /** Operator alert rows in the outbox: title, message, health link, and the recipient's email.
   * Kept seven days so a same-day cleanup rerun finds the key and sends neither the push nor the
   * email again (src/lib/operator-alerts.ts). */
  operatorAlert: 7,
  /** Encrypted database dump on the server. */
  localBackup: 30,
  /** Copy of the encrypted dumps off site. */
  offsiteBackup: 90,
  /** Container logs, rotated on the nodes (manual setup, k8s/log-rotation.md). */
  technicalLogs: 90,
  /** Traefik access log, a JSON file on the node rotated daily (k8s/node/traefik-access.logrotate:
   * rotate and maxage; k8s/node/traefik-log-anonymise MAX_DAYS deletes what maxage misses), owner
   * decision of 2026-10-22: one year, to investigate abuse after the fact. */
  accessLogs: 365,
  /** Full client address and User-Agent in the access log; older files have the address
   * truncated to /24 or /48 and the User-Agent dropped (k8s/node/traefik-log-anonymise, FULL_IP_DAYS). */
  accessLogFullIp: 90,
} as const

export const DAY_MS = 24 * 60 * 60 * 1000
export const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS)

export type RetentionEntry = {
  data: string
  purpose: string
  /** In words, for people. */
  duration: string
  trigger: string
  mechanism: string
  backups: string
  /** Shown in the organisers' guide and the privacy page (the rest is operator detail). */
  public: boolean
}

const d = RETENTION_DAYS
const inBackups = `oui, jusqu'à ${d.localBackup} jours sur le serveur et ${d.offsiteBackup} jours hors site`

export const RETENTION: readonly RetentionEntry[] = [
  {
    data: "Membres, événements (dont le contact le jour J, nom et téléphone), créneaux, absences déclarées par un bénévole ou pour lui (dates de début et de fin, jamais de motif), inscriptions (dont la preuve d'acceptation de la convention des bénévoles pour une inscription publique : empreinte du texte accepté et date), versions de la convention déjà montrées à des bénévoles (texte par empreinte), pages, journaux d'activité, comptes organisateurs, doublons possibles ignorés, logo de l'organisation",
    purpose: "Organiser les événements de l'organisation",
    duration: `tant que l'organisation est active, événements passés compris, sauf les données des bénévoles d'un événement terminé depuis plus de 3 ans (ligne « Événement terminé depuis plus de 3 ans ») ; effacés ${d.deactivatedOrganization} jours après sa désactivation par l'opérateur (délai compté depuis la dernière modification de l'organisation désactivée) ; une organisation sans activité depuis ${INACTIVITY_MONTHS} mois suit la ligne « Organisation désactivée faute d'activité »`,
    trigger: "désactivation de l'organisation",
    mechanism: "nettoyage quotidien (cron cleanup), suppression en cascade",
    backups: inBackups,
    public: true,
  },
  {
    data: "Les mêmes données, pour une organisation suspendue pour abus (envoi de spam, contenu abusif) ; la raison de la suspension, notée par l'opérateur",
    purpose: "Enquête sur l'abus et défense des personnes visées",
    duration: "conservées pendant la suspension, jusqu'à la décision de l'opérateur : levée de la suspension (la règle ordinaire s'applique alors) ou suppression définitive",
    trigger: "suspension de l'organisation par l'opérateur",
    mechanism: "aucune suppression automatique pendant la suspension ; suppression définitive par l'opérateur",
    backups: inBackups,
    public: true,
  },
  {
    data: `Les mêmes données, pour une organisation désactivée faute d'activité : ${INACTIVITY_MONTHS} mois sans activité et sans événement prévu, puis trois messages à ses organisateurs (« Souhaitez-vous conserver votre espace ? » et deux rappels, chacun accepté par le serveur d'envoi pour au moins un organisateur, le suivant au plus tôt ${REMINDER_GAP_DAYS} jours de calendrier plus tard) restés sans réponse au moins ${FINAL_NOTICE_DAYS} jours après l'envoi du dernier rappel, et au moins ${MIN_DEACTIVATION_DAYS} jours après l'envoi du premier`,
    purpose: "Permettre à ses organisateurs de la réactiver eux-mêmes",
    duration: "conservées tant qu'elle est désactivée ; une réponse, une activité ou un événement prévu arrête la procédure avant la désactivation",
    trigger: "désactivation après trois messages sans réponse",
    mechanism: "aucune suppression automatique ; réactivation par un organisateur depuis la page de connexion, ou suppression définitive par l'opérateur",
    backups: inBackups,
    public: true,
  },
  {
    data: "Demande d'espace faite sur le site : nom de l'association, sa description et son besoin, nom et adresse email de la personne, et la réponse facultative à « Comment avez-vous connu le site ? »",
    purpose: "Confirmer l'adresse puis créer l'espace et son compte propriétaire",
    duration: `${d.signupRequest} jours après la demande, confirmée ou non (l'espace et le compte créés, et la description et la réponse « Comment avez-vous connu le site ? » gardées sur la fiche de l'espace pour l'opérateur, suivent ensuite les règles de l'organisation ; un espace dont le mot de passe n'a jamais été choisi est effacé avec son compte ${d.deactivatedAdmin} jours après sa création)`,
    trigger: "demande sur la page d'inscription",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: true,
  },
  {
    data: "Inscription publique en attente de confirmation par email : prénom, nom, adresse email, téléphone, date de naissance, commentaire, réponses aux questions, empreinte du lien de confirmation et échéance",
    purpose: "Réserver les places choisies le temps que le bénévole confirme son adresse, puis garder le résultat du lien",
    duration: "tant que l'événement existe ; les places provisoires sont libérées à l'échéance, la demande remplacée, expirée ou annulée ne tient plus de place ; effacée avec l'événement, à l'effacement des données du membre, à une fusion de fiches et à l'anonymisation de l'événement 3 ans après sa fin",
    trigger: "inscription publique sur un événement qui demande la confirmation de l'adresse",
    mechanism: "libération à l'échéance par le cron des rappels ; suppression en cascade avec l'événement ou le membre ; anonymisation des événements passés",
    backups: inBackups,
    public: true,
  },
  {
    data: "Liste de blocage des inscriptions : adresse email ou domaine bloqué, empreinte d'une adresse IP (jamais l'adresse elle-même), raison",
    purpose: "Empêcher les demandes d'espace abusives",
    duration: "jusqu'au retrait par l'opérateur ou jusqu'à l'échéance choisie ; une adresse IP est toujours bloquée pour une durée limitée, 90 jours au plus",
    trigger: "blocage par l'opérateur",
    mechanism: "nettoyage quotidien des entrées échues (cron cleanup)",
    backups: inBackups,
    public: true,
  },
  {
    data: "Journal des décisions de l'opérateur : espace validé, refusé, suspendu, désactivé ou supprimé (nom et identifiant de l'espace), ajout ou retrait de la liste de blocage (adresse ou domaine bloqué, jamais une adresse IP en clair), raison donnée, auteur et date",
    purpose: "Garder la trace des décisions de l'opérateur, y compris pour un espace supprimé depuis",
    duration: `${d.operatorLog} jours après la décision`,
    trigger: "décision de l'opérateur",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: true,
  },
  {
    data: "Accès donnés à un assistant IA par un organisateur : l'assistant (son identifiant et son nom déclaré), les droits accordés, l'organisateur, la date de l'autorisation et de la dernière utilisation ; codes et jetons d'accès, sous forme d'empreinte seulement",
    purpose: "Permettre à l'assistant autorisé de lire les données de l'organisation au nom de l'organisateur, d'y préparer des brouillons et des propositions dans la limite des droits accordés, et lui retirer cet accès",
    duration: "tant que l'accès n'est pas retiré ; un code expire après 60 secondes, un jeton d'accès après 30 minutes, un jeton de renouvellement après 30 jours, et l'autorisation doit être redonnée au plus tard après 90 jours",
    trigger: "autorisation donnée par un organisateur",
    mechanism: "retrait par l'organisateur ou un propriétaire, désactivation des assistants IA par un propriétaire (tous les accès de l'organisation), effacement de l'organisateur ou de l'organisation ; codes et jetons échus supprimés par le nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: true,
  },
  {
    data: "Brouillons de messages préparés par un assistant IA : objet, texte, destinataires choisis (un groupe, jamais une liste de personnes), événement, nom de l'assistant et date",
    purpose: "Laisser l'organisateur relire, modifier et envoyer lui-même un message que l'assistant a préparé",
    duration: `jusqu'à son envoi, sa programmation ou sa suppression par l'organisateur, au plus ${d.mcpMessageDraft} jours`,
    trigger: "demande de l'organisateur à son assistant IA",
    mechanism: "supprimé à l'envoi, à la programmation ou par l'organisateur ; nettoyage quotidien (cron cleanup) ; effacé avec l'événement, à son anonymisation ou avec l'organisation",
    backups: inBackups,
    public: true,
  },
  {
    data: "Changements d'événement proposés par un assistant IA : nouvel événement (titre, dates, lieu, description, consignes), secteurs et créneaux à créer ou modifier (libellés, horaires, places, consignes), questions d'inscription à ajouter, état de départ des créneaux et des questions concernés, événement, nom de l'assistant et date",
    purpose: "Laisser l'organisateur relire les changements que l'assistant propose et les appliquer ou les rejeter lui-même",
    duration: `jusqu'à leur application ou leur rejet par l'organisateur, au plus ${d.mcpChangeProposal} jours`,
    trigger: "demande de l'organisateur à son assistant IA",
    mechanism: "supprimés à l'application, au rejet ou au remplacement par une version plus récente ; nettoyage quotidien (cron cleanup) ; effacés avec l'événement, à son anonymisation ou avec l'organisation",
    backups: inBackups,
    public: true,
  },
  {
    data: "Journal des appels des assistants IA : date, organisation, organisateur, assistant, type d'appel, outil appelé et suite donnée (servi, ou motif du refus) ; jamais le contenu des réponses ni l'adresse IP",
    purpose: "Pouvoir retracer ce qu'un assistant a consulté, et en répondre",
    duration: `${d.mcpAccessLog} jours après l'appel`,
    trigger: "appel d'un assistant IA",
    mechanism: "nettoyage quotidien (cron cleanup) ; effacé avec l'organisation",
    backups: inBackups,
    public: true,
  },
  {
    data: "Choix d'un bénévole d'afficher ou non son prénom et l'initiale de son nom aux autres bénévoles confirmés d'un événement : affiché, à confirmer ou masqué, version du texte accepté, manière (formulaire d'inscription ou page « Mes inscriptions ») et date ; les changements sont aussi notés dans le journal de l'événement",
    purpose: "N'afficher le nom qu'avec l'accord de la personne, et pouvoir le montrer",
    duration: `tant que l'événement existe ; les noms ne sont plus montrés après le dernier jour de l'événement ; effacé avec l'événement ou le membre, à l'effacement des données du membre, à une fusion de fiches (le choix ne passe jamais d'une fiche à l'autre) et à l'anonymisation de l'événement 3 ans après sa fin`,
    trigger: "choix du bénévole",
    mechanism: "suppression en cascade ; effacement, fusion et anonymisation le suppriment",
    backups: inBackups,
    public: true,
  },
  {
    data: "Mots laissés entre les équipes d'un poste, sur un événement où l'organisation les a activés : texte, bénévole qui l'a écrit, créneau et date ; mots de l'organisation à un poste : texte, poste et date",
    purpose: "Transmettre une information pratique à l'équipe suivante ; lus par les bénévoles confirmés sur le poste (créneau à venir ou terminé depuis moins de 7 jours) et par les organisateurs",
    duration: `${d.teamNote} jours après leur écriture, ou avec l'événement ; un mot de bénévole aussi avec son créneau, un mot de l'organisation avec le poste supprimé`,
    trigger: "mot laissé par un bénévole ou affiché par l'organisation",
    mechanism: "nettoyage quotidien (cron cleanup) ; suppression par la personne qui l'a écrit ou par un organisateur ; un mot de bénévole est effacé avec les données du membre, tous à l'anonymisation de l'événement",
    backups: inBackups,
    public: true,
  },
  {
    data: "Tâches d'un poste cochées pour un créneau : la tâche, le créneau et l'heure, sans le nom de la personne qui a coché",
    purpose: "Savoir ce que l'équipe du créneau a fait ; lu par les bénévoles confirmés sur ce créneau, par les organisateurs et par l'accueil",
    duration: `${d.posteTaskTick} jours après le jour du créneau, ou avec le créneau ou l'événement`,
    trigger: "jour du créneau",
    mechanism: "nettoyage quotidien (cron cleanup) ; les listes de tâches et leurs coches sont effacées à l'anonymisation de l'événement",
    backups: inBackups,
    public: true,
  },
  {
    data: "Accord d'un bénévole pour que l'organisation lui écrive quand une place se libère sur un événement (« Je peux dépanner ») et sa date ; les changements sont aussi notés dans le journal de l'événement",
    purpose: "N'écrire pour un remplacement qu'aux personnes qui l'ont accepté",
    duration: "jusqu'à ce que la personne retire son accord ; effacé avec l'événement ou le membre, quand l'organisation change l'adresse du membre, à l'effacement des données du membre, à une fusion de fiches (l'accord ne passe jamais d'une fiche à l'autre) et à l'anonymisation de l'événement 3 ans après sa fin",
    trigger: "choix du bénévole",
    mechanism: "suppression par la personne ; suppression en cascade ; effacement, fusion et anonymisation le suppriment",
    backups: inBackups,
    public: true,
  },
  {
    data: "Lien d'un appel de remplacement, envoyé à une personne pour un créneau : seule l'empreinte du lien est gardée, avec la date d'envoi",
    purpose: "Permettre à la personne de prendre la place, ou d'arrêter ces appels, sans se connecter",
    duration: `${d.replacementCallLink} jours après le jour du créneau, ou avec l'accord de la personne ; le lien ne sert plus dès que le créneau commence`,
    trigger: "date du créneau",
    mechanism: "nettoyage quotidien (cron cleanup) ; suppression en cascade avec l'accord, le créneau ou l'événement",
    backups: inBackups,
    public: true,
  },
  {
    data: "Événement supprimé par un organisateur",
    purpose: "—",
    duration: "effacé immédiatement, avec ses créneaux, inscriptions, invitations, réponses aux questions, responsables, pages, jalons, messages ciblés et programmés et son journal",
    trigger: "suppression définitive d'un événement archivé",
    mechanism: "suppression en cascade",
    backups: inBackups,
    public: true,
  },
  {
    data: "Organisation supprimée par l'opérateur du service",
    purpose: "—",
    duration: "effacée immédiatement, avec ses membres et ses organisateurs",
    trigger: "suppression définitive d'une organisation désactivée",
    mechanism: "suppression en cascade",
    backups: inBackups,
    public: true,
  },
  {
    data: "Fiche absorbée par une fusion de membres : fiche inactive sans donnée personnelle, gardée pour que l'historique enregistré sous son ancien identifiant reste rattaché à la fiche conservée",
    purpose: "Historique de l'organisation, rattaché à la fiche conservée",
    duration: `${d.mergedMemberTombstone} jours après la fusion`,
    trigger: "fusion de deux fiches membre",
    mechanism: "nettoyage quotidien (cron cleanup) ; les résultats d'envoi encore liés à cette fiche sont effacés avec elle",
    backups: inBackups,
    public: true,
  },
  {
    data: "Réponses « Je ne peux pas » d'un membre pour un créneau : une par membre et par créneau, avec la date de la réponse",
    purpose: "Ne pas reproposer par erreur un créneau auquel la personne a déjà répondu non, et montrer la raison à l'organisation",
    duration: "tant que l'événement existe, comme son invitation ; la réponse est supprimée quand la personne prend le créneau, à l'effacement de ses données et à une fusion de fiches, et avec l'événement ou à son anonymisation 3 ans après sa fin",
    trigger: "réponse depuis le lien de l'email",
    mechanism: "suppression à la prise du créneau, à l'effacement et à la fusion ; suppression en cascade avec le membre, le créneau ou l'événement",
    backups: inBackups,
    public: true,
  },
  {
    data: "Événement terminé depuis plus de 3 ans : sur ses inscriptions, l'identité des bénévoles (nom, email, téléphone, par leur fiche de membre), leurs commentaires et téléphones ; ses réponses aux questions (aussi celles que le journal a notées quand un bénévole les a modifiées), invitations, réponses « Je ne peux pas » par créneau, disponibilités datées, affectations en brouillon, propositions d'affectations, objectifs d'heures et responsables de secteur",
    purpose: "Ne pas garder sans fin les données personnelles d'événements anciens",
    duration: `anonymisées 3 ans après la fin de l'événement : ses inscriptions passent à une fiche « Bénévole effacé » par personne, sans lien avec sa fiche de membre (effectifs, heures et présences gardés, sans nom), le reste est effacé ; l'événement lui-même (titre, dates, créneaux, totaux) et les fiches des membres restent. L'organisation est prévenue ${PAST_EVENT_NOTICE_DAYS} jours avant la première anonymisation, puis les événements qui atteignent 3 ans sont anonymisés chaque mois. Règle appliquée lorsque l'opérateur du service l'active`,
    trigger: "3 ans après la fin de l'événement",
    mechanism: "nettoyage quotidien (cron cleanup) avec PAST_EVENT_RETENTION=enforce : un préavis unique par organisation, puis un lot par mois ; sans cette variable, observation seulement (« Statistiques » du super admin et réponse du nettoyage). Une sauvegarde restaurée est anonymisée de nouveau au lot suivant (marque `personalDataAnonymizedAt` de l'événement)",
    backups: inBackups,
    public: true,
  },
  {
    data: "Disponibilités datées d'un membre pour un événement : plages libres ou « pas disponible » date par date, qui les a saisies et quand, et le lien personnel « Indiquer mes disponibilités » (son empreinte et sa copie chiffrée) ; affectations en brouillon de l'organisation (une personne sur un créneau, en attente, publiée ou retirée) et la trace de leurs publications ; propositions d'affectations (les choix de l'organisateur, les données lues pour le calcul, le résultat et ses explications) et objectifs d'heures par personne",
    purpose: "Préparer les affectations de l'événement ; vues par les organisateurs seulement",
    duration: "avec l'événement : effacées 3 ans après sa fin (ligne « Événement terminé depuis plus de 3 ans »), à l'effacement des données du membre, ou avec l'événement ; le lien est révoqué quand la collecte est arrêtée, les réponses restent",
    trigger: "fin de l'événement, effacement du membre, suppression de l'événement",
    mechanism: "anonymisation des événements passés, effacement à la demande, suppression en cascade",
    backups: inBackups,
    public: true,
  },
  {
    data: "Membres retirés, inscriptions annulées ou refusées, questions archivées",
    purpose: "Historique de l'organisation",
    duration: "tant que l'organisation existe (tant que leur événement existe pour les inscriptions et les questions), sauf anonymisation 3 ans après la fin de l'événement (ligne précédente) et effacement des données personnelles d'un membre à sa demande (ligne suivante)",
    trigger: "—",
    mechanism: "effacés avec l'organisation ou l'événement",
    backups: inBackups,
    public: true,
  },
  {
    data: "Données personnelles d'un membre dont l'effacement est demandé : nom, email, téléphone, date de naissance, notes, étiquettes, disponibilités, commentaires et téléphones de ses inscriptions, invitations (dont « pas disponible »), réponses « Je ne peux pas » par créneau, disponibilités datées des événements, affectations en brouillon, objectifs d'heures et place dans les propositions d'affectations, réponses aux questions, abonnements aux notifications, choix d'afficher son nom aux autres bénévoles, désignations comme responsable de secteur à son adresse, emails en file d'envoi qui la concernent, résultats d'envoi",
    purpose: "Droit à l'effacement",
    duration: "effacées immédiatement ; la fiche devient « Bénévole effacé » et ses inscriptions restent, sans identité, pour les effectifs, les heures et l'historique",
    trigger: "effacement par un propriétaire ou un organisateur depuis la page du membre",
    mechanism: "effacement à la demande, en une transaction ; rejoué après une restauration de sauvegarde depuis le registre des effacements (procédure manuelle, docs/rgpd/procedure-effacement.md)",
    backups: inBackups,
    public: true,
  },
  {
    data: "Registre des effacements : identifiant de la fiche effacée, empreinte salée de son adresse email (jamais l'adresse), date ; aussi écrit dans les journaux techniques",
    purpose: "Rejouer les effacements après une restauration de sauvegarde",
    duration: "tant que l'organisation existe",
    trigger: "effacement des données personnelles d'un membre",
    mechanism: "effacé avec l'organisation (cron cleanup, suppression en cascade)",
    backups: inBackups,
    public: false,
  },
  {
    data: "Alertes envoyées à l'opérateur : titre, message, lien vers la page de santé, et l'adresse email du destinataire dans la file d'envoi",
    purpose: "Éviter qu'une même alerte soit renvoyée plusieurs fois le même jour, et garder la trace de ce qui a été signalé",
    duration: `${d.operatorAlert} jours après leur mise en file`,
    trigger: "envoi d'une alerte à l'opérateur",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: false,
  },
  {
    data: "Emails en file d'envoi (destinataire et contenu)",
    purpose: "Envoyer les emails",
    duration: `effacés chaque nuit une fois partis ; ceux en échec ou annulés ${d.failedNotification} jours après leur mise en file`,
    trigger: "envoi, échec définitif ou annulation (organisation désactivée)",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: true,
  },
  {
    data: "Compteurs d'emails transactionnels : organisation (ou « plateforme » pour les emails sans organisation), jour de mise en file, type d'email, résultat (envoyé, en échec ou annulé) et classe de la raison d'annulation, nombre ; ni destinataire, ni adresse, ni contenu, ni identifiant de bénévole",
    purpose: "Savoir ce qui a été envoyé et ce qui n'est pas parti, après la purge de la file d'envoi",
    duration: `${d.deliveryCounter} jours après le jour de mise en file`,
    trigger: "purge d'un email de la file d'envoi",
    mechanism: "nettoyage quotidien (cron cleanup) ; effacés avec l'organisation",
    backups: inBackups,
    public: true,
  },
  {
    data: "Résultats d'envoi par destinataire : statut accepté/rejeté/échec, motif normalisé, codes, empreinte de l'adresse",
    purpose: "Fournir l'email à l'organisation, et permettre de corriger une adresse en échec",
    duration: `${d.deliveryOutcome} jours`,
    trigger: "envoi",
    mechanism: "nettoyage quotidien (cron cleanup) ; effacés aussi si le membre est effacé",
    backups: inBackups,
    public: true,
  },
  {
    data: "Plafonds d'envoi atteints : organisation, plafond concerné, type d'email, heure, nombres d'emails retenus et refusés ; ni adresse, ni destinataire, ni contenu",
    purpose: "Permettre à l'opérateur de voir quelle organisation atteint quel plafond, et à quelle fréquence",
    duration: `${d.emailLimitHit} jours après le dernier email retenu ou refusé de l'heure`,
    trigger: "un email retenu ou refusé par un plafond d'envoi",
    mechanism: "nettoyage quotidien (cron cleanup) ; effacés avec l'organisation",
    backups: inBackups,
    public: false,
  },
  {
    data: "Envois groupés d'emails (invitations, relances, rappels, messages) : type d'envoi, événement, organisateur qui l'a lancé, date, nombre de destinataires et nombres d'emails envoyés, retenus par un plafond d'envoi, en échec ou annulés ; ni destinataire, ni adresse, ni contenu ; et l'entrée correspondante du journal d'activité de l'organisation",
    purpose: "Permettre à l'organisation de suivre un envoi dans son ensemble, et de savoir plus tard ce qui a été envoyé pour un événement",
    duration: `${d.sendBatch} jours après l'envoi, ou avec l'événement`,
    trigger: "envoi groupé depuis un événement",
    mechanism: "nettoyage quotidien (cron cleanup) ; effacés avec l'événement ou l'organisation",
    backups: inBackups,
    public: true,
  },
  {
    data: "Messages ciblés (objet, texte, public, nombres)",
    purpose: "Historique des communications de l'événement",
    duration: `${d.targetedMessage} jours, ou avec l'événement`,
    trigger: "envoi du message",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: true,
  },
  {
    // #1019: a scheduled message keeps its text until it goes; then the history row above holds it.
    data: "Messages programmés (objet, texte, public, heure prévue)",
    purpose: "Envoyer le message à l'heure choisie, puis garder la trace d'un envoi annulé ou non envoyé",
    duration: `${d.targetedMessage} jours après l'heure prévue, ou avec l'événement`,
    trigger: "programmation du message",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: true,
  },
  {
    data: "Invitations d'organisateur non acceptées",
    purpose: "Permettre d'accepter ou de renvoyer l'invitation",
    duration: `effacées ${d.deactivatedAdmin} jours après leur dernier envoi`,
    trigger: "invitation ou renvoi",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: true,
  },
  {
    data: "Compte d'accès accueil d'un événement (nom, adresse email, mot de passe haché) et son droit, une fois tous ses accès terminés",
    purpose: "Permettre à une personne extérieure à l'équipe de marquer les présences d'un seul événement",
    duration: `effacé ${d.frontDeskAccount} jours après la fin de son dernier accès (le plus tardif de ses droits) ; la fin d'un droit est la première de sa révocation, de son échéance et de la fin de l'événement, et un compte sans accès est effacé ${d.frontDeskAccount} jours après sa création ; un compte jamais activé suit la même règle`,
    trigger: "fin du dernier accès du compte",
    mechanism: "nettoyage quotidien (cron cleanup) ; le droit est supprimé avec le compte",
    backups: inBackups,
    public: true,
  },
  {
    data: "Organisateur retiré de l'équipe",
    purpose: "—",
    duration: "effacé immédiatement",
    trigger: "retrait par un propriétaire",
    mechanism: "suppression à la demande",
    backups: inBackups,
    public: true,
  },
  {
    data: "Bénévoles sans organisation ni inscription",
    purpose: "—",
    duration: "effacés au nettoyage suivant",
    trigger: "plus aucune inscription ni organisation",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: true,
  },
  {
    data: "Jetons de réinitialisation de mot de passe expirés",
    purpose: "Sécurité",
    duration: "effacés dès leur expiration, au nettoyage suivant",
    trigger: "expiration",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: false,
  },
  {
    data: "Compteurs de limitation de fréquence (adresse IP, email saisi à la connexion ou identifiant) ; ceux de la réponse « utile ? » aux vidéos restent en mémoire du processus, jamais en base",
    purpose: "Protéger contre les abus",
    duration: "effacés au nettoyage qui suit la fin de leur fenêtre (15 minutes à 1 heure)",
    trigger: "fin de la fenêtre",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: false,
  },
  {
    data: "Identifiant aléatoire d'une session d'administration terminée par « Se déconnecter » (rien d'autre sur la session ni sur la personne)",
    purpose: "Refuser une copie du cookie de session après la déconnexion",
    duration: `effacé au nettoyage qui suit la fin de la durée maximale de la session (${SESSION_ABSOLUTE_SECONDS / 86_400} jours après la connexion)`,
    trigger: "déconnexion",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: false,
  },
  {
    data: "Jetons personnels en clair (colonnes héritées, sans clé de chiffrement)",
    purpose: "Renvoyer les liens personnels",
    duration: "chiffrés puis effacés au nettoyage suivant dès qu'une clé est configurée (clé obligatoire en production)",
    trigger: "configuration de TOKEN_ENCRYPTION_KEY",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: false,
  },
  {
    data: "Réponses « Cette vidéo vous a-t-elle été utile ? » : identifiant et révision de la vidéo, langue, oui ou non, contexte de lecture (bibliothèque vidéo ou documentation), jour ; anonymes, sans adresse IP, cookie, compte ni organisation (pas une donnée personnelle)",
    purpose: "Repérer les vidéos tutorielles à améliorer",
    duration: `${d.videoFeedback} jours`,
    trigger: "réponse",
    mechanism: "nettoyage quotidien (cron cleanup)",
    backups: inBackups,
    public: false,
  },
  {
    data: "Historique des nouveautés produit envoyées aux organisateurs (objet, contenu, auteur, nombres)",
    purpose: "Historique des envois",
    duration: "sans limite : aucune purge",
    trigger: "envoi",
    mechanism: "aucun",
    backups: inBackups,
    public: false,
  },
  {
    data: "Abonnements aux notifications du navigateur",
    purpose: "Envoyer les rappels et messages sur l'appareil",
    duration: "jusqu'au désabonnement, ou dès que le service de notification signale l'appareil disparu",
    trigger: "désabonnement ou réponse 404/410 du service",
    mechanism: "suppression à l'envoi",
    backups: inBackups,
    public: false,
  },
  {
    data: "Sauvegardes chiffrées de la base",
    purpose: "Restaurer après un incident",
    duration: `${d.localBackup} jours sur le serveur, ${d.offsiteBackup} jours en copie hors site`,
    trigger: "création de la sauvegarde",
    mechanism: "rotation par les CronJobs de sauvegarde (k8s/cronjob-backup*.yaml)",
    backups: "—",
    public: true,
  },
  {
    data: "Journaux techniques des conteneurs (messages de l'application et des services, sans les journaux d'accès du proxy)",
    purpose: "Sécurité et débogage",
    duration: `${d.technicalLogs} jours`,
    trigger: "écriture du journal",
    mechanism: "procédure manuelle : rotation sur les nœuds (k8s/log-rotation.md), à vérifier sur le serveur",
    backups: "non",
    public: false,
  },
  {
    data: "Journaux d'accès du proxy : date et heure, adresse IP du visiteur, site et page demandés (sans les liens personnels), méthode, statut, durée, taille de la réponse, navigateur et système déclarés (en-tête User-Agent) ; aucun autre en-tête. Le même fichier reçoit les requêtes des autres sites hébergés sur le serveur",
    purpose: "Sécurité, détection des abus et débogage ; analyse de la fréquentation, des erreurs et des performances, sans cookie ni profil individuel",
    duration: `${d.accessLogs} jours ; l'adresse IP complète et le navigateur pendant ${d.accessLogFullIp} jours, puis l'adresse réduite à son réseau (adresse IPv4 sans son dernier nombre, adresse IPv6 limitée à ses trois premiers groupes) et le navigateur retiré`,
    trigger: "requête reçue par le serveur",
    mechanism: "procédure manuelle : fichier du nœud tourné chaque jour, adresses réduites et fichiers échus supprimés chaque nuit (k8s/log-rotation.md), à vérifier sur le serveur",
    backups: "non",
    public: false,
  },
  {
    data: "Exports (CSV, JSON, PDF, calendrier, attestation de bénévolat)",
    purpose: "Sortir ses données",
    duration: "rien n'est conservé : générés à la demande",
    trigger: "—",
    mechanism: "—",
    backups: "non",
    public: false,
  },
]

// Markdown table cell: backslashes first, then pipes, so an escape can't be undone.
const cell = (s: string) => s.replace(/\\/g, "\\\\").replace(/\|/g, "\\|")

/** The organisers' documentation unit that holds their retention table (#649, content/guide/). */
export const RETENTION_GUIDE_SOURCE = "content/guide/exporter-et-conserver-ses-donnees.md"

/** The organisers' table (RETENTION_GUIDE_SOURCE): data and retention. */
export function retentionGuideTable(): string {
  return ["| Données | Conservation |", "|---|---|", ...RETENTION.filter((e) => e.public).map((e) => `| ${cell(e.data)} | ${cell(e.duration)} |`)].join("\n")
}

/** The full matrix (docs/retention.md). */
export function retentionMatrixTable(): string {
  return [
    "| Données | Finalité | Durée | Déclencheur | Mécanisme | Dans les sauvegardes |",
    "|---|---|---|---|---|---|",
    ...RETENTION.map((e) => `| ${[e.data, e.purpose, e.duration, e.trigger, e.mechanism, e.backups].map(cell).join(" | ")} |`),
  ].join("\n")
}

export const TABLE_START = "<!-- retention:start (généré depuis src/lib/retention.ts, npm run retention:docs) -->"
export const TABLE_END = "<!-- retention:end -->"

/** Replaces the generated section of a Markdown file. */
export function withTable(markdown: string, table: string): string {
  const i = markdown.indexOf(TABLE_START)
  const j = markdown.indexOf(TABLE_END)
  if (i === -1 || j === -1 || j < i) throw new Error("retention markers missing")
  return `${markdown.slice(0, i + TABLE_START.length)}\n${table}\n${markdown.slice(j)}`
}
