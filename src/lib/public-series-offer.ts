// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { toMin, toMinEnd } from "./gantt-utils"

/**
 * « Venir chaque mardi » on the public form (#1921): which shifts offer it. A shift of a recurring
 * rule does when the rule has an open date after it, in the same slot (any slot when the rule has
 * one a day, as the series' production matches). One pass over the shifts the page already loaded,
 * no query. Pure, client-safe.
 */

export type PublicSeriesOffer = {
  /** The rule and slot it follows: one box per key on the form. */
  key: string
  /** The rule's pattern, for « chaque mardi » / « le 1er samedi du mois ». */
  weekdays: number[]
  everyWeeks: number
  monthWeeks: number[]
  /** The rule's last day, "YYYY-MM-DD". */
  until: string
}

type Rule = { weekdays: number[]; everyWeeks: number; monthWeeks: number[]; startTime: string; endTime: string; slotMinutes: number; untilDate: Date }
type OfferShift = { id: string; date: Date; startTime: string; status: string; recurrenceId: string | null; recurrence: Rule | null }

const day = (d: Date) => d.toISOString().slice(0, 10)

export function publicSeriesOffers(shifts: OfferShift[], isOver: (shift: OfferShift) => boolean): Map<string, PublicSeriesOffer> {
  const keyOf = (s: OfferShift) => {
    const r = s.recurrence!
    const singleSlot = toMinEnd(r.endTime, r.startTime) - toMin(r.startTime) <= r.slotMinutes
    return singleSlot ? s.recurrenceId! : `${s.recurrenceId}|${s.startTime}`
  }
  const latest = new Map<string, string>()
  for (const s of shifts) {
    if (!s.recurrenceId || !s.recurrence || s.status !== "open" || isOver(s)) continue
    const key = keyOf(s)
    const d = day(s.date)
    if ((latest.get(key) ?? "") < d) latest.set(key, d)
  }
  const offers = new Map<string, PublicSeriesOffer>()
  for (const s of shifts) {
    if (!s.recurrenceId || !s.recurrence) continue
    const last = latest.get(keyOf(s))
    if (!last || last <= day(s.date)) continue
    const r = s.recurrence
    offers.set(s.id, { key: keyOf(s), weekdays: r.weekdays, everyWeeks: r.everyWeeks, monthWeeks: r.monthWeeks, until: day(r.untilDate) })
  }
  return offers
}

export type SignupSeriesChoice = {
  key: string
  /** The earliest selected shift of the rule and slot: the series starts there. */
  shiftId: string
  offer: PublicSeriesOffer
  slot: { roleName: string; startTime: string; endTime: string }
}

/** The boxes the form shows: one per rule and slot among the selected shifts that offer it. */
export function signupSeriesChoices(selected: { id: string; date: string | Date; roleName: string; startTime: string; endTime: string; series?: PublicSeriesOffer | null }[]): SignupSeriesChoice[] {
  const byKey = new Map<string, SignupSeriesChoice & { day: string }>()
  for (const s of selected) {
    if (!s.series) continue
    const d = new Date(s.date).toISOString().slice(0, 10)
    const known = byKey.get(s.series.key)
    if (known && known.day <= d) continue
    byKey.set(s.series.key, { key: s.series.key, shiftId: s.id, offer: s.series, slot: { roleName: s.roleName, startTime: s.startTime, endTime: s.endTime }, day: d })
  }
  return [...byKey.values()].sort((a, b) => a.day.localeCompare(b.day) || a.slot.startTime.localeCompare(b.slot.startTime)).map(({ day: _day, ...c }) => c)
}
