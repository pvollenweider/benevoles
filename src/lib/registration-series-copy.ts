// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describeWeekdays, type MonthWeek, type Weekday } from "./shift-recurrence"
import type { SeriesRefusalReason } from "./registration-series"

/**
 * The words of a series of dates (#1921) in the emails and on the organiser's screens, its rhythm
 * and dates, and what the personal page receives. « Mes inscriptions » reads the catalogue
 * (series-texts.ts, #648): a test keeps the sentences they share the same. Pure, client-safe.
 */

export type SeriesPattern = { weekdays: number[]; everyWeeks: number; monthWeeks: number[] }

/** « chaque mardi », « un mardi sur deux », « le 1er samedi du mois ». */
export function seriesRhythm(p: SeriesPattern): string {
  return describeWeekdays(p.weekdays as Weekday[], p.everyWeeks === 2 ? 2 : 1, p.monthWeeks as MonthWeek[])
}

/** The action offered on the next date of a repeated slot: « Venir chaque mardi ». */
export function seriesActionLabel(p: SeriesPattern): string {
  return `Venir ${seriesRhythm(p)}`
}

/** The stop action, the same words as the one that started it: « Ne plus venir chaque mardi ». */
export function seriesStopLabel(p: SeriesPattern): string {
  return `Ne plus venir ${seriesRhythm(p)}`
}

/** What tells two offers of the same day apart for a screen reader: « (Caisse, 17:00–20:00) ». */
export function seriesSlotHint(slot: { roleName: string; startTime: string; endTime: string }): string {
  return ` (${slot.roleName}, ${slot.startTime}–${slot.endTime})`
}

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

/** The series card's title: « Chaque mardi · Caisse ». */
export function seriesTitle(p: SeriesPattern, roleName: string): string {
  return `${capitalize(seriesRhythm(p))} · ${roleName}`
}

/** A calendar day stored at UTC midnight, « mardi 11 mars ». */
export function seriesDay(day: Date | string): string {
  return new Date(day).toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
}

const REASONS: Record<SeriesRefusalReason, string> = {
  full: "complet",
  overlap: "tu as déjà un créneau à cette heure-là",
  role_limit: "nombre maximum de créneaux pour ce poste atteint",
  workload: "ton programme serait trop chargé ou manquerait de pauses",
  minimum_age: "ce poste a un âge minimum",
  reserved: "poste réservé",
  assigned_only: "créneau attribué directement, sans inscription en ligne",
}

/** Why a date of the series has no place, in the volunteer's words. */
export function seriesRefusalText(reason: string | null): string {
  return REASONS[reason as SeriesRefusalReason] ?? "inscription impossible"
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
  new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })

/** « 30 juin » (with the year when it is not this one's, « 30 juin 2032 »). */
export function seriesUntil(day: Date | string, now: Date = new Date()): string {
  const d = new Date(day)
  const sameYear = d.getUTCFullYear() === now.getUTCFullYear()
  return d.toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }) })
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

/** One date of the recap email: « place confirmée », « pas de place : complet ». */
export function seriesRecapState(d: { outcome: string; reason: string | null }): string {
  if (d.outcome === "refused") return `pas de place : ${seriesRefusalText(d.reason)}`
  if (d.outcome === "waiting") return "en liste d'attente"
  if (d.outcome === "requested") return "demande envoyée, en attente de réponse"
  return "place confirmée"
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

type ReminderMode = "none" | "eve" | "monthly"

/**
 * What the person gets before each date of a series (#1933), said in the recap email: by default
 * nothing, since the dates are on the page and can go into a calendar.
 */
export function seriesReminderLine(reminder: ReminderMode, eveUnavailable = false): string {
  if (reminder === "eve" && eveUnavailable) return "Tu as choisi un rappel la veille, mais cet événement n'en envoie pas. Pour ne pas oublier tes dates, ajoute-les à ton agenda depuis ta page."
  if (reminder === "eve") return "Tu reçois un rappel par email la veille de chaque date. Tu peux changer ce choix sur ta page."
  if (reminder === "monthly") return "Vers le 25 de chaque mois, tu reçois un email avec tes dates du mois suivant, sans rappel avant chaque date. Tu peux changer ce choix sur ta page."
  return "Pas de rappel avant chaque date : elles sont sur ta page, et tu peux les ajouter à ton agenda. Si tu préfères un rappel la veille ou un récapitulatif chaque mois, choisis-le sur ta page."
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

/** In the first recap of a series: where to put the dates in a calendar. */
export const SERIES_CALENDAR_HINT = "Sur ta page, la carte « Mon calendrier » t'aide à ajouter tes dates à ton agenda (téléphone, Google ou Outlook)."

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
