// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { absenceDay } from "@/lib/volunteer-absence-copy"
import type { AbsenceRange } from "@/lib/volunteer-absence"

/**
 * The organiser's words for a member's long absences (#1923, lot 5c), on the member page. Formal
 * (« vous »), like the rest of the admin. Never promises an email it cannot confirm: the result
 * says whether one was queued.
 */

export const MEMBER_ABSENCE_TITLE = "Absences"
export const MEMBER_ABSENCE_INTRO =
  "Une absence annule, après un aperçu, les inscriptions du membre sur ces dates dans tous les événements. Celles dont le délai d'annulation est passé restent. Un email le prévient s'il a une adresse. Aucun motif n'est demandé."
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

/** « jeudi 12 mars, 17h–20h, Épicerie, Caisse, confirmé ». */
export function memberAbsenceLine(line: MemberAbsenceLine, today: string): string {
  const status = line.status ? STATUS[line.status] : undefined
  return [absenceDay(line.day, today), `${hourLabel(line.startTime)}–${hourLabel(line.endTime)}`, line.eventTitle, line.roleName, status]
    .filter(Boolean).join(", ")
}

export function memberAbsenceOrigin(createdByType: string): string {
  return createdByType === "admin" ? "Enregistrée par l'organisation" : "Indiquée par le membre"
}

export function memberAbsencePreviewTitle(n: number): string {
  return n === 0 ? "Rien à annuler sur ces dates" : `Ce qui sera annulé (${n})`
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
