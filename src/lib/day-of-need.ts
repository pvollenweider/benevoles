// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Ajouter un besoin » on the « Jour J » page (#1304): a one-off shift created from the day-of
 * board, then the existing « Chercher des bénévoles » list to warn people already on site today.
 *
 * Pure: the defaults of the form, the sentence replacing the send when registrations are closed,
 * and the confirmation of the created shift. Times are the organisation's wall-clock times (#344).
 */

import { currentLocale } from "@/i18n/current"
import type { useTranslations } from "next-intl"
import { dateText } from "@/lib/dates"
import { addMinutes, clockTime } from "./gantt-utils"
import { formatMoment, registrationState, type RegistrationState, type RegistrationWindow } from "./registration-window"
import { localDay, shiftPhase, type DayOfBoard, type DayOfShift, type DayOfTexts } from "./day-of"
import { shiftInstants } from "./ics"

type Texts = ReturnType<typeof useTranslations<"addNeed">>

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
  return dateText(new Date(`${day.slice(0, 10)}T00:00:00Z`), currentLocale(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
}

export type NeedDayChoice = { date: string; label: string }

/**
 * The days « Ajouter un besoin » offers (#1599): today, and tomorrow only while tomorrow is still
 * one of the event's days. A time alone cannot tell « needed since ten minutes » from « tonight
 * after midnight »; the explicit day does. Without the event's dates, only today.
 */
export function needDayChoices(t: Texts, today: string, eventDays: { start: string; end: string } | null): NeedDayChoice[] {
  const choices = [{ date: today, label: t("days.today", { day: needDayName(today) }) }]
  const tomorrow = nextDay(today)
  if (eventDays && tomorrow >= eventDays.start.slice(0, 10) && tomorrow <= eventDays.end.slice(0, 10)) {
    choices.push({ date: tomorrow, label: t("days.tomorrow", { day: needDayName(tomorrow) }) })
  }
  return choices
}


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
export function notificationBlockedText(t: Texts, state: RegistrationState, timeZone: string): string | null {
  if (state.open) return null
  switch (state.reason) {
    case "not_yet": return t("blocked.not_yet", { date: formatMoment(t, state.opensAt!, timeZone) })
    case "ended": return t("blocked.ended", { date: formatMoment(t, state.closesAt!, timeZone) })
    case "closed": return t("blocked.closed")
    default: return t("blocked.unpublished")
  }
}

/** Convenience for the page: the refusal sentence from the event's window, or null. */
export function needSendBlockedText(t: Texts, event: RegistrationWindow, now: Date, timeZone: string): string | null {
  return notificationBlockedText(t, registrationState(event, now), timeZone)
}

/** What the board says once the shift exists: shown, counted later, or hidden by a filter. */
export function needCreatedAnnouncement(t: DayOfTexts, input: {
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
  const where = input.phase === null && input.laterDay ? t("needCreated.tomorrow", { day: input.laterDay })
    : input.phase === null ? t("needCreated.outside")
    : input.phase === "later" ? t("needCreated.later", { count: input.laterCount })
    : t(input.hiddenBySearch ? "needCreated.hiddenBySearch" : input.hiddenBySector ? "needCreated.hiddenBySector" : "needCreated.listed")
  return `${t("needCreated.head", { name: input.name, hours: input.hours, count: input.missing })} ${where}`
}
