// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Turns EventLog entries into readable French. Two levels:
 *   - `describeEntry`: one line, used in the explorer list.
 *   - `narrateChain`: a causal chain (from getCausalChain) as a short story, following
 *     causedByLogId links only — it never infers a connection from timing/proximity, so a
 *     chain that happens to have gaps just reads as a sequence of separate sentences instead
 *     of inventing a "which caused" that isn't backed by data.
 */
import type { EventLogEntry, ShiftLabel } from "./event-log-read"
import { APP_TIME_ZONE } from "./time-zone"
import { listingChangeLabel } from "./event-visibility"
import { logValueLabel } from "./log-value-labels"
import { ATTENDANCE_LABELS, type AttendanceState } from "./attendance-state"
import { fmtDuration } from "./signup-recap"

const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" })


/** The action an availability acknowledgement was given for (#1146, lot B), as stored in `via`. */
const ACK_VIA_WORDS: Record<string, string> = {
  manual_add: "ajout par l'organisation",
  accept: "acceptation d'une demande",
  restore: "inscription rétablie",
  swap: "échange validé",
}

/**
 * The evidence of an availability acknowledgement (src/lib/availability-assist.ts
 * availabilityAckChanges): « pas disponible 1 h 30 sur 6 h (acceptation d'une demande) ». Never
 * the ranges, which the entry does not hold.
 */
export function ackEvidenceText(v: unknown): string | null {
  if (!v || typeof v !== "object") return null
  const e = v as { via?: unknown; outsideMinutes?: unknown; totalMinutes?: unknown }
  if (typeof e.outsideMinutes !== "number" || typeof e.totalMinutes !== "number") return null
  const how = typeof e.via === "string" && ACK_VIA_WORDS[e.via] ? ` (${ACK_VIA_WORDS[e.via]})` : ""
  return `pas disponible ${fmtDuration(e.outsideMinutes)} sur ${fmtDuration(e.totalMinutes)}${how}`
}

/**
 * The evidence of an absence acknowledgement (#1923, absenceAckChanges): « absence du 2031-03-03
 * au 2031-03-06 (ajout à la main) », dates only, never a reason (none is asked).
 */
export function absenceAckEvidenceText(v: unknown): string | null {
  if (!v || typeof v !== "object") return null
  const e = v as { via?: unknown; fromDay?: unknown; untilDay?: unknown }
  if (typeof e.fromDay !== "string" || typeof e.untilDay !== "string") return null
  const how = typeof e.via === "string" && ACK_VIA_WORDS[e.via] ? ` (${ACK_VIA_WORDS[e.via]})` : ""
  const days = e.fromDay === e.untilDay ? `le ${dateFmt.format(new Date(`${e.fromDay}T12:00:00Z`))}` : `du ${dateFmt.format(new Date(`${e.fromDay}T12:00:00Z`))} au ${dateFmt.format(new Date(`${e.untilDay}T12:00:00Z`))}`
  return `absence déclarée ${days}${how}`
}

function fmtValue(v: unknown): string {
  if (v === null || v === undefined) return "—"
  if (typeof v === "boolean") return v ? "oui" : "non"
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return dateFmt.format(new Date(v))
  return String(v)
}

/** One line per changed field, e.g. "places : 3 → 4". Field names get a French label when known. */
const FIELD_LABELS: Record<string, string> = {
  // Anonymisation of a past event (#813): counts only, never a name.
  registrations: "inscriptions anonymisées",
  answers: "réponses aux questions",
  invites: "invitations",
  shiftDeclines: "réponses « Je ne peux pas » pour un créneau",
  sectorLeaders: "responsables de secteur",
  capacity: "places",
  minVolunteers: "minimum de personnes",
  status: "statut",
  date: "date",
  startTime: "heure de début",
  // A recurring permanence's rhythm in words (#1920).
  rhythm: "rythme",
  endTime: "heure de fin",
  roleName: "poste",
  label: "libellé",
  waitlistEnabled: "liste d'attente",
  requiresApproval: "sur validation",
  // « Cumulable avec un autre créneau » (#986).
  overlapAllowed: "cumulable avec un autre créneau",
  // « Attribué par l'organisation uniquement » (#1145).
  assignedOnly: "attribué par l'organisation uniquement",
  // Shift share link (#1386): accepts a sign-up after the event's registrations closed.
  acceptsAfterClose: "accepte après la fermeture des inscriptions",
  // « Accès par une réponse » (#962).
  reservedAnswer: "accès par une réponse",
  // « Repas sur le pouce possible » (#1171, lot 2).
  mealOnTheGo: "repas sur le pouce possible",
  // Place of a mission (#1171, lot 2).
  placeId: "lieu de la mission",
  shiftId: "créneau",
  source: "origine",
  comment: "commentaire",
  title: "titre",
  kind: "type d'événement",
  publicStatus: "statut de publication",
  startDate: "date de début",
  endDate: "date de fin",
  publicInstructions: "instructions publiques",
  remindersEnabled: "rappels automatiques",
  requirePhone: "téléphone obligatoire",
  // Shift roster between volunteers (#1068): the event's setting, and a volunteer's own choice.
  shiftRosterEnabled: "qui est inscrit, visible des bénévoles confirmés et des membres invités",
  // Default view of the shifts on the public page (#1407).
  publicShiftView: "affichage des créneaux par défaut",
  overlapsAllowed: "créneaux qui se chevauchent",
  teamNotesEnabled: "mots entre équipes",
  posteTasks: "nombre de tâches du poste",
  replacementCallsEnabled: "appels de remplacement",
  rosterName: "nom affiché aux autres bénévoles",
  rosterAudience: "nom visible par",
  isListed: "visibilité",
  audience: "destinataires",
  recipients: "nombre de destinataires",
  subject: "objet",
  resent: "envois relancés",
  scheduledFor: "envoi prévu",
  reason: "raison",
  // Shift swaps (#1174): the request's state and why it ended.
  swapStatus: "demande d'échange",
  swapReason: "motif",
  personalLink: "lien personnel",
  confirmationEmail: "email de confirmation",
  outsideVolunteering: "hors bénévolat",
  // Share links per group (#947).
  name: "nom",
  roleNames: "postes",
  hideFull: "créneaux complets masqués",
  groupLink: "lien de groupe",
  // A milestone's owner (#985).
  ownerId: "qui s'en occupe",
  // A check-in (#399): the time it was recorded, « enregistrée » for an undone one (stored as "set").
  checkedInAt: "présence",
  // A recorded absence, departure or their undo (#1141): the state before and after, in words.
  attendance: "pointage",
  // A volunteer's answer changed from the personal page (#984); `question` names it in the sentence.
  answer: "réponse",
  // A follow-up question's condition (#1016): « Si « Oui » à « … » », or none.
  condition: "affichée seulement",
  // Who a question is asked to (#1140): « tous les bénévoles », or the postes.
  displayScope: "posée à",
  // Sectors (#1147): a poste's sector (by name), the event's option and how many postes moved.
  sector: "secteur",
  sectorsEnabled: "organisation des postes par secteurs",
  publicSectorGrouping: "créneaux regroupés par secteur sur la page d'inscription",
  // Shift swaps (#1174): the event's options.
  shiftSwapsEnabled: "demandes d'échange de créneaux",
  shiftSwapsApproval: "validation de chaque échange",
  // Breaks and workload protection (#1171): the event's option and a summary of its limits.
  workloadProtectionEnabled: "protection des pauses et de la charge",
  workloadPolicy: "limites de pauses et de charge",
  // Dated availability (#1146): the event's option and its deadline; how many dates an answer gave.
  availabilityEnabled: "collecte des disponibilités",
  availabilityDeadline: "date limite des disponibilités",
  dates: "dates",
  // Added by an organiser outside the person's declared availability, knowingly (#1146, lot B).
  outsideAvailability: "ajout confirmé hors des disponibilités indiquées",
  availabilityAck: "hors des disponibilités indiquées",
  // Placed knowingly during the person's declared absence (#1923).
  absenceAck: "pendant une absence déclarée",
  // Added knowingly to a full or closed shift (AUTHZ-15): the state confirmed, after the addition.
  shiftOverride: "ajout confirmé sur un créneau complet ou fermé",
  // A shift cancelled with people registered (AUTHZ-15): whether they were emailed.
  volunteersNotified: "inscrits prévenus par email",
  postes: "postes",
}

/**
 * `shiftLabels` resolves the `shiftId` field's raw id to a readable label (see
 * event-log-read.ts's resolveShiftLabels) — e.g. "créneau : — → Bar · 25/06 18:15–19:00" instead
 * of a raw cuid. Falls back to the id itself when not found (shift deleted, or map not passed),
 * which doubles as a de facto "debug mode": pass no map and ids show as-is.
 *
 * A `shiftId` entry with `from === to` is dropped from the diff list on purpose: some write
 * paths (e.g. a cancellation) record it unchanged, purely so `describeEntry`/`narrateChain` can
 * name the shift in their sentence (see `shiftPhrase` below) — it would be misleading to also
 * show it here as if it were a real change.
 *
 * Known stored values (statuses, source, publication status) read in French, see
 * log-value-labels.ts (#929); `entityType` tells a shift's `status` from a registration's.
 */
export function describeChanges(changes: EventLogEntry["changes"], shiftLabels?: Record<string, ShiftLabel>, entityType?: string): string[] {
  if (!changes) return []
  return Object.entries(changes)
    .filter(([field, { from, to }]) => (field !== "shiftId" && field !== "question") || from !== to)
    .map(([field, { from, to }]) => {
      const label = FIELD_LABELS[field] ?? field
      const fmt = (v: unknown) =>
        field === "shiftId" && typeof v === "string" ? shiftLabels?.[v]?.compact ?? v
        // An admin account deleted since: its id says nothing to the reader.
        : field === "ownerId" && typeof v === "string" ? shiftLabels?.[v]?.compact ?? "compte supprimé"
        : field === "isListed" ? listingChangeLabel(v)
        : field === "answer" && (v === null || v === undefined) ? "pas de réponse"
        : field === "checkedInAt" && v === "set" ? "enregistrée"
        : field === "attendance" && typeof v === "string" && v in ATTENDANCE_LABELS ? ATTENDANCE_LABELS[v as AttendanceState].toLowerCase()
        : field === "availabilityAck" && v !== null && v !== undefined ? ackEvidenceText(v) ?? "confirmé"
        : field === "absenceAck" && v !== null && v !== undefined ? absenceAckEvidenceText(v) ?? "confirmé"
        : logValueLabel(field, v, entityType) ?? fmtValue(v)
      return `${label} : ${fmt(from)} → ${fmt(to)}`
    })
}

/** The shift a Registration entry's `changes.shiftId` refers to, in prose form, or "". */
function shiftPhrase(entry: Pick<EventLogEntry, "changes">, shiftLabels?: Record<string, ShiftLabel>): string {
  const field = entry.changes?.shiftId
  const shiftId = field ? (typeof field.to === "string" ? field.to : field.from) : undefined
  if (typeof shiftId !== "string") return ""
  const prose = shiftLabels?.[shiftId]?.prose
  return prose ? ` pour le créneau ${prose}` : ""
}

/**
 * One sentence per action written to EventLog. Every code logged anywhere must have one:
 * src/lib/__tests__/log-action-labels.test.ts scans the source and fails on a missing entry (#704).
 */
export const ACTION_VERB: Record<string, (actor: string) => string> = {
  "shift.created": (a) => `${a} a créé ce créneau`,
  "shift.updated": (a) => `${a} a modifié ce créneau`,
  "shift.cancelled": (a) => `${a} a annulé ce créneau`,
  "recurrence.created": (a) => `${a} a créé une permanence récurrente`,
  "recurrence.updated": (a) => `${a} a modifié une permanence récurrente à partir d'une date`,
  "recurrence.stopped": (a) => `${a} a arrêté une permanence récurrente à partir d'une date`,
  "registration.created": (a) => `${a} a enregistré une inscription`,
  "registration.updated": (a) => `${a} a modifié l'inscription`,
  "registration.cancelled": (a) => `${a} a annulé une inscription`,
  "registration.restored": (a) => `${a} a rétabli une inscription annulée`,
  "registration.waitlist_joined": (a) => `${a} a rejoint la liste d'attente`,
  "registration.waitlist_offered": () => "une place s'est libérée et a été proposée",
  "registration.waitlist_confirmed": (a) => `${a} a confirmé sa place`,
  "registration.checked_in": (a) => `${a} a marqué la personne présente`,
  "registration.check_in_undone": (a) => `${a} a annulé la présence`,
  "registration.marked_absent": (a) => `${a} a marqué la personne absente`,
  "registration.absence_undone": (a) => `${a} a annulé l'absence`,
  "registration.marked_left_early": (a) => `${a} a marqué la personne partie avant la fin`,
  "registration.departure_undone": (a) => `${a} a annulé le départ`,
  "registration.marked_outside_volunteering": (a) => `${a} a marqué l'inscription hors bénévolat`,
  "registration.counted_as_volunteering": (a) => `${a} a compté l'inscription comme bénévolat`,
  // Front-desk access limited to one event (#1142): no name or email in the entry, the account and
  // its grant are named by their ids like every other event-log target.
  "frontdesk.access_granted": (a) => `${a} a donné un accès accueil`,
  "frontdesk.access_reopened": (a) => `${a} a rouvert un accès accueil`,
  "frontdesk.invitation_resent": (a) => `${a} a renvoyé l'invitation à un accès accueil`,
  "frontdesk.access_revoked": (a) => `${a} a révoqué un accès accueil`,
  "registration.requested": (a) => `${a} a demandé une inscription`,
  "registration.confirmation_requested": (a) => `${a} a demandé une inscription à confirmer par email`,
  "registration.confirmed_by_email": (a) => `${a} a confirmé son inscription par email`,
  "registration.confirmation_expired": () => "une demande en attente de confirmation par email a expiré",
  "registration.accepted": (a) => `${a} a accepté la demande d'inscription`,
  "registration.refused": (a) => `${a} a refusé la demande d'inscription`,
  "event.created": (a) => `${a} a créé l'événement`,
  "event.published": (a) => `${a} a publié l'événement`,
  "event.unpublished": () => "l'événement est repassé en brouillon, son dernier créneau ayant été annulé",
  "event.archived": (a) => `${a} a archivé l'événement`,
  "event.updated": (a) => `${a} a modifié les paramètres de l'événement`,
  "event.links_regenerated": (a) => `${a} a régénéré les liens personnels de l'événement`,
  "event.personal_data_anonymized": () => "les données personnelles des bénévoles ont été anonymisées, 3 ans après la fin de l'événement",
  "message.sent": (a) => `${a} a envoyé un message`,
  "message.resent": (a) => `${a} a relancé les emails non distribués d'un message`,
  // Scheduled messages (#1019): programmed, cancelled before it went, or not sent when due.
  "message.scheduled": (a) => `${a} a programmé un message`,
  "message.schedule_cancelled": (a) => `${a} a annulé un message programmé`,
  "message.schedule_skipped": () => "un message programmé n'est pas parti",
  // Lot 4 of the MCP connector (#1742): the assistant writes, the organiser sends.
  "message.draft_prepared": (a) => `l'assistant IA de ${a} a préparé un brouillon de message`,
  "proposal.prepared": (a) => `l'assistant IA de ${a} a proposé des changements de créneaux`,
  "proposal.applied": (a) => `${a} a appliqué des changements proposés par un assistant`,
  "proposal.rejected": (a) => `${a} a rejeté des changements proposés par un assistant`,
  "message.draft_discarded": (a) => `${a} a supprimé un brouillon de message préparé par un assistant`,
  "question.created": (a) => `${a} a ajouté une question`,
  "question.updated": (a) => `${a} a modifié une question`,
  "question.removed": (a) => `${a} a retiré une question`,
  "question.answer_changed": (a) => `${a} a modifié sa réponse à une question`,
  "roster.choice_changed": (a) => `${a} a changé l'affichage de son nom aux autres bénévoles`,
  "memberinvite.sent": (a) => `${a} a envoyé une invitation`,
  // One entry per reminder batch (#1105), its count in `changes.recipients`.
  "memberinvite.reminded": (a) => `${a} a relancé les invités sans réponse`,
  // #1101: an invitation sent again to people already invited, once per batch.
  "memberinvite.resent": (a) => `${a} a renvoyé l'invitation à des personnes déjà invitées`,
  "memberinvite.declined": (a) => `${a} a indiqué ne pas être disponible pour cet événement`,
  // #1303: one precise shift, never the whole event.
  "shiftdecline.declined": (a) => `${a} a indiqué ne pas pouvoir prendre un créneau`,
  "eventpage.created": (a) => `${a} a créé une page`,
  "eventpage.updated": (a) => `${a} a modifié une page`,
  "eventpage.deleted": (a) => `${a} a supprimé une page`,
  "sectorleader.added": (a) => `${a} a désigné une personne responsable de secteur`,
  "sectorleader.removed": (a) => `${a} a retiré une personne responsable de secteur`,
  "eventmilestone.created": (a) => `${a} a ajouté un jalon`,
  "eventmilestone.updated": (a) => `${a} a modifié un jalon`,
  "eventmilestone.deleted": (a) => `${a} a supprimé un jalon`,
  "grouplink.created": (a) => `${a} a créé un lien de groupe`,
  "grouplink.updated": (a) => `${a} a modifié un lien de groupe`,
  "grouplink.deleted": (a) => `${a} a supprimé un lien de groupe`,
  "shiftshare.created": (a) => `${a} a créé un lien pour un créneau`,
  "shiftshare.updated": (a) => `${a} a modifié un lien de créneau`,
  "sector.created": (a) => `${a} a créé un secteur`,
  "sector.updated": (a) => `${a} a renommé un secteur`,
  "sector.archived": (a) => `${a} a archivé un secteur`,
  "sector.restored": (a) => `${a} a rétabli un secteur`,
  "sector.reordered": (a) => `${a} a changé l'ordre des secteurs`,
  // Places of an event (#1171, lot 2).
  "place.created": (a) => `${a} a créé un lieu`,
  "place.updated": (a) => `${a} a renommé un lieu`,
  "place.archived": (a) => `${a} a archivé un lieu`,
  "place.restored": (a) => `${a} a rétabli un lieu`,
  // Personal workload limits (#1171, lot 2): that they changed, never the values.
  "workload.personal_limits_set": (a) => `${a} a fixé des limites personnelles de charge`,
  "workload.personal_limits_removed": (a) => `${a} a retiré des limites personnelles de charge`,
  // Shift swaps between volunteers (#1174): the request's steps, and each registration it moved.
  "swap.published": (a) => `${a} a proposé d'échanger un de ses créneaux`,
  "swap.offered": (a) => `${a} a proposé un de ses créneaux en échange`,
  "swap.offer_declined": (a) => `${a} a refusé la proposition d'échange`,
  "swap.offer_withdrawn": (a) => `${a} a retiré sa proposition d'échange`,
  "swap.confirmed": (a) => `${a} a accepté l'échange, qui attend la validation de l'organisation`,
  "swap.applied": () => "l'échange de créneaux a été effectué",
  "swap.refused": (a) => `${a} n'a pas validé l'échange de créneaux`,
  "swap.withdrawn": (a) => `${a} a retiré sa demande d'échange`,
  "swap.expired": () => "la demande d'échange a expiré",
  "swap.ended": () => "la demande d'échange a pris fin sans échange",
  "registration.swapped": () => "l'inscription a changé de créneau par un échange entre bénévoles",
  // Notes between teams (#1928): that one was deleted, never its text or its author.
  "postetasks.updated": (a) => `${a} a modifié les tâches d'un poste`,
  "teamnote.created": (a) => `${a} a affiché un mot de l'organisation à un poste`,
  "teamnote.deleted": (a) => `${a} a supprimé un mot laissé entre équipes`,
  "replacement_pool.joined": (a) => `${a} a indiqué pouvoir dépanner`,
  "replacement_pool.left": (a) => `${a} a indiqué ne plus pouvoir dépanner`,
  // Dated availability (#1146, lot B): an organiser's acknowledgement, committed with the assignment.
  "registration.availability_acknowledged": (a) => `${a} a confirmé l'affectation malgré les disponibilités indiquées`,
  // Declared absence (#1923): an organiser placed the person knowingly on a day they said they are away.
  "registration.absence_acknowledged": (a) => `${a} a confirmé l'affectation malgré une absence déclarée`,
  // Dated availability (#1146): that someone answered or was asked, never the ranges.
  "availability.requested": (a) => `${a} a demandé ses disponibilités à un membre`,
  "availability.answered": (a) => `${a} a indiqué ses disponibilités`,
  "availability.corrected": (a) => `${a} a corrigé les disponibilités d'un membre`,
  // Draft assignments (#1146, lot C): one entry per publication, each registration it created after it.
  "drafts.published": (a) => `${a} a publié des affectations en brouillon`,
  // Generated proposals (#1172): a run written into the drafts (nothing published).
  "proposal.written": (a) => `${a} a écrit une proposition d'affectations dans les brouillons`,
  "event.sectors_adopted": (a) => `${a} a enregistré le premier secteur : l'événement garde désormais l'organisation par secteurs`,
  // Not a real event: a synthetic snapshot of current state for entities that predate logging
  // (see the baseline endpoint). Worded as an observation, never as something that "happened".
  "shift.baseline": () => "état initial observé (avant le suivi du journal)",
  "registration.baseline": () => "état initial observé (avant le suivi du journal)",
  "event.baseline": () => "état initial observé (avant le suivi du journal)",
  "memberinvite.baseline": () => "état initial observé (avant le suivi du journal)",
}

/** Actions whose sentence benefits from naming which shift it's about (registration.* mostly). */
const SHIFT_AWARE_ACTIONS = new Set([
  "registration.created", "registration.cancelled", "registration.restored", "registration.waitlist_joined",
  "registration.waitlist_offered", "registration.waitlist_confirmed", "registration.baseline",
  "registration.checked_in", "registration.check_in_undone",
  "registration.marked_absent", "registration.absence_undone",
  "registration.marked_left_early", "registration.departure_undone",
  "registration.marked_outside_volunteering", "registration.counted_as_volunteering",
  "registration.requested", "registration.accepted", "registration.refused", "registration.swapped",
  "registration.confirmation_requested", "registration.confirmed_by_email",
  "registration.availability_acknowledged", "registration.absence_acknowledged",
  "shiftdecline.declined",
])

/** The question an answer change is about (#984), named by its label at the time: « … à « Repas ? » ». */
function questionPhrase(entry: Pick<EventLogEntry, "action" | "actorLabel" | "changes">): string | null {
  const label = entry.changes?.question?.to
  return typeof label === "string" && label ? `${entry.actorLabel} a modifié sa réponse à « ${label} »` : null
}

function buildSentence(entry: Pick<EventLogEntry, "action" | "actorLabel" | "changes">, shiftLabels?: Record<string, ShiftLabel>): string {
  const verb = ACTION_VERB[entry.action]
  const named = entry.action === "question.answer_changed" ? questionPhrase(entry) : null
  const base = named ?? (verb ? verb(entry.actorLabel) : `${entry.actorLabel} : ${entry.action}`)
  const suffix = SHIFT_AWARE_ACTIONS.has(entry.action) ? shiftPhrase(entry, shiftLabels) : ""
  return base + suffix
}

/** One-line description of a single entry, for the explorer list. */
export function describeEntry(entry: Pick<EventLogEntry, "action" | "actorLabel" | "changes">, shiftLabels?: Record<string, ShiftLabel>): string {
  const sentence = buildSentence(entry, shiftLabels)
  return sentence.charAt(0).toUpperCase() + sentence.slice(1)
}

/**
 * Renders a causal chain (oldest first, as returned by getCausalChain) as connected French
 * sentences. Consecutive entries linked by causedByLogId get a connector phrase; entries with
 * no causal link to the previous one start a new sentence with their own timestamp instead of
 * being glued on with an invented "then". Days and times are in `timeZone`, the organization's
 * (#344): this also runs in the browser, whose own zone may differ.
 */
export function narrateChain(chain: EventLogEntry[], shiftLabels?: Record<string, ShiftLabel>, timeZone: string = APP_TIME_ZONE): string {
  if (chain.length === 0) return ""

  const dayFmt = new Intl.DateTimeFormat("fr-FR", { timeZone, day: "numeric", month: "long" })
  const dateTimeFmt = new Intl.DateTimeFormat("fr-FR", { timeZone, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
  const timeFmt = new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit" })

  const byId = new Map(chain.map((e) => [e.id, e]))
  const parts: string[] = []
  let lastDay = ""

  chain.forEach((entry, i) => {
    const day = dayFmt.format(entry.createdAt)
    const sentence = buildSentence(entry, shiftLabels)
    const causedByPrevious = i > 0 && entry.causedByLogId != null && byId.get(entry.causedByLogId)?.id === chain[i - 1].id

    if (causedByPrevious) {
      // Continues the previous sentence with a colon rather than folding case: the sentence
      // may start with a person's name (proper noun), which a lowercase-and-splice would break.
      parts[parts.length - 1] += entry.action === "registration.waitlist_offered"
        ? ` — ce qui a libéré une place, proposée à ${entry.actorLabel === "Système" ? "la personne suivante en liste d'attente" : entry.actorLabel}.`
        : ` — ${sentence}.`
      lastDay = day
      return
    }

    const withTime = day !== lastDay
      ? `Le ${dateTimeFmt.format(entry.createdAt)} : ${sentence}.`
      : `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)} à ${timeFmt.format(entry.createdAt)}.`
    parts.push(withTime)
    lastDay = day
  })

  return parts.join(" ")
}
