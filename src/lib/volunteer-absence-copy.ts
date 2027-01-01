// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { insideSentence } from "@/i18n/current"
import type { useTranslations } from "next-intl"
import { dayLabel } from "@/lib/spoken-time"
import { absenceLengthDays, isAbsenceRangeInOrder, type AbsenceRange } from "@/lib/volunteer-absence"
import { compareCodeUnits } from "@/lib/sort-order"

/** The sentences of messages/fr/members/member-absences.json. */
type Texts = ReturnType<typeof useTranslations<"memberAbsences">>

/**
 * Absences in words (#1923), pure and client-safe: what the organiser's screen and the emails say,
 * and the preview both screens compute from their own registrations. The texts of the volunteer's
 * « Tes absences » section are in the catalogue (absence-texts.ts, #648).
 */

/** « mardi 3 mars », with the year when it is not the current one (« mardi 3 mars 2027 »). */
export function absenceDay(day: string, today: string): string {
  const label = dayLabel(day)
  const lower = insideSentence(label)
  return day.slice(0, 4) === today.slice(0, 4) ? lower : `${lower} ${day.slice(0, 4)}`
}

/** A day with its year, for an email that may be read long after it is sent. */
export function absenceDayWithYear(day: string): string {
  return absenceDay(day, "")
}

/** « Du mardi 3 mars au mardi 15 avril », « Le mardi 3 mars », « En cours, jusqu'au mardi 15 avril ». */
export function absenceRangeLabel(t: Texts, range: AbsenceRange, today: string, group: "range" | "rangeInSentence" = "range"): string {
  const kind = range.fromDay < today ? "ongoing" : range.fromDay === range.untilDay ? "day" : "days"
  return t(`${group}.${kind}`, { from: absenceDay(range.fromDay, today), to: absenceDay(range.untilDay, today) })
}

/** Whether an absence has started: then only its end can change, and it is ended, not deleted. */
export function absenceStarted(range: AbsenceRange, today: string): boolean {
  return range.fromDay < today
}

/**
 * The range a preview is about, named as the subject (critique F1): an absence already saved may
 * be on screen too, and this one must read as the new or the changed one.
 */
export function absencePreviewRange(t: Texts, range: AbsenceRange, today: string, changing: boolean): string {
  return t(changing ? "previewRange.changed" : "previewRange.new", { range: absenceRangeLabel(t, range, today, "rangeInSentence") })
}

type PreviewRegistration = { id: string; shift: { date: string }; selfCancel: { allowed: boolean } }

/** The registrations the absence would cancel, and those past their deadline that would stay. */
export function absencePreview<R extends PreviewRegistration>(registrations: readonly R[], range: AbsenceRange): { cancel: R[]; keep: R[] } {
  const inRange = registrations.filter((r) => {
    const day = r.shift.date.slice(0, 10)
    return range.fromDay <= day && day <= range.untilDay
  })
  return { cancel: inRange.filter((r) => r.selfCancel.allowed), keep: inRange.filter((r) => !r.selfCancel.allowed) }
}

/** The guide's section on absences, for a page that cannot link to the organisation page itself. */
export const ABSENCE_DOC_LINK = "/doc/ma-page-personnelle#indiquer-une-absence"

/**
 * One registration of an absence preview, in parts (critique F3): the date on its own line, then
 * the hours, event and poste, and the state only when it is not a confirmed place.
 */
export type AbsenceLine = { date: string; details: string[]; status?: string | null }

/** The same in one sentence, for a list the page says in words (the dates that stay). */
export function absenceLineText(line: AbsenceLine): string {
  return [line.date, ...line.details, line.status].filter(Boolean).join(", ")
}

/** Over two months, the year is worth a look (critique F6): a warning, never a refusal. */
export const ABSENCE_LONG_DAYS = 60

/**
 * The live summary under the two dates (critique F6): the length and the range in words, and a
 * warning past two months. Null while the range is not complete and in order.
 */
export function absenceLengthSummary(t: Texts, range: { fromDay: string; untilDay: string }, today: string): { text: string; warning: string | null } | null {
  if (!isAbsenceRangeInOrder(range)) return null
  const days = absenceLengthDays(range)
  return { text: t("length", { count: days, range: absenceRangeLabel(t, range, today, "rangeInSentence") }), warning: days > ABSENCE_LONG_DAYS ? t("longWarning") : null }
}

/** The days of a sign-up that fall in one of the person's absences (#1923), by absence. */
export type SignupAbsenceHit = AbsenceRange & { days: string[] }

/**
 * What the reminder is about: the places and requests, and the waiting list, with the association's
 * name. Data only: its sentences are in the catalogue (signup-absence-texts.ts, #648).
 */
export type SignupAbsence = { held: SignupAbsenceHit[]; waiting: SignupAbsenceHit[]; organizationName: string | null }

/** The sign-up's days (« YYYY-MM-DD ») that fall in these absences, grouped by absence, in order. */
export function signupAbsenceHits(days: readonly string[], ranges: readonly AbsenceRange[]): SignupAbsenceHit[] {
  const sorted = [...new Set(days)].sort(compareCodeUnits)
  return [...ranges]
    .sort((a, b) => a.fromDay.localeCompare(b.fromDay))
    .map((r) => ({ ...r, days: sorted.filter((d) => r.fromDay <= d && d <= r.untilDay) }))
    .filter((h) => h.days.length > 0)
}

/** The reminder's data; null when no day is concerned. */
export function signupAbsence(days: { held?: readonly string[]; waiting?: readonly string[] }, away: readonly AbsenceRange[], organizationName: string | null): SignupAbsence | null {
  const held = signupAbsenceHits(days.held ?? [], away)
  const waiting = signupAbsenceHits(days.waiting ?? [], away)
  return held.length + waiting.length > 0 ? { held, waiting, organizationName } : null
}
