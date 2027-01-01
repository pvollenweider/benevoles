// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale, insideSentence } from "@/i18n/current"
import type { useTranslations } from "next-intl"
import { dateText } from "@/lib/dates"
import { formatMoment, localInputToUtc } from "./registration-window"
import { localDateTimeToUtc } from "./time-zone"
import type { FitTexts } from "./availability-assist"
import { compareCodeUnits } from "./sort-order"

/** The option, its deadline and its refusals (messages/fr/events/availability-collection.json). */
export type CollectionTexts = ReturnType<typeof useTranslations<"availabilityCollection">>
type Texts = ReturnType<typeof useTranslations<"eventAvailability">>

/**
 * Words of the dated availability (#1146, lot A, owner decisions of 2026-10-29): the organisers'
 * option and page (« vous »). Pure, for client components and their tests. The page of the person
 * asked has its texts in the catalogue: messages/fr/personal/availability.json (#648).
 */


/**
 * Whether a deadline typed in the event's zone (« 2026-11-10T20:00 ») is already past: saving it
 * closes the collection at once, so the organisers are asked first (independent review, #1146).
 */
export function deadlineInputIsPast(value: string, timeZone: string, now: Date = new Date()): boolean {
  const at = localInputToUtc(value, timeZone, localDateTimeToUtc)
  return !!at && at.getTime() <= now.getTime()
}

/** « heure suisse (Europe/Zurich) », the zone of a deadline in words. */
export function zoneLabel(t: CollectionTexts, timeZone: string): string {
  return timeZone === "Europe/Zurich" ? t("zone.zurich") : t("zone.other", { zone: timeZone })
}

/** The deadline in words, for the organisers. */
export function organiserDeadlineSentence(t: CollectionTexts, deadline: Date | string | null, open: boolean, timeZone: string): string {
  if (!deadline) return t("deadline.none")
  return t(open ? "deadline.open" : "deadline.passed", { when: formatMoment(t, new Date(deadline), timeZone) })
}


/** Whether the person asked may still change their answers themselves: before the deadline, if any. */
export function answersOpen(deadline: Date | string | null | undefined, now: Date = new Date()): boolean {
  return !deadline || now.getTime() < new Date(deadline).getTime()
}


export type SendResult = { asked: number; emailsQueued: number; recentlySkipped: number; withoutEmail: number }

/**
 * What a send or a reminder did, in a sentence for the organisers. A send with no email at all is a
 * warning (independent review, #1146): it starts with « Attention » and says why.
 */
export function sendResultText(t: Texts, r: SendResult, reminder = false): string {
  const parts: string[] = []
  if (r.emailsQueued > 0) parts.push(t(reminder ? "sent.reminded" : "sent.asked", { count: r.emailsQueued }))
  else parts.push(t(reminder ? "sent.noneReminded" : "sent.noneAsked"))
  if (r.recentlySkipped > 0) parts.push(t(reminder ? "sent.skippedReminded" : "sent.skippedAsked", { count: r.recentlySkipped }))
  if (r.withoutEmail > 0) parts.push(t("sent.withoutEmail", { count: String(r.withoutEmail) }))
  return parts.join(" ")
}

/**
 * A person's link in words, for the « Lien » column and the phone list: each state says it is about
 * the link, with at most one colon, so it reads alone (« Lien renvoyé le … », never « Lien : Lien … »).
 */
export function linkStateText(t: Texts, r: { email: string | null; hasLink: boolean; sentAt: string | null; lastRemindedAt: string | null }, enabled: boolean, when: (iso: string) => string): string {
  if (!r.email) return t("links.noEmail")
  if (!r.hasLink) return t(enabled ? "links.revoked" : "links.stopped")
  if (r.lastRemindedAt) return t("links.resent", { when: when(r.lastRemindedAt) })
  return r.sentAt ? t("links.sent", { when: when(r.sentAt) }) : t("links.ready")
}

/** Whether a send or a reminder result is a warning: nothing went out. */
export function sendResultIsWarning(r: SendResult): boolean {
  return r.emailsQueued === 0
}

/**
 * The hint under « Relancer les personnes sans réponse »: how many get the same link again, and how
 * many unanswered people have no valid link any more (collection turned off then on): those are
 * asked again with « Demander leurs disponibilités », which sends them a new link.
 */
export function remindHintText(t: Texts, remindable: number, withoutLink: number): string {
  const head = remindable === 0 ? t("toRemind.nobody") : t("toRemind.people", { count: remindable })
  return withoutLink === 0 ? head : `${head} ${t("toRemind.withoutLink", { count: withoutLink })}`
}



/** « le samedi 4 juillet », or « du vendredi 10 juillet au dimanche 12 juillet » (civil dates, UTC). */
export function eventDatesLabel(t: CollectionTexts, startDate: Date | string, endDate: Date | string): string {
  const fmt = (d: Date | string) => insideSentence(dateText(new Date(d), currentLocale(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }))
  const a = fmt(startDate), b = fmt(endDate)
  return a === b ? t("dates.one", { day: a }) : t("dates.span", { from: a, until: b })
}

/** Why an answer needs another look; stored together in `reviewReason`, comma separated. */
export const REVIEW_MERGE = "merge"
export const REVIEW_PUBLISHED = "published"

export function reviewReasons(stored: string | null | undefined): string[] {
  return [...new Set((stored ?? "").split(",").map((s) => s.trim()).filter(Boolean))].sort(compareCodeUnits)
}

/** The stored value with one more reason (never losing a merge's). */
export function withReviewReason(stored: string | null | undefined, reason: string): string {
  return reviewReasons(`${stored ?? ""},${reason}`).join(",")
}

/** What the organisers read about a flagged answer, one sentence per reason. */
export function reviewReasonTexts(t: FitTexts, stored: string | null | undefined): string[] {
  return reviewReasons(stored).map((r) => t(`review.${r === REVIEW_MERGE || r === REVIEW_PUBLISHED ? r : "other"}`))
}
