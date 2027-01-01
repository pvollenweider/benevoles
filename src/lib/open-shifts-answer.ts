// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import { placesLeftLabel, shiftDay, shiftHours, shiftName, type OpenShift } from "./open-shifts"
import { PUSH_BODY_MAX, PUSH_TITLE_MAX } from "./targeted-message"
import findVolunteers from "../../messages/fr/registrations/find-volunteers.json"
import findVolunteersEnglish from "../../messages/en/registrations/find-volunteers.json"

// What the server writes of an « open shifts » send: its row in « Messages envoyés », its push and the
// event log, in the reader's language.
export const finderTexts = viewTexts("findVolunteers", { fr: findVolunteers, en: findVolunteersEnglish })

/** Push of an « open shifts » send (#1304): shorter, like a targeted message. */
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s)

/** Subject of the history row (#467); the email adds the event title in front. */
export const OPEN_SHIFTS_SUBJECT = () => finderTexts("message.subject")

/** The push of an « open shifts » send (#1304): the event and the need, short. */
export function openShiftsPush(shifts: OpenShift[], eventTitle: string): { title: string; body: string } {
  const title = clip(finderTexts("message.pushTitle", { event: eventTitle }), PUSH_TITLE_MAX)
  const first = shifts[0]
  if (!first) return { title, body: finderTexts("message.pushNone") }
  const body = shifts.length === 1
    ? finderTexts("message.pushOne", { name: shiftName(first), places: placesLeftLabel(finderTexts, first.placesLeft) })
    : finderTexts("message.pushSome", { count: String(shifts.length), name: shiftName(first) })
  return { title, body: clip(body, PUSH_BODY_MAX) }
}

/** One open shift for the history: « Bar (Soir) : samedi 14 juin, de 22:00 à 02:00 le lendemain, 2 places libres ». */
export function openShiftLine(s: OpenShift): string {
  return finderTexts("message.line", { name: shiftName(s), day: shiftDay(s.date), hours: shiftHours(finderTexts, s), places: placesLeftLabel(finderTexts, s.placesLeft) })
}

/** The history row of a send (#467): what an organizer reads later in « Messages envoyés ». */
export function openShiftsHistory(shifts: OpenShift[], note?: string | null): { subject: string; message: string; audienceLabel: string } {
  const list = [finderTexts("message.list"), ...shifts.map((s) => `- ${openShiftLine(s)}`)].join("\n")
  const text = note?.trim()
  return { subject: OPEN_SHIFTS_SUBJECT(), message: text ? `${text}\n\n${list}` : list, audienceLabel: finderTexts("message.audience", { count: shifts.length }) }
}
