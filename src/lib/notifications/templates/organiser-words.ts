// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { clockTime } from "../../gantt-utils"
import type { emailTexts, Said } from "./texts"

/**
 * What the emails to organisers and to sector leaders say the same way
 * (messages/<language>/registrations/organiser-emails.json).
 */
export type OrganiserSay = ReturnType<typeof organiserSay>
export const organiserSay = (texts: ReturnType<typeof emailTexts>) => texts.of("organiserEmails")

/** « Bar · Soir », or the poste alone when the shift has no name of its own. */
export const shiftNameIn = (say: OrganiserSay, role: string, label?: string | null): string =>
  label && label !== role ? say("shiftName", { role, label }).text : role

/** « samedi 12 juillet · 09:00–12:30 ». */
export const whenIn = (say: OrganiserSay, day: string, s: { startTime: string; endTime: string }): string =>
  say("when", { day, start: clockTime(s.startTime), end: clockTime(s.endTime) }).text

/** A withdrawal less than 24 hours before the start (#946), with the start in words when it is known. */
export const lateLineIn = (say: OrganiserSay, startsAt?: string): Said =>
  startsAt ? say("withdrawal.lateAt", { startsAt }) : say("withdrawal.late")

/** What a withdrawal leaves: the place taken by the waiting list, places missing, or none. */
export const spotLineIn = (say: OrganiserSay, d: { waitlistTookSpot: boolean; placesMissing: number }): Said =>
  d.waitlistTookSpot ? say("withdrawal.taken") : d.placesMissing > 0 ? say("withdrawal.missing", { count: d.placesMissing }) : say("withdrawal.full")
