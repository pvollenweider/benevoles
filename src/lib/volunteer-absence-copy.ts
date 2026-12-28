// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { teamNameOf } from "./team-name"
import { dayLabel } from "@/lib/spoken-time"
import { plural } from "@/lib/plural"
import { absenceLengthDays, type AbsenceRange } from "@/lib/volunteer-absence"
import { compareCodeUnits } from "@/lib/sort-order"

/**
 * The words of the « Tes absences » section of the organisation-wide personal page (#1923), and
 * its preview, pure and client-safe. The preview is computed from the page's own registrations;
 * what the server answers after the confirmation is what the result says.
 */

export const ABSENCE_SECTION_TITLE = "Tes absences"
/** The section's intro; the regular sign-ups only for someone who has some (critique F7). */
export function absenceIntro(hasSeries: boolean): string {
  return `Tu pars quelque temps ? Indique tes dates : tes inscriptions de cette période sont annulées en une fois${hasSeries ? ", et tes inscriptions régulières n'ajoutent pas de date tant que dure l'absence" : ""}.`
}
export const ABSENCE_OPEN_BUTTON = "Indiquer une absence"
export const ABSENCE_OPEN_ANOTHER_BUTTON = "Indiquer une autre absence"
export const ABSENCE_HINT = "Jours compris. Aucun motif à donner."
export const ABSENCE_PREVIEW_BUTTON = "Voir ce qui sera annulé"
export const ABSENCE_CONFIRM_BUTTON = "Confirmer l'absence"
export const ABSENCE_BACK_BUTTON = "Modifier les dates"
export const ABSENCE_CLOSE_BUTTON = "Fermer"

/** « mardi 3 mars », with the year when it is not the current one (« mardi 3 mars 2027 »). */
export function absenceDay(day: string, today: string): string {
  const label = dayLabel(day)
  const lower = `${label.charAt(0).toLowerCase()}${label.slice(1)}`
  return day.slice(0, 4) === today.slice(0, 4) ? lower : `${lower} ${day.slice(0, 4)}`
}

/** A day with its year, for an email that may be read long after it is sent. */
export function absenceDayWithYear(day: string): string {
  return absenceDay(day, "")
}

/** « Du mardi 3 mars au mardi 15 avril », « Le mardi 3 mars », « En cours, jusqu'au mardi 15 avril ». */
export function absenceRangeLabel(range: AbsenceRange, today: string): string {
  if (range.fromDay < today) return `En cours, jusqu'au ${absenceDay(range.untilDay, today)}`
  if (range.fromDay === range.untilDay) return `Le ${absenceDay(range.fromDay, today)}`
  return `Du ${absenceDay(range.fromDay, today)} au ${absenceDay(range.untilDay, today)}`
}

/** « du mardi 3 mars au mardi 15 avril », inside a sentence. */
function rangeInSentence(range: AbsenceRange, today: string): string {
  if (range.fromDay === range.untilDay) return `le ${absenceDay(range.fromDay, today)}`
  return `du ${absenceDay(range.fromDay, today)} au ${absenceDay(range.untilDay, today)}`
}

/** Whether an absence has started: then only its end can change, and it is ended, not deleted. */
export function absenceStarted(range: AbsenceRange, today: string): boolean {
  return range.fromDay < today
}

export function absenceEndButton(started: boolean): string {
  return started ? "Terminer l'absence" : "Supprimer l'absence"
}

export function absenceEndQuestion(started: boolean): string {
  return started ? "Terminer cette absence aujourd'hui ?" : "Supprimer cette absence ?"
}

/** What ending or deleting does, said before it is done. */
export function absenceEndDetail(started: boolean, hasSeries = true): string {
  const first = started ? "Elle se termine dès aujourd'hui." : "Elle est retirée."
  return `${first} Les dates déjà annulées ne reviennent pas${hasSeries ? " ; tes inscriptions régulières peuvent de nouveau ajouter des dates sur cette période" : ""}.`
}

/**
 * The range a preview is about, named as the subject (critique F1): an absence already saved may
 * be on screen too, and this one must read as the new or the changed one.
 */
export function absencePreviewRange(range: AbsenceRange, today: string, changing: boolean): string {
  const label = absenceRangeLabel(range, today)
  return `${changing ? "Nouvelles dates" : "Nouvelle absence"}\u00a0: ${label.charAt(0).toLowerCase()}${label.slice(1)}`
}

/** Before « Confirmer l'absence » when dates go (critique F2): what cannot be undone, and who is told. */
export function absenceConfirmWarning(count: number, team: string): string | null {
  if (count === 0) return null
  return count === 1
    ? `Cette date sera annulée, et un message préviendra ${team}. Sa place pourra être reprise\u00a0: elle ne revient pas si tu supprimes l'absence ensuite.`
    : `Ces ${count} dates seront annulées, et un message préviendra ${team}. Leur place pourra être reprise\u00a0: elles ne reviennent pas si tu supprimes l'absence ensuite.`
}

export function absenceEndedMessage(started: boolean): string {
  return started ? "Absence terminée." : "Absence supprimée."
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

export function absencePreviewTitle(count: number): string {
  return count === 0 ? "Rien à annuler sur ces dates" : `Inscriptions qui seront annulées (${count})`
}

export const ABSENCE_PREVIEW_EMPTY = "Aucune inscription sur ces dates. L'absence est quand même notée : tes inscriptions régulières n'ajouteront pas de date pendant cette période."
export const ABSENCE_KEEP_TITLE = "Restent : délai d'annulation passé"
export const absenceKeepContact = (team: string) => `Préviens ${team} pour ces dates.`

/**
 * The answer once the server recorded the absence: what it really cancelled and kept, which may
 * differ from the preview (a place taken or settled meanwhile). The organisation is said to be
 * told only when something was cancelled: an absence with nothing to cancel tells no one.
 */
export function absenceSavedMessage(range: AbsenceRange, today: string, cancelled: number, kept: number, changed: boolean, team: string): string {
  const head = `${changed ? "Absence modifiée" : "Absence notée"} ${rangeInSentence(range, today)}.`
  const done = cancelled > 0
    ? ` ${plural(cancelled, "date annulée", "dates annulées")} : un message prévient ${team}.`
    : " Aucune inscription à annuler sur ces dates."
  const stay = kept > 0 ? ` ${plural(kept, "date reste", "dates restent")} : délai d'annulation passé, préviens ${team}.` : ""
  return `${head}${done}${stay}`
}

/** The guide's section on absences, for a page that cannot link to the organisation page itself. */
export const ABSENCE_DOC_LINK = "/doc/ma-page-personnelle#indiquer-une-absence"
/** Before the reminder, so it does not rest on the colour of its box (WCAG 1.4.1). */
export const SIGNUP_ABSENCE_PREFIX = "Attention\u00a0: "

/**
 * One registration of an absence preview, in parts (critique F3): the date on its own line, then
 * the hours, event and poste, and the state only when it is not a confirmed place.
 */
export type AbsenceLine = { date: string; details: string[]; status?: string | null }

/** The same in one sentence, for a list the page says in words (the dates that stay). */
export function absenceLineText(line: AbsenceLine): string {
  return [line.date, ...line.details, line.status].filter(Boolean).join(", ")
}

/**
 * What an absence does besides the cancellations, said first in the preview (Codex, 2026-12-22):
 * no series date, no waiting-list offer; never « no reminder », a deliberate sign-up keeps its own.
 */
export function absenceEffects(hasSeries: boolean): string {
  return hasSeries
    ? "Pendant ces jours, tes inscriptions régulières n'ajoutent pas de date et aucune place en liste d'attente ne t'est proposée."
    : "Pendant ces jours, aucune place en liste d'attente ne t'est proposée."
}

/** Said while the confirmation is saved (critique F10): cancelling many dates takes a moment. */
export function absenceSavingStatus(count: number): string {
  return count > 0 ? `Enregistrement de l'absence : ${plural(count, "inscription", "inscriptions")} à annuler…`.replace(" : ", "\u00a0: ") : "Enregistrement de l'absence…"
}

/** Over two months, the year is worth a look (critique F6): a warning, never a refusal. */
export const ABSENCE_LONG_DAYS = 60

/**
 * The live summary under the two dates (critique F6): the length and the range in words, and a
 * warning past two months. Null while the range is not complete and in order.
 */
export function absenceLengthSummary(range: { fromDay: string; untilDay: string }, today: string, you: "tu" | "vous"): { text: string; warning: string | null } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(range.fromDay) || !/^\d{4}-\d{2}-\d{2}$/.test(range.untilDay) || range.untilDay < range.fromDay) return null
  const days = absenceLengthDays(range)
  const words = absenceRangeLabel(range, today)
  const text = `${plural(days, "jour", "jours")}, ${words.charAt(0).toLowerCase()}${words.slice(1)}.`
  return { text, warning: days > ABSENCE_LONG_DAYS ? `Plus de deux mois\u00a0: ${you === "tu" ? "vérifie" : "vérifiez"} l'année.` : null }
}

/** The days of a sign-up that fall in one of the person's absences (#1923), by absence. */
export type SignupAbsenceHit = AbsenceRange & { days: string[] }

/** What the reminder is about: a place, a request waiting for the organisation, a waiting list. */
export type SignupAbsenceStatus = "active" | "requested" | "waiting"

/** The sign-up's days (« YYYY-MM-DD ») that fall in these absences, grouped by absence, in order. */
export function signupAbsenceHits(days: readonly string[], ranges: readonly AbsenceRange[]): SignupAbsenceHit[] {
  const sorted = [...new Set(days)].sort(compareCodeUnits)
  return [...ranges]
    .sort((a, b) => a.fromDay.localeCompare(b.fromDay))
    .map((r) => ({ ...r, days: sorted.filter((d) => r.fromDay <= d && d <= r.untilDay) }))
    .filter((h) => h.days.length > 0)
}

// Where the absences are, named as the guide names it: the emails' button differs by email.
const absencePlace = (organizationName?: string | null) =>
  `dans la section «\u00a0Tes absences\u00a0» de ta page pour toutes tes inscriptions ${organizationName ? `chez ${organizationName}` : "auprès de cette association"}`

const listFr = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} et ${parts[parts.length - 1]}`)

/** « du mardi 3 mars 2031 au vendredi 20 mars 2031 », « du mardi 3 mars 2031 » for one day. */
function absenceSpan(r: AbsenceRange): string {
  return r.fromDay === r.untilDay
    ? `du ${absenceDayWithYear(r.fromDay)}`
    : `du ${absenceDayWithYear(r.fromDay)} au ${absenceDayWithYear(r.untilDay)}`
}

function absenceFacts(hits: readonly SignupAbsenceHit[], waiting: boolean): string {
  return hits.map((h) => {
    const days = listFr(h.days.map((d) => `le ${absenceDayWithYear(d)}`))
    const what = `${days.charAt(0).toUpperCase()}${days.slice(1)}${waiting ? " (liste d'attente)" : ""}`
    return `${what} ${h.days.length > 1 ? "tombent" : "tombe"} pendant ton absence ${absenceSpan(h)}.`
  }).join(" ")
}

/**
 * The reminder of a sign-up made on days the person said they would be away (#1923), one
 * paragraph per situation: the places and requests, the waiting list (no place is offered during
 * an absence, src/lib/waitlist.ts), then what to do if they come back earlier. The sign-up stands
 * (the person decides); nothing changes the absence. Empty when no day is concerned.
 */
export function signupAbsenceParagraphs(groups: { held: readonly SignupAbsenceHit[]; waiting: readonly SignupAbsenceHit[] }, organizationName?: string | null): string[] {
  const out: string[] = []
  if (groups.held.length > 0) out.push(`${absenceFacts(groups.held, false)} Si tu ne peux pas venir, retire-toi ou préviens ${teamNameOf(organizationName)}.`)
  if (groups.waiting.length > 0) {
    const many = groups.waiting.reduce((n, h) => n + h.days.length, 0) > 1
    out.push(`${absenceFacts(groups.waiting, true)} Tant que ton absence dure, aucune place ne te sera proposée sur ${many ? "ces créneaux" : "ce créneau"}.`)
  }
  if (out.length > 0) out.push(`Si tu reviens plus tôt, change les dates de ton absence ${absencePlace(organizationName)}.`)
  return out
}

/** The same in one paragraph, for an email about one kind of sign-up. Null when no day is concerned. */
export function signupAbsenceNotice(status: SignupAbsenceStatus, hits: readonly SignupAbsenceHit[], organizationName?: string | null): string | null {
  const parts = signupAbsenceParagraphs(status === "waiting" ? { held: [], waiting: hits } : { held: hits, waiting: [] }, organizationName)
  return parts.length > 0 ? parts.join(" ") : null
}
