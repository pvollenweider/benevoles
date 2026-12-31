// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { describeWeekdays, type MonthWeek, type Weekday } from "./shift-recurrence"

/**
 * The rhythm and dates of a series (#1921), the words of the organiser's screens, and what the
 * personal page receives. « Mes inscriptions » (series-texts.ts) and the emails read the catalogue
 * (#648). Pure, client-safe.
 */

export type SeriesPattern = { weekdays: number[]; everyWeeks: number; monthWeeks: number[] }

/** « chaque mardi », « un mardi sur deux », « le 1er samedi du mois ». */
export function seriesRhythm(p: SeriesPattern): string {
  return describeWeekdays(p.weekdays as Weekday[], p.everyWeeks === 2 ? 2 : 1, p.monthWeeks as MonthWeek[])
}

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

/** The series card's title: « Chaque mardi · Caisse ». */
export function seriesTitle(p: SeriesPattern, roleName: string): string {
  return `${capitalize(seriesRhythm(p))} · ${roleName}`
}

/** A calendar day stored at UTC midnight, « mardi 11 mars ». */
export function seriesDay(day: Date | string): string {
  return dateText(new Date(day), "fr", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
}

export type PreviewCounts = {
  total: number; free: number; waiting: number; full: number; mine: number
  /** The first date beyond the rolling window (#1922), "YYYY-MM-DD": counted in none of the above. */
  laterFrom?: string | null
}

/** Dates not open yet (#1922): when they start, never how they will turn out. */
export function seriesLaterText(laterFrom: string | null | undefined): string | null {
  return laterFrom ? `Les dates à partir du ${formatDayKey(laterFrom)} ne sont pas encore ouvertes : elles seront traitées à leur ouverture.` : null
}

const formatDayKey = (day: string) =>
  dateText(new Date(`${day}T12:00:00Z`), "fr", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })

/** « 30 juin » (with the year when it is not this one's, « 30 juin 2032 »). */
export function seriesUntil(day: Date | string, now: Date = new Date()): string {
  const d = new Date(day)
  const sameYear = d.getUTCFullYear() === now.getUTCFullYear()
  return dateText(d, "fr", { timeZone: "UTC", day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }) })
}

/** What the personal page receives for each live series (src/lib/registration-series-page.ts). */
export type PageSeriesDate = {
  day: string
  outcome: string
  reason: string | null
  registration: { id: string; status: string; waitingPosition: number | null; volunteerIsMine: boolean; selfCancel: { allowed: boolean; deadline?: Date | string | null; reason?: string } } | null
  past: boolean
}
export type PageSeries = {
  id: string
  pattern: SeriesPattern
  roleName: string
  startTime: string
  endTime: string
  untilDay: string
  dates: PageSeriesDate[]
  /** Reminders before its dates (#1933): the person's choice, else the event's default. */
  reminder: "none" | "eve" | "monthly"
  /** The organisation switched the event's automatic reminders off: the choice waits. */
  remindersOff: boolean
  /** « La veille » would send nothing for this event (series-reminders.ts, eveReminderUnavailable). */
  eveUnavailable: boolean
  /** A live handover proposal (#1923, lot 5d): to whom, and until when (the last day it works). */
  handover?: { id: string; recipientEmail: string; status: "open" | "approval"; expiresDay: string } | null
}
/** What the link of a cancelled registration receives (cancelled-link-series.ts): enough to name an activity and stop it. */
export type StoppableSeries = Pick<PageSeries, "id" | "pattern" | "roleName" | "startTime" | "endTime" | "untilDay">
export type SeriesOffer = {
  registrationId: string
  /** The rule followed: with startTime, the slot the offer is for. */
  ruleId: string
  pattern: SeriesPattern
  roleName: string
  startTime: string
  endTime: string
  firstDay: string
  ruleUntil: string
}

/**
 * What the confirmation page adds when « Venir chaque mardi » was ticked (#1921): the dates
 * added (address proven), the wait for the email's link, or how to turn it on from the link.
 */
export type SignupSeriesOutcome = number | "pending" | "link"

/** Read back from the confirmation page's address: never more than what the form could set. */
export function readSignupSeriesOutcome(raw: string | null): SignupSeriesOutcome | null {
  if (raw === "pending" || raw === "link") return raw
  if (raw && /^\d{1,4}$/.test(raw)) return Number(raw)
  return null
}

/** Under the organiser's default for the series of an event (#1933). */
export const SERIES_DEFAULT_HINT = "Pour les personnes inscrites à une série (venir chaque mardi, par exemple) : aucun email avant chaque date, un rappel la veille de chaque date, ou un seul email vers le 25 avec les dates du mois suivant. Chacune peut changer ce choix sur sa page. Une inscription ponctuelle garde les rappels habituels."

/**
 * Under it, its own paragraph, when « la veille » is chosen on an event that sends none (after
 * « Attention : »), with what to change: the event's own delays, or the organisation's J-1.
 */
export function seriesDefaultEveWarning(gap: "rules" | "organisation"): string {
  const said = "pour les inscriptions à une série, aucun rappel ne sera envoyé avec ce choix : cet événement n'envoie pas de rappel la veille."
  return gap === "rules"
    ? `${said} Pour qu'il parte, ajoutez un délai entre 12 et 36 heures avant le créneau dans l'onglet Messages, section Rappels.`
    : `${said} Pour qu'il parte, réactivez le rappel J-1 dans Paramètres, puis Emails, ou donnez à l'événement un délai entre 12 et 36 heures avant le créneau (onglet Messages, section Rappels).`
}

/**
 * The registrations that get a card of their own on the page: those no series card shows. A date
 * kept from a stopped series, then followed again, still names the old series but is a date of the
 * new one: it shows there only.
 */
export function registrationsOutsideSeries<R extends { id: string; seriesId?: string | null }>(registrations: R[], series: Pick<PageSeries, "id" | "dates">[]): R[] {
  const shown = new Set(series.flatMap((s) => s.dates.flatMap((d) => (d.registration ? [d.registration.id] : []))))
  return registrations.filter((r) => !shown.has(r.id) && !series.some((s) => s.id === r.seriesId))
}

/**
 * The link the page goes on with once a series is stopped: its own while its registration is still
 * held, else one of a registration the stop left (another slot, a past date, one too late to
 * cancel). Null when the stop cancelled every registration the page knows.
 */
export function linkAfterStop(
  page: { registrations: { id: string; editToken: string; seriesId?: string | null; shift: { date: string } }[]; series?: Pick<PageSeries, "id" | "dates">[] },
  seriesId: string, kept: string[], link: string,
): string | null {
  const past = new Set((page.series ?? []).filter((s) => s.id === seriesId).flatMap((s) => s.dates.flatMap((d) => (d.past && d.registration ? [d.registration.id] : []))))
  const left = page.registrations.filter((r) => r.seriesId !== seriesId || past.has(r.id) || kept.includes(r.shift.date.slice(0, 10)))
  return left.find((r) => r.editToken === link)?.editToken ?? left[0]?.editToken ?? null
}

/** The series with the date of this registration shown cancelled. */
export const withDateCancelled = (series: PageSeries, registrationId: string): PageSeries => ({
  ...series,
  dates: series.dates.map((d) => (d.registration?.id === registrationId ? { ...d, registration: { ...d.registration, status: "cancelled" } } : d)),
})
