// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { absenceDay, absenceLineText, type AbsenceLine } from "@/lib/volunteer-absence-copy"
import type { AbsenceRange } from "@/lib/volunteer-absence"

/**
 * The organiser's words for a member's long absences (#1923, lot 5c), on the member page. Formal
 * (« vous »), like the rest of the admin. Never promises an email it cannot confirm: the result
 * says whether one was queued.
 */

export const MEMBER_ABSENCE_TITLE = "Absences"
export const MEMBER_ABSENCE_INTRO =
  "Libère en une fois les inscriptions du membre sur une période, dans tous les événements, après un aperçu. Aucun motif n'est demandé."
/** The guide's section, after the intro (critique F11). */
export const MEMBER_ABSENCE_DOC_LINK = "/doc/gerer-les-membres#enregistrer-labsence-dun-membre-beta"
export const MEMBER_ABSENCE_EMPTY = "Aucune absence en cours ou à venir."
export const MEMBER_ABSENCE_OPEN = "Enregistrer une absence"
export const MEMBER_ABSENCE_OPEN_ANOTHER = "Enregistrer une autre absence"
export const MEMBER_ABSENCE_HINT = "Jours compris, un an au plus à partir du premier jour."
export const MEMBER_ABSENCE_PREVIEW = "Voir ce qui sera annulé"
export const MEMBER_ABSENCE_LOADING = "Calcul de ce qui sera annulé…"
export const MEMBER_ABSENCE_CONFIRM = "Confirmer l'absence"
export const MEMBER_ABSENCE_BACK = "Modifier les dates"
export const MEMBER_ABSENCE_CLOSE = "Fermer"
export const MEMBER_ABSENCE_KEEP_TITLE = "Restent : délai d'annulation passé"
export const MEMBER_ABSENCE_KEEP_NOTE = "Prévenez le membre pour ces dates s'il le faut."
export const MEMBER_ABSENCE_STARTED = "L'absence a commencé : seule la fin peut changer."

const STATUS: Record<string, string> = {
  active: "confirmé",
  waiting: "liste d'attente",
  offered: "place proposée",
  requested: "demande en attente",
}

/** « 17h », « 17h30 ». */
export function hourLabel(time: string): string {
  const [h, m] = time.split(":")
  return `${Number(h)}h${m && m !== "00" ? m : ""}`
}

export type MemberAbsenceLine = { day: string; eventTitle: string; roleName: string; startTime: string; endTime: string; status?: string }

/**
 * One registration of the preview in parts, as the volunteer's (critique F3, F8): « Jeudi 12 mars »,
 * then « de 17h à 20h », the event, the poste, and the state only when it is not a confirmed place.
 */
export function memberAbsenceLineParts(line: MemberAbsenceLine, today: string): AbsenceLine {
  const day = absenceDay(line.day, today)
  return {
    date: `${day.charAt(0).toUpperCase()}${day.slice(1)}`,
    details: [`de ${hourLabel(line.startTime)} à ${hourLabel(line.endTime)}`, line.eventTitle, line.roleName],
    status: line.status && line.status !== "active" ? STATUS[line.status] : null,
  }
}

/** « Jeudi 12 mars, de 17h à 20h, Épicerie, Caisse ». */
export function memberAbsenceLine(line: MemberAbsenceLine, today: string): string {
  return absenceLineText(memberAbsenceLineParts(line, today))
}

/** What the absence does besides the cancellations, said first in the preview (Codex). */
export function memberAbsenceEffects(hasSeries: boolean): string {
  return hasSeries
    ? "Pendant ces jours, ses inscriptions régulières n'ajoutent pas de date, aucune place en liste d'attente ne lui est proposée, et l'inscrire demande de confirmer que vous savez qu'il est absent."
    : "Pendant ces jours, aucune place en liste d'attente ne lui est proposée, et l'inscrire demande de confirmer que vous savez qu'il est absent."
}

/** Whether the member hears of it (critique F13), said before confirming. */
export function memberAbsenceEmailLine(memberName: string, hasEmail: boolean): string {
  return hasEmail ? `${memberName} reçoit un email qui le lui dit.` : "Ce membre n'a pas d'adresse email\u00a0: prévenez-le vous-même."
}

export function memberAbsenceOrigin(createdByType: string): string {
  return createdByType === "admin" ? "Enregistrée par l'organisation" : "Indiquée par le membre"
}

export function memberAbsencePreviewTitle(n: number): string {
  return n === 0 ? "Rien à annuler sur ces dates" : `Inscriptions qui seront annulées (${n})`
}

const span = (range: AbsenceRange, today: string) => range.fromDay === range.untilDay
  ? `le ${absenceDay(range.fromDay, today)}`
  : `du ${absenceDay(range.fromDay, today)} au ${absenceDay(range.untilDay, today)}`

/** The result, as the server returned it: what went, what stays, whether the member is emailed. */
export function memberAbsenceSaved(range: AbsenceRange, today: string, cancelled: number, kept: number, changed: boolean, emailQueued: boolean): string {
  const lead = changed ? `Dates de l'absence modifiées : désormais ${span(range, today)}.` : `Absence enregistrée ${span(range, today)}.`
  const gone = cancelled === 0 ? "Aucune inscription à annuler sur ces dates." : cancelled === 1 ? "1 inscription annulée." : `${cancelled} inscriptions annulées.`
  const stays = kept === 0 ? "" : kept === 1 ? " 1 reste, son délai d'annulation est passé :" : ` ${kept} restent, leur délai d'annulation est passé :`
  const mail = emailQueued ? "Un email part au membre avec ce détail." : "Aucun email n'a pu partir : prévenez le membre vous-même."
  return kept > 0 ? `${lead} ${gone}${stays}` : `${lead} ${gone} ${mail}`
}

/** After the kept dates' list, when there is one. */
export function memberAbsenceMailLine(emailQueued: boolean): string {
  return emailQueued ? "Un email part au membre avec ce détail." : "Aucun email n'a pu partir : prévenez le membre vous-même."
}

export function memberAbsenceEndButton(started: boolean): string {
  return started ? "Terminer l'absence" : "Supprimer l'absence"
}

export function memberAbsenceEndQuestion(started: boolean, memberName: string): string {
  return started ? `Terminer aujourd'hui l'absence de ${memberName} ?` : `Supprimer l'absence à venir de ${memberName} ?`
}

export const MEMBER_ABSENCE_END_DETAIL = "Les inscriptions déjà annulées ne reviennent pas : leur place a pu être prise."

/** Before « Confirmer l'absence » when dates go: what cannot be undone. Null when nothing goes. */
export function memberAbsenceConfirmWarning(count: number): string | null {
  if (count === 0) return null
  return count === 1
    ? "Cette inscription sera annulée\u00a0: sa place pourra être reprise, elle ne revient pas si vous supprimez l'absence ensuite."
    : `Ces ${count} inscriptions seront annulées\u00a0: leur place pourra être reprise, elles ne reviennent pas si vous supprimez l'absence ensuite.`
}

/** The preview with nothing to cancel: the absence is still recorded. */
export const MEMBER_ABSENCE_PREVIEW_EMPTY = "L'absence sera quand même enregistrée."

export function memberAbsenceEnded(started: boolean): string {
  return started ? "Absence terminée : le membre est de nouveau disponible dès aujourd'hui." : "Absence supprimée."
}
