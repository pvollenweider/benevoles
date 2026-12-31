// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Ajouter un besoin » on the « Jour J » page (#1304): a one-off shift created from the day-of
 * board, then the existing « Chercher des bénévoles » list to warn people already on site today.
 *
 * Pure: the defaults of the form, the sentence replacing the send when registrations are closed,
 * and the confirmation of the created shift. Times are the organisation's wall-clock times (#344).
 */

import { dateText } from "@/lib/dates"
import { addMinutes, clockTime } from "./gantt-utils"
import { formatMoment, registrationState, type RegistrationState, type RegistrationWindow } from "./registration-window"
import { localDay, shiftPhase, type DayOfBoard, type DayOfShift } from "./day-of"
import { shiftInstants } from "./ics"

export const NEED_CAPACITY_DEFAULT = 2
export const NEED_DURATION_MINUTES = 120

export type NeedWindow = { date: string; startTime: string; endTime: string }

export type NeedDetails = NeedWindow & Pick<DayOfShift, "roleName" | "label" | "capacity">

function listedShifts(board: DayOfBoard): DayOfShift[] {
  return [...board.inProgress, ...board.upcoming, ...board.earlier].flatMap((group) => group.shifts)
}

/** A matching shift already on the board before the POST cannot confirm that attempt. */
export function hasNewMatchingNeed(need: NeedDetails, before: DayOfBoard, after: DayOfBoard): boolean {
  const knownIds = new Set(listedShifts(before).map((shift) => shift.id))
  return listedShifts(after).some((shift) =>
    !knownIds.has(shift.id) &&
    shift.roleName === need.roleName &&
    shift.label === need.label &&
    shift.date === need.date &&
    shift.startTime === need.startTime &&
    shift.endTime === need.endTime &&
    shift.capacity === need.capacity,
  )
}

/** A filtered board can check an absence only when it shows that it includes the poste. */
export function canCheckMissingNeed(need: NeedDetails, { board, sectorFiltered, checkedAt, timeZone }: {
  board: DayOfBoard
  sectorFiltered: boolean
  checkedAt: Date
  timeZone: string
}): boolean {
  const phase = shiftPhase(need, checkedAt, timeZone)
  if (phase === null || phase === "later") return false
  return !sectorFiltered || listedShifts(board).some((shift) => shift.roleName === need.roleName)
}

/**
 * The start offered by the form: `now` rounded down to the previous quarter hour, so the need
 * starts now or a few minutes ago (never in the future by default), and the end two hours later.
 * The date stays the local day: rounding down never crosses midnight.
 */
export function defaultNeedWindow(now: Date, timeZone: string): NeedWindow {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now)
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0")
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0")
  const startMinute = Math.floor((hour * 60 + minute) / 15) * 15
  const startTime = clockTime(`${String(Math.floor(startMinute / 60)).padStart(2, "0")}:${String(startMinute % 60).padStart(2, "0")}`)
  return { date: localDay(now, timeZone), startTime, endTime: addMinutes(startTime, NEED_DURATION_MINUTES) }
}

/** The day after a "YYYY-MM-DD" day, same format. */
export function nextDay(day: string): string {
  const d = new Date(`${day.slice(0, 10)}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** « samedi 12 décembre », from a "YYYY-MM-DD" day. */
export function needDayName(day: string): string {
  return dateText(new Date(`${day.slice(0, 10)}T00:00:00Z`), "fr", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
}

export type NeedDayChoice = { date: string; label: string }

/**
 * The days « Ajouter un besoin » offers (#1599): today, and tomorrow only while tomorrow is still
 * one of the event's days. A time alone cannot tell « needed since ten minutes » from « tonight
 * after midnight »; the explicit day does. Without the event's dates, only today.
 */
export function needDayChoices(today: string, eventDays: { start: string; end: string } | null): NeedDayChoice[] {
  const choices = [{ date: today, label: `Aujourd'hui, ${needDayName(today)}` }]
  const tomorrow = nextDay(today)
  if (eventDays && tomorrow >= eventDays.start.slice(0, 10) && tomorrow <= eventDays.end.slice(0, 10)) {
    choices.push({ date: tomorrow, label: `Demain, ${needDayName(tomorrow)}` })
  }
  return choices
}

export const NEED_OVER_ERROR = "Ce créneau est déjà terminé. Vérifiez la date et les heures."

/**
 * A need that would already be over is refused (#1599). One that has started and still runs is
 * fine (« il manque quelqu'un depuis 10 minutes »). An end at or before the start is the next day.
 */
export function needAlreadyOver(need: NeedWindow, now: Date, timeZone: string): boolean {
  return shiftInstants(need, timeZone).end.getTime() <= now.getTime()
}

/**
 * Why nobody can be notified when the shift is created but registrations are closed (#1304):
 * names what blocks — the switch, an opening date not reached, a closing date passed — so the
 * organiser can open them. Null while registrations are open.
 */
export function notificationBlockedText(state: RegistrationState, timeZone: string): string | null {
  if (state.open) return null
  switch (state.reason) {
    case "not_yet":
      return `Les inscriptions ne sont pas encore ouvertes : leur date d'ouverture, le ${formatMoment(state.opensAt!, timeZone)}, n'est pas atteinte. Personne ne peut être prévenu par email tant qu'elles ne le sont pas.`
    case "ended":
      return `Les inscriptions sont fermées : leur date de fermeture, le ${formatMoment(state.closesAt!, timeZone)}, est passée. Personne ne peut être prévenu par email tant qu'elles ne sont pas rouvertes.`
    case "closed":
      return "Les inscriptions sont fermées : la case « Inscriptions ouvertes » de l'événement est décochée. Personne ne peut être prévenu par email tant que vous ne la cochez pas."
    default:
      return "L'événement n'est pas publié : les inscriptions ne sont pas ouvertes, donc personne ne peut être prévenu par email."
  }
}

/** Convenience for the page: the refusal sentence from the event's window, or null. */
export function needSendBlockedText(event: RegistrationWindow, now: Date, timeZone: string): string | null {
  return notificationBlockedText(registrationState(event, now), timeZone)
}

/** What the board says once the shift exists: shown, counted later, or hidden by a filter. */
export function needCreatedAnnouncement(input: {
  name: string
  hours: string
  missing: number
  phase: "in_progress" | "upcoming" | "earlier" | "later" | null
  laterCount: number
  hiddenBySearch: boolean
  hiddenBySector: boolean
  /** « dimanche 13 décembre » for a need dated after today (#1599): the board does not list it yet. */
  laterDay?: string
}): string {
  const places = `Il manque ${input.missing} personne${input.missing > 1 ? "s" : ""}.`
  const head = `Nouveau créneau : ${input.name}, ${input.hours}. ${places}`
  if (input.phase === null && input.laterDay) {
    return `${head} Il est daté de demain, ${input.laterDay} : il s'affichera sur cette page demain. D'ici là, il figure dans la page « Créneaux ».`
  }
  if (input.phase === null) return `${head} Il n'est pas dans la fenêtre affichée du jour J.`
  if (input.phase === "later") {
    return `${head} Il commence dans plus de 3 heures : il est compté dans « Encore ${input.laterCount} créneau${input.laterCount > 1 ? "x" : ""} plus tard aujourd'hui », pas listé.`
  }
  if (input.hiddenBySearch) return `${head} Il est masqué par la recherche en cours : effacez-la pour le voir.`
  if (input.hiddenBySector) return `${head} Il est masqué par le filtre de secteur : choisissez « Tous les secteurs » pour le voir.`
  return `${head} Il est affiché sur le tableau.`
}
