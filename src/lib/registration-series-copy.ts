// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describeWeekdays, type MonthWeek, type Weekday } from "./shift-recurrence"
import type { SeriesDateOutcome, SeriesRefusalReason } from "./registration-series"
import { waitlistLabel } from "./waitlist-copy"

/**
 * The words of a series of dates (#1921) on the personal page « Mes inscriptions »: the action that
 * offers it, the card that shows it, the state of each date, the preview before confirming and the
 * stop confirmation. Neutral wording (#1919): « tes créneaux », « on t'inscrit », no agreement to
 * guess. Pure, client-safe.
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

/**
 * The state of one date of the series, as it is now: the registration's status wins over the
 * outcome written when the date was produced (cancelled or swapped since, promoted from the list).
 */
export function seriesDateState(d: { outcome: SeriesDateOutcome | string; reason: string | null; registration: { status: string; waitingPosition: number | null; volunteerIsMine: boolean } | null }): string {
  if (d.outcome === "refused") return `Pas de place : ${seriesRefusalText(d.reason)}`
  const r = d.registration
  if (!r || !r.volunteerIsMine) return "Plus dans tes créneaux"
  if (r.status === "cancelled") return "Annulée"
  if (r.status === "active") return "Place confirmée"
  if (r.status === "requested" || r.status === "unconfirmed") return "Demande envoyée · en attente de réponse"
  if (r.status === "waiting" || r.status === "offered") return waitlistLabel(r) ?? "Liste d'attente"
  return "Plus dans tes créneaux"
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

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/**
 * The preview before confirming: what the dates already open hold for this person. Each part only
 * when it has dates; the dates opening later are said apart (seriesLaterText).
 */
export function seriesPreviewText(c: PreviewCounts): string {
  const later = seriesLaterText(c.laterFrom)
  if (c.total === 0) return ["Aucune date ouverte pour l'instant.", later].filter(Boolean).join(" ")
  const parts = [
    c.free > 0 ? `${c.free} avec une place libre` : null,
    c.waiting > 0 ? `${c.waiting} en liste d'attente` : null,
    c.full > 0 ? `${c.full} ${c.full === 1 ? "complète" : "complètes"}` : null,
    c.mine > 0 ? `${c.mine} déjà dans tes créneaux` : null,
  ].filter(Boolean)
  return [`${plural(c.total, "date", "dates")} : ${parts.join(", ")}.`, later].filter(Boolean).join(" ")
}

export const SERIES_LATER_TEXT = "Les dates suivantes seront ajoutées quand elles ouvrent, et un email te dira lesquelles."

/** What the confirmation will do: « On t'inscrit chaque mardi de 17:00 à 20:00 (Caisse), jusqu'au 30 juin. » */
export function seriesCommitText(p: SeriesPattern, slot: { startTime: string; endTime: string; roleName: string }, until: Date | string): string {
  return `On t'inscrit ${seriesRhythm(p)} de ${slot.startTime} à ${slot.endTime} (${slot.roleName}), jusqu'au ${seriesUntil(until)}.`
}

/** « 30 juin » (with the year when it is not this one's, « 30 juin 2032 »). */
export function seriesUntil(day: Date | string, now: Date = new Date()): string {
  const d = new Date(day)
  const sameYear = d.getUTCFullYear() === now.getUTCFullYear()
  return d.toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }) })
}

/** The card's one-line summary: « 9 places confirmées · 2 en liste d'attente · 1 sans place ». */
export function seriesSummary(states: { kind: "place" | "waiting" | "request" | "refused" }[]): string {
  const count = (k: string) => states.filter((s) => s.kind === k).length
  return [
    count("place") > 0 ? plural(count("place"), "place confirmée", "places confirmées") : null,
    count("request") > 0 ? `${count("request")} sur validation` : null,
    count("waiting") > 0 ? `${count("waiting")} en liste d'attente` : null,
    count("refused") > 0 ? `${count("refused")} sans place` : null,
  ].filter(Boolean).join(" · ")
}

/**
 * The stop confirmation: what will be cancelled, and the dates that stay because it is too late to
 * cancel them online (#946).
 */
export function seriesStopText(input: { cancellable: number; waitlisted: number; kept: string[]; team: string }): string {
  const lines: string[] = []
  if (input.cancellable === 0) lines.push("Plus aucune date de la série ne sera ajoutée.")
  else lines.push(`Plus aucune date ne sera ajoutée, et ${plural(input.cancellable, "prochaine date sera annulée", "prochaines dates seront annulées")}.${input.waitlisted > 0 ? ` Tu quittes la liste d'attente pour ${plural(input.waitlisted, "date", "dates")}.` : ""}`)
  if (input.kept.length > 0) {
    lines.push(`${input.kept.length === 1 ? "Reste" : "Restent"} ${input.kept.join(", ")} : trop tard pour annuler en ligne, préviens ${input.team}.`)
  }
  return lines.join(" ")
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

/** Said once the series is recorded: « C'est noté : 9 dates ajoutées, 2 en liste d'attente. » */
export function seriesCreatedMessage(p: { registered: number; waiting: number; requested: number; refused: number }): string {
  const parts = [
    `${plural(p.registered, "date ajoutée", "dates ajoutées")}`,
    p.requested > 0 ? `${p.requested} sur validation` : null,
    p.waiting > 0 ? `${p.waiting} en liste d'attente` : null,
    p.refused > 0 ? `${p.refused} sans place` : null,
  ].filter(Boolean)
  return `C'est noté : ${parts.join(", ")}.`
}

/** Said once the series is stopped: « Série arrêtée : 8 dates annulées. » */
export function seriesStoppedMessage(r: { cancelled: number; kept: string[] }): string {
  const cancelled = r.cancelled > 0 ? ` : ${plural(r.cancelled, "date annulée", "dates annulées")}` : ""
  const kept = r.kept.length > 0 ? ` ${plural(r.kept.length, "date reste", "dates restent")} dans tes créneaux.` : ""
  return `Série arrêtée${cancelled}.${kept}`
}

/** The confirm button of the offer: « M'inscrire chaque mardi ». */
export function seriesConfirmLabel(p: SeriesPattern): string {
  return `M'inscrire ${seriesRhythm(p)}`
}

/** One date of the recap email: « place confirmée », « pas de place : complet ». */
export function seriesRecapState(d: { outcome: string; reason: string | null }): string {
  if (d.outcome === "refused") return `pas de place : ${seriesRefusalText(d.reason)}`
  if (d.outcome === "waiting") return "en liste d'attente"
  if (d.outcome === "requested") return "demande envoyée, en attente de réponse"
  return "place confirmée"
}

/** The public form's option (#1921): « Toutes les dates jusqu'au 23 février 2027, … ». */
export function signupSeriesHint(until: Date | string, opts: { confirmByEmail?: boolean; now?: Date } = {}): string {
  const confirm = opts.confirmByEmail ? " Tu la confirmeras depuis un email séparé." : ""
  return `Toutes les dates jusqu'au ${seriesUntil(until, opts.now ?? new Date())}, une inscription pour chaque date.${confirm} Tu pourras arrêter quand tu veux depuis ta page.`
}

/** The legend when the form offers several series at once. */
export const SIGNUP_SERIES_LEGEND = "Revenir régulièrement ?"

/**
 * What the confirmation page adds when « Venir chaque mardi » was ticked (#1921): the dates
 * added (address proven), the wait for the email's link, or how to turn it on from the link.
 */
export type SignupSeriesOutcome = number | "pending" | "link"

export function signupSeriesNotice(o: SignupSeriesOutcome | null): string | null {
  if (o === null) return null
  if (o === "pending") return "Une fois ton inscription confirmée par email, tes prochaines dates de la série seront ajoutées."
  if (o === "link") return "Ta série n'est pas encore en place : tu vas recevoir un second email pour la confirmer. Sans cela, seule la date choisie ici est retenue."
  if (o === 0) return "Série en place : les prochaines dates seront ajoutées quand elles ouvrent."
  return `Série en place : ${o === 1 ? "1 autre date ajoutée" : `${o} autres dates ajoutées`}, à retrouver sur ta page.`
}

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

/** The reminder choice of a series card (#1933): a group of three options, saved as soon as chosen. */
export const SERIES_REMINDER_LEGEND = "Rappels avant tes dates"
export const SERIES_REMINDER_OPTIONS: readonly { value: ReminderMode; label: string; detail?: string }[] = [
  { value: "none", label: "Pas de rappel" },
  { value: "eve", label: "La veille de chaque date" },
  { value: "monthly", label: "Un récapitulatif chaque mois", detail: "vers le 25, un email avec tes dates du mois suivant" },
]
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

/** Next to « La veille de chaque date » when the event sends no reminder the day before. */
export const SERIES_EVE_UNAVAILABLE_DETAIL = "aucun rappel la veille pour cet événement"

/** In the first recap of a series: where to put the dates in a calendar. */
export const SERIES_CALENDAR_HINT = "Sur ta page, la carte « Mon calendrier » t'aide à ajouter tes dates à ton agenda (téléphone, Google ou Outlook)."

export const SERIES_REMINDER_FAILURE = "Le choix n'a pas pu être enregistré. Réessaie."

/** Under the group: what the current choice does, and that it is saved as soon as it changes. */
export function seriesReminderHelp(reminder: ReminderMode, remindersOff = false, eveUnavailable = false): string {
  if (remindersOff) return "Les rappels automatiques sont coupés pour cet événement. Ton choix est enregistré et s'appliquera s'ils sont réactivés."
  if (reminder === "eve" && eveUnavailable) return "Cet événement n'envoie pas de rappel la veille : tu ne recevras donc pas ce rappel avant tes dates. Ton choix est enregistré : il s'appliquera si un rappel la veille est ajouté."
  const effect = reminder === "eve"
    ? "Tu reçois un email la veille de chaque date."
    : reminder === "monthly"
      ? "Un seul email par mois, et aucun rappel avant chaque date."
      : "Pas d'email avant tes dates : elles sont sur cette page, et tu peux les ajouter à ton agenda."
  return `${effect} Ton choix est enregistré dès que tu le changes.`
}

/** Said once the choice is saved, with the slot: several series can share the page. */
export function seriesReminderDone(reminder: ReminderMode, slot: { roleName: string; startTime: string; endTime: string }, remindersOff = false, eveUnavailable = false): string {
  if (!remindersOff && reminder === "eve" && eveUnavailable) return `Choix enregistré${seriesSlotHint(slot)}. Cet événement n'envoie pas de rappel la veille.`
  const what = remindersOff
    ? "Choix enregistré"
    : reminder === "eve" ? "Rappel la veille activé" : reminder === "monthly" ? "Récapitulatif mensuel activé" : "Rappels avant tes dates coupés"
  return `${what}${seriesSlotHint(slot)}.`
}
