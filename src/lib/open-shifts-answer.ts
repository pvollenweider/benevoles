// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import { placesLeftLabel, shiftDay, shiftHours, shiftName, type OpenShift } from "./open-shifts"
import { PUSH_BODY_MAX, PUSH_TITLE_MAX } from "./targeted-message"
import findVolunteers from "../../messages/fr/registrations/find-volunteers.json"

// What the server writes of an « open shifts » send: its row in « Messages envoyés », its push and the
// event log, in French until a request carries its language (#1981).
export const frenchFinder = createTranslator({ locale: DEFAULT_LOCALE, messages: { findVolunteers }, namespace: "findVolunteers" }) as unknown as ReturnType<typeof useTranslations<"findVolunteers">>

/** Push of an « open shifts » send (#1304): shorter, like a targeted message. */
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s)

/** Subject of the history row (#467); the email adds the event title in front. */
export const OPEN_SHIFTS_SUBJECT = frenchFinder("message.subject")

/** The push of an « open shifts » send (#1304): the event and the need, short. */
export function openShiftsPush(shifts: OpenShift[], eventTitle: string): { title: string; body: string } {
  const title = clip(frenchFinder("message.pushTitle", { event: eventTitle }), PUSH_TITLE_MAX)
  const first = shifts[0]
  if (!first) return { title, body: frenchFinder("message.pushNone") }
  const body = shifts.length === 1
    ? frenchFinder("message.pushOne", { name: shiftName(first), places: placesLeftLabel(frenchFinder, first.placesLeft) })
    : frenchFinder("message.pushSome", { count: String(shifts.length), name: shiftName(first) })
  return { title, body: clip(body, PUSH_BODY_MAX) }
}

/** One open shift for the history: « Bar (Soir) : samedi 14 juin, de 22:00 à 02:00 le lendemain, 2 places libres ». */
export function openShiftLine(s: OpenShift): string {
  return frenchFinder("message.line", { name: shiftName(s), day: shiftDay(s.date), hours: shiftHours(frenchFinder, s), places: placesLeftLabel(frenchFinder, s.placesLeft) })
}

/** The history row of a send (#467): what an organizer reads later in « Messages envoyés ». */
export function openShiftsHistory(shifts: OpenShift[], note?: string | null): { subject: string; message: string; audienceLabel: string } {
  const list = [frenchFinder("message.list"), ...shifts.map((s) => `- ${openShiftLine(s)}`)].join("\n")
  const text = note?.trim()
  return { subject: OPEN_SHIFTS_SUBJECT, message: text ? `${text}\n\n${list}` : list, audienceLabel: frenchFinder("message.audience", { count: shifts.length }) }
}
