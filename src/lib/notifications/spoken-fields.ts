// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { inLanguage } from "@/i18n/language-scope"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import { serverTexts } from "@/i18n/answers"
import { alertWhenText, refusalsText } from "@/lib/address-alert-answer"
import { collectionTexts } from "@/lib/availability-answer"
import { deadlineMoment, type CancelDeadlineSetting } from "@/lib/cancel-deadline"
import { cancelDeadlineTexts } from "@/lib/cancel-deadline-answer"
import { cancelPolicySentence, reminderCancelNotice } from "@/lib/cancel-deadline-text"
import { dateText, type DateTextOptions } from "@/lib/dates"
import { eventDatesLabel } from "@/lib/event-availability-text"
import { formatFrontDeskDay } from "@/lib/front-desk-access"
import { formatMoment } from "@/lib/registration-window"
import { swapRefusalMessage } from "@/lib/shift-swap-refusal"
import type { SwapEndReason } from "@/lib/shift-swaps"
import { timesTexts } from "@/lib/spoken-time-answer"
import { formatCalendarDay, formatNumericCalendarDay } from "@/lib/utils"
import { withdrawalConfirmation, withdrawalMoment } from "@/lib/withdrawal-answer"

type When = Date | string

const registrationAnswers = serverTexts("registrationAnswers")

/**
 * The dates, hours and short sentences of an email that its caller used to write before queueing it
 * (#1981). The caller does not know the language of each recipient, and the email can leave days
 * later: it says what to write, and `render()` writes it in the recipient's language.
 *
 * The arguments are stored with the email, as JSON: a date comes back as its ISO string.
 */
const WRITERS = {
  /** « samedi 4 juillet », a calendar day. */
  day: (at: When) => formatCalendarDay(at),
  /** « 04/07/2026 », a calendar day. */
  numericDay: (at: When) => formatNumericCalendarDay(at),
  date: (at: When, options: DateTextOptions) => dateText(new Date(at), currentLocale(), options),
  /** « samedi 4 juillet à 18:00 ». */
  moment: (at: When, timeZone: string) => deadlineMoment(timesTexts, new Date(at), timeZone),
  /** « samedi 4 juillet à 18h ». */
  shortMoment: (at: When, timeZone: string) => formatMoment(timesTexts, new Date(at), timeZone),
  cancelPolicy: (setting: CancelDeadlineSetting, organizationName: string | null) => cancelPolicySentence(cancelDeadlineTexts, setting, organizationName),
  cancelReminder: (shift: { date: When; startTime: string; endTime: string }, setting: CancelDeadlineSetting, timeZone: string, now: When, organizationName: string | null) =>
    reminderCancelNotice(cancelDeadlineTexts, timesTexts, shift, setting, timeZone, new Date(now), organizationName),
  eventDates: (start: When, end: When) => eventDatesLabel(collectionTexts, start, end),
  frontDeskDay: (at: When) => formatFrontDeskDay(at),
  frontDeskDates: (start: When, end: When) => formatFrontDeskDay(start) === formatFrontDeskDay(end)
    ? registrationAnswers("frontDesk.day", { day: formatFrontDeskDay(start) })
    : registrationAnswers("frontDesk.days", { start: formatFrontDeskDay(start), end: formatFrontDeskDay(end) }),
  swapRefusal: (reason: SwapEndReason, eventKind: string) => swapRefusalMessage(reason, eventKind),
  withdrawn: (previousStatus: string) => withdrawalConfirmation(previousStatus),
  withdrawnAt: (at: When, timeZone: string) => withdrawalMoment(new Date(at), timeZone),
  alertWhen: (shift: { startsAt: When; startTime: string; endTime: string }, now: When, timeZone: string) =>
    alertWhenText({ ...shift, startsAt: new Date(shift.startsAt) }, new Date(now), timeZone),
  refusals: (outcomes: { outcome: string; kind: string; createdAt: When }[], timeZone: string) =>
    refusalsText(outcomes.map((o) => ({ ...o, createdAt: new Date(o.createdAt) })), timeZone),
}

/** The two fields of an event a cancellation deadline reads, and nothing else of it. */
export const cancelSetting = (event: CancelDeadlineSetting): CancelDeadlineSetting => ({ cancelDeadlineDays: event.cancelDeadlineDays ?? null, cancelDeadlineHours: event.cancelDeadlineHours ?? null })

type Writers = typeof WRITERS
type Spoken = { [K in keyof Writers]: readonly [K, ...Parameters<Writers[K]>] }[keyof Writers]

const FIELD = "$say"
const write = ([name, ...args]: readonly [string, ...unknown[]]) => (WRITERS[name as keyof Writers] as (...a: unknown[]) => string | null)(...args)

/**
 * The fields to spread in an email's data, one call per object: `{ eventTitle, ...spoken({ date: ["day", iso] }) }`.
 * Each also holds its French words, for what reads the data without writing the email. A null field
 * says nothing.
 */
export function spoken<F extends Record<string, Spoken | null>>(fields: F): { [K in keyof F]: string } & { [FIELD]: Record<string, Spoken> } {
  const said = Object.entries(fields).filter((e): e is [string, Spoken] => e[1] !== null)
  const words = inLanguage(DEFAULT_LOCALE, () => Object.fromEntries(Object.keys(fields).map((name) => [name, fields[name] ? write(fields[name]) : null])))
  return { ...words, [FIELD]: Object.fromEntries(said) } as { [K in keyof F]: string } & { [FIELD]: Record<string, Spoken> }
}

/** The same fields, for data copied name by name to another email. */
export const sameSpoken = (data: object): object => (FIELD in data ? { [FIELD]: data[FIELD] } : {})

/**
 * The data of an email with these fields written in the current language, at any depth. An email
 * queued before, or naming a writer this version does not have, keeps the words it was queued with.
 */
export function saySpokenFields<T>(data: T): T {
  if (Array.isArray(data)) return data.map(saySpokenFields) as T
  if (data === null || typeof data !== "object" || data instanceof Date) return data
  const { [FIELD]: said, ...rest } = data as Record<string, unknown>
  const out = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, saySpokenFields(v)]))
  for (const [name, spec] of Object.entries((said ?? {}) as Record<string, readonly [string, ...unknown[]]>)) {
    if (Object.hasOwn(WRITERS, spec[0])) out[name] = write(spec)
  }
  return out as T
}
